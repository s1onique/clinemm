# RIBR-01 — Recovery instruction boundary reconnaissance

ACT: `ACT-CLINEMM-RECOVERY-INSTRUCTION-BOUNDARY-RECONNAISSANCE-01` (RIBR-01)
Class: **reconnaissance only** — no policy, threshold, classification or runtime
behaviour changed. Source head: `8443a894d`.

## 1. The observation being explained

Live runs repeatedly reported

```
injectionOutcome = prepared_transcript_not_delivered
stopReason       = execution_stagnation_recovery_undelivered
```

Two facts follow directly from the token vocabulary and remove two of the six
candidate hypotheses immediately:

* `prepared_transcript_not_delivered` is recorded at **request assembly**, not
  after the invocation. The observer runs while the outgoing request object is
  in hand, so the instruction is provably absent from the object that was
  handed to the invocation.
* `execution_stagnation_recovery_undelivered` is the *terminal* consequence
  (`EXECUTION_STAGNATION_DELIVERY_UNRESOLVED_REASON`,
  `sdk/packages/shared/src/agents/execution-stagnation.ts:1420`). It records
  that no qualified response ever consumed the recovery opportunity. It adds
  no new information about *where* the instruction was lost.

**Invocation interruption is therefore excluded by the token itself.** An
invocation that throws, aborts or is denied admission never consumes the
pending opportunity and is reported through the opportunity reconciliation,
not as `prepared_transcript_not_delivered`.

## 2. The production seam that decides the outcome

`sdk/packages/agents/src/agent-runtime.ts:11463-11548` (the recovery-injection
delivery observer for `pendingExecutionStagnationInjection`):

```ts
const carriedMessage = request.messages.find(
  (message) =>
    message.metadata?.runtimeAuthority === "execution_stagnation_recovery" &&
    message.metadata?.executionStagnationRecoveryAttemptRef === pending.recoveryAttemptRef,
);
const carried = carriedMessage !== undefined;
const observedInstructionDigest = carried
  ? this.observedRecoveryInstructionDigest(carriedMessage)   // sha256 of concatenated text parts
  : undefined;
const contentIntact =
  observedInstructionDigest !== undefined &&
  observedInstructionDigest === pending.instructionDigest;   // PREPARATION fingerprint
const delivered = carried && contentIntact;                  // negative -> prepared_transcript_not_delivered
```

The negative record carries **two independent values**:

| field | meaning |
| --- | --- |
| `instructionDigest` | the PREPARATION fingerprint (what the runtime prepared) |
| `observedInstructionDigest` | the digest of the text ACTUALLY FOUND in the assembled request; **absent** when the carrying message was not found or carried no readable text |

`observedRecoveryInstructionDigest` (`agent-runtime.ts:11608-11636`) digests the
concatenation of the message's `type === "text"` parts and returns `undefined`
when that concatenation is empty. It never restates the preparation digest.

## 3. The first divergent boundary

The observer can only fail in two structurally different ways, and the
incumbent record already distinguishes them. **The first divergent boundary is
whichever of the two the record shows — no new instrumentation is required.**

### Case A — `observedInstructionDigest` ABSENT

The pending attempt's message was **not present** in the assembled request. The
first divergence is at or upstream of request assembly, and the three upstream
hypotheses are separated by the runtime's own canonical transcript (the runtime
RETAINS every corrective instruction it injects — that retention is exactly
what the predecessor's presence-check defect exploited):

| transcript state (message with `runtimeAuthority = execution_stagnation_recovery`) | first divergent boundary |
| --- | --- |
| present with the **pending** `executionStagnationRecoveryAttemptRef` | **Host projection loss** — the message existed in the runtime transcript and was dropped/omitted by the projection or middleware that builds the provider request |
| **absent entirely** | **Instruction omission** — the instruction never entered the runtime transcript at the charge boundary |
| present with the same text but a **different or missing** attempt ref | **Identity mismatch** — the metadata identity was lost or rewritten between the transcript and the request, so the observer cannot attribute the carried instruction to the pending attempt |

### Case B — `observedInstructionDigest` PRESENT and ≠ `instructionDigest`

The attempt's message **was** in the request but the bytes do not match the
preparation fingerprint. Two sub-explanations remain, separated by re-digesting
the transcript's own copy of the message with the same canonical function:

| transcript copy digests to | first divergent boundary |
| --- | --- |
| `observedInstructionDigest` | **Observation mismatch** — the delivered bytes are the prepared bytes; the two digests were computed over different inputs (preparation over the raw instruction string, observation over the message's concatenated text parts). The detection is wrong, not the delivery. |
| neither `observedInstructionDigest` nor `instructionDigest` | **Provider adapter / transformation loss** — the instruction was rewritten (prefixing, normalization, truncation) between the transcript and the assembled request |

### Case C — `observedInstructionDigest` PRESENT and == `instructionDigest`

Structurally impossible for a negative record (`delivered` would be true). If
ever observed, it is a **code-path inconsistency** and must be treated as a P0
observation defect, not as a delivery fact.

## 4. The discriminating probe (bounded; reuses incumbent capture)

For the exact attempt (`recoveryAttemptRef`, `iteration`, `attempt`, `chargeSeq`)
that produced `injectionOutcome = prepared_transcript_not_delivered`:

1. Read the recorded `recovery_injection` decision. It is already exported to
   incident evidence (`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts`
   classifies `prepared_transcript_not_delivered`), so no new capture surface is
   introduced.
2. **Presence of `observedInstructionDigest`** selects Case A (absent) from
   Case B/C (present).
3. **Case A**: compare the runtime's canonical transcript with the assembled
   request for a message carrying `runtimeAuthority = execution_stagnation_recovery`
   and the pending `executionStagnationRecoveryAttemptRef`. The three-row table
   in §3 localises the boundary to instruction omission, host projection loss or
   identity mismatch.
4. **Case B**: re-digest the transcript's copy of that message with the same
   canonical text-part concatenation and compare. This selects observation
   mismatch from a real transformation between the transcript and the request.

This is a read of an existing record plus one digest comparison. It requires no
new diagnostic framework, no policy change and no runtime authority.

## 5. What this reconnaissance does NOT claim

* It does **not** identify which case the live runs actually hit: the reported
  evidence carried only the outcome token, not `observedInstructionDigest`. The
  probe in §4 is the step that decides it.
* It does **not** repair anything. Stagnation policy, recovery thresholds and
  RID terminal classification are untouched by this ACT.
* It does **not** treat the absence as proven production behaviour for every
  host: the analysis is of the in-repo runtime seam, and host-specific projection
  paths (hub/remote session hosts) remain candidates for the "host projection
  loss" row.
