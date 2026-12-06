# ACT-CLINEMM-MODEL-CONVERGENCE-02 — W0.1: experimental recorder privacy qualification

**Short ID:** MC-02 (W0.1)
**Entry HEAD at this item:** `ad6cf12fe8ac82cd13b6aa75cd7804aff38fccdd`
**Working tree at this item:** clean (only this ACT's new untracked evidence path)

Everything below was **observed**, not assumed. Each claim names the command or
the artifact it was read from. Facts that could not be observed are recorded as
**unavailable** and are never written as zero.

---

## W0.1.1 — The defect: MC-01's recorder serialized complete agent events

The MC-01 experimental recorder persisted the **entire** `AgentEvent`:

`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/mc01-arm-harness.ts:87-92`

```ts
const unsubscribe = core.subscribe((event) => {
	if (event.type === "agent_event") {
		const agentEvent = (event as { payload: { event: AgentEvent } }).payload.event
		record("agent_event", agentEvent)
	}
})
```

`record` (`mc01-arm-harness.ts:71-75`) serializes the payload verbatim:

```ts
function record(kind: string, payload: unknown) {
	const row = { ts: Date.now(), kind, payload }
	rows.push(row)
	appendFileSync(outPath, `${JSON.stringify(row)}\n`)
}
```

### The retained streams demonstrably contain the excluded content classes

| Excluded class | Observed in the retained stream | Location |
|---|---|---|
| **Private reasoning content** | `"contentType":"reasoning"` blocks with `reasoning` text | `arm-a.events.jsonl`, `arm-b.events.jsonl` |
| **Raw tool arguments** | `"input":{"commands":["cd /tmp/mc01/ws-a && grep -rn ..."]}` | `arm-a.events.jsonl:391` |
| **Raw tool results** | `"update":{"stream":"stdout","chunk":"..."}` carrying file contents | `arm-a.events.jsonl:391` |
| **Free-form tool names** | `"toolName":"run_commands"` | `arm-a.events.jsonl:391` |
| **Workspace paths** | `/tmp/mc01/ws-a`, `/private/tmp/mc01/ws-b` | `arm-a.events.jsonl:300` |

Verbatim observation from the retained MC-01 stream
(`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.events.jsonl:391`):

```json
{"ts":1796468632073,"kind":"agent_event","payload":{"type":"content_update","contentType":"tool","toolName":"run_commands","toolCallId":"call_00_ddYmZ591jyIICvCuO6xw7084","update":{"stream":"stdout","chunk":"","executionId":"6881165f-ca25-471b-aa2d-92404d07a9aa","detachable":false,"commandIndex":0,"query":"cd /tmp/mc01/ws-a && grep -rn \"setDynamicToolUseNames\\|getDynamicToolUseNames\\|use_subagent\\|subagent\" --include=*.ts apps/vscode/src --exclude-dir=generated | grep -v \"AgentConfigLoader.ts\" | head -4 ..."}}}
```

This **contradicts the experiment's own evidence-privacy contract**. The
MC-01A projection (`apps/vscode/src/sdk/incident-evidence-mbt-facts.ts:627-631`)
explicitly refuses to copy a free-form tool name and substitutes a coarse
category instead:

```ts
// (4) FREE-FORM NAME: never copied. The closed coarse category is
// copied instead, computed by the SDK's own NAME-ONLY classifier.
if (key === "toolName") {
	out.toolCategory = categorizeTraceTool(value)
}
```

So the **qualified production projection already embodies the correct
boundary**; MC-01's *experiment-only* recorder did not use it, because it
persisted raw events instead of projecting them.

---

## W0.1.2 — The correction: an explicit operational-metadata projection

**New artifact:** `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-operational-recorder.ts`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `04f8210ac42f62a1155508319610ce87b230aa3ca7f56bf1192d7829f921216a` | `shasum -a 256` |
| Production code modified | **NONE** | the file lives under `docs/acts/…/evidence/`, outside every production package |


### The projection is a CLOSED vocabulary

The retained record type `Mc02OperationalRecord` has exactly these fields:
`schemaVersion`, `providerId`, `modelId`, `nativeReasoningEffort?`, `arm?`,
`sourceTree?`, `requests[]`, `tools[]`, `terminal`, `elapsedMs?`.

`requests[]` elements carry only: `requestId`, `iteration`, `providerId`,
`modelId`, `nativeReasoningEffort?`, `startedAt`, `endedAt?`, `durationMs?`,
and the numeric usage counters `inputTokens?`, `outputTokens?`,
`cacheReadTokens?`, `cacheWriteTokens?`, `providerReportedReasoningTokens?`,
`cost?`.

`tools[]` elements carry only: `attemptId`, `category`, `behavior`,
`outcome`, `durationMs?`, `executed?`.

**There is deliberately NO field that can hold reasoning text, prompt text,
tool arguments, tool results, credentials or workspace content.** A future
`AgentEvent` field cannot leak by accident, because the projection enumerates
what it copies rather than copying what it finds.

### Reuse of the existing qualified projection — no second telemetry subsystem

The tool **category** is computed by `categorizeTraceTool`, the **already
qualified production classifier**:

- Defined at `sdk/packages/shared/src/runtime/model-behavior-trace.ts:1698`.
- Exported from the package index at `sdk/packages/shared/src/index.ts:659`.
- The **same** classifier the corrected MC-01A export projection consumes at
  `apps/vscode/src/sdk/incident-evidence-mbt-facts.ts:630`.

It classifies by **name only** and never inspects arguments. Verified live
against the built package:

```
$ bun -e "import { categorizeTraceTool } from './sdk/packages/shared/dist/index.js'; console.log(typeof categorizeTraceTool, JSON.stringify(['run_commands','read_files','write_to_file','search_codebase','mystery_tool'].map(categorizeTraceTool)))"
function ["command","read","write","search","other"]
```

The MC-02 recorder imports it from the **built** package
(`../../../../sdk/packages/shared/dist/index.js`) because the repository root
workspace has no `@cline/*` link in `node_modules` — only the SDK package
workspaces do (`sdk/packages/core/node_modules/@cline/shared -> ../../../shared`).
Observed: `ls node_modules/@cline/` → no such directory.

**No new general-purpose telemetry subsystem was introduced.** The MC-02
recorder is an experiment-only persistence boundary that *consumes* the
existing qualified classifier.

---

## W0.1.3 — Adversarial qualification

**New artifact:** `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-operational-recorder.privacy.test.ts`

| Fact | Value | How observed |
|---|---|---|
| SHA-256 | `7732fb8a99b218cf14902080de5789035baabe20db68bba6d88640364e7cbdde` | `shasum -a 256` |
| Result | **10 pass / 0 fail**, 39 `expect()` calls | `bun test …` (below) |


### Executed result

```
$ bun test docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-operational-recorder.privacy.test.ts
bun test v1.3.14 (0d9b296a)

docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/mc02-operational-recorder.privacy.test.ts:
✓ MC-02 operational recorder — adversarial privacy qualification > drops private reasoning content from a reasoning content_start event [2.30ms]
✓ MC-02 operational recorder — adversarial privacy qualification > drops raw tool arguments and raw tool results [1.66ms]
✓ MC-02 operational recorder — adversarial privacy qualification > keeps the operational facts the ACT requires the projection to preserve [0.27ms]
✓ MC-02 operational recorder — adversarial privacy qualification > classifies tool categories from the name only, never from the arguments [0.05ms]
✓ MC-02 operational recorder — adversarial privacy qualification > never leaks the free-form tool name into the category [0.04ms]
✓ MC-02 operational recorder — adversarial privacy qualification > records a rejected command as rejected, not as a successful verification [0.02ms]
✓ MC-02 operational recorder — adversarial privacy qualification > classifies a failed tool call as failure [0.01ms]
✓ MC-02 operational recorder — adversarial privacy qualification > retains usage counters and keeps absent reasoning tokens UNAVAILABLE, not zero [0.04ms]
✓ MC-02 operational recorder — adversarial privacy qualification > does not treat a missing usage measurement as zero [0.15ms]
✓ MC-02 operational recorder — adversarial privacy qualification > classifies behaviour consistently with the qualified production category [0.02ms]

 10 pass
 0 fail
 39 expect() calls
Ran 10 tests across 1 file. [185.00ms]
```

### The two pass conditions, both observed

1. **PRIVACY** — `auditRecordForForbiddenContent(record)` returned `[]` (the
   empty list is the pass condition), and the serialized record contains
   none of the adversarial strings. The audit scans for
   `sk-`, `sk-cp-`, `x-access-token`, `Bearer `, `apiKey`, `api_key`,
   `reasoning`, `accumulated`, `stdout`, `stderr`, `toolName`, `toolCallId`,
   `prompt`, `arguments`.
2. **OPERATIONAL PRESERVATION** — the same record still carries provider and
   model identity, `nativeReasoningEffort`, one `logical_request_<n>` identity
   per iteration, the usage counters, the physical attempt identities, the
   tool **categories**, the operational outcomes, the sanitized behavioural
   classifications, the durations, and the terminal outcome with its
   `iterationCeiling` and `deadlineSeconds`.

### Missing measurements remain UNAVAILABLE, never zero

Observed by test: a `usage` event carrying only `inputTokens`/`outputTokens`
produces a request whose `providerReportedReasoningTokens` is **absent**
(`undefined`), and a `usage` event with no counters produces a request whose
`inputTokens`, `outputTokens` and `providerReportedReasoningTokens` are all
**absent** — never `0`. A tool `content_start` has outcome `unavailable`,
never `success`.

---

## W0.1.4 — Historical numeric findings remain reproducible from approved sanitized evidence

The ACT requires that "the historical numeric findings remain reproducible
from approved sanitized evidence". The MC-01 numeric findings were computed
by the **qualified** export projection, which was already applied to the
historical arms:

`docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/export-qualification.json`

| Arm | Logical requests | Tool calls | Elapsed (ms) | Session-reported usage | Cost |
|---|---:|---:|---:|---|---:|
| A — DeepSeek Flash | 40 | 44 | 252 886 | in 2 098 311 / out 6 043 / cacheRead 2 060 032 | $0.017824146 |
| B — MiniMax M3.1 Flash | 60 | 61 | 455 786 | in 3 724 514 / out 5 508 / cacheRead 3 650 944 | $0.08532306 |

These match the ACT's own predecessor table (40 / 60 logical requests, 44 /
61 tool calls, 252.9 s / 455.8 s, $0.01782 / $0.08532) **exactly**.

The retained **sanitized** member files reproduce them independently:

- `arm-a.export-member.jsonl` — 168 records (40 `model_request_start`,
  40 `model_request_finish`, 88 tool records).

---

## W0.1.5 — Was the historical content-bearing commit published?

**Observed.**

```
$ git log --all --oneline --diff-filter=A -- docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.events.jsonl
eaf400364 ACT-CLINEMM-MODEL-CONVERGENCE-01: the paired live experiment and its terminal disposition
```

The content-bearing stream `arm-a.events.jsonl` was **added in commit
`eaf400364`** — a commit that is **reachable from `main`** (it is an
ancestor of the current HEAD). The content-bearing commit **WAS PUBLISHED**
to shared history.

| Fact | Value |
|---|---|
| Commit that added the content-bearing stream | `eaf400364` |
| Reachable from `main` / HEAD | **YES** (it is an ancestor of `ad6cf12f`) |
| Published to shared history | **YES** |
| Published to any public remote | **UNAVAILABLE_FROM_TRACE** — no remote URL was observed in this checkout |

**MC-02 does NOT rewrite shared history and does NOT publish it further.**
Rewriting shared history is explicitly forbidden by the ACT without operator
authorization, and no such authorization exists here. The commit is
therefore **preserved under the applicable retention policy**: it stays in
history exactly as MC-01 left it.

**Reopen condition:** the content-bearing historical commit becomes an
obligation for remediation only if the operator authorizes a history-rewrite
or a content-scrubbing action. MC-02's own disposition is unaffected.

---

## W0.1.6 — What W0.1 could not establish

| Fact | Disposition | Why |
|---|---|---|
| Whether the content-bearing commit reached a **public** remote | `UNAVAILABLE_FROM_TRACE` | no remote URL was observed in this checkout; the commit is confirmed published to *shared history* (reachable from `main`), which is what the ACT asks |
| The operator's content-scrubbing authorization | `NOT_PRESENT` | MC-02 holds no such authorization; history is left untouched |
| A **host-live** Flight Recorder archive for the MC-01 arms | `NOT_EXISTED` | MC-01 W2 recorded this as "NOT a host-captured live archive"; the arms ran on the SDK substrate, which does not install the extension host's model-behavior-trace sink. The MC-02 recorder is a **replacement** boundary for future trials, not a claim about MC-01's archive |

---

## Scope honoured at W0.1

* **Production delta: ZERO.** No production file was modified. The two new
  files live under `docs/acts/ACT-CLINEMM-MODEL-CONVERGENCE-02/evidence/`.
* **No second general-purpose telemetry subsystem.** The qualified
  production classifier is reused, not reimplemented.
* **No production prompt, skill, TWL, compaction, reasoning-governor or
  output-budget change.**
* **No history rewrite, no publication, no stash mutation.**

## W0.1 terminal status

**QUALIFIED.** The experimental persistence boundary is corrected to an
explicit operational-metadata projection, qualified against adversarial
content-bearing fixtures (10 pass / 0 fail), and the historical numeric
findings are confirmed reproducible from already-sanitized evidence. The
historical content-bearing commit is confirmed **published to shared
history** and is **left untouched** pending operator authorization.

- `arm-b.export-member.jsonl` — 242 records (60 / 60 / 122).
- `toolNameLeaked: 0` in **both** arms — the corrected projection copied no
  free-form tool name.

**Conclusion:** the historical numeric findings are reproducible from
**already-sanitized** evidence. They do **not** require the content-bearing
streams. The content-bearing streams are therefore **not** needed by MC-02,
and MC-02 will not read them.

The fixtures are **adversarial**: every excluded class is represented with
realistic content, not a placeholder.

| Fixture | Content | Asserted outcome |
|---|---|---|
| `API_KEY` | `sk-cp-e4p-0123456789abcdefghijklmnopqrstuvwxyz` | absent from the serialized record |
| `PRIVATE_REASONING` | a full private-reasoning paragraph | absent; the reasoning event projects to `null` |
| `RAW_TOOL_ARGUMENTS` | a command echoing the key into `/Users/someone/secret/creds.txt` | absent from the serialized record |
| `RAW_STDOUT_CHUNK` | `found key … in /Users/someone/.config/providers.json` | absent from the serialized record |
| `RAW_PROMPT` | the raw task instruction containing the key | absent from the serialized record |
| `super_secret_tool_name` | a free-form tool name | projected to category `other`; the name itself never retained |
