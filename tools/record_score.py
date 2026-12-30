#!/usr/bin/env python3
"""Append one score record to progress/scores.jsonl and rebuild the dashboard.

Usage example:
  python tools/record_score.py --project demo --kind lesson \\
    --topic "Как устроена синхронизация" --mentor 8 --mentor-by self \\
    --learner 6 --notes "..." --unclear "..." --verified "path/file.py:42" \\
    --review-next 2027-01-02

Input rules (0.2.10):
- scores are finite numbers 0..10 inclusive, fractions are kept; 0 is a score;
- --review-next must be a real calendar date YYYY-MM-DD;
- --ts must be a valid ISO moment (timezone-aware or with Z); a timestamp
  without an offset (for example 2026-12-27T10:00:00) is interpreted as a
  local-time moment and stored with the local UTC offset of that date, so the
  moment stays unambiguous later and on another machine; a date-only value
  YYYY-MM-DD is kept as a calendar date without a time or offset; invalid
  values fail before scores.jsonl or dashboard.html is touched;
- --learner is allowed only for lesson and quiz records.
Authorship and rating source (0.2.11, audit records):
- optional --executor, --channel, --provider, --model, --plugin-version,
  --rating-source and --reviewer describe who checked the code and who rated
  the audit; --mentor-by user without --rating-source means user_entered,
  --mentor-by self means self; self scores are never included in the main
  audit average;
- --reviewer is allowed only with --rating-source external_ai;
- old commands without the new flags keep their previous meaning.
Writing is serialized with lib/locking.js through tools/data_lock.py.
If the dashboard build fails, the score is NOT rolled back: the script prints
«оценка записана, но dashboard не обновлён» and exits with code 2.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import subprocess
import sys
import tempfile
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCORES = ROOT / "progress" / "scores.jsonl"
BUILDER = ROOT / "tools" / "build_dashboard.py"
JOURNAL = ROOT / "progress" / "data-journal.json"

KINDS = ["lesson", "quiz", "review", "code-review", "explanation", "audit", "improvement"]
LEARNER_KINDS = {"lesson", "quiz"}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TS_RE = re.compile(
    r"^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}"
    r"(?::\d{2}(?:\.\d+)?)?"
    r"(?:Z|[+-]\d{2}:?\d{2})?$",
    re.IGNORECASE,
)
DASHBOARD_TIMEOUT_MS = 15000
EXIT_PARTIAL = 2
REPORT_PATH_RE = re.compile(r"^audits/([^/]+\.md)$", re.IGNORECASE)
INVALID_FILE_CHARS = re.compile(r'[<>:"|?*\x00-\x1f]')
REPORT_ID_RE = re.compile(r"^<!--\s*code-mentor-audit:\s*(\{[\s\S]*?\})\s*-->\s*$", re.MULTILINE)
LESSSON_KINDS = {"lesson", "quiz", "training"}


def normalize_report_path(value: str) -> str | None:
    raw = str(value or "").strip().replace("\\", "/")
    if raw.startswith("./"):
        raw = raw[2:]
    match = REPORT_PATH_RE.match(raw)
    if not match:
        return None
    name = match.group(1)
    if not name or name.startswith((".", "_")) or name.lower() == "readme.md":
        return None
    if INVALID_FILE_CHARS.search(name):
        return None
    return f"audits/{name}"


def report_id_from_text(text: str) -> str:
    match = REPORT_ID_RE.search(text)
    if not match:
        return ""
    try:
        parsed = json.loads(match.group(1))
        return parsed.get("reportId", "").strip() if isinstance(parsed.get("reportId"), str) else ""
    except (ValueError, AttributeError, TypeError):
        return ""


def document_creation_ts(text: str, filename: str) -> str:
    header = re.search(r"^[ \t]*- Дата:[ \t]*(.+?)[ \t]*$", text, re.MULTILINE)
    if header:
        raw = header.group(1).strip()
        if DATE_RE.match(raw):
            try:
                date.fromisoformat(raw)
                return raw
            except ValueError:
                pass
        elif re.match(r"^\d{4}-\d{2}-\d{2}[T ]", raw):
            try:
                candidate = raw[:-1] + "+00:00" if raw.endswith(("Z", "z")) else raw
                datetime.fromisoformat(candidate)
                return raw
            except ValueError:
                pass
    match = re.match(r"^(\d{4}-\d{2}-\d{2})-", filename)
    if match:
        return match.group(1)
    return datetime.now().astimezone().isoformat(timespec="seconds")


def explicit_path_of(record: dict) -> str | None:
    for key in ("report_path", "reportPath"):
        raw = record.get(key)
        if isinstance(raw, str) and raw.strip():
            return normalize_report_path(raw)
    return None


def has_explicit_path_field(record: dict) -> bool:
    return any(isinstance(record.get(key), str) and record.get(key).strip()
               for key in ("report_path", "reportPath"))


def claim_conflict(records: list[dict], target: str, doc_id: str, base_dir=None, candidate=None) -> str:
    """Return a conflict reason if an existing record claims this document/path."""
    tool_dir = Path(__file__).resolve().parent
    if str(tool_dir) not in sys.path:
        sys.path.insert(0, str(tool_dir))
    from report_links import claim_conflict_records
    return claim_conflict_records(records, target, doc_id, base_dir, candidate)


def journal_refusal(path: Path) -> str:
    """Refuse to write while the shared recovery journal is corrupt or pending.

    Python does not implement document/staging recovery (it is a second
    protocol); refusing before any write keeps every copy and the score history
    untouched until the plugin completes recovery under the shared lock.
    """
    tool_dir = Path(__file__).resolve().parent
    if str(tool_dir) not in sys.path:
        sys.path.insert(0, str(tool_dir))
    from data_lock import journal_refusal as shared_journal_refusal
    return shared_journal_refusal(path.parent)


def score_arg(text: str) -> int | float:
    raw = str(text).strip()
    if not re.match(r"^(?:\d+(?:\.\d{1,6})?|\.\d{1,6})$", raw):
        raise argparse.ArgumentTypeError("score must be a number between 0 and 10")
    value = float(raw)
    if not math.isfinite(value) or not 0 <= value <= 10:
        raise argparse.ArgumentTypeError("score must be between 0 and 10")
    return int(value) if value.is_integer() else value


def parse_review_next(text: str) -> str:
    if not DATE_RE.match(text):
        raise ValueError("--review-next must look like YYYY-MM-DD")
    try:
        date.fromisoformat(text)
    except ValueError as exc:
        raise ValueError("--review-next must be a real calendar date") from exc
    return text


def normalize_ts(text: str) -> str:
    value = str(text).strip()
    if not value:
        raise ValueError("--ts must not be empty")
    if DATE_RE.match(value):
        try:
            date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError("--ts is not a real calendar date") from exc
        return value
    if not TS_RE.match(value):
        raise ValueError("--ts must be YYYY-MM-DD or an ISO moment with a time, e.g. 2026-12-27T10:00:00+03:00")
    candidate = value[:-1] + "+00:00" if value.endswith(("Z", "z")) else value
    try:
        parsed = datetime.fromisoformat(candidate)
    except ValueError as exc:
        raise ValueError("--ts must be a valid ISO date or moment") from exc
    if parsed.tzinfo is None:
        # A timestamp without an offset is interpreted in the local time zone
        # and stored with that offset, so the moment is unambiguous later.
        parsed = parsed.astimezone()
    return parsed.isoformat()


def append_record_atomic(target: Path, record: dict) -> None:
    progress_dir = target.parent
    progress_dir.mkdir(parents=True, exist_ok=True)
    try:
        source = target.read_text(encoding="utf-8-sig")
    except FileNotFoundError:
        source = ""
    if source and not source.endswith("\n"):
        source += "\n"
    content = source + json.dumps(record, ensure_ascii=False) + "\n"
    fd, temporary = tempfile.mkstemp(prefix=".scores.", suffix=".tmp", dir=str(progress_dir))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
        os.replace(temporary, target)
    except Exception:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


def dashboard_timeout_seconds() -> float:
    raw = os.environ.get("CODE_MENTOR_DASHBOARD_TIMEOUT_MS")
    try:
        milliseconds = int(raw) if raw else DASHBOARD_TIMEOUT_MS
    except ValueError:
        milliseconds = DASHBOARD_TIMEOUT_MS
    if milliseconds <= 0:
        milliseconds = DASHBOARD_TIMEOUT_MS
    return milliseconds / 1000.0


def rebuild_dashboard() -> tuple[bool, str]:
    """Run build_dashboard.py; return (ok, diagnostic). Never raises."""
    if not BUILDER.exists():
        return False, "tools/build_dashboard.py не найден"
    timeout = dashboard_timeout_seconds()
    try:
        env = dict(os.environ)
        env["CODE_MENTOR_LOCK_HELD"] = "1"
        result = subprocess.run(
            [sys.executable, str(BUILDER)],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            env=env,
        )
    except subprocess.TimeoutExpired:
        return False, f"сборка dashboard превысила таймаут {timeout:.1f} с"
    except OSError as exc:
        return False, f"не удалось запустить сборку dashboard: {exc}"
    if result.returncode == 0:
        return True, ""
    detail = (result.stderr or result.stdout or "").strip()
    return False, detail or f"build_dashboard.py завершился с кодом {result.returncode}"


def main() -> int:
    parser = argparse.ArgumentParser(description="Record a Code Mentor session score.")
    parser.add_argument("--project", required=True, help="studied project name")
    parser.add_argument("--kind", required=True, choices=KINDS)
    parser.add_argument("--topic", required=True)
    parser.add_argument("--mentor", type=score_arg, default=None, help="mentor score 0-10 (fractions allowed)")
    parser.add_argument("--mentor-by", choices=["user", "self"], default=None,
                        help="who assigned the mentor score; default self when --mentor is given")
    parser.add_argument("--learner", type=score_arg, default=None, help="learner score 0-10 (fractions allowed)")
    parser.add_argument("--notes", default="")
    parser.add_argument("--unclear", action="append", default=[],
                        help="what stayed unclear (repeatable)")
    parser.add_argument("--verified", action="append", default=[],
                        help="verified fact / file:line (repeatable)")
    parser.add_argument("--review-next", default=None, help="next review date YYYY-MM-DD")
    parser.add_argument("--ts", default=None,
                        help="timestamp override: ISO with offset/Z, date-only YYYY-MM-DD, or local ISO without offset")
    parser.add_argument("--report-path", default=None,
                        help="explicit flat audit report path audits/<name>.md (audit records only)")
    parser.add_argument("--executor", default=None,
                        help="who ran the audit: deepseek, codex, claude, gemini, other or a custom label")
    parser.add_argument("--channel", default=None,
                        help="where the audit ran: plugin, dsh_chat, external or unknown")
    parser.add_argument("--provider", default=None,
                        help="model provider identifier (safe ASCII, e.g. deepseek)")
    parser.add_argument("--model", default=None,
                        help="model identifier (safe ASCII, e.g. deepseek-chat)")
    parser.add_argument("--plugin-version", default=None,
                        help="Code Mentor plugin version, e.g. 0.2.11")
    parser.add_argument("--rating-source", default=None,
                        choices=["human", "external_ai", "user_entered", "self", "unknown"],
                        help="who assigned the mentor score")
    parser.add_argument("--reviewer", default=None,
                        help="name of the external AI reviewer (only for --rating-source external_ai)")
    args = parser.parse_args()

    if args.mentor is None and args.learner is None:
        parser.error("at least one of --mentor or --learner is required")
    if args.learner is not None and args.kind not in LEARNER_KINDS:
        parser.error("--learner is allowed only for lesson and quiz records")
    report_path = None
    if args.report_path is not None:
        if args.kind != "audit":
            parser.error("--report-path is allowed only for audit records")
        report_path = normalize_report_path(args.report_path)
        if report_path is None:
            parser.error("--report-path must be a flat audits/<name>.md path")
    review_next = None
    if args.review_next is not None:
        try:
            review_next = parse_review_next(args.review_next)
        except ValueError as exc:
            parser.error(str(exc))
    document_id = ""
    if report_path is not None:
        target_file = ROOT / report_path
        if not target_file.is_file():
            parser.error("--report-path points to a missing report")
        try:
            document_text = target_file.read_text(encoding="utf-8")
        except OSError as exc:
            parser.error(f"cannot read report: {exc}")
        document_id = report_id_from_text(document_text)
    if args.ts is not None:
        try:
            timestamp = normalize_ts(args.ts)
        except ValueError as exc:
            parser.error(str(exc))
    elif report_path is not None:
        timestamp = document_creation_ts(document_text, Path(report_path).name)
    else:
        timestamp = datetime.now().astimezone().isoformat(timespec="seconds")
    if args.mentor is not None and args.mentor_by is None:
        if args.rating_source == "self":
            args.mentor_by = "self"
        elif args.rating_source in ("human", "external_ai", "user_entered"):
            args.mentor_by = "user"
        else:
            args.mentor_by = "self"
    if args.mentor is None:
        args.mentor_by = None

    tool_dir = Path(__file__).resolve().parent
    if str(tool_dir) not in sys.path:
        sys.path.insert(0, str(tool_dir))
    from audit_authorship import (
        CHANNELS,
        EXECUTORS,
        EXECUTOR_RE,
        IDENTIFIER_RE,
        RATING_SOURCES,
        VERSION_RE,
        normalize_reviewer,
    )

    authorship_flags = any(
        value is not None
        for value in (
            args.executor, args.channel, args.provider, args.model,
            args.plugin_version, args.rating_source, args.reviewer,
        )
    )
    if authorship_flags and args.kind != "audit":
        parser.error("authorship and rating-source options are allowed only for audit records")
    if args.rating_source is not None and args.mentor is None:
        parser.error("--rating-source requires --mentor")
    if args.rating_source is not None and args.rating_source not in RATING_SOURCES:
        parser.error("--rating-source is invalid")
    if args.rating_source == "self" and args.mentor_by == "user":
        parser.error("--rating-source self cannot be combined with --mentor-by user")
    if args.rating_source in ("human", "external_ai", "user_entered") and args.mentor_by == "self":
        parser.error("an external/human rating source cannot be combined with --mentor-by self")
    executor_value = None
    if args.executor is not None:
        raw_executor = args.executor.strip()
        if not raw_executor:
            parser.error("--executor must not be empty")
        lowered = raw_executor.lower()
        if lowered in ("unknown", "не указан", "неизвестно", "не указано"):
            executor_value = "unknown"
        elif lowered in EXECUTORS or lowered == "other":
            executor_value = lowered
        elif EXECUTOR_RE.match(raw_executor):
            executor_value = raw_executor
        else:
            parser.error("--executor must be a short label (letters, digits, . _ -; max 40)")
    channel_value = None
    if args.channel is not None:
        channel_value = args.channel.strip().lower()
        if channel_value not in CHANNELS:
            parser.error("--channel must be one of: " + ", ".join(CHANNELS))
    provider_value = None
    if args.provider is not None:
        provider_value = args.provider.strip()
        if not IDENTIFIER_RE.match(provider_value):
            parser.error("--provider must be a safe identifier (letters, digits, . _ : + -)")
    model_value = None
    if args.model is not None:
        model_value = args.model.strip()
        if not IDENTIFIER_RE.match(model_value):
            parser.error("--model must be a safe identifier (letters, digits, . _ : + -)")
    plugin_version_value = None
    if args.plugin_version is not None:
        plugin_version_value = args.plugin_version.strip()
        if not VERSION_RE.match(plugin_version_value):
            parser.error("--plugin-version must be a short safe version label")
    reviewer_value = None
    if args.reviewer is not None:
        reviewer_value = normalize_reviewer(args.reviewer)
        if not reviewer_value:
            parser.error("--reviewer must contain a non-empty name")
    if reviewer_value and args.rating_source != "external_ai":
        parser.error("--reviewer is allowed only with --rating-source external_ai")

    record = {
        "ts": timestamp,
        "project": args.project.strip(),
        "kind": args.kind,
        "topic": args.topic.strip(),
        "mentor": args.mentor,
        "mentor_by": args.mentor_by,
        "learner": args.learner,
        "notes": args.notes.strip(),
        "unclear": [u.strip() for u in args.unclear if u.strip()],
        "verified": [v.strip() for v in args.verified if v.strip()],
        "review_next": review_next,
    }
    if report_path is not None:
        record["report_path"] = report_path
        if document_id:
            record["report_id"] = document_id
    if args.kind == "audit":
        if executor_value is not None:
            record["executor"] = executor_value
            record["executor_source"] = "manual" if executor_value != "unknown" else "unknown"
        if channel_value is not None:
            record["channel"] = channel_value
        if provider_value is not None:
            record["provider"] = provider_value
        if model_value is not None:
            record["model"] = model_value
        if plugin_version_value is not None:
            record["plugin_version"] = plugin_version_value
        if reviewer_value is not None:
            record["reviewer"] = reviewer_value
        if args.rating_source is not None:
            record["rating_source"] = args.rating_source
        elif args.mentor is not None and args.mentor_by == "user":
            record["rating_source"] = "user_entered"
        elif args.mentor is not None and args.mentor_by == "self":
            record["rating_source"] = "self"
    try:
        from data_lock import DataLockBusyError, data_lock
    except Exception as exc:  # pragma: no cover - packaging problem
        print(f"ERROR: cannot load data_lock.py: {exc}", file=sys.stderr)
        return 1

    partial = False
    try:
        with data_lock(SCORES.parent):
            refusal = journal_refusal(JOURNAL)
            if refusal:
                print(
                    f"ERROR: {refusal}; scores.jsonl, dashboard.html и документы не изменены; "
                    "сначала заверши восстановление через историю Code Mentor в плагине.",
                    file=sys.stderr,
                )
                return 1
            if report_path is not None:
                target_file = ROOT / report_path
                if not target_file.is_file():
                    print(f"ERROR: отчёт не найден: {report_path}; запись не добавлена.", file=sys.stderr)
                    return 1
                try:
                    current_text = target_file.read_text(encoding="utf-8")
                except OSError as exc:
                    print(f"ERROR: не удалось прочитать отчёт: {exc}", file=sys.stderr)
                    return 1
                current_id = report_id_from_text(current_text)
                if current_id != document_id or (document_id and record.get("report_id") != current_id):
                    print("ERROR: отчёт изменился до записи; повтори команду.", file=sys.stderr)
                    return 1
                existing = []
                try:
                    source = SCORES.read_text(encoding="utf-8-sig") if SCORES.exists() else ""
                    for line in source.splitlines():
                        line = line.strip()
                        if not line:
                            continue
                        try:
                            value = json.loads(line)
                        except ValueError:
                            continue
                        if isinstance(value, dict):
                            existing.append(value)
                except OSError as exc:
                    print(f"ERROR: не удалось прочитать историю: {exc}", file=sys.stderr)
                    return 1
                conflict = claim_conflict(existing, report_path, document_id, ROOT, record)
                if conflict:
                    print(
                        f"ERROR: конфликт привязки: {conflict}; запись не добавлена; "
                        "scores.jsonl и dashboard.html не изменены.",
                        file=sys.stderr,
                    )
                    return 1
            append_record_atomic(SCORES, record)
            print(f"OK: recorded {args.kind} for project '{record['project']}'")
            ok, detail = rebuild_dashboard()
            if ok:
                print("OK: dashboard.html rebuilt")
            else:
                partial = True
                print(
                    "WARN: оценка записана, но dashboard не обновлён. "
                    "Повтори сборку: python tools/build_dashboard.py",
                    file=sys.stderr,
                )
                if detail:
                    print(f"WARN: причина: {detail}", file=sys.stderr)
    except DataLockBusyError as exc:
        print(
            f"ERROR: данные заняты другим процессом ({exc.timeout_ms} мс); запись не добавлена.",
            file=sys.stderr,
        )
        return 1
    return EXIT_PARTIAL if partial else 0


if __name__ == "__main__":
    raise SystemExit(main())
