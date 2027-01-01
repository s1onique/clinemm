# ACT-CLINEMM-OPD-02-C4-EXECUTABLE-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01

**Disposition: D2 — OPD02_C4_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED.**
Root NOT attested. No production delta. No existing formal-model delta. No TWL
delta. No dedicated testbed. No VSIX / packaging / install / live / push.

## 0. Admission, custody and frozen subject (W0)

- Observed `ENTRY_HEAD` = `8e6c6c28aec35904a0fa6953a9d2b3785cb3c9bf`,
  `ENTRY_TREE` = `2949cdb248338afaa9d7f4e32105a01d20948cac`, branch `main`,
  origin `git@github.com:s1onique/clinemm.git`, working tree CLEAN, no active
  Git operation marker (`MERGE`/`REBASE`/`CHERRY`/`BISECT`).
- Protected stash `stash@{0} … SEP01-baseline-vscode` PRESERVED. Four foreign
  / prunable worktrees PRESERVED (`acos-base-0f9`, `ci03-absence`, `ci03-red`,
  `wt-bjcc04c1`). No cross-checkout modification.
- Intervening integration `5dc3a6637..ENTRY_HEAD` classified by actual touched
  paths: two commits (`cacb9d620`, `8e6c6c28a`) adding three
  `ACT-CLINEMM-PRIVATE-TMP-R0-…-C5` evidence documents and modifying
  `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
  — an UNRELATED ACT. No OPD-02 production or witness path was touched.
- All ELEVEN frozen participant SHA-256 anchors re-verified byte-exact on the
  actual committed bytes (see `SHA256SUMS`).
- Toolchain: `~/.bun/bin/bun` = **1.4.4**; repo pin `packageManager: bun@1.4.4`.
  Homebrew Bun 1.3.14 NOT used.

### Pinned formal toolchain (established, W2a-2 prerequisite)

```
XDG_CACHE_HOME="$PWD/.opd02c4-scratch/xdg-cache" \
XDG_CONFIG_HOME="$PWD/.opd02c4-scratch/xdg-config" \
nix develop path:./tools/formal-verification --command \
  bash -c 'dafny --version; z3 --version; node --version'
```

Observed exactly the approved pins:

| tool | observed |
| --- | --- |
| dafny | `4.11.0` (`/nix/store/n51w75…-Dafny-4.11.0/bin/dafny`) |
| z3 | `4.16.0` (`/nix/store/0zi7hw…-z3-4.16.0/bin/z3`) |
| node | `v22.22.3` (`/nix/store/k1yy2d…-nodejs-22.22.3/bin/node`) |

Host Node v26 is NOT used as a substitute. No dependency was installed; the
flake (pinned nixpkgs `8c91a71d13451abc40eb9dae8910f972f979852f`) was reused
as-is and not modified.

**Authority limits observed and reported (not worked around):** the default Nix
fetcher cache `~/.cache/nix/fetcher-cache-v4.sqlite` is READ-ONLY in this
sandbox (`attempt to write a readonly database`), and a `/tmp` scratch path was
REFUSED by the host (`authority_not_established`). The writable XDG cache
therefore lived at a unique workspace-local scratch path
`$PWD/.opd02c4-scratch/`, which is EPHEMERAL and NOT committed.

## 1. C3 repair conserved; Q1–Q4 closed

### Q4 — frozen C3 witness re-executed on committed bytes

```
cd apps/vscode && ~/.bun/bin/bun x vitest run --config vitest.config.opd02c3.ts
```

`Test Files 1 passed (1)` / `Tests 6 passed (6)`.
Raw: `w2a1/c3-frozen-witness-raw.txt`.

### Q2 + Q3 — actual production wrapper and NON-LEGACY selected publication

New versioned witness
`apps/vscode/src/sdk/__tests__/opd02c4.executable-correspondence.witness.test.ts`
under its OWN new route `apps/vscode/vitest.config.opd02c4.ts`; the base route
gained exactly ONE bounded exclude entry. `9 passed (9)`.
Raw: `w2a1/c4-witness-raw.txt`.

- **Q2**: drives the ACTUAL production ingestion wrapper
  `recordModelBehaviorTrace` (not a replay of its component calls) over the
  module-level SINGLETON recorder whose `setSdkAbortCauseRecordProvider` is
  installed at module load, so record → retention → compiled-Elm resolver →
  tracker commit share ONE module instance. All five applied rows produced
  exactly 3 records and the exact read-back survived; for **W4-26** the
  read-back is the exact 68-character
  `twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum`
  (asserted NOT to be the `[STRING:<len>]` placeholder) with the coarse cause,
  exact detail, exact occurrence and a real committed seq where
  `pauseReason.seq === state.seq`. Negatives: an over-long NON-member still
  elides → `integrity_fault:unrecognized_producer_token`; a disabled recorder
  → 0 records, no minted cause.
- **Q3**: the NON-LEGACY path is driven with a real publication `seq`. Matched
  seq selects the committed reason with exact cause/detail/occurrence and the
  real header/panel formatters agree. Foreign/stale seq (−1, +1, +99) yields
  the TYPED `publication_identity_mismatch` fault with cause, detail and
  occurrence ALL ABSENT and `seq` equal to the SELECTED publication seq. An
  adverse control where only the reason's own seq drifted is likewise refused.
  The legacy fallback is conserved but shown non-qualifying for identity.
  **W4-15 vs W4-16** share `execution_stagnation_exhausted` yet differ in
  retained stop reason AND in BOTH real label and detail (W4-16 carries the
  reconnaissance label). **W4-25/26/27** share ONE coarse label while keeping
  three DISTINCT exact selected `stopReasonCode` values.

### Q1 — the false-GREEN fallback is non-qualifying; the strict successor refuses

New versioned successor
`tools/formal-verification/verification/opd02c4.strict-correspondence.ts`
IMPORTS the frozen C2 comparator (its bytes untouched) and EXECUTES its
`observeDetail`, so the defect is demonstrated on incumbent code.

`~/.bun/bin/bun tools/formal-verification/verification/opd02c4.strict-correspondence.ts`
→ exit 0, `FAILURES=0`, `ALL_PASS=true`. Raw:
`w2a1/q1-false-green-discriminator-raw.txt`.

On the CURRENT C3-repaired bytes, with NO ablation, a 74-character near-miss
(admitted token + `:extra`) is genuinely elided by the repaired sanitizer, and
the incumbent returns
`source=CLASSIFIER_PROJECTION:READBACK_ELIDED:[STRING:74]` with undefined
`sourceOccurrence` — a substitution classified
`NON_QUALIFYING_SUBSTITUTED_CLASSIFIER_AFTER_LOST_READBACK`. The C4
`observeDetailStrict` on the same row returns `status=REFUSED`,
`refusal=REQUIRED_READBACK_ELIDED:[STRING:74]`, with NO tag and NO source. The
valid conserved row is genuine GREEN on both (`tag=twl_control_plane`,
`source=BOUNDED_READBACK`, exact occurrence) and is not an elision placeholder.
**E9** preserved: `stagnation_reconnaissance` and `stagnation_recovery` are
read as distinct subtypes from the real retention, so coarse equality cannot
erase the subtype and a wrong required detail reaches the detail field.

## 2. W2a-2 — strict executable correspondence and trusted admission

New additive qualification artifacts (NO existing model, comparator or
predecessor byte edited):

* `tools/formal-verification/verification/opd02c4.compiled-correspondence.ts`
  — versioned strict 56-row comparator that IMPORTS the frozen C2 pipeline,
  re-transcribes the roster and asserts
  `FROZEN_ROSTER_SHA256 = 908d73654975404fdaed892c81724e5b719810d5b46320f37d6c0da35084b7af`
  (matched byte-exact), builds a FRESH process-owned compiled-JS oracle, and
  applies a C4 STRICT detail gate
  `required=19 observed=19 refused=0 substituted=0`. The predicate was
  corrected to the incumbent applied-terminal condition
  (aborted + applied + runtime_controlled_stop + both authority and reason).
  There is NO `CLASSIFIER_PROJECTION:READBACK_ELIDED` path for a REQUIRED
  production field.
* 25 additive required C4 rows, GREEN with per-row source/evidence class:
  `C4-transport-retention 7/7`, `C4-publication-identity 10/10`,
  `C4-presentation 3/3`, `C4-privacy 5/5`
  → `C4_TOTAL rows required=25 compared=25 passed=25 failed=0`,
  `FAILURES=0`, `ALL_PASS=true`. Raw:
  `w2a2/c4-strict-comparator-with-additive-raw.txt`.
* `tools/formal-verification/verification/opd02c4.compiled-correspondence.controls.ts`
  — 37 controls driving the REAL exported `admitC2` / `parseOracleRowsC2` /
  `admitAndCompareC2` on ONE fresh live invocation; every control result is
  labelled `NONQUALIFYING_CONTROL_ONLY`.

Control roster, final run (raw `w2a2/c4-controls-roster37-raw.txt`):

```
CONTROLS total=37 satisfied=37 refusals=30 zero_consumption=true comparison_calls=37 ALL_SATISFIED=true
```

**30 refusals each consumed ZERO** — every one reported
`dispatch=0 compared=0 rows=0`, i.e. no row, no field comparison and no
comparison dispatch was consumed, with the exact admission token reached:
`INVOCATION_CAPABILITY_ABSENT`, `SOURCE_ABSENT`, `ARTIFACT_ABSENT`,
`ARTIFACT_DIGEST_DRIFT`, `ARTIFACT_SIZE_DRIFT` (151019!=1),
`ARTIFACT_NOT_REGULAR_IN_SCRATCH` (a REAL symlink AND a REAL foreign repo
path), `HARNESS_DIGEST_DRIFT`, `HARNESS_NOT_FROZEN_ANCHOR`,
`SUBJECT_HEAD_DRIFT`, `SUBJECT_TREE_DRIFT`, `INPUT_CLOSURE_DRIFT`,
`STEP_NOT_CLEAN:build:3`, `STEP_ROSTER:build`,
`ROSTER_DIGEST_MISMATCH`+`ROSTER_NOT_FROZEN_ANCHOR`, `RAW_ABSENT`,
`ROW_LINE_COUNT:55!=56`, `RAW_DIGEST_DRIFT`+`RAW_FILE_DISAGREES`,
`RAW_PARSED_DIAGNOSIS_MISMATCH` (coherent rehash), `ORACLE_DUPLICATE_ROW_ID`,
`ORACLE_IDS_NOT_EXACT_ORDER`, `ORACLE_ROW_COUNT` 55 and 57,
`ORACLE_MALFORMED_DETAIL`, `ORACLE_MALFORMED_ENUM`,
`ORACLE_MISSING_BEGIN_MARKER`, `ORACLE_DUPLICATE_BEGIN_MARKER`,
`ORACLE_ROW_OUTSIDE_FRAMING`, `ORACLE_EMPTY_FIELD`, `ORACLE_EMPTY_ROSTER`,
`ORACLE_MALFORMED_ROW_LINE` (a real extra tab field).

**7 runs reached the real comparison at `dispatch=56`, `rows=56`**: the
positive is `ok=true rowsPassed=56 detail=25/25`; and six valid-shaped
wrong-content controls REACH their intended field rather than dying on
metadata drift — `R3_E9_DETAIL_COLLAPSE` hits exactly
`W4-16-rt-reconnaissance:detail` (`rowsPassed=55 detail=24/25`) with the coarse
diagnosis unchanged; `R3B` hits `W4-15-rt-stagnation-recovery:inputKey` with
detail still 25/25; `C4_VALID_SHAPED_WRONG_DETAIL_W426` hits
`W4-26-rt-twl-controlplane-noitem:detail`; the W427 control hits
`W4-27-rt-twl-controlplane-nosuccessor:detail`; `C4_VALID_SHAPED_WRONG_HOLD_W406`
hits `W4-06-hold-suppress:inputKey`; `C4_VALID_SHAPED_DUPLICATE_KEY_W401` hits
`W4-01-controller-cancel:inputKey`, so a duplicated identity key is NOT
leniently de-duplicated.

### Honest limits recorded, not papered over

* `C4_VALID_SHAPED_WRONG_OCCURRENCE_W416` was **SKIPPED, not faked**: the frozen
  W4-16 input identity carries no literal occurrence token, so no valid-shaped
  foreign-occurrence mutation of that row exists in the raw form.
* The incumbent admission has **no working-tree-cleanliness check** — it compares
  recorded `HEAD`/`TREE` only. A dirty-but-uncommitted subject is therefore not
  detected by it; recorded as a NOTE, with no control invented.
* A runtime-swapped loaded module cannot be exercised without forbidden
  production mutation; loaded-module binding is carried by the input-closure
  digest, whose refusal (`INPUT_CLOSURE_DRIFT`) is proved.
* `comparison_calls=37` counts `admitAndCompareC2` invocations; the ACTUAL
  comparisons are the 7 at `dispatch=56`.

## 3. W2b-1 — formal proof and executable oracle

**Transitive include closure DERIVED, not assumed.**
`opd02c1.compiled-oracle.harness.dfy` has exactly ONE include
(`include "opd02.pause-authority.dfy"`, line 37);
`opd02.pause-authority.dfy` has ZERO includes. Closure =
`{opd02c1.compiled-oracle.harness.dfy (506 lines),
opd02.pause-authority.dfy (793 lines)}`.

**Every member explicitly `dafny verify` AND `dafny audit`:**

| member | verify | audit |
| --- | --- | --- |
| `opd02.pause-authority.dfy` | `47 verified, 0 errors` (exit 0) | `0 findings` (exit 0) |
| `opd02c1.compiled-oracle.harness.dfy` | `4 verified, 0 errors` (exit 0) | `0 findings` (exit 0) |

Raw: `w2b1-perfile-verify-audit-raw.txt`
(sha256 `0341d4d632fb822e2642c667f900fbf5d7d247fa29b2c91f4668af42b8fb9d08`).
Because both members audit with 0 findings, no imported-stdlib finding
adjudication was needed. A build of the include harness does NOT certify the
include members — that separation is preserved by the separate per-file logs.

**Assumption / no-bypass scan:** `grep -nE
'\bassume\b|assume\s*\{|noVerify|verify false|expect\s|/trustM|--trust'` over
BOTH members returned NO matches, and `grep -cE '\bassume\b'` = 0 each. (A
looser first scan matched only lemma/method signatures via the `()` pattern —
not assumptions; re-scanned precisely.)

**Thin versioned C4 transport relation** — new additive
`tools/formal-verification/verification/opd02c4.transport.dfy` (module
`Opd02C4Transport`) which `include`s the FROZEN model and `import opened
Opd02PauseAuthority`. It models ONLY the C3-repaired transport boundary,
source-mapped to the actual bytes: the five EXACT admitted tokens (exact
membership, not a prefix test), the key-scoped `{"stopReason"}` exemption, the
UNCHANGED 64-char generic ceiling, and `FORBIDDEN_PAYLOAD_KEYS` redaction. No
existing model or lemma was edited. Verification: `17 verified, 0 errors`
(exit 0); audit `0 findings` (exit 0). Raw:
`w2b1-transport-model-verify-audit-raw.txt` (sha256 `a881cd72…`).

Named obligations: `T_C4_1_RecognizedLongTokenSurvives` (the 68-char token
survives exactly → `ExactConserved` → `Caused(TwlControlPlaneBoundExhausted)`),
`T_C4_2_NearMissUnderConservedKeyIsElided`, `T_C4_2_KeyScopedExemption`,
`T_C4_2_ArbitraryLongIsElided`, `T_C4_3_LossCannotCreateCause` (a long value not
BOTH under the conserved key AND an exact member is elided and reads back as
`DiagnosisIntegrityFault(UnrecognizedProducerToken)` — never `Caused`),
`T_C4_4_CoarseEqualExactDistinct` (W4-26/W4-27 share coarse cause AND detail yet
`RTwlControlPlaneBoundNoItem != RTwlControlPlaneBoundNoSuccessor`),
`T_C4_4_ReconnaissanceDistinctFromRecovery`, `T_C4_5_SelectedCannotBorrow`,
`T_C4_5_MatchingSeqPreserves`, `T_C4_6_ForbiddenKeyStillRedacted`,
`T_C4_6_GenericLongContentStillElided`, plus reachability
`T_C4_R_ValidW426AndW427Reachable` and
`T_C4_R_AdverseElidedAndMismatchedReachable`.

One real obligation initially FAILED (`T_C4_6_GenericLongContentStillElided`,
16 verified 1 error, exit 4) because the hypothesis allowed
`k == KeyForbidden`; the missing `requires k != KeyForbidden` was added — a
genuine obligation, not a weakened theorem — after which the model verified
17/0.

**Compiled-JS oracle under pinned Node.** `dafny build --target:js` of the
incumbent harness first failed (exit 3) with `Cannot find module
'bignumber.js'`; the module exists at
`node_modules/.bun/bignumber.js@9.3.1/node_modules`, so an ABSOLUTE `NODE_PATH`
was supplied (nothing installed, no lockfile touched). Re-run: `4 verified,
0 errors`, `BUILD_EXIT=0`. Harness artifact `opd02c1-harness.js`, size 151019
bytes, sha256 `78ef1fe61b2447a8af8ec27929febff847ac52a13f82dade78c6318d04c28b5b`
— byte-identical to the incumbent C2 compiled-oracle identity. Running the
`.js` directly failed with `ReferenceError: require is not defined in ES module
scope` (the repo `package.json` declares `"type":"module"`); the SAME bytes run
as `.cjs` gave `ARTIFACT_RUN_EXIT=0` and 56 `ROW\t…` lines. Raw:
`w2b1-compiled-oracle-artifact-run-raw.txt` (sha256 `266b9c70…`).
The transport model was built and run the same way: `opd02c4-transport.js`,
123963 bytes, sha256
`eea1faaae8c628681fa2f99657489415a415f62a1ba01d62f3ce91cb0f646af2`,
`TRANSPORT_ARTIFACT_EXIT=0`, 12 `C4T_*` lines echoing the modeled boundary
(raw `w2b1-transport-artifact-run-raw.txt`, sha256 `c30399c5…`).

## 4. W2b-2 — semantic mutant campaign and controls

| group | result | raw |
| --- | --- | --- |
| 12 proof mutants (incumbent `opd02.mutants.ts`) | **12/12 killed**, `baselineClean:true`, `allKilled:true`, exit 0; model sha `7d42a4db…` unchanged; per mutant anchor count 1, named obligation, exit 4, `syntaxError:false`, `semanticRejection:true` | `w2b2-proof-mutants-summary.json` (sha256 `ebe22257…`) |
| 21 adverse modules (`mutants/opd02_m*.dfy`) | **21/21 exit 4, exactly one error each** — EXTERNAL-MODULE adverse controls per the inherited `adjudication-map.json`, NOT counted as 21 kills | `w2b2-adverse21-raw.txt` (sha256 `71bbb6aa…`) |
| 10 executable classes | **10/10 killed**, `baselineClean:true`, `baselineRows:56`, `modelBytesUnchanged:true`, exit 0 | `w2b2-exec-kills-summary.json` |
| T1–T4 new semantic classes | **4/4 killed** proof-level with named obligations, `baselineClean:true`, exit 0 | `w2b2-T1-T4-mutants-summary.json` |
| T1 executable production ablation | witness goes **RED** (exit 1, `Tests 4 failed \| 5 passed (9)`) | `w2b2-T1-ablation-RED-raw.txt` (sha256 `bf223116…`) |
| restore | pristine route **GREEN** (`Tests 9 passed (9)`, exit 0); post-ablation the compiled dist is byte-unmodified (the 68-char token still occurs exactly once) | `w2b2-T1-pristine-GREEN-raw.txt` (sha256 `b3e7bde3…`) |

**E9 LANDS ON THE DETAIL FIELD.** The `E9-DETAIL_PROJECTION_COLLAPSED` result
records `differenceCount 1`,
`differences [{id:"W4-16-rt-reconnaissance", field:"detail",
baseline:"stagnation_reconnaissance", mutant:"stagnation_recovery"}]`,
`requiredFields ["detail"]`, `fieldsAtIntendedRows ["detail"]`,
`requiredFieldsSatisfied true`, `killed true`, `anchorCount 1` — an unchanged
coarse cause with a WRONG subtype detail caught AT the detail field.

**Two real tooling defects found and fixed, not worked around.** (a) the C1
runner hardcodes `REPO=/Volumes/.../clinemm-review` (a FOREIGN clone), so a
versioned successor `opd02c4.exec-kills.mjs` derives the repo root from its own
location; during that work `import.meta.dir` turned out to be Bun-only
(undefined under Node) and the compiled artifact is CommonJS under
`"type":"module"` — both corrected by real means. (b) the T-runner first
reported 0/4 killed with `lemma=false` although every mutant exited 4: the
verify log showed Dafny reports failing postconditions by LINE NUMBER, so a
name substring match could never fire; genuine line-range attribution was added
and the re-run reported 4/4 with `lemmaReported true`, with NO kill criterion
loosened.

**T1 ablation mechanism.** The witness resolves the transport through the
COMPILED `@cline/shared` artifact. An ablated scratch copy was made by deleting
exactly one anchor
`,"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"` from
the compiled token list (303911 → 303840 bytes, single occurrence, ambiguity
checked), and a QUALIFICATION-ONLY route
`apps/vscode/vitest.config.opd02c4.t1-ablation.ts` aliases `@cline/shared` to it
(fail-closed: throws if the ablated copy is absent, never silently falling back
to pristine).

## 5. W2b-3 — replay and inherited route conservation (PARTIAL)

**Fresh disjoint C4 replay: 25/25 `ALL_PASS`** on the committed bytes
(sha256 `8652a18a…`), raw `w2b3-fresh-replay-c4-comparator-raw.txt`.

Inherited routes actually executed on the committed subject:

| route | result | raw |
| --- | --- | --- |
| OPD02 (`vitest.config.opd02.ts`) | **24/24** | `w2b3-route-opd02-raw.txt` |
| C3 (`vitest.config.opd02c3.ts`) | **6/6** | `w2b3-route-opd02c3-raw.txt` |
| C4 (`vitest.config.opd02c4.ts`) | **9/9** | `w2b3-route-opd02c4-raw.txt` |
| rendered consumers | **7/7** | `w2b3-route-rendered-consumers-raw.txt` |
| affected references (`task-work-ledger/affected-references.test.ts`) | **21/21** | `w2b3-route-affected-references-raw.txt` |
| **C1 integrated** (`opd02c1.ctx-c1-identified-discriminator.integrated.witness.test.ts`) | **5/8 FAIL** | `w2b3-route-opd02c1-raw.txt` |
| **formal ctx01c1 correspondence** | **57 MISMATCH, exit 1** | `w2b3-route-ctx01c1-correspondence-raw.txt` |

### BLOCKING DISCOVERY — the CTX route is a genuine mismatch

The C1 route fails 3 of 8: `C1-CTX-1` expected `requests:0` to be `requests:1`;
`C1-CTX-2` expected `finalOccupancy:null` to be `finalOccupancy:90`;
`C1-CTX-3` expected `unavailable` not to be `unavailable`.

Independently, the FORMAL `ctx01c1.correspondence.ts` was built against a fresh
oracle (`17 verified, 0 errors`) and run as `.cjs`: **exit 1 with 57 MISMATCH
lines**, oracle 95 rows, production uniformly `unavailable`/0.

This is NOT an artefact of how the correspondence was invoked: the runner
drives the REAL production seam
(`recordContextAccountingObservation` → `resolveContextAccountingReportForSession`,
`apps/vscode/src/sdk/context-accounting-report.ts`), and production still
reports 0 requests and `unavailable` where the verified model predicts 1
request, partial/complete coverage and occupancy 90. Both independent routes
therefore show the SAME signature.

**Attribution is NOT asserted.** C4 introduced NO production delta, so
pre-existence at `ENTRY_HEAD 8e6c6c28` is the likely explanation, but it has NOT
been demonstrated by a run at `ENTRY_HEAD`, and the coverage/identity
computation has not been adjudicated as genuine production defect versus
fixture artefact. This is an out-of-scope CTX matter: C4 is qualification-only
and CTX is a forbidden change surface.

Also NOT executed: `ctx01c2.{bounded-lifecycle,correspondence-harness,correspondence}.ts`
and `ctx01c2.composed.campaign.ts`; the ACT's `58+5+4` counts are therefore not
reconciled to an actual roster. The ACT's `affected incumbent 29/29` is not
reproduced either — the only discoverable affected route has **21** tests
(passing) and a matching 29-test route was not found.

## 6. Disposition

**D2 — OPD02_C4_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED.**

D1 is a conjunction and is NOT satisfied. GREEN on the committed subject:
Q1–Q4 closed with loaded exact-byte correspondence, strict 56+25-row oracle and
trusted admission with zero-consumption refusals, per-file verify+audit with
zero assumptions, the 12/21/10 incumbent campaign plus T1–T4 with exact
restore, and a fresh disjoint replay. **W3a (native scoped gate), W3b
(typed composed acceptance + literal CURRENT) and W4's final host gates were
NOT executed**, and W2b-3 has an unresolved CTX mismatch.

Root is NOT attested. No production, existing-model, TWL, or predecessor
evidence byte was modified; no VSIX, packaging, install, live run or push
occurred. All observations are SYNTHETIC_REAL, never LIVE.

## 7. W3a — the canonical native scoped route WAS executed and FAILS at A02

The canonical route was actually run on the committed subject (no fabrication,
no partial aggregate):

```
XDG_CACHE_HOME=$PWD/.opd02c4-scratch/xdg-cache (writable; the default
$HOME/.cache/nix/fetcher-cache-v4.sqlite is READONLY in this host)
nix develop path:./tools/formal-verification --command \
  bash tools/formal-verification/qualify.sh --adversarial \
  --target opd01-canonical-adversarial-gate
```

Pinned toolchain established by the shell itself: Dafny **4.11.0**, Z3
**4.16.0**, Node **v22.22.3**. Raw:
`w3a-native-scoped-route-raw.txt`.

Verdict — the gate FAILED closed at source admission, exit 1:

```
FAIL  OPD_A02_SOURCE_ADMISSION: 9 subject hash mismatches
OPD_QUALIFICATION_VERDICT=FAIL
```

**Rediscovered mismatch roster (NOT hardcoded), with attribution by the last
commit that touched each path:**

| subject | path | last touching commit | attribution |
| --- | --- | --- | --- |
| `production:pause-reason` | `apps/vscode/src/shared/pause-reason.ts` | `519eba85c` | **OPD-02** |
| `production:turn-abort-origin` | `apps/vscode/src/sdk/turn-abort-origin.ts` | `519eba85c` | **OPD-02** |
| `production:turn-state-tracker` | `apps/vscode/src/sdk/turn-state-tracker.ts` | `519eba85c` | **OPD-02** |
| `production:turn-state-writer-provenance` | `apps/vscode/src/shared/turn-state-writer-provenance.ts` | `519eba85c` | **OPD-02** |
| `production:SdkController` | `apps/vscode/src/sdk/SdkController.ts` | `9b2314fd5` | TDI-01-C3 (UNRELATED) |
| `production:agent-runtime` | `sdk/packages/agents/src/agent-runtime.ts` | `14a741244` | CTX-01-C2 (UNRELATED) |
| `production:runtime-event-adapter` | `sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts` | `14a741244` | CTX-01-C2 (UNRELATED) |
| `production:sdk-session-event-coordinator` | `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `14a741244` | CTX-01-C2 (UNRELATED) |
| `production:message-translator` | `apps/vscode/src/sdk/message-translator.ts` | `f258568f5` | ALM-05-C1 (UNRELATED) |

So **4 of 9** are attributable to the admitted OPD-02 integration and **5 of 9
are UNRELATED DRIFT** from three other ACTs (TDI-01-C3, CTX-01-C2, ALM-05-C1).

**Why no versioned A02 successor was authored.** The ACT permits a successor
admission but forbids a "rehash-only shortcut" and states "Unrelated drift not
automatically blessed; exact blocker". Rebinding all 9 hashes would bless drift
produced by three unrelated ACTs that C4 has no authority to adjudicate, and
would also have to bless CTX-01-C2 — precisely the family carrying the
unresolved W2b-3 correspondence mismatch. The honest outcome is an exact
blocker, not a rebind.

Note this is a NEW, concrete data point for the W2b-3 CTX mystery: the CTX-01-C2
series (`14a741244`, `50220cfe4`) is the last writer of three of the nine
admitted OPD subject paths, including
`production:runtime-event-adapter` and `production:agent-runtime` — the very
accounting seam whose formal correspondence rejects with 57 MISMATCH lines.
