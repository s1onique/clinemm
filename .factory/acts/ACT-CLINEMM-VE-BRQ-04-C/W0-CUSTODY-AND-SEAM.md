# ACT-CLINEMM-VE-BRQ-04-C — W0 custody, C3 admission and selected seam

## Literal entry state (canonical checkout, `clinemm-fourth`)

    origin        = git@github.com:s1onique/clinemm.git
    branch        = main
    ENTRY_HEAD    = 5429ab90b9d8445c347562dc431af38ed49ed20d
    ENTRY_TREE    = 96eed86ed160e16584ac00e38ef005183ca01ed6
    tracked/staged state = clean (git status --short empty)
    active Git operation  = none (no rebase-merge / rebase-apply / MERGE_HEAD)
    protected stash       = stash@{0} "On main: SEP01-baseline-vscode" (PRESERVED, untouched)
    foreign worktrees     = /private/tmp/acos-base-0f9, /private/tmp/wt-bjcc04c1 (prunable, PRESERVED)

## C3 admission finding (the load-bearing W0 result)

The BRQ-04-B-C3 terminal report was a REPORTED outcome, not confirmed source evidence
(the review digest had attached another ACT). Verification found:

* C3 commits `SUBJECT cbb5106d…` and `FINAL 041fe860…` (and the C3 evidence directory)
  were ABSENT from the canonical checkout `clinemm-fourth`. The canonical checkout had
  progressed past the common ancestor `37ed1f5d4` (the C3 ENTRY_HEAD) through unrelated
  ACTs (CHP-02-C1/C2, VTK-CQ-05-C3/C4, LQA-01), and still carried the PRE-C3 seams.
* The actual C3 commits and evidence existed only in sibling clone `clinemm-review`
  (same origin `s1onique/clinemm`, branch main). Verified there:
  `git show -s` matched the reported trees — SUBJECT tree `f63e7d03…`, FINAL tree
  `95c2ff5a…`, and `37ed1f5d4` is an ancestor of SUBJECT (YES).

### Cross-clone reconciliation (authorized by W0: "Reconcile cross-clone histories")

    git fetch <clinemm-review> main                 # brings cbb5106d + 041fe860 objects
    git merge --no-ff 041fe860… -m "ACT-CLINEMM-VE-BRQ-04-C: W0 cross-clone reconciliation …"
    -> merge commit 98f5ac3fcb4c7e3f2a8b849d71cee913396949b1
       tree         8dc8eaf60b13650d4bfb9a4a9b1af89d7ec8c0a5
       parents      5429ab90b… (main) + 041fe860… (C3 FINAL)

Merge-base of HEAD and 041fe860 was `37ed1f5d4`; the C3 side carried ONLY the two C3
commits, and the C3-touched files had ZERO overlap with clinemm-fourth's 74 post-37ed1f5d
changed files. No unrelated commits were pulled (no new ancestry floor imposed).
After the merge, `cbb5106d` and `041fe860` are literal ancestors of HEAD.

## C3 closure established from actual repository evidence (not rerun)

Read on the reconciled tree: `ACT-CLINEMM-VE-BRQ-04-B-C3/terminal.md`, `CLOSURE-MATRIX.md`,
`RED-GREEN.md`, `subject-identity.txt`, `predecessor-manifest-verification.txt`, gate logs,
`canonical/brq-target.log`.

* R01–R09 reported EXECUTED_PASS; R01/R02/R04/R05/R06/R07 evidence read in the matrix
  (v4 PASS + BASELINE_PRESERVED settled by the compiled kernel; TS/Elm validator parity
  24 refusal rows; R05 alternate path; R06 projection; R07 recovery making no new authority;
  R08 default-off ingress).
* Gate logs observed: Elm `Passed: 83 Failed: 0 EXIT=0`; TS relative witnesses `24 passed
  (24) EXIT=0`; canonical target `BRQ_QUALIFICATION_VERDICT=PASS EXIT=0` with fresh receipts
  `a0be2383817670ed…` (formal-verify) / `3c0b5e91d7af7d50…` (correspondence), model `7ae0539e…`.
* Repairs confirmed present in source after merge:
  - `snapshot-store.ts` allow-list now `[2, 3, 4]` (was `[2, 3]`).
  - `Codec.decodeItemSpecs` now `decodeOptionalField "items" …` fail-closed.
  - `task-work-ledger.brq04bc2.relative-readback.test.ts` silent `expect(true).toBe(true)` skip removed.
* C3 SHA256SUMS verified: 13 entries, `shasum -a 256 -c` all OK.
* Predecessor-probe temporary-output restoration CONFIRMED: `predecessor-manifest-verification.txt`
  records the BRQ-03-C1 paired-witness probe overwrote its own output artifact and was restored
  byte-for-byte; our re-verification shows BRQ-03-C1 manifest ALL_OK (probe output matches its
  recorded digest `3f496b6a…`). No predecessor byte left modified.

## Predecessor manifest custody (verified in the canonical checkout)

All 11 manifests `shasum -a 256 -c` ALL_OK: BRQ-01 (9), BRQ-02 (18), BRQ-02-C1 (32),
BRQ-03 (11), BRQ-03-C1 (17), BRQ-04 (8), BRQ-04-A (16), BRQ-04-B (9), BRQ-04-B-C1 (17),
BRQ-04-B-C2 (22), BRQ-04-B-C3 (13).

Frozen accepted semantics unchanged (5 digests): model `7ae0539e…`, harness `f6b06482…`,
decision `cc4496ba…`, oracle `d3ed6960…`, correspondence gate `1b10d05e…`.

## Selected actual seam (route names verified in current source)

| Layer | Actual symbol / file |
| --- | --- |
| Pure relation | `baseline-relative-decision.ts`: `classifyBroPair`, `admitBroCredit`, `admitBroRelative`, `admitBroAbsolute`, `broRelativeCreditGuard`, `stepBroBaselineState` |
| Evidence producer/authority | `baseline-relative-observation.ts`: `BroPairedEvidenceAuthority` (`captureObservation`, `launchAuthorizedCandidate`, `authorizeComparison`, `admitPairedEvidence`), `extractBunJunitObservation`, `buildBroObservation`, `broFailureEquivalence` |
| Structured Bun family | `committed-subject-qualification.ts`: `runCommittedSubjectQualification`, `validateCommittedSubjectQualificationEvidence` |
| Incumbent absolute binding | `obligation-verification-binding.ts`: `bindObligationVerification`, `hasObligationVerificationBindingCapability`, `resolveObligationBoundCheck` |
| Incumbent absolute settlement | `obligation-verification-settlement.ts`: `settleObligationFromExecutableEvidence`, `runBoundObligationQualification` → `coordinator.consumeVerification(...)` |
| Serialized commit owner | `coordinator.ts`: `TaskWorkLedgerCoordinator` (serialized operation chain, `consumeVerification`) |
| Activation policy | `activation-policy.ts`: feature/profile resolvers (`twl-executable-qualification`, profiles) |
| Elm barrier | `Codec.elm` `decodeItemSpecs`/`decodeAdmittedCriterion`, `Transition` `consumeVerification`/`restoreSnapshot`; TS `contracts.snapshotValid` |

## Unmet premises (why the relative settlement vertical slice is NOT established)

The incumbent absolute effect point `coordinator.consumeVerification` settles an obligation
whose committed `assuranceRequirement === TWL_ASSURANCE_EXECUTABLE_VERIFICATION` and returns
an absolute `verified` verdict. For RELATIVE settlement these premises are required and NOT
present on the reconciled subject:

1. **No host-owned relative obligation admission path.** C3 R08: compiled kernel
   `initialize`/`propose_breakdown` REJECT a `baseline_relative` criterion, so a
   baseline-relative obligation cannot exist in the committed ledger. W1 requires adding the
   smallest host-owned relative path, default OFF with explicit fixture/operator opt-in — not implemented.
2. **No bounded repeat-consistency / stability policy.** BRQ-04-A paired inputs were
   INDETERMINATE (stability not established). W1 3.2 requires a host-owned finite policy
   (>=2 independent complete observations per side) with policy identity/scope/bounds — not implemented.
3. **No assurance mapping.** `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION` is not mapped
   to the formal assurance ordering by any justified host policy — not implemented.
4. **No effect-time settlement adapter.** No adapter calls `admitBroRelative`/`admitBroCredit`
   at the coordinator serialized commit boundary to emit a typed relative receipt/transition — not implemented.
5. **No Q01–Q12 witnesses.** No real-seam relative positive (Q01) or preserved-failure positive
   (Q02) exists; C3/P02 positives are kernel state, not host-issued credit.
6. **No dogfood promotion.** Profile matrix + dogfood default-ON (W4) not implemented; default OFF.

Because relative settlement cannot be exercised on the supported domain without (1)–(4), and
the invariant forbids issuing relative credit otherwise, the unsupported path stays DISABLED
(FEATURE_DEFAULT=OFF) and the disposition is D2, not D1.

