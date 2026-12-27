# W0 — custody, freeze and executable admission

ACT: ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01
Measured: 2026-12-27, primary checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`.
PRODUCTION_DELTA=NONE. No fetch/switch/rebase/reset/clean/stash/push was performed.

## 1. Fresh repository custody (observed, not inferred)

| Fact | Observed value | Command |
| --- | --- | --- |
| HEAD | `cf5ab2ddb61bbc54ce1c65655b6ab36937e8a6b7` | `git rev-parse HEAD` |
| HEAD^{tree} | `aad79c9a46113e938904c0dea029b4cefb9dc5f9` | `git rev-parse HEAD^{tree}` |
| branch | `main` | `git branch --show-current` |
| origin | `git@github.com:s1onique/clinemm.git` | `git config --get remote.origin.url` |
| origin/main | `cf5ab2ddb61bbc54ce1c65655b6ab36937e8a6b7` | `git rev-parse origin/main` |
| status (`--porcelain=v1 --untracked-files=all`) | empty — no tracked dirt, no untracked files | `git status --porcelain=v1 --untracked-files=all` |
| Git operation state | no `MERGE_HEAD` / rebase / cherry-pick / bisect / revert / `index.lock` markers in `.git/` | directory listing |
| stashes (preserved, untouched) | `stash@{0}: On main: daf01-wip`; `stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` | `git stash list` |
| worktrees (preserved, untouched) | 16 entries: primary checkout + 15 foreign worktrees (14 `prunable`, one under the OS temp dir `…/T/clinemm-dogfood-3iqgv_cp/worktree`) | `git worktree list` |

HEAD and tree equal the drafting reference exactly. Gating decision: **PASS — subject is the frozen reference; no
ancestry or patch-equivalence argument is needed.**

## 2. Predecessor evidence manifests (verified on committed bytes, repository root)

| Manifest | Command | Result |
| --- | --- | --- |
| C4 `.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-…/W5/SHA256SUMS` | `shasum -a 256 -c …` | **31/31 OK, 0 mismatches** (expected historical entry count 31) |
| C4-C1 `.factory/evidence/ACT-CLINEMM-AA-05-32-C4-C1-W02-…/W5/SHA256SUMS` | `shasum -a 256 -c …` | **12/12 OK, 0 mismatches** (expected historical entry count 12) |

Pinned predecessor identities confirmed by those manifests:

| Artifact | SHA-256 | State |
| --- | --- | --- |
| `apps/vscode/src/sdk/aa0532c4c1.w02-residual-manager.witness.test.ts` | `a9fe8424a28819ce150b58b157936c982e336bbabf9e114b710bd3d0fff3783c` | OK, unchanged |
| C4-C1 `W1/strict-comparator.py` | `03ebd906fb3a204cc3a38d6deb6b76c53fff724437e2f78d6885771ce0510570` | OK, unchanged |
| C4 model `tools/formal-verification/verification/aa0532c4.w02-exact-output-retention.dfy` | `33b3ca84263e63c011b81a86a6eaa95caf952f0aed5dc6422b0551dee364e910` | OK, unchanged |
| C4 harness `tools/formal-verification/verification/aa0532c4.w02-correspondence-harness.dfy` | `d1005f0f8e91d22d354223cdf20ab74991a8367a3089d93670203cd0278c4f78` | OK, unchanged |
| C4 comparator `W4/comparator.py` | `3593931d67e7f5f8ebc21d9d2db71259b4817ffa2893c1b7e0567f07091a4dea` | OK, unchanged |

Preserved C4 witnesses (all OK in the 31-entry manifest):
`apps/vscode/src/sdk/aa0532c4.w02.admission.witness.test.ts` (`39c456876ec2939f1e474eda0f2fcd425fdc7a9087429eec1a5fcae7629580a1`);
`sdk/packages/core/src/extensions/tools/executors/aa0532c4.w02-retention.witness.test.ts` (`7c59e694de78825e63f9922b9870c2b27d3f809c06460759dc01b11f8da0d0bf`);
`sdk/packages/core/src/extensions/tools/executors/aa0532c4.w02.bytes-artifact-scope.witness.test.ts` (`1ea2913088a266b371f8c029a789beab98c9040645b2e1f2d09ea107cfb715b4`);
`sdk/packages/core/src/runtime/command-policy/aa0532c4.w02-authority.witness.test.ts` (`d69c708994f4bc13f78b65bfa31204bf57fd8a3af74a7a8417275ef590f3a46a`).

The parent D2 dispositions (`C4 W3/W3-red-gate-classification.md`, `C4 W4/W4-formal-and-correspondence.md`,
`C4-C1 W3/W3-approval-composition-disposition.md`, `C4-C1 W4/W4-formal-disposition.md`) are conserved
byte-for-byte and are **not** rewritten by this ACT.

## 3. Frozen 98-key corpus

`.factory/evidence/ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01/w0/workload-ledger.json`
SHA-256 `3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727` — unchanged from the parent W0
observation. FROZEN_DENOMINATOR=98. No corpus append in this ACT.

## 4. Actual toolchain (measured) and deviations

| Tool | Resolved path | Measured | Declared | Classification |
| --- | --- | --- | --- | --- |
| dafny | `/run/current-system/sw/bin/dafny` (on runner PATH) | **4.11.0** | 4.11.0 (ACT pin) | **pinned, matches** |
| bun | `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` (approved provider path; not on runner PATH) | **1.4.4** | `.tool-versions` / `package.json` `packageManager` = bun 1.4.2 | **DEVIATION (historical, carried)** |
| node | `/opt/homebrew/bin/node` (approved provider path; not on runner PATH) | **v26.0.0** | `.nvmrc` = 22 | **DEVIATION (recorded, not equivalent)** |
| python3 | runner PATH | 3.12.14 | — | incumbent |
| git | runner PATH | 2.54.0 | — | incumbent |
| vitest | `apps/vscode/node_modules/vitest` | 4.1.10 | — | incumbent |

`bun` and `node` are **not** on the shell PATH of the command runner (observed PATH: nix-profile, `/etc/profiles/per-user//bin`,
`/run/current-system/sw/bin`, `/nix/var/nix/profiles/default/bin`, `/usr/local/bin`, `/usr/bin`, `/bin`, `/usr/sbin`, `/sbin`).
`bun --version` and `node --version` both exit 127 (`command not found`). Commands are therefore invoked through the
approved provider paths already used by the predecessor W0 record — no ambient PATH mutation, no install, no version
substitution, no roaming of arbitrary user/system executable directories.

## 5. Small approved executable preflight

Disposable preflight file (ACT-owned evidence, not part of any qualified model):
`W0/preflight.dfy` — a small `method Preflight(n: int) returns (r: int)` with `requires n >= 0`, `ensures r == n`.

| Command | Observed |
| --- | --- |
| `dafny verify …/W0/preflight.dfy` | exit 0 — `Dafny program verifier finished with 1 verified, 0 errors` |
| `dafny audit …/W0/preflight.dfy` | `Dafny auditor completed with 0 findings` / `Dafny program verifier did not attempt verification` |
| `…/.bun/bin/bun --version` | `1.4.4` |
| `/opt/homebrew/bin/node --version` | `v26.0.0` |
| `node …apps/vscode/node_modules/vitest/dist/cli.js --version` | `vitest/4.1.10 darwin-arm64 node-v26.0.0` |

Honest classification of the preflight: the `dafny verify` invocation **exited 0 and reported 1 verified / 0 errors**,
but the host toolchain diagnostic attached to that same invocation reported
`outcome=CONTAINMENT_UNAVAILABLE … readiness=UNKNOWN`. The verification output is therefore an ordinary executable
observation of what the verifier reported; it is **not** host-certified containment. The same diagnostic class is
reported again in W3/W5 rather than silently dropped.

## 6. Inherited boundaries (not reopened, not re-litigated)

- C4's supported materialization route (real supervised producer emitting nine bytes including an invalid UTF-8 byte;
  independent filesystem readback matched the emitted bytes; retained decoded text did not preserve the invalid byte)
  is conserved, not reopened. Read admission did not establish redirect write admission.
- C4-C1's 9 matched pairs / 14 fields, 1 model-only exclusion, 23 direct-only exclusions, 39/39 controls rejected and its
  12-entry seal are conserved as **historical** — never re-reported as fresh W02 positives and never counted again.
- The unperformed C4-C1 W3 approval composition and W4 residual formal qualification are **not** evidence that the
  present composition is unavailable.
- Constants conserved: PRODUCTION_DELTA=NONE; FROZEN_DENOMINATOR=98; W01=C3-C2_BOUNDED_SOURCE_QUALIFIED;
  AA0529_PUBLICATION=OPEN/PARKED; MODEL_SELECTION=NOT_EXECUTED; LIVE=NOT_OBSERVED; ARTIFACT=UNBOUND;
  LIVE_READINESS=UNKNOWN; NATIVE_ENFORCEMENT=NOT_EXECUTED; UX_IMPROVEMENT=UNMEASURED;
  PACKAGING=OPERATOR_OWNED_NOT_EXECUTED.
