"""Tests for Code Mentor 0.2.10 Python tools (record_score, build_dashboard, data_lock).

All file checks run in temporary copies; runtime data of the workspace is never
used. Run from the workspace root:

    python -m unittest
"""
from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.dont_write_bytecode = True

W = Path(__file__).resolve().parent.parent
TOOLS = W / "tools"
NODE_LOCKING = W / "lib" / "locking.js"
sys.path.insert(0, str(TOOLS))

import build_dashboard as bd  # noqa: E402
import data_lock as dl  # noqa: E402
import record_score as rs  # noqa: E402

TZ_PLUS3 = timezone(timedelta(hours=3))
TZ_MINUS5 = timezone(timedelta(hours=-5))
BASE_TS = "2026-12-01T10:00:00+03:00"

NODE_SCRIPT = """
import { withDataLock } from __MODULE_URL__;
import { appendFile } from 'node:fs/promises';
import path from 'node:path';

const [ws, mode, delayRaw, timeoutRaw, recordRaw] = process.argv.slice(2);
const delayMs = Number(delayRaw || 0);
const timeoutMs = Number(timeoutRaw || 20000);
try {
  await withDataLock(ws, async () => {
    if (mode === 'write') {
      if (delayMs > 0) await new Promise(resolve => setTimeout(resolve, delayMs));
      await appendFile(path.join(ws, 'progress', 'scores.jsonl'), recordRaw + '\\n', 'utf8');
    } else if (mode === 'hold') {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }, { timeoutMs, recover: false });
  console.log('NODE_OK');
} catch (error) {
  console.error('NODE_ERR', (error && error.code) || '', (error && error.message) || String(error));
  process.exit(1);
}
"""


def run_python(script: Path, *args, cwd: Path, env: dict | None = None, timeout: float = 40):
    command = [sys.executable, "-B", "-X", "utf8", str(script), *[str(a) for a in args]]
    full_env = os.environ.copy()
    full_env["PYTHONIOENCODING"] = "utf-8"
    if env:
        full_env.update(env)
    return subprocess.run(
        command,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        env=full_env,
    )


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8-sig")
    return [json.loads(line) for line in text.splitlines() if line.strip()]


class WorkspaceCase(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory(prefix="cm-python-tests-")
        self.addCleanup(self._tmp.cleanup)
        self.ws = Path(self._tmp.name)
        shutil.copytree(
            TOOLS,
            self.ws / "tools",
            ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
        )
        (self.ws / "progress").mkdir()
        self.scores = self.ws / "progress" / "scores.jsonl"
        self.dashboard = self.ws / "dashboard.html"
        self.builder = self.ws / "tools" / "build_dashboard.py"

    def record(self, *args, env=None, timeout=40):
        return run_python(
            self.ws / "tools" / "record_score.py", *args, cwd=self.ws, env=env, timeout=timeout
        )

    def build(self, *args, timeout=40):
        return run_python(
            self.ws / "tools" / "build_dashboard.py", *args, cwd=self.ws, timeout=timeout
        )

    def snapshot(self):
        return (
            self.scores.read_bytes() if self.scores.exists() else None,
            self.dashboard.read_bytes() if self.dashboard.exists() else None,
        )

    def create_base(self):
        result = self.record(
            "--project", "base", "--kind", "audit", "--topic", "base topic",
            "--mentor", "8", "--ts", BASE_TS,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(self.scores.exists())
        self.assertTrue(self.dashboard.exists())

    def stub_builder(self, code: str):
        self.builder.write_text(code, encoding="utf-8")


class RecordScoreValidationTests(WorkspaceCase):
    def test_invalid_review_next_rejected_and_files_unchanged(self):
        self.create_base()
        before = self.snapshot()
        for bad in ("2026-02-31", "2026-13-01", "2028-02-30", "2026-2-01", "not-a-date"):
            result = self.record(
                "--project", "p", "--kind", "audit", "--topic", "bad review",
                "--mentor", "7", "--review-next", bad, "--ts", BASE_TS,
            )
            self.assertNotEqual(result.returncode, 0, bad)
            self.assertEqual(self.snapshot(), before, bad)
        ok = self.record(
            "--project", "p", "--kind", "audit", "--topic", "leap day",
            "--mentor", "7", "--review-next", "2028-02-29", "--ts", BASE_TS,
        )
        self.assertEqual(ok.returncode, 0, ok.stderr)
        self.assertEqual(read_jsonl(self.scores)[-1]["review_next"], "2028-02-29")

    def test_invalid_ts_does_not_create_files(self):
        invalid = [
            "not-a-time",
            "2026-02-31T10:00:00+03:00",
            "2026-13-01T10:00:00Z",
            "2026-12-27T25:00:00+03:00",
            "2026-12-27T10:61:00+03:00",
            "10:00",
            "20261227",
            "2026-12-27T10:00:00+99:99",
            "2026-12-27T10:00:00+03:00junk",
            "",
        ]
        for bad in invalid:
            result = self.record(
                "--project", "p", "--kind", "audit", "--topic", "bad ts",
                "--mentor", "7", "--ts", bad,
            )
            self.assertNotEqual(result.returncode, 0, bad)
            self.assertFalse(self.scores.exists(), bad)
            self.assertFalse(self.dashboard.exists(), bad)

    def test_ts_normalization(self):
        aware = self.record(
            "--project", "p", "--kind", "audit", "--topic", "aware",
            "--mentor", "7", "--ts", "2026-12-27T22:30:00Z",
        )
        self.assertEqual(aware.returncode, 0, aware.stderr)
        naive = self.record(
            "--project", "p", "--kind", "audit", "--topic", "naive",
            "--mentor", "7", "--ts", "2026-07-01T12:00:00",
        )
        self.assertEqual(naive.returncode, 0, naive.stderr)
        date_only = self.record(
            "--project", "p", "--kind", "audit", "--topic", "date-only",
            "--mentor", "7", "--ts", "2026-12-27",
        )
        self.assertEqual(date_only.returncode, 0, date_only.stderr)
        offset = self.record(
            "--project", "p", "--kind", "audit", "--topic", "offset",
            "--mentor", "7", "--ts", "2026-12-28T01:30:00+03:00",
        )
        self.assertEqual(offset.returncode, 0, offset.stderr)

        by_topic = {row["topic"]: row["ts"] for row in read_jsonl(self.scores)}
        self.assertEqual(by_topic["aware"], "2026-12-27T22:30:00+00:00")
        self.assertEqual(by_topic["offset"], "2026-12-28T01:30:00+03:00")
        self.assertEqual(by_topic["date-only"], "2026-12-27")
        expected_local = datetime.fromisoformat("2026-07-01T12:00:00").astimezone().isoformat()
        self.assertEqual(by_topic["naive"], expected_local)
        self.assertIsNotNone(datetime.fromisoformat(by_topic["naive"]).tzinfo)

    def test_scores_validation_and_learner_rules(self):
        invalid_scores = ["nan", "NaN", "inf", "-inf", "Infinity", "11", "-0.1", "10.1", "abc", "1_0"]
        for bad in invalid_scores:
            result = self.record(
                "--project", "p", "--kind", "audit", "--topic", "bad score",
                "--mentor", bad, "--ts", BASE_TS,
            )
            self.assertNotEqual(result.returncode, 0, bad)
            self.assertFalse(self.scores.exists(), bad)
            self.assertFalse(self.dashboard.exists(), bad)

        zero = self.record(
            "--project", "p", "--kind", "audit", "--topic", "zero",
            "--mentor", "0", "--ts", BASE_TS,
        )
        self.assertEqual(zero.returncode, 0, zero.stderr)
        ten = self.record(
            "--project", "p", "--kind", "audit", "--topic", "ten",
            "--mentor", "10", "--ts", BASE_TS,
        )
        self.assertEqual(ten.returncode, 0, ten.stderr)
        fraction = self.record(
            "--project", "p", "--kind", "audit", "--topic", "fraction",
            "--mentor", "7.5", "--ts", BASE_TS,
        )
        self.assertEqual(fraction.returncode, 0, fraction.stderr)
        by_topic = {row["topic"]: row for row in read_jsonl(self.scores)}
        self.assertEqual(by_topic["zero"]["mentor"], 0)
        self.assertIsNotNone(by_topic["zero"]["mentor"])
        self.assertEqual(by_topic["ten"]["mentor"], 10)
        self.assertEqual(by_topic["fraction"]["mentor"], 7.5)

        before = self.snapshot()
        for kind in ("audit", "review", "code-review", "explanation", "improvement"):
            result = self.record(
                "--project", "p", "--kind", kind, "--topic", "learner forbidden",
                "--mentor", "8", "--learner", "5", "--ts", BASE_TS,
            )
            self.assertNotEqual(result.returncode, 0, kind)
            self.assertEqual(self.snapshot(), before, kind)

        lesson = self.record(
            "--project", "p", "--kind", "lesson", "--topic", "lesson zero",
            "--mentor", "8", "--learner", "0", "--ts", BASE_TS,
        )
        self.assertEqual(lesson.returncode, 0, lesson.stderr)
        quiz = self.record(
            "--project", "p", "--kind", "quiz", "--topic", "quiz fraction",
            "--learner", "7.25", "--ts", BASE_TS,
        )
        self.assertEqual(quiz.returncode, 0, quiz.stderr)
        rows = read_jsonl(self.scores)
        lesson_row = next(row for row in rows if row["topic"] == "lesson zero")
        quiz_row = next(row for row in rows if row["topic"] == "quiz fraction")
        self.assertEqual(lesson_row["learner"], 0)
        self.assertIsNotNone(lesson_row["learner"])
        self.assertEqual(quiz_row["learner"], 7.25)
        self.assertIsNone(quiz_row["mentor"])
        self.assertIsNone(quiz_row["mentor_by"])

    def test_dashboard_failure_keeps_score_and_reports_partial_success(self):
        self.create_base()
        old_html = self.dashboard.read_bytes()

        # Builder returns a non-zero code.
        self.stub_builder(
            "import sys\nprint('boom-detail', file=sys.stderr)\nsys.exit(3)\n"
        )
        failed = self.record(
            "--project", "p", "--kind", "audit", "--topic", "after-fail",
            "--mentor", "7", "--ts", BASE_TS,
        )
        self.assertEqual(failed.returncode, rs.EXIT_PARTIAL, failed.stderr)
        self.assertIn("оценка записана, но dashboard не обновлён", failed.stderr)
        self.assertIn("boom-detail", failed.stderr)
        self.assertEqual(self.dashboard.read_bytes(), old_html)
        rows = read_jsonl(self.scores)
        self.assertEqual([row["topic"] for row in rows].count("after-fail"), 1)
        self.assertEqual(len(rows), 2)

        # Builder hangs: record_score must time it out and still keep the score.
        self.stub_builder("import time\ntime.sleep(30)\n")
        started = time.monotonic()
        timed_out = self.record(
            "--project", "p", "--kind", "audit", "--topic", "after-timeout",
            "--mentor", "7", "--ts", BASE_TS,
            env={"CODE_MENTOR_DASHBOARD_TIMEOUT_MS": "400"},
            timeout=25,
        )
        elapsed = time.monotonic() - started
        self.assertEqual(timed_out.returncode, rs.EXIT_PARTIAL, timed_out.stderr)
        self.assertIn("оценка записана, но dashboard не обновлён", timed_out.stderr)
        self.assertIn("таймаут", timed_out.stderr)
        self.assertLess(elapsed, 15)
        self.assertEqual(self.dashboard.read_bytes(), old_html)
        rows = read_jsonl(self.scores)
        self.assertEqual([row["topic"] for row in rows].count("after-timeout"), 1)

        # Builder is missing entirely.
        self.builder.unlink()
        missing = self.record(
            "--project", "p", "--kind", "audit", "--topic", "after-missing",
            "--mentor", "7", "--ts", BASE_TS,
        )
        self.assertEqual(missing.returncode, rs.EXIT_PARTIAL, missing.stderr)
        self.assertIn("оценка записана, но dashboard не обновлён", missing.stderr)
        self.assertEqual(self.dashboard.read_bytes(), old_html)
        rows = read_jsonl(self.scores)
        self.assertEqual([row["topic"] for row in rows].count("after-missing"), 1)
        self.assertEqual(len(rows), 4)


class BuildDashboardTests(WorkspaceCase):
    def test_normalize_broken_counters_and_escaping(self):
        rows_data = [
            {
                "ts": "2026-12-20T10:00:00+03:00", "project": "p", "kind": "lesson",
                "topic": "<script>alert(1)</script>", "mentor": 7, "learner": 5,
                "unclear": "одна тема", "verified": {"a": 1},
            },
            {
                "ts": "2026-12-21T10:00:00+03:00", "project": "p", "kind": "lesson",
                "topic": "second", "mentor": 8, "learner": 6,
                "unclear": 42, "verified": ["ok", 5, None, True],
            },
        ]
        lines = [json.dumps(row, ensure_ascii=False) for row in rows_data]
        lines += ['{"broken": "SECRET_BROKEN_PAYLOAD"', '"SECRET_SKIP"']
        self.scores.write_text("\ufeff" + "\n".join(lines) + "\n", encoding="utf-8")

        rows, errors, stats = bd.load_rows(self.scores)
        self.assertEqual(len(rows), 2)
        self.assertEqual(stats, {"broken": 1, "skipped": 1, "normalized": 2})
        self.assertEqual(rows[0]["unclear"], ["одна тема"])
        self.assertEqual(rows[0]["verified"], [])
        self.assertEqual(rows[1]["unclear"], [])
        self.assertEqual(rows[1]["verified"], ["ok", "5"])
        self.assertEqual(len(errors), 1)
        self.assertIn("строка 3", errors[0])
        self.assertNotIn("SECRET", errors[0])

        normalized = bd.normalize_row(
            {"unclear": [None, {"a": 1}, " keep ", 7, True], "verified": "x"}
        )
        self.assertEqual(normalized["unclear"], ["keep", "7"])
        self.assertEqual(normalized["verified"], ["x"])
        self.assertEqual(bd.normalize_row({"unclear": True, "verified": 3.5})["unclear"], [])
        self.assertEqual(bd.normalize_row({"unclear": True, "verified": 3.5})["verified"], [])

        html = bd.render(rows, errors, stats, local_tz=TZ_PLUS3, today="2026-12-28")
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", html)
        self.assertNotIn("<script>alert(1)</script>", html)
        self.assertNotIn("SECRET_", html)
        self.assertIn("повреждённых строк JSON: 1", html)
        self.assertIn("пропущено не-объектов: 1", html)
        self.assertIn("строк с исправленными полями: 2", html)

    def test_local_dates_sorting_and_chart_metadata(self):
        self.assertEqual(bd.local_day("2026-12-27T22:30:00Z", TZ_PLUS3), "2026-12-28")
        self.assertEqual(bd.local_day("2026-12-28T01:30:00+03:00", TZ_PLUS3), "2026-12-28")
        self.assertEqual(bd.local_day("2026-12-27", TZ_PLUS3), "2026-12-27")
        self.assertEqual(bd.local_day("2026-12-27T22:30:00Z", TZ_MINUS5), "2026-12-27")
        self.assertEqual(bd.local_day("2026-12-27", TZ_MINUS5), "2026-12-27")
        self.assertEqual(bd.full_date("2026-12-27T22:30:00Z", TZ_PLUS3), "28.12.2026")
        self.assertEqual(bd.full_date("2026-12-28T01:30:00+03:00", TZ_PLUS3), "28.12.2026")
        self.assertEqual(bd.full_date("2026-12-27", TZ_PLUS3), "27.12.2026")
        self.assertEqual(bd.half_date("2026-12-27T22:30:00Z", TZ_PLUS3), "28.12")
        self.assertEqual(bd.local_time("2026-12-27T22:30:00Z", TZ_PLUS3), "01:30")
        self.assertEqual(bd.local_time("2026-12-27", TZ_PLUS3), "")
        self.assertEqual(
            bd.instant("2026-12-27T22:30:00Z", TZ_PLUS3),
            bd.instant("2026-12-28T01:30:00+03:00", TZ_PLUS3),
        )
        self.assertLess(
            bd.instant("2026-12-27T21:00:00Z", TZ_PLUS3),
            bd.instant("2026-12-27T22:30:00Z", TZ_PLUS3),
        )

        rows = [
            {"ts": "2026-12-27T22:30:00Z", "project": "p", "topic": "utc-evening", "mentor": 5},
            {"ts": "2026-12-28T01:30:00+03:00", "project": "p", "topic": "msk-night", "mentor": 6},
            {"ts": "2026-12-27", "project": "p", "topic": "calendar", "mentor": 4},
            {"ts": "2026-12-27T21:00:00Z", "project": "p", "topic": "earlier-utc", "mentor": 3},
        ]
        ordered = [row["topic"] for row in sorted(rows, key=lambda row: bd.instant(row["ts"], TZ_PLUS3))]
        self.assertEqual(ordered, ["calendar", "earlier-utc", "utc-evening", "msk-night"])
        html = bd.render(rows, [], None, local_tz=TZ_PLUS3, today="2026-12-28")
        self.assertIn("28.12.2026 01:30 (местное время) · p · 5/10 — utc-evening", html)
        self.assertIn("27.12.2026 · p · 4/10 — calendar", html)
        self.assertIn("tabindex=\"0\"", html)
        self.assertIn("aria-label=\"28.12.2026 01:30 (местное время)", html)

    def test_safe_report_links(self):
        self.assertEqual(
            bd.report_link({"report_path": "audits/2026-12-27-x.md"}),
            '<a class="report-link" href="audits/2026-12-27-x.md">Открыть отчёт</a>',
        )
        self.assertIn(
            'href="audits/2026-12-27-x.md"',
            bd.report_link({"report_path": "audits\\2026-12-27-x.md"}),
        )
        for bad in (
            "javascript:alert(1)",
            "https://example.test/x.md",
            "../secret.md",
            "audits/../../secret.md",
            "/abs/audits/x.md",
            "audits/x.txt",
            "other/x.md",
            "",
            None,
        ):
            self.assertEqual(bd.report_link({"report_path": bad}), "", bad)

    def test_atomic_build_keeps_previous_html_and_no_duplicates(self):
        row = {
            "ts": BASE_TS, "project": "p", "kind": "audit", "topic": "only-once",
            "mentor": 8, "mentor_by": "self", "learner": None,
        }
        self.scores.write_text(json.dumps(row, ensure_ascii=False) + "\n", encoding="utf-8")
        first = self.build("--scores", self.scores, "--output", self.dashboard)
        self.assertEqual(first.returncode, 0, first.stderr)
        html1 = self.dashboard.read_text(encoding="utf-8")
        self.assertEqual(html1.count('class="topic-title">only-once<'), 1)
        self.assertEqual(html1.count('<tr id="session-'), 1)
        second = self.build("--scores", self.scores, "--output", self.dashboard)
        self.assertEqual(second.returncode, 0, second.stderr)
        html2 = self.dashboard.read_text(encoding="utf-8")
        self.assertEqual(html2.count('class="topic-title">only-once<'), 1)
        self.assertEqual(html2.count('<tr id="session-'), 1)
        self.assertEqual(html1, html2)

        before = self.dashboard.read_bytes()
        bad_scores = self.build("--scores", self.ws / "progress", "--output", self.dashboard)
        self.assertNotEqual(bad_scores.returncode, 0)
        self.assertIn("ERROR: dashboard build failed", bad_scores.stderr)
        self.assertEqual(self.dashboard.read_bytes(), before)
        self.assertEqual(list(self.ws.glob(".dashboard.*.tmp")), [])

        out_dir = self.ws / "outdir"
        out_dir.mkdir()
        bad_output = self.build("--scores", self.scores, "--output", out_dir)
        self.assertNotEqual(bad_output.returncode, 0)
        self.assertIn("ERROR: dashboard build failed", bad_output.stderr)
        self.assertEqual(list(self.ws.glob(".dashboard.*.tmp")), [])
        self.assertTrue(out_dir.is_dir())

    def test_three_records_average_labels_and_code_work_rules(self):
        rows = [
            {
                "ts": "2026-12-27T10:00:00+03:00", "project": "MailHub", "kind": "audit",
                "topic": "MailHub audit", "mentor": 7.5, "mentor_by": "user", "learner": None,
                "unclear": ["тесты не проверялись"],
                "verified": ["src/a.py:1"],
                "report_path": "audits/2026-12-27-mailhub-audit.md",
                "review_next": "2027-01-10",
            },
            {
                "ts": "2026-12-27T12:00:00+03:00", "project": "Code Mentor", "kind": "audit",
                "topic": "Code Mentor audit", "mentor": 8, "mentor_by": "self", "learner": None,
                "unclear": [], "verified": [],
            },
            {
                "ts": "2026-12-27T09:00:00+03:00", "project": "Gunsmith", "kind": "audit",
                "topic": "Gunsmith audit", "mentor": None, "mentor_by": None, "learner": None,
                "unclear": [], "verified": [],
                "report_path": "audits/2026-12-27-gunsmith-audit.md",
            },
        ]
        self.scores.write_text(
            "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
            encoding="utf-8",
        )
        (self.ws / "audits").mkdir(exist_ok=True)
        (self.ws / "audits" / "2026-12-27-mailhub-audit.md").write_text(
            "# Аудит проекта «MailHub»\n", encoding="utf-8"
        )
        result = self.build("--scores", self.scores, "--output", self.dashboard)
        self.assertEqual(result.returncode, 0, result.stderr)
        html = self.dashboard.read_text(encoding="utf-8")
        self.assertIn("2 оценки из 3", html)
        self.assertIn("0 оценок из 3", html)
        self.assertIn("7.8", html)
        self.assertEqual(html.count('<span class="score none">Без оценки</span>'), 4)
        self.assertIn("Что осталось проверить:", html)
        self.assertIn("тесты не проверялись", html)
        self.assertIn('href="audits/2026-12-27-mailhub-audit.md"', html)
        self.assertIn("Открыть отчёт", html)
        self.assertIn("Продолжить аудит", html)
        for forbidden in (
            "Неясно:",
            "Слабые темы",
            "Пора повторить",
            "Объяснить заново",
            "Проверить знания",
            "Проверь меня",
            "экзамен",
        ):
            self.assertNotIn(forbidden, html, forbidden)

    def test_study_rows_keep_learning_block_and_zero_is_not_missing(self):
        rows = [
            {
                "ts": "2026-12-27T10:00:00+03:00", "project": "p", "kind": "lesson",
                "topic": "lesson", "mentor": 8, "learner": 5,
                "unclear": ["тема"], "review_next": "2026-12-27",
            },
            {
                "ts": "2026-12-26T10:00:00+03:00", "project": "p", "kind": "quiz",
                "topic": "quiz", "mentor": 8, "learner": 8,
            },
        ]
        html = bd.render(rows, [], None, local_tz=TZ_PLUS3, today="2026-12-28")
        self.assertIn("Слабые темы", html)
        self.assertIn("Пора повторить", html)
        self.assertIn("Понимание: 5/10", html)
        self.assertIn("Неясно:", html)
        self.assertIn("до 2026-12-27", html)
        self.assertIn("2 оценки из 2", html)
        self.assertNotIn("<h3>Что осталось проверить</h3>", html)
        self.assertNotIn('chip-label">Что осталось проверить:', html)

        zero_rows = [
            {
                "ts": BASE_TS, "project": "p", "kind": "lesson", "topic": "zero",
                "mentor": 0, "mentor_by": "self", "learner": 0,
            }
        ]
        zero_html = bd.render(zero_rows, [], None, local_tz=TZ_PLUS3, today="2026-12-28")
        self.assertIn('<span class="score low">0<small>/10</small></span>', zero_html)
        self.assertNotIn("Без оценки", zero_html)
        self.assertEqual(zero_html.count("1 оценка из 1"), 2)
        self.assertIn("0.0", zero_html)

        empty_html = bd.render([], [], None, local_tz=TZ_PLUS3, today="2026-12-28")
        self.assertIn("0 оценок из 0", empty_html)
        self.assertIn("Пока нет занятий", empty_html)

    def test_demo_build_runs_in_temp_workspace(self):
        result = self.build("--demo", "--output", self.ws / "demo.html")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((self.ws / "demo.html").exists())


class DataLockTests(WorkspaceCase):
    def _dead_pid(self) -> int:
        process = subprocess.Popen([sys.executable, "-c", "pass"])
        process.wait(timeout=20)
        return process.pid

    def test_claim_and_owner_protocol_release_only_own(self):
        progress = self.ws / "progress"
        lock_dir = progress / dl.LOCK_DIR_NAME
        owner_path = lock_dir / dl.OWNER_FILE

        # Normal acquire/release and a raised exception inside the context.
        with dl.data_lock(progress, timeout_ms=2000, thread_lock=False):
            self.assertTrue(lock_dir.is_dir())
            owner = json.loads(owner_path.read_text(encoding="utf-8"))
            self.assertEqual(owner["pid"], os.getpid())
            self.assertEqual(owner["host"], socket.gethostname())
            self.assertTrue(owner["token"])
            self.assertTrue(str(owner["createdAt"]).endswith("Z"))
            self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])
        self.assertFalse(lock_dir.exists())
        with self.assertRaises(RuntimeError):
            with dl.data_lock(progress, timeout_ms=2000, thread_lock=False):
                raise RuntimeError("boom")
        self.assertFalse(lock_dir.exists())
        self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])

        # A lock replaced by another owner must not be removed on exit.
        with dl.data_lock(progress, timeout_ms=2000, thread_lock=False):
            owner = json.loads(owner_path.read_text(encoding="utf-8"))
            foreign = dict(owner, token="foreign-owner-token")
            owner_path.write_text(json.dumps(foreign), encoding="utf-8")
        self.assertTrue(lock_dir.is_dir())
        self.assertEqual(json.loads(owner_path.read_text(encoding="utf-8"))["token"], "foreign-owner-token")
        self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])

    def test_does_not_remove_live_foreign_lock_even_if_old(self):
        progress = self.ws / "progress"
        lock_dir = progress / dl.LOCK_DIR_NAME
        lock_dir.mkdir()
        owner_path = lock_dir / dl.OWNER_FILE
        live = {
            "pid": os.getpid(),
            "host": socket.gethostname(),
            "token": "live-foreign-token",
            "createdAt": "2000-01-01T00:00:00Z",
        }
        owner_path.write_text(json.dumps(live), encoding="utf-8")

        started = time.monotonic()
        with self.assertRaises(dl.DataLockBusyError) as caught:
            with dl.data_lock(progress, timeout_ms=300, thread_lock=False):
                self.fail("must not acquire a live foreign lock")
        elapsed = time.monotonic() - started
        self.assertEqual(caught.exception.code, "data-lock-busy")
        self.assertEqual(caught.exception.timeout_ms, 300)
        self.assertTrue(lock_dir.is_dir())
        self.assertEqual(json.loads(owner_path.read_text(encoding="utf-8")), live)
        self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])
        self.assertLess(elapsed, 8)

    def test_recovers_dead_owner_and_dead_claim_but_keeps_live_claim(self):
        progress = self.ws / "progress"
        lock_dir = progress / dl.LOCK_DIR_NAME
        owner_path = lock_dir / dl.OWNER_FILE
        host = socket.gethostname()
        dead_pid = self._dead_pid()

        # Dead lock owner with a matching dead claim.
        lock_dir.mkdir()
        dead_owner = {
            "pid": dead_pid, "host": host, "token": "dead-owner",
            "createdAt": "2026-01-01T00:00:00Z",
        }
        owner_path.write_text(json.dumps(dead_owner), encoding="utf-8")
        dead_claim = progress / f"{dl.CLAIM_PREFIX}{dl._safe_host(host)}.{dead_pid}.dead-owner.json"
        dead_claim.write_text(json.dumps(dead_owner), encoding="utf-8")
        with dl.data_lock(progress, timeout_ms=2000, thread_lock=False):
            current = json.loads(owner_path.read_text(encoding="utf-8"))
            self.assertEqual(current["pid"], os.getpid())
            self.assertNotEqual(current["token"], "dead-owner")
        self.assertFalse(lock_dir.exists())
        # The dead owner's claim is inert and is removed by the next
        # empty-lock recovery (same order of cleanup as lib/locking.js).
        dead_claim.unlink(missing_ok=True)

        # Empty lock dir (crash between mkdir and owner.json) with a dead claim.
        lock_dir.mkdir()
        empty_claim = progress / f"{dl.CLAIM_PREFIX}{dl._safe_host(host)}.{dead_pid}.claim.json"
        empty_claim.write_text(
            json.dumps({"pid": dead_pid, "host": host, "token": "claim"}), encoding="utf-8"
        )
        with dl.data_lock(progress, timeout_ms=2000, thread_lock=False):
            self.assertTrue(lock_dir.is_dir())
        self.assertFalse(lock_dir.exists())
        self.assertFalse(empty_claim.exists())

        # Empty lock dir with a live foreign claim: do not break it.
        lock_dir.mkdir()
        live_claim = progress / f"{dl.CLAIM_PREFIX}{dl._safe_host(host)}.{os.getpid()}.live.json"
        live_claim.write_text(
            json.dumps({"pid": os.getpid(), "host": host, "token": "live"}), encoding="utf-8"
        )
        try:
            with self.assertRaises(dl.DataLockBusyError):
                with dl.data_lock(progress, timeout_ms=300, thread_lock=False):
                    self.fail("must not break a lock with a live claim")
            self.assertTrue(lock_dir.is_dir())
            self.assertTrue(live_claim.exists())
            self.assertEqual(list(lock_dir.iterdir()), [])
            self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [live_claim])
        finally:
            live_claim.unlink(missing_ok=True)
            try:
                lock_dir.rmdir()
            except OSError:
                pass

    def test_parallel_python_record_score_no_lost_lines(self):
        # Short stub builder keeps the lock held for a moment so writers overlap.
        self.stub_builder("import time\ntime.sleep(0.2)\n")
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        env["CODE_MENTOR_LOCK_TIMEOUT_MS"] = "20000"
        command_prefix = [
            sys.executable, "-B", "-X", "utf8", str(self.ws / "tools" / "record_score.py"),
            "--project", "conc", "--kind", "audit", "--ts", BASE_TS,
        ]
        processes = []
        try:
            for index in range(6):
                processes.append(
                    subprocess.Popen(
                        command_prefix + ["--topic", f"topic-{index}", "--mentor", str(index % 10)],
                        cwd=str(self.ws),
                        stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        env=env,
                    )
                )
            for process in processes:
                stdout, stderr = process.communicate(timeout=60)
                self.assertEqual(process.returncode, 0, f"{stdout}\n{stderr}")
        finally:
            for process in processes:
                if process.poll() is None:
                    process.kill()
                    process.wait(timeout=10)
        rows = read_jsonl(self.scores)
        topics = [row["topic"] for row in rows]
        self.assertEqual(len(rows), 6)
        self.assertEqual(sorted(topics), [f"topic-{index}" for index in range(6)])
        self.assertEqual(len(set(topics)), 6)
        progress = self.ws / "progress"
        self.assertFalse((progress / dl.LOCK_DIR_NAME).exists())
        self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])

    # ---- Node interoperability via dsh-code-mentor/lib/locking.js ----

    def _require_node(self):
        if shutil.which("node") is None or not NODE_LOCKING.exists():
            self.skipTest("node or lib/locking.js is unavailable")
        script = self.ws / "node_lock.mjs"
        source = NODE_SCRIPT.replace("__MODULE_URL__", json.dumps(NODE_LOCKING.as_uri()))
        script.write_text(source, encoding="utf-8")
        return script

    def _node(self, script: Path, ws: Path, mode: str, delay_ms: int, timeout_ms: int, record: dict | None = None):
        args = ["node", str(script), str(ws), mode, str(delay_ms), str(timeout_ms)]
        if record is not None:
            args.append(json.dumps(record, ensure_ascii=False))
        return subprocess.run(
            args, cwd=str(self.ws), capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=60,
        )

    def _spawn_node(self, script: Path, record: dict, delay_ms: int, timeout_ms: int):
        args = [
            "node", str(script), str(self.ws), "write", str(delay_ms), str(timeout_ms),
            json.dumps(record, ensure_ascii=False),
        ]
        return subprocess.Popen(
            args, cwd=str(self.ws), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True, encoding="utf-8", errors="replace",
        )

    def _wait_until(self, predicate, timeout=8.0, interval=0.02):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            if predicate():
                return True
            time.sleep(interval)
        return False

    def test_node_holds_lock_python_waits_and_both_lines_written(self):
        script = self._require_node()
        self.stub_builder("import time\ntime.sleep(0.2)\n")
        progress = self.ws / "progress"
        owner_path = progress / dl.LOCK_DIR_NAME / dl.OWNER_FILE
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        env["CODE_MENTOR_LOCK_TIMEOUT_MS"] = "20000"
        node = self._spawn_node(
            script, {"project": "node", "kind": "lesson", "topic": "from-node", "mentor": 9, "learner": 8},
            delay_ms=400, timeout_ms=20000,
        )
        python = None
        try:
            self.assertTrue(
                self._wait_until(
                    lambda: owner_path.exists()
                    and json.loads(owner_path.read_text(encoding="utf-8")).get("pid") == node.pid
                ),
                "Node did not acquire the lock in time",
            )
            owner = json.loads(owner_path.read_text(encoding="utf-8"))
            self.assertTrue(str(owner["token"]).startswith(f"{node.pid}-"))
            python = subprocess.Popen(
                [
                    sys.executable, "-B", "-X", "utf8",
                    str(self.ws / "tools" / "record_score.py"),
                    "--project", "py", "--kind", "audit", "--topic", "from-python",
                    "--mentor", "8", "--ts", BASE_TS,
                ],
                cwd=str(self.ws), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                text=True, encoding="utf-8", errors="replace", env=env,
            )
            node_out, node_err = node.communicate(timeout=40)
            py_out, py_err = python.communicate(timeout=40)
            self.assertEqual(node.returncode, 0, f"{node_out}\n{node_err}")
            self.assertIn("NODE_OK", node_out)
            self.assertEqual(python.returncode, 0, f"{py_out}\n{py_err}")
        finally:
            for process in (node, python):
                if process is not None and process.poll() is None:
                    process.kill()
                    process.wait(timeout=10)
        rows = read_jsonl(self.scores)
        topics = [row["topic"] for row in rows]
        self.assertEqual(len(rows), 2)
        self.assertEqual(sorted(topics), ["from-node", "from-python"])
        self.assertFalse((progress / dl.LOCK_DIR_NAME).exists())
        self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])

    def test_python_live_lock_blocks_node_and_dead_lock_is_recovered(self):
        script = self._require_node()
        progress = self.ws / "progress"
        lock_dir = progress / dl.LOCK_DIR_NAME
        owner_path = lock_dir / dl.OWNER_FILE
        helper = self.ws / "helper_hold.py"
        helper.write_text(
            "import pathlib, sys, time\n"
            f"sys.path.insert(0, r'{self.ws / 'tools'}')\n"
            "from data_lock import data_lock\n"
            f"progress = pathlib.Path(r'{progress}')\n"
            "with data_lock(progress, timeout_ms=2000):\n"
            "    (progress / 'helper-ready').write_text('ok', encoding='utf-8')\n"
            "    time.sleep(30)\n",
            encoding="utf-8",
        )
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        holder = subprocess.Popen(
            [sys.executable, "-B", "-X", "utf8", str(helper)],
            cwd=str(self.ws), stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            text=True, encoding="utf-8", errors="replace", env=env,
        )
        try:
            self.assertTrue(
                self._wait_until(
                    lambda: (progress / "helper-ready").exists() and owner_path.exists()
                ),
                "Python helper did not acquire the lock in time",
            )
            owner = json.loads(owner_path.read_text(encoding="utf-8"))
            self.assertEqual(owner["pid"], holder.pid)
            token = owner["token"]

            blocked = self._node(
                script, self.ws, "write", 0, 400,
                {"project": "node", "kind": "audit", "topic": "blocked", "mentor": 7},
            )
            self.assertNotEqual(blocked.returncode, 0, blocked.stdout + blocked.stderr)
            self.assertIn("data-lock-busy", blocked.stdout + blocked.stderr)
            self.assertTrue(lock_dir.is_dir())
            self.assertEqual(json.loads(owner_path.read_text(encoding="utf-8"))["token"], token)
            self.assertIsNone(holder.poll(), "live Python holder was terminated")
            self.assertFalse(self.scores.exists())

            # Kill the holder without releasing: the dead owner must be recovered.
            holder.kill()
            holder.wait(timeout=10)
            self.assertTrue(lock_dir.is_dir())
            recovered = self._node(
                script, self.ws, "write", 0, 4000,
                {"project": "node", "kind": "audit", "topic": "after-dead", "mentor": 7},
            )
            self.assertEqual(recovered.returncode, 0, recovered.stdout + recovered.stderr)
            self.assertIn("NODE_OK", recovered.stdout)
            rows = read_jsonl(self.scores)
            self.assertEqual([row["topic"] for row in rows], ["after-dead"])
            self.assertFalse(lock_dir.exists())
            self.assertEqual(list(progress.glob(f"{dl.CLAIM_PREFIX}*.json")), [])
        finally:
            if holder.poll() is None:
                holder.kill()
                holder.wait(timeout=10)
            for stream in (holder.stdout, holder.stderr):
                if stream is not None:
                    stream.close()


if __name__ == "__main__":
    unittest.main()
