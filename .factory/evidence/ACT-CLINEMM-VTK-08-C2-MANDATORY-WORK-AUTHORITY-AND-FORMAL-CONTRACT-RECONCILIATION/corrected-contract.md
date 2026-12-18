# VTK-08-C2 — W3 corrected bounded contract (frozen once, on W2 evidence)

ACT_ID=ACT-CLINEMM-VTK-08-C2-MANDATORY-WORK-AUTHORITY-AND-FORMAL-CONTRACT-RECONCILIATION
Subject: HEAD a4e0268ebb1d4c554f66ac3da4f898d536020a8b, tree 5954d737511da15b6356299af17a30bf16c0a0f8
C1 model/contract preserved as historical restricted V1 evidence
(`.factory/evidence/ACT-CLINEMM-VTK-08-C1-.../frozen-contract.md`,
`tools/formal-verification/verification/vtk08c1.terminal-success-admission.dfy`).
Model: `tools/formal-verification/verification/vtk08c2.mandatory-work-authority.dfy`.

## 1. Definitions (real identity k, evaluation-time facts s)

- M(s,k): obligations the TWL policy requires for the target — the kernel's
  committed mandatory-outstanding set, independent of TS barrier flags.
- Q(s,k,o): CURRENT authoritative qualification of o: a qualification record
  exists AND its subject, oracle and dependency contract are current
  (`EvidenceValid`). Wrong subject / wrong oracle / stale contract do not qualify.
- B_TWL(s) = M(s) \ Q(s).
- B_TS(s): source-bound coordinator blockers (`ownerStillRunning`,
  `perJobSuppress`, `unrecoverableSettled`, `unresolvedContainment`,
  plus the CFC10AR01 commit-boundary containment revalidation).
- HeldObservation(s) = `obsCount > 0 || B_OBS(s) != {}` — exactly the
  production guard, so a count-only or list-only representation cannot clear it.
- U(s): the UPSTREAM TWL completion gate releases (`TwlGate(s) == TwlRelease`):
  it holds while B_TWL non-empty or HeldObservation, releases only otherwise.
  W2 A01/A02/A03 verify this gate on the real production seam.
- C(s): valid correlated candidate identity (held candidate present AND
  candidate/continuation identity valid).
- E(s): final selected Elm completion-authority decision.
- Admit = the authoritative successful commit
  (`setTurnPhase("completed", ..., "session-event-turn-complete-completed")`),
  distinct from receipt, request, candidate and presentation.

## 2. The bounded composition

`Admission(s)` := `Decide(s) == Admit ∧ UpstreamAuthorized(s)`.

`T08_admission_implies_bounded_conjunction`:
Admission(s) ==> B_TWL(s) = ∅ ∧ B_TS(s) = ∅ ∧ B_OBS(s) = ∅ ∧ obsCount = 0
                  ∧ C(s) ∧ E(s) = Authorize ∧ ¬containmentAtCommit.

`T08_sufficiency`: B_TWL = ∅ ∧ B_TS = ∅ ∧ ¬HeldObservation ∧ C ∧ E = Authorize
∧ ¬containmentAtCommit ==> Admission.

**Honesty lemma `T08_barrier_alone_does_not_exclude_mandatory_work`**: a witness
exists with `Decide(s) == Admit` and `B_TWL(s) ≠ ∅`. The deferred barrier does
NOT read the mandatory-work domain; the exclusion is UPSTREAM through U.
`T08_conditional_barrier_theorem` states the barrier lemma conditionally on U
(a local lemma, not a system proof).

## 3. T01–T08 conservation

| Family | C2 correction | Status |
| --- | --- | --- |
| T01 | genuine mandatory work (B_TWL) ≠ renamed TS autonomous-work flag; gate holds on outstanding, admits after real settlement (W2 A01/A02) | proven in model; W2 executable |
| T02 | qualification validity represented by per-obligation Evidence(subject/oracle/contract current); wrong-subject/wrong-oracle/stale cannot qualify | proven in model; W2 A03 executable |
| T03 | observation settlement distinct from receipt; unsettled required holds; settlement conserves the remaining | proven in model |
| T04 | the two blocker domains are independent; settlement preserves B_TWL/B_TS; qualification preserves observations; both clearing orders admit | proven in model |
| T06 | ReRegister preserves candidate identity and never admits; invalid candidate cannot admit; later Authorize with same candidate admits | proven in model |
| T07 | outcome precedence; count/list guard each alone holds (count-only, list-only); admission implies zero count and empty list | proven in model |
| T08 | bounded composition across U, TS, observation, candidate and Elm authority with correlation; explicit conditional premise; honesty lemma | proven in model |

## 4. Verification record (Dafny 4.11.0)

Command (cwd tools/formal-verification/verification):
`dafny verify vtk08c2.mandatory-work-authority.dfy`
Result: **Dafny program verifier finished with 56 verified, 0 errors**.

With `--analyze-proofs`: same 56 verified, 0 errors, plus informational
warnings (5 "unnecessary requires / unnecessary assert" — proof-hygiene only;
no contradictory-assumption warning, no failing proof dependency).
No `assume`, no axiom, no bodyless trust, no skipped verification, no timeout.
`Compilation failed because warnings were found and --allow-warnings is false`
is the expected exit when the diagnostic switch is on; it is not a proof failure.

## 5. Explicit limits

- Conditional barrier lemma conditions on U; U is discharged by the W2
  executable evidence and the source mapping, not by the model.
- Deferred path only; the immediate `turn_complete` commit site (L7063) is
  classified separately and NOT covered.
- No global commitment cardinality, no cross-owner/epoch isolation theorem, no
  presentation exactly-once, no unrestricted liveness.
