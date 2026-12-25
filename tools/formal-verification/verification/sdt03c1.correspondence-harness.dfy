// ACT-CLINEMM-SDT-03-C1-CONTINUATION-01-FORMAL-AND-EXECUTABLE-QUALIFICATION-CLOSURE
//
// Executable DELTA-ORACLE harness for the frozen SDT-03 C1 continuation roster.
// It instantiates the VERIFIED closure model over the FROZEN vectors and prints
// one RAW row per frozen case id. The production correspondence gate runs the
// SAME frozen cases through the REAL registered seams and compares rows.
//
// Row schema (Q2-extended, ONE frozen schema shared with the comparator):
//   SDT03C1|<id>|status=<s>|cause=<c>|dispatches=<n>|candidates=<n>|matches=<n>|ranges=<n>|span=<n>
//   |caller=<ordinals|none>|ret=<n>|start=<n>|end=<n>|clip=<true|false>|held=<yes|no|na>|pubRows=<n>
//
// The baseline 7 fields keep their historical meaning. The 7 ADDED fields carry
// the COMPOSED observations the historical vectors did NOT emit:
//   caller    ordered ADMITTED selection ordinals, in composed CallerRun order
//   ret      total ACTUAL returned line extent across admitted ranges (E1)
//   start/end ACTUAL returned first-range inclusive bounds (E1)
//   clip     a retained range was character-clipped or extent-short (E1)
//   held     observable match continuity held at the dependent receiving read
//   pubRows  disclosed rows AFTER the FinalPublish decision
// Public-view suppression applies: a refused/cancelled state reports the zeroed
// public projection (caller=none, held=na, counters 0, pubRows 0).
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

function BStr(b: bool): string { if b then "true" else "false" }

function PubCaller(s: State, cs: string): string { if Suppressed(s) then "none" else cs }

function PubHeld(s: State, hs: string): string { if Suppressed(s) then "na" else hs }

/**
 * COMPOSED-FIELD row emitter. The baseline 7 fields keep their frozen meaning;
 * the 7 added fields carry the composed observations. `FinalPublish` is executed
 * here so the publication projection is the ACTUAL verified decision, not a
 * reproduced literal. A refused/cancelled state is suppressed to the zeroed
 * public projection exactly like the baseline counters.
 */
method EmitRow(id: string, s: State, caller: string, firstStart: nat, firstEnd: nat, retTotal: nat, clip: bool, held: string) {
	var cl := Classify(s);
	var pub := FinalPublish(s, true, s.admittedRanges);
	print "SDT03C1|", id,
		"|status=", StatusStr(cl.status),
		"|cause=", CauseStr(cl.truncatedBy),
		"|dispatches=", PubNat(s, s.dispatches),
		"|candidates=", PubNat(s, s.candidates),
		"|matches=", PubNat(s, s.matches),
		"|ranges=", PubNat(s, s.admittedRanges),
		"|span=", PubNat(s, s.spanLines),
		"|caller=", PubCaller(s, caller),
		"|ret=", PubNat(s, retTotal),
		"|start=", PubNat(s, firstStart),
		"|end=", PubNat(s, firstEnd),
		"|clip=", BStr(!Suppressed(s) && clip),
		"|held=", PubHeld(s, held),
		"|pubRows=", PubNat(s, pub.disclosed), "\n";
}

/** Composed observation shorthand for one selection. */
function CallObs(o: nat, sp: nat, cost: nat, held: bool, cl: bool, es: bool, rl: nat): CallerObservation {
	CallerObservation(o, sp, cost, held, cl, es, rl)
}

/** Reachable prefix: two admitted candidates + two admitted matches. */
function TwoCandTwoMatch(c: Ceilings, selReq: nat): State {
	Run(Init(selReq), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1), MatchAdmitted(1)
	], c)
}

/** Reachable prefix: one admitted candidate + one admitted match. */
function OneCandOneMatch(c: Ceilings, selReq: nat): State {
	Run(Init(selReq), [
		DispatchAttempted, CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1)
	], c)
}

function BaseCeilings(): Ceilings {
	Ceilings(50, 20, 8, 12, 48, 10, 100000, 1)
}

// --- frozen case vectors (each mirrors the exact production event trace) -----

function VecDispatches3(): Ceilings {
	Ceilings(50, 20, 8, 12, 48, 3, 100000, 1)
}

method Main() {
	var c := BaseCeilings();

	// ---- F1 — discover / exact search / selected range ----------------------
	// COMPOSED caller selection: two ordered eligible ordinals (0 then 1).
	EmitRow("F1-a",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 3, 3, false, "yes");
	EmitRow("F1-b", Run(Init(1), [DispatchAttempted, EvPublished], c), "none", 0, 0, 0, false, "na");
	EmitRow("F1-c", Run(Init(1), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, EvPublished
	], c), "none", 0, 0, 0, false, "na");
	EmitRow("F1-d",
		Run(CallerRun(
			Run(Init(1), [
				DispatchAttempted, PrerequisitePartial, CandidateAdmitted(1),
				DispatchAttempted, MatchAdmitted(1)
			], c),
			[CallObs(0, 2, 1, true, false, false, 2)], -1, c), [EvPublished], c),
		"0", 2, 3, 2, false, "yes");

	// ---- F2 — typed dependency (dynamic cases only) -------------------------
	// COMPOSED ineligible ordinal (5 >= admitted matches 2): NO dispatch charged
	// and NO dependent range admitted.
	EmitRow("F2-b",
		Run(CallerRun(TwoCandTwoMatch(c, 1), [
			CallObs(5, 0, 0, true, false, false, 0)
		], -1, c), [EvPublished], c),
		"none", 0, 0, 0, false, "na");
	EmitRow("F2-d",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 1, 1, true, false, false, 1),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 2, 2, false, "yes");

	// ---- F3 — authority (dynamic refusal cases) -----------------------------
	EmitRow("F3-c", Run(Init(2), [AuthorityLoss], c), "none", 0, 0, 0, false, "na");
	EmitRow("F3-d", Run(Init(2), [AuthorityLoss], c), "none", 0, 0, 0, false, "na");

	// ---- F4 — bounded admission and envelope (dynamic cases) ----------------
	EmitRow("F4-a",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 3, 3, false, "yes");
	// COMPOSED dispatch budget: the SECOND selection is refused at the dispatch
	// ceiling before its dependent range; only ordinal 0 is admitted.
	EmitRow("F4-c",
		Run(CallerRun(TwoCandTwoMatch(VecDispatches3(), 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, VecDispatches3()), [EvPublished], VecDispatches3()),
		"0", 2, 3, 2, false, "yes");
	EmitRow("F4-e",
		Run(CallerRun(TwoCandTwoMatch(c, 1), [
			CallObs(0, 2, 1, true, false, false, 2)
		], -1, c), [EvPublished], c),
		"0", 2, 3, 2, false, "yes");

	// ---- F5 — lifecycle (dynamic cases) -------------------------------------
	EmitRow("F5-a", Run(Init(2), [EvCancelled], c), "none", 0, 0, 0, false, "na");
	EmitRow("F5-b", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		EvCancelled
	], c), "none", 0, 0, 0, false, "na");
	EmitRow("F5-c",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 3, 3, false, "yes");
	EmitRow("F5-d", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		TimeBudgetCut
	], c), "none", 0, 0, 0, false, "na");

	// ---- A — final publication disclosure authority -------------------------
	EmitRow("A-healthy",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 3, 3, false, "yes");
	// COMPOSED final publication: retained ranges exist (2) but the observed
	// authority loss forces FinalPublish to a typed refusal with ZERO disclosed.
	EmitRow("A-red",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [AuthorityLoss, EvPublished], c),
		"none", 0, 0, 0, false, "na");

	// ---- B — inclusive range arithmetic, actual extent and clipping ---------
	// BOF clamp: charged span 4 but the ACTUAL returned extent is 1 line and the
	// clamped window is exactly 1, so this is NOT clipped (complete).
	EmitRow("B-bof-before-only",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 4, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0", 1, 1, 1, false, "yes");
	EmitRow("B-bof-before-and-after",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 5, 1, true, false, false, 2)
		], -1, c), [EvPublished], c),
		"0", 1, 2, 2, false, "yes");
	EmitRow("B-interior",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 3, 1, true, false, false, 3)
		], -1, c), [EvPublished], c),
		"0", 2, 4, 3, false, "yes");
	EmitRow("B-exact-eof",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0", 3, 3, 1, false, "yes");
	// BEYOND-EOF: requested 5-line window, ACTUAL returned extent 1 line -> short
	// extent -> retained range but NEVER complete.
	EmitRow("B-beyond-eof",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 5, 1, true, false, true, 1)
		], -1, c), [EvPublished], c),
		"0", 3, 3, 1, true, "yes");
	// CHARACTER-CLIPPED line -> clipped, retained, NEVER complete.
	EmitRow("B-line-cap",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, true, true, false, 1)
		], -1, c), [EvPublished], c),
		"0", 1, 1, 1, true, "yes");
	// Healthy wide (unclipped) control.
	EmitRow("B-line-cap-wide",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0", 1, 1, 1, false, "yes");

	// ---- C — observable match continuity ------------------------------------
	EmitRow("C-healthy",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0", 1, 1, 1, false, "yes");
	// Observably CONTRADICTED match: NO successful dependent range, never complete.
	EmitRow("C-red",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, false, false, false, 0)
		], -1, c), [EvPublished], c),
		"none", 0, 0, 0, false, "no");
}

