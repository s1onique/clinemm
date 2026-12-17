# ACT-CLINEMM-EAC-TOCA-C5-C3-C5-CORRECTION01 / L07-R07 — bounded production lifetime-isolation qualification

Entry anchor: `037cdef6f97265d243cbe1d66fddcdac612733e5`
Subject HEAD before this change: `6ff70d758` (anchor present in history).

Evidence class: **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE)**. No
live-model, live-closure or packaging claim is made.

## 1. What was qualified

The REAL `SessionRuntime` lifecycle fixture in
`apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
was reused unchanged in its production seam, together with ALL ELEVEN incumbent
composed witnesses (they still run and pass). Five new witnesses were added to
the SAME fixture (16 total):

1. **L07/R07 lifetime isolation** — conditions 1, 2, 3, 5, 6.
2. **L07/R07 stale continuation of an older activation** — condition 4.
3. **L07/R07 capture boundary (`unavailable` | `capture_failed` | `throws`)** —
   the bounded discriminator (`it.each`, 3 cases).

### Condition mapping

| # | Condition | Witness / observation |
| --- | --- | --- |
| 1 | Exhaustion survives runtime teardown and repeated autonomous admission attempts within the same task activation | Real production policy spends the bounded recovery budget over a REAL owned, RUNNING job; `activeRuntime` released (`getActiveRuntimeSnapshot`/`getActiveRuntimeDecisionSnapshot` both `undefined`); 4 repeated autonomous `completion_continuation_control` admissions are all refused: zero provider dispatches, run identity, `status: aborted`, `lastError: execution_stagnation_recovery_exhausted` and spent accounting conserved. |
| 2 | An authorized successor activation legitimately supersedes the retained exhaustion disposition | Operator-prompt successor activation starts a NEW run (`runId` differs), completes, `lastError` absent, and the new activation holds a FRESH unspent recovery authority (`episodeRecoveryInstructions === 0`). |
| 3 | An unrelated task/session cannot inherit another task's exhausted recovery authority | A SECOND session (`sess-c5c3c1-l07r07-secondary`) started on the SAME `LocalRuntimeHost` (two `SessionRuntime` instances): its OWN autonomous continuation IS admitted (one dispatch, its own prompt in the request), while the primary session's exhausted authority is conserved and a subsequent primary autonomous continuation is still refused (zero dispatches). |
| 4 | A stale continuation associated with an older activation cannot renew recovery authority or acquire the successor activation's authorization | Activation A exhausts; the stale A-continuation is refused before B; an AUTHORIZED successor activation B spends and exhausts its OWN fresh authority while a copy of the stale A-continuation is queued during B; after B's teardown the host's own drain replays it and it is REFUSED; resubmission after B's exhaustion is refused again — B's run identity, `status: aborted`, exhaustion reason and spent accounting conserved (zero dispatches). |
| 5 | Owner-scoped terminal obligations and deferred registrations remain isolated across the exercised lifetime boundaries | Primary + foreign owner terminal obligations and deferred registrations exercised through the REAL coordinator authorities across teardown, unrelated-session activity, successor activation and late stale events: an unrelated owner's discard releases 0 and an unrelated/stale commit settles 0 (counts unchanged); the owner-change rule releases only the previous owner's records; the primary owner's discard cannot touch the foreign record and the foreign owner's discard releases exactly its own; neither owner's terminal obligation is consumed or fabricated. |
| 6 | Late stale events cannot fabricate settlement or authoritative completion | Late stale committed handoffs (non-error and error) delivered through the primary session's EXACT production `onToolResultCommitted` closure settle 0 (`[0, 0]`), leave the owed obligations intact, publish no authoritative completion, and `reevaluateDeferredCompletionBarrier()` + a continuation drain still yield zero completion commits / zero publications; phase never becomes `completed`. |

No authorized intervention was inferred from the ABSENCE of
`runtimeControlKind` or from a new runtime starting: the successor activation is
an explicit operator prompt whose supersession is evidenced by a NEW run
identity and fresh unspent recovery accounting, and every refusal is driven by
POSITIVELY identified autonomous-continuation provenance
(`runtimeControlKind`) plus the runtime's own exhaustion authority.

## 2. Bounded discriminator — the capture boundary

Question: can the runtime genuinely APPLY a terminal exhaustion decision while
`executionStagnationDecisionSnapshot()` is unavailable, `capture_failed` or
throws — and is the applied exhaustion then LOST solely because observation
collection failed?

Structure established by inspection of the production seam
(`AgentRuntime.executionStagnationDecisionSnapshot` →
`buildExecutionStagnationDecisionSnapshot`; `SessionRuntime.deriveTerminalRecoveryDisposition`
→ `LocalRuntimeHost.refusesExhaustedRecoveryContinuation`):

- the real `AgentRuntime` read is total for the applied terminal decision
  (`executionStagnationDecisionHistory` is an initialised readonly field; the
  builder and the method both fail closed; retention evicts OLDEST, so the last
  appended `terminal_application` record survives the bound), and
- the retained disposition was derived EXCLUSIVELY from that diagnostic read.

**Result: RED reproduced** (pre-repair `raw/l07r07-prerepair-red.log`; and as a
bounded necessity ablation — disabling ONLY the new fallback —
`raw/l07r07-ablation-red.log`, 3 failed / 13 skipped). With the real exhaustion
applied (run aborted, `lastError = execution_stagnation_recovery_exhausted`,
`EXHAUSTION_ROUNDS` dispatches) and ONLY the diagnostic read faulted at its real
capture boundary, the autonomous continuation WAS admitted after teardown and a
provider dispatch was observed (`AssertionError: expected true to be false`).

**Classification: P0 AUTHORITY-CONSERVATION DEFECT** — an APPLIED exhaustion was
lost solely because observation collection failed, so the host admission gate
opened and renewed an exhausted recovery authority.

**Repair** (`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts`):
`deriveTerminalRecoveryDisposition(runtime, runResult)` keeps the incumbent
decision-evidence derivation as the FIRST source and, when that yields
`undefined` / `capture_failed` / throws, derives the retained disposition from
the **authoritative terminal outcome** already committed by the runtime's own
terminal authority: the run's terminal result `status === "aborted"` AND the
runtime's own `snapshot().lastError === EXECUTION_STAGNATION_TERMINATION_REASON`.
No policy is re-evaluated, no counter or authority is invented, a status alone
is never sufficient, and ordinary completions / operator cancels / provider
failures keep the incumbent absence. The teardown call site passes `runResult`.

## 3. Executed evidence

| Run | Command | Result | Log |
| --- | --- | --- | --- |
| Pre-repair targeted | `bun x vitest run --config vitest.config.c5c3c1.ts -t 'L07/R07'` | discriminator RED (3 classes) + witness-fixture defect | `raw/l07r07-prerepair-red.log` |
| Necessity ablation | same, `-t 'L07/R07 capture boundary'`, fallback disabled | 3 failed / 13 skipped (RED) | `raw/l07r07-ablation-red.log` |
| Restored full suite | `bun x vitest run --config vitest.config.c5c3c1.ts` | **16 passed (16)** = 11 incumbent + 5 new | `raw/l07r07-final-full-16-pass.log` |
| Semantic witness typecheck | `bunx tsc -p tsconfig.c5c3c1.json --noEmit` | EXIT 0 | `raw/tsc-c5c3c1.log` |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS (19001 tracked paths, 0 ephemeral root fixtures) | `raw/repository-hygiene.log` |
| Extension typecheck | `cd apps/vscode && bun run check-types` | EXIT 0 | `raw/extension-typecheck.log` |

No canonical gate pin updates, no packaging, no push, no live-closure claim.

## 4. Preservation

All eleven incumbent composed witnesses are preserved and pass unchanged
(`raw/l07r07-final-full-16-pass.log`: 16/16). All incumbent production repairs
in `local-runtime-host.ts` and `session-runtime-orchestrator.ts` are preserved;
the repair only ADDS the authoritative-terminal-outcome fallback after the
incumbent decision-evidence derivation has already returned `undefined`.

