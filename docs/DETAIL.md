# Code Mentor for DeepSeek Harness

Use **Code snippet** to review, explain or improve a single file. The editor only changes its own copy. Use **Review selected files** for a read-only project audit. Review references, check coverage and run your own tests.

## Workspace

The default path is `~/.dsh/code-mentor`. The plugin creates data folders when needed. An absolute `workspacePath` in the bundle configuration overrides the default. Choose a trusted directory. Custom workspaces use their own `tools/build_dashboard.py` for the standalone dashboard. To enable it, copy the bundled tools directory into your workspace.

- `projects.md` lists optional project shortcuts.
- `audits/` stores Markdown reports and snapshot metadata.
- `progress/` stores ratings, operation state and file coverage.
- `dashboard.html` is a separate local view generated with Python. The DSH Progress panel reads the underlying records directly.

Keep this directory private. Back up audits and progress together while DSH is closed. A report may contain excerpts from source files.

## Language

The plugin uses the DSH language. English, Russian and Chinese are available. Changing the language preserves existing documents and quotes. The standalone Python dashboard and some diagnostic messages use Russian.
