<div align="center">

<img src="icon.svg" width="68" alt="">

# Code Mentor

**Review a snippet, preview a fix, or audit selected files in DeepSeek Harness.**

[![Release](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?color=2860ac&label=release)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.1%20%5E-263348)
![Languages](https://img.shields.io/badge/interface-English%20%2F%20Русский%20%2F%20中文-177757)

**English** · [Русский](README.ru.md) · [中文](README.zh.md) · [Download](https://github.com/mortvyyded/dsh-code-mentor/releases/latest) · [Report an issue](https://github.com/mortvyyded/dsh-code-mentor/issues)

</div>

![Code Mentor snippet editor with a Python example](docs/editor-en.png)

## What you can do

| Workflow | Result |
| --- | --- |
| **Check and fix** | Open a file or paste a snippet. Review the proposed changes and apply selected edits in the editor. |
| **Explain or simplify** | Get a walkthrough of the code or a proposal to simplify it while preserving its behavior. |
| **Review selected files** | Pick files, optionally describe a concern, then inspect findings, line references and coverage. Expand a report for reading or copy its official text. |
| **Progress** | Revisit saved audits by project and compare ratings. Self-ratings are tracked separately in audit quality. |

## Install

Use DeepSeek Harness with a compatible Desktop or Web profile and a configured model. The package targets DSH `^0.4.0-rc.1`. The optional standalone HTML dashboard uses Python 3.10+ via `python`.

1. Download **[dsh-code-mentor-0.3.3.tgz](https://github.com/mortvyyded/dsh-code-mentor/releases/download/v0.3.3/dsh-code-mentor-0.3.3.tgz)** from Releases. Open a terminal in the download directory.
2. Close DSH Desktop and run the following command. For DSH Web, replace `desktop` with `web`.

```sh
dsh plugin --profile desktop add ./dsh-code-mentor-0.3.3.tgz
```

The package is not published to npm, so `dsh plugin add dsh-code-mentor` will not find it. You can install directly from GitHub instead: `dsh plugin --profile desktop add https://github.com/mortvyyded/dsh-code-mentor`.

3. Start DSH and open **Code Mentor**. Select **Buggy sample** → **Check and fix**. Review changes before applying them. The editor leaves the original file on disk untouched.

## Project audits

Choose a folder in the audit form. For regularly used projects, create `~/.dsh/code-mentor/projects.md` with a table of absolute paths.

```markdown
| Project | Path |
| --- | --- |
| Example | D:/Projects/Example |
```

The default workspace is `~/.dsh/code-mentor`. Set the plugin’s `workspacePath` to reuse an existing Code Mentor workspace. Back up that folder before moving data. [Configuration and data storage](docs/DETAIL.md)

**Privacy.** The scanner reads eligible files locally to build the list. The selected code and task go to the model configured in DSH. Optional verification can send more excerpts from selected files and use up to three extra requests. Review the selection for secrets first. Quote matching checks evidence against a snapshot. Run your own tests before relying on a finding.

## Development

Clone the repository and run `npm test` with a current Node.js and Python on PATH. Tests use synthetic workspaces. Browser checks additionally require React 18, React DOM 18, Playwright Core and a dedicated Chromium headless shell. Set `CM_BROWSER_ENV` to their node_modules directory and `CM_CHROMIUM_EXE` to the executable.

```sh
npm test
node tests/browser-ui-0.3.1.mjs
npm pack --ignore-scripts
```

The package contains the plugin and companion dashboard tools. Personal reports, progress, credentials and browser profiles are excluded.
