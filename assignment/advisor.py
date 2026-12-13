"""Подготовка обращений. Контакты остаются в панели организатора."""
import hashlib
import json
import logging
from datetime import timezone

from .solver import _match_groups, _overlap


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, default=str).encode()).hexdigest()


def recommendations(rows, assignments, reserves, regs, ratings, history, rules):
    active = {r.profile.email.lower() for r in regs if r.role == "Voter" and r.status == "approved"}
    registered = {r.profile.email.lower() for r in regs}
    problems = []
    for group in _match_groups(rows):
        for row in group:
            missing = row.required - len(assignments[row.slot_id])
            if missing:
                problems.append((row, "основного судьи", missing))
        if not any(reserves[r.slot_id] for r in group):
            problems.append((group[0], "резервного судьи", 1))

    result = []
    for row, role, missing in problems:
        start = row.start.astimezone(timezone.utc)
        end = row.end.astimezone(timezone.utc)
        interval = f"{start:%d.%m.%Y %H:%M}–{end:%d.%m.%Y %H:%M} UTC"
        busy = set()
        for other in rows:
            if _overlap(row, other):
                busy.update(assignments[other.slot_id])
                busy.add(reserves[other.slot_id])
        options = []
        blocked = set(rules.get(row.slot_id, []))
        if role == "резервного судьи" and row.match_id:
            for panel in rows:
                if panel.match_id == row.match_id:
                    blocked.update(rules.get(panel.slot_id, []))
        for email in sorted((active | (set(history) - registered)) - busy - blocked):
            if email in active:
                if email in row.judges:
                    continue
                adjacent = next((s for s in rows if email in s.judges and
                                 (s.end == row.start or s.start == row.end)), None)
                if not adjacent:
                    continue
                minutes = int((end - start).total_seconds() / 60)
                direction = "остаться ещё" if adjacent.end == row.start else "прийти раньше"
                basis = f"Соседнее окно {adjacent.start.astimezone(timezone.utc):%H:%M}–{adjacent.end.astimezone(timezone.utc):%H:%M} UTC. Можно попросить {direction} на {minutes} мин."
                question = f"Сможете {direction} на {minutes} мин. и подтвердить участие"
                priority = 0
            else:
                basis = "Судил ранее, на текущий турнир ещё не зарегистрирован."
                question = "Сможете зарегистрироваться и подтвердить участие"
                priority = 1
            score = ratings.get(email, history.get(email))
            if not isinstance(score, (float, int)):
                score = None
            basis += " Оценка неизвестна." if score is None else f"Оценка: {score}."
            message = (f"Здравствуйте! {question} в качестве {role} "
                       f"на {interval} (поединок {row.match_id or row.slot_id})?")
            options.append(dict(email=email, basis=basis, message=message,
                                priority=priority, score=score, key=fingerprint([email, message, basis])))
        options.sort(key=contact_priority)
        item = dict(slot_id=row.slot_id, title=f"{row.match_id or row.slot_id} · {interval}", role=role,
                    problem=f"Открытых мест для роли {role}: {missing}. Проверьте квалификацию и запросите согласие.",
                    options=options)
        item["key"] = fingerprint(item)
        result.append(item)
    return result


def contact_priority(option):
    score = option["score"]
    return option["priority"], score is None, -(score or 0)


def contact_advice(item, option=None):
    """Render the action locally, using only the already calculated facts."""
    if option is None:
        return (f'Поединок {item["title"]}, роль {item["role"]}. '
                "Обратитесь к судьям, ещё не зарегистрированным на соревнование. "
                f'Спросите: «Сможете зарегистрироваться и подтвердить участие '
                f'в качестве {item["role"]} на это время?»')
    name = option.get("name") or option["email"]
    return (f'Поединок {item["title"]}, роль {item["role"]}. '
            f'Напишите судье {name}. Спросите: «{option["message"]}» '
            "Дождитесь согласия перед назначением.")


def fallback_advice(item):
    return contact_advice(item, item["options"][0] if item["options"] else None)


def rank_options(item):
    """Модель получает лишь коды и сформированные программой основания."""
    fallback = "Совет ИИ недоступен или отклонён. Показаны варианты по правилам."
    options = {f"J{i:02}": o for i, o in enumerate(item["options"], 1)}
    if not options:
        return fallback
    reasons = {
        "adjacent": "Соседнее окно позволяет запросить изменение времени участия.",
        "history": "Есть опыт прошлых соревнований. Можно запросить регистрацию.",
        "rating": "У кандидата наивысшая из известных оценок в списке.",
    }
    prompt, payload = ranking_prompt(item)
    try:
        from .benchmark.gigachat_client import complete_advice
        answer = complete_advice(prompt)
        if not isinstance(answer, dict):
            return fallback
        choice = options[answer["id"]]
        if contact_priority(choice) != min(map(contact_priority, options.values())):
            return fallback
        reason = answer["reason"]
        if reason not in payload[answer["id"]]["allowed_reasons"]:
            return fallback
    except (ImportError, KeyError, TypeError, ValueError, OSError, RuntimeError) as error:
        logging.getLogger(__name__).warning("Contact ranking failed: %s", type(error).__name__)
        return fallback
    choice["reason"] = reasons[reason] + " Доступность требует подтверждения."
    item["options"].remove(choice)
    item["options"].insert(0, choice)
    return "Первый адресат предложен ИИ. Проверьте основание и текст перед обращением."


def ranking_prompt(item):
    options = {f"J{i:02}": o for i, o in enumerate(item["options"], 1)}
    scores = [o["score"] for o in options.values() if o["score"] is not None]
    payload = {}
    for code, option in options.items():
        allowed = ["adjacent" if option["priority"] == 0 else "history"]
        if scores and option["score"] == max(scores):
            allowed.append("rating")
        payload[code] = {"basis": option["basis"], "allowed_reasons": allowed}
    prompt = (
        "Выбери, кому сначала написать для роли " + item["role"] +
        ". Участие требует подтверждения. Сначала соседнее окно, затем прошлый опыт. При одинаковом типе предпочти более высокую известную оценку. "
        "Верни только JSON с полями id и reason. В id укажи код выбранного адресата, "
        "в reason один точный код из его allowed_reasons. " + json.dumps(payload, ensure_ascii=False)
    )
    return prompt, payload
