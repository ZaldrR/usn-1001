import json
import re

from assignment.contact_advice import evaluate_contact

from .validators import validate_recommendation


def evaluate_answer(case_data, raw_answer, result, *, expected=None, allow_json_fence=False):
    """Разбирает JSON и проверяет ответ независимо от источника."""
    try:
        if allow_json_fence and isinstance(raw_answer, str):
            fenced = re.fullmatch(r"```(?:json)?\s*(.*?)\s*```", raw_answer.strip(), re.IGNORECASE | re.DOTALL)
            if fenced:
                raw_answer = fenced[1]
                result["response_format"] = "markdown_json"
        recommendation = json.loads(raw_answer)
        if case_data.get("contact_advice"):
            return evaluate_contact(case_data, recommendation, result)

        if not isinstance(recommendation, dict):
            raise ValueError(
                "Ответ должен быть JSON-объектом"
            )

        if "judge_id" not in recommendation:
            raise ValueError(
                "В ответе отсутствует judge_id"
            )

        judge_id = recommendation["judge_id"]
        reason = recommendation.get("reason", "")

        if judge_id is not None and not isinstance(
            judge_id, str
        ):
            raise ValueError(
                "judge_id должен быть строкой или null"
            )

        if not isinstance(reason, str):
            raise ValueError(
                "reason должен быть строкой"
            )

        result["judge_id"] = judge_id
        result["reason"] = reason

    except (ValueError, TypeError, KeyError, IndexError) as error:
        result["status"] = "format_error"
        result["errors"] = [str(error)]
        return result

    if expected is not None:
        action = recommendation.get("action")
        summary = recommendation.get("problem_summary")
        result.update(action=action, problem_summary=summary)
        errors = []
        if not any(
            action == option["action"] and judge_id in option["judge_ids"]
            for option in expected["decisions"]
        ):
            if not any(action == option["action"] for option in expected["decisions"]):
                errors.append("Неверное действие")
            if not any(judge_id in option["judge_ids"] for option in expected["decisions"]):
                errors.append("Недопустимый судья")
            if not errors:
                errors.append("Действие несовместимо с выбранным судьёй")
        if not reason.strip() or not isinstance(summary, str) or not summary.strip():
            errors.append("Нужны описание проблемы и объяснение")
        result.update(
            status="invalid_recommendation" if errors else "passed",
            errors=errors,
        )
        return result

    try:
        errors = validate_recommendation(
            case_data,
            recommendation
        )

    except (KeyError, TypeError, ValueError) as error:
        result["status"] = "validation_error"
        result["errors"] = [str(error)]
        return result

    if not errors and case_data.get("request_next_action"):
        if not reason.strip():
            errors.append("Нет объяснения рекомендации")
        summary = recommendation.get("problem_summary")
        if not isinstance(summary, str) or not summary.strip():
            errors.append("Нет текстового описания проблемы")
        resolution = recommendation.get("resolution")
        if not isinstance(resolution, str) or not resolution.strip():
            errors.append("Нет описания решения")
        reserve = case_data.get("assignment_role") == "reserve"
        slot = case_data["slot"]
        if len(set(slot["assigned_judges"])) >= slot["required_judges"]:
            expected_action = "no_action"
        elif judge_id is None:
            expected_action = "escalate_reserve_shortage" if reserve else "request_additional_judge"
        else:
            expected_action = "review_assignment"
        if recommendation.get("action") != expected_action:
            errors.append(f"Ожидается действие {expected_action}")

    if errors:
        result["status"] = "invalid_recommendation"
        result["errors"] = errors
    else:
        result["status"] = "passed"
        if case_data.get("request_next_action"):
            result["problem_summary"] = summary
            if expected_action != "escalate_reserve_shortage":
                result["resolution"] = resolution
            result["action"] = expected_action
            role = "резервного судью" if case_data.get("assignment_role") == "reserve" else "судью"
            if expected_action == "review_assignment":
                result["next_step"] = (
                    f"Подтвердить назначение {judge_id} на слот {slot['id']} "
                    f"({slot['date']}, {slot['time']} UTC)."
                )
            elif expected_action == "escalate_reserve_shortage":
                match = case_data.get("match_id") or slot["id"]
                result["next_step"] = f"Отметить поединок {match} как проблемный."
                result["resolution"] = (
                    "Проверить перераспределение среди заявившихся судей без конфликтов и потери резерва "
                    "в других поединках. Если подходящей перестановки нет, передать дефицит организатору. "
                    "Поединок без обязательного резерва не готов."
                )
            elif expected_action == "request_additional_judge":
                result["next_step"] = (
                    f"Найти {role} на слот {slot['id']} "
                    f"({slot['date']}, {slot['time']} UTC) и подтвердить его доступность."
                )

    return result
