# W0 — Custody, lineage and subject equivalence (ACT-CLINEMM-AA-05-05-C2)

Entry observed on canonical checkout (read-only, before any mutation):

| Role | HEAD | TREE |
| --- | --- | --- |
| Original pre-repair AA-05-05 entry | bd0019271f0570f9dc8f8dfa430e2ed4e0ebb757 | b62e8febec1b3f5e8baa9df5b9a016404ac32d5b |
| AA-05-05 repaired source | 1ecc30296ee1137251e036ac59be3e6a225cfc2e | 46c16e3c52b89724fd41db10b5564b0f3045b9b4 |
| Parent preserved 12-file evidence commit | 3fd6db89638ff3f5cde35e8c5e92c5cf54af2e31 | b11a18483299e39eb98b292a15d2b829c59cdbb3 |
| C1 qualifying subject | ac299ee3c84e8ca05e637a31766adee5bab05fe9 | 341665e7306c7a4b0ed3d9488d84d57ea6d066d4 |
| C1 final observed (assigned entry) | 5e766cd4e48657e45bc165e6a75406615e350f80 | ed799700891441029bb4cad905f3f4923e4956d2 |

All five identities resolved and tree-verified via `git rev-parse`. Working tree clean at entry (only the new C2 evidence directory untracked). Pre-existing stashes preserved unchanged (`stash@{0}: On main: daf01-wip`, `stash@{1}: WIP on main: b2bf0c6c1 ...`).

## Lineage

`bd0019271` (AA-05-04 D4 addendum; pre-AA-05-05 repair baseline)
→ `03493d055` (repair parser-helper assign projection fidelity)
→ `105cc964c` (rebuild vendored parser-helper)
→ `1ecc30296` (append parser-fidelity corpus witnesses, W2)
→ `3fd6db896` (preserve partial qualification evidence; direct child of 1ecc30296)
→ `ac299ee3c` (C1 qualifying subject: closure model, oracle, comparator, observation harness)
→ `6b9381bd7` (C1 evidence custody, W0-W3 receipts, terminal report)
→ `5e766cd4e` (C1 evidence addendum; assigned entry).

## Subject equivalence (C1 qualifying source → C2 entry)

`git diff ac299ee3c..5e766cd4e -- sdk apps` yields exactly one changed file:
`sdk/packages/core/src/runtime/command-policy/command-parser-fidelity.correspondence.test.ts`
(a test-only lint repair made at the C1 evidence commit 6b9381bd7; 3 insertions /
12 deletions). All other deltas between the two identities are under
`.factory/evidence/` (C1 evidence files only). Production parser/evaluator
source, the Go parser-helper source and the vendored parser-helper binaries are
byte-unchanged. C1 is therefore a source-equivalent predecessor of the C2 entry
subject, and C2 re-uses the inherited C1 observations with explicit subject
binding rather than restating them as fresh executions.

## Parser-helper identity and SDK freshness

- helper: `sdk/packages/core/bin/parser-helper/darwin-arm64/cline-parser-helper`
  (2 670 354 bytes), sha256
  `13d2558c3983b7d2f280d9efecf30e9eacdeb699345d7477d8983d27153874ee`
  — identical to the helper bound by C1 and the parent repaired-roster run.
- SDK rebuilt with the existing approved route `bun run build:sdk` (exit 0) and
  `sdk/packages/core/scripts/verify-runtime-build-id.ts` now exits 0 (runtime
  build identity embedded; all published subpaths present). See
  `w0/sdk-freshness.log`.

## Predecessor evidence custody (verified at entry and again at exit)

- AA-05-05 parent `SHA256SUMS`: 12/12 OK.
- Inherited byte-exact 12-file inventory
  (`C1/w0/frozen-12-file-inventory.sha256`): 12/12 OK.
- C1 `SHA256SUMS`: 18/18 OK.
  Full log: `w0/predecessor-manifest-verification.log`.
- No predecessor file was recreated, moved, amended, normalized or overwritten.
