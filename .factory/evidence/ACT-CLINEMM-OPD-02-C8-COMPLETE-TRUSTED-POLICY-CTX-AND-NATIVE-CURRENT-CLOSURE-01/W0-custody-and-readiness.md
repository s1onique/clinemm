# W0 — Custody and execution readiness (actual observations)

ACT: ACT-CLINEMM-OPD-02-C8-COMPLETE-TRUSTED-POLICY-CTX-AND-NATIVE-CURRENT-CLOSURE-01
Item: c8-w0-custody

## 1. Live custody (observed, not assumed)

| Fact | Actual value |
| --- | --- |
| toplevel | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| HEAD | `df5c2501b435a5defcb01db38a6cba1adc2ab47f` |
| tree | `820c7f26f7cbe4be10c0b263884e2b1274decd54` |
| branch | `main` |
| origin | `git@github.com:s1onique/clinemm.git` |
| hooksPath | `.husky/_` |
| porcelain | single untracked entry: `.factory/evidence/ACT-CLINEMM-OPD-02-C8-.../` (this ACT's own evidence) |
| stash count | 1 — `stash@{0}: On main: SEP01-baseline-vscode` (foreign, preserved untouched) |
| worktrees | main worktree at HEAD; 4 foreign detached `prunable` worktrees under `/private/tmp/` (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) — foreign, left untouched |

**Classification vs preparation observation.** Preparation observed HEAD
`97660b98a23c68847c335f9173687bf88fa89efb` / tree
`5b54275ee6362779b07f63e00e6c86823eee965c`; C7 reported
`f9ee068938b3315797df35f71716cad5a3b5af5b` / `d3190bd97ca97c66ef9901fa00faa615fb1c42df`.
Live HEAD is `df5c2501b435a5defcb01db38a6cba1adc2ab47f`: history has advanced. Per the ACT
this is not a HALT condition; the actual clean subject is used and no stale receipt is
transplanted. No active git operation marker and no lock file observed.

## 2. Frozen formal inputs — actual byte hashes (`shasum -a 256`)

| SHA-256 | File |
| --- | --- |
| `7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d` | opd02.pause-authority.dfy |
| `d494a782336b08ea1ce5702ea077f6f0caf24921b443517ceaaa4e8bfd1d60c5` | opd02c1.compiled-oracle.harness.dfy |
| `1f5a0cfdd83cc76563dbe4d2a0ea5e683c3559a88b7a5e0284ff252ec1059e3a` | opd02c4.transport.dfy |
| `c060c5bf8f9f459a0b781db0531f2adf179188c7a08a3efdc7303d04d5b011d1` | opd02c6.transport.harness.dfy |
| `4a22d936ffab152db9b57d995f9107ea1169073193f9fbf3f627ce4bb3b49c55` | ctx01c1.context-accounting.dfy |
| `db5dcd10c36505a6311077028094ff018d5476b7862a3d7fc498ed0020d5fc9a` | ctx01c1.correspondence-harness.dfy |
| `1a6d84d17b26fcdad63f14367bce39b70ef2cf90734b359226eb12b8a2ab0b0b` | ctx01c2.bounded-lifecycle.dfy |
| `976227b648a1e6a5e76f4abc219203ba248d6a5105b4d3f7f2e3294b417517b0` | ctx01c2.correspondence-harness.dfy |
| `103bd63aea1d4d3ae3154239d71ecdfeb53aa46f15faf227c782473a29cc47ee` | ctx01c7.identified-delivery.dfy |
| `f7c7c0cf9ce72550c99e79029a0c2ac6a4b70ad67f45dfb91877bdfada998c6c` | ctx01c7.residual-facts.dfy |

All under `tools/formal-verification/verification/`.

## 3. Predecessor seals rechecked (actual bytes)

| Seal | Members | Actual result |
| --- | --- | --- |
| OPD-02-C1 `SHA256SUMS` (verified in its own directory) | 87 | **87/87 OK** |
| OPD-02-C4 `SHA256SUMS` (verified from repository root; paths are root-relative) | 33 | **33/33 OK** |
| OPD-02-C5 `SHA256SUMS` (verified from repository root) | 5 | **5/5 OK** |
| OPD-02-C7 | no `SHA256SUMS` present in the C7 evidence directory | **not invented**; directory inventory only (`w1a w1b w2 w3-adverse-21 w3-affected-routes w3-affected-routes-c3c4rendered w3-c7-roster w3-ctx-c2-correspondence w3-ctx-c7-predicate-mutants w3-exec-classes-and-t-controls w3-formal-verify-audit w3-proof-mutants w3-qd2-qd3-controls w3-replay-and-corpus w4`) |

C4 and C5 manifests are repository-root-relative; verifying them from inside their own
directory yields 33 and 5 "could not be read" entries, which is a path-scope artefact and
not an integrity failure.

## 4. Pinned toolchain (actual `nix develop` probe)

First attempt with the default cache:

```
nix develop --offline --no-write-lock-file path:./tools/formal-verification \
  --command bash -c 'dafny --version; z3 --version; node --version'
```

Result: **refused by a read-only Nix fetcher cache** —
`attempt to write a readonly database ... (in '/Volumes/UserData/Users/chistyakov/.cache/nix/fetcher-cache-v4.sqlite')`.

Second attempt with an authorized writable XDG cache
(`XDG_CACHE_HOME=/tmp/c8-clinemm-xdg-cache`): **resolved**.

```
clinemm formal-verification shell
  dafny: /nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny (4.11.0)
  z3   : /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3 (Z3 version 4.16.0 - 64 bit)
  node : /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node (v22.22.3)
4.11.0
Z3 version 4.16.0 - 64 bit
v22.22.3
```

Bun: `~/.bun/bin/bun --version` -> `1.4.4`; `package.json` declares
`"packageManager": "bun@1.4.4"` and `"bun": "1.4.4"`. Pins agree; no install, no lock drift.

**CQ-R2 note.** The pinned environment DOES resolve Dafny 4.11.0 / Z3 4.16.0 / Node
v22.22.3 once an authorized writable XDG cache is supplied. The historical
`PINNED_ENVIRONMENT_NOT_RESOLVED` refusal is attributable to the read-only default Nix
fetcher cache in this environment, not to absent toolchains. The canonical
`preflightPinnedEnvironment` in `selective-requalify.ts` has not yet been executed; its
actual behaviour with respect to the cache path remains a W3 obligation.

## 5. Ledger DAG

Installed as root children and read back: `c8-w0-custody`, `c8-w1-full-dispatch` (dep W0),
`c8-w2-ctx-residual` (dep W0), `c8-w3-native-registration` (deps W1,W2),
`c8-w4-executable-qualification` (dep W3), `c8-w5-accept-current` (dep W4),
`c8-w6-final-seal` (dep W5); predefined host gates `repository-hygiene` and
`extension-typecheck` remain root children and are scheduled last. Topologically acyclic;
W1 and W2 are independent successors of W0.

## 6. Not done in W0 (explicitly)

- No SDK `dist` build (not required at W0).
- Recursive Dafny include closure not yet enumerated (W4 obligation).
- C6 frozen-roster digests not individually re-hashed beyond the seal checks above.
- No production, existing formal model or TWL change.
