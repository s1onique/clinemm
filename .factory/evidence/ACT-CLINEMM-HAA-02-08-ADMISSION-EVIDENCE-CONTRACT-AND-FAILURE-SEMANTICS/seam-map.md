# ACT-CLINEMM-HAA-02-08 — Seam map and candidate evidence inventory (W1)

## Selected production route (reconciled with HAA-02-07)
Read-only inspection of the SAME manual approval path HAA-02-07 qualified, to ground
contract terminology in real fields without asserting production correspondence:

- `sdk/packages/agents/src/agent-runtime.ts`
  - **Approval decision** in `prepareToolExecution`: `requestToolApproval(...)`
    (`:13378`); on `!approval.approved` sets `approvalOutcome = "rejected"`,
    `controlPlaneOutcome = selectControlPlaneOutcome({hostDenied, userRejected:true})`,
    `skipReason = <reason> + " -- " + TOOL_REJECTION_SUFFIX` (`:13383-13397`). On the
    approved path it captures `admissionRevalidation` (`:13453-13455`) ONLY when the
    host authority produced one (auto-ALLOW path; manual ASK does not).
  - **Invocation gate** in `executePreparedTool`: `toolExecutionInvoked` is a per-call
    IN-MEMORY `let` (`:13633`), set ONLY immediately before
    `await prepared.tool.execute(...)` (`:13754-13755`). The `skipReason` branch
    (`:13657`) and the last-synchronous revalidation (`:13728`, fail-closed
    `admission_authority_invalidated`) never enter the executor.
  - `executionDisposition` is stamped POST-HOC on in-memory `prepared.toolCall.metadata`
    (`:13897-13903`); `executionInvoked` appears only in the in-memory observation trace
    (`:14010`).

## Recreated trigger wiring (declared; from HAA-02-07)
HAA-02-07 composed the real runtime, real coordinator/approval ingress, real writer and
fresh reader through a test-owned reproduction of the production persistence trigger
(`local-runtime-host.ts:2114-2126` `if (event.type !== "assistant-message") return;`
→ `persistSessionMessages`). The writer (`SessionManifestStore.persistSessionMessages`
→ `writeFileSync`, no fsync/atomic-rename) and fresh reader (`LocalRuntimeHost`
`readSessionMessages` → `readPersistedMessagesFile`) are real. The manual approval path
alone was qualified; automatic admission coverage and live host qualification are NOT
claimed.

## Candidate historical evidence record inventory (checked; what each actually records)
| Candidate record | Occurrence identity + decision provenance | Intent vs decision vs invocation vs outcome | Independent argument-revision identity | Storage acknowledgment limits | Reader availability |
| --- | --- | --- | --- | --- | --- |
| Persisted message transcript (`StoredMessageWithMetadata` = `MessageWithMetadata`, `sdk/packages/core/src/types/session.ts:93`) carrying `tool-call` / `tool-result` parts | Carries `toolCallId`; NO admission/decision field (`persistedAdmissionFieldPresent=false` in HAA-02-07) | `tool-call` = intent; `tool-result` = outcome; **no** admission observation | None observed | Ordinary `writeFileSync` (no fsync/rename) | Fresh reader reads it |
| `executionDisposition` / `executionInvoked` (`agent-runtime.ts:13900-14010`) | Occurrence-correlated but IN-MEMORY / display only | post-hoc disposition, never persisted to session messages | n/a | Not persisted | Not readable after run |
| `toolExecutionInvoked` (`:13633/:13754`) | Occurrence-correlated IN-MEMORY per-call `let` | invocation observation only | n/a | Not persisted | Not readable |
| `admissionRevalidation` closure (`:13160/:13453`) | IN-MEMORY host guard (auto-ALLOW only) | revalidation gate, not a decision record | n/a | Not persisted | Not readable |
| Typed runtime outcome (`onToolRuntimeOutcome`, `:14098`) | Occurrence-correlated IN-MEMORY hook | outcome class, not admission | n/a | Not persisted | Not readable |
| V2 audit / approval capture records | Exist on OTHER routes | Not part of this selected route; not admission authority for the transcript | n/a | — | — |

**Key finding (unchanged from HAA-02-07):** no incumbent persisted record carries an
occurrence-correlated **admission/denial decision fact**. At the declared cut, an
admitted-and-invoked occurrence and a denied-not-invoked sibling have structurally
IDENTICAL persisted records; distinguishability appears only later as an outcome
(`tool-result`). Admission evidence is transient in memory.

## Reconciliation with the contract
The abstract contract's `Attribution`, `Claim` (`ClaimAdmission`, `ClaimDenial`,
`ClaimIntentOnly`, `ClaimLegacyObservation`, `ClaimInvocationObserved`,
`ClaimNonInvocationRecorded`, `ClaimResult`, `ClaimErrorResult`), `Availability` and
the outcome/persistence dimensions name the facts an *ideal* historical evidence record
would need. **None** of them is mapped to a named production field as a claim of
correspondence: the model takes attribution/provenance as an input PREMISE.

## First missing production correspondence
No occurrence-correlated persisted **admission decision** at or before the effect
boundary. This ACT freezes the read-only *specification* of what such evidence would
have to establish; it does NOT select, design or implement a persistence mechanism.
