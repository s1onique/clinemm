# W0 — custody, admission, route/grant matrix

## Custody (read-only inspection)

- repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`
- origin `s1onique/clinemm`; branch `main`
- ENTRY HEAD `57e518f463549c4fbbe511e328b8c4e9960413be`
- ENTRY tree `340bbea1853110c82e998c186824514b8ee262f7`
- worktree clean at ENTRY; 2 protected stashes, 15 prunable worktrees preserved
- no fetch / push / switch / reset / merge / rebase / stash mutation; no cleanup of foreign fixtures

## Predecessor conservation

- predecessor evidence manifest (`ACT-CLINEMM-AA-05-30-C2-C1-…/SHA256SUMS`) verified 12/12 OK on committed bytes
- `apps/vscode/src/sdk/sandbox-policy.ts` at ENTRY sha256 `037b20bdf8640c9b4113028337a7eae5ae02db6bc8e57d4ed07d9c74ed62e961`
  (C2-C1 final)
- AA-05-29 (90-key) and AA-05-31 (96-key) ledger corpora conserved byte-identically as present at ENTRY
- `AA0529_PUBLICATION = OPEN / PARKED` (unchanged; publisher stays parked)

## Effective ordinary command-route grants (traced from the real selection path)

`filterWorkspaceRootsForWritable` → `buildExperimentalReconCapability` → capability →
production profile generator `generateSeatbeltProfile` → `buildWriteRule`:

1. granted workspace roots (`writableRoots`)
2. capability `tempRoot`
3. `ALWAYS_WRITABLE_TEMP_SUBPATHS` — canonical `/tmp` (realpath `/private/tmp` on darwin)
4. always-writable literals (e.g. `/dev/null`)
5. Go build cache subpaths
6. approved toolchain cache / module-store roots
7. create-only roots
8. applicable later restrictions — the `readonlyRoots` deny is emitted LAST (last-match-wins)

**Conclusion (frozen):** a workspace-root list is NOT the effective grant set. `empty readonlyRoots` is NOT
alone proof of authority. A disjoint CONFIGURED workspace root does NOT establish a disjoint EFFECTIVE write
policy, because grants 2–7 are emitted independently of the workspace roots.

## Pinned toolchain

- Dafny **4.11.0** (verify, audit)
- test runner: `apps/vscode` vitest via `/Volumes/UserData/Users/chistyakov/.bun/bin/bunx`
- runtime: Bun 1.4.2, Node >= 22
