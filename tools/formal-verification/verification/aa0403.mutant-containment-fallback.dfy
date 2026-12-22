// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01
//
// PROOF-SENSITIVITY CONTROL (deliberately INCORRECT model).
//
// This file asserts the FALLACY that a containment-required ALLOW admits on
// an UNCONTAINED (`Classic`) backend — i.e. a silent fallback to a direct
// shell. The producer REQUIRES `dafny verify` on this file to FAIL. If this
// mutant verified, the abstraction would be vacuous and would not
// discriminate a real containment failure from a successful admission.

datatype Decision = Allow | Ask | Deny
datatype Platform = Darwin | Linux | OtherPlatform
datatype BackendKind = Classic | Seatbelt | Bubblewrap
datatype Readiness = Ready | Unavailable | Incompatible | Rejected
datatype Grant = Grant(live: bool, ownerBound: bool)
datatype Capability = Capability(writable: set<string>, unsupportedRequirement: bool)
datatype Request = Request(
  decision: Decision,
  capability: Capability,
  containmentRequired: bool,
  occurrence: nat)
datatype BackendState = BackendState(kind: BackendKind, platform: Platform, readiness: Readiness)

function ResolveBackend(platform: Platform, optIn: bool, readiness: Readiness): BackendState
{
  if platform == Linux then
    if optIn then BackendState(Bubblewrap, Linux, readiness)
    else BackendState(Classic, Linux, readiness)
  else if platform == Darwin then
    BackendState(Seatbelt, Darwin, readiness)
  else
    BackendState(Classic, platform, readiness)
}

// THE DELIBERATE ERROR: containment is assumed to need no supported backend.
function AdmitMutant(r: Request, g: Grant, b: BackendState): bool
{
  g.live && g.ownerBound && r.decision == Allow && !r.capability.unsupportedRequirement
}

// This "lemma" claims an uncontained backend admits a containment-required
// request. It MUST NOT verify.
lemma Mutant_UncontainedFallbackAdmits(r: Request, g: Grant, readiness: Readiness)
  requires r.containmentRequired
  requires g.live && g.ownerBound
  requires r.decision == Allow
  ensures AdmitMutant(r, g, ResolveBackend(Linux, false, readiness))
{
}
