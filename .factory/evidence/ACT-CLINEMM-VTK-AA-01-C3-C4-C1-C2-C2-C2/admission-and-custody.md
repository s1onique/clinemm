# ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 — W0 admission and custody

- ACT: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 (Rejection Terminality and Fresh Occurrence Qualification)
- Issued: 2026-12-19
- Branch: `main`
- ENTRY_HEAD: `31270ae6f5c62b1386343e8cd1473356f0f3b90d`
- ENTRY_TREE: `c57729762f38d82523ef874209aa8988d4ca6ed2`
- Tracked working tree at admission: CLEAN (only untracked predecessor evidence roots under `.factory/evidence/`)
- Active Git operation: none (no MERGE_HEAD / REBASE / CHERRY_PICK_HEAD / BISECT_LOG / REVERT_HEAD)
- No checkout / reset / pop / push of protected state was performed.

## Predecessor (C3-C4-C1-C2-C2-C1, RP-09) custody

Accepted predecessor subject identities reconciled against committed blob identity:

- load-binding/mutant implementation: `6cb719d755530a1f71550781006cf35fe0379bda` / `3beb3bc630cd5984b22e0699633228eb6d85271e`
- coverage-map update: `760d32c2…` / `02e2c043…`
- evidence final: `31270ae6f5c62b1386343e8cd1473356f0f3b90d` / `c57729762f38d82523ef874209aa8988d4ca6ed2`

Predecessor evidence root `.factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1/` preserved unchanged.
Predecessor `SHA-256SUMS` verified against actual bytes: 19/19 OK (0 mismatches).
Historic RP-09 receipts (m09run1) and their scoped replay remain immutable; no historical receipt was relabelled as a fresh run.

## Protected state

- Protected stash preserved: `stash@{0}: On main: SEP01-baseline-vscode` (not popped, not inspected for mutation)
- Unrelated prunable worktrees preserved: `/private/tmp/acos-base-0f9` (HEAD 0f9ef44c…), `/private/tmp/wt-bjcc04c1` (HEAD 1381f411…) — NOT owned by this ACT; no global prune performed.
- Frozen model `tools/formal-verification/verification/aa01.auto-approval-authority.dfy`:
  SHA-256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3` — unchanged at every phase of this ACT.

## Contract read at admission

`tools/formal-verification/verification/aa01c3c4c1.required-coverage.ts`:

- RP-11-NO-SETTLEMENT-REVIVAL → proof families `M11`, `M12`, `abstractExclusionPermitted: false`
- RP-12-STABLE-KEY-SUBSTITUTION → proof family `M16`, `abstractExclusionPermitted: false`
- RP-14-FRESH-OCCURRENCE-ADMISSIBLE → proof family `M20b`, `abstractExclusionPermitted: false`
- Permitted disposition enum: `KILLED_CONCRETE_MUTANT | VERIFIED_ACTUAL_GUARD | ABSTRACT_ONLY_EXCLUSION | NOT_ESTABLISHED`

The required protection set was not weakened; no protection ID was deleted or duplicated.
