# ACT-CLINEMM-VE-BRQ-04-A → BRQ-04-B / BRQ-04-C handoff

This ACT delivered a **bounded pure decision relation only**. It did NOT deliver
relative credit, settlement, a receipt, an Elm kernel change, or activation.
No qualitative claim of runtime decision-path activation is made: the module is a
pure library with no production caller.

## 1. Production pure module interface

`apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts`
(SHA-256 `cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e`).

- **R1** `classifyBroPair(baselineObs, subjectObs, scopeAuth, required, admitsNewCases): BroDecisionResult`
  plus predicates `broComparable`, `broMatchesScopeAuth`, `broInventoryConserved`,
  `broTerminalConsistent`, `broHasExecutedFailure`, `broAdmissible`.
- **R3** `stepBroBaselineState(state, op): BroDecisionBaselineState` plus
  `broBaselineWellFormed`, `broComparisonAuthWellFormed`, `broCanSupersede`.
- **R2** `admitBroCredit(ctx): BroDecisionCredit` (`admitBroAbsolute`,
  `admitBroRelative`, `broRelativeCreditGuard`, `broRelativeRefusalCause`,
  `broAuthAuthority`, `broDerivedResult`, `broCurrentComparisonMatches`,
  `broEpochAndBaselineCurrent`, `broBaselineObservationMatches`,
  `broBindingMatches`, `broEligibleResult`).
- **Names** `broDecisionResultName`, `broDecisionCreditName`,
  `broDecisionRefusalCauseName`, `broDecisionStateName`.
- **Adapter** `broDecisionSignatureFromBroFailure` (producer `BroFailureSignature`
  → decision signature; `unknown` stays `unknown`).

The output values `non_regression_credit` / `absolute_pass` are **conditional
semantic eligibility given all modeled pure premises** — ordinary data, not a
host capability, not an authenticated receipt, not permission to settle.

## 2. Exact host facts BRQ-04-C must supply at the real settlement boundary

These are NOT established by the BRQ-03-C1 producer today (recorded as explicit
pure inputs, never synthesized):

1. **Host-owned obligation binding** `(taskId, sessionId, obligationId, requestRevision)`
   on both observations and the authorization — BRQ-03-C1 binding is task-identity v1.
2. **Obligation kind** (`absolute` vs `non_regression`) and the **current stored
   comparison authorization** (revision, scope, baselineObsId, required, admitsNewCases,
   requiredAssurance, binding) with **effect-time revalidation** (stale epoch /
   superseded revision / wrong observation / wrong candidate must refuse).
3. **Numeric assurance level** (`requiredAssurance`, `providedAssurance`) — the
   incumbent assurance class is non-numeric today.
4. **Authority-owned stability policy** — the producer emits
   `single_observation_not_nondeterminism_proof` / `consistent_repeat`, neither of
   which is a proof of absence of nondeterminism. The pure relation requires
   `stability == stable`; today the honest mapping is `unknown` ⇒ INDETERMINATE.
5. **Observation `oracleEnv`** identity (separate from `policyRev`) if the host
   treats them as distinct.
6. **Host absolute evidence relation** (`relationHolds/authorized/current/bound`)
   for the absolute branch — the pure module's `absolute_*` branch is abstract only;
   the incumbent `validateCommittedSubjectQualificationEvidence` /
   `settleObligationFromExecutableEvidence` remains the ONLY absolute authority.

## 3. Remaining representation gap (BRQ-04-B — Elm TWL kernel/codec/bridge)

Unchanged from BRQ-04: `Domain.AssuranceRequirement` has no non-regression
obligation kind; `VerificationSource` has no relative-credit source; `Receipt`
carries no PASS/BASELINE_PRESERVED result; the durable snapshot schema (v3),
`contracts.snapshotValid` and the TS `elm-bridge` wire mapping must carry it.
**Separation of criterion and assurance**: the non-regression *verification
criterion* (comparison result) must NOT be conflated with an *assurance
requirement*; a distinct criterion/receipt representation is required, plus a
host-owned relative obligation binding and an effect-time settlement transition
inside the coordinator's serialized commit chain.

## 4. Actual unsupported mapping cases (from W3)

- Clean pair, preserved-failing pair and new-failure pair were genuinely produced
  by the real producer + authority (REAL_PRODUCTION_SEAM / SYNTHETIC_REAL) and
  their **raw comparison observables** were `PASS_RAW`, `BASELINE_PRESERVED_RAW`,
  `REGRESSION_RAW`. The **production classification** is `INDETERMINATE` for all
  three only because the stability premise is not established by the producer
  (`broComparable=false`; `broMatchesScopeAuth`, `broInventoryConserved`,
  `broTerminalConsistent` are all true). Credit: `NOT_ISSUED`.
- Pure modeled eligibility positives (`C01` PASS, `C02` BASELINE_PRESERVED) exist
  ONLY with SYNTHETIC model inputs that bind all premises; they are NOT real
  production credit eligibility.

## 5. Exact reopen condition for BRQ-04-B/C

BRQ-04-B may be separately authorized once an authority-owned stability policy,
a distinct non-regression criterion + receipt representation (kernel + codec +
schema + bridge), a host-owned obligation binding and effect-time revalidation
are scoped. BRQ-04-C is reopened when those representations exist and the real
selected settlement boundary can revalidate current authority and classify the
actual paired observation with all modeled premises demonstrably available.
BRQ-05 (live/operator qualification) stays ON HOLD; feature default OFF.
