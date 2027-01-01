# C9 / W5 / R4 — the REGISTERED native CLI actually executes ALL FIVE phases

ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
Source subject of the observed run: `b3d2ccd1e3c73adffbb910b0baca6f758d8c3151`

Command (registered entrypoint, unchanged invocation contract):

```
~/.bun/bin/bun tools/formal-verification/verification/alm05.composed.campaign.ts \
  --ref HEAD --out-dir .factory/evidence/<C9>/w5/cli-five-phase-3
```

## What the driver now does (observed, not claimed)

`ALM05_PHASE_CHILD_ROSTER` declares REAL children for ALL FIVE ordered phases:

| Phase | Children executed | Kind |
| --- | --- | --- |
| MODEL_VERIFY_AUDIT | 7 | 6 × pinned `dafny verify|audit` + `alm05.model.summary.ts` |
| ORACLE_GENERATION | 1 | `alm05.oracle.runner.ts` (confined `--target py`, model+oracle copied) |
| MUTANT_ROSTER | 1 | `alm05.mutation.roster.ts` (14 isolated copies, direct `dafny verify`) |
| CORRESPONDENCE_WITNESS | 1 | `alm05.correspondence.witness.ts` (spawns the joined-run comparator) |
| ADVERSE_CONTROLS | 1 | `alm05.adverse.controls.ts` (16 controls vs the strict parser) |

Every child is a direct `spawnSync` child process; the driver captures command,
argv, direct exit, stdout/stderr digests and the artifact SHA-256 of every
declared artifact, and FAILS CLOSED on: undefined roster, non-zero exit, empty
artifact, absent child-authored artifact, unconfined path, never-executed child.

## Observed run result (actual bytes, this checkout)

`campaign/campaign-diagnostics.json`: `accepted: false`, `receiptPath: null`,
failures limited to the CORRESPONDENCE_WITNESS phase:

```
ALM05_PHASE_CHILD_EXIT:CORRESPONDENCE_WITNESS:correspondence-witness:1
ALM05_PHASE_CHILD_ARTIFACT_MISSING:CORRESPONDENCE_WITNESS:correspondence-comparator.json
...
```

`summary-correspondence-witness.json`: `{"accepted": false, "cause":
"missing_input:.../observations.jsonl"}` — the witness fails closed because the
R/T observations artifact does not yet exist (owned by c9-semantic-relations /
c9-correspondence-run). **No campaign-receipt.json was written.**

Real facts produced by the four passing phases in this same run:

- `summary-model-verify-audit.json`: model 33 verified / 0 errors, oracle 1 / 0,
  restore 33 / 0, and 0 findings in all three `dafny audit` logs.
- `summary-oracle-generation.json`: `executed: true`, backend `--target py`,
  exit 0, oracleSourceSha256 `fe8e8fd4…`, `oracle.exit` = `0`, 13 D rows in
  `oracle.stdout.log`.
- `summary-mutant-roster.json`: `rosterSize: 14`, `killedCount: 14`,
  `restoredAll: true`, modelSha256 `4a63b5c1…` (byte-identical restore).
- `summary-adverse-controls.json`: `rosterSize: 16`, `intendedCount: 16`.
- `pinnedEnvironment` recorded in diagnostics: `PATH` forwarded; `VTK_DAFNY_BIN`,
  `VTK_DAFNY_VERSION`, `VTK_Z3_PATH`, `VTK_Z3_VERSION`, `VTK_BUN_BIN` = `absent`.
  The pinned runtime for bun children resolves via `alm05ResolveBunExecutable()`
  (operator pin `VTK_BUN_BIN` wins, else the executing runtime itself), because
  a bare `"bun"` is not on the child PATH.

## Defects found by RUNNING the CLI (not by reading it) and repaired

1. `bun` was not resolvable in the child environment → 5 runner children were
   recorded NOT_EXECUTED. Fixed: `alm05ResolveBunExecutable()`.
2. The untracked confined evidence root made `git status --porcelain` non-empty
   → `ALM05_CLI_WORKTREE_DIRTY_AFTER`. Fixed to the incumbent convention:
   `--untracked-files=no` (tracked-only cleanliness, as in ctx01c2).
3. `oracle.stderr.log` is legitimately empty for a clean oracle run → an
   `.stderr.log` that is empty is now an observed fact, not a missing artifact.
4. The oracle `include`s the model and `dafny run` writes its build tree next to
   the source → the runner copies BOTH into a confined `oracle-build/` inside the
   invocation root, so the repository worktree stays clean. `oracle.exit` is
   written with the strict bare-exit encoding.
5. `M06`'s pattern occurs twice in the model (function body + a later lemma
   precondition). The arity guard refused it. The original C8 runner used
   `perl s///` (FIRST occurrence); the roster now matches that exactly and
   records that the substitution is first-occurrence.
6. Runner children no longer declare a `stdoutArtifact` outside the declared
   artifact roster (`ALM05_COLLECT_ARTIFACT_FOREIGN`).

## Content-derived receipt validation (R4b)

`status/alm05.composed.content.ts` derives outcomes from ACTUAL artifact bytes
(verify counts, audit findings, oracle row set, per-mutant postcondition vs
survived/syntax/wrong cause, per-adverse refusal+cause, per-key correspondence
comparison list) and refuses any receipt claim that differs. Executed:
`alm05.composed.content.test.ts` 20 pass / 0 fail; `alm05.composed.driver.test.ts`
7 pass / 0 fail (SYNTHETIC fixture children, solver-independent); combined
driver+collector+receipt+content 79 pass / 0 fail.

## Residual (explicit, not waived)

- `observations.jsonl` (R/T observations) has no producer yet → the
  CORRESPONDENCE_WITNESS phase fails closed and no accepted campaign receipt can
  exist. That premise belongs to c9-semantic-relations / c9-correspondence-run.
- Pinned solver identity (`VTK_Z3_PATH` / `Z3 4.16.0`, Node 22) is still not
  observed on this host (see w6/TOOLCHAIN.md) → c9-native-current stays blocked.
