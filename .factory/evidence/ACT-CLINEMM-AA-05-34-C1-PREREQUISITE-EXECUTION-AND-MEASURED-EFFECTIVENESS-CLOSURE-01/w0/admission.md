# AA-05-34-C1 — W0 admission (compact record)

ACT: `ACT-CLINEMM-AA-05-34-C1-PREREQUISITE-EXECUTION-AND-MEASURED-EFFECTIVENESS-CLOSURE-01`
Date: 2026-12-27

## Subject

| Fact | Value |
| --- | --- |
| Authorized checkout | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| ENTRY HEAD | `4ba028daffbf8212abebad606e3aa89e50c14b0f` |
| ENTRY tree | `b513b2fbef77b00f81463a88204e4979aa5a6358` |
| Tracked status at admission | clean (`git status --short` empty) |
| Predecessor subject named in the ACT | `bfdb8b97f1babec6fc6c7401fa93540d9d336da1` / tree `987857ce7586df6ae54a3d025f6229a3e12112f9` |

HEAD **drifted** from the predecessor subject. The ACT authorizes exactly this
case: "If HEAD drifted, verify frozen blobs and inspect only relevant changed
seam; rebind the subject when justified." The relevant seam was inspected
directly on the current checkout (`apps/vscode/src/sdk/toolchain-verification-producer.ts`,
`apps/vscode/src/sdk/vscode-run-commands-tool.ts`); both carried the unchanged
five-identity closure at admission. Subject rebound to the ENTRY HEAD above.

## Frozen ledgers

| Role | Path under `.factory/evidence/` | Expected SHA-256 | Observed |
| --- | --- | --- | --- |
| Prefix (103 rows) | `ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01/w0/workload-ledger.json` | `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d` | **MATCH** (`sha256sum`) |
| Parent corpus (108 rows) | `ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` | **NOT PRESENT IN THIS AUTHORIZED WORKSPACE** |

The AA-05-34 parent evidence directory does not exist in the working tree, is
absent from every tracked path of this repository, and has no history
(`git log --all -- <path>` is empty). The preparation note states the
predecessor evidence was inspected on a *different* checkout
(`clinemm-review`, commit `6d998f37…`), which is **outside the operator-authorized
workspace for this ACT** (`clinemm`). Reading it was explicitly refused by the
operator ("Use clinemm not clinemm-review"), so no read was attempted further.

Consequence, recorded honestly rather than fabricated:

- the 108-row parent ledger and its `w4/SHA256SUMS` 8/8 entries are
  `NOT_AVAILABLE_IN_AUTHORIZED_WORKSPACE`; they were **not** modified, recreated,
  appended to, or regenerated;
- `CORPUS_DELTA = NONE` holds by **non-mutation**: no ledger was written, no row
  added, no outcome reclassified, no exclusion roster or historical wait changed;
- the 103-row prefix ledger, which *is* in the authorized workspace, matches its
  frozen digest byte-for-byte and remains untouched.

The ACT's own admission rule is "Admission blocker only for material custody
violation, not historical prose SHA." No custody violation was observed: the
working tree was clean, no protected stash or foreign worktree was disturbed, and
the one frozen artifact present in scope matched. The parent corpus is an
availability gap, not a mismatch, and is carried to the terminal report as an
explicit residual.

## Custody observations at admission

- `git worktree list` — the authorized root is the primary worktree; 15 prunable
  detached worktrees remain listed from prior ACTs (untouched).
- Operation markers (`MERGE_HEAD`, `REBASE_HEAD`, `BISECT_LOG`, `rebase-merge`,
  `rebase-apply`) — none present.
- `git stash list` — no entry observed for the authorized worktree.
- Bounded custody tools (`inspect_git`, `list_repository_files`) returned
  `authority_unbound` in this session; facts were obtained from ordinary
  single-command read-only git invocations instead. No composed shell request
  was retried after the policy refusal; each fact came from one plain command.

## Environment facts recorded (not a readiness claim)

- `bun` is not on the default `PATH` of this host shell; the operator-supplied
  interpreter path `~/.bun/bin/bun` resolves and was used.
- `dafny` was **not** invoked in this cycle. No installed-artifact identity is
  bound. Installed artifact = UNBOUND.
