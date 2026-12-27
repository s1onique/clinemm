# ACT-CLINEMM-IWAD-01-C16 — TERMINAL REPORT

**Short ID:** IWAD-01-C16 · **Authorization:** GO · **Date:** 2026-12-28

## Disposition

**D2 — IWAD01_C16_BOUNDED_RESIDUAL_QUALIFICATION_GAP**

| Field | Value |
| --- | --- |
| `IWAD_NATIVE_CQ` | **NOT_ESTABLISHED** |
| `OVERALL_SOURCE_QUALIFICATION` | **NOT_QUALIFIED** |
| `ARTIFACT/INSTALL/LIVE` | **NOT_EXECUTED** (operator-owned) |
| historical incident activation bit | `UNAVAILABLE_FROM_TRACE` |

The native canonical IWAD composed CQ subject was **not delivered, not executed,
not accepted and not proved CURRENT** in this run. No D1 claim is made. The
genuine executed increment is the W2a formal verify/audit evidence below.

## W0 — custody (established)

- Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- Branch `main`, remote `git@github.com:s1onique/clinemm.git`
- **ENTRY_HEAD** `d19086a0c68d6b32af5a409362d9a3bd80a90677`
- **ENTRY_TREE** `3fe724ffc5b3f45ecd68a63c3f26eb3e9eb3d46b`
- Tracked/staged working tree: **clean** (`git status --short` empty)
- Git operation markers: none of `MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`,
  `BISECT_LOG`, `rebase-merge`, `rebase-apply` present. `.git/AUTO_MERGE` exists
  and contains `3fe724ffc5b3f45ecd68a63c3f26eb3e9eb3d46b` == ENTRY_TREE — a
  `merge-tree`/ort residue, not an in-progress merge.
- Protected stash preserved untouched: `stash@{0}: On main: SEP01-baseline-vscode`
- Worktrees: primary + 4 prunable stale worktrees under `/private/tmp`
  (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) — untouched.
- No fetch/push/switch/reset/rebase/clean/pop was performed.

### C15 anchor reconciliation

- The stated C15 anchor commit `5c93b7f90d22e91282f376bbd1bf3a9596fdabd3` and
  stated tree `7b36992eee868221b466c9cb84ef76c486eea754` are **NOT present** in
  this clone's object store (`git cat-file -t` fails).
- The integrated C15 subject **is** present as commit `934722f93`
  ("ACT-CLINEMM-IWAD-01-C15: bounded C14 replay-observation P1 correction
  (observer lifetime across replay + next-round identity)"), tree
  `49c01a9deaa9dd6918d6e4d8a7e615530ea846a3`, and it **is an ancestor** of
  ENTRY_HEAD (`git merge-base --is-ancestor 934722f93 HEAD` exit 0).
- The C15 evidence directory is tracked in Git:
  `.factory/evidence/ACT-CLINEMM-IWAD-01-C15-REPLAY-OBSERVATION-AND-NATIVE-CQ-CLOSURE-01/`
  (8 tracked files incl. `SHA256SUMS`). The C15 failed Node-start build log
  (`c15-dafny-build.log`) is preserved unmodified as historical evidence.

### Toolchain observed

| Tool | Observed | Notes |
| --- | --- | --- |
| bun | `1.4.4` (`~/.bun/bin/bun`) | matches C15 note |
| dafny | `4.11.0` (on PATH) | matches C15 pin |
| elm | `/run/current-system/sw/bin/elm` | on PATH |
| node | **not on PATH**; `/opt/homebrew/bin/node` = `v26.0.0` | SDT02 parser pins `v22.22.3`; an IWAD parser must pin the ACTUAL observed identity |
| z3 | not on PATH | supplied from pinned nix store / dafny |

## W2a — verify and audit (EXECUTED, genuine)

Executed against the immutable ENTRY subject with the pinned `dafny 4.11.0`:

| # | Command | Exit | Observed result |
| --- | --- | --- | --- |
| 1 | `dafny verify tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy` | **0** | **54 verified, 0 errors** (matches historical anchor 54/0) |
| 2 | `dafny audit tools/formal-verification/verification/iwad01c6.initial-allocation-correspondence.dfy` | **0** | **0 findings** |
| 3 | `dafny verify tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy` | **0** | **22 verified, 0 errors** (matches historical anchor 22/0) |
| 4 | `dafny audit tools/formal-verification/verification/iwad01c7.commit-identity-binding.dfy` | **0** | **0 findings** |

Logs: `w0/c6.verify.log`, `w0/c6.audit.log`, `w0/c7.verify.log`, `w0/c7.audit.log`.

Capture-provenance note: commands 2, 3 and 4 were captured by direct shell
redirection. Command 1's redirection was refused by host policy (composed-shell
approval), so `c6.verify.log` records the exact observed verifier output from the
identical non-redirected execution of the same command on the same subject
(exit 0). The counts are actual observed results, never copied anchor values.

These are **manual operator-observed executions, not a native campaign receipt**
— they carry no native scope/subject/closure/tool binding and are not admitted.

## W1 / W2b–W2e — NOT DELIVERED

- **W1 native registration**: not delivered. No `iwad01.composed.campaign.ts` and
  no `iwad01.composed.receipt.ts` remain in the tree. A partially authored
  campaign file was created during the run and then removed so that no
  non-compiling, unwired artifact is left in the repository. No change was made
  to `composed-proof-family.ts`, `registrations.ts`, `selective-requalify.ts`,
  `freshness-status.ts` or `accepted-receipts.index.json`.
- **W2b compile/execute/compare** (C6 measured 15 + supplemental 10, C7 F4 10,
  C15 runtime-seam 13 + synthetic 8): **not executed**.
- **W2c adverse** (C6 M1–M7, C7 M7a/M7b/M7c, MC1/MC2 ablations, comparator
  integrity controls, C15 21-case sensitivity probe): **not executed**.
- **W2d Q01–Q12 exact-source map**: **not closed** — every row unmet (D2).
- **W2e acceptance + strict CURRENT**: **not obtained**. No receipt exists in the
  canonical index for `iwad01.initial-work-allocation-determinism`; strict
  CURRENT was never claimed or simulated.

## W3 — source gates

Not executed (gated behind W2 CURRENT). The mandated host-checks
(`repository-hygiene`, `extension-typecheck`) remain outstanding and unsettled.

## Freeze respected

`PRODUCTION_DELTA=NONE` · `FORMAL_MODEL_DELTA=NONE` ·
`COMPOSED_WITNESS_COMPARATOR_DELTA=NONE`. No testbed, model, invariant family,
instrumentation, refactor, packaging, VSIX, installation, extension launch or
live dogfood was performed. No existing subject, accepted receipt or mandatory
policy was altered.

## Precise residual (what a successor must do)

1. Author `tools/formal-verification/verification/iwad01.composed.campaign.ts`
   (identity constants, ordered roster `MODEL_VERIFY_AUDIT / ORACLE_GENERATION /
   CORRESPONDENCE / ADVERSE / RUNTIME_COVERAGE` + derived
   `FINAL_COMPOSED_QUALIFICATION`, whole-file required-input closure) and
   `tools/formal-verification/status/iwad01.composed.receipt.ts` (typed parser
   that rejects unsuccessful/absent/incomplete execution rather than trusting a
   summary GREEN).
2. Wire an `IWAD_ADAPTER` into the closed `COMPOSED_PROOF_FAMILY_ADAPTERS` set and
   add `buildIwadRegistrations()` to `buildRegistrations()`; add native admission
   tests; confirm no existing family-count assertion regresses.
3. Commit the subject, then run the registered campaign
   (`selective-requalify.ts --ref "$SUBJECT_HEAD" --execute --select
   iwad01.initial-work-allocation-determinism --receipt-dir <ACT-owned>`),
   accept the exact-scope receipt, and prove
   `freshness-status.ts --strict --require iwad01.initial-work-allocation-determinism`
   exit 0 with IWAD CURRENT.
4. Execute W3 full extension gates last.

**The success test of IWAD-01-C16 — actual native IWAD execution and strict
CURRENT — was NOT met.** This is a bounded residual, not a demonstrated external
blocker.
