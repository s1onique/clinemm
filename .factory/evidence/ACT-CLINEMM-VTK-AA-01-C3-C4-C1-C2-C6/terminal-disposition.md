# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6 — terminal disposition (PARTIAL, C6-D6)

## Identity / custody
- Entry HEAD/TREE: `1458e47eeb14b750a8b06b9577a2a271dfc43d7e` / `29a55c8c6d31aca22d505e040b97fc4cda12c45e` (tracked clean).
- W1 commit: `31a779795f6f8131381898abcc45f01af3ddee53` / `be40a69b3adb96507fe5c2d67763d2cce58446b2`
  (witness + MKT evidence).
- Predecessor C5 SHA-256SUMS (131 entries) verified OK; protected stash `stash@{0}`
  `SEP01-baseline-vscode` preserved; foreign prunable worktrees untouched.
- Frozen model unchanged (no Dafny edit/reproof): `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`.

## Established in this session — SP-MKT-ROOT-DOWNSTREAM (W1)
New dedicated suite
`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c4-c1-c2-c6.sp-mkt-root-downstream.host.test.ts`
drives the MKT raw-root fallback through the REAL selected backend
`SeatbeltSandboxBackendExperimental.prepare` (real `canonicalizeSandboxRoot` +
real `generateSeatbeltProfile`) reached via the real `CommandJobManager.start`
→ controlled supervisor (no OS spawn). `4/4` passed, `0` skipped
(`MKT/mkt-report.json`, `MKT/mkt-run.log`).

| Case | Observed |
| --- | --- |
| MKT-D1 canonical positive | profile `(allow file-write-create (subpath <fixture root>))`; supervisor 1; `sandbox-exec` spawns 0 |
| MKT-D2 raw host fallback alias | collector realpath override throws (scoped, released at downstream boundary); raw alias retained (`RAW_HOST_GETCONF_ROOT`); REAL backend canonicalized the alias via real fs → profile rule binds independent canonical fixture root, NOT raw alias (`CANONICALIZED_AT_BACKEND`) |
| MKT-D3 unresolvable raw root | REAL backend `REFUSED_AT_BACKEND` (`canonicalization-failed` on `createOnlyRoot`); supervisors 0; `sandbox-exec` spawns 0 |
| MKT-D4 isolation | reviewed mktemp carries create-only root; neighbor + fresh later occurrence have none; forged metadata schema-refused (0 decisions) |

Local scope receipt `MKT/sp-mkt-root-downstream-receipt.json` validated ACCEPTED by
`MKT/sp-mkt-root-downstream-receipt.ts` (independently re-derives subject/source/report
digests); 11 negative controls rejected as expected (`MKT/negatives.log`,
`NEGATIVES_ALL_REJECTED=true`). `MKT/SHA-256SUMS` verified.

Distinction recorded: SDK-core `canonical-paths.ts` `realpathSync` is a separate
module instance from the apps/vscode collector mock, so the collector override is
scoped to the collector boundary and does NOT globally affect the real downstream
resolver. No native Seatbelt enforcement or OS execution is claimed.

## NOT established — remaining (C6-D6)
- `RP-03 (M03/M13/M21)` and `SP-P06-A2-A7-SCOPE` (W2) were NOT executed: the
  separate-authority source inventory, the adjacent controls, the A2 identity
  nonreuse/teardown and A7 host-fact provenance mappings, and the SP-P06 local
  receipt with its validator/negatives remain OUTSTANDING. RP-03 is NOT earned.
- W3 canonical gates (regression suite missing from C5, dedicated
  C5/identity/affected suites, apps/vscode lint incl. proto, check-types,
  repository hygiene) were NOT run in this session; the only executed gates are the
  dedicated C6 MKT suite plus its receipt validator/negatives.
- The 18 earned protection dispositions from C5 were preserved (untouched).
- RP-03 coverage map was NOT updated; no local count increment claimed (SP-MKT is a
  scope property, not a mutant kill).

## Counts / dispositions
- Local earned dispositions: 18 → preserved; SP-MKT-ROOT-DOWNSTREAM local scope
  property established; RP-03 still unearned.
- AA01 parent disposition: `D6 AUTO_APPROVAL_QUALIFICATION_INCOMPLETE`.
- `LIVE_STATUS=NOT_LIVE`, `ANALYZED_OS_COMMAND_EXECUTION=NOT_CLAIMED`,
  `NATIVE_SEATBELT_ENFORCEMENT=NOT_CLAIMED`, `VSIX_BUILT_OR_INSTALLED_BY_ACT=NO`.
- Protected stash and foreign worktrees preserved.

## Reopen condition
Proceed to W2 (RP-03 separate-authority source inventory + adjacent controls or a
concrete source finding; A2/A7 mappings; SP-P06-A2-A7-SCOPE local receipt) and W3
(canonical gates at a frozen committed subject), then the final machine-joined
canonical qualification. No new model changes or VSIX action here.
