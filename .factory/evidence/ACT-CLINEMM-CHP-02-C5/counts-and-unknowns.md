# Canonical counts, coverage delta and reopen list

## Counts — mechanically recomputed from factory/inventories/harness-parity/capabilities.json

### Comparison tally (field `comparison`)

| Value | BEFORE | AFTER | Delta |
| --- | --- | --- | --- |
| UNQUALIFIED | 58 | 37 | -21 |
| PARTIAL_OVERLAP | 33 | 47 | +14 |
| CLINEMM_ONLY | 4 | 6 | +2 |
| OPENCODE_ONLY | 2 | 7 | +5 |
| **Total IDs** | **97** | **97** | **0** |

### Intent tally (field `intent`)

| Value | BEFORE | AFTER | Delta |
| --- | --- | --- | --- |
| UNREVIEWED | 57 | 36 | -21 |
| KEEP | 38 | 54 | +16 |
| ADOPT | 2 | 3 | +1 |
| ADAPT | 0 | 4 | +4 |

Row count stayed 97 — no new IDs were minted; all 21 admitted rows reused their existing IDs.

### C5 cohort reconciliation (21 rows)

- Comparison: 16 PARTIAL_OVERLAP, 5 OPENCODE_ONLY, 2 CLINEMM_ONLY = 21
- Intent: 16 KEEP, 1 ADOPT (tool.glob), 4 ADAPT (tool.formatters, tool.browser, tool.codemode,
  context.compaction.background) = 21

## Coverage delta (factory/inventories/harness-parity/coverage.json)

- `act_id` -> ACT-CLINEMM-CHP-02-C5; `observed_date` stays 2026-12-20.
- Notes appended (status unchanged, all six rows stay PARTIAL) to:
  registration.clinemm, registration.opencode, economics.clinemm, economics.opencode,
  workspace.clinemm, workspace.opencode.
- Inventory leaf accounting remains a separate axis from content coverage; no row was promoted to
  EXAMINED on the strength of path-level accounting.

## Unresolved dimensions and exact reopen list

Recorded inside the row contracts (differingDimensions / reopen text) and summarised here:

1. `tool.read` — ClineMM read_files directory acceptance (does a directory request succeed, enumerate,
   or fail) is not established at the pin.
2. `tool.glob` — reopen boundary: a shell listing is not a first-class glob tool; a shell capability is
   not claimed as an equivalent.
3. `tool.grep` — backend vs model-visible contract and binary/unsupported content handling remain
   partially unresolved.
4. `tool.write` — no universal revision-protection claim; pre-existence/precondition handling for the
   ClineMM editor create path is not generalised.
5. `tool.patch` — multi-file failure/atomicity boundary not established.
6. `tool.formatters` — ClineMM has no configured formatter registry; only VS Code host auto-format
   (`responses.ts` autoFormattingEdits) exists in the perimeter.
7. `cm.semantic.navigation` — OpenCode has no model-facing LSP/semantic tool in the declared perimeter
   (config schema exists, no packages/lsp).
8. `tool.shell` — links existing authority rows; no new safety guarantee inferred.
9. `tool.webfetch` — static scope only.
10. `tool.websearch` — ClineMM provider-native web_search citation metadata not established.
11. `tool.browser` — ClineMM model-facing browser tool absent in perimeter (Playwright only in
    apps/vscode/src/dev/debug-harness).
12. `tool.question` — question cancellation/timeout correlation and resumed consumer not fully traced.
13. `tool.codemode` — ClineMM has no codemode equivalent in the declared perimeter.
14. `agent.instructions` — instruction-composition provenance partially traced.
15. `context.attachments` — attachment ingress + per-provider dispatch remain open.
16. `context.references` — reference provenance markers remain open.
17. `context.compaction` — ClineMM summarizer-model selection remains open.
18. `context.compaction.background` — OpenCode has a background summarizer; ClineMM has no equivalent
    (negative search); scheduling/concurrency/staleness boundary only partly established.
19. `context.media` — ClineMM media numeric bounds remain open; attachment acceptance does not prove
    provider consumption.
20. `context.search` — retrieval quality is not claimed (no measurement).
21. `cm.policy.shadow` — DEFAULT-OFF observer; required-fact availability at the downstream consumer
    remains UNKNOWN until a real witness.

No UNKNOWN was converted into ABSENT. Every ONLY classification carries a pinned negative-search
perimeter recorded in the row (see negative-searches.txt).
