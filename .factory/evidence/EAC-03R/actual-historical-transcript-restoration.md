# ACT-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-03R — Actual Historical Completion Incident Transcript

**Short ID:** EAC-03R
**Epic:** EPIC-CLINEMM-EXECUTION-AUTHORITY-CONVERGENCE-01
**Predecessor:** EAC-03 (`5336b3213`, `CAPTURE_INSUFFICIENT`)
**Terminal disposition:** `ACTUAL_HISTORICAL_TRANSCRIPT_RED_ESTABLISHED`
**Production semantic delta:** ZERO (no production source touched; no live model request; no VS Code launch; no extension install)

---

## 0. Redaction statement

This document commits **no conversation content**. Every value below is an identity,
a byte count, a SHA-256 digest, a tool-use id, a message index, a structural count,
or a runtime-control metadata field value. The raw transcript is preserved locally
and is **not** committed. Message *text*, *thinking* and *tool_result* bodies are
never reproduced here.

---

## 1. Storage identity — the incident did NOT live in the assumed profile

The probe's assumed root (`~/.vscodium-clinemm/cline-data`) contains **no** session
`1797229987108_h429k`. Exhaustive negative evidence there:

| Check on `~/.vscodium-clinemm/cline-data` | Result |
| --- | --- |
| `sessions/` entry matching `*h429k*` (case-insensitive) | none |
| `sessions/` entry matching `1797229987` | none |
| `grep -rl '1797229987108'` over all session JSON | only the three probe sessions that *quote* the objective (EAC-02A, EAC-03, EAC-03R) |
| `db/sessions.db` (983 rows), `session_id LIKE '1797229987%' OR '%h429k%'` | 0 rows |
| `db/sessions.db`, `prompt LIKE '%manual-incident-mxmwrwrr%'` / `'%run_lnBFZWdF%'` | 0 rows |
| neighbouring session timestamps (for contrast) | `1797229886778_w6uaf`, then `1797231183789_lt07b` — the gap at `1797229987108` is exactly where the incident sits |

The incident ran under a **different profile and a different checkout**:

| Field | Value |
| --- | --- |
| Profile / storage root | `~/.vscodium-clinemm4/cline-data` |
| Task / session id | `1797229987108_h429k` |
| `cwd` = `workspace_root` | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| `source` / `pid` | `vscode` / `63775` |
| `origin.version` (installed artifact) | `4.1.26-b983f271a` — i.e. installed source `b983f271a877c9227a69e93b93f74eba912bbb6a` = the stated installed source |
| provider / model | `openai-compatible` / `deepseek-v4.1-flash` |
| `started_at` / `ended_at` | `2026-12-14T06:33:07.272Z` / `2026-12-14T06:45:54.027Z` |
| `status` / `exit_code` | **`cancelled`** / `0` |
| `checkpoint.latest.ref` | `4a349f02b47758d9d37ced143ff666e461571442` (present in this repository's history) |
| indexed in that root's `db/sessions.db` | yes (row present; `messages_path` set, `transcript_path` empty) |
| named incident | `manual-incident-mxmwrwrr-1-mrav04` (epoch 2, run `run_lnBFZWdF`) |

**Provenance consequence:** DEV-01 executed against `clinemm-fourth`, not `clinemm`.
This probe reads that profile's durable store read-only.

---

## 2. Persisted transcript and session metadata — bytes and digests

| Artifact | Bytes | SHA-256 |
| --- | --- | --- |
| `sessions/1797229987108_h429k/1797229987108_h429k.messages.json` | `697469` | `215e46b1caf48c82c2f89b591cbc7000fd94ad2854690834053ef33c4f063c5d` |
| `sessions/1797229987108_h429k/1797229987108_h429k.json` | `2203` | `e0854a8c2684dd58cd7b632dd40876a35a979c1f082e2f0c98917edc35cf8849` |
| `sessions/1797229987108_h429k.work-ledger.json` | `76191` | `85999fbbd97e91437e5e147044bdedcdb5a579262847d0a40be45b32a3e35c3e` |

Transcript envelope: `version 1`, `agent "lead"`, `sessionId 1797229987108_h429k`,
`origin {source "vscode", mode "user", version "4.1.26-b983f271a"}`, own
`updated_at 2026-12-14T06:40:32.613Z` (earlier than the session `ended_at`).

Transcript structure: **219 messages** (125 `user` / 94 `assistant`);
content blocks: `thinking 94`, `tool_use 115`, `tool_result 115`, `text 53`.
Every `tool_use` has a paired `tool_result` (115/115), matched by `tool_use_id`.

Tool inventory: `run_commands 46`, `task_work_ledger 24`, `editor 19`,
`read_files 9`, `submit_and_exit 7`, `command_status 7`, `cancel_command 2`, `skills 1`.

Work ledger at rest: `revision 107`, all five items `attested`
(`root`, `dev01-w0-reconcile`, `dev01-w1-w4-chain`, `dev01-w5-witness`,
`dev01-w6-w7-classify-deliver`), `terminal: null`, `terminalReason: null`,
`completionPolicy: semantic_attestation_authorized`.

---

## 3. Completion tool-use inventory and intervening runtime-control metadata

### 3.1 Completion attempts (ordered)

| # | msgIdx | tool | operation | tool_use id | paired result | result payload |
| --- | --- | --- | --- | --- | --- | --- |
| 36 | 62 | `task_work_ledger` | `attest_completion` | `chatcmpl-tool-aa7d4edaf90a573f` | present | `ok:true`, `committed`, rev 33, outstanding 5→4 |
| 61 | 107 | `task_work_ledger` | `attest_completion` | `chatcmpl-tool-b09cc0fc0f13af1b` | present | `ok:true`, `committed`, rev 59, outstanding 4→3 |
| 82 | 144 | `task_work_ledger` | `attest_completion` | `chatcmpl-tool-9c69381558f2017d` | present | `ok:true`, `committed`, rev 80, outstanding 3→2 |
| 97 | 173 | `task_work_ledger` | `attest_completion` | `chatcmpl-tool-97d5450c83a9d44a` | present | `ok:true`, `committed`, rev 99, outstanding 2→1 |
| 100 | 179 | `task_work_ledger` | `attest_completion` | `chatcmpl-tool-8ec3df163687a2f8` | present | `ok:true`, `committed`, rev 105, outstanding 1→**0** |
| 102 | 183 | `submit_and_exit` | — | `chatcmpl-tool-bac346dfd5948df2` | present | `submitted (verified=true)` |
| 104 | 188 | `submit_and_exit` | — | `chatcmpl-tool-907050fa419d0082` | present | `submitted (verified=true)` |
| — | **193** | *(runtime control)* | — | — | — | `execution_stagnation_recovery`, attempt 1 |
| 106 | 194 | `submit_and_exit` | — | `chatcmpl-tool-a0597850ee852503` | present | `submitted (verified=true)` |
| 109 | 201 | `submit_and_exit` | — | `chatcmpl-tool-bbe4bf8eb10adc40` | present | `submitted (verified=true)` |
| — | **206** | *(runtime control)* | — | — | — | `execution_stagnation_recovery`, attempt 2 |
| 112 | 209 | `submit_and_exit` | — | `chatcmpl-tool-9e073fad82ca51dd` | present | `submitted (verified=true)` |
| 114 | 214 | `submit_and_exit` | — | `chatcmpl-tool-b5c13104b41df0c8` | present | `submitted (verified=true)` |
| 115 | 217 | `submit_and_exit` | — | `chatcmpl-tool-932caec621fd080f` | present | `submitted (verified=true)` |

Seven terminal-completion attempts. Five ledger attestations settled the obligation
tree to `outstandingCount 0` (revision 105) — **after which the model re-submitted
the terminal completion four more times.**

### 3.2 Intervening runtime-control metadata (exactly two messages)

| msgIdx | role | `displayRole` | `runtimeAuthority` | `kind` | recovery ref | `userRunSpan` |
| --- | --- | --- | --- | --- | --- | --- |
| 193 | `user` | `system` | `execution_stagnation_recovery` | *(absent)* | `recovery_attempt_run_lnBFZWdF_1` | `0` |
| 206 | `user` | `system` | `execution_stagnation_recovery` | *(absent)* | `recovery_attempt_run_lnBFZWdF_2` | `0` |

Both carry the incident's run identity (`run_lnBFZWdF`). No other message in the
transcript carries any `runtimeAuthority`, `kind` or `displayRole` metadata.


---

## 4. The actual production restoration path applied to the unmodified captured input

Path (as mapped by EAC-03 §3.1, unchanged):

```
durable messages.json
  → sdk-task-history.getClineMessages  (sdk-task-history.ts:614)
  → sanitizeSdkUserMessagesForDisplay
  → sdkMessagesToClineMessages         (message-translator.ts:3218)
      held-submission input: isCompletionToolHeld (message-translator.ts:3326)
      consumed marker: metadata {runtimeAuthority:"host_runtime_control",
                                 kind:"completion_continuation_control"}  (message-translator.ts:3268)
  → ClineMessage[] with say:"completion_result" + isAuthoritativelyCompletedResult
```

Applied with the **real** production function, imported from source, to the
**unmodified** captured file. `finalTurnCompleted` is `false` because the session
record's `status` is `cancelled` (`getClineMessages` derives it as
`sdkRecord.status === "completed"`). Reproducer (read-only; takes the transcript
path as input, mutates nothing on disk):

```ts
import { sdkMessagesToClineMessages } from "<repo>/apps/vscode/src/sdk/message-translator.ts";
const d = JSON.parse(await Bun.file(process.argv[2]).text());
const out = sdkMessagesToClineMessages(d.messages, undefined, { finalTurnCompleted: false });
const succ = out.filter((m) => m.say === "completion_result" && m.isAuthoritativelyCompletedResult === true);
// observed: restored_messages=361, completion_result_rows=7, authoritative_success_rows=7
```

### 4.1 Result on the real bytes

| Measurement | Value |
| --- | --- |
| restored `ClineMessage` count | **361** |
| restored `say:"completion_result"` rows | **7** |
| of those, `isAuthoritativelyCompletedResult: true` | **7 (all)** |
| restored `ts` of the seven success cards | `304, 312, 320, 333, 347, 355, 360` |

**All seven completion attempts of a single turn are restored as authoritative
successes**, including the attempts the runtime explicitly negated with
`execution_stagnation_recovery`.

### 4.2 Independent influence of the control-kind decision (in-memory discriminator)

Holding everything else fixed, the *only* change is labelling the two real
runtime-control messages with the marker kind the classifier actually consumes
(`runtimeAuthority:"host_runtime_control"`, `kind:"completion_continuation_control"`):

| Input | authoritative success rows |
| --- | --- |
| unmodified captured transcript | **7** |
| same transcript, recognised marker kind injected (in memory only) | **5** |

The classifier therefore *does* react to the recognised marker (7→5: the two
attempts immediately preceding each control are correctly held) — and the real
historical control kind `execution_stagnation_recovery` is **not** in the consumed
vocabulary, so both negated attempts stay published as authoritative.


---

## 5. Comparison with the authoritative completion evidence

| Authoritative signal | Value in this incident | Restored classification |
| --- | --- | --- |
| Session record `status` | `cancelled` | 7 authoritative success cards |
| Runtime negations (`execution_stagnation_recovery`) | 2 | 2 of them still authoritative |
| Terminal-completion effects in one turn | at most 1 | 7 |
| Named incident | `manual-incident-mxmwrwrr-1-mrav04` (epoch 2, `run_lnBFZWdF`) | no incident-derived suppression |
| Ledger at rest | `revision 107`, all items `attested`, `terminal: null` | no terminal verdict consumed |

Two independent defects are visible on **actual historical production provenance**:

1. **Control-kind blind spot.** The real runtime control vocabulary in this incident
   is `runtimeAuthority: "execution_stagnation_recovery"`; restoration consumes only
   `host_runtime_control` + `completion_continuation_control`. Negated attempts are
   published as authoritative successes (7 instead of 5).
2. **Multi-attempt publication (EAC-02A R03 shape, now on real bytes).** Seven
   attempts on one turn yield seven success cards — and five remain even after the
   recognised marker is honoured: one turn, one effect, N successes.

This is the RED that EAC-03 could not establish. EAC-03 chose `CAPTURE_INSUFFICIENT`
because the reproducing shape was only a witness construct; the shape is now a
**real durable production transcript** written by installed source `b983f271a`.

---

## 6. Historical production provenance vs current producer reachability

| Question | Answer | Basis |
| --- | --- | --- |
| Is the transcript real durable production output? | **YES** | `origin.version 4.1.26-b983f271a` = installed source `b983f271a…`; indexed in that root's `db/sessions.db`; real checkpoint ref `4a349f02b…`; real run/incident refs embedded in message metadata; session record `cancelled` |
| Was the observation read-only? | **YES** | profile store read via `mode=ro` / plain reads; the discriminator mutated only in-memory objects; the captured file's digest is unchanged |
| Does *current* source still emit this control metadata kind? | **NOT ESTABLISHED** | current source recognises the `execution_stagnation_recovery_*` **cause vocabulary** (`incident-evidence-mbt-facts.ts`, `execution-stagnation-settlement.ts`, `ExtensionMessage.ts`), but no emission of `runtimeAuthority:"execution_stagnation_recovery"` on a *user message* was located; confirming the emitter needs a live host run, which this probe is forbidden to perform |
| Is the *classifier* still the same in current source? | **YES** | `message-translator.ts:3268` gates on `host_runtime_control` + `completion_continuation_control` only |
| Is the incident replayable from the committed repository? | **NO** | the transcript is private local state and is deliberately not committed |

**Distinction stated honestly:** historical production provenance is **ESTABLISHED**;
current producer reachability of the same control-metadata shape is **NOT
established** by this probe and is not claimed.

---

## 7. Terminal disposition

`ACTUAL_HISTORICAL_TRANSCRIPT_RED_ESTABLISHED`

- The original durable session history for DEV-01 was **located**, not reconstructed:
  `1797229987108_h429k`, incident `manual-incident-mxmwrwrr-1-mrav04`, epoch 2, run
  `run_lnBFZWdF`, storage root `~/.vscodium-clinemm4/cline-data`.
- The actual production restoration path, applied to the unmodified captured input,
  restores **7 authoritative success cards** for a `cancelled` session with two
  runtime-negated attempts.
- A single-variable discriminator (7 → 5) shows the classification depends on a
  control-kind vocabulary the real incident does not use.

Dispositions considered and rejected:

- `ACTUAL_HISTORICAL_TRANSCRIPT_RED_NOT_REPRODUCED` — the RED reproduces on the real bytes.
- `INCIDENT_HISTORY_UNAVAILABLE` — the history was located, measured and hashed.
- `CAPTURE_INSUFFICIENT` — superseded; the boundary input is now actual production output.

---

## 8. Production changes and limitations

- **No production source modified.** No VSIX build/install, no VS Code launch, no live
  model request, no extension activation.
- Not executed: full project typecheck and the wider suites — no production source
  changed, so no ACT-owned diagnostic was introduced.
- The `clinemm-fourth` checkout was **not** inspected; this probe read only its
  `cline-data` session store.
- `db/sessions.db` was read with `PRAGMA query_only=ON` in `mode=ro`.
- The multi-attempt cardinality and the control-kind blind spot are reported as
  **observed production-restoration behaviour**, not as a diagnosed root cause of the
  underlying runtime stagnation.
- Repair is **not** authorized by this probe (production semantic delta ZERO).

