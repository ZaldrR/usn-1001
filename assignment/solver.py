"""Жадная расстановка по карте доступности и выгрузка H-07."""

from collections import defaultdict
from datetime import datetime, time, timedelta, timezone

from registration.domain.availability import SlotAvailability


def _overlap(a: SlotAvailability, b: SlotAvailability) -> bool:
    return a.start < b.end and b.start < a.end


def _available(row: SlotAvailability) -> set[str]:
    return {email.strip().lower() for email in row.judges if email.strip()}


def assign_judges(
    rows: list[SlotAvailability], ratings: dict[str, float], *, fixed_main=None, fixed_reserves=None,
) -> dict[str, list[str]]:
    """Заполняет сначала окна с меньшим числом кандидатов."""
    available = {row.slot_id: _available(row) for row in rows}
    ordered = sorted(rows, key=lambda row: (len(available[row.slot_id]), row.start, row.slot_id))
    occupied = defaultdict(list)
    fixed_main = fixed_main or {}
    fixed_reserves = fixed_reserves or {}
    assignments = {row.slot_id: list(fixed_main.get(row.slot_id, [])) for row in rows}
    for row in rows:
        for email in assignments[row.slot_id]:
            occupied[email].append(row)
    for group in _match_groups(rows):
        for email in {fixed_reserves.get(row.slot_id) for row in group} - {None}:
            occupied[email].extend(group)
    for row in ordered:
        candidates = [
            email for email in available[row.slot_id]
            if not any(_overlap(row, other) for other in occupied[email])
        ]
        candidates.sort(key=lambda email: (email not in ratings, -ratings.get(email, 0),
                                            len(occupied[email]), email))
        assigned = candidates[:max(0, row.required - len(assignments[row.slot_id]))]
        assignments[row.slot_id].extend(assigned)
        for email in assigned:
            occupied[email].append(row)
    return assignments


def _match_groups(rows):
    groups = defaultdict(list)
    for row in rows:
        key = ("match", row.match_id) if row.match_id else ("slot", row.slot_id)
        groups[key].append(row)
    return groups.values()


def assign_reserves(rows, assignments, ratings, *, max_per_match=1, fixed_reserves=None):
    """Назначает резерв по коллегиям с возможностью общего резерва."""
    occupied = defaultdict(list)
    for row in rows:
        for email in assignments[row.slot_id]:
            occupied[email].append(row)

    groups = [(group, set.intersection(*map(_available, group))) for group in _match_groups(rows)]
    groups.sort(key=lambda item: (len(item[1]), item[0][0].start, item[0][0].slot_id))
    fixed_reserves = fixed_reserves or {}
    reserves = {}
    for group, _ in groups:
        for email in {fixed_reserves.get(row.slot_id) for row in group} - {None}:
            occupied[email].extend(group)
    for group, candidates in groups:
        pinned = {fixed_reserves.get(row.slot_id) for row in group} - {None}
        if pinned:
            for row in group:
                reserves[row.slot_id] = fixed_reserves.get(row.slot_id) or min(pinned & _available(row), default=None)
            continue
        free = [
            email for email in candidates
            if not any(_overlap(row, other) for row in group for other in occupied[email])
        ]
        chosen = min(free, key=lambda email: (email not in ratings, -ratings.get(email, 0), email),
                     default=None)
        selected = {chosen} if chosen is not None else set()
        if chosen is not None:
            occupied[chosen].extend(group)
        for index, row in enumerate(group):
            reserve = chosen or min(selected & _available(row), default=None)
            if chosen is not None and index > 0 and len(selected) < max_per_match:
                alternatives = _available(row) - selected
                free_alternatives = [
                    email for email in alternatives
                    if not any(_overlap(covered, other) for covered in group for other in occupied[email])
                ]
                alternative = min(
                    free_alternatives,
                    key=lambda email: (email not in ratings, -ratings.get(email, 0), email),
                    default=None,
                )
                if alternative is not None:
                    reserve = alternative
                    selected.add(alternative)
                    occupied[alternative].extend(group)
            reserves[row.slot_id] = reserve
    return reserves


def _time_range(start: datetime, end: datetime, next_day: datetime) -> str:
    end_time = "24:00" if end == next_day else end.strftime("%H:%M")
    return f"{start:%H:%M}-{end_time}"


def h07_payload(
    competition_id: str,
    rows: list[SlotAvailability],
    assignments: dict[str, list[str]],
    ratings: dict[str, float],
    *, reserves=None,
) -> list[dict]:
    """Представляет оставшиеся дефициты без персональных данных."""
    judges = sorted(set().union(*(_available(row) for row in rows)))
    judge_ids = {email: f"J{index:02d}" for index, email in enumerate(judges, 1)}
    occupied = defaultdict(list)
    for row in rows:
        for email in assignments[row.slot_id]:
            occupied[email].append(row)

    work = [(row, assignments[row.slot_id], row.required, "main", [row]) for row in rows]
    if reserves is not None:
        for group in _match_groups(rows):
            for email in {reserves[row.slot_id] for row in group} - {None}:
                occupied[email].extend(group)
            first = min(group, key=lambda row: (row.start, row.slot_id))
            if all(reserves[row.slot_id] is None for row in group):
                work.append((first, [], 1, "reserve", group))

    cases = []
    for row, assigned, required, role, coverage in work:
        missing = required - len(assigned)
        if missing <= 0:
            continue
        start = row.start.astimezone(timezone.utc)
        end = max(covered.end for covered in coverage).astimezone(timezone.utc)
        day = datetime.combine(start.date(), time.min, timezone.utc)
        next_day = day + timedelta(days=1)
        if end > next_day:
            raise ValueError(f"Слот {row.slot_id} пересекает полночь UTC и не помещается в формат H-07")

        available = set.intersection(*map(_available, coverage))
        candidates = []
        for email in judges:
            if email in assigned:
                continue
            busy_slots = {
                _time_range(max(other.start.astimezone(timezone.utc), day),
                            min(other.end.astimezone(timezone.utc), next_day), next_day)
                for other in occupied[email] if other.start < next_day and day < other.end
            }
            candidates.append({
                "id": judge_ids[email],
                "available": email in available,
                "rating": ratings.get(email),
                "busy_slots": sorted(busy_slots),
            })
        cases.append({
            "case_id": f"USN-{competition_id}-{row.slot_id}" + ("-reserve" if role == "reserve" else ""),
            "assignment_role": role,
            "match_id": row.match_id,
            "covered_slots": [covered.slot_id for covered in coverage],
            "request_next_action": True if role == "reserve" else False,
            "problem": "Нет обязательного резервного судьи" if role == "reserve" else f"Не хватает основных судей: {missing}",
            "slot": {
                "id": row.slot_id,
                "date": start.date().isoformat(),
                "time": _time_range(start, end, next_day),
                "required_judges": required,
                "assigned_judges": [judge_ids[email] for email in assigned],
            },
            "candidates": candidates,
        })
    return cases
