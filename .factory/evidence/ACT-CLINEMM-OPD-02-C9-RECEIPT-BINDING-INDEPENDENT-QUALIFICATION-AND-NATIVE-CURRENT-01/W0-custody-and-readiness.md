# W0 — bounded custody and readiness (OPD-02-C9)

ACT: `ACT-CLINEMM-OPD-02-C9-RECEIPT-BINDING-INDEPENDENT-QUALIFICATION-AND-NATIVE-CURRENT-01`
Scope: qualification-only. `PRODUCTION_DELTA=NONE`, `EXISTING_FORMAL_MODEL_DELTA=NONE`,
`TWL_DELTA=NONE`, `DEDICATED_TESTBED=NONE`.

## Actual custody (observed at execution)

| Fact | Observed value |
| --- | --- |
| Repo root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| origin | `git@github.com:s1onique/clinemm.git` |
| branch | `main` |
| HEAD | `303942ab71e4a2b068f47bec923d0f927498f827` |
| TREE | `8176e0f253b762d5ebe797f8a48bfd15fb010619` |
| porcelain | clean (no tracked dirt, no untracked entries in `git status --porcelain=v1`) |
| lock / in-progress markers | none (`no-lock-markers` in `.git`) |
| protected stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched |
| foreign worktrees | `/private/tmp/acos-base-0f9`, `/private/tmp/ci03-absence`, `/private/tmp/ci03-red`, `/private/tmp/wt-bjcc04c1` (all detached, prunable) — foreign, preserved, never written |

Preparation observation for this ACT recorded HEAD `9c7d1a901bbbe3511eb8aa470bded1ec7a2bb11d`.
Actual entry HEAD is `303942ab7`, one commit later, whose subject is
`ACT-CLINEMM-CTX-01-C7 W1: Q01 segment-authority closure, Q02 plan-to-receipt identity binding,
Q03 single fresh C7 execution identity and candidate segment overlay` — i.e. the external CTX
owner's own work. That is an actual intervening participant, not a rewritten history; no
reset/rebase/pull/cherry-pick/stash was performed to reach any SHA.

## Predecessor evidence preserved

`.factory/evidence/ACT-CLINEMM-OPD-02-C8-.../` — `W0-AUTHORITY-REFUSAL.md`,
`W0-custody-and-readiness.md`, `W1-omission-witness-and-first-complete-dispatch.md`,
`W2-ctx-r2-and-composed-phase-refusal.md`, `W6-repository-hygiene.txt`, `w2-ctx-composed/`.
Historical C8 D2 is truthful, not D1. None of these files is modified by C9.

## Frozen participant identity (actual blob SHA-256 at entry HEAD)

Formal models (frozen, byte-exact, unchanged by C9):

| Model | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/opd02.pause-authority.dfy` | `7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d` |
| `tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy` | `d494a782336b08ea1ce5702ea077f6f0caf24921b443517ceaaa4e8bfd1d60c5` |
| `tools/formal-verification/verification/opd02c4.transport.dfy` | `1f5a0cfdd83cc76563dbe4d2a0ea5e683c3559a88b7a5e0284ff252ec1059e3a` |
| `tools/formal-verification/verification/opd02c6.transport.harness.dfy` | `c060c5bf8f9f459a0b781db0531f2adf179188c7a08a3efdc7303d04d5b011d1` |

Qualification runtime predecessors (unchanged by C9; C9 is strictly additive `opd02c9.*`):

| Participant | SHA-256 |
| --- | --- |
| `opd02c2.compiled-correspondence.ts` | `ed517b6a97957df2c3415b3889db8c308144c3ce2b5e93b8c5b2fd67e43ba665` |
| `opd02c4.strict-correspondence.ts` | `e47db1f62389b0d57efbc76ae9947a92b848ed7f5203112b87983c435398fc49` |
| `opd02c6.trusted-dispatch.ts` | `1ce5bfc77cc166d0746d2d94600aa054356ebc6325fe1e19e96cbb13f72050dd` |
| `opd02c6.frozen-roster.ts` | `1e1857ba038b69c56a97f18d8e26a95769bbb0779fe7cf8be0dccf9ae819ef2b` |
| `opd02c7.trusted-invocation.ts` | `587d7634cc022715d9effddf67d2b49a5ee0442a262c0427b1dbd4b5309de07d` |
| `opd02c7.semantic-oracle.ts` | `fc5349ccc7eb8755babc5d42d261b37b7b49e8740357d9281d7c94db6d545d4e` |
| `opd02c7.conserved-roster.ts` | `cde497d9a1504bc056fc77873edd9efe5bd0df863b0668f13a4270f5012201b9` |
| `opd02c8.trusted-invocation.ts` | `221998274fa559e81248943cc3e2724b325e3123f7449ade5a621c366ba2bea5` |

C8 residual source review located RB1–RB4 in `opd02c8.trusted-invocation.ts` (line numbers
rediscovered in W1 from the actual file, not inherited from the ACT text).

## Toolchain actually observed on this host

| Tool | Observed |
| --- | --- |
| `~/.bun/bin/bun` | `1.4.4` (matches repo pin) |
| `/opt/homebrew/bin/node` | `v26.0.0` (host Node; pinned qualification Node is resolved through the pinned `nix develop` shell in W2/W3, the ACT text's `v22.22.3` is a prior observation, not assumed here) |

## DAG (installed fresh in the host ledger, not the historical blocked C8 root)

`c9-w0-custody` → `c9-w1-receipt-binding` → {`c9-w2-native-registration`,
`c9-w3-local-formal-executable`}; `c9-w0-custody` → `c9-w4-ctx-consumption`;
{`c9-w2`, `c9-w3`, `c9-w4`} → `c9-w5-integrated-native` → `c9-w6-accept-current` →
`c9-w7-final-seal` → {host gates `repository-hygiene`, `extension-typecheck`} → `root`.
No back edge, no duplicate root-attestation leaf, no synthetic leaf. W1/W2/W3 carry no CTX
dependency; only W4 and (transitively) W5 wait on the external CTX owner.

Readiness: W1 is immediately eligible. W4's external prerequisite is checked read-only and,
if absent, blocks only the W4 branch.
