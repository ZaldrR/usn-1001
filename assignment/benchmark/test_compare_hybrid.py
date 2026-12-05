from unittest import TestCase
from unittest.mock import patch

from assignment.advisor import rank_options
from assignment.benchmark.compare_hybrid import contacts, tasks, evaluate, schema_for


class HybridTests(TestCase):
    def test_cases(self):
        cases = list(tasks())
        self.assertEqual(len(cases), 41)
        for name, prompt, options, expected, case in cases:
            if case is not None:
                self.assertNotIn("expected", case)
                self.assertEqual(len(schema_for(options, False)["properties"]["choice"]["enum"]), len(options))

    def test_reason_must_belong_to_candidate(self):
        _, _, options, expected = next(contacts())
        row = {"raw": '{"id":"J01","reason":"history"}'}
        evaluate(row, options, expected, None)
        self.assertEqual(row["status"], "invalid_recommendation")

    @patch("assignment.benchmark.gigachat_client.complete_advice")
    def test_priority(self, ask):
        for priority, score in [(1, 5), (0, None), (0, 1), (0, 3)]:
            first = dict(priority=0, score=3, basis="Соседнее окно")
            second = dict(priority=priority, score=score, basis="Другой кандидат")
            item = dict(role="судьи", options=[first, second])
            ask.return_value = dict(id="J02", reason="history" if priority else "adjacent")
            rank_options(item)
            self.assertIs(item["options"][0], second if (priority, score) == (0, 3) else first)
