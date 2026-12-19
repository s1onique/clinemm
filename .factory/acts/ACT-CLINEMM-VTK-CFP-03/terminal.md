# ACT-CLINEMM-VTK-CFP-03 — Terminal Report

ACT_ID: ACT-CLINEMM-VTK-CFP-03 (Epic VTK-CFP; Parent ACT-CLINEMM-VTK-CFP-02)
Disposition: **D1 CFP03_EXACT_LOCAL_FACT_CORRESPONDENCE_SOURCE_QUALIFIED**

## Source identity (custody)
- ENTRY_HEAD 01b74e0f02625c4ea1c988538818f330160aaaa5 / ENTRY_TREE e7950d84d5cdb94ad2a298d169a3eef103774f87
- SUBJECT_HEAD 0688eed7d8248261333331dc16040e0f316dec29 / SUBJECT_TREE 284c03d02a7c404af79598fec8c2852361d45e8e (source/tooling/test: kernel, runner, classifier, classifier test, connected witness)
- FINAL = the evidence-only commit on top of SUBJECT_HEAD that adds this report + SHA256SUMS (its SHA is the commit that carries these files; not embedded here to avoid self-reference).
- Parent CFP-02 manifests conserved byte-for-byte: SHA256SUMS 21/21 OK; CFP-01 5/5 OK. Parent evidence files NOT modified. Parent CFP-02 SUBJECT (86195a56) / FINAL (deec563d) objects are absent from the local object DB; parent ENTRY tree 0f34db67 matches the review hint. R02/R06 remain historical wrapper observations.

## Verifier / commands
Pinned Dafny 4.11.0; Bun 1.4.4; host has no `node` on PATH.
- `dafny verify --verification-time-limit:120` → EXIT 0, 49 verified / 0 errors.
- `dafny audit` → 0 findings EXIT 0; no-bypass scan clean.
- `bun tools/formal-verification/verification/cfp02.formal-verify.ts --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-03` → RUNNER_EXIT 0, overall PASS, failures [].
  model_sha256 e7173dcfdbcadfab265ccdc17363fc7eb526a84de41e6435b15b3cc80ba8b248;
  runner_sha256 b068c675b18fa367a71318ac856da824bee78ca763a3147ec602403a1f53e749.

## Corrected classifier (W1a)
Seven verdicts; timeout/resource/unknown/parse/invalid-mutation/infra/unrelated never credited as rejection. Frozen 49-count floor and 19-name expected-proof set checked before exit; mutations via fail-closed `applyUniqueEdit`.
Regression `cfp02.result-classifier.test.ts` 17/17 PASS (`gate-w1a-classifier-regression.txt`), incl. the HISTORICAL M07 timeout text → `TIMEOUT_OR_RESOURCE_INCONCLUSIVE` (not a rejection).

## M07
Original M07 (`mutant-M07.txt` from CFP-02): 46 verified / 0 errors / 1 timeout — the timeout diagnostic was misread as a rejection; its fault-sensitivity was NOT established. Now correctly classified TIMEOUT_OR_RESOURCE_INCONCLUSIVE.
Successor: finite lemma `M07_EventProjectionDiscriminator` + `M07Event` in the kernel; under the event-omission mutation it fails with a concrete postcondition error (NOT timeout). M07 verdict EXPECTED_PROPERTY_REJECTED at `M07_EventProjectionDiscriminator` (semantic; collateral K05 timeout NOT credited).

## Baseline + M01–M08 (corrected)
baseline BASELINE_VERIFIED 49/0; M01 PASS (harness + comparator control); M02–M04 EXPECTED_PROPERTY_REJECTED at `Theorem_K01_K02_Conservation`; M05/M08 at `Lemma_StaleRefused`; M06 at `Lemma_AdmissibleCommits`; M07 at `M07_EventProjectionDiscriminator`. No survivor, no timeout credited. Full table in QUALIFICATION-INTEGRITY.md and cfp02-formal-verify-receipt.json.

## Positive artifact (W1c)
`dafny build --target:js` → BUILD_EXIT=3 (host has bun, no node; JS backend emits artifact then reports node spawn). Recorded honestly; clean-build route PARTIAL. ARTIFACT_SHA256=25380c7867d20829181c496469fc34dcd0ae4e664792ce885eb66c78787beab6; Bun execution → RUN_EXIT=0 with WITNESS/STALE/CANCELLED rows (harness-witness.txt). No VSIX.

## Connected production-seam witness (W3, C01–C04 PASS, C05 PARTIAL)
`sdk/packages/core/src/runtime/host/cfp03.exact-fact-correspondence.witness.test.ts` → 4/4 PASS (gate-w3-connected-witness-test.txt). Real `LocalRuntimeHost` + real `FileSessionService` atomic durable file (commit + readback via `readSessionCompactionState`/`parseSessionCompactionState`) + real consumer `projectSessionCompactionState`. Deterministic summarizer double (NOT LIVE).
Exact fact subdomain: class EvidenceAndVerification, scope session/conversation; two verified tool outcomes (`call_cfp03_a` echo, `call_cfp03_b` ls) with distinct canonical payloads. Compared per fact: alias (ev-N), toolLabel, status, subjects, commandCount; count equality alone never sufficient (C04 controls: same count changed identity; same identity wrong payload — comparator distinguishes; plus missing-fact control). Canonical toolUseId/provenance NOT carried (publication-local alias by design) → labelled unrecoverable from the carried section; conserved in T(s) via `extractVerifiedToolOutcomes` → FP-03 PARTIAL. Independent expected from `extractVerifiedToolOutcomes`; independent ACTUAL via precise parser `parseCarriedFactsFromText` tied to the documented emitted format.
C05 PARTIAL: refusal boundary reuses unchanged parent CMP06 stale/cancel fixtures; not re-proved end-to-end here.

## FP-01..FP-10
Dual (abstract theorem | production correspondence) statuses in OBLIGATION-MATRIX.json. Summary: FP-01/02/04 PARTIAL (declared subdomain exact); FP-03 PARTIAL (alias only, provenance unrecoverable); FP-05 PARTIAL (traced guards); FP-06 PARTIAL (declared authority only); FP-07 concrete trace + genuine M07 (full concurrency CFP-04); FP-08 local durable commit witness + parent refusal (crash/restart not assumed); FP-09 abstract C(s) monotonicity = PARTIAL until named-consumer availability (C01–C04 establish consumer projection for declared domain); FP-10 OPEN / NOT_EXECUTED.

## Gates
repository-hygiene PASS EXIT 0; extension-typecheck PASS EXIT 0 (with ~/.bun/bin on PATH; bunx-missing first attempt EXIT 127 recorded); JSON artifacts VALID; parent manifests OK.
Ledger outstanding: settle repository-hygiene, extension-typecheck, root (target 0).

## Successor
CFP-04: concurrency and recovery closure (full replay orders, crash/restart); non-local/manual-VSCode hosts remain OUT_OF_SCOPE.
Uncovered paths: arbitrary narrative semantics (NOT_CLAIMED); other carry-forward sections not individually witnessed; whole call-graph frame unproved.

PRODUCTION_ENFORCEMENT = UNCHANGED
NON_LOCAL_HOST_LINEARIZATION = UNPROVEN / OUT_OF_SCOPE
ARBITRARY_NARRATIVE_SEMANTIC_PRESERVATION = NOT_CLAIMED
FULL_CONCURRENCY_AND_RECOVERY = CFP04_SUBJECT
LIVE_QUALIFICATION = PENDING_OPERATOR
VSIX_PACKAGING = NOT_AUTHORIZED / NOT_EXECUTED
