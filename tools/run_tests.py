#!/usr/bin/env python3
"""Run the workspace Python tests and fail on skipped or zero-test runs.

Usage (from the workspace root): python -B -X utf8 tools/run_tests.py
The stock `unittest discover` command still runs the same tests, but it treats
skipped tests as success; this wrapper makes skipped tests an explicit failure
for the acceptance checklist (S14).
"""
from __future__ import annotations

import sys
import unittest
from pathlib import Path


class StrictResult(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.skipped_details: list[tuple[str, str]] = []

    def addSkip(self, test, reason):  # noqa: N802 - unittest API
        self.skipped_details.append((str(test), str(reason)))
        super().addSkip(test, reason)


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    tests_dir = root / "tests"
    if not tests_dir.is_dir():
        print(f"ERROR: tests directory is missing: {tests_dir}", file=sys.stderr)
        return 1
    loader = unittest.TestLoader()
    suite = loader.discover(str(tests_dir), pattern="test*.py")
    runner = unittest.TextTestRunner(verbosity=2, resultclass=StrictResult)
    result = runner.run(suite)
    skipped = len(result.skipped)
    print(
        "Strict summary: tests=%d failures=%d errors=%d skipped=%d"
        % (result.testsRun, len(result.failures), len(result.errors), skipped)
    )
    if result.testsRun == 0:
        print("ERROR: zero tests were actually executed", file=sys.stderr)
        return 1
    if skipped:
        details = "; ".join(f"{name} ({reason})" for name, reason in result.skipped_details)
        print(f"ERROR: {skipped} skipped test(s): {details}", file=sys.stderr)
        return 1
    if not result.wasSuccessful():
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
