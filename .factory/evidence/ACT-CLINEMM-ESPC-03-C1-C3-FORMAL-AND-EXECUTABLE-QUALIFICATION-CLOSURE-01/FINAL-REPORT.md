# ACT-CLINEMM-ESPC-03-C1-C3-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01 — FINAL REPORT

Disposition: **D2 — ESPC03_C1_C3_BOUNDED_PARTIAL_QUALIFICATION_GAP**

## Custody & identity

- Repository: s1onique/clinemm, origin git@github.com:s1onique/clinemm.git, branch `main`
- Execution root: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
- ENTRY HEAD: `3af0c05104f3267078b91c2a0ca83e3f7327b24c` / tree `0d016130b6498273635f118fcc28ad45dbcc0df8` (clean — matches the independent-review subject)
- QUALIFYING / FINAL HEAD: `a96faaa1d282a6e4a86337a69f4f97864c359e75` / tree `e97247c5540717d090efc6ec3d8fb6ebe2aa90b1`
- Protected stash `stash@{0}: On main: SEP01-baseline-vscode` untouched; 4 foreign prunable worktrees untouched.
- Predecessor D2 evidence preserved byte-exact at `.factory/evidence/ACT-CLINEMM-ESPC-03-C1-C2-ACTIONABILITY-AND-CAUSE-CONSERVATION-CLOSURE-01/`.

## PRODUCTION_DELTA = NONE

No production source byte was modified in this ACT. The only committed delta is a
test-only witness correction (below). F03 was NOT probed, so the registered
conditional shell-completeness exception was not exercised.

## W1a #1 — R21a actionability observer (DONE, executed)

`PRODUCTION_DELTA=NONE`; test-only:
`sdk/packages/agents/src/agent-runtime.execution-stagnation-actionability.espc03c1c2.test.ts`

The predecessor asserted absence of `bounded_objective_recovery` /
`bounded_objective_selection` kinds against
`executionStagnationDecisionSnapshot().records()`. Neither kind exists in
`ExecutionStagnationDecisionRecordKind`, so the filter could never observe an
activation — the assertion was VACUOUS and would have passed even if R2 had
actually activated.

Replaced with a real source-boundary observer: `runtime.subscribe()` captures
emitted `status-notice` events whose `metadata.kind === "bounded_objective_recovery"`
(the incumbent R2 activation/selection seam), asserted empty in the
reconnaissance-exhausted case.

Added a POSITIVE CONTROL proving the observer sees a real activation:
`warmupCycles(4)` then 15 unproductive rounds drives the real R1 admission
authority (migrated finite task-global composition => episode allowance 2)
`inject` -> `inject` -> `allowance_exhausted`, and the observer records
`reason=execution_stagnation_recovery_allowance_exhausted`,
`phase=selection_started`, `activation>=1`.

Executed GREEN: `bunx vitest run <file>` => **2 passed / 2**, exit 0
(`w1a-r21-observer.log`).

## W2 — Dafny baseline only (NOT current qualification)

`dafny 4.11.0` (default PATH). Per-file verify on the STALE models:
parent **43** / f02 **55** / f08 **42** verified, 0 errors
(`w2-dafny-baseline-old-models.log`). This is the historical baseline and
establishes NOTHING about today's implementation: the parent model still uses
all-unseen novelty, preserves the prior streak and lacks the independent-cap
decision; F02 still all-unseen; F08 still lacks the independent reason.

NOT DONE: amended P01–P07 clauses, fresh verify on the amended closure, fresh
`dafny audit`, semantic mutants M1–M7.

## W4 — composed campaign REFUSED (executable evidence)

Ran inside the pinned Nix dev shell
(`nix develop path:./tools/formal-verification --offline`, dafny 4.11.0,
z3 4.16.0, node v22.22.3) with bun 1.4.4 (`~/.bun/bin/bun`):

```
env -u FORCE_COLOR -u NO_COLOR bun \
  tools/formal-verification/verification/espc02.composed.campaign.ts \
  --ref a96faaa1d282a6e4a86337a69f4f97864c359e75 \
  --out-dir .factory/tmp/espc03c1c3-campaign-pinned1
```

=> exit **1**, `verdict=CAMPAIGN_REFUSED reasons=49`, all 9 phases
`NOT_EXECUTED`, `final=FAIL` (`w4-campaign-refusal-pinned.log`,
`w4-campaign-receipt-refused.json`).

Decisive blocking reasons:
- `FROZEN_ENTRY_DIGEST_MISMATCH` on the frozen ESPC-02 evidence roots for
  `sdk/packages/shared/src/agents/execution-stagnation.ts`, three test files and
  `sdk/packages/agents/src/agent-runtime.execution-stagnation-progress-authority.esr01.test.ts`.
  The accepted ESPC-03/C1/C1-C1/C1-C2 production repairs changed those bytes, so
  the frozen-custody manifests of the historical ESPC-02 campaigns can no longer
  match; the campaign precondition gate refuses before any phase runs.
- `CONSERVED_DIGEST_DRIFT:sdk/packages/shared/src/agents/execution-stagnation.ts`

A first run outside the pinned shell additionally recorded
`EFFECTIVE_TOOL_MISSING:z3`, `EFFECTIVE_TOOL_NOT_PINNED:node:v26.0.0:expected=v22.22.3`,
`EFFECTIVE_TOOL_NOT_PINNED:bun:1.3.14:expected=1.4.4`; those tool-pin reasons
disappear inside the pinned shell, leaving the frozen-custody digests as the
remaining blocker.

## W4 — host gates on the committed subject

- `repository-hygiene`: **PASS** — "28139 tracked paths, 0 ephemeral root
  fixtures, 0 non-portable tracked paths".
- `extension-typecheck` (`bunx tsc --noEmit` in `apps/vscode`): **exit 0**.

Neither is transferable to a later subject, and neither establishes formal
correspondence.

## Explicit residuals (each is a D2 blocker)

1. **W2 proof amendments** P01–P07 not written; no fresh `dafny verify` on an
   amended closure; no fresh `dafny audit`; no amended correspondence oracle.
2. **M1–M7 semantic mutants** not executed.
3. **W3 independent executable correspondence** P01–P07 + adverse controls not
   executed; R04 and G01–G08 composed crosswalk not executed.
4. **W1a #2 (R22)** real applied occurrence/cause correspondence through
   `turn-abort-origin.ts`/`terminal-occurrence-attribution.ts`, incident
   projector, session settlement and pause projection not composed.
5. **W1a #3 (R24/Q07)** reconciled novel/repeat + cap-sequence counter witness
   not executed.
6. **W1b (R23/F03)** shell-completeness probe NOT_EXECUTED (neither RED nor
   NOT_REPRODUCED).
7. **Canonical CQ** `espc02.epistemic-progress-authority` NOT renewed — no fresh
   accepted receipt; campaign refused.
8. **Ledger**: root NOT attested. Host ledger terminal settlement was NOT
   accepted as qualification authority.

## Classification invariants

LIVE_CAUSAL_ATTRIBUTION=CAPTURE_INSUFFICIENT, VSIX_BUILD=NOT_EXECUTED,
INSTALL=NOT_EXECUTED, LIVE_DOGFOOD=OPERATOR_PENDING. Source-only; no live
qualification; no inference of GUI install or real-incident resolution.
EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (not LIVE).
