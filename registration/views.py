from urllib.parse import urlencode

from django.conf import settings
from django.http import Http404, JsonResponse
from django.shortcuts import redirect, render

from assignment.solver import assign_judges, assign_reserves, h07_payload

from . import usn_client
from .domain.availability import judge_availability
from .domain.rules import ConfigError, available_roles, is_same_application, validate_registration
from .domain.types import FORMAT_LABEL, ROLE_LABEL
from .forms import RegistrationForm
from .models import JudgeRating, Registration, SavedSchedule


def _ctx(**kw):
    return {"use_mocks": settings.USN_USE_MOCKS, **kw}


def competition_list(request):
    """Шаг участника 1: список соревнований с открытой регистрацией."""
    comps = usn_client.get_open_competitions()
    items = [{
        "c": c, "format": FORMAT_LABEL.get(c.format, c.format),
        "open_roles": ", ".join(ROLE_LABEL[r.role] for r in c.roles if r.is_open) or "нет",
    } for c in comps]
    return render(request, "registration/competition_list.html", _ctx(items=items, tab="participant"))


def register(request, competition_id):
    """Шаги участника 2–4: роль, анкета, проверка, сохранение без дублей (ТЗ п. 6.1.2)."""
    c = usn_client.get_competition(competition_id)
    if c is None:
        raise Http404("Соревнование не найдено")
    try:
        roles = available_roles(c)
    except ConfigError as e:
        return render(request, "registration/register.html", _ctx(c=c, config_error=str(e), tab="participant"))

    if not settings.USN_USE_MOCKS and not request.session.get("verified_email"):
        request.session["registration_return"] = request.path
        return redirect("verify_email")
    errors, saved = [], None
    form = RegistrationForm(request.POST or None, competition=c, roles=roles)
    if not settings.USN_USE_MOCKS:
        form.fields["email"].disabled = True
        form.initial["email"] = request.session["verified_email"]
    if request.method == "POST" and form.is_valid():
        data = form.to_data()
        email = data.profile.email.lower()
        if not settings.USN_USE_MOCKS and request.session.get("verified_email") != email:
            return redirect("verify_email")
        mine = list(Registration.objects.filter(competition_id=c.id, email__iexact=email))
        errors = validate_registration(data, c, [r.to_data() for r in mine])
        if any(is_same_application(r.to_data(), data) and r.status != "pending" for r in mine):
            errors.append("Эта заявка уже обработана. Повторная подача пока недоступна.")
        if not errors:
            existing = next((r for r in mine if is_same_application(r.to_data(), data)), None)
            if existing and settings.USN_USE_MOCKS and existing.pk not in request.session.get("demo_ids", []):
                errors.append("Заявка уже создана в другой сессии. Для теста используйте другой адрес.")
            elif existing:  # повторная регистрация = обновление той же заявки (критерий 8)
                for k, v in Registration.fields_from_data(data).items():
                    setattr(existing, k, v)
                existing.save()
                saved = existing
            else:
                saved = Registration.objects.create(**Registration.fields_from_data(data))

            if saved and settings.USN_USE_MOCKS and saved.pk not in request.session.get("demo_ids", []):
                request.session["demo_ids"] = [*request.session.get("demo_ids", []), saved.pk]
    elif request.method == "POST":
        errors = [f"{form.fields[f].label}: {', '.join(e)}" for f, e in form.errors.items()]
    return render(request, "registration/register.html",
                  _ctx(c=c, form=form, errors=errors, saved=saved, tab="participant"))


from django.contrib.auth.decorators import login_required, permission_required
from django.views.decorators.cache import never_cache
from django.http import HttpResponseBadRequest
from assignment.advisor import fingerprint, recommendations, rank_options


@never_cache
@login_required
@permission_required("registration.view_registration", raise_exception=True)
def organizer(request):
    """Карта доступности, жадная расстановка и выгрузка H-07."""
    comps = usn_client.get_open_competitions()
    selected = request.GET.get("competition") or (comps[0].id if comps else "")
    c = next((x for x in comps if x.id == selected), None)
    schedule, counts, advice, regs = [], [], [], []
    application_rows = []
    notice = ""
    explanation = []
    if c:
        application_rows = list(Registration.objects.filter(competition_id=c.id))
        slots = {slot.id: slot for slot in c.judge_slots}
        for application in application_rows:
            application.available_windows = [
                slots[key] for key in application.judge_slot_ids if key in slots
            ]
        regs = [r.to_data() for r in application_rows]
        rows = judge_availability(c, regs)
        ratings = {
            email.strip().lower(): score
            for email, score in getattr(settings, "USN_JUDGE_RATINGS", {}).items()
        }
        if settings.USN_USE_MOCKS:
            from random import Random

            for application in application_rows:
                if application.role == "Voter":
                    email = application.email.strip().lower()
                    ratings.setdefault(email, Random(f"{c.id}:{email}").randint(1, 5))
                    application.demo_rating = ratings[email]
        if not settings.USN_USE_MOCKS and c.id.isdecimal():
            stored_scores = JudgeRating.objects.filter(
                competition__external_id=int(c.id),
            ).values_list("participant__email", "score")
            ratings.update({email.strip().lower(): float(score) for email, score in stored_scores})
        rules = getattr(settings, "USN_JUDGE_RULES", {}).get(c.id, {})
        for row in rows:
            excluded = set(rules.get(row.slot_id, []))
            row.judges = [email.lower() for email in row.judges if email.lower() not in excluded]
            row.available = len(set(row.judges))
        assignments = assign_judges(rows, ratings)
        reserves = assign_reserves(rows, assignments, ratings, max_per_match=3 if c.format == "classic" else 1)
        saved_schedule = SavedSchedule.objects.filter(competition_id=c.id).first()
        limit = 3 if c.format == "classic" else 1

        def valid(main, reserve):
            from itertools import combinations
            if main.keys() != assignments.keys() or reserve.keys() != reserves.keys():
                return False
            occupied = {}
            groups = {}
            for row in rows:
                key = row.slot_id
                primary = main[key]
                backup = reserve[key]
                selected = primary + ([backup] if backup else [])
                if len(primary) > row.required or len(set(selected)) != len(selected):
                    return False
                if not set(selected).issubset(row.judges):
                    return False
                group = ("match", row.match_id) if row.match_id else ("slot", key)
                if backup:
                    groups.setdefault(group, set()).add(backup)
                for email in selected:
                    occupied.setdefault(email, []).append((row, group, email == backup))
            if any(len(judges) > limit for judges in groups.values()):
                return False
            for entries in occupied.values():
                for (first, group, backup), (second, other_group, other_backup) in combinations(entries, 2):
                    if first.start < second.end and second.start < first.end:
                        if not (backup and other_backup and group == other_group):
                            return False
            return True

        auto_main, auto_reserves = assignments, reserves
        had_saved = saved_schedule is not None
        if saved_schedule:
            if valid(saved_schedule.assignments, saved_schedule.reserves):
                assignments, reserves = saved_schedule.assignments, saved_schedule.reserves
            else:
                saved_schedule = None
                notice = "Сохранённый состав конфликтует с текущей доступностью. Показан новый черновик."
        action = request.POST.get("schedule_action")
        if request.method == "POST" and action in {"edit", "approve", "rebuild"}:
            if not request.user.has_perm("registration.change_registration"):
                from django.core.exceptions import PermissionDenied
                raise PermissionDenied
            if not rows:
                return HttpResponseBadRequest("Нет окон для сохранения.")
            if action == "rebuild":
                if had_saved and request.POST.get("confirm_rebuild") != "yes":
                    return HttpResponseBadRequest("Подтвердите замену состава.")
                assignments, reserves = auto_main, auto_reserves
            if action == "edit":
                slot = request.POST.get("slot")
                if slot not in assignments:
                    return HttpResponseBadRequest("Окно не найдено.")
                assignments[slot] = request.POST.getlist("main")
                reserves[slot] = request.POST.get("reserve") or None
            if not valid(assignments, reserves):
                return HttpResponseBadRequest("Проверьте доступность, пересечения и размер коллегии.")
            SavedSchedule.objects.update_or_create(
                competition_id=c.id,
                defaults=dict(assignments=assignments, reserves=reserves, approved=action == "approve"),
            )
            return redirect(request.path + "?" + urlencode({"competition": c.id}))
        if request.GET.get("export") == "h07":
            try:
                payload = h07_payload(c.id, rows, assignments, ratings, reserves=reserves)
            except ValueError as error:
                return JsonResponse({"error": str(error)}, status=400)
            response = JsonResponse(payload, safe=False, json_dumps_params={"ensure_ascii": False})
            response["Cache-Control"] = "no-store"
            response["Content-Disposition"] = 'attachment; filename="h07_cases.json"'
            return response
        advice = recommendations(rows, assignments, reserves, regs, ratings,
                                 getattr(settings, "USN_JUDGE_HISTORY", {}).get(c.id, {}),
                                 rules)
        for item in advice:
            item["key"] = fingerprint([c.id, item["key"], assignments, reserves])
        if request.method == "POST" and action == "explain" and settings.USN_EXTERNAL_ADVICE:
            from assignment.benchmark.gigachat_client import complete_advice
            facts = [
                "Сначала алгоритм обрабатывает окна с меньшим числом доступных одобренных судей.",
                "Из свободных кандидатов алгоритм предпочитает судей с известной и более высокой оценкой.",
                "После основных назначений алгоритм подбирает резерв. Пересекающиеся назначения исключаются.",
            ]
            facts.append(
                f"В текущем составе занято {sum(map(len, assignments.values()))} из "
                f"{sum(row.required for row in rows)} основных мест."
            )
            try:
                answer = complete_advice(
                    'Упорядочи пункты для объяснения работы алгоритма. Верни JSON {"order":[1,2,3,4]}. '
                    + " ".join(f"{index}. {fact}" for index, fact in enumerate(facts, 1))
                )
                order = answer["order"]
                if isinstance(order, list) and sorted(order) == [1, 2, 3, 4] and all(type(i) is int for i in order):
                    explanation = [facts[i - 1] for i in order]
                else:
                    explanation = facts
            except (OSError, RuntimeError, ValueError, TypeError, KeyError):
                explanation = facts
        elif request.method == "POST":
            selected = next((item for item in advice if item["key"] == request.POST.get("case")), None)
            if selected is None:
                return HttpResponseBadRequest("Расстановка изменилась. Обновите страницу.")
            if request.POST.get("rank") and settings.USN_EXTERNAL_ADVICE:
                notice = rank_options(selected)
            elif request.POST.get("clear_choice") and request.session.get(
                "advice_" + selected["key"]
            ) == request.POST["clear_choice"]:
                request.session.pop("advice_" + selected["key"])
                notice = "Отметка для связи снята."
            elif request.POST.get("choice") in [o["key"] for o in selected["options"]]:
                request.session["advice_" + selected["key"]] = request.POST["choice"]
                notice = "Выбран черновик обращения. Слот открыт до подтверждения доступности."
            else:
                return HttpResponseBadRequest("Проверьте вариант обращения.")
            if request.headers.get("Accept") == "application/json" and (
                "choice" in request.POST or "clear_choice" in request.POST
            ):
                return JsonResponse({"choice": request.session.get("advice_" + selected["key"])})

        for item in advice:
            item["choice"] = request.session.get("advice_" + item["key"])
        covered_matches = {
            row.match_id for row in rows if row.match_id and reserves[row.slot_id] is not None
        }
        schedule = [
            (row, assignments[row.slot_id], reserves[row.slot_id],
             reserves[row.slot_id] is None and row.match_id not in covered_matches)
            for row in rows
        ]
        pending = [
            application for application in application_rows
            if application.role == "Voter" and application.status == "pending"
        ]
        # Preview each approval against the same automatic baseline.
        from copy import deepcopy

        previews = {}
        baseline = sum(map(len, auto_main.values()))
        baseline_matches = {
            r.match_id or r.slot_id for r in rows if auto_reserves[r.slot_id]
        }
        for application in pending:
            candidate_rows = deepcopy(rows)
            email = application.email.strip().lower()
            for candidate_row in candidate_rows:
                if email in rules.get(candidate_row.slot_id, ()):
                    continue
                if any(
                    window.start <= candidate_row.start and candidate_row.end <= window.end
                    if c.games is not None else window.id == candidate_row.slot_id
                    for window in application.available_windows
                ) and email not in candidate_row.judges:
                    candidate_row.judges.append(email)
            proposed = assign_judges(candidate_rows, ratings)
            proposed_reserve = assign_reserves(candidate_rows, proposed, ratings, max_per_match=limit)
            covered = {r.match_id or r.slot_id for r in rows if proposed_reserve[r.slot_id]}
            previews[application.pk] = (proposed, proposed_reserve, sum(map(len, proposed.values())) - baseline,
                                        len(covered) - len(baseline_matches))

        for index, (row, _, _, _) in enumerate(schedule, 1):
            row.shortage = max(0, row.required - len(assignments[row.slot_id]))
            row.anchor = f"slot-{index}"
            row.pending_applications = [
                application for application in pending
                if any(
                    window.start <= row.start and row.end <= window.end
                    if c.games is not None else window.id == row.slot_id
                    for window in application.available_windows
                )
            ]
            row.approval_suggestions = []
            for application in row.pending_applications:
                proposed, backup, main_gain, reserve_gain = previews[application.pk]
                key = row.slot_id
                if (len(proposed[key]) > len(auto_main[key]) or (backup[key] and not auto_reserves[key])) and (
                    (main_gain > 0 and reserve_gain >= 0) or (main_gain >= 0 and reserve_gain > 0)
                ):
                    row.approval_suggestions.append({
                        "application": application, "main_gain": main_gain, "reserve_gain": reserve_gain,
                    })
            row.advice_items = [item for item in advice if item["slot_id"] == row.slot_id]
        counts = [(ROLE_LABEL[role], sum(1 for r in regs if r.role == role and r.status in ("pending", "approved")))
                  for role in ROLE_LABEL]
    elif request.GET.get("export") == "h07":
        raise Http404("Соревнование не найдено")
    return render(request, "registration/organizer.html",
                  _ctx(comps=comps, c=c, schedule=schedule,
                       players=[a for a in application_rows if a.role == "Player" and a.status == "approved"],
                       advisers=[a for a in application_rows if a.role == "Adviser" and a.status == "approved"],
                       pending_count=sum(r.status == "pending" for r in application_rows),
                       problem_count=sum(len(main) < row.required or missing for row, main, _, missing in schedule),
                       has_saved=bool(c and had_saved), schedule_approved=bool(c and saved_schedule and saved_schedule.approved), applications=sorted(application_rows, key=lambda item: item.status != 'pending'), counts=counts, tab="organizer", advice=advice, explanation=explanation, active_advice=request.POST.get("case"), notice=notice, external=settings.USN_EXTERNAL_ADVICE))
