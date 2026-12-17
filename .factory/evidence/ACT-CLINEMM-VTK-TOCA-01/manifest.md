# ACT-CLINEMM-VTK-TOCA-01 — Evidence Manifest

ACT_ID: ACT-CLINEMM-VTK-TOCA-01 — Terminal Authority Formal Composition Qualification
Evidence root: `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01/`

## Source identity

- ENTRY_HEAD: `392fb03cbdc0c1cfc0641ba484e5e931401f0cf8`
- ENTRY_TREE: `e96671df6cbae68c7fb131f8773d440499fc1e42`
- QUALIFICATION_SUBJECT_HEAD: `0ec99832fa35a2695d979cae2eaa749c1e29171a`
- QUALIFICATION_SUBJECT_TREE: `caaa947cb7e76cac7cb4d266998826b673f790e5`
- Protected stashes preserved (untouched): `cb839fdfc7e47df720c924c98b9ec6a744b0226d`,
  `7e501263a5a52a1793458e4d273ab29f9622461d`
- Evidence-only closure commit: recorded by `git log` (this manifest + receipts + SHA-256SUMS only).

## Formal model identity and toolchain

- Model SHA-256: `70f86bca326f212bf459bc1064e1a053df549bc1fc075218c03336e7b1ae5335`
- Harness: `tools/formal-verification/verification/vtk_toca.execution-harness.dfy`
- Gate: `tools/formal-verification/verification/vtk_toca.formal-verify.ts`
- Dafny: `4.11.0.0` (`/run/current-system/sw/bin/dafny`)

## Files

- `recon.md` — W0 source identity, ancestry reconciliation, predecessor inventory, seams, VTK tooling.
- `contract-map.md` — event → producer → source symbol → guard → postcondition → correspondence.
- `assumptions.md` — trust boundary, environmental assumptions, unsupported paths, liveness scope.
- `experiment-matrix.md` — gate matrix Q01–Q15 with honest status classes.
- `terminal-report.md` — theorem-by-theorem results, disposition D2, exact reopen condition.
- `formal-verify-receipt.txt` — `VTK_TOCA_FORMAL_VERIFY=PASS` receipt (model hash, verified=52,
  errors=0, audit 0, harness exact, negative control DETECTED).
- `formal-verify.log` — raw formal-verify gate log and executed harness rows.
- `receipt-toca-predecessor-witnesses-vitest.log` — fresh predecessor production-seam replay
  (4 files, 38/38 passed, exit 0) on the qualification subject.
- `receipt-toca-hygiene.log` — `bun run verify:repository-hygiene` PASS, exit 0.
- `receipt-toca-typecheck.log` — `cd apps/vscode && bun run check-types` EXIT=0.
- `SHA-256SUMS` — sha256 over every file in this directory except itself; verified with `-c`.

## Evidence limitations

- Terminal disposition: **D2 VTK_TOCA_FORMAL_CORE_QUALIFIED_CORRESPONDENCE_PARTIAL**.
- NOT EXECUTED: TOCA-specific C01–C12 correspondence harness; M01–M13 mutants; canonical VTK gate
  registration (Q09/Q10); full regression/VTK gate suite (Q13).
- No production runtime delta; no live/packaging claims.
