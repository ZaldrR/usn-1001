"""Проверяем, что страницы открываются и заявка сохраняется без дублей (критерий 8)."""
from django.test import TestCase, override_settings

from registration.models import Registration

URL = "/competition/c-classic-2027-03/register/"
JUDGE = {
    "role": "Voter", "email": "judge@example.com", "last_name": "Петров", "first_name": "Пётр",
    "country": "Россия", "city": "Дубна", "judge_slot_ids": ["2027-03-13-s1", "2027-03-13-s4"],
    "consent_personal_data": "on", "consent_photo_video": "on",
}


class ViewTests(TestCase):
    def test_pages_open(self):
        for url in ["/", URL]:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_config_error_page(self):
        r = self.client.get("/competition/c-broken-config/register/")
        self.assertContains(r, "Ошибка конфигурации")

    def test_judge_registration_without_duplicates(self):
        self.client.post(URL, JUDGE)
        self.client.post(URL, {**JUDGE, "judge_slot_ids": ["2027-03-13-s2"]})
        self.assertEqual(Registration.objects.count(), 1)
        self.assertEqual(Registration.objects.get().judge_slot_ids, JUDGE["judge_slot_ids"])

    def test_invalid_form_shows_errors(self):
        r = self.client.post(URL, {"role": "Voter"})
        self.assertContains(r, "Судья должен отметить хотя бы один слот")
        self.assertEqual(Registration.objects.count(), 0)

    def test_demo_ownership_and_cancellation(self):
        from django.test import Client
        from django.urls import reverse

        self.client.post(URL, JUDGE)
        entry = Registration.objects.get()
        cancel = reverse("cancel_application", args=[entry.pk])
        other = Client()
        other.post(URL, dict(JUDGE, first_name="Другой"))
        self.assertEqual(other.post(cancel).status_code, 400)
        entry.refresh_from_db()
        self.assertEqual(entry.first_name, JUDGE["first_name"])
        self.assertContains(self.client.get(reverse("my_applications")), "На рассмотрении")
        self.assertEqual(self.client.post(cancel).status_code, 302)
        entry.refresh_from_db()
        self.assertEqual(entry.status, "cancelled")

    def test_adviser_multiple_players(self):
        data = dict(JUDGE, role="Adviser", advised_player_email="first@example.org")
        self.client.post(URL, data)
        Registration.objects.update(status="approved")
        self.client.post(URL, dict(data, advised_player_email="second@example.org"))
        self.assertEqual(Registration.objects.count(), 2)

    @override_settings(USN_USE_MOCKS=False)
    def test_import_verify_and_apply(self):
        from unittest.mock import patch
        from django.core import mail
        from django.core.management import call_command
        from registration.models import USNParticipant

        with patch("registration.management.commands.sync_usn.usn_api") as api:
            api.competitions.return_value = {"results": [{"id": 14, "voter_entry_open": True}]}
            api.competition.return_value = dict(id=14, name="Турнир", date_start="2027-03-13",
                                                date_end="2027-03-13", competition_type="classic")
            api.games.return_value = [dict(id=71, start_time="06:20", end_time="06:35")]
            api.time_slots.return_value = [dict(id=5, competition_id=14, slot_day="2027-03-13",
                                                start_time="06:00", end_time="08:00")]
            call_command("sync_usn", 14)
        url = "/competition/14/register/"
        self.assertRedirects(self.client.get(url), "/verify-email/")
        with patch("registration.workflow.usn_api.participant_by_email",
                   return_value={"id": 27, "email": JUDGE["email"]}):
            self.client.post("/verify-email/", {"email": JUDGE["email"]})
        self.assertEqual(len(mail.outbox), 1)
        self.assertFalse(USNParticipant.objects.exists())
        self.assertRedirects(self.client.post("/verify-email/", {
            "email": JUDGE["email"], "code": mail.outbox[0].body,
        }), url)
        self.assertEqual(USNParticipant.objects.get().external_id, 27)
        self.client.post(url, dict(JUDGE, email="other@example.org", judge_slot_ids=["5"]))
        self.assertEqual(Registration.objects.get().email, JUDGE["email"])
