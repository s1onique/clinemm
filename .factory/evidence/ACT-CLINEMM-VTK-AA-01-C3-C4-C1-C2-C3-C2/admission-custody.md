# W0 pointer — Admission, custody and predecessor conservation

ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2 (Independent Pending Conservation Qualification)

- Branch `main`; active git operation: none.
- `ENTRY_HEAD` = `ddd15ca725ba7bdb29746e1ae89e3daccaa978ba` (conserved predecessor final HEAD; tree measured below).
- Tracked worktree clean at admission (`git status --porcelain --untracked-files=no` empty).
- Protected stash preserved: `stash@{0} On main: SEP01-baseline-vscode` (untouched; no pop/reset/push).
- Two pre-existing prunable detached worktrees left intact (no global prune):
  `/private/tmp/acos-base-0f9` @ `0f9ef44c7`, `/private/tmp/wt-bjcc04c1` @ `1381f4118`.

## Predecessor conservation (not repeated)

- Predecessor evidence root `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1/`
  present with its 13-entry manifest (`SHA-256SUMS`), verified by actual bytes at admission.
- Accepted predecessor subject: rebased W0 `529fa1bd6d2bb27e2aab1d3e666dc5a85278f2bb`; test subject
  `17c813305`/`9c42c97d` reconciled by committed relevant blob equivalence; corrected evidence HEAD
  `ddd15ca725ba7bdb29746e1ae89e3daccaa978ba` / tree `09c60dfdadc0027d4b3657746c81a504100a7daf`.
- Previous 10/10 authentic queue suite conserved (two test-side files, no production delta);
  CB-1 applicability (no deferred marker) and CB-2 actual deferred-continuation RELEASE /
  containment REFUSAL conserved (the released marker is `deferredContinuation`).
- Q12/Q13 and identity/revocation evidence conserved. Paired UI expansion, canonical final gate
  and earlier mutation/proof gates were NOT re-run (out of this host-only checkpoint's scope).

## Frozen model

- `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
  sha256 = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` — matches the
  required frozen model; no model edit, no reproof.

## Subject commits of this ACT

| Commit | Role | HEAD | TREE |
| --- | --- | --- | --- |
| 1 | witness (test-side only) | `36038deea02fa56e39b1253df515b289a3940336` | `b7b23b4dd8550bb7b97857b6f76931e2405e92c0` |
| 2 | RP-08 map disposition | see `map-and-gate-status.md` | see `map-and-gate-status.md` |
| 3 | evidence-only | recorded in the final report | recorded in the final report |

No production source was modified. The only witness-side delta is
`apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`
(ordered observation log on `makeAuthenticHost` + the RP08-1/RP08-2 cases).
