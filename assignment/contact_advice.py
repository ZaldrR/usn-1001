"""Проверяемые предложения организатору для расширенного демо H-07."""
import json


def contact_case():
    """Синтетический кейс по структуре тайминга, заявок и оценок USN."""
    return {
        "case_id": "USN-DEMO-CLASSIC-M2-CONTACT",
        "contact_advice": True,
        "problem": "У одновременного поединка M2 нет обязательного резерва",
        "match_id": "M2",
        "date": "2026-11-20",
        "time_utc": "14:00–14:25",
        "reserve_minimum": 1,
        "reserve_maximum": 3,
        "current_reserves": 0,
        "locked_assignments": [
            {"judge_id": "J05", "match_id": "M1", "time_utc": "14:00–15:00", "role": "reserve"},
        ],
        "options": [
            {
                "id": "historical-J08", "action": "invite_previous_judge", "judge_id": "J08",
                "basis": "Судил прошлую классику, на текущий турнир не зарегистрирован.",
                "panel_scores": [3, 3, 2], "availability": "unknown",
                "request_time_utc": "14:00–14:25",
            },
            {
                "id": "adjacent-J07", "action": "ask_extend_availability", "judge_id": "J07",
                "basis": "Заявленное окно 13:00–14:00. Назначений в 14:00–14:25 в демо нет.",
                "panel_scores": [3, 2, 3], "availability": "extension_not_confirmed",
                "request_time_utc": "14:00–14:25", "extension_minutes": 25,
                "declared_window_utc": "13:00–14:00",
            },
        ],
    }


def contact_prompt(case):
    return (
        "Ты советник организатора USN. Объясни дефицит и предложи два способа связаться "
        "с судьями. Варианты уже проверены на известных данных. Готовность судить не подтверждена. "
        "Сохрани отдельно каждую опцию из options, не меняй ID, время и число минут. "
        "Не трогай locked_assignments. Напиши короткий текст вопроса каждому судье, который "
        "можно отправить после проверки организатором. В сообщении назови роль резерва, match_id, "
        "точный интервал UTC и спроси, может ли судья подтвердить доступность. "
        "Для продления укажи extension_minutes минут и начни с фразы «Вы указали окно», "
        "затем дословно declared_window_utc. Заявленная доступность не означает назначение. "
        "Не называй кандидата назначенным, даже предварительно, и не утверждай, что регистрация необязательна. "
        "Обоснуй выбор только фактами из basis и panel_scores. "
        "Верни JSON без Markdown. Формат: "
        '{"problem_summary":"…","proposals":[{"option_id":"…","judge_id":"…",'
        '"action":"…","request_time_utc":"…","availability":"…",'
        '"reason":"…","message":"…"}]}. '
        "В message обязательно используй интервал из request_time_utc как есть, "
        "слово UTC и знак вопроса. Исходный кейс: "
        + json.dumps(case, ensure_ascii=False, indent=2)
    )


def evaluate_contact(case, response, result):
    if not isinstance(response, dict):
        raise ValueError("Ответ должен быть JSON-объектом")
    summary = response.get("problem_summary")
    proposals = response.get("proposals")
    if not isinstance(summary, str) or not summary.strip() or not isinstance(proposals, list):
        raise ValueError("Нужны описание проблемы и список предложений")

    options = {option["id"]: option for option in case["options"]}
    errors = []
    used = set()
    checked = []
    for proposal in proposals:
        if not isinstance(proposal, dict):
            errors.append("Предложение должно быть JSON-объектом")
            continue
        option_id = proposal.get("option_id")
        if not isinstance(option_id, str) or option_id not in options or option_id in used:
            errors.append("Дублирующийся или неизвестный вариант")
            continue
        used.add(option_id)
        option = options[option_id]
        for key in ("judge_id", "action", "request_time_utc", "availability"):
            if proposal.get(key) != option[key]:
                errors.append(f"{option_id}: поле {key} противоречит данным кейса")
        text = proposal.get("message")
        required = ["UTC", case["match_id"], "резерв", "?"]
        if "extension_minutes" in option:
            required.extend((str(option["extension_minutes"]), "вы указали"))
        if not isinstance(text, str) or not all(part.lower() in text.lower() for part in required):
            errors.append(f"{option_id}: в сообщении нет роли, поединка, точного запроса или вопроса")
        if isinstance(text, str) and "вы назначены" in text.lower():
            errors.append(f"{option_id}: заявленное окно ошибочно названо назначением")
        reason = proposal.get("reason")
        if not isinstance(reason, str) or not reason.strip():
            errors.append(f"{option_id}: не объяснён выбор")
        interval = option["request_time_utc"]
        match = case["match_id"]
        date = case["date"]
        if "extension_minutes" in option:
            safe_message = (
                f'Здравствуйте! Вы указали окно {option["declared_window_utc"]} UTC. '
                f'Можете остаться ещё на {option["extension_minutes"]} минут '
                f'и подтвердить доступность в качестве резервного судьи поединка {match} '
                f'{date} в {interval} UTC?'
            )
        else:
            safe_message = (
                f'Здравствуйте! Можете ли вы принять приглашение в резерв поединка {match} '
                f'и подтвердить доступность {date} в {interval} UTC?'
            )
        checked.append({
            **proposal,
            "confirmation_required": True,
            "message_to_send_after_review": safe_message,
        })
    if used != options.keys():
        errors.append("Должны быть представлены оба варианта связи с судьёй")

    result.pop("judge_id", None)
    result.pop("reason", None)
    result.update(
        status="invalid_recommendation" if errors else "passed",
        errors=errors,
        problem_summary=summary,
        proposals=checked,
        deficit_status="open_until_confirmed",
    )
    return result
