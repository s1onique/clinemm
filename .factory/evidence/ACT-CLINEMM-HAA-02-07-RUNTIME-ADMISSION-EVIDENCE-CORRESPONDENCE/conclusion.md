# ACT-CLINEMM-HAA-02-07 — Conclusion

## Terminal disposition
**D1 HAA02_07_RUNTIME_ADMISSION_EVIDENCE_DISCRIMINATOR_QUALIFIED**

R1–R4 were genuinely executed through the eligible selected route: two actually differing
admission observations (real denial vs real admission + inert callback entry) and their
corresponding comparable persisted evidence were established through the real writer and a
fresh reader at a declared, deterministic, pre-outcome cut.

## Bounded result
**ADMISSION_EVIDENCE_DISTINGUISHABILITY = INDISTINGUISHABLE_ADMISSION_EVIDENCE_AT_SELECTED_CUT.**

At the declared cut (post-decision, pre-outcome) a fresh reader over the ACTUAL persisted
transcript cannot recover the admission decision for the occurrence:
- the persisted invocation record of an **admitted-and-invoked** occurrence and of a
  **denied-not-invoked** sibling in the same history are structurally IDENTICAL
  (`keySet = [input, toolCallId, toolName, type]`, `resultCount = 0` each);
- no occurrence-correlated admission/decision fact exists in the persisted bytes;
- the denial history's own record differs only by a **result** (`isError: true`) — that is
  OUTCOME evidence, produced by the post-result formation path, not an admission-decision
  record; the difference is preserved and NOT discarded.

Per the ACT's four-way classification, the reader has for the admitted occurrence
**no attributable admission observation** (only an intent and, later, an outcome); for the
denied occurrence it has **only an outcome** (the error result). It has **no positive
correlated admission/denial decision fact** in either history.

This is bounded empirical evidence at one selected cut and route, not a proof about every
execution or all possible storage.

## What is supported (executed evidence)
- **R0 (PASS):** the fixture is effect-free, test-owned, inert — a pure in-memory counting
  executor callback, a `ScriptedModel` transport (0 model requests), isolated temporary
  storage; it cannot resolve to a real executor, provider or session.
- **R1 (PASS):** H-DENIED — real authority evaluation `kind:"ask"` (manual); own NO through
  the real ingress; the inert callback was NOT entered; typed outcome `control_plane`;
  fresh reader sees the occurrence invocation plus a denial outcome (`isError: true`).
- **R2 (PASS):** H-ADMITTED — own YES through the real ingress; the inert callback WAS
  entered once for that occurrence (attributed from the real `AgentToolContext`); at the
  deterministic pre-outcome cut there is no outcome and the persisted record is a bare
  invocation.
- **R3 (PASS):** ordinary persistence through the real writer under the incumbent
  `assistant-message` guard, and readback through a separately constructed fresh reader;
  every candidate decision/outcome attributed to its own occurrence; nothing was seeded.
- **R4 (PASS):** semantic comparison at the declared cut (see above).
- **R5 (PASS):** completing the pure callback conserves an ordinary outcome
  (`success`, `out:echo haa0207-admitted-a`), which is NOT admission evidence, external
  effect, or retry authority. Normal cleanup performed.

## First unestablished edge
No occurrence-correlated, persisted **admission decision** at or before the effect boundary.
The runtime's admission facts (`toolExecutionInvoked`, `admissionRevalidation`,
`executionDisposition`, `executionInvoked`) are per-call in-memory values; the persisted
transcript carries only the intent (`tool-call`) and, after execution, the result
(`tool-result`). `DURABLE_ADMISSION = NOT_ESTABLISHED`.

## Precise temporal / authority limitations
- Ordinary `writeFileSync` write: no `fsync`, no atomic rename. `RESTART_OR_CRASH_DURABILITY
  = NOT_QUALIFIED`. No crash/restart injection was performed.
- The declared cut is a test-owned deterministic hold, not a production persistence barrier.
- Admission authority for this route is the resolved approval from the real webview ingress;
  the authority-evaluation record (`kind:"ask"`, `approved:false`) is a request for approval,
  not the decision.
- `EXTERNAL_EFFECT_STATUS = NOT_ESTABLISHED`; `RETRY_AUTHORITY =
  NOT_ESTABLISHED_OR_OUT_OF_SCOPE`; `RECOVERY_IMPLEMENTATION = NONE`;
  `FORMAL_VERIFICATION_EXECUTION = NOT_EXECUTED`; `LIVE_QUALIFICATION = NOT_EXECUTED`;
  `PUSH = NOT_PERFORMED`.

## Five-point conclusion
1. **Actual admission observations and inert scope.** Real production decisions were
   observed for both histories through the real approval authority and ingress; the
   executor side was a pure in-memory callback and the model a scripted transport — no
   external effect, no provider, no real session.
2. **Comparison and observation boundary.** The comparison cut is post-decision,
   pre-outcome, deterministically held. At that cut the admitted-and-invoked and the
   denied-not-invoked occurrences are indistinguishable in the actual persisted transcript.
3. **Strongest justified claim and limitations.** The reader has no occurrence-correlated
   persisted admission decision fact; distinguishability appears only as outcome records.
   The claim is bounded to this route, this cut and this ordinary-write storage class.
4. **Gates / custody.** Entry custody clean; predecessor manifests verified (67 OK);
   witness 4/4 pass at the committed subject; incumbent regressions pass (20/20 VSCode,
   29/29 core); SDK-AFV qualified (`FRESH_AFTER_REBUILD`, post-run digest identical);
   repository-hygiene PASS; extension-typecheck PASS; production delta NONE.
5. **Single recommended next decision (NOT authorized here).** A separately authorized,
   narrowly bounded successor to evaluate ONE **admission-evidence persistence contract**
   (an occurrence-correlated admission decision fact persisted at or before the effect
   boundary, with its own writer boundary, ordering and freshness), or to establish formally
   that no such fact is required for the intended recovery semantics. No production change,
   no new execution authority, no replay/recovery implementation is proposed or implied by
   this ACT.

