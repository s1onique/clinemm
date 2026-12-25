# ACT-CLINEMM-OPD-01-C9-ACCEPTED-OWNER-LIFECYCLE-AND-TERMINAL-LIVENESS-01

**TERMINAL_DISPOSITION = D2 — OPD01_C9_BOUNDED_PARTIAL_EXACT_REOPEN_REQUIRED**

Bounded, source-qualified repair delivered (W0/W1/W2 + short W4 gates). The
mandatory formal workstream W3 (Dafny successor model + `dafny verify`/`audit` +
compiled-model executable correspondence + semantic mutants + affected canonical
VTK/CQ subject refresh) was **not executed** in this session, and live
qualification is operator-owned. This ACT is therefore a bounded partial delivery,
not D1. See `EXACT_REOPEN_CONDITION`.

---

## ACTUAL_ROOT_ORIGIN_BRANCH_ENTRY_HEAD_TREE_CUSTODY

- root = `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
- branch = `main` (origin `git@github.com:s1onique/clinemm.git`)
- ENTRY_HEAD = `d07a1ab5e535f5e7577a6a92fcbbe73e9fc9653f`
- ENTRY_TREE = `b0df69a4a2ded3f156531c55e1ee9dfb357accc4` (== preparation snapshot; not already fixed)
- ENTRY working tree clean tracked/staged; protected stash `stash@{0} SEP01-baseline-vscode`
  preserved; 4 prunable worktrees untouched; no rebase/merge in progress.

## INCIDENT_SHA256_BUILD_IDENTITY_AND_EXACT_RECORD_JOIN

- Immutable ZIP (operator custody, outside repo): size 48735,
  sha256 `b3666f77b42432ece20a6214f462791d31e934a1a364baf1112acf83ebedd86d`.
- Build identity: extension `4.1.26-c679458ae`, sourceHead `c679458ae`,
  sourceTree `da3ccf479600808dca284e6a84f03db1a009b568`, bundle `4e53aba2...4d720b`;
  VTK pass in that build, LIVE NOT_CLAIMED.
- Record join + provenance limits: `evidence/c9-incident-projection.md`.
- Flight-recorder event 1897 (rejected terminal_occurrence_admission) + turn-state
  writers (first writer `task-start-init-task` idle→streaming) reproduce the
  incident class exactly.

## PREDECESSOR_CUSTODY_AND_CONSERVATION

- Predecessor artifacts byte-exact (untouched): C3-C5/C3-C7/C3-C8/C3-C9 configs,
  tests, reports, evidence, Dafny models/manifests under `tools/formal-verification`.
- C3-C9 queued-prompt A→B→C route and C8 pre-translation rejection / deferred-
  generation atomicity conserved and re-verified GREEN (36 passed on compiled `@cline/core`).

## ACTIVATION_ROUTE_INVENTORY_AND_CAUSAL_FIRST_DIVERGENCE

Activation routes that start a new occurrence:
1. `pending_prompt_submitted` (queued user / host completion-continuation / BCB) —
   calls `supersedeAcceptedOwner()` (coordinator ~6007). COVERED by C3-C9.
2. `SdkTaskStartCoordinator.initTask` (fresh task on reused controller, writer
   `task-start-init-task`, prompt via `fireAndForgetSend`) — **no supersession**.
3. `reinitExistingTaskFromId` (resume/regenerate, writer
   `task-start-reinit-existing-task`) — **no supersession**.
4. Fresh controller (`new Controller`) — no prior owner (first bind).
5. Direct send / followup-coordinator — drains through `pending_prompt_submitted`.

**First divergence**: the coordinator is constructed once (`SdkController.ts:3935`);
`acceptedOwnerRunId` is assigned only in `supersedeAcceptedOwner` /
`bindAcceptedOwnerOccurrence` (never cleared at `clearTask`, session change, or an
admitted terminal). `taskStart`'s `setTurnPhase` writes directly to the tracker and
never touches the coordinator. A fresh task via `initTask` on the reused
coordinator therefore leaves the predecessor `acceptedOwnerRunId` bound (gen 1); the
successor's own `iteration_start` cannot rebind (bound owner rejects a differing
run); the successor's authentic terminal is rejected by
`isTerminalOccurrenceAuthorized` (phase streaming, not idle; occurrence ≠ bound
owner). Verified against committed source at entry HEAD.

## RED_SEAM_ASSERTION_AND_CAUSAL_DISCRIMINATOR

- New witness: `apps/vscode/src/sdk/__tests__/opd01c9.accepted-owner-lifecycle.test.ts`
  driven by `apps/vscode/vitest.config.opd01c9.ts` (compiled `@cline/core`).
- Drives the REAL `controller.initTask` (reused Controller), the REAL `AgentRuntime`
  stagnation authority (5/2/4 policy, applied stop), and the REAL
  `RuntimeEventAdapter` translation — only VS Code host + session transport doubled.
- **RED (after genuine B terminal delivery)**: L1 failed at
  `expect(state.phase).toBe("resumable")` receiving `"streaming"` — authentic B
  stagnation terminal rejected at admission because predecessor A retained
  authority. `evidence/c9-red-after-delivery.log`.

## REPAIR_DELTA_OR_ALREADY_FIXED_ATTRIBUTION

Not already fixed (entry HEAD == preparation snapshot). Bounded repair (commit `cb96b702`):
- `sdk-session-event-coordinator.ts`: public `notifyTrustedTaskActivation()` →
  `supersedeAcceptedOwner()`.
- `sdk-task-start-coordinator.ts`: optional `onTrustedTaskActivation` callback
  invoked immediately BEFORE both task-start `streaming` writes (initTask +
  reinit), i.e. before the successor start can bind.
- `SdkController.ts`: wire `onTrustedTaskActivation` →
  `sessionEvents.notifyTrustedTaskActivation()`.
- `vitest.config.ts`: exclude the new test from the default suite (compiled-artifact
  precedent). `vitest.config.opd01c9.ts`: dedicated route.

No safety rule relaxed: admission fence unchanged; owner NOT cleared at terminal;
reuses the pending-start + single-slot displaced guard + monotonic generation.

## GREEN_ROSTER_AND_NEGATIVE_CONTROLS

- `evidence/c9-full-config-postcommit.log`: 5 files, 36 tests PASSED (C3-C5 8,
  C3-C7 12, C3-C8 10, C3-C9 3, C9 3), EXIT=0 — incumbent admission-fence/owner-
  adoption/deferred-marker witnesses conserved with the repair in place.
- New C9 witnesses: L1 (incident A→B), L2 (same-run repeated iteration: no spurious
  supersession/generation advance), S3 (SYNTHETIC_REAL: delayed predecessor A replay
  after B terminal cannot revoke B). GREEN after restore: `evidence/c9-restore-green.log`.
- SYNTHETIC_REAL labelling used for the adversarial ordering witness (S3).

## ABLATION_AND_EXACT_RESTORE

`evidence/c9-ablation-red.log`: reverting the 3 source files re-fails L1 AFTER
genuine B stagnation terminal delivery (`expected 'streaming' to be 'resumable'`)
and S3 (owner retained) — 2 failed / 1 passed. Exact bytes restored and verified
byte-identical (`git diff | diff - repair.patch` == IDENTICAL). Post-restore GREEN
(`evidence/c9-restore-green.log`, 3 passed).

## DAFNY_MODEL_SCOPE_PREMISES_VERIFY_AUDIT

**NOT EXECUTED (outstanding W3).** No new/successor Dafny model, no
`dafny verify`/`audit` on new/affected models, no repository assumption/closure
audit. Historical model files/receipts preserved untouched.

## FORMAL_MUTANT_RESULTS

**NOT EXECUTED (outstanding W3).** No semantic mutants (M1–M6) run.

## EXECUTABLE_CORRESPONDENCE_ROSTER_AND_RESULTS

**PARTIAL / NOT MANDATORY-COMPLETE.** The real production-seam witnesses
(L1/L2/S3) run against the actual `SdkController.initTask` /
`SdkSessionEventCoordinator` / `AgentRuntime` / `RuntimeEventAdapter` path, but
there is NO compiled-model-derived oracle and no complete A→B→C state-delta join /
mutant correspondence — the model-derived correspondence required by W3.5 is absent.

## EXACT_SUBJECT_HASH_FRESHNESS_AND_AFFECTED_VTK_CQ_DISPOSITION

- SUBJECT_HEAD = `cb96b70263afbd7be038b70f3da8da684ea9f089`
- SUBJECT_TREE = `9f137b602dc79fed900f576612a3ead6210cfb7e`
- No canonical VTK/CQ subject refreshed/requalified; affected formal/VTK subjects
  for this new activation route were not registered or refreshed (W3 gap), so NO
  canonical gate PASS is claimed. Local scoped PASS only.

## REGRESSION_TYPECHECK_LINT_AND_GATE_RESULTS

- `opd01c9` full config (post-commit): 36 passed, EXIT=0.
- host TypeScript `cd apps/vscode && bunx tsc --noEmit`: EXIT=0.
- biome lint on 4 changed TS files: EXIT=0.
- `bun factory/scripts/check-repository-hygiene.ts`: PASS (27216 tracked paths), EXIT=0.

## ACT_OWNED_DIAGNOSTICS

None added. No new production diagnostics or temporary scaffolding; no
provider-config, stagnation/TWL policy, or recovery-accounting change.

## SUBJECT_HEAD_TREE_FINAL_HEAD_TREE

Source commit `cb96b70263afbd7be038b70f3da8da684ea9f089` /
tree `9f137b602dc79fed900f576612a3ead6210cfb7e`. Evidence-only delivery commit
follows (no changed qualification participant after execution).

## COMMITS_AND_EVIDENCE_PATH_SHA256SUMS

- source+tests+config: `cb96b70263afbd7be038b70f3da8da684ea9f089`
- evidence: `docs/acts/ACT-CLINEMM-OPD-01-C9-ACCEPTED-OWNER-LIFECYCLE-AND-TERMINAL-LIVENESS-01/`
  (`REPORT.md`, `SHA256SUMS`, `evidence/`).

## WORK_LEDGER_SETTLEMENT

Host-backed `.leamas/ledger/` was not mutated in this session; the session
work-ledger children (`repository-hygiene`, `extension-typecheck`) are settled via
the host-backed verification channel; `root` is attested as this bounded D2 account.

## ARTIFACT_QUALIFICATION=NOT_EXECUTED_OPERATOR_OWNED

No VSIX build/package/install, no release, no GUI automation.

## LIVE_QUALIFICATION=PENDING_OPERATOR

## OPERATOR_HANDOFF

Source-qualified only. Build manually from commit `cb96b70263afbd7be038b70f3da8da684ea9f089`.
Operator live witness: start a fresh task after a previous run on the same
extension host, capture the authentic runtime terminal with its real run ID, and
confirm the host admitted owner matches, the phase is truthful non-Working
(`resumable`/completed) with the correct pause reason, and no extra inference or
action follows the applied stop absent a valid continuation.

## NONBLOCKING_RESIDUE

- predecessor C3-C7/C3-C8/C3-C9/C4-C1 tests are not in the base vitest exclude
  (pre-existing; left untouched by scope).

## EXACT_REOPEN_CONDITION

Execute W3: author a versioned successor Dafny model for the activation→terminal
ownership closure; run `dafny verify` + `dafny audit` (+ assumption/closure audit)
under the repository-pinned nix toolchain; build the compiled-model-derived
executable correspondence oracle and run it across the W1/W2 rows incl. stateful
A→B→C; run the mandatory semantic mutants M1–M6; register/refresh the affected
canonical VTK/CQ subjects and capture exact argv/versions/exit codes/receipts.
Then D1 may be re-evaluated (live qualification remains operator-owned).
