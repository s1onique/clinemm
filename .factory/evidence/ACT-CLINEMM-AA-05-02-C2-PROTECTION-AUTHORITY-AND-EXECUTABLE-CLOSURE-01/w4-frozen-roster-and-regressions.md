# W4 — Frozen 30-row shell roster, AA-02/AA-03 regressions and exact-subject gates

## Frozen roster identity

`roster/aa05c1.command-roster.json` (AA-05-01 evidence) SHA-256
`3a0129d5fe9c303259d821c440a1dffeca79ddeb329d1822710a83b0e35401b3` — verified unchanged,
not edited, not extended.

## Re-execution (real no-spawn composed evaluator harness)

The incumbent AA-05-01 harness `harness/aa05c1.baseline-composed.test.ts` was copied to
`apps/vscode/src/sdk/__tests__/` as a temporary untracked file for the run on the
committed subject, executed, and removed afterwards (the AA-05-01 evidence root was not
modified). Log: `w4-frozen-30-row-roster.log`; rows:
`w4-frozen-30-row-roster-rows.txt`.

Observed on the committed subject (`64d9bb83`):

- `Test Files 1 passed (1) — Tests 30 passed (30)`
- 30 rows: **22 allow / 8 ask** (matches the historical totals; every original row
  compared, not only totals)
- ALLOW rows: `admissions=1` per member (`admissions=2` for the 2-member batch
  `AA05-WB-11`), `terminals=1` correlated, `seatbelt=true` containment obligation
  present, `published=0`, `phaseWrites=0`, `distinctWaits=0`
- ASK rows (`AA05-WB-05`, `-WB-08`, `-WB-09`, `-WB-10`, `-WC-03`, `-WC-04`, `-WN-05`,
  `-WN-07`): `admissions=0`, `published=1`, `phaseWrites=2`, `distinctWaits=1`,
  `terminals=1`, `isError=true`; sources `risk_hard_floor` (WN-05) and
  `host_mode_all_opaque_authority_indeterminate` (others)
- No command payload was executed on the host and no shell-policy source was changed.

## Defensive-control limits preserved (not converted into green)

The seven defensive controls are NOT all established negative OS-enforcement witnesses:
historically five had contained admissions at the intercepted seam and two retained ASK.
Those historical observations are preserved verbatim in the AA-05-01 evidence root and
the open OS-enforcement obligations remain with the separate AA-04 / AA-05-04 real OS
qualification track. This ACT performed no real OS enforcement measurement.

## AA-02 / AA-03 relevant regression suites

`gate-aa02-aa03-regressions.log` — executed on the committed subject `64d9bb83`:

- `src/sdk/__tests__/act-clinemm-aa-02-c3-c2.batch-authority-and-containment.test.ts` (7)
- `src/sdk/__tests__/act-clinemm-aa-03-c2.grant-invalidation-conservation.test.ts` (12)
- `src/sdk/session-auto-approval.test.ts` (52)
- `src/sdk/auto-approve-overlay-regression.test.ts` (3)
- 4 files, **74 passed**, 0 failed.

## Exact-subject gates (committed subject `64d9bb83` / tree `35244ee1`)

| Gate | Result | Receipt |
| --- | --- | --- |
| repository-hygiene | PASS (`repository-root hygiene gate PASS: 24506 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths`) exit 0 | `gate-repository-hygiene.log` |
| canonical extension typecheck (`tsc --noEmit`, apps/vscode) | exit 0, no diagnostics | `gate-extension-typecheck.log` |
| focused/policy/parent tests | 5 files, 71 passed (17 integrity + 8 tool + 37 policy + 8 new protection + 1 observation) | `gate-focused-and-policy.log` |
| frozen 30-row roster | 30 passed (22 allow / 8 ask) | `w4-frozen-30-row-roster.log` |
| AA-02 / AA-03 regressions | 74 passed | `gate-aa02-aa03-regressions.log` |
| successor formal producer | PASS: 25 verified / 0 errors / 0 timeouts / audit 0 / no-bypass CLEAN / roster complete / predecessors unchanged | `aa0502c2-formal-verify.log`, `aa0502c2-formal-verify-receipt.json` |
| executed oracle + comparator | PASS (11/11 rows, 88 fields, 0 mismatches, 5/5 sensitivity, unperturbed clean, 22 unobserved) | `aa0502c2-correspondence.log`, `aa0502c2-correspondence-receipt.json` |
