"""Regression tests for Code Mentor 0.2.10.1 (S12, S16, S1 CLI, R4).

All tests run in temporary copies of the workspace tools; real progress data is
never used. Run: python -B -X utf8 -m unittest discover -s tests -v
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

W = Path(__file__).resolve().parent.parent
TOOLS = W / "tools"


class TempWorkspace(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="cm-02101-")
        self.ws = Path(self._tmp.name)
        shutil.copytree(TOOLS, self.ws / "tools")
        (self.ws / "progress").mkdir()
        (self.ws / "audits").mkdir()
        (self.ws / "dashboard.html").write_text("", encoding="utf-8")

    def tearDown(self):
        self._tmp.cleanup()

    def run_cli(self, args, env=None):
        merged = os.environ.copy()
        merged["PYTHONIOENCODING"] = "utf-8"
        merged["PYTHONDONTWRITEBYTECODE"] = "1"
        if env:
            merged.update(env)
        return subprocess.run(
            [sys.executable, "-B", "-X", "utf8", *args],
            cwd=str(self.ws), capture_output=True, text=True,
            encoding="utf-8", errors="replace", env=merged, timeout=60,
        )

    def record(self, *extra, timeout_env=None):
        env = {"CODE_MENTOR_DASHBOARD_TIMEOUT_MS": "20000"}
        if timeout_env:
            env.update(timeout_env)
        result = self.run_cli(
            [str(self.ws / "tools" / "record_score.py"), *extra], env=env
        )
        return result


class S12DashboardSerializationTests(TempWorkspace):
    def test_delayed_manual_build_waits_for_cli_and_both_rows_reach_html(self):
        first = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "FIRST_TOPIC",
            "--mentor", "7.5", "--ts", "2026-12-27T10:00:00+03:00",
        )
        self.assertEqual(first.returncode, 0, first.stderr)
        helper = self.ws / "delay_build.py"
        helper.write_text(
            "import sys, pathlib, time\n"
            f"sys.path.insert(0, r'{self.ws / 'tools'}')\n"
            "import build_dashboard as b\n"
            "orig = b.load_rows\n"
            "def gap(p):\n"
            "    r = orig(p)\n"
            "    pathlib.Path('build-waiting').write_text('1')\n"
            "    while not pathlib.Path('build-release').exists():\n"
            "        time.sleep(0.02)\n"
            "    return r\n"
            "b.load_rows = gap\n"
            "sys.argv = ['build_dashboard.py']\n"
            "print('BUILD', b.main())\n",
            encoding="utf-8",
        )
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        manual = subprocess.Popen(
            [sys.executable, "-B", "-X", "utf8", str(helper)], cwd=str(self.ws),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
            encoding="utf-8", errors="replace", env=env,
        )
        cli = None
        try:
            deadline = time.monotonic() + 15
            while not (self.ws / "build-waiting").exists():
                if manual.poll() is not None:
                    out, err = manual.communicate()
                    self.fail(f"manual build exited early: {out}\n{err}")
                self.assertLess(time.monotonic(), deadline, "manual build did not pause")
                time.sleep(0.02)
            cli = subprocess.Popen(
                [
                    sys.executable, "-B", "-X", "utf8", str(self.ws / "tools" / "record_score.py"),
                    "--kind", "audit", "--project", "Demo", "--topic", "SECOND_TOPIC",
                    "--mentor", "8", "--ts", "2026-12-27T11:00:00+03:00",
                ],
                cwd=str(self.ws), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                text=True, encoding="utf-8", errors="replace", env=env,
            )
            time.sleep(0.5)
            self.assertIsNone(cli.poll(), "CLI must wait for the lock held by the manual build")
            (self.ws / "build-release").write_text("1", encoding="utf-8")
            man_out, man_err = manual.communicate(timeout=30)
            cli_out, cli_err = cli.communicate(timeout=30)
            self.assertEqual(manual.returncode, 0, man_err)
            self.assertEqual(cli.returncode, 0, cli_err)
            rows = (self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8").strip().splitlines()
            self.assertEqual(len(rows), 2)
            html = (self.ws / "dashboard.html").read_text(encoding="utf-8")
            self.assertIn("FIRST_TOPIC", html)
            self.assertIn("SECOND_TOPIC", html)
            self.assertFalse((self.ws / "progress" / ".code-mentor.lock").exists())
            # Manual repeat rebuild adds no score and keeps both rows.
            again = self.run_cli([str(self.ws / "tools" / "build_dashboard.py")])
            self.assertEqual(again.returncode, 0, again.stderr)
            self.assertEqual(len((self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8").strip().splitlines()), 2)
            self.assertIn("SECOND_TOPIC", (self.ws / "dashboard.html").read_text(encoding="utf-8"))
        finally:
            for process in (manual, cli):
                if process is not None and process.poll() is None:
                    process.kill()
                    process.wait(timeout=10)

    def test_failed_dashboard_replacement_keeps_old_html_and_cli_returns_partial(self):
        (self.ws / "dashboard.html").write_text("OLD_HTML_CONTENT", encoding="utf-8")
        (self.ws / "tools" / "build_dashboard.py").write_text(
            "import sys\nprint('simulated failure', file=sys.stderr)\nsys.exit(1)\n",
            encoding="utf-8",
        )
        result = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "ROW",
            "--mentor", "7.5", "--ts", "2026-12-27T10:00:00+03:00",
        )
        self.assertEqual(result.returncode, 2, result.stderr)
        self.assertIn("оценка записана", result.stderr)
        self.assertEqual((self.ws / "dashboard.html").read_text(encoding="utf-8"), "OLD_HTML_CONTENT")
        rows = (self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8").strip().splitlines()
        self.assertEqual(len(rows), 1)


class S16LocalTimeTests(unittest.TestCase):
    def setUp(self):
        sys.path.insert(0, str(TOOLS))
        import build_dashboard as bd
        self.bd = bd

    def test_fixture_times_in_utc_plus3_and_minus5(self):
        times = ["2026-12-27T22:30:00Z", "2026-12-28T01:30:00+03:00", "2026-12-27"]
        tz3 = timezone(timedelta(hours=3))
        tzm5 = timezone(timedelta(hours=-5))
        self.assertEqual(
            [(self.bd.local_day(t, tz3), self.bd.local_time(t, tz3)) for t in times],
            [("2026-12-28", "01:30"), ("2026-12-28", "01:30"), ("2026-12-27", "")],
        )
        self.assertEqual(
            [(self.bd.local_day(t, tzm5), self.bd.local_time(t, tzm5)) for t in times],
            [("2026-12-27", "17:30"), ("2026-12-27", "17:30"), ("2026-12-27", "")],
        )
        # Default (no local_tz) must also convert Z/offset into the local zone.
        for value in times[:2]:
            instant = self.bd.parse_ts(value)
            self.assertIsNotNone(instant)
            expected = datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone()
            self.assertEqual(self.bd.local_day(value), expected.date().isoformat())
            self.assertEqual(self.bd.local_time(value), expected.strftime("%H:%M"))
        self.assertEqual(self.bd.local_day("2026-12-27"), "2026-12-27")
        self.assertEqual(self.bd.local_time("2026-12-27"), "")

    def test_real_builder_with_default_zone_labels_same_moment_on_one_day(self):
        with tempfile.TemporaryDirectory(prefix="cm-s16-") as tmp:
            ws = Path(tmp)
            shutil.copytree(TOOLS, ws / "tools")
            (ws / "progress").mkdir()
            (ws / "audits").mkdir()
            rows = [
                {"ts": "2026-12-27T22:30:00Z", "project": "Demo", "kind": "audit", "topic": "z", "mentor": 8},
                {"ts": "2026-12-28T01:30:00+03:00", "project": "Demo", "kind": "audit", "topic": "offset", "mentor": 8},
                {"ts": "2026-12-27", "project": "Demo", "kind": "audit", "topic": "date", "mentor": 8},
            ]
            (ws / "progress" / "scores.jsonl").write_text(
                "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8"
            )
            result = subprocess.run(
                [sys.executable, "-B", "-X", "utf8", str(ws / "tools" / "build_dashboard.py")],
                cwd=str(ws), capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            html = (ws / "dashboard.html").read_text(encoding="utf-8")
            local = datetime.fromisoformat("2026-12-27T22:30:00+00:00").astimezone()
            expected_date = f"{local.day:02d}.{local.month:02d}.{local.year}"
            expected_time = local.strftime("%H:%M")
            self.assertIn(expected_time, html)
            self.assertIn(expected_date, html)
            self.assertIn("27.12.2026", html)  # date-only row stays its calendar day


class S1CliReportPathTests(TempWorkspace):
    def test_cli_links_existing_document_and_rejects_conflicts_missing_and_wrong_kind(self):
        marker = {
            "version": 2, "reportId": "rid-cli", "projectPath": "C:/Demo",
            "auditedAt": "2026-12-27T22:30:00Z", "files": [],
        }
        report = (
            "# Аудит проекта «Demo»\n\n"
            f"<!-- code-mentor-audit: {json.dumps(marker)} -->\n\n"
            "- Дата: 2026-12-27T22:30:00Z\n"
            "- Папка проекта: `C:/Demo`\n"
            "- Файлов передано на проверку: 0\n\n"
            "## Файлы, переданные на проверку\n\n---\n\nBody\n"
        )
        (self.ws / "audits" / "A-2.md").write_text(report, encoding="utf-8")
        ok = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "linked", "--mentor", "7.5",
            "--report-path", "audits/A-2.md",
        )
        self.assertEqual(ok.returncode, 0, ok.stderr)
        rows = [json.loads(line) for line in (self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8").splitlines()]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["report_path"], "audits/A-2.md")
        self.assertEqual(rows[0]["report_id"], "rid-cli")
        self.assertEqual(rows[0]["ts"], "2026-12-27T22:30:00Z")
        before = (self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8")
        duplicate = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "again", "--mentor", "8",
            "--report-path", "audits/A-2.md",
        )
        self.assertNotEqual(duplicate.returncode, 0)
        self.assertIn("конфликт", duplicate.stderr)
        missing = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "x", "--mentor", "8",
            "--report-path", "audits/missing.md",
        )
        self.assertNotEqual(missing.returncode, 0)
        wrong_kind = self.record(
            "--kind", "lesson", "--project", "Demo", "--topic", "x", "--mentor", "8", "--learner", "5",
            "--report-path", "audits/A-2.md",
        )
        self.assertNotEqual(wrong_kind.returncode, 0)
        traversal = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "x", "--mentor", "8",
            "--report-path", "audits/../secret.md",
        )
        self.assertNotEqual(traversal.returncode, 0)
        self.assertEqual((self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8"), before)
        # Old commands without --report-path still work without inventing a link.
        old = self.record(
            "--kind", "audit", "--project", "Demo", "--topic", "plain", "--mentor", "7",
            "--ts", "2026-12-27T11:00:00+03:00",
        )
        self.assertEqual(old.returncode, 0, old.stderr)
        rows_after = [json.loads(line) for line in (self.ws / "progress" / "scores.jsonl").read_text(encoding="utf-8").splitlines()]
        self.assertEqual(len(rows_after), 2)
        self.assertNotIn("report_path", rows_after[1])
        self.assertNotIn("report_id", rows_after[1])


class R4BuilderRobustnessTests(TempWorkspace):
    def test_builder_survives_bad_types_and_escapes_html_like_topic(self):
        rows = [
            {"ts": "2026-12-27T10:00:00+03:00", "project": "Demo", "kind": "audit",
             "topic": "<script>alert(1)</script>", "mentor": 8, "unclear": 42, "verified": "src/a.js:1"},
            {"ts": "2026-12-27T11:00:00+03:00", "project": "Demo", "kind": "lesson",
             "topic": "good", "mentor": 0, "learner": 5, "unclear": ["ok"], "verified": ["src/b.js:2"]},
        ]
        (self.ws / "progress" / "scores.jsonl").write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows) + "{broken\n",
            encoding="utf-8",
        )
        result = self.run_cli([str(self.ws / "tools" / "build_dashboard.py")])
        self.assertEqual(result.returncode, 0, result.stderr)
        html = (self.ws / "dashboard.html").read_text(encoding="utf-8")
        self.assertNotIn("<script>alert(1)</script>", html)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html)
        self.assertIn("good", html)
        self.assertIn("повреждённых строк JSON: 1", html)


class S14PythonRunnerTests(TempWorkspace):
    def run_runner(self):
        env = os.environ.copy()
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        return subprocess.run(
            [sys.executable, "-B", "-X", "utf8", str(self.ws / "tools" / "run_tests.py")],
            cwd=self.ws, capture_output=True, text=True, encoding="utf-8", env=env,
        )

    def write_test(self, name, body):
        tests_dir = self.ws / "tests"
        tests_dir.mkdir(exist_ok=True)
        (tests_dir / name).write_text(body, encoding="utf-8")

    def test_healthy_and_skipped_module_outcomes(self):
        self.write_test(
            "test_healthy.py",
            "import unittest\n"
            "class Healthy(unittest.TestCase):\n"
            "    def test_ok(self): self.assertEqual(1, 1)\n",
        )
        healthy = self.run_runner()
        self.assertEqual(healthy.returncode, 0, healthy.stdout + healthy.stderr)
        self.assertIn("test_ok", healthy.stderr)
        self.assertIn("tests=1", healthy.stdout)
        # A single required skip must make the runner fail and name the test/reason.
        self.write_test(
            "test_skipped.py",
            "import unittest\n"
            "class Skipped(unittest.TestCase):\n"
            "    def test_required_skip(self):\n"
            "        self.skipTest('required skip reason')\n",
        )
        skipped = self.run_runner()
        self.assertNotEqual(skipped.returncode, 0)
        self.assertIn("test_required_skip", skipped.stderr)
        self.assertIn("required skip reason", skipped.stderr)
        self.assertIn("skipped=1", skipped.stdout)
        self.assertIn("test_ok", skipped.stderr)

    def test_zero_tests_is_not_success(self):
        self.write_test("test_empty.py", "import unittest\n")
        result = self.run_runner()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("zero tests", result.stderr)


if __name__ == "__main__":
    unittest.main()
