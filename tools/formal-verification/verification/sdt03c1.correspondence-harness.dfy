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

/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-04 (Q5 / E2).
 *
 * PUBLIC-VIEW SUPPRESSION is derived from the ACTUAL FINAL PUBLICATION OUTCOME
 * (`Publication.status` returned by `FinalPublish`), NOT only from a
 * pre-publication `authorityLost` / `cancelled` flag.
 *
 * This is the corrected direct-final projection semantics: a DIRECT final
 * publication denial (E2) of an otherwise RETAINED, eligible result must
 * suppress every protected counter exactly like an inner authority loss, and
 * its reported status must be the publication's own typed refusal — never the
 * producer's `Classify` status hiding the denial.
 */
function PubSuppressed(pub: Publication): bool { pub.status == refused || pub.status == cancelled }
function PubNatP(sup: bool, n: nat): nat { if sup then 0 else n }

function Init(req: nat): State { Initial().(selectRequested := req) }

function BStr(b: bool): string { if b then "true" else "false" }

function PubCallerP(sup: bool, cs: string): string { if sup then "none" else cs }

function PubHeldP(sup: bool, hs: string): string { if sup then "na" else hs }

/**
 * COMPOSED-FIELD row emitter. The baseline 7 fields keep their frozen meaning;
 * the 7 added fields carry the composed observations. `FinalPublish` is executed
 * here so the publication projection is the ACTUAL verified decision, not a
 * reproduced literal. A refused/cancelled state is suppressed to the zeroed
 * public projection exactly like the baseline counters.
 */
/**
 * ACT-CLINEMM-SDT-03-C1-CONTINUATION-04 (Q5 / E2).
 *
 * COMPOSED-FIELD row emitter with an EXPLICIT FINAL PUBLICATION AUTHORIZATION
 * input. `finalAuthorized` is the host answer at the actual FINAL SYNCHRONOUS
 * PER-PATH REVALIDATION boundary (premise E2), evaluated AFTER the last
 * dependent receiving read; `retainedRows` is the number of RETAINED rows the
 * producer offers for publication.
 *
 * The reported `status` and `pubRows` are the ACTUAL returned `Publication`
 * (`FinalPublish(...).status` / `.disclosed`) — never a hand-coded zero and
 * never `Classify`-only status hiding a direct-denial discrepancy. Public-view
 * suppression follows that actual final outcome.
 */
method EmitRowAuth(id: string, s: State, caller: string, firstStart: nat, firstEnd: nat, retTotal: nat, clip: bool, held: string, finalAuthorized: bool, retainedRows: nat) {
	var pub := FinalPublish(s, finalAuthorized, retainedRows);
	var sup := PubSuppressed(pub);
	print "SDT03C1|", id,
		"|status=", StatusStr(pub.status),
		"|cause=", CauseStr(Classify(s).truncatedBy),
		"|dispatches=", PubNatP(sup, s.dispatches),
		"|candidates=", PubNatP(sup, s.candidates),
		"|matches=", PubNatP(sup, s.matches),
		"|ranges=", PubNatP(sup, s.admittedRanges),
		"|span=", PubNatP(sup, s.spanLines),
		"|caller=", PubCallerP(sup, caller),
		"|ret=", PubNatP(sup, retTotal),
		"|start=", PubNatP(sup, firstStart),
		"|end=", PubNatP(sup, firstEnd),
		"|clip=", BStr(!sup && clip),
		"|held=", PubHeldP(sup, held),
		"|pubRows=", PubNatP(sup, pub.disclosed), "\n";
}

/** Default emitter: the host PERMITS publication of the retained rows. */
method EmitRow(id: string, s: State, caller: string, firstStart: nat, firstEnd: nat, retTotal: nat, clip: bool, held: string) {
	EmitRowAuth(id, s, caller, firstStart, firstEnd, retTotal, clip, held, true, s.admittedRanges);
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

// --- ACT-CLINEMM-SDT-03-C1-CONTINUATION-04 (Q1 / F5-c) ----------------------
// Two SEQUENTIAL operations on the SAME tool instance and the SAME host/runtime
// fixture: a TERMINAL predecessor that has already spent operation-owned budget,
// followed by a DISTINCT request with a genuinely NEW initial state.
//
// PHASE 1 — the terminal predecessor. It consumes operation-owned budget
// (2 dispatches, 2 candidates, 1 match) and then reaches a REAL terminal
// outcome: the cancellation latch.
function F5cTerminalPredecessor(c: Ceilings): State {
	Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1),
		EvCancelled
	], c)
}

// PHASE 2 — the fresh successor. It uses the EXISTING transitions from a
// genuinely NEW `Initial()` (via `TwoCandTwoMatch` -> `Init`), never from the
// predecessor state.
function F5cFreshSuccessor(c: Ceilings): State {
	Run(CallerRun(TwoCandTwoMatch(c, 2), [
		CallObs(0, 2, 1, true, false, false, 2),
		CallObs(1, 1, 1, true, false, false, 1)
	], -1, c), [EvPublished], c)
}

/**
 * THE ISOLATION PREDICATE (Q1). Holds only when:
 *   - the predecessor reached a terminal latch having spent its own budget;
 *   - the fresh successor inherited NO latch (`cancelled`/`authorityLost` are
 *     false) and did NOT inherit the predecessor's spent budget — its counters
 *     equal a clean single-operation run, never predecessor + successor;
 *   - the terminal predecessor permits NO later dependent receiving effect.
 *
 * NOTE: the fresh successor IS terminal because `published` is the once-only
 * publication latch; that is the successor's OWN terminal, not an inherited one.
 */
predicate F5cIsolated(c: Ceilings) {
	var p := F5cTerminalPredecessor(c);
	var f := F5cFreshSuccessor(c);
	IsTerminal(p) &&
	p.cancelled &&
	// the predecessor HAS spent operation-owned budget before its terminal latch
	p.dispatches >= 1 &&
	// the successor inherited NO predecessor latch
	!f.cancelled &&
	!f.authorityLost &&
	// the successor's counters are a CLEAN single-operation run, never
	// predecessor + successor (no inherited spent budget)
	f.dispatches == 4 &&
	f.candidates == 2 &&
	f.matches == 2 &&
	f.admittedRanges == 2 &&
	// the terminal predecessor permits NO later dependent receiving effect
	!Step(p, RangeAdmitted(0, 1, 1), c).admitted
}

/**
 * Q1 DISCRIMINATING WITNESS. `dafny verify` proves this method, so the
 * assertions FAIL if the predicate is vacuous or non-discriminating.
 *   (a) the isolation predicate HOLDS on the two-phase composition;
 *   (b) a test-only mutant where the successor INHERITS the predecessor's
 *       terminal latch is rejected by the predicate (its counters never start);
 *   (c) a test-only mutant permitting a POST-TERMINAL predecessor dependent
 *       effect is rejected (the terminal latch absorbs it).
 */
method F5cIsolationDiscriminating() {
	var c := BaseCeilings();
	var p := F5cTerminalPredecessor(c);
	var f := F5cFreshSuccessor(c);

	// PHASE 1 — the terminal predecessor: latch reached, budget spent, no rows.
	assert IsTerminal(p);
	assert p.cancelled;
	assert p.dispatches == 2;
	assert p.candidates == 2;
	assert p.matches == 1;
	assert p.admittedRanges == 0;

	// PHASE 2 — the fresh successor: its OWN publication latch, a CLEAN
	// single-operation counter set (never predecessor + successor = 6).
	assert f.published;
	assert !f.cancelled;
	assert !f.authorityLost;
	assert f.dispatches == 4;
	assert f.candidates == 2;
	assert f.matches == 2;
	assert f.admittedRanges == 2;
	assert f.spanLines == 3;

	// (c) MUTANT: a dependent receiving effect attempted AFTER the predecessor's
	// terminal latch. It must be absorbed: never admitted, no state change.
	var postTerminal := Step(p, RangeAdmitted(0, 1, 1), c);
	assert !postTerminal.admitted;
	assert postTerminal.state == p;
	assert postTerminal.state.admittedRanges == p.admittedRanges;

	// (b) MUTANT: the successor run applied ON TOP of the predecessor state,
	// i.e. inheriting the predecessor's terminal latch and spent budget.
	var inherited := Run(p, [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		DispatchAttempted, MatchAdmitted(1), MatchAdmitted(1), EvPublished
	], c);
	assert inherited == p;
	assert inherited.cancelled;
	assert inherited.dispatches == 2;
	assert inherited.matches == 1;
	assert inherited.admittedRanges == 0;
	assert inherited != f;
	// The mutant is rejected by the isolation predicate: it has no fresh work.
	assert inherited.dispatches != 4 || inherited.admittedRanges != 2;

	// (a) the isolation predicate HOLDS on the two-phase composition.
	assert F5cIsolated(c);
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
	// ACT-CLINEMM-SDT-03-C1-CONTINUATION-04 (Q1): F5-c is a TWO-PHASE isolation
	// case on the SAME tool instance and host/runtime fixture. The preserved
	// `F5-c` row is the FRESH SUCCESSOR projection (phase 2, unchanged bytes);
	// the TERMINAL PREDECESSOR is emitted as the LINKED phase record
	// `F5-c-p1`. Both phases come from the verified transitions and the
	// isolation predicate `F5cIsolated` is proved by `F5cIsolationDiscriminating`.
	EmitRowAuth("F5-c-p1", F5cTerminalPredecessor(c), "none", 0, 0, 0, false, "na", true, 0);
	EmitRowAuth("F5-c", F5cFreshSuccessor(c), "0,1", 2, 3, 3, false, "yes", true, 2);
	EmitRow("F5-d", Run(Init(2), [
		DispatchAttempted, CandidateAdmitted(1), CandidateAdmitted(1),
		TimeBudgetCut
	], c), "none", 0, 0, 0, false, "na");

	// ---- A — final publication disclosure authority -------------------------
	// A-healthy: the host PERMITS publication of the 2 RETAINED rows.
	EmitRowAuth("A-healthy",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 3, 3, false, "yes", true, 2);
	// ACT-CLINEMM-SDT-03-C1-CONTINUATION-04 (Q5 / E2): DIRECT final publication
	// denial. The reachable state RETAINS its rows (admittedRanges == 2) and is
	// otherwise fully eligible — there is NO prior inner AuthorityLoss. The
	// denial is the host answer at the ACTUAL FINAL SYNCHRONOUS PER-PATH
	// REVALIDATION boundary, evaluated AFTER the last dependent receiving read.
	// FinalPublish returns the typed refusal with ZERO disclosed rows, and the
	// public view is derived from THAT actual outcome.
	EmitRowAuth("A-red",
		Run(CallerRun(TwoCandTwoMatch(c, 2), [
			CallObs(0, 2, 1, true, false, false, 2),
			CallObs(1, 1, 1, true, false, false, 1)
		], -1, c), [EvPublished], c),
		"0,1", 2, 3, 3, false, "yes", false, 2);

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
	// ACT-CLINEMM-SDT-03-C1-CONTINUATION-04 (Q4): observable match continuity is
	// a FIELD-EQUALITY predicate, NOT `contains(literal)`. Both contradictions
	// withhold the successful dependent range, never report complete, and never
	// silently re-search/rebind. The distinguishing field facts (physical line,
	// first literal column, comparable preview + previewClipped) are recorded in
	// the linked independently-measured premise records.
	// C-column-shift: SAME physical line, literal RETAINED, first occurrence
	// COLUMN shifted -> the admitted column no longer matches -> not held.
	EmitRow("C-column-shift",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, false, false, false, 0)
		], -1, c), [EvPublished], c),
		"none", 0, 0, 0, false, "no");
	// C-preview-change: literal retained at the SAME physical line and column,
	// but the comparable preview changed -> not held.
	EmitRow("C-preview-change",
		Run(CallerRun(OneCandOneMatch(c, 1), [
			CallObs(0, 1, 1, false, false, false, 0)
		], -1, c), [EvPublished], c),
		"none", 0, 0, 0, false, "no");
}

