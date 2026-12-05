# ACT-CLINEMM-APPLICATION-VERIFICATION-02-CORRECTION-01 — Terminal report

**Terminal disposition: `APPLICATION_VERIFICATION_COMPLETION_AUTHORITY_QUALIFIED`**

| | |
|---|---|
| Predecessor publication HEAD | `190fbdb4e94ff97dfbf95888077310747cc829cc` |
| SUBJECT_HEAD (this correction) | `f5f96fc0c835e97d417a08c62a8ee47152bbda23` |
| Entry HEAD | `190fbdb4e94ff97dfbf95888077310747cc829cc` |
| Scope | the verification harness and its claims — **not** production semantics |

## 1. The contradiction that was closed

The predecessor's connected journey returned PASS while every one of its 16
records carried `completionHeld = true`. The cause, established from source and
executable observation (see `evidence/w0-completion-boundary-discrimination.md`):

1. the headless driver built the `AgentRuntime` **without** a completion
   policy, so the ledger's completion authority was never consulted by the
   runtime at all;
2. `AgentRuntime` completion is a **narrower** lifecycle boundary than
   application-task completion — it is the model's own no-tool-call decision;
3. the driver therefore queried `taskWorkLedgerCompletionHold` **after**
   `run()` returned and stored the answer as `completionHeld`;
4. the root semantic obligation was **never settled** by the scripted model, so
   `evaluate_completion` held on `rootDisposed == false`.

**No production defect was found.** The production path is correct; the harness
claimed a narrower boundary as application completion. The repair is to the
harness and its claims.

## 2. What the correction establishes

- The **real** production completion gate is installed at the runtime's real
  decision seam (`completionPolicy: { completionGate: taskWorkLedgerCompletionGate }`,
  the seam production uses in `src/sdk/cline-session-factory.ts`).
- The scripted journey settles the remaining semantic root obligation through
  the **authorized model-callable protocol** (`attest_completion`).
- The application observation is read from the **durable terminal disposition**
  (`completed` / `parent_completion_authorized`), never from a post-hoc query.
- The verifier freezes its expectations **before** the drive, derives the
  artifact markers from the **invocation identity alone**, binds the
  source/build identity through the **existing identity mechanism**, parses the
  preserved durable snapshot **independently**, and **requires authoritative
  completion acceptance**.

## 3. The qualification (bound to SUBJECT_HEAD `f5f96fc0c`)

| Gate | Result |
|---|---|
| Narrow completion-authority witnesses (`verify-clinemm.completion-authority.test.ts`) | 8 passed |
| Existing connected-journey suite (`verify-clinemm.connected-journey.test.ts`) | 14 passed |
| Whole `verify-clinemm` configuration (incl. the authority-preflight A1–A4 suite) | **5 files / 60 tests passed** |
| Relevant production bridge witnesses (`vitest.config.c2-4-c-bridge.ts`: the TWL connected-production witness, the TWL connected-lifecycle witness, the TWL production-lifecycle closure witness) | 3 files / **10 tests passed** |
| Typecheck (`bun run check-types`, apps/vscode) | no diagnostics |
| Feature-map consistency check | `OK (3 features, 3 ids)` |

The qualification artifacts are preserved under `evidence/qualification/`.

## 4. The witnesses

C1–C7 are recorded in `evidence/w3-completion-authority-witnesses.md`.
C1 is the **published predecessor record** (not synthetic): it is refused by the
full-completion verifier. C2 and C3 execute the **real production completion
authority**: the outstanding-work hold is witnessed at the model boundary while
the child is verified and the root is outstanding, and the authority then
ACCEPTS with a durable terminal disposition. C4–C7 are **synthetic mutations**
of a live record, labelled as such, qualifying the verifier's refusal of
non-completed runtime outcomes, contradictory durable snapshots, foreign
artifacts and failed cleanups.

## 5. The three journeys, distinguished

| Journey | Status |
|---|---|
| Connected runtime/tool journey | `REAL_PRODUCTION_SEAM` (J1–J8) |
| Authoritatively completed application journey | `REAL_PRODUCTION_SEAM` (C1–C7) |
| Notification-driven continuation | `NOT_EXECUTED` — out of scope by the mission |

`F1`, `F3`, the feature map and the skill were updated to state exactly this
distinction.

## 6. Preserved

The predecessor's historical report and receipts are untouched; the successor
evidence is registered alongside them. The previous A1–A4 authority witnesses and
the positive runtime/tool/command behaviour are conserved (60/60).
