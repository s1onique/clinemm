# W1 — canonical host-verification path discriminator (H01–H07) — first cause

ACT: ACT-CLINEMM-ALM-02-C3-EXACT-APPROVAL-OBSERVATION-AND-HOST-QUALIFICATION-CLOSURE-01
Item: c3-host-discriminator
Subject: ENTRY = ea25b6f910b600340c798f7cb49fa9cb8453733b (tree bcef4d16c297774c64d61de3cf3f78cb0bdbbbd8), branch main, clean, no in-progress markers.

## Classification

**H_UNBOUND_INSTALL_OR_INGRESS — measured first cause: the TASK-APPLICABILITY decision of the
occurrence is `UNESTABLISHED`.**

The host-capability selector (`CLINEMM_TWL_LOCAL_QUALIFICATION`) is NOT the blocker. With the
operator's exact plural value the resolver returns both canonical obligations. The obligation set
is dropped one premise EARLIER, by the bound task-applicability decision, whose branch
`task_scope_conflict` provisions no obligation at all.

No production source change was made. No fresh RED was reproduced at a proven handoff seam
(the route is green given the premise), so the conditional one-seam host repair is NOT in scope
and `H_REGRESSION` is NOT claimed.

## Discriminator matrix

| ID | Check | Observation | Evidence class |
| --- | --- | --- | --- |
| H01 | Operator selection at extension-host resolution boundary | UNKNOWN — no trusted host inspector exposes the live extension-host env at the resolution boundary. Operator testimony (variable set in the long-standing VSCodium startup command) ACCEPTED and not re-litigated; no command-job echo used as proof or disproof. | operator testimony |
| H02 | Task applicability / workspace / profile | `resolveTaskApplicability({}, env)` with no `CLINEMM_TWL_TASK_SCOPE` and no host engineering authorization → `kind=UNESTABLISHED`, `source=unestablished_default`. With `CLINEMM_TWL_TASK_SCOPE=engineering` → `kind=ENGINEERING`, `source=operator_task_scope`. | executed probe |
| H03 | Resolver selected specs | ENGINEERING task decision: `source=operator_mandated_capability_set`, `specs=["repository-hygiene","extension-typecheck"]` — exactly the two canonical requested members, keyed by `entry.checkId`; full set conserved. Default UNESTABLISHED decision: `source=task_scope_conflict`, `specs=[]`. | executed probe |
| H04 | Attach and committed ledger | Trusted host observation (`task_work_ledger inspect`) returns exactly ONE item, `root`, assurance `semantic_attestation`, `mandatoryOutstanding=["root"]`. NO canonical executable child (`repository-hygiene`, `extension-typecheck`) committed at session startup; no alias child exists either. | trusted host observation |
| H05 | Semantic alias negative | Not reachable in this session: no alias child exists in the actual ledger (C2's `c2-gate-*` rows are historical and not present). | trusted host observation |
| H06 | Canonical execution and settlement | NOT REACHABLE — no committed canonical executable item to request verification on. The prerequisite is the H02 admission premise, not the selector. | prerequisite unmet |
| H07 | Genuine negative | The `task_scope_conflict` branch is itself the fail-closed negative: an unestablished task scope conserves the operator mandate but provisions no obligation. | executed probe |

## Executed witnesses

1. `bunx vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.dev02b03.ordinary-product-journey.test.ts`
   on the admitted subject: **5 failed / 2 passed**.
   - "commits BOTH selected catalog capabilities as mandatory executable obligations": committed
     executable obligations observed `[]`, expected `["extension-typecheck","repository-hygiene"]`.
   - "imposes no implicit extension-typecheck obligation when nothing is selected": observed `[]`,
     expected `["repository-hygiene"]`.
   - "refuses a selected set whose members the workspace does not carry": threw
     `[twl-operator-pack-provisioning] ... store_inside_workspace ... .cline/verification-packs/authorizations.json resolves inside a workspace root`
     instead of `twl-executable-obligation-provisioning` (fixture sets HOME/CLINE_DIR inside the
     workspace root -> operator-pack provisioning refuses FIRST; prerequisite masking, not the
     executable-obligation identity path).
2. Direct resolver probe (fixture env, cwd = subject root):
   - no task decision -> `source=operator_mandated_capability_set`,
     `specs=[repository-hygiene, extension-typecheck]`;
   - default task decision (UNESTABLISHED) -> `source=task_scope_conflict`, `specs=[]`,
     detail: "the operator mandated executable qualification, but the task scope UNESTABLISHED does
     not authorize engineering work: the mandate is conserved and no obligation is provisioned";
   - `CLINEMM_TWL_TASK_SCOPE=engineering` -> `task=ENGINEERING/operator_task_scope`,
     `specs=[repository-hygiene, extension-typecheck]`.

## Classification of the 5 dev02b03 failures

**PRE-EXISTING relative to the admitted subject - not a fresh C2/C3 regression.**

- The gating repair is commit `c5e2f2e0e` ("ACT-CLINEMM-TWL-TAC-01-C1 W1a (R01): task applicability
  is a trusted host-bound task decision, not the ledger carrier", 2026-12-29), which is an ANCESTOR
  of C2's QUALIFYING head `23ae6d70c`.
- The dev02b03 fixture never establishes a task scope (no `CLINEMM_TWL_TASK_SCOPE`, no bound task
  applicability in the file), so its expectations predate that gate.
- C2 reported nine pre-existing focused regression failures on pristine and repaired bytes; this
  file's 5 failures are consistent with that population and were NOT introduced by C2 or C3.

## Smallest precise operator action

Establish the occurrence's engineering task scope (the task-applicability decision), e.g. via the
operator's per-task scope choice (`CLINEMM_TWL_TASK_SCOPE=engineering`) or a trusted host engineering
task authorization. Do NOT re-set `CLINEMM_TWL_LOCAL_QUALIFICATION` - it is already correct and
resolves to both canonical obligations.

## Axis

PRODUCTION_DELTA = NONE (no source file changed in this discriminator).
