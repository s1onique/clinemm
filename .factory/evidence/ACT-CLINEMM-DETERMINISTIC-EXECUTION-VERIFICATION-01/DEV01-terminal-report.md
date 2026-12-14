# DEV-01 / W6–W7 — Capability classification, DEV-02 contract, terminal disposition

ACT: `ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01` (DEV-01, provisional)
Epic (proposed, NOT registered): `EPIC-CLINEMM-VERIFIED-EXECUTION-01`
ENTRY_HEAD `4a349f02b47758d9d37ced143ff666e461571442` / tree `1d4a7a4665e71c6222a430487c95275185285c8c`

## 1. Executed evidence base

| Run | Scope | Result |
| --- | --- | --- |
| R1 | executable-qualification {trust-boundary01, consumer01, producer01, runtime-composition01} | **4 files / 17 tests passed**, exit 0, 54.45 s |
| R2 | executable-qualification adversarial02 | **1 file / 3 tests passed**, exit 0, 4.08 s |
| R3 | qualification-authority-separation01.qas01, local-working-copy-qualification01.lqs01, local-qualification-consumption01.lqai01.w4, local-qualification-freshness01.lqs01c1 | **4 files / 43 tests passed**, exit 0, 8.08 s |

**Total: 9 files / 63 tests passed, 0 failures.** Receipts in `w5-receipts/`.

R3 witnesses that matter for classification:

* `lqs01` **C01 REAL_PASS** — *"a real host-authorized check passes in the incumbent working copy"* (1023 ms).
* `lqs01` **C08 STALE_EVIDENCE_REJECTION** — *"a pass is rejected after the source subject advances"*.
* `lqs01` **C09 TERMINAL_LIFECYCLE** — *"a deadline-terminated check is non-PASS and leaves no orphaned job"*.
* `lqai01.w4` **D01 GENUINE_PASS** — *"a real local pass moves the kernel qualification status"*.
* `lqai01.w4` **D05 FABRICATED_RECEIPT** — *"a hand-built receipt establishes nothing"*.
* `lqai01.w4` **D06 UNBOUND_BINDING** — *"a look-alike binding carries no authority"*.
* `lqai01.w4` **D07 ORDINARY_TASK** — *"no binding exists and the status stays not_required"*.
* `lqai01.w4` **D08 PERMITS_COMPLETION** — *"the kernel holds completion until the genuine pass is consumed"*.
* `qas01` — the capability/requirement separation of DQDA-01 → QAS-01 W2 is behaviourally sound.

## 2. Capability inventory (mandated vocabulary)

| Capability | Classification | Basis |
| --- | --- | --- |
| Obligation registration and the model-facing settlement surface | `PRESENT_QUALIFIED` | Exercised live by this very session's ledger operations; plus incumbent suites |
| Qualification capability vs task requirement separation (DQDA-01 → QAS-01 W2) | `PRESENT_QUALIFIED` | **R3/qas01 passed**; `activation-policy.ts:154-185`, `:587-618` |
| Per-obligation machine-condition settlement (`exists:` / `structure:`) | `PRESENT_UNQUALIFIED` | Implemented and prior-ACT qualified (`ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01`, 107 tests) — but those receipts are bound to SUBJECT_HEAD `e6060e4963fe…`, **not** to `4a349f02b477…`, and were not re-run here |
| Executable predicate production + condition-bound consumption | `PRESENT_QUALIFIED` | **R1/R2 passed** (AC-01…AC-06, AC-08, AC-10) |
| Positive executable qualification for ordinary work | `PRESENT_BUT_NOT_CONNECTED` | Wired at `session-host.ts:2691-2710` but admitted only under `TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE` with an in-process, session-scoped demonstration (`predicate.ts:562-569`; `session-host.ts:518/524/2678-2686/4040-4042`) |
| Local working-copy executable qualification (task-level) | `PRESENT_QUALIFIED` | **R3 passed** — real check in the incumbent working copy, connected to `taskWorkLedgerCompletionGate` |
| **Obligation-scoped executed verification** (one executed check settling ONE item) | **`ABSENT`** | The local receipt/consumption carries no obligation identity (`local-working-copy-qualification.ts` has no `itemId` in its receipt or consumption inputs); D01/D08 settle the **task** `qualificationStatus`, not an item |
| Worktree-bound ("dirty tree as it stands") subject identity | `ABSENT` | W4.2 — subjects are a closed fixture set or an exact committed tree |
| Consumer for the committed-subject producer (CSQ-02B) | `ABSENT` | CSQ-02A issues `AUTHORITATIVE_QUALIFICATION_CREDIT_ISSUED=NO` and leaves the consumer as future work |
| Duplicate-delivery isolation for the same obligation | `PRESENT_UNQUALIFIED` | AC-09 partial — only cross-task replay was witnessed |
| Distinct pure adjudication of evidence applicability (the Elm candidate) | `ABSENT` | The applicability decision lives in the async TypeScript consumer; the kernel owns only the transition |
| Installed-runtime (VSIX) behaviour | `LIVE_UNOBSERVABLE` | No VSIX build/launch authorized in this ACT |
| Blocking authority defect | **none** | EQI-03 was corrected in place (EQI-03C1) and superseded by DQDA-01 → QAS-01 W2 |

## 3. The missing seam (isolated)

Everything needed to *execute* an independent predicate, *bind it to a subject*,
*reject fabricated/stale/unbound evidence* and *settle a task* already exists and
is executably qualified (R3). What does **not** exist is the join between the
lesson and the unit of work:

```
executed, subject-bound, freshness-checked receipt   ← EXISTS (R3: lqs01 C01/C08, lqai01.w4 D01/D05/D06)
                    │
                    ▼
        settle ONE engineering obligation            ← DOES NOT EXIST
```

The local working-copy authority settles the **task's** `qualificationStatus`
(`lqai01.w4` D01/D08). The per-obligation settlement transition exists but accepts
only **host artifact observations** (`coordinator.consumeVerification(..., "host_observation", ...)`).
Neither path today lets *one executed check* settle *one item*.

That is a **join**, not a subsystem: both endpoints are incumbent, qualified
production authority. This is precisely why the disposition is
`VERIFICATION_MISSING_SEAM_ISOLATED` rather than a call for new infrastructure.

## 4. Bounded DEV-02 implementation contract

**Objective (as already fixed for DEV-02).** An independently executed,
subject-bound verification predicate authorizes settlement of an individual
engineering obligation through the existing production authority.

**Smallest necessary change — connect, do not build.**

1. **Bind an existing authorized check to an obligation.** Reuse
   `TWLAuthorizedLocalCheck` / `declareAuthorizedLocalCheck`
   (`local-working-copy-qualification.ts:105-176`) and let the HOST declare that a
   specific check is the authorized predicate for a specific committed
   obligation's condition — at admission, from host input, never from a model
   proposal (same pattern as `coordinator.ts:608-612`).
2. **Reuse the existing execution.** `runLocalWorkingCopyQualification`
   (`:819`) already runs the check through the incumbent `CommandJobManager` in the
   existing working copy, computes the subject identity, and rejects stale evidence.
   No new executor, no new snapshot mechanism.
3. **Settle the item, not the task.** Route the genuine receipt through the
   existing per-obligation settlement (`coordinator.consumeVerification`) so the
   obligation — not `qualificationStatus` — becomes satisfied. Reuse the existing
   receipt identity + `conditionId` + `requestRevision` binding; add no protocol
   field until a witness proves one is unavoidable.
4. **Keep the adjudication decision separate from execution.** Extract the
   applicability decision as a pure function over
   `(requirement, current subject, obligation, trusted receipt)` so the host
   establishes facts and a single deterministic authority decides what those facts
   permit. This is the *only* place Elm is a candidate, and only if DEV-02 shows the
   decision is genuinely separable from the async consumer.
5. **Preserve conservation.** `lqai01.w4` D07 and `runtime-composition01` E already
   witness that ordinary/legacy obligations stay `not_required`; DEV-02 must keep
   that green.

**Mandatory negative controls** (from the DEV-02 brief, each must be rejected):
authorized failing receipt, fabricated passing receipt, wrong obligation, wrong
subject, wrong predicate, unexecuted verification, cancelled verification,
unauthorized producer, and duplicate delivery → no duplicate settlement. The
positive control is one authorized passing receipt → accepted.

**Explicit non-goals for DEV-02:** no new verification framework, scheduler or
ledger; no receipt-schema expansion; no universal predicate DSL; no verification
cache; no Leamas integration; no changes to unrelated lifecycle authorities.

## 5. Terminal disposition

**`VERIFICATION_MISSING_SEAM_ISOLATED`**

Justification against the other three dispositions:

| Rejected disposition | Why it does not apply |
| --- | --- |
| `VERIFICATION_VERTICAL_SLICE_ALREADY_AVAILABLE` | The composed slice cannot qualify an arbitrary engineering obligation: executed qualification is task-scoped, the per-obligation transition accepts only artifact observations, and the positive fixture predicate is admitted only inside the experimental profile |
| `VERIFICATION_AUTHORITY_PREREQUISITE_BLOCKED` | No authority defect was found. EQI-03 was corrected in place (EQI-03C1) and its capability/requirement conflation superseded by DQDA-01 → QAS-01 W2, which R3/qas01 executed green. The experimental-profile gate is a deliberate containment decision (`TWL_EXECUTION_CONTAINMENT_ASSURANCE`), not a defect |
| `CAPTURE_INSUFFICIENT` | The production boundary WAS established with executable evidence: 9 files / 63 tests across three runs, plus a boundary-by-boundary trace with owner, interface, authority, identity inputs and tests for each |

## 6. W7 — Gates and delivery

| Gate | Status |
| --- | --- |
| `bun run test:vitest` (R1/R2/R3) | **63/63 passed, exit 0** |
| `leamas ledger validate` | **PASSED** (re-checked after evidence creation) |
| `ledger-render-board.sh --check` | **OK — no drift** |
| Protected stash `stash@{0} SEP01-baseline-vscode` | **preserved, untouched** |
| Production source changes | **NONE** — this ACT is reconnaissance only; no `typecheck`/`lint` delta is implied |
| VSIX build / install / GUI launch | **not performed** (operator-only, not authorized) |
| Committed evidence | `.factory/evidence/ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-01/` (4 documents + 3 terminal receipts) |

## 7. Honest evidence classification

| Class | What this ACT actually produced |
| --- | --- |
| **Actual execution** | YES — three real `vitest` runs, 63 tests, exit 0, receipts retained |
| **Measured behaviour on the real production seam** | YES — via the incumbent `CommandJobManager`, producer/consumer modules and Elm kernel |
| **Synthetic fixture** | YES — every executable witness evaluates the predicate's own `eqi03.*` fixture or a host-declared local check; none evaluates an arbitrary repository obligation |
| **Structural / source-only** | YES — the W1–W4 chain trace and the EQI-03/DQDA/CSQ determination |
| **Live model behaviour** | NO — deterministic test-driven activation only |
| **Installed-runtime (VSIX) qualification** | NO — `LIVE_UNOBSERVABLE` |
| **Canonical ledger lifecycle** | NO — DEV-01/DEV-02 and the epic are not canonical ledger items |

DEV-02 is therefore **authorized in scope** by this reconnaissance and remains
**HELD** on operator instruction, as the brief specifies.
