# ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2 — RED/GREEN and guards

## Production source changes
**None.** `git diff --name-only ENTRY_HEAD..SOURCE_HEAD` is exactly one file:
`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
(test-only). No production seam was repaired, no fallback widened, no authority added or
removed, no public API change, no model edit.

## Witness defects found and corrected (bounded P1, witness-only)
1. **X14-2c** — `path.join(insideDir, ".", "package.json")` normalised the `/./` away
   before the policy saw it (a canonical positive, not alias pressure). Corrected to a
   literal `/./` alias with an explicit distinctness assertion; production operand
   mapping and admitted realpath are asserted. No production defect.
2. **X14-4a/b/c** — relabelled as trusted-boundary adversarial controls (real evidence
   constructed then passed directly into the real evaluator), not full runtime dispatch.
3. **X14-3d** (new positive) — positive authenticated parser-output transport through the
   real selected callback using `joinRunCommandsForParse` digest + structure; establishes
   the hardened `git diff` path without any shell execution.
4. **X14-3be** (new negative) — path-bearing negative under helper throw/malformed shows
   the V1 fallback is not an authority escalation.
5. **X14-4d** (new guard) — reachable model-supplied competing host fact; host facts win
   and forged facts never auto-grant a missing/outside operand.
6. **T04** — was only equality of two root arrays on a stable input. Rewritten to count
   actual backing-file reader invocations, snapshot before the path-evidence await, change
   (and expire) the roots during the await, prove the same pre-await snapshot drove the
   fact and the decision, and prove a fresh next occurrence re-reads (count 2) and sees the
   updated roots. The direct backing-file fixture seam is explicitly labelled; the test
   does NOT claim immediate revocation semantics for the global user setting.

## Witness expectation errors (no production change)
- **MKT-2b-ii** initially asserted `hasExecutionPlan === false`; actual retained plan kept
  the ASK entry without any `executionCapability`. Corrected to assert no capability.
- **S04c** initially asserted `mandatorySeatbeltExecution === false`; the runtime stamps
  only `true` (absent otherwise). Corrected to assert falsy plus absent create-only
  capability. No production RED.

## Actual RED requiring production change
**None.** No P0 correctness or trust blocker was observed; no speculative production edit
was made.

## Incumbent baseline failures observed during gate capture (pre-existing, not ACT-owned)
Recorded in `raw/03-core-command-policy.log` and `raw/10-incumbent-manager-e01-and-response.log`:
- `sdk/packages/core` `path-authority.temporary-external.test.ts`: `ReferenceError:
  mkdirSync is not defined` (missing import in the incumbent test file).
- `sdk/packages/core` `structured-command-risk.phase2-provenance.test.ts`: missing V3
  helper binary in this environment.
- `apps/vscode` `act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.host.test.ts`: ENOENT
  creating `<repo>/tmp/aa01c3c3c2-run-XXXXXX` — the repository `tmp/` directory does not
  exist in this clone (the suite requires `AA01_PROJECTION_RUN_DIR` or that directory).
- `apps/vscode` `command-job-manager.sandbox-integration.test.ts` two `env proof` tests:
  real Seatbelt child spawn returns `spawn_failed` in this environment.
These files are untouched by this ACT's single-file test-only delta; the failures are
environment/incumbent conditions present at ENTRY_HEAD.
