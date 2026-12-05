from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from django.contrib.auth.models import Permission, User
from django.test import TestCase, override_settings

from assignment.advisor import recommendations, rank_options
from assignment.solver import assign_judges, assign_reserves, h07_payload
from registration.domain.availability import SlotAvailability


def slot(name, offset, judges, match=None):
    start = datetime(2027, 3, 1, 10, tzinfo=timezone.utc) + timedelta(minutes=offset)
    return SlotAvailability(name, start, start + timedelta(minutes=30), 1, len(judges),
                            judges, not judges, match)


class OrganizerTests(TestCase):
    def test_permissions(self):
        for url in ["/organizer/", "/organizer/?export=h07"]:
            self.assertEqual(self.client.get(url).status_code, 302)
        self.client.force_login(User.objects.create_user("participant"))
        for url in ["/organizer/", "/organizer/?export=h07"]:
            self.assertEqual(self.client.get(url).status_code, 403)

    @override_settings(USN_JUDGE_HISTORY={"c-classic-2027-03": {"old@example.org": 4}})
    def test_decision(self):
        user = User.objects.create_user("organizer")
        user.user_permissions.add(Permission.objects.get(codename="view_registration"))
        self.client.force_login(user)
        url = "/organizer/?competition=c-classic-2027-03"
        page = self.client.get(url)
        self.assertContains(page, "old@example.org")
        item = page.context["advice"][0]
        data = {"case": item["key"], "choice": item["options"][0]["key"]}
        self.assertContains(self.client.post(url, data), "Выбрано для связи")
        self.assertEqual(self.client.post(url, dict(data, choice="bad")).status_code, 400)
        with self.settings(USN_JUDGE_HISTORY={}):
            self.assertEqual(self.client.post(url, data).status_code, 400)
        self.assertNotContains(self.client.get(url + "&export=h07"), "old@example.org")

    def test_overlap_and_boundary(self):
        rows = [slot("a", 0, ["x"]), slot("b", 29, ["x"]), slot("c", 30, ["x"])]
        self.assertEqual(assign_judges(rows, {}), {"a": ["x"], "b": [], "c": ["x"]})

    def test_one_reserve_covers_three_panels(self):
        rows = [slot(i, 0, [i, "z"], "M") for i in "abc"]
        rows.append(slot("other", 0, ["z"], "M2"))
        main = {i: [i] for i in "abc"}
        main["other"] = []
        reserve = assign_reserves(rows, main, {}, max_per_match=3)
        self.assertEqual([reserve[i] for i in "abc"], ["z"] * 3)
        self.assertIsNone(reserve["other"])
        cases = h07_payload("test", rows, main, {}, reserves=reserve)
        self.assertEqual(len(cases), 2)
        self.assertTrue(all(c["match_id"] == "M2" for c in cases))

    def test_missing_shared_availability(self):
        rows = [slot("a", 0, ["x"], "M"), slot("b", 0, [], "M")]
        self.assertFalse(any(assign_reserves(rows, {"a": [], "b": []}, {}).values()))

    @patch("assignment.benchmark.gigachat_client.complete_advice")
    def test_privacy_and_fallback(self, complete):
        item = recommendations([slot("a", 0, [])], {"a": []}, {"a": None},
                               [], {}, {"private@example.org": 5}, {})[0]
        complete.return_value = {"id": "J99", "reason": "Ошибка"}
        self.assertIn("отклонён", rank_options(item))
        self.assertNotIn("private@", complete.call_args.args[0])
        complete.side_effect = RuntimeError()
        self.assertIn("недоступен", rank_options(item))
        complete.side_effect = None
        complete.return_value = {"id": "J01", "reason": "history"}
        rank_options(item)
        self.assertIn("Есть опыт", item["options"][0]["reason"])

    def test_contact_scenarios(self):
        from types import SimpleNamespace
        def voter(email, status="submitted"):
            return SimpleNamespace(profile=SimpleNamespace(email=email), role="Voter", status=status)

        for number, title, before, after, past, excluded, expected in [
            (32, "Остаться дольше", ["a"], [], {}, [], ["a"]),
            (33, "Прийти раньше", [], ["b"], {}, [], ["b"]),
            (34, "Два окна", ["a"], ["b"], {}, [], ["a","b"]),
            (35, "Опытный судья", [], [], {"c":5}, [], ["c"]),
            (36, "История по оценке", [], [], {"c":3,"d":5}, [], ["d","c"]),
            (37, "Уже зарегистрирован", [], [], {"a":5}, [], []),
            (38, "Отказ", [], [], {"x":5}, [], []),
            (39, "Сначала сосед", ["a"], [], {"c":5}, [], ["a","c"]),
            (40, "Нет оценки", [], [], {"c":None}, [], ["c"]),
            (41, "Конфликт интересов", ["a"], [], {}, ["a"], []),
            (42, "Два соседних окна одного судьи", ["a"], ["a"], {}, [], ["a"]),
            (43, "Занят одновременно", ["busy"], [], {}, [], []),
            (44, "Не хватает резерва", ["a"], [], {}, [], ["a"]),
            (45, "Нет вариантов", [], [], {}, [], []),
            (46, "Два поединка", ["busy"], ["b"], {"c":4}, [], ["b","c"]),
        ]:
            with self.subTest(number=number, title=title):
                rows = [slot("target",0,[]),slot("prior",-30,before),
                        slot("next",30,after),slot("parallel",0,["busy"])]
                main = {r.slot_id: [] for r in rows}
                main["parallel"] = ["busy"]
                reserve = {r.slot_id: None for r in rows}
                regs = [voter("a"), voter("b"), voter("busy"), voter("x","withdrawn")]
                result = recommendations(rows,main,reserve,regs,{},past,{"target":excluded})
                item = result[1 if number == 44 else 0]
                self.assertEqual([o["email"] for o in item["options"]],expected)
                for o in item["options"]:
                    self.assertIn("UTC",o["message"])
                    self.assertIn("?",o["message"])
