# ACT-CLINEMM-VE-BRQ-03-C1 — terminal report

```
ACT_ID=ACT-CLINEMM-VE-BRQ-03-C1
TERMINAL_DISPOSITION=D1_BRQ03_C1_OBSERVATION_BINDING_AND_EVALUATION_OCCURRENCE_SOURCE_QUALIFIED
ENTRY_HEAD/TREE=ae1913c2398a4ace4420b6b1730b1ed20c88bbda / cae62afa972bad72c68744fe80e92317080c773e
SUBJECT_HEAD/TREE=af9edd66a5dafd49970d067b1a66f21918b3bda4 / fb8140a1bfa9a92069707cc7e15c43936dee7b22
FINAL_HEAD/TREE=<evidence-only successor on top of SUBJECT; see git log + SHA256SUMS>
PREDECESSOR_CUSTODY_AND_MANIFEST_VERIFICATION=VERIFIED BEFORE AND AFTER: ACT-CLINEMM-VE-BRQ-01 9/9 OK; ACT-CLINEMM-VE-BRQ-02 18/18 OK; ACT-CLINEMM-VE-BRQ-02-C1 32/32 OK; ACT-CLINEMM-VE-BRQ-03 11/11 OK (shasum -a 256 -c SHA256SUMS, exit 0 each; no parent bytes rewritten)
ACTUAL_SELECTED_PRODUCER_AND_HOST_LAUNCH_SEAM=incumbent runCommittedSubjectQualification + CommandJobManager job correlation (onExecutionStarted jobId) via host-only adapter BroPairedEvidenceAuthority.launchAuthorizedCandidate; no second runner, identity service, wire API or global test hook
P0_A_RED_CAUSE_REPAIR_GREEN=R-A1 forged self-consistent binding admitted by unmodified module (Expected refused, Received admitted) -> refused observation_not_host_bound in G03; R-A2 tampered structured artifact admitted -> refused observation_not_host_bound in G04; R-A3 returned inventory view mutated owned state -> deep-frozen/copied views in G05; canonical complete-binding comparison + manifest/structured-artifact revalidation + owned record returned in resolveCanonicalRecord
P0_B_RED_CAUSE_REPAIR_GREEN=R-B1 pre-authorization candidate admitted by unmodified module -> bare subject capture refused candidate_launch_association_required and unbound binding refused observation_not_host_bound in G06; R-B2 prior-occurrence candidate admitted under same-scope successor -> refused evaluation_occurrence_unbound / evaluation_occurrence_mismatch / authorization_superseded in G08; launchAuthorizedCandidate binds one fresh occurrence per authorization
OWNED_CANONICAL_OBSERVATION_AND_RECORD_CONSERVATION=host-owned frozen canonicalRecords keyed by host-minted anchorId; complete supplied binding compared with stableCanonical equality; owned record (never caller fields) consumed downstream; returned snapshot/establishment/authorization/launch/handoff views are copies or deep-frozen
CURRENT_MANIFEST_AND_STRUCTURED_ARTIFACT_REVALIDATION=resolveCanonicalRecord re-reads manifest size/SHA-256, shape, incumbent verifyRetainedArtifacts and re-reads structured artifact bytes/size/digest/path against the capture anchor at baseline establishment and paired admission; missing/changed/invalid evidence fails closed observation_not_host_bound; G04 confirms restored bytes admit again
ACTUAL_AUTHORIZATION_TO_INVOCATION_JOB_CAPTURE_ASSOCIATION=authorization mints revision+evaluationId before launch; launch records launchEventSequence and actual CommandJobManager jobId; subject capture requires private occurrence context (current revision/evaluation/epoch + invocation/job/launch sequence); admission requires occurrence status captured and authorizationSeq < launchSeq < captureSeq with matching anchor/observation/job/terminal facts
BASELINE_INVENTORY_AND_SAME_EPOCH_SUPERSESSION_CONSERVATION=frozen baseline inventory from the baseline observation itself, accepted anchor ids recorded, monotonic epoch; successor authorization mints fresh revision/evaluationId and supersedes prior; same source+invocation successor has no occurrence until it launches one (G08); replacement clears comparison and supersedes evaluation (P11); candidate outcome never advances baseline
REAL_PAIRED_POSITIVE_WITNESS_AND_EVENT_CORRELATION=probe/brq03c1.paired-witness.json REAL_PRODUCTION_SEAM: seq1 baseline capture (anchor bro-anchor-1-426cc15c35d0030b, job cmd_mxvhal5gujg8qsv9) -> seq2 establish epoch1 -> seq3 authorize rev1 eval bro-eval-1-754f22ce3618646e -> seq4 launch job cmd_mxvhal8lp4li4u5n -> seq5 candidate capture (anchor bro-anchor-2-a7ebd803cc2434da) -> seq6 pair admitted; canonicalBindingConserved=true; absoluteCredit=not_issued; settlement=not_performed
GREEN_MATRIX_G01_G12_AND_NECESSITY_DISCRIMINATORS=RED-GREEN-MATRIX.md: 19 pass/0 fail (261 expect, 13.46s, EXIT=0) covers G01 (line 1272), G02 (421), G03 (1320), G04 (1391), G05 (1460), G06/NEG-ORIGINAL-P10 (1529), G07 (1624), G08 (1680), G09 (P11 1106), G10 (P06/P07/P08/G10 1744), G11 (G02/P01 clean pair), G12 (1272); paired RED (unmodified, 5/5 failed) vs adjacent positive-control GREEN demonstrates each guard exclusively excludes its own defect
ABSOLUTE_ROUTE_AND_NO_CREDIT_CONSERVATION=incumbent CSQ02A 4 suites 29 pass/0 fail (198 expect, 17.29s, EXIT=0); clean absolute receipt still valid, completed failures remain non-pass; handoff absoluteCredit=not_issued, settlement=not_performed; no feature activation
C1_FORMAL_MODEL_SOURCE_IDENTITY_AND_ACTUAL_GATE_RESULT=model sha256 7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8, harness sha256 f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5 (unchanged); actual run: BRQ02_FORMAL_VERIFY=PASS, VERIFIED=127, ERRORS=0, TIMEOUTS=0, AUDIT_FINDINGS=0, NO_BYPASS_STATIC_SCAN=CLEAN, DECLARATION_ROSTER=55, EXECUTED_ROWS=81, HARNESS_EXPECTED_EQUALITY=EXACT, HARNESS_NEGATIVE_CONTROL=DETECTED, DAFNY_VERSION=4.11.0, CONSOLE_EXIT=0
FORMAL_INPUT_CORRESPONDENCE_DELTA_AND_UNPROVED_PREMISES=BRQ03C1-FORMAL-INPUT-CORRESPONDENCE.md: mapping to C1-P01..C1-P06 and inherited P05-P08 by premise class; model does NOT prove real job chronology, runtime immutability, I/O integrity, cryptographic authenticity or production correspondence
EXECUTABLE_GATES_ACTUALLY_RUN=brq03-c1 witness suite EXIT=0 (brq03-c1-witness-tests.log); incumbent CSQ02A EXIT=0 (incumbent-csq02a-tests.log); brq02 formal-verify CONSOLE_EXIT=0 (brq02-formal-verify-receipt.txt/.log/.console.log); hygiene PASS GATE_EXIT=0 (gate-repository-hygiene.txt); extension check-types GATE_EXIT=0 (gate-extension-typecheck.txt); paired witness probe EXIT=0 (probe/brq03c1.paired-witness.json)
EVIDENCE_PATH_AND_SHA256SUMS=.factory/acts/ACT-CLINEMM-VE-BRQ-03-C1/ with SHA256SUMS (terminal.md, RED-GREEN-MATRIX.md, AUTHORITY-OWNERSHIP-MAP.md, BRQ03C1-FORMAL-INPUT-CORRESPONDENCE.md, BRQ04-WORK-ORDER-UPDATE.md, red-discriminators.log/.reference.test.ts.txt, brq03-c1-witness-tests.log, incumbent-csq02a-tests.log, brq02-formal-verify-receipt.txt/.log/.console.log, gate-*.txt, probe/brq03c1.paired-witness.probe.ts/.json/.console.log)
LEDGER_DISPOSITION_AND_OUTSTANDING=Task Work Ledger root settlement via attest_completion with executable child gates repository-hygiene and extension-typecheck; outstanding=0 at closure
PRODUCTION_SEMANTIC_DELTA=BOUNDED_BRQ_EVIDENCE_AUTHORITY_REPAIR
PRODUCTION_FORMAL_CORRESPONDENCE=NOT_ESTABLISHED_BY_THIS_ACT
BRQ_PRODUCTION_DECISION_AND_SETTLEMENT=NOT_AUTHORIZED
LIVE_QUALIFICATION=NOT_EXECUTED
PUSH_RELEASE_VSIX_INSTALL=NOT_AUTHORIZED
BRQ04_READINESS_AND_EXACT_REOPEN_CONDITION=BRQ-04 remains on HOLD; may be separately authorized only after this D1 is accepted, with the repair source qualified and all gates green; no runtime settlement authority yet
```

## 1. Custody and scope

- Branch `main`; entry `ae1913c2398a4ace4420b6b1730b1ed20c88bbda` /
  `cae62afa972bad72c68744fe80e92317080c773e`; clean tracked state; no active Git
  operation; protected stashes and foreign worktrees preserved (untouched).
- Predecessor manifests verified before and after: BRQ-01 9/9, BRQ-02 18/18,
  BRQ-02-C1 32/32, BRQ-03 11/11 (`shasum -a 256 -c SHA256SUMS` exit 0 each). No parent
  bytes rewritten.
- Predecessor BRQ-03 report preserved unchanged; the original D1 is superseded by this
  corrected C1 qualification (independent static review had recommended D2 pending repair).
- Scope: only the BRQ-03 evidence-authority producer/admission boundary and its witness
  suite were changed. No verdict, relative credit, absolute credit or settlement was
  issued. BRQ-04 remains on HOLD.

## 2. Repair summary (bounded)

Source repair commit (`SUBJECT_HEAD`): two files changed —
`apps/vscode/src/sdk/task-work-ledger/baseline-relative-observation.ts` and
`apps/vscode/src/sdk/__tests__/task-work-ledger.baseline-relative-observation01.brq03.test.ts`.
Incumbent `committed-subject-qualification.ts`, the absolute route, the formal model and
its harness were NOT modified.

- P0-A repaired: host-owned canonical records keyed by host-minted anchor id; complete
  binding equality against the owned record; manifest AND structured artifact bytes
  re-read and revalidated against the capture anchor; deep-cloned/deep-frozen owned state
  with copied/frozen returned views; `resolveCanonicalRecord` is used at baseline
  establishment and paired admission.
- P0-B repaired: `captureObservation` refuses a bare subject observation; candidate
  observations originate only from `launchAuthorizedCandidate`, which starts the
  incumbent producer under the CURRENT authorization/evaluation, records the actual
  `CommandJobManager` job id at the launch boundary, and binds capture to the owned
  occurrence (authorization < launch < capture, matching anchor/observation/job/terminal
  facts). Same-epoch successor authorization requires its own fresh launch occurrence.

## 3. Evidence limits (explicit)

- Assurance remains `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION` in the bounded
  pinned Bun family. Report provenance, OS isolation, continuous integrity and durable
  cross-restart integrity remain `NOT_ESTABLISHED`. In-process lifetime and ownership
  only; no universal concurrency safety, no durable atomicity, no settlement-time
  linearization.
- Predecessor Dafny mutation campaign (19/19) not repeated because model and harness are
  byte-identical; actual formal gate run result recorded above.
- Live qualification, push, release, VSIX packaging/install and operator setting changes
  were NOT performed.

