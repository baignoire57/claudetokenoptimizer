<!-- CLAUDE_TOKEN_OPTIMIZER:BEGIN -->
# Context efficiency

Use the smallest sufficient context.

- Search first; read only relevant ranges.
- For large files, read the cached structural summary first when available.
- Read a large file completely only when the task truly requires its full exact content.
- Reuse unchanged content already read in the current session.
- Prefer focused tests, quiet modes, short tracebacks, bounded logs, and filtered command output.
- Preserve exact paths, symbols, commands, errors, values, decisions, constraints, completed work, and remaining work.
- Remove narration, greetings, repetition, obsolete logs, generated output, abandoned approaches, and unchanged pasted code.
- Keep `CLAUDE.md` durable, short, structured, and project-specific.

## Compaction policy

For manual and automatic compaction, produce a dense continuation summary in this order:

GOAL:
RULES:
STATE:
DONE:
CHANGED:
ERRORS:
TESTS:
TODO:
NEXT:

Omit empty sections. Use short technical fragments, not prose. Deduplicate repeated facts and repeated errors. Preserve exact file paths, symbols, commands, environment variables, ports, routes, hashes, error messages, numeric values, unresolved user decisions, and current blockers. Do not retain full logs or full unchanged files; retain only diagnostic excerpts and their source locations.
<!-- CLAUDE_TOKEN_OPTIMIZER:END -->
