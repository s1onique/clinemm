# Terminal report — ACT-CLINEMM-EAC-TOCA-C5-C3-C6 (bounded canonical correspondence convergence)

Date: 2026-12-18. Entry subject: commit `25a24d3c6` admitted (working tree clean,
no intervening legitimate change discarded). Scope executed: W1 reconciliation,
W2 canonical evidence binding, W3 terminal accounting. No production runtime
repair and no broad architectural investigation was launched.

## Terminal decision block (populated from execution)

```
ENTRY_HEAD=25a24d3c6
ROSTER=30 rows (L01-L08, R01-R07, D01-D09, Q03-Q08) — identity roster UNCHANGED
MODEL_SHA256=c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d (matches frozen TOCA_HANDOFF_MODEL_SHA; NO reconciliation needed)
DAFNY_VERIFIED=147, 0 errors (re-measured this session, raw/dafny-verify.log) = frozen TOCA_HANDOFF_VERIFIED; NOT stale
BRIDGE_TESTS_PASSED=16 (fresh Vitest JSON, correspondence-run/bridge-vitest.json)
REQUIRED_CASE_IDENTITIES=16
ROWS_ESTABLISHED=L01,L02,L03,L04,L05,L06,L07,L08,R01,R02,R03,R04,R05,R07,D02,D04,D07,D08,D09,Q03,Q04,Q05,Q06 (23)
ROWS_PARTIAL=R06,D01,D03,D05,D06,Q07,Q08 (7)
ROWS_NOT_ESTABLISHED=NONE (0)
PRODUCER_RESULT=FAIL (7 failures, all REQUIRED_ROW_PARTIAL) — fail-closed semantics preserved; producer NOT weakened
WITNESS_BINDINGS=12 new exact case identities bound in kernels.ts; 3 capture-boundary cases now declared with LITERAL titles so their executed identities are bindable by exact title
ACCEPTANCE_VALIDATOR=unchanged (validateTocaHandoffCorrespondenceRoster / validateTocaHandoffGateReceipt); gate suite 59 pass / 0 fail, 348 expect()
SEMANTIC_TYPECHECK=CHECK_TYPES_EXIT=0 (bun run protos && tsc --noEmit && check-types:compat && check-types:webview)
REPOSITORY_HYGIENE=repository-root hygiene gate PASS: 19009 tracked paths, 0 ephemeral root fixtures

## W1 — Evidence reconciliation

See `w1-row-accounting.md`. Summary: the sixteen executed composed witnesses map
to the 30-row roster; 23 rows are COMPLETE, 7 PARTIAL, 0 NOT_ESTABLISHED. Every
verdict is derived from the assertions of the mapped executed cases and the
production boundary they cross, not from titles or pass counts. The six required
accounts (recovery-cycle vs provider-dispatch granularity; teardown and
diagnostic-capture-failure conservation; stuttering physical phase writes vs
logical publications; retained completion intent across late settlement; stale
activation provenance with a non-exhausted successor; remaining negative-payload
and batch-ordering discriminators) are recorded there with their honest limits.

## W2 — Canonical evidence binding (what changed)

1. `tools/formal-verification/gate/kernels.ts`
   - 13 new exported case-identity constants for the executed witnesses
     (`TOCA_HANDOFF_CASE_L04_R01` … `TOCA_HANDOFF_CASE_CAPTURE_BOUNDARY_THROWS`)
     plus module-local aliases, following the incumbent naming convention.
   - `TOCA_HANDOFF_CORRESPONDENCE_ROWS`: the stale `cases`/`scope` bindings were
     replaced by the genuinely executed case identities. Row idents, obligations,
     row ordering and the exact 30-row roster are UNCHANGED. No row was removed,
     no obligation softened, no `scope` widened beyond what the mapped cases
     assert.
2. `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
   - The three capture-boundary cases moved from one `it.each` (title produced by
     `%s` interpolation) to an explicit literal-title table iterated into `it`.
     The bodies and the executed titles are BYTE-IDENTICAL to the before-state
     (verified: `bridge-vitest-pre-change.json` and
     `correspondence-run/bridge-vitest.json` report the same 16 passed titles).
     Reason: the productive acceptance control
     `bridgeSource.includes(caseIdentity)` requires the identity to be present
     verbatim in the bridge source, and the canonical producer matches the
     EXECUTED title; only a literal title satisfies both. No assertion was
     removed or relaxed.

## W3 — Terminal accounting

**COMPLETE (23):** L01, L02, L03, L04, L05, L06, L07, L08, R01, R02, R03, R04,
R05, R07, D02, D04, D07, D08, D09, Q03, Q04, Q05, Q06.

**PARTIAL (7)** — with the minimal executable work needed to close each:

| Row | Minimal executable work |
| --- | --- |
| R06 (pause retains exhaustion, late fact, intervention) | Add ONE discriminator that drives a REAL pause/suspend (not the completion hold) after bounded recovery exhaustion and asserts recovery accounting unchanged, J still owed, zero autonomous dispatch, then late authentic settlement once and authorized Resume. Today only the hold (`session-event-bcb-hold-resumable`) and late settlement are asserted. |
| D01 (owned terminal vs running/unknown/unretained, nonzero, cancelled) | Add observations of a NONZERO-exit owned terminal job, a CANCELLED owned job, an UNKNOWN job id and an UNRETAINED/evicted terminal job, asserting truthful classification and that only the owned terminal obligation discharges J. |
| D03 (dropped callback + negative cases + missing fact/wrong invocation/aborted) | Add negative-payload discriminators for a missing-fact payload, a wrong-INVOCATION identity on the same tool, and an `aborted: true` payload, plus the admitted dropped-callback ablation (callback withheld ⇒ J stays owed, no publication). |
| D05 (capacity, duplicates, mixed jobs, eviction/re-observation) | Add a duplicate-registration observation under the SAME invocation identity asserting the real accumulation/capacity behaviour, and a mixed-JOBS case (two distinct owed jobs of the SAME owner plus the foreign obligation) asserting only the addressed job discharges. |
| D06 (sequential admitted; parallel/batch ordering remaining) | Add a batch-ordering discriminator where ONE provider dispatch emits TWO tool calls (two status observations, or a settling status plus a completion proposal), asserting order-invariant conservation and at-most-one publication. |
| Q07 (multi-job/mixed owner, parallel-batch conservation) | Same multi-job + batch composition as D05/D06, asserting the exact affected set, no foreign discharge and no runtime relaunch. |
| Q08 (terminal taxonomy + notify/outstanding/unknown/containment predicates) | Add a witness driving the REAL notify/wake predicates (today `hasActiveNotify`/`wasWakeDelivered`/`wasWakeDispatchRequested`/`wasWakeDispatchFailed` are fixture stubs) over owned-terminal, nonzero, cancelled, running, unknown and unretained jobs. |

D01/D03/D05/D06/Q07/Q08 are closable by ONE composed discriminator suite (negative
payload classes + terminal taxonomy + multi-job/batch composition); R06 needs one
pause-transition discriminator. No production runtime repair is implied by any
of them: every gap is a missing ASSERTION at an already-real production boundary.

## Explicit limitations (honest)

- The correspondence producer still FAILS (7 PARTIAL rows). Final target
  qualification is therefore NOT achieved and D1 is NOT claimed.
- The formal-verify and mutation-campaign external gates were NOT re-executed in
  this session. The model bytes are unchanged from `c7e68b88e`; `dafny verify`
  was re-measured (147 verified, 0 errors) but `formal-verify` receipt markers,
  the mutation campaign (M01–M08 / G01–G04) and the canonical scoped/unscoped
  adversarial gates were not re-run.
- The composed witness keeps its disclosed substitutions: scripted provider
  transport, injected legacy Elm completion-authority provider, and the
  `LocalRuntimeHost` session-service / runtime-builder stubs. Evidence class is
  REAL_PRODUCTION_SEAM, not LIVE.
- No packaging, no push and no live qualification was performed.
- Only a genuine `it.each` → literal-title refactor was made in the witness; the
  16 executed titles and every assertion are unchanged (before/after JSON in
  `raw/` and `correspondence-run/`).

3. Nothing in `vtk-qualify.ts`, the producer, the bridge config, the typecheck
   project or the Dafny model was touched. Fail-closed acceptance semantics are
   preserved: the fresh producer run FAILS with 7 `REQUIRED_ROW_PARTIAL` failures
   and the acceptance validator still refuses any receipt whose
   `ROWS_NOT_ESTABLISHED` is not `NONE`.

Fresh producer execution (invocation-owned, non-stale directory):
`.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C6-CANONICAL-CORRESPONDENCE-CONVERGENCE-01/correspondence-run/`
(`correspondence-receipt.txt`, `correspondence.log`, `bridge-vitest.json`,
`bridge-vitest.log`, `witness-typecheck.log`, `witness-inclusion.log`).
Per-row verdicts are preserved in `correspondence.log` (`ROW <id> <STATUS> :: …`).

D1_CLAIM=NO — 7 mandatory rows remain PARTIAL; canonical qualification gates NOT passed
PACKAGING=NOT_EXECUTED_OPERATOR_ONLY
PUSH=NOT_EXECUTED
LIVE_QUALIFICATION=NOT_EXECUTED_OPERATOR_ONLY
```
