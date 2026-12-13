import json
import os
import tempfile
import unittest
from unittest.mock import patch

import app as daylight_app


class DaylightApiTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.tasks_path = os.path.join(self.temp_dir.name, "tasks.json")
        self.home_path = os.path.join(self.temp_dir.name, "home.json")
        with open(self.home_path, "w", encoding="utf-8") as file:
            json.dump({"home_location": "Home"}, file)
        self.tasks_patch = patch.object(daylight_app, "TASKS_FILE", self.tasks_path)
        self.home_patch = patch.object(daylight_app, "HOME_FILE", self.home_path)
        self.travel_patch = patch.object(
            daylight_app, "get_travel_time", return_value=(0, 0, "estimated")
        )
        self.tasks_patch.start()
        self.home_patch.start()
        self.travel_patch.start()
        self.addCleanup(self.tasks_patch.stop)
        self.addCleanup(self.home_patch.stop)
        self.addCleanup(self.travel_patch.stop)
        self.addCleanup(self.temp_dir.cleanup)
        daylight_app.app.config["TESTING"] = True
        self.client = daylight_app.app.test_client()

    def test_rejects_invalid_task_values(self):
        response = self.client.post("/api/tasks", json={
            "title": "Play a game",
            "type": "sports",
            "duration_min": 900,
        })

        self.assertEqual(response.status_code, 400)
        self.assertIn("duration", response.get_json()["error"].lower())

    def test_accepts_activity_categories_and_rejects_duplicate_saves(self):
        task = {
            "title": "Play badminton",
            "type": "sports",
            "duration_min": 60,
            "date": "2026-12-03",
            "start_time": "18:00",
            "end_time": "19:00",
            "id": "untrusted-id",
            "admin": True,
        }
        response = self.client.post("/api/tasks", json=task)

        self.assertEqual(response.status_code, 201)
        saved = response.get_json()
        self.assertEqual(saved["type"], "sports")
        self.assertNotEqual(saved["id"], "untrusted-id")
        self.assertNotIn("admin", saved)

        duplicate = self.client.post("/api/tasks", json=task)
        self.assertEqual(duplicate.status_code, 409)

    def test_updates_and_deletes_tasks_without_creating_time_conflicts(self):
        office_id = "c1e49b6a-f00c-47ac-8a48-6d3bc94cc4aa"
        study_id = "ded026b3-d710-416d-b849-0f47d0ff611e"
        with open(self.tasks_path, "w", encoding="utf-8") as file:
            json.dump([
                {
                    "id": office_id,
                    "title": "Office",
                    "type": "work",
                    "duration_min": 480,
                    "start_time": "09:00",
                    "end_time": "17:00",
                    "date": "2026-12-03",
                },
                {
                    "id": study_id,
                    "title": "Study",
                    "type": "study",
                    "duration_min": 60,
                    "start_time": "18:00",
                    "end_time": "19:00",
                    "date": "2026-12-03",
                },
            ], file)

        updated = self.client.put(f"/api/tasks/{study_id}", json={
            "title": "Read a chapter",
            "type": "study",
            "duration_min": 45,
            "start_time": "17:00",
            "end_time": "17:45",
            "date": "2026-12-03",
            "preferred_window": "evening",
        })
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.get_json()["duration_min"], 45)
        self.assertEqual(updated.get_json()["start_time"], "17:00")

        overlap = self.client.put(f"/api/tasks/{study_id}", json={
            "title": "Read a chapter",
            "type": "study",
            "duration_min": 60,
            "start_time": "16:30",
            "end_time": "17:30",
            "date": "2026-12-03",
        })
        self.assertEqual(overlap.status_code, 409)

        deleted = self.client.delete(f"/api/tasks/{study_id}")
        self.assertEqual(deleted.status_code, 200)
        self.assertEqual(
            [task["id"] for task in self.client.get("/api/tasks").get_json()],
            [office_id],
        )
        self.assertEqual(self.client.delete(f"/api/tasks/{study_id}").status_code, 404)

    def test_plan_deduplicates_tasks_and_respects_exact_windows(self):
        response = self.client.post("/api/plan", json={
            "date": "2026-12-03",
            "tasks": [
                {"title": "Office", "duration_min": 480, "start_time": "09:00", "end_time": "17:00"},
                {"title": "Office", "duration_min": 480, "start_time": "09:00", "end_time": "17:00"},
                {"title": "Study", "type": "study", "duration_min": 30, "date": "2026-12-03",
                 "window_start": "06:30", "window_end": "08:30"},
                {"title": "Tomorrow task", "duration_min": 30, "date": "2026-12-04"},
            ],
        })

        self.assertEqual(response.status_code, 200)
        schedule = response.get_json()["schedule"]
        self.assertEqual([item["title"] for item in schedule], ["Study", "Office"])
        self.assertEqual(schedule[0]["start_min"], 390)
        study_block = next(item for item in schedule if item["title"] == "Study")
        self.assertTrue(study_block["adjustable"])
        self.assertTrue(study_block["replaceable"])

        blocked = self.client.post("/api/plan", json={
            "date": "2026-12-03",
            "tasks": [
                {"title": "Evening commitment", "duration_min": 240, "start_time": "17:00", "end_time": "21:00"},
                {"title": "Evening sport", "type": "sports", "duration_min": 30,
                 "preferred_window": "evening", "window_start": "17:00", "window_end": "21:00"},
            ],
        })
        self.assertEqual(blocked.status_code, 200)
        self.assertEqual(
            [item["title"] for item in blocked.get_json()["schedule"]],
            ["Evening commitment"],
        )

    def test_fixed_event_reflows_flexible_tasks_near_their_previous_time(self):
        movable_id = "c1e49b6a-f00c-47ac-8a48-6d3bc94cc4aa"
        with open(self.tasks_path, "w", encoding="utf-8") as file:
            json.dump([{
                "id": movable_id,
                "title": "Study session",
                "type": "study",
                "duration_min": 60,
                "start_time": "08:30",
                "end_time": "09:30",
                "priority": "medium",
                "preferred_window": "morning",
                "date": "2026-12-03",
                "movable": True,
            }], file)

        response = self.client.post("/api/tasks", json={
            "title": "Doctor appointment",
            "type": "life",
            "duration_min": 60,
            "start_time": "08:00",
            "end_time": "09:00",
            "date": "2026-12-03",
        })

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json()["rescheduled"][0]["id"], movable_id)
        with open(self.tasks_path, "r", encoding="utf-8") as file:
            saved = json.load(file)
        study = next(task for task in saved if task["id"] == movable_id)
        self.assertEqual((study["start_time"], study["end_time"]), ("09:00", "10:00"))

    def test_fixed_events_cannot_overlap_each_other(self):
        existing_id = "c1e49b6a-f00c-47ac-8a48-6d3bc94cc4aa"
        with open(self.tasks_path, "w", encoding="utf-8") as file:
            json.dump([{
                "id": existing_id,
                "title": "Team meeting",
                "type": "work",
                "duration_min": 60,
                "start_time": "09:00",
                "end_time": "10:00",
                "date": "2026-12-03",
            }], file)

        response = self.client.post("/api/tasks", json={
            "title": "Wedding",
            "type": "life",
            "duration_min": 120,
            "start_time": "09:30",
            "end_time": "11:30",
            "date": "2026-12-03",
        })

        self.assertEqual(response.status_code, 409)
        self.assertIn("overlaps", response.get_json()["error"])
        self.assertEqual(len(self.client.get("/api/tasks").get_json()), 1)

    def test_plan_can_temporarily_exclude_an_unscheduled_task_being_replanned(self):
        movable_id = "c1e49b6a-f00c-47ac-8a48-6d3bc94cc4aa"
        with open(self.tasks_path, "w", encoding="utf-8") as file:
            json.dump([{
                "id": movable_id,
                "title": "Study session",
                "type": "study",
                "duration_min": 60,
                "start_time": "",
                "end_time": "",
                "date": "2026-12-03",
                "movable": True,
            }], file)

        response = self.client.post("/api/plan", json={
            "date": "2026-12-03",
            "exclude_task_id": movable_id,
            "title": "Study session",
            "type": "study",
            "duration_min": 60,
            "movable": True,
        })

        self.assertEqual(response.status_code, 200)
        tasks = [block for block in response.get_json()["schedule"] if block["type"] == "task"]
        self.assertEqual(len(tasks), 1)
        self.assertIsNone(tasks[0]["task_id"])

    def test_fixed_event_reports_flexible_tasks_that_no_longer_fit(self):
        movable_id = "c1e49b6a-f00c-47ac-8a48-6d3bc94cc4aa"
        with open(self.tasks_path, "w", encoding="utf-8") as file:
            json.dump([
                {
                    "id": "ded026b3-d710-416d-b849-0f47d0ff611e",
                    "title": "Long appointment",
                    "type": "life",
                    "duration_min": 720,
                    "start_time": "06:00",
                    "end_time": "18:00",
                    "date": "2026-12-03",
                },
                {
                    "id": movable_id,
                    "title": "Study session",
                    "type": "study",
                    "duration_min": 60,
                    "start_time": "18:00",
                    "end_time": "19:00",
                    "date": "2026-12-03",
                    "movable": True,
                },
            ], file)

        response = self.client.post("/api/tasks", json={
            "title": "Evening celebration",
            "type": "life",
            "duration_min": 300,
            "start_time": "18:00",
            "end_time": "23:00",
            "date": "2026-12-03",
        })

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.get_json()["unscheduled"][0]["id"], movable_id)
        saved = next(
            task for task in self.client.get("/api/tasks").get_json()
            if task["id"] == movable_id
        )
        self.assertEqual((saved["start_time"], saved["end_time"]), ("", ""))

    def test_unassigned_legacy_tasks_do_not_block_a_new_plan(self):
        with open(self.tasks_path, "w", encoding="utf-8") as file:
            json.dump([
                {
                    "id": "c1e49b6a-f00c-47ac-8a48-6d3bc94cc4aa",
                    "title": "Office",
                    "duration_min": 480,
                    "start_time": "09:00",
                    "end_time": "17:00",
                },
                {
                    "id": "ded026b3-d710-416d-b849-0f47d0ff611e",
                    "title": "Old flexible task",
                    "duration_min": 60,
                },
            ], file)

        response = self.client.post("/api/plan", json={
            "title": "Go for a run",
            "type": "sports",
            "duration_min": 30,
            "date": "2026-12-03",
            "preferred_window": "evening",
            "window_start": "17:00",
            "window_end": "21:00",
        })

        self.assertEqual(response.status_code, 200)
        schedule = response.get_json()["schedule"]
        run = next(item for item in schedule if item["title"] == "Go for a run")
        self.assertEqual(run["start_min"], 17 * 60)
        self.assertNotIn("Old flexible task", [item["title"] for item in schedule])

    def test_api_sets_security_headers_and_blocks_cross_origin_changes(self):
        response = self.client.get("/api/tasks")
        self.assertEqual(response.headers["X-Frame-Options"], "DENY")
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertIn("default-src 'self'", response.headers["Content-Security-Policy"])

        blocked = self.client.post(
            "/api/home-location",
            json={"home_location": "Attacker"},
            headers={"Origin": "https://example.invalid"},
        )
        self.assertEqual(blocked.status_code, 403)


if __name__ == "__main__":
    unittest.main()
