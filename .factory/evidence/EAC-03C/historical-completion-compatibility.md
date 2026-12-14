# ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C — Historical Completion Classification Compatibility

**Short ID:** EAC-03C
**Epic:** EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01
**Predecessors:** EAC-02A, EAC-03, EAC-03R
**Type:** Bounded production repair and source qualification

```text
ACT_ID=ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C
ENTRY_HEAD=565340549974d4812616594f2119b2678d48387c
SUBJECT_HEAD=363e2dff6
FINAL_HEAD=see §9 (this evidence document's own commit)
```

---

## 0. Redaction statement

This document commits **no conversation content**. Every value is an identity, a
byte count, a SHA-256 digest, a tool-use id, a message index, a structural count,
a metadata field value, or a source line reference. The raw transcript is
preserved locally outside the repository and is **not** committed. Message text,
thinking and tool-result bodies are never reproduced, with the single exception
of the two **runtime-generated** control strings whose exact bytes are the
production contract under test (both are producer-owned literals, not user or
model content; the one embedded job id is redacted in the fixture).

---

## 1. W0 — Evidence reconciliation

| Check | Result |
| --- | --- |
| Repository / branch | `clinemm`, `main` |
| `ENTRY_HEAD` | `565340549974d4812616594f2119b2678d48387c` |
| Tracked worktree at entry | **clean** (`git status --short` empty) |
| Protected stashes | **2, preserved untouched** — `stash@{0}` `daf01-wip`, `stash@{1}` `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02` |
| EAC-03R named delivery `4b0d35f31908190eeab32b894835ca4f324f0927` | exists as a commit object but is **NOT an ancestor** of `ENTRY_HEAD` (`git merge-base --is-ancestor` exit 1) |
| EAC-03R content present? | **YES** via its rebased twin `ab7ea8204ca6b3a46e136f07fbd6a22aa6a884ff` (an ancestor). The evidence file is **byte-identical** between the two: sha256 `01a3362bef350c7e4c41b1156f9713481e0a0f599a3e5690392243b8d960cf9d` for `.factory/evidence/EAC-03R/actual-historical-transcript-restoration.md`. Reported as a rebased-identity note, not a defect. |
| Intervening EAC-03A change | `565340549` *"fix(task-header): conserve a committed completed phase against an unbound shadow (EAC-03A)"* — i.e. `ENTRY_HEAD` **is** the EAC-03A delivery |

### Original incident input — re-verified before replay

| Property | Value |
| --- | --- |
| Path | `~/.vscodium-clinemm4/cline-data/sessions/1797229987108_h429k/1797229987108_h429k.messages.json` |
| Bytes | **697469** (matches the ACT header) |
| SHA-256 | **215e46b1caf48c82c2f89b591cbc7000fd94ad2854690834053ef33c4f063c5d** (matches the ACT header) |
| Handling | copied read-only to a local scratch directory outside the repository for replay; **not** modified, **not** copied into a tracked path, **not** uploaded, **not** committed |
| Originating checkout | `clinemm-fourth` **not** modified and **not** switched |

---

## 2. W1 — The actual reader boundary, closed once

The exact production composition used by `SdkTaskHistory.getClineMessages`
(`apps/vscode/src/sdk/sdk-task-history.ts:626-644`) was executed over the
**unmodified** captured input:

```text
persisted messages.json
  → sanitizeSdkUserMessagesForDisplay          (sdk-task-history.ts:176)
  → sdkMessagesToClineMessages                 (message-translator.ts)
      held vocabulary scan                     (runtimeControlIndices)
      attempt correlation                      (isCompletionToolHeld)
      emit + marker                            (finalizePersistedToolUse)
  → ClineMessage[] with say:"completion_result" + isAuthoritativelyCompletedResult
```

`finalTurnCompleted` is `false` because the session record's `status` is
`cancelled` (the production derivation is `sdkRecord.status === "completed"`).

| Measurement | Direct translator | **Full restoration (production composition)** |
| --- | --- | --- |
| restored `ClineMessage` rows | 361 | **361** |
| `say:"completion_result"` rows | 7 | **7** |
| `isAuthoritativelyCompletedResult === true` | 7 | **7** |
| authoritative `ts` | 304,312,320,333,347,355,360 | **identical** |

**Findings.** (a) The current reader **supports** this transcript format — no
parse/normalisation failure. (b) Normalisation does **not** remove or transform
the runtime-control metadata: the recovery metadata survives intact, and the
reader's vocabulary scan matched **zero** control messages because the historical
control authority is not in the consumed vocabulary. (c) The **full reader
produces the same seven** authoritative rows as the direct translator — there is
no normalisation layer between them that changes the cardinality. (d) The
operator-observed **three** cards are **not** explained by further filtering on
this path: the real webview `filterVisibleMessages` drops only text-empty
`completion_result` asks and all seven carry non-empty summaries, so the
three-card count is a **live-only presentation artifact** and is reported as
independent (`HEADER_PRESENTATION=INDEPENDENT`). No React rendering is claimed
anywhere in this document.


---

## 3. W2 — Historical control semantics (from source at `b983f271a` and the transcript)

Three vocabularies exist. Only one of them is a held-completion marker.

### 3.1 `execution_stagnation_recovery` — a RUN-CONTINUATION instruction, **not** a completion negation

| Property | Established value |
| --- | --- |
| Producer | `sdk/packages/agents/src/agent-runtime.ts:5233-5237` — `addUserReminderMessage(decision.message, { displayRole:"system", runtimeAuthority:"execution_stagnation_recovery", executionStagnationRecoveryAttemptRef })` inside `evaluateExecutionStagnation()` |
| Same line at installed source `b983f271a`? | **YES** — `git show b983f271a:sdk/packages/agents/src/agent-runtime.ts` line **5235** |
| Trigger | the round fold observed N consecutive unproductive rounds; the runtime injects a corrective instruction and **returns WITHOUT interrupting the run** (`agent-runtime.ts:4700-4706`) |
| Identity scope | **run / episode**, not one completion attempt: the ref is `recovery_attempt_run_lnBFZWdF_1`, `…_2` — a *recovery* attempt counter, not a completion-tool-use identity |
| Lifetime / ordering | injected at the tool-result continuation boundary, after the round's evidence is complete; it is retained in the canonical transcript |
| Can it follow a legitimate committed completion? | **NO** — `submit_and_exit` declares `lifecycle.completesRun: true` (`sdk/packages/core/src/extensions/tools/definitions.ts:1430`), so a **committed** completion ends the run; a recovery instruction afterwards therefore proves the run did **not** end |
| Applies to one attempt, episode, or run? | the **run's** productivity accounting; it does not name a completion attempt |
| Equivalent to the incumbent held-completion marker? | **NO** |

**Therefore** its only sound inference is *indirect*: a recovery control after a
submission proves the run continued, hence the nearest prior submission did not
commit. It is **redundant corroboration, not a direct marker**, and it must not
be promoted into the held vocabulary.

### 3.2 `completion_continuation_control` — the incumbent, metadata-branded held marker

`sdk/packages/core/src/runtime/host/local-runtime-host.ts:3804-3810` stamps
`{ runtimeAuthority:"host_runtime_control", kind: runtimeControlKind, userRunSpan: 0 }`
on a runtime-control envelope; the only `RuntimeControlKind`
(`sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts:37`) is
`"completion_continuation_control"`. This is the vocabulary the reader already
consumes — **unchanged by this ACT**.

### 3.3 `[TASK WORK LEDGER] Completion is HELD` — the **DECISIVE**, direct refusal marker

| Property | Established value |
| --- | --- |
| Producer | `apps/vscode/src/sdk/task-work-ledger/session-host.ts:2355` / `:2362` (the `truncateHold(...)` call sites) — the task-work-ledger **completion barrier** |
| Meaning | the submission was **refused**: the ledger/terminal obligations are not settled, so completion is *held* and the model must observe before claiming completion |
| Form in this transcript | `role:"user"`, **metadata only `{ userRunSpan: 0 }`** (no `displayRole`, no `runtimeAuthority`, no `kind`), text opens with the barrier's stable prefix |
| Occurrences | **6** — msgIdx **185, 190, 196, 203, 211, 216**; all six share **one** identical text value |
| Position | each sits **immediately after** the `tool_result` of exactly one submission |

### 3.4 The historical ordering (the load-bearing structure)

| Source order | Content |
| --- | --- |
| 183 / 184 | attempt **#1** `chatcmpl-tool-bac346dfd5948df2` + result |
| **185** | TWL **HELD** |
| 188 / 189 | attempt **#2** `chatcmpl-tool-907050fa419d0082` + result |
| **190** | TWL **HELD** |
| **193** | `execution_stagnation_recovery`, `kind` **ABSENT**, `recovery_attempt_run_lnBFZWdF_1` |
| 194 / 195 | attempt **#3** `chatcmpl-tool-a0597850ee852503` + result |
| **196** | TWL **HELD** |
| 201 / 202 | attempt **#4** `chatcmpl-tool-bbe4bf8eb10adc40` + result |
| **203** | TWL **HELD** |
| **206** | `execution_stagnation_recovery`, `kind` **ABSENT**, `recovery_attempt_run_lnBFZWdF_2` |
| 209 / 210 | attempt **#5** `chatcmpl-tool-9e073fad82ca51dd` + result |
| **211** | TWL **HELD** |
| 214 / 215 | attempt **#6** `chatcmpl-tool-b5c13104b41df0c8` + result |
| **216** | TWL **HELD** |
| 217 / 218 | attempt **#7** `chatcmpl-tool-932caec621fd080f` + result — **transcript ends**, no hold |

The 7→5 perturbation reported by EAC-03R is explained and **superseded**: both
recovery controls fall inside the interiors of already-held attempts under the
incumbent nearest-eligible-prior-completion rule (193 → attempt #2, 206 →
attempt #4), so they carry **zero** additional classification power. Semantic

---

## 4. W3 — The exact RED contract

### C1 — Historical control vocabulary: **ESTABLISHED / REPRODUCED**

| # | Historical tool-use identity | Available authoritative outcome evidence | Current restored class | Expected restored class |
| --- | --- | --- | --- | --- |
| 1 | `chatcmpl-tool-bac346dfd5948df2` | TWL **HELD** at 185 | AUTHORITATIVE | **NON-AUTHORITATIVE** (held) |
| 2 | `chatcmpl-tool-907050fa419d0082` | TWL **HELD** at 190 **and** `…_1` recovery at 193 | AUTHORITATIVE | **NON-AUTHORITATIVE** (held) |
| 3 | `chatcmpl-tool-a0597850ee852503` | TWL **HELD** at 196 | AUTHORITATIVE | **NON-AUTHORITATIVE** (held) |
| 4 | `chatcmpl-tool-bbe4bf8eb10adc40` | TWL **HELD** at 203 **and** `…_2` recovery at 206 | AUTHORITATIVE | **NON-AUTHORITATIVE** (held) |
| 5 | `chatcmpl-tool-9e073fad82ca51dd` | TWL **HELD** at 211 | AUTHORITATIVE | **NON-AUTHORITATIVE** (held) |
| 6 | `chatcmpl-tool-b5c13104b41df0c8` | TWL **HELD** at 216 | AUTHORITATIVE | **NON-AUTHORITATIVE** (held) |
| 7 | `chatcmpl-tool-932caec621fd080f` | **no hold, no negating control**; transcript ends at its result | AUTHORITATIVE | **AUTHORITATIVE** — conserved under the incumbent presentation contract (a completion with no held/negating continuation is a committed submission) |

**Exact incorrect production boundary:**
`message-translator.ts#sdkMessagesToClineMessages` → the `runtimeControlIndices`
pre-scan (vocabulary gate) → `isCompletionToolHeld` (CORR01 interval rule) →
`finalizePersistedToolUse(..., isAuthoritativeCompletion)` → the emitted
`isAuthoritativelyCompletedResult` marker.

### C2 — Completion outcome reconstruction: **NOT INDEPENDENT of C1**

Once the TWL held vocabulary is consumed, every attempt except #7 has positive
contrary evidence and #7 has none. No residual attempt is restored as a success
without evidence, so there is no separate C2 repair. The `submitted
(verified=true)` tool_result alone is **not** treated as authoritative outcome
evidence: the barrier's own refusal is what qualifies it.

### C3 — Missing durable final commitment: **CAPTURE LIMITATION, not a reader defect**

| Fact | Value |
| --- | --- |
| Last transcript message | attempt #7's `tool_result` |
| Transcript `updated_at` | `2026-12-14T06:40:32.613Z` |
| Session record `ended_at` | `2026-12-14T06:45:54.027Z` |
| Session record `status` | `cancelled` |
| Flight recorder | contains **one** host completion phase transition, which does **not** identify *which* persisted tool-use row committed |

Therefore the durable final commitment is **not representable** in the recovered
transcript, no row may be **promoted** from it, and attempt #7's classification
rests on the incumbent contract rather than on a recovered commitment.
`FINAL_COMMIT_DURABILITY=NOT_REPRESENTABLE`.

**Rejected interpretations (deliberately not applied):** the cancelled session
status is **not** evidence that every attempt failed; the single host phase
transition is **not** evidence of which row to promote; and no blanket
last-attempt-wins policy is authorised.

---

## 5. W4 — The minimal reader repair

One seam, three parts, preference order (1) *correct interpretation of existing
authoritative historical metadata* + (2) *reuse of existing attempt identity
binding*:

1. `TASK_WORK_LEDGER_HELD_COMPLETION_PREFIX = "[TASK WORK LEDGER] Completion is HELD"`
   — the producer's own stable identity (`task-work-ledger/session-host.ts`).
2. `isPersistedHeldCompletionContinuation(message)` — a user-role message that is
   **not** a `tool_result` carrier and whose whitespace-normalised text opens
   with that prefix.
3. The predicate pushes its source index into the **same** `runtimeControlIndices`
   list, so the incumbent CORR01 interval rule `(trIdx, nextCompletionToolUseIdx)`
   binds one hold to exactly one attempt — **no new identity machinery**.

Deliberately narrow: the sibling `[TASK WORK LEDGER] Completion cannot be
authorized` form, `execution_stagnation_recovery`, `bounded_objective_selection`
and `max_tokens_recovery` are **not** negations.

### Conservation ledger

| Property | Status |
| --- | --- |
| Existing completion authority (metadata-branded branch) | **unchanged** |
| Legitimate historical successful completions | **conserved** (W5.5) |
| Multiple legitimate completed episodes | **conserved** (W5.8) |
| Existing runtime-control marker behaviour | **conserved** (W5.6, TRCR01 8/8) |
| Historical transcript contents on disk | **unmodified** — reader-side only |
| Message ordering / identity semantics | **unchanged** — only the marker bit differs |
| Task/session/run/epoch ownership | **unchanged** |
| New durable `completionAttemptOutcomes` contract | **NONE** |
| New persistence protocol / fake runtime-control / live eligibility change | **NONE** |
| Unconditional suppression of all-but-final, or of cancelled sessions | **NONE** |
| Elm kernel / kernel extension | **NONE** |
| Producer source changed | **NO** |


---

## 6. W5 — Executable qualification

### 6.1 The reduced fixture

`apps/vscode/src/sdk/__tests__/fixtures/eac03c.dev01-historical.fx.ts`, derived
from the hashed original (697469 bytes /
`215e46b1caf48c82c2f89b591cbc7000fd94ad2854690834053ef33c4f063c5d`). It
preserves only the seven real historical `submit_and_exit` tool-use ids, their
`tool_use`→`tool_result` pairings, the exact metadata of the two
`execution_stagnation_recovery` controls (`kind` ABSENT, run-scoped refs), the
six held-continuation messages with `{userRunSpan:0}` and the producer's exact
text (job id redacted), the historical source **order**, and the session status
`cancelled`. It excludes all conversation text, thinking, command output,
`tool_result` bodies and private paths.

### 6.2 RED before repair, on the reduced fixture

Single-variable ablation of the repair's predicate (source restored afterwards,
restoration verified by SHA-256 `fe987d91700598b977ed61b45e41658c738ab11a128144e143c25e38d0b9bd3e`):

| Measurement | Ablated (pre-repair) | Repaired |
| --- | --- | --- |
| authoritative successes on the reduced fixture | **7** | **1** |
| failing assertions (of 15) | **7** | **0** |

The pre-repair failure is exactly the established defect:
`expected [ 'summary-attempt-1', …(6) ] to deeply equal [ 'summary-attempt-7' ]`.

### 6.3 Original incident replay (the real bytes, not a simulation)

| Run | authoritative success rows | restored rows |
| --- | --- | --- |
| **before** | **7** | 361 |
| **after** | **1** (`ts 360` = `chatcmpl-tool-932caec621fd080f`) | 361 |

### 6.4 Required regression cases (15 assertions, all green)

| Case | Witness | Result |
| --- | --- | --- |
| Ordinary historical successful completion | W5.5 | conserved |
| Existing completion-continuation marker | W5.6 | conserved |
| Historically established held-completion semantics | W5.2, W5.4 | correctly interpreted |
| Repeated unauthorized attempts | W5.7 | no false authoritative success |
| Multiple legitimate completion episodes | W5.8 | conserved |
| Identical completion summary text | W5.9 | independent attempt classification |
| Cancelled session with prior legitimate success | W5.10 | legitimate success conserved |
| Unknown / incomplete outcome (incl. no last-attempt-wins) | W5.11, W5.12 | no unsupported authorization |
| Unrelated recovery control (sibling refusal form + near-miss text) | W5.13 | no accidental suppression |
| Stale / unrelated attempt identity | W5.14, W5.15 | cannot affect current classification |
| Fixture fidelity | W5.1 | 7 attempts / 6 holds / 2 recovery controls |

No intentionally failing regression test remains in the default suite.

---

## 7. W6 — Conservation gates

| Gate | Command (in `apps/vscode`) | Result |
| --- | --- | --- |
| EAC-03C regression | `bun run test:vitest src/sdk/__tests__/execution-authority-convergence03c.eac03c.historical-completion-compatibility.test.ts` | **15 / 15 pass** |
| TRCR01 history-classification | `… terminal-report-cardinality-repair01.trcr01.test.ts` | **8 / 8 pass** |
| CPC01 completion-presentation authority | `… completion-presentation-contract01.cpc01.test.ts` | **41 / 41 pass** |
| EAC-02A witness | `… execution-authority-convergence02a.eac02a.completion-publication-cardinality.test.ts` | **7 / 7 pass** |
| EAC-03 witness | `… execution-authority-convergence03.eac03.persistence-roundtrip.test.ts` | **4 / 4 pass** |
| Combined witness run | the five suites above together | **75 / 75 pass, 5 files** |
| Format | `biome format --config-path ./biome.jsonc … --write` on the three changed files | applied, **2 files fixed** |
| Lint | `biome lint --config-path ./biome.jsonc --diagnostic-level=error` on the three changed files | **no findings** |
| Repository hygiene | `bun run verify:repository-hygiene` | **PASS** — 17501 tracked paths, 0 ephemeral root fixtures |
| Canonical TypeScript typecheck | `bun run check-types` | **FAILS, PRE-EXISTING AND UNRELATED** — see 7.1 |

### 7.1 Typecheck — reported honestly, not repaired

`bun run check-types` exits **2** with **166 errors, every one `TS6059`**
(`File '<sdk/packages/core|shared source>' is not under 'rootDir'
'…/apps/vscode'`). This is a repository-wide **tsconfig `rootDir` containment**
condition for cross-package imports, not a type error in the change:

- **none** of the 166 errors names `message-translator.ts`, the new regression
  suite or the new fixture;
- the first reported error is in the **predecessor** file
  `src/sdk/__tests__/execution-authority-convergence03.eac03.persistence-roundtrip.test.ts`
  (untouched by this ACT);
- the change introduces **no new** cross-package import (it reuses the existing
  `textContentBlocksToText` helper and the already-imported `SdkMessage` /
  `MessageWithMetadata` types).

Per the ACT's "do not repair unrelated existing test failures", this was left
untouched and is **not** claimed as passing. The applicable targeted type-safety
evidence for the delta is the 75/75 vitest witness run plus biome lint/format on
the changed files.


---

## 8. Mandatory terminal report

```text
ACT_ID=ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03C
ENTRY_HEAD=565340549974d4812616594f2119b2678d48387c
SUBJECT_HEAD=363e2dff6
FINAL_HEAD=363e2dff6 (source identity; this document is a doc-only commit on top)

DISPOSITION=HISTORICAL_COMPLETION_CLASSIFICATION_PARTIALLY_REMEDIATED

ORIGINAL_TRANSCRIPT_SHA256=215e46b1caf48c82c2f89b591cbc7000fd94ad2854690834053ef33c4f063c5d (697469 bytes)
HISTORICAL_PROVENANCE=ESTABLISHED — real durable production output of installed source b983f271a, re-verified by byte count and digest before replay
SUPPORTED_HISTORY_FORMAT=YES — the current reader loads and restores this transcript without normalisation failure
FULL_RESTORATION_PATH_EXECUTED=YES — sanitizeSdkUserMessagesForDisplay + sdkMessagesToClineMessages, the exact composition of SdkTaskHistory.getClineMessages, with finalTurnCompleted=false

DIRECT_TRANSLATOR_BEFORE=361 restored / 7 completion_result rows / 7 authoritative
FULL_RESTORATION_BEFORE=361 restored / 7 completion_result rows / 7 authoritative
FULL_RESTORATION_AFTER=361 restored / 7 completion_result rows / 1 authoritative

EXPECTED_AUTHORITATIVE_ATTEMPT_IDENTITIES={chatcmpl-tool-932caec621fd080f}
UNRESOLVED_ATTEMPT_IDENTITIES={chatcmpl-tool-932caec621fd080f} — whether it is the DURABLY committed row (its restored class is nevertheless conserved under the incumbent contract)

RECOVERY_CONTROL_SEMANTICS=execution_stagnation_recovery is a RUN-CONTINUATION instruction (agent-runtime.ts:5235, same line at b983f271a), run/episode-scoped, NOT a held-completion marker and NOT equivalent to the incumbent marker; its presence only proves the run continued, so both controls are redundant corroboration (193 -> attempt #2, 206 -> attempt #4, already held)
CONTROL_VOCABULARY_DEFECT=ESTABLISHED — the historical held vocabulary is the task-work-ledger barrier's '[TASK WORK LEDGER] Completion is HELD' continuation (session-host.ts:2355/2362) with metadata only {userRunSpan:0}; the reader consumed only host_runtime_control + completion_continuation_control
COMPLETION_CARDINALITY_DEFECT=the seven authoritative success cards are a CONSEQUENCE of the vocabulary defect and are repaired (7 -> 1); the operator-observed THREE cards are NOT reproduced by the reader and remain a live-only presentation artifact
FINAL_COMMIT_DURABILITY=NOT_REPRESENTABLE — transcript ends at attempt #7's tool_result (updated_at 06:40:32Z) while the session ended_at is 06:45:54Z with status cancelled, and the single recorder phase transition does not identify a persisted row; no row promoted

LEGITIMATE_HISTORICAL_SUCCESS_CONSERVED=YES
MULTIPLE_COMPLETION_EPISODES_CONSERVED=YES
LEGACY_MARKER_COMPATIBILITY=PRESERVED — host_runtime_control + completion_continuation_control behaviour unchanged (TRCR01 8/8, CPC01 41/41)
UNKNOWN_OUTCOME_HANDLING=no promotion; no last-attempt-wins; attempt #7 conserved by the incumbent presentation contract, its durable commitment reported UNRESOLVED

CURRENT_PRODUCER_REACHABILITY=ESTABLISHED AT SOURCE for both vocabularies (agent-runtime.ts:5235 emits execution_stagnation_recovery; task-work-ledger/session-host.ts emits the held text); live emission NOT exercised
CURRENT_PRODUCER_CHANGED=NO
NEW_PERSISTENCE_PROTOCOL=NO
NEW_AUTHORITY_INTRODUCED=NO
ELM_KERNEL_CHANGED=NO

REGRESSION_TESTS=apps/vscode/src/sdk/__tests__/execution-authority-convergence03c.eac03c.historical-completion-compatibility.test.ts — 15 assertions, 15/15 pass; 7 of them fail under single-variable ablation of the repair
ORIGINAL_INCIDENT_REPLAY=EXECUTED before (7 authoritative) and after (1 authoritative) on the unmodified hashed transcript
TYPECHECK=FAILED_PREEXISTING_TS6059_ROOTDIR — 166 errors, all TS6059 rootDir containment, none in a changed file, first one in an untouched predecessor test; not repaired, not claimed as passing
EXACT_FINAL_CONTENT_QUALIFIED=YES — biome format applied (2 files fixed) and biome lint clean on the three changed files before the repair commit

MISSING_LIVE_COMPLETION=INDEPENDENT_OPEN
HEADER_PRESENTATION=INDEPENDENT
BACKGROUND_OBSERVATION_DRAIN=CAPTURE_INSUFFICIENT

LIVE_QUALIFICATION=NOT_EXECUTED

PROTECTED_STASHES_PRESERVED=YES — stash@{0} daf01-wip, stash@{1} WIP on main: b2bf0c6c1
WORKTREE_CLEAN=YES at the repair commit
OUTSTANDING_ACT_OWNED_OBLIGATIONS=NONE
```


---

## 9. Delivery identity and limitations

- **Repair commit:** `363e2dff6` — *"fix(sdk): recognise the historical
  held-completion continuation on restore (EAC-03C)"*, staged with explicit
  pathspecs: `apps/vscode/src/sdk/message-translator.ts`,
  `apps/vscode/src/sdk/__tests__/execution-authority-convergence03c.eac03c.historical-completion-compatibility.test.ts`,
  `apps/vscode/src/sdk/__tests__/fixtures/eac03c.dev01-historical.fx.ts`.
- **This document** is a doc-only commit on top of that source identity.
- **Not executed / not claimed:** live host run, VSIX packaging, extension
  install, GUI dogfood, appverif, any React rendering. Producer reachability is
  stated at source level only.
- **Not repaired (out of scope by direction):** the canonical typecheck's
  pre-existing `TS6059` `rootDir` condition; EAC-03A header presentation; the
  missing legitimate live completion; background-terminal observation drain;
  stagnation termination.
- **Honest classification of evidence:** the historical transcript is *actual
  production output*; its restoration cardinalities are *measured* on those real
  bytes; the pre-repair RED is *measured* under a single-variable ablation of the
  repair, not inferred. No live-model behaviour, token-consumption or monetary
  claim is made anywhere.
- **Partial remediation, stated plainly:** the DEV-01 incident is **not** claimed
  as fully resolved. One causally established defect (C1 — the historical held
  vocabulary) is repaired and source-qualified; the final durable host commitment
  remains unrepresentable, so attempt #7's true commit status stays UNRESOLVED.
  The success cardinality dropped from 7 to 1 **because** six submissions were
  explicitly refused by the incumbent completion barrier — not because a
  suppression heuristic was applied.

equivalence was therefore **not** inferred from that perturbation.
