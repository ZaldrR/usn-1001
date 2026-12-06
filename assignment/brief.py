"""Only references to calculated alternatives may cross the model boundary."""
import json

from .benchmark.gigachat_client import complete_advice


def choose_focus(priorities, rows):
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
            if ((row.shortage and row.remaining) or row.reserve_missing) and len(facts) < 12:
                facts[f"G{i}"] = dict(start=row.start.isoformat(), missing_now=row.shortage,
                                      reserve_missing_now=row.reserve_missing,
                                      missing_after_all=row.remaining)
                targets[f"G{i}"] = {"game": row}
    if not facts:
        return None
    prompt = (
        'Выбери одну заявку для рассмотрения с учётом дефицита в играх, срочности и оценки. '
        'Если даны только игры, выбери, где начать поиск дополнительных судей. '
        'В поле focus верни ключ из вариантов. ')
    if choices and risks:
        extra = {key: dict(start=r.start.isoformat(), missing_after_all=r.remaining)
                 for key, r in risks.items()}
        prompt += ('Также выбери самую срочную игру для поиска судей после одобрения всех заявок. '
                   'В поле risk верни ключ из рисков. Верни только JSON {"focus":"A…","risk":"R…"}. '
                   'Риски: ' + json.dumps(extra))
    else:
        prompt += 'Верни только JSON {"focus":"ключ из вариантов"}. '
    try:
        answer = complete_advice(prompt + ' Варианты: ' + json.dumps(facts))
        if not isinstance(answer, dict) or set(answer) not in ({"focus"}, {"focus", "risk"}):
            return None
        selected = targets[answer["focus"]]
        if "risk" in answer:
            if not choices:
                return None
            return dict(selected, risk=risks[answer["risk"]])
        return selected
    except (OSError, RuntimeError, ValueError, TypeError, KeyError):
        pass
    return None
