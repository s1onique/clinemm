# ACT-CLINEMM-IWAD-01-C17 — TERMINAL REPORT (bounded, honest)

Disposition: **D2 — IWAD01_C17_BOUNDED_NATIVE_REGISTRATION_OR_EXECUTION_GAP** (bounded residual; C17 slice only).

## Custody
- ENTRY_HEAD `c3db6ac00605c14d9a567d11732e29a1dbbd07ee`, ENTRY_TREE `42deaf141f9f3f6e526ecf25e6e7e1567c04d1dc`
- W1/W2 SUBJECT_HEAD `be30889f9a95a4d7b40bb6ec5d013bc0de2238f0`, tree `f879cf1a875716a57e2673e3fffbefc6bf66fb9a`
- P1 correction HEAD `e4ae103751f7b12a4275f9615c17c1e053020195`, tree `b2f0809c6fb65a32227bf1bc9855a7d3c9208d72`
- Protected `stash@{0}` (SEP01-baseline-vscode) and foreign worktrees untouched; no push/fetch/reset/clean.

## W1 registration delivered and committed
`tools/formal-verification/verification/iwad01.composed.campaign.ts`, `iwad01.composed.roster.ts` (513 whole-file closure entries),
`tools/formal-verification/status/iwad01.composed.receipt.ts`, plus `composed-proof-family.ts` (IWAD01_ADAPTER → family array length 4),
`registrations.ts` (buildIwad01Registrations), `selective-requalify.ts` (allowed evidence root, transport env branch, out-dir confinement,
scope-local first-candidate admission).
Subject ID `iwad01.initial-work-allocation-determinism`, binding discriminator `iwad01-composed-proof-receipt`,
schema `IWAD01_COMPOSED_PROOF_RECEIPT` v1.0.0, ordered 4-phase roster + derived `FINAL_COMPOSED_QUALIFICATION`;
C17 executes `MODEL_VERIFY_AUDIT` only, later phases explicitly NOT_EXECUTED.

## W2 admission regression (executed)
- `bun test tools/formal-verification/status/selective-requalify.iwad01.test.ts` → **7 pass / 0 fail**, 105 expects (A1–A7).
- Incumbent observation, NOT suppressed (pre-existing drift, files not in the C17 changed set):
  - `selective-requalify.sdt05.test.ts` → 8 fail; `selective-requalify.sdt02.test.ts` → 5 fail;
    `selective-requalify.espc.test.ts` → unhandled error `historical accepted-receipt index blob unreadable` (QUALIFYING_HEAD blob).
  - Causes include `CI_MANDATORY_COHORT_POLICY.length` 11 vs expected 9, `sdt02ClosureCompletenessFailures` reporting
    `apps/vscode/src/sdk/task-work-ledger/affected-references.ts` and `sdk/packages/core/src/extensions/config/skill-invocation-mode.ts`
    absent from the SDT02 roster, and `baseline.valid === false` for SDT02/SDT05.

## W3 native selective transport (executed)
- Attempt 1: BLOCKED before invocation — `PINNED_ENVIRONMENT_NOT_RESOLVED: 1` (nix fetcher cache `~/.cache/nix/fetcher-cache-v4.sqlite` readonly).
  Resolved with `XDG_CACHE_HOME=/tmp/iwad-nix-cache` (no global installation); devShell then reports dafny 4.11.0, z3 4.16.0, node v22.22.3.
- Attempt 2 (`--ref be30889f…`): campaign invoked, exit 0, `RUNNER_NO_RECEIPT_BYTES` — the campaign module had no CLI entrypoint.
  Bounded P1 correction committed as `e4ae1037` (`import.meta.main` entrypoint).
- Attempt 3 (`--ref e4ae1037…`): environment OK (`pinned-nix-flake:tools/formal-verification/flake.lock`), selection
  `RUN_CANDIDATE` / `willExecute: true` with `SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD`; campaign invoked with
  `--ref e4ae103751f7b12a4275f9615c17c1e053020195 --out-dir .factory/evidence/ACT-CLINEMM-IWAD-01-C17-…/invocation-e4ae103751f7`,
  selective command exited **1** (fail-closed non-acceptance of the deliberately incomplete campaign).
- Phase artifacts produced under `invocation-e4ae103751f7/`:
  `campaign-receipt.json`, `phases/MODEL_VERIFY_AUDIT/{summary.json,c6.verify.log,c6.audit.log,c7.verify.log,c7.audit.log}`.
  Observed verify results: `c6.verify.log` → **54 verified, 0 errors**; `c7.verify.log` → **22 verified, 0 errors**.
- No accepted receipt was published; IWAD is registered, not CURRENT; the accepted receipt index was not modified.

## Honest limits (why D2, not D1)
1. Mandatory host gates were NOT run in this session: repository-hygiene and extension-typecheck are still outstanding.
2. `SHA256SUMS` for this evidence root was not generated.
3. Audit finding counts (`c6.audit.log`, `c7.audit.log`) were not individually re-verified in-session; only the logs' presence was observed.
4. Incumbent SDT02/SDT05/ESPC regression failures remain unresolved and are classified as pre-existing drift, not repaired here.

IWAD_NATIVE_CQ=REGISTERED_FIRST_PHASE_EXECUTED_NOT_CURRENT
OVERALL_SOURCE_QUALIFICATION=NOT_QUALIFIED
