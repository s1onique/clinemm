# Terminal report — ACT-CLINEMM-EAC-TOCA-C5-C3-C6 (D01 / D03 / Q08 correspondence closure)

Date: 2026-12-18. Entry subject: commit `3817ca65b` (working tree clean at entry;
no intervening legitimate change discarded). Scope executed: bounded
terminal-taxonomy and negative-authentication correspondence closure for D01,
D03 and Q08. No production runtime repair was launched (none was implied).

## Terminal decision block (populated from execution)

```
ENTRY_HEAD=3817ca65b
ROSTER=30 rows (L01-L08, R01-R07, D01-D09, Q03-Q08) — identity roster UNCHANGED
MODEL_SHA256=c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d (unchanged)
BRIDGE_SHA256=59bca7a2f3b3715a61cd1893f92761a2e7c3230270b0d52163924e3a7123dd19
BRIDGE_TESTS_PASSED=19 (fresh Vitest JSON, correspondence-run/bridge-vitest.json)
REQUIRED_CASE_IDENTITIES=19
WITNESS_IN_PROGRAM=YES
SEMANTIC_TYPECHECK (tsconfig.c5c3c1.json, --noEmit) EXIT=0 (correspondence-run/witness-typecheck.log = 0 bytes, producer TYPECHECK exit=0)
ROWS_ESTABLISHED=L01,L02,L03,L04,L05,L06,L07,L08,R01,R02,R03,R04,R05,R07,D01,D02,D03,D04,D07,D08,D09,Q03,Q04,Q05,Q06,Q08 (26)
ROWS_PARTIAL=R06,D05,D06,Q07 (4)
ROWS_NOT_ESTABLISHED=NONE (0)
PRODUCER_RESULT=FAIL (4 failures, all REQUIRED_ROW_PARTIAL) — fail-closed semantics preserved; producer NOT weakened
ACCEPTANCE_VALIDATOR=unchanged (gate suite 59 pass / 0 fail, 351 expect(), raw/gate-suite.log)
REPOSITORY_HYGIENE=repository-root hygiene gate PASS: 19024 tracked paths, 0 ephemeral root fixtures (raw/repository-hygiene.log)
EXTENSION_TYPECHECK=bun run check-types EXIT=0 (protos + tsc + check-types:compat + check-types:webview; raw/extension-typecheck.log)
```

## W1/W2 — What changed

1. `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
   - **D01 terminal taxonomy** (new literal-title composed witness): drives the
     REAL `CommandJobManager` lifecycle + REAL `command_status` tool over the
     composed fixture: RUNNING job (truthful `running`, no obligation
     fabricated, no completion published); CANCELLATION (`manager.cancel` →
     `cancelled`); SUCCESSFUL EXIT (`exited` / exitCode 0, only the addressed
     job settles); NONZERO EXIT (`exited` / exitCode 3, exact affected set);
     UNRETAINED terminal job (real bounded FIFO eviction at the manager's own
     injectable `maxTerminalJobs: 1` retention bound; manager returns
     `unknown_job`, `observeTerminalJob` returns null, the REAL tool returns
     the compact receipt's canonical classification with `outputRetained: false`
     / `observation: "evicted_receipt"`); UNKNOWN identity (truthful
     `unknown_job` from `status`/`cancel`, tool payload `{ok:false,
     error:"unknown_job: <id>"}`, cannot discharge). The owed cancelled
     obligation and the foreign obligation are conserved; `emitSubmitAndExit`
     publishes ZERO authoritative completions.
   - **D03 negative authentication** (new literal-title composed witness):
     (1) missing terminal fact (payload without `state`) → commit returns 0, J
     owed, nothing published; (2) wrong invocation identity (authentic payload
     under a never-registered toolCallId) → returns 0 and the authentic
     registration is CONSERVED; (3) aborted handoff (production
     `discardDeferredCanonicalObservations` drops the deferred observation
     before commit) → the late authentic handoff settles nothing; (4) dropped
     committed-result callback ablation (auto-commit OFF) → registered but J
     owed and nothing published; then the preserved POSITIVE CONTROL: the SAME
     authentic handoff delivered through the EXACT production
     `onToolResultCommitted` closure settles J EXACTLY ONCE
     (`commitSettledCounts === [1]`), a duplicate settles nothing (`[1, 0]`),
     foreign obligation conserved, exactly one authoritative completion.
   - **Q08 production predicates** (new literal-title composed witness): asserts
     the REAL `BackgroundNotifyCoordinator` / `CommandJobManager` predicates —
     notify (`registerMarker` → `hasActiveNotify`, `activeNotifyCountForOwner`),
     wake (`wasWakeDispatchRequested` / `wasWakeDelivered` /
     `wasWakeDispatchFailed` / `isWakeAuthoritySettled` truthful false, host
     mutators refuse to promote a never-dispatched job),
     outstanding-obligation (`unconsumedOwnedTerminalJobIdsForOwner` exact set,
     count, foreign isolation), unknown-job (`unknown_job`,
     `observeTerminalJob` null), containment (job-specific
     `terminalDispositionFor`, `resolveContainmentRequirement` owner_mismatch /
     insufficient_evidence / stale_evidence / resolved / no_matching_requirement,
     non-mutating refusals, containment guard keeps the obligation
     OUTSTANDING). No fixture stub is asserted; the consume decision (and
     therefore the legacy policy seam) is never invoked, so nothing here
     substitutes legacy policy for the production-selected Elm authority.
   - Minimal fixture extensions (no production change): `composeFixture` option
     `maxTerminalJobs` forwarded to the real
     `CommandJobManagerOptions.maxTerminalJobs`; `armCommandStatus(..., input?)`
     + `ScriptedModel.commandStatusToolCall.input` so the running job is
     observed with `waitMs: 0`. The sixteen incumbent witnesses and their
     assertions are unchanged and still green.
2. `tools/formal-verification/gate/kernels.ts`
   - three new exported case-identity constants
     (`TOCA_HANDOFF_CASE_D01_TERMINAL_TAXONOMY`,

## W3 — Terminal accounting

**COMPLETE (26):** L01, L02, L03, L04, L05, L06, L07, L08, R01, R02, R03, R04,
R05, R07, D01, D02, D03, D04, D07, D08, D09, Q03, Q04, Q05, Q06, Q08.

**PARTIAL (4, unchanged, out of this task's scope):** R06, D05, D06, Q07.

**NOT_ESTABLISHED (0).**

## Explicit limitations (honest)

- The correspondence producer still FAILS with the 4 remaining
  `REQUIRED_ROW_PARTIAL` rows (R06, D05, D06, Q07) — as expected; final target
  qualification is NOT claimed and D1 is NOT claimed.
- No formal-verify / mutation-campaign / adversarial-gate re-execution was
  performed: the Dafny model bytes are unchanged in this task.
- Evidence class of the composed witnesses is REAL_PRODUCTION_SEAM (not LIVE);
  the fixture's disclosed substitutions are unchanged.
- Q08 asserts the production notify/wake/outstanding/containment predicates of
  the real composed coordinator without invoking the consume-terminal decision;
  the Elm kernel is therefore not exercised (and not substituted).
- No packaging, no push and no live qualification was performed.
- Raw evidence: `correspondence-run/` (receipt, log, fresh Vitest JSON),
  `raw/` (correspondence producer, gate suite, repository hygiene,
  extension typecheck).

     `TOCA_HANDOFF_CASE_D03_NEGATIVE_AUTHENTICATION`,
     `TOCA_HANDOFF_CASE_Q08_PRODUCTION_PREDICATES`) with module-local aliases,
     following the incumbent naming convention;
   - `TOCA_HANDOFF_CORRESPONDENCE_ROWS`: D01 / D03 / Q08 `cases` bound to the
     fresh executed identities (incumbent cases retained) and their `scope`
     changed `PARTIAL` → `COMPLETE`. Row idents, obligations, ordering and the
     exact 30-row roster are UNCHANGED; the other 27 rows are untouched.
