# ACT-CLINEMM-TDP-04-C2 — Composed Qualification Authority and Evidence Closure

ACT_ID: ACT-CLINEMM-TDP-04-C2-COMPOSED-QUALIFICATION-AUTHORITY-AND-EVIDENCE-CLOSURE-01
TERMINAL_DISPOSITION: D1 TDP04_C2_COMPOSED_PROFILER_SOURCE_QUALIFIED
Parent: ACT-CLINEMM-TDP-04-C1-PROFILER-QUALIFICATION-SOUNDNESS-AND-FORMAL-CORRESPONDENCE-01

## 1. Custody (observed)
- ENTRY_HEAD: f9a7e03ae5f4ea7643878588323d36dbfa6eef64
- ENTRY_TREE: a4b2a0fa649c2b5c4287ac94aefa5790a1739967
- Origin `s1onique/clinemm`, branch `main`; clean tracked/staged working tree at entry;
  two protected stashes preserved untouched (no stash create/apply/drop performed).
- No push, release, VSIX packaging, GUI launch, live or paid model invocation.
- SUBJECT_HEAD: fec3f234b66b45fa1de37f9da1840fe9ee9d3879
- SUBJECT_TREE: 63a3e9307074a01a34751b909ac4a9137544402d

### C1 manifest reconciliation (actual bytes)
C1 reported SUBJECT_HEAD c1ffaa8f… / tree a82948ba… and FINAL_HEAD 538b2411… / tree 73ca16ea…;
neither is present in this checkout's history (legitimate rebase reconciled by bytes). The
verified C1 subject in this history is its ancestor 54d92ee95 (parent of the C1 evidence commit
a3de37120) with blobs 25daed29… (profile.ts) and 09c99c9e… (test), SHA-256 79e664e5… / 6b76d579….
C1's manifest rows for those two files (6ad71023… / 286b304e…) are stale/transcription rows that
do not correspond to any commit object in this history and are superseded, not edited. Structural
explanation: recorded-but-not-matching manifest rows for a rebased predecessor; cause is
manifest staleness, NOT a post-manifest source delta on C1 (the predecessor bytes are constant
across its rebase). Fresh exact-subject evidence is delivered here on the actual C2 subject; the
parent manifests are left verbatim and classified as superseded.

## 2. Frozen producer inventory / production runtime delta
- FROZEN PRODUCER INVENTORY: TDP-01/02/03 producer, runtime, protocol, schema, ledger and proof
  files were not modified. PRODUCTION_RUNTIME_DELTA=NONE. Changes are confined to the offline
  consumer (`apps/vscode/src/sdk/tdp04/{core,profile,render}.ts`), its test file and the TDP-04
  Dafny model. `reader.ts` and `cli.ts` were not changed. No upstream producer change.

## 3. W1 — Single composed admission authority (repair)
- core.ts: `admitRecord` / `ComponentAdmission` / `RecordAdmission` / `componentAdmitted`,
  typed `EnvelopeAdmission` + per-component (`graph`/`timeline`/`attemptEconomics`) status
  (`admitted`/`legacy`/`unavailable`/`invalid`), scope-identity agreement, own cut, selected
  capture cut, bounded reason codes (`outer_schema_version_*`, `graph_identity_missing_or_mismatch`,
  `attempt_economics_capture_cut_mismatch`, `*_component_not_admitted`, …). Envelope version and
  per-component versions stay exact safe integers; missing/fractional fail closed.
- profile.ts: admission is threaded through `analyzeGraph`, `buildPerItemRows`,
  `analyzeWorkConcentration`, `analyzeEvolution`, `analyzeSettlementRenewal`,
  `analyzeAttemptEconomics` and `profileRecord`. A rejected component withholds/invalidates every
  derived claim (depth/fanout/states/checkpoint/root charge/share/settlement/family proxies/
  metric/partition/owner subtotals/service duration) with typed reasons; independently admitted
  sections keep their qualified claims. Same-cut juxtaposition is permission to compare only;
  graph↔economics and graph↔timeline joins remain typed `unavailable` always.
- profile.ts: metric↔partition conservation as one decision in `parseAttemptMetric` — checked
  partition known-count sum == metric knownCount and partition population-subtotal sum == metric
  knownSubtotal, disjoint semantics/uniqueness, checked arithmetic, unknown/missing/malformed/
  duplicate partitions never certify. A broken metric never leaves a certified partition/owner
  subtotal. Known zero stays distinct from unknown; cache-read stays a subset, never re-added.
- render.ts: reports admission statuses/reasons from the same qualified profile object used by
  JSON serialization.
- Emitted-set root share is labelled as an emitted-set population and emits `right_censored`
  (not `lower_bound`) when the denominator is not a validated whole-task denominator.

## 4. R09–R12 RED → GREEN (case ID, expected/observed, receipt)
Harness: actual `profileRecord(record, provenance)` over the TDP-04 historical synthetic
`receipts/sample-input-allocation.jsonl` (clone per mutation). Receipts:
`receipts/C2-R09-R12-red-pre-repair.json` (verified predecessor bytes) and
`receipts/C2-R09-R12-green-subject.json` (committed C2 subject). Note: the harness's fixed
`subject` label text is inherited from W0; the green receipt was produced by running the same
harness at SUBJECT_HEAD fec3f234b…
- R09 (graph identity.taskId → harmless other task, same cut):
  RED: sameCutJuxtaposition=false (`graph_identity_missing_or_mismatch`) but maxDepth exact 1,
  rootCharge exact 8 / emittedSetTotal exact 10, hostVerified/semanticAttested exact 0.
  GREEN: graph admission `invalid`; maxDepth/rootChildCount `unavailable`, emittedNodes
  `invalid`, rootCharge/emittedSetTotal/share `unavailable` with reasons
  `graph_component_not_admitted`,`graph_identity_missing_or_mismatch`; settled/checkpoint
  `unavailable`; independently admitted economics keeps comparable=true, knownSubtotal 10,
  partition/owner 10.
- R10 (attemptEconomics.capture.capturedLedgerRevision 4 vs selected cut 5):
  RED: sameCutJuxtaposition=false but comparableAsSubmittedAttemptDenominator=true,
  knownSubtotal 10, owner subtotal 10, service duration 120.
  GREEN: economics admission `invalid`, reason typed `attempt_economics_capture_cut_mismatch`;
  attributable=false, comparable=false; metric knownSubtotal `invalid`
  (`attempt_metric_subtotal_unadmitted_basis`), partition/owner subtotals `invalid`
  (`*_unqualified`), serviceDuration `unavailable`; admitted graph keeps exact depth 1, share 8/10.
- R11 (outer schemaVersion 99, nested versions supported):
  RED: outer.supported=false but exact nested graph metrics (maxDepth exact 1, share 8/10) and
  comparable economics (knownSubtotal 10).
  GREEN: envelope `supported=false` (`outer_schema_version_not_supported`); graph `invalid`
  (no exact values), economics `invalid` (comparable=false, metrics/partitions/owners `invalid`),
  timeline/settlement family proxies `unavailable`/null; no legacy promotion.
- R12 (metric knownSubtotal 10; sole partition populationSubtotal and owned[0].subtotal 50):
  RED: metric 10, partition/owner 50, comparable=true.
  GREEN: metric `conserved=true` within-metric and partition `partitionConserved=true` internally,
  but cross-level conservation fails: metric knownSubtotal `invalid`
  (`attempt_metric_population_or_partition_not_conserved`), partition/owner subtotal `invalid`
  (`*_unqualified`), comparable=false, attributable stays true at record level; admitted graph
  keeps exact depth 1, share 8/10.
- Positive control (unchanged sample) is identical RED/GREEN: sameCut=true, depth exact 1,
  share exact 8/10, comparable=true, metric known 1 unknown 1 subtotal 10, partition/owner 10,
  service duration 120.

## 5. R01–R08 regression
All retained: `receipts/C2-Q01-green-unit-tests.txt` — 62 passed (61 tdp04.decomposition-profiler
tests + 1 tdp04.real-capture test), including the R01–R08 negative witnesses, their positive
controls, and the new C2 R09–R12 + structural controls (C2-F2 missing-cut/equal-revision-other-
task/mismatched-timeline-cut; C2-F3 absent/duplicate-semantics/malformed partitions).

## 6. W3 qualification campaign (executed on committed subject)
- C2-Q01: R09–R12 RED (pre-repair) and GREEN (subject) receipts above; R01–R08 GREEN in the
  62-test run. COMMANDS: `bunx vitest run --config vitest.config.ts
  src/sdk/__tests__/tdp04.decomposition-profiler.test.ts src/sdk/__tests__/tdp04.real-capture.test.ts`
  (apps/vscode); scratch harness `bun /tmp/tdp04-c2/repro.ts` (receipts committed here).
- C2-Q02 (SYNTHETIC_REAL_OFFLINE_CAPTURE): real TWL session host → manual incident capture →
  incumbent evidence inventory → operator export → real ZIP writer; ZIP and raw member hashed
  BEFORE any parse. Archive size 19422, SHA-256
  4854fa38e37a263cb5714dc4a398c5c4066e1f75192f086908d0a7677c0062b0; member raw size 10251,
  SHA-256 505f67ba273d87741b300c063e48a65e3a6e3b3a996638222a245267ed039d91.
  `readIncidentInput` status ok, inputType zip, memberName evidence-twl-allocation.jsonl,
  memberBytes 10251, memberSha256 matches, recordCount 1, recordSha256 ccb0d1ad…
  Selected-capture admission asserted: outer v4 supported; graph admission `admitted`
  (qualified=true, class v2, maxDepth lower_bound 1, emittedNodes 2, rootChildCount 1); economics
  admission `admitted`, class v2, comparableAsSubmittedAttemptDenominator=true, eligibleAttempts 1,
  inputTokens knownSubtotal 10 / outputTokens 5 / cacheReadTokens 2 / cacheWriteTokens 1, conserved;
  sameCutJuxtaposition=true with no reasons; joins graphEconomics/graphTimeline `unavailable`;
  evolution present, qualified, exactHistory=true. The real capture fixture is complete history;
  the conforming complete-history control is this real capture, and the partial historical
  synthetic sample remains partial (evolution.exactHistory=false in the RED/GREEN control receipt).
  Receipt: `receipts/C2-Q02-real-capture-witness.json`; artifacts
  `receipts/C2-Q02-incident-q02.zip`, `receipts/C2-Q02-member-allocation.jsonl`.

- C2-Q03 (public CLI `bun scripts/tdp04/cli.ts`): twice over identical ZIP bytes/options →
  byte-identical JSON (SHA-256 7c1e3cb9eb8ab437308ce93d6c53187cd969e90da761a5f424509a77b0a52c85
  both runs, exit 0) and byte-identical report (SHA-256
  d7ad8746d492f5e6088427d565aa0c55a14b620badbd2f34e9b43bee2e54a214 both runs, exit 0); over
  the raw member twice → JSON digest 3c76f201…, report digest f384e924… . Over raw JSONL:
  control → share `exact` 8/10, depth exact 1; R09 → graph `invalid`/`unavailable`,
  economics still certified; R10 → economics invalid (`attempt_economics_capture_cut_mismatch`),
  graph exact; R11 → envelope unsupported, all nested claims invalid/unavailable; R12 → metric
  and partition/owner invalid, comparable=false, graph exact. Reports are repeatable for every
  case. Malformed raw JSONL: exit 1, stderr `{"status":"input_parse_failed","reason":"malformed_jsonl_record"}`,
  zero stdout bytes; non-object record: exit 1 `jsonl_record_not_object`; missing input: exit 1
  `input_read_failed`/`input_file_unreadable`. Receipt: `receipts/C2-Q03-cli-campaign.json`
  plus `receipts/C2-Q03-cli-{control,R09,R10,R11,R12}-report.txt`.
- C2-Q04 (legacy version-first, executed cases): tdp04.decomposition-profiler.test.ts filtered
  run — 7 passed / 54 skipped: "legacy v1 receipt-covered record is read but NOT
  comparable/promoted", "an unknown future attempt-economics version is isolated as unsupported",
  "an old outer record with no economics is an explicit absence, not zero", "v1 attempt economics
  is non-comparable; v2 is comparable", "a v2-shaped legacy v1 record is not promoted",
  "graph/timeline version classification is version-first", "R05: fractional schemaVersion is not
  v2; integer versions only" (`receipts/C2-Q04-legacy-version-first-tdp04.txt`). C5 v1
  receipt-population + ambiguous C6 submission-shaped v1 (newer marker) + old outer record through
  the REAL inventory/ZIP reader: `tdp03c9.qualification-integrity.test.ts -t 'Q07 legacy v1
  compatibility'` passed (`receipts/C2-Q04-legacy-version-first-tdp03c9-q07.txt`). Canonical
  TEL-03 export: `flight-recorder-consolidation01.tel03-w1-twl-allocation.test.ts` passed
  (`receipts/C2-Q04-tel03-w1-allocation.txt`). No silent v1 upgrade.
- C2-Q05 (formal): Dafny 4.11.0; `dafny verify tools/formal-verification/verification/tdp04.decomposition-profiler.dfy`
  → "81 verified, 0 errors", exit 0 (`receipts/C2-Q05-formal-dafny-verify.txt`). Extends the C1
  F1–F6 model with C2-F1..C2-F4 normalized finite model and executable positive/negative
  witnesses; correspondence map `receipts/C2-Q05-correspondence-map.md`.


## 7. W2 formal model (summary)
Preserved F1–F6 (38 predecessor verified lemmas). Added: Envelope, ComponentInput, Status
(SAdmitted|SLegacy|SAbsent|SInvalid), `AdmitComponent`, `ComponentQualified`, `NestedClaim`,
`SelectedCaptureAdmitted`, claim functions `DepthClaim`, `ShareClaim`, `SettledClaim`,
`ServiceDurationClaim`, EconMetric + `MetricPopulationConserved`, `MetricCrossConserved`,
`MetricCertified`, `PartitionClaim`; lemmas C2_F1_*, C2_F2_*, C2_F3_*, C2_F4_*, and finite
witnesses `C2_PositiveAdmittedEquivalent`, `C2_R09_WrongScopeGraphNotAdmitted`,
`C2_R10_WrongCutEconomicsNotAdmitted`, `C2_R11_UnsupportedEnvelopeAuthorizesNothing`,
`C2_R12_ConservedChildInconsistentWithMetricNotCertified`, `C2_R12_OwnerChildNotCertified`,
`C2_R12_PositiveConsistentStillCertified`, `C2_F3_UnknownAndLossControls`,
`C2_F1_LegacyRemainsHistoricallyNonComparable`, `C2_F2_MissingCutAndUnsupportedClassControls`.
No assume/axiom/extern/bodyless lemma/verify-false; no weakened formula. Constructor naming
collision (`Kind.Invalid` vs Status) fixed by qualifying Status constructors.

## 8. Gates (executed on committed subject)
- `bun run verify:repository-hygiene` → "repository-root hygiene gate PASS: 23722 tracked paths,
  0 ephemeral root fixtures, 0 non-portable tracked paths" — `receipts/gate-repository-hygiene.txt`.
- `bunx tsc --noEmit` in apps/vscode → typecheck_exit=0, no diagnostics —
  `receipts/gate-extension-typecheck.txt`.
- scoped biome lint on the 4 changed TS files → exit 0, "Checked 4 files … No fixes applied"
  (1 warning, 6 infos, non-blocking) — `receipts/gate-scoped-lint.txt`.
- `git diff --check HEAD` → exit 0, no output — `receipts/gate-diff-check.txt`.

## 9. Evidence root / manifest verification
- Subject manifest (`subject-manifest.json`) binds the 5 ACT-owned source/test/proof paths by
  actual Git blob at SUBJECT_HEAD and SHA-256 of committed bytes; disk SHA-256 equals the
  committed-byte SHA-256 for every path (verified).
- `SHA256SUMS` covers REPORT.md, subject-manifest.json and every receipt; validated with
  `shasum -a 256 -c` from this directory.
- Evidence-only successor commit follows the qualified subject; SUBJECT..FINAL diff touches only
  `.factory/evidence/ACT-CLINEMM-TDP-04-C2-…/` (source/test/proof diff empty).
- FINAL_HEAD/TREE and final clean-state verification recorded after the evidence commit.

## 10. Honest limits / remaining limitations
- FORMAL_QUALIFICATION=PROVED_ABSTRACT_CONTRACT (abstract verified model only; JSON/ZIP/UTF-8/
  hash/I/O/clock/live-model behaviour is NOT proved).
- RUNTIME_CORRESPONDENCE=EXECUTED_PASS for R09–R12, C2-F1..C2-F4 and R01–R08 via the actual
  consumer (`profileRecord`), the actual public CLI and the actual legacy/real-capture suites.
- Evidence classes: SYNTHETIC (unit/CLI mutations over the historical sample), SYNTHETIC_REAL
  (real host capture → inventory → ZIP → profiler on exact raw bytes; offline, no model call),
  LIVE not exercised.
- R12: record-level `attributable` stays true while the metric-level comparable/subtotal is
  invalidated by design (attribution is a record property; comparability is a basis property).
- Emitted-set root share remains an emitted-set population (labelled), right-censored when the
  denominator is not a validated whole-task denominator; not a whole-task claim.
- LIVE_QUALIFICATION=PENDING_OPERATOR. NEXT=TDP05_OPERATOR_LIVE_EVALUATION_ONLY_AFTER_D1_ACCEPTANCE.
- PUSH_RELEASE_VSIX_GUI_LIVE_EXECUTION=NOT_PERFORMED.

