# ACT-CLINEMM-LOOP-DETECTOR-OBSERVATION-LIVENESS-01 — Evidence

**Terminal disposition: `HALT_RED_NOT_REPRODUCED`**

Incident: `manual-incident-mxd1qag1-1-cfplxb`
Incident source HEAD: `bb11cc017540b60e38bcca126c4774c11351679e`
Qualified source HEAD at delivery: see the delivery commit for this ACT.

> No live repair qualification is claimed. VSIX packaging, installation and
> live dogfood remain operator-owned.

## 1. W0 — Incident evidence frozen

The original archive
`/Volumes/UserData/Users/chistyakov/Downloads/clinemm-incident-manual-incident-mxd1qag1-1-cfplxb.zip`
was left byte-untouched and extracted to a working directory. All 27 member
files listed in `manifest.json` were verified against their published
`sha256`: **0 mismatches, 0 missing** (`manifestIntegrity.memberCount` = 27).

A verbatim copy is preserved in this ACT's evidence directory:
`evidence/incident-manual-incident-mxd1qag1-1-cfplxb/`.

Established from the preserved bytes:

| Fact | Value | Source |
|---|---|---|
| Incident identity | `manual-incident-mxd1qag1-1-cfplxb` | `manifest.json` |
| Source HEAD | `bb11cc017540b60e38bcca126c4774c11351679e` | `build-identity.json` |
| Extension version | `4.1.26-bb11cc017` | `build-identity.json` |
| Prior source qualification | `SOURCE_QUALIFIED` (`bun run vscode:prepublish`) | `build-identity.json` |
| Observation capacity | limit 256, used 2, outstanding 2, heldTerminalResults 0 | `evidence-observation-capacity.jsonl` |
| Committed phases | `streaming` -> `resumable` | `phase-writers.jsonl` |
| Archive classification | `CAPTURE_INSUFFICIENT` | `summary.json` |

The ACT premise that **observation capacity was not exhausted** is confirmed
directly from the preserved bytes.

## 2. W1 — Production seam reconnaissance

All six required seams were located by reading the production sources.

| Seam | Location |
|---|---|
| Loop detector | `sdk/packages/core/src/runtime/safety/loop-detection.ts` — `LoopDetectionTracker.inspect()` -> `checkRepeatedToolCall()` |
| Escalation caller | `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.ts` — `inspectLoopForToolCall()` (the **only** hard-escalation site), `abort(message, "loop_detector_escalation")` at line 2625 |
| Fingerprint construction | detector: `toolCallSignature()` (sorted-key JSON). Trace: `argumentFingerprint` — an ephemeral per-capture keyed HMAC (`model-behavior-trace.ts`), **not** the detector's signature |
| Command-status / observation dispatch | `apps/vscode/src/sdk/observation-eligibility.ts` -> `CommandJobManager.isAuthorizedBoundedObservationTarget()` (`command-job-manager.ts:3685`) |
| Owned-wait / continuation machinery | `apps/vscode/src/sdk/background-notify-coordinator.ts` (notify obligations, terminal markers, wake/continuation prompts, capacity 256); `command_status` bounded `waitMs` + `allOutstanding` drain; TWL `owned_wait` classification |
| Abort-origin propagation | `AgentRuntime.abort(reason, origin)`; `turn-abort-origin-classification.ts`; `RUNTIME_INTERNAL_ORIGINS` |

The eligibility predicate is applied **before** the tracker: an eligible
observation is never fed to the tracker, so `consecutiveIdenticalCount` does not
advance and detector state is conserved.

### The repeated operation, established from the preserved trace

Exactly **one** run of >= 3 consecutive identical command-category argument
fingerprints exists in the archive:

* fingerprint `944e3558da4cedf5159087106e3dfc0183ff71e2a0d76649284baf80258f0f79`
* `tool_start` at seq **7608 / 7616 / 7624 / 7632 / 7641** (5 calls),
  all `origin: "model_requested"`, all `toolCategory: "command"`
* the four completed calls (7609 / 7617 / 7625 / 7633) each:
  `outcome: "success"`, `executionInvoked: true`, **identical**
  `outputSizeChars: 502`, `durationMs` 2 / 2 / 3 / 2
* `run_abort_requested { abortOrigin: "loop_detector_escalation" }` at seq
  **7640**, immediately **before** the fifth call's start; then
  `run_abort_requested { abortOrigin: "runtime_controlled_stop" }` at 7642

The shape is a **fast, equal-length, successful, non-waiting read** — not a
waiting observation of a live owned job (such a call would have been *eligible*
and would never have been counted by the tracker at all, and would not have
returned in 2-3 ms).

**Terminal publication was abort-driven cleanup, not natural completion.**
`cmd_mxd1l0oejobg9w0l` published terminal at 09:03:28 and
`cmd_mxd1lc9eb2tkaoxk` at 09:03:43, both **after** the 09:03:25 escalation
abort; no job remained in the active map at abort time.

**Limitation (stated, not claimed):** the archive carries **no `toolName`** on
any of its 1768 trace records (the privacy contract excludes raw tool-call
payloads), so the operation's tool NAME is not established from the archive.
The trace `argumentFingerprint` is an ephemeral per-capture keyed HMAC and is
therefore not reconstructible; the bounded fingerprint reconstruction the ACT
permits is exhausted. This does not affect the discriminator: the fact that the
call was counted by the tracker proves the host predicate **refused** it.

## 3. W2 — RED and causal discriminator

The RED was constructed at the **real** production seam in
`sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.loop-observation-liveness.ldol01.test.ts`
(REAL `SessionRuntime` orchestrator, REAL `LoopDetectionTracker`, REAL
`tool-started` boundary, REAL abort writer).

| Scenario | Expectation | Result |
|---|---|---|
| **A** — repeated observation of an owned, live, in-budget **running** job | must NOT escalate | **PASS** — no abort; all 5 observations reach their execution boundary |
| **B** — repeated observation of a terminal/unknown job (predicate refuses) | MUST still escalate | **PASS** — exactly 1 abort, interrupted at the incumbent threshold |
| **B2** — ordinary repeated non-observation action | MUST still escalate | **PASS** — exactly 1 abort |

**The incident-relevant RED does not reproduce.** The incumbent source already
separates an authorized owned observation from an ordinary repeated action; the
AOL-01 commits (`ed1e99651`, `6ce00689f`, `42f530344`) are ancestors of the
incident HEAD. The same escalation does **not** conflate scenarios A and B.

Re-verified incumbent suites at their real seams: AOL-01 loop **14/14**,
AOL-01 conservation **12/12**, real `CommandJobManager` authority **8/8**.

## 4. W3 — Bounded repair: not authorized by this ACT's own gate

W3 is gated on *"Only after causal qualification."* W2 established the causal
qualification outcome (RED not reproduced), so **the gate is not met and no
repair was implemented; no production source was modified.**

The gate check was completed before dispositioning:

1. exactly **one** tracker call site (`session-runtime-orchestrator.ts:2593`);
2. the eligibility gate is applied **before** the tracker (2576-2592), and a
   missing / `false` / throwing predicate all fail closed;
3. the predicate is **always** supplied on the live VSCode path
   (`vscode-session-host.ts:502`, attached at 684-687);
4. the predicate's identity and the job's launch-time owner are the **same**
   identity space (`vscode-session-host.ts:478/504` vs
   `command-job-manager.ts:2566`, both the SDK's host-owned session id);
5. the predicate fails closed on unknown/evicted job, non-running state,
   foreign/absent owner and expired deadline;
6. execution-time ownership and lifecycle validation inside `command_status`
   remain authoritative; eligibility grants **loop treatment only**.

Every W3 requirement is already satisfied by the incumbent source and was
verified by execution in W2. There is therefore no admissible bounded repair
that would change any of them — any change would be a regression, not a fix.

### Residual gap carried forward (not repaired here)

The incident's repeated operation was a fast, equal-length, successful,
non-waiting read of a job that was **not** in the authoritative live map /
not running / not owned / past deadline — i.e. an observation of an
**already-terminal or unknown job**, which the production predicate correctly
refuses and which therefore escalates as an ordinary repeated call. The
behaviour the ACT set out to repair can therefore only arise from the model
repeating an observation of a job that no longer exists in the live map — a
**stale-identity observation**. Establishing that identity, and deciding
whether a stale-identity observation deserves a bounded continuation rather
than an escalation, requires evidence this archive does not contain: the
operator-owned live dogfood the ACT explicitly reserves. This is a candidate
for a successor ACT, with live evidence.

## 5. W4 — Conservation and adversarial qualification

Since no repair was made, W4 qualifies the **diagnosis** against the ACT's
adversarial list. The witness was extended from 3 to **9** cases
(`9 passed`), covering the scenarios with no incumbent coverage plus the
incident's shape:

| Case | Assertion | Result |
|---|---|---|
| W4-a | multiple outstanding jobs (the incident had two): interleaved observations of two distinct live owned jobs do not escalate | PASS |
| W4-b | epoch transition during wait: the counter never survives a run/epoch boundary; a repetition inside one run still escalates once | PASS |
| W4-c | duplicate terminal notification: escalates exactly once (no duplicate continuation cardinality) | PASS |
| W4-d | **stale identity (the incident's shape)**: escalates as an ordinary repetition exactly once | PASS |
| W4-e | bounded inference: eligible observations advance the ordinary counter in neither direction, so a repetition after them still escalates | PASS |
| W4-f | observation-capacity conservation: an exhausted budget withdraws eligibility fail-closed | PASS |

**One honest correction:** W4-b was first written asserting that a boundary
applied before the run suppresses the escalation. It **FAILED** (1 abort). That
corrected the *test*, not the production source: `run()` applies
`resetConversationBoundaryTrackers()` -> `loopTracker.reset()` **before** the
run (`session-runtime-orchestrator.ts:1055-1056`), so a counter never survives a
boundary, but a repetition contained in one run must still escalate. The case
now asserts those true semantics and passes.

Already covered by the incumbent AOL-01 suites (re-verified by execution, not
re-implemented): running job -> success / failure (C4a); job that never
completes (A06); terminal result already available (C4a / A12 / A15); unknown or
stale job identity (A08 / A16); foreign-owner job (A25 / C4c); cancellation
during wait (A17 / A18 / C4b); genuine repeated-action loop (A01 / A02 +
W2 B/B2); observation-capacity conservation (A11 / C4d).

Properties held throughout: bounded inference (no unbounded polling counter),
no lost terminal evidence, correct continuation cardinality, generic loop
protection preserved, explicit operator cancellation preserved (the escalation
declares its own origin, distinct from `explicit_abort_request`), unrelated
abort origins never auto-resumed, irrecoverable states explicitly blocked.

## 6. W5 — Source qualification gates

| Gate | Result |
|---|---|
| Focused RED/GREEN suites (LDOL-01 + AOL-01 loop + AOL-01 conservation) | **35/35 passed** |
| `@cline/core` full unit suite | **6859 passed**, 116 failed — **identical to the HEAD baseline** (116 failed / 6850 passed without this change); **0 failures in the new file** |
| Canonical lint (`bun run lint`, biome) | 5 errors — **identical to the HEAD baseline** (5 errors with and without this change); **0 errors in the new file** |
| Canonical format (biome) | 9 errors — **identical to the HEAD baseline**; **0 in the new file** (formatted with the repo's own formatter) |
| `@cline/core` typecheck (`tsc -p tsconfig.dev.json --noEmit`) | 48 pre-existing errors; **0 in the new file** |
| Repository hygiene (`bun run verify:repository-hygiene`) | **PASS** — 16940 tracked paths, 0 ephemeral root fixtures |

Baselines were established by stashing the change (`git stash push
--include-untracked`) and re-running each gate, then restoring.

## 7. Delivery

* Added: `sdk/packages/core/src/runtime/orchestration/session-runtime-orchestrator.loop-observation-liveness.ldol01.test.ts`
  (9 cases, real production seam).
* Added: this evidence directory, including the verbatim incident archive.
* **No production behaviour was changed.**

Unrelated worktrees, stashes and evidence were preserved; the two pre-existing
prunable worktrees (`/private/tmp/mc01/ws-a`, `/private/tmp/mc01/ws-b`) and the
branch (`main`) are untouched.

### Not claimed

* No live repair qualification — operator dogfood is required.
* The tool NAME of the incident's repeated operation.
* That the incident's repeated calls were `command_status`.
