"""Acceptance S01-S15 and T01-T04 (with H lesson) for Code Mentor 0.2.11.

Uses the real Python authorship/HTML code and the shared acceptance fixture.
All mutations run only in temporary directories.
"""

import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ROOT / "tools"
if str(TOOLS) not in sys.path:
    sys.path.insert(0, str(TOOLS))

import audit_authorship as aa  # noqa: E402
import build_dashboard as bd  # noqa: E402

FIXTURE = ROOT / "design" / "acceptance-v0.2.11.json"


def load_fixture():
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def pool_rows(fixture, pool, clarified):
    by_id = {row["id"]: copy.deepcopy(row) for row in fixture["rows"]}
    rows = []
    for rid in pool:
        row = by_id[rid]
        row["kind"] = row.get("kind") or "audit"
        row["ts"] = row.get("ts")
        if "report_path" in row and "reportPath" not in row:
            row["reportPath"] = row.pop("report_path")
        if clarified and rid in fixture.get("clarifications", {}):
            row = aa.apply_audit_clarification(row, fixture["clarifications"][rid])
        rows.append(row)
    return rows


class AcceptanceS01S15(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = load_fixture()
        cls.cases = cls.fixture["cases"]

    def test_all_cases_python_and_html(self):
        for case in self.cases:
            with self.subTest(case=case["id"]):
                rows = pool_rows(self.fixture, case["pool"], case["clarified"])
                options = dict(case["filters"])
                # The plugin and Python default source is "default"; explicit
                # "source" options come from the acceptance fixture.
                quality = aa.build_audit_quality(rows, options)
                expected_used = [ch for ch in case["used"]]
                self.assertEqual(quality["count"], case["count"])
                self.assertEqual(quality["used"], expected_used)
                if case["avg"] is None:
                    self.assertIsNone(quality["average"])
                else:
                    self.assertAlmostEqual(quality["average"], case["avg"], places=2)
                    self.assertEqual(quality["rounded"], case["avg"])
                # HTML parity for the same pool and filters.
                html = bd.build_audit_quality_html(rows, options)
                self.assertIn(f'data-count="{case["count"]}"', html)
                if case["avg"] is None:
                    self.assertIn('data-average=""', html)
                else:
                    start = html.index('data-average="') + len('data-average="')
                    end = html.index('"', start)
                    self.assertAlmostEqual(float(html[start:end]), case["avg"], places=2)

    def test_default_excludes_self_and_unknown(self):
        rows = pool_rows(self.fixture, "ABCDEFGH", True)
        quality = aa.build_audit_quality(rows, {})
        self.assertEqual(quality["used"], ["A", "C", "F"])
        self.assertEqual(quality["selfCount"], 2)
        self.assertIn("Самооценки хранятся отдельно", bd.build_audit_quality_html(rows, {}))

    def test_no_score_rows_have_no_invented_source(self):
        rows = pool_rows(self.fixture, "E", True)
        derived = aa.derive_audit(rows[0])
        self.assertIsNone(derived["rating_source"])
        self.assertFalse(derived["has_score"])
        self.assertIsNone(aa.build_audit_quality(rows, {})["average"])


class AcceptanceT01T03(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.fixture = load_fixture()

    def test_t01_clarify_codex_then_human_score(self):
        rows = pool_rows(self.fixture, "B", True)
        b = rows[0]
        self.assertEqual(b["executor"], "codex")
        self.assertEqual(b["channel"], "external")
        self.assertEqual(b["mentor"], 8)
        self.assertEqual(aa.derive_audit(b)["self_score"], 8)

        # Put a human score on B: the self score moves to self_score.
        b2 = dict(b)
        b2["mentor"] = 6.5
        b2["mentor_by"] = "user"
        b2["rating_source"] = "human"
        b2["self_score"] = 8
        derived = aa.derive_audit(b2)
        self.assertEqual(derived["mentor"], 6.5)
        self.assertEqual(derived["rating_source"], "human")
        self.assertEqual(derived["self_score"], 8)
        self.assertEqual(derived["executor"], "codex")
        quality = aa.build_audit_quality([b2], {})
        self.assertEqual(quality["count"], 1)
        self.assertEqual(quality["average"], 6.5)
        self.assertEqual(quality["selfCount"], 1)

    def test_t02_external_ai_source_keeps_score_and_reviewer(self):
        rows = pool_rows(self.fixture, "C", True)
        derived = aa.derive_audit(rows[0])
        self.assertEqual(derived["mentor"], 5)
        self.assertEqual(derived["mentor_by"], "user")
        self.assertEqual(derived["rating_source"], "external_ai")
        self.assertEqual(derived["reviewer"], "demo-reviewer")
        quality = aa.build_audit_quality(rows, {"source": "external_ai"})
        self.assertEqual(quality["used"], ["C"])
        self.assertEqual(quality["average"], 5)

    def test_t03_invalid_score_rejected_without_changes(self):
        with tempfile.TemporaryDirectory() as tmp:
            workspace = Path(tmp)
            (workspace / "audits").mkdir()
            (workspace / "progress").mkdir()
            shutil.copytree(TOOLS, workspace / "tools")
            scores = workspace / "progress" / "scores.jsonl"
            report = workspace / "audits" / "2026-12-26-gamma-demo-F.md"
            row = {
                "ts": "2026-12-26T15:00:00Z", "project": "Gamma", "kind": "audit",
                "topic": "Test F", "mentor": 0, "mentor_by": "user", "learner": None,
                "report_path": "audits/2026-12-26-gamma-demo-F.md",
            }
            scores.write_text(json.dumps(row, ensure_ascii=False) + "\n", encoding="utf-8")
            report.write_text(
                '# Отчёт\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-F"} -->\n',
                encoding="utf-8",
            )
            before_scores = scores.read_bytes()
            before_report = report.read_bytes()
            cli = [sys.executable, "-B", "-X", "utf8",
                   str(workspace / "tools" / "record_score.py"),
                   "--project", "Gamma", "--kind", "audit",
                   "--topic", "Test F", "--mentor", "12", "--mentor-by", "user",
                   "--rating-source", "human",
                   "--report-path", "audits/2026-12-26-gamma-demo-F.md"]
            env = os.environ.copy()
            env["PYTHONIOENCODING"] = "utf-8"
            env["PYTHONDONTWRITEBYTECODE"] = "1"
            result = subprocess.run(
                cli, capture_output=True, text=True, encoding="utf-8",
                errors="replace", cwd=str(workspace), env=env, timeout=60,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("mentor", result.stderr.lower())
            self.assertEqual(scores.read_bytes(), before_scores)
            self.assertEqual(report.read_bytes(), before_report)
            self.assertFalse((workspace / "dashboard.html").exists())

    def run_cli(self, workspace, *args):
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        env["PYTHONDONTWRITEBYTECODE"] = "1"
        return subprocess.run(
            [sys.executable, "-B", "-X", "utf8",
             str(workspace / "tools" / "record_score.py"), *args],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
            cwd=str(workspace), env=env, timeout=60,
        )

    def make_workspace(self, tmp):
        workspace = Path(tmp)
        (workspace / "audits").mkdir()
        (workspace / "progress").mkdir()
        shutil.copytree(TOOLS, workspace / "tools")
        return workspace

    def test_t02_cli_external_ai_source_keeps_score_and_reviewer(self):
        with tempfile.TemporaryDirectory() as tmp:
            workspace = self.make_workspace(tmp)
            report = workspace / "audits" / "2026-12-26-gamma-demo-C.md"
            report.write_text(
                '# Демо C\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-C"} -->\n',
                encoding="utf-8",
            )
            result = self.run_cli(
                workspace, "--project", "Gamma", "--kind", "audit", "--topic", "Test C",
                "--mentor", "5", "--mentor-by", "user", "--rating-source", "external_ai",
                "--reviewer", "demo-reviewer", "--executor", "codex",
                "--channel", "external", "--provider", "test-provider", "--model", "gpt-5-codex",
                "--plugin-version", "0.2.11",
                "--report-path", "audits/2026-12-26-gamma-demo-C.md",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            rows = [
                json.loads(line) for line in
                (workspace / "progress" / "scores.jsonl").read_text(encoding="utf-8").splitlines()
                if line.strip()
            ]
            self.assertEqual(len(rows), 1)
            row = rows[0]
            self.assertEqual(row["mentor"], 5)
            self.assertEqual(row["mentor_by"], "user")
            self.assertEqual(row["rating_source"], "external_ai")
            self.assertEqual(row["reviewer"], "demo-reviewer")
            self.assertEqual(row["executor"], "codex")
            self.assertEqual(row["executor_source"], "manual")
            self.assertEqual(row["channel"], "external")
            self.assertEqual(row["provider"], "test-provider")
            self.assertEqual(row["model"], "gpt-5-codex")
            self.assertEqual(row["plugin_version"], "0.2.11")
            self.assertEqual(row["report_id"], "audit-C")
            html = (workspace / "dashboard.html").read_text(encoding="utf-8")
            self.assertIn("data-count=\"1\"", html)
            self.assertIn("data-average=\"5", html)

    def test_t04_cli_links_only_selected_same_title_report(self):
        with tempfile.TemporaryDirectory() as tmp:
            workspace = self.make_workspace(tmp)
            report_a = workspace / "audits" / "2026-12-26-gamma-demo-A.md"
            report_b = workspace / "audits" / "2026-12-26-gamma-demo-AB.md"
            report_a.write_text(
                '# Проверка\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-A"} -->\n',
                encoding="utf-8",
            )
            report_b.write_text(
                '# Проверка\n\n<!-- code-mentor-audit: {"version":2,"reportId":"audit-AB"} -->\n',
                encoding="utf-8",
            )
            before_b = report_b.read_bytes()
            result = self.run_cli(
                workspace, "--project", "Gamma", "--kind", "audit", "--topic", "Проверка",
                "--mentor", "6.5", "--mentor-by", "user", "--rating-source", "human",
                "--executor", "deepseek", "--channel", "plugin",
                "--report-path", "audits/2026-12-26-gamma-demo-A.md",
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(report_b.read_bytes(), before_b)
            rows = [
                json.loads(line) for line in
                (workspace / "progress" / "scores.jsonl").read_text(encoding="utf-8").splitlines()
                if line.strip()
            ]
            self.assertEqual([row["report_id"] for row in rows], ["audit-A"])
            self.assertEqual(rows[0]["report_path"], "audits/2026-12-26-gamma-demo-A.md")

    def test_h_mixed_lesson_keeps_learner_and_does_not_change_audit_average(self):
        with tempfile.TemporaryDirectory() as tmp:
            workspace = self.make_workspace(tmp)
            first = self.run_cli(
                workspace, "--project", "Gamma", "--kind", "audit", "--topic", "Аудит H",
                "--mentor", "7", "--mentor-by", "user", "--rating-source", "human",
                "--executor", "deepseek", "--channel", "plugin",
            )
            self.assertEqual(first.returncode, 0, first.stderr)
            lesson = self.run_cli(
                workspace, "--project", "Gamma", "--kind", "lesson", "--topic", "Урок H",
                "--mentor", "8", "--mentor-by", "self", "--learner", "6",
            )
            self.assertEqual(lesson.returncode, 0, lesson.stderr)
            rows = [
                json.loads(line) for line in
                (workspace / "progress" / "scores.jsonl").read_text(encoding="utf-8").splitlines()
                if line.strip()
            ]
            self.assertEqual(len(rows), 2)
            lesson_row = next(row for row in rows if row["kind"] == "lesson")
            self.assertEqual(lesson_row["learner"], 6)
            quality = aa.build_audit_quality(rows, {})
            self.assertEqual(quality["count"], 1)
            self.assertEqual(quality["average"], 7)
            self.assertNotIn("Урок H", json.dumps(quality, ensure_ascii=False))


if __name__ == "__main__":
    unittest.main()
