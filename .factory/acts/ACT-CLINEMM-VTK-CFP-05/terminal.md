# ACT-CLINEMM-VTK-CFP-05 — TERMINAL REPORT

**ACT_ID:** ACT-CLINEMM-VTK-CFP-05
**Disposition:** **D2 — CFP05_BOUNDED_SELECTION_QUALIFIED_REQUIRED_AVAILABILITY_PARTIAL**
**Date:** 2026-12-20
**Epic:** VTK-CFP — Compaction Fact Preservation
**Parent:** ACT-CLINEMM-VTK-CFP-04 / D1 CFP04_LOCAL_CONCURRENCY_AND_RECOVERY_SOURCE_QUALIFIED (bounded local domain)

## Custody and Git identity

- Repository root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`; origin `git@github.com:s1onique/clinemm.git`; branch `main`; no active Git operation at entry; protected stashes untouched.
- **ENTRY_HEAD** `c9a64fac267a670267c0751d99fabc0d38c0bf10` / **ENTRY_TREE** `fab759acb494e8fb94f757d5114cea2a84c8ff20`.
- Parent CFP-04 reported subject `928b9a50ec58f1f3bcf6efb6e1ae976c5af78ce4` / `4d39547a335b160fc4f2715c2be92a48084de582`, final `8593e335bb1f84a9fea1e61d4589e67b8a281217` / `3de47da32a9216ba455ab07bc742f08e31c66730` (reconciliation hints). Actual ENTRY_HEAD above is the discoverable descendant; production source is unchanged relative to the parent qualification.
- Parent manifests re-verified at closure (SHA256SUMS `-c`): CFP-01 5/5 OK, CFP-02 21/21 OK, CFP-03 21/21 OK, CFP-04 16/16 OK. No parent evidence edited.
- **SUBJECT_HEAD** `bd0ed6a0ee22c5ed45113a600d79e619f1645ca4` / **SUBJECT_TREE** `870630eb9d34c0ea06cc01643f41c6cc7db54d58`.
  Subject commit contains only: `tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy` (modified), `tools/formal-verification/verification/cfp05.selection-harness.dfy`, `tools/formal-verification/verification/cfp05.selection-correspondence.ts`, `sdk/packages/core/src/runtime/host/cfp05.bounded-fact-selection.witness.test.ts`.
- **FINAL_HEAD/TREE:** this evidence-only commit (the commit containing this file).
- Production source changes: **NONE**.

## W1 — Parent-evidence reconciliation (parent files unchanged)

See `CFP05-PARENT-EVIDENCE-RECONCILIATION.md`. Applied corrections reflected in `OBLIGATION-MATRIX.json`: Q04b residentView is a storage-backend read (not resident host memory); durable advancement preserved; resident divergence/rollback UNOBSERVED. Q02b distinguishes the executed static invalid-prefix candidate (refused by public host installation, no durable write) from NOT_EXECUTED authorized mutation of a persisted canonical prefix during asynchronous compaction. CFP-04 executable schedule is a SYNTHETIC production-shaped equivalent (not a captured runtime trace replay); the CFP-05 executable harness is likewise SYNTHETIC production-shaped equivalence. FP-01..FP-10 obligations are used verbatim from the admitted parent contract with separate abstract/production statuses. G1 guarded distinction carried forward with no guard change.

## Discovered selector / cap / order / identity / consumer

- **Cap K = 12** (`MAX_CARRIED_OUTCOMES`) at `evidence-continuity.ts:201`; applied **inside** `extractVerifiedToolOutcomes` (1736) to the extracted eligible list: stable ascending sort by call `sourceIndex`, then keep the **LAST K** (drop oldest). 13 eligible → 12 returned.
- **Order/ties:** stable sort; equal `sourceIndex` (two calls in one message) preserves canonical result enumeration order.
- **Identity:** canonical `toolUseId` is NOT in carried text; per-render aliases `ev-0..ev-11` are publication-local and renumber; repeated compaction re-extracts from the canonical prefix (never prior carry-forward text).
- **Eligibility:** succeeded results only, unique call/result ids (duplicate canonical id fails closed), name match, result index ≥ call index; no supersession/expiry for verified outcomes.
- **Consumer:** `projectSessionCompactionState` (sidecar messages + canonical tail); restoration path in `prepareTurn` re-applies the same K cap.
- **Overflow representation:** none (no field/count/marker). **Required(T,consumer):** undefined in source. Decline/no-compaction branch exists (`compaction.ts:1600`) but is not invoked by the compacted-context consumer to recover a capped fact; `readSessionMessages` exists but is not used by that consumer for capped-fact recovery.

## W3 — Connected local campaign (12/12 tests PASS, `gate-w3-connected-witness-tests.txt`)

Evidence class **SYNTHETIC_REAL_PRODUCTION_SEAM** for all scenarios (real LocalRuntimeHost, FileSessionService, durable commit/readback, projector, extractor/renderer; injected deterministic summarizer + fixed clocks; disposable store). NOT LIVE. Full exact data in `CAPACITY-SELECTION-WITNESSES.json`.

- **B01a K−1 (11):** eligible `call_cfp05_01..11`; expected == observed carried `ev-0..ev-10` (`echo,ls,pwd,cat,grep,rg,find,sed,git status,helm template,kubectl get`); omitted `[]`; tail 0; consumer match true. PASS.
- **B01b K (12):** `call_cfp05_01..12`; exact 12 carried (`ev-0..ev-11`, last `make test`); omitted `[]`; tail 0. PASS.
- **B01c K+1 (13):** eligible `call_cfp05_01..13`; selected exactly last 12 (`ev-0:ls` … `ev-11:npm test`); omitted `call_cfp05_01` (oldest, `echo`); still present in persisted canonical T. PASS.
- **B02 episodes 1–4** (successive over-cap + lawful append): ep1 K exact; ep2 13→omitted `call_cfp05_01`; ep3 14→omitted `call_cfp05_01,02`, selection shifts (`ev-0:pwd`…`ev-11:docker ps`); ep4 append with no new eligible fact (same 14 eligible, same selected/omitted). Exact membership/order/alias renumbering per episode; replacement not deletion from T/A. PASS.
- **B03 eligibility + adversarial narrative:** 13 eligible + ineligible `call_cfp05_fail,nosig,err,mismatch,ghost`; prose accepted; exact selected 12; no ineligible included, no fabricated carried; ineligible canonical records conserved. PASS. Controls: duplicate call/result id rejected fail-closed (B03-CTRL-DUP); tie preserves result enumeration order (B03-CTRL-TIE).
- **B04 availability/overflow discriminator:** omitted `call_cfp05_01` (`echo`): q1 in persisted canonical source **true** (13 canonical eligible ids); q2 in C **false**, in projection **false**, tail length 0; q3 explicit overflow field **false** (STRUCTURAL_ABSENCE); q4 consumer retrieval/fallback for omitted **false** (re-derivation with same cap still omits); q5 required set defined **false**; classification `CONTRACT_GAP_PARTIAL`; carried count 12; selected fact present true; canonicalRecoverable true; consumerAvailable false. PASS.
- **B05 over-cap durable reopen:** fresh host over same files; recovered boundary cutoff 28, hash `sha256:cb2d0dd4…`; recovered carried == expected (12, `ev-0:ls`…); omitted `call_cfp05_01` still recoverable in canonical T (13 ids); sidecar bytes unchanged on reopen; graceful recreation only. PASS.
- **B06 G1 (secondary, OBSERVED — actual observation, not inferred):** hypothesis from source branch: unprojectable installed state ⇒ timestamp fallback admits a later shorter-prefix candidate, while the count-dominant control refuses when the state still projects. Observed: count-dominant control (incoming cutoff 25, later timestamp) ⇒ `stale_state`, durable cutoff stays 28; timestamp-fallback subcase (incoming source view length 27, incoming cutoff 25, later timestamp, installed state does not project over incoming view) ⇒ admitted (`updated: true`), durable cutoff after 25. Representation boundary REGRESSED (28→25), authoritative fact loss FALSE (all 13 canonical facts still in T; only the sidecar cutoff regressed; tail length 2). Control discriminates representation regression from fact loss. Guard unchanged; G1 stays outside universal correspondence claims.
- **Comparator controls:** exactEqual true; wrong eviction, alias/order swap, wrong payload, ineligible inclusion, count-only false positive, fabricated extra — all rejected. PASS.

## W4 — Formal refinement and executable correspondence

- Kernel: `tools/formal-verification/verification/cfp02.compaction-fact-conservation.dfy`; pinned **Dafny 4.11.0**; parent CFP-02/03/04 content untouched.
- Baseline: `dafny verify --verification-time-limit:120` → **116 verified / 0 errors**, exit 0 (frozen parent floor **76**); `dafny audit` → 0 findings, exit 0; no-bypass scan clean (no assume/axiom/verify false/expect/extern in kernel or harness).
- New declarations: `SelectionCap := 12`, `EligibleOutcomes`, `SelectK` (keep last k), `OmittedK`, `EligibleOf/SelectedOf/OmittedOf`, `TailKeys`, `AvailableFor/RequiredAvailable`, `AllKeys`, `DistinctSeq`, `OmittedCovered`; lemmas `Lemma_SelectK_{Bounded,ExactUnderCap,OverCap}`, `Lemma_OverflowPartition`, `Lemma_Selected/OmittedMemberOfEligible`, `Lemma_OmittedNotSelected`, `Lemma_AtKPlusOneOmitted`, `Lemma_EligibleKeysInPrefix`, `Lemma_EligibleDistinct`, `Lemma_SelectKDistinct`, `Lemma_EligibleOfDistinct`, `Lemma_StepPrefixPreservesValid`, `Lemma_SelectedBackedByTranscript`; theorems `Theorem_K11_AuthorityFrame`, `Theorem_K12_BoundAndExactness`, `Theorem_K13_OverflowAccounting`, `Theorem_K13_NarrativeIndependence`, `Cfp05SequentialCompositionWitness` (cap-2: `[A,B]` → append C → `[B,C]`, omitted `[A]`, authority unchanged), `Theorem_K15_ConditionalAvailability`, `Theorem_K15_UnconditionalAvailabilityCounterexample`.
- Runner (overall **PASS**, failures `[]`, exit 0): `cfp05.selection-correspondence.ts` → `cfp05-selection-correspondence-receipt.json`; expected proof-declaration set frozen (49 names) before mutation.
- Requalified prior controls M02–M10 (verbatim recipes) and NEW CFP-05 controls M11–M15 — **all EXPECTED_PROPERTY_REJECTED** at the expected declaration only, no timeout credited:
  - M11 cap removed → `Lemma_SelectK_Bounded`; M12 wrong side/order (keep oldest) → `Lemma_SelectK_OverCap`; M13 fabrication (invented eligible id) → `Lemma_EligibleKeysInPrefix`; M14 eligible dropped under cap → `Lemma_SelectK_ExactUnderCap`; M15 unconditional availability (`AvailableFor := true`) → `Theorem_K15_UnconditionalAvailabilityCounterexample`.
  - M02–M04 → `Theorem_K01_K02_Conservation`; M05/M08 → `Lemma_StaleRefused`; M06 → `Lemma_AdmissibleCommits`; M07 → `M07_EventProjectionDiscriminator`; M09 → `Lemma_PrefixStaleRefused`; M10 → `Lemma_PrefixCommitConservesAuthority`.
- Executable harness `cfp05.selection-harness.dfy`: `dafny translate js --include-runtime` (verification ENABLED, no `--no-verify`) → translate exit 0; clean disposable artifact `cfp05witness.js` 110,882 bytes sha256 `3352a065228f0e770bc8988122362c26c83efb1b79ad2eac1fe8c3f1fb881073`; bun execution exit 0; 6 produced rows equal frozen expected rows; wrong-expectation control distinguished. Rows: `CAP|value=12`, `UNDER_K` exact, `AT_K` exact, `OVER_K` selected 12 omitted 1 oldest omitted/newest selected, `REPLACE` evicted oldest/included new/authority same/transcript_len 5, `AVAILABILITY` no_fallback=false with_fallback=true.
- Layers recorded separately in `FORMAL-SELECTION-CORRESPONDENCE.json`: theorem proof (universal over declared model) / model execution (SYNTHETIC production-shaped equivalence, not a trace replay) / production correspondence (separate B01–B06 witness layer) / consumer availability (conditional K15 only; production PARTIAL). Theorem proof is NOT proof of TypeScript equivalence, all runtime facts, or general durability.

## FP-01..FP-10 dual status (original definitions verbatim in `OBLIGATION-MATRIX.json`)

| FP | Abstract | Production |
| --- | --- | --- |
| FP-01 bounded fact conservation | VERIFIED (CFP-02 preserved; K11/K14) | ESTABLISHED_BOUNDED (within K=12) |
| FP-02 canonical identity/provenance | NOT_EXECUTED (not in carried text) | PARTIAL (preserved in T; aliases publication-local) |
| FP-03 exact carried facts | VERIFIED (K12) | ESTABLISHED_BOUNDED (exact comparator + adversarial controls) |
| FP-04 unrelated stores | NOT_EXECUTED | OUT_OF_SCOPE |
| FP-05 stale/cancel/failure non-overwrite | VERIFIED (declared predicate) | ESTABLISHED_BOUNDED (guard unchanged; G1 characterized) |
| FP-06 TWL/terminal lifecycle | NOT_EXECUTED | NOT_ESTABLISHED |
| FP-07 ordered event replay | VERIFIED (CFP-04; K14) | ESTABLISHED_BOUNDED (B02) |
| FP-08 recovery correspondence | VERIFIED (reopen-last-committed) | ESTABLISHED_BOUNDED (B05; graceful recreation only) |
| FP-09 consumer availability | PARTIAL (K15 conditional; counterexample) | PARTIAL (selected available; omitted absent from projection/tail) |
| FP-10 capacity/overflow + adversarial selection | bounded selection VERIFIED (K11–K14); availability CONDITIONAL (K15) | PARTIAL — see split |

FP-10 split: conservation ESTABLISHED_BOUNDED; bounded selection ESTABLISHED_BOUNDED; omission representation STRUCTURAL_ABSENCE; source recoverability ESTABLISHED_BOUNDED; **required availability OPEN/PARTIAL (Required undefined — contract gap)**.

## Commands / gates and observed exits

| Gate | Command | Result |
| --- | --- | --- |
| CFP-05 connected witnesses | `cd sdk/packages/core && bunx vitest run src/runtime/host/cfp05.bounded-fact-selection.witness.test.ts` | exit 0, 12/12 PASS (`gate-w3-connected-witness-tests.txt`) |
| Regressions (CFP-02/03/04, CMP06, factual-preservation) | `cd sdk/packages/core && bunx vitest run cfp03… cfp04… cmp06… cfp02… factual-preservation.test.ts` | exit 0, 42/42 PASS (`gate-regression-cfp03-cfp04-cmp06-factual.txt`) |
| Classifier regression | `bun test tools/formal-verification/verification/cfp02.result-classifier.test.ts` | exit 0, 17 pass (`gate-classifier-regression.txt`) |
| Kernel baseline | `dafny verify --verification-time-limit:120 cfp02.compaction-fact-conservation.dfy` | exit 0, 116 verified / 0 errors (`cfp05-dafny-verify.txt`) |
| Audit / no-bypass | `dafny audit cfp02.compaction-fact-conservation.dfy` + scan | exit 0, 0 findings (`cfp05-dafny-audit.txt`) |
| Runner + harness + M02–M15 | `bun tools/formal-verification/verification/cfp05.selection-correspondence.ts --out-dir .factory/acts/ACT-CLINEMM-VTK-CFP-05` | exit 0, overall PASS (`cfp05-selection-correspondence-receipt.json`) |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | exit 0, PASS (21,673 tracked paths) (`gate-repository-hygiene.txt`) |
| Extension typecheck | `cd apps/vscode && bun run check-types` | exit 0 (`gate-extension-typecheck.txt`) |

## Evidence root and manifest

`.factory/acts/ACT-CLINEMM-VTK-CFP-05/` — `CFP05-PARENT-EVIDENCE-RECONCILIATION.md`, `CFP05-SELECTION-CONTRACT.md`, `CAPACITY-SELECTION-WITNESSES.json`, `FORMAL-SELECTION-CORRESPONDENCE.json`, `OBLIGATION-MATRIX.json`, `cfp05-selection-correspondence-receipt.json`, `cfp05-dafny-verify.txt`, `cfp05-dafny-audit.txt`, `cfp05-harness-witness.txt`, `cfp05-mutant-M02..M15.txt`, `gate-*.txt`, `terminal.md`, `SHA256SUMS`. All JSON artifacts parsed and validated. No raw secrets; source/fixture evidence only.

## Required markers

- PRODUCTION_ENFORCEMENT = UNCHANGED
- FP10_CAPACITY_BOUND = QUALIFIED_BOUNDED (K=12, local EvidenceAndVerification verified-tool-outcome domain)
- FP10_REQUIRED_AVAILABILITY = PARTIAL — Required(T,consumer) UNDEFINED in current source (contract gap); no source-authorized capped-recovery fallback; unconditional availability NOT established
- OVERFLOW_REPRESENTATION = STRUCTURAL_ABSENCE — no overflow/omission field, count or marker in the rendered carried section; no invented field
- CANONICAL_SOURCE_RECOVERABILITY = ESTABLISHED_BOUNDED — omitted-by-cap fact remains in the persisted canonical transcript and is independently re-derivable
- CARRIED_CONTEXT_AVAILABILITY = BOUNDED — K selected facts present in parsed sidecar and projector output; an omitted-by-cap fact is NOT carried and NOT in the canonical tail
- G1_STALE_GUARD_CORRESPONDENCE = OBSERVED — count-dominant guard returns stale_state when the installed state still projects; timestamp fallback ADMITS a later shorter-prefix candidate when the installed state cannot project (28→25); representation boundary regresses, no authoritative fact loss; guard unchanged; outside universal correspondence claims
- NON_LOCAL_HOST_LINEARIZATION = UNPROVEN / OUT_OF_SCOPE
- POWER_LOSS_CRASH_DURABILITY = NOT_CLAIMED
- ARBITRARY_NARRATIVE_SEMANTIC_PRESERVATION = NOT_CLAIMED
- CANONICAL_PROVENANCE_IN_CARRIED_TEXT = ABSENT (prior labelled absent; confirmed)
- LIVE_QUALIFICATION = PENDING_OPERATOR
- VSIX_PACKAGING = NOT_AUTHORIZED / NOT_EXECUTED

## Ledger and successor

Ledger obligations settled: child gates host-verified; root attested; outstanding count 0.

**One narrowly bounded successor recommendation:** close the required-availability/overflow contract gap for capped verified-tool-outcomes — declare a source-supported required set (or explicit overflow/fallback semantics) for the compacted-context consumer, then qualify the bounded consumer recovery path. No production change occurred in CFP-05. Stop after source delivery; operator owns live/dogfood qualification.

