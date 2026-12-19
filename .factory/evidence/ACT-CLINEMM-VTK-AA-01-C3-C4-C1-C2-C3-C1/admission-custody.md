# W0 pointer — Admission, custody and predecessor conservation (carried forward, not repeated)

ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C1 (Real Completion Barrier Witness)

- Branch `main`; active git operation: none. `ENTRY_HEAD` = `529fa1bd6d2bb27e2aab1d3e666dc5a85278f2bb`,
  `ENTRY_TREE` = `47800594eda5c7200ac9952a2b1d07a1c35c4c7a`.
- Tracked worktree clean at admission (`git status --porcelain --untracked-files=no` empty).
- Protected stash preserved: `stash@{0} On main: SEP01-baseline-vscode` (untouched; no pop/reset/push).
- Two pre-existing prunable detached worktrees left intact (no global prune):
  `/private/tmp/acos-base-0f9` @ `0f9ef44c7`, `/private/tmp/wt-bjcc04c1` @ `1381f4118`.
- Predecessor evidence (not repeated): `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3/`
  W0 admitted C3-D6 (W0 only). Its baseline set (authentic queue 8/8, canonical gate 125/125,
  paired projection/emitter 4+10 with 5 negatives each, typecheck/hygiene) is conserved and was NOT
  re-run for this test-only checkpoint, per the ACT ("No repeat broad baseline campaign").
- Frozen model conserved: `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
  sha256 = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (matches required; no model edit).
- Source unchanged since the accepted predecessor: no production delta in this ACT (see
  `source-to-witness-map.md` §Source delta).

## Environment custody note (honest)

One mistyped absolute path (`/Volumes/UserData/Projects/SPbNIX/...` — missing the `Users/chistyakov`
segment) was written by an editor call during this ACT, creating ONE stray file OUTSIDE the
repository at
`/Volumes/UserData/Projects/SPbNIX/clinemm-fourth/apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts`.
Removal was refused by the host (`rm: Operation not permitted`). The stray path is outside the
repository and outside the evidence manifest; nothing inside the repository was affected. The
intended edit was re-applied to the correct path
(`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/...`).
