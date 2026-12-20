# W1 — Ownership adaptation (smallest bounded, development-only)

The incumbent single-subject selective CLI (`tools/formal-verification/status/selective-requalify.ts`)
hardcoded CQ-03-C1's evidence root and CQ-03's ACT ownership identifier for successor entries.
Those remain valid historical custody values but cannot be reused as write destinations or
credited owners for future CI executions.

## Change (see `selective-requalify.diff`)

Additive, default-preserving, no new decision engine:

- `ExecuteDeps.acceptedByAct?: string` — acceptance owner recorded in the successor entry.
  Defaults to the incumbent `SELECTIVE_ACCEPTED_BY_ACT` (CQ-03) when absent.
- `ExecuteDeps.acceptanceIdPrefix?: string` — successor acceptance-id prefix.
  Defaults to `"ACC-CQ03"` when absent.
- `successorAcceptanceId(subjectId, evidenceToken, prefix = "ACC-CQ03")` — parameterized, same
  token derivation.
- `CandidateInput.acceptedByAct` / `acceptanceIdPrefix` threaded through `validateCandidate`;
  the successor entry records `input.acceptedByAct` instead of the constant.

Incumbent behaviour is unchanged when a caller does not supply the new fields (the incumbent
selective suite still passes 17/17, see `../w2/controls-selective-observed.txt`).

## CI-owned ownership (supplied by `ci-qualification.ts`)

- `acceptedByAct = CI-QUALIFICATION-RUN:github-actions:<runId>:attempt:<n>` (hosted) or
  `CI-QUALIFICATION-RUN:local:<token>` (local) — records the actual producing occurrence,
  never a fictional ACT.
- `acceptanceIdPrefix = "ACC-CQ04-CI"` — never the incumbent `ACC-CQ03` / CQ-03 ownership.

## Custody boundary

- The freshness decision authority (`freshness-status.ts`) is unchanged and remains the SOLE
  source of freshness. `ci-qualification.ts` only projects its `StatusReport` into a versioned
  outcome (`schema=cq04-ci-qualification-v1`, `policy=cq04-ci-policy-v1`).
- The bounded qualification route (`executeSelectivePlan`) is reused whole (plan → one gate
  invocation → post-run conservation → status-authority candidate validation → index custody
  recheck), with a CI-owned acceptance owner and a disposable invocation-scoped staging sink.
- Candidate writes are redirected through `createCiCandidateSink` into a physical staging dir;
  the tracked `accepted-receipts.index.json` and any sealed historical ACT evidence root are
  never written. Candidate preparation is NOT committed acceptance (`committedAcceptance=false`).
- No generic command runner, no workflow-provided executable selector: argv is built from the
  repository-owned kernel id (`--kernel renewal-budget`) inside the incumbent allowlist.
