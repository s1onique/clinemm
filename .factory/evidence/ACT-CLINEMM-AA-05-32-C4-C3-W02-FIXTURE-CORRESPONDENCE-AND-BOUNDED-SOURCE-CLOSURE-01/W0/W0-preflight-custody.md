# W0 — custody preflight and freeze

ACT: ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01
Date: 2026-12-27
Checkout: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
PRODUCTION_DELTA=NONE

## 1. Actual entry custody (measured)

| Fact | Measured value |
| --- | --- |
| ENTRY_HEAD | `379477b7e20e6d106070fb42c72270dd6a20b556` |
| ENTRY tree | `612c5bfb3b4875f46613b53a02052c62b46427ce` |
| Branch | `main` |
| origin (fetch/push) | `git@github.com:s1onique/clinemm.git` |
| upstream remote (unrelated) | `https://github.com/cline/cline.git` |
| `git status --short` | empty (no tracked dirt, no untracked files) |
| Git operation state | none — no `MERGE_HEAD` / `REBASE_HEAD` / `CHERRY_PICK_HEAD` / `BISECT_LOG` / `rebase-*` / `sequencer` / `index.lock` |
| Protected stashes | `stash@{0}: On main: daf01-wip`; `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` (both preserved, unmutated) |
| Registered worktrees | 16 (primary + 15 detached/prunable `/private/tmp/*`); primary worktree is this checkout at `379477b7e [main]` |

Entry HEAD and tree match the drafting reference exactly, so the drafting floor is satisfied with no
ancestry/byte-identity argument required.

Recent first-parent chain (measured):

```
379477b7e ACT-CLINEMM-AA-05-32-C4-C2-W02: reseal evidence and subject bytes after witness typecheck fix
1931e3cdb ACT-CLINEMM-AA-05-32-C4-C2-W02: fix PanelManagerInput key names in manager integrity witness (extension typecheck)
3eb6b7766 ACT-CLINEMM-AA-05-32-C4-C2-W02: seal ACT-owned evidence and subject bytes
3da960755 ACT-CLINEMM-AA-05-32-C4-C2-W02: additive manager integrity + approval composition witnesses, residual formal model, evidence
8b472157f ESPC-03-C1-C14-C2 W4: accepted successor and sealed ACT evidence
```

This matches the declared C4-C2 integrated chain `3da960755 → 3eb6b7766 → 1931e3cdb → 379477b7e` on ACT base `8b472157f`.
No incompatible protected subject; no HALT condition.

## 2. Predecessor SHA256SUMS verification

All three predecessor manifests were verified with `shasum -a 256 -c <manifest> --quiet`, each exiting 0:

| Predecessor manifest | Declared entries | Measured entries (lines) | Distinct paths | Verification |
| --- | --- | --- | --- | --- |
| C4 W5 `ACT-CLINEMM-AA-05-32-C4-W02-.../W5/SHA256SUMS` | 31 | **36** | 36 (0 duplicates) | exit 0, all 36 match committed bytes |
| C4-C1 W5 `ACT-CLINEMM-AA-05-32-C4-C1-W02-.../W5/SHA256SUMS` | 12 | **12** | 12 | exit 0 |
| C4-C2 W5 `ACT-CLINEMM-AA-05-32-C4-C2-W02-.../W5/SHA256SUMS` | 15 | **15** | 15 | exit 0 |

Reporting deviation (measured, not laundered): the C4 W5 manifest holds **36** entries, not the 31 named in the ACT
drafting reference. Its git history shows exactly two touches (`ddc37beed` initial seal, `9b86bbb8a` "W5: gate records
and refreshed SHA256SUMS"), so this is the historical C4 seal as committed; the 36-vs-31 delta is a drafting-reference
counting difference over the same immutable predecessor manifest. No predecessor file was modified.

## 3. Frozen C4-C2 subject blobs (measured SHA-256)

| Subject | Expected | Measured | Match |
| --- | --- | --- | --- |
| `apps/vscode/src/sdk/aa0532c4c2.w02-manager-integrity.witness.test.ts` | `299a1fdf4306eba8456970846d2783d68677d7ed8b1f504eaba63a2673d57e93` | `299a1fdf4306eba8456970846d2783d68677d7ed8b1f504eaba63a2673d57e93` | yes |
| `apps/vscode/src/sdk/aa0532c4c2.w02-approval-composition.witness.test.ts` | `a8ebc481ff44b0c7a0b0c9b2d535a22c2de8cab9c021d90fb8a887a87e56a8e6` | `a8ebc481ff44b0c7a0b0c9b2d535a22c2de8cab9c021d90fb8a887a87e56a8e6` | yes |
| `tools/formal-verification/verification/aa0532c4c2.w02-residual-composition.dfy` | `45b97119a28927e3fe62e56c4ec172c3230345510d63f8c0aca8dfccee752c39` | `45b97119a28927e3fe62e56c4ec172c3230345510d63f8c0aca8dfccee752c39` | yes |
| `tools/formal-verification/verification/aa0532c4c2.correspondence-harness.dfy` | `be06f8e34f04387a48037ce5f7436277530915c904678363d687bb5fe998adba` | `be06f8e34f04387a48037ce5f7436277530915c904678363d687bb5fe998adba` | yes |

## 4. Frozen 98-key workload ledger

| Fact | Value |
| --- | --- |
| Ledger path | `.factory/evidence/ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01/w0/workload-ledger.json` |
| Measured SHA-256 | `3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727` |
| Expected SHA-256 | `3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727` |
| Match | yes |
| Frozen denominator | 98 (row_count 98, distinct_keys 98, row_keys_unique true) |

The historical 98-key corpus is a frozen denominator, not an execution count.

## 5. Toolchain preflight (measured, no substitution, no PATH scan)

| Tool | Route used | Measured |
| --- | --- | --- |
| Dafny | `dafny --version` | `4.11.0` — pinned pin satisfied |
| Python | `python3 --version` | `Python 3.12.14` |
| Biome | `ls apps/vscode/node_modules/.bin/biome` | present (incumbent VS Code package executable) |
| `node` | `node --version` | `zsh:1: command not found: node` |
| `bun` | `bun --version` | `zsh:1: command not found: bun` |

Runtime deviation recorded (not silently substituted): the repository declares Bun 1.4.2 and Node >= 22. Neither `node`
nor `bun` is resolvable on the PATH of this shell. No environment provisioning was attempted and no PATH scan was
performed. Toolchain readiness for `node`/`bun` remains UNKNOWN from this observation; qualification work therefore
proceeds only through routes actually measured as available (Dafny 4.11.0, python3 3.12.14, the incumbent
`apps/vscode/node_modules/.bin/biome` executable and incumbent Vitest route), and any gate requiring `bun`/`node` is
reported with its actual measured outcome rather than a substituted PASS.

## 6. Scope admission

- Allowed: additive ACT-owned witnesses, residual formal/domain harnesses, tiny runner/comparator/mutation scripts, and
  evidence under this ACT's own evidence directory.
- Forbidden: predecessor edit, production/configuration/gate/corpus edit, VSIX/package/install, GUI dogfood, native
  producer launch, push, permission expansion, session-evidence access.
- `A05_NATIVE_COMPOSED_ARTIFACT=OPEN/PARKED_OPERATOR_OWNED` from entry.
- Custody freeze complete. No HALT condition established at entry.

