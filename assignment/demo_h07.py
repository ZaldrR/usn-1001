"""Run the H-07 pipeline on synthetic data only."""
import argparse
import json
from datetime import datetime, timedelta, timezone

from assignment.benchmark.answer import evaluate_answer
from assignment.contact_advice import contact_case
from assignment.solver import assign_judges, assign_reserves, h07_payload
from registration.domain.availability import SlotAvailability


def show(title, value):
    print(f"\n{title}")
    print(json.dumps(value, ensure_ascii=False, indent=2))


def show_reserve_scenarios(start, end):
    rows = [
        SlotAvailability(f"M1-{index}", start, end, 1, 2, [f"MAIN-{index}", "RESERVE"], False, "M1")
        for index in range(1, 4)
    ]
    rows.append(SlotAvailability("M2-1", start, end, 1, 2, ["MAIN-4", "RESERVE"], False, "M2"))
    ratings = {f"main-{index}": 5 for index in range(1, 5)}
    assignments = assign_judges(rows, ratings)
    reserves = assign_reserves(rows, assignments, ratings, max_per_match=3)
    cases = h07_payload("DEMO", rows, assignments, ratings, reserves=reserves)
    show("Резерв по коллегиям", reserves)
    show("Дефицит резерва поединка", cases)
    valid = (
        [reserves[row.slot_id] for row in rows] == ["reserve", "reserve", "reserve", None]
        and len(cases) == 1
        and cases[0]["assignment_role"] == "reserve"
        and cases[0]["match_id"] == "M2"
    )
    return cases[0] if valid else None


def show_contact_advice(live, model):
    case = contact_case()
    show("Вход H-07: дефицит резерва и два способа связаться с судьями", case)
    if not live:
        print("\nЧтобы получить живые предложения GigaChat, добавь --live.")
        return 0
    try:
        from assignment.benchmark.gigachat_client import DEFAULT_MODEL, get_recommendation
    except ImportError:
        show("Ошибка запуска", {"status": "config_error", "errors": ["Не установлены зависимости API"]})
        return 1
    result = get_recommendation(case, model=model or DEFAULT_MODEL, include_raw=True)
    print("\nИсходный ответ GigaChat")
    print(result.pop("raw_answer", "Ответ недоступен"))
    show("Проверка предложений", result)
    return 0 if result["status"] == "passed" else 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="Call GigaChat with the synthetic case")
    parser.add_argument("--model", help="Override the configured GigaChat model")
    parser.add_argument("--contacts", action="store_true", help="Show the expanded classic contact-advice case")
    args = parser.parse_args()
    if args.contacts:
        return show_contact_advice(args.live, args.model)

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
    case, = cases
    # The organizer can invite this pre-screened candidate after the initial run.
    case["candidates"].append({
        "id": "J03", "available": True, "rating": None, "busy_slots": [],
        "source": "external_candidate",
    })
    case["request_next_action"] = True
    show("2. Проблемные слоты", cases)

    reserve_case = show_reserve_scenarios(start, end)
    if reserve_case is None:
        return 1

    if args.live:
        try:
            from assignment.benchmark.gigachat_client import DEFAULT_MODEL, get_recommendation
        except ImportError:
            show("3. GigaChat", {"status": "config_error", "errors": ["Не установлены зависимости API"]})
        else:
            result = get_recommendation(case, model=args.model or DEFAULT_MODEL, include_raw=True)
            print("\n3а. Исходный ответ GigaChat по S03")
            print(result.pop("raw_answer", "Ответ недоступен"))
            show("3б. Результат проверки по S03", result)
            reserve_result = get_recommendation(reserve_case, model=args.model or DEFAULT_MODEL, include_raw=True)
            print("\n4а. Исходный ответ GigaChat по M2")
            print(reserve_result.pop("raw_answer", "Ответ недоступен"))
            show("4б. Результат проверки резерва по M2", reserve_result)
            if result["status"] == reserve_result["status"] == "passed":
                return 0
        print("\nПереход к офлайн-демо.")

    answers = (
        {
            "judge_id": "J03",
            "action": "review_assignment",
            "problem_summary": "В S03 не хватает одного судьи: J01 и J02 заняты.",
            "reason": "Кандидат J03 доступен и не занят в это время.",
            "resolution": "Предложить организатору подтвердить J03 на основное место в S03.",
        },
        {
            "judge_id": None,
            "action": "no_action",
            "reason": "Ответ пропустил доступного кандидата.",
        },
        {
            "judge_id": "J01",
            "action": "review_assignment",
            "reason": "Предложен судья, уже занятый в другом слоте.",
        },
    )
    results = [
        evaluate_answer(case, json.dumps(answer), {"source": "offline", "errors": []})
        for answer in answers
    ]
    show("3. Офлайн-ответы → валидатор", results)
    reserve_answer = {
        "judge_id": None,
        "action": "escalate_reserve_shortage",
        "problem_summary": "В M2 нет обязательного резерва.",
        "resolution": "Проверить перестановки среди заявившихся, не снимая резерв M1. Если безопасной перестановки нет, передать дефицит организатору.",
        "reason": "Доступный по заявке резерв уже участвует в одновременном M1.",
    }
    reserve_result = evaluate_answer(reserve_case, json.dumps(reserve_answer), {"source": "offline"})
    show("4. Офлайн-ответ: нехватка резерва", reserve_result)
    expected = ["passed", "invalid_recommendation", "invalid_recommendation"]
    correct = [result["status"] for result in results] == expected and reserve_result["status"] == "passed"
    return 0 if correct and not args.live else 1


if __name__ == "__main__":
    raise SystemExit(main())
