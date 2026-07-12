# Claude Token Optimizer

A companion VS Code extension for [Claude Code](https://claude.com/claude-code) that reduces token usage and gives you live visibility into context, cost and latency — without changing how you work.

It plugs into Claude Code's native **hooks** and **status line**, so there is no proxy, no interception of the Anthropic API, and nothing to run separately. Install it once and Claude Code becomes measurably leaner on context.

> **Version:** 0.3.0 · **License:** MIT · Works locally and over **VS Code Remote SSH**.

---

## Why

Long Claude Code sessions quietly waste tokens: whole large files get re-read, verbose command output floods the context window, the same unchanged file is read again a few turns later, and compaction summaries drop the details you actually needed.

Claude Token Optimizer addresses each of these at the source, using mechanisms Claude Code already exposes — so the behavior is transparent and reversible.

## What it does

- **Optimized global `CLAUDE.md`** — installs a compact, structured context-efficiency policy and a deterministic compaction format (`GOAL / RULES / STATE / DONE / CHANGED / ERRORS / TESTS / TODO / NEXT`) into a managed block of your global `CLAUDE.md`.
- **Native auto-compaction** — ensures Claude Code's built-in auto-compaction stays enabled.
- **Bash-output compaction** — rewrites successful `Bash` output before Claude receives it (via `PostToolUse.updatedToolOutput`): collapses repeated lines, drops progress-bar noise, and keeps errors, warnings and test results.
- **Repeated-read detector** — blocks a full re-read of a file that was already read completely and is unchanged (by hash) within a configurable time window.
- **Large-file guard** — blocks direct full reads above a size threshold and points Claude to a search, a ranged read, or a cached summary. Includes an explicit temporary bypass for the rare cases where a full read is genuinely required.
- **Hash-based summary cache** — builds structural summaries of large text / code / SQL / JSON / Markdown files, keyed by content hash, and reuses them until the file changes.
- **Live status line** — context %, input/output tokens, cache reads, estimated session cost, and API vs. non-API duration, updated in real time.
- **Context Analyzer** — a panel built from live session data and hook statistics: controlled docs, largest files, blocked bytes, output characters removed, repeated reads stopped, compactions observed, and per-tool execution time.

## How it works

The extension is a thin installer plus two small runtime scripts. On activation (or via **Install / Repair**) it:

1. Copies `context-guard.js` and `statusline.js` into `~/.claude/claude-token-optimizer/`.
2. Registers a managed set of hooks in `~/.claude/settings.json` (`PreToolUse`, `PostToolUse`, `PreCompact`, `PostCompact`, `Stop`, …). Every hook it owns is tagged, so it can be cleanly updated or removed.
3. Injects its context-efficiency policy into a marked block of `~/.claude/CLAUDE.md`.
4. Installs the status line and exports its configuration as `CTO_*` environment variables.

All writes are **atomic** and **idempotent** — re-running Install / Repair is always safe, and **Uninstall** removes every managed block, hook, env var, status line and cache file.

Statistics are stored as plain JSONL (`stats.jsonl`) and a JSON summary index — no database, nothing leaves your machine.

> **Note:** This extension does **not** intercept raw Anthropic API requests. Prompt rewriting before submission is deliberately reserved for a future phase. It also surfaces API duration and tool time honestly and does **not** label idle wall-time as "thinking," because Claude Code does not expose a separate hidden thinking duration.

## Commands

Open the Command Palette (`Ctrl/Cmd+Shift+P`):

| Command | Description |
|---|---|
| **Claude Token Optimizer: Install / Repair** | Install or re-apply hooks, status line and `CLAUDE.md` policy. |
| **Claude Token Optimizer: Show Status** | Quick live context %, tokens and cost. |
| **Claude Token Optimizer: Analyze Context** | Open the Context Analyzer panel. |
| **Claude Token Optimizer: Build / Refresh Summary Cache** | Build hash-based structural summaries for large files. |
| **Claude Token Optimizer: Clear Summary Cache** | Remove all cached summaries. |
| **Claude Token Optimizer: Toggle Full Large-File Reads** | Temporarily allow complete reads of large files. |
| **Claude Token Optimizer: Uninstall** | Remove everything the extension installed. |

## Settings

All settings live under `claudeTokenOptimizer.*`:

| Setting | Default | Description |
|---|---|---|
| `autoInstall` | `true` | Install/repair on activation. |
| `maxReadBytes` | `120000` | Block direct reads above this size. |
| `blockLargeReads` | `true` | Enable the large-file read guard. |
| `guardVerboseCommands` | `true` | Block obviously unbounded verbose commands. |
| `maxBashOutputLines` | `300` | Recommended max lines for large-output commands. |
| `compactBashOutput` | `true` | Compact successful Bash output before Claude sees it. |
| `maxCompactedOutputLines` | `220` | Max lines kept after compaction. |
| `detectRepeatedReads` | `true` | Block repeated unchanged full-file reads. |
| `repeatedReadWindowMinutes` | `30` | Window for repeated-read detection. |
| `summaryCacheEnabled` | `true` | Use hash-based cached summaries for large files. |
| `analysisLargeFileBytes` | `250000` | Size at which files are reported/summarized. |
| `analysisMaxFiles` | `5000` | Max workspace files inspected per analysis. |
| `autoCompactEnabled` | `true` | Keep native auto-compaction enabled. |
| `installStatusLine` | `true` | Install the live status line. |
| `contextWarningPercent` | `75` | Context % at which the status line warns. |
| `fullReadBypass` | `false` | Temporarily allow complete large-file reads (prefer the toggle command). |

## Install

### From a packaged VSIX

```bash
npm install
npm run compile
npm run package        # produces claude-token-optimizer-0.3.0.vsix
```

Then in VS Code: **Extensions → ⋯ → Install from VSIX…**, or:

```bash
code --install-extension claude-token-optimizer-0.3.0.vsix
```

After installing, run **Claude Token Optimizer: Install / Repair** (or just restart Claude Code — it auto-installs on activation), then **restart Claude Code** so the new hooks and status line take effect.

### Remote SSH

Install the VSIX in the **remote** window so the hooks land in the remote `~/.claude/`.

## Project layout

```
claudetokenoptimizer/
├── src/extension.ts              # installer, commands, Context Analyzer, summary cache
├── resources/
│   ├── hooks/context-guard.js    # PreToolUse/PostToolUse guard + Bash-output compaction
│   ├── statusline.js             # live status line renderer
│   └── CLAUDE.block.md           # managed context-efficiency + compaction policy
├── package.json                  # commands, settings, activation
├── tsconfig.json
└── LICENSE                       # MIT
```

## Uninstall

Run **Claude Token Optimizer: Uninstall**. It restores your `CLAUDE.md`, removes the managed hooks, `CTO_*` env vars and status line from `settings.json`, and deletes `~/.claude/claude-token-optimizer/`.

## License

[MIT](LICENSE) © 2026 Olivier Mathieu
