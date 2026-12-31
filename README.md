<div align="center">

<a href="https://github.com/mortvyyded/dsh-code-mentor"><img src="docs/banner.png" alt="Code Mentor — review code, fix bugs, understand why"></a>

[![npm](https://img.shields.io/npm/v/dsh-code-mentor?style=flat-square&label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-code-mentor)
[![release](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?style=flat-square&label=release&color=4176e6)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
[![license](https://img.shields.io/github/license/mortvyyded/dsh-code-mentor?style=flat-square&color=22c55e)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.1-4176e6?style=flat-square)](https://github.com/mortvyyded/dsh-code-mentor#requirements)
[![docs](https://img.shields.io/badge/docs-EN%20%C2%B7%20RU%20%C2%B7%20ZH-f59e0b?style=flat-square)](#languages)

**English** · [Русский](README.ru.md) · [中文](README.zh.md)

</div>

**Code Mentor turns DeepSeek Harness into a code workspace.** Paste a snippet, open a file or pick files from a project, preview fixes before they touch your code, get a structured audit with line references and coverage, and come back to your scores and weak topics later — all without leaving DSH.

It is not a separate IDE or another chat window. Code Mentor lives in a panel inside DeepSeek Harness, uses the model already selected in DSH, and keeps its notes, reports and progress in your local profile.

---

## ✨ Why Code Mentor

- **Review, fix and explain in one place.** Four actions on one snippet: *Check and fix*, *Check only*, *Explain code*, *Simplify and speed up*. Changes appear first as a preview and apply only inside the editor — the file on disk stays untouched.
- **Project audits with evidence, not guesswork.** Pick a folder, optionally narrow the task, select files and get findings split by severity with line references, a coverage map, the files actually reviewed and a suggested next step.
- **Reports you can re-check and compare.** Saved audits carry their author, rating source and snapshot links. Quote matching checks evidence against the snapshot, self-ratings are kept separate, and the audit quality view lets you compare executors and channels without mixing yourself into the average.
- **Progress that remembers what to revisit.** Reviews, average mentor and understanding scores, score history, weak topics, due topics and recent sessions — all driven by the same records the audit reports write.
- **Native to DSH.** Full interface and AI responses in **English, Russian and Chinese**, the DSH theme and the model selected in DSH. No extra runtime dependencies and no separate API key.
- **Local-first by design.** The workspace defaults to `~/.dsh/code-mentor`; the scanner lists files locally and sends only the selected files and task to your configured model. No telemetry.

## 🖼️ Gallery

> **Demo data notice.** Screenshots use the real plugin UI with mock fixtures (project "MailHub", sample history and a saved report) to show populated states. A new workspace starts empty and shows onboarding and empty states until you run your first review.

<img src="docs/editor-en.png" alt="Code Mentor snippet editor with a Python buggy sample" width="100%">

<p align="center"><sub><b>Code snippet</b> — pick a language, open a file or load the buggy sample, then check, fix, explain or simplify.</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/progress-en.png" alt="Code Mentor Progress tab with scores, score history and weak topics"></td>
<td width="50%"><img src="docs/review-en.png" alt="Code Mentor audit report with verdict, findings, coverage and rating"></td>
</tr>
<tr>
<td valign="top"><b>Progress</b> — due review, score history, weak topics and recent sessions in one view.</td>
<td valign="top"><b>Review selected files</b> — select files, run the audit, read the structured report and keep the rating with its source.</td>
</tr>
</table>

<details>
<summary><b>More screenshots — Русский · 中文</b></summary>
<br>
<table>
<tr>
<td width="50%"><img src="docs/editor-ru.png" alt="Редактор Code Mentor с примером на Python"><br><sub>Русский интерфейс — редактор</sub></td>
<td width="50%"><img src="docs/progress-zh.png" alt="Code Mentor 进度面板"><br><sub>中文界面 — 进度面板</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/review-ru.png" alt="Отчёт аудита Code Mentor"><br><sub>Русский интерфейс — отчёт аудита</sub></td>
<td width="50%"><img src="docs/review-zh.png" alt="Code Mentor 审查报告"><br><sub>中文界面 — 审查报告</sub></td>
</tr>
</table>
</details>

## 🧰 What you can do

| Workflow | What you get |
| --- | --- |
| **Check and fix** | Paste code or open a file, choose an action and review the proposed edits before applying them in the editor. |
| **Explain or simplify** | A block-by-block explanation of the code, or a proposal to simplify it while keeping its behavior. |
| **Review selected files** | A structured audit of selected project files: severity-ranked findings, line references, evidence, coverage and a suggested next step. Optional re-verification of severe findings can send more excerpts and use up to three extra model requests. |
| **Progress and ratings** | Saved audits by project, mentor and understanding scores, weak topics, due reviews, and an audit quality view where self-ratings are tracked separately. |

## 🚀 Quick start

**Requirements:** DeepSeek Harness Desktop or Web, a compatible profile with a configured model, and the plugin target `^0.4.0-rc.1`. Python 3.10+ is needed only for the optional standalone HTML dashboard.

**Install from npm (recommended):**

1. In DSH open **Plugins → Add plugin** and paste the package name: `dsh-code-mentor`
2. Or run the CLI command in a terminal and restart DSH:

```sh
dsh plugin --profile desktop add dsh-code-mentor
```

For DSH Web use `--profile web`. Package page: [npmjs.com/package/dsh-code-mentor](https://www.npmjs.com/package/dsh-code-mentor).

3. Open **Code Mentor** → **Code snippet** → **Buggy sample** → **Check and fix**. Review the preview, apply selected edits in the editor and run your own tests. The file on disk is not modified by the editor.

<details>
<summary><b>Other installation options</b></summary>

**GitHub.** In DSH open **Plugins → Add plugin** and paste the repository URL: `https://github.com/mortvyyded/dsh-code-mentor`.

**Release archive.** Download `dsh-code-mentor-0.3.6.tgz` from [Releases](https://github.com/mortvyyded/dsh-code-mentor/releases/latest) and install the local file:

```sh
dsh plugin --profile desktop add ./dsh-code-mentor-0.3.6.tgz
```

**Local clone.** Clone the repository, then in DSH open **Plugins → Add plugin** and paste the clone folder path.

</details>

## 🗂️ Projects and workspace

For project audits, choose a folder directly in the audit form. For projects you revisit, create `~/.dsh/code-mentor/projects.md` with a table of absolute paths:

```markdown
| Project | Path |
| --- | --- |
| Example | D:/Projects/Example |
```

The default workspace is `~/.dsh/code-mentor`. Set the plugin's `workspacePath` (bundle configuration) to reuse an existing Code Mentor workspace. Back up the folder before moving data.

| Path | Purpose |
| --- | --- |
| `~/.dsh/code-mentor/projects.md` | Optional project shortcuts |
| `~/.dsh/code-mentor/audits/` | Markdown reports and snapshot metadata |
| `~/.dsh/code-mentor/progress/` | Ratings, operation state and file coverage |
| `~/.dsh/code-mentor/dashboard.html` | Optional standalone view, rebuilt with Python |

See [Configuration and data storage](docs/DETAIL.md) for details.

## 🔐 Privacy and limits

- **Local scan, explicit selection.** The scanner reads eligible project files locally to build the file list and coverage. Only the selected files and your task are sent to the model configured in DSH.
- **Extra requests are opt-in.** Re-verification of severe findings can send additional excerpts from the selected files and use up to three extra model requests. Quote matching checks evidence against a snapshot — it does not replace tests.
- **Your workspace stays private.** Reports may contain excerpts from source files; keep the workspace private and review file selection before sending code that may contain secrets.
- **AI can make mistakes.** Review every proposed edit, finding and rating and run your own tests before relying on them. Code Mentor does not replace tests or human review.

## 🌍 Languages

The interface, AI prompts, report and audit output, and error messages are available in **English**, **Russian** and **Simplified Chinese**, following the language selected in DSH. Existing saved documents keep their original language when you switch. The standalone Python dashboard and some diagnostic messages remain Russian.

Docs: [English](docs/DETAIL.md) · [Русский](docs/DETAIL.ru.md) · [中文](docs/DETAIL.zh.md)

## 🛠️ Development

Clone the repository and run `npm test` with a current Node.js and Python on PATH. Tests use synthetic workspaces. Browser checks additionally require React 18, React DOM 18, Playwright Core and a dedicated Chromium headless shell. Set `CM_BROWSER_ENV` to their `node_modules` directory and `CM_CHROMIUM_EXE` to the executable.

```sh
npm test
node tests/browser-ui-0.3.1.mjs
npm pack --ignore-scripts
```

The package contains the plugin and companion dashboard tools. Personal reports, progress, credentials and browser profiles are excluded.

## 📄 License

[MIT](LICENSE) © 2026 mortvyyded. Covers the plugin code, prompts and documentation.
