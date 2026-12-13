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
from .workflow import owned_applications, verified_profile, by_email, normalized_email, participant_email
from .confirmations import assignment_responses


ROLE_PRESENTATION = {
    "Player": ("sports", "Участвует в переговорных поединках, отборочных турах и финале."),
    "Adviser": ("groups", "Помогает игроку подготовиться к поединкам и скорректировать тактику."),
    "Voter": ("gavel", "Оценивает поединки и даёт обратную связь. При регистрации указывает удобные окна."),
    "Viewer": ("visibility", "Наблюдает за поединками и комментариями судей."),
}


def role_cards(roles):
    return [
        {"code": role, "label": ROLE_LABEL[role], "icon": ROLE_PRESENTATION[role][0],
         "description": ROLE_PRESENTATION[role][1]}
        for role in roles
    ]


def competition_detail(request, competition_id):
    competition = usn_client.get_competition(competition_id)
    if competition is None:
        raise Http404("Соревнование не найдено")
    try:
        roles = role_cards(available_roles(competition))
    except ConfigError as error:
        return render(request, "registration/competition_detail.html",
                      _ctx(c=competition, config_error=str(error), tab="participant"))
    deadlines = [role.closes_at for role in competition.roles if role.is_open]
    applications = owned_applications(request).filter(competition_id=competition.id).order_by("-created_at")
    return render(request, "registration/competition_detail.html", _ctx(
        c=competition, format=FORMAT_LABEL.get(competition.format, competition.format), roles=roles,
        registration_deadline=max(deadlines, default=None), applications=applications, tab="participant",
    ))


def _ctx(**kw):
    return {"use_mocks": settings.USN_USE_MOCKS, **kw}


def _valid_competitions():
    result = []
    for competition in usn_client.get_open_competitions():
        try:
            available_roles(competition)
        except ConfigError:
            continue
        result.append(competition)
    return result


def competition_list(request):
    """Шаг участника 1: список соревнований с открытой регистрацией."""
    comps = _valid_competitions()
    items = [{
        "c": c, "format": FORMAT_LABEL.get(c.format, c.format),
        "open_roles": ", ".join(ROLE_LABEL[r.role] for r in c.roles if r.is_open),
        "registration_open": any(r.is_open for r in c.roles),
    } for c in comps]
    return render(request, "registration/competition_list.html", _ctx(items=items, tab="participant",
                               formats={item["c"].format: item["format"] for item in items},
                               months=sorted({item["c"].starts_at.date().replace(day=1) for item in items})))


def register(request, competition_id, application_id=None):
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
    if application_id is not None:
        from django.shortcuts import get_object_or_404
        from django.utils import timezone

        editing = get_object_or_404(owned_applications(request), pk=application_id, competition_id=c.id, status="pending")
        if not roles:
            return HttpResponseBadRequest("Регистрация закрыта.")
        if request.method == "POST":
            if "about" not in request.POST:
                return HttpResponseBadRequest("Укажите дополнительную информацию.")
            if not Registration.objects.filter(pk=editing.pk, status="pending").update(
                about=request.POST["about"].strip(), updated_at=timezone.now(),
            ):
                return HttpResponseBadRequest("Заявка уже обработана организатором.")
            editing.refresh_from_db()
            if request.headers.get("Accept") == "application/json":
                from .demo_api import application_data
                return JsonResponse({"application": application_data(editing, c)}, status=201)
            return redirect("application_detail", pk=editing.pk)
        return render(request, "registration/register.html", _ctx(c=c, editing=editing, tab="participant"))
    errors, saved = [], None
    form = RegistrationForm(request.POST if request.method == "POST" else None, competition=c, roles=roles,
                            initial=verified_profile(request))
    if not settings.USN_USE_MOCKS:
        form.fields["email"].disabled = True
        form.initial["email"] = request.session["verified_email"]
    if request.method == "POST" and form.is_valid():
        data = form.to_data()
        email = normalized_email(data.profile.email)
        data.profile.email = email
        if not settings.USN_USE_MOCKS and participant_email(request) != email:
            return redirect("verify_email")
        if settings.USN_USE_MOCKS and participant_email(request) and email != participant_email(request):
            return HttpResponseBadRequest("Войдите с почтой, указанной в заявке.")
        mine = list(by_email(Registration.objects.filter(competition_id=c.id), email))
        errors = validate_registration(data, c, [r.to_data() for r in mine])
        if any(is_same_application(r.to_data(), data) for r in mine):
            errors.append("Такая заявка уже подана. Изменить её после отправки нельзя через повторную подачу.")
        if not errors:
            fields = Registration.fields_from_data(data)
            saved = Registration.objects.create(**fields)
            if saved and settings.USN_USE_MOCKS and saved.pk not in request.session.get("demo_ids", []):
                request.session["demo_ids"] = [*request.session.get("demo_ids", []), saved.pk]
    elif request.method == "POST":
        errors = [f"{form.fields[f].label}: {', '.join(e)}" for f, e in form.errors.items()]
    if request.method == "POST" and request.headers.get("Accept") == "application/json":
        if saved:
            from .demo_api import application_data
            return JsonResponse({"application": application_data(saved, c)}, status=201)
        return JsonResponse({"error": " ".join(errors)}, status=400)
    return render(request, "registration/register.html",
                  _ctx(c=c, form=form, errors=errors, saved=saved, roles=role_cards(roles),
                       selected_windows=[slot for slot in c.judge_slots if saved and slot.id in saved.judge_slot_ids],
                       tab="participant"))


from django.contrib.auth.decorators import login_required, permission_required
from django.views.decorators.cache import never_cache
from django.http import HttpResponseBadRequest
from assignment.advisor import fingerprint, recommendations, rank_options, fallback_advice


@never_cache
@login_required
@permission_required("registration.view_registration", raise_exception=True)
def organizer_competitions(request):
    from django.db.models import Count, Q

    totals = {
        row["competition_id"]: row for row in Registration.objects.values("competition_id")
        .annotate(total=Count("pk"), pending=Count("pk", filter=Q(status="pending")),
                  approved=Count("pk", filter=Q(status="approved")))
    }
    items = [
        {"c": competition, "format": FORMAT_LABEL.get(competition.format, competition.format),
         "totals": totals.get(competition.id), "registration_open": any(role.is_open for role in competition.roles)}
        for competition in _valid_competitions()
    ]
    return render(request, "registration/organizer_competitions.html", _ctx(items=items))


@never_cache
@login_required
@permission_required("registration.view_registration", raise_exception=True)
def organizer(request):
    """Карта доступности, жадная расстановка и выгрузка H-07."""
    comps = _valid_competitions()
    selected = request.GET.get("competition") or (comps[0].id if comps else "")
    c = next((x for x in comps if x.id == selected), None)
    schedule, counts, advice, regs = [], [], [], []
    application_rows = []
    notice = ""
    explanation = None
    analysis_error = ""
    priorities = []
    gaps = []
    focus = None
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

        manual_main = {key: list(value) for key, value in (saved_schedule.manual_main if saved_schedule else {}).items()}
        manual_reserves = dict(saved_schedule.manual_reserves) if saved_schedule else {}
        # A withdrawn/invalidated judge or removed game cannot be assigned even manually.
        available_by_game = {row.slot_id: set(row.judges) for row in rows}
        original_locks = (manual_main, manual_reserves)
        manual_main = {key: [email for email in emails if email in available_by_game[key]]
                       for key, emails in manual_main.items() if key in available_by_game}
        manual_reserves = {key: email for key, email in manual_reserves.items()
                           if email in available_by_game.get(key, set())}
        invalidated_locks = original_locks != (manual_main, manual_reserves)
        locked_main = {row.slot_id: manual_main.get(row.slot_id, []) for row in rows}
        locked_reserves = {row.slot_id: manual_reserves.get(row.slot_id) for row in rows}
        lock_conflict = not valid(locked_main, locked_reserves)
        if not lock_conflict:
            assignments = assign_judges(rows, ratings, fixed_main=locked_main, fixed_reserves=locked_reserves)
            reserves = assign_reserves(rows, assignments, ratings, max_per_match=limit, fixed_reserves=locked_reserves)
        auto_main, auto_reserves = assignments, reserves
        had_saved = saved_schedule is not None
        if invalidated_locks:
            notice = "Часть ручных назначений недоступна вследствие изменения заявок или расписания. Остальные сохранены."
        if lock_conflict:
            notice = "Ручное назначение конфликтует с текущей доступностью. Исправьте состав перед пересчётом."
        if saved_schedule:
            if valid(saved_schedule.assignments, saved_schedule.reserves):
                assignments, reserves = saved_schedule.assignments, saved_schedule.reserves
            else:
                saved_schedule = None
                if not notice:
                    notice = "Сохранённый состав конфликтует с текущей доступностью. Показан новый черновик."
        action = request.POST.get("schedule_action")
        if request.method == "POST" and action in {"edit", "approve", "rebuild", "move"}:
            if not request.user.has_perm("registration.change_registration"):
                from django.core.exceptions import PermissionDenied
                raise PermissionDenied
            if not rows:
                return HttpResponseBadRequest("Нет игр для сохранения.")
            if action == "rebuild":
                if lock_conflict:
                    return HttpResponseBadRequest("Ручные назначения конфликтуют с доступностью. Исправьте их перед пересчётом.")
                if had_saved and request.POST.get("confirm_rebuild") != "yes":
                    return HttpResponseBadRequest("Подтвердите пересчёт состава.")
                assignments, reserves = auto_main, auto_reserves
            if action == "edit":
                slot = request.POST.get("slot")
                if slot not in assignments:
                    return HttpResponseBadRequest("Игра не найдена.")
                new_main = request.POST.getlist("main")
                new_reserve = request.POST.get("reserve") or None
                manual_main[slot] = list(new_main)
                if new_reserve:
                    manual_reserves[slot] = new_reserve
                else:
                    manual_reserves.pop(slot, None)
                assignments[slot] = new_main
                reserves[slot] = new_reserve
            if action == "move":
                source = request.POST.get("slot")
                target = request.POST.get("destination")
                email = request.POST.get("email", "")
                if source not in assignments or target not in assignments or not email:
                    return HttpResponseBadRequest("Игра или судья не найдены.")
                if email in assignments[source]:
                    assignments[source].remove(email)
                elif reserves[source] == email:
                    reserves[source] = None
                else:
                    return HttpResponseBadRequest("Назначение изменилось. Обновите страницу.")
                manual_main[source] = list(assignments[source])
                if reserves[source]:
                    manual_reserves[source] = reserves[source]
                else:
                    manual_reserves.pop(source, None)
                if request.POST.get("reserve") == "yes":
                    if reserves[target]:
                        return HttpResponseBadRequest("Резерв уже занят. Используйте замену.")
                    reserves[target] = email
                    manual_reserves[target] = email
                else:
                    assignments[target].append(email)
                    manual_main[target] = list(assignments[target])
            if not valid(assignments, reserves):
                return HttpResponseBadRequest("Проверьте доступность, пересечения и размер коллегии.")
            previous = SavedSchedule.objects.filter(competition_id=c.id).first()
            draft = SavedSchedule(competition_id=c.id, assignments=assignments, reserves=reserves,
                                  manual_main=manual_main, manual_reserves=manual_reserves)
            active_keys = {entry["key"] for entry in assignment_responses(c, draft)}
            responses = {key: value for key, value in (previous.responses if previous else {}).items() if key in active_keys}
            reminders = {key: value for key, value in (previous.reminders if previous else {}).items() if key in active_keys}
            SavedSchedule.objects.update_or_create(
                competition_id=c.id,
                defaults=dict(assignments=assignments, reserves=reserves, approved=action == "approve",
                              manual_main=manual_main, manual_reserves=manual_reserves, responses=responses, reminders=reminders),
            )
            return redirect(request.path + "?" + urlencode({"competition": c.id}) + "#allocation")
        if request.GET.get("export") == "h07":
            try:
                payload = h07_payload(c.id, rows, assignments, ratings, reserves=reserves)
            except ValueError as error:
                return JsonResponse({"error": str(error)}, status=400)
            response = JsonResponse(payload, safe=False, json_dumps_params={"ensure_ascii": False})
            response["Cache-Control"] = "no-store"
            response["Content-Disposition"] = 'attachment; filename="h07_cases.json"'
            return response
        history = dict(getattr(settings, "USN_JUDGE_HISTORY", {}).get(c.id, {}))
        for email in Registration.objects.filter(role="Voter", status="approved").exclude(
            competition_id=c.id
        ).values_list("email", flat=True):
            history.setdefault(email.lower(), None)
        advice = recommendations(rows, assignments, reserves, regs, ratings, history, rules)
        names = {}
        for person in Registration.objects.filter(role="Voter").order_by("-updated_at"):
            name = f"{person.first_name} {person.last_name}".strip()
            if name:
                names.setdefault(normalized_email(person.email), name)
        for item in advice:
            item["key"] = fingerprint([c.id, item["key"], assignments, reserves])
            for option in item["options"]:
                option["name"] = names.get(normalized_email(option["email"]), "")
            item["fallback"] = fallback_advice(item)
        if request.method == "POST" and action != "explain":
            selected = next((item for item in advice if item["key"] == request.POST.get("case")), None)
            if selected is None:
                return HttpResponseBadRequest("Расстановка изменилась. Обновите страницу.")
            if request.POST.get("rank") and settings.USN_EXTERNAL_ADVICE:
                selected["rank_notice"] = rank_options(selected)
            elif request.POST.get("clear_choice") and request.session.get(
                "advice_" + selected["key"]
            ) == request.POST["clear_choice"]:
                request.session.pop("advice_" + selected["key"])
                notice = "Отметка для связи снята."
            elif request.POST.get("choice") in [o["key"] for o in selected["options"]]:
                request.session["advice_" + selected["key"]] = request.POST["choice"]
                notice = "Выбран черновик обращения. Назначение не изменилось. Дождитесь согласия судьи."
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

        all_rows = deepcopy(rows)
        previews = {}
        baseline = sum(map(len, auto_main.values()))
        baseline_matches = {
            r.match_id or r.slot_id for r in rows if auto_reserves[r.slot_id]
        }
        for application in pending:
            candidate_rows = deepcopy(rows)
            email = application.email.strip().lower()
            for candidate_row, combined in zip(candidate_rows, all_rows):
                if email in rules.get(candidate_row.slot_id, ()):
                    continue
                if any(
                    window.start <= candidate_row.start and candidate_row.end <= window.end
                    if c.games is not None else window.id == candidate_row.slot_id
                    for window in application.available_windows
                ) and email not in candidate_row.judges:
                    candidate_row.judges.append(email)
                    if email not in combined.judges:
                        combined.judges.append(email)
            proposed = assign_judges(candidate_rows, ratings, fixed_main=locked_main if not lock_conflict else None, fixed_reserves=locked_reserves if not lock_conflict else None)
            proposed_reserve = assign_reserves(candidate_rows, proposed, ratings, max_per_match=limit, fixed_reserves=locked_reserves if not lock_conflict else None)
            covered = {r.match_id or r.slot_id for r in rows if proposed_reserve[r.slot_id]}
            previews[application.pk] = (proposed, proposed_reserve, sum(map(len, proposed.values())) - baseline,
                                        len(covered) - len(baseline_matches))

        all_main = assign_judges(all_rows, ratings, fixed_main=locked_main if not lock_conflict else None, fixed_reserves=locked_reserves if not lock_conflict else None)
        all_backup = assign_reserves(all_rows, all_main, ratings, max_per_match=limit, fixed_reserves=locked_reserves if not lock_conflict else None)
        covered_after = {r.match_id or r.slot_id for r in rows if all_backup[r.slot_id]}
        for index, (row, _, _, _) in enumerate(schedule, 1):
            row.needs_backup = (row.match_id or row.slot_id) not in covered_after
            row.windows = [w for w in c.judge_slots if w.start <= row.start and row.end <= w.end]
            row.reserve_missing = reserves[row.slot_id] is None and row.match_id not in covered_matches
            row.projected = len(all_main[row.slot_id])
            row.remaining = max(0, row.required - len(all_main[row.slot_id]))
            row.shortage = max(0, row.required - len(assignments[row.slot_id]))
            row.anchor = f"slot-{index}"
            row.pending_applications = [
                application for application in pending
                if application.email.strip().lower() not in rules.get(row.slot_id, ())
                and any(
                    window.start <= row.start and row.end <= window.end
                    if c.games is not None else window.id == row.slot_id
                    for window in application.available_windows
                )
            ]
            row.advice_items = [item for item in advice if item["slot_id"] == row.slot_id]
        from .forecast import group_games
        gaps = group_games([r for r in rows if r.remaining or r.needs_backup], forecast=True)
        for application in pending:
            proposed, backup, main_gain, reserve_gain = previews[application.pk]
            if min(main_gain, reserve_gain) < 0 or main_gain + reserve_gain == 0:
                continue
            improved = [r for r in rows if len(proposed[r.slot_id]) > len(auto_main[r.slot_id])
                        or (backup[r.slot_id] and not auto_reserves[r.slot_id])]
            priorities.append(dict(application=application, main=main_gain, reserve=reserve_gain,
                                   games=improved, one_each=bool(main_gain) and all(
                                       len(proposed[r.slot_id]) == len(auto_main[r.slot_id]) + 1
                                       for r in improved) and len(improved) == main_gain,
                                   periods=group_games(improved), rating=ratings.get(application.email.strip().lower())))
        priorities.sort(key=lambda p: (-p["main"], -p["reserve"], p["application"].pk))
        if action == "explain" and settings.USN_EXTERNAL_ADVICE:
            from assignment.brief import choose_focus
            explanation = choose_focus(priorities, rows, advice)
            if not explanation:
                analysis_error = "Не удалось получить проверенный ответ ИИ. Попробуйте ещё раз. Расстановка не изменилась."
        if priorities:
            focus = priorities[0]
            priorities = [p for p in priorities if p is not focus]
        counts = [(ROLE_LABEL[role], sum(1 for r in regs if r.role == role and r.status in ("pending", "approved")))
                  for role in ROLE_LABEL]
    elif request.GET.get("export") == "h07":
        raise Http404("Соревнование не найдено")
    if request.headers.get("Accept") == "application/json":
        if c is None:
            raise Http404("Соревнование не найдено")
        from .demo_api import organizer_schedule
        return organizer_schedule(
            c, schedule, assignment_responses(c, saved_schedule), advice, ratings,
            explanation, analysis_error, bool(saved_schedule and saved_schedule.approved), had_saved, notice,
            manual_main, manual_reserves,
        )
    return render(request, "registration/organizer.html",
                  _ctx(comps=comps, c=c, schedule=schedule,
                       confirmation_rows=assignment_responses(c, saved_schedule) if c and saved_schedule else [],
                       players=[a for a in application_rows if a.role == "Player" and a.status == "approved"],
                       advisers=[a for a in application_rows if a.role == "Adviser" and a.status == "approved"],
                       pending_count=sum(r.status == "pending" for r in application_rows),
                       problem_count=sum(len(main) < row.required or missing for row, main, _, missing in schedule),
                       has_saved=bool(c and had_saved), schedule_approved=bool(c and saved_schedule and saved_schedule.approved), applications=sorted(application_rows, key=lambda item: item.status != 'pending'), counts=counts, tab="organizer", advice=advice, priorities=priorities, focus=focus, analysis_error=analysis_error, gaps=gaps, explanation=explanation, active_advice=request.POST.get("case"), notice=notice, external=settings.USN_EXTERNAL_ADVICE))
