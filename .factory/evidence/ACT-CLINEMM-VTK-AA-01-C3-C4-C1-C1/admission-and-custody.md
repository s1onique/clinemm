# Admission and predecessor custody

## Repository identity

- HEAD = 5c056ea5fb9fcdf0f797476a6b1a3c5727e03d4b
- TREE = 4bd03d0381f72fea3d5756847a3997a75d9f1901
- branch = main
- tracked worktree clean (0 porcelain changes); `git stash list` empty; no
  in-progress rebase/cherry-pick; prior merge metadata present (AUTO_MERGE,
  FETCH_HEAD, ORIG_HEAD) but no active operation.

## Predecessor reconciliation

- Checkpoint HEAD b6838a15c45e2020dd37bca442bc1d6b49b6d271 is not the current
  commit; entry tree 287b248dfc9cdda229f9652536902dd4d67b1840 is a historical
  commit in `git log`. No invented ancestry.
- No predecessor manifest exists for C3-C4 / C1; none fabricated.
- The two pre-existing untracked w3-probe directories (62 reported untracked
  files) are NOT present in this checkout. 0 untracked files found. Nothing was
  created or deleted under w3-probe.

## Frozen model

- tools/formal-verification/verification/aa01.auto-approval-authority.dfy
  SHA-256 = 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3
  (unchanged; no model edits made).

## Source conservation

- sdk-tool-policies.ts authoritative copy remained at
  sha256 3b9d6c34f0ec43105da94ffd2e29f25f9aee26f18c46a79c0709eebed55393ff
  before/during/after the isolated M-CAUSAL mutation.
- Owned temporary worktree `.worktrees/aa01c3c4-pm-q2mcausalrun1` was created
  and removed by the producer; `git worktree list` shows only the main checkout.

## Toolchain

- bun 1.3.14 at /opt/homebrew/bin/bun (repo expects bun@1.4.2 in packageManager;
  PATH default lacks bun/bunx — invoked via absolute path / PATH override).
- nix, dafny 4.11.0 present on PATH.
