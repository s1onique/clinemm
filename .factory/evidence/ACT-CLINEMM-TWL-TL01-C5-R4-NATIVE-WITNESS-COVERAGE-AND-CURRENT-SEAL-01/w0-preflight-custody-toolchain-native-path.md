# C5-R4 W0 preflight — custody, effective toolchain, native writer/observer path

ACT: ACT-CLINEMM-TWL-TL01-C5-R4-NATIVE-WITNESS-COVERAGE-AND-CURRENT-SEAL-01
Subject: twl-tl01.terminal-liveness-and-qualification-admission
Scope: TWL_TL01_COMPOSED_SOURCE_QUALIFICATION
Mode: QUALIFICATION_ONLY · PRODUCTION_DELTA=NONE · PUSH=NONE · NO_DEDICATED_TESTBED · LIVE_BEHAVIOR_NOT_OBSERVED

## 1. ENTRY custody (observed this session, nothing inherited)

| Fact | Observed value |
| --- | --- |
| Repository top-level | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| origin | `git@github.com:s1onique/clinemm.git` |
| Branch | `main` |
| ENTRY_HEAD | `7b338d6247c18fc483691e584226c3af9a2c00ef` |
| ENTRY_TREE | `92708daa8712478e52dcf8065cc37748c6412f13` |
| `git status --porcelain \| wc -l` | `0` (clean tracked/staged/untracked; no untracked exemption needed) |
| Git operation markers in `.git` | none (`NO_GIT_MARKERS`) |

Custody classification: **CLEAN**.

### 1.1 Protected stashes (present, preserved, untouched)

```
cb839fdfc7e47df720c924c98b9ec6a744b0226d stash@{0} On main: daf01-wip
7e501263a5a52a1793458e4d273ab29f9622461d stash@{1} WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency
```

Both expected protected stashes are present. No other stash exists in this checkout. Neither was
popped, applied or otherwise modified.

## 2. Effective toolchain (probed by execution)

| Observation | Value |
| --- | --- |
| `~/.bun/bin/bun --version` | `1.4.4` |
| realpath of bun | `/Volumes/UserData/Users/chistyakov/.bun/bin/bun` |
| bun SHA-256 | `0a2237cdcfa0d16ef501d9acca9f0026309ef348bea7393a64e8d1e3609565cc` — matches the expected pin exactly |
| `which -a bun` | bun is **not** on the ambient PATH (exit 1) — must be supplied on the child PATH explicitly |
| `/opt/homebrew/bin/node --version` | `v26.0.0` (ambient only; not the pinned formal node) |

`bun` must therefore be placed on the effective child `PATH` and the formal toolchain
(dafny 4.11.0 / z3 4.16.0 / node v22.22.3) must come from
`nix develop path:./tools/formal-verification` with a writable out-of-workspace `XDG_CACHE_HOME`.

### 2.1 Pinned formal shell probed this session (exit 0)

```
mkdir -p /tmp/c5r4-nix-cache /tmp/c5r4-tmp
XDG_CACHE_HOME=/tmp/c5r4-nix-cache TMPDIR=/tmp/c5r4-tmp PATH="$HOME/.bun/bin:$PATH" \
  nix develop path:./tools/formal-verification -c bash -c \
  'echo SHELL_OK; dafny --version; z3 --version; node --version; bun --version; which dafny z3 node bun'
```

Observed output:

```
clinemm formal-verification shell
  dafny: /nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny (4.11.0)
  z3   : /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3 (Z3 version 4.16.0 - 64 bit)
  node : /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node (v22.22.3)
  npm  : /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/npm (10.9.8)
SHELL_OK
4.11.0
Z3 version 4.16.0 - 64 bit
v22.22.3
1.4.4
/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny
/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3
/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node
/Volumes/UserData/Users/chistyakov/.bun/bin/bun
EXIT=0
```

Both previously reported environment prerequisites are therefore demonstrably solved in this
session: Bun 1.4.4 resolves inside the pinned shell via the explicit `$HOME/.bun/bin` PATH
prefix, and a writable out-of-workspace `XDG_CACHE_HOME`/`TMPDIR` lets the Nix shell build.
No shim, no guard relaxation, no version substitution.

## 3. Native path discovery (read from actual current files)

### 3.1 Campaign runner (the producer)

`tools/formal-verification/verification/twl-tl01.composed.campaign.ts` (1868 lines).

- Fixed four-phase roster: `MODEL_VERIFY_AUDIT`, `MUTATION_CAMPAIGN`, `ORACLE_CORRESPONDENCE`, `CONNECTED_TESTS`.
- CLI (`parseCampaignArgs`): `--ref <commit>`, `--out-dir <dir>`; `resolveConfinedOutputDir` confines the
  output dir to the ACT-owned evidence root below.
- Receipt filename `campaign-receipt.json`; schema `TWL_TL01_COMPOSED_QUALIFICATION_RECEIPT` v1.0.0.
- `measureSourceInputs` / `diffSourceMeasurements` snapshot whole-file sha256 of
  `TWL_TL01_COMPOSED_SOURCE_INPUTS` **before** and **after** the run and fail on any change.
- `TWL_TL01_COMPOSED_EVIDENCE_ROOT` is still the ORIGINAL TL01 definition ACT root:
  `.factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01`.

### 3.2 Current native source-input roster (25 entries)

The 25 `TWL_TL01_COMPOSED_SOURCE_INPUTS` entries include the formal model/harness/compiled oracle,
the frozen rows, the audit/mutation/comparator scripts, the campaign runner itself, the receipt
validator, `composed-proof-family.ts`, `registrations.ts`, `selective-requalify.ts`,
`freshness-status.ts`, the nix/package manifests, three production seams, the Elm transition model
and three connected-test files.

**Finding (matches the C5-R3 P0):** neither
`apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts` nor
`apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-receiving-authority.test.ts`
is present in that closure.

### 3.3 Current native corpus roster (19 files)

`CORPUS_TEST_RELS` (lines 960–980) contains exactly the 19 predecessor corpus files that produced
the reported 19 files / 106 tests. **Neither receiving witness is in `CORPUS_TEST_RELS`.**

### 3.4 Native validator / acceptance / status consumers

| Surface | Path |
| --- | --- |
| Typed receipt validator | `tools/formal-verification/status/twl-tl01.composed.receipt.ts` (822 lines) |
| Family dispatch (TWL_TL01_ADAPTER) | `tools/formal-verification/status/composed-proof-family.ts` |
| Registration / accepted-index authority | `tools/formal-verification/status/registrations.ts` |
| Selector | `tools/formal-verification/status/selective-requalify.ts` |
| Status authority | `tools/formal-verification/status/freshness-status.ts` |
| Accepted index | `tools/formal-verification/status/accepted-receipts.index.json` |

`TWL_TL01_ADAPTER` binds `subjectId`, `scope`, schema, phase roster, `requiredInputs`
(= the 25-entry roster), `entrypoint`, `receiptFilename`, `notIndexedReasonCode =
"TWL_TL01_BINDING_ACCEPTANCE_NOT_INDEXED"`, `custodyCodePrefix = "TWL_TL01"`,
`executionOwnerAct`, `confinedEvidenceRoot`, and a confined `resolveAcceptedReadContext` that
accepts ONLY a receipt inside `TWL_TL01_COMPOSED_EVIDENCE_ROOT_CONFINED`.

`grep -n 'twl-tl01' accepted-receipts.index.json` → **no match**. The TL01 subject has no
accepted index row yet, which is exactly the reported `TWL_TL01_BINDING_ACCEPTANCE_NOT_INDEXED`.

### 3.5 Observer environment (discovered semantics, not guessed)

`freshness-status.ts`:

- `probeHostEnvironment(recordedZ3Path)` spawns `dafny --version`, `node --version`,
  `bun --version` and returns a `HostToolObservation` (`dafny`, `node`, `bun`, `recordedToolPath`,
  `probeErrors`).
- `SUPPRESSED_OBSERVER` is the default: all identities `null`, `probeErrors: ["observer-host-suppressed"]`.
- `runCli`: `let observer: HostToolObservation = SUPPRESSED_OBSERVER; if (args.observeHost) observer = probeHostEnvironment(...)`.
- The flag is `--observe-host` (`parseArgs`, line 3658), documented in `status/README.md` line 38.
- `--strict` requires a non-empty `--require` selection (exit 2 otherwise) and exits 1 when any
  required subject is not `CURRENT`.

Canonical observer-enabled strict invocation:

```
bun tools/formal-verification/status/freshness-status.ts --strict \
  --require twl-tl01.terminal-liveness-and-qualification-admission --observe-host
```

The observer must run inside the pinned effective toolchain context so `dafny`/`node`/`bun`
resolve to the pinned identities. Default (suppressed) observation is not execution evidence.

## 4. Commands actually executed for this record

```
git rev-parse --show-toplevel ; git remote get-url origin ; git rev-parse --abbrev-ref HEAD
git rev-parse HEAD ; git rev-parse HEAD^{tree} ; git status --porcelain | wc -l
ls -a .git | grep -Ei 'rebase|MERGE|CHERRY|BISECT|REVERT'  -> NO_GIT_MARKERS
git stash list --format='%H %gd %s'
~/.bun/bin/bun --version -> 1.4.4 ; shasum -a 256 ~/.bun/bin/bun -> 0a2237cd...
which -a bun -> exit 1 (not found)
/opt/homebrew/bin/node --version -> v26.0.0
ls tools/formal-verification/ ; ls tools/formal-verification/status/ ; ls verification/ | grep -i tl01
grep -n 'CORPUS_TEST_RELS|LIVENESS_TEST_REL|RECOVERY_TEST_REL' .../twl-tl01.composed.campaign.ts
grep -n 'twl-tl01' tools/formal-verification/status/accepted-receipts.index.json -> no match
grep -n 'twl' tools/formal-verification/status/registrations.ts
```

## 5. Preflight verdict

Custody CLEAN, bun pin hash-verified (1.4.4), native producer/validator/selector/status surfaces and
the observer flag discovered from source. The two reported qualification-coverage facts are confirmed
by direct inspection: the receiving witness sources are absent from the 25-entry input closure and
from the 19-file `CORPUS_TEST_RELS`, and no TL01 accepted index row exists.
