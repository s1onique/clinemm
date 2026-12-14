# ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03 — Durable Completion Outcome Classification

**ACT_ID:** ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03 (EAC-03)
**Epic:** EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01
**Predecessor:** EAC-02A (`bec6b17ff514550e224d4904172702fcc4aabba3`)
**Disposition:** `CAPTURE_INSUFFICIENT`

---

## 1. Repository identity

| Field | Value |
| --- | --- |
| ENTRY_HEAD | `b295c3f7e7768dce21a5db5bb7d4cfffa153a5a6` |
| SUBJECT_HEAD | `b295c3f7e7768dce21a5db5bb7d4cfffa153a5a6` |
| Branch | `main` |
| Predecessor in ancestry | yes (EAC-02A content confirmed identical between `bec6b17f` and ENTRY_HEAD) |
| Tracked worktree at entry | clean (only the new untracked witness existed) |
| Protected stashes | `stash@{0}: daf01-wip`, `stash@{1}: WIP … DURABLE-JOB-OBSERVATION-01-CORRECTION-02` — preserved |
| FINAL_HEAD | the delivery commit of this document + the W1 round-trip witness (exact SHA in the terminal report / `git rev-parse HEAD`) |

`bec6b17f` is a **sibling** of ENTRY_HEAD (same parent `ad8fd83eb`, same message): the
EAC-02A witness + evidence diff between `bec6b17f` and ENTRY_HEAD is empty, so the
predecessor content is present. Intervening commits (`2e6c64477`/`8d0fcf94b` DEV-01,
`c6ad02a31` DEV-02) do not touch the completion-authority seam.

---

## 2. W0 — Predecessor baseline re-executed

Command (from `apps/vscode`, base `vitest.config.ts`):

```
./node_modules/.bin/vitest run --config vitest.config.ts \
  src/sdk/__tests__/execution-authority-convergence02a.eac02a.completion-publication-cardinality.test.ts \
  src/sdk/__tests__/execution-authority-convergence03.eac03.persistence-roundtrip.test.ts
```

Result: **2 files, 11 tests passed, exit 0** (7 predecessor + 4 round-trip).

The pinned incorrect outcomes still reproduce at ENTRY_HEAD (from the captured metrics):

| Scenario | Rendered (live) success | Hydrated (restored) success | Note |
| --- | --- | --- | --- |
| R01 | 1 | 1 | one attempt, one effect, one success live+restored |
| R02 | 1 | **2** | two attempts, one effect, two restored successes |
| R03 | 1 | **3** | three attempts, one effect, three restored successes |
| R04 | `["AUTHORIZED"]` | `["AUTHORIZED","HELD"]` | live/restored inventories disagree |
| R02-D | 1 | 1 | adding the incumbent held runtime-control marker collapses 2 → 1 |
| R06 | shadow (`seq 93`) | — | header selector still selects UNBOUND shadow over completed host |
| R07 | — | — | message reducer stale-epoch/sequence rejection (predecessor) |

`PUBLISHED_RUNTIME_CONTROLS = 0` in every predecessor scenario. The defect reproduces at
the **witness** level (W0 satisfied; `HALT_RED_NOT_REPRODUCED` does not apply).

---

## 3. W1 — Actual durable persistence seam (mapped + exercised)

### 3.1 Persistence / restoration path (real production code)

```
submit_and_exit tool invocation
  → completion authority decision   (Elm C10 consult: sdk-session-event-coordinator.ts checkElmCompletionAuthority)
  → authoritative completion effect (setTurnPhase("completed") + promoteCompletionAuthorityMarker)
  → durable SDK transcript write    (SessionManifestStore.persistSessionMessages:231 → buildMessagesFilePayload:334)
  → serialization                   (JSON.stringify → messages.json)
  → session restoration             (readMessages → sdkMessagesToClineMessages:3218)
```

| Fact | Location |
| --- | --- |
| Durable writer | `sdk/packages/core/src/session/stores/session-manifest-store.ts:231` → `sdk/packages/core/src/services/session-data.ts:334` (`buildMessagesFilePayload`) |
| Per-message `metadata` survives serialization | `normalizeStoredMessageModelMetadata` spreads `…message`, rewrites only `id`/`modelInfo` |
| Persisted attempt identity | the `tool_use` block `id` / `tool_result.tool_use_id` (no separate host attempt id) |
| Only classification input restoration reads | runtime-control user message `metadata {runtimeAuthority:"host_runtime_control", kind:"completion_continuation_control"}` → `isCompletionToolHeld` (`message-translator.ts:3326`) |
| Sole real marker producer | `LocalRuntimeHost.executeAgentTurn` via `sdkHost.send({runtimeControlKind})` (`local-runtime-host.ts:3804-3807`), gated on held **background** jobs (`SdkController.ts:1144 heldJobIds.length === 0`) |
| Elm C10 hold durable evidence | **none** — the C10 hold writes no durable row; the live ClineMessage is promoted in place only on commit (`promoteCompletionAuthorityMarker:2115`, called at `3650` deferred / `6592` immediate) |
| Restoration entry | `sdk-task-history.getClineMessages:614` → `sdkMessagesToClineMessages`; `finalTurnCompleted = sdkRecord.status === "completed"` |

**Conclusion:** the incumbent durable transcript genuinely lacks per-attempt Elm
completion-outcome evidence. Restoration classifies any unmarked completion attempt as
authoritative by default (`isAuthoritativeCompletion = true`, `message-translator.ts:3159`).

### 3.2 Round-trip witness (real writer + real reader, identical bytes)

`apps/vscode/src/sdk/__tests__/execution-authority-convergence03.eac03.persistence-roundtrip.test.ts`
serializes with the **real** `buildMessagesFilePayload` (the exact `messages.json`
serializer), parses the bytes, and feeds them to the **real** `sdkMessagesToClineMessages`.

Result: **4 tests passed, exit 0.**

| Case | Restored success cards | Meaning |
| --- | --- | --- |
| R01-RT | 1 | one attempt → one success through real serialization |
| R02-RT | **2** | two unmarked attempts → **two** successes through real serialization (defect survives the durable writer) |
| R02-D-RT | 1 | the incumbent held marker collapses 2 → 1 through real serialization (conserved) |
| marker-preservation | pass | `completion_continuation_control` metadata survives the JSON wire verbatim |

This closes the EAC-02A evidence gap at the **serialization** level (the defect is not an
artifact of a hand-built in-memory transcript) — but it does **not** establish
*reachability* of the reproducing transcript from production's durable **write** path.

---

## 4. Load-bearing finding — production reachability NOT established → `CAPTURE_INSUFFICIENT`

W1's mandatory RED is a **reachable** held→authorized sequence at the actual persistence
boundary. Reproduction on chosen bytes is established; **reachability is not.** The
2-unmarked-attempt transcript that yields R02-RT = 2 is not demonstrably producible by the
production durable write path:

1. **The only re-submit path for held work persists the held evidence.** A held completion
   that is continued and re-submitted goes through the completion-continuation, which sends
   a `runtimeControlKind` message (`local-runtime-host.ts:3804-3807`; gated by
   `SdkController.ts:1144` on non-empty held background jobs). That user message carries
   `{runtimeAuthority:"host_runtime_control", kind:"completion_continuation_control"}` and
   `isCompletionToolHeld` already consumes it — so the held attempt is classified correctly.
2. **The deferred path promotes the SAME row, not a second attempt.** The
   pending-prompt / scheduled-continuation release re-evaluates the deferred barrier and
   calls `promoteCompletionAuthorityMarker` on the tracked `pendingCompletionAuthorityRow`
   (same `ts`) — one attempt, one commitment, no unmarked second attempt.
3. **The active-run hold the predecessor R02 uses does not reach C10 in production.** The
   `onAgentTurnDone` path flushes Elm authority so `agent_turn_done` is processed **before**
   the C10 consult (`SdkController.ts:4059-4079`); the predecessor's `run_turn_started`
   active-run hold is a witness event-ordering artifact.

The incumbent therefore already **conserves the reachable held→authorized case** (R02-D-RT
collapses 2 → 1 with the real marker). The multi-attempt, unmarked transcript is a witness
construct, not a demonstrated production output.

**Residual uncertainty (documented, not resolved):** one shape could still make the defect
reachable — a **non-background** hold (e.g. BCB outstanding work on a plain user
continuation) released by a *genuine* user continuation followed by a model re-submit. This
requires the real runtime host + a live pending-prompt/BCB hold → user-continuation →
re-submit sequence, which a bounded harness cannot produce, and which was not exercised here.

Per W1: **halt production mutation, do not create a speculative persistence protocol, and
preserve the useful translator-level findings.**

---

## 5. Production changes

**None.** No production source was modified. The incumbent completion authority, C10 commit,
completion-continuation, BCTL writer, BCTL-C1 fence, settlement records, background
observation authority, operator-stop and budget containment are untouched.

A durable per-attempt outcome record for a defect of *unproven production reachability* would
be exactly the "speculative persistence protocol" W1 forbids. If reachability is later
established, the smallest justified contract is recorded for handoff (not implemented):

- **Approach B**, following the incumbent option-bag durable-persistence pattern: a
  coordinator option `recordCompletionAttemptOutcome` (mirroring `setTurnPhase`,
  `persistIncident`, `persistDurationAccounting`) wired in `SdkController` to
  `VscodeSessionHost.update(sessionId, { metadata })` (`vscode-session-host.ts:1286`),
  read-merge-writing `metadata.completionAttemptOutcomes[tool_use_id] ∈ {authorized, held,
  rejected}` plus a contract-version flag; consumed at restoration in
  `getClineMessages` → `sdkMessagesToClineMessages` → `isCompletionToolHeld`. Bind outcomes
  to the `tool_use` id (never summary text or position). Preserve legacy transcripts (no
  contract flag → existing marker semantics unchanged).

---

## 6. Terminal disposition rationale

`CAPTURE_INSUFFICIENT` is selected because the **mandatory reachable-at-actual-boundary RED
was not established**: reproduction was demonstrated on a witness-chosen transcript through
the real serializer, but the reproducing transcript shape is not demonstrably producible by
the production durable write path (the incumbent marks the only re-submit path and
same-row-promotes the others). The predecessor's translator-level RED (R02/R03/R04) is
preserved as a witness artifact; no production behavior was altered.

Dispositions considered and rejected:

- `HALT_RED_NOT_REPRODUCED` — the committed pinned witness **does** still reproduce
  (11/11, R02=2, R03=3), so this W0 gate does not apply.
- `DURABLE_COMPLETION_CLASSIFICATION_SOURCE_QUALIFIED[_WITH_NONBLOCKING_RESIDUE]` — no repair
  was delivered, and no source qualification is issued for an unestablished-boundary defect.

---

## 7. Conservation / limitations

- **Baseline failures untouched** (not causally attributable to this ACT): `BCAPT-CMD.2.1`,
  `BOCR01-04`, `vitest.config.b2po01.ts` unhandled errors.
- **Not executed:** TRCR01 / CPC01 / BCTL01 / BCTL01-C1 suites and full project typecheck —
  no production source changed, so no ACT-owned diagnostic was introduced; the delivered
  artifact is a test-only witness + this evidence document.
- **Live/GUI qualification:** `NOT_EXECUTED` (no VSIX packaging / install / GUI dogfood).
- **Missing legitimate live completion message, UNBOUND shadow presentation,
  background-observation drain:** remain OPEN / CAPTURE_INSUFFICIENT — explicitly out of scope.

---

## 8. Recommended successor

A follow-on ACT conditional on **first executing the reachability probe**: drive the real
runtime host + `VscodeSessionHost` through a non-background (BCB / pending-prompt) hold
released by a *genuine* user continuation, capture the actual persisted `messages.json`, and
round-trip it. If that transcript restores an unauthorized success, implement the Approach-B
durable per-attempt outcome contract (Section 5); if it does not, the EAC-02A restoration
defect is closed as non-reachable and the translator-level `isCompletionToolHeld` contract
stands as-is.

---

## 9. Exact final commit identity

FINAL_HEAD is the commit that delivers this document plus
`apps/vscode/src/sdk/__tests__/execution-authority-convergence03.eac03.persistence-roundtrip.test.ts`
(the exact SHA is reported by the terminal report and reproducible with `git rev-parse HEAD`).
No production source is included in the commit.
