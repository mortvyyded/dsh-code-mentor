"""Acceptance checks for Code Mentor 0.3.1 Python boundaries (D01, D12)."""

import json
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
import data_lock as dl  # noqa: E402
import record_score as rs  # noqa: E402
import report_links as rl  # noqa: E402


def report_text(report_id: str, project: str) -> str:
    marker = {"version": 2, "reportId": report_id, "projectPath": f"C:/{project}", "auditedAt": "2026-12-28T10:00:00Z", "files": []}
    return (
        f"# Аудит проекта «{project}»\n\n"
        f"<!-- code-mentor-audit: {json.dumps(marker, ensure_ascii=False)} -->\n\n"
        f"- Дата: 2026-12-28T10:00:00Z\n- Файлов передано на проверку: 0\n\nBODY {project}\n"
    )


class D01PythonLinks(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="cm-031-links-"))
        (self.root / "audits").mkdir()
        (self.root / "progress").mkdir()
        (self.root / "audits" / "A.md").write_text(report_text("rid-a", "Demo"), encoding="utf-8")
        (self.root / "audits" / "B.md").write_text(report_text("rid-b", "Another"), encoding="utf-8")
        self.descriptors = rl.read_descriptors(self.root)

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def links(self, rows):
        entries = [{"value": row, "lineIndex": index} for index, row in enumerate(rows)]
        return rl.resolve_report_links(self.descriptors, entries)

    def test_bad_path_with_valid_id_and_free_same_day_row(self):
        rows = [
            {"ts": "2026-12-28T10:00:00Z", "kind": "audit", "project": "Demo", "mentor_by": "user",
             "mentor": 9, "report_id": "rid-a", "report_path": "audits/invalid/sub.md"},
            {"ts": "2026-12-28T10:00:00Z", "kind": "audit", "project": "Demo", "mentor_by": "user", "mentor": 4},
        ]
        links = self.links(rows)
        self.assertEqual(links["audits/A.md"]["status"], "conflict")
        self.assertEqual(links["audits/B.md"]["status"], "none")
        row_links = rl.row_report_links(rows, self.root)
        self.assertNotIn(id(rows[0]), row_links)
        self.assertNotIn(id(rows[1]), row_links)

    def test_both_id_variants_on_different_documents_all_orders(self):
        for with_path in (True, False):
            for swapped in (False, True):
                with self.subTest(with_path=with_path, swapped=swapped):
                    row = {
                        "ts": "2026-12-28T10:00:00Z", "kind": "audit", "project": "Demo",
                        "mentor_by": "user", "mentor": 9,
                        **({"report_path": "audits/A.md"} if with_path else {}),
                    }
                    if swapped:
                        row.update({"report_id": "rid-b", "reportId": "rid-a"})
                    else:
                        row.update({"report_id": "rid-a", "reportId": "rid-b"})
                    links = self.links([row])
                    self.assertEqual(links["audits/A.md"]["status"], "conflict")
                    self.assertEqual(links["audits/B.md"]["status"], "conflict")
                    self.assertEqual(rl.row_report_links([row], self.root), {})


class D12PythonJournal(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="cm-031-journal-"))
        self.progress = self.root / "progress"
        self.progress.mkdir()

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def test_invalid_shapes_and_durable_marker_refuse(self):
        variants = [
            "{",
            '{"version":2,"operations":[]}',
            '{"version":1,"operations":{}}',
            '{"version":1,"operations":[{"id":"x","type":"unknown","reportPath":"audits/A.md"}]}',
            '{"version":1,"operations":[{"id":"x","type":"create","reportPath":"audits/A.md"}]}',
            '{"version":1,"operations":[{"id":"x","type":"delete","reportPath":"audits/A.md"}]}',
            '{"version":1,"operations":[{"id":"","type":"create","reportPath":"audits/A.md","stagingPath":"a"}]}',
        ]
        journal = self.progress / "data-journal.json"
        for raw in variants:
            with self.subTest(raw=raw):
                journal.write_text(raw, encoding="utf-8")
                self.assertTrue(dl.journal_refusal(self.progress))
                self.assertTrue(rs.journal_refusal(journal))
        (self.progress / "data-journal.corrupt.json").write_text('{"version":1}\n', encoding="utf-8")
        journal.write_text('{"version":1,"operations":[]}\n', encoding="utf-8")
        self.assertTrue(dl.journal_refusal(self.progress))
        self.assertTrue(rs.journal_refusal(journal))

    def test_html_build_refuses_corrupt_journal_and_marker(self):
        scores = self.progress / "scores.jsonl"
        scores.write_text(json.dumps({"ts": "2026-12-28T10:00:00Z", "project": "Demo", "kind": "audit", "mentor": 8, "mentor_by": "user"}) + "\n", encoding="utf-8")
        output = self.root / "dashboard.html"
        output.write_text("SENTINEL", encoding="utf-8")
        journal = self.progress / "data-journal.json"
        for raw, marker in [("{", False), ('{"version":2,"operations":[]}', False), ('{"version":1,"operations":[]}', True)]:
            with self.subTest(raw=raw, marker=marker):
                marker_path = self.progress / "data-journal.corrupt.json"
                if marker_path.exists():
                    marker_path.unlink()
                if marker:
                    marker_path.write_text('{"version":1}\n', encoding="utf-8")
                journal.write_text(raw, encoding="utf-8")
                result = subprocess.run(
                    [sys.executable, "-B", "-X", "utf8", str(ROOT / "tools" / "build_dashboard.py"),
                     "--scores", str(scores), "--output", str(output)],
                    cwd=str(ROOT), capture_output=True, text=True, encoding="utf-8", timeout=60,
                )
                self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertEqual(output.read_text(encoding="utf-8"), "SENTINEL")

    def test_cli_refuses_corrupt_journal_in_copied_workspace(self):
        tools = self.root / "tools"
        tools.mkdir()
        for name in ("record_score.py", "data_lock.py", "report_links.py", "audit_authorship.py", "build_dashboard.py"):
            shutil.copy2(ROOT / "tools" / name, tools / name)
        (self.progress / "data-journal.json").write_text("{", encoding="utf-8")
        scores = self.progress / "scores.jsonl"
        scores.write_text('{"keep":true}\n', encoding="utf-8")
        result = subprocess.run(
            [sys.executable, "-B", "-X", "utf8", str(tools / "record_score.py"),
             "--project", "Demo", "--kind", "audit", "--topic", "Test", "--mentor", "8"],
            cwd=str(self.root), capture_output=True, text=True, encoding="utf-8", timeout=60,
        )
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("data-journal.json", result.stderr)
        self.assertEqual(scores.read_text(encoding="utf-8"), '{"keep":true}\n')
        self.assertTrue((self.progress / "data-journal.json").exists())
        self.assertEqual((self.progress / "data-journal.json").read_text(encoding="utf-8"), "{")


class D02CliDuplicate(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="cm-031-cli-"))
        tools = self.root / "tools"
        tools.mkdir()
        for source in (ROOT / "tools").glob("*.py"):
            shutil.copy2(source, tools / source.name)
        (self.root / "audits").mkdir()
        (self.root / "progress").mkdir()
        self.report = "audits/2026-12-28-Demo-audit.md"
        (self.root / self.report).write_text("# A\n", encoding="utf-8")
        self.scores = self.root / "progress" / "scores.jsonl"

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def run_cli(self, mentor):
        return subprocess.run(
            [sys.executable, "-B", "-X", "utf8", str(self.root / "tools" / "record_score.py"),
             "--kind", "audit", "--project", "Demo", "--topic", "demo", "--mentor", str(mentor),
             "--mentor-by", "user", "--report-path", self.report],
            cwd=str(self.root), capture_output=True, text=True, encoding="utf-8", timeout=60,
        )

    def test_date_linked_document_refuses_second_voice_unchanged(self):
        original = json.dumps({"ts": "2026-12-28", "kind": "audit", "project": "Demo", "mentor": 6, "mentor_by": "user"}) + "\n"
        self.scores.write_text(original, encoding="utf-8")
        links = rl.resolve_report_links(
            rl.read_descriptors(self.root),
            [{"value": json.loads(original), "lineIndex": 0}],
        )
        self.assertEqual(links[self.report]["status"], "linked")
        self.assertEqual(links[self.report]["via"], "fallback")
        conflict = rl.claim_conflict_records([json.loads(original)], self.report, "", self.root)
        self.assertTrue(conflict)
        result = self.run_cli(9)
        self.assertNotEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("конфликт привязки", result.stderr)
        self.assertEqual(self.scores.read_text(encoding="utf-8"), original)
        self.assertFalse((self.root / "dashboard.html").exists())
        self.assertEqual(len(self.scores.read_text(encoding="utf-8").splitlines()), 1)

    def test_free_document_gets_one_rating(self):
        result = self.run_cli(8)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        rows = [json.loads(line) for line in self.scores.read_text(encoding="utf-8").splitlines() if line.strip()]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["mentor"], 8)
        self.assertEqual(rows[0]["report_path"], self.report)


class D04D05D06D08Python(unittest.TestCase):
    def test_unknown_executor_is_not_guessed_in_python(self):
        row = {"kind": "audit", "ts": "2026-12-28", "topic": "t", "project": "Demo",
               "executor": "unknown", "provider": "proxy", "model": "deepseek-fake", "mentor": 7}
        derived = aa.derive_audit(row)
        self.assertEqual(derived["executor"], "unknown")

    def test_d05_states_filter_and_disputed_voices(self):
        with tempfile.TemporaryDirectory(prefix="cm-031-quality-") as tmp:
            root = Path(tmp)
            (root / "audits").mkdir()
            (root / "progress").mkdir()
            (root / "audits" / "A.md").write_text(report_text("rid-a", "Demo"), encoding="utf-8")
            (root / "audits" / "B.md").write_text(report_text("rid-b", "Another"), encoding="utf-8")
            rows = [
                {"ts": "2026-12-28", "kind": "audit", "project": "Demo", "topic": "A", "executor": "codex",
                 "executor_source": "manual", "rating_source": "human", "mentor_by": "user", "mentor": 7, "report_path": "audits/A.md"},
                {"ts": "2026-12-28", "kind": "audit", "project": "Demo", "topic": "B", "executor": "deepseek",
                 "executor_source": "manual", "rating_source": "human", "mentor_by": "user", "mentor": 8, "report_path": "audits/B.md"},
            ]
            states = rl.row_link_states(rows, root)
            self.assertEqual(states[1]["reportPath"], "audits/B.md")
            quality = aa.build_audit_quality(rows, {"executor": "deepseek"}, row_links=states)
            self.assertEqual([(item["executor"], item["reportPath"]) for item in quality["recentAudits"]], [("deepseek", "audits/B.md")])
            self.assertEqual(quality["count"], 1)
            self.assertEqual(quality["average"], 8)
            ambiguous_rows = [
                dict(rows[0], report_id="rid-a"),
                dict(rows[1], report_id="rid-b", reportPath="audits/A.md"),
            ]
            ambiguous_states = {
                0: {"linkStatus": "ambiguous", "reportPath": None},
                1: {"linkStatus": "ambiguous", "reportPath": None},
            }
            ambiguous = aa.build_audit_quality(ambiguous_rows, {}, row_links=ambiguous_states)
            self.assertEqual(ambiguous["count"], 0)
            self.assertIsNone(ambiguous["average"])
            self.assertEqual(ambiguous["linkDisputedCount"], 2)

    def test_d06_html_rounds_half_up_to_hundredths(self):
        base = {"kind": "audit", "ts": "2026-12-28", "project": "Demo", "topic": "t",
                "executor": "deepseek", "executor_source": "manual", "rating_source": "human", "mentor_by": "user"}
        rows = [dict(base, mentor=8, id="a"), dict(base, mentor=8.25, id="b")]
        html = bd.build_audit_quality_html(rows, {})
        self.assertIn("8,13 / 10", html)
        self.assertIn('data-average="8.13"', html)
        rows2 = [dict(base, mentor=5, id="a"), dict(base, mentor=7.5, id="b")]
        html2 = bd.build_audit_quality_html(rows2, {})
        self.assertIn("6,25 / 10", html2)
        rows0 = [dict(base, mentor=0, id="a"), dict(base, mentor=10, id="b")]
        html0 = bd.build_audit_quality_html(rows0, {})
        self.assertIn("5 / 10", html0)

    def test_d08_python_score_value_rejects_invalid_types(self):
        self.assertEqual(aa.score_value(0), 0)
        self.assertEqual(aa.score_value("0"), 0)
        self.assertEqual(aa.score_value(" 7.5 "), 7.5)
        for value in ([], [7], {}, True, False, None, "", "NaN", float("nan"), float("inf"), -1, 11, "1e1", "0x10", "7,5"):
            self.assertIsNone(aa.score_value(value), repr(value))


if __name__ == "__main__":
    unittest.main()
