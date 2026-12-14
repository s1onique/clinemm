# DEV-01 / W1–W4 — Production chain and receipt identity

ACT: `ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01` (DEV-01, provisional)
Bound to ENTRY_HEAD `4a349f02b47758d9d37ced143ff666e461571442` / tree `1d4a7a4665e71c6222a430487c95275185285c8c`
Method: read-only source reconnaissance. **No production source was modified.**

All paths are relative to `apps/vscode/src/sdk/task-work-ledger/` unless stated.
Every claim below cites the observed production seam. Nothing here is executed
behaviour — execution is W5's obligation.

## W1/W2/W3 — The chain, boundary by boundary

### B1. Obligation registration

| Facet | Observation |
| --- | --- |
| Production owner | `ledger-tool.ts` (model-facing surface) and `TaskWorkLedgerCoordinator` → Elm kernel |
| Callable interface | Tool operations at `ledger-tool.ts:789 inspect`, `:830 propose_breakdown`, `:845 select`, `:887 checkpoint`, `:895 report_blocker`, `:900 resolve_blocker`, `:905 request_verification`, `:922 attest_completion`, `:1074 withdraw`; host entry `coordinator.ts:590 kernel.apply({ tag: "initialize", … })` |
| Authority | The MODEL may propose; the KERNEL admits. Initial items are classified by the HOST (`wireSpecForHost(spec, completionPolicy)`, `coordinator.ts:600-602`) against the effective policy, so a model proposal cannot supply trusted inputs |
| Identity inputs | `sessionId`, `taskId`, `objective`, `completionCondition`, `roundLimit`, `itemId`, `verificationCondition`, `assuranceRequirement`, `dependencies` |
| Existing tests | `task-work-ledger.*` suites in `apps/vscode/src/sdk/__tests__/` (admission/quantum and the CHRJ-01 settlement-conservation suites) |

### B2. Qualification requirement

| Facet | Observation |
| --- | --- |
| Production owner | `activation-policy.ts` (host policy), committed into the model at admission |
| Callable interface | `resolveQualificationCapability` (capability availability; **never creates a requirement**), `resolveTaskQualificationRequirement` (per-task requirement, provenance `operator_requirement \| host_task_authorization \| legacy_default`), `isTaskQualificationAdmissionIncompatible` — documented at `activation-policy.ts:154-185` and `:587-618` |
| Authority | HOST-owned. Committed as a trusted input at `coordinator.ts:608-612` (`qualificationRequirement: options.qualificationRequirement ?? TWL_QUALIFICATION_NONE`) and explicitly "never supplied by a model proposal" |
| Identity inputs | `TWL_QUALIFICATION_NONE` / `TWL_QUALIFICATION_EXECUTABLE_REQUIRED`; statuses `not_required` / `unproven` / `satisfied` (`contracts.ts:49-73`) |
| Conservation invariant | `contracts.ts:623-702` — a legacy snapshot cannot carry a non-`none` requirement, so ordinary/semantic obligations are structurally unable to acquire an executable requirement |
| Existing tests | `…qualification-authority-separation01.qas01.test.ts`, `…operator-activation01.eqi02c1.test.ts`, `…admission-authority01.csq01.w0.test.ts` |

### B3. Verification dispatch

`coordinator.ts:1356-1409 verifyItem(itemId)` is the single dispatch point:

1. read the committed item (unknown item → `unknown_item:<id>` refusal);
2. `contractForItem(current)` derives the contract from the committed condition;
3. `attempt = current.receipts.length + 1`;
4. `requestVerification(itemId)` commits the request identity; a missing
   `pendingRequestRevision` refuses with `verification_request_identity_missing:<id>`;
5. `verifyItemContract(itemId, contract, this.verificationDeps, attempt)`;
6. the verdict **and cause** are retained as `lastObservation` (feedback only,
   explicitly not authority);
7. `consumeVerification(itemId, receiptId, "host_observation", verdict, bound.conditionId, bound.pendingRequestRevision)`.

Contract derivation: `host-verification.ts:651 classifyVerificationCondition` →
`:736 contractForItem` → `:759 parseMachineCheckableCondition`. The grammar is
atomic (`exists:` / `structure:`), and a compound-shaped condition classifies as
`malformed_machine_condition` (`:645-649`, `:657-660`).

### B4. Execution — three distinct executors

| Executor | Seam | Authority boundary |
| --- | --- | --- |
| **Host artifact observation** | `host-verification.ts:809 verifyItemContract`, cases `artifact_exists` / `artifact_structure` / `evidence_refs_resolve`, via `deps.exists` / `deps.readText` / `deps.resolveEvidenceRef` | Containment first: `:182 effectiveObservationRoots`, `:211 resolveRealPath`, `:245 pathWithinRoots`, `:348 resolveArtifactPath`, `:514 classifyArtifactAdmissibility`; outside-root refusals name the boundary (`:900 observationRefusal`) |
| **Executable predicate** | `executable-qualification-producer.ts:430 produceExecutableQualificationEvidence` → `admitPositiveQualification` → `resolveExecutableQualificationEvaluationRoot` → `stageExecutableQualificationSnapshot` → `buildExecutablePredicateInvocation` → `input.manager.start({ command: { command, args }, cwd, waitBudgetMs, executionDeadlineMs })` | Reuses the incumbent `CommandJobManager` (the `run_commands` producer) with a STRUCTURED argv, no shell parsing (`:535-550`); the argv is FROZEN from `executable-qualification-predicate.ts`, never model-supplied (`:25-27`) |
| **Committed-subject producer** | `committed-subject-qualification.ts` (CSQ-02A) — resolves an exact Git commit+tree subject, materializes it, recomputes every blob object id, executes one host-defined check via `CommandJobManager`, re-verifies after execution, writes a host-produced evidence manifest | Declares `AUTHORITATIVE_QUALIFICATION_CREDIT_ISSUED=NO` — it produces evidence, never credit |

Dispatch caller for the executable predicate: `session-host.ts:2691-2710`
(`admitAuthorizedExecutablePredicate` → `produceExecutableQualificationEvidence` →
`consumeExecutableQualificationEvidence`), reached from the completion gate.

**Critical reachability fact.** A positive executable result is admitted ONLY in
the dedicated experimental profile: `executable-qualification-predicate.ts:562-569`
returns `{ admitted: false, reason: "positive_qualification_requires_experimental_profile" }`
for any other profile, and the producer refuses **before** staging or executing
(`executable-qualification-producer.ts:448-451`). The authorization record is
in-process only: `session-host.ts:524 qualificationDemonstrations` is a Map, set at
`:4040-4042` only when the policy profile is the experimental one, never persisted
(`:518` — "a RESTORED ledger has no demonstration authorization"), and released
with the session binding (`:3204-3206`). `session-host.ts:2678-2686` additionally
requires `demonstration !== undefined`, the experimental profile identity and an
exact `workspaceRoot` match.

### B5. Receipt production

| Producer | Receipt identity | Evidence |
| --- | --- | --- |
| Host artifact observation | `receiptId = host:${itemId}:${contract.kind}:${contractDigest(contract)}:${attempt}` plus `verdict` and `cause` (`host-verification.ts:815-820`) | `contractDigest` over the contract (`:589`); `attempt` from the committed receipt count |
| Executable predicate | `TWLExecutableQualificationEvidence` carrying `taskId`, `sessionId`, `predicateId`, `predicateDefinitionDigest`, `subjectIdentity{subjectDigest,oracleDigest,harnessDigest}`, `harnessDigest`, `invocationId` (the manager's own `jobId`, `producer.ts:550`), `outcome`, `producerIdentity = "clinemm.task-work-ledger.command-job-manager.v1"` (`producer.ts:66`) | Producer authenticity is an **in-process capability**: module-private `WeakSet` (`:87`, minted only at `:140-171`) plus a frozen private invocation record in a `WeakMap` (`:116-130`). The observation and its nested `subjectIdentity` are `Object.freeze`d at mint time (`:161-162`) |
| Committed subject (CSQ-02A) | Host-produced evidence manifest (byte sizes + SHA-256) written to a host-owned destination, with a bounded validation contract for a future consumer | `committed-subject-qualification.ts` header, steps 7-8; explicitly issues no credit |

The comment at `producer.ts:71-86` is the load-bearing statement on producer
authority: *"The producer identity is a STRING, and a string is not authority: any
receipt-shaped object can carry `clinemm.task-work-ledger.command-job-manager.v1`
and claim to have observed a real execution."*

### B6. Receipt validation

`executable-qualification-consumer.ts:109-284 consumeExecutableQualificationEvidence`
runs an ORDERED admissibility sequence, with a closed refusal vocabulary
(`:63-77`: `task_mismatch`, `session_mismatch`, `predicate_mismatch`,
`definition_mismatch`, `producer_mismatch`, `producer_unverified`,
`invocation_missing`, `subject_mismatch`, `subject_unreadable`,
`oracle_not_authorized`, `harness_not_authorized`, `outcome_not_pass`,
`not_required`, `kernel_refused`):

1. the requirement must be in force (`not_required`, `:114-117`);
2. the producer's own frozen RECORD is the authoritative metadata — the
   caller-visible object fields are only read to name the most specific refusal
   (`:119-134`);
3. task/session identity (`:136-142`); predicate identity (`:144-150`); immutable
   definition digest (`:152-159`); producer identity string (`:161-165`);
   invocation presence (`:167-171`);
4. authorized expectations (`:191-196`);
5. freshness/applicability: the host RECOMPUTES the subject identity from live
   bytes and requires `currentSubject.subjectDigest === observed.subjectIdentity.subjectDigest`
   (`:205-217`), plus live oracle (`:226-228`) and live harness (`:229-235`) digests;
6. producer **authenticity** last (`:257-259`), so a refusal names the most
   specific reason;
7. outcome must be `"pass"` (`:263-265`); then the kernel transition.

The module states its own invariant (`:19-21`): *"Every check below can only
REMOVE authority. There is no path through this module by which a missing, stale,
foreign, substituted or fabricated observation grants credit."* And `:25-28`:
nothing here is exposed through the model-facing ledger tool.

### B7. Work-item settlement

| Transition | Seam | Authority |
| --- | --- | --- |
| Executable qualification credit | `coordinator.ts:1204-1217 recordQualificationEvidence` → `kernel.apply({ tag: "record_qualification_evidence", evidence })` | HOST→KERNEL only. The doc comment (`:1196-1199`) states it is "deliberately NOT reachable through the model-facing tool surface: `ledger-tool.ts` exposes no operation that maps to it" |
| Revocation | `coordinator.ts:1232-1237 invalidateQualificationEvidence(reason)` → `kernel.apply({ tag: "invalidate_qualification_evidence" })` | HOST→KERNEL only (`:1224-1227`); "The HISTORICAL evidence record is conserved by the kernel; only the CURRENT authority is cleared" |
| Machine-condition settlement | `coordinator.ts:1239-1248 consumeVerification(itemId, receiptId, source, verdict, conditionId, requestRevision)` → `kernel.apply({ tag: "consume_verification", … })` | HOST→KERNEL. All six identity fields are kernel-supplied from the committed model, never from the model turn |
| Round accounting | `coordinator.ts:1257-1259 recordRound(itemId, roundId)` | "A duplicated or replayed identity is not charged twice" (`:1251-1256`) — relevant to AC-09 |

### B8. Agent continuation

`session-host.ts:2496 taskWorkLedgerCompletionGate` is the continuation seam. It
calls `runAuthorizedLocalQualificationIfRequired(sessionId)` (`:2522`, defined at
`:2753`) *before* the kernel's completion decision, so a qualification refusal
leaves the kernel decision exactly as it found it. Inside the gate
(`:2711-2725`): a fresh ACCEPTED authority deletes
`qualificationRevocationFailures`, and any execution/consumption failure is caught
and logged so "the qualification simply stays unproven, and the dead-end decision
decides truthfully" — the runtime is never broken by a failing qualification.

## W4 — Receipt identity and validity properties

| Property | Mechanism actually present | Classification |
| --- | --- | --- |
| **Obligation binding** | `consume_verification` carries `itemId` + `conditionId` + `requestRevision`, all taken from the committed model (`coordinator.ts:1401-1408`), not from the caller | PRESENT |
| **Subject binding** | Executable path: `computeSubjectIdentity(evaluationRoot)` over the predicate's CLOSED input set (subject + oracle + harness), recomputed by the host at consumption. CSQ-02A: an exact Git commit+tree subject, materialized and re-verified blob by blob | PRESENT for a closed input set / exact committed tree. **No incumbent binding to the live working tree** |
| **Predicate binding** | `predicateId` + immutable `TWL_EXECUTABLE_PREDICATE_DEFINITION_DIGEST`; `contractDigest(contract)` in the host receipt id | PRESENT |
| **Execution identity** | `invocationId` = the incumbent manager's own `jobId`; authenticity via the module-private `WeakSet` capability, deliberately NOT serialized (`producer.ts:82-86`) | PRESENT in-process; a restored/deserialized receipt carries NO execution identity |
| **Producer authority** | Capability object + frozen producer record; an identity STRING is explicitly not authority | PRESENT |
| **Freshness** | Host recomputation of subject/oracle/harness digests at consumption (`consumer.ts:205-235`); stale authority revoked via `invalidateQualificationEvidence` (`session-host.ts:2651 revokeStaleQualificationAuthority`) | PRESENT |
| **Consumption / replay** | `pendingRequestRevision` binds the receipt to one request; `attempt` in the receipt id; `recordRound` refuses a duplicated round identity | PRESENT for identity binding; duplicate-settlement behaviour itself must be witnessed (AC-09) |
| **Recovery** | Lost/inapplicable evidence yields `unavailable` or `unproven`; revocation conserves the historical record; `session-host.ts:518` — a restored ledger has no demonstration authorization | PRESENT |

### W4.2 — How a dirty worktree affects qualification (explicit requirement)

Three input classes were checked against the actual identity computation:

| Input class | Effect on the incumbent executable subject identity |
| --- | --- |
| **Staged** (index) | No effect. `computeSubjectIdentity(evaluationRoot)` digests FILES on disk (`digestFileBytes`, `executable-qualification-predicate.ts:413`, `:428`); the git index is never consulted |
| **Unstaged** (working tree, inside the closed set) | **Load-bearing change.** An edit to the subject/oracle/harness bytes changes `subjectDigest`/`oracleDigest`/`harnessDigest`, so previously accepted evidence fails the host's live recomputation (`consumer.ts:205-235`) |
| **Unstaged** (working tree, outside the closed set) | **No effect.** The subject is the predicate's closed input set, not the repository |
| **Untracked** | No effect unless the file is inside the closed set |
| **Generated** | No effect unless generated INTO the closed set. CSQ-02A deliberately qualifies an EXACT commit+tree rather than the live tree, so generated/dirty content cannot enter it |

**Consequence for DEV-02.** A Git HEAD alone is neither necessary nor sufficient
here: the executable subject is a closed input-set digest (HEAD-irrelevant) and the
CSQ subject is an exact commit+tree (HEAD-relative but materialized and re-verified).
There is **no incumbent receipt that binds "the current working tree as it stands
now"**, so a DEV-02 obligation cannot today obtain a worktree-bound subject
identity from existing machinery. That is a real, bounded seam — see W6.

## W1–W4 conclusion

The chain `obligation registration → qualification requirement → verification
dispatch → execution → receipt production → receipt validation → work-item
settlement → agent continuation` **exists in production at every boundary**, with a
single owner and a callable interface at each. It was traced without modification.

Two bounded observations carry into W5:

1. **Reachability.** The positive executable qualification path is reachable in
   ordinary dogfood ONLY as a refusal: `admitPositiveQualification` admits a
   positive result solely under `TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE`,
   and the demonstration authorization is an in-process, session-scoped,
   workspace-exact Map entry that a restored ledger does not carry. Whether this is
   a defect or a deliberate containment decision is a W6 classification question,
   not a W1–W4 claim.
2. **Subject identity for a dirty worktree.** No incumbent receipt binds the live
   working tree. Existing machinery binds either a closed input set or an exact
   committed tree.

No capability is claimed as qualified in this document. W5 must witness behaviour.
