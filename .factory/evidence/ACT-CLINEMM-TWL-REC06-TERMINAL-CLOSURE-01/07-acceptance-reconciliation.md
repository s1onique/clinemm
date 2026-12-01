ACT-CLINEMM-TWL-REC06-TERMINAL-CLOSURE-01 — W3 ACCEPTANCE RECONCILIATION
Item: EPIC-CLINEMM-IECR/REC-06   Disposition argued here: CLOSED_TWL_BEHAVIORAL_QUALIFICATION
The contract being reconciled is the one reconstructed in 01-rec06-acceptance-contract.txt.
Nothing in it is relaxed here; the mandatory LIVE element is MET, and the elements that are
NOT met are named explicitly and RETAINED.

==========================================================================================
1. RECONCILIATION, ELEMENT BY ELEMENT
==========================================================================================
(C1) source_status = LIVE_WITNESS  -> an OBSERVED live disposition is required
     MET by dogfood 09 (1796107356156_9gddj):
       - the durable ledger reached `kind: terminal, disposition: completed,
         reason: parent_completion_authorized` at revision 123, with `activeItemId: null`;
       - 12/12 obligations attested, outstanding 0, blocked 0, zero-round attestations 0;
       - 59 charged rounds, root 1 + child 58, no round charged twice;
       - 12 host receipts all `unavailable` — i.e. the terminal disposition was NOT produced by
         a host-verified path, which is exactly the semantic-attestation regime the contract
         describes, and it is recorded as such rather than dressed as host verification;
       - the session's own final command confirmed HEAD 42de653b… unchanged and a clean
         tracked tree, so the audited checkout was not the source of the completion.
     Source: 02-dogfood09-session-binding.txt, snapshots/.

(C2) previously qualified executable witnesses -> re-verified as SUBJECT-CORRECT
     MET. The campaign's ~20 ACT executions remain bound, no predecessor witness regressed,
     and the only residual defect in the associations (CORRECTION-01's own receipts bound to
     its entry head) is corrected in W2 by measurement, not by re-execution:
       8 incorrect associations withdrawn (conserved), 8 replacements registered with the
       measured subject and the subject KIND named.
     Source: 06-execution-subject-correction.txt.

(C3) explicit retained limitations -> RETAINED, NOT WEAKENED
     Every limitation the record already carried survives acceptance and is restated in §4.
     Acceptance is of the BEHAVIORAL QUALIFICATION, not of enforcement, not of independent
     machine verification, and not of a performance claim.

(C4) accumulated criterion set (the 93 criterion strings)
     All remain satisfied in the sense they were registered. Two of them are RECLASSIFIED as a
     result of W2 — from "executed at <entry head>" to "executed at 4b2da5c48, as a
     release-only ablation" — and the reclassification is recorded in the replacement
     criteria. No criterion was deleted, loosened or waived.

==========================================================================================
2. HISTORICAL LIVE OBSERVATIONS — MEASURED, IN ORDER
==========================================================================================
All four are on the SAME model (qwen3.8-flash-next-q2_0) and the SAME audited task/checkout.
They are NOT a controlled experiment: the code under test changed between them, each is a
single run, and no counterfactual was executed. They are reported as observed dispositions.

  A. 1796092790835_86ckd   ext 4.1.26-c8a89f6cf   ledger rev 163, terminal completed,
     13 items, 87 charged rounds (root 32 / child 55), 13 attestations.
     The frozen pre-guidance subject: decomposition happened only after an EXPLICIT operator
     instruction at message 71 — 32 root-attributed rounds spent before it. This is the
     historical baseline that motivated the decomposition-guidance correction.
     (Recorded in-repo before this ACT: .factory/evidence/TWL-DECOMPOSITION-GUIDANCE-01/
      09-dogfood-07-package-handoff.txt.)

  B. 1796097451979_7nm09   ext 4.1.26-5bcd1b756   ledger rev 92, terminal completed,
     11 items, 42 charged rounds (root 8 / child 34), 11 attestations. PROCESS status "failed".
     The ledger reached an autonomous terminal disposition while the process itself exited
     abnormally — the ledger is the durable record; the process envelope is not.

  C. 1796102545858_v08bu   ext 4.1.26-162a16b2b   DOGFOOD 08 — THE UNSUCCESSFUL LIVE BASELINE
     process status "cancelled"; ledger NEVER reached terminal (`status.kind: initialized`),
     revision 22, 5 items, activeItemId "verdict-matrix", states
     {decomposed 1, in_progress 3, pending 1}, 15 child charges, 0 attestations, 0 receipts.
     It also COMMITTED two malformed reserved conditions, verbatim and still present in the
     retained ledger:
       repo-identity : structure:docs/round-c/repo-identity.md|HEAD 42de653b59708e712d694aeb…
       verdict-matrix: structure:docs/round-c/verdict-matrix.md|R1|R2|R3|R4|R5|R6|R7|R8|R9|R10
     This is the LIVE observation of the DEFECT the campaign then repaired: a malformed
     machine-checkable condition was admitted as semantic prose, and the session did not
     finish its objective. It is the reason REC-06 existed.

  D. 1796107356156_9gddj   ext 4.1.26-cf3311805   DOGFOOD 09 — THE QUALIFYING RUN
     terminal completed with 12/12 attested and 0 outstanding; the same malformed-condition
     family no longer appears (every item in the retained ledger has
     `verificationCondition: null` — the model proposed NO malformed reserved syntax, and the
     admission/settlement corrections that make such syntax refusable were present in the
     installed bundle, measured in 04-dogfood09-artifact-identity.txt).

  HISTORICAL PRE-R2/TWL BASELINE — RECORDED AS OPERATOR EVIDENCE.
     Sessions before either recovery mechanism existed (R1 only; no bounded-objective policy,
     no durable work ledger) did not complete their objectives and looped without conserving
     unfinished obligations. That baseline is OPERATOR EVIDENCE: no artifact of those sessions
     was located in this workspace, so nothing about it is measured here, and the configuration
     of those runs is recorded only as far as it is known — R1 alone, no TWL, no R2, the same
     model family and the same Keycloak task. It is NOT invoked as a measurement, and the
     chain R1 -> R2 -> TWL is stated as ARCHITECTURAL LINEAGE, not as a measured progression.
     What IS measured is the set A-D above, each labelled with its own configuration.

  DESCRIPTIVE, NOT CAUSAL: the root-attributed round counts across A/B/C/D are 32, 8, 0, 1.
  That is an observation about four single runs, not a measured effect of any one change, and
  no causal claim is made from it. It is recorded because it is the reason a reader would care,
  not as evidence of superiority.

==========================================================================================
3. THE TWO EXPLICITLY NOT-REQUIRED ITEMS
==========================================================================================
  TWL ON/OFF BENCHMARK ............................ NOT_REQUIRED for this decision.
    The contract (01-rec06-acceptance-contract.txt, "what is not part of the contract") has no
    comparative or causal criterion. A benchmark would answer a question nobody asked, and
    would not make the LIVE_WITNESS element any more or less satisfied.

  FURTHER KEYCLOAK ROUND C DOGFOODS ............... NOT_REQUIRED unless a regression appears.
    One qualifying LIVE observation satisfies C1. Additional sessions would add replication,
    not satisfaction, and no regression has been observed since dogfood 09.

==========================================================================================
4. RETAINED LIMITATIONS (carried forward with acceptance — NOT waived)
==========================================================================================
  L1 READ_ONLY_ENFORCEMENT_UNAVAILABLE. No task-wide read-only/write confinement exists at the
     editor, command or external-tool seams. Dogfood 09 honoured the constraint; the host did
     not enforce it. Nothing in this acceptance asserts enforcement.
  L2 NO INDEPENDENT MACHINE VERIFICATION of the dogfood 09 findings. The R1-R10 adjudications
     are the agent's own, reported with cited paths; no second adjudicator re-derived them and
     this ACT did not re-audit the Keycloak repository.
  L3 NO COMPLETE FILESYSTEM CONSERVATION CLAIM. Measured: HEAD unchanged and
     `git status --porcelain` = 0 lines at the session's own final check and again after it.
     Not measured: untracked-file absence, byte-level tree identity.
  L4 HOST RECEIPTS WERE UNAVAILABLE (12/12). The completion is a SEMANTIC-ATTESTATION
     completion: evidence-backed and model-attested, NOT host-verified. Where a host-verifiable
     condition was claimed it would have produced a receipt; none was.
  L5 NO CAUSAL PERFORMANCE CLAIM. No measured superiority of TWL over any alternative; the four
     live observations are single runs on changing code.
  L6 PRE-EXISTING, UNREPAIRED DRIFT: the RBE01 test-domain config-contract failure is unchanged;
     stale gate-summary schemas and receipt whitespace were left untouched.
  L7 THE TWO MALFORMED DOGFOOD 08 OBLIGATIONS ARE CONSERVED, not repaired: immutable
     conditions, assurance classes and dispositions untouched. They can no longer be discharged
     by attestation; their only safe disposition is the existing withdraw + additive replacement
     lifecycle, which requires explicit authority for those live obligations. See §6.
  L8 TWO OF THE THREE EXPERIMENTAL SWITCHES ARE ARTIFACT-DERIVED, ONE IS OPERATOR-DECLARED.
     TWL-on and semantic-attestation-on are fixed by the retained ledger; R2-off is fixed by
     source-enforced mutual exclusion given that TWL was attached. No environment capture
     exists, so the literal env values remain operator evidence (03-…-configuration-subject.txt).

==========================================================================================
5. DECISION
==========================================================================================
  The existing acceptance contract PERMITS acceptance on this composed evidence:
    - its only unsatisfied element (C1 LIVE_WITNESS) is now satisfied by an observed autonomous
      terminal completion (research: an actual terminal disposition, not an assertion of one);
    - its executable/structural witnesses remain qualified and their residual subject defect is
      corrected by measurement;
    - the retained limitations are restated, not removed;
    - the two items that were never part of the contract (a TWL ON/OFF benchmark and further
      Round C dogfoods) are correctly NOT required.
  No mandatory criterion remains unsatisfied.

  DISPOSITION: CLOSED_TWL_BEHAVIORAL_QUALIFICATION
    accepted   : EPIC-CLINEMM-IECR/REC-06
    basis      : previously qualified executable witnesses + historical positive LIVE
                 observations + dogfood 09 autonomous terminal completion
    NOT claimed: enforcement, independent machine verification, complete filesystem
                 conservation, causal performance superiority

==========================================================================================
6. OBLIGATIONS THAT SURVIVE ACCEPTANCE (explicitly retained, not retired)
==========================================================================================
  - The two malformed dogfood 08 obligations (repo-identity, verdict-matrix) remain outstanding
    LIVE obligations of the audited task. Their withdrawal/replacement needs explicit authority
    directed at those live obligations; acceptance of REC-06 confers none.
  - READ_ONLY_ENFORCEMENT_UNAVAILABLE remains an open infrastructure limitation.
  - The RBE01 contract drift remains open.
  - Replication of the dogfood 09 disposition is available but not required; a REGRESSION
    observed in any future live TWL session re-opens this item (reopen condition).
