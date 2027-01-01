# Changelog

All notable changes to this project are documented in this file.

## [0.4.0] — 2027-01-02

### Added

- Choose a provider, model and Reasoning Effort from the live DSH catalogue in snippet check and project audit, or inherit the DSH defaults.
- The model block collapses to a compact line with the effective selection and expands when you need to change it.
- A one-time selection (`For this check only` / `For this audit only`) applies a provider, model and Reasoning Effort to a single run without saving; the panel returns to the saved or inherited choice afterwards.
- Save preferences per project or for fragments in `progress/model-preferences.json`. Saved choices survive project switches and are not overwritten by changes to the DSH default.
- Show the effective model and Reasoning Effort before launch, while a check is running, and in report headers, history and the saved report view. Reports record the selection source and reasoning effort source.
- Localized model settings for English, Russian and Chinese.

### Fixed

- A removed provider, model or unsupported effort is reported as unavailable before any request is sent, instead of falling back silently. Each check freezes its selection, including re-verification requests.
- Model settings are re-checked by the server before every request: a change made in another tab, or a saved preference that differs from the one the user confirmed, stops the launch with a retry prompt and no model call.
- A damaged saved preference blocks only its own scope and offers an explicit reset; other scopes stay intact. Missing preferences still inherit the DSH defaults.
- A malformed preference store (missing or unsupported `version`, or a non-object `scopes`) is reported as an error with HTTP 503 on model settings and launch routes instead of being treated as empty settings, rewritten, or used to call a model. A missing file still inherits the DSH defaults, and damaged entries of individual scopes remain isolated.
- The published npm package includes every runtime module, and a regression test imports the real packed tarball outside the checkout.
- The project-audit test uses a portable absolute path so it passes on Linux as well as Windows.

### Known limitation

- Strict evidence verification can leave a correct finding unconfirmed (a "needs check" or partial result) when complete evidence or a valid re-verification decision is unavailable. Such findings remain visible with their reasons and quotes, but are not presented as confirmed.

## [0.3.7] — 2026-12-31

### Changed

- Combine validated batches locally, removing the redundant synthesis request. Large audits run up to two batches concurrently and revert to sequential processing on retries.
- Separate received, accepted, rejected and missing review decisions. Copy findings with IDs, sources and review context from both current and previous reports.

### Fixed

- A successful multi-batch audit keeps its final report after the last batch.
- History restores check scores, the trend chart and summary cards, separate from learning statistics.
- Duplicate finding cards no longer appear after re-verification or report copying.

## [0.3.6] — 2026-12-31

### Changed

- History separates saved file checks from learning sessions. Audit quality opens on demand. The chart and study metrics use learning records only.
- Check files uses the full panel until a report opens. Selection totals sit beside the launch controls. Keyboard navigation and larger touch targets improve file selection.
- Updated all three guides, UI examples and screenshots for DSH 0.4.0-rc.2. Added Windows CI for Node, browser and HTTP integration tests.

### Fixed

- The plugin declares DSH's locale service and follows the selected language. A browser fallback supports English, Russian and Simplified Chinese.
- Missing or disputed report links lead to project history. Recovery warnings remain visible in both history views, including empty states.
- Long paths no longer overlap on touch screens. History explains which results are saved.
- Browser checks now open Learning explicitly. Dictionary checks accept Windows and Unix line endings.

## [0.3.5] — 2026-12-31

### Fixed

- Long project audits now send an SSE comment every 15 seconds while the connection is open. This keeps the Desktop HTTP proxy active during silent model calls without adding findings, changing batch size or issuing extra model requests.
- Heartbeats stop on disconnect and on completion. When the response stream is blocked, the timer skips the write.
- Added regression tests for delayed multi-batch responses, disconnects, backpressure and completion.

## [0.3.4] — 2026-12-31

### Added

- MIT license (`LICENSE`, `license` in `package.json`).
- Redesigned GitHub landing page with banner, npm/release/license badges, gallery and clearer install, privacy, workspace and development guides in English, Russian and Chinese.
- New localized screenshots (editor, progress, audit report) and a social preview image.

### Changed

- Published to npm as `dsh-code-mentor@0.3.4`; README installation instructions now use `dsh-code-mentor` from npm (GitHub, release archive and local clone remain as alternatives).
- `screenshots.json` now lists eight localized screenshots for the dsh-market listing.

## [0.3.3] — 2026-12-31

### Added

- Simplified Chinese (`zh`) interface: full UI dictionary, localized date/number formatting, `locale/zh.json`, and Chinese AI prompts, reports, audit/evidence output and error messages.
- Simplified Chinese documentation: `README.zh.md` and `docs/DETAIL.zh.md`; language links and badges in all READMEs.
- `icon-180.png` raster icon and `screenshots.json` for the dsh-market listing.

### Changed

- Package version bumped to 0.3.3; package metadata updated for public distribution (description, keywords, bugs).
