# ALM-05 C8 W3a — remaining Q01–Q17 receiving witnesses

ACT: ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
Item: `c8-receiving-witnesses`
Evidence class: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT (scripted model, inert executor,
no OS process, no live provider call). No live behaviour claimed.

## Frozen Q key/subkey roster (no denominator shrink)

Taken verbatim from repository source (`tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy`
D subkey roster — 13 rows) and the C7 partial manifest
(`ACT-CLINEMM-ALM-05-C7-…/w4/q-correspondence-manifest.partial.json`, `keys` map):

Keys: Q01, Q02, Q03, Q03b, Q04, Q05, Q05b, Q05c, Q06, Q06b, Q06c, Q07, Q08, Q09, Q10, Q11,
Q12, Q13, Q14, Q15, Q16, Q17 (22 entries, all retained).

D subkeys (13, unchanged, no relabelling):
Q01_host_pre_dispatch_refusal, Q02_operator_decline, Q03_tool_failure, Q03b_canceled,
Q04_forged_untrusted_payload, Q05_unknown_reason, Q05b_stale_occurrence, Q05c_stale_generation,
Q06_unknown_dispatch, Q06b_partial_dispatch, Q06c_started_dispatch, Q14_admitted_unknown_exec,
Q16_not_host_deny_decision.

## What C8 W3a ADDS (the arms C5–C7 left open)

New witness file (committed 98c99b72d):
`apps/vscode/src/sdk/__tests__/alm05c8.q-remaining-receiving.test.ts` — 4 tests, all GREEN.

| Arm | What is executed at the real boundary | Observed |
| --- | --- | --- |
| Q06 COMMAND-ARRAY (mixed) | ONE `run_commands` call with the array input `{commands:["ls /","echo inert"]}` through the REAL host gate (`buildSdkControllerEvaluateCommandToolApproval`), real `AgentRuntime`, real `RuntimeEventAdapter`, real translator | executorCalls=0, disposition=`rejected_before_execution`, policyRefusalReason=`authority_not_established`, executed=false. Aggregate lattice: any deny ⇒ deny ⇒ the WHOLE occurrence is refused BEFORE dispatch (no false whole-batch claim — nothing ran) |
| Q06 COMMAND-ARRAY (positive) | all-admitted array `{commands:["echo inert"]}` | executorCalls=1, disposition=`executed` |
| Q06b/Q06c APPLICABILITY | the runtime disposition union is CLOSED to `"executed" \| "rejected_before_execution"`; delivered a `content_end` WITHOUT `executionDisposition` for both `run_commands` and `execute_command` | row carries NO `commandExecutionDisposition` and NO `policyRefused` — absence is opaque, never synthesized into "executed" or "not executed" |
| Q12/Q14 projection | production `createPolicyRefusal` / `formatPolicyRefusalMessage` / `formatUnknownHostPolicyDenialMessage` | `recovery === "authorized_alternative_or_report_blocker"`; model-facing text contains "report its missing capability to the task owner" and NEVER "clarify with user" / "ask the user" |

The earlier C7 scope note ("command array form NOT_EXERCISED") is now closed: the array form
IS a supported model-facing shape and is exercised here; the parallel-tool-call form stays as the C7 witness.

## Executed rosters (committed subject 98c99b72d, vitest via `bun run test:vitest`)

Full ALM-05 receiving roster — **17 files / 68 tests, all GREEN**:

- C5: authority-vocabulary, command-refusal-presentation, q15-full-composition, q15-host-gate-composition, c4 trust-recovery-witnesses
- C6: q01-real-host-decision, q02-q16-controls (Q02/Q03/Q03b/Q14/Q16), q04-executed-untrusted-envelope, q05-q13-authority-freshness, q13-admission-guard-aba, q13-held-learn-off, q13-stale-receiving
- C7: q06-mixed-batch-dispatch (refused@0, refused@non-first@1), q07-q11-recovery-controlplane (Q07/Q10/Q11), q08-terminal-replay-receiving
- C8: q08-replay-idempotence (R1, Q08), q-remaining-receiving (this item: Q06 array, Q06b/Q06c, Q12/Q14)

Joined C7+C8 focused re-run: 5 files / 20 tests GREEN (new witness 4, c8 q08 4, c7 q06 3,
c7 q07-q11 4, c7 q08 5).

## Owned elsewhere (unchanged)

- Q08 replay idempotence / repeated delivery is owned by `c8-replay` (R1) — `alm05c8.q08-replay-idempotence.test.ts`, 4/4.
- Q17 conservation RE-EXECUTED on committed subject 98c99b72d:
  - ALM-03 (11 files) → **11 files / 83 tests GREEN** (exactly the historical count);
    files: alm03.w2.learn-decision-kernel, alm03c1.w2.discriminators,
    alm03c3.w2b.{fact-projection,receiving-gate}, alm03c3.w3.{publication-fence,receiver-controls,
    telemetry-and-scope,telemetry-dump,telemetry-footer,transitions}, alm03c4.w1.transitions.
  - ALM-04 (4 files) → **4 files / 30 tests GREEN** (exactly the historical count);
    files: alm04.c1.p0-repair, alm04.c2.residual-repair, alm04.w0.host-learn-section.red,
    alm04.w1.learn-corpus-telemetry.
  - corpus bytes/roster/hash untouched; no source/model/asset edit by this item.
- The independent D/E/R/V/T joined correspondence and adverse-control comparator is `c8-correspondence-implementation`
  / `c8-correspondence-run` — not claimed here.
