from django.conf import settings
from django.http import Http404, JsonResponse
from django.shortcuts import render

from assignment.solver import assign_judges, assign_reserves, h07_payload

from . import usn_client
from .domain.availability import judge_availability
from .domain.rules import ConfigError, available_roles, is_same_application, validate_registration
from .domain.types import FORMAT_LABEL, ROLE_LABEL
from .forms import RegistrationForm
from .models import Registration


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

    errors, saved = [], None
    form = RegistrationForm(request.POST or None, competition=c, roles=roles)
    if request.method == "POST" and form.is_valid():
        data = form.to_data()
        email = data.profile.email.lower()
        mine = list(Registration.objects.filter(competition_id=c.id, email__iexact=email))
        errors = validate_registration(data, c, [r.to_data() for r in mine])
        if not errors:
            existing = next((r for r in mine if is_same_application(r.to_data(), data)), None)
            if existing:  # повторная регистрация = обновление той же заявки (критерий 8)
                for k, v in Registration.fields_from_data(data).items():
                    setattr(existing, k, v)
                existing.save()
                saved = existing
            else:
                saved = Registration.objects.create(**Registration.fields_from_data(data))
            usn_client.submit_registration(data)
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
    schedule, counts, advice = [], [], []
    notice = ""
    if c:
        regs = [r.to_data() for r in Registration.objects.filter(competition_id=c.id)]
        rows = judge_availability(c, regs)
        ratings = {
            email.strip().lower(): score
            for email, score in getattr(settings, "USN_JUDGE_RATINGS", {}).items()
        }
        rules = getattr(settings, "USN_JUDGE_RULES", {}).get(c.id, {})
        for row in rows:
            excluded = set(rules.get(row.slot_id, []))
            row.judges = [email.lower() for email in row.judges if email.lower() not in excluded]
            row.available = len(set(row.judges))
        assignments = assign_judges(rows, ratings)
        reserves = assign_reserves(rows, assignments, ratings, max_per_match=3 if c.format == "classic" else 1)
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
        if request.method == "POST":
            selected = next((item for item in advice if item["key"] == request.POST.get("case")), None)
            if selected is None:
                return HttpResponseBadRequest("Расстановка изменилась. Обновите страницу.")
            if request.POST.get("rank") and settings.USN_EXTERNAL_ADVICE:
                notice = rank_options(selected)
            elif request.POST.get("choice") in [o["key"] for o in selected["options"]]:
                request.session["advice_" + selected["key"]] = request.POST["choice"]
                notice = "Выбран черновик обращения. Слот открыт до подтверждения доступности."
            else:
                return HttpResponseBadRequest("Проверьте вариант обращения.")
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
        counts = [(ROLE_LABEL[role], sum(1 for r in regs if r.role == role and r.status != "withdrawn"))
                  for role in ROLE_LABEL]
    elif request.GET.get("export") == "h07":
        raise Http404("Соревнование не найдено")
    return render(request, "registration/organizer.html",
                  _ctx(comps=comps, c=c, schedule=schedule, counts=counts, tab="organizer", advice=advice, notice=notice, external=settings.USN_EXTERNAL_ADVICE))
