// ACT-CLINEMM-AA-05-34-C5 -- NARROW VERSIONED RENDERING / SUCCESSOR ADAPTER.
//
// ADDITIVE, qualification-only. Includes the BYTE-IDENTICAL C4 model and does
// NOT modify it. The compiled C4 oracle proved (W3 RED) that the C4 abstract
// state cannot distinguish ONE genuine captured input: the C2 label-only
// effective context (E01_BASELINE) is represented by DE_Unestablished and thus
// renders EFFECTIVE_CONTEXT_UNESTABLISHED, but the independent runtime capture
// observes WRONG_EFFECTIVE_CONTEXT. The C4 abstract state therefore CONFLATES
// two distinct required meanings. This file adds JUST that independently
// observed discriminator (C5_LabelOnly), renders the C4 abstract status to the
// production-facing tokens, and proves CONSERVATION on the old C4 domain.
include "aa0534c4.dafny-readiness-and-effective-projection.dfy"

// ---- versioned effective context: adds ONLY the label-only discriminator -----
datatype C5Effective =
  | C5_LabelOnly          // NEW: the actual C2 label-only arm (observed disc.)
  | C5_Unestablished      // existing: absent/unavailable/invalid/throwing
  | C5_Bound(binding: string)

datatype C5RequestContext = C5RequestContext(
  labels: CbContext,
  effective: C5Effective)

function C5BindingOf(e: C5Effective): string {
  match e
  case C5_LabelOnly => ""
  case C5_Unestablished => ""
  case C5_Bound(b) => b
}

// Total carrier from the old C4 domain onto the C5 domain. Every existing
// DE_Bound / DE_Unestablished maps unchanged; the label-only arm is the NEW,
// capture-supplied discriminator (never produced by the old model).
function C5FromC4(e: DEffective): C5Effective {
  match e
  case DE_Unestablished => C5_Unestablished
  case DE_Bound(b) => C5_Bound(b)
}

// The C5 successor projection. The bound / unestablished branches mirror
// DProject EXACTLY; the ONLY new branch is the label-only discriminator.
function C5Project(
  tool: string,
  req: C5RequestContext,
  r: DRecord,
  state: C1ProviderState,
  now: int): DStatus {
  if req.effective.C5_LabelOnly? then DS_Unknown("WRONG_EFFECTIVE_CONTEXT")
  else if req.effective == C5_Unestablished then DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")
  else if !r.acceptance.DAccepted? then DS_Unknown("OBSERVATION_NOT_ACCEPTED")
  else if r.rec.obs.source != CbTrustedHost then DS_Unknown("UNTRUSTED_OBSERVATION_REJECTED")
  else if !C1Presentable(r.rec, state, now) then DS_Unknown("OBSERVATION_NOT_PRESENTABLE")
  else if r.rec.obs.tool != tool then DS_Unknown("WRONG_TOOL")
  else if r.rec.obs.context != req.labels then DS_Unknown("CONTEXT_MISMATCH")
  else if now < r.rec.obs.observedAt then DS_Unknown("STALE_OBSERVATION")
  else if now - r.rec.obs.observedAt > C1MaxAge() then DS_Unknown("STALE_OBSERVATION")
  else if C5BindingOf(req.effective) != r.effectiveBinding then DS_Unknown("EFFECTIVE_BINDING_MISMATCH")
  else if r.rec.obs.observed then DS_KnownAvailable else DS_KnownUnavailable
}

// ---- CONSERVATION on the old C4 domain --------------------------------------
// For every old-domain C4 request, the C5 successor agrees with DProject.
lemma C5Conservation(tool: string, labels: CbContext, e: DEffective,
    r: DRecord, state: C1ProviderState, now: int)
  ensures C5Project(tool, C5RequestContext(labels, C5FromC4(e)), r, state, now)
        == DProject(tool, DRequestContext(labels, e), r, state, now)
{
  match e {
    case DE_Unestablished =>
    case DE_Bound(b) =>
  }
}

// ---- NEW DISCRIMINATOR: label-only never promotes --------------------------
lemma C5LabelOnlyNeverPromotes(tool: string, labels: CbContext,
    r: DRecord, state: C1ProviderState, now: int)
  ensures C5Project(tool, C5RequestContext(labels, C5_LabelOnly), r, state, now)
        == DS_Unknown("WRONG_EFFECTIVE_CONTEXT")
{}

lemma C5LabelOnlyNotKnownAvailable(tool: string, labels: CbContext,
    r: DRecord, state: C1ProviderState, now: int)
  ensures C5Project(tool, C5RequestContext(labels, C5_LabelOnly), r, state, now)
        != DS_KnownAvailable
{}

// ---- Positive reachability is preserved through the C5 successor -----------
lemma C5MatchedPositiveIsLive(tool: string, req: C5RequestContext,
    r: DRecord, state: C1ProviderState, now: int)
  requires req.effective.C5_Bound?
  requires r.acceptance.DAccepted?
  requires r.rec.obs.source == CbTrustedHost
  requires C1Presentable(r.rec, state, now)
  requires r.rec.obs.tool == tool
  requires r.rec.obs.context == req.labels
  requires r.rec.obs.observedAt <= now
  requires now - r.rec.obs.observedAt <= C1MaxAge()
  requires r.effectiveBinding == C5BindingOf(req.effective)
  requires r.rec.obs.observed
  ensures C5Project(tool, req, r, state, now) == DS_KnownAvailable
{}

// ---- Production-facing rendering (exact tokens, provenance, renames) --------
function C5StatusToken(s: DStatus): string {
  match s
  case DS_KnownAvailable => "KNOWN_AVAILABLE"
  case DS_KnownUnavailable => "KNOWN_UNAVAILABLE"
  case DS_Unknown(_) => "UNKNOWN"
}

// Reason rename from the abstract provider-side reason to the production token.
// NOT blanket: only the declared production renames; unknown tokens pass through.
function C5ReasonRename(r: string): string {
  if r == "EFFECTIVE_BINDING_MISMATCH" then "WRONG_EFFECTIVE_CONTEXT"
  else if r == "CONTEXT_MISMATCH" then "WRONG_ENVIRONMENT"
  else if r == "OBSERVATION_NOT_ACCEPTED" then "NO_TRUSTED_OBSERVATION"
  else if r == "OBSERVATION_NOT_PRESENTABLE" then "NO_TRUSTED_OBSERVATION"
  else r
}

// Production-facing reason token: positive/negative provenance is EXPLICIT.
function C5StatusReason(s: DStatus): string {
  match s
  case DS_KnownAvailable => "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
  case DS_KnownUnavailable => "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
  case DS_Unknown(r) => C5ReasonRename(r)
}

// Rendering non-vacuity on the DECLARED statuses: known statuses render the
// explicit trusted-observation provenance; the declared abstract reasons rename
// to their exact production tokens.
lemma C5RenderingKnownStatusesNonVacuous()
  ensures C5StatusReason(DS_KnownAvailable) == "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
  ensures C5StatusReason(DS_KnownUnavailable) == "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
{}

lemma C5RenderingDeclaredReasons()
  ensures C5StatusReason(DS_Unknown("EFFECTIVE_BINDING_MISMATCH")) == "WRONG_EFFECTIVE_CONTEXT"
  ensures C5StatusReason(DS_Unknown("CONTEXT_MISMATCH")) == "WRONG_ENVIRONMENT"
  ensures C5StatusReason(DS_Unknown("OBSERVATION_NOT_ACCEPTED")) == "NO_TRUSTED_OBSERVATION"
  ensures C5StatusReason(DS_Unknown("OBSERVATION_NOT_PRESENTABLE")) == "NO_TRUSTED_OBSERVATION"
  ensures C5StatusReason(DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")) == "EFFECTIVE_CONTEXT_UNESTABLISHED"
  ensures C5StatusReason(DS_Unknown("WRONG_EFFECTIVE_CONTEXT")) == "WRONG_EFFECTIVE_CONTEXT"
{}

lemma C5LabelOnlyRendersWrongEffectiveContext(labels: CbContext,
    tool: string, r: DRecord, state: C1ProviderState, now: int)
  ensures C5StatusReason(C5Project(tool, C5RequestContext(labels, C5_LabelOnly), r, state, now))
        == "WRONG_EFFECTIVE_CONTEXT"
{}

// ---- Outcome (C2 invocation) production rendering --------------------------
function C5OutcomeToken(o: C2Outcome): string {
  match o
  case C2VerifiedAvailable => "VERIFIED_AVAILABLE"
  case C2ObservedUnavailable => "OBSERVED_UNAVAILABLE"
  case C2Refused(_) => "VERIFICATION_REFUSED"
  case C2Failed => "VERIFICATION_FAILED"
  case C2Inconclusive(_) => "VERIFICATION_INCONCLUSIVE"
}

// Production-facing outcome reason: declared production provenance renames;
// refusals pass through; inconclusive reasons rename only the declared ones.
function C5OutcomeReason(o: C2Outcome): string {
  match o
  case C2VerifiedAvailable => "NONE"
  case C2ObservedUnavailable => "identity_absent"
  case C2Refused(r) => r
  case C2Failed => "invocation_failed"
  case C2Inconclusive(r) => if r == "ambiguous" then "invocation_timed_out" else r
}

lemma C5OutcomeRendering()
  ensures C5OutcomeToken(C2Failed) == "VERIFICATION_FAILED"
  ensures C5OutcomeReason(C2Failed) == "invocation_failed"
  ensures C5OutcomeReason(C2Inconclusive("ambiguous")) == "invocation_timed_out"
  ensures C5OutcomeReason(C2ObservedUnavailable) == "identity_absent"
  ensures C5OutcomeReason(C2Refused("unknown_tool_identity")) == "unknown_tool_identity"
  ensures C5OutcomeReason(C2Inconclusive("identity_evidence_missing")) == "identity_evidence_missing"
{}
