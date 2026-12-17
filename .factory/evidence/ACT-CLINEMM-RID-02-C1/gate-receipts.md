# Executable gate receipts (against committed source 86631b6db / tree 34c40f91)

- core vitest (RID-02 + codec + orchestrator + c1 test/host/matrix/runtime + message-builder + compaction.stagnation-delivery): 9 files, 191 tests passed.
- agents vitest (stagnation recovery01/progress-controls01/false-positive01, rid01, recovery-870-shape): 5 files, 47 tests passed.
- post-commit targeted C1 witnesses (c1.test, c1.host, c1.matrix, c1.runtime, rid02): 5 files, 43 tests passed.
- core typecheck: exit 2, matches baseline (56 diagnostics/20 files), no ACT-owned diagnostic.
- vscode check-types: exit 0.
- verify:repository-hygiene: PASS (18314 tracked paths, 0 ephemeral root fixtures).
- git diff --check: exit 0.
- biome check (6 changed files): exit 0 (after canonical formatting).
- Protected stash intact; entry head 680a997ee is ancestor of subject head.
