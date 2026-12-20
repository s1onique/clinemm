# W3 — Genuine CI entrypoint witness (local, exact committed subject)

Entrypoint: `bun tools/formal-verification/status/ci-qualification.ts` (REAL production seam).

## Subject

- GENUINE_ENTRYPOINT_SUBJECT_HEAD = `41272f754ec9fa147f8927b76677fc4d37885b46`
- GENUINE_ENTRYPOINT_SUBJECT_TREE = `b7e93549b36ea0b14e2c39c63d8b465bf036c0b3`
- Required scope: `vtk-kernel.renewal-budget` / `RENEWAL_BUDGET_PROOF_RECEIPT`

## Required freshness check (`--mode check --ref HEAD`)

Observed (`genuine-check-human.out`, `genuine-check-outcome.json`):

- `freshness=PASS`, `stage=REUSE_CURRENT`, `exit=0`, `committedAcceptance=false`
- `observedScope=RENEWAL_BUDGET_PROOF_RECEIPT`, `applicability=CURRENT`
- zero gate invocations (the CURRENT baseline is reused; no proof rerun)
- full 21-subject report-only roster conserved: 2 CURRENT (`renewal-budget`,
  `editor-auto-approval` conservation-control), 6 STALE (all unsupported gate targets),
  12 UNKNOWN, 1 NOT_QUALIFIED (`vtk05.background-delivery-authority`).

## Candidate path (`--mode prepare-candidate --ref HEAD`)

Observed (`genuine-prepare-candidate-human.out`): freshness=PASS, stage=REUSE_CURRENT,
exit=0, zero gate invocations — because the committed baseline is already CURRENT, the
bounded candidate gate NEVER runs for a CURRENT subject (by design: zero receipt/index churn).

GENUINE_CANDIDATE_EXECUTION_AND_EVIDENCE_STAGE = NOT_EXECUTED.
The genuine candidate real-gate execution in CI is NOT_EXECUTED because no naturally
eligible stale/understood-UNKNOWN mandatory subject exists on this baseline (the mandatory
subject is CURRENT). CQ-03-C1's existing genuine gate qualification remains valid within its
established scope; candidate real-gate assurance for CI is qualified only by the SYNTHETIC
control fixtures (CI02/CI03/CI05/CI06/CI08).

## Hosted CI

HOSTED_CI_RUN_ID/EXACT_SUBJECT/RESULT = HOSTED_CI_NOT_EXECUTED.
Reason: no remote push was authorized; `gh auth status` reports the default token invalid and
the workflow is not present on the default branch (it exists only in the local working tree),
so no hosted run could be invoked/observed without a push. No remote state was modified.
