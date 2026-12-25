// ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE
//
// Executable DELTA-ORACLE harness for the frozen SDT-03 C1 continuation roster.
// It instantiates the VERIFIED closure model over the FROZEN vectors and prints
// one RAW row per frozen case id. The production correspondence gate runs the
// SAME frozen cases through the REAL registered seams and compares rows.
//
// Row schema (frozen):
//   SDT03C1|<id>|status=<s>|cause=<c>|dispatches=<n>|candidates=<n>|matches=<n>|ranges=<n>|span=<n>
//
// PUBLIC-VIEW correspondence: the production empty envelope for `refused` /
// `cancelled` reports ZERO public counters even though a logical invocation may
// have happened (P4: a prior actual invocation can coexist with a suppressed
// public counter). `PubNat` mirrors that suppression.
//
// Run: dafny run --target:py tools/formal-verification/verification/sdt03c1.correspondence-harness.dfy
include "sdt03c1.bounded-composition-closure.dfy"

function StatusStr(st: Status): string {
	match st
	case complete => "complete"
	case partial => "partial"
	case no_matches => "no_matches"
	case unsupported_input => "unsupported_input"
	case refused => "refused"
	case cancelled => "cancelled"
}

function CauseName(c: Cause): string {
	match c
	case candidate_limit => "candidate_limit"
	case match_limit => "match_limit"
	case selection_limit => "selection_limit"
	case span_limit => "span_limit"
	case span_budget => "span_budget"
	case dispatch_budget => "dispatch_budget"
	case time_budget => "time_budget"
	case output_budget => "output_budget"
	case range_read_error => "range_read_error"
	case incomplete => "incomplete"
}

function CauseStr(t: Trunc): string {
	match t
	case NoTrunc => "none"
	case Trunc(c) => CauseName(c)
}

function Suppressed(s: State): bool { s.authorityLost || s.cancelled }
function PubNat(s: State, n: nat): nat { if Suppressed(s) then 0 else n }

function Init(req: nat): State { Initial().(selectRequested := req) }

method Emit(id: string, s: State) {
	var cl := Classify(s);
	print "SDT03C1|", id,
		"|status=", StatusStr(cl.status),
		"|cause=", CauseStr(cl.truncatedBy),
		"|dispatches=", PubNat(s, s.dispatches),
		"|candidates=", PubNat(s, s.candidates),
		"|matches=", PubNat(s, s.matches),
		"|ranges=", PubNat(s, s.admittedRanges),
		"|span=", PubNat(s, s.spanLines), "\n";
}

function BaseCeilings(): Ceilings {
	Ceilings(50, 20, 8, 12, 48, 10, 100000, 1)
}

// --- frozen case vectors (each mirrors the exact production event trace) -----

/** 2 admitted candidates + 2 matches + 2 selections (spans 2 then 1 -> total 3). */
function VecTwoSelSpan3(): State {
	Run(Init(2), [
		DispatchAttempted,
		CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted,
		MatchAdmitted(1), MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 2, 1),
		DispatchAttempted, RangeAdmitted(1, 1, 1),
		EvPublished
	], BaseCeilings())
}

/** 2 admitted candidates + 2 matches + 2 unit-span selections (total 2). */
function VecTwoSelSpan2(): State {
	Run(Init(2), [
		DispatchAttempted,
		CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted,
		MatchAdmitted(1), MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 1, 1),
		DispatchAttempted, RangeAdmitted(1, 1, 1),
		EvPublished
	], BaseCeilings())
}

/** 1 candidate + 1 match + 1 range of requested span `span`. */
function VecOneSel(span: nat): State {
	Run(Init(1), [
		DispatchAttempted,
		CandidateAdmitted(1),
		DispatchAttempted,
		MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, span, 1),
		EvPublished
	], BaseCeilings())
}

/** 2 admitted candidates + 2 matches + ONE unit-plus-after selection (span 2). */
function VecTwoCandOneSelSpan2(): State {
	Run(Init(1), [
		DispatchAttempted,
		CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted,
		MatchAdmitted(1), MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 2, 1),
		EvPublished
	], BaseCeilings())
}

function VecDispatches3(): Ceilings {
	Ceilings(50, 20, 8, 12, 48, 3, 100000, 1)
}

method Main() {
	// ---- F1 — discover / exact search / selected range ----------------------
	Emit("F1-a", VecTwoSelSpan3());
	Emit("F1-b", Run(Init(1), [DispatchAttempted, EvPublished], BaseCeilings()));
	Emit("F1-c", Run(Init(1), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, EvPublished
	], BaseCeilings()));
	Emit("F1-d", Run(Init(1), [
		DispatchAttempted, PrerequisitePartial, CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 2, 1),
		EvPublished
	], BaseCeilings()));

	// ---- F2 — typed dependency (dynamic cases only) -------------------------
	Emit("F2-b", Run(Init(1), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1), MatchAdmitted(1),
		DependencyInvalid
	], BaseCeilings()));
	Emit("F2-d", VecTwoSelSpan2());

	// ---- F3 — authority (dynamic refusal cases) -----------------------------
	Emit("F3-c", Run(Init(2), [AuthorityLoss], BaseCeilings()));
	Emit("F3-d", Run(Init(2), [AuthorityLoss], BaseCeilings()));

	// ---- F4 — bounded admission and envelope (dynamic cases) ----------------
	Emit("F4-a", VecTwoSelSpan3());
	Emit("F4-c", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1), MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 2, 1),
		DispatchAttempted, EvPublished
	], VecDispatches3()));
	Emit("F4-e", VecTwoCandOneSelSpan2());

	// ---- F5 — lifecycle (dynamic cases) -------------------------------------
	Emit("F5-a", Run(Init(2), [EvCancelled], BaseCeilings()));
	Emit("F5-b", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		EvCancelled
	], BaseCeilings()));
	Emit("F5-c", VecTwoSelSpan3());
	Emit("F5-d", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		TimeBudgetCut, EvPublished
	], BaseCeilings()));

	// ---- A — final publication disclosure authority -------------------------
	Emit("A-healthy", VecTwoSelSpan3());
	Emit("A-red", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1), MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 2, 1),
		DispatchAttempted, RangeAdmitted(1, 1, 1),
		AuthorityLoss, EvPublished
	], BaseCeilings()));

	// ---- B — inclusive range arithmetic, actual extent and clipping ---------
	Emit("B-bof-before-only", VecOneSel(4));      // spanBefore 3 -> requested span 4
	Emit("B-bof-before-and-after", VecOneSel(5)); // spanBefore 3 + after 1 -> 5
	Emit("B-interior", VecOneSel(3));
	Emit("B-exact-eof", VecOneSel(1));
	Emit("B-beyond-eof", Run(Init(1), [
		DispatchAttempted, CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 5, 1), RangeClipped,
		EvPublished
	], BaseCeilings()));
	Emit("B-line-cap", Run(Init(1), [
		DispatchAttempted, CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1),
		DispatchAttempted, RangeAdmitted(0, 1, 1), RangeClipped,
		EvPublished
	], BaseCeilings()));
	Emit("B-line-cap-wide", VecOneSel(1));

	// ---- C — observable match continuity ------------------------------------
	Emit("C-healthy", VecOneSel(1));
	Emit("C-red", Run(Init(1), [
		DispatchAttempted, CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1),
		DispatchAttempted, DependencyInvalid, EvPublished
	], BaseCeilings()));
}

