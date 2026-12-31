# Changelog

All notable changes to this project are documented in this file.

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
