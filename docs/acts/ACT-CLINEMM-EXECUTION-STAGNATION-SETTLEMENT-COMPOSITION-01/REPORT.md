# ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — REPORT

**ENTRY_HEAD:** `14897bff9b49af2c702969d5303d6064a4aefc20`
**BRANCH:** `main`
**PRIMARY_DISPOSITION:** `INCUMBENT_STAGNATION_BEHAVIOR_CORRECT`
**HISTORICAL_CAUSALITY:** `CAPTURE_INSUFFICIENT`
**LIVE_QUALIFICATION:** `NOT_EXECUTED`
**PRODUCTION_DELTA:** `NONE`

---

## 1. The headline

The CE-01 incident was diagnosed against its own retained archive and then
reproduced against the **real** production seam. The result is **not** the one
the incident narrative proposed, and it is **not** a false-positive finding
either:

> **The stagnation detector did exactly what the configured policy says. The
> root's completion condition was not "missing" in the defective sense — it was
> ABSENT BY DESIGN. The coordinating root was a SEMANTIC obligation, the host
> answered `unavailable` because a semantic claim is never host-verifiable,
> and the authorized settlement route (`request_verification` then
> `attest_completion`) existed, was reachable, committed successfully in the
> production-seam witness, and was advertised to the model in the model-visible
> intents line.**

Every competing explanation named by the ACT was discriminated against the real
production seam. The one explanation the ACT explicitly warned against — *"do
not assume that the execution stagnation detector is defective merely because
it initiated the stop"* — is the one the evidence supports.

**No production repair is justified, and none was made.** The incumbent
policy (`unproductiveRoundThreshold: 5`, `maxRecoveryInstructions: 2`,
`maxTotalRecoveryInstructions: 4`, `enabled: true`) is preserved exactly.

---

## 2. The incident, verified against its own archive

Archive: `clinemm-incident-manual-incident-mxftxzg1-1-hhky12.zip`
(`~/Downloads`, extracted to `/tmp/essc01_incident`, 24 files).

### 2.1 What the archive confirms

| Reported observation | Archive finding |
|---|---|
| Installed version `4.1.26-7ea8b4413` | **CONFIRMED** — `build-identity.json` `extensionVersion`, `sourceHead 7ea8b44130a81ffa320c491a63c9411e902f7bfc` |
| Model MiniMax M3 | **CONFIRMED** — the abort record carries `providerId: "minimax"`, `modelId: "MiniMax-M3"` |
| Abort event | **CONFIRMED EXACTLY** — `evidence-model-behavior-trace.jsonl` seq 4144, `2026-12-09T07:46:40.093Z`, iteration 245, `sessionId 1796800502884_7og4v`, `runId run_-sw1N36u`, payload `{ abortOrigin: "runtime_controlled_stop", stopAuthority: "terminal_authority", stopReason: "execution_stagnation_recovery_exhausted" }` |
| Five of six obligations verified, root outstanding | **CONSISTENT** — `summary.json` `observedCommittedPhases: ["resumable"]`, `completionCommitted: UNOBSERVED` |
| Root semantic verification returned `unavailable` | **CONSISTENT** — the archive carries no per-item verification receipt; see 2.2 |
| Observation capacity not exhausted | **CONFIRMED** — `evidence-observation-capacity.jsonl` reports no exhaustion |
| Abort near iteration 245 | **CONFIRMED** — the abort record's `iteration` is 245 |

### 2.2 What the archive CANNOT establish

The archive **self-classifies** its evidence as `CAPTURE_INSUFFICIENT`
(`summary.json` → `evidence.classification`), with `recordLoss.established:
true` and 653 records dropped by the incident's own snapshot byte bound;
22 further sources reported record loss.

Concretely, the retained trace carries `tool_start` / `tool_finish` /
`model_request_*` / `edit_*` events but **no per-round productivity verdict
and no recovery-injection accounting**. So the two facts that would decide
historical causality are not observable:

- the per-round classification of the incident run's final rounds, and
- the number of recovery instructions consumed in the final episode.

The final five rounds (`tool_finish` at iterations 241–245) each report
`outcome: "success"`, `executionInvoked: true`, `toolCategory` `"other"` or
`"command"`. That is exactly the shape the ACT's invariant **I5** names as
*NOT* establishing progress on its own — a successful tool invocation.

**The archive cannot, by itself, distinguish "the detector correctly counted
rounds that produced no authoritative semantic advance" from "the detector
misclassified a real advance".** That discrimination is supplied by the
production-seam witness (section 3), not by the archive.

### 2.3 The archive's own limits are the reason for `CAPTURE_INSUFFICIENT`

`summary.json` records `reconciliation: { registered: 0, resolved: 0,
exhausted: 0, unknown: 0 }` and `observedPhase: UNOBSERVED`. The historical
attribution of the FINAL stop is therefore **not established**. The ACT
anticipates exactly this and permits closing as `CAPTURE_INSUFFICIENT`; the
production-seam evidence, however, establishes the **behavioural** verdict
independently, which is what makes `INCUMBENT_STAGNATION_BEHAVIOR_CORRECT` the
primary disposition rather than `CAPTURE_INSUFFICIENT`.

---

## 3. W2 — the production-seam reproduction

Witness: `apps/vscode/src/sdk/__tests__/execution-stagnation-settlement-composition01.essc01.production-seam.test.ts`

**What is real:** the REAL compiled Elm kernel
(`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the
PRODUCTION coordinator, the PRODUCTION durable sidecar, the PRODUCTION session
binding, the PRODUCTION stagnation classifier (`@cline/shared`) and the
PRODUCTION policy object (`PRODUCTION_EXECUTION_STAGNATION_POLICY`).

**What is substituted:** the MODEL TRANSPORT (the model never runs) and the
ledger's DURABLE location (a temp dir). The ledger, the committed state, the
kernel's admissibility guards, the recovery accounting and the terminal
decision are **not** mocked.

**Evidence class:** `SYNTHETIC_REAL_PRODUCTION_SEAM`.

### 3.1 The incident-shaped ledger

`completionCondition: null` is the decisive input. The coordinating root then
has **no machine-checkable condition**, so:

- `Domain.elm` `conditionIdFor Nothing` gives it the literal condition
  identity **`"cond:none"`**;
- `host-verification.ts` `contractForItem` classifies it as a
  **`semantic_claim`** ("no authorized completion condition for root");
- `session-host.ts` derives `rootAssurance = TWL_ASSURANCE_SEMANTIC_ATTESTATION`
  (the semantic-attestation policy is in force);
- `verifyItemContract` answers a semantic claim **`unavailable`** — never
  `verified`.

Its two mandatory children are SEMANTIC obligations, settled through the
incumbent DSR-01 two-step route (`request_verification` then
`attest_completion` with an evidence-backed account).

### 3.2 The results (7 passed / 0 failed, 217 ms)

| Witness | Established |
|---|---|
| **RED-A** semantic root shape | `root.conditionId === "cond:none"`; `root.verificationCondition === null`; `root.assuranceRequirement === "semantic_attestation"`; both children `state === "attested"` (receipts conserved) |
| **RED-A** the host cannot decide it | `lastItemObservation("root").verdict === "unavailable"`; `root.state === "awaiting_verification"`, **not** `"verified"` |
| **RED-A** the root IS reachable | after `request_verification`, `attest_completion` **commits** and `root.state === "attested"` |
| **RED-B** advance is progress | a settlement round that advances the root → classifier `"none"`, terminal decision `"continue"` |
| **RED-B** no advance is not progress | repeated rounds with no authoritative advance → the streak advances (2), classifier `"none"` |
| **RED-C** genuine loop | 40 unproductive rounds consume ≤ `maxTotalRecoveryInstructions` and ≤ `maxRecoveryInstructions` per episode; the terminal authority still returns `"terminate"` |
| **RED-D** global budget | the episode counter resets to 0 on progress; `runInstructionsInjected` is preserved — the absolute ceiling is never replenished |

### 3.3 The first run's two failures were MY assertions, not production defects

Run 1 was **5 passed / 2 failed**. Both failures were the witness's own
assertions being wrong about the production seam:

1. `lastItemObservation` returned `undefined` because the witness used the bare
   kernel transition `requestVerification` (which opens the request only)
   instead of the PRODUCTION `binding.verifyItem()` (which opens the request
   **and** evaluates the host contract and retains the verdict).
2. `unproductiveRounds` was `0` after five inspected rounds because
   `applyExecutionStagnationDecision` **resets the streak on injection**
   (production semantics: the next injection needs a FRESH streak). The
   correct measure of the episode is the injection count and the absolute
   ceiling.

Both were corrected against the production source. **No production code was
changed to make a witness pass.**

### 3.4 The causal discrimination

The smallest relevant fact was varied while everything else was held constant:

| Variation | Outcome |
|---|---|
| Root's condition **absent by design** (semantic) | host answers `unavailable`; the root is still reachable and the attestation **commits** |
| A round that **advances** the root | recognized as progress → `"continue"` |
| A round that makes **no** authoritative advance | no artificial progress → streak advances, genuine loop still stops |

A fabricated classifier that labelled every settlement action as progress would
**not** have produced this split: the RED-B pair distinguishes the advancing
round from the non-advancing one on the production classifier's own verdicts.

### 3.5 An independent LIVE observation of the same shape

During this ACT the acting session's own Task Work Ledger rendered its active
objective for its own coordinating root:

```
Active item: root
Done when: no machine-checkable condition was authorized for this item;
            completion requires an evidence-backed attestation (semantic_attestation).
Intents (ONE task_work_ledger call each; ...): checkpoint; request_verification;
            attest_completion; report_blocker; select; inspect {complete:true}
```

This is a **live instance of the exact CE-01 shape**: a coordinating root that
is still outstanding, has **no** machine-checkable condition, is discharged by
evidence-backed model attestation, and whose lawful two-step settlement route
is **advertised in the model-visible intents line**. It corroborates the
production-seam witness from a second, independent direction.

---

## 4. Answers to the ACT's questions

**Q1 — Stop authority.** `terminal_authority`, from the production terminal
authority at `apps/vscode/src/sdk/cline-session-factory.ts:2021`, which
consumes `decideExecutionStagnationTermination(observation,
PRODUCTION_EXECUTION_STAGNATION_POLICY)` — i.e. the decision WAS derived from
the configured stagnation policy. The runtime's own seam
(`agent-runtime.ts:3037 consultTerminalAuthorityAtToolContinuation`) raises it
through `applyStopControl(..., "terminal_authority")` → `ControlledStopError` →
the `aborted` disposition.

**Q2 — Root settlement.** The root was legitimately outstanding. Its condition
was **absent by design**: it was a SEMANTIC obligation (`cond:none`), so the
host answered `unavailable` — that is the incumbent, documented semantics, not
a defect. It was NOT invalid, stale, or unauthorized. It should have been
established where the ledger's own `rootItem`/parent authority establishes
every other root's condition — and it was: the root simply has no
machine-checkable condition, and its lawful discharge is an evidence-backed
model attestation.

**Q3 — Recovery eligibility.** An authorized action capable of advancing
settlement EXISTED and WAS reachable through the incumbent admission path:
`request_verification` (opens the request; admitted because the root is
`in_progress`) then `attest_completion` (admitted because the policy is
`semantic_attestation_authorized`, the assurance class is
`AllowSemanticAttestation`, the state is `AwaitingVerification`, the
`conditionId` matches, the account is non-empty, the evidence resolves and the
attestation identity is fresh). The production-seam witness **committed** that
attestation.

**Q4 — Classification.** Actual state advances ARE classified as progress
(RED-B: `"continue"`). Harmless inspections are classified consistently as
non-progress (RED-B: the streak advances). Failed or repeated verification
requests are correctly classified: a `request_verification` that leaves the
item `awaiting_verification` commits a real state transition, while a
semantic claim's `unavailable` verdict leaves the item outstanding — the
latter is not an advance.

**Q5 — Budget.** The allowances were consumed correctly. The episode counter
resets on qualified progress while `runInstructionsInjected` is never
replenished (RED-D), and the absolute ceiling bounds the whole run (RED-C).
Lifetime accounting is conserved across the incumbent's boundaries — no
laundering through an item, session, resume or epoch change was introduced or
observed.

**Q6 — Evidence quality.** The decisive classifications are attributable to
the same execution identity: the incident's abort record carries one
`sessionId` + `runId` + `traceId` + `modelRequestId`. The committed ledger
state at the stop is **not** observable from the archive (the settlement
record's disposition is not in the retained evidence), and the per-round
classification is **not** observable either. Those are the two unavailable
intermediates.

**Q7 — Existing mechanisms.** Yes, and this is the decisive point. The
authorized settlement operation, the semantic-attestation authority, the
verification transition and the model-visible intents line ALL already solve
the problem. **No new machinery is warranted**, and none was added.

---

## 5. Why the stop was justified

The incident's run reached iteration 245 with the coordinating root still
outstanding. Its final five rounds were successful *tool* invocations, which
invariant **I5** explicitly excludes as a basis for progress. The root's
settlement required an evidence-backed attestation that had not been
committed. The runtime's configured policy (`5` unproductive rounds, `2`
recovery instructions per episode, `4` absolute ceiling, enabled) then
produced its bounded, truthful stop.

The stop was **bounded** (it fired at the configured ceiling, not earlier),
**attributable** (`terminal_authority`, canonical reason
`execution_stagnation_recovery_exhausted`), and **economically bounded** (the
run's recovery budget was spent, not laundered).

**What actually prevented settlement** was not a defect in the runtime or the
ledger. It was that the session did not complete the two-step attestation for
its coordinating root before the recovery budget was exhausted — after which
the incumbent containment correctly stopped the run.

---

## 6. Conservation (ACT §11.D)

| Invariant | Outcome |
|---|---|
| Existing recovery ceilings | **PRESERVED** — 5 / 2 / 4, enabled; unchanged in source |
| Genuine stagnation | **PRESERVED** — 40 unproductive rounds stay bounded and still terminate (RED-C) |
| Global budget conservation | **PRESERVED** — episode resets on progress; absolute ceiling never replenished (RED-D) |
| Completion authority | **PRESERVED** — no completion authority was manufactured; attestation admitted only by the kernel's own guards |
| Receipt conservation | **PRESERVED** — settled children remain `attested`; nothing reopened, invalidated or duplicated |
| Root eligibility | **PRESERVED** — no root eligibility rule was touched |
| Execution ownership | **PRESERVED** — no new owner, no admission bypass, no unauthorized quantum |
| Stop attribution | **PRESERVED** — `terminal_authority` + canonical reason unchanged |
| Evidence retention | **UNCHANGED** — no recorder, no new retention, no new event |

---

## 7. Economics (ACT §12)

Measured at fixture level, from the production-seam witness:

| Measure | Incumbent behaviour | This ACT |
|---|---|---|
| Recovery instructions for a genuine loop | bounded by `maxTotalRecoveryInstructions` (4) | **unchanged** |
| Recovery instructions for a settlement advance | 0 additional — the advance resets the episode | **unchanged** |
| Repeated verification attempts | none added | **unchanged** |
| Authoritative semantic advances | one per settlement step | **unchanged** |
| Final outstanding obligations | the root, until its attestation commits | **unchanged** |
| Terminal outcome | truthful bounded stop | **unchanged** |

**This ACT changes no production behaviour, so no fixture-level delta exists.**
Live provider usage is **UNAVAILABLE** and no monetary saving is claimed. The
reported `$3.7690` and the ~1.96M input tokens (99.6% cache reads) are
incident-report figures; cache-read share is **not** useful-work efficiency
(ACT §12) and is not treated as such.

---

## 8. Executable gates (ACT §11.F)

| Gate | Command | Result |
|---|---|---|
| ESSC-01 production-seam witness | `bunx vitest run --config vitest.config.ts src/sdk/__tests__/execution-stagnation-settlement-composition01.essc01.production-seam.test.ts` | **7 passed / 0 failed** (217 ms) |
| Incumbent terminal-settlement regressions | same runner, `…terminal-settlement01.ests01.test.ts` + `…02.ests01-correction02.test.ts` | **16 passed / 0 failed** |
| TWL verification authority | `…task-work-ledger.verification-authority01.test.ts` | **9 passed** |
| TWL dependency settlement recovery | `…dependency-settlement-recovery01.production-seam.test.ts` | **7 passed** |
| Decomposed-parent guidance | `…decomposed-parent-guidance01.production-seam.test.ts` | **5 passed** |
| Blocker recovery / stop capture / work-plane admission / semantic completion | 4 files | **28 passed / 0 failed** |
| Canonical host typecheck | `bunx tsc --noEmit` | **my witness CLEAN**; 1 PRE-EXISTING error (below) |
| Lint (changed file) | `bunx biome lint --config-path ./biome.jsonc … <witness>` | **clean** — "Checked 1 file in 36ms. No fixes applied." |

### 8.1 Pre-existing failures — preserved with baseline evidence

1. `execution-stagnation.production-policy-activation.esfp01.test.ts` —
   `Cannot find package '@cline-internal/core/runtime/host/local-runtime-host'`.
   **Baseline proof:** `git stash push -u` of the new witness file, re-run →
   **identical** failure (`Test Files 1 failed | Tests no tests`). The
   `@cline-internal/core` deep-relative alias is declared only in
   `vitest.config.c2-4-c-bridge.ts`; the base config excludes such tests.
   Stash popped; worktree restored.
2. `task-work-ledger.runtime-completion-authority.test.ts` — **1 failed / 6
   passed**; expects the completion-hold string to contain `"ambiguous"`.
   **Baseline proof:** the file is unmodified by this ACT (`git status` empty)
   and fails **identically** in isolation.
3. `src/sdk/task-work-ledger/resource-grant-evidence.ts(123,3)` TS2353
   (`committedRevision` not in `CommittedTwlItem`) — file unmodified by this
   ACT; last touched by `a997ce2f1` (a different ACT).

**ACT-owned failures: zero.**

---

## 9. Production delta

**NONE.**

- No new configuration, no new feature flag, no new public API, no new wire or
  protocol field.
- No new runtime mechanism: no second watchdog, settlement engine, progress
  ledger, retry controller or event bus.
- No change to the stagnation classifier, the recovery accounting, the
  terminal authority, the ledger kernel, the verification path or the
  model-facing guidance.

The **only** source change is the new regression witness
`apps/vscode/src/sdk/__tests__/execution-stagnation-settlement-composition01.essc01.production-seam.test.ts`
(7 tests, production-seam, no mocks of the authority boundary).

---

## 10. Operator handoff

**Qualified source:** the repository `main` at the delivery HEAD recorded in
`RESULTS.md`.

**Packaging and live qualification are OWNER-OPERATED.** This ACT built no
VSIX, installed no extension, launched no GUI dogfood, and started no paid
provider run.

Bounded live qualification recipe:

1. Build and install the operator-selected artifact from the qualified source.
2. Verify the installed version and artifact identity.
3. Exercise an ACT that reaches legitimate coordinating-root settlement — a
   root with **no** machine-checkable condition, whose children are settled.
4. Confirm the previously completed children remain settled.
5. Confirm the root advances through the authorized route
   (`request_verification` → `attest_completion`).
6. Observe the terminal outcome.
7. Export an incident bundle if a controlled stop occurs.
8. Inspect the decisive stop witness and classify the outcome.

Do **not** intentionally create a costly live stagnation loop to repeat the
deterministic conservation tests.

---

## 11. Known limitations

- **Historical causality of the FINAL stop is not established.** The archive
  is `CAPTURE_INSUFFICIENT`: it retains no per-round productivity verdict and
  no recovery-injection accounting, so the final rounds' classification and
  the final episode's consumption cannot be read back. The behavioural verdict
  in §5 is established by the production-seam witness, not by the archive.
- The committed ledger state at the moment of the incident's stop is not in
  the retained evidence, so the settlement disposition the operator saw is not
  independently recoverable.
- The witness is a production-SEAM reproduction, not a live qualification.
- The economic figures of the incident are reported, not measured.

---

## 12. What this ACT deliberately did NOT do

The ACT's §16 prohibitions were observed in full. In particular, and stated
positively so the omission is legible as a decision rather than an oversight:

- The stagnation detector was **not** disabled.
- The recovery thresholds were **not** raised.
- No controlled stop is auto-resumed.
- No settlement action was granted blanket immunity.
- **No root completion authority was manufactured.** The witness asserts the
  root's `conditionId` is `cond:none`; it does not establish one.
- The root was **not** auto-verified because its children were verified.
- Tool success is **not** counted as semantic progress (RED-B establishes the
  opposite for the non-advancing round).
- Repeated inspection is **not** counted as unlimited progress.
- The recovery budget is **not** laundered through item or epoch transitions
  (RED-D).
- No settled work was reopened.
- No second control plane, event bus or TWL state machine was introduced.
- No model-specific heuristic was implemented.
- No paid live experiment was required for source qualification.
- No VSIX was built and no GUI dogfood was launched.
- Evidence collection did **not** become a permanent parallel architecture:
  the ACT added a **test**, not a recorder.
