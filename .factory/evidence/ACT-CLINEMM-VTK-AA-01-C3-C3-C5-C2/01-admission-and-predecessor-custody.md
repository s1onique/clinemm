# ACT-CLINEMM-VTK-AA-01-C3-C3-C5-C2 — admission and predecessor custody

Raw capture: `raw/01-admission-custody.txt` (2026-12-18T20:40:36Z).

## Entry identity
- ENTRY_HEAD = `3a06619ae38ebebb63687d7370ace9a538cf1163`
- ENTRY_TREE = `3f59b1db969fea6416cd589e3bd25c7a3d6bf0f0`
- branch = `main`; tracked worktree clean at admission; no active Git operation (`MERGE_HEAD`/`REBASE`/`CHERRY_PICK`/`BISECT`/`AM` absent).
- Protected stashes: `git stash list` is empty — no protected stash is present in this clone; nothing was touched or dropped.

## Predecessor reconciliation
| Object | Type | Result |
| --- | --- | --- |
| `25a8287a253f8d56d4beceb2b98ccbd8fd1a0dc4` (C5 entry) | commit | resolvable, ancestor of HEAD |
| `47c8b9f6d7f90736ff7719c9e052481ff7867b77` (C5 entry tree) | tree | resolvable |
| `88fa5a0b6029bc1d7d45fba3daa8e37a529f3467` (C5-C1 source/final) | commit | resolvable, ancestor of HEAD |
| `2e3be70daf11ff6f436cb0aa6db0a45c1fea80dc` (C5-C1 tree) | tree | resolvable |
| `5b572b7cba2c1d60503c52d3a958f20a0d763d3f` (earlier C5 checkpoint) | commit | NOT resolvable in this repository (`git cat-file` refuses) — recorded as unavailable, not reconstructed |
| `2729154df6dd5e5bb36b46a75addd30cbc3879ab` (earlier C5 evidence tree) | tree | NOT resolvable in this repository — recorded as unavailable, not reconstructed |

HEAD delta since C5-C1 (`git diff --stat 88fa5a0b6 HEAD`): evidence-only HAR-04 bundle
(14 files under a HAR evidence directory). No production source changed between C5-C1 and
ENTRY_HEAD.

Prior C5 evidence root `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C3-C5/` contains only its
W0/W1 checkpoint document. The C5-C1 evidence manifest is absent in this repository and is
NOT reconstructed; fresh execution of the C5-C1 suite in this pass supplies the current
subject evidence.

## Frozen formal model
- `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`
  SHA-256 = `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` (unchanged; never edited).

## Witness fixture and baseline
- Witness file: `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
  (existing fixture; X04/X14/T/MKT-1 rows retained).
- Baseline at ENTRY_HEAD: 24/24 PASS, EXIT=0 (`raw/02-c5-witness-baseline.log`).
