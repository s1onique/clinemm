# W2 — 21-row cohort mapping (existing IDs only; no new IDs added)

Admission cohort: 21 existing UNQUALIFIED IDs — 13 Tools + 8 Context. No new IDs were added to the
catalogue (row count stayed 97); materially independent in-domain features were recorded as reopens /
adoption leads, not minted as new IDs.

## C5-A — Files, mutation and semantic navigation (7 rows)

| ID | Disposition | Intent | Pin-bound anchors / evidence | Material reopen or limit |
| --- | --- | --- | --- | --- |
| tool.read | PARTIAL_OVERLAP | KEEP | OC read.ts 9c8d8e8c + read-filesystem.ts b8e02d2b (2000 lines / 50KB, offset/limit + `next` cursor, binary rejected, MEDIA_MIMES); CM executors/file-read.ts 1808ae71 + output-limits.ts 2168661b | CM directory acceptance in read_files (reopen) |
| tool.glob | OPENCODE_ONLY | ADOPT | OC glob.ts 55e4ba1e + tool/search.ts f634a19b (`bounded` limit+1) | CM has no glob tool (negative search) |
| tool.grep | PARTIAL_OVERLAP | KEEP | OC grep.ts e6339f49 + ripgrep.ts 7ccd36b0 (MAX_LINE_CHARS 2000, MAX_SUBMATCHES 100); CM executors/search.ts 475b5f4b (regex `queries` array) | backend vs model-visible contract; binary handling |
| tool.write | PARTIAL_OVERLAP | KEEP | OC write.ts 09c3c474; CM executors/editor.ts 53f60ff5 (create/insert/replace, optional expected_revision) | no universal revision-protection claim |
| tool.patch | PARTIAL_OVERLAP | KEEP | OC patch.ts 963b691b + patch-grammar.txt 5aa41b0a; CM executors/apply-patch.ts feacaae4 + parser e81ac4d7 | multi-file atomicity only if established |
| tool.formatters | OPENCODE_ONLY | ADAPT | OC formatter.ts a03ac7c1 + config/plugin/formatter.ts 95abb167 + formatter/builtins.ts c74c5434 | CM has no configured formatter registry (only VS Code host auto-format via responses.ts autoFormattingEdits) |
| cm.semantic.navigation | CLINEMM_ONLY | KEEP | CM apps/vscode/src/sdk/code-intelligence-tool.ts 4c5b2ea0, registered by vscode-runtime-builder.ts 43381b55 (LSP definition/references/hover) | OC has no model-facing LSP/semantic tool (config schema exists, no packages/lsp) |

Cross-link tool.edit (C2): exact-match vs normalized fallback, optional narrow revision protection,
conflict/operation boundaries kept as-is (no broadening to all writes, no race-safety/atomicity claim).

## C5-B — Execution and interaction tools (6 rows)

| ID | Disposition | Intent | Pin-bound anchors / evidence | Material reopen or limit |
| --- | --- | --- | --- | --- |
| tool.shell | PARTIAL_OVERLAP | KEEP | OC shell.ts 73d25197 (MAX_TIMEOUT_MS 10min → background, CODEMODE_MAX_TIMEOUT_MS 2h); CM executors/bash.ts 03a531dd + tool-approval.ts 1867dd01 | links existing authority rows, no new safety guarantee |
| tool.webfetch | PARTIAL_OVERLAP | KEEP | OC webfetch.ts 74faaab1 (MAX_TIMEOUT_SECONDS 120, MAX_REDIRECTS 10) + http-body.ts beaad385; CM executors/web-fetch.ts f75e0b21 | static scope only |
| tool.websearch | PARTIAL_OVERLAP | KEEP | OC websearch.ts 76ba937c (429 → "Web search rate limited (HTTP 429)"); CM provider-native route | CM provider-native web_search citation metadata (reopen) |
| tool.browser | OPENCODE_ONLY | ADAPT | OC packages/plugin-browser/src/{index.ts 3ef7c6b8,tools.ts d9de4d74} (Plugin.define id opencode.browser) | CM model-facing browser tool absent (Playwright only in dev debug-harness) |
| tool.question | PARTIAL_OVERLAP | KEEP | OC question.ts fc8491a7 ("Permission denied: question"); CM ask_question/submit_and_exit (definitions.ts 12317d03, schemas.ts 6b6f4270, SdkController.ts 2ad38988) | question cancellation/timeout correlation (reopen) |
| tool.codemode | OPENCODE_ONLY | ADAPT | OC tool/runtime.ts 7e3920a8 + packages/codemode/src/codemode/tool.ts 0e1b596e (durable/idempotent) + codemode-agents.ts 9ba52e6c | CM has no codemode (negative search) |

## C5-C — Context lifecycle and information sources (8 rows)

| ID | Disposition | Intent | Pin-bound anchors / evidence | Material reopen or limit |
| --- | --- | --- | --- | --- |
| agent.instructions | PARTIAL_OVERLAP | KEEP | OC instruction-discovery.ts ea384f20 + session/instructions.ts 8d429377 (AGENTS.md / CLAUDE.md); CM cline-rules.ts 4be88868 + user-instruction-plugin.ts d581bfdc + agent-runtime.ts 63487215 | instruction-composition provenance |
| context.attachments | PARTIAL_OVERLAP | KEEP | OC session/asset.ts 00a53110; CM compaction-shared.ts b27fbbe6 + basic-compaction.ts 31050c3c + file-read.ts 1808ae71 | attachment ingress + per-provider dispatch (reopen) |
| context.references | PARTIAL_OVERLAP | KEEP | OC reference.ts e436ddb9 + config/plugin/reference.ts 4c8c3503; CM core/mentions/index.ts c5b29dc2 + mention-enricher.ts 9172c8ab | reference provenance markers (reopen) |
| context.compaction | PARTIAL_OVERLAP | KEEP | OC session/compaction.ts d9f068fc + session/context.ts 97e16f90; CM extensions/context/compaction.ts e89bd076 + sdk-compaction.ts 816d9644 + sdk-compaction-coordinator.ts ea2c7bcf | CM summarizer-model selection (reopen) |
| context.compaction.background | OPENCODE_ONLY | ADAPT | OC session/compaction-background.ts 511d58d9 (RESERVED reserve, background summarizer); CM has no background compaction summary (negative search) | scheduling/concurrency/staleness boundary |
| context.media | PARTIAL_OVERLAP | KEEP | OC session/media-limit.ts fa455a98 (KINDS image/pdf/video/audio, provider media-limit error parsing); CM executors/file-read.ts 1808ae71 + compaction-shared.ts b27fbbe6 | CM media numeric bounds (reopen) |
| context.search | PARTIAL_OVERLAP | KEEP | OC session/search-index.ts 6b2327f4 (SQLite FTS, triggers over session_search_source view); CM session-history-search.ts a2096a84 + hub-server-transport.ts 500d9a68 | retrieval quality not claimed |
| cm.policy.shadow | CLINEMM_ONLY | KEEP | CM apps/vscode/src/sdk/hep-compaction-shadow.ts 76424291 + dogfood-feature-profile.ts fb952694 + dogfood-feature-activation.ts 2f9ce83a | DEFAULT-OFF observer; required-fact availability remains UNKNOWN; no OC equivalent (negative search) |

Cross-links: context.compaction.objective and CFP evidence kept; C2 observational/shadow vs enforcement
separation preserved. No duplication of C4 media compatibility, C3 workspace history or C6 instructions/skills
management.
