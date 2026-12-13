"""Presentation data for the AI Studio interface, backed by the USN workflows."""

from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.forms import AuthenticationForm
from django.contrib.auth.decorators import permission_required
from django.core.mail import EmailMessage, get_connection
from django.utils import timezone
from django.utils.dateparse import parse_datetime
from django.http import FileResponse, Http404, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET, require_POST

from . import usn_client, workflow
from .domain.types import FORMAT_LABEL, ROLE_LABEL
from .views import _valid_competitions, role_cards
from .domain.rules import available_roles
from .models import Registration, SavedSchedule
from .confirmations import assignment_responses


APPLICATION_STATUS = {"pending": "На рассмотрении", "approved": "Принята",
                      "rejected": "Отклонена", "cancelled": "Отменена"}


def game_label(start, end):
    return f"{start:%d.%m.%Y %H:%M}–{end:%H:%M} UTC"


def competition_data(competition):
    roles = role_cards(available_roles(competition))
    deadlines = [role.closes_at for role in competition.roles if role.is_open]
    deadline = max(deadlines).strftime("%d.%m.%Y %H:%M UTC") if deadlines else ""
    return {
        "id": competition.id, "title": competition.title, "shortTitle": competition.title,
        "format": competition.format, "formatLabel": FORMAT_LABEL.get(competition.format, competition.format).capitalize(),
        "month": competition.starts_at.strftime("%Y-%m"), "isOpen": bool(roles),
        "statusLabel": "Регистрация открыта" if roles else "Регистрация закрыта",
        "description": competition.description, "fullDescription": competition.description,
        "dates": f"{competition.starts_at:%d.%m.%Y}–{competition.ends_at:%d.%m.%Y}"
        if competition.starts_at.date() != competition.ends_at.date() else f"{competition.starts_at:%d.%m.%Y}",
        "timeRange": f"{competition.starts_at:%H:%M}–{competition.ends_at:%H:%M} UTC",
        "location": competition.location or "Место уточняется", "deadlineText": f"Приём заявок до {deadline}" if deadline else "",
        "deadlineShort": deadline or "—",
        "roles": [{"id": role["code"], "role": role_name(competition, role["code"]),
                   "badgeText": "Регистрация открыта", "badgeTone": "neutral",
                   "description": role["description"], "icon": role["icon"]} for role in roles],
        "judgeSlots": [{"id": slot.id, "label": game_label(slot.start, slot.end), "subtitle": "Окно доступности",
                        "urgent": False} for slot in competition.judge_slots],
        "panels": [],
    }


def role_name(competition, role):
    return "Игрок (пара)" if competition and competition.format == "team" and role == "Player" else ROLE_LABEL[role]


def profile(application=None, email="", source=None):
    fields = {"lastName": "last_name", "firstName": "first_name", "email": "email",
              "country": "country", "city": "city", "club": "club", "position": "position", "company": "company", "phone": "phone",
              "middleName": "middle_name"}
    source = source or {}
    return {key: (email or getattr(application, field, "")) if key == "email"
            else (source.get(field) or getattr(application, field, ""))
            for key, field in fields.items()}


def application_data(application, competition, schedule=None, organizer=False):
    titles = competition.title if competition else application.competition_id
    by_id = {slot.id: game_label(slot.start, slot.end) for slot in competition.judge_slots} if competition else {}
    item = {
        "id": str(application.pk), "competitionId": application.competition_id,
        "role": role_name(competition, application.role), "status": APPLICATION_STATUS[application.status],
        "submittedAt": application.created_at.strftime("%d.%m.%Y %H:%M UTC"),
        "slots": [by_id.get(slot, slot) for slot in application.judge_slot_ids],
        "partnerName": application.team_partner_email, "playerToSecond": application.advised_player_email,
        "additionalInfo": application.about,
    }
    if organizer:
        return item | {
            "applicantName": f"{application.first_name} {application.last_name}", "email": application.email,
            "phone": application.phone, "cityClub": " • ".join(filter(None, (application.city, application.club))),
            "positionCompany": " • ".join(filter(None, (application.position, application.company))),
        }
    assignments = []
    if application.status == "approved" and application.role == "Voter":
        assignments = [{"key": row["key"], "assignedTime": game_label(row["game"].start, row["game"].end),
                        "panel": f'Игра №{row["game"].match_id or row["game"].id} · {row["position"]}',
                        "confirmationStatus": row["status"]}
                       for row in assignment_responses(competition, schedule, application.email)]
    return item | {
        "competitionTitle": titles, "competitionShortTitle": titles, "profileSnapshot": profile(application),
        "deadlineOpen": application.status == "pending" and bool(competition and any(role.is_open for role in competition.roles)),
        "slotIds": application.judge_slot_ids, "statusNote": application.get_status_display(),
        "judgeSchedules": assignments, "judgeSchedule": assignments[0] if assignments else None,
    }


@never_cache
@require_GET
def demo(request):
    build = settings.BASE_DIR / "registration" / "static" / "usn-demo" / "index.html"
    if not build.is_file():
        raise Http404("Фронтенд демо не собран. Выполните npm ci и npm run build в frontend.")
    return FileResponse(build.open("rb"), content_type="text/html; charset=utf-8")


@never_cache
@require_GET
def state(request):
    competitions = _valid_competitions()
    by_id = {competition.id: competition for competition in competitions}
    organizer = request.user.has_perm("registration.view_registration")
    email = workflow.participant_email(request)
    applications = list(workflow.owned_applications(request).order_by("-created_at"))
    schedules = {row.competition_id: row for row in SavedSchedule.objects.filter(
        competition_id__in={app.competition_id for app in applications},
    )}
    organizer_applications = Registration.objects.filter(competition_id__in=by_id).order_by("-created_at") if (
        organizer and request.user.has_perm("registration.change_registration")
    ) else []
    source_profile = workflow.verified_profile(request)
    return JsonResponse({
        "csrf": get_token(request), "demoMode": settings.USN_USE_MOCKS,
        "userRole": "organizer" if organizer else ("participant" if email else None),
        "organizerName": (request.user.get_full_name() or request.user.get_username()) if organizer else "",
        "profile": profile(applications[0] if applications else None, email, source_profile),
        "competitions": [competition_data(competition) for competition in competitions],
        "participantApplications": [application_data(app, by_id.get(app.competition_id),
                                    schedules.get(app.competition_id)) for app in applications],
        "organizerApplications": [application_data(app, by_id.get(app.competition_id), organizer=True)
                                  for app in organizer_applications],
        "canChange": organizer and request.user.has_perm("registration.change_registration"),
        "externalAdvice": settings.USN_EXTERNAL_ADVICE,
    })


@require_POST
def enter(request):
    if not settings.USN_USE_MOCKS:
        return JsonResponse({"error": "Подтвердите почту через USN."}, status=400)
    form = workflow.EmailForm(request.POST)
    if not form.is_valid():
        return JsonResponse({"error": "Укажите корректный email."}, status=400)
    email = workflow.normalized_email(form.cleaned_data["email"])
    if workflow.participant_email(request) != email:
        request.session.pop("demo_ids", None)
    request.session.cycle_key()
    request.session["demo_email"] = email
    return JsonResponse({"ok": True})


@never_cache
@require_POST
def enter_organizer(request):
    form = AuthenticationForm(request, data=request.POST)
    if not form.is_valid() or not form.get_user().has_perm("registration.view_registration"):
        return JsonResponse({"error": "Проверьте имя пользователя и пароль организатора."}, status=400)
    login(request, form.get_user())
    return JsonResponse({"ok": True})


@require_POST
def leave(request):
    logout(request)
    return JsonResponse({"ok": True})


@never_cache
@require_POST
@permission_required("registration.change_registration", raise_exception=True)
def remind(request, competition_id):
    competition = usn_client.get_competition(competition_id)
    schedule = SavedSchedule.objects.filter(competition_id=competition_id).first()
    if not competition or not schedule:
        return JsonResponse({"error": "Сначала сохраните черновик распределения."}, status=400)
    assignment = request.POST.get("assignment")
    bulk = request.POST.get("bulk") == "yes"
    pending = [
        row for row in assignment_responses(competition, schedule)
        if row["status"] == "Ожидает подтверждения" and (bulk or assignment == row["key"])
    ]
    if not pending:
        return JsonResponse({"error": "Нет назначений, ожидающих подтверждения."}, status=400)
    approved_voters = {
        email.casefold() for email in Registration.objects.filter(
            competition_id=competition_id, role="Voter", status="approved",
        ).values_list("email", flat=True)
    }
    by_recipient = {}
    for row in pending:
        if row["email"].casefold() in approved_voters:
            by_recipient.setdefault(row["email"], []).append(row)
    if not by_recipient:
        return JsonResponse({"error": "Подходящих заявок судей нет."}, status=400)

    connection = get_connection(
        backend="django.core.mail.backends.locmem.EmailBackend" if settings.USN_USE_MOCKS else None,
    )
    sent = 0
    failed = 0
    for email, rows in by_recipient.items():
        lines = "\n".join(f'Игра №{row["game"].match_id or row["game"].id} · '
                          f'{game_label(row["game"].start, row["game"].end)} · {row["position"]}'
                          for row in rows)
        message = EmailMessage(
            f"Подтвердите назначение — {competition.title}",
            f"Здравствуйте! В вашей заявке доступны назначения:\n{lines}\n\n"
            "Откройте раздел «Мои заявки» на платформе USN и подтвердите участие или сообщите об отказе.",
            settings.DEFAULT_FROM_EMAIL, [email], connection=connection,
        )
        try:
            if not message.send():
                failed += 1
                continue
        except (OSError, ValueError):
            failed += 1
            continue
        sent += 1
        for row in rows:
            schedule.reminders[row["key"]] = timezone.now().isoformat()
        schedule.save(update_fields=["reminders"])
    return JsonResponse({"sent": sent, "failed": failed, "demo": settings.USN_USE_MOCKS})


def organizer_schedule(competition, schedule, approvals, advice, ratings, explanation, error, approved, has_saved, notice="", manual_main=None, manual_reserves=None):
    responses = {(entry["game"].id, entry["email"], entry["position"]): entry["status"]
                 for entry in approvals}
    review = {(entry["game"].id, entry["email"], entry["position"]): {
        "key": entry["key"],
        "reminderSentAt": parse_datetime(entry["reminder_sent_at"]).strftime("%d.%m.%Y %H:%M UTC")
        if entry["reminder_sent_at"] else "",
    } for entry in approvals}
    result = []
    for row, main, reserve, missing in schedule:
        result.append({
            "id": row.slot_id, "panel": f"Игра №{row.match_id or row.slot_id}",
            "slot": game_label(row.start, row.end), "required": row.required, "available": row.available,
            "eligible": row.judges, "main": list(main), "reserve": reserve, "reserveMissing": missing,
            "manualMain": (manual_main or {}).get(row.slot_id, []),
            "manualReserve": (manual_reserves or {}).get(row.slot_id),
            "review": {email: review.get((row.slot_id, email, "Основной судья")) for email in main}
            | ({reserve: review.get((row.slot_id, reserve, "Резерв"))} if reserve else {}),
            "responses": {email: responses.get((row.slot_id, email, "Основной судья"), "Ожидает подтверждения")
                          for email in main} | ({reserve: responses.get((row.slot_id, reserve, "Резерв"),
                                                                         "Ожидает подтверждения")} if reserve else {}),
        })
    insight = None
    if explanation:
        application = explanation.get("application")
        game = explanation.get("game")
        risk = explanation.get("risk")
        insight = {
            "applicationId": str(application.pk) if application else None,
            "applicationName": f"{application.first_name} {application.last_name}" if application else "",
            "main": explanation.get("main", 0), "reserve": explanation.get("reserve", 0),
            "game": game.match_id or game.slot_id if game else None,
            "gameId": game.slot_id if game else None,
            "risk": {"game": risk.match_id or risk.slot_id, "remaining": risk.remaining} if risk else None,
        }
    return JsonResponse({
        "games": result, "approved": approved, "hasSaved": has_saved, "ratings": ratings,
        "insight": insight, "analysisError": error, "notice": notice,
        "actions": [{"game": item["slot_id"], "key": item["key"], "role": item["role"],
                     "choice": item["choice"], "problem": item["problem"],
                     "aiAction": item.get("ai_action"), "aiOption": item.get("ai_option"),
                     "fallback": item["fallback"],
                     "error": item.get("rank_notice", "") if not any(o.get("reason") for o in item["options"]) else "",
                     "options": [
                         {"key": option["key"], "email": option.get("email", ""), "name": option.get("name", ""),
                          "text": option.get("message", ""), "basis": option.get("basis", ""), "reason": option.get("reason", "")} for option in item["options"]
                     ]} for item in advice],
    })
