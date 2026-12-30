"""Cross-process data lock shared with lib/locking.js (Code Mentor 0.2.10.1).

Protocol (same as lib/locking.js):
- ownership is a directory `<progress>/.code-mentor.lock/` with a complete
  `owner.json` {"pid","host","token","createdAt"}; a unique temporary directory
  is prepared and atomically renamed to the lock path, so an owned directory
  never appears without a complete owner record;
- owner state is tri-state: live, proven-dead (same host, valid PID that no
  longer exists), or unknown (missing/invalid fields, unreadable record, remote
  host). Only a proven-dead owner may be recovered;
- stale locks and stale guards are recovered under
  `<progress>/.code-mentor.lock.guard`; cleanup of a stale guard is serialized
  by unique bakery-ticket marker files, so no live or uncertain guard is ever
  removed from a past read;
- the whole operation shares one deadline, including the in-process thread
  queue; an expired waiter never runs later and never blocks the next waiter;
- legacy 0.2.10 directory locks with claim files are recognised: live or
  unknown owner/claim waits, proven-dead owner is broken under the guard, an
  empty directory with only valid dead claims is a crashed legacy acquisition,
  anything uncertain waits for the bounded timeout and raises
  DataLockBusyError.
"""

from __future__ import annotations

import hashlib
import json
import os
import random
import re
import socket
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

LOCK_NAME = ".code-mentor.lock"
LOCK_DIR_NAME = LOCK_NAME  # backwards-compatible alias used by tests/diagnostics
OWNER_FILE = "owner.json"
TMP_PREFIX = ".code-mentor.lock.tmp."
GUARD_NAME = ".code-mentor.lock.guard"
GUARD_TMP_PREFIX = ".code-mentor.lock.guard.tmp."
RECOVERY_PREFIX = ".code-mentor.recovery."
RECOVERY_TMP_PREFIX = ".code-mentor.recovery.tmp."
CLAIM_PREFIX = ".code-mentor.claim."
DEFAULT_TIMEOUT_MS = 8000
RETRY_SECONDS = 0.04

_thread_lock = threading.Lock()

JOURNAL_FILE_NAME = "data-journal.json"
CORRUPT_JOURNAL_MARKER = "data-journal.corrupt.json"


def _valid_report_relative(value) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    normalized = value.replace("\\", "/")
    return normalized.startswith("audits/") and normalized.endswith(".md") and "/" not in normalized[len("audits/"):]


def _valid_copy_relative(value, directory: str) -> bool:
    if not isinstance(value, str) or not value.strip() or value != value.strip():
        return False
    if any(ord(ch) < 32 for ch in value):
        return False
    normalized = value.replace("\\", "/")
    if normalized.startswith("/") or re.match(r"^[A-Za-z]:", normalized):
        return False
    parts = normalized.split("/")
    if any(part in ("", ".", "..") for part in parts):
        return False
    prefix = f"audits/{directory}/"
    if not normalized.startswith(prefix):
        return False
    file_name = normalized[len(prefix):]
    if not file_name.endswith(".md") or len(file_name) <= 3:
        return False
    return not any(ch in '<>:"|?*' for ch in file_name)


def _valid_hash(value) -> bool:
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None


def _valid_record(record) -> bool:
    if record is None:
        return True
    if not isinstance(record, dict):
        return False
    for key in ("ts", "report_path", "report_id", "lineText", "createdAt"):
        value = record.get(key)
        if value is not None and not isinstance(value, str):
            return False
    report_path = record.get("report_path")
    if isinstance(report_path, str) and report_path != "" and not _valid_report_relative(report_path):
        return False
    line_index = record.get("lineIndex")
    if line_index is not None and (
        isinstance(line_index, bool) or not isinstance(line_index, (int, float))
        or not 0 <= line_index <= 9007199254740991 or line_index != int(line_index)
    ):
        return False
    return True


def _validate_journal(parsed):
    """Same operation grammar as lib/data-journal.js validateJournal."""
    if not isinstance(parsed, dict):
        return False, "journal-shape"
    if isinstance(parsed.get("version"), bool) or parsed.get("version") != 1:
        return False, "journal-version"
    operations = parsed.get("operations")
    if not isinstance(operations, list):
        return False, "operations-type"
    seen_ids = set()
    targets = set()
    for operation in operations:
        if not isinstance(operation, dict):
            return False, "operation-shape"
        op_id = operation.get("id")
        if (
            not isinstance(op_id, str)
            or not op_id.strip()
            or len(op_id) > 200
            or op_id in seen_ids
            or any(ord(ch) < 32 for ch in op_id)
        ):
            return False, "operation-id"
        seen_ids.add(op_id)
        if operation.get("type") not in ("create", "delete"):
            return False, "operation-type"
        if not _valid_report_relative(operation.get("reportPath")):
            return False, "operation-report-path"
        schema = operation.get("schema")
        if "schema" in operation and (isinstance(schema, bool) or schema != 2):
            return False, "operation-schema"
        if "coverage" in operation and not isinstance(operation["coverage"], bool):
            return False, "operation-coverage"
        strict = schema == 2
        if strict:
            try:
                value = operation.get("createdAt")
                if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{3})?Z", value):
                    return False, "operation-time"
                datetime.fromisoformat(value)
            except (TypeError, ValueError):
                return False, "operation-time"
        target = operation["reportPath"]
        if (not re.fullmatch(r"[A-Za-z0-9_-]+", op_id) or target.lower() in targets
                or not re.fullmatch(r'audits/[^._/\\<>:"|?*\x00-\x1f][^/\\<>:"|?*\x00-\x1f]*\.[mM][dD]', target)
                or target.lower() == "audits/readme.md"):
            return False, "operation-binding"
        targets.add(target.lower())
        row = operation.get("record")
        if "record" not in operation or not _valid_record(row):
            return False, "operation-record"
        if operation.get("type") == "create":
            if not _valid_copy_relative(operation.get("stagingPath"), ".staging"):
                return False, "operation-staging-path"
            report_id = operation.get("reportId")
            if report_id is not None and (not isinstance(report_id, str) or len(report_id) > 200):
                return False, "operation-report-id"
            if (not isinstance(report_id, str) or not report_id.strip()):
                return False, "operation-report-id"
            content_hash = operation.get("contentHash")
            if content_hash is not None and not _valid_hash(content_hash):
                return False, "operation-content-hash"
            if (not row or not (row.get("ts") or "").strip() or row.get("report_path") != target
                    or ((strict or "report_id" in row) and row.get("report_id") != report_id)
                    or operation.get("stagingPath") != f"audits/.staging/{op_id}.md"):
                return False, "operation-record"
            if not _valid_hash(content_hash):
                return False, "operation-content-hash"
            if not _valid_record(operation.get("record")):
                return False, "operation-record"
        else:
            if not _valid_copy_relative(operation.get("trashPath"), ".trash"):
                return False, "operation-trash-path"
            for key in ("documentReportId", "reportId"):
                value = operation.get(key)
                if key in operation and (not isinstance(value, str) or len(value) > 200):
                    return False, "operation-report-id"
            document_id = operation.get("documentReportId")
            if operation.get("trashPath") != f"audits/.trash/{op_id}-{target[7:]}":
                return False, "operation-trash-path"
            if row is not None:
                if not (row.get("lineText") or "").strip():
                    return False, "operation-record"
                if strict:
                    try:
                        stored = json.loads(row["lineText"], parse_constant=_reject_constant)
                    except ValueError:
                        return False, "operation-record-link"
                    if (row.get("report_path") != target or row.get("report_id") != document_id
                            or row.get("lineIndex") is None or not isinstance(stored, dict)
                            or not (row.get("ts") or "").strip() or stored.get("ts") != row.get("ts")
                            or stored.get("report_id") and stored["report_id"] != document_id
                            or stored.get("report_path") and stored["report_path"] != target):
                        return False, "operation-record-link"
            if strict and (not isinstance(document_id, str) or not document_id.strip()):
                return False, "operation-report-id"
            for key in ("documentHash", "contentHash"):
                value = operation.get(key)
                if key in operation and not _valid_hash(value):
                    return False, "operation-content-hash"
            if strict and not _valid_hash(operation.get("documentHash")):
                return False, "operation-content-hash"
            if not _valid_record(operation.get("record")):
                return False, "operation-record"
    return True, ""


def _ensure_corrupt_marker(progress_dir: Path, reason: str, raw: bytes) -> None:
    """Create the durable marker once; the primary journal is never modified."""
    marker = progress_dir / CORRUPT_JOURNAL_MARKER
    try:
        if marker.exists():
            return
        info = {
            "version": 1,
            "journalPath": f"progress/{JOURNAL_FILE_NAME}",
            "reason": reason,
            "journalSha256": hashlib.sha256(raw).hexdigest(),
            "journalSize": len(raw),
            "detectedAt": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        }
        progress_dir.mkdir(parents=True, exist_ok=True)
        with open(marker, "x", encoding="utf-8") as handle:
            handle.write(json.dumps(info, ensure_ascii=False, indent=2) + "\n")
    except FileExistsError:
        return
    except OSError as exc:
        raise OSError("Не удалось записать маркер повреждения журнала. Запись запрещена.") from exc


def _reject_constant(value):
    raise ValueError(value)


def journal_refusal(progress_dir) -> str:
    """Refuse writes while the shared recovery journal is corrupt, invalid or pending.

    The durable marker stays even if the journal file is renamed or replaced;
    only an operator who has verified the copy can remove it.
    """
    progress = Path(progress_dir)
    marker = progress / CORRUPT_JOURNAL_MARKER
    if marker.exists():
        return "data-journal.json помечен как повреждённый; запись не добавлена, файлы не изменены"
    path = progress / JOURNAL_FILE_NAME
    if not path.exists():
        return ""
    try:
        raw = path.read_bytes()
    except (OSError, UnicodeDecodeError) as exc:
        return f"не удалось прочитать data-journal.json: {exc}"
    try:
        parsed = json.loads(raw.decode("utf-8"), parse_constant=_reject_constant)
    except ValueError:
        _ensure_corrupt_marker(progress, "json-parse", raw)
        return "data-journal.json повреждён; запись не добавлена, файлы не изменены"
    ok, reason = _validate_journal(parsed)
    if not ok:
        _ensure_corrupt_marker(progress, reason, raw)
        return "data-journal.json имеет неожиданный формат; запись не добавлена, файлы не изменены"
    operations = parsed["operations"]
    if operations:
        return (
            f"в data-journal.json есть незавершённая операция ({len(operations)}); "
            "сначала заверши восстановление через историю Code Mentor; запись не добавлена"
        )
    return ""


def _safe_host(host: str) -> str:
    return "".join(ch if (ch.isalnum() or ch in "._-") else "_" for ch in str(host))


def _same_host(a: str, b: str) -> bool:
    return str(a or "").lower() == str(b or "").lower()


def _pid_alive(pid) -> bool:
    if isinstance(pid, bool) or not isinstance(pid, int) or pid <= 0:
        return False
    if os.name == "nt":
        import ctypes
        from ctypes import wintypes

        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        STILL_ACTIVE = 259
        kernel32.OpenProcess.restype = wintypes.HANDLE
        kernel32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
        handle = kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return ctypes.get_last_error() == 5
        try:
            code = wintypes.DWORD()
            kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
            if kernel32.GetExitCodeProcess(handle, ctypes.byref(code)):
                return code.value == STILL_ACTIVE
            return True
        finally:
            kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def _owner_state(owner, host: str) -> str:
    if not isinstance(owner, dict):
        return "unknown"
    pid = owner.get("pid")
    token = owner.get("token")
    owner_host = owner.get("host")
    if isinstance(pid, bool) or not isinstance(pid, int) or pid <= 0:
        return "unknown"
    if not isinstance(token, str) or not token:
        return "unknown"
    if not isinstance(owner_host, str) or not owner_host:
        return "unknown"
    if not _same_host(owner_host, host):
        return "unknown"
    return "alive" if _pid_alive(pid) else "dead"


def _read_json_record(path: Path):
    try:
        with open(path, "r", encoding="utf-8") as handle:
            raw = handle.read()
    except FileNotFoundError:
        return "missing", None
    except OSError:
        return "unreadable", None
    try:
        value = json.loads(raw)
    except Exception:
        return "invalid", None
    if isinstance(value, dict):
        return "ok", value
    return "invalid", None


def _safe_unlink(path: Path) -> None:
    try:
        os.unlink(path)
    except OSError:
        pass


def _path_kind(path: Path):
    try:
        info = os.stat(path)
    except FileNotFoundError:
        return None
    except OSError:
        return "file"
    import stat as stat_module
    return "dir" if stat_module.S_ISDIR(info.st_mode) else "file"


def _remove_dir_quietly(path: Path) -> None:
    _safe_unlink(path / OWNER_FILE)
    try:
        os.rmdir(path)
    except OSError:
        pass


def _write_temp_owner_file(progress_dir: Path, prefix: str, owner: dict) -> Path:
    temporary = progress_dir / (
        f"{prefix}{_safe_host(owner['host'])}.{owner['pid']}.{owner['token']}.json"
    )
    with open(temporary, "x", encoding="utf-8") as handle:
        json.dump(owner, handle)
    return temporary


def _write_temp_lock_dir(progress_dir: Path, owner: dict) -> Path:
    temporary = progress_dir / (
        f"{TMP_PREFIX}{_safe_host(owner['host'])}.{owner['pid']}.{owner['token']}"
    )
    os.mkdir(temporary)
    with open(temporary / OWNER_FILE, "w", encoding="utf-8") as handle:
        json.dump(owner, handle)
    return temporary


def _publish_with_link(temporary: Path, target: Path, content: str) -> bool:
    try:
        os.link(temporary, target)
        return True
    except FileExistsError:
        return False
    except OSError as exc:
        if getattr(exc, "errno", None) not in (1, 13, 17, 18, 22, 38, 40, 95):
            if getattr(exc, "winerror", None) not in (1, 5, 17, 50, 87):
                raise
        try:
            with open(target, "x", encoding="utf-8") as handle:
                handle.write(content)
            return True
        except FileExistsError:
            return False


def _read_claims(progress_dir: Path, host: str):
    live = []
    dead = []
    unknown = []
    try:
        names = os.listdir(progress_dir)
    except FileNotFoundError:
        return live, dead, unknown
    except OSError:
        return live, dead, [(None, progress_dir)]
    for name in names:
        if not name.startswith(CLAIM_PREFIX) or not name.endswith(".json"):
            continue
        path = progress_dir / name
        kind, claim = _read_json_record(path)
        if kind == "missing":
            continue
        if kind != "ok":
            unknown.append((None, path))
            continue
        state = _owner_state(claim, host)
        if state == "alive":
            live.append((claim, path))
        elif state == "dead":
            dead.append((claim, path))
        else:
            unknown.append((claim, path))
    return live, dead, unknown


class DataLockBusyError(RuntimeError):
    code = "data-lock-busy"

    def __init__(self, owner=None, timeout_ms=DEFAULT_TIMEOUT_MS, reason=None):
        super().__init__("data-lock-busy")
        self.owner = owner
        self.timeout_ms = timeout_ms
        self.reason = reason


def _sleep_until_deadline(attempt: int, deadline: float) -> None:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        return
    time.sleep(min(RETRY_SECONDS * min(attempt, 4), 0.2, remaining))


def _recovery_marker_name(owner: dict) -> str:
    return (
        f"{RECOVERY_PREFIX}{_safe_host(owner['host'])}."
        f"{owner['pid']}.{owner['token']}.json"
    )


def _publish_recovery_marker(progress_dir: Path, marker: Path, data: dict) -> None:
    temporary = progress_dir / (
        f"{RECOVERY_TMP_PREFIX}{os.getpid()}.{random.getrandbits(48):012x}.tmp"
    )
    content = json.dumps(data)
    try:
        with open(temporary, "x", encoding="utf-8") as handle:
            handle.write(content)
        if not _publish_with_link(temporary, marker, content):
            raise DataLockBusyError(owner=None, timeout_ms=0, reason="recovery-marker-collision")
    finally:
        _safe_unlink(temporary)


def _replace_recovery_marker(progress_dir: Path, marker: Path, data: dict) -> None:
    temporary = progress_dir / (
        f"{RECOVERY_TMP_PREFIX}{os.getpid()}.{random.getrandbits(48):012x}.tmp"
    )
    try:
        with open(temporary, "x", encoding="utf-8") as handle:
            json.dump(data, handle)
        os.replace(temporary, marker)
    except Exception:
        _safe_unlink(temporary)
        raise


def _list_recovery_markers(progress_dir: Path, host: str):
    try:
        names = os.listdir(progress_dir)
    except FileNotFoundError:
        return []
    except OSError:
        return [{"name": None, "path": progress_dir, "state": "uncertain", "data": None}]
    items = []
    for name in names:
        if not name.startswith(RECOVERY_PREFIX) or not name.endswith(".json"):
            continue
        if name.startswith(RECOVERY_TMP_PREFIX):
            continue
        path = progress_dir / name
        kind, value = _read_json_record(path)
        if kind == "missing":
            continue
        if kind != "ok":
            items.append({"name": name, "path": path, "state": "uncertain", "data": None})
            continue
        state = _owner_state(value, host)
        if state == "dead":
            items.append({"name": name, "path": path, "state": "dead", "data": value})
        elif state == "unknown":
            items.append({"name": name, "path": path, "state": "uncertain", "data": value})
        elif (
            not isinstance(value.get("choosing"), bool)
            or isinstance(value.get("ticket"), bool)
            or not isinstance(value.get("ticket"), int)
            or value.get("ticket") < 0
        ):
            items.append({"name": name, "path": path, "state": "uncertain", "data": value})
        else:
            items.append({"name": name, "path": path, "state": "alive", "data": value})
    return items


def _cleanup_dead_markers(items) -> None:
    for item in items:
        if item.get("state") == "dead" and item.get("path"):
            _safe_unlink(item["path"])


@contextmanager
def _bakery_guard(progress_dir: Path, host: str, owner: dict, deadline: float):
    marker_owner = {
        "pid": owner["pid"],
        "host": owner["host"],
        "token": f"{owner['token']}.{random.getrandbits(48):012x}",
        "createdAt": owner.get("createdAt"),
    }
    marker_name = _recovery_marker_name(marker_owner)
    marker_path = progress_dir / marker_name
    published = False
    try:
        _publish_recovery_marker(
            progress_dir,
            marker_path,
            {**marker_owner, "choosing": True, "ticket": 0},
        )
        published = True
        snapshot = _list_recovery_markers(progress_dir, host)
        _cleanup_dead_markers(snapshot)
        max_ticket = 0
        for item in snapshot:
            if item["state"] == "alive" and item["data"] is not None:
                ticket_value = item["data"].get("ticket")
                if isinstance(ticket_value, int) and not isinstance(ticket_value, bool):
                    max_ticket = max(max_ticket, ticket_value)
        ticket = max_ticket + 1
        _replace_recovery_marker(
            progress_dir,
            marker_path,
            {**marker_owner, "choosing": False, "ticket": ticket},
        )
        attempt = 0
        while True:
            if time.monotonic() >= deadline:
                raise DataLockBusyError(owner=None, timeout_ms=0, reason="recovery-guard-busy")
            markers = _list_recovery_markers(progress_dir, host)
            _cleanup_dead_markers(markers)
            if any(item["state"] == "uncertain" for item in markers):
                attempt += 1
                _sleep_until_deadline(attempt, deadline)
                continue
            blocked = False
            for item in markers:
                if item["state"] != "alive" or item["name"] == marker_name:
                    continue
                data = item["data"]
                if data.get("choosing"):
                    blocked = True
                    break
                other_ticket = data.get("ticket")
                if other_ticket < ticket or (other_ticket == ticket and item["name"] < marker_name):
                    blocked = True
                    break
            if not blocked:
                break
            attempt += 1
            _sleep_until_deadline(attempt, deadline)
        yield
    finally:
        if published:
            _safe_unlink(marker_path)


def _remove_dead_guard(progress_dir: Path, host: str, owner: dict, deadline: float) -> bool:
    guard = progress_dir / GUARD_NAME
    removed = False
    with _bakery_guard(progress_dir, host, owner, deadline):
        kind, value = _read_json_record(guard)
        if kind == "missing":
            removed = True
        elif kind == "ok" and _owner_state(value, host) == "dead":
            try:
                os.unlink(guard)
                removed = True
            except FileNotFoundError:
                removed = True
            except OSError:
                removed = False
    return removed


@contextmanager
def _recovery_guard(progress_dir: Path, host: str, owner: dict, deadline: float):
    guard = progress_dir / GUARD_NAME
    temporary = None
    acquired = False
    attempt = 0
    try:
        while not acquired:
            if time.monotonic() >= deadline:
                raise DataLockBusyError(owner=None, timeout_ms=0, reason="recovery-guard-busy")
            if temporary is None:
                temporary = _write_temp_owner_file(progress_dir, GUARD_TMP_PREFIX, owner)
            if _publish_with_link(temporary, guard, json.dumps(owner)):
                acquired = True
                break
            kind, value = _read_json_record(guard)
            if kind == "missing":
                continue
            if kind == "ok" and _owner_state(value, host) == "dead":
                if _remove_dead_guard(progress_dir, host, owner, deadline):
                    continue
            attempt += 1
            _sleep_until_deadline(attempt, deadline)
        if temporary is not None:
            _safe_unlink(temporary)
            temporary = None
        yield
    finally:
        if temporary is not None:
            _safe_unlink(temporary)
        if acquired:
            kind, value = _read_json_record(guard)
            if kind == "ok" and value.get("token") == owner.get("token"):
                _safe_unlink(guard)


def _break_stale_lock_dir(progress_dir: Path, lock_dir: Path, expected, host: str, guard_owner: dict, deadline: float) -> bool:
    with _recovery_guard(progress_dir, host, guard_owner, deadline):
        if _path_kind(lock_dir) != "dir":
            return False
        owner_kind, current = _read_json_record(lock_dir / OWNER_FILE)
        if expected:
            if (
                owner_kind != "ok"
                or not current
                or not current.get("token")
                or current.get("token") != expected.get("token")
                or _owner_state(current, host) != "dead"
            ):
                return False
        else:
            if owner_kind != "missing":
                return False
            live, dead, unknown = _read_claims(progress_dir, host)
            if live or unknown or not dead:
                return False
        trash = lock_dir.with_name(
            f"{lock_dir.name}.stale.{os.getpid()}.{random.getrandbits(32):08x}"
        )
        try:
            os.rename(lock_dir, trash)
        except OSError:
            return False
        moved_kind, moved_owner = _read_json_record(trash / OWNER_FILE)
        if expected:
            if (
                moved_kind != "ok"
                or not moved_owner
                or not moved_owner.get("token")
                or moved_owner.get("token") != expected.get("token")
            ):
                try:
                    os.rename(trash, lock_dir)
                except OSError:
                    pass
                return False
        else:
            if moved_kind != "missing":
                try:
                    os.rename(trash, lock_dir)
                except OSError:
                    pass
                return False
            live, _dead, unknown = _read_claims(progress_dir, host)
            if live or unknown:
                try:
                    os.rename(trash, lock_dir)
                except OSError:
                    pass
                return False
            _live_after, dead_after, _unknown_after = _read_claims(progress_dir, host)
            for _claim, claim_path in dead_after:
                kind, value = _read_json_record(claim_path)
                if kind == "ok" and _owner_state(value, host) == "dead":
                    _safe_unlink(claim_path)
        _remove_dir_quietly(trash)
        return True


def _inspect_lock_dir(progress_dir: Path, lock_dir: Path, host: str):
    kind, owner = _read_json_record(lock_dir / OWNER_FILE)
    if kind == "ok":
        state = _owner_state(owner, host)
        if state == "alive":
            return "alive", owner
        if state == "dead":
            return "dead-owner", owner
        return "uncertain", None
    if kind != "missing":
        return "uncertain", None
    live, dead, unknown = _read_claims(progress_dir, host)
    if live:
        return "alive", live[0][0]
    if unknown:
        return "uncertain", None
    if dead:
        return "dead-claims", None
    return "uncertain", None


@contextmanager
def data_lock(progress_dir, timeout_ms=None, thread_lock: bool = True):
    """Hold the shared data lock for `progress_dir` (the workspace progress folder)."""
    progress_dir = Path(progress_dir)
    progress_dir.mkdir(parents=True, exist_ok=True)
    lock_path = progress_dir / LOCK_NAME
    host = socket.gethostname()
    token = f"{os.getpid()}-{int(time.time() * 1000):x}-{random.getrandbits(48):012x}"
    owner = {
        "pid": os.getpid(),
        "host": host,
        "token": token,
        "createdAt": time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()) + "Z",
    }

    if timeout_ms is None:
        env_value = os.environ.get("CODE_MENTOR_LOCK_TIMEOUT_MS")
        try:
            timeout_ms = int(env_value) if env_value else DEFAULT_TIMEOUT_MS
        except ValueError:
            timeout_ms = DEFAULT_TIMEOUT_MS
    try:
        timeout_ms = int(timeout_ms)
    except (TypeError, ValueError):
        timeout_ms = DEFAULT_TIMEOUT_MS
    if timeout_ms <= 0:
        timeout_ms = DEFAULT_TIMEOUT_MS
    deadline = time.monotonic() + timeout_ms / 1000.0

    if thread_lock:
        left = deadline - time.monotonic()
        if left <= 0:
            raise DataLockBusyError(owner=None, timeout_ms=timeout_ms, reason="queue-busy")
        if not _thread_lock.acquire(timeout=max(0.0, left)):
            raise DataLockBusyError(owner=None, timeout_ms=timeout_ms, reason="queue-busy")

    temporary = None
    handle = None
    try:
        temporary = _write_temp_lock_dir(progress_dir, owner)
        attempt = 0
        last_reason = ""
        last_owner = None
        while True:
            if time.monotonic() >= deadline:
                raise DataLockBusyError(owner=last_owner, timeout_ms=timeout_ms, reason=last_reason or "busy")
            kind = _path_kind(lock_path)
            if kind is None:
                try:
                    os.rename(temporary, lock_path)
                    handle = {
                        "owner": owner,
                        "lock_dir": lock_path,
                        "lock_path": lock_path,
                        "token": token,
                        "recovery": None,
                    }
                    break
                except FileExistsError:
                    last_reason = "publish-race"
                except OSError as exc:
                    if getattr(exc, "errno", None) in (13, 17, 39, 183) or getattr(exc, "winerror", None) in (5, 17, 183):
                        last_reason = "publish-race"
                    else:
                        raise
            elif kind == "file":
                last_reason = "foreign-lock-file"
            else:
                state, legacy_owner = _inspect_lock_dir(progress_dir, lock_path, host)
                last_owner = legacy_owner
                if state == "dead-owner":
                    if _break_stale_lock_dir(progress_dir, lock_path, legacy_owner, host, owner, deadline):
                        continue
                elif state == "dead-claims":
                    if _break_stale_lock_dir(progress_dir, lock_path, None, host, owner, deadline):
                        continue
                elif state == "alive":
                    last_reason = "locked"
                else:
                    last_reason = "lock-owner-unreadable"
            attempt += 1
            _sleep_until_deadline(attempt, deadline)

        yield handle
    finally:
        if temporary is not None:
            _remove_dir_quietly(temporary)
        if handle is not None:
            if _path_kind(lock_path) == "dir":
                kind, current = _read_json_record(lock_path / OWNER_FILE)
                if kind == "ok" and current and current.get("token") == token:
                    trash = lock_path.with_name(
                        f"{lock_path.name}.release.{os.getpid()}.{random.getrandbits(32):08x}"
                    )
                    try:
                        os.rename(lock_path, trash)
                        _remove_dir_quietly(trash)
                    except OSError:
                        pass
        if thread_lock:
            _thread_lock.release()
