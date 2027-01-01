# ALM-05 C9 W1/R1 — foreign-oracle-row and stale-observation provenance repair

ACT: `ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01`
Item: `c9-provenance`
Class: **REAL_PRODUCTION_SEAM** (actual collectors + actual validator executed;
controlled synthetic fixtures used only as negative/positive INPUTS).
LIVE_BEHAVIOR_NOT_OBSERVED. PUSH=NONE.

## 1. Reproduction on the admitted source (before any edit)

`w1/repro-p0.ts` executes the ACTUAL `collectAlm05DCorrespondence`,
`collectAlm05ECorrespondence`, `collectAlm05ObservedRows` and
`validateAlm05Correspondence` from the admitted HEAD against the ACTUAL C8
oracle stdout (`...C8.../w5/oracle-rows-py.txt`, SHA-256
`5bcbdcc5c2075ed73016c59c19603627d8ae160b6b3ba7ade2ab968be669ac44`, 16 lines).
Output: `w1/repro-p0.before.json`.

| Control | Observed BEFORE the repair |
| --- | --- |
| Baseline positive | `dReasons=[]`, `dRowCount=13`, `rtRowCount=22`, `verdictAccepted=true`, `comparableCount=36` |
| **P0-01** foreign D row `Q99_foreign_subkey\tUNKNOWN` appended | `dReasons=[]` (silently ignored), `dRowCount=13`, `verdictAccepted=true`, `verdictReasons=[]`, `comparableCount=36` |
| **P0-02** observations produced against digest `B` while the run expects `A` | `collectorReasons=[]`, `rowDigestStampedByCollector = aaaa…` (caller digest A minted over producer digest B), `joinedVerdictAccepted=true`, `joinedReasons=[]`, `joinedComparableCount=36` |
| Exit-evidence encoding | `parseInt("0abc") === 0` (permissive acceptance) |

Both P0 defects are reproduced on the actual production seam. They establish
guard necessity; they are **not** evidence that the historical C8 run used
stale or foreign data.

## 2. Bounded correction implemented

### D path — strict protocol discrimination
`tools/formal-verification/verification/alm05.correspondence.collectors.ts`

- New `ALM05_D_ALLOWED_NON_ROW_LINES`: the ONLY admitted non-row lines are the
  exact documented Dafny diagnostics (`Dafny program verifier did not attempt
  verification`, `Dafny program verifier finished with N verified, M errors`).
- Any other line that is not a well-formed row is a rejection reason:
  unknown name with columns → `oracle_foreign_row:<name>` (P0-01 guard);
  known name with wrong column count → `oracle_malformed_row:<name>`; known
  name with no columns → `oracle_malformed_row:<name>`; unknown bare line →
  `oracle_unrecognized_line:<prefix>`; empty or padded field →
  `oracle_malformed_row:<name>`; duplicate → `oracle_duplicate_subkey` (kept);
  missing → `oracle_missing_subkey` (kept).
- The observed row count/denominator is preserved (13 rows still emitted when a
  foreign row is present); nothing is filtered away silently.
- New `parseAlm05OracleExitEvidence(raw)` strict `^(0|[1-9][0-9]{0,2})$` parse:
  `"0abc"`, `""`, `"-1"` yield `oracle_exit_malformed:`; non-integer exit codes
  are refused in the collector too.

### R/T path — frozen producer provenance, never re-bound
- New `Alm05ObservationProvenance` (`sourceDigest`, `runId`, `witnessId`,
  `occurrence`) and `Alm05ObservationRunBinding` (`sourceDigest`, `runId`).
- `collectAlm05ObservedRows({ observations, expected })` VERIFIES provenance and
  never mints it. Refusals: `observation_missing_provenance`,
  `observation_malformed_provenance`,
  `observation_stale_provenance:<cell>:<producerDigest>`,
  `observation_missing_run`, `observation_wrong_run:<cell>:<runId>`,
  `observation_missing_witness`, `observation_missing_occurrence`,
  `duplicate_observation:<cell>`. A refused observation produces NO row and the
  row's `sourceDigest` is the ORIGINAL producer digest verbatim.
- New `parseAlm05ObservationArtifact(raw)`: JSONL (emitter output) or JSON
  array; a malformed line is a reason (`observation_artifact_malformed_line:<n>`),
  never dropped; empty artifact → `observations_empty`.

### Producer side
`apps/vscode/src/sdk/__tests__/alm05.observations.emitter.ts` (test/qualification
path only, inert by default, no new production wire fields):
`bindAlm05ObservationContext({ sourceDigest, runId, witnessId })`,
`clearAlm05ObservationContext()`, `readAlm05ObservationContext()`. Emissions
carry the installed provenance; an UNBOUND emission throws
`alm05_observation_unbound:<arm>:<key>` instead of writing invented provenance.
Occurrence defaults to the stable case identity `<arm>:<key>`.

### Joined run
`tools/formal-verification/status/alm05.correspondence.joined-run.ts`: requires
`--run-id` and `--expected-source-digest`; refuses on roster drift
(`input_roster_drift:<expected>-><actual>`); parses exit evidence strictly;
ingests the observation artifact through `parseAlm05ObservationArtifact`;
records artifact SHA-256 digests and invocation identity (report schema 2.0.0).

## 3. GREEN evidence

`~/.bun/bin/bun test tools/formal-verification/status/alm05.correspondence.provenance.test.ts tools/formal-verification/status/alm05.correspondence.validator.test.ts`

- `45 pass / 0 fail` (140 `expect()` calls) — 25 new provenance controls plus the
  20 preserved C8 manifest/collector/validator controls.
- All new controls run on the actual ingestion → validator path (real collectors
  over the committed oracle stdout and an emitted observation artifact, then the
  real independent validator). No hand-stamped validator rows.
- `alm05.correspondence.validator.test.ts` changed only to supply the now
  required fixture provenance; no assertion was weakened or removed.

## 4. Independent one-change ablations (`w1/ablate.sh`, `w1/ablation.log`)

Original collector SHA-256:
`73a6aa4cb54e98a7e673611f587e123282a4d0a9e8a45832f6acd4a7739090f9`.

| Ablation | Ablated SHA-256 | Result |
| --- | --- | --- |
| A — remove ONLY the `oracle_foreign_row` guard | `be744b60785d268218720d44bb56b1d525c23932ea239c56b9c6c0ad5857b74b` | `2 tests failed` — exactly the two P0-01 controls; `23 pass`; RC=1 |
| Restore A | `73a6aa4c…739090f9` | `RESTORE_A_BYTE_IDENTICAL yes` |
| B — remove ONLY the `observation_stale_provenance` guard | `7a53097dcf8bb300babbde476e58db7a8477954ee70fdb0f1f4d8aa4e5f8b081` | `2 tests failed` — exactly the two stale-provenance controls; `23 pass`; RC=1 |
| Restore B | `73a6aa4c…739090f9` | `RESTORE_B_BYTE_IDENTICAL yes` |
| Final re-run after restore | — | `45 pass / 0 fail`, RC=0 |

Each guard is independently load-bearing for exactly its own negative control,
and the restore is byte-identical.

## 5. Delta and scope

Source delta: `alm05.correspondence.collectors.ts`,
`alm05.correspondence.joined-run.ts`, `alm05.observations.emitter.ts`,
`alm05.correspondence.validator.test.ts` (fixture provenance only), new
`alm05.correspondence.provenance.test.ts`.

Not changed: model, oracle, frozen corpus, manifest keys/denominators, the
independent validator's decision rules, any production runtime code, the C8
evidence blobs.

Residuals NOT claimed here: complete per-key semantic relations and the
remaining receiving/conservation witnesses (R2), the complete native/joined
input roster (R3), the executable native campaign and content-derived receipt
validation (R4), pinned toolchain readiness, native `CURRENT`.
