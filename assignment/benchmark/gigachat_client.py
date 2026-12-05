import json
import os
import time
from pathlib import Path

import truststore
from dotenv import load_dotenv
from gigachat import GigaChat

from .answer import evaluate_answer
from .prompt import build_prompt


ROOT_DIR = Path(__file__).resolve().parents[2]
BENCHMARK_DIR = Path(__file__).resolve().parent

CERT_PATH = (
    BENCHMARK_DIR
    / "certs"
    / "russian_trusted_root_ca_pem.crt"
)

DEFAULT_MODEL = "GigaChat-2-Pro"

truststore.inject_into_ssl()


def get_recommendation(case_data, model=DEFAULT_MODEL, *, include_raw=False):
    """
    Получает и проверяет рекомендацию GigaChat.

    case_data: словарь с данными проблемного слота.
    model: идентификатор модели GigaChat.

    Возвращает словарь с результатом проверки.
    Никаких назначений в базе данных не выполняет.
    """

    result = {
        "case_id": case_data.get("case_id"),
        "model": model,
        "status": None,
        "judge_id": None,
        "reason": "",
        "errors": [],
        "duration_sec": None,
    }

    load_dotenv(os.environ.get("H07_ENV_FILE", ROOT_DIR / ".env"))
    api_key = os.getenv("GIGACHAT_AUTH_KEY")

    if not api_key:
        result["status"] = "config_error"
        result["errors"] = [
            "Не найден GIGACHAT_AUTH_KEY в .env"
        ]
        return result

    try:
        prompt = build_prompt(case_data)

        start = time.perf_counter()

        with GigaChat(
            credentials=api_key,
            scope="GIGACHAT_API_PERS",
            model=model,
            ca_bundle_file=os.environ.get("H07_CA_BUNDLE", str(CERT_PATH)),
            timeout=10.0,
        ) as client:
            response = client.chat(prompt)

        result["duration_sec"] = round(
            time.perf_counter() - start,
            3
        )

    except Exception as error:
        result["status"] = "api_error"
        result["errors"] = [
            f"Ошибка обращения к GigaChat: "
            f"{type(error).__name__}"
        ]
        return result

    try:
        raw_answer = response.choices[0].message.content
    except (AttributeError, IndexError, TypeError):
        result["status"] = "format_error"
        result["errors"] = ["В ответе GigaChat отсутствует сообщение"]
        return result

    if include_raw:
        result["raw_answer"] = raw_answer
    return evaluate_answer(case_data, raw_answer, result, allow_json_fence=True)


if __name__ == "__main__":
    test_path = BENCHMARK_DIR / "case_01.json"

    with test_path.open("r", encoding="utf-8") as file:
        test_case = json.load(file)

    result = get_recommendation(test_case)

    print(
        json.dumps(
            result,
            ensure_ascii=False,
            indent=2
        )
    )


def complete_advice(prompt, *, raw_output=False):
    load_dotenv(os.environ.get("H07_ENV_FILE", ROOT_DIR / ".env"))
    try:
        with GigaChat(credentials=os.environ["GIGACHAT_AUTH_KEY"], scope="GIGACHAT_API_PERS",
                      model=DEFAULT_MODEL, ca_bundle_file=str(CERT_PATH), timeout=10.0) as client:
            raw = client.chat(prompt).choices[0].message.content
    except Exception as error:
        raise RuntimeError("Сервис рекомендаций недоступен") from error
    if not isinstance(raw, str):
        raise ValueError("Нет текста")
    if raw_output:
        return raw
    return json.loads(raw.strip().removeprefix("```json").removesuffix("```").strip())
