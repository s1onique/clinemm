// ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — DM02 DECISION CONTROL.
//
// This fixture carries the EXACT frozen contract of `StaleRecoveryIsRejected`
// (bound byte-for-byte against the committed model) and alters ONE transition:
// ANY evidence naming a process group retires the requirement, so a claim about
// a DIFFERENT group is accepted as authoritative recovery.
//
// The gate requires a RECOGNIZED POSTCONDITION failure INSIDE the named lemma.
// If this control VERIFIES, stale evidence can release a live containment
// requirement, and qualification fails.
//
// Proves nothing. It exists to be REJECTED.
type JobId = int

datatype ContainmentState = ContainmentState(
  pending: set<JobId>,
  recordedPgid: map<JobId, int>,
  observationsSettled: set<JobId>,
  retirements: seq<(JobId, int)>
)

datatype RecoveryEvidence =
  | NoEvidence
  | EvidenceOf(pgid: int)

datatype RecoveryVerdict =
  | Resolved
  | NoMatchingRequirement
  | StaleEvidence(recorded: int, evidence: int)
  | InsufficientEvidence(recorded: int)

function DropPgid(m: map<JobId, int>, j: JobId): map<JobId, int> {
  map k | k in m && k != j :: m[k]
}

function RetireContainment(c: ContainmentState, j: JobId, pgid: int): ContainmentState {
  c.(pending := c.pending - {j},
     recordedPgid := DropPgid(c.recordedPgid, j),
     retirements := c.retirements + [(j, pgid)])
}

// THE MUTATION: no identity comparison at all.
function ResolveContainment(c: ContainmentState, j: JobId, ev: RecoveryEvidence)
  : (ContainmentState, RecoveryVerdict) {
  if j !in c.pending then
    (c, NoMatchingRequirement)
  else
    match ev
    case NoEvidence => (c, InsufficientEvidence(0))
    case EvidenceOf(pgid) => (RetireContainment(c, j, pgid), Resolved)
}

lemma StaleRecoveryIsRejected(c: ContainmentState, j: JobId, pgid: int)
  requires j in c.pending && j in c.recordedPgid && pgid != c.recordedPgid[j]
  ensures ResolveContainment(c, j, EvidenceOf(pgid)).1 == StaleEvidence(c.recordedPgid[j], pgid)
  ensures ResolveContainment(c, j, EvidenceOf(pgid)).0.pending == c.pending
  ensures ResolveContainment(c, j, EvidenceOf(pgid)).0.retirements == c.retirements
{ }
