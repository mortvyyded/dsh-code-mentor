"""Shared report <-> score-record link rules for Python tools (CLI and HTML).

This mirrors lib/history.js resolveReportLinks so the CLI and the HTML dashboard
apply the same priority: explicit path/id consistency, then one unambiguous
bounded notes mention, then a unique project+local-date fallback. When in doubt
a link is omitted; a conflicting explicit claim is never ignored.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

REPORT_PATH_RE = re.compile(r"^audits/([^/]+\.md)$", re.IGNORECASE)
INVALID_FILE_CHARS = re.compile(r'[<>:"|?*\x00-\x1f]')
REPORT_ID_RE = re.compile(r"^<!--\s*code-mentor-audit:\s*(\{[\s\S]*?\})\s*-->\s*$", re.MULTILINE)
LESSON_KINDS = {"lesson", "quiz", "training"}
FALLBACK_KIND = "audit"
PLAIN_NOTES_RE = re.compile(
    r"(?<![\w.\-\\/])audits[\\/][^\r\n`'\"<>|;,*?]+?\.md(?![\w\-\\/]|\.[\w])",
    re.IGNORECASE | re.UNICODE,
)
BEFORE_BOUNDARY = re.compile(r"[\w.\-/\\]", re.UNICODE)
AFTER_BOUNDARY = re.compile(r"[\w\-/\\]", re.UNICODE)


def normalize_report_path(value) -> str | None:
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
    match = REPORT_ID_RE.search(str(text or ""))
    if not match:
        return ""
    try:
        parsed = json.loads(match.group(1))
        value = parsed.get("reportId", "") if isinstance(parsed, dict) else ""
        return value.strip() if isinstance(value, str) else ""
    except (ValueError, AttributeError, TypeError):
        return ""


def clean_ref(value: str) -> str:
    return str(value or "").strip().strip("`'\".,;:()[]{}")


def report_paths_in_notes(notes, known_paths=()) -> set[str]:
    text = notes if isinstance(notes, str) else ""
    if not text:
        return set()
    found: set[str] = set()
    for match in re.finditer(r"`([^`]+)`", text):
        candidate = match.group(1).strip()
        if not candidate.lower().endswith(".md"):
            continue
        normalized = normalize_report_path(clean_ref(candidate))
        if normalized:
            found.add(normalized)
    for match in PLAIN_NOTES_RE.finditer(text):
        normalized = normalize_report_path(match.group(0))
        if normalized:
            found.add(normalized)
    for known in known_paths or ():
        if contains_bounded_path(text, known):
            found.add(known)
    return found


def contains_bounded_path(text: str, report_path: str) -> bool:
    if not text or not report_path:
        return False
    haystack = text.replace("\\", "/").lower()
    needle = report_path.lower()
    start = 0
    while True:
        index = haystack.find(needle, start)
        if index < 0:
            return False
        before = haystack[index - 1] if index > 0 else ""
        after = haystack[index + len(needle)] if index + len(needle) < len(haystack) else ""
        after_next = haystack[index + len(needle) + 1] if index + len(needle) + 1 < len(haystack) else ""
        before_ok = not before or not BEFORE_BOUNDARY.match(before)
        after_ok = not after or (
            not AFTER_BOUNDARY.match(after)
            and not (after == "." and len(after_next) == 1 and re.match(r"\w", after_next, re.UNICODE))
        )
        if before_ok and after_ok:
            return True
        start = index + 1


def report_file_info(file_name: str) -> dict:
    base = re.sub(r"\.md$", "", str(file_name or ""), flags=re.IGNORECASE)
    match = re.match(r"^(\d{4}-\d{2}-\d{2})-(.+)$", base)
    project = match.group(2) if match else base
    project = re.sub(r"(?:-audit(?:-\d+)?|-аудит(?:-\d+)?)$", "", project, flags=re.IGNORECASE).strip()
    return {"date": match.group(1) if match else "", "projectGuess": project}


def calendar_date(value) -> str:
    text = str(value or "").strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", text):
        return text
    from datetime import datetime
    if not text:
        return ""
    try:
        candidate = text[:-1] + "+00:00" if text.endswith(("Z", "z")) else text
        parsed = datetime.fromisoformat(candidate)
        if parsed.tzinfo is None:
            parsed = parsed.astimezone()
        return parsed.astimezone().date().isoformat()
    except ValueError:
        return ""


def as_text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def read_descriptors(base_dir) -> list[dict]:
    if base_dir is None:
        return []
    audits = Path(base_dir) / "audits"
    try:
        entries = sorted(audits.iterdir(), key=lambda p: p.name)
    except OSError:
        return []
    descriptors = []
    for entry in entries:
        if not entry.is_file():
            continue
        path = normalize_report_path(f"audits/{entry.name}")
        if not path:
            continue
        try:
            text = entry.read_text(encoding="utf-8")
        except OSError:
            text = ""
        descriptors.append({
            "reportPath": path,
            "reportId": report_id_from_text(text),
            "info": report_file_info(entry.name),
        })
    return descriptors


def resolve_report_links(descriptors: list[dict], entries: list[dict]) -> dict:
    report_paths = [d["reportPath"] for d in descriptors]
    by_path = {d["reportPath"]: d for d in descriptors}
    by_id: dict[str, list[dict]] = {}
    for descriptor in descriptors:
        if descriptor.get("reportId"):
            by_id.setdefault(descriptor["reportId"], []).append(descriptor)
    links = {
        path: {"status": "none", "via": None, "entry": None, "lineIndex": None}
        for path in report_paths
    }

    def set_status(path, status, reason=""):
        if path not in links or links[path]["status"] == "linked":
            return
        item = {"status": status, "via": None, "entry": None, "lineIndex": None}
        if reason:
            item["reason"] = reason
        links[path] = item

    candidates = []
    for entry in entries:
        value = entry.get("value") if isinstance(entry.get("value"), dict) else {}
        line_index = entry.get("lineIndex")
        fields = []
        path_invalid = False
        for key in ("report_path", "reportPath"):
            if key in value:
                raw = value.get(key)
                if raw is None:
                    continue
                if not isinstance(raw, str):
                    path_invalid = True
                    fields.append({"key": key, "text": "", "normalized": None, "invalid": True})
                    continue
                text = raw.strip()
                if not text:
                    continue
                normalized = normalize_report_path(text)
                if not normalized:
                    path_invalid = True
                fields.append({"key": key, "text": text, "normalized": normalized})
        ids = []
        id_invalid = False
        for key in ("report_id", "reportId"):
            if key not in value:
                continue
            raw = value.get(key)
            if raw is None:
                continue
            if not isinstance(raw, str):
                id_invalid = True
                continue
            text = raw.strip()
            if text:
                ids.append(text)
        distinct_ids = list(dict.fromkeys(ids))
        distinct_paths = list(dict.fromkeys(f["normalized"] for f in fields if f["normalized"]))
        path_conflict = path_invalid or len(distinct_paths) > 1
        id_conflict = id_invalid or len(distinct_ids) > 1
        has_explicit_path = bool(fields)
        has_explicit_id = bool(ids) or id_invalid
        notes = value.get("notes") if isinstance(value.get("notes"), str) else ""
        mentions = report_paths_in_notes(notes, report_paths)
        candidates.append({
            "value": value,
            "lineIndex": line_index,
            "kind": str(value.get("kind") or "").strip().lower(),
            "pathFields": fields,
            "hasDirect": has_explicit_path or has_explicit_id,
            "hasExplicitPath": has_explicit_path,
            "distinctPaths": distinct_paths,
            "distinctIds": distinct_ids,
            "pathConflict": path_conflict,
            "idConflict": id_conflict,
            "mentions": mentions,
        })

    excluded: set = set()
    direct_claims: dict[str, list] = {}
    notes_claims: dict[str, list] = {}
    conflict_paths: set = set()

    def mark_conflict(candidate):
        for field in candidate["pathFields"]:
            if field["normalized"] and field["normalized"] in by_path:
                conflict_paths.add(field["normalized"])
        for doc_id in candidate["distinctIds"]:
            for descriptor in by_id.get(doc_id, []):
                conflict_paths.add(descriptor["reportPath"])

    for candidate in candidates:
        if candidate["kind"] in LESSON_KINDS:
            excluded.add(candidate["lineIndex"])
            continue
        if candidate["hasDirect"]:
            excluded.add(candidate["lineIndex"])
            if candidate["pathConflict"] or candidate["idConflict"]:
                mark_conflict(candidate)
                continue
            explicit = candidate["distinctPaths"][0] if candidate["distinctPaths"] else None
            explicit_known = explicit if explicit and explicit in by_path else None
            direct_path = None
            if len(candidate["distinctIds"]) == 1:
                id_descriptors = by_id.get(candidate["distinctIds"][0], [])
                if not id_descriptors:
                    if explicit_known:
                        conflict_paths.add(explicit_known)
                    for field in candidate["pathFields"]:
                        if field["normalized"] and field["normalized"] in by_path:
                            conflict_paths.add(field["normalized"])
                elif len(id_descriptors) > 1:
                    for descriptor in id_descriptors:
                        conflict_paths.add(descriptor["reportPath"])
                    if explicit_known:
                        conflict_paths.add(explicit_known)
                else:
                    id_path = id_descriptors[0]["reportPath"]
                    if candidate["hasExplicitPath"]:
                        if not explicit_known or explicit_known != id_path:
                            conflict_paths.add(id_path)
                            if explicit_known:
                                conflict_paths.add(explicit_known)
                            for field in candidate["pathFields"]:
                                if field["normalized"] and field["normalized"] in by_path:
                                    conflict_paths.add(field["normalized"])
                        else:
                            direct_path = id_path
                    else:
                        direct_path = id_path
            elif candidate["hasExplicitPath"]:
                direct_path = explicit_known
            if direct_path:
                direct_claims.setdefault(direct_path, []).append(candidate)
            continue
        if candidate["mentions"]:
            excluded.add(candidate["lineIndex"])
            known = [p for p in candidate["mentions"] if p in by_path]
            if len(candidate["mentions"]) == 1 and len(known) == 1:
                notes_claims.setdefault(known[0], []).append(candidate)
            else:
                for path in known:
                    set_status(path, "ambiguous", "notes-multiple")

    for path in conflict_paths:
        set_status(path, "conflict", "explicit-conflict")

    claimed: set = set()
    for path in report_paths:
        direct = direct_claims.get(path, [])
        notes = notes_claims.get(path, [])
        if not direct and not notes:
            continue
        if links[path]["status"] != "none":
            for item in direct + notes:
                excluded.add(item["lineIndex"])
            continue
        all_claims = direct + notes
        if len(all_claims) == 1 and all_claims[0]["lineIndex"] not in claimed:
            entry = all_claims[0]
            claimed.add(entry["lineIndex"])
            links[path] = {
                "status": "linked",
                "via": "explicit" if direct or entry["distinctIds"] else "notes",
                "entry": entry,
                "lineIndex": entry["lineIndex"],
            }
        else:
            for item in all_claims:
                excluded.add(item["lineIndex"])
            links[path] = {"status": "ambiguous", "via": None, "entry": None, "lineIndex": None}

    open_reports = [d for d in descriptors if links[d["reportPath"]]["status"] == "none"]
    open_entries = [
        c for c in candidates
        if c["lineIndex"] not in excluded and c["lineIndex"] not in claimed
        and c["kind"] == FALLBACK_KIND and not c["hasDirect"] and not c["mentions"]
    ]
    groups: dict[str, dict] = {}
    for descriptor in open_reports:
        info = descriptor.get("info") or {}
        date = info.get("date") or ""
        project = str(info.get("projectGuess") or "").strip().lower()
        if date and project:
            groups.setdefault(f"{date}|{project}", {"reports": [], "entries": []})["reports"].append(descriptor)
    for candidate in open_entries:
        date = calendar_date(candidate["value"].get("ts"))
        project = str(candidate["value"].get("project") or "").strip().lower()
        if date and project:
            groups.setdefault(f"{date}|{project}", {"reports": [], "entries": []})["entries"].append(candidate)
    for group in groups.values():
        if not group["reports"] or not group["entries"]:
            continue
        if len(group["reports"]) == 1 and len(group["entries"]) == 1:
            descriptor = group["reports"][0]
            entry = group["entries"][0]
            claimed.add(entry["lineIndex"])
            links[descriptor["reportPath"]] = {
                "status": "linked",
                "via": "fallback",
                "entry": entry,
                "lineIndex": entry["lineIndex"],
            }
        else:
            for descriptor in group["reports"]:
                links[descriptor["reportPath"]] = {"status": "ambiguous", "via": None, "entry": None, "lineIndex": None}
    return links


def row_report_links(rows: list[dict], base_dir) -> dict[int, str]:
    """Map id(row) -> linked reportPath using the full shared rule set."""
    entries = []
    for index, value in enumerate(rows):
        if isinstance(value, dict):
            entries.append({"value": value, "lineIndex": index})
    links = resolve_report_links(read_descriptors(base_dir), entries)
    result: dict[int, str] = {}
    for path, link in links.items():
        if link["status"] == "linked" and link["entry"] is not None:
            row = link["entry"]["value"]
            result[id(row)] = path
    return result


def _row_report_path(row: dict):
    fields = []
    for key in ("report_path", "reportPath"):
        raw = row.get(key) if isinstance(row, dict) else None
        if isinstance(raw, str) and raw.strip():
            fields.append(raw.strip().replace("\\", "/").removeprefix("./"))
    if not fields:
        return None
    if len({field.lower() for field in fields}) == 1:
        return fields[0]
    return None


def row_link_states(rows: list[dict], base_dir) -> dict[int, dict]:
    """Per-row link state aligned with Node summary rowLinks (linked/conflict/ambiguous/none)."""
    entries = []
    for index, value in enumerate(rows):
        if isinstance(value, dict):
            entries.append({"value": value, "lineIndex": index})
    descriptors = read_descriptors(base_dir)
    links = resolve_report_links(descriptors, entries)
    disputed_ids = {
        doc["reportId"]: links[doc["reportPath"]] for doc in descriptors
        if doc.get("reportId") and links[doc["reportPath"]]["status"] in ("ambiguous", "conflict")
    }
    states: dict[int, dict] = {}
    for path, link in links.items():
        if link.get("status") == "linked" and isinstance(link.get("entry"), dict):
            states[link["entry"]["lineIndex"]] = {
                "reportPath": path,
                "linkStatus": "linked",
                "linkVia": link.get("via"),
            }
    for index, value in enumerate(rows):
        if not isinstance(value, dict) or index in states:
            continue
        explicit = _row_report_path(value)
        path_raw = []
        path_malformed = False
        for key in ("report_path", "reportPath"):
            if key not in value or value.get(key) is None:
                continue
            if not isinstance(value.get(key), str):
                path_malformed = True
                continue
            text_value = value.get(key).strip()
            if text_value:
                path_raw.append(text_value.replace("\\", "/").removeprefix("./"))
        path_conflict = path_malformed or len({item.lower() for item in path_raw}) > 1
        id_raw = []
        id_malformed = False
        for key in ("report_id", "reportId"):
            if key not in value or value.get(key) is None:
                continue
            if not isinstance(value.get(key), str):
                id_malformed = True
                continue
            text_value = value.get(key).strip()
            if text_value:
                id_raw.append(text_value)
        id_conflict = id_malformed or len(set(id_raw)) > 1
        has_fields = bool(path_raw) or path_malformed
        has_id = bool(id_raw) or id_malformed
        valid_flat = bool(explicit) and re.match(r"^audits/[^/\\]+\.md$", explicit, re.IGNORECASE) is not None
        explicit_link = links.get(normalize_report_path(explicit)) if valid_flat else None
        if not explicit_link or explicit_link.get("status") not in ("ambiguous", "conflict"):
            explicit_link = next((disputed_ids[key] for key in id_raw if key in disputed_ids), explicit_link)
        disputed_by_link = bool(explicit_link and explicit_link.get("status") in ("ambiguous", "conflict"))
        if path_conflict or id_conflict or (has_fields and not valid_flat) or disputed_by_link:
            status = explicit_link["status"] if disputed_by_link else "conflict"
            reason = (explicit_link.get("reason") if disputed_by_link else None) or "explicit-conflict"
            states[index] = {"reportPath": None, "linkStatus": status, "linkReason": reason}
        elif has_fields or has_id:
            states[index] = {"reportPath": None, "linkStatus": "none", "linkReason": "missing"}
        else:
            states[index] = {"reportPath": None, "linkStatus": "none", "linkReason": "no-explicit-link"}
    return states


def claim_conflict_records(records: list[dict], target: str, doc_id: str, base_dir=None, candidate=None) -> str:
    """Refuse adding a new record when the target document is already linked.

    Uses the complete history rule (explicit path/id/notes and the unique
    project+date fallback), not only direct fields of the new record.
    """
    if base_dir is not None:
        entries = [
            {"value": value, "lineIndex": index}
            for index, value in enumerate(records)
            if isinstance(value, dict)
        ]
        descriptors = read_descriptors(base_dir)
        links = resolve_report_links(descriptors, entries)
        target_path = normalize_report_path(target)
        link = links.get(target_path) if target_path else None
        if link and link["status"] == "linked":
            return "this report is already linked to an existing score record; update that record instead"
        if link and link["status"] in ("ambiguous", "conflict"):
            return "this report has a disputed or ambiguous score link; resolve it before adding a score"
        proposed = candidate or {"kind": "audit", "report_path": target_path, "report_id": doc_id}
        future = resolve_report_links(descriptors, entries + [{"value": proposed, "lineIndex": len(records)}])
        pair = future.get(target_path, {})
        if pair.get("status") != "linked" or pair.get("lineIndex") != len(records):
            return "проверьте дубликаты ID и пути в копии истории перед добавлением оценки"
    for record in records:
        if not isinstance(record, dict):
            continue
        if str(record.get("kind") or "").strip().lower() in LESSON_KINDS:
            continue
        fields = []
        for key in ("report_path", "reportPath"):
            if key in record and isinstance(record.get(key), str) and record.get(key).strip():
                fields.append(normalize_report_path(record.get(key)))
        direct_id = as_text(record.get("report_id") if record.get("report_id") is not None else record.get("reportId"))
        target_lower = target.lower()
        if fields:
            normalized = [f for f in fields if f]
            if any(f and f.lower() == target_lower for f in normalized):
                return "this report path is already linked to a score record"
            if len(fields) > 1 and len(normalized) == len(fields) and len({f.lower() for f in normalized}) > 1:
                return "this record has conflicting report paths"
        if doc_id and direct_id and direct_id == doc_id:
            if not fields:
                return "this report id is already linked to a score record"
            if not any(f and f.lower() == target_lower for f in fields):
                return "this report id is linked to another path"
        if not fields and not direct_id:
            notes = record.get("notes") if isinstance(record.get("notes"), str) else ""
            mentions = report_paths_in_notes(notes, [target])
            if mentions == {target}:
                return "this report path is already linked by the record notes"
            if target in mentions and len(mentions) > 1:
                return "the record notes mention several reports; link is ambiguous"
    return ""
