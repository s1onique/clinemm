# ACT-CLINEMM-HAA-04-03-C8 — FORMAL CONSERVATION (N1–N3, N6)

**NEW_MODEL_NOT_NECESSARY.** This ACT adds NO decision/model source. It reuses
the accepted, unchanged proof closure and maps N1–N3/N6 to the existing verified
declarations, with a fresh verify + audit executed here.

## Proof closure (UNCHANGED at HEAD 779f17a9e)

`tools/formal-verification/verification/haa0403c7c2.archive-scope-qualification.dfy`
includes `haa0403c7c1.exact-submission-scope.dfy` → `haa0403c7.submission-lineage-authority.dfy`
→ `haa0403c6c1.scope-comparability.dfy` → `haa0403.context-economics-attribution.dfy`;
harness `haa0403c7c2.harness.dfy`.

## N-invariant → existing verified declaration

| Contract | Frozen invariant | Existing verified declaration(s) |
|---|---|---|
| N1 | No positive class without authoritative facts; missing stays unknown; known mismatch dominates | `Lemma_X1_KnownTaskMismatchDominates`, `Lemma_X1_UnknownIdentityNeverJoins`, `Lemma_X5_NoEpochContinuityFromScopeAgreement`; C6-C1 `classifyScopeComparability` roster model |
| N2 | E2 preparation ≠ certified physical submission ≠ logical request/retry ≠ usage; no predecessor from preparation/STOP/denial/completion/duplicate/foreign task | C7 `Lemma` set in `haa0403c7.submission-lineage-authority.dfy` (certify/preparation/unadmitted-invocation/denied-before-admission mutants); C7-C1 exact task scope |
| N3 | Whole-representation equality supports equality only inside declared version/producer scope; a differing digest is not append/replaced, not provider prefix reuse, not a cache miss | `Lemma_X3_*` / representation-missing-equal mutant (`haa0403c7-mutant-s3-missing-representation-equal`); unequal-digest-asserted-append mutant |
| N6 | No guessed task/epoch mapping; no raw-message trace; no new policy/compaction; observer non-interference; no effective logical-charge inference | `Lemma_X5_DecisionIndependentOfEpoch`, `Lemma_X5_TaskExactAssociationIsNotAWireClaim`, `Lemma_X4_UsageProducerPresenceIsNotAnIdentityFact`; C7-ROW6 observer OFF/FAULT control (re-executed, 6/6 PASS) |

## Executed here (fresh)

- **Dafny verify** `--verify-included-files` on the C7-C2 closure: exit 0,
  **200 verified, 0 errors** (`c8-dafny-verify.log`).
- **Dafny static audit** (separate command): no `assume` / `{:axiom}` /
  `{:verify false}` / `expect` / `{:extern}` in any closure member — only the
  comment line declaring their absence matches (`c8-dafny-audit.log`).
  This closes the previously-noted missing separate dafny audit receipt.

## Conserved (unchanged, not re-executed)

Existing C7/C7-C1/C7-C2 mutation and translated-oracle receipts are conserved
(the models/harnesses are byte-identical; this ACT touched no source). C7-C2
closure verified 200/0 here; the accepted predecessors' source was not modified.

## Business necessity is empirical, not a Dafny theorem

The subsumption decision is an empirical/design judgment from the executed N-roster
and the real-consumer inventory. The absence of a consumer is NOT formalized as a
universal fact.
