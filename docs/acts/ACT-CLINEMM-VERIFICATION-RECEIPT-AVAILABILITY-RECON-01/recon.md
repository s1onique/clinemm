# ACT-CLINEMM-VERIFICATION-RECEIPT-AVAILABILITY-RECON-01 — Reconnaissance report

**Alias:** EQI-01 · **Epic:** EPIC-CLINEMM-EXECUTABLE-QUALIFICATION-INTEGRITY
**Mode:** RECON_AND_CAUSAL_REPRODUCTION · **Priority:** P0 · **Authorization:** C1: GO_RECON

> Reconnaissance report, not an implementation. No production semantic change,
> no public API change, no wire-protocol change, no completion-policy change and
> no scheduler change is proposed or made here.

---

## 1. The two questions, answered separately

The ACT asked two questions and warned that they must not be assumed to share a
root cause. They do not.

| Question | Answer |
|---|---|
| Q2 — Why were CORRECTION01's nine verification receipts unavailable? | Because CORRECTION01 declared every work-package obligation with the literal prose token `semantic` as its `verificationCondition`. The incumbent classifier maps a condition that does not open with `exists:`/`structure:` to `semantic_claim`, for which the host verifier has no authority and answers `unavailable` **by design**. This is incumbent expected behaviour for the declared condition — **not** a verifier malfunction, not a configuration fault, and not a dispatch failure. |
| Q3 — What authority permitted those obligations to settle? | The host-established `completionPolicy=semantic_attestation_authorized`, combined with `deriveEffectiveAssurance`, which gives a `semantic_claim` obligation the attestation-eligible assurance class. The Elm kernel's `attestCompletion` then admitted the model's evidence-backed attestation. |
| Q4 — What authority permitted the task to terminate successfully? | The terminal disposition is derived **only** from obligation settlement (`evaluate_completion` → no `mandatoryOutstanding` → `parent_completion_authorized`). The runtime has **no** distinct "engineering qualification passed" state, so it authorized *delivery of a final response* whose `VERDICT=PASS` text is the agent's own prose — it did not compute and authorize engineering qualification. |
| Q5 — Did an explicit executable requirement survive translation into runtime completion authority? | **No, for CORRECTION01.** An executable requirement *is* machine-representable in the incumbent runtime, but only as an obligation-level `verificationCondition` in reserved syntax (`exists:`/`structure:`). CORRECTION01's natural-language requirement never reached that field — the agent declared `semantic`. For CORRECTION01 the requirement existed **only in natural-language instructions**. |

**The transition from 8/9 to 0/9 is therefore not a runtime regression.** It is a
change in what the model *declared*. Both runs ran the same build, under the
same completion policy, against the same verifier.

---

## 2. Identity and conservation

```
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH=main
ENTRY_HEAD=497eb56204f58101177d9955a90255273ad3f1ef
UPSTREAM_TRACKING_REF=origin/main (main is level with origin/main)
TRACKED_WORKTREE_STATE=CLEAN (git status --porcelain=v1 empty at entry)
PROTECTED_STASHES=2 (stash@{0}: daf01-wip; stash@{1}: WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02)
```

Neither protected stash was popped, applied, deleted or rewritten. No fetch,
branch switch, rebase or merge was performed. The branch is `main`, matching the
incident sessions' `sessionHistoryOrigin.version` of `4.1.26-497eb5620` — the
incumbent source inspected below is the **exact** build both incident runs
executed.

---

## 4. PRODUCTION_SEAM — the actual authority chain

The conceptual nine-stage model maps onto the incumbent source as follows. All
paths are relative to the repository root; the Elm kernel is the authority for
lifecycle transitions and the TypeScript layer is the host adapter.

| # | Stage | Producer (actual source) | Consumer (actual authority) | Identity / correlation key | Policy | Existing coverage |
|---|---|---|---|---|---|---|
| 1 | Task instructions | the model's own task text | `task_work_ledger` tool schema (`apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts`), `renderActiveObjectiveInstruction` (`…/request-instruction.ts`) | — | none | AG-04 (`progress-projection*.test.ts`) |
| 2 | Obligation declaration | `propose_breakdown` / root init (`ledger-tool.ts`; `TWLItemSpecInput` at `…/contracts.ts:27-40`) | `classifyVerificationCondition` → `contractForItem` → `deriveEffectiveAssurance` (`…/host-verification.ts:651`, `:736`, `:968`) | `itemId`, `conditionId` | model-chosen condition string; host-owned policy | `task-work-ledger.verification-authority01.test.ts` |
| 3 | Verifier eligibility | `contractForItem` (`host-verification.ts:736-751`) | `verifyItemContract` (`host-verification.ts:809-884`) | contract kind + `contractDigest` | `deriveEffectiveAssurance` | `…verification-authority01*.test.ts` |
| 4 | Verification invocation | `binding.verifyItem` → `coordinator.requestVerification` (`…/coordinator.ts:1182`) → Elm `requestVerification` (`apps/vscode/elm/task-work-ledger/src/Transition.elm:1320`) → `consumeVerification` (`Transition.elm:1382`) | Elm kernel `consumeVerification` | `itemId` + `conditionId` + `requestRevision` + `receiptId` | kernel refuses a receipt whose `conditionId`/`requestRevision` do not match | `…producer-consumer-handoff.test.ts` |
| 5 | Verification receipt | `verifyItemContract` / `unavailableVerdict` (`host-verification.ts:809-934`) | kernel `consumeVerification` | `receiptId` (`host:<itemId>:<kind>:<digest>:<attempt>`) | — | `…host-assurance-authority.test.ts` |
| 6 | Obligation settlement | composed `attest_completion` adapter (`ledger-tool.ts:894-1029`) | Elm `attestCompletion` (`Transition.elm:1489-1530`) | `attestationId` | `completionPolicy` + item `assuranceRequirement` | `…semantic-completion.test.ts`, `…outcome-preserving-completion01.opc01*.test.ts` |
| 7 | Completion authorization | `coordinator.evaluateCompletion` (`coordinator.ts:1220`) | Elm `evaluateCompletion` | `mandatoryOutstanding` | kernel counts `verified` **and** `attested` as settled | OPC-01 witnesses |
| 8 | Terminal transition | `taskWorkLedgerCompletionGate` (`…/session-host.ts:1846`) wired at `apps/vscode/src/sdk/cline-session-factory.ts:1876-1887` | runtime completion-rejection point | session id | gate may only HOLD or TERMINATE | `…blocked-termination-liveness01.production-seam.test.ts` |
| 9 | Incident export | `…/terminal-telemetry-projection.ts`, `…/terminal-telemetry-report.ts` | operator report | projection counters | — | DEC-01 (`terminal-telemetry-*.test.ts`) |

### 4.1 What "unavailable" actually means in the incumbent

`unavailable` is produced by exactly four production branches, and by nothing
else:

| Branch | Source | Cause text |
|---|---|---|
| `semantic_claim` contract | `host-verification.ts:873-879` | `no host authority establishes semantic correctness of "<claim>"` |
| `malformed_machine_condition` contract | `host-verification.ts:860-872` | `malformed machine-verification condition: … does not satisfy the accepted grammar` |
| unsupported contract | `host-verification.ts:880-882` | `unsupported verification contract` |
| artifact not observable | `observationRefusal` (`host-verification.ts:900-911`) via `classifyArtifactAdmissibility` (`:514-542`) | `no host observation authority is configured…` / `artifact outside host observation authority…` / `artifact ambiguous…` |

Consequently the following investigative classes are **eliminated** by source
and by the historical receipts:

`VERIFIER_DISABLED` · `VERIFIER_NOT_REGISTERED` · `DISPATCH_NOT_ATTEMPTED` ·
`DISPATCH_FAILED` · `VERIFIER_EXECUTION_FAILED` · `RECEIPT_MISSING` ·
`RECEIPT_REJECTED`

There is no verifier registry and no per-obligation verifier binding in the
incumbent: the verifier is one fixed host module. There is no "verifier
disabled" switch at all.

### 4.2 EXECUTABLE_REQUIREMENT_* — how an executable requirement is represented

```
EXECUTABLE_REQUIREMENT_MACHINE_REPRESENTABLE=YES
EXECUTABLE_REQUIREMENT_PRODUCER=model proposal — the model chooses the `verificationCondition` string at propose_breakdown / root init
EXECUTABLE_REQUIREMENT_CONSUMER=classifyVerificationCondition → contractForItem → deriveEffectiveAssurance → verifyItemContract
EXECUTABLE_REQUIREMENT_MUTABILITY=IMMUTABLE once committed (change requires withdraw + re-propose)
EXECUTABLE_REQUIREMENT_DEFAULT=NONE — an item with no condition is `absent` → semantic_claim → attestable
EXECUTABLE_REQUIREMENT_OVERRIDE_AUTHORITY=NONE for weakening; a model-supplied `assuranceRequirement` may only STRENGTHEN to host_verification
```

The representable forms are:

- **obligation-level constraint** — `verificationCondition` with reserved syntax
  `exists:<path>` / `structure:<path>:<marker>|<marker>`
  (`host-verification.ts:622-630` `TWL_MACHINE_CONDITION_SYNTAX`, parser at `:759-800`);
- **verifier binding** — *not* representable (there is no verifier registry);
- **task-level policy** — only `host_verification_only` vs
  `semantic_attestation_authorized` (`contracts.ts:21-22`), which selects
  attestation eligibility but never states *what* must be executed;
- **completion predicate** — *not* representable; `evaluateCompletion` reads
  settlement state only;
- **semantic instruction only** — always available, and the only thing CORRECTION01
  actually had.

### 4.3 Terminal semantics — the load-bearing distinction

The incumbent distinguishes: `OBLIGATIONS_SETTLED` (yes), `MANDATORY_REQUIREMENTS_SATISFIED`
(yes — "no mandatory outstanding"), `TASK_TERMINATED` / `TASK_COMPLETED` (yes,
terminal status with reason `parent_completion_authorized`).

It does **not** distinguish `ENGINEERING_QUALIFICATION_PASSED`, and at the
terminal boundary it does **not** distinguish *verified* from *attested*: both
count as settled. The incident export, however, *does* distinguish them —
`projection.ts:75` renders the policy line `policy: semantic attestation
authorized (evidence-backed, model-attested, NOT host-verified)` and the
projection carries separate `verifiedCount` / `attestedCount`.

**Therefore the runtime authorized the delivery of a final response. It did not
authorize successful engineering qualification.** In the incident run the root's
own host receipt was `unavailable` in exactly the same way as the predecessor's
root receipt — and the predecessor also terminated `completed`. The agent's
`VERDICT=PASS / DISPOSITION=…QUALIFICATION_CORRECTED` is prose the runtime
carried, not a fact the runtime computed.

---

## 5. Historical reconstruction

Full machine-readable detail: `obligation-reconstruction.json`; the
configuration comparison: `incident-comparison.tsv`.

### 5.1 The earliest observable divergence

```
DIVERGENCE_STAGE=obligation declaration — the verificationCondition shape in propose_breakdown
DIVERGENCE_OBSERVATION=predecessor declared `exists:<workspace-relative path>` for w0..w7; CORRECTION01 declared the literal token `semantic` for w0..w7
PREDECESSOR_BEHAVIOR=8/8 work packages settled as `verified` (host receipts), root attested → verified=8 attested=1 outstanding=0
INCIDENT_BEHAVIOR=0/8 work packages verified; all 9 obligations settled as `attested` → verified=0 attested=9 outstanding=0
EVIDENCE_REFERENCE=1796982787126_io5tu.messages.json (session mid 15) vs 1796991549172_ivj8q.messages.json (session mid 12)
CAUSAL_CONFIDENCE=HIGH — the divergence is directly observed in both original transcripts, and the completion policy and the verifier are demonstrably identical across the runs
UNOBSERVABLE_PREDECESSORS=none for the divergence itself; the per-item receipt verdicts for the predecessor's w0..w7 are recorded as `already_verified` dispositions (the receipt payload is not echoed in the transcript for those eight), so the predecessor's per-item receipt *causes* are UNAVAILABLE_FROM_TRACE — but the `already_verified` disposition is itself the host's proof that the host produced a `verified` verdict
```

**Both runs used the same completion policy** (`semantic_attestation_authorized`
appears in every projection of both transcripts) and **the same verifier**: the
root receipt identity is byte-identical across the two runs —
`host:root:semantic_claim:6e301f4292c5863f73192165:1`. That single identity
is the strongest available discriminator: the verifier path did not change.

### 5.2 Per-obligation settlement, reconciled to the aggregates

| Obligation | Predecessor declared condition | Predecessor settlement | Incident declared condition | Incident settlement |
|---|---|---|---|---|
| w0 | `exists:evidence/…/w0/entry-identity.tsv` | `already_verified` (rev 39) | `semantic` | attested (rev 450) |
| w1 | `exists:evidence/…/w1/entry-baseline.tsv` | `already_verified` (rev 79) | `semantic` | attested (rev 106) |
| w2 | `exists:evidence/…/w2/red-results.tsv` | `already_verified` (rev 232) | `semantic` | attested (rev 246) |
| w3 | `exists:evidence/…/w3/production-delta.tsv` | `already_verified` (rev 255) | `semantic` | attested (rev 256) |
| w4 | `exists:evidence/…/w4/sanitizer-results.tsv` | `already_verified` (rev 280) | `semantic` | attested (rev 279) |
| w5 | `exists:evidence/…/w5/gate-results.tsv` | `already_verified` (rev 386) | `semantic` | attested (rev 326) |
| w6 | `exists:evidence/…/w6/acceptance-ledger.tsv` | `already_verified` (rev 403) | `semantic` | attested (rev 392) |
| w7 | `exists:docs/factory/HANDOFF-ACT-POLYC-LEGACY-C-LEXER-EOF-SAFETY01.md` | `already_verified` (rev 435) | `semantic` | attested (rev 445) |
| root | (no condition → semantic claim) | request → `unavailable`; attested (rev 440) | (no condition → semantic claim) | request → `unavailable`; attested (rev 458) |
| **aggregate** | | **verified 8, attested 1, outstanding 0** | | **verified 0, attested 9, outstanding 0** |

Both aggregates reconcile exactly with the reported incident figures
(`VERIFICATION_RECEIPTS=9`, `UNAVAILABLE_RECEIPTS=9`, `ATTESTED_OBLIGATIONS=9`,
`OUTSTANDING_OBLIGATIONS=0`) and with the predecessor's reported
`VERIFIED_OBLIGATIONS=8 / ATTESTED_OBLIGATIONS=1 / OUTSTANDING_OBLIGATIONS=0`.

### 5.3 The W3 focused witness

```
W3_DECLARED_REQUIREMENTS=exact token assertions; explicit repeated EOF invocations; malformed-input diagnostics; embedded-NUL qualification; adversarial observation controls (natural language only)
W3_DELIVERED_REQUIREMENTS=agent's own prose claims in the attestation account (no host-observed predicate)
W3_RUNTIME_REQUIREMENTS=none — verificationCondition='semantic' → semantic_claim → no host-decidable predicate
W3_SUBMITTED_EVIDENCE=the model's attestation account plus its evidence references (references resolved; semantics not established)
W3_VERIFICATION_DISPATCH=ATTEMPTED — request_verification(w3) committed (rev 256, transitionId …:256:consume_verification)
W3_VERIFICATION_RESULT=verdict 'unavailable' (semantic claim)
W3_SETTLEMENT_AUTHORITY=attest_completion committed; attestation-eligible under semantic_attestation_authorized
W3_TERMINAL_CONTRIBUTION=one of the 9 attested obligations that drove mandatoryOutstanding 1→0 and the terminal 'completed' disposition
```

This is exactly the shape the independent review found: no sanitizer
instrumentation, no repeated EOF invocations, no adversarial controls could be
*required*, because **no host-side machine predicate was ever bound to W3's
acceptance claims**. The runtime could not have caught the false-green
predicates — it was never asked to evaluate them.

---

## 6. Causal classification

### 6.1 Axis A — verification availability

```
AVAILABILITY_MECHANISM=the obligation's declared condition was the prose token `semantic`, which the incumbent classifier maps to `semantic_claim`; the host verifier has no authority for a semantic claim and answers `unavailable`
PRODUCTION_SEAM=apps/vscode/src/sdk/task-work-ledger/host-verification.ts — classifyVerificationCondition (651) → contractForItem (736) → verifyItemContract (873-879)
ACTUAL_REASON=OBLIGATION_INELIGIBLE / UNSUPPORTED_EVIDENCE — more precisely: the condition is not machine-decidable
REGRESSION_ESTABLISHED=NO — no regression; the same build, policy and verifier produced the same root receipt in both runs
EXECUTABLE_WITNESS=Witness A (see §7)
NECESSITY_DISCRIMINATOR=holding the ledger, policy, verifier and evidence constant and varying ONLY the declared condition shape (`semantic` vs `exists:<path>`) flips the receipt from `unavailable` to `verified`
EVIDENCE_CLASS=REAL (historical) + STRUCTURAL (source) + REPRODUCED_REAL_PRODUCTION_SEAM (witness)
```

### 6.2 Axis B — completion authority

```
EXECUTABLE_REQUIREMENT_REPRESENTABLE=YES (obligation-level `verificationCondition` in reserved syntax)
EXECUTABLE_REQUIREMENT_ESTABLISHED=NO for CORRECTION01 — the agent declared `semantic`; the natural-language requirement never became a machine field
EXECUTABLE_REQUIREMENT_CONSERVED=NOT APPLICABLE — there was nothing to conserve, because nothing was ever established
ATTESTATION_AUTHORITY=the host-established completionPolicy `semantic_attestation_authorized` (contracts.ts:22), read by the Elm kernel's attestCompletion guard 1
SETTLEMENT_AUTHORITY=deriveEffectiveAssurance (host-verification.ts:968-981): a semantic_claim obligation derives assurance class `semantic_attestation` under an authorizing policy; the kernel's guard 2 then permits it
TERMINAL_AUTHORITY=evaluate_completion → no mandatoryOutstanding → terminal `completed` / `parent_completion_authorized`; the runtime computes NO engineering-qualification verdict
UNSUPPORTED_SUCCESS_AUTHORIZATION_REPRODUCED=YES — the host authorized 'no outstanding obligations' while nine obligations carried no host-verified predicate at all
REQUIREMENT_BYPASS_REPRODUCED=NO — nothing was bypassed. The requirement never existed in runtime authority, so there was no guard to bypass
EXECUTABLE_WITNESS=Witnesses B and C (see §7)
EVIDENCE_CLASS=REAL (historical) + STRUCTURAL (source) + REPRODUCED_REAL_PRODUCTION_SEAM (witnesses)
```

### 6.3 The incumbent's invariant, honestly assessed

#### 6.2.1 The matched discrimination experiment (W4.2)

Two factors were varied, one at a time, with everything else conserved. All four
subjects ran through the same production seam
(`buildTaskWorkLedgerTool` → real coordinator → real compiled Elm kernel) and
are witnessed by the focused suite in
`apps/vscode/src/sdk/__tests__/task-work-ledger.verification-receipt-availability01.eqi01.test.ts`.

| Subject | Declared condition | Effective policy | Verifier available? | Observed |
|---|---|---|---|---|
| A | `semantic` | `semantic_attestation_authorized` | yes (the module ran) | receipt `unavailable` → **attested** |
| B | `exists:<artifact>` | `semantic_attestation_authorized` | yes | receipt `verified` → **verified** |
| C | `semantic` | `host_verification_only` | yes | receipt `unavailable` → **attestation refused** |
| D | `exists:<absent artifact>` | `semantic_attestation_authorized` | yes | receipt `unverified` → **attestation refused** |

Reading the four subjects against each hypothesis:

- **A vs B** (condition shape varied, everything else conserved) isolates the
  availability mechanism: the receipt flips `unavailable` ↔ `verified`. This is
  the decisive discriminator for axis A.
- **A vs C** (policy varied, everything else conserved) isolates the
  settlement authority: attestation is admitted under
  `semantic_attestation_authorized` and refused under `host_verification_only`.
  This is the decisive discriminator for axis B.
- **D** eliminates "the verifier could not decide, so attestation took over":
  the verifier *could* decide — it answered `unverified`, a decidable verdict —
  and attestation was still refused, because the obligation's *assurance class*
  is host_verification, not because the receipt was unavailable.

**Necessity check per claimed mechanism:**

| Claimed mechanism | Does changing the factor eliminate the behaviour? | Does the behaviour persist when the factor is conserved? | Discriminating observation |
|---|---|---|---|
| Verifier disabled / not registered / dispatch failed / receipt missing | **No** — no factor in the incumbent can produce `unavailable` by those routes | **No** — a receipt always exists | A1: an actual receipt with verdict `unavailable` and a specific cause |
| Receipt correlation failure | **No** | **No** — the receipt carries the item's `conditionId` and `requestRevision` | A1/B2: `receiptId` = `host:<itemId>:<kind>:<digest>:<attempt>` |
| Telemetry projection defect | **No** | **No** — the internal state and the export agree | C3: the internal projection itself is 0/9/0 |
| Semantic fallback bypass | **No** — nothing was bypassed | n/a — there was no guard to bypass | A1 vs A2: `deriveEffectiveAssurance` derives the class from the condition |
| Executable requirement lost at declaration | **Yes** — A vs B flips everything downstream | n/a | A3 |
| Executable requirement unrepresentable as a TASK-level authority | **Yes** — this is the mechanism | n/a | §4.2: no task-level executable requirement exists at all |
| Completion authorized despite a stronger obligation state | **No** — C1/C2 show the completion evaluator holds while anything is outstanding | **Yes** — the state it reads IS the state that was authorized | C1/C2 |
| No runtime regression | **Yes** — the same build, policy and verifier produced the same root receipt in both runs | **Yes** | §3, §5.1: byte-identical root receipt id across both runs |

**FLA-02 relation (W4.4):** `FLA02_GAP_CAUSALLY_INVOLVED=NO` for the availability
axis and `FLA02_GAP_INDEPENDENT_BUT_RELEVANT=YES` for the completion axis.
FLA-02 is the evidence-*relevance* gap (a successful receipt bound to the
wrong condition or subject). In CORRECTION01 there was **no successful receipt
at all** — the gap that bit was the *absence* of any receipt, caused by the
declaration shape. FLA-02 remains relevant to the successor because the
predecessor's `exists:<path>` conditions proved only artifact *presence*: the
marker semantics of `sanitizer-results.tsv` were never machine-checked either.
The predecessor's 8/9 green was presence-of-artifact green, not qualification
green. **FLA-02 was not repaired by this ACT.**

**No temporary instrumentation was used (W4.5).** Every causal question was
answered from the existing source and the recovered transcripts, plus the
focused characterization suite. No probe was needed, so none was introduced.


The intended invariant is:

> An obligation requiring executable verification must not become successfully
> satisfied solely because the applicable verifier is unavailable.

Does the incumbent express this distinction? **Partially, and it does not
survive the actual production path.**

The incumbent *does* express a real and stronger version of it for one case: an
obligation whose condition is **machine-checkable** can never be discharged by
attestation. `deriveEffectiveAssurance` returns `host_verification` whenever
`contractForItem(item).kind !== "semantic_claim"`, and the Elm kernel's guard 2
then refuses with `HostVerificationRequired`. That is why the predecessor's
`exists:` obligations could not have been attested away, and why the composed
adapter returns `already_verified` instead of attempting an attestation.

The distinction does **not** survive where the condition is not machine-checkable
but the *task instruction* demanded executable work. In that case:

- the requirement is **not represented** in runtime authority at all;
- `unavailable` is produced;
- attestation is admissible;
- the obligation settles as `attested`;
- the terminal disposition counts it as settled.

So the incumbent's authority model expresses the invariant **only over the
machine-checkable subset**, which the *model* selects at declaration time. The
ACT's intended invariant is a property of the *task*, and the incumbent has no
representation of a task-level executable requirement at all. This is
situation 3 of the ACT's Definition of Done ("requirement is never represented
as runtime authority"), not situation 2 ("representable but never
established") and not situation 1 ("exists but is bypassed").

### 6.4 FLA-02 relation

```
FLA02_GAP_CAUSALLY_INVOLVED=NO for the availability axis
FLA02_GAP_INDEPENDENT_BUT_RELEVANT=YES for the completion axis
```

FLA-02 is the evidence-*relevance* gap: a successful receipt that refers to the
wrong condition/subject. In CORRECTION01 there was **no successful receipt at
all** — the gap that bit was *absence of any receipt*, caused by the
declaration shape. FLA-02 is therefore not the cause of the incident, but it
remains relevant to the successor, because the predecessor's `exists:<path>`
conditions proved only *artifact presence*: the marker/claim semantics of
`sanitizer-results.tsv` were never machine-checked either. The predecessor's
8/9 green was presence-of-artifact green, not qualification green.

---

## 7. Executable characterization

See `witness-results.txt` for the exact commands, exit codes and counts.

| Witness | Actual seam | Scenario | Classification |
|---|---|---|---|
| A — availability | `classifyVerificationCondition` → `contractForItem` → `verifyItemContract` (real host-verification module) | `semantic` vs `exists:<path>` vs `structure:` vs malformed | REPRODUCED_REAL_PRODUCTION_SEAM |
| B — settlement | composed `attest_completion` adapter over the real coordinator + Elm kernel | semantic condition + unavailable receipt → attested | REPRODUCED_REAL_PRODUCTION_SEAM |
| C — completion | `evaluateCompletion` → kernel `evaluate_completion` | all obligations attested → completion authorized | REPRODUCED_REAL_PRODUCTION_SEAM |
| D — the missing guard (C05) | same composed adapter | machine-checkable condition → attestation refused | INCUMBENT_EXPECTED_BEHAVIOR (guard exists and holds) |


Both original PolyC runs were recovered as real host-generated evidence from
`/Volumes/UserData/Users/chistyakov/.vscodium-polyc/cline-data/sessions/`.

| Run | Session id | Artifact | SHA-256 |
|---|---|---|---|
| Predecessor | `1796982787126_io5tu` | `1796982787126_io5tu.messages.json` | `e7ab798ff39a366cd52783d43cf59e234ab6daf498bba55f9ff9e20cee50d13f` |
| Predecessor | `1796982787126_io5tu` | `1796982787126_io5tu.json` (meta) | `50555c15061941b6f58414285b783c98ec050342a9e2bfd865f7d8db892f4174` |
| Predecessor | `1796982787126_io5tu` | `….compaction.json` | `0f5cbd89d2731a6300400b0f93a93e691dc0adcf0316fb48383506f8ff5f2f2f` |
| Incident | `1796991549172_ivj8q` | `1796991549172_ivj8q.messages.json` | `2ff97b01d834e332de1926989bfe5742f2462a43b9bcfa5ec30637c9b0fa8605` |
| Incident | `1796991549172_ivj8q` | `1796991549172_ivj8q.json` (meta) | `39cc9f8f44b9ea6538151cffa992a24b66266d0c70e17d5c875a843bdf3f5c09` |
| Incident | `1796991549172_ivj8q` | `….compaction.json` | `31134abbdc7446f8f39fa38fc6ae506bf311b32b51b3ca1647dc28e9445f8ca7` |

Session metadata: predecessor `provider=minimax`, `model=MiniMax-M3`,
`cwd=…/polyc`; incident identical, plus `metadata.task_resource_budget=enabled`.
The incident's PolyC terminal source identity `1178b3120bbfe4ddd99bc43d04c6527d1e2577c8`
is consistent with the incident session's entry head
`ee7211cda5d3becf50b474c972788e2f16799e47`.

---

## 12. Terminal report (ACT §8 structure)

### 12.1 Verdict

```
ACT=ACT-CLINEMM-VERIFICATION-RECEIPT-AVAILABILITY-RECON-01
VERDICT=RECONNAISSANCE_SUCCESSFUL — both causal axes isolated with decisive executable discriminators
DISPOSITION=VERIFICATION_AND_COMPLETION_CAUSAL_MECHANISMS_ISOLATED

RECON_QUALIFICATION=COMPLETE — the incident is explained by a model-side DECLARATION change, not by a runtime regression
HISTORICAL_RECONSTRUCTION=COMPLETE — both original PolyC transcripts recovered and reconciled obligation-by-obligation; aggregates reconcile exactly with the reported 8/1/0 and 0/9/0
EXECUTABLE_REPRODUCTION=COMPLETE — 11 focused production-seam witnesses, all GREEN (exit 0)
CAUSAL_ISOLATION=COMPLETE — the two axes are independently classified and separated by a matched discrimination experiment

PRODUCTION_SEMANTIC_DELTA=NO
UNRELATED_WORKSTREAM_CONSERVATION=YES

MANDATORY_CONDITIONS_TOTAL=14
MANDATORY_CONDITIONS_SATISFIED=14
MANDATORY_CONDITIONS_FAILED=0
MANDATORY_CONDITIONS_UNPROVEN=0
MANDATORY_CONDITIONS_BLOCKED=0
```

### 12.2 Acceptance conditions (all 14)

| ID | Condition | Status | Basis |
|---|---|---|---|
| AC01 | Repository identity and protected work conserved | SATISFIED | §2; clean tracked tree at entry; both stashes intact and untouched; no fetch/switch/rebase/merge |
| AC02 | Original incident artifacts identified or explicitly unavailable | SATISFIED | §3 — both sessions recovered with SHA-256; the residual gaps explicitly classified |
| AC03 | Actual verifier, receipt, settlement and terminal seams identified | SATISFIED | §4 — the nine-stage source-bound map |
| AC04 | Effective historical configurations compared where recoverable | SATISFIED | incident-comparison.tsv — 35 dimensions, each recovered or marked UNAVAILABLE_FROM_TRACE |
| AC05 | Recoverable obligation-level evidence reconciled with aggregate counts | SATISFIED | §5.2 and obligation-reconstruction.json — 9 + 9 rows; 8/1/0 and 0/9/0 reconcile exactly |
| AC06 | Meaning and source of verification unavailability classified | SATISFIED | §4.1 — the four real branches; seven outage classes eliminated |
| AC07 | Executable requirement representation and authority determined | SATISFIED | §4.2 — obligation-level only; no task-level representation exists |
| AC08 | Production-seam executable characterization performed | SATISFIED | §7 and witness-results.txt — 11 witnesses, exit 0 |
| AC09 | Availability and completion-authority mechanisms independently classified | SATISFIED | §6.1, §6.2, §6.2.1 |
| AC10 | Matched discriminator or explicit unresolved causal boundary delivered | SATISFIED | §6.2.1 — subjects A/B/C/D plus the per-hypothesis necessity table |
| AC11 | Existing FLA/OPC01/APPVERIF coverage reconciled | SATISFIED | §7 and witness-results.txt — 7 suites / 36 tests re-run, all passing |
| AC12 | Focused executable gates pass and evidence honestly classified | SATISFIED | witness-results.txt — exact commands, exit codes, counts, honest fixture-matrix classification |
| AC13 | Production semantics and unrelated workstreams conserved | SATISFIED | §12.5 — only untracked additions; no tracked file modified |
| AC14 | Smallest justified successor contract delivered, or no repair justified | SATISFIED | §12.4 — EQI-02 proposed, NOT authorized |

### 12.3 Identity and historical reconciliation

```
REPOSITORY=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm
BRANCH=main
ENTRY_HEAD=497eb56204f58101177d9955a90255273ad3f1ef
SUBJECT_HEAD=<discovered from the commit actually created>
FINAL_HEAD=<discovered from the commit actually created>
WORKTREE_STATE=at entry CLEAN; at closure, only the two untracked additions of this ACT

PROTECTED_STASHES_PRESERVED=YES (2 of 2 — daf01-wip; ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02)
EXEMPT_UNTRACKED_FILES_PRESERVED=YES (no pre-existing untracked file was removed; the only temporary file this ACT created, tmp/eqi01-write-recon.py, was removed by this ACT)

PREDECESSOR_VERIFIED=8
PREDECESSOR_ATTESTED=1
PREDECESSOR_UNAVAILABLE=1 (the root only; the eight work-package receipts were `verified`)

INCIDENT_VERIFIED=0
INCIDENT_ATTESTED=9
INCIDENT_UNAVAILABLE=9

OBLIGATIONS_RECONSTRUCTED=18 (9 predecessor + 9 incident)
OBLIGATIONS_UNRECOVERABLE=0 (all nine obligations of each run are reconstructed; only the predecessor's eight per-item receipt PAYLOADS are UNAVAILABLE_FROM_TRACE)

AGGREGATE_RECONCILIATION=EXACT — predecessor 8/1/0 and incident 0/9/0/9-receipts/9-unavailable both reconcile with the reported figures and with the internal projection counters of the original transcripts
FIRST_OBSERVABLE_DIVERGENCE=obligation declaration — the verificationCondition SHAPE in propose_breakdown (predecessor `exists:<path>` vs incident the literal token `semantic`); explicitly NOT the completion policy, NOT the verifier (byte-identical root receipt id), NOT the runtime build, and NOT dispatch (a receipt was produced for every obligation in both runs)
```

### 12.4 Successor decision

```
PRODUCTION_REPAIR_NECESSARY=YES — bounded to the requirement REPRESENTATION, not to the verifier
CONFIGURATION_REPAIR_NECESSARY=NO — no configuration caused the incident
EVIDENCE_BINDING_REPAIR_NECESSARY=NO for this ACT's mechanism (no successful receipt was misused); a SEPARATE successor is warranted for the predecessor's presence-only conditions
TELEMETRY_REPAIR_NECESSARY=NO — the incident export faithfully distinguished verified from attested
RECOMMENDED_NEXT_ACT=EQI-02 — task-level executable-requirement representation and completion-authority conservation
RECOMMENDED_SCOPE=make an explicit executable qualification requirement survive translation from the task instruction into runtime authority, so that a task which DEMANDS executable verification cannot have its obligations downgraded to attestation by a model's choice of condition string
REQUIRED_RED=an obligation whose authorized condition is machine-checkable, under a task whose instruction demanded executable qualification, settles as `attested` instead of `verified`
REQUIRED_CONSERVATION=the predecessor's machine-checkable path still verifies; semantic tasks still attest; host_verification_only policy unchanged; completion policy unchanged
NEXT_ACT_EXECUTION_AUTHORIZED=NO
```

**Findings classified (W5.1):**

| Finding | Severity | Action |
|---|---|---|
| A task-level executable qualification requirement does not survive translation into runtime authority: the model alone chooses the obligation's condition string, and the prose token `semantic` downgrades every obligation to attestation-eligible, so nine obligations settled with no host-decidable predicate while the terminal disposition reported `completed`. | **P0** — demonstrated authority gap; the completed terminal outcome means "no outstanding obligations", not "qualified" | Successor repair required — EQI-02 |
| The runtime has no distinct "engineering qualification passed" terminal state, and at the terminal boundary it does not distinguish `verified` from `attested`; the agent's `VERDICT=PASS` prose is carried but never computed by the runtime. | **P0** (reporting boundary) | Folded into EQI-02's invariant — the same production seam decides it |
| The predecessor's `exists:<path>` conditions proved artifact *presence* only, so its 8/9 green was presence-of-artifact green, not qualification green. | **P1** (bounded evidence-binding weakness) | Separate successor — EQI-03 |
| `unavailable` receipts could be misread as a verifier outage. | **P2** (observability wording; the export already names the policy and separates the counters) | Non-blocking cleanup |
| Verification unavailability itself. | **NOT A DEFECT** — the incumbent's designed, non-failing answer for a non-machine-decidable condition | No repair |

**Successor contract (EQI-02, proposed — NOT authorized):**

```
ACT_ID=EQI-02
REPRODUCED_DEFECT=a task-level explicit executable-qualification requirement does not survive translation into runtime completion authority; the model selects the obligation's condition string, and a prose token ('semantic') downgrades every obligation to attestation-eligible
PRODUCTION_SEAM=apps/vscode/src/sdk/task-work-ledger/host-verification.ts (deriveEffectiveAssurance) + apps/vscode/elm/task-work-ledger/src/Transition.elm (attestCompletion guard 2) + apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts (the composed attest_completion adapter)
REQUIRED_INVARIANT=an obligation in a task whose authorized requirement demands executable verification must not become successfully satisfied solely because the applicable verifier is unavailable, and not by attestation
NECESSITY_EVIDENCE=recon §5.1, §5.3, §6.2 and §6.2.1 — real incident transcripts (9/9 obligations settled by attestation with no host-decidable predicate, terminal 'completed') plus the matched production-seam experiment (subjects A/B/C/D)
MINIMAL_CHANGE_SURFACE=the derivation of an obligation's effective assurance class, so that a task-level executable-requirement policy binds the obligation regardless of the model's chosen condition string
REQUIRED_RED=as stated above, witnessed through the composed attest_completion adapter on the real coordinator and the real Elm kernel
REQUIRED_GREEN=the RED becomes GREEN; the incumbent machine-checkable path, the semantic path and host_verification_only are unchanged
CONSERVATION_TESTS=the existing OPC01, APPVERIF, FLA, DEC-01 and AG-04 suites must pass byte-identically (7 files / 36 tests at entry)
NON_GOALS=no global prohibition of semantic attestation; no automatic conversion of every task into executable qualification mode; no new reviewer agent; no new mandatory inference stage; no new scheduler/stagnation/budget behaviour; no change to the completion policy; no new permanent telemetry; no VSIX packaging
LIVE_QUALIFICATION_REQUIREMENT=NO for the source-level change; a live qualification remains required before any production default flip
```

A **separate, independent** successor is warranted for the evidence-binding
axis: the predecessor's `exists:<path>` conditions established artifact
*presence* only, so `VERDICT=PASS` there was never a qualification verdict
either. That is EQI-03 territory (condition-bound executable evidence) and is
**not** merged into EQI-02, because the two mechanisms are independent: one is a
missing representation, the other is a too-weak predicate.

### 12.5 Conservation

```
PRODUCTION_SEMANTICS_CHANGED=NO
COMPLETION_POLICY_CHANGED=NO
SCHEDULER_CHANGED=NO
STAGNATION_POLICY_CHANGED=NO
PUBLIC_API_CHANGED=NO
WIRE_PROTOCOL_CHANGED=NO
HISTORICAL_EVIDENCE_MODIFIED=NO
PROTECTED_STASHES_MODIFIED=NO
VSIX_PACKAGED=NO
EXTENSION_INSTALLED=NO
PUSH_PERFORMED=NO
```

### 12.6 Limitations

1. The predecessor's eight per-item receipt *payloads* (verdict/cause/receiptId) are not echoed in the transcript; only the host's `already_verified` disposition is. Their receipt identities and causes are `UNAVAILABLE_FROM_TRACE`; the *fact* of host verification is carried by the host's own disposition and by the `verified=8` projection counter.
2. The historical effective *observation roots* are not recoverable from the transcript, so the predecessor's `exists:` verdicts cannot be independently re-derived from the trace — only their outcome is observable.
3. The incident's independent review file (`Pasted text(20261212-003910).txt`) was not located as a file in the incident session directory; its content was supplied in the ACT text and is treated as `SUPPORTED_BY_REVIEW`, not as a runtime fact.
4. No live capture of the incident extension build was performed (VSIX packaging and installation are forbidden), so the reconstruction rests on the original host-generated session transcripts plus source inspection of the identical build (`4.1.26-497eb5620`).
5. The focused witnesses are `REPRODUCED_REAL_PRODUCTION_SEAM` — synthetic inputs driving the real implementation. They are **not** LIVE inference and **not** a live model run, and they do not claim historical reproduction: C3 reproduces the incident's *aggregate* through the production path, which is necessary but not sufficient for historical reproduction.
6. This ACT did not re-execute the PolyC compiler tests, so it does not assert that the underlying compiler tests were never run by the agent. The false-green predicates named by the independent review are *consistent* with the reconstruction (no host predicate was bound to W3), but that consistency is `INFERRED`, not `REAL`.

### 12.7 Reopen conditions

- If the operator produces the PolyC-side acceptance ledger or the review file, the W3 predicate reconstruction can be tightened from `INFERRED` to `REAL`.
- If a live capture of the incident build's observation roots becomes available, the predecessor's per-item receipt causes become recoverable.
