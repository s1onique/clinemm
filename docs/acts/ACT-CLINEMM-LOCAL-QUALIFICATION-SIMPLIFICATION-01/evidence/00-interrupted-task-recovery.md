# 00 — Interrupted-work recovery (W0)

ACT: `ACT-CLINEMM-LOCAL-QUALIFICATION-SIMPLIFICATION-01` (LQS-01)
Superseded direction: `ACT-CLINEMM-QUALIFICATION-TRUST-BOUNDARY-RECON-01` (QTB-01)

## Recovery entry identity

| Fact | Value |
| --- | --- |
| `RECOVERY_ENTRY_HEAD` | `5877859890cfd9dc2f664b023fcb4230b6b8e5fc` |
| `CURRENT_BRANCH` | `main` |
| `ABORTED_TASK_COMMIT_RANGE` | **empty** — QTB-01 produced no commit; HEAD was unchanged through the interrupted task |
| `git diff --stat` / `git diff --cached --stat` | empty |
| `git diff --name-status` / `git diff --cached --name-status` | empty |
| `POST_RECOVERY_HEAD` | `5877859890cfd9dc2f664b023fcb4230b6b8e5fc` |

QTB-01 left **no tracked and no staged change**. Recovery was therefore bounded to
untracked residue; no history rewrite and no compensating revert was required.

## Attribution of residue

| Path | Class | Hash (sha256) |
| --- | --- | --- |
| `.factory/evidence/ACT-CLINEMM-QUALIFICATION-TRUST-BOUNDARY-RECON-01/w0w1-observations.json` | `QTB01_ABORTED_UNTRACKED_ARTIFACT` | `e9740329b0371f457252ddf64093cafeb666d3fa6967955c7a9f21ac5958bd67` |
| `.factory/evidence/ACT-CLINEMM-QUALIFICATION-TRUST-BOUNDARY-RECON-01/workspace-scoped.sbpl` | `QTB01_ABORTED_UNTRACKED_ARTIFACT` | `e60e60d5db62688dc91d3b8c885c095bbc186f2af5b7a7920b878ef615a2c448` |
| `apps/vscode/src/sdk/__tests__/qtb01-w0w1-sandbox-inventory.probe.test.ts` | `QTB01_TEMPORARY_INSTRUMENTATION` | `0b11361f32d0912434df12242878a69726e34b8f917ee2a39319f89ebbcd9930` |

Other classified state:

- `stash@{0} SEP01-baseline-vscode` → `PROTECTED_PREEXISTING_CHANGE` — **conserved, unmodified**.
- Worktree registration `/private/tmp/sep01c01-baseline` (directory absent, `prunable`) →
  `UNRELATED_CHANGE` (SEP01-C01 residue, predates QTB-01) — **deliberately left alone**; W0
  authorizes only QTB-01 cleanup.
- `ABORTED_ACTIVE_JOBS` → **NONE**. `ps` for `sep01|qtb01|qualification-trust` returned empty.
- `ABORTED_TEMPORARY_WORKSPACES` → **NONE remaining**. The probe workspace recorded in the
  observations (`/private/var/folders/…/clinemm-sandbox-temp-apOlg6/qtb01-ws-pJV5jF`) no longer
  exists; `mkdtemp` cleanup had already reaped it.
- No ACT document or epic-board entry for QTB-01 exists in the working tree, and **no canonical
  ledger record for QTB-01 exists** (`leamas ledger list` has no QTB-01 item). Its engineering
  direction is superseded; nothing was fabricated as closure.

## Preservation before removal

`RECOVERY_PATCH_PATH=/private/tmp/lqs01-qtb01-recovery/qtb01-untracked-artifacts.tar.gz`
`RECOVERY_PATCH_SHA256=77613a829ff2b5d7ae8a2a2f8d4f62ae40e69c3f3dd118632af6b3c22adb2191`

Location deviation, disclosed: the preferred outside-tree locations were **not writable** in
this sandbox (`$HOME` and the session-owned evidence directory both returned `Operation not
permitted` on `mkdir`). `/private/tmp` is writable and is outside the working tree, so the
archive lives there. Durable in-repository copies were then committed under
`evidence/recovered/` in this ACT directory, with hashes re-verified equal to that manifest.

## Cleanup actually performed

- `rm` of exactly the three attributed paths above (no `reset`, no `clean`, no `restore`, no
  `checkout -- .`, no `stash pop`).
- Removal of the now-empty `ACT-CLINEMM-QUALIFICATION-TRUST-BOUNDARY-RECON-01` evidence
  directory.
- No dependency directory, build cache, ignored directory, fixture, stash or unrelated change
  was touched; no ignored-directory sweep was performed.

## W0 gate

```text
ABORTED_TASK_CHANGES_INVENTORIED=YES
RECOVERY_PATCH_PRESERVED=YES
ABANDONED_PRODUCTION_CHANGES_REMOVED=NONE          (QTB-01 committed/modified no production file)
ABANDONED_TEMPORARY_INSTRUMENTATION_REMOVED=YES
ABANDONED_JOBS_SETTLED=NONE
ABANDONED_WORKSPACES_CLEANED=NONE                  (already reaped)
PROTECTED_STASHES_CONSERVED=YES
OPERATOR_FIXTURES_CONSERVED=YES
UNRELATED_CHANGES_CONSERVED=YES
UNEXPLAINED_TRACKED_DIRT=NONE
POST_RECOVERY_WORKTREE_STATE=clean (only this ACT's new files, committed with the ACT)
```

A recovered finding worth keeping: the QTB-01 probe independently recorded that the
**default command composition on this host fails to spawn** —
`{"state":"spawn_failed","signal":"sandbox-unavailable: opt-in seatbelt-experimental but no
backend resolved"}`. That fact is why every `CommandJobManager`-driving suite in this
repository sets `CLINEMM_EXPERIMENTAL_SANDBOX=off`, and it materialised as a real failure in
the first LQS-01 run (see `01-local-qualification-and-conservation.md`).
