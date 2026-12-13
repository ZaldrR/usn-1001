"""Связь с системой заказчика USN (критерии готовности 1 и 9).

Пока USN_USE_MOCKS=true, данные берутся из mocks/competitions.json.
Пути API — заглушки: реальные сверяем со Swagger заказчика
(по договорённости команды — вручную или только локальной нейросетью)."""
import json
from datetime import datetime

from django.conf import settings

from .domain.types import Competition, JudgeSlot, RoleRegistration

def _dt(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


def _parse_competition(raw: dict) -> Competition:
    """Перевод формата API (camelCase) во внутренние классы. TODO: сверить поля со Swagger."""
    return Competition(
        id=raw["id"], title=raw["title"], format=raw["format"],
        starts_at=_dt(raw["startsAt"]), ends_at=_dt(raw["endsAt"]),
        roles=[RoleRegistration(r["role"], r["isOpen"], _dt(r["closesAt"])) for r in raw["roles"]],
        judge_slots=[JudgeSlot(s["id"], _dt(s["start"]), _dt(s["end"]), s["requiredJudges"], s.get("matchId"))
                     for s in raw["judgeSlots"]],
        games=[JudgeSlot(g["id"], _dt(g["start"]), _dt(g["end"]), g["requiredJudges"], g["matchId"])
               for g in raw.get("games", [])],
        description=raw.get("description", ""), location=raw.get("location", ""),
    )


def get_open_competitions() -> list[Competition]:
    if settings.USN_USE_MOCKS:
        raw = json.loads((settings.USN_MOCKS_DIR / "competitions.json").read_text(encoding="utf-8"))
    else:
        return local_catalog()
    return [_parse_competition(c) for c in raw]


def get_competition(competition_id: str) -> Competition | None:
    return next((c for c in get_open_competitions() if c.id == competition_id), None)



def local_catalog():
    from datetime import datetime, time, timezone
    from .models import USNCompetition

    def at(day, clock):
        return datetime.combine(day, clock, tzinfo=timezone.utc)

    result = []
    for record in USNCompetition.objects.prefetch_related("usnavailabilityslot_set", "usngame_set"):
        start = _dt(record.metadata["date_start"])
        end = _dt(record.metadata["date_end"])
        deadline = at(end.date(), time.max)
        flags = record.metadata.get("registration_flags", {})
        roles = [
            RoleRegistration(role, flags.get(role, False), deadline)
            for role in ("Player", "Voter", "Adviser", "Viewer")
        ]
        slots = [
            JudgeSlot(str(slot.external_id), at(slot.day, slot.start_time),
                      at(slot.day, slot.end_time), 0)
            for slot in record.usnavailabilityslot_set.all()
        ]
        games = []
        # The live games response has no date. Map only unambiguous single-day games.
        required = getattr(settings, "USN_PANEL_SIZE", {}).get(str(record.external_id))
        if start.date() == end.date() and isinstance(required, int) and required > 0:
            for game in sorted(record.usngame_set.all(), key=lambda g: (g.start_time or time.max, g.external_id)):
                if game.start_time and game.end_time and game.start_time < game.end_time:
                    games.append(JudgeSlot(f"game-{game.external_id}", at(start.date(), game.start_time),
                                           at(start.date(), game.end_time), required, str(game.external_id)))
        result.append(Competition(str(record.external_id), record.name,
                                  record.metadata.get("competition_type", ""),
                                  at(start.date(), time.min), deadline, roles, slots, games,
                                  description=record.metadata.get("description", ""),
                                  location=record.metadata.get("location", "")))
    return result
