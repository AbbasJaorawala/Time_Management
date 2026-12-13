"""DayFlow backend — Flask API serving the frontend + day planning."""

import os
import json
import uuid
import tempfile
from datetime import datetime
from urllib.parse import urlparse
from flask import Flask, request, jsonify

from planner import plan_day
from maps_client import get_travel_time

# Serve the frontend from the same origin (fixes the GET / 404 + CORS)
app = Flask(__name__, static_folder="../frontend", static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
TASKS_FILE = os.path.join(BASE_DIR, "tasks.json")
HOME_FILE = os.path.join(BASE_DIR, "home.json")
DEFAULT_HOME = "Home"
MAX_TASKS = 100
MAX_LOCATIONS = 10
VALID_TASK_TYPES = {
    "study", "gym", "sports", "entertainment", "work", "prayer", "meal", "break", "life"
}
VALID_WINDOWS = {"morning", "afternoon", "evening", "any"}
VALID_PRIORITIES = {"high", "medium", "low"}
VALID_ENERGY_LEVELS = {"balanced", "focused", "gentle"}
VALID_TRAVEL_MODES = {"driving", "walking", "bicycling", "transit"}

# Smart defaults so the user only has to type a task name (+ optional place)
SMART_DEFAULTS = {
    "gym": {"priority": "high", "preferred_window": "morning", "duration_min": 60},
    "workout": {"priority": "high", "preferred_window": "morning", "duration_min": 60},
    "office": {"priority": "high", "preferred_window": "morning", "duration_min": 480},
    "work": {"priority": "high", "preferred_window": "morning", "duration_min": 480},
    "breakfast": {"priority": "high", "preferred_window": "morning", "duration_min": 30},
    "lunch": {"priority": "medium", "preferred_window": "afternoon", "duration_min": 45},
    "dinner": {"priority": "medium", "preferred_window": "evening", "duration_min": 45},
    "snack": {"priority": "low", "preferred_window": "afternoon", "duration_min": 15},
    "prayer": {"priority": "high", "preferred_window": "any", "duration_min": 15},
    "wedding": {"priority": "high", "preferred_window": "any", "duration_min": 180},
    "meeting": {"priority": "high", "preferred_window": "any", "duration_min": 60},
    "swimming": {"priority": "medium", "preferred_window": "evening", "duration_min": 60},
    "jogging": {"priority": "medium", "preferred_window": "morning", "duration_min": 30},
    "run": {"priority": "medium", "preferred_window": "morning", "duration_min": 30},
    "badminton": {"priority": "medium", "preferred_window": "evening", "duration_min": 60},
    "football": {"priority": "medium", "preferred_window": "evening", "duration_min": 60},
    "episode": {"priority": "low", "preferred_window": "evening", "duration_min": 60},
    "movie": {"priority": "low", "preferred_window": "evening", "duration_min": 120},
    "salon": {"priority": "low", "preferred_window": "afternoon", "duration_min": 60},
}


def load_json(path, default):
    if not os.path.exists(path):
        return default
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as error:
        raise RuntimeError(f"Invalid JSON data in {os.path.basename(path)}") from error


def save_json(path, data):
    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=os.path.dirname(path), delete=False
        ) as f:
            temp_path = f.name
            json.dump(data, f, indent=2, ensure_ascii=False)
        os.replace(temp_path, path)
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)


def load_tasks():
    tasks = load_json(TASKS_FILE, [])
    if not isinstance(tasks, list) or any(not isinstance(task, dict) for task in tasks):
        raise RuntimeError("The saved task list has an invalid format.")
    return tasks


def save_tasks(tasks):
    save_json(TASKS_FILE, tasks)


def load_home():
    data = load_json(HOME_FILE, {"home_location": DEFAULT_HOME})
    if not isinstance(data, dict):
        raise RuntimeError("The saved home location has an invalid format.")
    location = data.get("home_location", DEFAULT_HOME)
    try:
        return validate_location(location, "Saved home location", allow_empty=False)
    except ValueError as error:
        raise RuntimeError("The saved home location has an invalid format.") from error


def save_home(loc):
    save_json(HOME_FILE, {"home_location": loc})


def read_json_object():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object.")
    return data


def validate_date(value):
    if not isinstance(value, str):
        raise ValueError("Date must use YYYY-MM-DD format.")
    try:
        parsed = datetime.strptime(value, "%Y-%m-%d")
    except ValueError as error:
        raise ValueError("Date must use YYYY-MM-DD format.") from error
    if parsed.strftime("%Y-%m-%d") != value:
        raise ValueError("Date must use YYYY-MM-DD format.")
    return value


def parse_time(value, field_name, allow_empty=False):
    if allow_empty and value == "":
        return None
    if not isinstance(value, str) or len(value) != 5 or value[2] != ":":
        raise ValueError(f"{field_name} must use HH:MM format.")
    if not value[:2].isdigit() or not value[3:].isdigit():
        raise ValueError(f"{field_name} must use HH:MM format.")
    hour, minute = int(value[:2]), int(value[3:])
    if hour > 23 or minute > 59:
        raise ValueError(f"{field_name} must be a valid time.")
    return hour * 60 + minute


def validate_location(value, field_name="Location", allow_empty=True):
    if value is None and allow_empty:
        return ""
    if not isinstance(value, str):
        raise ValueError(f"{field_name} must be text.")
    value = value.strip()
    if (not allow_empty and not value) or len(value) > 200 or any(ord(char) < 32 for char in value):
        raise ValueError(f"{field_name} must be between 1 and 200 characters.")
    return value


def infer_task_type(title):
    normalized = title.casefold()
    if any(word in normalized for word in ("prayer", "pray", "meditation", "worship")):
        return "prayer"
    if any(word in normalized for word in ("breakfast", "lunch", "dinner", "meal")):
        return "meal"
    if any(word in normalized for word in ("snack", "tea break", "coffee break")):
        return "break"
    if any(word in normalized for word in ("study", "exam", "flashcard", "chapter", "quiz")):
        return "study"
    if any(word in normalized for word in ("gym", "workout", "exercise", "stretch")):
        return "gym"
    if any(word in normalized for word in ("sport", "run", "badminton", "football", "swim")):
        return "sports"
    if any(word in normalized for word in ("movie", "film", "episode", "album", "podcast")):
        return "entertainment"
    if "office" in normalized or "work" in normalized or "inbox" in normalized:
        return "work"
    return "life"


def validate_task(data, allow_id=True):
    if not isinstance(data, dict):
        raise ValueError("Each task must be a JSON object.")
    title = data.get("title", "")
    if not isinstance(title, str):
        raise ValueError("Task title must be text.")
    title = " ".join(title.split())
    if not title or len(title) > 120:
        raise ValueError("Task title must be between 1 and 120 characters.")

    task_type = data.get("type", infer_task_type(title))
    if not isinstance(task_type, str) or task_type not in VALID_TASK_TYPES:
        raise ValueError("Choose a supported task category.")

    duration = data.get("duration_min", 60)
    if isinstance(duration, bool) or not isinstance(duration, int) or not 5 <= duration <= 720:
        raise ValueError("Task duration must be a whole number between 5 and 720 minutes.")

    start_time = data.get("start_time", "")
    end_time = data.get("end_time", "")
    start_min = parse_time(start_time, "Start time", allow_empty=True)
    end_min = parse_time(end_time, "End time", allow_empty=True)
    if (start_min is None) != (end_min is None):
        raise ValueError("Provide both a start time and an end time, or leave both empty.")
    if start_min is not None and end_min <= start_min:
        raise ValueError("End time must be after start time.")

    priority = data.get("priority", "medium")
    if not isinstance(priority, str) or priority not in VALID_PRIORITIES:
        raise ValueError("Choose a supported task priority.")
    preferred_window = data.get("preferred_window", "any")
    if not isinstance(preferred_window, str) or preferred_window not in VALID_WINDOWS:
        raise ValueError("Choose a supported preferred time window.")

    window_start = data.get("window_start", "")
    window_end = data.get("window_end", "")
    parsed_window_start = parse_time(window_start, "Available start", allow_empty=True)
    parsed_window_end = parse_time(window_end, "Available end", allow_empty=True)
    if (parsed_window_start is None) != (parsed_window_end is None):
        raise ValueError("Provide both available times, or leave both empty.")
    if parsed_window_start is not None and parsed_window_start >= parsed_window_end:
        raise ValueError("Available end must be after available start.")
    if parsed_window_start is not None and (parsed_window_start < 6 * 60 or parsed_window_end > 23 * 60):
        raise ValueError("Available times must fall between 06:00 and 23:00.")

    task = {
        "title": title,
        "type": task_type,
        "location": validate_location(data.get("location", "")),
        "duration_min": duration,
        "start_time": start_time,
        "end_time": end_time,
        "priority": priority,
        "preferred_window": preferred_window,
        "movable": data.get("movable", False),
    }
    if not isinstance(task["movable"], bool):
        raise ValueError("Movable must be true or false.")
    if window_start:
        task["window_start"] = window_start
        task["window_end"] = window_end
    if "date" in data and data["date"] not in (None, ""):
        task["date"] = validate_date(data["date"])
    if "energy" in data:
        energy = data["energy"]
        if not isinstance(energy, str) or energy not in VALID_ENERGY_LEVELS:
            raise ValueError("Choose a supported energy level.")
        task["energy"] = energy
    if allow_id and data.get("id"):
        try:
            task["id"] = str(uuid.UUID(str(data["id"])))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("Task id must be a valid UUID.") from error
    return task


def task_signature(task):
    return (
        task.get("title", "").strip().casefold(),
        task.get("type", "life"),
        task.get("location", "").strip().casefold(),
        task.get("date", ""),
        task.get("start_time", ""),
        task.get("end_time", ""),
        task.get("duration_min", 60),
        task.get("preferred_window", "any"),
        task.get("priority", "medium"),
    )


def fixed_tasks_overlap(first, second):
    if not (first.get("start_time") and first.get("end_time")
            and second.get("start_time") and second.get("end_time")):
        return False
    if first.get("date") and second.get("date") and first["date"] != second["date"]:
        return False

    first_start = parse_time(first["start_time"], "Start time")
    first_end = parse_time(first["end_time"], "End time")
    second_start = parse_time(second["start_time"], "Start time")
    second_end = parse_time(second["end_time"], "End time")
    return first_start < second_end and second_start < first_end


def reflow_day(tasks, date_str):
    """Replan movable events around fixed commitments without needlessly moving them."""
    day_tasks = [
        task for task in tasks
        if task.get("date") == date_str
        or (not task.get("date") and not task.get("movable")
            and task.get("start_time") and task.get("end_time"))
    ]
    planner_tasks = []
    previous_times = {}
    for task in day_tasks:
        planner_task = dict(task)
        if task.get("movable"):
            task_id = task.get("id")
            if task_id:
                previous_times[task_id] = (task.get("start_time", ""), task.get("end_time", ""))
                if task.get("start_time"):
                    planner_task["preferred_start_min"] = parse_time(
                        task["start_time"], "Start time"
                    )
            planner_task["start_time"] = ""
            planner_task["end_time"] = ""
        planner_tasks.append(planner_task)

    planned = plan_day(planner_tasks, {}, date_str)
    blocks_by_id = {
        block["task_id"]: block for block in planned
        if block.get("type") == "task" and block.get("task_id")
    }
    rescheduled = []
    unscheduled = []
    for task in day_tasks:
        if not task.get("movable") or not task.get("id"):
            continue
        block = blocks_by_id.get(task["id"])
        old_start, old_end = previous_times[task["id"]]
        if block:
            task["start_time"] = f"{block['start_min'] // 60:02d}:{block['start_min'] % 60:02d}"
            task["end_time"] = f"{block['end_min'] // 60:02d}:{block['end_min'] % 60:02d}"
            if (old_start, old_end) != (task["start_time"], task["end_time"]):
                rescheduled.append({
                    "id": task["id"],
                    "title": task["title"],
                    "old_start_time": old_start,
                    "new_start_time": task["start_time"],
                })
        else:
            task["start_time"] = ""
            task["end_time"] = ""
            unscheduled.append({"id": task["id"], "title": task["title"]})
    return rescheduled, unscheduled


def deduplicate_tasks(tasks):
    seen = set()
    unique = []
    for task in tasks:
        signature = task_signature(task)
        if signature not in seen:
            seen.add(signature)
            unique.append(task)
    return unique


def validated_saved_tasks():
    try:
        return [validate_task(task) for task in load_tasks()]
    except ValueError as error:
        raise RuntimeError("A saved task has invalid data.") from error


def block_cross_origin_mutations():
    if not request.path.startswith("/api/") or request.method not in {"POST", "PUT", "PATCH", "DELETE"}:
        return None
    origin = request.headers.get("Origin")
    if origin:
        parsed_origin = urlparse(origin)
        if parsed_origin.scheme != request.scheme or parsed_origin.netloc != request.host:
            return jsonify({"error": "Cross-origin changes are not allowed."}), 403
    if request.headers.get("Sec-Fetch-Site") == "cross-site":
        return jsonify({"error": "Cross-origin changes are not allowed."}), 403
    return None


@app.before_request
def enforce_same_origin_mutations():
    return block_cross_origin_mutations()


@app.after_request
def add_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; "
        "form-action 'self'; connect-src 'self'; img-src 'self' data:; "
        "style-src 'self' 'unsafe-inline'; script-src 'self'"
    )
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.errorhandler(ValueError)
def handle_invalid_input(error):
    return jsonify({"error": str(error)}), 400


@app.errorhandler(413)
def handle_request_too_large(_error):
    return jsonify({"error": "Request body is too large."}), 413


def apply_smart_defaults(task):
    """Fill priority / preferred window / duration from the task title so the
    user only types a name and optional place."""
    title = task.get("title", "")
    if not isinstance(title, str):
        return task
    title = title.casefold()
    for key, defs in SMART_DEFAULTS.items():
        if key in title:
            for k, v in defs.items():
                task.setdefault(k, v)
            break
    task.setdefault("priority", "medium")
    task.setdefault("preferred_window", "any")
    task.setdefault("duration_min", 60)
    return task


@app.get("/")
def index():
    return app.send_static_file("index.html")


@app.get("/api/home-location")
def get_home():
    return jsonify({"home_location": load_home()})


@app.post("/api/home-location")
def set_home():
    data = read_json_object()
    loc = validate_location(data.get("home_location"), "Home location", allow_empty=False)
    save_home(loc)
    return jsonify({"home_location": loc})


@app.get("/api/tasks")
def list_tasks():
    return jsonify(validated_saved_tasks())


@app.post("/api/tasks")
def add_task():
    data = read_json_object()
    apply_smart_defaults(data)
    task = validate_task(data, allow_id=False)
    tasks = validated_saved_tasks()
    if len(tasks) >= MAX_TASKS:
        return jsonify({"error": "The task list is full. Remove a task before adding another."}), 409
    if any(task_signature(existing) == task_signature(task) for existing in tasks):
        return jsonify({"error": "This task is already on your schedule."}), 409
    if task.get("date") and not task.get("movable") and any(
        not existing.get("movable") and fixed_tasks_overlap(task, existing)
        for existing in tasks
    ):
        return jsonify({"error": "This time overlaps another fixed event."}), 409
    task["id"] = str(uuid.uuid4())
    tasks.append(task)
    rescheduled, unscheduled = ([], [])
    if task.get("date"):
        rescheduled, unscheduled = reflow_day(tasks, task["date"])
    save_tasks(tasks)
    response = dict(task)
    response["rescheduled"] = rescheduled
    response["unscheduled"] = unscheduled
    return jsonify(response), 201


@app.put("/api/tasks/<task_id>")
def update_task(task_id):
    try:
        task_id = str(uuid.UUID(task_id))
    except (ValueError, TypeError, AttributeError):
        return jsonify({"error": "Task not found."}), 404

    tasks = validated_saved_tasks()
    task_index = next(
        (index for index, task in enumerate(tasks) if task.get("id") == task_id),
        None,
    )
    if task_index is None:
        return jsonify({"error": "Task not found."}), 404

    updated = validate_task(read_json_object(), allow_id=False)
    updated["id"] = task_id
    if any(
        index != task_index and task_signature(existing) == task_signature(updated)
        for index, existing in enumerate(tasks)
    ):
        return jsonify({"error": "This task is already on your schedule."}), 409
    if any(
        index != task_index
        and not updated.get("movable")
        and not existing.get("movable")
        and fixed_tasks_overlap(updated, existing)
        for index, existing in enumerate(tasks)
    ):
        return jsonify({"error": "This time overlaps another scheduled task."}), 409

    tasks[task_index] = updated
    if updated.get("date"):
        reflow_day(tasks, updated["date"])
    save_tasks(tasks)
    return jsonify(updated)


@app.delete("/api/tasks/<task_id>")
def delete_task(task_id):
    try:
        task_id = str(uuid.UUID(task_id))
    except (ValueError, TypeError, AttributeError):
        return jsonify({"error": "Task not found."}), 404

    tasks = validated_saved_tasks()
    removed_task = next((task for task in tasks if task.get("id") == task_id), None)
    remaining = [task for task in tasks if task.get("id") != task_id]
    if len(remaining) == len(tasks):
        return jsonify({"error": "Task not found."}), 404
    tasks = remaining
    if removed_task.get("date"):
        reflow_day(tasks, removed_task["date"])
    save_tasks(tasks)
    return jsonify({"ok": True})


@app.post("/api/plan")
def plan():
    data = read_json_object()
    date_str = validate_date(data.get("date", datetime.now().strftime("%Y-%m-%d")))
    exclude_task_id = data.get("exclude_task_id")
    if exclude_task_id is not None:
        try:
            exclude_task_id = str(uuid.UUID(str(exclude_task_id)))
        except (ValueError, TypeError, AttributeError) as error:
            raise ValueError("Excluded task id must be a valid UUID.") from error
    tasks_raw = data.get("tasks")
    if tasks_raw is None:
        tasks = validated_saved_tasks()
        # Undated, flexible legacy tasks are a backlog, not commitments for every day.
        tasks = [
            task for task in tasks
            if task.get("date") == date_str
            or (not task.get("date") and task.get("start_time") and task.get("end_time"))
        ]
        if exclude_task_id:
            tasks = [task for task in tasks if task.get("id") != exclude_task_id]
        if "title" in data:
            tasks.insert(0, validate_task(data, allow_id=False))
    else:
        if not isinstance(tasks_raw, list) or len(tasks_raw) > MAX_TASKS:
            raise ValueError(f"Provide a list of no more than {MAX_TASKS} tasks.")
        tasks = [validate_task(task) for task in tasks_raw]
        tasks = [task for task in tasks if not task.get("date") or task["date"] == date_str]
    tasks = deduplicate_tasks(tasks)
    if len(tasks) > MAX_TASKS:
        raise ValueError(f"A plan can contain no more than {MAX_TASKS} tasks.")

    mode = data.get("mode", "driving")
    if not isinstance(mode, str) or mode not in VALID_TRAVEL_MODES:
        raise ValueError("Choose a supported travel mode.")
    home_location = validate_location(data.get("home_location") or load_home(), "Home location", allow_empty=False)

    locations = []
    for t in tasks:
        loc = t.get("location")
        if loc and loc not in locations:
            locations.append(loc)
    if len(locations) > MAX_LOCATIONS:
        raise ValueError(f"A plan can include no more than {MAX_LOCATIONS} task locations.")

    # Build travel matrix including home so the first task gets a commute leg
    travel_times = {}
    all_locs = []
    if home_location:
        all_locs.append(home_location)
    all_locs.extend(locations)
    for i, a in enumerate(all_locs):
        for b in all_locs[i + 1:]:
            dur, _dist, _status = get_travel_time(a, b, mode=mode, departure_time="now")
            travel_times[(a, b)] = dur
            travel_times[(b, a)] = dur

    schedule = plan_day(tasks, travel_times, date_str, home_location=home_location)
    return jsonify({
        "date": date_str,
        "mode": mode,
        "home_location": home_location,
        "schedule": schedule,
    })


if __name__ == "__main__":
    app.run(host="127.0.0.1", debug=False, port=5000)
