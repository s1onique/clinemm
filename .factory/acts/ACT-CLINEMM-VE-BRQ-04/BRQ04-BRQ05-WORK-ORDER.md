# ACT-CLINEMM-VE-BRQ-04 → BRQ-05 Work Order (concise)

BRQ-05 remains on **HOLD**. This ACT returned D2: the relative settlement
representation does not exist in the selected TWL consumer, so no relative
credit, no Q01-Q12 witnesses and no production TS classifier correspondence were
produced.

## 1. Blocker established from source (reopen condition for BRQ-04)

The selected kernel (`apps/vscode/elm/task-work-ledger/src/Domain.elm`) has:

- `AssuranceRequirement = RequireHostVerification | RequireExecutableVerification | AllowSemanticAttestation`
- `VerificationSource = VerifiedByHostObservation | VerifiedByExecutedCheck | AssertedByModel | InferredFromCommandExit | InferredFromStructure`
- `Receipt` with `source` + `verdict` only (no PASS/BASELINE_PRESERVED result field)

`Transition.consumeVerification` is the only path to `WorkState.Verified` and
requires `verificationSourceAdmissible` (executable -> executed_check,
host/semantic -> host_observation).

A real relative settlement therefore requires (separately scoped, not in one
bounded cycle):

1. a distinct **non-regression obligation kind** (new `AssuranceRequirement`
   variant) and a distinct **relative credit receipt source** (new
   `VerificationSource` variant) plus a result-carrying receipt (PASS vs
   BASELINE_PRESERVED vs REGRESSION vs INDETERMINATE) — changes `Domain.elm`,
   `Transition.elm`, `Codec.elm`, the durable snapshot schema (currently v3),
   `contracts.snapshotValid`, and the TS `elm-bridge` wire mapping;
2. a **host-owned relative obligation binding** enforcing the model's
   `ObligationBinding(taskId, sessionId, obligationId, requestRevision)` and
   `BindingMatches` (BRQ-03-C1 observation binding is task-identity only);
3. an **effect-time revalidation + settlement transition** inside the
   coordinator's serialized commit chain (revalidate current revision, epoch,
   canonical records, retained evidence, comparison revision/evaluation, launch
   occurrence, scope/assurance), with exact settlement identity and fail-closed
   behaviour on restart/unavailable authority.

## 2. What BRQ-05 / successor must do once the representation exists

- Implement the minimal pure TS decision relation corresponding EXACTLY to the
  unchanged Dafny executable relation (`Classify`, `AdmitRelative`,
  `AdmitAbsolute`, `AdmitCredit`, `RelativeCreditGuard`, `DerivedResult`) and
  qualify it row-by-row against the frozen independent oracle `EXPECTED_ROWS`
  (81 rows in `tools/formal-verification/verification/brq02.formal-verify.ts`),
  covering every row by exact mapped result or explicit non-representability with
  a tested production refusal/control.
- Exercise Q01–Q12 on the real production settlement boundary (host-owned ledger
  state, real receipt kind/binding before and after), with causal discriminators
  differentiating stale/current and relative/absolute.
- Keep absolute credit and completion policy non-interference; default OFF.

## 3. Activation posture

- Do NOT turn the capability on by default. No model-facing method for
  self-authorizing credit.
- Supported assurance remains `LOCAL_HOST_OBSERVED_COMMITTED_SUBJECT_OBSERVATION`
  only; provenance, OS isolation, continuous integrity and durable cross-restart
  integrity remain NOT_ESTABLISHED.
- BRQ-05 (real operator/dogfood qualification) is separately authorized and may
  proceed only after a successor establishes the representation and D1.

## 4. Evidence carried from this ACT

- `BRQ04-W0-ROUTE-OWNERSHIP-MAP.md` — selected producer/consumer/authority map
  and linearity.
- `BRQ04-W1-ABSENCE-CHARACTERIZATION.md` — evidence-only admission, absolute
  route characterization, kernel vocabulary, independent oracle.
- `brq02-formal-verify-receipt.txt` / `.log` — actual formal gate PASS on the
  current subject (127 verified / 0 errors, 81 exact rows, negative control
  detected, audit 0 findings, Dafny 4.11.0).
- `gate-repository-hygiene.txt`, `gate-extension-typecheck.txt` — mandatory gates
  green on the committed subject.
