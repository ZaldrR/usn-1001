from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.urls import reverse

from registration.models import (
    Registration, SavedSchedule, USNAvailabilitySlot, USNCompetition, USNGame,
)


@override_settings(USN_USE_MOCKS=False, USN_PANEL_SIZE={"14": 1})
class ImportedScheduleTest(TestCase):
    def test_edit_approve_reload_and_invalidate(self):
        competition = USNCompetition.objects.create(
            external_id=14, name="Тестовый турнир",
            metadata={"date_start": "2026-12-06", "date_end": "2026-12-06"},
        )
        USNGame.objects.create(competition=competition, external_id=71,
                               start_time="06:20", end_time="06:35")
        USNAvailabilitySlot.objects.create(
            competition=competition, external_id=5, day="2026-12-06",
            start_time="06:00", end_time="08:45",
        )
        application = Registration.objects.create(
            competition_id="14", email="judge@example.invalid", role="Voter",
            judge_slot_ids=["5"],
        )
        user = get_user_model().objects.create_user(
            username="organizer", is_staff=True, is_superuser=True,
        )
        self.client.force_login(user)
        url = reverse("organizer") + "?competition=14"
        self.assertEqual(self.client.get(url).context["schedule"][0][1], [])
        application.status = "approved"
        application.save(update_fields=["status"])
        response = self.client.get(url)
        self.assertContains(response, 'value="edit"')
        self.assertContains(response, 'value="approve"')
        self.assertEqual(response.context["schedule"][0][1], [application.email])
        self.assertEqual(self.client.post(url, {
            "schedule_action": "edit", "slot": "game-71", "main": ["unknown@example.invalid"],
        }).status_code, 400)
        self.assertEqual(self.client.post(url, {
            "schedule_action": "edit", "slot": "game-71", "reserve": application.email,
        }).status_code, 302)
        self.assertEqual(self.client.post(url, {"schedule_action": "approve"}).status_code, 302)
        self.assertEqual(SavedSchedule.objects.get().reserves, {"game-71": application.email})
        self.assertTrue(self.client.get(url).context["schedule_approved"])
        application.status = "cancelled"
        application.save(update_fields=["status"])
        self.assertFalse(self.client.get(url).context["schedule_approved"])

        self.assertEqual(self.client.post(url, {"schedule_action": "rebuild"}).status_code, 400)
        self.assertEqual(self.client.post(url, {
            "schedule_action": "rebuild", "confirm_rebuild": "yes",
        }).status_code, 302)
        self.assertFalse(SavedSchedule.objects.get().approved)
        self.assertIsNone(SavedSchedule.objects.get().reserves["game-71"])
