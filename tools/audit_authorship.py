"""Authorship and rating-source rules for Code Mentor 0.2.11 (Python mirror).

Pure functions: importing or calling this module never writes files. The same
rules live in dsh-code-mentor/lib/authorship.js; acceptance cases S01-S15 are
run through both implementations.
"""
from __future__ import annotations

import math
import re
from decimal import Decimal, ROUND_HALF_UP

EXECUTORS = ("deepseek", "codex", "claude", "gemini")
CHANNELS = ("plugin", "dsh_chat", "external", "unknown")
RATING_SOURCES = ("human", "external_ai", "user_entered", "self", "unknown")
ORDINARY_SOURCES = ("human", "external_ai", "user_entered")
EXECUTOR_SOURCES = ("runtime", "manual", "unknown")

EXECUTOR_LABELS = {
    "deepseek": "DeepSeek",
    "codex": "Codex",
    "claude": "Claude",
    "gemini": "Gemini",
    "other": "Другой исполнитель",
    "unknown": "Автор не указан",
}
CHANNEL_LABELS = {
    "plugin": "Плагин Code Mentor",
    "dsh_chat": "Чат DSH",
    "external": "Внешняя проверка",
    "unknown": "Не указано",
}
RATING_SOURCE_LABELS = {
    "human": "Оценка пользователя",
    "external_ai": "Оценка другого ИИ",
    "user_entered": "Введено пользователем · источник не уточнён",
    "self": "Самооценка исполнителя",
    "unknown": "Источник не указан",
}
RATING_SOURCE_SHORT_LABELS = {
    "human": "Оценка пользователя",
    "external_ai": "Оценка другого ИИ",
    "user_entered": "Источник не уточнён",
    "self": "Самооценка",
    "unknown": "Источник не указан",
}
NO_SCORE_LABEL = "Без оценки"

EXECUTOR_RE = re.compile(r"^[\w][\w._-]{0,39}$", re.UNICODE)
IDENTIFIER_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:+-]{0,95}$")
VERSION_RE = re.compile(r"^[0-9A-Za-z][0-9A-Za-z.+_-]{0,31}$")


def _text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


def score_value(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        number = float(value)
    elif isinstance(value, str):
        raw = value.strip()
        if not re.match(r"^(?:\d+(?:\.\d+)?|\.\d+)$", raw):
            return None
        number = float(raw)
    else:
        return None
    if not math.isfinite(number) or not 0 <= number <= 10:
        return None
    return int(number) if number.is_integer() else number


def normalize_executor(value) -> str:
    raw = _text(value)
    if not raw:
        return "unknown"
    lower = raw.lower()
    if lower in ("unknown", "не указан", "неизвестно", "не указано"):
        return "unknown"
    if lower in EXECUTORS or lower == "other":
        return lower
    return raw if EXECUTOR_RE.match(raw) else "unknown"


def normalize_executor_source(value, executor="unknown") -> str:
    raw = _text(value).lower()
    if raw in EXECUTOR_SOURCES:
        if raw != "unknown" and executor == "unknown":
            return "unknown"
        return raw
    if raw:
        return "unknown"
    return "unknown" if executor == "unknown" else "manual"


def normalize_channel(value) -> str:
    raw = _text(value).lower()
    return raw if raw in CHANNELS else "unknown"


def normalize_rating_source(value):
    raw = _text(value).lower()
    return raw if raw in RATING_SOURCES else None


def normalize_provider(value):
    raw = _text(value)
    return raw if raw and IDENTIFIER_RE.match(raw) else None


def normalize_model(value):
    raw = _text(value)
    return raw if raw and IDENTIFIER_RE.match(raw) else None


def normalize_plugin_version(value):
    raw = _text(value)
    return raw if raw and VERSION_RE.match(raw) else None


def normalize_reviewer(value):
    raw = _text(value)
    if not raw:
        return None
    cleaned = re.sub(r"[\x00-\x1f\x7f]+", " ", raw)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:80] if cleaned else None


def derive_audit(row) -> dict:
    source = row if isinstance(row, dict) else {}
    mentor = score_value(source.get("mentor"))
    saved_self = score_value(source.get("self_score"))
    raw_by = _text(source.get("mentor_by")).lower()
    mentor_by = raw_by if raw_by in ("self", "user") else None
    raw_rating = source.get("rating_source")
    has_rating_field = isinstance(raw_rating, str) and raw_rating.strip() != ""
    stored_source = normalize_rating_source(raw_rating)
    executor = normalize_executor(source.get("executor"))
    executor_source = normalize_executor_source(source.get("executor_source"), executor)
    channel = normalize_channel(source.get("channel"))
    provider = normalize_provider(source.get("provider"))
    model = normalize_model(source.get("model"))
    plugin_version = normalize_plugin_version(source.get("plugin_version"))
    reviewer = normalize_reviewer(source.get("reviewer"))

    effective_source = None
    score_conflict = False
    ordinary_score = None
    self_score = None
    if mentor is not None:
        if not has_rating_field:
            if mentor_by == "self":
                effective_source = "self"
            elif mentor_by == "user":
                effective_source = "user_entered"
            else:
                effective_source = "unknown"
        elif stored_source is None:
            effective_source = "unknown"
        elif stored_source == "self":
            if mentor_by == "user":
                score_conflict = True
                effective_source = "unknown"
            else:
                effective_source = "self"
        elif stored_source == "unknown":
            effective_source = "unknown"
        elif mentor_by == "self":
            score_conflict = True
            effective_source = "unknown"
        else:
            effective_source = stored_source
        if effective_source == "self":
            self_score = mentor
        elif saved_self is not None:
            self_score = saved_self
        if not score_conflict and effective_source in ORDINARY_SOURCES:
            ordinary_score = mentor
    elif saved_self is not None:
        self_score = saved_self

    return {
        "mentor": mentor,
        "mentor_by": mentor_by,
        "has_score": mentor is not None,
        "ordinary_score": ordinary_score,
        "self_score": self_score,
        "rating_source": effective_source,
        "stored_rating_source": stored_source,
        "score_conflict": score_conflict,
        "executor": executor,
        "executor_label": EXECUTOR_LABELS.get(executor, executor),
        "executor_source": executor_source,
        "channel": channel,
        "channel_label": CHANNEL_LABELS.get(channel, channel),
        "provider": provider,
        "model": model,
        "plugin_version": plugin_version,
        "reviewer": reviewer,
    }


def round_half_up2(value):
    if value is None or not math.isfinite(value):
        return None
    return float(Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))


def _average(values):
    if not values:
        return None, None
    total = sum((Decimal(str(value)) for value in values), Decimal("0"))
    average = float(total / Decimal(len(values)))
    rounded = float((total / Decimal(len(values))).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
    return average, rounded


def _report_path_of(row):
    fields = []
    for key in ("report_path", "reportPath"):
        raw = _text(row.get(key))
        if not raw:
            continue
        fields.append(raw.replace("\\", "/").removeprefix("./"))
    if not fields:
        return None
    return fields[0] if len({item.lower() for item in fields}) == 1 else None


def audit_records(rows, row_links=None):
    result = []
    seen = set()
    for index, row in enumerate(rows or []):
        if not isinstance(row, dict):
            continue
        if _text(row.get("kind")).lower() != "audit":
            continue
        link = row_links.get(index) if isinstance(row_links, dict) else None
        status = ""
        if isinstance(link, dict):
            status = _text(link.get("linkStatus") or link.get("status")).lower()
        elif isinstance(link, str):
            status = "linked" if link else "none"
        if status in ("ambiguous", "conflict"):
            continue
        key = ""
        if isinstance(link, dict) and link.get("reportPath"):
            key = f"report:{link['reportPath'].lower()}"
        elif isinstance(link, str) and link:
            key = f"report:{link.lower()}"
        if not key:
            direct = _report_path_of(row)
            if direct:
                key = f"report:{direct.lower()}"
        if not key:
            report_id = _text(row.get("report_id")) or _text(row.get("reportId"))
            if report_id:
                key = f"id:{report_id}"
        if not key:
            key = f"row:{index}"
        if key in seen:
            continue
        seen.add(key)
        result.append({"row": row, "index": index, "key": key, "derived": derive_audit(row), "link": link})
    return result


def _disputed_link_count(rows, row_links):
    if not isinstance(row_links, dict):
        return 0
    count = 0
    for index, row in enumerate(rows or []):
        if not isinstance(row, dict) or _text(row.get("kind")).lower() != "audit":
            continue
        link = row_links.get(index)
        if isinstance(link, dict) and _text(link.get("linkStatus") or link.get("status")).lower() in ("ambiguous", "conflict"):
            count += 1
    return count


def parse_quality_filters(options=None) -> dict:
    options = options if isinstance(options, dict) else {}

    def clean(value):
        raw = _text(value) if isinstance(value, str) else ""
        return "" if not raw or raw.lower() == "all" else raw

    project = clean(options.get("project"))
    executor_raw = clean(options.get("executor"))
    executor = executor_raw.lower() if executor_raw.lower() in (*EXECUTORS, "unknown") else executor_raw
    channel_raw = clean(options.get("channel"))
    channel = channel_raw.lower() if channel_raw.lower() in CHANNELS else channel_raw
    model = clean(options.get("model"))
    source_raw = clean(options.get("source")).lower()
    allowed = ("default", "confirmed", "all", *RATING_SOURCES)
    source = source_raw if source_raw in allowed else "default"
    return {"project": project, "executor": executor, "channel": channel, "model": model, "source": source}


def pick_quality_value(derived: dict, source: str):
    if source not in ("self",) and not derived["has_score"] and source != "unknown":
        return None
    if source in ("default", "all"):
        return derived["ordinary_score"]
    if source == "confirmed":
        return derived["ordinary_score"] if derived["rating_source"] in ("human", "external_ai") else None
    if source == "self":
        return derived["self_score"]
    if source == "unknown":
        return derived["mentor"] if derived["rating_source"] == "unknown" and derived["mentor"] is not None else None
    return derived["ordinary_score"] if derived["rating_source"] == source else None


def build_audit_quality(rows, options=None, row_links=None) -> dict:
    filters = parse_quality_filters(options)
    # The JS caller passes options.rowLinks; Python callers pass row_links.
    if isinstance(options, dict) and row_links is None:
        row_links = options.get("rowLinks")
    audit_rows = audit_records(rows, row_links)
    project_rows = [item for item in audit_rows
                    if not filters["project"] or _text(item["row"].get("project")) == filters["project"]]

    available = {"executors": [], "channels": [], "models": []}
    for item in project_rows:
        d = item["derived"]
        if d["executor"] not in available["executors"]:
            available["executors"].append(d["executor"])
        if d["channel"] not in available["channels"]:
            available["channels"].append(d["channel"])
        if d["model"] and d["model"] not in available["models"]:
            available["models"].append(d["model"])

    def matches(item):
        d = item["derived"]
        if filters["executor"]:
            want = filters["executor"].lower()
            actual = d["executor"].lower()
            if want == "unknown":
                if actual != "unknown":
                    return False
            elif actual != want:
                return False
        if filters["channel"]:
            want = filters["channel"].lower()
            actual = d["channel"].lower()
            if want == "unknown":
                if actual != "unknown":
                    return False
            elif actual != want:
                return False
        if filters["model"]:
            if not d["model"] or d["model"].lower() != filters["model"].lower():
                return False
        return True

    base = [item for item in project_rows if matches(item)]
    scored = [item["derived"] for item in base]
    source = filters["source"]
    used = []
    values = []
    for item in base:
        value = pick_quality_value(item["derived"], source)
        if value is not None:
            row = item["row"]
            used.append(row.get("id", item["key"]))
            values.append(value)
    if source == "unknown":
        average = None
        rounded = None
    else:
        average, rounded = _average(values)

    authors_map: dict[str, list] = {}
    for item in base:
        authors_map.setdefault(item["derived"]["executor"], []).append(item)
    authors = []
    for executor, items in authors_map.items():
        group_values = []
        for item in items:
            value = pick_quality_value(item["derived"], source)
            if value is not None:
                group_values.append(value)
        if source == "unknown":
            group_average, group_rounded = None, None
        else:
            group_average, group_rounded = _average(group_values)
        ders = [item["derived"] for item in items]
        entry = {
            "executor": executor,
            "label": EXECUTOR_LABELS.get(executor, executor),
            "audits": len(items),
            "count": len(group_values),
            "average": group_average,
            "rounded": group_rounded,
            "unscored": sum(1 for d in ders if not d["has_score"]),
            "ordinaryCount": sum(1 for d in ders if d["ordinary_score"] is not None),
            "selfCount": sum(1 for d in ders if d["self_score"] is not None),
            "unknownCount": sum(1 for d in ders
                                if d["rating_source"] == "unknown" and d["mentor"] is not None),
        }
        if source == "unknown":
            entry["values"] = group_values
        authors.append(entry)

    def sort_key(item):
        ts = _text(item["row"].get("ts"))
        return ts, item["index"]

    by_time = sorted(base, key=sort_key, reverse=True)
    recent = []
    for item in by_time[:6]:
        row, d = item["row"], item["derived"]
        link = item.get("link")
        recent.append({
            "id": row.get("id", item["key"]),
            "ts": _text(row.get("ts")),
            "project": _text(row.get("project")) or "—",
            "topic": _text(row.get("topic")) or "—",
            "executor": d["executor"],
            "executorLabel": d["executor_label"],
            "executorSource": d["executor_source"],
            "channel": d["channel"],
            "channelLabel": d["channel_label"],
            "provider": d["provider"],
            "model": d["model"],
            "pluginVersion": d["plugin_version"],
            "mentor": d["mentor"],
            "ordinaryScore": d["ordinary_score"],
            "selfScore": d["self_score"],
            "ratingSource": d["rating_source"],
            "ratingSourceLabel": RATING_SOURCE_LABELS.get(d["rating_source"], NO_SCORE_LABEL)
            if d["rating_source"] else NO_SCORE_LABEL,
            "ratingSourceShort": RATING_SOURCE_SHORT_LABELS.get(d["rating_source"], NO_SCORE_LABEL)
            if d["rating_source"] else NO_SCORE_LABEL,
            "reviewer": d["reviewer"],
            "hasScore": d["has_score"],
            "scoreConflict": d["score_conflict"],
            "reportPath": ((link.get("reportPath") if isinstance(link, dict) else link) or _report_path_of(row)),
        })

    return {
        "filters": {
            "project": filters["project"] or None,
            "executor": filters["executor"] or None,
            "channel": filters["channel"] or None,
            "model": filters["model"] or None,
            "source": source,
        },
        "audits": len(base),
        "unscored": sum(1 for d in scored if not d["has_score"]),
        "count": len(values),
        "average": average,
        "rounded": rounded,
        "used": used,
        "values": values if source == "unknown" else None,
        "ordinaryCount": sum(1 for d in scored if d["ordinary_score"] is not None),
        "confirmedCount": sum(1 for d in scored if d["rating_source"] in ("human", "external_ai")),
        "selfCount": sum(1 for d in scored if d["self_score"] is not None),
        "userEnteredCount": sum(1 for d in scored if d["rating_source"] == "user_entered"),
        "unknownSourceCount": sum(1 for d in scored
                                  if d["rating_source"] == "unknown" and d["mentor"] is not None),
        "unknownExecutorCount": sum(1 for d in scored if d["executor"] == "unknown"),
        "conflictCount": sum(1 for d in scored if d["score_conflict"]),
        "linkDisputedCount": _disputed_link_count(rows, row_links),
        "authors": authors,
        "recentAudits": recent,
        "available": available,
    }


def executor_display(executor) -> str:
    return EXECUTOR_LABELS.get(executor, executor)


def source_label(derived: dict) -> str:
    source = derived.get("rating_source")
    if not source:
        return NO_SCORE_LABEL
    if source == "negative":  # pragma: no cover - defensive
        return NO_SCORE_LABEL
    label = RATING_SOURCE_SHORT_LABELS.get(source, source)
    if source == "external_ai" and derived.get("reviewer"):
        return f"{label} · {derived['reviewer']}"
    return label


def apply_audit_clarification(row, patch=None) -> dict:
    """Apply an authorship/source clarification to one stored audit row.

    Mirrors clarifyAuditReport in the plugin: never invents a score, preserves
    the stored mentor value and unrelated fields. Raises ValueError for an
    invalid patch (non-empty reviewer without an external_ai source).
    """
    out = dict(row)
    if not patch:
        return out
    if "executor" in patch:
        value = "unknown" if patch["executor"] in (None, "") else normalize_executor(patch["executor"])
        out["executor"] = value
        out["executor_source"] = "unknown" if value == "unknown" else "manual"
    if "channel" in patch:
        out["channel"] = normalize_channel(patch["channel"])
    if "provider" in patch:
        out["provider"] = patch["provider"] if patch["provider"] not in (None, "") else None
    if "model" in patch:
        out["model"] = patch["model"] if patch["model"] not in (None, "") else None
    if "plugin_version" in patch:
        out["plugin_version"] = patch["plugin_version"] if patch["plugin_version"] not in (None, "") else None
    reviewer_present = "reviewer" in patch
    if reviewer_present:
        reviewer = normalize_reviewer(patch["reviewer"])
        source = normalize_rating_source(patch.get("rating_source")) or derive_audit(out)["rating_source"]
        if reviewer and source != "external_ai":
            raise ValueError("invalid-reviewer")
        out["reviewer"] = reviewer
    if "rating_source" in patch:
        source = normalize_rating_source(patch["rating_source"])
        if not source:
            raise ValueError("invalid-rating-source")
        mentor = out.get("mentor")
        has_score = isinstance(mentor, (int, float)) and not isinstance(mentor, bool) and 0 <= mentor <= 10
        if has_score:
            out["rating_source"] = source
            if source == "self":
                out["mentor_by"] = "self"
                out.pop("self_score", None)
            elif source == "unknown":
                out["mentor_by"] = None
            else:
                out["mentor_by"] = "user"
            if source != "external_ai" and not reviewer_present:
                out.pop("reviewer", None)
        else:
            out.pop("rating_source", None)
            if source == "self":
                out["mentor_by"] = None
    derived = derive_audit(out)
    if derived["rating_source"] != "external_ai" and patch.get("reviewer") and out.get("reviewer"):
        raise ValueError("invalid-reviewer")
    return out
