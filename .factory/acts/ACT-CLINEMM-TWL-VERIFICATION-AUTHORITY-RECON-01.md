# ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01

**Title:** TWL Verification Predicate Semantics, Admission Integrity and Evidence Authority Reconnaissance
**Repository:** `s1onique/clinemm` @ `main`
**Class:** RECON / executable causal discrimination
**Authorization:** C1: GO — production implementation changes NOT AUTHORIZED
**Status:** IN PROGRESS (W0 complete; W1/W2/W4 in progress)

## W0 — Repository and ledger authority

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `359a9460c6ac44686e85109b700c01d5f2db3afc` |
| ENTRY_TREE | `4a61b444ed203749a483d9d67720568713caf3cd` |
| ACTIVE_BRANCH | `main` (no branch created) |
| WORKTREE_STATUS | clean — `git status --porcelain=v1` → 0 lines |
| STASH_IDENTITIES | none (`git stash list` → 0 entries) |
| LEAMAS_VERSION | `0.1.0+dev.2b8587fa8d6f.20261130T235101Z` (declared `dev`, commit `2b8587fa8d6f…`) |
| LEDGER_AUTHORITY | `LEDGER_AUTHORITATIVE` — canonical ledger `.leamas/ledger/`; `leamas ledger validate` → **PASSED**; canonical ACT path `.factory/acts/`; forbidden `factory/acts/` absent |

### W0.2 Historical workaround artifact (frozen, preserved — NOT recreated)

```
.factory/evidence/ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01/load-bearing-witnesses-successor.txt|exists:.factory/evidence/ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01/canonical-typecheck-successor.txt|exists:.factory/evidence/ACT-CLINEMM-OBSERVATION-CAPACITY-LIVENESS01-CORRECTION-01/scoped-lint-successor.txt
```

- introducing commit: `df466d71b7a4b99359240999130320e2422f56dd` (2026-12-03 20:10:35 +0300)
- blob id: `741259e68b1d92035c992c446fca2b686292432e` (1681 bytes)
- sha256: `f189c7018b24619d318632a94168b07aadc139cc91075171376d4790d676a088`
- historical reviewed closure commit: `e41be8d074ba24118127e64a54735bd5d662ff05`

Receipt: `.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01/w0-repository-authority.txt`

## W1 — The real verification boundary

### W1.1 Production call chain (all under `apps/vscode/`)

```
model proposes verificationCondition
  → src/sdk/task-work-ledger/ledger-tool.ts          (tool schema, operation routing, TWL_MACHINE_CONDITION_SYNTAX)
  → src/sdk/task-work-ledger/coordinator.ts            findInadmissibleConditions() / admissionRefusal()   [ONE admission scan, trusted seam]
  → src/sdk/task-work-ledger/contracts.ts              (wire shapes, assurance classes, policies)
  → elm/task-work-ledger/src/Domain.elm, Transition.elm (Committed model; kernel transitions; consumeVerification settlement)
  → src/sdk/task-work-ledger/coordinator.ts            verifyItem(): contractForItem(committed) → verifyItemContract() → consumeVerification()
  → src/sdk/task-work-ledger/host-verification.ts      (classifier, parser, evaluator, receipts)
  → src/sdk/task-work-ledger/ledger-tool.ts            attest_completion (semantic attestation; parent-completion prerequisite)
```

The evaluated predicate is derived **inside** the trusted seam from the committed item's condition (`contractForItem(current)`), never supplied by the caller — so a receipt cannot be retargeted at a different condition. The Elm kernel additionally refuses a receipt whose `conditionId` differs from the item's committed `conditionId`, whose `requestRevision` differs from the pending request, or whose `receiptId` is a duplicate.

### W1.2 Supported condition grammar (authoritative source: `host-verification.ts:674-708`)

| Property | Fact |
| --- | --- |
| Syntax | `exists:<path>` and `structure:<path>:<marker\|marker>` only |
| Declaration | `TWLVerificationContract` union: `artifact_exists`, `artifact_structure`, `evidence_refs_resolve`, `semantic_claim`, `malformed_machine_condition` |
| Producer | the model proposes a string; the host derives the contract |
| Admission | ONE scan (`findInadmissibleConditions`): reserved-prefix + failing grammar → **refused** (`malformed_machine_verification_condition:<ids>`); well-formed but unobservable artifact → **refused** (`inadmissible_verification_condition:<ids>`); all-or-nothing, before the kernel sees the item |
| Evaluator | `verifyItemContract` → `verified` / `unverified` / `unavailable` |
| Operand | filesystem path under an authorized observation root (real-path containment, symlink-escape safe) |
| Receipt | `host_observation` receipt `{receiptId, itemId, source, verdict, revision, conditionId, requestRevision}` |
| Failure | missing/unreadable → `unverified`; undecidable condition → `unavailable` (never `verified`) |
| Composition | **NOT SUPPORTED** — no conjunction, no disjunction, no parentheses, no escaping |
| Witnesses | `task-work-ledger.verification-admissibility01.test.ts`, `task-work-ledger.assurance-admission-intent01*.test.ts`, `task-work-ledger.host-assurance-authority.test.ts`, `task-work-ledger.semantic-completion.test.ts`, `task-work-ledger.snapshot-authority.test.ts` |

### W1.3 The language boundary

- Conditions are **opaque strings** at the tool/ledger boundary; the closed grammar is applied by the one authoritative parser.
- Classification is separate from evaluation: `classifyVerificationCondition` (admission) vs `verifyItemContract` (evaluation).
- `|` is a **marker separator only inside `structure:`**; inside `exists:` it is an ordinary path character. `&` has no meaning anywhere. Parentheses have no meaning. Repeated prefixes (`exists:exists:A`) are **not** composition: one prefix is stripped and the remainder is the operand (`exists:A`).
- `exists:` (empty operand) and `exists : A` (space before colon) are **malformed reserved syntax** → verdict `unavailable`, never `verified`, never attestable.
- `unknown:A` has no reserved prefix → **semantic claim** → `unavailable`.
- Unsupported syntax therefore CANNOT reach a `verified` verdict through the malformed route; the only route by which a compound-looking string becomes `verified` is as a **literal path operand**.
- Validation happens BEFORE commitment (trusted seam), not only at verification time; persistence conserves the condition verbatim and the contract is re-derived from committed state on every evaluation.

### W1.4 Verification authority and status vocabulary

| Status | Meaning |
| --- | --- |
| `verified` | host observed **presence** (`artifact_exists`), **marker occurrence** (`artifact_structure`), or that evidence references **resolve**. Existence is intentionally only an existence claim — contents are never read for `exists:`, and no digest/source identity is bound. |
| `unverified` | the artifact is missing / unreadable / lacks a required marker — a false fact about the artifact. |
| `unavailable` | the host cannot decide the condition at all (semantic prose, malformed reserved syntax, no observation authority). |
| `attested` | a **model** semantic attestation, admissible only for a `semantic_claim` obligation under the `semantic_attestation_authorized` policy. `deriveEffectiveAssurance` makes every machine-checkable obligation `host_verification`; a host-verification obligation can never be attenuated into an attestation. |

### W1.5 Two separate authorities (not composed)

- **TWL runtime verification** (`apps/vscode/src/sdk/task-work-ledger/`) verifies a per-item *completed-evidence* condition and settles a kernel item state.
- **Leamas durable evidence verification** (`leamas ledger evidence add / close / accept`) binds declared evidence artifacts to durable ledger work-item criteria. It does **not** evaluate `exists:`/`structure:` predicates at all.
- Trust boundary: a TWL verdict is a runtime host observation of a session ledger; a Leamas acceptance is a durable decision bound to a repository HEAD. Neither interprets the other's conditions.

Receipt: `.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01/w1-authority-map.txt`

## W2 — Executable discriminator

**Subject under test:** `apps/vscode/src/sdk/task-work-ledger/host-verification.ts` at `ENTRY_HEAD 359a9460c6ac44686e85109b700c01d5f2db3afc` (unmodified), exercised both in isolation and end-to-end through `openTaskWorkLedgerForSession` + `buildTaskWorkLedgerTool` over the real compiled Elm kernel. All runs used a disposable `os.tmpdir()` workspace; the canonical repository, its Factory ledger and the historical evidence tree were **not** mutated.

Persisted characterization witness (passing, no repair implied):
`apps/vscode/src/sdk/__tests__/task-work-ledger.verification-compound-condition.characterization01.test.ts` — **4 passed**.

### W2.2 Condition classification and the H01–H05 matrix

Committed condition (verbatim): `exists:A|exists:B|exists:C` → `assurance: host_verification`.
Admission: **COMMITTED** (not refused) as `admissible_future_artifact` with path `<workspace>/A|exists:B|exists:C`.
`interpreted_predicate_kind` = `artifact_exists`; `interpreted_operand` = `A|exists:B|exists:C` — **one literal path**.

| ID | A | B | C | literal composite | verdict | cause |
|---|---|---|---|---|---|---|
| H01 | exists | exists | exists | absent | `unverified` | `artifact missing: A\|exists:B\|exists:C` |
| H02 | exists | exists | missing | absent | `unverified` | same |
| H03 | missing | missing | missing | absent | `unverified` | same |
| **H04** | **missing** | **missing** | **missing** | **present** | **`verified`** | `artifact present: A\|exists:B\|exists:C` |
| H05 | exists | exists | exists | present | `item_not_eligible:compound` (item already `verified` after H04; standing receipt stayed `verified`) | — |

Receipts: `host:compound:artifact_exists:1c65a6cc0981f3771b7408d5:{1,2,3}`.
Obligation transition after H04: item state `verified`, `attested: false`, assurance `host_verification`.

**H04 is the decisive discriminator**: all three *intended* artifacts absent, one agent-created artifact with a pipe-bearing filename → the host issued a `verified` receipt and the obligation became `Verified`.

### W2.3 Literal-path ambiguity control

A legitimate file named `literal|pipe.txt` inside an authorized root with condition `exists:<root>/literal|pipe.txt` verifies (`artifact_exists`, operand used as given). A compound-looking expression and an intentionally literal pipe-bearing filename are therefore **indistinguishable** under the current grammar. A global `|` ban would break a legitimate operand; a naive split on `|` would corrupt it.

### W2.4 End-to-end authority witness

- After H04 the child is `verified` and no longer outstanding.
- The parent's `attest_completion` with a resolvable evidence reference was **COMMITTED** (`ok:true`, composed steps `request_verification` + `attest_completion`) and the ledger finished with **no outstanding items**. The wrongly-verified child satisfied the parent's mandatory-child contract.
- With the root under `host_verification` the same parent attestation was correctly refused (`host_verification_required:root`).

**Highest demonstrated boundary: `PARENT_COMPLETION_FALSELY_AUTHORIZED`.**

### W3 adjacent discriminators

| Condition | Classification | Verdict / settlement |
|---|---|---|
| `exists:A\|exists:B` | `artifact_exists`, operand `A\|exists:B` | accepted, ambiguous, literal reading |
| `exists:A&exists:B` | `artifact_exists`, operand `A&exists:B` | accepted, ambiguous, literal reading |
| `exists:` | `malformed_machine_condition` | `unavailable`; refused at admission; not attestable |
| `unknown:A` | `semantic_claim` | `unavailable`; never machine-verifiable |
| `exists:exists:A` | `artifact_exists`, operand `exists:A` | accepted; repeated prefixes are **not** composition |

Unsupported conditions cannot progress `invalid → unverified → semantic attestation → verified`: malformed reserved syntax is refused at admission and refused for attestation (`malformed_machine_condition_not_attestable`), and a semantic claim can only be attested under `semantic_attestation_authorized` — it never substitutes for a host-verification obligation.

Receipt binding: `{receiptId, itemId, source=host_observation, verdict, revision, conditionId, requestRevision}`; predicate kind and operand digest are recoverable from `receiptId` (`host:<item>:<kind>:<contractDigest>:<attempt>`). **Not** bound: artifact digest, owner identity, evaluation timestamp, artifact source identity. A receipt cannot be misassociated with another obligation — the kernel refuses `conditionId`/`requestRevision` mismatch and duplicate receipt ids.

Receipt: `.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01/w2-discriminator.txt`

## W4 — Existing / successor work, and the minimal justified successor

### W4.1 Existing-work inventory (disposition + production reachability)

| Work | Disposition | Production reachability |
| --- | --- | --- |
| TWL verification (`apps/vscode/src/sdk/task-work-ledger/host-verification.ts` + coordinator/ledger-tool + Elm kernel) | live | **production — the authority under test** |
| `ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01(-CORRECTION-01)` | closed | production admission scan + actionable refusal causes |
| `ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01(-CORRECTION-01)` | closed | production: malformed reserved syntax is never prose, never attestable; assurance is host-derived |
| `ACT-CLINEMM-TWL-DECOMPOSITION-GUIDANCE-01` | closed | production: the model is taught to express a **compound objective as separate child obligations** — the sanctioned conjunction route (guidance, not enforcement) |
| `ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01(-AMENDMENT-01)` | closed | production closure of TWL |
| HEP foundation (`ACT-CLINEMM-HEP-FOUNDATION-01(-CORRECTION-01)`) | `HEP_FOUNDATION_QUALIFIED_SHADOW_ONLY` | **shadow only**; CEL/`cel-js` 0.8.2 selected over CUE/Dhall; explicitly not production-ready |
| HEP production shadow (`ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01(-CORRECTION-01)`) | `HEP_PRODUCTION_SHADOW_ARTIFACT_READY` | shadow only; the incumbent stayed authoritative on all 79 witnesses. **Correction:** a CEL evaluator IS production-reachable in the shipped bundle through `sdk/packages/policy-host` (`@cline/policy-host`, a `workspace:*` dependency of `apps/vscode`) → `@marcbachmann/cel-js` 8.0.0, present in `apps/vscode/dist/extension.js`; it is a *different* authority from the HEP harness's `cel-js` 0.8.2 |
| Leamas evidence/acceptance (`leamas ledger evidence add/close/accept`) | live | durable Factory ledger authority; binds **declared** artifacts to criteria; never evaluates `exists:`/`structure:` predicates |
| Dhall / CUE / production CEL evaluator | none | none exists in the production extension source tree |
| `KNOW-R2-PRODUCTION-VERIFICATION-UNBOUND-01` | knowledge | concerns the R2 bounded-objective `verifyObjective` callback, not the TWL grammar — not a successor |

**No existing ACT introduces conjunctive verification conditions, and none addresses this incident** — this ACT is not a duplicate.

**Authority boundary (HEP vs TWL).** HEP evaluates *execution/retention policy* (shouldCompact, retention, scheduling) over typed host facts under **operator-approved packaged policies**, and is shadow-only with the incumbent authoritative. TWL verification evaluates *completed evidence* (did this artifact exist / contain these markers) for obligations **proposed by the acting agent**. Different authority, different operand, different failure semantics, and opposite authorship — they must not be merged merely because both could use predicates.

### W4.2 Bounded options

| Criterion | Option A — strict existing grammar (admission-side refusal) | Option B — typed predicate schema | Option C — reuse CEL | Option D — no implementation |
| --- | --- | --- | --- | --- |
| Correctness | PASS | PASS | PASS | **FAIL** (H04 reproduces) |
| Compatibility | PASS (single-artifact conditions unchanged) | needs migration | needs migration | — |
| Explicitness | PASS (conjunction = separate child obligations) | PASS | PASS | — |
| Authority | PASS | PASS | PASS | — |
| Provenance | PASS (receipt/conditionId/requestRevision binding untouched) | needs rework | needs rework | — |
| Security | PASS (no new evaluator) | PASS | PASS | — |
| Boundedness | PASS (string scan at admission) | PASS | depends on cost limits | — |
| Migration | PASS (no valid condition changes meaning) | new persisted type | new dependency + fact model | — |
| Complexity | **minimal** (one classifier branch, one refusal message) | new condition type + evaluator | different authority + new fact model + migration | — |
| Reuse | PASS (existing ONE admission scan, existing malformed class, existing refusal path) | new machinery | shadow-only dep outside the bundle | — |

Option C additionally conflicts with the ACT constraint that no new language runtime or dependency installation is authorized.

### W4.3 Terminal classification

**Outcome A — `VERIFICATION_AUTHORITY_DEFECT_REPRODUCED`, severity `P0`.**

- **Exact production seam:** `apps/vscode/src/sdk/task-work-ledger/host-verification.ts` → `parseMachineCheckableCondition` (line 674) / `verifyItemContract` (line 717), reached through `coordinator.ts verifyItem()` and settled by the Elm kernel's `consumeVerification`.
- **Minimal RED witness:** H04 — condition `exists:A|exists:B|exists:C`; all three intended artifacts absent; one agent-created artifact named `A|exists:B|exists:C`; host verdict `verified`, receipt `host:compound:artifact_exists:1c65a6cc0981f3771b7408d5:3`; obligation state `Verified`; parent's `attest_completion` committed and the ledger left with no outstanding items. Persisted as the passing characterization witness `apps/vscode/src/sdk/__tests__/task-work-ledger.verification-compound-condition.characterization01.test.ts`.
- **Actual authority transition:** `pending → awaiting_verification → Verified` (kernel `consumeVerification`, `VerdictVerified → Verified`), then parent completion authorized.
- **Proven cause:** the machine-checkable grammar is closed and has no composition, yet the parser accepts a compound-looking `exists:` operand as one **literal** artifact path; admission validates only that the artifact is observable, not that the operand is a single predicate; and the evaluator certifies the presence of that literal path.
- **Smallest bounded successor repair:** **Option A** — extend the ONE admission classifier so an `exists:`/`structure:` operand containing a **repeated reserved prefix token** is classified `malformed_machine_condition` and refused through the existing malformed refusal path; the refusal message points at `TWL_MACHINE_CONDITION_SYNTAX` and at the sanctioned conjunction route (separate child obligations via `propose_breakdown`). The anchor is the repeated *prefix*, never the `|` character, so a legitimate pipe-bearing filename stays valid. The evaluator, receipt shape, kernel transitions and assurance derivation are untouched.
- **Explicit acceptance invariant:** a verification condition whose operand contains more than one reserved predicate prefix can never reach a `verified` verdict or an obligation state of `Verified`, while every existing single-artifact condition — including one whose filename contains `|` — keeps its current meaning, and the historical evidence tree stays byte-for-byte untouched.

Receipt: `.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01/w4-existing-work-and-options.txt`

## W5 — Explicit answers

1. **Was compound syntax ever supported?** No. The grammar has only ever been `exists:<path>` and `structure:<path>:<markers>` (`host-verification.ts:674-708`). No conjunction, disjunction, parentheses or escaping has ever existed, and no ACT introduced one.
2. **Why was the condition admitted?** Because it is grammatically **well formed**: one reserved prefix plus a non-empty operand. The admission scan (`coordinator.ts findInadmissibleConditions`) checks only two things — reserved-prefix + failing grammar (malformed) and observability of the named artifact (inadmissible). A compound-looking string passes both, because the parser treats everything after the first prefix as one literal path.
3. **What did the host actually verify?** That one file named `A|exists:B|exists:C` existed inside an authorized observation root. An **existence fact only** — not the existence of `A`, `B` and `C`, and not any content, digest or source identity.
4. **Could a nonexistent intended artifact still contribute to a host-verified obligation?** **Yes** — demonstrated by H04.
5. **Could parent completion be authorized incorrectly?** **Yes** — demonstrated end-to-end: the wrongly-verified child satisfied the parent's mandatory-child contract and the parent's `attest_completion` committed, leaving the ledger with no outstanding items.
6. **Is the historical workaround still effective?** **Yes.** The same literal-file technique still produces a `verified` receipt at current HEAD (H04). The historical artifact is preserved frozen.
7. **Has another ACT already repaired this?** **No.** TWL-VERIFICATION-ADMISSIBILITY-01 and TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 repaired *admissibility* and *malformed-vs-prose* semantics; neither rejects a compound-looking operand. HEP is shadow-only and governs a different authority. TWL-DECOMPOSITION-GUIDANCE-01 teaches the sanctioned conjunction route but does not enforce it.
8. **Can strict validation solve it without a new language?** **Yes** — Option A: reject an operand containing a repeated reserved prefix token at the existing admission scan, reusing the existing `malformed_machine_condition` class and refusal path.
9. **Should TWL reuse existing CEL or HEP infrastructure?** **No.** A CEL evaluator *is* already production-reachable in the shipped bundle via `@cline/policy-host` → `@marcbachmann/cel-js` 8.0.0 (so no new dependency would be needed), but that host governs a **different authority** — execution/retention policy over typed host facts under operator-approved packaged policies, not completed-evidence verification for agent-proposed obligations. Reusing it would still require a new fact model, a new admission contract and a migration of every committed condition string, and it would merge two distinct authorities — cost and risk beyond the demonstrated defect.
10. **What is the smallest executable successor?** Option A as specified in W4.3: one classifier branch in the existing ONE admission scan + one actionable refusal message + the model-visible statement that conjunction is expressed as separate child obligations. No new language, no new dependency, no evaluator change, no migration.

**No production semantic change was made by this ACT.** The only source-tree addition is the passing characterization witness
`apps/vscode/src/sdk/__tests__/task-work-ledger.verification-compound-condition.characterization01.test.ts`, which asserts today's observed behaviour and asserts nothing about repair. No file under `apps/vscode/src/sdk/task-work-ledger/` or `apps/vscode/elm/` was modified, and the historical evidence tree is untouched.

**Correction (post-observation, before terminal close).** An initial draft of this record stated that the CEL runtime is "outside the extension bundle". The held terminal observation of the repository-wide `cel-js` search, followed by a direct bundle check, showed that `sdk/packages/policy-host` (`@cline/policy-host`, a `workspace:*` dependency of `apps/vscode`) depends on `@marcbachmann/cel-js` 8.0.0 and that `apps/vscode/dist/extension.js` contains that module — so a CEL evaluator **is** production-reachable in the shipped bundle. The corrected facts are recorded in W4.1/W4.2 and in answer 9. This correction changes the **cost** half of the Option C assessment (no new dependency installation would be required); it does **not** change the **verdict** (the policy host is a different authority, is not a completed-evidence verifier, and reusing it would still require a new fact model, a new admission contract and a migration of every committed condition string), and it does **not** change the terminal classification (Outcome A, P0) or the recommended successor (Option A).
