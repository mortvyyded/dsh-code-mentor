<div align="center">

<a href="https://github.com/mortvyyded/dsh-code-mentor"><img src="docs/banner.png" alt="Code Mentor — 检查代码、修复缺陷、理解原因"></a>

[![npm](https://img.shields.io/npm/v/dsh-code-mentor?style=flat-square&label=npm&color=cb3837)](https://www.npmjs.com/package/dsh-code-mentor)
[![发布](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?style=flat-square&label=发布&color=4176e6)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
[![许可证](https://img.shields.io/github/license/mortvyyded/dsh-code-mentor?style=flat-square&color=22c55e)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.1-4176e6?style=flat-square)](https://github.com/mortvyyded/dsh-code-mentor#要求)
[![文档](https://img.shields.io/badge/docs-EN%20%C2%B7%20RU%20%C2%B7%20ZH-f59e0b?style=flat-square)](#语言)

[English](README.md) · [Русский](README.ru.md) · **中文**

</div>

**Code Mentor 把 DeepSeek Harness 变成一个代码工作区。** 粘贴代码片段、打开文件或挑选项目文件，先预览再应用修复，获得带行号引用和覆盖范围的结构化审计报告，稍后还能回顾评分与薄弱主题——全程无需离开 DSH。

它不是独立的 IDE，也不是另一个聊天窗口。Code Mentor 以面板形式嵌入 DeepSeek Harness，使用 DSH 中已选择的模型，并把笔记、报告和进度保存在本地配置中。

---

## ✨ 为什么选择 Code Mentor

- **检查、修复与讲解集于一处。** 针对同一段代码提供四个动作：*检查并修复*、*仅检查*、*讲解代码*、*简化并提速*。修改会先以预览呈现，并且只应用于编辑器内——磁盘上的原文件保持不变。
- **有证据的项目审计。** 选择文件夹，可补充关注点，再挑选文件，即可得到按严重程度排列的问题、行号引用、覆盖范围、实际审查的文件列表以及建议的下一步。
- **可复查、可比较的报告。** 已保存的审计带有执行者、评分来源和快照关联。引用匹配会将证据与快照核对，自评分单独统计；审计质量视图让你按执行者和渠道比较，而不会把自己混入平均值。
- **会记住薄弱点的进度面板。** 复习次数、导师与理解平均分、评分历史、薄弱主题、到期复习和最近会话——全部由审计报告写入的同一批记录生成。
- **原生适配 DSH。** 界面和 AI 输出完整支持**英语、俄语和简体中文**，跟随 DSH 主题和 DSH 中选定的模型。没有额外的运行时依赖，也不需要单独的 API 密钥。
- **默认本地优先。** 工作区默认为 `~/.dsh/code-mentor`；扫描器在本地生成文件列表，只把选中的文件和任务发送给已配置的模型。无遥测。

## 🖼️ 截图

> **演示数据说明。** 截图使用真实插件界面和模拟数据（项目“MailHub”、示例历史记录和已保存报告）来展示有内容时的状态。新的工作区初始为空，在完成第一次检查前会显示引导和空状态。

<img src="docs/editor-zh.png" alt="带含错误示例的 Code Mentor 代码片段编辑器" width="100%">

<p align="center"><sub><b>代码片段</b> — 选择语言、打开文件或加载含错误的示例，然后检查、修复、讲解或简化。</sub></p>

<table>
<tr>
<td width="50%"><img src="docs/progress-zh.png" alt="Code Mentor 进度面板：评分、评分历史和薄弱主题"></td>
<td width="50%"><img src="docs/review-zh.png" alt="Code Mentor 审查报告：结论、问题、覆盖范围和评分"></td>
</tr>
<tr>
<td valign="top"><b>进度</b> — 到期复习、评分历史、薄弱主题和最近复习一目了然。</td>
<td valign="top"><b>检查所选文件</b> — 选择文件、运行审计、阅读结构化报告，并连同来源保存评分。</td>
</tr>
</table>

<details>
<summary><b>更多截图 — English · Русский</b></summary>
<br>
<table>
<tr>
<td width="50%"><img src="docs/editor-en.png" alt="Code Mentor snippet editor with a Python example"><br><sub>English interface — 代码片段编辑器</sub></td>
<td width="50%"><img src="docs/progress-ru.png" alt="Панель прогресса Code Mentor"><br><sub>Русский интерфейс — 进度面板</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/review-en.png" alt="Code Mentor audit report"><br><sub>English interface — 审查报告</sub></td>
<td width="50%"><img src="docs/review-ru.png" alt="Отчёт аудита Code Mentor"><br><sub>Русский интерфейс — 审查报告</sub></td>
</tr>
</table>
</details>

## 🧰 功能

| 工作流 | 你将获得 |
| --- | --- |
| **检查并修复** | 粘贴代码或打开文件，选择动作并在编辑器中应用前查看建议的修改。 |
| **讲解或简化** | 按语义块讲解代码，或在保持行为不变的前提下提出简化方案。 |
| **检查所选文件** | 针对选定项目文件的结构化审计：按严重程度排列的问题、行号引用、证据、覆盖范围和建议的下一步。可选的严重问题复核会发送更多片段，并最多使用三次额外模型请求。 |
| **进度与评分** | 按项目保存的审计、导师与理解评分、薄弱主题、到期复习，以及将自评分单独统计的审计质量视图。 |

## 🚀 快速开始

**要求：** DeepSeek Harness 桌面版或 Web 版、带有已配置模型的兼容配置，以及插件目标版本 `^0.4.0-rc.1`。只有可选的独立 HTML 仪表盘需要 Python 3.10+。

**从 npm 安装（推荐）：**

1. 在 DSH 中打开 **插件 → 添加插件**，粘贴包名：`dsh-code-mentor`
2. 或在终端运行以下命令并重启 DSH：

```sh
dsh plugin --profile desktop add dsh-code-mentor
```

DSH Web 请使用 `--profile web`。包主页：[npmjs.com/package/dsh-code-mentor](https://www.npmjs.com/package/dsh-code-mentor)。

3. 打开 **Code Mentor** → **代码片段** → **含错误的示例** → **检查并修复**。先查看预览，再在编辑器中应用选定的修改并运行自己的测试。编辑器不会改动磁盘上的文件。

<details>
<summary><b>其他安装方式</b></summary>

**GitHub。** 在 DSH 中打开 **插件 → 添加插件**，粘贴仓库地址：`https://github.com/mortvyyded/dsh-code-mentor`。

**发布归档。** 从 [Releases](https://github.com/mortvyyded/dsh-code-mentor/releases/latest) 下载 `dsh-code-mentor-0.3.6.tgz`，然后安装本地文件：

```sh
dsh plugin --profile desktop add ./dsh-code-mentor-0.3.6.tgz
```

**本地克隆。** 克隆仓库后，在 DSH 中打开 **插件 → 添加插件**，粘贴克隆目录路径。

</details>

## 🗂️ 项目与工作区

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

## 🔐 隐私与限制

- **本地扫描，明确选择。** 扫描器在本地读取符合条件的项目文件以生成文件列表和覆盖范围。只有选定的文件和你的任务会发送给 DSH 中配置的模型。
- **额外请求需手动开启。** 严重问题复核可能会发送所选文件中的更多片段，并最多使用三次额外模型请求。引用匹配只核对证据与快照，不能替代测试。
- **工作区应保持私密。** 报告可能包含源代码片段；请保持工作区私密，并在发送可能含密钥的代码前检查所选文件。
- **AI 可能出错。** 请检查每一项建议的修改、问题和评分，并在依赖它们之前运行自己的测试。Code Mentor 不能替代测试或人工审查。

## 🌍 语言

界面、AI 提示词、报告与审计输出以及错误消息均支持**英语、俄语和简体中文**，并跟随 DSH 的语言设置。切换语言时，已保存的文档保持原语言。独立的 Python 仪表盘和部分诊断消息目前仍为俄语。

文档：[English](docs/DETAIL.md) · [Русский](docs/DETAIL.ru.md) · [中文](docs/DETAIL.zh.md)

## 🛠️ 开发

克隆仓库，并在 PATH 中具备较新版本的 Node.js 和 Python 时运行 `npm test`。测试使用合成工作区。浏览器检查还需要 React 18、React DOM 18、Playwright Core 和专用的 Chromium headless shell。将 `CM_BROWSER_ENV` 设置为其 `node_modules` 目录，将 `CM_CHROMIUM_EXE` 设置为可执行文件。

```sh
npm test
node tests/browser-ui-0.3.1.mjs
npm pack --ignore-scripts
```

包中包含插件和配套的仪表盘工具。个人报告、进度、凭据和浏览器配置文件不会被打包。

## 📄 许可证

[MIT](LICENSE) © 2026 mortvyyded。适用于插件代码、提示词和文档。
