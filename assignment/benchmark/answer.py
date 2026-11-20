import json

from .validators import validate_recommendation


def evaluate_answer(case_data, raw_answer, result):
    """Разбирает JSON и проверяет ответ независимо от источника."""
    try:
        recommendation = json.loads(raw_answer)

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

    try:
        errors = validate_recommendation(
            case_data,
            recommendation
        )

    except (KeyError, TypeError, ValueError) as error:
        result["status"] = "validation_error"
        result["errors"] = [str(error)]
        return result

    if errors:
        result["status"] = "invalid_recommendation"
        result["errors"] = errors
    else:
        result["status"] = "passed"

    return result
