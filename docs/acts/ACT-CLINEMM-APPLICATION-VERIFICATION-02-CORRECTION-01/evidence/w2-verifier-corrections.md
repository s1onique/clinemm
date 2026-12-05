# W2 — The corrected connected verifier

ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 (W2).

The previously qualified identity, containment and durable-state primitives are
REUSED (`./identity`, `./evidence`); no parallel authority was introduced.

## Corrections

1. **Expectations are FROZEN BEFORE the drive.**
   `__tests__/verify-clinemm.connected-journey.test.ts` builds the
   `ConnectedJourneyExpectations` BEFORE `runConnectedJourney` is called. The
   predecessor derived the artifact markers from the CAPTURED record
   (`result.evidence.command?.marker`), which made a substituted artifact
   indistinguishable from a genuine one.

2. **Artifact markers are derived independently.**
   `connectedJourneyArtifactMarkers(invocationId)` derives the expected markers
   from the CALLER-ALLOCATED invocation identity alone.

3. **Distinct, exclusively allocated invocation namespaces.**
   The verifier refuses a captured namespace that names another invocation's
   namespace, and one that resolves outside the caller's declared evidence root.

4. **Source/build identity is bound through the existing identity mechanism.**
   The record carries `subject` (source head, extension version, compiled Elm
   kernel digest, SDK build digest), read through `./identity`, and the verifier
   compares it against an independently established identity.

5. **Command-status job identity, terminal state and exit code** are compared
   against the command outcome, and the terminal observation must additionally
   be MODEL-VISIBLE (`modelVisibleToolResults`, observed at the
   runtime/model-request boundary) — a tool executor returning is not
   consumption.

6. **The preserved durable snapshot is INDEPENDENTLY PARSED.** The session/task
   association is checked through the production identity contract (the ledger
   is opened with `taskId: sessionId`), together with the item state, the
   committed revision, the receipt and the terminal disposition.

7. **Authoritative completion acceptance is REQUIRED** for a full-completion
   verdict: `completionAccepted`, `terminalDisposition`, `terminalReason` and
   `holdObservedAtModelBoundary` must all hold. A runtime that merely reached
   its own terminal state no longer certifies a completion.

8. **The finish reason is the ledger's own terminal REASON**, not a copy of the
   runtime status: two copies of one observation are not two corroborations.

9. **Cleanup results are preserved and enforced**: `cleanup.errors` is part of
   the record, and a non-empty list cannot carry a qualified receipt.

## Executable observation

    cd apps/vscode && node node_modules/.bin/vitest run --config vitest.config.verify-clinemm.ts
    -> Test Files 4 passed (4), Tests 52 passed (52)

The two corrections the implementation surfaced while the suite was re-run were
real defects in the FIRST draft of these corrections, both found by the
corrected verifier itself and fixed:
- the durable snapshot's task identity was compared against the caller's logical
  task label, which the production identity boundary never adopts;
- the finish reason was the ledger's disposition NAME (`"completed"`), which
  coincides with the runtime status and therefore did not discriminate.
