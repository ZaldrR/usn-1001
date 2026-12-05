
import argparse
import csv
import hashlib
import json
import os
import re
import time
from contextlib import nullcontext
from datetime import datetime
from pathlib import Path
from urllib.request import Request, urlopen


if __package__ in (None, ""):
    import sys
    sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from assignment.benchmark.answer import evaluate_answer
from assignment.benchmark.prompt import PROMPT_VERSION, build_prompt


BENCHMARK_DIR = Path(__file__).resolve().parent
ROOT_DIR = BENCHMARK_DIR.parents[1]
RESULTS_DIR = BENCHMARK_DIR / "results"


def compatible_chat(endpoint, key, model, prompt):
    request = Request(
        endpoint,
        data=json.dumps({
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
        }).encode("utf-8"),
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    with urlopen(request, timeout=60) as response:
        payload = json.load(response)
    return payload["choices"][0]["message"]["content"]


# ==========================================
# НАСТРОЙКИ ЭКСПЕРИМЕНТА
# ==========================================

MODEL_NAMES = [
    "GigaChat-3-Lightning",
    "GigaChat-3-Pro",
    "GigaChat-2-Pro",
]

REPEATS = 3

# None = все case_*.json
# Например: ["case_07.json"]
SELECTED_CASES = None


# ==========================================
# ПРОВЕРКА ОДНОГО СЛУЧАЯ
# ==========================================

def run_case(chat, case_path, model_name, repeat):
    with case_path.open(
        "r", encoding="utf-8"
    ) as file:
        case_data = json.load(file)

    expected = case_data.pop("expected", None)
    prompt = build_prompt(case_data)
    result = {
        "case_id": case_data["case_id"],
        "model": model_name,
        "repeat": repeat,
        "prompt_version": PROMPT_VERSION,
        "prompt_hash": hashlib.sha256(
            prompt.encode("utf-8")
        ).hexdigest(),
        "judge_id": None,
        "reason": "",
        "status": "",
        "passed": "",
        "errors": "",
        "duration_sec": "",
        "raw_answer": "",
    }

    start = time.perf_counter()

    try:
        raw_answer = chat(prompt)

        result["duration_sec"] = round(
            time.perf_counter() - start, 3
        )

    except Exception as error:
        result["status"] = "api_error"
        result["errors"] = type(error).__name__

        return result

    result["raw_answer"] = raw_answer
    evaluate_answer(case_data, raw_answer, result, expected=expected, allow_json_fence=True)
    result["passed"] = result["status"] == "passed"
    result["errors"] = "; ".join(result["errors"])
    if expected:
        result["required_facts"] = " | ".join(expected["facts"])

    return result


# ==========================================
# ОСНОВНОЙ ЗАПУСК
# ==========================================

def main():
    parser = argparse.ArgumentParser(description="H-07 benchmark on synthetic cases")
    parser.add_argument("--model", action="append")
    parser.add_argument("--provider", choices=["gigachat", "deepseek", "qwen"], default="gigachat")
    parser.add_argument("--case", action="append")
    parser.add_argument("--repeats", type=int, default=REPEATS)
    args = parser.parse_args()
    if args.repeats < 1:
        parser.error("--repeats must be positive")
    from dotenv import load_dotenv

    load_dotenv(ROOT_DIR / ".env")
    endpoint = None
    if args.provider == "deepseek":
        endpoint = "https://api.deepseek.com/chat/completions"
        key_name = "DEEPSEEK_API_KEY"
        models = args.model or ["deepseek-flash"]
    elif args.provider == "qwen":
        workspace = os.getenv("DASHSCOPE_WORKSPACE_ID", "")
        if not re.fullmatch(r"[a-zA-Z0-9-]+", workspace):
            parser.error("Set DASHSCOPE_WORKSPACE_ID for Singapore Model Studio")
        endpoint = (
            f"https://{workspace}.ap-southeast-1.maas.aliyuncs.com"
            "/compatible-mode/v1/chat/completions"
        )
        key_name = "DASHSCOPE_API_KEY"
        models = args.model or ["qwen-plus"]
    else:
        import truststore
        from gigachat import GigaChat

        truststore.inject_into_ssl()
        key_name = "GIGACHAT_AUTH_KEY"
        models = args.model or MODEL_NAMES

    api_key = os.getenv(key_name)
    if not api_key:
        parser.error(f"Missing {key_name}")
    selected = args.case or SELECTED_CASES

    RESULTS_DIR.mkdir(
        parents=True,
        exist_ok=True
    )

    available_cases = {path.name: path for path in sorted(BENCHMARK_DIR.glob("case_*.json"))}
    if selected is None:
        case_paths = list(available_cases.values())
    else:
        unknown = set(selected) - available_cases.keys()
        if unknown:
            parser.error(f"Unknown benchmark cases: {', '.join(sorted(unknown))}")
        case_paths = [available_cases[name] for name in selected]
    if not case_paths:
        parser.error("No benchmark cases found")

    results = []

    for model_name in models:
        print(f"\n{'=' * 45}")
        print(f"МОДЕЛЬ: {model_name}")
        print(f"{'=' * 45}")

        session = nullcontext() if endpoint else GigaChat(
            credentials=api_key,
            scope="GIGACHAT_API_PERS",
            model=model_name,
            ca_bundle_file=str(
                BENCHMARK_DIR
                / "certs"
                / "russian_trusted_root_ca_pem.crt"
            ),
        )
        with session as client:
            if endpoint:
                def chat(prompt):
                    return compatible_chat(endpoint, api_key, model_name, prompt)
            else:
                def chat(prompt):
                    response = client.chat(prompt)
                    try:
                        return response.choices[0].message.content
                    except (AttributeError, IndexError, TypeError):
                        return None

            for case_path in case_paths:

                print(
                    f"\nПроверяем {case_path.name}"
                )

                for repeat in range(1, args.repeats + 1):

                    print(
                        f"Повтор {repeat}/{args.repeats}"
                    )

                    result = run_case(
                        chat,
                        case_path,
                        model_name,
                        repeat
                    )

                    results.append(result)

                    print(
                        "Статус:",
                        result["status"]
                    )

                    print(
                        "Выбор:",
                        result.get("judge_id")
                    )

                    if result["errors"]:
                        print(
                            "Ошибки:",
                            result["errors"]
                        )

                    if result["duration_sec"] != "":
                        print(
                            "Время:",
                            result["duration_sec"],
                            "с"
                        )

    # Уникальное имя файла для каждого запуска.
    timestamp = datetime.now().strftime(
        "%Y%m%d_%H%M%S_%f"
    )

    output_path = (
        RESULTS_DIR
        / f"benchmark_{timestamp}.csv"
    )

    fieldnames = [
        "case_id",
        "model",
        "repeat",
        "prompt_version",
        "prompt_hash",
        "judge_id",
        "reason",
        "status",
        "passed",
        "errors",
        "duration_sec",
        "raw_answer",
        "action",
        "problem_summary",
        "next_step",
        "resolution",
        "required_facts",
        "response_format",
        "proposals",
        "deficit_status",
    ]

    with output_path.open(
        "w",
        newline="",
        encoding="utf-8-sig"
    ) as file:

        writer = csv.DictWriter(
            file,
            fieldnames=fieldnames
        )

        writer.writeheader()
        writer.writerows(results)

    print(f"\n{'=' * 45}")
    print("ИТОГОВАЯ СТАТИСТИКА")
    print(f"{'=' * 45}")

    for model_name in models:

        model_results = [
            row for row in results
            if row["model"] == model_name
        ]

        successful = sum(
            row["status"] == "passed"
            for row in model_results
        )

        api_errors = sum(
            row["status"] == "api_error"
            for row in model_results
        )

        durations = [
            row["duration_sec"]
            for row in model_results
            if isinstance(
                row["duration_sec"], (int, float)
            )
        ]

        average = (
            round(sum(durations) / len(durations), 3)
            if durations else None
        )

        print(f"\n{model_name}")
        print(
            f"Успешно: {successful}/{len(model_results)}"
        )
        print(f"Ошибок API: {api_errors}")
        print(f"Среднее время: {average} с")

    print(f"\nCSV сохранён: {output_path}")


if __name__ == "__main__":
    main()
