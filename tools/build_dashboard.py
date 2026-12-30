#!/usr/bin/env python3
"""Build a self-contained dashboard.html from progress/scores.jsonl.

No external libraries, no network, no external assets: the page works from file://.
Run:
  python tools/build_dashboard.py
  python tools/build_dashboard.py --demo   # preview with sample data in _preview/
"""
from __future__ import annotations

import argparse
import html
import json
import math
import os
import posixpath
import re
import sys
import tempfile
from datetime import date, datetime
from pathlib import Path

from audit_authorship import (
    NO_SCORE_LABEL,
    build_audit_quality,
    derive_audit,
    executor_display,
    round_half_up2,
    source_label,
)

ROOT = Path(__file__).resolve().parent.parent
SCORES = ROOT / "progress" / "scores.jsonl"
DEFAULT_OUT = ROOT / "dashboard.html"
PREVIEW_DIR = ROOT / "_preview"

KIND_LABELS = {
    "lesson": "Урок",
    "quiz": "Проверка",
    "review": "Повторение",
    "code-review": "Ревью",
    "explanation": "Разбор",
    "audit": "Аудит",
    "improvement": "Улучшение",
}

# Code-work records show their restrictions as «Что осталось проверить» and never
# get learning/exam recommendations; learning blocks stay for lessons/quizzes
# (and explanations). Mirrors the rules in lib/summary.js and the client (m7/UI-7).
CODE_KINDS = {"audit", "review", "code-review", "improvement"}
CONTINUE_VERBS = {
    "audit": "Продолжить аудит",
    "review": "Продолжить проверку",
    "code-review": "Продолжить ревью",
    "improvement": "Продолжить улучшение",
}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

DEMO_ROWS = [
    {
        "ts": "2026-12-20T19:10:00+03:00", "project": "demo", "kind": "lesson",
        "topic": "Как письмо попадает в базу (IMAP → SQLite)",
        "mentor": 9, "mentor_by": "user", "learner": 6,
        "notes": "Понял, зачем нужен UID. Пока путаюсь в папках.",
        "unclear": ["зачем нужна миграция схемы"],
        "verified": ["src/main.py:42", "src/example/storage/db.py:18"],
        "review_next": "2026-12-27",
    },
    {
        "ts": "2026-12-22T20:00:00+03:00", "project": "demo", "kind": "quiz",
        "topic": "Флаги писем и UIDVALIDITY",
        "mentor": 8, "mentor_by": "self", "learner": 8,
        "notes": "Уверенно ответил про флаги, подсказка понадобилась с UIDVALIDITY.",
        "unclear": [], "verified": ["src/main.py:120"],
        "review_next": "2027-01-05",
    },
    {
        "ts": "2026-12-24T18:30:00+03:00", "project": "demo", "kind": "code-review",
        "topic": "Ревью синхронизации: обработка ошибок сети",
        "mentor": 7, "mentor_by": "user", "learner": 5,
        "notes": "Нашёл проблему с повтором запроса, но объяснение было слишком длинным.",
        "unclear": ["как работает exponential backoff"],
        "verified": ["src/example/services/sync.py:88"],
        "review_next": "2026-12-25",
    },
]


def esc(value) -> str:
    return html.escape(str(value if value is not None else ""))


def normalize_row(obj: dict) -> dict:
    """Normalize expected field types; keep usable data from partially wrong rows."""
    row = dict(obj)
    for key in ("ts", "project", "kind", "topic", "notes", "review_next"):
        value = row.get(key)
        if value is None:
            row[key] = ""
        elif isinstance(value, (str, int, float)) and not isinstance(value, bool):
            row[key] = str(value)
        else:
            row[key] = ""
    for key in ("unclear", "verified"):
        value = row.get(key)
        if value is None:
            row[key] = []
        elif isinstance(value, str):
            text = value.strip()
            row[key] = [text] if text else []
        elif isinstance(value, (list, tuple)):
            row[key] = [
                str(item).strip()
                for item in value
                if isinstance(item, (str, int, float)) and not isinstance(item, bool)
                and str(item).strip()
            ]
        else:
            row[key] = []
    by = row.get("mentor_by")
    row["mentor_by"] = by if by in ("user", "self") else None
    return row


def load_rows(path: Path, local_tz=None) -> tuple[list[dict], list[str], dict]:
    rows: list[dict] = []
    errors: list[str] = []
    stats = {"broken": 0, "skipped": 0, "normalized": 0}
    if not path.exists():
        return rows, errors, stats
    source = path.read_text(encoding="utf-8-sig", errors="replace")
    for number, line in enumerate(source.splitlines(), 1):
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError as exc:
            stats["broken"] += 1
            errors.append(f"строка {number}: повреждённый JSON ({exc.msg})")
            continue
        if isinstance(obj, dict):
            normalized = normalize_row(obj)
            if normalized != obj:
                stats["normalized"] += 1
            rows.append(normalized)
        else:
            stats["skipped"] += 1
    rows.sort(key=lambda row: instant(row.get("ts"), local_tz))
    return rows, errors, stats


def is_code_kind(kind) -> bool:
    return str(kind or "") in CODE_KINDS


def _date_only(text: str) -> date | None:
    if not DATE_RE.match(text):
        return None
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def _local_tzinfo(local_tz):
    return local_tz if local_tz is not None else datetime.now().astimezone().tzinfo


def parse_ts(value, local_tz=None) -> datetime | None:
    """Parse a moment into local_tz (None = system local zone).

    Date-only values are calendar dates, not moments, so they return None.
    """
    text = str(value or "").strip()
    if not text or DATE_RE.match(text):
        return None
    candidate = text[:-1] + "+00:00" if text.endswith(("Z", "z")) else text
    try:
        parsed = datetime.fromisoformat(candidate)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.astimezone()
    # Always display/group in the local zone: leaving a Z/+00:00 timestamp in
    # its original offset would split one moment across two calendar days.
    return parsed.astimezone(local_tz) if local_tz is not None else parsed.astimezone()


def instant(value, local_tz=None) -> float:
    text = str(value or "").strip()
    calendar = _date_only(text)
    if calendar is not None:
        # A calendar date has no moment; use local midnight of that day only
        # for ordering, while labels keep the date itself (m3).
        zone = _local_tzinfo(local_tz)
        return datetime(calendar.year, calendar.month, calendar.day, tzinfo=zone).timestamp()
    parsed = parse_ts(text, local_tz)
    return parsed.timestamp() if parsed is not None else float("-inf")


def local_day(value, local_tz=None) -> str:
    text = str(value or "").strip()
    if _date_only(text) is not None:
        return text  # date-only stays a calendar date, no zone conversion
    parsed = parse_ts(text, local_tz)
    if parsed is not None:
        return parsed.date().isoformat()
    return text[:10]


def local_time(value, local_tz=None) -> str:
    text = str(value or "").strip()
    if _date_only(text) is not None:
        return ""
    parsed = parse_ts(text, local_tz)
    return parsed.strftime("%H:%M") if parsed is not None else ""


def score_value(row: dict, key: str) -> int | float | None:
    value = row.get(key)
    if value is None or isinstance(value, bool):
        return None
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(number) or not 0 <= number <= 10:
        return None
    return int(number) if number.is_integer() else number


def avg(values: list[int | None]) -> float | None:
    present = [value for value in values if value is not None]
    return sum(present) / len(present) if present else None


def fmt_avg(value: float | None) -> str:
    return f"{value:.1f}" if value is not None else "—"


def plural_scores(count: int) -> str:
    if count % 10 == 1 and count % 100 != 11:
        return "оценка"
    if count % 10 in (2, 3, 4) and count % 100 not in (12, 13, 14):
        return "оценки"
    return "оценок"


def score_count_hint(count: int, total: int) -> str:
    """«2 оценки из 3» — average hint shows how many rows actually have a score."""
    return f"{count} {plural_scores(count)} из {total}"


def score_class(value: int | float | None) -> str:
    if value is None:
        return "none"
    if value >= 8:
        return "good"
    if value >= 5:
        return "mid"
    return "low"


def half_date(ts, local_tz=None) -> str:
    text = local_day(ts, local_tz)
    parts = text.split("-")
    if len(parts) == 3:
        return f"{parts[2]}.{parts[1]}"
    return text


def full_date(ts, local_tz=None) -> str:
    text = local_day(ts, local_tz)
    parts = text.split("-")
    if len(parts) == 3:
        return f"{parts[2]}.{parts[1]}.{parts[0]}"
    return text


def _safe_report_path(raw) -> str:
    text = str(raw or "").strip().replace("\\", "/")
    if not text or ":" in text or text.startswith("/"):
        return ""
    normalized = posixpath.normpath(text)
    parts = normalized.split("/")
    if (
        len(parts) != 2
        or parts[0] != "audits"
        or not normalized.lower().endswith(".md")
        or parts[1].startswith((".", "_"))
        or parts[1].lower() == "readme.md"
        or any(part in ("", ".", "..") for part in parts)
    ):
        return ""
    if re.search(r'[<>:"|?*\x00-\x1f]', parts[1]):
        return ""
    return normalized


def _report_candidates(row: dict) -> list[str]:
    found: list[str] = []
    direct = []
    for key in ("report_path", "reportPath"):
        raw = str(row.get(key) or "").strip()
        if raw:
            safe = _safe_report_path(raw)
            if safe:
                direct.append(safe)
            else:
                return []
    if direct:
        if len(direct) == 1 or all(item.lower() == direct[0].lower() for item in direct):
            return [direct[0]]
        return []
    notes = str(row.get("notes") or "")
    backticked = r"`([^`]+)`"
    for match in re.finditer(backticked, notes):
        candidate = match.group(1).strip()
        if not candidate.lower().endswith(".md"):
            continue
        safe = _safe_report_path(candidate.strip("`'\".,;:()[]{}"))
        if safe and safe not in found:
            found.append(safe)
    for match in re.finditer(
        r"(?<![\w.\-\\/])audits[\\/][^\r\n`'\"<>|;,*?]+?\.md(?![\w\-/\\]|\.[\w])",
        notes,
        re.IGNORECASE | re.UNICODE,
    ):
        safe = _safe_report_path(match.group(0))
        if safe and safe not in found:
            found.append(safe)
    return found


def report_exists(row: dict, base_dir: Path | None) -> str:
    candidates = _report_candidates(row)
    if not candidates:
        return ""
    if base_dir is not None:
        existing = [path for path in candidates if (Path(base_dir) / path).is_file()]
        if len(existing) != 1:
            return ""
        return existing[0]
    if len(candidates) == 1:
        return candidates[0]
    return ""


def report_link(
    row: dict,
    label: str = "Открыть отчёт",
    base_dir: Path | None = None,
    links: dict[int, str] | None = None,
) -> str:
    """Safe link to an existing audit report; missing/ambiguous links are omitted."""
    if links is not None:
        normalized = links.get(id(row), "")
    else:
        normalized = report_exists(row, base_dir)
    if not normalized:
        return ""
    return f'<a class="report-link" href="{esc(normalized)}">{esc(label)}</a>'


def history_anchor(row: dict, rows: list[dict]) -> str:
    for index, item in enumerate(rows, 1):
        if item is row:
            return f"#session-{index}"
    return "#sessions"


def topic_key(row: dict) -> tuple[str, str]:
    return (str(row.get("project", "—")), str(row.get("topic", "—")))


def latest_topics(rows: list[dict]) -> dict[tuple[str, str], dict]:
    latest: dict[tuple[str, str], dict] = {}
    for row in rows:
        latest[topic_key(row)] = row
    return latest


def build_chart(rows: list[dict], local_tz=None) -> str:
    if not rows:
        return (
            '<div class="chart-empty">Пока нет данных для графика.<br>'
            "<span>Проведи первое занятие — точки появятся здесь.</span></div>"
        )
    width, height = 760, 260
    left, right, top, bottom = 38, 18, 18, 36
    n = len(rows)
    parts: list[str] = []

    for value in range(0, 11, 2):
        y = top + (10 - value) / 10 * (height - top - bottom)
        parts.append(
            f'<line x1="{left}" y1="{y:.1f}" x2="{width - right}" y2="{y:.1f}" class="grid"/>'
        )
        parts.append(
            f'<text x="{left - 8}" y="{y + 4:.1f}" class="axis" text-anchor="end">{value}</text>'
        )

    def x_at(index: int) -> float:
        if n == 1:
            return left + (width - left - right) / 2
        return left + index * (width - left - right) / (n - 1)

    def y_at(value: int) -> float:
        return top + (10 - value) / 10 * (height - top - bottom)

    for field, css in (("mentor", "mentor"), ("learner", "learner")):
        points: list[tuple[float, float, int, dict]] = []
        for index, row in enumerate(rows):
            value = score_value(row, field)
            if value is not None:
                points.append((x_at(index), y_at(value), value, row))
        if len(points) >= 2:
            d = " ".join(
                ("M" if pos == 0 else "L") + f"{x:.1f},{y:.1f}"
                for pos, (x, y, _, _) in enumerate(points)
            )
            parts.append(f'<path d="{d}" class="line-{css}"/>')
        for x, y, value, row in points:
            when = full_date(row.get("ts"), local_tz)
            clock = local_time(row.get("ts"), local_tz)
            if clock:
                when = f"{when} {clock} (местное время)"
            tip = (
                f"{when} · {row.get('project', '—')} · "
                f"{value}/10 — {row.get('topic', '')}"
            )
            parts.append(
                f'<circle cx="{x:.1f}" cy="{y:.1f}" r="4.5" class="dot {css}" '
                f'tabindex="0" role="img" aria-label="{esc(tip)}">'
                f"<title>{esc(tip)}</title></circle>"
            )

    if n <= 5:
        indexes = list(range(n))
    else:
        indexes = sorted({0, n // 4, n // 2, (3 * n) // 4, n - 1})
    for index in indexes:
        parts.append(
            f'<text x="{x_at(index):.1f}" y="{height - 12}" class="axis" '
            f'text-anchor="middle">{esc(half_date(rows[index].get("ts"), local_tz))}</text>'
        )

    return (
        f'<svg viewBox="0 0 {width} {height}" role="group" '
        f'aria-label="Динамика баллов наставника и понимания">'
        + "".join(parts)
        + "</svg>"
    )


def build_focus(
    rows: list[dict],
    today: str,
    local_tz=None,
    base_dir: Path | None = None,
    link_map: dict[int, str] | None = None,
) -> str:
    if link_map is None and base_dir is not None:
        from report_links import row_report_links
        link_map = row_report_links(rows, base_dir)
    latest = latest_topics(rows)
    code_items = sorted(
        (row for row in latest.values() if is_code_kind(row.get("kind"))),
        key=lambda row: instant(row.get("ts"), local_tz),
        reverse=True,
    )
    study_items = [row for row in latest.values() if not is_code_kind(row.get("kind"))]
    blocks: list[str] = []

    # Code work (audit/review/code-review/improvement): restrictions are «Что
    # осталось проверить» and lead to the report or project history, never to a
    # learning/exam prompt (m7/UI-7).
    if code_items:
        open_items = [row for row in code_items if row.get("unclear")]
        items_html: list[str] = []
        if open_items:
            for row in open_items[:6]:
                kind = KIND_LABELS.get(str(row.get("kind", "")), str(row.get("kind", "—")))
                chips = "".join(
                    f'<span class="chip warn">{esc(item)}</span>'
                    for item in row.get("unclear") or []
                )
                links = []
                link = report_link(row, base_dir=base_dir, links=link_map)
                if link:
                    links.append(link)
                else:
                    links.append('<span class="empty-note">Отчёт не найден — откройте историю</span>')
                links.append(
                    f'<a class="report-link" href="{history_anchor(row, rows)}">Открыть историю</a>'
                )
                items_html.append(
                    '<div class="focus-item">'
                    f'<div class="fi-top"><span class="fi-title">{esc(row.get("topic", "—"))}</span>'
                    f'<span class="proj">{esc(row.get("project", "—"))}</span></div>'
                    f'<div class="fi-meta">{esc(kind)} · {esc(full_date(row.get("ts"), local_tz))}</div>'
                    f'<div class="chips">{chips}</div>'
                    f'<div class="fi-links">{" · ".join(links)}</div>'
                    "</div>"
                )
            last = code_items[0]
            if not last.get("unclear"):
                kind_key = str(last.get("kind", ""))
                verb = CONTINUE_VERBS.get(kind_key, "Продолжить работу")
                links = []
                link = report_link(last, base_dir=base_dir, links=link_map)
                if link:
                    links.append(link)
                else:
                    links.append('<span class="empty-note">Отчёт не найден — откройте историю</span>')
                links.append(
                    f'<a class="report-link" href="{history_anchor(last, rows)}">Открыть историю</a>'
                )
                items_html.append(
                    '<div class="focus-item">'
                    f'<div class="fi-top"><span class="fi-title">{esc(last.get("topic", "—"))}</span>'
                    f'<span class="proj">{esc(last.get("project", "—"))}</span></div>'
                    f'<div class="fi-meta">{esc(verb)}: «{esc(verb)} '
                    f'{esc(last.get("project", "—"))}» в DSH · ограничений нет</div>'
                    f'<div class="fi-links">{" · ".join(links)}</div>'
                    "</div>"
                )
        else:
            last = code_items[0]
            kind_key = str(last.get("kind", ""))
            kind = KIND_LABELS.get(kind_key, kind_key or "—")
            verb = CONTINUE_VERBS.get(kind_key, "Продолжить работу")
            links = []
            link = report_link(last, base_dir=base_dir, links=link_map)
            if link:
                links.append(link)
            else:
                links.append('<span class="empty-note">Отчёт не найден — откройте историю</span>')
            links.append(
                f'<a class="report-link" href="{history_anchor(last, rows)}">Открыть историю</a>'
            )
            items_html.append(
                '<p class="empty-note">Открытых ограничений проверки нет.</p>'
                '<div class="focus-item">'
                f'<div class="fi-top"><span class="fi-title">{esc(last.get("topic", "—"))}</span>'
                f'<span class="proj">{esc(last.get("project", "—"))}</span></div>'
                f'<div class="fi-meta">{esc(kind)} · {esc(full_date(last.get("ts"), local_tz))}</div>'
                f'<div class="fi-meta">{esc(verb)}: «{esc(verb)} {esc(last.get("project", "—"))}» в DSH</div>'
                f'<div class="fi-links">{" · ".join(links)}</div>'
                "</div>"
            )
        blocks.append(
            '<div class="side-block"><h3>Что осталось проверить</h3>'
            + "".join(items_html)
            + "</div>"
        )

    # Learning blocks are kept for lessons/quizzes (and explanations), but are
    # not shown as an empty recommendation when the history is only code work.
    if study_items:
        due = sorted(
            (
                row
                for row in study_items
                if row.get("review_next") and str(row["review_next"]) <= today
            ),
            key=lambda row: str(row.get("review_next", "")),
        )
        weak: list[tuple[int | float, dict]] = []
        for row in study_items:
            learner = score_value(row, "learner")
            if learner is not None and learner < 7:
                weak.append((learner, row))
        weak.sort(key=lambda item: (item[0], str(item[1].get("topic", ""))))

        weak_html = []
        for learner, row in weak[:6]:
            weak_html.append(
                '<div class="focus-item">'
                f'<div class="fi-top"><span class="fi-title">{esc(row.get("topic", "—"))}</span>'
                f'<span class="proj">{esc(row.get("project", "—"))}</span></div>'
                f'<div class="fi-meta">Понимание: {learner}/10</div>'
                f'<div class="meter"><i style="width:{min(100, max(0, float(learner) * 10)):.0f}%"></i></div>'
                "</div>"
            )
        blocks.append(
            '<div class="side-block"><h3>Слабые темы</h3>'
            + ("".join(weak_html) if weak_html else '<p class="empty-note">Пока нет слабых тем.</p>')
            + "</div>"
        )

        due_html = []
        for row in due[:6]:
            learner = score_value(row, "learner")
            meta = f'{esc(row.get("project", "—"))}' + (
                f" · понимание {learner}/10" if learner is not None else ""
            )
            due_html.append(
                '<div class="focus-item">'
                f'<div class="fi-top"><span class="fi-title">{esc(row.get("topic", "—"))}</span>'
                f'<span class="fi-date">до {esc(row.get("review_next", ""))}</span></div>'
                f'<div class="fi-meta">{meta}</div>'
                "</div>"
            )
        blocks.append(
            '<div class="side-block"><h3>Пора повторить</h3>'
            + ("".join(due_html) if due_html else '<p class="empty-note">Нет просроченных повторений.</p>')
            + "</div>"
        )

    blocks.append(
        '<div class="side-block"><h3>Как ставятся баллы</h3>'
        '<ul class="rubric">'
        "<li><b>Наставник</b> — качество объяснения или ревью. Итоговый балл ставит "
        "пользователь; самооценка ИИ помечена «сам».</li>"
        "<li><b>Понимание</b> — по ответам пользователя, строго: уровень 0–5 × 2. "
        "Для проверки кода оценка понимания не выставляется.</li>"
        "<li>Ограничения проверки кода показываются как «Что осталось проверить»; "
        "непонятное в уроке или проверке знаний — «Неясно». Учебные рекомендации "
        "появляются только по урокам и проверкам знаний.</li>"
        "</ul></div>"
    )
    return "".join(blocks)


def _fmt_quality(value) -> str:
    if value is None:
        return "Нет оценок"
    rounded = round_half_up2(float(value))
    text = f"{rounded:.2f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def score_cell(value: int | float | None, by: str | None = None, derived: dict | None = None) -> str:
    if derived is not None:
        source = derived.get("rating_source")
        if source == "self":
            score = derived.get("self_score")
            shown = "—" if score is None else f"{score}"
            extra = f'<span class="by self-note">Самооценка</span>'
            if score is None:
                return '<span class="score none">Без оценки</span>'
            return (
                f'<span class="score self-score">{shown}<small>/10</small></span>{extra}'
            )
        if value is None:
            base = f'<span class="score none">{NO_SCORE_LABEL}</span>'
        else:
            classes = score_class(value)
            base = f'<span class="score {classes}">{value}<small>/10</small></span>'
        label = source_label(derived) if source else "Источник не указан"
        extra = f'<span class="by source">{esc(label)}</span>'
        if derived.get("score_conflict"):
            extra += ' <span class="by conflict">Конфликт источника</span>'
        if derived.get("self_score") is not None and source != "self":
            extra += f' <span class="by self-note">Самооценка {derived["self_score"]}/10</span>'
        return base + extra
    if value is None:
        return '<span class="score none">Без оценки</span>'
    classes = score_class(value)
    extra = ""
    if by == "self":
        extra = '<span class="by">сам</span>'
    elif by == "user":
        extra = '<span class="by user">твой</span>'
    return f'<span class="score {classes}">{value}<small>/10</small></span>{extra}'


def build_sessions(
    rows: list[dict],
    local_tz=None,
    base_dir: Path | None = None,
    link_map: dict[int, str] | None = None,
) -> str:
    if link_map is None and base_dir is not None:
        from report_links import row_report_links
        link_map = row_report_links(rows, base_dir)
    if not rows:
        return (
            '<div class="empty">'
            '<div class="empty-icon">◎</div>'
            "<h3>Пока нет занятий</h3>"
            "<p>Открой папку <code>code-mentor</code> как workspace в DSH и напиши "
            "наставнику одно из сообщений ниже. После первого занятия здесь появится "
            "история и график.</p>"
            '<ul class="prompt-list">'
            "<li><code>Загрузи code-mentor и объясни, с чего начать в текущем проекте</code></li>"
            "<li><code>Учи меня, как устроена синхронизация почты в текущем проекте</code></li>"
            "<li><code>Проверь меня по теме «IMAP»</code></li>"
            "<li><code>Сделай ревью последних изменений в текущем проекте</code></li>"
            "</ul></div>"
        )

    body: list[str] = []
    for position in range(len(rows) - 1, -1, -1):
        row = rows[position]
        row_id = f"session-{position + 1}"
        topic = esc(row.get("topic", "—"))
        project = esc(row.get("project", "—"))
        kind = KIND_LABELS.get(str(row.get("kind", "")), str(row.get("kind", "—")))
        code_kind = is_code_kind(row.get("kind"))
        date_text = full_date(row.get("ts"), local_tz)
        notes = esc(row.get("notes", ""))
        extra: list[str] = []
        derived = None
        if str(row.get("kind", "")).lower() == "audit":
            derived = derive_audit(row)
            parts = [f"Проверял: {derived['executor_label']}"]
            if derived["channel"] != "unknown":
                parts.append(derived["channel_label"])
            if derived["provider"] or derived["model"]:
                model_bits = " / ".join(x for x in (derived["provider"], derived["model"]) if x)
                parts.append(model_bits)
            if derived["plugin_version"]:
                parts.append(f"v{derived['plugin_version']}")
            extra.append(f'<div class="author-meta">{esc(" · ".join(parts))}</div>')
        if notes:
            extra.append(f'<div class="note">{notes}</div>')
        verified = row.get("verified") or []
        if verified:
            codes = "".join(f"<code>{esc(item)}</code>" for item in verified[:4])
            more = f" +{len(verified) - 4}" if len(verified) > 4 else ""
            extra.append(f'<div class="verified">Проверено: {codes}{more}</div>')
        unclear = row.get("unclear") or []
        if unclear:
            chips = "".join(f'<span class="chip warn">{esc(item)}</span>' for item in unclear)
            label = "Что осталось проверить:" if code_kind else "Неясно:"
            link = report_link(row, base_dir=base_dir, links=link_map) if code_kind else ""
            extra.append(
                f'<div class="chips"><span class="chip-label">{label}</span>{chips}'
                f'{(" " + link) if link else ""}</div>'
            )
        elif code_kind:
            link = report_link(row, base_dir=base_dir, links=link_map)
            if link:
                extra.append(f'<div class="fi-links">{link}</div>')
        mentor_value = score_value(row, "mentor")
        if derived is not None:
            mentor_value = derived["mentor"]
        body.append(
            f'<tr id="{row_id}">'
            f'<td class="date">{esc(date_text)}</td>'
            f'<td><span class="proj">{project}</span></td>'
            f'<td class="kind">{esc(kind)}</td>'
            f'<td><div class="topic-title">{topic}</div>{"".join(extra)}</td>'
            f'<td>{score_cell(mentor_value, row.get("mentor_by"), derived)}</td>'
            f'<td>{score_cell(score_value(row, "learner"))}</td>'
            "</tr>"
        )
    return (
        '<div class="table-wrap"><table>'
        "<thead><tr><th>Дата</th><th>Проект</th><th>Тип</th><th>Тема</th>"
        "<th>Наставник</th><th>Понимание</th></tr></thead>"
        f"<tbody>{''.join(body)}</tbody></table></div>"
    )


def _quality_source_label(source: str) -> str:
    return {
        "default": "Без самооценок",
        "confirmed": "Только подтверждённый источник",
        "human": "Оценка пользователя",
        "external_ai": "Оценка другого ИИ",
        "user_entered": "Источник не уточнён",
        "self": "Самооценки",
        "unknown": "Источник не указан",
        "all": "Без самооценок",
    }.get(source, "Без самооценок")


def build_audit_quality_html(
    rows: list[dict],
    quality_options: dict | None = None,
    link_map: dict[int, str] | None = None,
) -> str:
    quality = build_audit_quality(rows, quality_options or {}, link_map)
    filters = quality["filters"]
    if filters["executor"]:
        author_title = executor_display(filters["executor"])
    else:
        author_title = "все авторы"
    source = filters["source"]
    average_text = (
        "—"
        if quality["average"] is None
        else f'{_fmt_quality(quality["rounded"])} / 10'
    )
    average_attr = "" if quality["rounded"] is None else f'{_fmt_quality(quality["rounded"]).replace(",", ".")}'
    if source == "unknown":
        values = quality.get("values") or []
        values_text = ", ".join(str(v) for v in values) if values else "нет значений"
        avg_block = (
            f'<div class="q-avg"><b>Официальный рейтинг не рассчитывается</b>'
            f'<span>Источник не указан · значений: {len(values)} ({esc(values_text)})</span></div>'
        )
        data_average = ""
    elif quality["count"] == 0:
        avg_block = (
            '<div class="q-avg"><b>Нет оценок</b>'
            f'<span>{quality["count"]} оценок в срезе</span></div>'
        )
        data_average = ""
    else:
        avg_block = (
            f'<div class="q-avg"><b>{esc(average_text)}</b>'
            f'<span>· {quality["count"]} {plural_scores(quality["count"])}</span></div>'
        )
        data_average = average_attr
    filter_bits = [f"источник: {_quality_source_label(source)}"]
    if filters["project"]:
        filter_bits.append(f"проект: {filters['project']}")
    if filters["channel"]:
        filter_bits.append(f"канал: {filters['channel']}")
    if filters["model"]:
        filter_bits.append(f"модель: {filters['model']}")
    if quality["audits"] == 0:
        body = (
            '<p class="empty-note">В выбранном срезе нет аудитов. '
            "Сбросьте фильтры, чтобы увидеть остальные записи.</p>"
        )
    else:
        author_rows = []
        for author in quality["authors"]:
            if author["count"] == 0:
                author_avg = "Нет оценок"
            elif source == "unknown":
                author_avg = ", ".join(str(v) for v in author.get("values") or [])
            else:
                author_avg = _fmt_quality(author["rounded"])
            author_rows.append(
                "<tr>"
                f'<td><span class="proj">{esc(author["label"])}</span></td>'
                f'<td>{author["audits"]}</td>'
                f'<td>{author["count"]}</td>'
                f'<td>{esc(author_avg)}</td>'
                "</tr>"
            )
        recent_html = []
        for item in quality["recentAudits"]:
            if item["scoreConflict"]:
                score_text = "Конфликт источника"
            elif item["ratingSource"] == "self":
                score_text = (
                    f'Самооценка · {item["selfScore"]} / 10'
                    if item["selfScore"] is not None
                    else "Самооценка"
                )
            elif item["ordinaryScore"] is not None:
                score_text = f'{item["ordinaryScore"]} / 10 · {item["ratingSourceShort"]}'
            elif item["hasScore"]:
                score_text = f'— / {item["ratingSourceShort"]}'
            else:
                score_text = NO_SCORE_LABEL
            recent_html.append(
                '<li class="q-recent-item">'
                f'<span class="q-recent-author">{esc(item["executorLabel"])}</span>'
                f'<span class="q-recent-topic">{esc(item["topic"])}'
                f' <span class="proj">{esc(item["project"])}</span></span>'
                f'<span class="q-recent-score">{esc(score_text)}</span>'
                "</li>"
            )
        body = (
            '<div class="table-wrap"><table class="quality-table">'
            "<thead><tr><th>Исполнитель</th><th>Аудиты</th>"
            "<th>Оценок в срезе</th><th>Средний балл</th></tr></thead>"
            f"<tbody>{''.join(author_rows)}</tbody></table></div>"
            '<h3 class="q-sub">Последние аудиты</h3>'
            f'<ul class="q-recent">{"".join(recent_html)}</ul>'
        )
    self_note = (
        f'<span class="q-self">{quality["selfCount"]} '
        f'{plural_scores(quality["selfCount"])} самооценки отдельно</span>'
    )
    extra_stats = []
    if quality["unscored"]:
        extra_stats.append(f'без балла: {quality["unscored"]}')
    if quality["unknownExecutorCount"]:
        extra_stats.append(f'автор не указан: {quality["unknownExecutorCount"]}')
    if quality["unknownSourceCount"]:
        extra_stats.append(f'источник не указан: {quality["unknownSourceCount"]}')
    if quality["conflictCount"]:
        extra_stats.append(f'конфликт источника: {quality["conflictCount"]}')
    if quality.get("linkDisputedCount"):
        extra_stats.append(f'спорная привязка: {quality["linkDisputedCount"]}')
    return (
        f'<section class="card quality-card" id="audit-quality" '
        f'data-audits="{quality["audits"]}" data-count="{quality["count"]}" '
        f'data-average="{data_average}" data-self="{quality["selfCount"]}" '
        f'data-source="{esc(source)}">'
        '<div class="quality-head">'
        f'<h2>Качество аудитов · {esc(author_title)}</h2>'
        f'<p class="card-sub">{esc(" · ".join(filter_bits))}</p>'
        "</div>"
        '<div class="quality-metrics">'
        f'<span class="q-total">{quality["audits"]} '
        f'{plural_audits(quality["audits"])}</span>'
        f"{avg_block}{self_note}</div>"
        + (
            f'<div class="q-extra">{esc(" · ".join(extra_stats))}</div>'
            if extra_stats
            else ""
        )
        + body
        + '<p class="quality-note">Базовый срез: все проекты, все авторы, без самооценок. '
        "Самооценки хранятся отдельно и не входят в основное среднее. "
        "Разный состав проектов и задач влияет на сравнение исполнителей.</p>"
        "</section>"
    )


def plural_audits(count: int) -> str:
    if count % 10 == 1 and count % 100 != 11:
        return "аудит"
    if count % 10 in (2, 3, 4) and count % 100 not in (12, 13, 14):
        return "аудита"
    return "аудитов"


def render(
    rows: list[dict],
    errors: list[str],
    stats: dict | None = None,
    local_tz=None,
    today: str | None = None,
    base_dir: Path | None = None,
    quality_options: dict | None = None,
) -> str:
    if today is None:
        today = date.today().isoformat()
    latest = latest_topics(rows)
    link_map = None
    link_states = None
    if base_dir is not None:
        from report_links import row_link_states, row_report_links
        link_map = row_report_links(rows, base_dir)
        link_states = row_link_states(rows, base_dir)
    due_count = sum(
        1
        for row in latest.values()
        if not is_code_kind(row.get("kind"))
        and row.get("review_next") and str(row["review_next"]) <= today
    )
    mentor_values = [score_value(row, "mentor") for row in rows]
    learner_values = [score_value(row, "learner") for row in rows]
    avg_mentor = avg(mentor_values)
    avg_learner = avg(learner_values)
    mentor_scored = sum(1 for value in mentor_values if value is not None)
    learner_scored = sum(1 for value in learner_values if value is not None)
    mentor_hint = (
        f"{score_count_hint(mentor_scored, len(rows))} · средняя оценка объяснений"
    )
    learner_hint = (
        f"{score_count_hint(learner_scored, len(rows))} · средний балл по проверкам"
    )

    warn = ""
    stats = stats or {"broken": 0, "skipped": 0, "normalized": 0}
    if errors or stats.get("broken") or stats.get("skipped") or stats.get("normalized"):
        parts: list[str] = []
        broken = max(stats.get("broken", 0), len(errors))
        if broken:
            parts.append(f"повреждённых строк JSON: {broken}")
        skipped = stats.get("skipped", 0)
        if skipped:
            parts.append(f"пропущено не-объектов: {skipped}")
        normalized = stats.get("normalized", 0)
        if normalized:
            parts.append(f"строк с исправленными полями: {normalized}")
        warn = (
            '<div class="warn-note">Некоторые строки <code>scores.jsonl</code> '
            f"обработаны с замечаниями: {esc('; '.join(parts))}."
            " Пригодные записи сохранены.</div>"
        )

    return f"""<!doctype html>
<html lang="ru" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Code Mentor — учебный прогресс</title>
<style>{CSS}</style>
</head>
<body>
<div class="app">
  <header class="topbar">
    <div class="brand">
      <div class="logo">&lt;/&gt;</div>
      <div>
        <h1>Code Mentor</h1>
        <p>учебное пространство в DSH · учись читать код</p>
      </div>
    </div>
    <button class="ghost-btn" id="themeBtn" type="button">Светлая тема</button>
  </header>
  {warn}
  <section class="stats">
    <div class="stat">
      <div class="stat-label">Занятий</div>
      <div class="stat-value">{len(rows)}</div>
      <div class="stat-hint">в истории</div>
    </div>
    <div class="stat">
      <div class="stat-label">Наставник</div>
      <div class="stat-value tone-accent">{fmt_avg(avg_mentor)}<span>/10</span></div>
      <div class="stat-hint">{mentor_hint}</div>
    </div>
    <div class="stat">
      <div class="stat-label">Понимание</div>
      <div class="stat-value tone-green">{fmt_avg(avg_learner)}<span>/10</span></div>
      <div class="stat-hint">{learner_hint}</div>
    </div>
    <div class="stat">
      <div class="stat-label">Повторить</div>
      <div class="stat-value tone-yellow">{due_count}</div>
      <div class="stat-hint">тем ждут повторения</div>
    </div>
  </section>
  <main class="grid">
    <section class="card chart-card">
      <div class="chart-head">
        <div>
          <h2>Динамика баллов</h2>
          <p class="card-sub">Каждая точка — завершённое занятие или ревью.</p>
        </div>
        <div class="legend">
          <span class="lm"><i></i>Наставник</span>
          <span class="ll"><i></i>Понимание</span>
        </div>
      </div>
      <div class="chart-wrap">{build_chart(rows, local_tz)}</div>
    </section>
    <aside class="card side-card">
      {build_focus(rows, today, local_tz, base_dir, link_map)}
    </aside>
    <section class="card table-card" id="sessions">
      <h2>История занятий</h2>
      <p class="card-sub">Свежие записи сверху. Наведи на точку графика (или перейди к ней клавишей Tab), чтобы увидеть дату, время, проект и тему.</p>
      {build_sessions(rows, local_tz, base_dir, link_map)}
    </section>
    {build_audit_quality_html(rows, quality_options, link_states if link_states is not None else link_map)}
  </main>
  <footer>
    <span>Code Mentor · личный workspace в DeepSeek Harness</span>
    <span>Данные: <code>progress/scores.jsonl</code> · пересборка: <code>python tools/build_dashboard.py</code></span>
  </footer>
</div>
<script>
(function () {{
  var root = document.documentElement;
  var btn = document.getElementById('themeBtn');
  if (!btn) return;
  function sync() {{
    btn.textContent = root.dataset.theme === 'light' ? 'Тёмная тема' : 'Светлая тема';
  }}
  try {{
    var saved = localStorage.getItem('cm-theme');
    if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
  }} catch (e) {{}}
  sync();
  btn.addEventListener('click', function () {{
    root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light';
    try {{ localStorage.setItem('cm-theme', root.dataset.theme); }} catch (e) {{}}
    sync();
  }});
}})();
</script>
</body>
</html>
"""


CSS = r"""
:root {
  color-scheme: dark;
  --bg: #070b16; --panel: #0f172a; --panel-2: #111c33; --border: #1e2a45;
  --text: #e6eaf2; --muted: #94a3b8; --dim: #64748b;
  --accent: #818cf8; --green: #34d399; --yellow: #fbbf24; --red: #fb7185;
  --chip: #131f3a; --grid: rgba(148,163,184,.14);
  --shadow: 0 18px 50px rgba(0,0,0,.35);
}
[data-theme="light"] {
  color-scheme: light;
  --bg: #f4f6fb; --panel: #ffffff; --panel-2: #f8fafc; --border: #dbe3ef;
  --text: #0f172a; --muted: #5b6b84; --dim: #7c8aa0;
  --accent: #4f46e5; --green: #059669; --yellow: #b45309; --red: #e11d48;
  --chip: #eef2ff; --grid: rgba(100,116,139,.18);
  --shadow: 0 14px 40px rgba(15,23,42,.08);
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: "Segoe UI", "Inter", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
  background:
    radial-gradient(1200px 600px at 10% -10%, rgba(99,102,241,.18), transparent 55%),
    radial-gradient(900px 500px at 100% 0%, rgba(34,211,238,.10), transparent 50%),
    var(--bg);
  color: var(--text); min-height: 100vh; line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
.app { max-width: 1280px; margin: 0 auto; padding: 28px 24px 48px; }
.topbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 24px; flex-wrap: wrap; }
.brand { display: flex; align-items: center; gap: 14px; }
.logo {
  width: 52px; height: 52px; border-radius: 15px;
  background: linear-gradient(135deg, #6366f1, #22d3ee);
  display: grid; place-items: center; color: #fff; font-weight: 800; font-size: 16px;
  letter-spacing: -.5px; box-shadow: 0 10px 30px rgba(99,102,241,.35);
}
.brand h1 { font-size: 24px; margin: 0; letter-spacing: -.4px; }
.brand p { margin: 2px 0 0; color: var(--muted); font-size: 13px; }
.ghost-btn {
  background: var(--panel); border: 1px solid var(--border); color: var(--muted);
  padding: 9px 14px; border-radius: 10px; cursor: pointer; font: inherit; font-size: 13px;
  transition: color .2s, border-color .2s;
}
.ghost-btn:hover { color: var(--text); border-color: var(--accent); }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
.stat {
  background: linear-gradient(180deg, var(--panel-2), var(--panel));
  border: 1px solid var(--border); border-radius: 16px; padding: 16px 18px;
  box-shadow: var(--shadow);
}
.stat-label { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: var(--dim); font-weight: 600; }
.stat-value { font-size: 34px; font-weight: 800; letter-spacing: -.03em; margin: 6px 0 2px; line-height: 1.1; }
.stat-value span { font-size: 14px; font-weight: 600; color: var(--muted); margin-left: 2px; }
.stat-hint { font-size: 12px; color: var(--muted); }
.tone-accent { color: var(--accent); } .tone-green { color: var(--green); } .tone-yellow { color: var(--yellow); }
.grid { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(280px, 1fr); gap: 18px; align-items: start; }
.card {
  background: var(--panel); border: 1px solid var(--border); border-radius: 18px;
  padding: 20px; box-shadow: var(--shadow);
}
.card h2 { font-size: 16px; margin: 0 0 4px; letter-spacing: -.2px; }
.card .card-sub { color: var(--muted); font-size: 13px; margin: 0 0 14px; }
.chart-head { display: flex; justify-content: space-between; gap: 12px; align-items: flex-start; flex-wrap: wrap; }
.legend { display: flex; gap: 14px; font-size: 12px; color: var(--muted); flex-wrap: wrap; padding-top: 2px; }
.legend i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; margin-right: 6px; }
.legend .lm i { background: var(--accent); } .legend .ll i { background: var(--green); }
.chart-wrap { width: 100%; overflow: hidden; }
svg { width: 100%; height: auto; display: block; }
svg .grid { stroke: var(--grid); stroke-width: 1; }
svg .axis { fill: var(--dim); font-size: 11px; font-family: inherit; }
svg .line-mentor { fill: none; stroke: var(--accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
svg .line-learner { fill: none; stroke: var(--green); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
svg .dot { stroke: var(--panel); stroke-width: 2; }
svg .dot.mentor { fill: var(--accent); } svg .dot.learner { fill: var(--green); }
svg .dot:focus { outline: 2px solid var(--text); outline-offset: 2px; }
.chart-empty { padding: 44px 10px; text-align: center; color: var(--dim); font-size: 14px; }
.chart-empty span { font-size: 12px; }
.side-block + .side-block { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--border); }
.side-block h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .07em; color: var(--dim); margin: 0 0 10px; }
.focus-item { padding: 9px 0; border-bottom: 1px dashed var(--border); }
.focus-item:last-child { border-bottom: 0; }
.fi-top { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; }
.fi-title { font-size: 14px; font-weight: 600; }
.fi-date { font-size: 12px; color: var(--yellow); white-space: nowrap; }
.fi-meta { font-size: 12px; color: var(--muted); margin-top: 2px; }
.fi-links { font-size: 12px; margin-top: 5px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.report-link { color: var(--accent); text-decoration: none; font-size: 12px; }
.report-link:hover, .report-link:focus { text-decoration: underline; }
.empty-note { color: var(--dim); font-size: 13px; margin: 0; }
.meter { height: 5px; border-radius: 99px; background: var(--chip); margin-top: 6px; overflow: hidden; }
.meter i { display: block; height: 100%; border-radius: 99px; background: linear-gradient(90deg, var(--yellow), var(--red)); }
.rubric { margin: 0; padding-left: 18px; color: var(--muted); font-size: 13px; }
.rubric li { margin: 6px 0; }
.rubric b { color: var(--text); }
.table-card { grid-column: 1 / -1; padding-bottom: 8px; }
.table-wrap { overflow-x: auto; margin-top: 8px; }
table { width: 100%; border-collapse: collapse; font-size: 13.5px; min-width: 820px; }
th {
  text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .07em;
  color: var(--dim); font-weight: 700; padding: 10px 12px;
  border-bottom: 1px solid var(--border); white-space: nowrap;
}
td { padding: 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
tbody tr:last-child td { border-bottom: 0; }
tbody tr:hover { background: var(--panel-2); }
.date { white-space: nowrap; color: var(--muted); font-variant-numeric: tabular-nums; }
.proj {
  display: inline-block; padding: 2px 8px; border-radius: 999px;
  background: var(--chip); border: 1px solid var(--border);
  font-size: 12px; color: var(--accent); white-space: nowrap;
}
.kind { font-size: 12px; color: var(--muted); white-space: nowrap; }
.topic-title { font-weight: 600; color: var(--text); }
.note { font-size: 12.5px; color: var(--muted); margin-top: 4px; max-width: 520px; }
.verified { font-size: 11.5px; color: var(--dim); margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.verified code {
  background: var(--chip); border: 1px solid var(--border); border-radius: 5px;
  padding: 1px 5px; font-family: ui-monospace, Consolas, monospace; font-size: 11px; color: var(--muted);
}
.chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px; }
.chip-label { font-size: 11.5px; color: var(--dim); margin-right: 2px; }
.chip {
  display: inline-block; font-size: 11.5px; padding: 2px 7px; border-radius: 999px;
  border: 1px solid var(--border); background: var(--chip); color: var(--muted);
}
.chip.warn { border-color: rgba(251,191,36,.35); background: rgba(251,191,36,.1); color: var(--yellow); }
.score {
  display: inline-flex; align-items: baseline; font-weight: 800; font-size: 18px;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.score small { font-size: 11px; font-weight: 600; color: var(--dim); margin-left: 1px; }
.score.good { color: var(--green); } .score.mid { color: var(--yellow); }
.score.low { color: var(--red); } .score.none { color: var(--dim); font-weight: 600; font-size: 14px; }
.by { display: block; font-size: 11px; color: var(--dim); margin-top: 1px; }
.by.user { color: var(--accent); }
.by.source { max-width: 190px; white-space: normal; line-height: 1.25; }
.by.self-note { color: var(--yellow); }
.by.conflict { color: var(--red); }
.author-meta { font-size: 11.5px; color: var(--dim); margin-top: 4px; }
.quality-card { grid-column: 1 / -1; }
.quality-head h2 { margin: 0; }
.quality-metrics { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 18px; margin-top: 10px; }
.q-total { font-weight: 700; }
.q-avg b { font-size: 20px; color: var(--accent); font-variant-numeric: tabular-nums; }
.q-avg span { color: var(--muted); font-size: 12.5px; margin-left: 4px; }
.q-self { color: var(--yellow); font-size: 12.5px; }
.q-extra { color: var(--muted); font-size: 12px; margin-top: 4px; }
.quality-table { min-width: 520px; }
.q-sub { margin: 16px 0 6px; font-size: 14px; }
.q-recent { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.q-recent-item {
  display: grid; grid-template-columns: minmax(80px, 140px) minmax(0, 1fr) auto;
  gap: 10px; align-items: baseline; padding: 7px 10px;
  background: var(--panel-2); border: 1px solid var(--border); border-radius: 9px; font-size: 13px;
}
.q-recent-author { font-weight: 700; white-space: nowrap; overflow-wrap: anywhere; }
.q-recent-topic { color: var(--muted); overflow-wrap: anywhere; }
.q-recent-score { color: var(--text); white-space: nowrap; overflow-wrap: anywhere; text-align: right; }
.quality-note { color: var(--dim); font-size: 11.5px; margin: 10px 0 0; }
.empty { grid-column: 1 / -1; text-align: center; padding: 30px 16px 22px; }
.empty-icon { font-size: 30px; color: var(--accent); margin-bottom: 8px; }
.empty h3 { margin: 0 0 6px; font-size: 18px; }
.empty p { margin: 0 auto 14px; max-width: 600px; color: var(--muted); font-size: 14px; }
.prompt-list { list-style: none; padding: 0; margin: 0 auto; display: grid; gap: 8px; max-width: 580px; text-align: left; }
.prompt-list li {
  background: var(--panel-2); border: 1px solid var(--border); border-radius: 10px;
  padding: 10px 12px; font-size: 13px; color: var(--muted);
}
.prompt-list code { color: var(--text); font-family: ui-monospace, Consolas, monospace; font-size: 12.5px; }
.warn-note {
  background: rgba(251,191,36,.08); border: 1px solid rgba(251,191,36,.3);
  color: var(--yellow); border-radius: 12px; padding: 10px 14px; font-size: 12.5px; margin-bottom: 16px;
}
footer {
  margin-top: 22px; color: var(--dim); font-size: 12px;
  display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap;
}
footer code { font-family: ui-monospace, Consolas, monospace; }
@media (max-width: 960px) {
  .grid { grid-template-columns: 1fr; }
  .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .table-card { grid-column: auto; }
}
@media (max-width: 560px) {
  .app { padding: 18px 14px 36px; }
  .stat-value { font-size: 28px; }
}
"""


def main() -> int:
    parser = argparse.ArgumentParser(description="Build the Code Mentor dashboard.")
    parser.add_argument("--scores", default=str(SCORES), help="path to scores.jsonl")
    parser.add_argument("--output", default=None, help="output HTML path")
    parser.add_argument("--demo", action="store_true", help="render sample data into _preview/")
    parser.add_argument("--lock-held", action="store_true", help="caller already holds the Code Mentor data lock")
    args = parser.parse_args()

    try:
        if args.demo:
            rows = DEMO_ROWS
            errors: list[str] = []
            stats = {"broken": 0, "skipped": 0, "normalized": 0}
            output = Path(args.output) if args.output else PREVIEW_DIR / "dashboard-demo.html"
            content = render(rows, errors, stats, base_dir=ROOT)
            _write_atomic(output, content)
            print(f"Dashboard written: {output} ({len(rows)} records)")
            return 0

        scores_path = Path(args.scores)
        output = Path(args.output) if args.output else DEFAULT_OUT
        lock_owned = os.environ.get("CODE_MENTOR_LOCK_HELD") == "1" or args.lock_held
        builder = ROOT / "tools"
        if str(builder) not in sys.path:
            sys.path.insert(0, str(builder))
        from data_lock import DataLockBusyError, data_lock

        def build_once():
            from data_lock import journal_refusal
            refusal = journal_refusal(scores_path.parent)
            if refusal:
                raise RuntimeError(refusal)
            rows, errors, stats = load_rows(scores_path)
            content = render(rows, errors, stats, base_dir=scores_path.parent.parent)
            _write_atomic(output, content)
            return len(rows)

        if lock_owned:
            count = build_once()
        else:
            try:
                with data_lock(scores_path.parent):
                    count = build_once()
            except DataLockBusyError as exc:
                print(
                    f"ERROR: данные заняты другим процессом ({exc.timeout_ms} мс); dashboard не обновлён.",
                    file=sys.stderr,
                )
                return 3
        print(f"Dashboard written: {output} ({count} records)")
    except Exception as exc:  # keep the previous dashboard.html intact
        print(f"ERROR: dashboard build failed: {exc}", file=sys.stderr)
        return 1
    return 0


def _write_atomic(output: Path, content: str) -> None:
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".dashboard.", suffix=".tmp", dir=str(output.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(content)
        os.replace(temporary, output)
    except Exception:
        try:
            os.unlink(temporary)
        except OSError:
            pass
        raise


if __name__ == "__main__":
    raise SystemExit(main())
