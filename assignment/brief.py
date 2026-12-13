"""Only references to calculated alternatives may cross the model boundary."""
import json
import logging

from .advisor import contact_advice

logger = logging.getLogger(__name__)

from .benchmark.gigachat_client import complete_advice


def choose_focus(priorities, rows, advice=None):
    # Compare equally effective applications, or focus on a shortage if none can help.
    best = priorities[:1]
    choices = [p for p in priorities if (p["main"], p["reserve"]) ==
               (best[0]["main"], best[0]["reserve"])][:12]
    facts = {}
    targets = {}
    for i, option in enumerate(choices, 1):
        key = f"A{i}"
        facts[key] = dict(main_gain=option["main"], reserve_gain=option["reserve"],
                          rating=option["rating"], games=[
                              dict(start=r.start.isoformat(), missing_now=r.shortage,
                                   missing_after_all=r.remaining) for r in option["games"][:20]])
        targets[key] = option
    risks = {}
    for row in sorted(rows, key=lambda r: (-r.remaining, r.start)):
        if row.remaining and len(risks) < 12:
            risks[f"R{len(risks) + 1}"] = row
    if not choices:
        for i, row in enumerate(sorted(rows, key=lambda r: (-r.remaining, r.start)), 1):
            if (row.shortage or row.reserve_missing) and len(facts) < 12:
                facts[f"G{i}"] = dict(start=row.start.isoformat(), missing_now=row.shortage,
                                      reserve_missing_now=row.reserve_missing,
                                      missing_after_all=row.remaining)
                targets[f"G{i}"] = {"game": row}
    if not facts:
        return None
    prompt = (
        'Выбери одну заявку для рассмотрения с учётом дефицита в играх, срочности и оценки. '
        'Если даны только игры, выбери, где начать поиск дополнительных судей. Никогда не предлагай провести игру при дефиците. '
        'В поле focus верни ключ из вариантов. ')
    if choices and risks:
        extra = {key: dict(start=r.start.isoformat(), missing_after_all=r.remaining)
                 for key, r in risks.items()}
        prompt += ('Также выбери самую срочную игру для поиска судей после одобрения всех заявок. '
                   'В поле risk верни ключ из рисков. '
                   'Риски: ' + json.dumps(extra))
    windows = {}
    for number, item in enumerate(advice or [], 1):
        code = f"W{number}"
        options = {f"J{i}": option for i, option in enumerate(item["options"][:4], 1)}
        windows[code] = (item, options)
    if windows:
        payload = {code: {"problem": item["problem"], "role": item["role"], "time": item["title"],
                          "actions": {key: option["basis"] for key, option in options.items()}
                          | {"invite": "Пригласить дополнительных судей, ещё не подавших заявку; запросить подтверждение доступности."}}
                   for code, (item, options) in windows.items()}
        prompt += (
            ' Для КАЖДОГО проблемного окна верни поле windows: объект, где ключ — W-код, значение — код действия '
            'из actions этого окна. Выбери подходящего кандидата с подтверждением времени или invite, если '
            'кандидатов недостаточно. Не назначай судей, не предлагай проводить игру с дефицитом, не выдумывай контакты. '
            'Разрешено предложить прийти раньше, задержаться или зарегистрировать дополнительных судей. '
            'Проблемные окна: ' + json.dumps(payload, ensure_ascii=False)
        )
    allowed = {"focus": list(facts)}
    if choices and risks:
        allowed["risk"] = list(risks)
    if windows:
        allowed["windows"] = {code: [*options, "invite"] for code, (_, options) in windows.items()}
    prompt += (" Ответ строго одним JSON-объектом с полями, перечисленными ниже. "
               "Для каждого поля выбери ОДНУ строку из соответствующего списка допустимых кодов, "
               "не возвращай сами списки. В windows включи каждый W-код. Допустимые коды: "
               + json.dumps(allowed, ensure_ascii=False))
    try:
        answer = complete_advice(prompt + ' Варианты: ' + json.dumps(facts))
        if not isinstance(answer, dict) or not set(answer) <= {"focus", "risk", "windows"}:
            logger.warning("AI advice invalid response structure")
            return None
        window_answers = answer.get("windows", {})
        if not isinstance(window_answers, dict):
            window_answers = {}
        invalid_windows = 0
        for code, (item, options) in windows.items():
            action = window_answers.get(code)
            if action == "invite":
                item["ai_action"] = contact_advice(item)
            elif isinstance(action, str) and action in options:
                option = options[action]
                item["ai_action"] = contact_advice(item, option)
                item["ai_option"] = option["key"]
            else:
                invalid_windows += 1
        if invalid_windows:
            logger.warning("AI advice omitted or invalid windows: %d of %d", invalid_windows, len(windows))
        selected = dict(targets[answer["focus"]])
        if "risk" in answer:
            if not choices:
                logger.warning("AI advice unexpected risk field")
                return None
            selected["risk"] = risks[answer["risk"]]
        return selected
    except (OSError, RuntimeError, ValueError, TypeError, KeyError) as error:
        logger.warning("AI advice failed: %s", type(error).__name__)
    return None
