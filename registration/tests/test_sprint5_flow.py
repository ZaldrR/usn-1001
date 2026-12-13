from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from registration.confirmations import assignment_responses
from registration.models import Registration, SavedSchedule
from registration.usn_client import get_competition

from .test_views import JUDGE, URL


class SprintFiveFlowTests(TestCase):
    def test_participant_views_detail_then_applies(self):
        competition_url = URL.removesuffix("register/")
        self.assertContains(self.client.get("/"), f'href="{competition_url}"')
        detail = self.client.get(competition_url)
        self.assertContains(detail, "Доступные роли на турнире")
        self.assertContains(detail, f'href="{URL}"')
        self.assertContains(self.client.get(URL), "Шаг 1. Выберите роль")
        response = self.client.post(URL, JUDGE)
        self.assertContains(response, "Заявка успешно отправлена")
        application = Registration.objects.get()
        application_url = f"/applications/{application.pk}/"
        self.assertContains(self.client.get(application_url), "Выбранные окна судейства")
        self.assertEqual(Client().get(application_url).status_code, 404)

    def test_authorized_judge_response_is_visible_to_organizer(self):
        self.client.post(URL, JUDGE)
        application = Registration.objects.get()
        application.status = "approved"
        application.save(update_fields=["status"])
        competition = get_competition(application.competition_id)
        first_game = competition.games[0]
        schedule = SavedSchedule.objects.create(
            competition_id=competition.id, approved=True,
            assignments={game.id: [application.email] if game == first_game else [] for game in competition.games},
            reserves={game.id: None for game in competition.games},
        )
        assignment = assignment_responses(competition, schedule, application.email)[0]
        endpoint = f"/applications/{application.pk}/assignment-response/"
        payload = {"assignment": assignment["key"], "decision": "confirmed"}
        self.assertEqual(Client().post(endpoint, payload).status_code, 404)
        self.assertEqual(self.client.post(endpoint, payload).status_code, 302)
        schedule.refresh_from_db()
        self.assertEqual(schedule.responses, {assignment["key"]: "confirmed"})
        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("test-organizer", is_superuser=True))
        self.assertContains(organizer.get("/organizer/competitions/"), "Открыть соревнование")
        self.assertContains(organizer.get(f"/organizer/?competition={competition.id}"), "Подтверждено")

    def test_react_api_uses_real_applications_and_schedule(self):
        from unittest.mock import patch

        participant = Client(enforce_csrf_checks=True)
        headers = {"HTTP_ACCEPT": "application/json"}
        state = participant.get("/demo/state/", **headers).json()
        self.assertIsNone(state["userRole"])
        self.assertFalse(state["organizerApplications"])
        self.assertEqual(participant.post("/demo/enter/", {"email": JUDGE["email"]}).status_code, 403)
        self.assertEqual(participant.post("/demo/enter/", {"email": JUDGE["email"]},
                         HTTP_X_CSRFTOKEN=state["csrf"], **headers).status_code, 200)
        saved = participant.post(URL, {**JUDGE, "phone": "+70000000000", "middle_name": "Петрович"},
                                 HTTP_X_CSRFTOKEN=state["csrf"], **headers)
        self.assertEqual(saved.status_code, 201)
        app_id = saved.json()["application"]["id"]
        self.assertEqual(saved.json()["application"]["profileSnapshot"]["middleName"], "Петрович")
        self.assertEqual(participant.get("/demo/state/", **headers).json()["participantApplications"][0]["id"], app_id)

        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("react-organizer", is_superuser=True))
        self.assertEqual(organizer.get("/demo/state/", **headers).json()["organizerApplications"][0]["id"], app_id)
        self.assertEqual(organizer.post(f"/organizer/applications/{app_id}/decide/", {"status": "approved"},
                                       **headers).status_code, 302)
        schedule_url = "/organizer/?competition=c-classic-2027-03"
        response = organizer.post(schedule_url, {"schedule_action": "rebuild"}, follow=True, **headers)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(any(JUDGE["email"] in game["main"] for game in response.json()["games"]))
        response = organizer.post(schedule_url, {"schedule_action": "approve"}, follow=True, **headers)
        self.assertTrue(response.json()["approved"])
        participant_app = participant.get("/demo/state/", **headers).json()["participantApplications"][0]
        self.assertTrue(participant_app["judgeSchedules"])
        from django.core import mail

        reminder_url = "/demo/competitions/c-classic-2027-03/remind/"
        self.assertEqual(participant.post(reminder_url, {"bulk": "yes"},
                         HTTP_X_CSRFTOKEN=state["csrf"], **headers).status_code, 403)
        notice = organizer.post(reminder_url, {"bulk": "yes"}, **headers).json()
        self.assertEqual(notice, {"sent": 1, "failed": 0, "demo": True})
        self.assertEqual(mail.outbox[-1].to, [JUDGE["email"]])
        self.assertTrue(SavedSchedule.objects.get().reminders)
        with self.settings(USN_EXTERNAL_ADVICE=True), patch("assignment.brief.choose_focus", return_value=None):
            failed = organizer.post(schedule_url, {"schedule_action": "explain"}, **headers).json()
            self.assertTrue(failed["analysisError"])
            self.assertTrue(failed["approved"])

    def test_pending_edit_and_approved_application_is_immutable(self):
        self.client.post(URL, JUDGE)
        application = Registration.objects.get()
        edit_url = f"{URL}{application.pk}/"
        headers = {"HTTP_ACCEPT": "application/json"}
        changed = dict(JUDGE, first_name="Изменённое имя", judge_slot_ids=["2027-03-13-s2"],
                       role="Player", email="different@example.org", consent_personal_data="", about="Новый комментарий")
        self.assertEqual(Client().post(edit_url, changed, **headers).status_code, 404)
        self.assertEqual(self.client.post(edit_url, changed, **headers).status_code, 201)
        self.assertEqual(Registration.objects.count(), 1)
        application.refresh_from_db()
        self.assertEqual(application.first_name, JUDGE["first_name"])
        self.assertEqual(application.email, JUDGE["email"])
        self.assertEqual(application.role, JUDGE["role"])
        self.assertEqual(application.judge_slot_ids, JUDGE["judge_slot_ids"])
        self.assertTrue(application.consent_personal_data)
        self.assertEqual(application.about, changed["about"])
        self.assertEqual(self.client.post(edit_url, {"about": ""}, **headers).status_code, 201)
        application.refresh_from_db()
        self.assertEqual(application.about, "")
        application.status = "approved"
        application.save(update_fields=["status"])
        self.assertEqual(self.client.post(edit_url, changed, **headers).status_code, 404)
        self.assertEqual(self.client.post(f"/applications/{application.pk}/cancel/").status_code, 400)
        self.assertContains(self.client.get("/applications/"), "Одобрена")

    def test_manual_reserve_and_responses_survive_rebuild(self):
        self.client.post(URL, JUDGE)
        entry = Registration.objects.get()
        entry.status = "approved"
        entry.save(update_fields=["status"])
        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("lock-organizer", is_superuser=True))
        url = "/organizer/?competition=c-classic-2027-03"
        self.assertEqual(organizer.post(url, {"schedule_action": "edit", "slot": "game-1", "reserve": entry.email}).status_code, 302)
        schedule = SavedSchedule.objects.get()
        self.assertFalse(schedule.approved)
        self.assertEqual(schedule.manual_reserves["game-1"], entry.email)
        rows = assignment_responses(get_competition(entry.competition_id), schedule, entry.email)
        key = next(row["key"] for row in rows if row["game"].id == "game-1")
        self.assertContains(self.client.get(f"/applications/{entry.pk}/"), "Ожидает подтверждения")
        self.assertEqual(self.client.post(f"/applications/{entry.pk}/assignment-response/",
                                          {"assignment": key, "decision": "declined"}).status_code, 302)
        self.assertEqual(organizer.post(url, {"schedule_action": "rebuild", "confirm_rebuild": "yes"}).status_code, 302)
        schedule.refresh_from_db()
        self.assertEqual(schedule.reserves["game-1"], entry.email)
        self.assertNotIn(entry.email, schedule.assignments["game-1"])
        self.assertEqual(schedule.responses[key], "declined")
        response = organizer.get(url, HTTP_ACCEPT="application/json").json()
        self.assertEqual(response["games"][0]["responses"][entry.email], "Отказ")

    def test_verified_profile_is_prefilled_after_email_code(self):
        from unittest.mock import patch
        from django.core import mail

        email = "profile@example.com"
        data = {"id": 7, "email": email, "first_name": "Иван", "last_name": "Тестов",
                "phone": "+70000000000", "city": "Дубна", "country": "Россия", "company": "Тест"}
        with self.settings(USN_USE_MOCKS=False), patch("registration.workflow.usn_api.participant_by_email", return_value=data):
            self.client.post("/verify-email/", {"email": email})
            self.assertEqual(self.client.get("/demo/state/").json()["profile"]["firstName"], "")
            self.client.post("/verify-email/", {"email": email, "code": mail.outbox[-1].body})
            profile = self.client.get("/demo/state/").json()["profile"]
            self.assertEqual(profile["firstName"], "Иван")
            self.assertEqual(profile["city"], "Дубна")
            self.assertEqual(profile["phone"], "+70000000000")

    def test_ai_recommends_inviting_judges_even_without_candidates(self):
        from unittest.mock import patch
        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("ai-organizer", is_superuser=True))
        url = "/organizer/?competition=c-classic-2027-03"
        with self.settings(USN_EXTERNAL_ADVICE=True), patch("assignment.brief.complete_advice") as complete:
            complete.return_value = {"focus": "G1", "windows": {f"W{i}": "invite" for i in range(1, 21)}}
            result = organizer.post(url, {"schedule_action": "explain"}, HTTP_ACCEPT="application/json").json()
            self.assertTrue(result["actions"])
            self.assertTrue(all(action["aiAction"] for action in result["actions"]))
            self.assertNotIn("@", complete.call_args.args[0])

    def test_manual_main_assignments_survive_automatic_rebuild(self):
        first = Registration.objects.create(competition_id="c-classic-2027-03", role="Voter",
                                            email="manual@example.com", status="approved", judge_slot_ids=["2027-03-13-s1"])
        for i in range(8):
            Registration.objects.create(competition_id=first.competition_id, role="Voter",
                                        email=f"other{i}@example.com", status="approved", judge_slot_ids=["2027-03-13-s1"])
        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("manual-main-organizer", is_superuser=True))
        url = "/organizer/?competition=c-classic-2027-03"
        self.assertEqual(organizer.post(url, {"schedule_action": "edit", "slot": "game-1",
                                             "main": [first.email]}).status_code, 302)
        self.assertEqual(organizer.post(url, {"schedule_action": "rebuild", "confirm_rebuild": "yes"}).status_code, 302)
        saved = SavedSchedule.objects.get()
        self.assertIn(first.email, saved.assignments["game-1"])
        self.assertEqual(saved.manual_main["game-1"], [first.email])
        self.assertEqual(len(saved.assignments["game-1"]), 7)

    def test_demo_cabinet_uses_email_across_sessions(self):
        from registration.models import USNParticipant

        email = "returning@example.org"
        profile = {"first_name": "Иван", "last_name": "Тестов", "city": "Дубна"}
        USNParticipant.objects.create(external_id=77, email=email, profile=profile)
        entry = Registration.objects.create(competition_id="c-classic-2027-03", role="Voter",
                                            email=" RETURNING@example.org ", status="approved")
        other = Registration.objects.create(competition_id=entry.competition_id, role="Voter",
                                             email="other@example.org")
        for entered in ["  Returning@Example.ORG  ", email]:
            client = Client()
            self.assertEqual(client.post("/demo/enter/", {"email": entered}).status_code, 200)
            for _ in range(2):
                state = client.get("/demo/state/").json()
                self.assertEqual(state["profile"]["firstName"], "Иван")
                self.assertEqual([item["id"] for item in state["participantApplications"]], [str(entry.pk)])
                self.assertEqual(state["participantApplications"][0]["status"], "Принята")
            self.assertEqual(client.get(f"/applications/{other.pk}/").status_code, 404)
            client.post("/demo/logout/")
            self.assertFalse(client.get("/demo/state/").json()["participantApplications"])
        self.assertEqual(USNParticipant.objects.count(), 1)
        self.assertEqual(Registration.objects.count(), 2)
        new = Client()
        new.post("/demo/enter/", {"email": "new@example.org"})
        state = new.get("/demo/state/").json()
        self.assertEqual(state["profile"]["firstName"], "")
        self.assertEqual(state["participantApplications"], [])

    def test_demo_cabinet_uses_registration_profile_if_no_usn_profile(self):
        entry = Registration.objects.create(competition_id="c-classic-2027-03", role="Player",
                                            email="saved@example.net", first_name="Сохранённое имя")
        self.client.post("/demo/enter/", {"email": entry.email})
        state = self.client.get("/demo/state/").json()
        self.assertEqual(state["profile"]["firstName"], entry.first_name)
        self.assertEqual(state["participantApplications"][0]["id"], str(entry.pk))

    def test_concrete_advice_survives_invalid_model_responses(self):
        from unittest.mock import patch
        Registration.objects.create(competition_id="previous-competition", role="Voter", status="approved",
                                    email="past@example.org", first_name="Иван", last_name="Тестов")
        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("advice-organizer", is_superuser=True))
        url = "/organizer/?competition=c-classic-2027-03"
        with self.settings(USN_EXTERNAL_ADVICE=True):
            for answer in [
                {"focus": "G1", "windows": {"W1": "J1"}},
                {"focus": "G1", "windows": {"W1": "invented"}},
                {"focus": "G1", "windows": {}},
                {"focus": "invalid", "windows": {"W1": "J1"}},
                TimeoutError("private data must never appear in logs"),
            ]:
                with self.subTest(answer=type(answer).__name__), patch("assignment.brief.complete_advice") as complete:
                    if isinstance(answer, Exception):
                        complete.side_effect = answer
                    else:
                        complete.return_value = answer
                    result = organizer.post(url, {"schedule_action": "explain"},
                                            HTTP_ACCEPT="application/json").json()
                    self.assertTrue(result["actions"])
                    self.assertNotIn("past@example.org", complete.call_args.args[0])
                    self.assertNotIn("Иван", complete.call_args.args[0])
                    for action in result["actions"]:
                        recommendation = action["aiAction"] or action["fallback"]
                        self.assertIn("Поединок", recommendation)
                        self.assertIn(action["role"], recommendation)
                        self.assertIn("Иван Тестов", recommendation)
                        self.assertIn("Спросите:", recommendation)
                    if isinstance(answer, dict) and answer.get("windows", {}).get("W1") == "J1":
                        self.assertTrue(result["actions"][0]["aiAction"])

    def test_advice_without_candidates_or_model(self):
        from unittest.mock import patch
        organizer = Client()
        organizer.force_login(get_user_model().objects.create_user("empty-advice-organizer", is_superuser=True))
        url = "/organizer/?competition=c-classic-2027-03"
        with self.settings(USN_EXTERNAL_ADVICE=True), patch("assignment.brief.complete_advice", side_effect=RuntimeError):
            result = organizer.post(url, {"schedule_action": "explain"},
                                    HTTP_ACCEPT="application/json").json()
            self.assertTrue(result["actions"])
            for action in result["actions"]:
                self.assertEqual(action["options"], [])
                self.assertIn("ещё не зарегистрированным", action["fallback"])
                self.assertIn("Спросите:", action["fallback"])
                self.assertIn(action["role"], action["fallback"])

    def test_load_demo_fixture_uses_current_statuses(self):
        from django.core.management import call_command

        call_command("load_demo")
        self.assertTrue(Registration.objects.exists())
        self.assertFalse(Registration.objects.exclude(status__in=["pending", "approved", "rejected", "cancelled"]).exists())
        self.client.post("/demo/enter/", {"email": "judge_01@example.com"})
        state = self.client.get("/demo/state/").json()
        self.assertTrue(state["participantApplications"])
