# W0 — Guarded convergence custody record

ACT: ACT-CLINEMM-AA-05-32-C3-C2-DIVERGENT-IMPLEMENTATION-CONVERGENCE-AND-ACTUAL-EXECUTION-CONTEXT-QUALIFICATION-01
Measured: 2026-12-26, primary checkout only: /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm

## Pre-state (measured before any ref movement)

| Fact | Observed value |
| --- | --- |
| toplevel | /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm |
| origin | git@github.com:s1onique/clinemm.git (fetch, push) |
| branch | main |
| HEAD | 6fe1e38a8d2a60d3f6bb910bfbbefdc35cfcc0d9 (local competing variant) |
| HEAD^{tree} | 50144bfc398b8a559387d4368ddca87b8b8922ee |
| Parent of HEAD | 880baccd93a36e672073a217a8cfb750170beb4a (common C3-C1 entry, ESPC C14 seal) |
| status (tracked+untracked) | clean (empty porcelain) |
| operation markers | none (no MERGE_HEAD/REBASE_HEAD/CHERRY_PICK_HEAD/BISECT/AUTO_MERGE in .git) |
| stashes | stash@{0} "On main: daf01-wip"; stash@{1} "WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02..." |
| worktrees | primary 6fe1e38a8 [main] + 15 pre-existing prunable detached worktrees under /private/tmp |
| origin/main (stale pre-fetch) | 880baccd93a36e672073a217a8cfb750170beb4a |
| backup ref pre-existing | none |

## Archive of the competing local variant

- Created before any ref movement: `refs/heads/backup/aa0532-c3c1-alternative-6fe1e38a8` -> 6fe1e38a8d2a60d3f6bb910bfbbefdc35cfcc0d9
- Verified after creation: `git rev-parse backup/aa0532-c3c1-alternative-6fe1e38a8` = 6fe1e38a8d2a60d3f6bb910bfbbefdc35cfcc0d9
- Verified after rebase movement: still 6fe1e38a8d2a60d3f6bb910bfbbefdc35cfcc0d9.

### Alternative variant patch inventory (880baccd9..6fe1e38a8), 9 files, +679 / -61

| Path | blob object id at 6fe1e38a8 |
| --- | --- |
| apps/vscode/src/sdk/execution-context-binding.ts | cbb8cf1d58a151635a6f2b9341a649b91d75a62e |
| apps/vscode/src/sdk/vscode-run-commands-tool.ts | dc3e61af87d333299b212d5654587c908853680f |
| apps/vscode/src/sdk/vscode-runtime-builder.ts | f25053e7e91b05b001709ce10840af855a47084c |
| apps/vscode/src/sdk/vscode-session-host.ts | 1d5064dcc8c3f4ebd1ced016fdc508e3ab7835de |
| apps/vscode/src/sdk/aa0524c2.actual-verification-producer.witness.test.ts | 5a6b7db77aa11067430d1fe4ce6be3d21d03c180 |
| apps/vscode/src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts | 607a639bbbb27121c053639b6412a03bb7f74fbd |
| apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts | 25ca2c98de18dbfb9395f4aa548557d4c477ac4a |
| apps/vscode/src/sdk/aa0532c3.effective-execution-context-binding.witness.test.ts | 2756d9f103b04b83f9a53da58854f82028b07512 |
| apps/vscode/src/sdk/aa0532c3c1.effective-context-composition.witness.test.ts | 7057a96dfdc991dff45182717c3761d0c7b967 |

## Upstream variant identity (canonical integration base)

- origin/main resolved by fetch (HTTPS read-only route; SSH route was denied by sandbox): 8ec9d953e76e4eeb7052a883f66132af753d66ac
- Ancestry: origin/main is a single commit directly on 880baccd9 (common entry); upstream history preserved.
- Upstream commit subject: "ACT-CLINEMM-AA-05-32-C3-C1: ordinary toolchain-readiness request carries the host-owned effective-context binding (F01 composition repair; F05 witness fixture ownership); aa0531c1/aa0524c2/aa0527c1/aa0532c3/aa0532c2 green"
- Local-only roster before convergence: exactly one commit, 6fe1e38a8 (parent 880baccd9).

### Upstream variant patch inventory (880baccd9..8ec9d953e), 8 files, +336 / -52

| Path | blob object id at 8ec9d953e |
| --- | --- |
| apps/vscode/src/sdk/vscode-run-commands-tool.ts | 714fee25b3392356556c902ef732c533be22ad99 |
| apps/vscode/src/sdk/vscode-runtime-builder.ts | e7ce54833059356cc0702d5f981c70b3277de9ec |
| apps/vscode/src/sdk/vscode-session-host.ts | 1bb4c1b483f7f0af6a5fb8a82cbcc14f91befed5 |
| apps/vscode/src/sdk/aa0524c2.actual-verification-producer.witness.test.ts | 68fce060ec01ddce8377d0cbe43a6c96123ee177 |
| apps/vscode/src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts | 47cff1d21c03c3bca8a478ae57d5df76a4bbd2d4 |
| apps/vscode/src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts | a90d94074b4d64a428eec22842c3a955f903dc5c |
| apps/vscode/src/sdk/aa0532c2.execution-context-and-exact-output-retention.witness.test.ts | 66c63fdce1ceb500e59f7c0c77fe207ad4ff7af9 |
| apps/vscode/src/sdk/aa0532c3.effective-execution-context-binding.witness.test.ts | b8cfff6052578f806f7c11533c70bd30cf4514e6 |

Paths unique to the alternative (not present in the upstream variant diff):
- apps/vscode/src/sdk/execution-context-binding.ts (modified in alternative; untouched in upstream)
- apps/vscode/src/sdk/aa0532c3c1.effective-context-composition.witness.test.ts (new 5-case witness in alternative)

Paths unique to upstream (not in alternative diff):
- apps/vscode/src/sdk/aa0532c2.execution-context-and-exact-output-retention.witness.test.ts

## Guard conditions (all observed TRUE before ref movement)

| Guard | Observed |
| --- | --- |
| local-only commit is 6fe1e38a8 | TRUE (log origin/main..HEAD lists exactly one commit) |
| its parent is common entry 880baccd9 | TRUE (rev-parse 6fe1e38a8^ = 880baccd9...) |
| upstream contains 8ec9d953e with known production/witness patch | TRUE (single commit on 880baccd9; 8 files; patch stat recorded above) |
| backup points to local tip | TRUE |
| working tree clean | TRUE |
| no operation conflict | TRUE |

## Executed convergence

```
git rebase --onto 8ec9d953e76e4eeb7052a883f66132af753d66ac 6fe1e38a8d2a60d3f6bb910bfbbefdc35cfcc0d9 main
```
Result: "Successfully rebased and updated refs/heads/main." Empty selection — no local commit replayed.

## Post-state (measured after convergence)

| Fact | Observed value |
| --- | --- |
| HEAD | 8ec9d953e76e4eeb7052a883f66132af753d66ac |
| HEAD^{tree} | 4c301bfe84baec84f67b50932a5a9e823f0345a4 |
| branch | main |
| status | clean (empty porcelain, untracked included) |
| backup ref | 6fe1e38a8d2a60d3f6bb910bfbbefdc35cfcc0d9 (resolves to archived tip) |
| both variants accessible | TRUE (8ec9d953e via main; 6fe1e38a8 via backup ref) |
| stashes | unchanged: stash@{0} daf01-wip, stash@{1} WIP on main: b2bf0c6c1 ... |
| worktrees | unchanged roster; primary now 8ec9d953e [main], 15 prunable detached worktrees untouched |
| upstream history preserved | TRUE |

## Role distinction

- CONVERGENCE_BASE = 8ec9d953e76e4eeb7052a883f66132af753d66ac (equals the upstream canonical committed subject).
- QUALIFYING_HEAD = not yet established; follow-up source correction and qualification will produce it.
- Historical C3/C3-C1 reports and D2 dispositions remain historical; both git refs survive; no retrospective seal or promotion of old receipts.

Note: the working tree is clean of tracked/untracked code changes; this evidence file itself is untracked ACT-owned evidence under .factory/evidence/ and is not committed at W0 (it will be committed at W5 with the sealed subject).
