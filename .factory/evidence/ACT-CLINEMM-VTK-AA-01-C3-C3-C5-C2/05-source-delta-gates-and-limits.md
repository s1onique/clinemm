# ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2 — source delta, gates and limits

## Qualification subject
- ENTRY_HEAD = `3a06619ae38ebebb63687d7370ace9a538cf1163` / TREE `3f59b1db969fea6416cd589e3bd25c7a3d6bf0f0`
- QUALIFICATION_SUBJECT_HEAD = `0f8e4d04aaa55056f8188002fffb42a65483e163` / TREE `52f32cc4a635e1b9fe21a1e456de9e584636fac3`
- SOURCE_DELTA = exactly one file, test-only:
  `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
  (+X04/X14/T/MKT/S rows; no production source, no model, no VSIX).
- Frozen model SHA-256 conserved = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`.
- Evidence commit is an evidence-only successor under
  `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2/`; it preserves the subject source
  blob by reference (`git diff --name-only SUBJ..FINAL` lists only evidence paths).

## Gate results (raw logs in `raw/`)
| Gate | Log | Result |
| --- | --- | --- |
| C5 witness suite (24→47 tests) | `raw/04-c5-witness-final.log` | 47/47 PASS, EXIT=0 |
| Incumbent seatbelt/mktemp/policy/parser/revocation/timing | `raw/05-incumbent-seatbelt-policy-policy-seams.log` | 10 files, 151/151 PASS, EXIT=0 |
| Manager/e01/response/approval-lifecycle batch | `raw/10-incumbent-manager-e01-and-response.log` | 77 passed, 2 pre-existing env failures (recorded in 04-red-green-and-guards.md) |
| C4-C1 queue config | `raw/11-c4-c1-queue-config.log` | 8/8 PASS, EXIT=0 |
| Core command-policy | `raw/03-core-command-policy.log` | 1052 passed, 65 skipped, 2 pre-existing incumbent failures |
| `bun run verify:repository-hygiene` (root) | `raw/06-gate-repository-hygiene.log` | PASS, 19934 tracked paths, EXIT=0 |
| `bun run lint` (biome + proto-lint) | `raw/07-gate-lint.log` | PASS, 2804 files, EXIT=0 |
| `bun x tsc --noEmit` (apps/vscode) | `raw/08-gate-tsc.log` | PASS, EXIT=0 |
| `bun run check-types` (apps/vscode) | `raw/09-gate-check-types.log` | PASS, EXIT=0 |

## Authority identity and count summary
- Policy allow is distinct from SDK admission, manager start, backend prepare and
  controlled supervisor call.
- S01/S01b/S04b/S04c-S04d each: 1 SDK admission; per-row manager/prepare/supervisor counts
  as in `02-row-matrix.md`.
- S02: 1 admission, 1 start, 0 prepare, 0 supervisor (seatbelt-required-but-unavailable).
- S03a: 1 admission, 0 prepare, 0 supervisor (no backend resolved).
- S03b: 1 admission, 1 prepare, 0 supervisor (sandbox-prepare-failed); positive control 1/1/1.
- S04a: 0 decisions, 0 admissions, 0 start, 0 prepare, 0 supervisor.
- S04d: 1 admission, 2 starts, 2 prepares, 2 supervisors; createOnlyRoots only on mktemp.

## Limits / non-claims
- No OS process was spawned; the controlled supervisor (`spawnFactory`) is NOT an OS spawn.
- Controlled backend `prepare` is NOT proof of Darwin native Seatbelt enforcement properties.
- No VSIX was built, installed or launched; no UI interaction.
- No real model edit; frozen model bytes unchanged.
- `PROTECTED_STASHES_CONSERVED`: verified by observation that `git stash list` is empty at
  admission and at final check; no stash was created, dropped or modified.
- LIVE_STATUS = NOT_LIVE; ACTUAL_OS_PROCESS_EXECUTION = NOT_CLAIMED;
  NATIVE_SEATBELT_ENFORCEMENT = NOT_CLAIMED.
- Host oracle receipts (repository-hygiene / extension-typecheck verification) are
  requested against the committed subject after this evidence commit; any receipt created
  after this manifest is reported in the ledger attestation and terminal block, never
  claimed to be inside this manifest.
