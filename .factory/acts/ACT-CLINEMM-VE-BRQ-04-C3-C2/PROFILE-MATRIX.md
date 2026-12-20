# ACT-CLINEMM-VE-BRQ-04-C3-C2 — actual profile resolver matrix (resolved authority, not constants)

Feature: `twl-baseline-relative-admission` (`apps/vscode/src/sdk/dogfood-feature-profile.ts`).
Final registry state: classification `DOGFOOD_DEFAULT_ON_QUALIFIED`, `dogfoodDefault: true`, `stableDefault: false`, `dogfoodOnly: false`, override env `CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION`.

Resolver: `resolveBaselineRelativeAdmissionMandate(env)` (`apps/vscode/src/sdk/task-work-ledger/activation-policy.ts`).
Executed witness: `task-work-ledger.brq04c2.host-relative-admission.test.ts` A07 (16/16 green on SUBJECT) and `task-work-ledger.brq04c3.relative-settlement.test.ts` Q12 (green on SUBJECT).

| Profile | No override | Explicit ON (`=1`) | Explicit OFF (`=0`) |
| --- | --- | --- | --- |
| dogfood | ON — authority `DOGFOOD_PROFILE_DEFAULT` | ON — authority `EXPLICIT_ENVIRONMENT_OVERRIDE` | OFF — authority `EXPLICIT_ENVIRONMENT_OVERRIDE` |
| stable | OFF — authority `SDK_DEFAULT` | ON where incumbent policy admits explicit opt-in — authority `EXPLICIT_ENVIRONMENT_OVERRIDE` | OFF — authority `EXPLICIT_ENVIRONMENT_OVERRIDE` |
| default / unset / other | OFF — authority `SDK_DEFAULT` | ON where incumbent policy admits explicit opt-in — authority `EXPLICIT_ENVIRONMENT_OVERRIDE` | OFF — authority `EXPLICIT_ENVIRONMENT_OVERRIDE` |

Evidence of the observed rows (final subject, `/tmp/c3c2-final-ts.log`, copied as `raw-ts-suites.log`):

- A07 `resolveBaselineRelativeAdmissionMandate({})` -> `enabled:false`, `authority:"SDK_DEFAULT"`.
- A07 `{ CLINEMM_RUNTIME_PROFILE: "dogfood" }` -> `enabled:true`, `authority:"DOGFOOD_PROFILE_DEFAULT"`.
- A07 profiles `undefined`, `"default"`, `"other-profile"` -> `enabled:false`, `authority:"SDK_DEFAULT"`.
- A07 `{ CLINEMM_RUNTIME_PROFILE: "stable" }` -> `enabled:false`.
- A07 `{ CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION: "1" }` -> `enabled:true`, `authority:"EXPLICIT_ENVIRONMENT_OVERRIDE"`; same under `stable` and `dogfood`.
- A07 `{ CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION: "0" }` -> `enabled:false`; `{ ...ADMISSION: "0" }` -> `enabled:false`.
- A07 registry reads: classification `DOGFOOD_DEFAULT_ON_QUALIFIED`, `stableDefault:false`, `dogfoodDefault:true`; `isDogfoodFeatureEnabled(..., {}, "dogfood")` -> true; `"stable"` -> false.
- Q12 (dogfood, no override) executes the REAL approved relative route and commits a typed relative pass receipt (`rel-receipt-q12-dogfood`); explicit OFF refuses (`relative_settlement_disabled` / not enabled); stable stays OFF.

Dogfood feature conservation gate: `bun apps/vscode/scripts/check-dogfood-feature-conservation.ts` -> OK — 10 runtime capability switches inventoried; every one enabled in dogfood or explicitly justified.

A host-enabled policy is **necessary but never sufficient** to settle an obligation: the settlement still requires the bound host-owned obligation association, the authority-owned pair, the bounded repeat-consistency policy, the assurance mapping, and the consuming-effect re-check.
