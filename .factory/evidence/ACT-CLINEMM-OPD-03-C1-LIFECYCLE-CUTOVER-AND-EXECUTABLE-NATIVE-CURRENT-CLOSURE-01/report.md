# ACT-CLINEMM-OPD-03-C1 — bounded repair evidence report

Disposition: **D2 — OPD03_C1_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL**
REPAIR=**PARTIAL** (production cutover delivered and GREEN for the two incident
analogues E01 and E19; the remainder of the mandatory W1–W4 predicates is NOT
EXECUTED). This is a truthful partial terminal report, NOT a success claim, and
does not settle the C1 substantive implementation/qualification obligations.

## Entry custody (actually observed)

- Root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`
- branch `main`, origin `git@github.com:s1onique/clinemm.git`
- ENTRY HEAD `d65d4f494039424dc9bb6d14aba7c68826c4a63a`
- ENTRY tree `9e659f37ea98f68a928c908d379069fa2c279046`
- `git status --short` empty at entry; `git stash list` empty.

## Predecessor evidence preserved

`shasum -a 256 -c SHA256SUMS` over
`.factory/evidence/ACT-CLINEMM-OPD-03-TERMINAL-OUTCOME-AND-ACTIONABLE-PAUSE-AUTHORITY-01/`
verified **3/3 OK**. That directory was not modified. The predecessor
root-attestation contradiction is PRESERVED as a separate P0 finding and was
not modified here.

## Toolchain (actually resolved)

- bun `1.4.4` (`~/.bun/bin/bun`); node `v26.0.0` (`/opt/homebrew/bin/node`)
- elm `0.19.1` on the default PATH is REFUSED by the pinned resolver; the pinned
  compiler is `/opt/homebrew/bin/elm` = `0.19.2`
  (sha256 `3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b`),
  passed via `ELM_BIN`.
- dafny: **NOT EXECUTED** (W3 not reached). solver: **NOT EXECUTED**.

## W1 — restored RED (executed)

Restored the E01 witness in the incumbent real harness
`apps/vscode/src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`
(real `AgentRuntime`, real TWL ledger tool, real completion gate, real
`RuntimeEventAdapter`, real `translateSessionEvent`, real
`SdkSessionEventCoordinator`, real `TurnStateTracker`; only the model transport
is scripted). Executed on UNMODIFIED production source:

```
cd apps/vscode && ~/.bun/bin/bunx vitest run --config vitest.config.ts \
  src/sdk/__tests__/task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts \
  -t 'OPD-03 E01'
```

Result `1 failed | 5 skipped`, failing on the intended SEMANTIC predicate
(not setup):

```
AssertionError: an applied completion dead end must never publish the actionable pause;
writes: [{"phase":"resumable","writerId":"session-event-turn-complete-interrupted-resumable"}]
expected [ { phase: 'resumable', …(1) } ] to have a length of +0 but got 1
```

The witness file is committed so the RED is reproducible from the tree.

## W2 — production cutover (executed)

One lifecycle decision owner: the COMPILED ELM pause-authority kernel
(`apps/vscode/elm/pause-authority`, artifact sha256
`1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1`).

Cutover edges:

1. **Closed phase vocabulary** — `apps/vscode/src/shared/ExtensionMessage.ts`
   adds `terminal_non_success` to the closed `TurnPhase` union plus a typed
   `TerminalOutcome` (`kind`, `disposition: blocked | internal_execution_error`,
   `cause`, `occurrence`) on `TurnState`.
2. **Decision at the receiving boundary** —
   `SdkSessionEventCoordinator.classifyAcceptedAppliedStop` asks the compiled
   Elm authority
   (`resolvePauseCauseForWriter(RUNTIME_INTERRUPTION_WRITER, sessionId, expectedOccurrence)`)
   over the APPLIED stop evidence bound to the accepted occurrence.
   `Caused CompletionHoldDeadEnd` ⇒ publish `terminal_non_success` (new writer
   `session-event-turn-complete-terminal-non-success`) carrying the typed
   outcome, NOT the actionable pause. Any integrity fault
   (`diagnosis?.kind !== "caused"`) establishes nothing and authorizes nothing
   (I11) → conservative incumbent behaviour. No label-based decision and no TS
   decision table (I10). Wired at BOTH reachable writers: the
   accepted-controlled-non-success fence
   (`publishInterruptedResumableForAcceptedOutcome`) and the
   `done`-with-no-terminal-response interrupted branch.
3. **Straggler posture** — the deferred-release guard and the turn-complete
   straggler guard treat `terminal_non_success` as AUTHORITATIVE-TERMINAL, so a
   duplicate/late event cannot change the committed outcome or resurrect the run.
4. **Tracker** — `TurnStateTracker.setWithWriter` carries `terminalOutcome` in
   the SAME mutation as the phase and clears it on a later transition.
5. **Host wiring** — `SdkController.writerIdentity` / `setTurnPhase` propagate
   the typed outcome; the new writer id is registered in the closed
   `TurnStateWriterId` union.
6. **Presentation** — `turn-phase-contract.ts` vocabulary/writer-map/projection
   authority; `task-header-state-label.ts` maps the phase to `Stopped` (never
   `Paused`, never `Complete`); `taskHeaderTelemetryHelpers.stateLabel` adds the
   matching `{ glyph: "■", live: false }` triple; webview `buttonConfig.ts` gives
   the phase a config whose ONLY action is `new_task` (no Resume, no Cancel, no
   false "Your turn").

Harness change that made the authority reachable: the suite now installs the
REAL production `modelBehaviorTraceSink` and enables model-behavior tracing, so
the APPLIED stop evidence of the exact occurrence is genuinely retained
(previously zero snapshots were retained and the occurrence was unbound, so no
dead end could be established). The witness asserts the accepted occurrence
equals the runtime's own `runId`.

## E19 — second incident analogue (repaired and GREEN)

Reproduced as W3.5 (pre-existing baseline failure at the entry HEAD).
Causal discriminator, not symptom-matching: the vendored compiled Elm artifact
`apps/vscode/elm/deferred-completion-barrier/vendor/deferred-completion-barrier.js`
was STALE relative to its own Elm source — `grep -c independent_result_drain`
returned **0**, so the E3.1 consult ran `decideMarkerBound` and returned
`reject_stale_identity{session_mismatch}` for a marker-absent independent result
drain with positive entitlement. That surfaced as
`e31Outcome = request_superseded`, discarding the genuinely held, independently
authorized owned terminal receipt.

Repair: regenerated the artifact with the INCUMBENT build script
`apps/vscode/elm/deferred-completion-barrier/scripts/build-elm.sh` under the
pinned compiler. New artifact sha256
`7ad88bd8e62c452bd423762542caf7356b1aaf6d33409149581253cad101ff13`. After
regeneration the consult returns `permit_enqueue` and the held receipt drains.

The same stale-bundle class was found for `prompt-work-scope-admission`
(`check:elm-policy-kernels` reported `missing_bundle`); rebuilt with the same
incumbent script (artifact sha256
`1f241c83d67a459ac18e68a89ef87055cf2ddbf84f14cb03a8165a64371b2a43`).

## GREEN evidence (executed)

`task-work-ledger.completion-hold-dead-end05.host-lifecycle.test.ts`:
**6 passed (6)** — W3.1 (superseded expectation), W3.2, W3.3 (superseded),
W3.4 (genuine completion still commits `completed`), W3.5 (E19, superseded and
repaired), OPD-03 E01.

Superseded expectations (superseded, NOT dropped): W3.1, W3.3 and W3.5
previously pinned `resumable` as the truthful phase for an applied completion
dead end. They now pin `terminal_non_success` with the named writer
`session-event-turn-complete-terminal-non-success`, while KEEPING the exact
phase-set assertion, the no-`completed`/no-`awaiting_followup`/no-`error`
assertions, the named-writer assertion and the no-false-success / identity
assertions.

## Gates (executed)

| Gate | Result |
| --- | --- |
| `bun run verify:turn-phase-contract` | PASS — eligible 14, executable PASS 14, failed 0, gaps 0 |
| `bun run verify:lifecycle-transition-contract` | PASS |
| `bun run verify:completion-presentation-contract` | PASS — 7/7 claims, 3/3 negative witnesses |
| `bun run verify:repository-hygiene` | PASS — 32201 tracked paths, 0 ephemeral, 0 non-portable |
| `cd apps/vscode && bun run check:elm-policy-kernels` | PASS — 8 kernels published |
| `cd apps/vscode && bun run check-types` | PASS — 0 `error TS` |

Contract-gate repairs necessitated by the vocabulary change (not decorative):
the new writer was added to the closed `TurnStateWriterId` union; the T-09
vocabulary assertion and the G2 vocabulary-count assertion were updated 8 → 9;
and the verifier's hard-coded T-09 sub-test title was updated to the renamed
test title (otherwise T-09 reported `UNVERIFIED`).

## Unmet predicates (exact) — NOT EXECUTED

- E02–E18 and E20–E26: NOT EXECUTED (only E01 and the E19/W3.5 analogue were
  executed).
- Necessity ablation: PARTIAL — the E19 staleness discriminator was executed;
  the full ablation matrix is not.
- W3 Dafny model, `dafny verify`, `dafny audit` over the transitive include
  closure: NOT EXECUTED.
- M01–M24 semantic mutation campaign: NOT EXECUTED (0 of 24).
- Compiled-oracle / production-bridge host correspondence roster and the strict
  comparator negative controls: NOT EXECUTED.
- OPD-03 native typed qualification subject, selected campaign, independent
  acceptance and
  `bun tools/formal-verification/status/freshness-status.ts --strict --require <subject>`:
  NOT EXECUTED.
- Affected predecessor CQ subjects: NOT requalified — treat as STALE/UNKNOWN.
  The historical OPD-STQ evidence asserting the old `resumable` presentation is
  SUPERSEDED.
- I07/I12 remainder NOT implemented: host resume rejection against a committed
  `terminal_non_success`, durable owner-local bounded reconciliation
  attempt/deadline budget, the `internal_execution_error` disposition path, and
  persist/restore of the terminal outcome from authoritative data. The phase is
  authoritative-terminal for stragglers, but the host resume route was NOT
  changed.
- Chart 01 lifecycle documentation was NOT edited (the lifecycle gate passes;
  the ninth phase is documented in the code vocabulary and the contract
  registry only).
- VSIX build and live dogfood qualification: NOT EXECUTED (operator-owned).

## Exact reopen conditions

1. Implement the I07/I12 remainder listed above.
2. Execute the remaining witness roster E02–E18 and E20–E26 (subcases
   separately), including all six integrity-fault constructors through the real
   producer/bridge/restore path.
3. Author the versioned OPD-03 Dafny model; run `dafny verify` and `dafny audit`
   over the full transitive include closure; run all 24 mandatory semantic
   mutants; build the strict compiled-oracle correspondence roster with every
   mandatory adverse comparator control.
4. Register the bounded OPD-03 composed qualification subject, commit all its
   inputs, execute the selected native campaign once, and require
   `freshness-status.ts --strict --require <subject>` exit 0 with literal
   CURRENT.
5. Update the Chart 01 lifecycle documentation for the added phase.
