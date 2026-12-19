# ACT-CLINEMM-HAA-02-04 — Conclusion (W4/W5)

## Disposition
`D1 HAA02_04_INDETERMINATE_EFFECT_EVIDENCE_CONTRACT_QUALIFIED`

This qualifies the **evidence contract only** — not runtime containment, not recovery behaviour, not admission
durability.

## Strongest established property
For the selected foreground readback/presentation route
(`FileSessionService` → persisted `messages.json` → `LocalRuntimeHost.readSessionMessages` → `SdkTaskHistory.getClineMessages`
→ `sdkMessagesToClineMessages` → webview `filterVisibleMessages`/`buttonConfig`):

1. A **represented result** and its structured `tool_use`/`tool_result` linkage can be written, read back and
   projected; a **missing matching result invents nothing** (K2) and an **attributable error is preserved as text**
   without claiming absence of effect (K4).
2. **Session status, result presence and error presence are independent.** Status gates only the completion
   *retag* of trailing assistant text (`sdk-task-history.ts:640`); the trailing `ask:"completion_result"` row is
   emitted whenever no error row was recorded, **independent of status and of result presence**
   (`message-translator.ts:4043-4050`).
3. The selected consumer **does not present a missing result as success**, but it also has **no explicit
   indeterminate representation**: the distinction is carried only by *absence* (no `Output:` section, no error row,
   no completion retag).
4. `ask:"completion_result"` is a **webview state anchor**: it is filtered out of rendered rows
   (`messageUtils.ts:123-130`) and drives `BUTTON_CONFIGS.completion_result` → `Start New Task`
   (`buttonConfig.ts:164-172`, `333-334`, `432-433`). It is **not** a success verdict and **not** authority to repeat
   an operation.

## Gap / ownership table
| Candidate | Decision question | Answer | Decision |
| --- | --- | --- | --- |
| Honest indeterminate presentation | Already supported, partial, or absent at the selected consumer? | **Partially supported.** No invented result, no success styling for an unknown status (source comment 630-641), but **no explicit labelled distinction** for an absent/uncertain result. | **ADOPT_FOR_BOUNDED_PRESENTATION_WITNESS** (as the successor seam, not implemented) |
| Explicit operator-visible evidence distinction | Does a material ambiguity demonstrably remain, addressable by a narrow read-only presentation change? | **Yes, material and source-established**: a missing tool result and a never-invoked call project identically (tool input text only) and both keep the `completion_result` marker. A read-only presentation distinction is *possible* without execution behaviour — but it is a **production UX change**, not authorized here. | **ADOPT_FOR_BOUNDED_PRESENTATION_WITNESS** (successor) |
| Durable admission knowledge | What is genuinely absent? | Admission, `toolExecutionInvoked`, approval/guard closure and any refusal reason are **process-local**; nothing is written before `tool.execute`. No journal, replay or auto-continuation designed. | **DEFER** — HAA-02 A1, needs its own ACT |
| Partial-effect evidence representation | What can the selected passive observation represent, where does projection lose it? | Only *absence* plus `partial`/`commandCompleted` presentation flags; projection drops `toolCallId` and structured `is_error`. | **DEFER** — representation limit recorded in `evidence-contract.md` |
| Adjacent settlement/containment | Existing EAC/TOCA/BWA ownership and qualified scope? | Background terminal settlement / wake / held results owned by **BWA/TOCA/EAC**; approval/admission by **HAA-01/VTK-AA**; the operator stop path is a real but non-rollback control. | **ALREADY_SUBSUMED** — do not duplicate |

## One smallest successor decision
**Propose (NOT authorized here): one bounded read-only presentation witness** on the same selected route
(`SdkTaskHistory.getClineMessages` → `sdkMessagesToClineMessages`), establishing whether a **read-only** rendering
change could distinguish *result observed* / *reported error* / *no attributable result (outcome unknown)* from purely
persisted evidence, with positive and negative presentation controls and **no new execution, retry, continuation or
containment behaviour**.

- **Selected source seam**: `apps/vscode/src/sdk/message-translator.ts:4033-4054` (gate + trailing ask row) with
  `apps/vscode/src/sdk/sdk-task-history.ts:614-649` (status read), evaluated through the already-qualified
  writer→reader→projection route.
- **Evidence threshold**: an executed witness showing, on inert synthetic persisted fixtures, a **behavioural
  difference** in operator-visible output between (a) an observed result, (b) a reported error and (c) an absent
  result at identical status — plus a negative control that the change adds no action/affordance derived from the
  unknown outcome.
- **Strongest existing guarantee**: the current projection never fabricates a result and never marks an unknown
  status as completion.
- **Exact remaining limitation**: the distinction is unobservable as a **stated** distinction; and no durable
  admission record exists on this route, so "not admitted" cannot be reported at all.
- **Concrete qualification criterion**: source-qualified, executed at the selected seam with an SDK-AFV receipt when
  compiled artifacts are consumed, and no production authority or behaviour added.

## Relationship to predecessor dispositions
- `HAA01_I3` = **PARTIAL**: route-local producer→writer→readback correspondence for the selected source-direct route
  remains as qualified by HAA-02-03; projection/readback composed from HAA-02-02; external effects, arbitrary tool
  routes and restart/crash durability remain open.
- `HAA02_A1_A2_A3` = **unchanged / not upgraded**: A1 (restoration/admission gap), A2 (result-delivery gap), A3
  (partial/indeterminate-effect gap) remain unqualified as new behaviour; this ACT adds an **evidence contract**, not
  a mechanism.
- `HAA02_A4` = inherited qualified scope (readback correspondence at the selected boundary).

## Non-claims
- `DURABLE_ADMISSION=NOT_ESTABLISHED`; `EXTERNAL_EFFECT_STATUS=NOT_ESTABLISHED`;
  `RETRY_AUTHORITY=NOT_ESTABLISHED_OR_OUT_OF_SCOPE`; `RESTART_OR_CRASH_DURABILITY=NOT_QUALIFIED`.
- `RECOVERY_IMPLEMENTATION=NONE`; no production behavioural change; no containment or enforcement claim.
- No crash-consistency or exactly-once claim. No live qualification, no formal verification execution.

## Residual review status
- P0: none. P1: none. P2 (non-blocking): (a) the ACT-CLINEMM-HAA-02-03 witness file is not `biome format`-clean at
  ENTRY_HEAD (pre-existing: `git show HEAD:<file>` also fails the formatter; `biome lint` is clean) — not introduced or
  "fixed" here; (b) the storage path module exposes no reset for its "explicitly set" flags, so the fixture restores
  effective values only.

## Reopen condition
Reopen if the selected projection/status-predicate source changes (status predicate, row projection, persisted file
format), or when a separate ACT authorizes durable admission evidence, a runtime-produced tool-occurrence identity
qualification, or a bounded read-only presentation change.
