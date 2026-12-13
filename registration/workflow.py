import secrets
import time

from django import forms
from django.conf import settings
from django.contrib.auth.decorators import permission_required
from django.core.mail import send_mail
from django.db import transaction
from django.db.models.functions import Lower, Trim
from django.http import HttpResponseBadRequest, JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils.crypto import constant_time_compare, salted_hmac
from django.views.decorators.http import require_POST

from . import usn_api
from .models import Registration, SavedSchedule, USNParticipant
from .confirmations import assignment_responses


class EmailForm(forms.Form):
    email = forms.EmailField(label="Почта USN")


def normalized_email(value):
    return str(value or "").strip().lower()


def by_email(queryset, email):
    return queryset.annotate(normalized_address=Lower(Trim("email"))).filter(
        normalized_address=normalized_email(email)
    )


def participant_email(request):
    key = "demo_email" if settings.USN_USE_MOCKS else "verified_email"
    return normalized_email(request.session.get(key))


def profile_from_api(participant):
    """Only fields supported by the registration form."""
    profile = {field: str(participant.get(field) or "") for field in Registration.PROFILE_FIELDS}
    profile["telegram"] = str(participant.get("telegram_username") or profile["telegram"])
    return profile


def verified_profile(request):
    email = participant_email(request)
    if not email:
        return {}
    participant = by_email(USNParticipant.objects.all(), email).first()
    if participant and not participant.profile and not settings.USN_USE_MOCKS:
        try:
            data = usn_api.participant_by_email(email)
            if data and data.get("id") == participant.external_id and normalized_email(data.get("email")) == email:
                participant.profile = profile_from_api(data)
                participant.save(update_fields=["profile"])
        except (OSError, ValueError, KeyError):
            pass
    return participant.profile if participant else {}


def digest(email, code):
    return salted_hmac("usn-email-code", f"{email}:{code}", algorithm="sha256").hexdigest()


def verify_email(request):
    if settings.USN_USE_MOCKS:
        return redirect("my_applications")
    form = EmailForm(request.POST or None)
    challenge = request.session.get("email_challenge", {})
    message = ""
    if request.method == "POST" and form.is_valid():
        email = normalized_email(form.cleaned_data["email"])
        now = int(time.time())
        code = request.POST.get("code", "").strip()
        if code:
            if challenge.get("email") == email and challenge.get("expires", 0) > now and challenge.get("attempts", 0) < 5:
                challenge["attempts"] += 1
                request.session["email_challenge"] = challenge
                if constant_time_compare(digest(email, code), challenge["digest"]):
                    if by_email(USNParticipant.objects.all(), email).exclude(
                        external_id=challenge["participant_id"]
                    ).exists():
                        return HttpResponseBadRequest("Проверьте привязку почты в USN.")
                    participant, _ = USNParticipant.objects.get_or_create(
                        external_id=challenge["participant_id"], defaults={"email": email}
                    )
                    if normalized_email(participant.email) != email:
                        return HttpResponseBadRequest("Почта участника изменилась. Обратитесь к организатору.")
                    participant.profile = challenge.get("profile", {})
                    participant.save(update_fields=["profile"])
                    request.session.pop("email_challenge", None)
                    request.session.cycle_key()
                    request.session["verified_email"] = email
                    destination = request.session.pop("registration_return", "competition_list")
                    if request.headers.get("Accept") == "application/json":
                        return JsonResponse({"verified": True})
                    return redirect(destination)
            message = "Код неверен или истёк."
        elif now - request.session.get("email_last_sent", 0) < 60:
            message = "Повторите через минуту."
        else:
            request.session["email_last_sent"] = now
            message = "Если адрес зарегистрирован в USN, на него придёт код."
            try:
                participant = usn_api.participant_by_email(email)
                if participant and participant.get("id") and normalized_email(participant.get("email")) == email:
                    code = f"{secrets.randbelow(1000000):06d}"
                    send_mail("Код подтверждения USN", code, settings.DEFAULT_FROM_EMAIL, [email])
                    request.session["email_challenge"] = {
                        "email": email, "participant_id": participant["id"], "digest": digest(email, code),
                        "expires": now + 600, "attempts": 0,
                        "profile": profile_from_api(participant),
                    }
            except (OSError, ValueError, KeyError):
                message = "Сервис подтверждения временно недоступен."
    if request.headers.get("Accept") == "application/json":
        return JsonResponse({"verified": False, "message": message or "Введите корректный адрес почты."})
    return render(request, "registration/verify.html", {"form": form, "message": message})


@require_POST
@permission_required("registration.change_registration", raise_exception=True)
def decide_application(request, pk):
    decision = request.POST.get("status")
    if decision not in {"approved", "rejected"}:
        return HttpResponseBadRequest("Недопустимое решение.")
    pending = Registration.objects.filter(pk=pk, status="pending")
    competition_id = pending.values_list("competition_id", flat=True).first()
    if not pending.update(status=decision):
        return HttpResponseBadRequest("Заявка уже обработана или отсутствует.")
    from urllib.parse import urlencode
    from django.urls import reverse
    anchor = request.POST.get("return_slot", "")
    if not (anchor.startswith("slot-") and anchor[5:].isascii() and anchor[5:].isdigit()):
        anchor = "applications"
    return redirect(reverse("organizer") + "?" + urlencode({"competition": competition_id}) + "#" + anchor)


@require_POST
def cancel_application(request, pk):
    if not owned_applications(request).filter(
        pk=pk, status="pending"
    ).update(status="cancelled"):
        return HttpResponseBadRequest("Заявка недоступна для отмены.")
    return redirect("my_applications")


def owned_applications(request):
    email = participant_email(request)
    if email:
        return by_email(Registration.objects.all(), email)
    if settings.USN_USE_MOCKS:
        # Legacy registration form without a demo login.
        return Registration.objects.filter(pk__in=request.session.get("demo_ids", []))
    return Registration.objects.none()


def application_detail(request, pk):
    from .usn_client import get_competition

    application = get_object_or_404(owned_applications(request), pk=pk)
    competition = get_competition(application.competition_id)
    slots = competition.judge_slots if competition else []
    scheduled = SavedSchedule.objects.filter(competition_id=application.competition_id).first()
    return render(request, "registration/application_detail.html", {
        "application": application, "competition": competition,
        "slots": [slot for slot in slots if slot.id in application.judge_slot_ids],
        "assignments": assignment_responses(competition, scheduled, application.email)
        if application.role == "Voter" and application.status == "approved" else [],
        "use_mocks": settings.USN_USE_MOCKS,
    })


@require_POST
@transaction.atomic
def respond_to_assignment(request, pk):
    from .usn_client import get_competition

    application = get_object_or_404(owned_applications(request), pk=pk, role="Voter", status="approved")
    decision = request.POST.get("decision")
    if decision not in {"confirmed", "declined"}:
        return HttpResponseBadRequest("Недопустимый ответ.")
    competition = get_competition(application.competition_id)
    schedule = SavedSchedule.objects.select_for_update().filter(competition_id=application.competition_id).first()
    assignment = next((row for row in assignment_responses(competition, schedule, application.email)
                       if row["key"] == request.POST.get("assignment")), None)
    if not assignment:
        return HttpResponseBadRequest("Назначение изменилось. Обновите заявку.")
    schedule.responses[assignment["key"]] = decision
    schedule.save(update_fields=["responses"])
    return redirect("application_detail", pk=pk)


def my_applications(request):
    from .usn_client import get_open_competitions

    if not settings.USN_USE_MOCKS and not request.session.get("verified_email"):
        return redirect("verify_email")
    titles = {c.id: c.title for c in get_open_competitions()}
    applications = list(owned_applications(request).order_by("-updated_at"))
    for item in applications:
        item.title = titles.get(item.competition_id, item.competition_id)
    return render(request, "registration/applications.html", {
        "applications": applications, "use_mocks": settings.USN_USE_MOCKS,
    })
