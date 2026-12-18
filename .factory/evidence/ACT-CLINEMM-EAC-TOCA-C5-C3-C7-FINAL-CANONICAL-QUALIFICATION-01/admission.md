# W0 — ADMISSION (ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01)

## Entry identity (observed)

| Item | Value | Source |
| --- | --- | --- |
| ENTRY_HEAD | `6bee5b8ae5b0b0d9acf32379e823ba2690727ebb` | `git rev-parse HEAD` |
| ENTRY_TREE | `7aed1e7bbc8b32e461baa4b04f4687b365e3a89c` | `git rev-parse HEAD^{tree}` |
| Branch / upstream | `main` → `origin/main` | `git rev-parse --abbrev-ref HEAD` |
| Worktree (entry) | clean — `git status --porcelain --untracked-files=all` EMPTY | observed at admission |
| Stashes | 0 entries (`git for-each-ref refs/stash` empty; `git stash list` 0) | observed |
| Git-operation state | none: no rebase-merge/rebase-apply/MERGE_HEAD/CHERRY_PICK_HEAD, no `*.lock` | observed |
| Upstream | `origin/main` | observed |

Admission = **ADMITTED**. No unexpected tracked dirt, no untracked interference, no
git-operation state, no protected stash entries present.

### Predecessor ancestry (observed in `git log --oneline`)

The reported predecessor chain is present in the entry ancestry:

    6bee5b8ae  R06 pause-lifecycle correspondence closure (reported R06 closure commit)
    4ca3def8a  D05/D06/Q07 correspondence closure
    fce9d4653  D01/D03/Q08 correspondence closure
    3817ca65b  W1/W2/W3 canonical correspondence convergence
    25a24d3c6  C5-CORRECTION01 L07/R07 lifetime isolation + capture-failure repair
    6ff70d758  C5 reconcile canonical target with R04 model correction c7e68b88e
    4f024a1d7  C5-CORRECTION01 real SessionRuntime lifecycle correction (reported)
    9a686d8a0  C5-CORRECTION01 host admission correction (reported)
    a4192890b  C5 L05/L06/R05 production witness
    50208d6ad  C5 L05/R06-late production witness

### Predecessor manifest verification

`.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C6-R06-PAUSE-LIFECYCLE-CORRESPONDENCE-CLOSURE-01/SHA-256SUMS`
was checked with `shasum -a 256 -c SHA-256SUMS`: **all listed payloads OK** (exit 0).
Admitted as *historical* authority only; no predecessor PASS was recycled as
fresh evidence.

## Current canonical model identity (discovered, not copied)

| Item | Value |
| --- | --- |
| Model file | `tools/formal-verification/verification/vtk_toca.committed-handoff-settlement.dfy` |
| Measured SHA-256 | `c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d` |
| Registry constant | `TOCA_HANDOFF_MODEL_SHA` in `tools/formal-verification/gate/kernels.ts` = same digest |
| Registry verified count | `TOCA_HANDOFF_VERIFIED = 147` |
| Required declaration roster | `TOCA_HANDOFF_REQUIRED_ROWS` → `REQUIRED_DECLARATION_COUNT = 68` |
| Canonical target | `toca.committed-handoff-settlement` (`TOCA_COMMITTED_HANDOFF_TARGET`) |

Model file last touched by `c7e68b88e` (the accepted R04 model correction).

## Toolchain (observed; exact paths)

| Tool | Version | Path | Note |
| --- | --- | --- | --- |
| Nix | 2.34.8+1 | `/run/current-system/sw/bin/nix` | flake devshell NOT usable — see below |
| Dafny | **4.11.0** | `/run/current-system/sw/bin/dafny` | matches the pinned `DAFNY_VERSION=4.11.0` |
| Bun | 1.4.4 | `$HOME/.bun/bin/bun` | repo-pinned task runner family (workspace declares Bun 1.4.2; 1.4.4 used) |
| Node | v22.22.3 | `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` | Node >= 22 satisfied |
| Elm | 0.19.2 | `/opt/homebrew/bin/elm` | used only for the Elm vendor kernel build (F09) |

### Environment limitation (recorded honestly)

`nix develop path:./tools/formal-verification --command …` **fails** in this sandbox:

    error: executing SQLite statement 'insert or replace into Cache(...sourcePathToHash...)':
    attempt to write a readonly database
    (in '/Volumes/UserData/Users/chistyakov/.cache/nix/fetcher-cache-v4.sqlite')

The nix fetcher cache database is read-only (sandbox containment). The devshell's
pinned **Dafny 4.11.0 is available directly on the system PATH** and matches the
registry pin (`DAFNY_VERSION=4.11.0`), so the canonical gate/producers were executed
with `dafny` resolved from `/run/current-system/sw/bin/dafny`. This is an
environment substitution of *how the pinned binary is resolved*, not a toolchain
drift: the observed version equals the pinned version. No gate configuration was
edited.

## Canonical entry points (discovered)

- Gate entry point: `tools/formal-verification/qualify.sh` → `tools/formal-verification/gate/vtk-qualify.ts` (run by `bun`).
  - Target selection: `--target toca.committed-handoff-settlement`; adversarial: `--adversarial`.
  - Toca-handoff receipt path env: `TOCA_HANDOFF_RECEIPT_OUT`.
- Registry / acceptance: `tools/formal-verification/gate/kernels.ts`, `gate/vtk-qualify.ts`.
- Producers: `verification/vtk_toca.committed-handoff.formal-verify.ts`,
  `verification/vtk_toca.committed-handoff.correspondence.ts`,
  `verification/vtk_toca.committed-handoff.mutants.ts`, `verification/vtk_toca.committed-handoff.case-index.ts`.
- Composed witness: `apps/vscode/src/sdk/__tests__/committed-handoff-c5c3-c1.composed.witness.test.ts`.
- Witness config/project: `apps/vscode/vitest.config.c5c3c1.ts`, `apps/vscode/tsconfig.c5c3c1.json`.
- Evidence destination convention: `TOCA_EVIDENCE_OUT` (invocation-owned, FRESH, non-empty refused; frozen predecessor trees refused).

## Protected state preserved

Protected stashes (0 present), historical evidence roots and predecessor manifests were
left untouched. No pull, reset, rebase, pop, push or packaging was executed.

## Qualification subject identity

The worktree was clean at admission and no source/test/config/gate edit was made
during this ACT (see `qualification-matrix.md` F11). Therefore the frozen
qualification subject equals the entry identity:

    QUALIFICATION_SUBJECT_HEAD = 6bee5b8ae5b0b0d9acf32379e823ba2690727ebb
    QUALIFICATION_SUBJECT_TREE = 7aed1e7bbc8b32e461baa4b04f4687b365e3a89c
