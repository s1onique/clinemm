# ACT-CLINEMM-CQ-06-C2-C2-C3-TWO-FAMILY-MANDATORY-COHORT-ACTIVATION-01

CQ policy consumer/policy activation only. PRODUCTION_RUNTIME_DELTA=NONE.
No new qualification, no new candidate, no publication, no accepted-index delta.

## What changed
- tools/formal-verification/status/ci-qualification.ts: added the FROZEN two-family
  mandatory cohort policy (vtk-kernel.renewal-budget / RENEWAL_BUDGET_PROOF_RECEIPT
  + espc02.epistemic-progress-authority / ESPC-02 composed scope); the no-selector
  `--mode check` now evaluates evaluateStatus + the load-bearing bounded-cohort guard
  (evaluateCohortCoverage) and emits an aggregate verdict/exit (additive CiCohortOutcome
  with denominator 2, ordered member outcomes, guard, full census pending types).
  Legacy single-renewal prepare-candidate / enrolled paths preserved.
- tools/formal-verification/status/ci-qualification.test.ts: updated 5 old singleton
  tests truthfully + added COHORT-01..08 and WORKFLOW-01.
- .github/workflows/vtk-qualification-freshness.yml: comments only (name, job ID,
  display context, triggers, read-only, full history, action versions unchanged).

## Actual required check (committed subject)
- `bun tools/formal-verification/status/ci-qualification.ts --mode check --ref HEAD`
  => exit 0, stage REUSE_CURRENT, verdict PASS, denominator 2, both members CURRENT,
  guard PASS, fullCensus RED pending [CQ_ENROLLMENT_MISSING,PROOF_ROUTE_MISSING,
  ROUTE_UNSUPPORTED], proofInvocations 0, publicationCount 0.
- Strict two-subject status => exit 0, 2/2 CURRENT, acceptance identities unchanged.

## Hosted enforcement
HOSTED_ENFORCEMENT=OPERATOR_HANDOFF_PENDING. Both qualifying commits are locally
available but unreferenced and not ancestors of HEAD; a fresh hosted checkout
(fetch-depth: 0) is not guaranteed to retain them. Operator must publish durable
refs/history retaining both original qualifications, then observe the required check.
