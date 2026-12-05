"""Сравнение моделей на синтетических задачах H-07. Запуск из корня проекта."""
import hashlib
import json
import re
import time
from datetime import datetime
from urllib.request import Request, urlopen

from assignment.advisor import ranking_prompt
from assignment.benchmark.answer import evaluate_answer
from assignment.benchmark.run_benchmark import BENCHMARK_DIR, RESULTS_DIR
from assignment.benchmark.validators import slots_overlap

VERSION = "H07-choice-2"
MODELS = ("GigaChat-2-Pro", "qwen3:4b", "deepseek-r1:7b")


def choices_for(case):
    if "slot" in case:
        slot = case["slot"]
        assigned = set(slot["assigned_judges"])
        free = [c["id"] for c in case["candidates"]
                if c["available"] and c["id"] not in assigned
                and not any(slots_overlap(slot["time"], busy) for busy in c.get("busy_slots", []))]
        missing = max(0, slot["required_judges"] - len(assigned))
        context = f"Незакрытых мест: {missing}. Свободные кандидаты: {free}. "
        context += "Если есть вакансия и свободный кандидат, предложи одного. Иначе оставь без назначения."
        pairs = [(None, None)] + [(None, judge) for judge in free]
    else:
        context = case["review_context"] + (
            " Один резерв может страховать три коллегии своего поединка, но занят для другого. "
            "При равных кандидатах выбери любого. Разброс равен максимуму минус минимум. "
            "При переносе укажи того, кто переходит в другую коллегию."
        )
        pairs = [("no_action", None), ("request_additional_judge", None), ("flag_imbalance", None)]
        for judge in sorted(set(re.findall(r"\bJ[0-9]+\b", context))):
            pairs.extend([("review_assignment", judge), ("review_reassignment", judge)])
    labels = {"no_action": "Вмешательство не нужно", "request_additional_judge": "Запросить ещё судью",
              "flag_imbalance": "Отметить превышение порога", "review_assignment": "Предложить",
              "review_reassignment": "Перенести"}
    menu = {}
    for index, (action, judge) in enumerate(pairs):
        label = labels[action] if action else ("Предложить" if judge else "Без назначения")
        menu[str(index)] = (label + " " + (judge or "")).strip()
    prompt = ("Ты помощник организатора USN. Выбери одно решение. " + context +
              " Варианты: " + json.dumps(menu, ensure_ascii=False) +
              ' Верни только JSON: choice — строка с номером варианта, reason — одно короткое объяснение '
              'на русском по фактам задачи, до 20 слов. Добавь problem_summary — краткое описание ситуации по-русски. Без Markdown.')
    return prompt, pairs


def contacts():
    # Каждая ситуация проверяется в обоих порядках. Приоритет соседнего окна, далее оценка.
    for index, (left, right) in enumerate([
        ((0, 3), (1, 5)), ((0, 5), (0, 2)), ((1, 4), (1, 2)),
        ((0, None), (1, 4)), ((1, 3), (1, None))
    ], 1):
        for reverse in (False, True):
            options = []
            for priority, score in ((right, left) if reverse else (left, right)):
                basis = "Соседнее окно, продление на 15 минут." if not priority else "Судил ранее, ещё не зарегистрирован."
                basis += " Оценка неизвестна." if score is None else f" Оценка: {score}."
                options.append(dict(priority=priority, score=score, basis=basis))
            item = dict(role="резервного судьи", options=options)
            prompt, payload = ranking_prompt(item)
            yield f"contact-{index}-{int(reverse)}", prompt, payload, "J02" if reverse else "J01"


def schema_for(options, ranking):
    def enum(values):
        return {"type": "string", "enum": list(values)}

    if ranking:
        fields = {"choice": enum(["1", "2"])}
    elif isinstance(options, dict):
        fields = {"id": enum(options), "reason": enum(["adjacent", "history", "rating"])}
    else:
        fields = {"choice": enum(map(str, range(len(options)))),
                  "reason": {"type": "string"}, "problem_summary": {"type": "string"}}
    return {"type": "object", "properties": fields, "required": list(fields),
            "additionalProperties": False}


def ask(model, prompt, schema=None):
    if model == MODELS[0]:
        from assignment.benchmark.gigachat_client import complete_advice
        return complete_advice(prompt, raw_output=True), "api"
    body = dict(model=model, messages=[{"role": "user", "content": prompt}],
                stream=False, think=False, format="json",
                options=dict(temperature=0, num_ctx=4096, num_predict=192))
    endpoint = "chat"
    if schema:
        endpoint = "generate"
        del body["messages"]
        body.update(prompt=prompt, format=schema)
        body["options"]["num_predict"] = 768
    request = Request("http://127.0.0.1:11434/api/" + endpoint, data=json.dumps(body).encode(),
                      headers={"Content-Type": "application/json"})
    with urlopen(request, timeout=300) as response:
        data = json.load(response)
    return (data["response"] if schema else data["message"]["content"]), data.get("done_reason")


def ranked_contacts():
    for name, _, payload, expected in contacts():
        menu = {str(i): data["basis"] for i, data in enumerate(payload.values(), 1)}
        prompt = (
            "Выбери, кому сначала написать для резервного судейства. "
            "Соседнее окно всегда приоритетнее истории, независимо от балла. "
            "При равном типе выбери наибольшую известную оценку. "
            "Варианты: " + json.dumps(menu, ensure_ascii=False) +
            ' Ответ строго JSON с единственным полем choice: строка "1" или "2".'
        )
        yield name, prompt, list(payload), expected, None


def tasks():
    for path in sorted(BENCHMARK_DIR.glob("case_*.json")):
        case = json.loads(path.read_text(encoding="utf-8"))
        expected = case.pop("expected", None)
        prompt, pairs = choices_for(case)
        yield path.stem, prompt, pairs, expected, case
    for name, prompt, payload, expected in contacts():
        yield name, prompt, payload, expected, None


def parse_answer(row):
    raw = row["raw"].strip()
    block = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", raw, re.S | re.I)
    row["markdown"] = bool(block)
    return json.loads(block[1] if block else raw)


def evaluate(row, options, expected, case):
    answer = parse_answer(row)
    reason = answer["reason"]
    if not isinstance(reason, str) or not reason.strip():
        raise ValueError("reason")
    if case is None:
        identifier = answer["id"]
        row["selected"] = identifier
        row["grounded"] = reason in options[identifier]["allowed_reasons"]
        row["status"] = "passed" if row["grounded"] and identifier == expected else "invalid_recommendation"
        return
    choice = str(answer["choice"])
    if choice not in map(str, range(len(options))):
        raise ValueError("choice")
    action, judge = options[int(choice)]
    decision = dict(action=action, judge_id=judge, reason=reason, problem_summary=answer.get("problem_summary"))
    evaluate_answer(case, json.dumps(decision), row, expected=expected)


def run(model, ranking=False, structured=False):
    RESULTS_DIR.mkdir(exist_ok=True)
    prefix = "priority" if ranking else "choice"
    if structured and model != MODELS[0]:
        prefix = "structured-" + prefix
    path = RESULTS_DIR / f"{prefix}-{model.replace(':','-')}-{datetime.now():%Y%m%d_%H%M%S}.jsonl"
    print(path, flush=True)
    with path.open("x", encoding="utf-8") as log:
        for name, prompt, options, expected, case in (ranked_contacts() if ranking else tasks()):
            row = dict(model=model, case=name, version=VERSION,
                       prompt_hash=hashlib.sha256(prompt.encode()).hexdigest())
            start = time.monotonic()
            try:
                row["raw"], row["stop"] = ask(model, prompt, schema_for(options, ranking) if structured else None)
            except Exception as exc:
                row.update(status="api_error", error=type(exc).__name__)
            else:
                try:
                    if ranking:
                        choice = parse_answer(row)["choice"]
                        identifier = {"1": "J01", "2": "J02"}[str(choice)]
                        row["selected"] = identifier
                        row["status"] = "passed" if identifier == expected else "invalid_recommendation"
                    else:
                        evaluate(row, options, expected, case)
                except (ValueError, TypeError, KeyError, IndexError) as exc:
                    row.update(status="format_error", error=type(exc).__name__)
            row["seconds"] = round(time.monotonic() - start, 3)
            print(json.dumps(row, ensure_ascii=False), file=log, flush=True)
            print(model, name, row["status"], flush=True)


if __name__ == "__main__":
    import sys
    ranking = "--priority" in sys.argv
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=1) as pool:
        cloud = pool.submit(run, MODELS[0], ranking)
        for local in MODELS[1:]:
            run(local, ranking, "--structured" in sys.argv)
        cloud.result()
