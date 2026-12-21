# ACT-CLINEMM-HAA-04-03-C5 — BINDING FORMAL BRIDGE + ADVERSARIAL ARCHIVE QUALIFICATION

ACT_ID=ACT-CLINEMM-HAA-04-03-C5-BINDING-FORMAL-AND-ADVERSARIAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 HAA04_03_C5_BINDING_FORMALLY_AND_ADVERSARIALLY_SOURCE_QUALIFIED
HAA04_03_C4_BINDING=SOURCE_QUALIFIED
HAA04_03_OVERALL=D2 (full E3 surface lineage and supersession stress remain out of scope)
ENTRY_HEAD/TREE=9b5beecd183843e5b1a4389d3c5c7c78d3b95a3e / 9b5043e415ea344826d9ec9f809d5e9e758e144d

## Predecessor custody and frozen production

- ENTRY is the C4 FINAL commit (`9b5beecd…` / tree `9b5043e4…`), so the C4
  custody chain (C4 SUBJECT `cf91c683…` / `558ffab5…`; C3 actual SUBJECT
  `fe77f46b…` / `9cfbf276…`) is the immediate baseline. Predecessor evidence
  roots `.factory/acts/ACT-CLINEMM-HAA-04-03{,-C2,-C3,-C4}/` are untouched.
- **No tracked production file was modified by this ACT** (`git status` before
  the commit shows only untracked new files: the C5 Dafny model, harness,
  mutants and runner, the two C5 tests, and this evidence root). The frozen
  C4 production blobs were qualified as-is; no defect reproduced, so no
  production correction or ablation was made.

## Formal bridge (W1) — verified, audited, discriminated

- Dafny 4.11.0 (`haa0403c5-dafny-version.txt`).
- New executable pure model
  `tools/formal-verification/verification/haa0403c5.binding-qualification.dfy`
  includes the parent `haa0403.context-economics-attribution.dfy` and adds
  C3-A01 / C4-B1 / C4-B2 / C4-B3 decision functions + theorems:
  - C3-A01: `Theorems_C3_A01_*` (dogfood/absent arms; explicit disable wins;
    no profile other than dogfood arms incl. attempted enable; unresolved
    never arms; observer-only bit never changes the request outcome).
  - C4-B1: `Matches/JoinOne`, `Theorem_B1_Exact*/Zero*/Multi*/MissingIdentity*/
    ForeignScope*/UnrelatedRequest*/DuplicateObservation*/PreparationNetSeparate*`.
  - C4-B2: `CountRows/Counts`, `Theorem_B2_CountsPartitionRows`,
    `KnownPlusUnknownEqualsCertified`, `NonJoinedRowsCarryNoAttempts`,
    `UnknownUsageNeverKnownZero`, `DistinctEqualValueAttemptsRetained`,
    `FailedAttemptRetainsKnownUsage`, `UnjoinedDoesNotEstablishRefusal`,
    `UnknownIdentityCarriesNoUsage`.
  - C4-B3: `AttributionAvailability`, `RowsFor`, `BindingsOrFault`,
    `CoverageCode`; `Theorem_B3_TruncatedIsNeverComplete`,
    `TruncatedNeverAvailable`, `MissingProducerIsNotCaptureDisabled`,
    `UnknownIncidentAdmitsNothing`, `RowsFromOwnScopeOnly`,
    `JoinFaultFabricatesNoJoin`, `RowsBoundedByRecords`.
- `dafny verify --verify-included-files haa0403c5.binding-qualification.dfy` →
  **100 verified, 0 errors** (`haa0403c5-dafny-model.txt`, exit 0).
- Parent 225 conservation re-executed on this subject:
  `dafny verify --verify-included-files haa0402c2.composed-omission-conservation.dfy`
  → **176 verified, 0 errors** (`haa0403c5-dafny-c2-conservation.txt`);
  `dafny verify haa0403.context-economics-attribution.dfy` → **49 verified,
  0 errors** (`haa0403c5-dafny-parent-0403.txt`).
- `dafny audit haa0403c5.binding-qualification.dfy` → 0 findings
  (`haa0403c5-dafny-audit.txt`); parent audit → 0 findings
  (`haa0403c5-dafny-audit-parent.txt`).
- Negative discriminators (`haa0403c5.mutants.ts`, 13 mutants on disposable
  copies, pristine verified before AND after: `BASELINE|before|status=0|errors=0`
  and `BASELINE|after|status=0|errors=0`, `HAA0403C5_MUTANTS mutants=13
  failures=0`; `haa0403c5-mutants-campaign.txt` + `haa0403c5-mutant-*.txt`).
  Classes: (a) profile gate / explicit disable; (b) ambiguous→joined,
  missing-identity→joined, wrong-scope join; (c) duplicate counted twice,
  equal-value attempts collapsed; (d) unjoined declared delivered,
  unknown usage→known zero; (e) not in this set; (f) retention partial→complete,
  missing producer→CAPTURE_DISABLED; (g) unknown incident admits a row,
  fault fabricates join. Every mutant is rejected by the verifier with a real
  proof error (`errors>=1`, `rejected=true`).

## Translated-oracle correspondence (W1 harness -> real TS decisions)

- `tools/formal-verification/verification/haa0403c5.harness.dfy` is translated
  with `dafny translate js --include-runtime` and EXECUTED under bun by
  `tools/formal-verification/verification/haa0403c5.formal-correspondence.ts`;
  it emits 29 canonical rows across 5 grids (A01 6, B1 6, B2 7, B3 6, B3R 4).
- The runner supplies the rows via `HAA0403C5_ORACLE_PATH` to
  `apps/vscode/src/sdk/__tests__/haa0403c5-binding-oracle-correspondence.test.ts`
  and requires a JSON report with zero failed AND zero skipped tests.
- ACTUAL TS decisions come from the real seams: `applyDogfoodFeatureActivationProfile`
  + `isPreparationAttributionCaptureArmed` (A01); the real retained preparation
  ring (`observePreparationAttribution`), the real production dispatch adapter
  ingress (`TDP03_DISPATCH_ATTRIBUTION_SINK`), the real
  `joinAutomaticIncidentExportSources` (the private exact-identity join +
  incident-scope admission) and `buildCacheEvidence` (row decision + summary
  reduce) (B1/B2/B3R); `buildCacheEvidence`'s projection-attribution
  availability/coverage disclosure (B3).
- Receipt `haa0403c5-correspondence-receipt.txt`:
  `HAA0403C5_CORRESPONDENCE=PASS`, `ORACLE_ROWS=29`, `VITEST_TOTAL=30`,
  `VITEST_PASSED=30`, `VITEST_FAILED=0`, `VITEST_SKIPPED=0`,
  `TRANSLATE_EXIT=0`, `HARNESS_RUN_EXIT=0`, `DAFNY_VERSION=4.11.0`,
  `HARNESS_ARTIFACT_SHA256=43f4fc8b…`. Oracle rows in
  `haa0403c5-model-oracle-rows.txt`; raw logs
  `raw-correspondence-harness-translate-run.log`, `raw-correspondence-vitest.log`,
  `raw-correspondence-vitest.json`.
- The fault row (B3R|fault) is matched against the builder's OWN row default
  over the empty binding map the join catch returns (`dispatchBindings: {}`);
  the join catch is exception-isolated and not forced to throw here. The model
  remains abstract: finite grid, deterministic decisions, no provider behavior,
  no mutable runtime, no universal JS equivalence claim.

## Adversarial actual archive witness (W2)

`apps/vscode/src/sdk/__tests__/haa0403c5-binding-adversarial.witness.test.ts`
— 7/7 PASS (`haa0403c5-adversarial-witness.txt`), SYNTHETIC_REAL (deterministic
offline provider transport, no network / no paid inference):

- **C5-RETRY-1**: the runtime's prepared-reissue control issued ONE prepared
  request as TWO distinct certified physical attempts under the same preparation
  identity (runtime-minted), with per-attempt usage known/unknown correctly
  recorded (`certifiedAttempts=3`, `attemptsWithKnownUsage=1`,
  `attemptsWithUnknownUsage=2`), no fan-out into a logical charge.
- **C5-REPLAY-1 (DIRECT_INGRESS)**: replaying the SAME completion receipt twice
  through the production sink changes neither attempt population nor archive.
- **C5-CONFLICT-1 (DIRECT_INGRESS)**: a conflicting duplicate receipt is
  disclosed (`disputed:true`), no second attempt/usage fabricated.
- **C5-UNKNOWN-1**: absent usage stays `unknown` (never zero); an all-zero
  runtime usage delta is NOT a usage report; an explicit known-zero receipt at
  the actual ingress is preserved as `known`.
- **C5-STOP-1**: a prepared pre-submit STOP has no physical attempt and is
  `unjoined` in the archive (not declared a refusal), and the NEXT valid request
  joins independently.
- **C5-SCOPE-1**: another session's retained preparation never joins THIS
  incident; the ring accounting stays `GLOBAL_RING`.
- **C5-OBSERVER-1**: a malformed profile stays OFF with the same provider
  dispatch and zero rows; an unresolved activation is OFF.

## Affected gates (W3)

- `haa0403c5-adversarial-witness.txt` — 1 file / 7 tests PASS on this subject.
- `haa0403c5-affected-suites-without-oracle-env.log` — 4 files / 18 tests PASS
  (`haa0403c5` 7 + `haa0403c4` 2 + `haa0403c3` 6 + `tdp03c4` 3); the
  correspondence suite is skipped in THIS invocation only because
  `HAA0403C5_ORACLE_PATH` is unset — its executed PASS is the runner receipt
  (`VITEST_PASSED=30`, `VITEST_SKIPPED=0`).
- `haa0403c5-extension-typecheck.txt` — `bunx tsc --noEmit` in `apps/vscode`
  EXIT=0 on this subject.
- `haa0403c5-repository-hygiene.txt` — `bun run verify:repository-hygiene`
  PASS; tracked=23926, ephemeral=0, non-portable=0 (C5 evidence paths fit the
  length budget; receipts copied into the evidence root first).
- Biome lint on the two new TS tests: exit 0, 15 infos (no errors);
  on the two new tool scripts: exit 0, 1 warning (no errors).
- Dist/artifacts: production source is unchanged from C4, whose rebuilt
  artifacts and host checks are exact-subject receipts for the same blobs; no
  new consumer depends on a C5 artifact, so no rebuild was needed. Historical
  C3/C4 receipts are cited as historical, never as newly executed here.

## Mandatory terminal report

ACT_ID=ACT-CLINEMM-HAA-04-03-C5-BINDING-FORMAL-AND-ADVERSARIAL-QUALIFICATION-01
TERMINAL_DISPOSITION=D1 HAA04_03_C5_BINDING_FORMALLY_AND_ADVERSARIALLY_SOURCE_QUALIFIED
HAA04_03_C4_BINDING=SOURCE_QUALIFIED
HAA04_03_OVERALL=D2
ENTRY_HEAD/TREE=9b5beecd183843e5b1a4389d3c5c7c78d3b95a3e / 9b5043e415ea344826d9ec9f809d5e9e758e144d
PREDECESSOR_CUSTODY_AND_FROZEN_PRODUCTION_DIFF=zero tracked production diff from C4 FINAL (ENTRY); predecessor ACT roots untouched; no production repair
SELECTED_ACTUAL_ROUTE_AND_ARCHIVE_CONSUMER=real dogfood beforeModel (AgentRuntime) -> SessionRuntime prepareMessagesForModelRequest/prepareProviderMessagesForApi -> C3 content-free retained preparation ring -> TDP03_DISPATCH_ATTRIBUTION_SINK + real TWL binding resolver -> joinPreparationDispatchBindings/joinCacheEvidence/buildCacheEvidence -> prepareAutomaticIncidentExport/writeAutomaticIncidentZip -> cache-evidence-projection-attribution.jsonl + cache-evidence-summary.json readback
FORMAL_C3_A01_C4_B1_B2_B3_AND_PARENT_225_CONSERVATION=C5 model 100 verified/0 errors; parent 49 verified; C2 176 verified; 225 conserved; audit 0 findings both; 13/13 mutants rejected, pristine green before/after
DAFNY_VERIFY_AUDIT_AND_NEGATIVE_DISCRIMINATORS=4.11.0; verify exit 0; audit 0 findings; mutants 13 rejected (profile gate, explicit disable, ambiguous->joined, missing-identity->joined, wrong-scope join, duplicate counted twice, equal-value collapse, unjoined delivered, unknown->zero, retention partial->complete, missing-producer->capture-disabled, unknown incident admitted, fault fabricates join)
ACTUAL_RETRY_DISTINCT_ATTEMPTS_AND_DUPLICATE_RECEIPT_READBACK=C5-RETRY-1 two distinct certified physical attempts under one runtime-minted preparation with per-attempt known/unknown usage and no logical fan-out; C5-REPLAY-1 replay through production ingress adds no attempt/usage; C5-CONFLICT-1 conflicting duplicate disclosed (disputed:true) with no fabricated second charge
DELAYED_MISMATCHED_CONFLICTING_UNKNOWN_USAGE_CONTROLS=C5-SCOPE-1 cross-session retained preparation never joins this incident (GLOBAL_RING accounting); C5-UNKNOWN-1 absent usage stays unknown, all-zero runtime delta is not a usage report, explicit ingress known-zero preserved
ACTUAL_PRE_SUBMIT_REFUSAL_AND_AFTER_SUBMIT_USAGE_SCOPE=C5-STOP-1 prepared pre-submit STOP has no physical attempt and stays unjoined (not classified as definite refusal); next valid request joins independently; existing tdp03c4 failed-attempt/usage scope tests re-run green
RETENTION_PRIVACY_OBSERVER_NONINTERFERENCE_AND_ACTUAL_ARCHIVE=C5-OBSERVER-1 malformed profile OFF with identical provider dispatch and zero rows; unresolved activation OFF; GLOBAL_RING disclosed not per-incident population; no row-content leakage; real ZIP readback in C5-RETRY-1/C5-STOP-1/2/3
TRANSLATED_MODEL_TO_ACTUAL_TS_AND_ARCHIVE_CORRESPONDENCE=translated JS harness executed under bun; 29 oracle rows vs real TS seams; 30/30 tests, 0 failed, 0 skipped; PASS receipt with artifact sha 43f4fc8b…
PRODUCTION_CORRECTION_RED_GREEN_ABLATION_IF_ANY=None — no production defect reproduced on the frozen C4 blobs
REMAINING_E3_SUPERSESSION_OR_OTHER_SCOPE=full E3 final-surface lineage (fresh/append/replaced/model/scope-change) and supersession-specific stress campaign remain unqualified; HAA04_03_OVERALL=D2
AFFECTED_TESTS_TYPECHECK_LINT_AND_ARTIFACT_GATES=C5 witness 7/7; affected C4/C3/TDP03C4 18/18; correspondence 30/30; tsc --noEmit EXIT=0; repository hygiene PASS; biome lint no errors
HOST_LEDGER_SETTLEMENT=children repository-hygiene + extension-typecheck host-verified; root semantic attestation with bounded evidence
SUBJECT_HEAD/TREE=9b5beecd183843e5b1a4389d3c5c7c78d3b95a3e / 9b5043e415ea344826d9ec9f809d5e9e758e144d (frozen production subject = ENTRY; zero production diff)
FINAL_HEAD/TREE=evidence commit on top of ENTRY adding the two C5 tests, the C5 Dafny model/harness/mutants/runner and .factory/acts/ACT-CLINEMM-HAA-04-03-C5/ (REPORT.md, formal-coverage.md, SHA256SUMS, 29 receipts); exact hash reported in the host ledger settlement and terminal message
EVIDENCE_ROOT_AND_SHA256_MANIFEST=.factory/acts/ACT-CLINEMM-HAA-04-03-C5/ + SHA256SUMS
TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
LIVE_QUALIFICATION=NOT_EXECUTED
VSIX_INSTALL=NOT_AUTHORIZED
PUSH=NOT_PERFORMED
NEXT_SINGLE_STEP=only the remaining E3 final-surface lineage / supersession-specific scope on the now-qualified binding — not begun automatically

