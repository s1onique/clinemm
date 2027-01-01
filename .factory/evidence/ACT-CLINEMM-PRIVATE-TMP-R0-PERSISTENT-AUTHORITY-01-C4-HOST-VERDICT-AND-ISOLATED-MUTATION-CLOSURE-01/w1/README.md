# W1 — raw executable evidence (C4, on the frozen qualifying input)

All raw files in this directory were produced in the ACTIVE checkout at the
committed qualifying input (header lines in each file record `head`/`tree`);
no mutation was applied to any source byte in this checkout.

| File | Command (cwd) | Exit | Observed |
| --- | --- | --- | --- |
| `c4-decisive-closure.out` | `bunx vitest run src/sdk/__tests__/act-clinemm-private-tmp-r0-persistent-authority01-c4.decisive-closure.test.ts` (apps/vscode) | 0 | **10 passed / 10** — the new C4 arms: E06-host ENABLE, E06-host DISABLE, E08-wire, E07-final, E09-adverse, E10, E11-next, E12-fixed, E13-bound (plus the harness self-arm). |
| `targeted-corpus-c4.out` | `bunx vitest run` over `src/sdk/__tests__/{c1.durable-revocation, c2-production-seam, c3.executable-qualification, act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host, c4.decisive-closure}` (apps/vscode) | 1 | **85 passed / 9 failed** across 5 files. All 9 failures are in the UNMODIFIED incumbent host file (`X14-1, X14-2, X14-2b, X14-2c, X14-4a, X14-4d, T01, T03, T04`) — the pre-existing operand-count baseline defect documented in `w4/correspondence-matrix-c4.md`. **Canonical T02 (`RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT`) PASSES**; canonical T04 fails at baseline for that same unrelated operand-count cause, which is why `E12-fixed` is the decisive F05/E12 witness. |
| `e14-webview-spec.out` | `bunx vitest run src/components/settings/sections/TemporaryExternalPathsSection.spec.tsx` (apps/vscode/webview-ui) | 1 | **14 passed / 4 failed (18)**. The 4 failures are the pre-existing baseline failures caused by the mocked `VSCodeButton`/`VSCodeTextField` not forwarding `data-testid`. All 7 incumbent P09 arms and all 3 new **E14-C4** arms PASS (REJECTED keeps the last confirmed value, COMMITTED shows the new value, independent timed row survives a rejected persistent toggle). |

## E-arm coverage summary (raw outputs above + `w2/` + `w4/correspondence-matrix-c4.md`)

- E01–E05: `c1.durable-revocation` suite in the corpus run — GREEN.
- E06: `E06-host ENABLE` / `E06-host DISABLE` — GREEN (real awaited `updateSettings`, `DurablePublicationError`, unchanged durable bytes, zero `postStateToWebview`, no replay).
- E07: `E07-final` — GREEN (final verdict ALLOW past 24h vs ASK when absent).
- E08: `E08-wire` — GREEN (generated `UpdateSettingsRequestCli` encode→decode→`updateSettingsCli`, absent/false/true + conservation + failure arm).
- E09: `E09-adverse` — GREEN (prefix sibling + symlink escape ASK; inside root ALLOW).
- E10: `E10` — GREEN (eligible R0 ALLOW, contained non-R0 ASK, `cancel_command` not auto-admitted).
- E11: `E11-next` — GREEN (next-occurrence revoke, timed lease preserved).
- E12: `E12-fixed` — GREEN (exactly one pre-await durable read, writer flips flag during await, next invocation re-reads).
- E13: `E13-bound` — GREEN (exact 24h ACTIVE vs +1ms INACTIVE at final policy) + canonical T02 GREEN.
- E14: `E14-C4` ×3 — GREEN (confirmed-state contract).
- E15: gates in `w4/` — repository-hygiene PASS, extension typecheck PASS; baseline failures reconciled and distinguished.

## Honest limitations

- Evidence class REAL_PRODUCTION_SEAM + SYNTHETIC_REAL fixtures; no
  installed-extension, OS Seatbelt or power-loss claim; E14 is component-level
  with an explicitly identified join to the E06/E07 host payload, not an
  end-to-end live claim.
- Canonical T04 remains RED at the untouched incumbent baseline for the
  unrelated operand-count cause; the F05/E12 closure rests on `E12-fixed`.
- The isolated mutation campaign (M01–M14) is BLOCKED and NOT EXECUTED
  (`w3/isolation-attempt.md`); no isolated-kill claim is made from W1.
