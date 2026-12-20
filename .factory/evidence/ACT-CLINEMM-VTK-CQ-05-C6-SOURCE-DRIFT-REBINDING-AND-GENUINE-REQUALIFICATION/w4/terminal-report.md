# ACT-CLINEMM-VTK-CQ-05-C6 - TERMINAL REPORT

ACT_ID=ACT-CLINEMM-VTK-CQ-05-C6-SOURCE-DRIFT-REBINDING-AND-GENUINE-REQUALIFICATION
TERMINAL_DISPOSITION=D1 CQ05_C6_SOURCE_DRIFT_REBINDING_AND_CANONICAL_QUALIFICATION_CLOSED
ENTRY_HEAD/TREE=45745349209eabe0fb92cbe6e9af39aca0406904 / f6870c8a1f41272ff384af9833b193ec29caf797
EXECUTION_SUBJECT_HEAD/TREE=430d17a9f309f5c182c79d3e216421954d0045d6 / 66e1bc1deeb627735255aa14deecccba0d896c64
PUBLICATION_COMMIT/TREE=ec9904a997cabb3efa5eb654b6d0f545ba4b1e33 / f5d0480d3fb5b10ef1a117d5b64cb4d6dd9cb5c9
FINAL_HEAD/TREE=see the evidence commit carrying this report (not predicted)

PREDECESSOR_AND_PROTECTED_CUSTODY=Canonical root /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm, origin s1onique/clinemm, branch main, clean tracked/staged at entry, no active Git operation. Protected stashes stash@{0}=daf01-wip, stash@{1}=WIP on main b2bf0c6c1 preserved. C5 final 1bca2e5d is not an ancestor of HEAD (rebased); content-equivalence accepted per admission. Historical C1 receipt SHA-256 1ef6fbc1df512fe6b271ec98ecdcd7dd2dc0ac5c127a0764258cab03f2efb23d and the historical VTK10 V3 evidence bytes are conserved unchanged; the accepted index successor supersedes the historical vtk10 entry without clobbering the other entries.

ACTUAL_BRQ_SOURCE_DRIFT_CLASSIFICATION=WHOLE_FILE_DRIFT_OUTSIDE_MEASURED_CLOSURE_STABLE_DECLARATIONS. Committed Transition.elm=80a210b754aba037640f3fe07e2cf821847d9c1a4cf04ac85be5c0b600194bdf (frozen pin bf7685a6...), Domain.elm=61d7bfb2e105464b9acc141beb2f34abe10f700c5dc4c41e752157c174817815 (pin d567d748...), Codec.elm=208ba6b935dbbb03de8983b4832a50574373c2a3ed471bdbc202df2d9e343b69 (L2 pin c2da29db...).

MEASURED_DECLARATION_CLOSURE_AND_PROJECTION_DELTA=All 11 frozen declaration spans byte-IDENTICAL (isOpen, eligibilityRefusal, isEligible, findItem, hasTerminalDisposition, applicabilityApplies, unresolvedDependencies, dependenciesSatisfied, type WorkState, type EvidenceApplicability, type EligibilityRefusal): unchanged=11 changed=0. Measured closure unchanged [applicabilityApplies, eligibilityRefusal, findItem, hasTerminalDisposition, isEligible, isOpen, unresolvedDependencies]; siblings [dependenciesSatisfied]; observed fields unchanged [blockers, dependencies, itemId, items, qualificationApplicability, state, suspended]; reference edges unchanged.

AUTOMATIC_CANDIDATE_BINDING_AND_GENERATED_MODEL_PROVENANCE=Adapter mode CANDIDATE_REBIND (legacy --check pin path preserved: still refuses SOURCE_PIN_MISMATCH). Candidate derived from the immutable execution commit via git cat-file blob, deterministic regeneration byte-equal (two generations), generated model 7286 bytes sha256 2109081877b5bda5407d1f8a175044447bfd95e973507cde80ba84375ed1d0fa written to disposable space only; committed model body byte-identical (header identity comment differs); no pin edited. Provenance bound into the receipt (evidence.adapter.candidateSourceBinding).

FROZEN_SPEC_THEOREM_AND_EXPECTATION_CUSTODY=Independent spec.dfy, census.dfy, census.expected.tsv, theorem contract T1-T10 and the proof-consumer closure are byte-UNCHANGED; the candidate model is verified against the verbatim spec/census copied beside it. Only ACT-owned witness/route files changed (adapter, l2-witness, L2Witness.elm criterion field, campaign, adverse fixture repin, selective-requalify hold release/roots/diagnosis).

REBIND_REFUSAL_AND_CONSERVATION_CONTROLS=C6-C1 (frozen mismatch refuses; candidate rebind accepts supported drift; nothing accepted edited; committed model never overwritten; unobservable subject refused), C6-C2 (unsupported form / closure drift / projection drift refused), C6-C3 (representation change still fails the unchanged spec) - 3/3 pass. C5 snapshot-identity control unchanged and reused (evidence commit reuse vs relevant-input-change refusal). Plan-only/blocked zero invocations and no-publication-on-refusal remain covered by selective-requalify.test.ts.

EXECUTION_HOLD_DISPOSITION=RELEASED. CANONICAL_SELECTIVE_EXECUTION_HOLD set to null after genuine source-bindability and C5 disposable containment were established; every other admission gate unchanged.

GENUINE_COMMAND/EXIT/INVOCATIONS=bun tools/formal-verification/status/selective-requalify.ts --execute --select vtk10.elm-obligation-eligibility --receipt-dir ' + E + '/w2 ; exit 0; 1 invocation (CANDIDATE_PREPARED). Repeat selection exit 0 REUSE_CURRENT with 0 invocations.

EFFECTIVE_TOOLCHAIN_AND_ENVIRONMENT=elm 0.19.2 (tracked vendor binary); dafny 4.11.0; solver z3 (pinned wrapper); node v26.0.0 (NODE_BIN=/opt/homebrew/bin/node); bun 1.4.4. External dependency commitment verified; disposable ELM_HOME + disposable node_modules contexts.

BUILD_1/2_EXIT/SIZE/SHA256/BYTE_AND_METADATA_EQUALITY=exit 0/0; size 250996/250996; sha256 81f2c84020499f802fa83e8f7765a8f25867b0188bdbfa87d1bee344fb1f21eb (both); byteEqual=true; metadataEqual=true; buildInputDigest equal.

ADAPTER/THEOREMS/L1/L2/L3/ADVERSE/SOURCE_BINDING_RESULTS=adapter exit 0 byteIdentical (deterministic candidate); dafny verify groups model.dfy 3 / spec.dfy 53 / census.dfy 5 with 0 errors, T1-T10 verified 10/10 (61 verified declarations); L1 70/70 pass; L2 70/70 pass (unchanged expectation corpus); L3 5/5 pass on the exact built bytes in disposable context; adverse 12/12 semantic kills, 0 survived / 0 invalid / 0 not executed; source-binding 5/5 rejected.

EXACT_ARTIFACT_LOADER_CORRESPONDENCE=Production integrity-gated loader admitted the exact built bytes (sha256 81f2c840...) in the disposable consumer context and refused a tampered disposable copy; canonical vendor/dependency trees byte-unchanged before/after.

E01_E12_EXPECTED/EXECUTED/PASS/FAIL/NOT_EXECUTED=12/12/12/0/0 (E01/E07 genuine W2 receipt; E02/E03 relevance + complete baseline by committed input closure; E04 typed refusal by C6-C1/C2 and refusals; E06 independent v2 + generated candidate binding; E08 valid unrelated reuse (C5 control + evidence-only publication commit reuse); E09 plan-only/blocked zero invocations; E10 genuine CURRENT + REUSE_CURRENT; E11 no runtime claim; E12 prior kernels/legacy/CI conservation).

SUCCESSOR_RECEIPT_SHA256/INPUT_FINGERPRINT/ACCEPTANCE_ID=receipt sha256 e52baf38a9272d37a18c97e9de91b0bf138ae0c595d2548f341cd58f60505826; inputFingerprint a1090366577cd567de7e6e79af37ea566a9104826f24a8577e4076277b28bbbb; ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-17d47d868d6e (supersedes ACC-CQ03-VTK10-ELM-OBLIGATION-ELIGIBILITY-32618eefc79b).

COMMITTED_CURRENT_SCOPE_AND_TRANSITION=exact canonical scope VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION is CURRENT at the committed revision ec9904a9 (reasons []); transition UNKNOWN -> CURRENT.

GENUINE_REPEAT_INVOCATIONS_AND_BYTE_CONSERVATION=REUSE_CURRENT, 0 invocations, 0 changes; receipt+index aggregate sha256 8cdad05d9603e185cc9adaafd49f19567cb66508b0f35498352d62e4254c5ab2 before == after.

FULL_INVENTORY_CURRENT/STALE/UNKNOWN/NOT_QUALIFIED=21 subjects: CURRENT 1, STALE 6, UNKNOWN 13, NOT_QUALIFIED 1 (evaluated at committed final subject).

LOCAL_INSTALLED_EXECUTING_ARTIFACT_IDENTITY=NOT_OBSERVED. Canonical derivation does not establish local/installed/executing artifact identity; no such claim is made.

PRODUCTION/DEFAULT_GATE/CI_POLICY/HISTORICAL_EVIDENCE_DELTA=0/0/0/0 (no production source, default gate, CI enrollment or historical evidence byte changed; no BRQ revert, no runtime change, no push/VSIX/install).

GATES_AND_HOST_RECEIPTS=repository-hygiene PASS (HYGIENE_EXIT=0; 22601 tracked paths, 0 ephemeral root fixtures) and extension-typecheck PASS (TYPECHECK_EXIT=0; protos + tsc --noEmit + compat + webview) on the committed subject ec9904a9; logs w4/gate-repository-hygiene.log and w4/gate-extension-typecheck.log. Incumbent CQ suites: 87 pass, 3 pre-existing failures (C03, C05, IT3) unchanged, no ACT-owned regression; new C6 controls 3/3 pass.

EVIDENCE_ROOT=' + E + '

WORK_LEDGER_OUTSTANDING=root settled by evidence-backed attestation; children repository-hygiene and extension-typecheck by host verification of the gate receipts.

CQ06_ADMISSION=GO for separately authorized unattended operation (not enabled by this ACT).

EXACT_REOPEN_CONDITION=Any change to the committed Elm source that adds an unsupported form, changes the measured closure, or observes a non-projected field; any projection/domain/theorem contract change; any candidate-rebinding refusal or failed proof/semantic correspondence; or a manual pin refresh requirement reintroduced on the supported route.
