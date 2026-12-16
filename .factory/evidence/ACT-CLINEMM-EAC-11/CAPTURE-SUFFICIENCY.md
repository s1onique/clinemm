# ACT-CLINEMM-EAC-11 — W1 capture sufficiency contract

```text
ACT=ACT-CLINEMM-EAC-11
PREDECESSOR=ACT-CLINEMM-EAC-10 (CAPTURE_INSUFFICIENT)
SUBJECT_HEAD=a82d517737db6b0d2262f726475d5abf0702f4ed
SUBJECT_TREE=CLEAN_AT_RECONCILE
PURPOSE=EVIDENCE_ACQUISITION
```

## 0. W0 reconciliation (executed)

| Check | Result |
|---|---|
| `git rev-parse HEAD` | `a82d517737db6b0d2262f726475d5abf0702f4ed` — identical to the accepted EAC-10 delivery |
| Predecessor ancestry | `git merge-base --is-ancestor a82d5177… HEAD` → ANCESTOR_OK (HEAD *is* the predecessor commit) |
| `git status --short` | empty — no unexpected tracked dirt |
| Protected stashes | `stash@{0}` "daf01-wip", `stash@{1}` "WIP on main: b2bf0c6c1 …" both present by identity, untouched |
| EAC-10 witnesses | conserved — not modified by EAC-11 (W3 requires all twelve still pass) |

Because HEAD equals the accepted predecessor commit exactly, conservation of the
EAC-10 source and test delta holds by identity; no rebase justification is needed.

### 0.1 Predecessor evidence corrections

These correct classification only. They authorize no further test campaign.

| Predecessor claim | Corrected classification |
|---|---|
| W3.1b "real Elm kernel failure" | Exercised an **injected classified authority failure** (`resolveActiveOwner`/authority injection), not a spontaneously failing real Elm kernel. |
| W3.1a "host lifecycle transition" | Exercised the **owner-resolver dependency**, not an actual host lifecycle transition. |
| W4 scope | Exercised **completion-control projection, actual observation, coordinator settlement and session-event completion admission**. |
| W4 implicitly covering admission/commitment/epoch | **Actual TWL admission, host commitment delivery and controller epoch transition were NOT established by W4.** |

## 1. Predecessor claim re-verified on current HEAD

```text
CLAIM=recordNotifyDecision has no production caller wiring
VERDICT=STILL_TRUE_ON_a82d5177
```

Evidence (production construction sites of `BackgroundNotifyCoordinator`):

| Site | Passes `recordNotifyDecision`? |
|---|---|
| `apps/vscode/src/sdk/SdkController.ts:2278` — the ONLY production construction | **NO** |
| `apps/vscode/src/dev/verify-clinemm/notification-journey.ts:1118` — dev harness | yes (dev driver, not production) |
| `apps/vscode/src/sdk/__tests__/**` | yes (witnesses only) |

So the sink exists, is well-specified, is already used by every modelling witness,
and is **dead in production**. That is precisely the gap W2.1 closes.

## 2. Capture coverage table

Legend for *Retention sufficient*: **n/a** = nothing is captured in production, so
there is nothing to retain; **partial** = captured but not joinable to the
requested causal identity; **no** = captured yet not discriminating.

| Boundary | Existing capture | Identity correlation | Retention sufficient | Required delta |
|---|---|---|---|---|
| **Terminal publication decision** | `NotifyDecisionRecord` (`background-notify-coordinator.ts:1612-1621`) published through `options.recordNotifyDecision` from `recordDecision` (:7337-7355), `recordTerminalReceipt` (:4314, :4374), `settleDurableReceiptAsync` (:4536, :4580, :4592, :4642), `orphanedObligationDisposition` (:5403). **No production subscriber.** | `jobId` + owner triple (`sessionId`, `taskId`) at the emitting seam. No observation-invocation identity. No execution epoch. | **n/a** (dead in production) | W2.1: route the sink into the incumbent dogfood diagnostic profile; add semantic decision classification, active-owner relation and authoritative epoch; never export the raw `reason` string. |
| **Completion hold** | Held sets `notificationMarkers`, `reservedMarkers`, `heldTerminalResults`, `nonNotifyTerminalObservations`; counters `diagnosticMarkerCount` (:7287), `diagnosticHeldCount` (:7300), `diagnosticNonNotifyTerminalObservationCount` (:7315); exported via `coverage.json` → `blockingJobIds`, `completion-timeline.jsonl`, `evidence-post-terminal-authority.jsonl`, `evidence-observation-capacity.jsonl`, `evidence-completion-flight-recorder.jsonl`. | `jobId` for the advertised blocking set; counters are aggregate-only. | **partial** — the advertised blocking obligation is `jobId`-identified, but the *membership change* that settles it is not recorded. | W2.2: record the per-obligation membership transition (retained → settled) keyed by `jobId`, not only the aggregate count. |
| **Observation target resolution** | `DeferredCanonicalObservation` (`:494-…`) captures `jobId`, owner triple, `resolution`, `toolName`, `committedJobState` and both Path C gates at observation time. Not exported; not emitted to any sink. | `jobId` + owner triple captured as decision inputs. No invocation identity carried into a record. | **n/a** (in-memory only, never exported) | W2.2: emit the resolved target once per observation with the invocation identity attached. |
| **Deferred registration** | `recordDeferredCanonicalObservation(invocationId, observation)` (`:6645-6688`). Registration, owner-change release (`releaseDeferredObservationsNotOwnedBy`, :6722), bounded-eviction release (`MAX_DEFERRED_CANONICAL_INVOCATIONS`, :6680) and `discardDeferredCanonicalObservationsForOwner` (:6699) all mutate `pendingCanonicalObservations` **silently**. | `invocationId` → `jobId` mapping exists in the map key/value. Exported nowhere. | **n/a** | W2.2: record registration **and** both release paths (owner-change, bounded eviction) — an eviction without a record is exactly the unreadable failure. |
| **Host result commitment** | `commitDeferredCanonicalObservations(handoff)` (`:6771-6817`), wired from `vscode-session-host.ts:1103` (`prepareStartSessionInput` → `onToolResultCommitted`). It returns a **count**, and `continue`s silently on `handoff.isError`, `toolName` mismatch and `committedResultCarriesObservation` failure. | `handoff.toolCallId` keys the lookup; the per-observation outcome is discarded. | **no** — a returned number cannot tell a rejection apart from an absence. | W2.2: record the per-observation commitment outcome (`settled` / `rejected_error` / `rejected_tool_mismatch` / `rejected_result_mismatch` / `no_pending`) keyed by `invocationId`+`jobId`. **Highest-value delta.** |
| **Settlement outcome** | `resolveObligation` (Path B) / `consumeNonNotifyTerminalObservation` (Path C) invoked inside `commitDeferredCanonicalObservations`; classification surfaces only through `recordDecision` → the dead sink. `ResolveObligationDecision` (`:478-480`) already discriminates `resolved` / `no_marker` + reason. | `jobId` + owner triple; `ResolveObligationReason` (`terminal_wake_delivered` / `canonical_status_observed`). | **n/a** (dead sink) | W2.2: publish the existing `ResolveObligationDecision` classification to the same sink, keyed by `invocationId`+`jobId`. Do **not** re-derive it later. |
| **Completion reevaluation** | C10/BCB completion barrier; `evidence-completion-flight-recorder.jsonl`, `completion-timeline.jsonl`, `evidence-post-terminal-authority.jsonl`, `evidence-contextual-counters.jsonl` (`completion_authority_elm_counters`). | `jobId` in the completion timeline; reevaluation re-reads the same held sets. | **partial** — the barrier's *view* is captured, but nothing ties the reevaluated obligation back to the `invocationId` that failed to settle it. | W2.2: record the remaining-membership snapshot at reevaluation for the correlated `jobId`. |

## 3. Boundaries that cannot be safely observed

| Boundary | Why | Consequence for the causal questions |
|---|---|---|
| **Execution / controller epoch transition** | No authoritative epoch identity is available at the terminal-publication seam. Any epoch recorded there would be derived or synthesised, which the ACT forbids ("do not derive an authoritative epoch from a later callback"; "do not introduce a new ownership schema"). | Causal question 10 is classified **NOT_SAFELY_OBSERVABLE**. The diagnostic records an explicit `unavailable` epoch relation rather than guessing, so a future capture can never be misread as proving epoch stability. |
| **TWL admission** | Lies in the grammar entry machinery, downstream of the observation; not a terminal-observation boundary and not instrumented by any incumbent collector for this identity set. | Out of scope for ACT-owned wiring. EAC-10 established TWL admission was **not** exercised by W4 (see §0.1). EAC-11 adds nothing here because the boundary is not on the targeted publication→settlement chain. |

## 4. Answers to the W1.1 causal questions

`A` = answerable from composed evidence after the W2 delta.
`P` = partially answerable (an existing aggregate plus the new records).
`N` = not safely observable; must be reported as unavailable.

| # | Question | Status | Composing records |
|---|---|---|---|
| 1 | Which job and owner created the observation obligation? | **A** | deferred-registration record (`jobId`, owner triple) + publication record |
| 2 | Which actual Path A decision retained or restored it? | **A** | publication record (decision kind + semantic classification + owner relation); `orphanedObligationDisposition` and `consumeTerminal` decisions are already distinct sink emitters |
| 3 | Which exact obligation was advertised as blocking completion? | **P** | `coverage.json.blockingJobIds` (already `jobId`) + hold-membership records |
| 4 | Which observation invocation targeted it? | **A** | registration record (`invocationId` → `jobId`) |
| 5 | Was the observation admitted and executed? | **A** | registration record; the commitment `no_pending` class distinguishes "never registered" from "registered but not committed" |
| 6 | Was its terminal result delivered and committed? | **A** | commitment-outcome record (`rejected_error` / `rejected_tool_mismatch` / `rejected_result_mismatch` / `settled`) |
| 7 | Did authoritative settlement occur? | **A** | settlement-outcome record derived from `ResolveObligationDecision` |
| 8 | If not, what bounded classification explains the failed transition? | **A** | commitment-outcome + settlement-outcome form a total partition; every failure lands in exactly one bounded class |
| 9 | Did subsequent completion reevaluation still see that same obligation? | **A** | reevaluation membership record for the correlated `jobId` |
| 10 | Did an epoch transition affect any of these identities? | **N** | no authoritative epoch exists; recorded as `unavailable` |

The chain `PUBLICATION → HELD_OBLIGATION → OBSERVATION → COMMITMENT → SETTLEMENT →
REEVALUATION` is therefore joinable end to end **on `jobId`**, with
`invocationId` carrying the observation→commitment→settlement hop. Identity is
never inferred from timestamps, counts or sequence proximity.

## 5. Required delta (constrains W2, nothing more)

Only three boundaries need new records. Every other boundary is already
sufficiently observable and **must not** receive new diagnostics.

1. `recordNotifyDecision` → dogfood diagnostic profile (publication, hold, Path A decision).
2. Deferred-registration + release records (`invocationId` ↔ `jobId`).
3. Commitment-outcome + settlement-outcome + reevaluation-membership records.

Reused unchanged: the `NotifyDecisionRecord` shape, `ResolveObligationDecision`,
`DeferredCanonicalObservation`, the dogfood diagnostic profile resolver
(`dogfood-diagnostic-profile.ts`, which already flips
`setBackgroundOwnerCorrelationCaptureEnabled` at activation), the bounded FIFO ring
with its eviction counter in `background-owner-correlation.ts`, the
`EXPORT_ARCHIVE_PATHS` fixed member set, and the `evidence-index.json`
availability / `recordCount` / `selectedRecordCount` / `excludedRecordCount` /
`loss` disclosure.

```text
W1_DISPOSITION=SATISFIED
BOUNDARIES_REQUIRING_DELTA=3
BOUNDARIES_EXPLICITLY_EXCLUDED=2 (epoch, TWL admission)
NEW_ENV_VARIABLE=NO
NEW_PUBLIC_PROTOCOL=NO
NEW_OWNERSHIP_SCHEMA=NO
```
