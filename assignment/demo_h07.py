"""Run the H-07 pipeline on synthetic data only."""
import argparse
import json
from datetime import datetime, timedelta, timezone

from assignment.benchmark.answer import evaluate_answer
from assignment.solver import assign_judges, h07_payload
from registration.domain.availability import SlotAvailability


def show(title, value):
    print(f"\n{title}")
    print(json.dumps(value, ensure_ascii=False, indent=2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Call GigaChat with the synthetic case")
    parser.add_argument("--model", help="Override the configured GigaChat model")
    args = parser.parse_args()

    start = datetime(2026, 11, 20, 14, tzinfo=timezone.utc)
    middle = start + timedelta(minutes=30)
    end = middle + timedelta(minutes=30)
    rows = [
        SlotAvailability("S01", start, end, 1, 1, ["DEMO-01"], False),
        SlotAvailability("S02", middle, end, 1, 2, ["DEMO-01", "DEMO-02"], False),
        SlotAvailability("S03", middle, end, 1, 2, ["DEMO-01", "DEMO-02"], False),
    ]
    assignments = assign_judges(rows, {})
    show("1. Расстановка", assignments)
    cases = h07_payload("DEMO", rows, assignments, {})
    show("2. Проблемные слоты", cases)
    case, = cases

    if args.live:
        try:
            from assignment.benchmark.gigachat_client import DEFAULT_MODEL, get_recommendation
        except ImportError:
            show("3. GigaChat", {"status": "config_error", "errors": ["Не установлены зависимости API"]})
        else:
            result = get_recommendation(case, model=args.model or DEFAULT_MODEL)
            show("3. GigaChat → валидатор", result)
            if result["status"] == "passed":
                return 0
        print("\nПереход к офлайн-демо.")

    answers = (
        {"judge_id": None, "reason": "Оба кандидата заняты в пересекающихся слотах."},
        {"judge_id": "J01", "reason": "Предложен судья, уже занятый в другом слоте."},
    )
    results = [
        evaluate_answer(case, json.dumps(answer), {"source": "offline", "errors": []})
        for answer in answers
    ]
    show("3. Офлайн-ответы → валидатор", results)
    return 0 if [r["status"] for r in results] == ["passed", "invalid_recommendation"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
