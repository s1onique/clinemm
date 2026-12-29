# ACT-CLINEMM-ALM-01-C1 — W1 decisive executable discriminator (RAW RED receipt)

Subject: unmodified working tree at HEAD `1d02c036f6ff4a0d2eb60f013e92600899b6c37c` (branch `main`).
Test added (this ACT only): `apps/vscode/src/sdk/__tests__/alm01c1.w1.discriminator.red.test.ts`
Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No OS spawn; no destructive command; no live model call.

Command (single, non-composed):

```
env -C apps/vscode /opt/homebrew/bin/bun x vitest run --config vitest.config.ts src/sdk/__tests__/alm01c1.w1.discriminator.red.test.ts
```

Result: **✓ 6 tests passed (6)** — `Test Files 1 passed (1)`, `Start at 17:28:36`.

## The decisive distinction reproduced on unmodified source

| # | Observation | Raw value |
| --- | --- | --- |
| A-1 | Actual host authorization BEFORE policy | `mode="all"`, `mandatorySeatbelt=true` |
| A-2 | Ordinary classifier verdict (opaque observation command) | `kind="ask"`, `source="host_mode_all_opaque_authority_indeterminate"`, `approved=false` |
| A-2b | Structured refusal classes | `["composition-leaf-refusal","cwd-composition-ineligible"]` |
| A-2c | Execution plan status | `hasExecutionPlan=true` |
| A-3 | **Returned executor-side obligation on that ASK path** | **`mandatorySeatbeltExecution=false`** (the RED premise) |
| B | Real coordinator interruption; admission count | `kind="ask"`, admissions `0`, publishedHits `0`, one-shot causal reformulation delivered (`isError:true`, approved `false`) |
| C | Determinate ALLOW control (`pwd`) on same route | `kind="allow"`, `source="host_mode_all_seatbelt_required"`, admissions `1`, `contextObligation=true` |
| D | No-envelope control (same opaque command, no Seatbelt) | host auth has no `mandatorySeatbelt`; remains `ask` / `host_mode_all_opaque_authority_indeterminate`, obligation `false` |
| E | Protected controls | ungranted path authority stays `ask` obligation `false`; R5 no-envelope stays `ask` / `risk_hard_floor` obligation `false` |
| F | Explicit hard DENY under stamped envelope | `kind="deny"`, `source="host_hard_deny"`, obligation `false` |

Raw stdout lines (verbatim):

```
[alm01c1-w1-A] {"hostAuthorizationMode":"all","hostAuthorizationMandatorySeatbelt":true,"approved":false,"kind":"ask","source":"host_mode_all_opaque_authority_indeterminate","refusalClasses":["composition-leaf-refusal","cwd-composition-ineligible"],"mandatorySeatbeltExecution":false,"hasExecutionPlan":true}
[alm01c1-w1-B] {"status":"completed","kind":"ask","source":"host_mode_all_opaque_authority_indeterminate","admissions":0,"publishedHits":0,"branchHits":0,"pendingOwnerAtEnd":false,"terminalParts":[{"type":"tool-result","toolCallId":"tc_alm01c1_ask","toolName":"run_commands","output":{"error":"Host policy could not auto-approve this composed shell request under task-scope ALL: a composed form cannot establish the workspace resource authority for its members. Nothing was executed. …"},"isError":true}]}
[alm01c1-w1-C] {"kind":"allow","source":"host_mode_all_seatbelt_required","admissions":1,"contextObligation":true}
[alm01c1-w1-D] {"hostAuthorizationMode":"all","approved":false,"kind":"ask","source":"host_mode_all_opaque_authority_indeterminate","refusalClasses":["composition-leaf-refusal","cwd-composition-ineligible"],"mandatorySeatbeltExecution":false,"hasExecutionPlan":true}
[alm01c1-w1-E] {"ungranted":{"kind":"ask","source":"host_mode_all_opaque_authority_indeterminate","obligation":false},"r5":{"kind":"ask","source":"risk_hard_floor","obligation":false}}
[alm01c1-w1-F] {"kind":"deny","source":"host_hard_deny","obligation":false}
```

## Conclusion drawn from the executable evidence

The previous code-reading premise is **confirmed by execution**: the canonical composer derives the executor-side
Seatbelt obligation from the ALLOW-class decision source only
(`sdk-tool-policies.ts:1199` — `mandatorySeatbeltExecution = source === "host_mode_all_seatbelt_required"`), so a
genuine discretionary ASK under a positively configured task-ALL Seatbelt envelope returns obligation `false`
even though the host authorization mandates Seatbelt containment (`mandatorySeatbelt=true`). A determinate ALLOW
on the same route and same envelope does carry `mandatorySeatbeltExecution=true`, and the protected controls
(hard DENY, ungranted path authority, R5 no-envelope, no-envelope) remain unsuppressed.

Eligible discretionary intervention exists ⇒ **NOT** HALT_RED_NOT_REPRODUCED. The repair target is W2: derive the
obligation independently from the positively established enforcement/envelope binding for a capability-bound
Learn admission, plus the Learn selector at the host decision boundary, the receiving-seam revalidation, the
reserved evidence record, the paired panel, the Dafny contract, strict correspondence, gates and seal.
