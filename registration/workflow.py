import secrets
import time

from django import forms
from django.conf import settings
from django.contrib.auth.decorators import permission_required
from django.core.mail import send_mail
from django.http import HttpResponseBadRequest
from django.shortcuts import redirect, render
from django.utils.crypto import constant_time_compare, salted_hmac
from django.views.decorators.http import require_POST

from . import usn_api
from .models import Registration


class EmailForm(forms.Form):
    email = forms.EmailField(label="Почта USN")


def digest(email, code):
    return salted_hmac("usn-email-code", f"{email}:{code}", algorithm="sha256").hexdigest()


def verify_email(request):
    form = EmailForm(request.POST or None)
    challenge = request.session.get("email_challenge", {})
    message = ""
    if request.method == "POST" and form.is_valid():
        email = form.cleaned_data["email"].lower()
        now = int(time.time())
        code = request.POST.get("code", "").strip()
        if code:
            if challenge.get("email") == email and challenge.get("expires", 0) > now and challenge.get("attempts", 0) < 5:
                challenge["attempts"] += 1
                request.session["email_challenge"] = challenge
                if constant_time_compare(digest(email, code), challenge["digest"]):
                    request.session.pop("email_challenge", None)
                    request.session.cycle_key()
                    request.session["verified_email"] = email
                    return redirect(request.session.pop("registration_return", "competition_list"))
            message = "Код неверен или истёк."
        elif now - request.session.get("email_last_sent", 0) < 60:
            message = "Повторите через минуту."
        else:
            request.session["email_last_sent"] = now
            message = "Если адрес зарегистрирован в USN, на него придёт код."
            try:
                participant = usn_api.participant_by_email(email)
                if participant:
                    code = f"{secrets.randbelow(1000000):06d}"
                    send_mail("Код подтверждения USN", code, settings.DEFAULT_FROM_EMAIL, [email])
                    request.session["email_challenge"] = {
                        "email": email, "digest": digest(email, code),
                        "expires": now + 600, "attempts": 0,
                    }
            except (OSError, ValueError, KeyError):
                message = "Сервис подтверждения временно недоступен."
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
    email = request.session.get("verified_email")
    if not email or not Registration.objects.filter(
        pk=pk, email__iexact=email, status__in=("pending", "approved")
    ).update(status="cancelled"):
        return HttpResponseBadRequest("Заявка недоступна для отмены.")
    return redirect("my_applications")


def my_applications(request):
    email = request.session.get("verified_email")
    if not email:
        return redirect("verify_email")
    return render(request, "registration/applications.html", {
        "applications": Registration.objects.filter(email__iexact=email),
    })
