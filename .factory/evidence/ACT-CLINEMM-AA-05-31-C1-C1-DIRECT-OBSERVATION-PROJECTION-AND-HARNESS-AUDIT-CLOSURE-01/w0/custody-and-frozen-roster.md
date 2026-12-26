# W0 — custody and immutable qualification base

ACT-CLINEMM-AA-05-31-C1-C1-DIRECT-OBSERVATION-PROJECTION-AND-HARNESS-AUDIT-CLOSURE-01

## Repository custody (observed, not inferred)

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Origin | `git@github.com:s1onique/clinemm.git` (fetch/push) |
| Branch | `main` |
| ENTRY HEAD | `22c50adfb7339c9ee7f47b2642a7aa272c5a878a` |
| ENTRY TREE | `ae6e77944c094d8e4e6ad85472479ff41e02b7de` |
| ENTRY status (tracked/staged) | clean, 0 paths (`git status --porcelain=v1`) |
| Active Git operation | none (no `MERGE_HEAD`, no `rebase-merge`, no `rebase-apply`) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched |
| Detached worktrees | 4 pre-existing — preserved, no cleanup |

No checkout / reset / fetch / push / merge / switch / stash mutation and no worktree
cleanup was performed. `AUTO_MERGE` in the git dir resolves to the ENTRY tree and is
pre-existing; no merge was in progress.

## Predecessor custody

Historical C1 reference (hint, from the ACT text): final
`765fc1c5792d3a25d983efa85830b7492a178e75` / tree
`1eda2cd665dd871b9eee9525cd04da3e18f31f9a`, parent
`bb485e2836908c43c93d9c4431916e53f0d28ad3` / tree `3fda9332bcb69772cabb9df26f3db0368aa2d72c`.

- `765fc1c5` is **NOT** an ancestor of ENTRY. The IHA-01-B06 ACT was integrated as
  commit `2d7b3730a` between the two, and the C1 work was re-landed as ENTRY
  `22c50adfb`. The C1 commit object remains discoverable in Git history.
- The C1 → ENTRY path delta is **17 additive paths only**. **No C1 file was modified.**
- `git diff 765fc1c5 HEAD` scoped to the C1 evidence directory, the C1 formal
  verification directory and the C1 witness test: the C1 evidence directory and the
  C1 witness test are **byte-identical**; the only additions in the scoped diff are
  the IHA-01-B06 formal files.
- C1 sealed `SHA256SUMS` (18 entries) verified with `shasum -a 256 -c` on the ENTRY
  bytes: **all 18 OK**.

## Frozen immutable qualification base (digests observed on ENTRY)

| Artifact | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/aa0531c1.generic-prerequisite-verification-composition.dfy` | `88ffb58212d72b119fc2944c4a97972f0be9eb3340bea3ceeda5ee75cc42087d` |
| `tools/formal-verification/verification/aa0531c1.correspondence-harness.dfy` | `ded554aba8fa94fd61fb8324fc38d4f47fefeb996c59592ec4507a0e73d16cfa` |
| `tools/formal-verification/verification/aa0531.generic-dependency-context-workload.dfy` (imported parent model) | `6f0bb227e5fb8da482c5abe05ee9239310e5fb1a0d96a2d2d4cb5e0aa205ca37` |
| `tools/formal-verification/verification/aa0531.correspondence-harness.dfy` (parent harness) | `ae5509851ced12cf78631d85ba57bd22df872fa1f7b2570bb86420e0ec8d1750` |
| C1 strict typed comparator `.../w3/compare-rows.py` | `08e4424034a150d0587041fdffcd3ae22818a0e78890a84af8bbe39f97186016` |
| C1 mutation driver `.../w2/make-mutants.py` | `9b0c105c1f9ef0571bad9e63e1156d55922da85c2c3a0f1463f6d5eb145f9653` |
| C1 frozen oracle rows `.../w3/oracle-rows.txt` | `3df6437157a190c4d1f6909edf422b9e8d65f4e96fbf712bf4be06931147ca7c` |
| C1 observed rows `.../w1/observed-rows.txt` | `a936b3032597cc26ec3c4b7a9aba6a6cb977eedd53f6ed8d24460e881b0e5f94` |
| AA-05-31 96-key workload ledger `.../AA-05-31-GENERIC-.../w0/workload-ledger.json` | `4cb237ff8ce73261481f2bada2d747b77589f0cc90ac0655675e45c84ab6c66d` |
| C1 witness test at ENTRY (before this ACT's correction) | `8d3999efdb7b659c16d00b1a25ba966a381be78cc07ce490de1a0fa0941ee769` |

The model digest and the imported-parent digest match the C1 mutant log's
`BASE_GREEN digest=` / `parent_digest=` values exactly, so the inherited proof premises
bind to the same bytes. The 96-key ledger digest matches the frozen digest named in the
ACT text and is unchanged (FROZEN_DENOMINATOR=96, no new corpus rows).

## Inherited mutant campaign (reused, not re-run)

`.factory/evidence/ACT-CLINEMM-AA-05-31-C1-.../w2/mutants.log`:

- `MUTANTS_TOTAL=25 MUTANTS_KILLED=25 MUTANTS_FAILED=0`
- `BASE_RESTORED_GREEN=True`
- `BASE_DIGEST_AFTER=88ffb58212d72b119fc2944c4a97972f0be9eb3340bea3ceeda5ee75cc42087d`
- `PARENT_DIGEST_AFTER=6f0bb227e5fb8da482c5abe05ee9239310e5fb1a0d96a2d2d4cb5e0aa205ca37`
- `PARENT_UNCHANGED=True`

Because the model, the imported parent closure, the harness and the mutation driver are
byte-identical to the frozen C1 base, the 25/25 semantic-kill campaign is inherited
without a rerun. No mutant was authored under this ACT.

## Frozen case / schema roster (read from the committed comparator)

- 29 mandatory direct keys (`REQUIRED_ROWS`, comparator lines 42–72).
- 8-field mandatory schema (`BASE_FIELDS`: outcome, reason, recorded, attempted,
  started, acceptedDelta, readiness, readinessReason) plus `ordinaryExit` for exactly
  two keys (`p1-authorized-positive`, `p5-readiness-not-admission`) →
  29 × 8 + 2 = **234** field comparisons.
- 6 separately declared MODEL_ONLY keys (`m-omitted-not-refused`,
  `m-preabort-not-refusal`, `m-unknown-no-alternate`, `m-readiness-not-admission`,
  `m-registration-no-attempt`, `m-counter-collapse-rejected`); a model-only key
  appearing in the observed set is rejected as fabricated.
- Typed fields: `attempted`/`started`/`acceptedDelta` bare integers, `recorded` bare
  boolean, decision/reason fields non-empty tokens.

## Scope of permitted source change

Only `apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts`.
Production source, producer, provider, consumer, runtime, schemas, registrations,
feature flags, model, harness, comparator, mutants and predecessor evidence are
immutable and were not touched.
`git diff ENTRY ce4536537456febcedfa5cd36d52979ef9554b46` contains **exactly one path**
(witness: 233 insertions, 71 deletions).

## Disclosure — dependency-artifact read root

The formal toolchain and runtime used for the gates were located at
`/run/current-system/sw/bin/dafny` (4.11.0), the Nix-provided Node 24.19.0 and
`$HOME/.bun/bin/bun` (1.4.4). This is the known dependency-artifact read-root /
external executable discovery boundary, unchanged by this ACT.
