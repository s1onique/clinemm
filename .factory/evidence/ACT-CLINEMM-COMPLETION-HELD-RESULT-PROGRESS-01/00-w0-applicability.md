# ACT-CLINEMM-COMPLETION-HELD-RESULT-PROGRESS-01 (CHRP-01) — W0 Applicability

**Item:** `chrp01-w0-applicability`
**Purpose:** establish whether the historical held-result defect is still applicable at the current head.

## ENTRY_HEAD and installed artifact identity

| Fact | Value |
| --- | --- |
| ENTRY_HEAD (repo) | `95a4a5516c71a0a31fac56e63e6061199fbd3dc2` |
| ENTRY_HEAD subject | `ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01-CORRECTION01` |
| ENTRY_HEAD date | 2026-12-05 17:07:37 +0300 |
| Extension version | `4.1.26` |
| **Installed artifact** | `/Volumes/UserData/Users/chistyakov/.vscodium-clinemm/extensions/s1onique.clinemm-4.1.26-95a4a5516` |
| Installed artifact version | `4.1.26-95a4a5516` (installed Dec 5 17:20) |
| Registered extension id | `s1onique.clinemm` → `s1onique.clinemm-4.1.26-95a4a5516` |
| Secondary installed copy | `s1onique.clinemm-4.1.26-8a197853c` (previous build, also present) |

The installed artifact **is** the current ENTRY_HEAD build (`95a4a5516`), not the historical one.

## Historical artifact 46bd2ef2e

| Fact | Value |
| --- | --- |
| Historical commit | `46bd2ef2eb2b4e5c4cfe590780b97bd64c306b55` |
| Historical subject | `TEL-05: repair stale enqueueTerminalWake fixtures in the observation-capacity coverage suite` |
| Historical date | 2026-12-05 10:33:16 +0300 |
| Packaged artifact | `dist/dogfood/clinemm-4.1.26-46bd2ef2e.vsix` (Dec 5 10:43) |
| Artifact identity proof | `provider-request-captures/cap_run_wEYI682O_*.provider-request.json` → `correlation.clientVersion = "4.1.26-46bd2ef2e"`, `correlation.sessionId = 1796475448987_i4v2a` |

The historical incident was produced by the `46bd2ef2e` build, and that build is **not** the installed artifact.

## Comparison: 46bd2ef2e → ENTRY_HEAD (52 commits)

Subsystem-scoped commit counts over the completion / background-result / abort-recovery / continuation surface:

| File | Commits touching it since 46bd2ef2e |
| --- | --- |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | **1** (`5d1843d06` — TOC01 interrupted-turn classification) |
| `apps/vscode/src/sdk/background-notify-coordinator.ts` | **0** |
| `apps/vscode/src/sdk/command-status-tool.ts` | **0** |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | **0** |
| `apps/vscode/src/sdk/command-job-manager.ts` | **0** |

The single coordinator change (`5d1843d06`) is confined to the **turn-phase commit** path
(`wasTurnInterrupted()` → publish `resumable` instead of `awaiting_followup`, plus the
`DeferredContinuation.interrupted` marker). It does **not** touch:

- the C10 hold predicate chain (`heldObligationForC10`, `ownerStillRunningForC10`, `outstandingAutonomousWork`),
- `enqueueCompletionContinuationIfHeld` and its Elm held-set-progress classification,
- `reevaluateDeferredCompletionBarrier`,
- the observation/consumption path (`command_status` → `resolveObligation` / `consumeNonNotifyTerminalObservation` / `consumeTerminalReceipt`).

The abort-origin work (`d075d7d6f`, `387367417`, `a069bdc89`, `50720c6e3`) adds a *new*
abort-origin classification and containment-authorization gate; it is orthogonal to the
held-result path.

**Conclusion: the relevant production seam is materially unchanged between the historical
artifact and ENTRY_HEAD. No intervening commit closed the historical defect.**
This is a diff-level fact, not an assumption — but it is not yet a reproduction (W1 owns that).

## Existing witnesses for the observed failure signature

1. **The historical incident capture itself** —
   `/Volumes/UserData/Users/chistyakov/.vscodium-clinemm/user-data/User/globalStorage/s1onique.clinemm/completion-incidents/manual-incident-mxah32u1-1-c5625r/`
   (`incident.json` 746 KB, `evidence.json`, `coverage.json`, `build-identity.json`).
   Extraction bound into this evidence bundle as `01-historical-incident-chronology.json`.
   `loss.loss == false` — no capture loss, so this witness is complete enough to reason from.

2. **Prior closed work covering adjacent seams** (not reopened here; they define the
   existing contracts W2 must inspect before proposing new infrastructure):
   - `ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01`
     (`.factory/evidence/ACT-CLINEMM-P0-COMPLETION-CONTINUATION-STALLED-REARM-LOOP01/CLOSURE.md`)
   - `ACT-CLINEMM-P0-COMPLETION-CONTINUATION-REARM01`
     (`.factory/evidence/ACT-CLINEMM-P0-COMPLETION-CONTINUATION-REARM01/`)
   - `ACT-CLINEMM-POST-CONSUMPTION-COMPLETION-AUTHORITY01` (PCCA01)
   - `ACT-CLINEMM-ELMIZE-P1-HELD-SET-PROGRESS-AUTHORITY01` (CCHSP01–04)

## Historical signature (from the capture) — targeting input for W1/W2

Both BCB observation-unavailable captures (one per completion attempt) show the identical
shape required by W1:

```
unconsumedOwnedTerminalResultsForC10 : 1
ownerStillRunningForC10               : false
heldObligationForC10                  : true
outstandingAutonomousWork             : false
liveToolsAvailable                    : true   (liveToolsCount = 39)
canObserveHeldResults                 : true
```

i.e. **terminal TWL accounting, one owned unconsumed terminal result, no running owner,
no outstanding autonomous work, observation tools available** — the exact W1 configuration.

Flight-recorder chronology (13:20:51.590Z → 13:21:18.462Z):

```
completion_attempt      held                    <- attempt #1
barrier_registration    registered
barrier_registration    held_phase_published         (phase = resumable)
continuation            eligible
continuation            enqueue_attempted
continuation            delivered                <- THE DELIVERED CONTINUATION
continuation            eligible
continuation            eligible
completion_attempt      held                    <- attempt #2, STILL HELD
barrier_registration    registered
barrier_registration    held_phase_published
continuation            eligible
continuation            eligible
```

Upstream continuation counters at capture time:

```
enqueueIfHeldEntered                    = 5
heldJobIdsNonEmpty                      = 1     heldJobIdsCountLast = 1
dedupePermitted                         = 1
enqueueCompletionContinuationInvoked    = 1
stalledNoProgress                       = 4
unconsumedTerminalCountPositive         = 3     unconsumedTerminalCountLast = 1
delivery counters: delivered = 1, rejected = 0, noHeldJobIds = 0
```

Reading: exactly **one** continuation was delivered. The four subsequent enqueue attempts
were classified `stalled_no_progress` (Elm held-set-progress fail-closed), so **no second
continuation was ever delivered** and the held obligation was never released.

**Open discriminator (W1/W2, not settled here):** `unconsumedTerminalCountLast` stayed `1`
across the delivered continuation, but the ACT forbids inferring result identity from equal
counts. Whether that `1` is the *same* result identity (A) or a *replacement* (B), and
whether the model's required observation was executed at all (D), is exactly what W1 must
establish by execution at the real production seam.
