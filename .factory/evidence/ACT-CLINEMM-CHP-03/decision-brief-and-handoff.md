# Operator decision brief and CHP-04-B handoff (ACT-CLINEMM-CHP-03)

## 1. Which statements about why ClineMM exists have ACTUAL EXECUTED evidence now?
None new. This ACT executed no product behaviour and reused no executable receipt (conservation failed — see
readiness-and-admission-map.md). The statements that survive are SOURCE-LEVEL at the exact pins (STATIC_PRODUCTION_PATH):
mandatory host-verified executable completion obligation, durable admission vs settlement/delivery distinction, and
the gated host-owned BRQ route (methods + gate exist, ordinary invocation NOT established). W0 corrected the stale BRQ
normative contract so those source statements are now accurate.

## 2. Which OpenCode advantages are supported by an observed comparable contract?
Only at source level. Managed provider policy (`provider.use` / `integration.use` evaluated in managed-policy.ts and
applied in config/plugin/policy.ts by removing the denied provider from the effective registry) has no ClineMM
counterpart at the active pin (bounded negative search). This is a static contract observation, not an executed result.

## 3. Which properties remain unilateral / static / not comparable / blocked by readiness?
- UNILATERAL (static): mandatory host-verified executable obligation (ClineMM); durable admission + settlement/delivery
  split (ClineMM, static scope); managed provider-use policy (OpenCode).
- NOT_COMPARABLE: the stronger mandatory host-obligation contract for CHP03-A (OpenCode has a different workflow
  abstraction; scoped absence, not a failed runtime trial).
- BLOCKED BY READINESS (NOT_EXECUTED, both sides): all 9 cases A1-A3, B1-B3, C1-C3. OpenCode: no pre-existing
  dependency tree in the preserved bare snapshot; installing is prohibited. ClineMM: HEAD is post-pin (dogfood profile
  changed), no exact-pin executable receipt, and a detached pin work tree would need dependency/artifact materialization.
- UNKNOWN / UNQUALIFIED: ordinary production invocation of coordinator.admitBaselineRelativeObligation /
  settleBaselineRelativeObligation (tests only; registry default OFF in every profile at this pin).

## 4. Which adoption / repair decisions are justified?
- ADOPTION CANDIDATE (single coherent initiative, not duplicates): one managed configuration and policy authority
  engineering candidate with provider authorization as its first consumer. Source evidence now supports the distinction
  between a preference surface (ClineMM remote-config/settings) and an authoritative managed policy applied to the
  effective provider registry (OpenCode). C2/C1 were NOT executed, so this is a source-level recommendation only; no
  implementation, activation or bypass is specified or performed here.
- No other adoption/repair decision is justified by this ACT. In particular no promotion of CM.verification.baseline,
  no change to the 97-row classification, and no gate/default change.

## 5. What can be said publicly without extrapolation?
Only: at the pinned commits, the two harnesses differ in workflow abstraction and in where configuration authority
lives; ClineMM source contains host-owned, currently gated mechanisms for baseline-relative qualification whose ordinary
production invocation is not established. No claim about quality, safety, productivity, superiority, parity percentage,
or economic effect is supported.

## CHP-04-B handoff
- Refreshed input pins (freeze; no advance in this ACT): ClineMM 2767b0f3 / 1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a;
  OpenCode v2.6.6 bd15a6c2 / 2ecf21f6f88ff20ee383e342f582af77cd90c9a2. Historical pins b7898382/a6d30518 and
  20a7e051/05bc7738 conserved byte-identical.
- Comparison epoch and evidence correspondence: the active epoch is the CHP-04-A refresh at 2767b0f3. Evidence
  correspondence for any imported receipt must name subject source, compiled artifact, transitive sources, configuration
  and exercised seam; a changed registry default invalidates conservation (counterexample: commit 208ccecfb restored
  dogfoodDefault true for twl-baseline-relative-admission; the pin has false).
- BRQ stale-description counterexample for drift detection: semantic contradiction must be detected, not only changed
  blob hashes — the BRQ record still said "no runtime selector"/"NO product-runtime settlement consumer" after the
  selector and coordinator methods appeared; W0 corrected it. Machine drift flags do not adjudicate semantics.
- Candidate generation must occur in staging; validate and publish atomically as an accepted commit.
- No scheduled job creation in this ACT. CHP-04-B operationalises periodic drift detection and validated publication,
  not further static comparison churn, automatic semantic promotions or automatic testbed actions.
