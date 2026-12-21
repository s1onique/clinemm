# ACT-CLINEMM-AA-02-C3-C2-C1-EXACT-SUBJECT-BATCH-LIFECYCLE-CORRESPONDENCE-01 — Terminal report

ACT_ID=ACT-CLINEMM-AA-02-C3-C2-C1-EXACT-SUBJECT-BATCH-LIFECYCLE-CORRESPONDENCE-01

TERMINAL_DISPOSITION=D1 AA02_C3_C2_C1_EXACT_SUBJECT_BATCH_LIFECYCLE_SOURCE_QUALIFIED

## Custody and subject identity

- ENTRY_HEAD=59787e589f7795e9b04a6760c1453bc971419c87
- ENTRY_TREE=f365244a53795e204fa56dd1b01f331ad5be8bdb
- Repository `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`, origin
  `git@github.com:s1onique/clinemm.git`, branch `main`. Tracked tree clean at entry;
  protected stash `stash@{0}` (`SEP01-baseline-vscode`) preserved; no reset/checkout of
  protected state.
- PARENT_CUSTODY: the brief names parent repair commit
  `88d1e03d94e620084226353517b9003b41733ad9` (tree
  `749c562d0284f9007a75d7af262fd6b44d76dcaa`). That commit exists in the object database
  but is **not an ancestor of `main`** (it is an orphan duplicate of the same C3-C2
  tree/title; `git merge-base --is-ancestor` is false in both directions). The accepted
  C3-C2 content on the assigned checkout is carried by
  `59787e589f7795e9b04a6760c1453bc971419c87` (`child of 6ff28f0a3`), whose delta is the
  identical 26-file C3-C2 change set (production source fold + `sdk-tool-policies.ts`
  coherence guard, W1 witnesses, B1–B6 Dafny model + producer + harness + correspondence
  runner, evidence bundle). Parent manifest bytes verified: all 17 entries of
  `.factory/evidence/ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01/SHA256SUMS`
  re-check `OK` (exit 0) — `raw/gate-10-parent-manifest-verify.log`. Predecessor evidence
  is preserved untouched (no historical receipt edits).
- QUALIFYING_COMMITTED_SUBJECT_HEAD=63056d20f4405520383832eb68bb056b3eebc46b
- QUALIFYING_COMMITTED_SUBJECT_TREE=df4bd06d202c34ca91e42040bdde1e4c9614588b
- `git status --short` on the qualifying subject showed a clean tracked/staged tree
  (only this evidence directory untracked at capture time) — `raw/gate-00-subject.log`.

## Production delta (bounded, exposed by the mandated real witness)

PRODUCTION_DELTA_OR_NONE=ONE FILE: `apps/vscode/src/sdk/sdk-tool-policies.ts` — the two
V2 opaque-authority promotion return sites (`evaluateCommandToolApproval` and
`evaluateCommandToolApprovalWithPlan`, branch
`result.decision.kind === "ask" && risk.source === "risk_v2_structured_promotion" && risk.decision === "allow"`)
previously hardcoded `mandatorySeatbeltExecution: false`, which **lost the mandatory
containment obligation** on the repaired mixed-batch automatic path. They now propagate
`hostAuthorization.mandatorySeatbelt === true`. The promotion condition, the ALLOW
authority, the grant/owner/epoch binding, the execution plan and the containment
semantics are unchanged; the obligation can only strengthen executor fail-closed
containment (it never relaxes authority, never converts an ASK to an ALLOW, never
disables Seatbelt).

Discrepancy reproduction (RED): with the parent `sdk-tool-policies.ts`
(`59787e589`) restored temporarily and the rest of the qualifying subject fixed, the
real composed-seam witness observed the repaired mixed batch admitted as
`allow / risk_v2_structured_promotion` with `context.mandatorySeatbeltExecution === undefined`
at executor admission although the host authorization carried `mandatorySeatbelt: true`.
Targeted RED run: `AA02C3C2_CORRESPONDENCE=FAIL VITEST_TOTAL=13 VITEST_PASSED=12
VITEST_FAILED=1` — failure: `BATCH_AUTO_PATH (parent repaired mixed-batch path) …
plan + containment obligation conserved at executor admission`
(`raw/gate-06-w1-red-prefix.log`). GREEN on the committed subject:
`VITEST_TOTAL=13 VITEST_PASSED=13 VITEST_FAILED=0 FAILURES=0`
(`raw/gate-04-correspondence.log`). Cause is causally established (one line in each of
the two sibling promotion branches; ablation changes only that line).

## Real composed seam (reused C3-C1 harness; no parallel mock, no new subsystem)

REAL_COMPOSED_SEAM=`apps/vscode/src/sdk/__tests__/fixtures/aa02c3c1.composed-lifecycle-seam.ts`
(+ `aa01-c3-c3-c2-host-response-seam.ts`), additive opt-in options only
(`sandboxMode`, `helperUnavailable`, `liveAll`, `decisionSource/decisionReason`).
Exercised per lifecycle row: real command-array input → real `createShellTool`
normalizer/validator → real `buildSdkControllerResolveHostAuthorization` /
`buildSdkControllerPathAuthorityEvidence` → `getCommandHostAuthorization` →
`resolveSessionHostAuthorization` → `stripRequiresApproval` →
`applySeatbeltAuthorityEnvelope` → real `buildSdkControllerEvaluateCommandToolApproval`
→ `evaluateCommandToolApprovalWithPlan` + `evaluateCommandRiskWithParser` + real
`MvdanShHelper` (where authority is established) → real `SdkInteractionCoordinator`
(real card publication + `setTurnPhase` writes) → real `AgentRuntime` admission
revalidation (epoch/owner/grant) → real `createShellTool.execute` → **safely intercepted
counted executor** (the only effect sink; spawns nothing). Effective task ALL grant is
bound through the real host ingress (`driveSessionAutoApprovalOverride("all")` →
webview RPC → `SdkController.prototype.setSessionAutoApprovalOverride` →
`SessionAutoApprovalStore`); mandatory containment context is
`sandboxMode: "seatbelt-experimental"`. Disposable nonsensitive repository fixture
(`createDisposableRepo`). EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL, NOT LIVE.

## Lifecycle rows — executed model row vs REAL production observation

Model side: `aa02c3c2.correspondence-harness.dfy` compiled with
`dafny translate js --include-runtime` (verification ENABLED, Dafny 4.11.0) and executed
under bun; emitted rows in `correspondence/model-oracle-rows.txt`. Production side: the
three lifecycle tests in `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c3-c2.formal-correspondence.test.ts`.
Fields compared for ALL THREE rows (all seven emitted lifecycle fields):
`decision`, `manualPublished` (approval card publications —
`approval.ui.published.v2`), `approvalWaitCommitted` (DISTINCT committed
`awaiting_approval` phases; raw coordinator writes are asserted separately), `admitted`
(admitted OCCURRENCE lifecycles = distinct `toolCallId`; underlying per-entry executor
invocations reported separately), `terminal` (terminal dispositions of an ADMITTED
execution = non-error terminal tool results attributed to the admitted occurrence),
`admittedConstraintCount`, `terminalConstraintCount` (DISTINCT required
execution-constraint kinds carried into executor admission / conserved on the admitted
occurrence's terminal: `hardened-execution-plan` + `mandatory-seatbelt-containment`).

BATCH_AUTO_PATH_MODEL_AND_PRODUCTION_OBSERVATIONS:
- Model row: `decision=allow manualPublished=0 approvalWaitCommitted=0 admitted=1
  terminal=1 admittedConstraintCount=2 terminalConstraintCount=2`.
- Production (all-safe 2-entry positive control, task ALL + `seatbelt-experimental`):
  decision `allow / host_mode_all_seatbelt_required`, `override=all`, 0 branch hits,
  0 card publications, 0 raw phase writes / 0 distinct committed waits, 1 admitted
  occurrence (`toolCallId`) with 2 underlying per-entry executor invocations, hardened
  plan `transformedInput.commands` length 2 at both admissions,
  `context.mandatorySeatbeltExecution === true` at both admissions,
  `context.toolCallId/sessionId/runId` occurrence+owner identity present, 1 non-error
  terminal tool result attributed to the same `toolCallId`, constraint kinds 2 at
  admission / 2 at terminal. **All seven fields agree with the model row.**
- Production (parent repaired mixed-batch path `[cat alpha, grep -n alpha beta | head -20]`
  with complete real parser authority under the same grant + containment): decision
  `allow / risk_v2_structured_promotion`, 0 publications, 0 waits, 1 admitted occurrence
  (2 executor invocations), plan 2 entries, `mandatorySeatbeltExecution === true`
  (after the bounded repair; absent before — the RED), occurrence/owner identity and
  1 non-error terminal attributed to the occurrence; constraints 2/2. All seven fields
  agree with the SAME model row.

BATCH_OPAQUE_ASK_MODEL_AND_PRODUCTION_OBSERVATIONS:
- Model row: `decision=ask manualPublished=1 approvalWaitCommitted=1 admitted=0
  terminal=0 admittedConstraintCount=0 terminalConstraintCount=0`.
- Production (same mixed batch under task ALL + `seatbelt-experimental`, trusted helper
  unavailable ⇒ parser evidence absent / unestablished member authority): decision `ask`
  with governing source `host_mode_all_opaque_authority_indeterminate` (equals the
  executed model batch row `SAFE_OPAQUE` source; never `host_mode_all_seatbelt_required`
  / `host_mode_safe_only_rule`), `decision.reason` contains the opaque-indeterminate
  label, ONE card publication, TWO raw `awaiting_approval` writes = ONE distinct
  committed approval-wait phase, **0 admissions before operator authorization**, operator
  NO ⇒ still 0 admissions and 1 error terminal result (NOT an admitted terminal),
  constraint kinds 0/0. All seven fields agree with the model row.
- Control with the REAL parser helper on an unestablished opaque leaf
  (`echo hi | rm -rf "$HOME"`): genuine ASK (`source !== risk_v2_structured_promotion`),
  0 admissions before authorization, 1 card, 1 distinct committed wait.

BATCH_REVOKED_MODEL_AND_PRODUCTION_OBSERVATIONS:
- Model row: `decision=allow manualPublished=0 approvalWaitCommitted=0 admitted=0
  terminal=0 admittedConstraintCount=0 terminalConstraintCount=0`.
- Production (repaired mixed-batch automatic path, task ALL + containment; the bound
  grant is revoked to `none` after the ALLOW decision and before executor dispatch
  through the real host ingress): decision `allow / risk_v2_structured_promotion`,
  `override=none`, 0 card publications, 0 raw / 0 distinct committed waits, **0 executor
  admissions**, ONE error terminal result (`admission_authority_invalidated`) which is
  NOT an admitted terminal, constraint kinds 0/0. All seven fields agree with the model
  row. No stale automatic executor admission occurred.

MANDATORY_CONTAINMENT_AND_EXACT_ADMISSION_WITNESS:
At the real counted executor boundary (per admission) the witness asserts: occurrence
identity (`context.toolCallId === toolCallId`), owner identity
(`context.sessionId === sessionId`, `context.runId` present), the hardened execution
plan (`context.commandExecutionPlan.transformedInput.commands` covering BOTH batch
entries), and the mandatory containment obligation
(`context.mandatorySeatbeltExecution === true`) for BOTH the ordinary constraint-bearing
positive control AND the repaired mixed-batch automatic path. Absence of the obligation
was observed on the repaired path before the repair (RED) and treated as failure, not as
successful containment. No OS/kernel enforcement is claimed: the executor is safely
intercepted and spawns nothing.

CORRESPONDENCE_NEGATIVE_CONTROL:
`NEGATIVE CONTROL: the lifecycle comparator detects an intentionally inconsistent
oracle/fixture observation` PASSED (13/13 correspondence run). With the real production
observation fixed, the comparator detects deliberate model/oracle perturbations
(`admitted` flip, `manualPublished +1`, `approvalWaitCommitted +1`,
`admittedConstraintCount -1`, `terminalConstraintCount -1`) AND deliberate fixture/
production perturbations (`decision: ask`, `terminal: 0`); no production authority was
mutated and no unsafe command ran.

## Executed formal and source gates (all on the qualifying committed subject)

EXECUTED_FORMAL_AND_SOURCE_GATES:
- `raw/gate-00-subject.log` — HEAD `63056d20…`, tree `df4bd06d…`, clean tracked/staged.
- `raw/gate-01-repository-hygiene.log` — `bun factory/scripts/check-repository-hygiene.ts`
  **PASS** (24194 tracked paths, 0 ephemeral root fixtures, 0 non-portable paths), exit 0.
- `raw/gate-02-extension-typecheck.log` — `cd apps/vscode && bun run check-types`
  **exit 0** (tsc + vscode-compat + webview).
- `raw/gate-03-aa02-regression.log` — `vitest run src/sdk/__tests__/act-clinemm-aa-02-*.test.ts`:
  6 files passed / 2 skipped (the two oracle-gated correspondence suites, run by their
  dedicated runners), 50 tests passed / 32 skipped / 0 failed, exit 0.
- `raw/gate-04-correspondence.log` — `AA02C3C2_CORRESPONDENCE=PASS`
  `SUBJECT_HEAD=63056d20… SUBJECT_TREE=df4bd06d…`, `MODEL_SHA256=b601e625c00416bdb41266a985146fb2ea0e998dd3d8b72dd64e86b2ef88d9f4`
  (unchanged B1–B6 model+proof), `HARNESS_SHA256=2d49858d332d5ee2b178089b538004897252a143018dc2df94eb2e30cb9dad18`,
  `DAFNY_VERSION=4.11.0`, `TRANSLATE_EXIT=0`, `HARNESS_RUN_EXIT=0`,
  `HARNESS_ARTIFACT_SHA256=91d80b93557b4a6302832d4e195f52781ef2d4433382bc844feadb013d30837d`,
  `ORACLE_ROWS=9`, `VITEST_TOTAL=13 VITEST_PASSED=13 VITEST_FAILED=0 VITEST_SKIPPED=0 FAILURES=0`.
- Formal producer (`correspondence/raw/01-formal-verify.log`,
  `correspondence/formal-verify-receipt.json`): `VERIFY_EXIT=0 VERIFIED=45 ERRORS=0
  TIMEOUTS=0`, `AUDIT_EXIT=0 AUDIT_FINDINGS=0`, `NO_BYPASS_STATIC_SCAN=CLEAN`,
  `LEMMA_COUNT=24 WITNESS_METHODS=2`, `REQUIRED_ROSTER lemmas=22 missing=0 witnesses=2
  missingWitnesses=0`, `AA02C3C2_FORMAL_VERIFY=PASS`. Model sha unchanged and frozen in
  the producer; existing B1–B6 model and proof preserved (no competing proof model).
- `raw/gate-05-core-command-policy.log` — 32 suites passed / 2 pre-existing failed
  suites, 1052 tests passed, 65 skipped, exit 1; both failures pre-existing and unrelated
  (`raw/gate-11-baseline-diagnostics.md`).
- `raw/gate-06-w1-red-prefix.log` — targeted RED ablation (parent `sdk-tool-policies.ts`):
  12/13 passed, 1 failed (repaired mixed-batch containment obligation), exit 1.
- `raw/gate-07-batch-authority-witness.log` — W1/W2 batch authority witnesses: 7/7 pass.
- `raw/gate-08-c3c1-correspondence-regression.log` — AA-02-C3-C1 correspondence runner:
  `AA02C3C1_CORRESPONDENCE=PASS`, 16/16 tests, 14 oracle rows, exit 0.
- `raw/gate-09-containment-seatbelt-regression.log` — `seatbelt-all-r5-…` recon suite:
  4 failed / 5 passed, identical with parent source (pre-existing/unrelated; see
  `raw/gate-11-baseline-diagnostics.md`).
- `raw/gate-10-parent-manifest-verify.log` — parent C3-C2 SHA256SUMS: 17/17 `OK`, exit 0.

EXACT_SUBJECT_RECEIPT_BINDING:
Every receipt above was produced on the committed subject
`63056d20f4405520383832eb68bb056b3eebc46b` / tree
`df4bd06d202c34ca91e42040bdde1e4c9614588b` with a clean tracked/staged tree; the
correspondence receipt carries `SUBJECT_HEAD/SUBJECT_TREE` of that commit and the formal
receipt binds the same HEAD/TREE. Qualification source and model hashes are bound
(`MODEL_SHA256`, `HARNESS_SHA256`, `HARNESS_ARTIFACT_SHA256`, producer sha). No
qualifying source changed after the gates; evidence is committed separately, so the
qualifying subject and the final evidence successor identity are distinct.

FINAL_HEAD/TREE: recorded in the separate evidence commit that carries this report and
`SHA256SUMS`; qualifying subject `63056d20…` / tree `df4bd06d…` (see the evidence commit
identity reported with the ACT settlement).

ARTIFACT_IDENTITY=NOT_PRODUCED — no VSIX/CLI/desktop artifact was built, installed or
launched (VSIX packaging is operator-only).

LIVE_QUALIFICATION=NOT CLAIMED — source qualification only; no live workload witness and
no OS/kernel enforcement claim from the intercepted executor.

PARENT_C3_C2_SOURCE_STATUS=AA-02-C3-C2 source qualification is now **complete on an exact
committed subject**: the two P0 gaps (real lifecycle correspondence; exact-subject receipt
binding) are closed by committed subject `63056d20…` with executed nine-row
correspondence (6 batch rows + 3 real lifecycle rows) and exact-subject gates. Live
operational validation on an operator-packaged exact-head artifact remains separate and
operator-owned.

REMAINING_SCOPE_AND_REOPEN_CONDITION=None for D1 source qualification. Live validation of
a packaged exact-head artifact against the real Factory workload (operator-owned) and the
per-member cause for every incident wait remain outside this ACT. Reopen condition for
the corrected containment obligation: any production seam that admits an ALLOW execution
under `hostAuthorization.mandatorySeatbelt === true` without carrying
`mandatorySeatbeltExecution === true` to executor admission, or any change to
`apps/vscode/src/sdk/sdk-tool-policies.ts` V2 promotion branches, requires the
correspondence gate to be re-executed.
