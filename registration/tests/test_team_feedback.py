from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import Client, TestCase, override_settings

from registration.models import Registration, SavedSchedule
from .test_views import JUDGE, URL


@override_settings(USN_USE_MOCKS=True, USN_EXTERNAL_ADVICE=True)
class TeamFeedbackTests(TestCase):
    def setUp(self):
        self.client.post(URL, JUDGE)
        self.entry = Registration.objects.get()
        self.panel = Client()
        self.panel.force_login(User.objects.create_user("org", is_superuser=True))

    def test_catalogs(self):
        for page in [self.client.get("/"), self.panel.get("/organizer/")]:
            self.assertNotContains(page, "c-broken-config")
        self.client.post("/competition/c-broken-config/register/", JUDGE)
        self.assertEqual(Registration.objects.count(), 1)

    def test_owner_and_status(self):
        url = f"/applications/{self.entry.pk}/edit/"
        self.assertNotContains(self.client.get("/applications/"), url)
        for status in ("pending", "approved", "rejected", "cancelled"):
            Registration.objects.update(status=status)
            changed = dict(JUDGE, first_name="Другой", judge_slot_ids=["2027-03-13-s2"])
            self.assertEqual(self.client.get(url).status_code, 404)
            self.assertEqual(self.client.post(url, changed).status_code, 404)
            self.assertContains(self.client.post(URL, changed), "Изменить её после отправки нельзя")
            entry = Registration.objects.get()
            self.assertEqual((entry.first_name, entry.judge_slot_ids, entry.status),
                             (JUDGE["first_name"], JUDGE["judge_slot_ids"], status))

    def test_summary_groups_games_without_summing_shortages(self):
        page = self.panel.get("/organizer/")
        self.assertEqual(page.context["focus"]["application"], self.entry)
        self.assertEqual(len(page.context["gaps"]), 5)
        self.assertEqual(page.context["gaps"][0]["missing"], 6)
        self.assertContains(page, "Открыть заявку №")
        self.assertNotContains(page, "игр с резервом +0")

    def test_independent_games(self):
        Registration.objects.update(status="approved")
        page = self.panel.get("/organizer/")
        self.assertContains(page, "Игра №1")
        self.assertEqual(len(page.context["schedule"]), 10)
        self.assertEqual(self.panel.post("/organizer/", {
            "schedule_action": "edit", "slot": "game-1"}).status_code, 302)
        saved = SavedSchedule.objects.get().assignments
        self.assertEqual(saved["game-1"], [])
        self.assertEqual(saved["game-2"], [self.entry.email])
        self.assertEqual(saved["game-3"], [])

    @patch("assignment.brief.complete_advice")
    def test_explanation_is_grounded(self, complete):
        Registration.objects.create(competition_id=self.entry.competition_id, role="Voter",
                                    email="other@example.org", judge_slot_ids=["2027-03-13-s4"])
        complete.return_value = {"focus": "A1"}
        page = self.panel.post("/organizer/", {"schedule_action": "explain"})
        self.assertNotIn("@", complete.call_args.args[0])
        self.assertNotIn("Пётр", complete.call_args.args[0])
        self.assertEqual(page.context["explanation"]["application"].pk, self.entry.pk)
        self.assertContains(page, f'href="#application-{self.entry.pk}"')
        self.assertEqual(page.context["explanation"]["main"], 4)
        rows = page.context["schedule"]
        self.assertEqual([rows[i][0].remaining for i in (0, 2, 6)], [6, 7, 5])
        self.assertEqual(len(rows[6][0].pending_applications), 2)
        for result in [{"focus": "J03"}, {"focus": "A1", "analysis": "Назначьте J03"}]:
            complete.return_value = result
            page = self.panel.post("/organizer/", {"schedule_action": "explain"})
            self.assertIsNone(page.context["explanation"])
            self.assertNotContains(page, "J03")
        self.assertFalse(SavedSchedule.objects.exists())

    @patch("assignment.brief.complete_advice")
    def test_ai_is_separate_from_calculation(self, complete):
        page = self.panel.get("/organizer/")
        self.assertNotContains(page, 'class="ai-result" data-ai-result')
        complete.assert_not_called()
        complete.return_value = {"focus": "A1", "risk": "R1"}
        page = self.panel.post("/organizer/", {"schedule_action": "explain"})
        self.assertContains(page, "Выбор ИИ совпал с расчётом")
        self.assertContains(page, "ИИ советует отдельно проверить")
        self.assertContains(page, "Автоматический расчёт")
        self.assertEqual(page.context["focus"]["application"], self.entry)
        complete.return_value = {"focus": "A1", "risk": "unknown"}
        page = self.panel.post("/organizer/", {"schedule_action": "explain"})
        self.assertContains(page, "Не удалось получить проверенный ответ")
        self.assertNotContains(page, 'class="ai-result" data-ai-result')

    @override_settings(USN_JUDGE_HISTORY={"c-classic-2027-03": {"past@example.org": 4}})
    @patch("assignment.benchmark.gigachat_client.complete_advice")
    def test_ai_marks_only_verified_contact(self, complete):
        item = self.panel.get("/organizer/").context["advice"][0]
        data = {"case": item["key"], "rank": "1"}
        complete.return_value = {"id": "J01", "reason": "history"}
        page = self.panel.post("/organizer/", data)
        self.assertContains(page, "Совет ИИ · Кому написать первым", count=1)
        self.assertContains(page, "Шаблон сообщения")
        self.assertNotContains(page, "Разбор ИИ</h4>")
        complete.side_effect = RuntimeError()
        page = self.panel.post("/organizer/", data)
        self.assertContains(page, "Совет ИИ недоступен")
        self.assertNotContains(page, 'class="ai-result" data-ai-result')
