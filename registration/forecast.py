"""Group consecutive games for display only. Never add shortages across games."""


def group_games(rows, forecast=False):
    periods = []
    for row in sorted(rows, key=lambda r: (r.start, r.end)):
        key = (tuple(w.id for w in row.windows), row.remaining if forecast else None,
               row.needs_backup if forecast else None)
        if (periods and periods[-1]["key"] == key and periods[-1]["end"] == row.start
                and periods[-1]["start"].date() == row.start.date()):
            periods[-1]["end"] = row.end
            periods[-1]["games"].append(row)
        else:
            periods.append(dict(key=key, start=row.start, end=row.end, games=[row],
                                missing=row.remaining, backup=row.needs_backup))
    return periods
