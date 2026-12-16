# ACT-CLINEMM-BJCC-05-C2 — dogfood handoff and closure evidence

Source identity at capture: HEAD `fc36ffc644ab802e61bb55ccd6e6f986c75c0139`,
tree `a1ccbb13c94e4be4f9c01d45af8e4724a0a42a0f`, branch `main`.
Protected stash `stash@{0} (SEP01-baseline-vscode)` preserved, never applied.

## W0 — dogfood prerequisites (discovered; nothing packaged or installed)

| Item | Value | Basis |
| --- | --- | --- |
| EXACT_PACKAGING_COMMAND | `python3 scripts/build-dogfood-vsix.py` (`--install` only under operator authority) | CLI entrypoint; library `scripts/build_dogfood_vsix_lib.py` |
| Build prerequisites | clean canonical HEAD (fail-closed), `bun run lint:proto`, `bunx tsc --noEmit`, `bun run check-types:compat`, `cd webview-ui && bunx tsc --noEmit`; Bun + VSCE; isolated detached-worktree build | `STATIC_GATES` (lib lines 160-164) |
| Version source | `apps/vscode/package.json` `version` (`4.1.26`) → `derive_dogfood_version(v, short_sha)` = `<version>-<short_sha>` | `read_package_version` L308, `derive_dogfood_version` L172 |
| EXPECTED_FEATURE_PROFILE | `dogfood` (EXPECTED, not effective) | `resolveClineMmRuntimeProfile()`: launcher-owned, exact `CLINEMM_RUNTIME_PROFILE=dogfood`, fail-closed |
| Effective profile | NOT OBSERVED — no host launched (`LIVE_GUI_DOGFOOD=OPERATOR_ONLY`) | recorded, not assumed |
| Feature activation | `applyDogfoodFeatureActivationProfile(...)` from `extension.ts` over `DOGFOOD_FEATURE_REGISTRY`; explicit operator override wins | registry + seam |

## W1 — MIXED_OUTCOME_PROVIDER_INPUT: PASS (executable)

`terminal-notification-scheduler-cardinality01.ntsc01.test.ts`: 16/16 pass,
EXIT=0 (`bun x vitest run --config vitest.config.ntsc01.ts`).

The stale assumption is corrected. `cancelled` / `deadline_exceeded` /
`spawn_failed` are delivered because BJCC-03-C4's
`mapCommandJobStateToElmTerminalState` runs at
`background-notify-coordinator.ts:6332` before the Elm facts. The witness runs a
GENUINE N=9 mixed workload (successful exit, nonzero exit, cancellation,
deadline exceeded, spawn failure) through the accepted adapter, real
coordinator, real scheduler and scripted model transport. Observed: 9 signals,
9 queue entries, peak depth 9, exactly ONE notification-induced continuation
(2 dispatches = 1 originating + 1 coalesced), provider-input identities equal to
the expected set in order, exact per-identity raw `State`, exit codes
(`0/2/130/143/n/a`), reasons, retained output, and an EMPTY authoritative
outstanding identity set (`unconsumedOwnedTerminalJobIdsForOwner`).
Containment preserved: `containment_failed` → `containment_no_wake`, no wake,
identity still outstanding.

## W2 — ACTUAL_TASK_TRANSITION: PASS (executable)

`queue-task-transition.bjcc05c1.test.ts`: 4/4 pass. The forbidden substitution
(`session.status = "idle"`) is gone. A task IS a session (`taskId === sessionId`
canonical task identity pipeline); the queue hangs on the SESSION; a new task
installs a NEW session identity the controller resolves from then on.

CROSS_GENERATION_DELIVERY_AUTHORITY = SESSION_OWNED: generation 1's queue is
untouched by the transition; generation 2's wake lands only in its own queue;
coalescing either generation conserves only its own identity and payload.
Same-generation aggregation conserves BOTH queue-entry identities and BOTH
payloads verbatim.

## W3 — REGISTERED_UNAVAILABLE_AUTHORITY / POST_ACK_COMMITTED_HANDOFF

NOT RE-ESTABLISHED. `completion-gate-unavailable-authority.bjcc05c1.test.ts`
still exercises a session with no attached ledger (three "no objection"
answers) — which the ACT says does not satisfy the witness. The BJCC-02-C1
throwing-provider harness was identified
(`setOutstandingTerminalObservationProvider` +
`attachTaskWorkLedgerForStartedSession` + `taskWorkLedgerCompletionHold`) but
the corrected witness was NOT written or executed here, and the deferred
`command_status` commitment witness was NOT executed. Reported NOT PASS, never
PASS.

## W4 — CONNECTED_PROJECTION / ARTIFACT_TEST_LIFECYCLE / BRIDGE_COMPILER_MEMBERSHIP

NOT COMPLETED. The projection witness still consumes a previously produced
artifact (no single deterministic producer-then-consumer invocation) and the
manually recreated queue-publication composition was not replaced with the
production composition. Bridge compiler file-membership of the four newly
excluded bridge witnesses was not established in this run.

## W5 — focused gates

Executed: the changed NTSC01 witness (16/16) and the directly affected suites
`queue-task-transition`, `queue-mutation-authorization`,
`queue-recoalesced-retry`, `background-notify-terminal-state-contract`
(4 files, 30/30, EXIT=0). Host/bridge/webview compiler domains and repository
hygiene are recorded by their own command observations; they are not inferred.

## BJCC_OWNED_DIAGNOSTICS

No production source in the BJCC repair surface was modified; the delta is
witness-only, so BJCC diagnostics cannot be introduced by this ACT.

## PRODUCTION_DELTA

Witness-only (two corrected witness files plus this evidence file). No runtime
behaviour change, no new architecture, no new Factory mechanism.

## KNOWN_LIMITATIONS

1. W3 (registered unavailable authority; post-ack committed handoff) NOT
   re-established — the incumbent witness remains non-satisfying per the ACT.
2. W4 projection production-composition replacement and the deterministic
   producer-then-consumer invocation NOT delivered.
3. Effective dogfood feature profile NOT observed (no host launched).
4. An injected-fault liveness limitation without demonstrated production
   reachability remains explicitly non-blocking.
