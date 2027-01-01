<div align="center">

<a href="https://github.com/mortvyyded/dsh-code-mentor"><img src="docs/banner.png" alt="Code Mentor — review code, fix bugs, understand why"></a>

[![npm](https://img.shields.io/npm/v/dsh-code-mentor?style=flat-square&label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-code-mentor)
[![release](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?style=flat-square&label=release&color=4176e6)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
[![license](https://img.shields.io/github/license/mortvyyded/dsh-code-mentor?style=flat-square&color=22c55e)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.2-4176e6?style=flat-square)](#install)
[![docs](https://img.shields.io/badge/docs-EN%20%C2%B7%20RU%20%C2%B7%20ZH-f59e0b?style=flat-square)](docs/DETAIL.md)

**English** · [Русский](README.ru.md) · [中文](README.zh.md)

</div>

Review a snippet, preview the diff and apply selected edits in DeepSeek Harness. For a project, choose files and get a read-only audit with line references.

<a id="install"></a>

## Quick start

In **Plugins → Add plugin**, enter `dsh-code-mentor`. Or install the latest published package from a terminal and restart DSH.

```sh
dsh plugin --profile desktop add dsh-code-mentor
```

Tested on **DSH 0.4.0-rc.2**. The package targets `^0.4.0-rc.1`. Use a profile with a configured model. Python 3.10+ is optional for the standalone dashboard.

For Web, replace `desktop` with `web`. The [latest release](https://github.com/mortvyyded/dsh-code-mentor/releases/latest) includes a local installer package. Use its actual filename in place of the package name. [Source on main](https://github.com/mortvyyded/dsh-code-mentor) may be ahead of npm.

Open **Code Mentor → Check snippet → Buggy sample → Check and fix**. Inspect each change before applying it. Only the editor copy changes. Snippet results stay in the editor.

## Privacy and limits

- **Local scan, explicit selection.** The scanner reads eligible project files locally to build the file list and coverage. Only the selected files and your task are sent to the selected model (by default, the DSH default model).
- **Extra requests are opt-in.** Re-verification of severe findings can send additional excerpts from the selected files and use up to three extra model requests. Quote matching checks evidence against a snapshot — it does not replace tests.
- **Your workspace stays private.** Reports may contain excerpts from source files; keep the workspace private and review file selection before sending code that may contain secrets.
- **AI can make mistakes.** Review every proposed edit, finding and rating and run your own tests before relying on them. Code Mentor does not replace tests or human review.

## Model and Reasoning Effort

By default, Code Mentor uses the DSH default model and Reasoning Effort. In snippet check and project audit you can choose a provider, model and Reasoning Effort from the live catalogue provided by DSH, or keep inheriting the DSH defaults. Individual choices are stored locally for fragments or separately for each project, so switching projects does not overwrite other preferences.

The model block starts collapsed as one line with the effective selection; expand it to change the source. Choosing **For this check only** or **For this audit only** applies a provider, model and Reasoning Effort to a single run without saving them. When the check ends, the panel returns to the saved or inherited choice.

The effective selection is shown before launch, while a check is running, and in reports, history and the saved report view. Inherited settings follow later changes to the DSH default; saved choices stay unchanged. If a saved provider, model or effort is no longer available, Code Mentor marks it as unavailable and stops before sending the request instead of silently substituting another model. Each check freezes its selection at launch, so all model calls of that check, including re-verification of severe findings, use the same provider, model and effort. Preferences are kept in the project's `progress/model-preferences.json` (or the selected workspace for fragments).

## See it in action

Version 0.4.0 · Synthetic data and simulated model responses. A new profile starts empty.

### Preview a fix before applying it

![Preview a fix before applying it](docs/editor-en.png)

### Check files and inspect the saved report

![Check files and inspect the saved report](docs/review-en.png)

### History: scores, trends and summary cards

![History with summary cards, a score chart and saved checks](docs/progress-en.png)

<details>
<summary>Other interface languages</summary>

![Русский](docs/editor-ru.png)

![中文](docs/editor-zh.png)

</details>

## Projects and workspace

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

## Languages

The interface, AI prompts, report and audit output, and error messages are available in **English**, **Russian** and **Simplified Chinese**, following the language selected in DSH. Existing saved documents keep their original language when you switch. The standalone Python dashboard and some diagnostic messages remain Russian.

Docs: [English](docs/DETAIL.md) · [Русский](docs/DETAIL.ru.md) · [中文](docs/DETAIL.zh.md)

## Development

Clone the repository and run `npm test` with a current Node.js and Python on PATH. Tests use synthetic workspaces. Browser checks additionally require React 18, React DOM 18, Playwright Core and a dedicated Chromium headless shell. Set `CM_BROWSER_ENV` to their `node_modules` directory and `CM_CHROMIUM_EXE` to the executable.

```sh
npm test
node tests/browser-ui-0.3.1.mjs
node tests/real-server-headless.mjs
npm pack --ignore-scripts
```

The package contains the plugin and companion dashboard tools. Personal reports, progress, credentials and browser profiles are excluded.

## License

[MIT](LICENSE) © 2026 mortvyyded. Covers the plugin code, prompts and documentation.
