<div align="center">

<a href="https://github.com/mortvyyded/dsh-code-mentor"><img src="docs/banner.png" alt="Code Mentor — 检查代码、修复缺陷、理解原因"></a>

[![npm](https://img.shields.io/npm/v/dsh-code-mentor?style=flat-square&label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-code-mentor)
[![发布](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?style=flat-square&label=发布&color=4176e6)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
[![许可证](https://img.shields.io/github/license/mortvyyded/dsh-code-mentor?style=flat-square&color=22c55e)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.2-4176e6?style=flat-square)](#install)
[![docs](https://img.shields.io/badge/docs-EN%20%C2%B7%20RU%20%C2%B7%20ZH-f59e0b?style=flat-square)](docs/DETAIL.zh.md)

[English](README.md) · [Русский](README.ru.md) · **中文**

</div>

在 DeepSeek Harness 中检查代码、预览差异并应用选中的修改。也可以选择项目文件，获取带行号引用的只读审查报告。

<a id="install"></a>

## 快速开始

打开 **插件 → 添加插件**，输入 `dsh-code-mentor`。也可以在终端安装已发布的版本，然后重启 DSH。

```sh
dsh plugin --profile desktop add dsh-code-mentor
```

已在 **DSH 0.4.0-rc.2** 上测试。插件声明的 DSH 版本范围为 `^0.4.0-rc.1`。请配置好模型。只有独立 HTML 看板需要 Python 3.10+。

使用 Web 时将 `desktop` 替换为 `web`。本地安装时，请从[最新版本](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)下载 TGZ 文件，并用文件路径替换包名。[主分支](https://github.com/mortvyyded/dsh-code-mentor)可能包含尚未发布到 npm 的改动。

打开 **Code Mentor → 检查片段 → 含错误的示例 → 检查并修复**。应用前请核对修改。修改仅作用于编辑器中的副本，片段检查结果仅在编辑器中显示。

## 隐私与限制

- **本地扫描，明确选择。** 扫描器在本地读取符合条件的项目文件以生成文件列表和覆盖范围。只有选定的文件和你的任务会发送给所选的模型（默认使用 DSH 默认模型）。
- **额外请求需手动开启。** 严重问题复核可能会发送所选文件中的更多片段，并最多使用三次额外模型请求。引用匹配只核对证据与快照，不能替代测试。
- **工作区应保持私密。** 报告可能包含源代码片段；请保持工作区私密，并在发送可能含密钥的代码前检查所选文件。
- **AI 可能出错。** 请检查每一项建议的修改、问题和评分，并在依赖它们之前运行自己的测试。Code Mentor 不能替代测试或人工审查。

## 模型与推理强度

默认情况下，Code Mentor 使用 DSH 的默认模型和推理强度（Reasoning Effort）。在片段检查和项目审计中，你可以从 DSH 提供的实时目录中选择提供方、模型和推理强度，也可以继续继承 DSH 默认设置。个人选择会按片段或按项目分别保存在本地，切换项目不会覆盖其他偏好设置。

模型区块默认折叠为一行，显示实际选择；展开后可更改来源。选择“仅本次检查”或“仅本次审计”时，提供方、模型和推理强度只应用于当前一次运行，不会保存。检查结束后，面板恢复为已保存的选择或继承的 DSH 默认设置。

实际生效的选择会在启动前、检查进行中，以及报告、历史和已保存报告视图中显示。继承的设置会跟随之后对 DSH 默认值的修改；已保存的选择保持不变。如果保存的提供方、模型或推理强度不再可用，Code Mentor 会将其标记为不可用并在发送请求前停止，而不会悄悄替换成其他模型。每次检查在启动时固定选择，因此该次检查的所有模型调用（包括对严重问题的复核）都使用相同的提供方、模型和推理强度。偏好设置保存在项目的 `progress/model-preferences.json` 中（片段检查使用所选工作区）。

## 使用示例

版本 0.4.0 · 示例使用模拟数据和模型回复。新配置的历史记录为空。

### 应用前预览修改

![应用前预览修改](docs/editor-zh.png)

### 检查文件并查看已保存的报告

![检查文件并查看已保存的报告](docs/review-zh.png)

### 检查历史：评分、趋势与汇总卡片

![包含汇总卡片、评分趋势图和已保存检查的检查历史](docs/progress-zh.png)

<details>
<summary>其他语言的界面</summary>

![Русский](docs/editor-ru.png)

![English](docs/editor-en.png)

</details>

## 项目与工作区

在表单中直接选择项目文件夹即可审计项目。对于经常回顾的项目，可以创建 `~/.dsh/code-mentor/projects.md`，用表格列出绝对路径：

```markdown
| 项目 | 路径 |
| --- | --- |
| 示例 | D:/Projects/Example |
```

默认工作区为 `~/.dsh/code-mentor`。设置插件的 `workspacePath`（bundle 配置）可以复用已有的 Code Mentor 工作区。移动数据前请先备份该文件夹。

| 路径 | 用途 |
| --- | --- |
| `~/.dsh/code-mentor/projects.md` | 可选的项目快捷方式 |
| `~/.dsh/code-mentor/audits/` | Markdown 报告与快照元数据 |
| `~/.dsh/code-mentor/progress/` | 评分、操作状态与文件覆盖范围 |
| `~/.dsh/code-mentor/dashboard.html` | 可选的独立视图，通过 Python 重建 |

详见[配置与数据存储](docs/DETAIL.zh.md)。

## 语言

界面、AI 提示词、报告与审计输出以及错误消息均支持**英语、俄语和简体中文**，并跟随 DSH 的语言设置。切换语言时，已保存的文档保持原语言。独立的 Python 仪表盘和部分诊断消息目前仍为俄语。

文档：[English](docs/DETAIL.md) · [Русский](docs/DETAIL.ru.md) · [中文](docs/DETAIL.zh.md)

## 开发

克隆仓库，并在 PATH 中具备较新版本的 Node.js 和 Python 时运行 `npm test`。测试使用合成工作区。浏览器检查还需要 React 18、React DOM 18、Playwright Core 和专用的 Chromium headless shell。将 `CM_BROWSER_ENV` 设置为其 `node_modules` 目录，将 `CM_CHROMIUM_EXE` 设置为可执行文件。

```sh
npm test
node tests/browser-ui-0.3.1.mjs
node tests/real-server-headless.mjs
npm pack --ignore-scripts
```

包中包含插件和配套的仪表盘工具。个人报告、进度、凭据和浏览器配置文件不会被打包。

## 许可证

[MIT](LICENSE) © 2026 mortvyyded。适用于插件代码、提示词和文档。
