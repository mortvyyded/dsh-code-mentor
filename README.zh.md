<div align="center">

<img src="icon.svg" width="68" alt="">

# Code Mentor

**在 DeepSeek Harness 中检查代码片段、预览修改，或审计选定的文件。**

[![发布](https://img.shields.io/github/v/release/mortvyyded/dsh-code-mentor?color=2860ac&label=发布)](https://github.com/mortvyyded/dsh-code-mentor/releases/latest)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.1%20%5E-263348)
![语言](https://img.shields.io/badge/界面-English%20%2F%20Русский%20%2F%20中文-177757)

[English](README.md) · [Русский](README.ru.md) · **中文** · [下载](https://github.com/mortvyyded/dsh-code-mentor/releases/latest) · [问题反馈](https://github.com/mortvyyded/dsh-code-mentor/issues)

</div>

![带 Python 示例的 Code Mentor 代码片段编辑器](docs/editor-en.png)

## 功能

| 工作流 | 结果 |
| --- | --- |
| **检查与修复** | 打开文件或粘贴代码片段。查看建议的修改，并在编辑器中应用选定的编辑。 |
| **解释或简化** | 获取代码讲解，或在保持行为不变的前提下简化代码的建议。 |
| **检查所选文件** | 选择文件，可补充说明关注点，然后查看发现的问题、行号引用和覆盖范围。展开报告进行阅读，或复制报告的正式文本。 |
| **进度** | 按项目回顾已保存的审计并比较评分。自评分在审计质量中单独统计。 |

## 安装

使用 DeepSeek Harness，需具备兼容的 Desktop 或 Web 配置文件以及已配置的模型。该软件包面向 DSH `^0.4.0-rc.1`。可选的独立 HTML 仪表盘通过 `python` 使用 Python 3.10+。

1. 从 Releases 下载 **[dsh-code-mentor-0.3.3.tgz](https://github.com/mortvyyded/dsh-code-mentor/releases/download/v0.3.3/dsh-code-mentor-0.3.3.tgz)**。在下载目录中打开终端。
2. 关闭 DSH Desktop 并运行以下命令。对于 DSH Web，将 `desktop` 替换为 `web`。

```sh
dsh plugin --profile desktop add ./dsh-code-mentor-0.3.3.tgz
```

该包尚未发布到 npm，因此 `dsh plugin add dsh-code-mentor` 找不到它。也可以直接从 GitHub 安装：`dsh plugin --profile desktop add https://github.com/mortvyyded/dsh-code-mentor`。

3. 启动 DSH 并打开 **Code Mentor**。选择 **含错误的示例**（Buggy sample）→ **检查并修复**（Check and fix）。应用前请先查看修改。编辑器不会改动磁盘上的原始文件。

## 项目审计

在审计表单中选择一个文件夹。对于经常使用的项目，创建 `~/.dsh/code-mentor/projects.md`，其中包含绝对路径表格。

```markdown
| 项目 | 路径 |
| --- | --- |
| 示例 | D:/Projects/Example |
```

默认工作区为 `~/.dsh/code-mentor`。设置插件的 `workspacePath` 可复用现有的 Code Mentor 工作区。移动数据前请先备份该文件夹。[配置与数据存储](docs/DETAIL.zh.md)

**隐私。** 扫描器在本地读取符合条件的文件以生成列表。选定的代码和任务会发送给 DSH 中配置的模型。可选的验证可能发送所选文件中的更多片段，并最多使用三次额外请求。请先检查所选内容是否包含密钥。引文匹配会将证据与快照进行核对。在依赖某项结论之前，请自行运行测试。

## 开发

克隆仓库，并在 PATH 中具有较新版本的 Node.js 和 Python 时运行 `npm test`。测试使用合成工作区。浏览器检查还需要 React 18、React DOM 18、Playwright Core 和专用的 Chromium headless shell。将 `CM_BROWSER_ENV` 设置为其 node_modules 目录，将 `CM_CHROMIUM_EXE` 设置为可执行文件。

```sh
npm test
node tests/browser-ui-0.3.1.mjs
npm pack --ignore-scripts
```

该软件包包含插件和配套的仪表盘工具。个人报告、进度、凭据和浏览器配置文件不会被包含在内。
