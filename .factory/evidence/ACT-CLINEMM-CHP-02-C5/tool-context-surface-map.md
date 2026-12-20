# W1 — Registration-to-consumer surface map (static production-path only)

No tool was executed, no endpoint was probed, no code from either harness was run. Every row below is a
pinned-object reading (OpenCode v2.6.6 bd15a6c2 tree 2ecf21f6; ClineMM clinemm-current 20a7e051 tree
05bc7738), read with `git cat-file` / `git grep <commit>` only.

## OpenCode v2.6.6 — tool registration

Single registration surface: `packages/core/src/plugin/internal.ts`
(blob e044377565d1567e2a556a14c0d693607c24be1a). It imports each `tool/plugin/*` plugin and installs the
corresponding `*.Plugin` into the runtime (e.g. `ReadTool.Plugin`, `ShellTool.Plugin`, `PatchTool.Plugin`,
`EditTool.Plugin`, `GlobTool.Plugin`, `GrepTool.Plugin`, `WebFetchTool.Plugin`, `WebSearchTool.Plugin`,
`WriteTool.Plugin`, `QuestionTool.Plugin`, `SessionSearchTools.Plugin`, `CodeModeAgentsPlugin`, …).

| Model-facing tool | Registration | Effect / consumer | Notes (pinned) |
| --- | --- | --- | --- |
| read | internal.ts | tool/plugin/read.ts 9c8d8e8c; tool/read-filesystem.ts b8e02d2b | paged (2000 lines / 50KB), directory listing, text/image/PDF, BinaryFileError, 20MB media ingest |
| write | internal.ts | tool/plugin/write.ts 09c3c474 | "Unable to write <path>" |
| edit | internal.ts | tool/plugin/edit.ts 390acafe | LF-view offset mapping for CRLF |
| patch | internal.ts | tool/plugin/patch.ts 963b691b + patch-grammar.txt 5aa41b0a | patchText required; empty patch rejected |
| glob | internal.ts | tool/plugin/glob.ts 55e4ba1e; tool/search.ts f634a19b | bounded() fetches limit+1 to report truncation |
| grep | internal.ts | tool/plugin/grep.ts e6339f49; ripgrep.ts 7ccd36b0 | MAX_LINE_CHARS 2000, MAX_SUBMATCHES 100, ToolOutput.MAX_BYTES |
| shell | internal.ts | tool/plugin/shell.ts 73d25197 | MAX_TIMEOUT_MS 10min foreground → moves to background; CODEMODE_MAX_TIMEOUT_MS 2h |
| webfetch | internal.ts | tool/plugin/webfetch.ts 74faaab1; tool/http-body.ts beaad385 | MAX_TIMEOUT_SECONDS 120, MAX_REDIRECTS 10, MAX_RESPONSE_BYTES=MAX_MARKDOWN_BYTES |
| websearch | internal.ts | tool/plugin/websearch.ts 76ba937c | own provider adapter + HTTP-status classification |
| question | internal.ts | tool/plugin/question.ts fc8491a7 | permission.assert → "Permission denied: question" |
| (Code Mode) | internal.ts | tool/runtime.ts 7e3920a8; packages/codemode/src/codemode/tool.ts 0e1b596e; tool/plugin/codemode-agents.ts 9ba52e6c | per-tool codemode descriptor; gated by flags.current().full_codemode.enabled |

Separate (non-`tool/plugin`) plugin packages:
- `packages/plugin-browser` — `src/index.ts` 3ef7c6b8 (`Plugin.define` id `opencode.browser`) registers
  session-scoped browser tools via `src/tools.ts` d9de4d74 (`ctx.tool`, `editor.namespace`). Plugin, not
  MCP transport.
- `packages/core/src/formatter.ts` a03ac7c1 + `config/plugin/formatter.ts` 95abb167 +
  `formatter/builtins.ts` c74c5434 — configured/builtin post-write formatter registry.
- `packages/core/src/plugin/provider/*` — provider plugins (incl. the native local providers under
  `provider/{local,ollama,lmstudio,vllm}.ts`, provider.ts REGISTRATION).

## OpenCode v2.6.6 — context surfaces

| Surface | Pinned object | Notes |
| --- | --- | --- |
| instruction discovery | instruction-discovery.ts ea384f20; session/instructions.ts 8d429377 | AGENTS.md, CLAUDE.md fallback |
| session assets / attachments | session/asset.ts 00a53110 | media bytes beside the reference |
| named references | reference.ts e436ddb9; config/plugin/reference.ts 4c8c3503 | |
| media limits | session/media-limit.ts fa455a98 | KINDS image/pdf/video/audio; provider media-limit error parsing |
| compaction | session/compaction.ts d9f068fc; session/context.ts 97e16f90; session/compaction-background.ts 511d58d9 | manual/auto/overflow trigger, keepID, RESERVED reserve, background summarizer |
| session search index | session/search-index.ts 6b2327f4 | SQLite FTS with triggers over session_search_source view |

## ClineMM clinemm-current — tool registration

`apps/vscode/src/sdk/vscode-runtime-builder.ts` (43381b55) registers host tools
(`createCodeIntelligenceTool`). The SDK default tool set is
`sdk/packages/core/src/extensions/tools/definitions.ts` (12317d03) and `runtime.ts` (81a56bc4
`BASE_TOOL_CATALOG` + `TOOL_NAME_TO_FLAG`).

| Model-facing tool | Registration | Effect / consumer | Notes (pinned) |
| --- | --- | --- | --- |
| read_files | definitions.ts | executors/file-read.ts 1808ae71; output-limits.ts 2168661b | array of per-file requests; tolerant alias union |
| search_codebase | definitions.ts | executors/search.ts 475b5f4b | regex `queries` array |
| run_commands | definitions.ts | executors/bash.ts 03a531dd; run-command-execution-controller.ts 7e0adee5; runtime/tools/tool-approval.ts 1867dd01 | approval authority in the host path |
| fetch_web_content | definitions.ts | executors/web-fetch.ts f75e0b21 | host fetch |
| apply_patch | definitions.ts | executors/apply-patch.ts feacaae4; apply-patch-parser.ts e81ac4d7 | |
| editor | definitions.ts | executors/editor.ts 53f60ff5; source-revision.ts 98019985 | create/insert/replace; OPTIONAL expected_revision |
| skills | definitions.ts | extensions/tools/team + skill tooling | out of scope here (C6) |
| ask_question / submit_and_exit | definitions.ts; schemas.ts 6b6f4270 | SdkController.ts 2ad38988 consumer | two distinct tools |
| code_intelligence (host) | vscode-runtime-builder.ts | apps/vscode/src/sdk/code-intelligence-tool.ts 4c5b2ea0 | LSP-backed definition/references/hover |

## ClineMM clinemm-current — context surfaces

| Surface | Pinned object | Notes |
| --- | --- | --- |
| instructions | core/context/instructions/user-instructions/cline-rules.ts 4be88868; sdk/packages/core/src/extensions/config/user-instruction-plugin.ts d581bfdc; agents/src/agent-runtime.ts 63487215 | instruction-composition provenance |
| attachments | extensions/context/compaction-shared.ts b27fbbe6; basic-compaction.ts 31050c3c; executors/file-read.ts 1808ae71 | typed content blocks |
| references | core/mentions/index.ts c5b29dc2 (parseMentions); services/workspace/mention-enricher.ts 9172c8ab | |
| compaction | extensions/context/compaction.ts e89bd076; sdk-compaction.ts 816d9644; sdk-compaction-coordinator.ts ea2c7bcf | prepare-turn seam + manual VS Code compaction |
| session search | sdk/packages/core/src/session/search/session-history-search.ts a2096a84; hub/server/hub-server-transport.ts 500d9a68 | FTS index |
| compaction policy shadow | apps/vscode/src/sdk/hep-compaction-shadow.ts 76424291; dogfood-feature-profile.ts fb952694; dogfood-feature-activation.ts 2f9ce83a | DEFAULT-OFF observer |
