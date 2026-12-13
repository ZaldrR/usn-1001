"""Participant responses to published assignments."""

from hashlib import sha256


RESULTS = {"confirmed": "Подтверждено", "declined": "Отказ"}


def assignment_responses(competition, schedule, only_email=None):
    if not competition or not schedule:
        return []

    rows = []
    games = competition.games if competition.games is not None else competition.judge_slots
    for index, game in enumerate(games, 1):
        for email, position in [
            *((email, "Основной судья") for email in schedule.assignments.get(game.id, [])),
            (schedule.reserves.get(game.id), "Резерв"),
        ]:
            if not email or (only_email is not None and email.casefold() != only_email.casefold()):
                continue
            identity = "|".join((game.id, game.start.isoformat(), game.end.isoformat(), email, position))
            key = sha256(identity.encode()).hexdigest()
            rows.append({"key": key, "game": game, "email": email, "position": position,
                         "anchor": f"slot-{index}", "reminder_sent_at": schedule.reminders.get(key, ""),
                         "status": RESULTS.get(schedule.responses.get(key), "Ожидает подтверждения")})
    return rows
