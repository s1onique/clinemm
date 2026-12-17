// ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — DM01 DECISION CONTROL.
//
// This fixture carries the EXACT frozen contract of
// `ObservationSettlementPreservesContainment` (the gate binds the clause block
// byte-for-byte against the committed model) and alters ONE transition:
// observation settlement ALSO retires the containment requirement.
//
// The gate requires Dafny to report a RECOGNIZED POSTCONDITION failure INSIDE
// the named lemma. If this control VERIFIES, the committed contract does NOT
// forbid the coupling that VTK-05-C3 removed, and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
type JobId = int

datatype ContainmentState = ContainmentState(
  pending: set<JobId>,
  recordedPgid: map<JobId, int>,
  observationsSettled: set<JobId>,
  retirements: seq<(JobId, int)>
)

ghost predicate ContainmentInvariant(c: ContainmentState) {
  forall j: JobId :: j in c.recordedPgid ==> j in c.pending
}

// THE MUTATION: settlement erases containment.
function SettleObservation(c: ContainmentState, j: JobId): ContainmentState {
  c.(pending := c.pending - {j}, observationsSettled := c.observationsSettled + {j})
}

lemma ObservationSettlementPreservesContainment(c: ContainmentState, j: JobId)
  requires ContainmentInvariant(c)
  ensures SettleObservation(c, j).pending == c.pending
  ensures SettleObservation(c, j).recordedPgid == c.recordedPgid
  ensures SettleObservation(c, j).retirements == c.retirements
  ensures ContainmentInvariant(SettleObservation(c, j))
{ }
