# C7 — before/after counts, coverage scope and precise unknowns

## Canonical catalogue counts (factory/inventories/harness-parity/capabilities.json)

| metric | before (C6) | after (C7) |
|---|---|---|
| total IDs | 97 | 97 |
| UNQUALIFIED | 28 | 12 |
| PARTIAL_OVERLAP | 56 | 69 |
| CLINEMM_ONLY | 6 | 6 |
| OPENCODE_ONLY | 7 | 10 |
| intent UNREVIEWED | 27 | 11 |
| intent KEEP | 62 | 75 |
| intent ADAPT | 5 | 6 |
| intent ADOPT | 3 | 5 |

97 = 12 UNQUALIFIED + 69 PARTIAL_OVERLAP + 6 CLINEMM_ONLY + 10 OPENCODE_ONLY.
intent: 97 = 11 UNREVIEWED + 75 KEEP + 6 ADAPT + 5 ADOPT. No ID added, renamed or retired
(new_or_atomized_ids = NONE; lineage conserved).

## Cohort subtotal (the 16 admitted rows only)
13 PARTIAL_OVERLAP + 3 OPENCODE_ONLY + 0 CLINEMM_ONLY = 16 adjudicated.
3 OPENCODE_ONLY rows: ux.notifications (ADOPT), ux.dictation (ADAPT), ux.workspace.picker (ADOPT).
No new CLINEMM_ONLY row was created. Classification progress is not a feature-parity percentage.

## Coverage rows (factory/inventories/harness-parity/coverage.json)
22 rows; statuses unchanged (all still PARTIAL except nonproduct.* EXAMINED). Notes extended on
surfaces.clinemm, surfaces.opencode, distribution.clinemm, distribution.opencode with the C7 cohort
reference and delegation limits. Leaf accounting (source-inventory.json) is DISTINCT from content
coverage and was not changed by C7.

## W0 C6 clarifications (no comparison/intent change; see w0-c6-scope-clarifications-and-skills-reopen.md)
- agent.plan: restriction scoped to actual host/mode/recognized mutation routes; universal read-only not claimed.
- agent.plugin: worker/subprocess lifecycle paths are not proof of uniform enforced policy/isolation.
- agent.skills: tool execute wrapper + registration spans resolved; reopen narrowed to the executor implementation.
- agent.mcp.resources: scope and PARTIAL_OVERLAP / ADAPT intent preserved unchanged.

## Precise unknowns / limits
- All 16 rows: STATIC_PRODUCTION_PATH at pinned trees only; no TEST_EXECUTED, REAL_PRODUCTION_SEAM, LIVE or runtime qualification; no speed/cost/usability/accessibility/adoption claim.
- surface.desktop: platform compatibility/build not trialled; ClineMM desktop shell status (examples tree, beta channel) read from manifests/docs only.
- surface.web / surface.api: no endpoint interaction, exposure testing or security-effectiveness claim; hosted availability not claimed.
- ux.notifications: absence is scoped to native completion DELIVERY; notification authority belongs to C3 (cm.background.elm).
- ux.dictation: absence is scoped to wired operator dictation; the transcription utility exists and an unattached speech-input component exists.
- ux.workspace.picker: absence is scoped to an in-product picker; VS Code host folder switching and CLI --cwd are delegation/path flags.
- ux.review: ClineMM persistent review workflow/annotations not located; host diff editor and C5 edit approval linked.
- C3 reopen: inbound hub server evidence recorded with lineage; no remote-service audit or activation claim.
- OpenCode dev (285ae0a4) was observed only and not used for any claim.
