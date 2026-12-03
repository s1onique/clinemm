# W0 — Repository authority and incident discovery

**ACT:** `ACT-CLINEMM-MINIMAX-ORIGINAL-INCIDENT-01` (`MM-INC-01`)
**ENTRY_HEAD:** `c8923d8dee683e7a7b6b4a110312319384b855b7`
**Predecessors:** `MM-RG-01`, `MM-RG-01A`

## 0.1 Repository authority

| Check | Command | Result |
|---|---|---|
| ENTRY_HEAD | `git rev-parse HEAD` | `c8923d8dee683e7a7b6b4a110312319384b855b7` |
| Working tree | `git status --porcelain=v1` | **clean** |
| Canonical ledger authority | `leamas ledger validate` | **PASSED** |
| Authority mode | `.factory/generated/ledger-board.md` header | `LEDGER_AUTHORITATIVE` — `.leamas/ledger/` is the sole mutable engineering-state authority |

The canonical ACT directory is `.factory/acts/`. The forbidden `factory/acts/`
path is absent, so the path-authority invariant holds.

## 0.2 Predecessor evidence preservation (MM-RG-01, MM-RG-01A)

Both predecessor evidence sets were re-verified byte-for-byte with their own
frozen manifests; **no predecessor artifact was modified**.

| Predecessor set | Manifest check | Result |
|---|---|---|
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01/` | `shasum -a 256 -c SHA256SUMS` | **12/12 `OK`** |
| `.factory/evidence/ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01-AMENDMENT-A/` | `shasum -a 256 -c SHA256SUMS` | **10/10 `OK`** |

Verified artifacts include (MM-RG-01) `comparison.json`, `live-results.jsonl`,
`context-scale-live-results.jsonl`, `exact-head-live-results.jsonl`,
`recon.md`, `subject-identity.md`, `verification.md`, `exit-report.md`; and
(MM-RG-01A) `corrected-comparison.json`, `w1-aggregation-correction.md`,
`measurement-authority.md`, `causal-scope-correction.md`,
`request-accounting.md`, `w4-ledger-records.md`, `w4-verification.md`.

The canonical ledger records for both predecessors
(`.leamas/ledger/evidence/MM-RG-01-*.json`, `MM-RG-01A-*.json`,
`.leamas/ledger/decisions/MM-RG-01*-*.json`) are present and untouched.

## 0.3 Incident discovery — the ORIGINAL task

The reported incident is the **TWL progress-bar implementation** task of
**2026-12-03**. It was located in the primary ClineMM dogfood profile
(`~/.vscodium-clinemm2`), **not** in the debug-harness profile
(`~/.vscodium-clinemm3`, which holds only the MM-RG-01/MM-RG-01A ACT sessions).

### The task

| Field | Value |
|---|---|
| Session ID | `1796287654167_zp9tu` |
| Session epoch (start) | `2026-12-03T08:47:34.324Z` |
| Session epoch (end) | `2026-12-03T09:54:54.102Z` |
| Session status | `completed`, exit code `0` |
| Task title | `# ACT-CLINEMM-TWL-HEADER-PROGRESS-01` — *AMENDMENT A — STRICT ELM ARCHITECTURE CONSERVATION* |
| Agent ID | `agent_29f40e61-e352-4003-a4b9-7ef11c86fa9f` |
| Conversation ID | `conv_1796287654537_gd2t7d0` |
| Run ID | `run_Ka_za2YK` |
| Workspace / cwd | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-third` |
| Provider | `minimax` |
| Model | `MiniMax-M3.1-Flash` |
| Installed extension identity at incident time | `s1onique.clinemm` **4.1.26-2128a66ac** (client `clientVersion 4.1.26-2128a66ac`, `clineCoreVersion 0.2.0`) |
| Checkpoint ref at incident | `31c1b59a614464e8951fe3f48c8f05a29cb791a1` (runCount 1) |

### Reasoning control persisted AT INCIDENT TIME

`~/.vscodium-clinemm2/cline-data/settings/providers.json`
(`updatedAt 2026-12-03T08:46:46.409Z`, 48 s before the session started):

```json
"minimax": { "model": "MiniMax-M3.1-Flash",
              "reasoning": { "enabled": true, "effort": "low" } }
```

and `globalState.json`: `planModeReasoningEffort: "low"`,
`actModeReasoningEffort: "low"`.

This is the **incumbent persisted LOW effort**, not a synthetic arm.

### Sibling session (NOT the incident subject)

`1796291934822_5buab` = `ACT-CLINEMM-TWL-HEADER-PROGRESS-01-CORRECTION-01`
(started `2026-12-03T09:58:54.997Z`) is the *correction* task that followed the
incident. It is excluded from the incident classification.

### Screenshot corroboration (discovery hint only — NOT used as identity)

The transcript of `1796287654167_zp9tu` independently reproduces the
deliberation content of the reported screenshot, without relying on the
screenshot timestamp:

| Token | Total occurrences | Distinct assistant messages containing it |
|---|---|---|
| `progress` | 1570 | 164 |
| `getStateToPostToWebview` | 233 | 61 |
| `postStateToWebview` | 102 | 34 |
| `publishTaskWorkLedgerProjection` | 72 | 37 |

209 assistant messages, 458 transcript messages total. The 209 assistant
messages contain **209 tool_use blocks and 0 tool-less assistant messages**;
tool mix: `run_commands` 156, `editor` 46, `task_work_ledger` 27,
`read_files` 9, `command_status` 5, `search_codebase` 1,
`submit_and_exit` 1.

## 0.4 Existing allowlisted diagnostics found (no new instrumentation introduced)

All acquisition used **pre-existing** production diagnostic surfaces; no new
telemetry subsystem was added and no production file was modified.

| Surface | Path | Incident yield |
|---|---|---|
| Usage observability (per provider invocation) | `~/.vscodium-clinemm2/cline-data/usage-observability/uo_minimax_MiniMax-M3_1-Flash_1796287654167_zp9tu_*.json` | **209 records, one per invocation** — provider-reported `thinking_tokens`, `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `observedAttemptCount` |
| Provider-request capture | `~/.vscodium-clinemm2/cline-data/provider-request-captures/cap_run_Ka_za2YK_*.json` | **209 captures** — correlation identity, message/tool counts, `reasoningBlockCount`, context scale |
| Session transcript | `~/.vscodium-clinemm2/cline-data/sessions/1796287654167_zp9tu/*.messages.json` | 458 messages, tool-call ledger, work-item transitions |
| Session metadata | `.../1796287654167_zp9tu.json` | epochs, provider/model, aggregate usage, checkpoint refs |

**Nothing had to be captured retroactively**: the incident is fully covered by
diagnostics that were already recording at the time. No replay is required for
the identity/usage/timing measurements.

## 0.5 What is NOT available at W0

- The 209 provider-request captures are in `mode: "summary"` (the
  `ai_sdk_prompt` capture stage), so they carry **no raw wire body**: the
  serialized `output_config.effort` value and the effective `max_tokens`
  ceiling are **not** recoverable from these captures.
- Captures carry no per-invocation streamed **reasoning UTF-8 bytes** (summary
  mode records `reasoningBlockCount`, not reasoning text).
- 23 of 209 usage records carry **no** `thinking_tokens` field at all
  (`rawUsageScope: served-attempt`, `observedAttemptCount: 1`) — see W1/W3.

These absences are recorded as **unavailable**, not as zero.
