# C6 — before/after counts and content-coverage notes

## Canonical catalogue counts (factory/inventories/harness-parity/capabilities.json)

| metric | before (C5) | after (C6) |
|---|---|---|
| total IDs | 97 | 97 |
| UNQUALIFIED | 37 | 28 |
| PARTIAL_OVERLAP | 47 | 56 |
| CLINEMM_ONLY | 6 | 6 |
| OPENCODE_ONLY | 7 | 7 |
| intent UNREVIEWED | 36 | 27 |
| intent KEEP | 54 | 62 |
| intent ADAPT | 4 | 5 |
| intent ADOPT | 3 | 3 |

97 = 28 UNQUALIFIED + 56 PARTIAL_OVERLAP + 6 CLINEMM_ONLY + 7 OPENCODE_ONLY
intent: 97 = 27 UNREVIEWED + 62 KEEP + 5 ADAPT + 3 ADOPT. No ID added, renamed or retired
(lineage conserved; new_OR_atomized_ids = none).

## Cohort mapping delta
C6 qualified the nine admitted rows: 4 agent-config/workflow rows + 1 executable-extensibility
row + 4 MCP rows — all PARTIAL_OVERLAP. No new ONLY row. The C5 cohort subtotal is corrected in
the successor summary only (14 PARTIAL + 5 OPENCODE_ONLY + 2 CLINEMM_ONLY = 21, not 16 partial).

## W0 claim corrections (no count change)
- cm.semantic.navigation — contract narrowed (editor-backed definition/reference only; hover
  deliberately refused; LSP-backed provider not claimed; gated host registration recorded).
  comparison CLINEMM_ONLY / intent KEEP unchanged.
- context.compaction.background — contract narrowed (arm/start non-waiting vs possibly-waiting
  promotion; compaction-background.ts reassigned to background-job checkpoint metadata; no
  "turn is not blocked" guarantee). comparison OPENCODE_ONLY / intent ADAPT unchanged.

## Coverage rows (factory/inventories/harness-parity/coverage.json)
22 coverage rows; status unchanged (all still PARTIAL except nonproduct.* EXAMINED — unchanged).
registration.clinemm and registration.opencode notes extended with the C6 extensibility surfaces.
Leaf accounting (source-inventory.json leaf counts) is DISTINCT from content coverage and was
not changed by C6.

## Unknowns / limits
- ClineMM `skills` tool execute body was not traced to a single source line (registration +
  parser + loader + tests located).
- ClineMM model-facing MCP resource list/read tool, prompt primitive and server-instructions
  consumer were not located in extensions/mcp (recorded as a distinction, not an absence proof).
- No ClineMM command-level agent/model override was located in the slash-command expansion path.
- All nine rows: evidence is STATIC_PRODUCTION_PATH at pinned trees only; no TEST_EXECUTED, LIVE,
  REAL_PRODUCTION_SEAM or production-efficacy claim; no speed/economic claim.
