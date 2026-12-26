# W0 — ADMISSION, CUSTODY AND FREEZE

ACT-CLINEMM-AA-05-30-C2-C2-C1-DIRECT-AUTHORITY-CORRESPONDENCE-CLOSURE-01

## 1. Custody at ENTRY

| fact | value |
| --- | --- |
| repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| origin | `s1onique/clinemm` (fetch + push) |
| upstream | `cline/cline` |
| branch | `main` |
| ENTRY HEAD | `73c70c370b8c14ca51ff743df3bf6367cd386f0a` |
| ENTRY tree | `66f12c7e69dc2c4d7df81f331a8aa2b82189fb90` |
| staged / tracked dirt | **NONE** (`git status --porcelain=v1` empty) |
| untracked | NONE |
| Git operation markers | none (no `.git/*.lock`, `MERGE_HEAD`, `REBASE_HEAD`, `CHERRY_PICK_HEAD`, `BISECT_LOG`) |
| stashes (preserved, untouched) | 2 — `daf01-wip`, `WIP on main` |
| worktrees (preserved, untouched) | 15 prunable `/private/tmp/...` entries |
| Dafny pin | **4.11.0** |

No fetch / push / switch / reset / merge / rebase / stash mutation was performed.

## 2. Predecessor manifest verified on committed bytes

`.factory/evidence/ACT-CLINEMM-AA-05-30-C2-C2-RESERVATION-EXACTNESS-AND-DIRECT-CORRESPONDENCE-CLOSURE-01/SHA256SUMS`
— all **10/10** entries independently re-hashed and matched:

| entry | digest |
| --- | --- |
| w0/custody-and-route-matrix.md | `6a8bd05cb7acb5f6092a6ca09ba5d77557d25e0eff9539588c569000c6ba2cfe` |
| w1/Q3-SYNTHETIC-observed-11direct-invalid-enums.txt | `41a45240f17e5c26cb1c4df2239b05bd787ab8856b1b09a5127caf0a71976611` |
| w1/Q3-SYNTHETIC-oracle-11direct-invalid-enums.txt | `01d49b54ffaa7af09cd190a675f8cbeda7122e8bb14e905912dc3a2670291d82` |
| w2/repair-and-ablation.md | `d69f73c4b0d2591b7637b0b594f279ef0049badb3ae636c339cf0a4c52ee327e` |
| w3/semantic-mutants-campaign.txt | `e96c6e49a66b7e588fb233fc3dbc8a4bff0c5b309210b9a18a9f85be73e83d53` |
| w4/comparator-output.txt | `a01d3b3303ed4d9559f6f22fb55f506ab2c7a6161b76d6c763f0735ff04a307e` |
| w4/observed-rows.txt | `e2a9ac665bf11b3509a002f78c304289e771d2380af060c15e5a7f2fe44214a1` |
| w4/oracle-rows.txt | `baf55d8c5a96c773ac2867cd76caa6ca5f06ef87359681e7cf8497f8a5f20497` |
| w5/focused-tests.txt | `52a66765f399905988108c4fc87d3f18fd158dba7c23ac770838f116d24e8e92` |
| terminal-report.md | `f5c26c002de7898e34ba9c1700f5e42c419fcac468f8db2673ae8dd2209d1f6c` |

## 3. Frozen production / qualification identity (measured at ENTRY)

| artifact | SHA-256 |
| --- | --- |
| `apps/vscode/src/sdk/sandbox-policy.ts` | `700b229f1508ea7a7397f9b0a2dad512be88c17da5f084e5f60360e22a38bca6` |
| `tools/formal-verification/verification/aa0530c2c2.reservation-exactness-and-authority-composition.dfy` | `a358d969237281969f16336ed003605c2f877c94e271146220f891bd2864a2a0` |
| `tools/formal-verification/verification/aa0530c2c2.correspondence-harness.dfy` | `85d793ce8d549640e78c3bcad03d8d903b712d133fc503688c052974af79781e` |
| `tools/formal-verification/verification/aa0530c2c2.comparator.py` | `337e4738678abb7b6e15b95f3f3d8056abcde9008895bc3a75f7ffa0611a632b` |
| `tools/formal-verification/verification/aa0530c2c2.mutants.py` | `665ebd0e35c6ba2d311b9b94a9c77a38f8c9879c99f598bdfa760a82c6b3da48` |

## 4. PRODUCTION_DELTA=NONE

No production file was modified. The only added files are ACT-owned qualification
artifacts (successor harness, successor comparator, direct observed-rows witness)
and this evidence directory. All historical C2-C2 bytes (model, harness, comparator,
mutants, evidence) are preserved unmodified.

## 5. Toolchain note (honest observation)

`bun` and `node` are NOT on the default `PATH` in this execution environment.
The incumbent Node runtime is reachable at
`/nix/store/rzlg53qzyy6965hlgk65y7ymk7wd1g1k-nodejs-24.19.0/bin/node` and the
vitest runner at `apps/vscode/node_modules/.bin/vitest`. Python 3.12.14 is present.
Dafny 4.11.0 is on PATH.
