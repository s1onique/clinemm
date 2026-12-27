# ACT-CLINEMM-AA-05-34-C6 — W5 bounded evidence seal and report

**Terminal decision: D2 — AA05_34_C6_BOUNDED_EVIDENCE_OR_QUALIFICATION_RESIDUAL.**
SOURCE_QUALIFICATION = NOT_CLOSED. EFFECTIVENESS = INCONCLUSIVE (not measured).
No fabricated closure; no production/corpus/formal-model delta.

## Custody
- ENTRY HEAD `debcd33f5345c461702bb969855a5e146cf25890` (tree a1d994da…), clean, no stashes, single worktree.
- All 9 admitted blob SHA-256s verified at HEAD; both frozen ledgers verified
  (`bfe3fb99…` denominator 108, `ab9b04c2…` denominator 103).
- Task-prepared C5 identities `e5760710`/`b3d627565` are not ancestors of HEAD (local
  C5 is a replayed lineage over an OPD-evidence base); admitted blob content identical.

## Qualifying / final source identity (C6)
- `d49ffd377548aa5d42640941cc6c256202dd9e38` — W1/Q4 C4 test-only typecheck repair + Q1 corrected comparator + W1/W2 evidence.
- `3e3e96635693f0c59ba43a3fe97c8d3abecd1c2a` (tree `88f739282de83f6fcfc301f4a17f142ed8929656`) — **final HEAD**; adds W3/Q2 N04+N14 repairs + conformance logs.
- ENTRY→HEAD delta is exactly the authorized C6 test/tool/evidence paths only
  (no production, no corpus, no formal model/harness change).

## Per-Q closure
- **Q4 CLOSED (W1).** RED: focused `bunx tsc --noEmit` reproduced the two TS2304
  (`createInertTerminalManager` @331, `CommandExitError` @342) and nothing else. GREEN:
  0 TS errors project-wide; C4 test 4/4 passing with F07 on the real native receiving
  route (both arms `UNKNOWN`, `probeStarts=1`).
- **Q1 CLOSED (W2).** RED: unmodified C5 comparator (c00b56d3…) exited 0/baseline.ok=true
  for baseline and all 13 perturbations across 4 families. GREEN: new
  `aa0534c6.strict-comparator.ts` exits 0 on the self-consistent baseline (35 controls
  green) and rejects every perturbation by intended cause; TAMPERED control proves
  digest validation active.
- **Q2 PARTIAL (W3).** N04 and N14 repaired with real seam provenance and verified:
  N04 nonfixed-argv/shell measured via actual identity-admission refusal + 0 starts;
  N14 authority measured via real producer/dispatch seam (minted positive >=1,
  forged/readiness-only negatives 0), replacing the textual regex scan.
  REMAINING Q2 fields are BLOCKED on missing production observability surfaces
  (no public seam exposes the producer's `shell` launch option; no verification
  attempt/dispatch counter exists). Declared precise missing fields per the ACT; no
  fabricated values.
- **Q3 NOT EXECUTED.** Symmetric faithful C2-equivalent outgoing-request measurement
  not implemented (C2/C3 commits `934722f93`/`f560e1d3` exist; feasible but unexecuted).
- **Q5 (this seal) — bounded.** Both canonical host gates verified on the committed
  subject; SHA256SUMS + readback produced; zero delta verified. Full final
  qualification not achieved (W3/W4 residual).

## Canonical host gates (fresh, host-verified on committed subject 3e3e96635)
- extension-typecheck: verdict verified, receipt `executable-evidence:cmd_my6ft9v8m9a5ldgz`.
- repository-hygiene: verdict verified, receipt `executable-evidence:cmd_my6fum9bxub5s9il`.

## Supersession of the stale C5 checksum
This C6 seal supersedes the stale C5 SHA256SUMS/SEAL **only** for the changed admission
paths recorded below:
- `apps/vscode/src/sdk/aa0534c4.paired-effectiveness-panel.test.ts` (C4 test repair),
- `apps/vscode/src/sdk/aa0534c5.runtime-panel-capture.test.ts` (N04/N14 repair; the C5
  seal was already stale for this path after the C5 EventEmitter fix),
- `tools/formal-verification/verification/aa0534c6.strict-comparator.ts` (new additive
  corrected comparator; the frozen C5 comparator c00b56d3… is unchanged).
The original C5 SHA256SUMS, SEAL and all C5 evidence remain frozen in Git history and
are preserved unchanged; the old seal is historical, not current.

## Frozen invariants
- PRODUCTION_DELTA = NONE, CORPUS_DELTA = NONE, FORMAL_MODEL_DELTA = NONE.
- Frozen formal/oracle references unchanged (adapter 12e67f97…, harness 064ea0d7…,
  model 389272f6…, oracle rows 03cbeadd…).
- denominator 108. LIVE = NOT_OBSERVED. Installed artifact UNBOUND. Live model adoption
  NOT_OBSERVED. WAIT_REDUCTION = NOT_MEASURED.
- AA-05-32 W02 A05 and AA-05-29 remain OPEN/PARKED. No automatic successor.
