# ACT-CLINEMM-EAC-10 — CONTINUATION-02 — TERMINAL DISPOSITION

```text
PARENT_ACT=ACT-CLINEMM-EAC-10
CONTINUATION=02
MISSION=RESTORATION_LIFECYCLE_AND_ADMISSION_RED
TERMINAL_DISPOSITION=CAPTURE_INSUFFICIENT
SOURCE_REPAIR=NONE
ROOT_CAUSE=NOT_ESTABLISHED
W2_RESULT=NOT_REPRODUCED
W3_RESULT=NOT_REPRODUCED
W4_RESULT=NOT_REPRODUCED
W1_W2_WITNESSES=CONSERVE
PUSH=NOT_PERFORMED
VSIX=NOT_BUILT (operator-only)
```

## 1. What was executed

| Work | Scope | Verdict |
| --- | --- | --- |
| W0 | Reconcile HEAD, conserve both EAC-10 commits and both protected stashes, establish the W2 consume authority | done |
| W3.1 | Path A restoration: reach the historical representation shape through valid production schedules | shape REACHABLE |
| W3.2 | C04 successor under an actual non-drained notification outcome, then a fresh observation | converges, no RED |
| W3.3 | Ordering/ownership with ACTUAL completion admission and reevaluation | admits only after settlement |
| W4 | Full advertised reconciliation operation: advertisement → admission → execution → delivery → commitment → settlement → reevaluation → completion | converges, no RED |

Harness (extended, not rebuilt):
`apps/vscode/src/sdk/__tests__/completion-observation-authority-convergence01.eac10.w3.test.ts`
— real `CommandJobManager` + real subprocess, real `BackgroundNotifyCoordinator`,
real `createCommandStatusTool` with the production
`deferCanonicalObservationSettlement` wiring, and the incumbent
`SdkSessionEventCoordinator` completion wiring. Five witnesses, all passing;
the conserved predecessors (`w1` 2 tests, `w2` 5 tests) still pass.

## 2. Measured findings

```text
[EAC10-W3.1a] decisions=[owner_mismatch x3]  activeOwner=absent
  shape={notificationMarkers:3, reservedMarkers:0, heldTerminalResults:0,
         nonNotifyObservations:0, primaryReceipts:3, secondaryReceipts:0}
  count=3 activeNotify=3
[EAC10-W3.1b] decisions=[no_marker x3]  activeOwner=<the registered owner>
  shape={notificationMarkers:3, reservedMarkers:0, heldTerminalResults:0,
         nonNotifyObservations:0, primaryReceipts:3, secondaryReceipts:0}
  count=3 activeNotify=3
[EAC10-W3.2] mismatchedCommit settled=0 -> obligation retained
  nonDrainedPublication=owner_mismatch left markers=1 receipts=1
  freshObservationCommit settled=1 -> outstanding=[]
[EAC10-W3.3] held: completionCommits=0 -> settled -> completionCommits=1
[EAC10-W4]   control=HELD/observe_then_submit, heldJobIds=[<the obligation>],
             unadmitted=CANNOT_CONTINUE, settledOutstanding=[],
             completionCommits=1
```

The historical representation shape

```text
notificationMarkers > 0
primaryReceipts     > 0
heldTerminalResults = 0
reservedMarkers     = 0
```

IS reachable through at least two valid production schedules, one of which keeps
the incident's accounting exact (an ACTIVE owner with
`unconsumedOwnedTerminalJobIdsCount == activeNotifyCount == 3` and no containment
failure). That establishes **compatibility only** — not historical causal
identity. Both reachable schedules CONVERGE: a fresh canonical observation plus a
committed handoff settles the obligation, and completion is then admitted.

No incident-relevant RED appeared in W3 or W4, so no production repair is
authorized and none was performed.

## 3. The single most valuable missing live discriminator

**The per-obligation Path A (`consumeTerminal`) DECISION that produced each
retained live marker in the held capture** — the decision kind together with the
active-owner / marker-owner triple comparison at the exact moment of the
restoration, for each of the N carried obligations.

Why this and nothing else: the two reachable producers of the shape differ ONLY
at that boundary.

| Producer | Path A decision | Owner state at publication |
| --- | --- | --- |
| owner-lifecycle restoration | `owner_mismatch` (+ owner triple in the reason) | active owner ABSENT at publish, present afterwards |
| classified authority failure | `no_marker` + `decode_error` / `response_mismatch` | active owner PRESENT throughout |

Every other observable — marker membership, receipt membership, held-terminal
membership, outstanding membership, the capacity snapshot and the completion
verdict — is IDENTICAL between them (measured in W3.1a and W3.1b). A capture that
does not carry the Path A decision therefore cannot name the producer, and no
further synthetic scheduling can either, because both schedules converge.

## 4. Can the existing opt-in diagnostics obtain it?

Partly, and not the load-bearing half.

- `background-owner-correlation.ts`
  (ACT-CLINEMM-BACKGROUND-COMMAND-OWNER-CORRELATION-CAPTURE01) is an EXISTING
  opt-in ring: default off, flipped by the dogfood diagnostic profile, dumped by
  `cline.debug.dumpBackgroundOwnerCorrelation`, carried in the consolidated
  incident export as `evidence-background-owner-correlation.jsonl`, bounded to 64
  records, privacy-safe (identity tuple only) and read-only. It captures the
  **Q5 done-without-completion decision boundary** plus the active job snapshots
  — i.e. the *completion* boundary, with `jobId` / `ownerSessionId` /
  `activeSessionId` / guard result.
- The **publish** boundary is not captured by it. The coordinator already emits a
  `NotifyDecisionRecord` per Path A decision through the OPTIONAL
  `recordNotifyDecision` sink, and **no production caller wires that sink**
  (verified: the only non-test wiring is the `dev/verify-clinemm` driver).

So one targeted operator capture with the existing dogfood owner-correlation
diagnostic enabled would pin the owner identity at the completion boundary, but
would still NOT record the Path A decision that produced the markers. Obtaining
that decision needs the already-existing optional sink to be wired — which is a
production change, outside `SOURCE_REPAIR=NONE`. No new diagnostic subsystem was
created, and none is proposed here.

## 5. Recommended next operator action

One targeted live capture, not a qualification campaign:

1. Enable the existing dogfood owner-correlation diagnostic profile (no new flag,
   no environment variable).
2. Reproduce a held completion with background obligations outstanding.
3. Export via the existing consolidated incident export /
   `cline.debug.dumpBackgroundOwnerCorrelation`.

If that capture shows the completion boundary with a stable owner triple while
obligations remain outstanding, the residual question narrows to the publish
boundary alone, and the next ACT can decide whether wiring the existing
`recordNotifyDecision` sink is warranted — on real evidence rather than
speculation.

## 6. Authority statement

```text
SOURCE_REPAIR=NONE        (no RED, no causality established)
NEW_ARCHITECTURE=NONE
NEW_DIAGNOSTIC_SUBSYSTEM=NONE
OPERATOR_PACKAGING=NOT_PERFORMED
PUSH=NOT_PERFORMED
```

