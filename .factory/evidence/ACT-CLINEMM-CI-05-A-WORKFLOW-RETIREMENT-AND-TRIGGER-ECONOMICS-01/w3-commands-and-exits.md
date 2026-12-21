# W3 exact commands, exits and receipt provenance — ACT-CLINEMM-CI-05-A

All commands were run at
`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` with
`export PATH="/opt/homebrew/bin:$PATH"` (Bun 1.4.2 is not on the default PATH
in this shell). `ENTRY_HEAD=60a164ac3875aef7753df8f66a54bcdaf8e9207b`,
`SUBJECT_HEAD=376132c4bf3d2919a45623f9b6573c38f981a3dc`.

| # | command | exit | receipt |
|---|---------|------|---------|
| 1 | `git diff --check` (worktree vs ENTRY_HEAD) | 0 | `receipts/w3-git-diff-check.txt` |
| 2 | `bun test ./factory/scripts/repository-hygiene.test.ts` | 0 (9 pass) | `receipts/w3-repository-hygiene-test.txt` |
| 3 | `bun run verify:repository-hygiene` | 0 (PASS: 23449 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths; committed tree blobs=23449, tree entries=26841) | `receipts/w3-repository-hygiene-cli.txt` |
| 4 | `python3 -m unittest discover -s scripts/tests -p test_quality_floor_workflow.py -v` | 0 (21 tests OK) | `receipts/w3-quality-floor-workflow-test.txt` |
| 5 | `bun test factory/scripts/harness-parity/` | 0 (79 pass, 386 expect, 6 files) | `receipts/w3-harness-parity-test.txt` |
| 6 | `ENTRY_REV=60a164ac... python3 receipts/route_and_structure_validator.py` | 0 (0 validation problems) | `receipts/w3-structural-and-route-validation.txt` |
| 7 | `cd apps/vscode && bun run check-types` | 0 | `receipts/w3-extension-typecheck-subject.txt` |
| 8 | `cd apps/vscode && bun run check-types` (ENTRY_HEAD baseline, clean tree) | 0 | `receipts/w3-extension-typecheck-entry.txt` |
| 9 | `git grep -n 'repo-stale-issues'` / `git grep -n 'matrix_prep'` / `grep -rn 'workflow_run\|workflow_call\|uses: ./\.github'` / `grep -rno 'secrets\.[A-Za-z0-9_]*'` | 0 | `receipts/w2-dependency-and-interface-graph.txt` |
| 10 | `command -v actionlint` | NOT_AVAILABLE (1120 → not installed; no install permitted) | `receipts/w2-dependency-and-interface-graph.txt` |
| 11 | `git rev-parse HEAD`, custody checks | 0 | `receipts/w0-git-custody.txt` |

## Tooling not available (recorded as NOT_AVAILABLE, not PASS)

- **actionlint**: not installed in this environment and this ACT forbids
  installing anything. Semantic validation was performed instead by
  `receipts/route_and_structure_validator.py`, which uses a YAML loader with a
  custom boolean resolver so that `on:` parses as the event key (PyYAML's
  default resolves bare `on` to the boolean `True`), and checks: every event
  key is a known GitHub event, every `needs` target exists in the same file,
  every in-repo `uses: ./.github/workflows/<file>` callee exists and declares
  `workflow_call`, no job lacks both `runs-on` and `uses`, `${{`/`}}` braces are
  balanced, and permissions/secret-name surfaces are unchanged.
  Residual limitation: expression bodies and action input schemas were not
  deep-validated (that is what actionlint would add).

## Notes on receipt 7

`bun run check-types` runs `bun run protos` (regenerating protobuf/bridge files)
and `biome format --write` on generated dirs before typechecking. After the run
`git status --short` shows a completely clean tracked tree (no generated delta),
so the typecheck oracle is reproducible on this subject and leaves no residue.
The same command exited 0 at ENTRY_HEAD on a clean tree (receipt 8), so the
ENTRY/SUBJECT results are directly comparable and no pre-existing failure was
reclassified.
