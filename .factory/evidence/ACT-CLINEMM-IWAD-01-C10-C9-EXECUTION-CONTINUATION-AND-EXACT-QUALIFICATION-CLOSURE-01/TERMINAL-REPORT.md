# Terminal report — ACT-CLINEMM-IWAD-01-C10

**Disposition: D2 — IWAD01_C10_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

Qualification-only. PRODUCTION_DELTA = NONE. FORMAL_MODEL_DELTA = NONE. Class: SOURCE only.

## Custody (verified at start)
- root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`, branch `main`.
- ENTRY HEAD `97aa8bd2ae44ebabc422c35f7ddd0075eca2376d`, TREE `00057999cc130d3a8190ce5a4943710b047b152a`.
- `git status --short` EMPTY at entry (no tracked/staged dirt).
- Anchors present: C9 exporter correction `c256ff4d…` (commit, tree `86ac8a09…` = C9 tree anchor), C8 subject `375449c0…`, C7 model/admission `923f22c2…`.
- Toolchain: bun 1.4.4 (`$HOME/.bun/bin/bun`, not on default PATH), dafny at `/run/current-system/sw/bin/dafny`, node 26.0.0 (`/opt/homebrew/bin/node`).

## Executed facts

### C9 P1a — corrected exporter witness: **GREEN**
- `IWAD_C8_RUNTIME_OUT=<fresh>/runtime-1.json bun --cwd=<repo>/apps/vscode run test:vitest src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts` → **exit 0, 6 tests passed**; strict single document, schema `iwad01c9.runtime.corpus.v1`, declared unordered/ordered roster identical to `R-F4A-P1,R-F4A-P2,R-F4C-bind,R-F4D-owned,R-N1,R-N2`; sha256 `e0817d74ee5af11c573ff250da68abc0b3ca8354b254e86d75bf519957a1ec96`.
- Second fresh path → **exit 0, 6 tests passed**, sha256 `4d2a5df9c277d8af2a1f91473538ca64d05b76ff20b3af6f8f10c1dcc03b3746`.
- Exclusive-create negative (same command reusing the existing path) → **exit 1**, `EEXIST: file already exists, open …runtime-1.json`; previous file sha256 unchanged. NOT admitted as a corpus.

### C9 P1b / W1 — COMPILED runtime correspondence: **GREEN 6/6**
- Witness capture extended (narrow test-only correction, qualification-only) to emit the REAL complete
  before-state projection (`beforeStateProjection`: sessionId, revision, statusKind, suspended, activeItemId,
  roundsUsed, lastTransitionId, items[]), the INDEPENDENT `expectedBinding` (real attach identity + the
  runtime's OWN canonical `turn-started` run/round, observed at the canonical seam) and the ACTUAL
  `receivingBinding` (returned transitionId prefix + production charged-round identity). Witness re-ran GREEN 6/6.
- `iwad01c10.runtime-oracle-harness-generator.ts` → `iwad01c10.runtime-correspondence.harness.dfy` (generated).
- `dafny build --target:js` (run from `tools/formal-verification` so node resolves the incumbent
  `bignumber.js`): **1 verified, 0 errors**.
- Compiled harness executed under node 26.0.0 → 6 rows (`.factory/evidence/…/c10-runtime-oracle.txt`).
- `iwad01c10.runtime-comparison.ts` → **{"verdict":"GREEN","rowCount":6,"failureCount":0}**
  (`c10-runtime-comparison-receipt.json`). Modeled vs independently observed, per row:
  - R-F4A-P1 / R-F4A-P2 / R-F4C-bind: genuine=true, select=unique:root, attempted=true, credited=owner:root, admits=true.
  - R-F4D-owned: genuine=false, attempted=false, credited=owner:root (owner conserved), admits=true.
  - R-N1 / R-N2: genuine=true, attempted=false, credited=none, admits=false (IWAD disabled).
- Comparator integrity negative in place: tampered oracle row → **RED, exit 1**
  (`R-N1: attempted: modeled=TRUE observed=false`); `c10-runtime-comparison-receipt-TAMPERED.json`.

### C7/C6 formal re-run on the current subject
- `dafny verify iwad01c7.commit-identity-binding.dfy` (includes the retained C6 module): **22 verified, 0 errors**.
- `dafny audit iwad01c7.commit-identity-binding.dfy`: **0 findings**.

## Remaining C9 obligations NOT executed (why D2, not D1)
1. **W2 Q03–Q12** exact coverage map over the incumbent profile / C5 histories / C8-C10 F4 / AEC-IWA-work-plane
   witnesses, plus the missing refusal/repeat and stale/foreign/cancel runtime controls and invalid-receipt controls.
2. **W3 canonical registration** — no bounded IWAD scope registered in `tools/formal-verification/status`
   (registrations.ts / accepted-receipt index / campaign runner); no registered campaign run; no accepted receipt;
   no `freshness-status --strict --require <IWAD subject>` CURRENT.
3. **C6 M1–M7 and C7 M7a/b/c mutant campaigns**, C7 admission-ablation controls and comparator integrity controls
   (beyond the one tampered-oracle negative above) not re-executed in this ACT.
4. **W4 full gates** — full extension lint, full `test:vitest`, full `check-types` (protos+tsc+compat+webview)
   and canonical repository hygiene were NOT executed (focused runs only).
5. Evidence seal / commit of this qualification-only delta (recorded at the commit boundary).

No production or formal-model byte was changed by this ACT; no production defect was demonstrated; no HALT.
ARTIFACT/INSTALL/LIVE NOT_EXECUTED — operator-owned.
