# ACT-CLINEMM-ALM-02-C5 — W0 admission

## Custody (operator-designated checkout)

- Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (not a guessed sibling).
- Branch `main`; ENTRY dynamically discovered as HEAD `d3d77c13161f8edd9d3fdfe2ca7b6f0417cdcc63`,
  tree `457e63257064499ff31b0dc540de475d114b71b0` — the sealed C4 anchor descendant with no
  production/formal/corpus drift at admission. Tracked status clean.
- Two protected stashes preserved untouched (`daf01-wip`,
  `DURABLE-JOB-OBSERVATION-01-CORRECTION-02`); foreign/prunable linked worktrees preserved
  untouched; no in-progress Git operation.
- C4 predecessor seal re-verified at W5 against worktree bytes (`w5/host-gates.txt`):
  `shasum -a 256 -c SHA256SUMS` in the C4 evidence directory → all entries OK (no rewrite).

## Host admission and executable ledger decomposition

Host-created mandatory executable children observed at admission: canonical IDs
`repository-hygiene` and `extension-typecheck`, assurance `executable_verification`,
both pending with a valid verification route; operator route
`CLINEMM_TWL_LOCAL_QUALIFICATION=repository-hygiene,extension-typecheck` configured.
Selector echo was not used as authority.

Ledger decomposition (host-owned items): root semantic parent; `c5-receipt-controls`
(W1/W2); `c5-formal-qualification` (W3); `c5-capture-correspondence` (W4);
`c5-final-seal` (W5); plus the two host executable children. Canonical verification was
requested only after the qualifying code was committed.

## Toolchain (incumbent local toolchain, no install)

- Bun 1.4.x at `~/.bun/bin/bun` (PATH exported for husky hooks; no `node` on PATH).
- Dafny 4.11.0 at `/run/current-system/sw/bin/dafny` (verify / audit / `run --target:py`).
- Python 3 (via `dafny run --target:py`), Git, macOS (`darwin`).

## ENTRY → QUALIFYING → FINAL

- ENTRY: `d3d77c13161f8edd9d3fdfe2ca7b6f0417cdcc63` (tree `457e63257064499ff31b0dc540de475d114b71b0`).
- Qualifying code commits: `e8e1fa8e8` (W1 export surface + R1–R3 discriminator),
  `8e1245444` (W1b parent-owned launch expectations), `fd0291c1d` (strict enum/type guards,
  scanner-neutral key form), `50fe1f0f1` (W2 necessity ablations).
- Final evidence HEAD: recorded in the top-level `FINAL-REPORT.md` and `SHA256SUMS`
  readback (the final commit is evidence-only; zero bound-code delta).

## Permitted delta (only five ACT-owned qualification TS files)

`tools/formal-verification/verification/alm02c4.correspondence-runner.ts`,
`alm02c4.trace-admission.ts`, `alm02c5.control-roster.ts`,
`alm02c5.necessity-ablation.ts`, `alm02c5.receipt-controls.ts`.

No production byte, no `.dfy` byte, no corpus path changed.
