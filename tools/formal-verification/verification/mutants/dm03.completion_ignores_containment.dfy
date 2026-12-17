// ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — DM03 DECISION CONTROL.
//
// This fixture carries the EXACT frozen contract of
// `CompletionRequiresResolvedContainment` (bound byte-for-byte against the
// committed model) and alters ONE transition: the completion predicate ignores
// the unresolved containment requirement entirely.
//
// The gate requires a RECOGNIZED POSTCONDITION failure INSIDE the named lemma.
// If this control VERIFIES, completion does not depend on containment being
// resolved, and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
type JobId = int

datatype ContainmentState = ContainmentState(
  pending: set<JobId>,
  recordedPgid: map<JobId, int>,
  observationsSettled: set<JobId>,
  retirements: seq<(JobId, int)>
)

// THE MUTATION: containment is not consulted at all.
function CompletionEligible(c: ContainmentState, j: JobId): bool {
  j in c.observationsSettled
}

lemma CompletionRequiresResolvedContainment(c: ContainmentState, j: JobId)
  requires j in c.pending
  ensures !CompletionEligible(c, j)
{ }
