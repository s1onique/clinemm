# CHP-02 — seed-drift reconciliation and documentary correction

The immutable CHP-01 report (`.factory/evidence/ACT-CLINEMM-CHP-01/report.md`) is
retained unmodified. Its terminal prose states "232 seed anchor observations
re-resolved"; the actual `factory/inventories/harness-parity/seed-drift.json`
contains **222** observations. This is P2 documentary residue, not an inventory
defect. Corrected counts, computed directly from `seed-drift.json`:

- total observations: **222**
- `IDENTITY_UNCHANGED`: **217**
- `OBJECT_ID_CHANGED`: **5**
- `PATH_ABSENT_AT_PIN`: **0**

The five `OBJECT_ID_CHANGED` observations, all ClineMM directory (tree) anchors:

| capabilityId | side | path | seedObjectId | currentObjectId |
|---|---|---|---|---|
| surface.desktop | clinemm | apps/vscode | 0afd3025… | 149ba6fe… |
| surface.ide | clinemm | apps/vscode | 0afd3025… | 149ba6fe… |
| ux.workspace.picker | clinemm | apps/vscode | 0afd3025… | 149ba6fe… |
| cm.verification.twl | clinemm | apps/vscode/src/sdk/task-work-ledger | 06084a61… | 7e34cd15… |
| cm.verification.formal | clinemm | tools/formal-verification | 27ee96d4… | ecbe7308… |

All five are directory (tree) object-id changes. Directory drift is not
semantic change and not comparison priority. The canonical catalogue already
carries the current tree ids (`objectType: "tree"`), which the production
validator resolves through `leaves/*.dirs.tsv` (`ANCHOR_EXISTS`). No capability
anchor was mutated, split, merged or deleted by this reconciliation; all 94
original ids are conserved (0 new, 0 split, 0 merged).
