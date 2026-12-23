# ACT-CLINEMM-HAA-04-03-C8 — FINAL-SURFACE LINEAGE NECESSITY AND SUBSUMPTION

- **ACT_ID**: ACT-CLINEMM-HAA-04-03-C8-FINAL-SURFACE-LINEAGE-NECESSITY-AND-SUBSUMPTION-01
- **CLASSIFICATION**: BOUNDED NECESSITY / SUBSUMPTION QUALIFICATION
- **PRODUCTION DELTA**: NONE (no tracked production source modified; one test added)
- **OPERATOR POLICY**: DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF unchanged

## TERMINAL_DISPOSITION

**D1 HAA04_03_C8_BOUNDED_E3_SUBSUMPTION_QUALIFIED**

The actual consumer question is answered; all three richer E3 families (scope-fact
availability, append/replacement final prefix, same-task supersession/history) are
explicitly subsumed / not required for bounded HAA-04 economics; current truthful
conservative behaviour and proof conservation are established. Richer E3 is
DELIBERATELY DEFERRED — NOT a claim that full append/replaced/supersession exists.

## ENTRY_HEAD/TREE

- ENTRY_HEAD = `779f17a9e2728dfbdff073631385b10175c1dcae`
- ENTRY_TREE = `01a0f82f68fd12439670b20557ad52b17b96b7dc` (branch `main`, tracked clean)

## PREDECESSOR_CUSTODY_AND_C7_ENGINEERING_CONSERVATION

- Clean tracked/staged state; protected stashes `stash@{0}` (`daf01-wip`) and
  `stash@{1}` preserved. No production source touched.
- C7-C2-C1 evidence root preserved unchanged (FINAL_HEAD `00f3ab1ce`).
- Predecessor witnesses re-executed: C7-C2 archive 11/11, C7 lineage 6/6, C6
  surface lineage 2/2 — **19/19** (`c8-predecessor-witness-conservation.log`).
  C7 physical-admission ordering, C7-C1 exact task binding and C7-C2 exact
  archive association conserved.

## ACTUAL_FINAL_SUBMITTED_PRODUCER_AND_REAL_CLASSIFICATION_CONSUMERS

See `REAL_CONSUMER_AND_SEAM_INVENTORY.md`. Chain: `observePreparationAttribution`
→ retained E2 row → `observeDispatchFromProviderSubmission` →
`observeSubmittedRequestLineage` (C7) with `finalRepresentation` from
`computeFinalProjectionFingerprint` → `classifyGatedRequestSeries` →
`buildCacheEvidence` (`classificationCounts`, `projectionAttribution`) and
`joinPreparationDispatchBindings`/`joinCacheEvidence`. **The only real consumer of
`record.classification` is a report-only count map; no UI/policy/compaction/routing
consumer reads the E3 class.**

## NINE_SCOPE_FACT_AVAILABILITY_AND_EVENT_AUTHORITY

See `SCOPE_FACT_AVAILABILITY_MATRIX.md`. `scopeFactsFor` supplies taskId, modelId,
requestedProviderId (3 of 9). servingProviderId, contextEpoch, providerRoute,
requestFormat, instructionsDigest, toolSchemaDigest are `UNOBSERVABLE_AT_SELECTED_SEAM`.
Comparability fails closed to `unknown`; a known disagreement still dominates.

## EXECUTED_N01_N07_DISCRIMINATORS_AND_ACTUAL_ARCHIVE_READBACK

See `EXECUTED_N_ROSTER.md`. Witness `haa0403c8-necessity-and-subsumption.witness.test.ts`
**7 passed / 7** (exit 0), SYNTHETIC_REAL through the actual producer ingress and the
actual incident ZIP readback (`c8-witness-n01-n07.log`).

## CONCRETE_CONSUMER_NECESSITY_OR_SUBSUMPTION

**NECESSITY_NOT_ESTABLISHED** for a richer E3 positive lineage class. No named real
consumer needs append/replaced/supersession; no two distinguishable actual scenarios
were found that are indistinguishable in the exported evidence yet require materially
different interpretation. The existing E2 measure, attributed per-attempt usage,
`finalRepresentationRelation` and truthful `unknown` already serve the bounded
economics question.

## SCOPE_FACTS_DECISION

**SUBSUMED_FOR_BOUNDED_ECONOMICS** (see `ADOPTION_DECISIONS.md`).

## APPEND_REPLACEMENT_DECISION

**SUBSUMED_FOR_BOUNDED_ECONOMICS** (`differs` disclosed, never append/replaced from a
whole digest).

## SAME_TASK_SUPERSESSION_DECISION

**SUBSUMED_FOR_BOUNDED_ECONOMICS** (exact identity association + certified-only
predecessor advance + eviction→`unknown`).

## CONSERVATIVE_UNKNOWN_AND_E1_E2_E4_E5_CONSERVATION

N02/N03/N04/N06 confirm conservative `unknown`; N01/N07 confirm E2 measure and
known-zero / unknown / known attributed usage survive the actual archive readback.

## FORMAL_N1_N3_N6_PROOF_MAPPING_VERIFY_AUDIT_AND_CORRESPONDENCE

See `formal-coverage.md`. Dafny verify `--verify-included-files`: exit 0, **200
verified, 0 errors**. Separate static audit: clean — `c8-dafny-audit.log`. N1–N3/N6
mapped to existing verified declarations.

## NEW_MODEL_OR_NEW_MODEL_NOT_NECESSARY

**NEW_MODEL_NOT_NECESSARY** — no new decision/model; accepted closure reused; no
production decision logic changed.

## PRODUCTION_DELTA

NONE.

## AFFECTED_GATES_AND_NATIVE_SOURCE_BINDING_CONSERVATION

- Witness N01–N07: 7/7 PASS (`c8-witness-n01-n07.log`).
- Predecessor witness conservation: 19/19 PASS (`c8-predecessor-witness-conservation.log`).
- Extension typecheck (`bunx tsc --noEmit`): exit 0 (`c8-extension-typecheck.log`).
- Repository hygiene: PASS — 25306 tracked paths, 0 ephemeral root fixtures, 0
  non-portable paths (`c8-repository-hygiene.log`).
- Native source binding: no production source changed; active OPD source-admission
  manifest holds by byte identity.
- Pre-existing unrelated archive-growth residue (482 vs 481) reported, not repaired.

## SUBJECT_HEAD/TREE

Recorded in `FINAL_HEAD.txt` after commit.

## FINAL_HEAD/TREE

Recorded in `FINAL_HEAD.txt`.

## EVIDENCE_ROOT_AND_SHA256_MANIFEST

`.factory/acts/ACT-CLINEMM-HAA-04-03-C8/` with `SHA256SUMS`
(`shasum -a 256 -c SHA256SUMS`).

## HOST_LEDGER_SETTLEMENT

`repository-hygiene` and `extension-typecheck` settled by genuine host verification;
`root` settled by semantic attestation; outstandingCount=0.

## Mandatory invariants

- PRODUCTION_DELTA=NONE
- HAA04_03_OVERALL=D2 (bounded scope qualified; richer E3 deferred)
- TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
- LIVE_QUALIFICATION=NOT_EXECUTED
- VSIX_INSTALL=NOT_AUTHORIZED
- PUSH=NOT_PERFORMED

## NEXT_SINGLE_STEP

Recommend operator acceptance of bounded HAA-04-03 closure with richer E3 deferred;
then select HAA-04-04 compaction-economics necessity/subsumption. Not begun
autonomously. STOP.
