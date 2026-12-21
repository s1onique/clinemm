# Pre-existing baseline failures observed on the qualifying subject (UNRELATED to this ACT)

Qualifying subject: `63056d20f4405520383832eb68bb056b3eebc46b` / tree
`df4bd06d202c34ca91e42040bdde1e4c9614588b`.

## 1. `sdk/packages/core` command-policy suite — 2 pre-existing failed suites

Command: `cd sdk/packages/core && bunx vitest run --config vitest.config.ts src/runtime/command-policy`
Result (`raw/gate-05-core-command-policy.log`): **32 suites passed / 2 failed, 1052 tests
passed, 65 skipped, exit 1**. Identical to the parent C3-C2 baseline
(`ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01/raw/gate-02-baseline-diagnostics.md`);
neither failing file is modified by this ACT:

1. `structured-command-risk.phase2-provenance.test.ts` — `V3 helper binary missing for
   supported platform darwin-arm64` (uncompiled Go parser-helper dist prerequisite in
   this checkout).
2. `path-authority.temporary-external.test.ts` — `ReferenceError: mkdirSync is not
   defined` (committed fixture omits the `mkdirSync` import; introduced by ad8f3094c).

## 2. `seatbelt-all-r5-authority-implementation01.go-parser-result-red.test.ts` — 4 failed / 5 passed

Command (`raw/gate-09-containment-seatbelt-regression.log`): 4 failed | 5 passed (9),
exit 1. **Verified pre-existing and unchanged by this ACT's delta**: running the same
suite with `apps/vscode/src/sdk/sdk-tool-policies.ts` taken from the parent commit
`59787e589f7795e9b04a6760c1453bc971419c87` produces the identical
`4 failed | 5 passed (9)` result (`/tmp/seatbelt-parent.log`, not committed).

The failures are in the recorded "SUSPECTED CURRENT: ASK / risk_hard_floor" paired-red
expectations of that recon suite (the `host_mode_all_seatbelt_required` CONTROL and the
paired RED/CAUSAL GATE expectations that the recon record itself documents as not
currently met). This ACT's delta only changes the literal `mandatorySeatbeltExecution:
false` in the V2 opaque-authority promotion branches (`kind === "ask"` promotion) to
`hostAuthorization.mandatorySeatbelt === true`; it does not touch the
`host_mode_all_seatbelt_required` path these tests exercise.

No fix is attempted (out of scope). All subject-relevant suites pass on the committed
subject (`raw/gate-03-aa02-regression.log`, `raw/gate-04-correspondence.log`,
`raw/gate-07-batch-authority-witness.log`, `raw/gate-08-c3c1-correspondence-regression.log`).
