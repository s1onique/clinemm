# Terminal report — ACT-CLINEMM-EAC-TOCA-C5-C3-C6 (D05 / D06 / Q07 correspondence closure)

Date: 2026-12-18. Entry subject: commit `fce9d4653` (working tree clean at entry). Scope executed: bounded duplicate-registration/mixed-jobs, parallel/batch ordering and composed-conservation correspondence closure for D05, D06 and Q07. No production runtime repair was launched; all nineteen incumbent witnesses and the accepted production repairs are preserved.

## Terminal decision block (populated from execution)

```
ENTRY_HEAD=fce9d4653
ROSTER=30 rows (L01-L08, R01-R07, D01-D09, Q03-Q08) — identity roster UNCHANGED
MODEL_SHA256=c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d (unchanged)
BRIDGE_SHA256=5275f7aeaf823490ec5daf23113a2c505b97ef4fe6496fda67546c4fbb74ae1e
BRIDGE_TESTS_PASSED=22 (fresh Vitest JSON, correspondence-run/bridge-vitest.json)
REQUIRED_CASE_IDENTITIES=22
WITNESS_IN_PROGRAM=YES
SEMANTIC_TYPECHECK (tsconfig.c5c3c1.json, --noEmit) EXIT=0 (witness-typecheck.log = 0 bytes)
ROWS_ESTABLISHED=29 (L01-L08, R01-R05, R07, D01-D09, Q03-Q08)
ROWS_PARTIAL=R06 (1, out of scope)
ROWS_NOT_ESTABLISHED=NONE (0)
PRODUCER_RESULT=FAIL (1 failure: REQUIRED_ROW_PARTIAL R06) — fail-closed preserved; producer NOT weakened
ACCEPTANCE_VALIDATOR=unchanged (gate suite 59 pass / 0 fail, 354 expect(), raw/gate-suite.log)
REPOSITORY_HYGIENE=PASS: 19036 tracked paths, 0 ephemeral root fixtures (raw/repository-hygiene.log)
EXTENSION_TYPECHECK=bun run check-types EXIT=0 (raw/extension-typecheck.log)
```

## What changed

1. `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`
   - **ScriptedModel batch extension** (transport only): new `commandStatusBatch`
     mode emits MULTIPLE `command_status` `tool-call-delta` events within ONE
     actual provider dispatch and finishes it with reason `tool-calls`. The
     transport decides neither tool-group execution nor commitment order.
   - **Fixture option** (disclosed input, no production change):
     `composeFixture({ maxParallelToolCalls })` installs the REAL
     `AgentConfig.maxParallelToolCalls` input the production
     `resolveToolExecution` consumes, so the REAL `AgentRuntime` executes the
     batch as ONE overlapping parallel group (`executeParallelGroup` /
     `Promise.all`); absent ⇒ the host config is forwarded verbatim.
   - **D05 duplicate registration and mixed jobs** (new literal-title composed
     witness): two REAL owned terminal jobs J and K plus FOREIGN obligation F.
     Duplicate deferred registration under the SAME invocation identity driven
     through the REAL `command_status` tool executed by the REAL `AgentRuntime`
     → REAL `recordDeferredCanonicalObservation` (the model re-supplies the
     same `toolCallId`). Asserts the ACTUAL accumulation behaviour (append,
     2 records under 1 invocation identity; the single authenticated commitment
     reports 2 authenticated settlements while J is discharged exactly once),
     exact invocation cardinality (2 identities / 3 accumulated observations),
     no eviction (bounded retention untouched; K's invocation survives J's
     commitment), no discharge before an admissible commitment, K and F remain
     owed, completion held while K is owed.
   - **D06 parallel/batch ordering** (new literal-title composed witness): one
     real provider dispatch carries TWO tool calls (batch 1: J1+K1 committed by
     the REAL runtime at its own commitment boundary — `commitSettledCounts`
     `[1,1]`, batch order preserved, both tool results present in the single
     next provider request); both commitment orders discriminated (batch 2
     committed J→K; batch 3 declared K→J and committed K→J); duplicate
     commitment delivery settles nothing; an ERROR-classified commitment cannot
     discharge (registration released without settlement, obligation still
     owed) and a real re-observation settles it exactly once; a completion
     proposal while an owned obligation remains is HELD; one authoritative
     completion; provider dispatch count (10) ≠ tool-call count (8) ≠ committed
     settlement count (7). No Vitest-parallelism is used as evidence.
   - **Q07 composed conservation** (new literal-title composed witness): exact
     affected obligation sets after every settlement (including the commitment
     boundary's own pre-commit observation: `outstandingBeforeCommit=[K1]`
     before the second batch commitment), foreign obligation F conserved after
     every settlement, completion held while any eligible local obligation is
     outstanding, exactly one authoritative completion publication (repeated
     barrier re-evaluation publishes nothing), no runtime relaunch
     (`f.runtime()` identity stable), no recovery-authority renewal (no
     stagnation notice, zero corrective-instruction injections in any provider
     request), provider dispatch count (5) distinguished from tool-call count
     (4) and committed settlement deliveries (5, 4 effected).
   - The nineteen incumbent witnesses and their assertions are unchanged and
     still green.
2. `tools/formal-verification/gate/kernels.ts`
   - three new exported case-identity constants
     (`TOCA_HANDOFF_CASE_D05_DUPLICATE_MIXED_JOBS`,
     `TOCA_HANDOFF_CASE_D06_PARALLEL_BATCH_ORDERING`,
     `TOCA_HANDOFF_CASE_Q07_COMPOSED_CONSERVATION`) with module-local aliases;
   - `TOCA_HANDOFF_CORRESPONDENCE_ROWS`: D05 / D06 / Q07 `cases` bound to the
     fresh executed identities (incumbent cases retained) and their `scope`
     changed `PARTIAL` → `COMPLETE`. Row idents, obligations, ordering and the
     exact 30-row roster are UNCHANGED; the other 27 rows are untouched.

## Terminal accounting

**COMPLETE (29):** L01, L02, L03, L04, L05, L06, L07, L08, R01, R02, R03, R04,
R05, R07, D01, D02, D03, D04, D05, D06, D07, D08, D09, Q03, Q04, Q05, Q06, Q07,
Q08.

**PARTIAL (1, unchanged, out of this task's scope):** R06.

**NOT_ESTABLISHED (0).**

## Explicit limitations (honest)

- The correspondence producer still reports `FAIL` with the SINGLE remaining
  `REQUIRED_ROW_PARTIAL` row R06 (out of scope) — the expected result when
  D05/D06/Q07 close. Final target qualification is NOT claimed and D1 is NOT
  claimed.
- No formal-verify / mutation-campaign / adversarial-gate re-execution was
  performed: the Dafny model bytes are unchanged in this task.
- Evidence class of the composed witnesses is REAL_PRODUCTION_SEAM
  (SYNTHETIC_REAL), not LIVE; the fixture's disclosed substitutions are
  unchanged. `maxParallelToolCalls` is a disclosed fixture input at the real
  `AgentConfig` seam (the host literal does not set it), consumed by the real
  production `resolveToolExecution` authority.
- The completion authority decision provider in the composed fixture remains
  the incumbent harness ALLOW decision at the established
  `SdkSessionEventCoordinatorOptions` seam (unchanged); the Elm kernel itself
  is neither substituted nor newly exercised here.
- The D05 duplicate-identity shape is a model re-supplying the same
  `toolCallId`; the witness asserts the ACTUAL accumulation behaviour of the
  production registration authority (append under one invocation identity).
- No packaging, no push, no live qualification.
- Raw evidence: `correspondence-run/` (receipt, log, fresh Vitest JSON,
  witness inclusion, witness typecheck log), `raw/` (correspondence producer,
  gate suite, repository hygiene, extension typecheck); `SHA-256SUMS` binds
  the tree.
