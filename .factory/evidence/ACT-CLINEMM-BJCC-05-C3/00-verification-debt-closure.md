# ACT-CLINEMM-BJCC-05-C3 — terminal verification debt closure

Predecessor (accepted): `3a026024b00b6787f5bf5055906ec12e207f115c`.
Protected stash `stash@{0} (SEP01-baseline-vscode)` preserved, never applied.
No production runtime code was modified by this ACT (witness/harness/config only).

## COMPILER_MEMBERSHIP

Actual compiler file-membership output (`tsc -p <project> --noEmit --listFiles`):

| Project | exit | contains the four BJCC-05-C1 witnesses |
| --- | --- | --- |
| `apps/vscode/tsconfig.json` (base) | 0 | NO (by design: their deep-relative SDK import is outside `rootDir .`) |
| `apps/vscode/tsconfig.c2-4-c-bridge.json` BEFORE | 2 | NO — they belonged to NO compilation domain at all |
| `apps/vscode/tsconfig.c2-4-c-bridge.json` AFTER | 2 | YES — all four present in `--listFiles` |

The four files were only ever transpiled by Vitest. They are now included in the
existing bridge project (`rootDir ../..`, which contains the SDK source they
import), so the base project's exclusion comment (“runs under the base vitest
config”) remains true for EXECUTION and is no longer false for COMPILATION.

## ACT_OWNED_DIAGNOSTICS

Bridge compiler gate after inclusion: exit 2 with **exactly the four pre-existing
diagnostics**, none of them BJCC-owned:

```text
completion-continuation-delivery-seam01.ccds01.c24-c-bridge.test.ts(310,8) TS2741 queuedPromptCount missing
pending-prompt-lifecycle-discriminator01.ocrrd01.c24-c-bridge.test.ts(357,8) TS2741 queuedPromptCount missing
runtime-followup-resume-subscription-parity.frsp01-correction01.test.ts(442,3) TS2353 waitForPendingRebuilds
runtime-followup-resume-subscription-parity.frsp01.test.ts(423,3) TS2353 waitForPendingRebuilds
```

Identical set before and after this ACT. BJCC_OWNED_DIAGNOSTICS = 0.

## ARTIFACT_TEST_LIFECYCLE

One deterministic producer-then-consumer invocation (no dependence on an artifact
produced at an earlier HEAD; the consumer hard-fails on a HEAD/tree mismatch):

```bash
cd apps/vscode && bunx vitest run --config vitest.config.ts \
  src/sdk/__tests__/connected-projection-host-producer.bjcc05c1.test.ts \
&& cd webview-ui && bunx vitest run \
  src/components/chat/background-jobs/__tests__/connectedProjection.bjcc05c1.test.tsx
```

Observed: producer 1/1 pass; consumer 7/7 pass; EXIT=0.
Source/artifact identity validation preserved (head + tree equality and per
snapshot SHA-256 of the exact `stateJson` bytes).

## PRODUCTION_PROJECTION_COMPOSITION

The producer no longer hand-feeds a pre-computed queue array into the snapshot.
The publication step now calls the PRODUCTION mapping
`PendingPromptsController.list(sessionId)` — the same call
`VscodeSessionHost.pendingPrompts("list")` delegates to
(`pending-prompt-service.ts:490`) — over the real queue state at publication
time. The real reception path (`subscribeToState` transport substituted only)
and every existing consumer assertion are retained; no new test framework.

## REGISTERED_UNAVAILABLE_AUTHORITY

`completion-gate-unavailable-authority.bjcc05c1.test.ts` was rewritten on the
BJCC-02-C1 throwing-provider harness (2/2 pass) and the predecessor's
`const forcedHoldAttempted = false; expect(forcedHoldAttempted).toBe(false)`
assertion is gone. Executed sequence:

1. REPEATED HOLD while registered-but-unreadable (3 reads, identical text,
   `reason=provider_exception`).
2. NO SUCCESSFUL COMPLETION AUTHORIZATION (gate returns a hold string; never
   `undefined`, never `{ terminate: true }`).
3. CONTINUED HOLD while observation debt remains (same provider readable,
   `unconsumedOwnedTerminalJobIdsForOwner === [JOB_ID]`).
4. RELEASE after valid recovery + settlement through
   `consumeNonNotifyTerminalObservation`.

PRODUCTION_REACHABILITY classification is separate: the registration seam is
PRODUCTION_REACHABLE_REGISTERED_AUTHORITY (`SdkController.ts:2369`); the
unexported module-map hold branches stay PRODUCTION_REACHABILITY_UNESTABLISHED
and are never forced. No retry framework.

## POST_ACK_COMMITTED_HANDOFF

`terminal-wake-post-ack-ownership.bjcc03c2.c24-c-bridge.test.ts` (base vitest
config, 3/3 pass) now asserts ONE specified contract instead of accepting either
outcome: after the owning task's `command_status` observation delivers the
equivalent terminal fact, the owning wake is SETTLED through the incumbent
`discardQueuedWake` seam (DELETED), and the foreign task's wake is PRESERVED by
exact entry identity:

```ts
expect(result.entriesAfterObservation.map((entry) => entry.id)).toEqual([result.foreignEntryId])
```

Queue identities before commitment are asserted exactly (`entriesAfterAck`), and
the deferred commitment is the real post-acknowledgement queue state.

## Gates observed

| Gate | Result |
| --- | --- |
| bridge typecheck (`tsconfig.c2-4-c-bridge.json`) | exit 2, 4 pre-existing diagnostics, 0 BJCC-owned |
| producer + consumer chain | EXIT=0 (1/1 + 7/7) |
| Q3 witness | 2/2 pass |
| Q4 witness | 3/3 pass |
| repository hygiene | PASS (17706 tracked paths, 0 ephemeral root fixtures) |

## PRODUCTION_DELTA

Witness/harness only plus one compilation-domain inclusion. No runtime behaviour
change, no new architecture, no packaging (DOGFOOD_PACKAGING=OPERATOR_ONLY).
BJCC-05-C2 mixed-outcome provider-input conservation is untouched.

## KNOWN_LIMITATIONS

1. Q2/Q3/Q4 are witness-level; the effective dogfood feature profile was not
   observed (no host launched).
2. The four pre-existing bridge diagnostics are outside this ACT's causal
   boundary and were preserved, not repaired.
3. Task replacement remains an explicit operator acceptance item; task-transition
   reconnaissance was not reopened.
