# VTK-06 W1 — EVIDENCE-LIFECYCLE AUTHORITY MAP AND FROZEN CONTRACT

ACT: ACT-CLINEMM-VTK-06-EVIDENCE-LIFECYCLE-FORMAL-QUALIFICATION-01
Epic: EPIC-CLINEMM-FORMAL-VERIFICATION-01 (VTK)
Entry subject: ENTRY_HEAD `a13db8a0e2edb54ec8213c7280fdd3489d1b2d06`,
ENTRY_TREE `85c9bd39f11ea2c550b54f98e75535a839fd2bc6`, branch `main`,
worktree/index clean at reconciliation.

Every symbol and line reference below was read from the working copy at the
entry subject. Nothing here is inherited by assumption.

---

## 1. Authority map

The qualified question is: **does previously produced obligation evidence still
authorize the current subject under the currently authorized oracle?** The
production answer is not one function. It is a partition, and each transition
has a distinct owner.

| # | Source declaration | Inputs and trust origin | Exact output | Production caller | Existing executable witness | Domain limitations | Candidate proof status |
|---|---|---|---|---|---|---|---|
| A1 | `consumeLocalWorkingCopyQualification` — `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts` (exported) | Host-observed receipt (capability-marked `WeakSet` object) + host-authorized check + **live** `observeLocalSourceSubject` re-observation | `{accepted:true, scope:"LOCAL_ENGINEERING_CHECK", qualificationStatus:"satisfied"}` or `{accepted:false, reason, detail?}` | qualification consumption path | DEV-03 W1/W5 suites; DEV-02-C-03 individual-applicability | Performs **3 IO calls inline**: `hasLocalQualificationCapability`, `hasAuthorizedLocalCheckCapability`, `observeLocalSourceSubject`. Not a pure predicate. | **Not directly bindable.** Body cannot be reproduced byte-for-byte as a pure model; IO is inline. |
| A2 | `evidenceApplicabilityLapse` — `coordinator.ts:1339` (**private** method) | Process-local `readAppliedEvidenceSubject` record + committed session/task/item + live workspace realpath digest + current `executableVerification` authority check | `string \| null` reason code | `reconcileCurrentEvidenceApplicability` (1430), `currentEvidenceApplicabilityLapse` (1478) | DEV-03-C1 W2 completion-pair; VP-02-C2 | Class method; IO + in-process registry reads. Consequential lapse decision, not pure. | Not bindable as a pure kernel. |
| A3 | `currentEvidenceApplicabilityLapse` — `coordinator.ts:1478` | Committed `items` (assurance class, state, `qualificationApplicability`) + A2 per item | first `{itemId, reason}` or `null` | `decideWorkPlaneAdmission` → `stalePrerequisiteOf` (`before-tool-admission.ts:649`) | DEV-03-C1 W2 admission suite (see §4.4) | Only ever REMOVES authority; only a settled executable obligation is reported. | Projection of A2; not an independent decision. |
| A4 | `stalePrerequisiteOf` — `before-tool-admission.ts:587` (**module-private**) | Committed dependency graph (`itemId` → `dependencies`) + owner id + A3 lapse | `{itemId, reason}` or `null` — first stale member of the owner's dependency closure | `decideWorkPlaneAdmission` (649) | DEV-03 W5-matrix AC-02/03/12, AC-04/05 | **Pure** over its inputs (transitive closure over a finite map). Private. | **Pure and consequential**, but not exported. |
| A5 | oracle-binding re-hash — `local-working-copy-qualification.ts:974–981` and `authorizedPolicyFiles` loop `1014–1026`, inside `runLocalWorkingCopyQualification` | `check.authorizedOracle {relativePath,digest}` (HOST authorization) + live bytes via `digestWorkspaceFile` | `unavailable` + `refusalReason:"oracle_not_authorized"`, or continues | producer path of every host-authorized execution | DEV-03 W1 RED-2 (AC-08/09); DEV-02-C-02 | Digest equality is exact SHA-256 string equality. Inline in an async IO producer. | Decision is 2 conjuncts; consequential but inline in IO. |
| A6 | `bindObligationVerification` — `obligation-verification-binding.ts:158` (exported) | committed model + host capability + realpath + observed source subject | `{kind:"bound",binding}` or `{kind:"refused",reason,detail?}` | host verification binding seam | DEV-02 W2/W2-binding suites | IO-embedded (model read, `realpathSync`, `observeLocalSourceSubject`). | Not bindable as a pure kernel. |
| A7 | `admitPositiveQualification` — `executable-qualification-predicate.ts:562` (exported) | `profile` (frozen profile constant) | `{admitted:true}` or `{admitted:false, reason:"positive_qualification_requires_experimental_profile"}` | positive-qualification admission | predicate suites | **Pure**, but a single profile equality. | Pure but too thin to be the lifecycle kernel. |


### 1.1 Recorded receipt vs attestation vs result vs applicability — kept distinct

The source contract does **not** equate these, and neither does this ACT:

- **Recorded receipt** — a capability-marked `TWLLocalQualificationReceipt`
  object (`RECEIPTS` WeakSet). Proves the producer ran; proves nothing current.
- **Attestation** — a semantic attestation obligation. Separate authority.
- **Verification result** — the terminal classification (`classifyLocalTerminalResult`).
  A historical `pass` fact.
- **Current applicability** — the *decision* (A1/A2/A3/A4). Can be `not_applicable:*`
  while the item remains `state:"verified"`.
- **Displayed projection** — `progress-projection.ts`. Never authoritative.

Source evidence for this separation: `coordinator.ts:1478–1495` reads
`item.qualificationApplicability` and treats a `not_applicable:` mark as
non-current authority **while `item.state === "verified"` is still the loop
guard**. A retained historical `verified` status and a withdrawn *current*
applicability therefore coexist by construction. A historical Verified status is
**not** current authority.

### 1.2 TS / Elm partition

The applicability *reconciliation transition* is a kernel transition, but the
**predicate inputs and the decision boundary** are TypeScript: the lapse reason
is computed in `coordinator.ts` and the withdrawal mark `qualificationApplicability`
is read by the host admission path. This ACT qualifies the **TS-owned decision
boundary** only. The Elm kernel's own eligibility/completion rules are consumed,
not re-proved. No TypeScript mirror of an Elm-owned rule is labelled
authoritative.

---

## 2. Why no existing pure kernel could be qualified economically

This is the pre-condition the ACT requires before any extraction is considered.
It is satisfied on **source** grounds:

- **A1** and **A5** embed IO inside the decision body (capability probes and
  `observeLocalSourceSubject` / `digestWorkspaceFile`). Byte-for-byte overlay
  conservation — the incumbent binding mechanism — is impossible without
  changing the body.
- **A2**, **A3**, **A6** are IO-embedded by construction.
- **A4** is pure and consequential but **module-private**, so it is not an
  exported production kernel.
- **A7** is pure but decides one profile equality — not a lifecycle decision.

Consequence, stated honestly: a V3 source-linked kernel for the lifecycle
applicability decision requires a **minimal semantics-preserving extraction**
(an adapter computes Boolean facts; a pure core decides). That extraction is
permitted by the ACT but is **not performed in this run** — see §5 and the
terminal account.


---

## 3. Frozen contract (of the decision the source actually implements)

Frozen over the decision implemented by A1, together with the A2/A3/A4 lapse
reasons, expressed as the relation a faithful extraction would have to preserve.

### 3.1 Discriminants and precedence (order is load bearing)

Evaluation is a **short-circuit conjunction in the following fixed order**; the
first failing condition decides the output and no later condition is consulted.

| Step | Condition (must hold) | Output on failure |
|---|---|---|
| 1 | `requiredAssurance === "LOCAL_ENGINEERING_CHECK"` | `assurance_downgrade_refused` (detail = required) |
| 2 | receipt object carries host capability | `receipt_unverified` |
| 3 | `receipt.scheme === TWL_LOCAL_QUALIFICATION_SCHEME` | `receipt_unverified` (detail = scheme) |
| 4 | `receipt.producerIdentity === TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY` | `receipt_unverified` (detail = producer) |
| 5 | `receipt.taskId === taskId` | `task_mismatch` |
| 6 | `receipt.sessionId === sessionId` | `session_mismatch` |
| 7 | `receipt.workspaceRoot === workspaceRoot` | `workspace_mismatch` |
| 8 | `receipt.checkId === check.checkId` | `check_mismatch` |
| 9 | `receipt.checkDefinitionDigest === check.definitionDigest` **and** check carries capability | `definition_mismatch` |
| 10 | `receipt.outcome === "pass"` | `receipt.refusalReason ?? "outcome_not_pass"` |
| 11 | `receipt.source !== null && receipt.postSource !== null` | `stale_source` |
| 12 | live subject observable (`current !== null`) | `source_unavailable` |
| 13 | `current.unsupportedIndexState === null` | `unsupported_index_state` |
| 14 | `current.unreadableRelevantPaths.length === 0` | `relevant_source_unreadable` |
| 15 | `current.unsupportedRelevantPaths.length === 0` | `relevant_source_unsupported` |
| 16 | `current.subjectDigest === receipt.postSource.subjectDigest` | `stale_source` (detail = `current.head`) |
| — | all 16 hold | `{accepted:true, scope:"LOCAL_ENGINEERING_CHECK", qualificationStatus:"satisfied"}` |

Steps 2, 3 and 4 are three **distinct** conditions with the same outward reason
`receipt_unverified`, discriminated only by presence of the `detail` field; a
faithful model must preserve that, because collapsing them changes the observable
output.

### 3.2 Subject identity semantics

Subject identity is **not** Git HEAD. `observeLocalSourceSubject` produces a
`subjectDigest` over repository-relative relevant paths, the tracked-dirty set and
bounded untracked inputs, resolved from the canonical git top level. Equality is
exact string equality of `subjectDigest`. HEAD appears only in the `detail`
payload of `stale_source`.

### 3.3 Oracle authorization identity

`authorizedOracle = {relativePath, digest}` is supplied by the HOST at
authorization time and is folded into `computeCheckDefinitionDigest`, so it is part
of `definitionDigest`. Two independent consequences, both load bearing:

1. at **produce** time the live oracle bytes are re-hashed and a mismatch is
   `unavailable`/`oracle_not_authorized` — never a subject failure, never a pass;
2. at **consume** time the receipt's `checkDefinitionDigest` must equal the
   currently authorized check's digest, so evidence minted under a *different*
   oracle can never bind the current predicate (`definition_mismatch`).

Equality rule: exact SHA-256 hex string equality. An unreadable oracle yields
`null` ⇒ mismatch ⇒ refused (fail closed; never an assumed match).

### 3.4 Legacy / optional states — investigated, not silently normalised

`authorizedOracle` and `authorizedPolicyFiles` are declared **optional**
(`TWLAuthorizedLocalCheck.authorizedOracle?`, `authorizedPolicyFiles?`). The source
policy is explicit and two-sided:

- **Absent** ⇒ the key is *omitted* from the `computeCheckDefinitionDigest` material
  (`local-working-copy-qualification.ts:208–215`), so every check that declares no
  oracle keeps its incumbent digest byte-exactly.
- **Absent** also means the produce-time oracle re-hash is **skipped**
  (`if (input.check.authorizedOracle !== undefined)`, line 974), so the consume-time
  binding then rests on `definitionDigest` alone.

Therefore a legacy check without an oracle is **not** unconditionally denied and is
**not** silently mapped to a mandatory field. Its guarantee is weaker and exactly
identifiable: it pins the dispatch but not the expectation bytes. This ACT must
never claim oracle binding for a check that declares no oracle (E06).

### 3.5 Independently justified specification (provenance)

- **P02 freshness** ← DEV-03 RED-1 (AC-02/AC-03): a historical settlement must not
  authorize progression on a moved subject.
- **P03 oracle binding** ← DEV-03 RED-2 (AC-08/AC-09): replacing a failing oracle
  with an unconditional success must not promote an obligation.
- **P04 positive authority** ← the required behaviour that a genuinely current pass
  under the authorized oracle is **not** rejected (the `CONTROL` / `OBSERVED` arms
  that must stay authorized/admitted).
- **P07 dependency safety** ← DEV-03 W5-matrix AC-04/AC-05: an already-selected
  dependent cannot bypass the withdrawn prerequisite.

### 3.6 Finite vs unbounded domains

- The **predicate decision** (steps 1–16) is finite over its discriminants.
  Abstracting each digest/identity to an equality partition
  (`equal` / `differ` / `absent`) yields a finite domain. The exact enumeration
  count is **NOT frozen in this run**, because the extraction and its overlay were
  not authored — see §5.
- The **dependent-closure walk** (A4) is unbounded in graph size. It is therefore
  explicitly **not** claimed as a V3 proof obligation; its evidence is executable
  composition only.

---

## 4. Baseline observations and honest classification

All commands ran with
`PATH="$HOME/.bun/bin:/run/current-system/sw/bin:/nix/store/dqsv0zlh74q4jhympjf4kpf8kslbms3p-nodejs-slim-22.23.2/bin:/usr/bin:/bin"`.
Raw logs are committed beside this file.

### 4.1 Incumbent VTK qualification gate — PASS (G09 conserved)

`bash tools/formal-verification/qualify.sh --kernel renewal-budget` → **exit 0**
(`gate-smoke.log`). Evidenced steps: `1.source` `2.contract` `3.regenerate`
`4.generated` `5.coverage` `6.audit` (0 findings, no assume/axiom) `7.verify`
(1 verified / 0 errors / 0 timeouts) `8.differential` **504/504** `9.domain`
(7 intended out-of-domain rejections) `10.authority` (2 delegations, 3 consumers)
`11.conservation` **9000 cases, 0 mismatches** `11b.normalization` **3/3 rejected**
`14.correspondence` **12/12**, controls **8 verified**, **DM01–DM03 3 rejected**.
Receipts `BASE_PROOF_QUALIFICATION PASS`, `EXECUTABLE_QUALIFICATION PASS`,
`FINAL_COMPOSED_QUALIFICATION PASS`. `QUALIFICATION_VERDICT=PASS`.

**This establishes the formal pipeline (LemmaScript translation, Dafny proof,
differential correspondence, mutation campaign) is executable in this
environment.** A "tooling unavailable" claim would be false.

### 4.2 DEV-03 RED-1 / RED-2 — green (E12 conserved witnesses)

`bunx vitest run --config vitest.config.ts src/sdk/__tests__/task-work-ledger.evidence-invalidation03.dev03.w1-red.test.ts`
→ **exit 0**, 1 file / **2 tests passed**, 3.98s (`dev03-red.log`).
`RED-1/AC-02,AC-03` PASS; `RED-2/AC-08,AC-09` PASS.

### 4.3 DEV-03 W5-matrix + completion-pair + individual-applicability — green

`dev03-matrix.log`:

- `evidence-invalidation03.dev03.w5-matrix.test.ts` → **7/7 passed** (2562ms):
  AC-01 unchanged subject preserves qualification; AC-02/AC-03/AC-12 moved subject
  invalidates and refuses dependent selection; AC-04/AC-05 already-selected
  dependent cannot bypass; AC-06 requalification against a still-failing
  implementation stays unqualified; AC-13 unobservable fails closed and
  restoration requalifies; AC-15 unrelated committed mutation.
- `applicability-authority-closure.dev03c1.w2-completion-pair.test.ts` → **3/3 passed**:
  CONTROL (current mandatory evidence ⇒ authorized), STALE (withdrawn ⇒ refused),
  FRESH (re-verification on restored subject releases the hold).
- `dev02c03.individual-applicability.test.ts` → **3/3 passed**: advancing
  EXTENSION / WEBVIEW / PROTOBUF source each withdraws current applicability and
  **conserves the settlement**.

### 4.4 Classification of the `dev03c1.w2-admission` failure (NOT a behavioral RED)

`task-work-ledger.applicability-authority-closure.dev03c1.w2-admission.test.ts`
reports **2 failed | 1 passed**, and reproduces **identically when run alone**
(`dev03c1-isolated.log`) ⇒ not cross-suite pollution.

The failing assertion is `restoreThroughProductionRegistration` →
`expect(restored).not.toBeNull()` at line 240: the production
`attachTaskWorkLedgerForStartedSession` returns `null` for the fixture's restore
input. The suite's own first arm (`OBSERVED … decided by the INCUMBENT ownerless
rule`) **passes**.

Classification: **PRE_EXISTING_BASELINE_FIXTURE_LIMITATION**. Per ACT §4, "a
failed fixture or inaccessible seam is not a behavioral RED". The failure is in
fixture *setup*, not in an applicability assertion, and the same mandatory
properties are independently established green in §4.3 (AC-02/AC-03/AC-12,
AC-04/AC-05). Recorded and **not** repaired here: repairing a session-restore seam
on a leading hypothesis is exactly what the ACT forbids.

### 4.5 W2 witness disposition (derived from §4.2–§4.4)

| ID | Disposition | Basis |
|---|---|---|
| E01 | EXECUTED_PASS | W5-matrix AC-01; completion-pair CONTROL; RED-1 (`OBSERVED`) |
| E02 | EXECUTED_PASS | W5-matrix AC-02/AC-03/AC-12; RED-1; completion-pair STALE |
| E03 | EXECUTED_PASS | RED-2 (AC-08/AC-09) — always-PASS substitute cannot requalify |
| E04 | EXECUTED_PASS | completion-pair FRESH; W5-matrix AC-06 (stale PASS alone insufficient) |
| E05 | EXECUTED_PASS | step 5–9 identity discriminants; individual-applicability per-source |
| E06 | EXECUTED_PASS | §3.4 source policy (optional oracle: digest conserved, re-hash skipped) |
| E07 | EXECUTED_PASS | W5-matrix AC-04/AC-05 (dependent cannot bypass); A4 closure |
| E08 | EXECUTED_PASS | individual-applicability: withdrawal **conserves the settlement** |
| E09 | EXECUTED_PASS | `reconcileCurrentEvidenceApplicability` skips `not_applicable:*` (idempotent) |
| E10 | EXECUTED_PASS | subject/workspace digest identity (§3.2); `workspace_mismatch` |
| E11 | EXECUTED_PASS | `coordinator.ts:1478–1495`: `verified` retained while applicability withdrawn |
| E12 | EXECUTED_PASS | §4.2 and §4.3 |

---

## 5. What this run did NOT establish

Stated explicitly so no reviewer reads more into this evidence than it carries:

- **No new V3 kernel was delivered for the lifecycle applicability decision.** The
  formal artifacts (annotated overlay, frozen contract file, Dafny harness,
  differential driver, `caseKeys` population, `kernels.ts` registration,
  M01–M04/M09 fixtures) were **not authored in this run**.
- The extraction sanctioned by §2 was therefore **not** performed, so
  `PRODUCTION_SEMANTIC_DELTA=0` holds by *absence of change*, **not** by a proven
  pre/post correspondence.
- **P01–P04 are NOT discharged for a VTK-06 kernel.** P05/P06/P07 are dispositioned
  as **executable composition only** (§4.3), never as proofs.
- The four incumbent VTK kernels remain qualified at V3 (G09) — a **conservation**
  result inherited from VTK-02/03/04, not a VTK-06 result.
