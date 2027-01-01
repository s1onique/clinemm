# ALM-05 C9 W5/R4 — executable native campaign CLI and content-derived receipt validation

ACT: `ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01`
Item: `c9-native-driver`
Class: **REAL_PRODUCTION_SEAM** for the CLI/phase execution engine and the
content-derived validator; the orchestration POSITIVE control uses explicitly
**SYNTHETIC fixture children** and is never accepted as native CQ evidence.
LIVE_BEHAVIOR_NOT_OBSERVED. PUSH=NONE.

## 1. Defect reproduced (C8)

The registered entrypoint `tools/formal-verification/verification/alm05.composed.campaign.ts`
only DECLARED and COLLECTED receipt values and exited 0 without executing any
phase; its declared argv was therefore non-executable as a campaign and no valid
campaign receipt could be produced by running it.

## 2. Implemented (this increment)

### Executable driver — `verification/alm05.composed.driver.ts`
- `ALM05_PHASE_CHILD_ROSTER`: the declared real child processes. Present for
  `MODEL_VERIFY_AUDIT` (6 pinned `dafny verify` / `dafny audit` children on the
  model + oracle + restore) and `ORACLE_GENERATION` (`dafny run <oracle>` with
  stdout/stderr artifacts). `CORRESPONDENCE_WITNESS`, `MUTANT_ROSTER` and
  `ADVERSE_CONTROLS` deliberately have **no** runner yet and therefore FAIL
  CLOSED (`ALM05_PHASE_CHILD_UNDEFINED:<phase>`).
- `executeAlm05Phases`: runs the five ordered phases as direct child processes
  through an injectable `Alm05ChildRunner` (production = `spawnSync` with the
  supplied env), writes each child's stdout/stderr into the confined invocation
  root, records direct command + argv + exit + artifact SHA-256, and DERIVES the
  phase outcome from all mandatory records. Non-zero/signal exit, empty output,
  unconfined artifact path, or a never-executed child make the phase FAIL/
  NOT_EXECUTED — never PASS.
- `runAlm05ComposedCampaign`: binds the immutable SUBJECT from git
  (`rev-parse <ref>^{commit}`, `<ref>^{tree}`, `status --porcelain` before and
  after), derives the 55-path closure digest from the ACTUAL committed blobs
  (`git cat-file blob <commit>:<path>`), derives the 13 oracle subkeys from the
  ACTUAL `oracle.stdout.log` content, calls the existing
  `collectAlm05ComposedReceipt` collector, and writes
  `campaign/campaign-receipt.json` **only** when every lawful condition holds.
  Otherwise it writes `campaign/campaign-diagnostics.json` with the named
  failures and returns exit 1 (never a passing echo).
- The registered CLI entry lives in `alm05.composed.campaign.ts` behind
  `if (import.meta.main)` and loads the driver ONLY as the process entrypoint,
  so importing the module (registrations.ts) still executes nothing.

### Content-derived receipt validation — `status/alm05.composed.content.ts`
`validateAlm05ReceiptContent({ receipt, readArtifact })` independently DERIVES
the outcome by parsing the ACTUAL bound artifact CONTENTS: Dafny verify summary
counts (`N verified, M errors`), audit findings, oracle subkey rows (absent /
duplicate / foreign), per-mutant intended-postcondition diagnostics (survived,
syntax-like non-semantic, wrong cause), per-adverse-control refusal + intended
cause, and the correspondence comparator's per-key comparison list. It then
compares the receipt's CLAIMS (oracle emission, mutation kills, adverse
refusals) with the derived sets and refuses any mismatch. Receipt-supplied
PASS/exit/killed/emitted/refused fields are never trusted.

### Execution owner / confined root
`ALM05_EXECUTION_OWNER_ACT_ID` is now the C9 act, so `ALM05_COMPOSED_EVIDENCE_ROOT`
(the confined root enforced by the parser, registration and driver) is the C9
evidence root. The DEFINING act identity (`ALM05_COMPOSED_ACT_ID`, C8) and the
historical C8 receipt path semantics are preserved in the closure/delta records.

## 3. Executed evidence

| Run | Result |
| --- | --- |
| `bun test verification/alm05.composed.driver.test.ts` | **7 pass / 0 fail** (142 expects) — five-phase orchestration with SYNTHETIC fixture children (44 children, artifact hashes, phase order), undefined-phase fail-closed, non-zero exit, empty output, never-executed child, content-derived oracle subkey derivation |
| `bun test status/alm05.composed.content.test.ts` | **20 pass / 0 fail** (25 expects) — positive SYNTHETIC fixture plus 18 independent adverse controls (failing/empty/malformed/missing/fake/foreign/duplicate/survived/syntax/wrong-cause/count-only/claim-mismatch/missing-phase) and the ACTUAL committed C8 oracle stdout |
| `bun test alm05.composed.receipt.test.ts alm05.composed.collector.test.ts alm05.composed.driver.test.ts alm05.source.closure.test.ts` | **77 pass / 0 fail** (478 expects) — no regression on the native receipt/collector controls or the R3 closure |
| ACTUAL registered CLI run on the current HEAD (`--ref HEAD --out-dir .../w5/cli-pre-negative`) | exit non-zero, `accepted=false`, failures include `ALM05_PHASE_CHILD_UNDEFINED:{MUTANT_ROSTER,CORRESPONDENCE_WITNESS,ADVERSE_CONTROLS}`, `ALM05_PHASE_CHILD_EXIT:ORACLE_GENERATION:oracle-run:3`, workspace-dirty and missing-summary failures; **no** `campaign/campaign-receipt.json` written |

## 4. Explicitly outstanding (NOT claimed)

- Real runner children for `MUTANT_ROSTER`, `CORRESPONDENCE_WITNESS` and
  `ADVERSE_CONTROLS` are not implemented yet, so the campaign cannot reach a
  genuine accepted receipt. The CLI fails closed with named failures instead.
- The pinned environment (Dafny 4.11.0 / Node 22 / Z3 4.16.0 + solver identity)
  is not yet selected and exported by the driver; `env` is passed empty.
- `summary-*.json` artifacts are declared in the receipt contract but the driver
  does not yet synthesise them from derived facts, and the collector therefore
  reports them missing.
- No native acceptance, no native `CURRENT`, no host gate receipts and no final
  seal are claimed by this increment.
