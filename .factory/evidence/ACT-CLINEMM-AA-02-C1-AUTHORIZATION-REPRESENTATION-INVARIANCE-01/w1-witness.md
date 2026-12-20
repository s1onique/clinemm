# ACT-CLINEMM-AA-02-C1 — W1 controlled policy witness (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL)

Executed on subject: ENTRY_HEAD `2d3c2a0c296f1612dd134b412f9853717c6ec31e`.

Command (canonical vitest):
`cd apps/vscode && bun ./node_modules/vitest/vitest.mjs run --config vitest.config.ts`
over 4 suites -> **22 passed (22)**, `VITEST_EXIT=0` (`raw/03-witness-and-regression-vitest.log`).

Suites:
1. THIS ACT witness `act-clinemm-aa-02-c1.authorization-representation-invariance.test.ts` — 7 passed.
2. Parent AA-02 witness `act-clinemm-aa-02.passive-evidence-approval-recon.test.ts` — 6 passed.
3. `seatbelt-all-workspace-realpath-authority-correction02.live-compound-shape.red.test.ts` — 5 passed.
4. `seatbelt-all-workspace-realpath-authority-correction02.live-two-element-red.test.ts` — 4 passed.

Fixture isolation: disposable temp workspace root + disposable temp outside-dir; fabricated harmless JSON;
removed in afterAll. No OS executor, no real user/session data, no network.

## Observations (real episode decisions; fabricated operands)
| Case | Representation | Decision | approved |
| --- | --- | --- | --- |
| DIFFERENTIAL/array | `{commands:["cat OUT","echo ---","cat OUT"]}` task ALL | ASK `host_workspace_realpath_authority` | false |
| DIFFERENTIAL/compound | `{command:"cat OUT; echo ---; cat OUT"}` task ALL | ALLOW `host_mode_all` | true |
| CONSERVATION/in-workspace compound | `wc -l IN && cat IN` task ALL | ALLOW | true |
| CONSERVATION/simple outside | `cat OUT` task ALL | ASK `host_workspace_realpath_authority` | false |
| CONSERVATION/simple inside | `cat IN` task ALL | ALLOW | true |
| CONSERVATION/no override | `cat IN`, override=none | ASK (`host_mode_manual`) | false |
| CONSERVATION/hard deny | explicit deny rule + task ALL, compound | DENY `host_hard_deny` | false |

## Causal discriminator (explanations tested)
1. "Equivalent requests have consistent outcomes." — **REFUTED** for array vs opaque compound:
   same resource access, same authority, ASK vs ALLOW (representation change is MORE permissive).
2. "Opaque is intentionally conservative (ASK)." — **PARTIALLY REFUTED**: documented intent is opaque ->
   ASK, yet under task ALL opaque compound -> ALLOW via step-3 mode-all (falls through the R0 gate).
3. "Legitimate authority distinction explains the difference." — **NOT ESTABLISHED**: authority (task ALL
   grant), resource scope and policy version are identical; only representation differs. There is no
   documented statement that opaque compounds intentionally bypass the workspace resource boundary under ALL.
4. "Fixed already / existing correction." — **NO**: no commit since AA-02 touched command-policy / tool
   policies (`git diff --stat 5ba5374b7..HEAD -- sdk/.../command-policy apps/vscode/src/sdk/sdk-tool-policies.ts`
   is empty); behaviour persists.

## Class
REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. Policy/admission-level only. No OS execution occurred.
