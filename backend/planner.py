"""Single-day scheduler.

Fixed tasks (office hours, appointments) are immovable blocks. Flexible
tasks are placed greedily around them, highest priority first, each chained
with real travel time from the previously placed location — starting from
the user's home location.
"""

from datetime import datetime

DAY_START_MIN = 6 * 60      # 06:00
DAY_END_MIN = 23 * 60       # 23:00

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2}
WINDOW_ORDER = {"morning": 0, "afternoon": 1, "evening": 2, "any": 3}
WINDOW_RANGES = {
    "morning": (DAY_START_MIN, 12 * 60),      # 06:00 - 12:00
    "afternoon": (12 * 60, 17 * 60),          # 12:00 - 17:00
    "evening": (17 * 60, 21 * 60),            # 17:00 - 21:00
    "any": (DAY_START_MIN, DAY_END_MIN),
}


def _parse_hhmm(value):
    if not value:
        return None
    parts = str(value).split(":")
    return int(parts[0]) * 60 + int(parts[1])


def find_free_slot(busy, block_len, wstart, wend):
    """Earliest start within [wstart, wend] fitting block_len, avoiding busy."""
    cursor = wstart
    for bs, be in sorted(busy):
        bs_eff = max(bs, wstart)
        be_eff = min(be, wend)
        if bs_eff > cursor and bs_eff - cursor >= block_len:
            return cursor
        cursor = max(cursor, be_eff)
        if cursor >= wend:
            break
    if wend - cursor >= block_len:
        return cursor
    return None


def find_nearest_free_slot(busy, block_len, wstart, wend, preferred_start):
    """Find a free slot closest to a movable task's previous start time."""
    intervals = []
    cursor = wstart
    for busy_start, busy_end in sorted(busy):
        if busy_end <= wstart or busy_start >= wend:
            continue
        if busy_start > cursor:
            intervals.append((cursor, min(busy_start, wend)))
        cursor = max(cursor, busy_end)
        if cursor >= wend:
            break
    if cursor < wend:
        intervals.append((cursor, wend))

    candidates = []
    for start, end in intervals:
        latest_start = end - block_len
        if latest_start < start:
            continue
        candidate = min(max(preferred_start, start), latest_start)
        candidates.append((abs(candidate - preferred_start), candidate))
    return min(candidates)[1] if candidates else None


def plan_day(tasks, travel_times, date_str, home_location=None):
    """
    Build a conflict-free schedule for one day.

    travel_times: dict[(loc_a, loc_b)] -> duration seconds (from Google Maps)
    home_location: starting point for the day's first commute leg
    """
    datetime.strptime(date_str, "%Y-%m-%d")  # validate

    fixed = []
    flexible = []
    for t in tasks:
        if t.get("start_time") and t.get("end_time"):
            fixed.append(t)
        else:
            flexible.append(t)

    busy = []
    blocks = []

    # Fixed blocks are immovable
    for t in fixed:
        s = _parse_hhmm(t["start_time"])
        e = _parse_hhmm(t["end_time"])
        busy.append((s, e))
        blocks.append({
            "type": "fixed",
            "title": t.get("title", "Task"),
            "start_min": s,
            "end_min": e,
            "location": t.get("location"),
            "task_id": t.get("id"),
            "task_category": t.get("type", "life"),
        })

    # Flexible: highest priority first, then earliest preferred window
    flexible.sort(key=lambda t: (
        PRIORITY_ORDER.get(t.get("priority", "medium"), 1),
        WINDOW_ORDER.get(t.get("preferred_window", "any"), 3),
    ))

    current_loc = home_location  # day starts at home

    for t in flexible:
        duration = int(t.get("duration_min", 60))
        pref = t.get("preferred_window", "any")
        wstart, wend = WINDOW_RANGES.get(pref, WINDOW_RANGES["any"])
        has_custom_window = False
        if t.get("window_start") and t.get("window_end"):
            try:
                custom_start = _parse_hhmm(t["window_start"])
                custom_end = _parse_hhmm(t["window_end"])
            except (TypeError, ValueError, IndexError):
                custom_start = custom_end = None
            if custom_start is not None and custom_end is not None and DAY_START_MIN <= custom_start < custom_end <= DAY_END_MIN:
                wstart, wend = custom_start, custom_end
                has_custom_window = True

        # Travel from wherever we are (home for the first task) to this task
        travel_min = 0
        if current_loc and t.get("location") and current_loc != t.get("location"):
            sec = travel_times.get((current_loc, t["location"]))
            if sec is None:
                sec = travel_times.get((t["location"], current_loc))
            if sec is None:
                sec = 900  # 15 min default
            travel_min = sec // 60

        block_len = duration + travel_min
        preferred_start = t.get("preferred_start_min")
        if isinstance(preferred_start, int):
            slot = find_nearest_free_slot(
                busy, block_len, wstart, wend, preferred_start - travel_min
            )
        else:
            slot = find_free_slot(busy, block_len, wstart, wend)
        if slot is None and not has_custom_window:
            slot = find_free_slot(busy, block_len, DAY_START_MIN, DAY_END_MIN)

        if slot is None:
            continue  # could not fit today

        task_start = slot + travel_min
        task_end = task_start + duration

        busy.append((slot, task_end))
        busy.sort()

        if travel_min > 0:
            blocks.append({
                "type": "travel",
                "title": f"Travel → {t.get('title')}",
                "start_min": slot,
                "end_min": task_start,
                "location": t.get("location"),
                "task_id": t.get("id"),
                "travel_from": current_loc,
                "travel_to": t.get("location"),
                "duration_sec": travel_min * 60,
            })
        blocks.append({
            "type": "task",
            "title": t.get("title", "Task"),
            "start_min": task_start,
            "end_min": task_end,
            "location": t.get("location"),
            "task_id": t.get("id"),
            "duration_min": duration,
            "travel_min": travel_min,
            "adjustable": True,
            "replaceable": True,
        })

        current_loc = t.get("location")

    blocks.sort(key=lambda b: b["start_min"])
    return blocks
