# W0-P0 — cm.verification.baseline normative contract correction at active pin 2767b0f3

Scope: ONE bounded correction to the active catalogue record (factory/inventories/harness-parity/capabilities.json,
record `cm.verification.baseline`) plus the regenerated projections. No schema change, no validator rewrite, no BRQ
implementation, no activation, no gate flip, no promotion. comparison=UNQUALIFIED, intent=KEEP and availability
CODE_PRESENT_UNREACHABLE are PRESERVED.

## Exact-pin evidence verified BEFORE the correction (pin 2767b0f3)

| Path | Blob | Verified role / span |
| --- | --- | --- |
| apps/vscode/src/sdk/task-work-ledger/coordinator.ts | 5edad8a2205605ca54753ce05b721dc870ac663d | L28 import resolveBaselineRelativeAdmissionMandate; L29-33 type imports from ./baseline-relative-observation; L34 import decideBroRelativeSettlement; L811 admitBaselineRelativeObligation; L812 mandate gate (relative_admission_disabled); L848 inside-run preCheck re-read; L889 settleBaselineRelativeObligation; L903 settlement gate (relative_settlement_disabled); L937 decideBroRelativeSettlement; L994 in-run preCheck gate; L1043 currentness-guarded decision |
| apps/vscode/src/sdk/task-work-ledger/activation-policy.ts | 9458eee2ce22d8fc74d62da15d3b23b2e1853f80 | L433 TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID = "twl-baseline-relative-admission"; L459 resolveBaselineRelativeAdmissionMandate(env); L480-481 profile default via isDogfoodFeatureEnabled(...,"dogfood"/"stable") |
| apps/vscode/src/sdk/dogfood-feature-profile.ts | dd18407deff9df0754edd55b1963fdecdee7129a | L968 entry id; L996 classification EXPLICIT_OPT_IN; L999 overrideEnvVar CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION; L1000 stableDefault false; L1001 dogfoodDefault false; L1002 dogfoodOnly false |
| apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts | 9b44eeb01b568ed90bc1be9129663cf8ef92bbda | consumed in production source by baseline-relative-settlement.ts L60 and coordinator.ts L29-33 |
| apps/vscode/src/sdk/task-work-ledger/baseline-relative-settlement.ts | 6a21a24ad5cd90b10cd38dd662cc4c4fc958dc73 | exports decideBroRelativeSettlement; imported by coordinator.ts L35 |

## Caller perimeter (production tree only; tests and .factory excluded)

    git grep -n 'admitBaselineRelativeObligation' <pin> -- apps sdk packages services tools | grep -v __tests__
      -> coordinator.ts:811 (definition only)
    git grep -n 'settleBaselineRelativeObligation' <pin> -- apps sdk packages services tools | grep -v __tests__
      -> coordinator.ts:889 (definition only)

Callers found in the whole tree are ONLY tests (apps/vscode/src/sdk/__tests__/task-work-ledger.brq04c2.host-relative-admission.test.ts,
task-work-ledger.brq04c3.relative-settlement.test.ts, task-work-ledger.brq04c3c1.settlement-authority.test.ts) and
historical .factory/acts/ACT-CLINEMM-VE-BRQ-04-*/ documents. None is a production caller.

Classes kept DISTINCT in the corrected wording:
1. pure relation + observation (baseline-relative-decision.ts / baseline-relative-observation.ts);
2. coordinator-owned admission/settlement source + host-owned gate (coordinator.ts L811/L889, activation-policy.ts L459);
3. real exposed invocation / production caller -> NOT ESTABLISHED within the declared perimeter (tests only);
4. executed controlled production-method/consumer correspondence -> NOT asserted by this ACT (no rerun; receipt reuse
   blocked by conservation, see readiness-and-admission-map.md);
5. actual enabled / installed / live use -> NOT established; registry default OFF in every profile at this pin.
