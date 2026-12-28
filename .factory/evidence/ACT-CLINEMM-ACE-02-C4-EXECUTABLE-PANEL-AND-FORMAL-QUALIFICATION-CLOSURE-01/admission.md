# ACE-02-C4 W0 — admission, freezes, allocation

ACT: ACT-CLINEMM-ACE-02-C4-EXECUTABLE-PANEL-AND-FORMAL-QUALIFICATION-CLOSURE-01
Short ID: ACE-02-C4
Date: 2026-12-29
Authorization: GO — execution-first, qualification-only.
PRODUCTION_DELTA=NONE. CORPUS_DELTA=NONE. EXISTING_FORMAL_MODEL_DELTA=NONE.

## Admitted checkout

- Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- ENTRY_HEAD = `b3647bed7457beeb868a70746f035157a903e999` (observed via
  `git rev-parse HEAD`; equals the admission-observed C3 FINAL).
- ENTRY_TREE = `43e7179fa3b2b8d41200b9111bb99f11c8ac3dfa` (observed via
  `git rev-parse HEAD^{tree}`).
- `git status --short` = empty (clean tracked tree; no stray untracked files).
- `inspect_git` refused with `authority_unbound` in this session; custody facts
  were taken from ordinary single `git` commands. No checkout/reset/stash/pop/
  clean/rebase/push was performed and no foreign checkout was accessed.

## Tooling

- Bun probed once via the operator-authorized route (`~/.bun/bin/bun`); vitest
  executed through the repo-root `node_modules/vitest/vitest.mjs` under bun
  because the packaged `.bin/vitest` shim requires a `node` on PATH.
- Dafny qualification (W2) is not yet executed at this admission checkpoint.

## Frozen predecessors (byte preservation)

- C3 evidence directory present:
  `.factory/evidence/ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01/`
  with `admission.md`, `w1/premise-map.md`, `w3/matcher-verdict.json`,
  `w3/control-outputs/*`, `w3/old-seam/*`, `w3/selfqual/*`, `w4/report.md`,
  `w4/SHA256SUMS`.
- C2 formal model files present and unchanged:
  `tools/formal-verification/verification/ace02c2.argv-authorization.dfy`,
  `ace02c2.correspondence-harness.dfy`, `ace02c2.mutants.ts`,
  `ace02c2.correspondence.manifest.json`.
- C3 additive machinery present and unchanged: `ace02c3.capture-runner.ts`,
  `ace02c3.correspondence-check.ts`, `ace02c3.selfqual.child.ts`.
- No predecessor file was edited, moved or rewritten in this ACT so far.

## Inherited C3 disposition (not re-litigated)

- C3 final disposition was D2: the 18-family roster was neither predeclared nor
  captured, the sealed harness `Main` never calls `V2Row`, and fresh
  verify/audit/mutant renewal were not executed.
- C3's real E2 discriminator is preserved: `isArgvFaithfulProjection`
  (`{command:"cat",args:["'a'"]}`) is true while the real parser decodes `a`
  and the production evidence operand is `'a'`; both tested safe-only binding
  variants decide ASK; no erroneous promotion was reproduced.
- C3's additive strict comparator result (14/14 on a self-qualification child,
  24/24 intended-cause controls) is inherited as *machinery* evidence only and
  is NOT treated as production correspondence.

## Ledger allocation

- Mandatory decomposition recorded through the native ledger:
  `c4-runtime-panel`, `c4-formal`, `c4-executable-correspondence`,
  `c4-final-qualification`, `repository-hygiene`, `extension-typecheck`, `root`.
- `c4-runtime-panel` was selected for execution; its outcome is the predeclared
  manifest plus the real 18-family/Q1/Q2/Q3 runtime capture in `w1/`.
