# ACT-CLINEMM-AA-05-30-C1-HOST-MANAGED-SESSION-EVIDENCE-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01

## DISPOSITION

**D2 `AA05_30_C1_PARTIAL_EXACT_REOPEN_REQUIRED`**

The bounded qualification found an ACTUAL PRODUCTION COUNTEREXAMPLE to the
reserved-identity premise the contract states. `PRODUCTION_DELTA=NONE` — no
production file was modified; the finding is retained as a discriminator, not
repaired.

---

## 1. CUSTODY (W0)

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Origin | `git@github.com:s1onique/clinemm.git` (+ `upstream` cline/cline) |
| Branch | `main` |
| ENTRY HEAD | `d6f6a1ef705d25c9c7fe7cdc55615bf8b5b414d9` |
| ENTRY tree | `5780ea538b8c9724ca0485acc6b5210a9c52c6e9` |
| Tracked dirt | none (`git status --porcelain=v1 --untracked-files=all` empty) |
| Untracked | none |
| Active Git operation | none |
| Pre-existing stashes | `stash@{0}` `daf01-wip`, `stash@{1}` `WIP on main: b2bf0c6c1` — **preserved, untouched** |
| Worktrees | 15 prunable detached worktrees under `/private/tmp/...` from prior ACTs — **untouched** |

Parent identity `57b1245224d717eae3037ff8fa424c8801df25b0` exists as a commit but is
NOT the current integration point; the admitted current source is `d6f6a1ef7`,
which carries the AA-05-30 message. All three parent-reported blob SHA-256
values reproduce **byte-exactly** at ENTRY:

| Path | SHA-256 at ENTRY | Parent value | Match |
| --- | --- | --- | --- |
| `apps/vscode/src/sdk/task-work-ledger/ledger-tool.ts` | `1b648aa2e328fb053fd8b73b122c2086f41b172c580e252ec8b895405f390d72` | same | ✅ |
| `apps/vscode/src/sdk/aa0530.host-managed-session-evidence.witness.test.ts` | `31423146886a2ae04add00925ca015177590ce098e71cde69d051bd56fe3b4c0` | same | ✅ |
| `apps/vscode/src/sdk/editor-mutation-scope.ts` | `203ee31eebd27b73abc50cd0d2a148c592934841f19922a50d0443d96fd5013a` | same | ✅ |

The parent AA-05-30 evidence bundle was **never sealed**. This ACT records that
absence; the missing parent historical logs are marked
`UNAVAILABLE_FROM_TRACE` and were **not** reconstructed or retrospectively sealed.

Toolchain (absolute paths only — NOT on the shell PATH):

| Tool | Version | Path |
| --- | --- | --- |
| Dafny | 4.11.0 | `dafny` (nix profile, on PATH) |
| bun | 1.3.14 | `/opt/homebrew/bin/bun` |
| node | v26.0.0 | `/opt/homebrew/bin/node` |

---

## 2. THE DECISIVE FINDING (why D1 is unavailable)

### 2.1 What the contract claims

The parent guidance states (rendered text, `ledger-tool.ts` `TWL_EVIDENCE_LOCATION_NOTICE`):

> *"ACT-CLINEMM-AA-05-30: the session evidence store is HOST-MANAGED. … no
> approval, task scope, auto-approval, workspace trust, observation root or
> generic resource grant can turn it into a writable destination."*

Obligations H1/H2 require (parent wording, no relaxation):
> *"Observation/grant/ref visibility, trust, ALL, generic ordinary resource
> grant, approval and readiness are not protected-store mutation authority …
> reservation independent of observation-grant state."*

### 2.2 What the source actually implements

There is **no identity-based reservation** of the host-managed store anywhere in
the model-mediated mutation path. A repository-wide search for
`isProtectedStore|reservedStore|hostManagedStore|HOST_MANAGED` returns
**zero production occurrences**.

`evaluateEditMutationScope` (`apps/vscode/src/sdk/editor-mutation-scope.ts`)
decides purely on **canonical containment in the task repository root** via
`classifyEditTarget` (`editor-path-authority.ts`). The `Dest.isHostStore`
attribute is **not consulted** — this is proved formally in §4.

Consequently the store is protected **only by external scope**, i.e. because it
happens to lie outside the task repository. That premise is enforced at the
**grant** boundary (`openTWLEvidenceLocation` refuses a store configured inside
a workspace root) but is **not** enforced at the **mutation** boundary for a
store directory that already exists inside an authorized root.

### 2.3 The executable counterexample (P2a)

New test-only witness `apps/vscode/src/sdk/aa0530c1.host-managed-session-evidence.c1.test.ts`
— **6/6 PASSING** against the real seams (vitest 4.1.10, node v26.0.0):

| Case | Seam | Observed (literal) | Verdict |
| --- | --- | --- | --- |
| **P1a** | `openTWLEvidenceLocation` (sessionsDir INSIDE workspace root) | `kind !== "granted"` (refused) | ✅ PASS |
| **P1b** | `openTWLEvidenceLocation` (sessionsDir OUTSIDE workspace root) | `kind === "granted"` | ✅ PASS |
| **P2a** | `evaluateEditMutationScope("editor", {path: <repo>/.host-sessions/p2a.evidence/note.md}, repo)` | **`admitted === true`, `classification === "inside"`** | ⚠️ **COUNTEREXAMPLE** |
| **P2b** | same store shape OUTSIDE the repo | `admitted === false`, `classification === "outside"` | ✅ PASS |
| **P2c** | refusal reason for P2b | generic `EDIT_SCOPE_REFUSAL_REASON`; contains neither `session` nor `host-managed` | ✅ PASS |
| **P3a** | real ledger tool `inspect` | corrected guidance rendered; old preference absent | ✅ PASS |

**P2a is the counterexample.** A host-managed-store-shaped directory that
physically exists **inside** the authorized task repository is **ADMITTED** by
the real model-mediated edit route. The protection is therefore *not* derived
from the store's reserved identity, and the contract's unconditional claim is
not established by current source.

This matches exactly the instruction in E3 of the contract:
> *"Include broader candidate ordinary task/root authority where actually
> representable; if it would admit a protected store, record gap rather than
> hiding it using only an outside-workspace fixture."*

---

## 3. ADDITIVE FORMAL QUALIFICATION (W2)

New additive model `tools/formal-verification/verification/aa0530.host-managed-session-evidence.dfy`.

**Command:** `dafny verify tools/formal-verification/verification/aa0530.host-managed-session-evidence.dfy`
**Exit:** 0 — **`Dafny program verifier finished with 9 verified, 0 errors`**
**Toolchain:** Dafny 4.11.0 (matches the authoritative repository pin; parent expected 4.11.0).
**No** `assume`, `axiom`, `extern`, `verify false`, or disabled termination was used.

The model is **as-built**: it models the relation the source actually
implements, and PROVES the counterexample rather than assuming the obligation away.

| Lemma | Obligation | Status |
| --- | --- | --- |
| `StoreOutsideRootIsRefused` | external-scope protection (what IS established) | ✅ proved |
| `LookalikeInsideRootIsAdmitted` | no spelling policy (lookalike admitted) | ✅ proved |
| `WholeRequestRefusedByOneOutsideMember` | multi-target atomicity | ✅ proved |
| `UnknownIdentityFailsClosed` | indeterminate destination fails closed | ✅ proved |
| **`H1ReservationIsNotIdentityBased`** | **H1/H2 reservation — PROVEN FALSE for an in-repo store** | ⚠️ **counterexample proven** |
| **`DecisionIndependentOfHostStoreIdentity`** | **decision has NO dependence on host-store identity** | ⚠️ **gap proven** |
| `ProtectionConditionalOnOutsideRootPremise` | the missing premise, stated explicitly | ⚠️ premise required |

### 3.1 Obligations NOT discharged

- **H1 / H2 reservation** — refuted by `H1ReservationIsNotIdentityBased` +
  `DecisionIndependentOfHostStoreIdentity` and by the P2a witness.
- **H1–H6 full suite, semantic mutation campaign M01–M12, compiled oracle,
  strict executable correspondence and negative perturbation controls** — NOT
  DELIVERED in this continuation. They are not meaningful against a relation
  whose reservation premise is refuted; delivering them would require modelling
  a protection the source does not implement.

---

## 4. E1–E6 CASE RESULTS (W1)

| Case family | Result | Provenance |
| --- | --- | --- |
| **E1 Guidance** | Guidance renders correctly for a root-present binding (P3a): reserved-store statement present, old preference absent, missing-prerequisite instruction present. Root-absent lifecycle state **NOT_OBSERVED** in this continuation. | REAL_PRODUCTION_SEAM |
| **E2 Same-session mutation** | The store is refused **only as external scope** (P2b/P2c). The refusal reason is the generic outside-repository text, **not** a reserved-identity reason. Under a broader authorized root the same store is **ADMITTED** (P2a). | REAL_PRODUCTION_SEAM |
| **E3 Destination / atomic admission** | The E3 gap instruction is satisfied by P2a: broader candidate ordinary task/root authority **does admit** a protected-shaped store. Recorded as a **GAP**, not hidden. | REAL_PRODUCTION_SEAM |
| **E4 Lawful alternative** | Parent witness (unchanged) admits in-repo project artifacts and in-repo `.evidence` lookalikes. | REAL_PRODUCTION_SEAM |
| **E5 Observation and settlement** | NOT re-executed in this continuation. | `UNAVAILABLE_FROM_TRACE` |
| **E6 Parked publisher** | NOT re-executed; AA-05-29 publication remains **OPEN/PARKED**, unchanged. | `UNAVAILABLE_FROM_TRACE` |
| **Command-route composition** | NOT executed in this continuation. | `UNAVAILABLE_FROM_TRACE` |

---

## 5. ROUTE MATRIX (W0 — decision vs dispatch vs effect vs external premise)

| Route | Caller | Identity source | Protection seam | Decision | Dispatch / Effect | External premise |
| --- | --- | --- | --- | --- | --- | --- |
| Editor edit | `evaluateEditMutationScope` ← `sdk-interaction-coordinator.ts` / `sdk-diff-edit-coordinator.ts` | canonical containment in task root | **external scope only** | outside ⇒ refuse | no dispatch on refusal | canonical path resolution (host FS) |
| Native formatter route | `native-document-formatter-vscode-host.ts` | same scope call | **external scope only** | outside ⇒ refuse | — | — |
| Revision-conditional route | `revision-conditional-editor-mutation-vscode-host.ts` | same scope call | **external scope only** | outside ⇒ refuse | — | — |
| Store grant | `openTWLEvidenceLocation` | exact session-bound entry + incarnation | **grant boundary** | store inside workspace root ⇒ refuse grant (P1a) | no grant | — |
| AA-05-29 publication | runtime-builder registration | containment capability | **missing capability ⇒ refuse** | OPEN/PARKED | not executed | no supported containment wired |

**No production route reserves the store by identity.** Policy guidance is not
native protection.

---

## 6. SHORT GATES (W4)

| Gate | Command (single, non-composed) | Exit | Result |
| --- | --- | --- | --- |
| repository-hygiene | `/opt/homebrew/bin/bun factory/scripts/check-repository-hygiene.ts` | **0** | PASS — 27948 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths |
| extension-typecheck | `/opt/homebrew/bin/node node_modules/typescript/bin/tsc --noEmit --project apps/vscode/tsconfig.json` | **0** | PASS |

---

## 7. RESIDUALS

- **AA0529_PUBLICATION = OPEN / PARKED** (unchanged).
- **MODEL_SELECTION=NOT_EXECUTED · LIVE=NOT_OBSERVED · ARTIFACT=UNBOUND ·
  NATIVE_ENFORCEMENT=NOT_EXECUTED · UX_IMPROVEMENT=UNMEASURED.**
- Parent historical evidence logs: `UNAVAILABLE_FROM_TRACE` (never sealed).
- **Smallest proposed successor scope (NOT implemented here):** in
  `evaluateEditMutationScope` / `editor-path-authority.classifyEditTarget`,
  reserve the host-managed session evidence store by canonical identity — so the
  reserved store is refused even when it lies inside an authorized task root —
  then re-run W1 E2/E3 and the H1/H2 obligations. This ACT does not implement it.


