# RIBR-01-C1 — Historical discriminator result

**Alias:** RIBR-01-C1
**Mode:** evidence acquisition only (no production change, no VSIX)
**Reconnaissance checkout:** `69124b101b17a08b837fda6dae4fdf4f2cbe23d7` (the `git rev-parse HEAD` of the checkout this record was originally written in — **NOT** the incident runtime identity; corrected by RORI-01, §8)
**Incident runtime source identity:** `3290aeabb971e0eda5d93641854a910f0cddabd8` (verified from the incident archive's own `build-identity.json` `build.sourceHead`, and `extensionVersion: 4.1.26-3290aeabb`; corrected by RORI-01, §8)
**Incident archive:** `manual-incident-mxlx7d31-2-t49kk2`
**Task / run / epoch:** `1797169693700_j5aq0` / `run_inf83iN0` / epoch 3 (work-ledger revision 176)
**Recovery attempts:** iteration 5 (`recovery_attempt_run_inf83iN0_1`) and iteration 10 (`recovery_attempt_run_inf83iN0_2`)

---

## 0. Disposition

```
DISPOSITION = RECOVERY_INSTRUCTION_PROJECTION_LOSS_LOCALIZED
FIRST_DIVERGENT_BOUNDARY = the observer's view of the assembled request
  (AgentRuntime.observeExecutionStagnationInjection -> request.messages)
AUTHORITY_METADATA_ATTRIBUTION = FAILED at the observer
PHYSICAL_INSTRUCTION_ABSENCE = FALSE (excluded by digest evidence)
PREPARATION_DIGEST_INTEGRITY = INTACT (excluded)
DIGEST_DOMAIN_MISMATCH = EXCLUDED BY CONSTRUCTION
EXPORT_LOSS = NOT ESTABLISHED (not required by this disposition)
PRODUCTION_REPAIR = NOT AUTHORIZED BY THIS ACT
```

One sub-mechanism inside that single boundary remains undiscriminated by the
retained evidence (§5). It is reported explicitly rather than assumed.


---

## 1. W0 — Archive integrity and identity binding

| Fact | Observation | Source |
| --- | --- | --- |
| Runtime source identity | `69124b101b17a08b837fda6dae4fdf4f2cbe23d7` | `git rev-parse HEAD` |
| Task/session | `1797169693700_j5aq0` | capture `correlation.sessionId` |
| Run | `run_inf83iN0` | capture filenames + transcript attempt refs |
| Epoch 3 / revision 176 | work ledger `revision: 176` | `sessions/1797169693700_j5aq0.work-ledger.json` |
| Attempt 1 identity | `recovery_attempt_run_inf83iN0_1` | transcript message index 288 metadata |
| Attempt 2 identity | `recovery_attempt_run_inf83iN0_2` | transcript message index 299 metadata |
| Charge / iteration | 5 and 10 (messages appended 14:07:58.851Z / 14:08:19.455Z) | transcript `ts` |
| Preparation identity | runtime-minted per charge (§4) | `agent-runtime.ts:5139` |

The persisted `completion-incidents` store does **not** contain this manual
incident (`index.json` last written 2026-11-25; automatic incidents only), and
`sessions/1797169693700_j5aq0.evidence/` is empty. The raw `decisionHistory`
records of the manual incident are therefore **not retained locally**.

The incident is nevertheless answerable from two independent incumbent records:

1. the canonical runtime transcript
   `sessions/1797169693700_j5aq0/1797169693700_j5aq0.messages.json` (transcript
   materialization authority, 312 messages);
2. the incumbent provider-request capture
   `provider-request-captures/cap_run_inf83iN0_<iter>_<hash>.ai_sdk_prompt.1.provider-request.json`
   for iterations 1–15 (assembled-request authority; `mode:"summary"` retains
   per-message `sha256`/`contentBytes`/`roleCounts` plus
   `instructionProvenance.compositionSha256`).

A new live incident was therefore **not** required.


---

## 2. W3 — Per-attempt discriminator table

Digests are `sha256`. Three independent domains are kept separate and are only
compared inside their own domain.

| Observation | Attempt 1 (iter 5) | Attempt 2 (iter 10) | Source |
| --- | --- | --- | --- |
| `PREPARATION_DIGEST` | `56ebc1c7db1357482af09f32645ce255319c6569b8777086259cdd16c16f6968` | `4a2c788df9be9e655ce6910aa0cdfbbc682df42535874fa58d398d7398ff691d` | preparation is `sha256Hex(decision.message)` (`agent-runtime.ts:5139`); the message body **is** that string (`addUserReminderMessage(decision.message,…)`, one text part) → identical bytes, identical helper |
| `TRANSCRIPT_DIGEST` (message text) | `56ebc1c7…f6968` | `4a2c788d…691d` | transcript index 288 / 299, `content[0].text` |
| `ASSEMBLED_REQUEST_DIGEST` (content-array domain) | `4b03b250d4b36929…` (337 B) | `2940f043d4e0fdbb…` (354 B) | capture iteration **6** index 288; iteration **11** index 299 |
| `MATCHING_MESSAGE_FOUND` | **TRUE** | **TRUE** | the request immediately following each charge carries the byte-identical message |
| `READABLE_TEXT_PRESENT` | **TRUE** (310 chars) | **TRUE** (327 chars) | transcript text |
| `TRANSCRIPT_AUTHORITY_METADATA_PRESENT` | **TRUE** (`runtimeAuthority=execution_stagnation_recovery` + attempt ref) | **TRUE** | transcript `metadata` |
| `ATTEMPT_IDENTITY_MATCH` | **TRUE** (`…_1` = `…_1`) | **TRUE** (`…_2` = `…_2`) | transcript metadata vs charged ref |
| `REQUEST_AUTHORITY_METADATA_PRESENT` | `UNAVAILABLE_FROM_TRACE` | `UNAVAILABLE_FROM_TRACE` | capture summary mode records `index/role/contentParts/contentBytes/sha256` only — never `metadata` |
| `RAW_DECISION_OBSERVED_DIGEST_PRESENT` | `UNAVAILABLE_FROM_TRACE` | `UNAVAILABLE_FROM_TRACE` | raw `decisionHistory` not retained (§1) |
| `EXPORTED_DECISION_OBSERVED_DIGEST_PRESENT` | reported absent; not independently verifiable from retained evidence | same | incident archive not on disk |

Chronology binding each attempt to the request that carried it — the identity
comes from the attempt reference carried on the message, never from chronology
alone:

```
attempt 1 message ts 14:07:58.851Z  ->  capture iter 6  @ 14:07:58.931Z
attempt 2 message ts 14:08:19.455Z  ->  capture iter 11 @ 14:08:19.701Z
```


---

## 3. W1 — Corrected discriminator

An absent observed digest establishes **failed attributable-content
observation**, not physical instruction absence. The candidate set, adjudicated:

| # | Candidate | Verdict |
| --- | --- | --- |
| 1 | No matching recovery message | **EXCLUDED** — the message is present in the assembled request at iterations 6 and 11 (digest-verified) |
| 2 | Matching message without readable text | **EXCLUDED** — 310 / 327 readable chars, digest computed |
| 3 | Content present under missing or incorrect metadata | **NOT EXCLUDED** — the only remaining live-consistent branch at the observer |
| 4 | Content present but changed | **EXCLUDED** — prepared bytes = transcript bytes = assembled-request bytes |
| 5 | Digest canonicalization mismatch | **EXCLUDED BY CONSTRUCTION** — preparation digest and observed digest are the same helper (`sha256Hex`) over the same single text part; they can differ only if a *different* message was carried |
| 6 | Evidence-export loss | **NOT ESTABLISHED** — an export cannot be blamed before the earlier attribution failure |

---

## 4. W2 — Actual source boundaries at the reference subject

```
recovery charge                  agent-runtime.ts:5139-5181  (instructionDigest = sha256Hex(decision.message))
  -> transcript materialization  agent-runtime.ts:5236-5240  (addUserReminderMessage(decision.message, {runtimeAuthority, executionStagnationRecoveryAttemptRef}))
  -> host turn preparation       agent-runtime.ts:12351-12356 (prepareTurn receives request.messages; result.messages REPLACE them at 12552-12554)
  -> beforeModel hooks           agent-runtime.ts:9129-9146   (a hook may REPLACE request.messages)
  -> OBSERVER                    agent-runtime.ts:9299 -> 11424-11592
  -> provider projection         toProviderVisibleMessages (budget check 9234; dispatch)
  -> provider-request capture    downstream of the observer
```

The observer's decision (`agent-runtime.ts:11463-11501`):

```ts
carried = request.messages.find(m =>
            m.metadata?.runtimeAuthority === "execution_stagnation_recovery" &&
            m.metadata?.executionStagnationRecoveryAttemptRef === pending.recoveryAttemptRef)
contentIntact = observedDigest !== undefined && observedDigest === pending.instructionDigest
delivered = carried && contentIntact
```

Established from source:

* `contentIntact` cannot fail for this producer when the message is carried:
  the body **is** `decision.message` and the observed digest hashes that single
  text part with the same `sha256Hex`. **Candidate 5 is impossible here.**
* The pending reference and the message stamp are the *same variable*
  (`recoveryAttemptRef`: `5173` vs `5239`), and `state.runId` cannot change
  between minting and stamping. **A pending-vs-message ref mismatch is
  impossible here.**
* A `prepared_transcript_not_delivered` record is written only in the
  `!delivered` branch (`11502-11545`) and clears the pending attempt (`11546`).
  Given the two exclusions above, it therefore implies `carried === false`: at
  the instant the observer inspected `request.messages`, the attempt message was
  **not attributable by its authority/attempt metadata**. That is also why
  `observedInstructionDigest` is absent — it is computed only from
  `carriedMessage` (`11483-11485`).

So the instruction **can** be present as text while the observer fails to
recognize its authority or attempt metadata — and that is demonstrated, not
inferred: the same instruction bytes the observer could not attribute reached
the provider in the very next request.

---

## 5. Exact missing observation (reported, not assumed away)

Two sub-mechanisms inside that one boundary are both live-consistent and are
**not** discriminated by the retained evidence:

* **P-a — projection loss:** host turn preparation or a `beforeModel` hook
  replaced `request.messages` with a projection that preserves `role`/`content`
  but not `metadata` (text arrives, attribution dies). The replacement seam is
  `agent-runtime.ts:9129-9146` / `12552-12554`.
* **P-b — assembly-before-materialization ordering:** the request the observer
  inspected was assembled from a message set that did not yet contain the
  just-appended reminder; the observer recorded the negative and cleared the
  pending attempt (`11546`), after which the carrying request short-circuits
  (`11429-11431`) and is never observed — while the text still reaches the
  provider.

Discriminating them needs exactly one bounded fact that neither retained record
captures: **the observer-boundary attribution bits**.

Smallest acquisition mechanism (no new subsystem, and no new VSIX semantics
needed for the historical question):

* extend the EXISTING `recovery_injection` decision-history record and its
  existing export projection with three bounded, non-content fields computed at
  `agent-runtime.ts:11463-11501`: `attemptMessageCount` (messages carrying
  `runtimeAuthority`), `metadataPresentOnAttempt` (boolean + index of the
  runtime-owned message), `pendingRefMatched` (boolean). No raw text, no digest
  domain change, no public wire field, no state-semantic delta when unset.
* DEFAULT_OFF with explicit operator opt-in (consistent with the existing
  decision-history activation); removal trigger = the moment P-a/P-b is decided.
* activating it requires a rebuilt artifact, which is **operator-only**; that is
  why this ACT stops at the discriminator result.

---

## 6. Non-goals honoured

Stagnation threshold 5, episode allowance 2, run allowance 4, RID terminal
classification, inference budgets, ATWR notification handling, CTC/ACOS
behaviour, provider retry policies and completion authority were **not**
touched. No ATWR reopening. No VSIX built, installed or launched. No production
repair, no mandatory repair obligations, no new diagnostic subsystem.

---

## 7. Evidence index

| # | Evidence | Locator |
| --- | --- | --- |
| E1 | Reference subject = HEAD, clean worktree | `git rev-parse HEAD` → `69124b101b1…` |
| E2 | Attempt messages with authority metadata + text | `sessions/1797169693700_j5aq0/1797169693700_j5aq0.messages.json` indices 288, 299 |
| E3 | Assembled requests carrying identical text | `provider-request-captures/cap_run_inf83iN0_6_*.json`, `cap_run_inf83iN0_11_*.json` (indices 288, 299) |
| E4 | Observer branch semantics | `sdk/packages/agents/src/agent-runtime.ts:11424-11592` |
| E5 | Preparation digest + message stamp | `sdk/packages/agents/src/agent-runtime.ts:5139`, `5236-5240` |
| E6 | Request-shape replacement seams | `sdk/packages/agents/src/agent-runtime.ts:9129-9146`, `12552-12554` |
| E7 | Incumbent negative-arm semantics (content replaced ⇒ observed digest present; omitted ⇒ absent) | `sdk/packages/agents/src/agent-runtime.recovery-instruction-delivery.rid01.test.ts:1033-1070`, `1210-1240` |
| E8 | Manual incident absent from the persisted store | `~/Library/Application Support/VSCodium/User/globalStorage/s1onique.clinemm/completion-incidents/index.json` |


The divergence therefore lies **downstream of preparation and transcript
materialization and upstream of the provider request** — inside the
request-shaping/observation seam, on the observer's side of the boundary.

| 7 | Insufficient retained evidence | **TRUE for two specific bits only** (`REQUEST_AUTHORITY_METADATA_PRESENT`, raw/exported observed digest) |

---

## 8. Runtime identity correction (RORI-01 / W0)

This record was originally written in a checkout whose `git rev-parse HEAD` was
`69124b101b17a08b837fda6dae4fdf4f2cbe23d7`. That value was recorded as the
**reference subject**. That was an identity conflation: the reconnaissance
checkout is **not** the incident runtime identity.

Corrected, from the incident archive's own build provenance
(`build-identity.json`, `provenanceVerification: "VERIFIED"`):

```
build.sourceHead        = 3290aeabb971e0eda5d93641854a910f0cddabd8
build.extensionVersion  = 4.1.26-3290aeabb
runtime.extensionVersion = 4.1.26-3290aeabb
model_config.extensionVersion = 4.1.26-3290aeabb   (evidence-model-behavior-trace.jsonl seq 2)
```

Conservation of this correction (verified, not assumed):

| Fact | Result | Command |
| --- | --- | --- |
| `3290aeab` is an ancestor of `69124b10` | TRUE | `git merge-base --is-ancestor 3290aeab 69124b101` |
| `69124b10` is an ancestor of `422e372` (the RORI-01 reference subject) | TRUE | `git merge-base --is-ancestor 69124b101 422e372` |
| `agent-runtime.ts` differs between the two | **NO — byte-identical** | `git diff --quiet 3290aeab 422e372 -- sdk/packages/agents/src/agent-runtime.ts` |
| `execution-stagnation.ts` differs | **NO — byte-identical** | same form |
| `execution-stagnation-decision-history.ts` differs | **NO — byte-identical** | same form |
| `runtime/model-behavior-trace.ts` differs | **NO — byte-identical** | same form |

**Consequence:** every source-level conclusion in §4 holds unchanged. The three
commits (`3290aeab` historical runtime, `69124b10` reconnaissance, `422e372`
reference subject) are byte-identical over the whole recovery seam, so none of
this record's discriminator findings is retracted. Only the identity label is
corrected.

**Preserved unchanged:** the transcript evidence (§1 `messages.json` indices
288 / 299) and the provider-capture evidence (§2, §7 E3, iterations 6 and 11).
Those remain valid observations of the same incident runtime.

**Residual correction to §5:** the sub-mechanism list was incomplete. RORI-01
adds a third live candidate — see
`.factory/evidence/RORI-01-recovery-observer-request-identity.md` §4 (P-c).
