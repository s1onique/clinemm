# ACT-CLINEMM-HAA-04-03-C6-C1 — C6-L1 SCOPE COMPARABILITY AND NARROW E3 GATE COMPOSITION: FORMAL QUALIFICATION

ACT_ID=ACT-CLINEMM-HAA-04-03-C6-C1-COMPARABILITY-FORMAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 HAA04_03_C6_C1_COMPARABILITY_FORMALLY_SOURCE_QUALIFIED
HAA04_03_OVERALL=D2
OPERATOR_POLICY=DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF
ENTRY_HEAD=f5b3d6456d4ef5d592575ebd9a4c890b6eeb7fd2
ENTRY_TREE=f4a8a52939b90e461a5d9027c6e89f381daf95d7
SUBJECT_HEAD=ee64e43fd27d04a4a835d8c0af56dcc712503972
SUBJECT_TREE=73f37dcc69aadb7df61e10732f98dc481fd89c21
FINAL_HEAD/TREE=evidence commit on top of SUBJECT_HEAD adding this evidence root; exact SHA reported in the terminal report and host ledger settlement
C6_ACTUAL_REPAIRED_SOURCE_IDENTITY=f376290f3176ea01d8ab7ee5c359674d147dd53c / tree d725b924f78aacfab8d26043a05de90d70e61345 (evidence root .factory/acts/ACT-CLINEMM-HAA-04-03-C6/)

## W0 — Custody and focused baseline

- Repo `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`, branch `main`,
  origin `git@github.com:s1onique/clinemm.git`. ENTRY tree clean (only ACT-owned
  edits observed afterwards); no active Git operation; protected stashes
  `stash@{0} daf01-wip`, `stash@{1} WIP on main` preserved; existing prunable
  worktrees untouched (`haa0403c6c1-custody.txt`).
- C6 evidence manifest verified in its own root: 11 OK, 0 FAILED. C5 evidence
  manifest verified in its own root: 32 OK, 0 FAILED. Combined 43 OK, 0 FAILED
  (`haa0403c6c1-predecessor-manifest-verify.txt`).
- C6 FINAL `f376290f…` is the actual commit that delivered the explicit roster repair,
  its contract tests and its evidence. The production bridge file
  `sdk/packages/core/src/observability/pck-cache-latency/context-economics-bridge.ts`
  and the E3 kernel `context-economics-attribution.ts` are BYTE-IDENTICAL between
  C6 FINAL and SUBJECT (diff lines = 0, `haa0403c6c1-c6-source-identity.txt`).
- Entry baseline evidence:
  - `dafny verify --verify-included-files haa0403c6c1.scope-comparability.dfy` → 100 verified, 0 errors
  - core `context-economics-bridge.haa0403c6.test.ts` 11/11 and
    `context-economics-attribution.haa0403.test.ts` 17/17 → 28/28 PASS
  - C6 real-route witness 2/2 PASS: the incomplete-facts archive row still
    classifies `unknown` (C6-RED-1) and a positive known model boundary still
    classifies `scope-changed` (C6-CONTROL-1)
  - Extension typecheck: `bun run protos` (PROTOS_EXIT=0, regenerates gitignored
    artifacts) then `tsc --noEmit` TSC_EXIT=0.
- NO new production defect was reproduced in this increment; no production delta
  was made (production-only diff lines = 0, `haa0403c6c1-subject-diff.txt`).

## Selected production seam, roster and typed domain

`REQUIRED_SCOPE_DIMENSIONS` (ordered, exhaustive nine):
`taskId, modelId, requestedProviderId, servingProviderId, contextEpoch, providerRoute, requestFormat, instructionsDigest, toolSchemaDigest`.
`INVARIANT_SCOPE_DIMENSIONS = [taskId]` — absence on either side is not blocking for
this dimension only; a known disagreement still yields `changed`.
`classifyScopeComparability(previous, current)` and
`classifyGatedRequestSeries(evidence)` delegating positive branches to
`context-economics-attribution.ts::classifyRequestSeries`.

Typed boundary: `ObservedScopeFacts` optional string facts (`string | undefined`).
The implementation does NOT normalize, trim or reject empty text: a supplied
empty string `""` or placeholder text is an ESTABLISHED value; only `undefined`
is absent. Unknown extra object keys are not roster dimensions and are ignored at
runtime (asserted in the correspondence suite, not modeled in the 9-dimension
Dafny map). Truthfulness/authority of a supplied fact is a producer obligation,
outside this decision; the model does NOT demand a stronger domain than the
implementation checks. The model represents absence with explicit `FactAbsent`
and presence with `FactKnown(string)` using real Dafny string equality.

## W1 — Executable Dafny model and proof families

Files: `tools/formal-verification/verification/haa0403c6c1.scope-comparability.dfy`
(INCLUDES `haa0403.context-economics-attribution.dfy` unchanged) and the executable
harness `haa0403c6c1.harness.dfy`. Dafny 4.11.0 (`haa0403c6c1-dafny-version.txt`).
Verification mode: `dafny verify --verify-included-files` (actual verification of
the included kernel, not an assumption of inclusion):
- model: **100 verified, 0 errors** exit 0 (`haa0403c6c1-dafny-model.txt`) —
  includes the parent kernel's 49; parent alone verified separately 49/0.
- harness: **111 verified, 0 errors** exit 0 (`haa0403c6c1-dafny-harness.txt`).
- no bypass construct (assume / axiom / verify false / expect / extern); the
  correspondence runner's no-bypass static scan PASSES (`FAILURES=0`).
- `dafny audit` on model and parent: **0 findings** each
  (`haa0403c6c1-dafny-audit.txt`, `haa0403c6c1-dafny-audit-parent.txt`).

Named proof families (all verified in the model):
- C1-L1a: `C1_L1a_RosterExact` (|Roster| == 9, complete over the datatype, distinct),
  `C1_L1a_TotalDeterministic`, `C1_L1a_AbsentFactObjectUnknown`.
- C1-L1b: `C1_L1b_KnownDisagreementEntailsChanged`,
  `C1_L1b_TaskIdKnownMismatchEntailsChanged` (known disagreement wins even with
  missing facts; `ScanCharacterizes` fixes the executable scan to the declarative
  summaries).
- C1-L1c: `C1_L1c_MissingNonInvariantEntailsUnknown`,
  `C1_L1c_MissingOneEntailsUnknown`, `C1_L1c_MissingBothEntailsUnknown`,
  `C1_L1c_InvariantIsTaskIdOnly`.
- C1-L1d: `C1_L1d_CompatibleIff`, nonvacuity witnesses
  `C1_L1d_NonvacuityCompatible`, `C1_L1d_NonvacuityChanged`,
  `C1_L1d_NonvacuityUnknown`.
- C1-L1e: `C1_L1e_Symmetric`, `C1_L1e_FieldOrderConserved`,
  `C1_L1e_AbsenceNeverCompatible`, `C1_L1e_FactsAddedRefineUnknown`.
- C1-L3g: `C1_L3g_ObservedUnknownScopeNoPositive`,
  `C1_L3g_ObservedChangedScopeYieldsScopeChanged`,
  `C1_L3g_CompatibleConservesKernel`, `C1_L3g_CompatibleUnknownIdentityIsUnknown`,
  `C1_L3g_PredecessorUnknownPrecedence`, `C1_L3g_PredecessorNonePrecedence`,
  `C1_L3g_ComposedUnknownScopeNoPositive`,
  `C1_L3g_ComposedChangedScopeYieldsScopeChanged`,
  `C1_L3g_ComposedCompatibleConservesKernel`.

## W1 — Semantic proof mutants (negative discriminators)

Runner `tools/formal-verification/verification/haa0403c6c1.mutants.ts` mutates a
DISPOSABLE COPY (pristine source untouched), verifies, and requires Dafny to
reject with a real proof error. Pristine model GREEN before and after
(`status=0 errors=0`). `HAA0403C6C1_MUTANTS mutants=7 failures=0`.
Receipts: `haa0403c6c1-mutants-campaign.txt`, `haa0403c6c1-mutant-*.txt`.

| Class | Mutant | Errors | Failing named obligation |
| --- | --- | --- | --- |
| (a) union-of-present-keys / absent-both skipped | `a1-absent-both-skipped` | 1 | `ScanCharacterizes` postcondition (line 349; return path 378) |
| (b) drop required dimension | `b1-drop-required-dimension` | 3 | `DimIndexRoster` index out of range / assertion; `RosterIndexed` assertion (`C1_L1a_RosterExact` chain) |
| (c) one-sided missing → compatible | `c1-one-sided-missing-compatible` | 1 | `ScanCharacterizes` postcondition (line 349; return path 378) |
| (d) ignore known mismatch | `d1-ignore-known-mismatch` | 1 | `ScanCharacterizes` postcondition (line 361) |
| (d) missing prioritized over changed | `d2-missing-prioritized-over-changed` | 1 | `ScanCharacterizes` postcondition (line 349; return path 378) |
| (e) omit taskId mismatch under invariant exemption | `e1-omit-taskid-mismatch-invariant` | 2 | `ScanCharacterizes` (line 361) + `C1_L1d_NonvacuityChanged` (line 466) |
| (f) unknown scope enters positive E3 branch | `f1-unknown-scope-positive-e3` | 2 | `C1_L3g_ObservedUnknownScopeNoPositive` (line 609) + `C1_L3g_ComposedUnknownScopeNoPositive` (line 656) |

`ScanCharacterizes` is the named theorem that equates the executable `Scan` with
the declarative contract summaries on which C1-L1b/c/d rest; its failure is a
real proof rejection, not a syntax/setup error (13 total verifier errors across
the 7 mutants, all with `Error:` diagnostics).

## W2 — Executable correspondence (translated oracle vs real TS)

Runner `tools/formal-verification/verification/haa0403c6c1.formal-correspondence.ts`
translates `haa0403c6c1.harness.dfy` with `dafny translate js --include-runtime`
(verification ENABLED), executes the artifact under bun, and runs the vitest suite
`apps/vscode/src/sdk/__tests__/haa0403c6c1-scope-comparability-oracle-correspondence.test.ts`
against the REAL production functions `classifyScopeComparability` and
`classifyGatedRequestSeries` (the latter delegating to `classifyRequestSeries`)
resolved from the real SDK source through the existing `@cline/core` stub alias
(test-stub re-export added; test infrastructure only, production diff = 0).

Declared finite corpus (cardinality + unique-key roster asserted BEFORE execution):
- SCOPE = **214** rows: family A whole-object/empty/fully-equal/fully-differing (6);
  family B each of the nine dimensions independently left-missing / right-missing /
  both-missing / different-equal-value / known-disagreement including taskId
  invariant + known mismatch (45); family C ordered pairs i!=j missing (one-sided
  and both) vs known disagreement in both orders (144); family D multiple missing
  and several changed (5); family E current partial producer scope
  (`aaa------`) vs complete fixture scope (5); family F boundary values — empty
  string, Unicode Ω, placeholder text, empty-vs-absent, taskId invariant with
  presence absence (9).
- GATE = **108** rows: 3 predecessor states × 3 logical identity relations ×
  3 scope classes × 4 surface relations (all reachable pure-gate outputs).
- COMPOSE = **108** rows: 3 representative fact pairs (compatible/changed/unknown)
  × 3 predecessor × 3 identity × 4 surface through real
  `classifyScopeComparability` → `classifyGatedRequestSeries`.
- TOTAL **430** rows; unique keys; exhaustive within the declared finite domain.

Runner receipt `haa0403c6c1-correspondence-receipt.txt`:
`HAA0403C6C1_CORRESPONDENCE=PASS`, `SUBJECT_HEAD=ee64e43fd…`,
`TRANSLATE_EXIT=0`, `HARNESS_RUN_EXIT=0`, `ORACLE_ROWS=430`, `VITEST_TOTAL=431`,
`VITEST_PASSED=431`, `VITEST_FAILED=0`, `VITEST_SKIPPED=0`, `FAILURES=0`,
`DAFNY_VERSION=4.11.0`; artifact sha256 `4c4f4ac1…`, model sha `e42d1654…`,
harness sha `644ebc54…`, test sha `2748bf07…`. Raw logs:
`raw-correspondence-harness-translate-run.log`, `raw-correspondence-vitest.log`,
`raw-correspondence-vitest.json`, `haa0403c6c1-model-oracle-rows.txt`.
Typed-boundary extra-key assertion (unknown extra key ignored, compatible) lives
in the ORACLE_ROSTER test. Honest classification: finite differential test; the
abstract Dafny theorems cover the model domain, not universal TypeScript
equivalence. Exact source identity: SUBJECT `ee64e43f…`.

## W3 — Conservation, gates, regression witnesses

Predecessor formal obligations re-executed on the committed subject:
- C2 include set: **176 verified, 0 errors** (`haa0403c6c1-predecessor-c2-176.txt`)
- HAA-04-03 kernel: **49 verified, 0 errors** (`haa0403c6c1-predecessor-0403-49.txt`)
- C5 model include set: **100 verified, 0 errors** (`haa0403c6c1-predecessor-c5-100.txt`)
- C5 negative discriminators: **13/13 rejected**, `failures=0`, pristine
  `BASELINE|before|status=0|errors=0` and `…after…` (`haa0403c6c1-predecessor-c5-mutants.txt`)
- C5 translated correspondence runner: `HAA0403C5_CORRESPONDENCE=PASS`,
  `ORACLE_ROWS=29`, `VITEST_TOTAL=30`, `VITEST_PASSED=30`, `VITEST_FAILED=0`,
  `VITEST_SKIPPED=0` (`haa0403c6c1-predecessor-c5-correspondence.txt`)

Actual tests/witnesses on the committed subject:
- Real C6 witness `haa0403c6-final-surface-lineage.witness.test.ts`: **2/2 PASS**
  (`haa0403c6c1-c6-witness.log`) — real SessionRuntime/AgentRuntime offline provider
  and existing ZIP readback; incomplete-facts archive row still `unknown`
  (C6-RED-1) and known model boundary still `scope-changed` (C6-CONTROL-1).
- Focused core E2/E3 + bridge suites: **2 files / 28 tests PASS**
  (`context-economics-bridge.haa0403c6.test.ts` 11, `context-economics-attribution.haa0403.test.ts` 17;
  `haa0403c6c1-core-e2e3-and-bridge-tests.log`).
- C6/C5 affected witness suites: **5 files / 22 tests PASS**
  (`haa0403c6c1-affected-witness-suites.log`).
- Extension typecheck: `PROTOS_EXIT=0`, `TSC_EXIT=0`
  (`haa0403c6c1-protos-regenerate.txt`, `haa0403c6c1-extension-typecheck.txt`).
- Repository hygiene: PASS, 24127 tracked paths, 0 ephemeral root fixtures,
  0 non-portable tracked paths (`haa0403c6c1-repository-hygiene.txt`).
- Biome lint: tools 2 files exit 0 (`haa0403c6c1-lint-tools.txt`); extension
  2 files exit 0 (`haa0403c6c1-lint-extension.txt`); zero ACT-owned diagnostics.
- Artifact binding: the correspondence suite consumes the REAL SDK TS source via
  the test-stub re-export (no stale dist consumed); core suites run from source;
  `protos` regeneration touches only gitignored generated artifacts.
- Changed files between ENTRY and SUBJECT (6): 5 new ACT formal/test artifacts
  plus `apps/vscode/src/test/cline-core-vitest-stub.ts` (test-only re-export).
  Production-only diff = 0 lines (`haa0403c6c1-subject-diff.txt`).

## Honest limitations

- SYNTHETIC_REAL only: no live/paid provider lane, no network, no credentials.
- HAA04_03_OVERALL remains **D2**: the actual final-submission producer authority
  (final submitted-surface lineage and supersession/history) and remaining
  L2–L6 obligations are OUTSTANDING and NOT claimed here.
- The real production scope fact seam supplies only taskId/modelId/requestedProviderId;
  the real route correctly classifies comparability `unknown` (fail-closed). The
  complete-scope positive E3 fixture is pure/synthetic, not actual final
  submitted-route qualification.
- Truthfulness of supplied scope strings is a producer obligation, not checked
  by this decision; arbitrary text is not equated with truthful established
  evidence beyond the implementation's own presence/equality check.
- No VSIX build/install; nothing pushed; final-surface/supersession deferred.
- TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED; LIVE_QUALIFICATION=NOT_EXECUTED.

## Mandatory terminal report

ACT_ID=ACT-CLINEMM-HAA-04-03-C6-C1-COMPARABILITY-FORMAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 HAA04_03_C6_C1_COMPARABILITY_FORMALLY_SOURCE_QUALIFIED
HAA04_03_OVERALL=D2
ENTRY_HEAD/TREE=f5b3d6456d4ef5d592575ebd9a4c890b6eeb7fd2 / f4a8a52939b90e461a5d9027c6e89f381daf95d7
C6_CUSTODY_AND_ACTUAL_REPAIRED_SOURCE_IDENTITY=f376290f3176ea01d8ab7ee5c359674d147dd53c / d725b924f78aacfab8d26043a05de90d70e61345 (.factory/acts/ACT-CLINEMM-HAA-04-03-C6/); C6 11 + C5 32 manifest entries OK; bridge byte-identical C6 FINAL to SUBJECT
SELECTED_PRODUCTION_SEAM_ROSTER_AND_DOMAIN=context-economics-bridge.ts: 9-dimension ordered REQUIRED_SCOPE_DIMENSIONS + invariant taskId; ObservedScopeFacts optional string facts, no normalization, empty/placeholder are established values, extra keys ignored; producer truthfulness out of scope
ENTRY_CONSERVATION_OR_NEW_RED=no new production RED; repair present and unchanged; baseline model 100/0, core 28/28, C6 witness 2/2 (unknown row + scope-changed control)
PRODUCTION_DIFF_OR_BOUNDED_REPAIR_ABLATION=zero production diff (production-only diff lines=0); no repair needed; test-stub re-export only (test infrastructure)
C1_L1A_L1E_AND_L3G_FORMAL_COVERAGE=all named proofs verified in haa0403c6c1.scope-comparability.dfy (roster exactness, total determinism, absent object unknown, disagreement changed incl. taskId, missing-one/both unknown, compatible iff + nonvacuity, symmetry/field-order/absence-never-compatible/facts-refine, gate unknown/changed/compatible and precedence conservation)
DAFNY_VERIFY_AUDIT_AND_NEGATIVE_DISCRIMINATORS=4.11.0; model 100/0, harness 111/0, parent 49/0; audit 0 findings model+parent; 7/7 semantic mutants rejected (13 errors total), pristine green before/after
TRANSLATED_ORACLE_CORRESPONDENCE_CORPUS_AND_RESULT=430 rows (SCOPE 214 + GATE 108 + COMPOSE 108); vitest 431 total / 431 passed / 0 failed / 0 skipped; PASS receipt; artifact sha 4c4f4ac1…
ACTUAL_CAPTURE_ARCHIVE_WITNESS_AND_LIMITATIONS=real C6 witness 2/2 (synthetic offline provider + ZIP readback; incomplete row unknown, known change scope-changed); limitations: SYNTHETIC_REAL, no live lane, real partial scope only, final-surface/supersession deferred
PREDECESSOR_176_49_100_CONSERVATION_AND_C5_MUTANTS_ORACLE=C2 176/0; HAA-04-03 49/0; C5 100/0; C5 mutants 13/13 rejected failures=0; C5 correspondence 29 rows / 30 tests passed 0 failed 0 skipped
AFFECTED_TESTS_TYPECHECK_LINT_HYGIENE_AND_ARTIFACT_BINDING=core 28/28; affected witness 5 files/22 tests; oracle 431/431; protos exit 0 + tsc exit 0; hygiene PASS; lint tools+extension exit 0; source-level artifact binding
SUBJECT_HEAD/TREE=ee64e43fd27d04a4a835d8c0af56dcc712503972 / 73f37dcc69aadb7df61e10732f98dc481fd89c21
FINAL_HEAD/TREE=evidence commit on top of SUBJECT_HEAD adding .factory/acts/ACT-CLINEMM-HAA-04-03-C6-C1/; exact SHA in terminal report and host settlement
EVIDENCE_ROOT_AND_SHA256_MANIFEST=.factory/acts/ACT-CLINEMM-HAA-04-03-C6-C1/ with SHA256SUMS (verified)
HOST_LEDGER_SETTLEMENT=repository-hygiene and extension-typecheck host checks settled; root attested on genuine receipts
FINAL_SUBMITTED_SURFACE_AND_SUPERSESSION=DEFERRED
TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED
NEXT_SINGLE_STEP=HAA-04-03 final-submission lineage authority (one bounded actual producer/consumer chain with its Dafny proof delivered within that increment); not begun autonomously

