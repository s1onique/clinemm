# C5-R3 W0 preflight — ENTRY custody, effective toolchain, native inventory

ACT: ACT-CLINEMM-TWL-TL01-C5-R3-RECEIVING-WITNESS-NATIVE-ACCEPTANCE-AND-FINAL-SEAL-01
Subject: twl-tl01.terminal-liveness-and-qualification-admission
Scope: TWL_TL01_COMPOSED_SOURCE_QUALIFICATION
Mode: QUALIFICATION_ONLY · PRODUCTION_DELTA=NONE · PUSH=NONE · NO_DEDICATED_TESTBED · LIVE_BEHAVIOR_NOT_OBSERVED

## 1. ENTRY custody (observed, not inherited)

| Fact | Observed value |
| --- | --- |
| Branch | main |
| origin | git@github.com:s1onique/clinemm.git (fetch and push) |
| upstream | https://github.com/cline/cline.git (fetch and push) |
| ENTRY_HEAD | 95958c1cfb48e817d0a93520304c6f4141bd2f23 |
| ENTRY_TREE | 42237d796a168b86f65b034bc48d44ded60df250 |
| `git status --porcelain=v1 --untracked-files=all` | EMPTY (clean tracked, staged and untracked; no exempt untracked files required) |
| Git operation markers in `.git` | none (no MERGE_HEAD / REBASE / CHERRY_PICK / BISECT / sequencer / REVERT) |

Custody classification: **CLEAN**. No unexpected tracked dirt; no operation in progress; no
exemption had to be granted for unrelated untracked files.

### 1.1 Protected stashes (observed, preserved, not touched)

```
stash@{0}|cb839fdfc7e47df720c924c98b9ec6a744b0226d|On main: daf01-wip
stash@{1}|7e501263a5a52a1793458e4d273ab29f9622461d|WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency
```

Both expected stashes (daf01-wip and the prior main WIP) are present. No additional stash
exists in this checkout, so there is no stale cross-checkout stash expectation to reconcile.
Neither stash was popped, applied, inspected for content, or otherwise modified.

## 2. Reported C5-R2 object availability and ancestry

The three commit identities reported by C5-R2 were probed in the actual object database:

| Reported identity | Role | `git cat-file -t` | Tree |
| --- | --- | --- | --- |
| 9b67839c5f1f49f4a2243b0159603cfe1c443cd3 | C5-R2 ENTRY | commit | b705ab12779102baf0549a499b36f24bb70c442c (matches report) |
| e8897c8d19c9e8b4a878d9ba905911af9c84f4ce | qualifying source | commit | 697f792e8178e5b7428a46c616dd3ffa3cd07582 (matches report) |
| cb78d9ba6a34bd1470634179518fb0770fa9504 | reported final carrier | commit | 2ad73ec35d5d9b408cf541d8c3c8879136f8c8bb |

All three objects are available and their reported trees match.

**Ancestry finding (material, recorded rather than assumed).** None of the three is an
ancestor of the current ENTRY:

```
git merge-base --is-ancestor <each> HEAD   -> NOT_ANCESTOR (all three)
git merge-base HEAD e8897c8d1...            -> fecae15579db64683c65708ec8a871aadec31876
git rev-list --count fecae155..HEAD         -> 54
git branch -a --contains e8897c8d1...       -> (no branch contains it)
```

The reflog explains the relationship: at 2027-01-01 12:31:44–12:31:48 a
`pull --rebase` replayed the C5-R2 commit series onto `badec3cfa40f17407754b41a81332db50df1d2ee`
and returned to `refs/heads/main`. The C5-R2 tip `cb78d9ba6` (HEAD@{12:27:28}) was therefore
superseded by **content-equivalent rebased commits whose identities differ**; the current
`main` tip `95958c1cf` is the rebased carrier (`qual(twl-tl01-c5r2): W4 COMPOSED_PASS campaign
evidence carrier on e8897c8 (out-of-workspace TMPDIR)`).

Consequence for this ACT: the C5-R2 *lineage* SHAs are historical references, not ancestors.
Any reuse claim in W2a must be established against the **current** subject by native closure
and blob-equivalence, not by ancestry. The C5-R2 candidate receipt is present in the current
tree and is retained unmodified:

```
.factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01/c5r2-fresh-4/
  campaign-receipt.json   37790 bytes
  phases/                 CONNECTED_TESTS MODEL_VERIFY_AUDIT MUTATION_CAMPAIGN ORACLE_CORRESPONDENCE
```

A transient object-read failure was observed once on the external volume
(`Not a valid object name`) and did not reproduce on immediate re-probe; all three objects
then read successfully. Recorded as an observation about the host volume, not as a custody
defect.

## 3. Effective toolchain identity (probed, not ambient prose)

| Tool | Observed identity | Provenance |
| --- | --- | --- |
| bun | **1.4.4** | `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` (realpath identical) |
| bun SHA-256 | `0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc` | matches the expected pin exactly |
| bun.lock | 1025255 bytes, SHA-256 `15d38d088d70a349d593cdc978d4d1fb90ffa809c4bb41388a7d7f8f53c99c86` | present at repo root |
| ambient PATH node | v26.0.0 (`/opt/homebrew/Cellar/node/26.0.0/bin/node`) | **not** v22.22.3 — ambient only |
| formal-shell node | **v22.22.3** (`/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node`) | `nix develop path:./tools/formal-verification` |
| formal-shell dafny | **4.11.0** (`/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny`) | same shell |
| formal-shell z3 | **Z3 version 4.16.0 - 64 bit** (`/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3`) | same shell |
| formal-shell npm | 10.9.8 | same shell |

All formal identities match the expected pins. The ambient node is v26.0.0, so any
qualification step requiring v22.22.3 must run inside the formal shell; this is recorded
rather than silently substituted.

### 3.1 Cache writability (genuine out-of-workspace store)

The default Nix fetcher cache at
`/Volumes/UserData/Users/chistyakov/.cache/nix/fetcher-cache-v4.sqlite` is **read-only** and
refused the shell:

```
attempt to write a readonly database (fetcher-cache-v4.sqlite)
```

Supplying a writable out-of-workspace `XDG_CACHE_HOME=/tmp/c5r3-nix-cache` resolved it with
no shim, no altered guard and no version substitution: the shell then reported the pinned
dafny/z3/node identities above. This is the effective environment to use for formal work.

## 4. Read-only native surface inventory (actual paths found)

| Surface | Path found |
| --- | --- |
| Subject registration registry | `tools/formal-verification/status/registrations.ts` |
| Subject receipt module (schema) | `tools/formal-verification/status/twl-tl01.composed.receipt.ts` |
| Freshness consumer (validator) | `tools/formal-verification/status/freshness-status.ts` (+ `.test.ts`) |
| Accepted-receipt index | `tools/formal-verification/status/accepted-receipts.index.json` |
| Artifact binding | `tools/formal-verification/status/canonical-artifact-binding.ts` |
| Composed proof family | `tools/formal-verification/status/composed-proof-family.ts` |
| Proof coverage | `tools/formal-verification/status/proof-coverage.ts` |
| Selective requalification | `tools/formal-verification/status/selective-requalify.ts` |
| Canonical v2 acceptance witness | `tools/formal-verification/status/canonical-v2-acceptance.test.ts` |
| Status workflow notes | `tools/formal-verification/status/README.md` |
| TL01 composed campaign runner | `tools/formal-verification/verification/twl-tl01.composed.campaign.ts` |
| TL01 oracle harness (model) | `tools/formal-verification/verification/twl-tl01.oracle-harness.dfy` (+ `-js.dtr`, `.js`) |
| TL01 formal model | `tools/formal-verification/verification/twl-tl01.terminal-liveness-and-qualification-admission.dfy` |
| TL01 audit runner | `tools/formal-verification/verification/twl-tl01.audit.mjs` |
| TL01 mutation runner | `tools/formal-verification/verification/twl-tl01.mutants.mjs` |
| TL01 correspondence check | `tools/formal-verification/verification/twl-tl01.correspondence-check.ts` (+ receipt json) |
| TL01 E roster / subkeys | `twl-tl01.e-roster.json`, `twl-tl01.e-subkeys.json`, `twl-tl01.e-roster-check.ts` |
| TL01 row artifacts | `twl-tl01.admission-rows.txt`, `twl-tl01.oracle-rows.txt`, `twl-tl01.producer-rows.txt` |
| TL01 regression roster receipt | `tools/formal-verification/verification/twl-tl01.regression-roster-receipt.json` |

The subject id string `twl-tl01.terminal-liveness-and-qualification-admission` is referenced
by: `verification/twl-tl01.composed.campaign.ts`, `verification/twl-tl01.audit.mjs`,
`verification/twl-tl01.mutants.mjs`, `verification/twl-tl01.oracle-harness.dfy`, and
`status/ctx01c2.composed.receipt.test.ts`.

Observer-environment contract (as consumed by the freshness validator): `freshness-status.ts`
carries a `HostToolObservation` observer with `dafny`, `node` and `recordedToolPath`
components, a `SUPPRESSED_OBSERVER` fallback, and a host probe (`probeHostEnvironment`)
invoked only when an explicit observe-host style flag is set. With the observer suppressed
the recorded toolchain identity cannot be confirmed — matching the reported
`TWL_TL01_OBSERVER_ENVIRONMENT_EXECUTION_NOT_ESTABLISHED` residual. The exact invocation
semantics are to be read from the file in W2b before use; no invocation is guessed here.

## 5. ACT-owned evidence paths (created fresh)

```
.factory/evidence/ACT-CLINEMM-TWL-TL01-C5-R3-RECEIVING-WITNESS-NATIVE-ACCEPTANCE-AND-FINAL-SEAL-01/
  w0-preflight-custody-toolchain-inventory.md   (this file)
```

C5-R2 raw failures and the successful candidate receipt are retained unmodified; nothing
pre-existing was rewritten or removed.

## 6. Commands actually executed for this record

All commands ran with cwd `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (or with
`git -C` against it). Principal probes:

```
git rev-parse HEAD ; git rev-parse HEAD^{tree} ; git branch --show-current ; git remote -v
git status --porcelain=v1 --untracked-files=all
ls -a .git/ | grep -Ei 'MERGE_HEAD|REBASE|CHERRY_PICK|BISECT|rebase-|sequencer|REVERT'
git stash list --format='%gd|%H|%gs'
git cat-file -t <9b67839c|e8897c8d|cb78d9ba>
git merge-base --is-ancestor <each> HEAD ; git merge-base HEAD e8897c8d1... ; git rev-list --count fecae155..HEAD
git reflog --date=iso -20
~/.bun/bin/bun --version ; realpath ... ; shasum -a 256 ...
/opt/homebrew/bin/node --version ; realpath ...
shasum -a 256 bun.lock
XDG_CACHE_HOME=/tmp/c5r3-nix-cache nix develop path:./tools/formal-verification -c bash -c 'dafny --version; z3 --version; node --version; which dafny z3 node'
ls tools/formal-verification/status ; ls tools/formal-verification/verification | grep -i twl-tl01
grep -rln 'twl-tl01.terminal-liveness-and-qualification-admission' tools/formal-verification
grep -n 'observer' tools/formal-verification/status/freshness-status.ts
ls .factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01/c5r2-fresh-4/
```

No environment secrets were captured; only tool identities, paths, digests and git metadata.

## 7. Preflight verdict

Admission prerequisites are met: custody CLEAN, toolchain pinned and hash-verified, formal
identities exact inside the pinned shell, writable out-of-workspace Nix cache established,
native surfaces located without guessing, ACT evidence directory created.

One material finding is carried forward to W2a, not treated as a blocker: the reported C5-R2
lineage SHAs are **not ancestors** of the current ENTRY because `main` was rebased; reuse of
C5-R2 evidence must therefore be justified by native input closure and blob equivalence
against the current subject rather than by ancestry.



