# terminal-report.md — ACT-CLINEMM-AA-05-30-C2

ACT_ID: ACT-CLINEMM-AA-05-30-C2-SESSION-EVIDENCE-RESERVATION-REACHABILITY-AND-AUTHORITY-CLOSURE-01

DISPOSITION: **D2 — AA05_30_C2_PARTIAL_EXACT_REOPEN_REQUIRED**
(engineering qualification PARTIAL; ledger settlement not claimed)

W1_BRANCH: **RED_REPRODUCED** (frozen before any production change)

## 1. Authentic host subject and owning boundary

- Subject: the session-bound evidence entry `<canonical sessionsDir>/<sessionId>.evidence`,
  created and pinned by the REAL host producer `attachTaskWorkLedgerForStartedSession`
  (`sdk/task-work-ledger/session-host.ts:4715` -> `openTWLEvidenceLocation` L4871 ->
  `liveEvidenceLocations.set` L4884), published through `getLiveTWLEvidenceLocation` (L2070).
- Host namespace: `sessionsDir = input.sessionsDir ?? resolveSessionDataDir()` (L4783).
- Owning boundary of the violation: `evaluateEditMutationScope` (`sdk/editor-mutation-scope.ts`),
  invoked pre-approval (`sdk-interaction-coordinator.ts:1040-1041`) and at dispatch
  (`sdk-diff-edit-coordinator.ts:125`).
- Root-establishment evidence: the host ACCEPTED an ordinary distinct task whose configured root
  encompasses the session-data namespace (`attachTaskWorkLedgerForStartedSession` returned a binding
  for `workspaceRoots=[root]`); the host still refused that session's OWN store grant
  (`evidence_location_inside_audited_repository`), and session A's store was unchanged.

## 2. RED / GREEN / ablation (literal)

| Stage | Same case: target inside the genuine host store, taskRoot = host-accepted encompassing root |
| --- | --- |
| ENTRY (unmodified) | `admitted=true, classification="inside"` (control with disjoint root: `admitted=false, "outside"`) — RED |
| After the minimal correction | `admitted=false, reason=EDIT_SCOPE_HOST_RESERVED_REASON` — GREEN |
| Isolated ablation of only the correction | `admitted=true` again — causally necessary |
| Restore | bytes restored, digests re-verified, witness green again (2/2) |

PRODUCTION_DELTA: 2 production files + 1 ACT witness test.

## 3. Case outcomes

| Case | Outcome |
| --- | --- |
| E1 guidance | inherited (AA-05-30 / C1 witnesses re-run GREEN; corrected reserved-store notice, old preference absent) |
| E2 same-session reachability | OBSERVED: genuine host establishment + authentic identity + inside-root refusal + external control + accepted encompassing scope |
| E3 other-session / lifecycle / atomicity | distinct session B established; B's own grant refused; store A unchanged; mixed protected+lawful request refused WHOLE. Disposal/revocation states NOT EXECUTED here |
| E4 lawful alternative | ordinary project destination (store-shaped, outside host namespace) under the SAME encompassing root admitted=true; nested-repo lookalike refused |
| E5 references and settlement | NOT EXECUTED in this pass |
| E6 publisher parked | untouched — AA0529_PUBLICATION=OPEN/PARKED |
| Command-route composition | NOT EXECUTED in this pass (source-level only, W0 R8) |

## 4. What is NOT established (the D2 gap)

The MANDATORY W3 additive formal + executable qualification of THIS ACT is missing:

1. no successor Dafny model `tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy`;
2. no repository-pinned Dafny verify/audit of a successor (H1-H6 unproved for the corrected boundary);
3. no semantic-mutant campaign M01-M13 (at least one per H1-H6);
4. no compiled Dafny oracle harness, no strict keyed typed comparator, no perturbation controls,
   no machine-readable correspondence receipt;
5. no focused lint / repository-hygiene / extension-typecheck gate run on the committed subject;
6. no focused command-route / parked-publication regression campaign.

The exclusive-ownership guarantee is therefore NOT formally qualified and D1 is NOT claimed.

## 5. Exact bounded reopen condition

Reopen this ACT on the committed subject of this pass with a bounded continuation that:

- adds the successor model under
  `tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy`
  with obligations H1-H6 for the CORRECTED boundary (namespace reservation, lawful encompassing root,
  observation-grant revocation not declassifying, whole-request refusal, lookalike lawfulness), reusing
  the verified `aa0530` relations where sound and superseding only its host-establishment-blind predicate;
- runs repository-pinned Dafny verify + audit (zero errors, zero ACT-owned findings) and executes the
  mandatory semantic mutants M01-M13 against the named obligations;
- compiles and runs the Dafny oracle and the strict keyed typed comparator with perturbation controls,
  producing the correspondence receipt binding this subject's digests;
- runs the focused gates (new suite, inherited AA-05-30/C1 witnesses, editor-write-scope, TWL
  admission/evidence-location suites, focused lint, repository-hygiene, extension-typecheck) on the
  committed subject and seals the evidence manifest.

## 6. Explicit residuals and declared limits

- AA0529_PUBLICATION = OPEN/PARKED
- MODEL_SELECTION = NOT_EXECUTED; LIVE = NOT_OBSERVED; ARTIFACT = UNBOUND
- NATIVE_ENFORCEMENT = NOT_EXECUTED; UX_IMPROVEMENT = UNMEASURED
- No claim of historical storage purity, no claim that all commands are admitted, no model-compliance
  claim, no native-enforcement claim, no reduced-approval claim.
- The correction inherits the incumbent canonicalization premise (POSIX realpath + nearest-existing-
  ancestor) and claims NO concurrent-race (TOCTOU) guarantee.
- The command route stays opaque: a command string is not an effect inventory; its protection premise is
  the selected execution mode and was not re-qualified in this pass.
- Predecessor bytes preserved (C1 witness / model / report digests verified at ENTRY).
- AA-05-30 historical unsealed logs remain UNAVAILABLE, not reconstructed.

