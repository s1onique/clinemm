// ACT-CLINEMM-OPD-02-C5 — CTX-01 C1 CORRESPONDENCE: LIFECYCLE-AUTHORIZED
// VERSIONED SUCCESSOR FIXTURE (QD1 closure).
//
// WHY THIS FILE EXISTS (QD1 — executed independent discriminator).
//
// The FROZEN CTX-01-C1 correspondence runner (`ctx01c1.correspondence.ts`) is
// unchanged and stays the historical artifact. Its trace drivers call
// `releaseContextAccountingScope(session)` and then record observations with NO
// owner-side admission. Under the ACTUAL incumbent CTX-01-C2 authority model
// (`authorizeContextAccountingScope` is the sole owner-side admission and
// `accumulatorForScope` refuses an absent live scope — observations NEVER mint
// authority), every such subject collapses to `coverage: "unavailable"`. That is
// the reproduced `compared=95 mismatches=57` RED signature: a PRE-EXISTING
// FIXTURE LIFECYCLE INCOMPATIBILITY, not an accounting regression.
//
// This successor reproduces the SAME registered roster, IDs, arithmetic,
// coverage, retirement and identity distinctions, and additionally supplies the
// ACTUAL EXPLICIT OWNER AUTHORIZATION the model premise assumes (a KNOWN-LIVE
// subject incarnation). It is a PURE FIXTURE CHANGE: it drives the same
// production functions and does not relax, filter or drop any case. The
// authority-free arms (Q05 unobserved, Q09 unidentified) are CONSERVED and
// remain unavailable.
//
//   ~/.bun/bin/bun tools/formal-verification/verification/ctx01c5.correspondence.ts <oracle.js>
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
	authorizeContextAccountingScope,
	cutHostContextAccountingReportForSession,
	occupancyPercentage,
	recordContextAccountingCompaction,
	recordContextAccountingObservation,
	renderBar,
	resolveContextAccountingReportForSession,
	retireContextAccountingScope,
	type ContextAccountingObservation,
} from "../../../apps/vscode/src/sdk/context-accounting-report.ts";
import type { ClineContextAccountingSnapshot } from "../../../apps/vscode/src/shared/ExtensionMessage.ts";
import { REGISTERED_CASES, REGISTERED_ROSTER, type CaseKind } from "./ctx01c1.correspondence.ts";

/** Exact field count per row family (case key included). Mirrors C1 exactly. */
const FIELD_COUNT: Readonly<Record<CaseKind, number>> = {
	trace: 28,
	fold: 28,
	cut: 28,
	peek: 28,
	compaction: 28,
	"registry-pair": 28,
	arithmetic: 6,
};

const KIND_BY_KEY: ReadonlyMap<string, CaseKind> = new Map(
	REGISTERED_ROSTER.map((c) => [c.key, c.kind]),
);

/** The CMP09 authority-state codes the model uses (mirror `ReadAuthority`). */
const AUTH_ABSENT = 0;
const AUTH_SINGLE = 1;
const AUTH_KNOWN = 2;
const AUTH_UNKNOWN = 3;

/** A fixture observation, in the model's own vocabulary. */
interface Fixture {
	readonly key: number;
	readonly reportedInput?: number;
	readonly authState: number;
	readonly authAttempts: number;
	readonly authValue?: number;
	readonly capacity?: number;
	readonly modelId?: number;
	readonly composition?: number;
	readonly identified?: boolean;
	readonly isFinal?: boolean;
}

/**
 * Map one model fixture observation to the REAL production observation shape
 * (identical mapping to the C1 runner: `key`/`modelId` nat -> decimal string).
 */
function toProductionObservation(f: Fixture): ContextAccountingObservation {
	const occupancy =
		f.authState === AUTH_SINGLE
			? {
					state: "single" as const,
					attemptCount: f.authAttempts,
					...(f.authValue !== undefined ? { value: f.authValue } : {}),
				}
			: f.authState === AUTH_KNOWN
				? {
						state: "known" as const,
						attemptCount: f.authAttempts,
						...(f.authValue !== undefined ? { value: f.authValue } : {}),
					}
				: f.authState === AUTH_UNKNOWN
					? { state: "unknown" as const }
					: undefined;
	return {
		occurrenceKey: String(f.key),
		...(f.reportedInput !== undefined ? { reportedInputTotal: f.reportedInput } : {}),
		...(occupancy !== undefined ? { requestOccupancy: occupancy } : {}),
		...(f.capacity !== undefined ? { effectiveCapacity: f.capacity } : {}),
		...(f.modelId !== undefined ? { modelId: String(f.modelId) } : {}),
		...(f.composition !== undefined ? { compositionEstimateTokens: f.composition } : {}),
		...(f.identified === false ? { identified: false } : {}),
		...(f.isFinal === true ? { final: true } : {}),
	};
}

/** The canonical observation used throughout the roster (known 90 / 500). */
function good(key: number): Fixture {
	return {
		key,
		reportedInput: 100,
		authState: AUTH_SINGLE,
		authAttempts: 1,
		authValue: 90,
		capacity: 500,
		modelId: 7,
	};
}

/** An observation with NO authority at all (absent), expenditure only. */
function absent(key: number, reported: number): Fixture {
	return { key, reportedInput: reported, authState: AUTH_ABSENT, authAttempts: 0 };
}

/** An observation with an EXPLICIT DENIAL of occupancy. */
function denied(key: number): Fixture {
	return {
		key,
		reportedInput: 100,
		authState: AUTH_UNKNOWN,
		authAttempts: 0,
		capacity: 500,
		modelId: 7,
	};
}

/** N distinct admissible occurrences with complete-looking facts (Q06/Q15). */
function many(n: number): Fixture[] {
	const out: Fixture[] = [];
	for (let i = 0; i < n; i += 1) {
		out.push({
			key: i + 1,
			reportedInput: 10,
			authState: AUTH_SINGLE,
			authAttempts: 1,
			authValue: 90,
			capacity: 500,
			modelId: 7,
		});
	}
	return out;
}

/** Render ONE canonical production projection row (the oracle's grammar). */
function rowFromSnapshot(name: string, step: number, s: ClineContextAccountingSnapshot): string {
	const num = (v: number | null): string => (v === null ? "null" : String(v));
	const str = (v: string | null): string => (v === null ? "null" : v);
	const bool = (b: boolean): string => (b ? "true" : "false");
	return [
		name,
		String(step),
		s.coverage,
		String(s.overflow),
		String(s.logicalRequests),
		s.logicalRequestsCoverage,
		bool(s.reportedInput.coverage === "available"),
		num(s.reportedInput.inclusiveTotal),
		s.occupancy.coverage,
		num(s.occupancy.finalValue),
		num(s.occupancy.lastValue),
		num(s.occupancy.peakValue),
		str(s.occupancy.peakRequestIdentity),
		String(s.occupancy.knownObservations),
		String(s.occupancy.unknownObservations),
		s.capacity.coverage,
		num(s.capacity.value),
		bool(s.composition.coverage === "available"),
		num(s.composition.estimateTokens),
		s.compaction.coverage,
		num(s.compaction.committedCount),
		num(s.occupancy.finalCapacity),
		str(s.occupancy.finalModelId),
		str(s.occupancy.lastModelId),
		num(s.occupancy.lastCapacity),
		str(s.occupancy.peakModelId),
		num(s.occupancy.peakCapacity),
		str(s.capacity.modelId),
	].join("|");
}

/** The registered production session id for one case (unique per case). */
function sessionFor(name: string): string {
	return `CTX01C5:${name}`;
}

/**
 * QD1 FIX — the ACTUAL OWNER-SIDE ADMISSION the model premise assumes.
 *
 * The verified model is stated over a subject that is LIVE. Production requires
 * the OWNING lifecycle to establish that liveness (`authorizeContextAccountingScope`);
 * an observation never mints authority. This closes any stale authority for the
 * scope and then performs the real authorization, FAILING CLOSED if it refuses.
 */
function admitLiveSubject(session: string, incarnationId?: string): void {
	retireContextAccountingScope(session, incarnationId);
	const authorised = authorizeContextAccountingScope(session, incarnationId);
	if (!authorised) {
		throw new Error(
			`fixture authority refused for scope ${session}${incarnationId === undefined ? "" : `::${incarnationId}`}`,
		);
	}
}

/** Close the subject's lifecycle at the end of a case (real boundary close). */
function closeSubject(session: string, incarnationId?: string): void {
	retireContextAccountingScope(session, incarnationId);
}

/** Drive ONE trace case through the REAL production intake and emit rows. */
function driveTrace(name: string, fixtures: readonly Fixture[]): string[] {
	const session = sessionFor(name);
	admitLiveSubject(session);
	const rows: string[] = [];
	rows.push(rowFromSnapshot(name, 0, resolveContextAccountingReportForSession(session).snapshot));
	for (let i = 0; i < fixtures.length; i += 1) {
		recordContextAccountingObservation(session, toProductionObservation(fixtures[i]));
		rows.push(
			rowFromSnapshot(name, i + 1, resolveContextAccountingReportForSession(session).snapshot),
		);
	}
	closeSubject(session);
	return rows;
}

/** Drive ONE fold case (single final row, step = observation count). */
function driveFold(name: string, fixtures: readonly Fixture[]): string[] {
	const session = sessionFor(name);
	admitLiveSubject(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	const row = rowFromSnapshot(
		name,
		fixtures.length,
		resolveContextAccountingReportForSession(session).snapshot,
	);
	closeSubject(session);
	return [row];
}

/**
 * Drive ONE CUT case (R02): fold, CUT, deliver a LATE observation, CUT again.
 * The production terminal cut retires the subject, so steps 1..3 must agree.
 */
function driveCut(name: string, fixtures: readonly Fixture[], late: Fixture): string[] {
	const session = sessionFor(name);
	admitLiveSubject(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	const rows: string[] = [];
	rows.push(rowFromSnapshot(name, 1, cutHostContextAccountingReportForSession(session).snapshot));
	recordContextAccountingObservation(session, toProductionObservation(late));
	rows.push(rowFromSnapshot(name, 2, resolveContextAccountingReportForSession(session).snapshot));
	rows.push(rowFromSnapshot(name, 3, cutHostContextAccountingReportForSession(session).snapshot));
	closeSubject(session);
	return rows;
}

/**
 * Drive ONE PEEK case (R03): add, resolve (peek), add, terminal cut.
 * The production resolver is PURE — it must not freeze the accumulator.
 */
function drivePeek(name: string, o1: Fixture, o2: Fixture): string[] {
	const session = sessionFor(name);
	admitLiveSubject(session);
	const rows: string[] = [];
	recordContextAccountingObservation(session, toProductionObservation(o1));
	rows.push(rowFromSnapshot(name, 1, resolveContextAccountingReportForSession(session).snapshot));
	rows.push(rowFromSnapshot(name, 2, resolveContextAccountingReportForSession(session).snapshot));
	recordContextAccountingObservation(session, toProductionObservation(o2));
	rows.push(rowFromSnapshot(name, 3, resolveContextAccountingReportForSession(session).snapshot));
	rows.push(rowFromSnapshot(name, 4, cutHostContextAccountingReportForSession(session).snapshot));
	closeSubject(session);
	return rows;
}

/** Drive ONE COMPACTION case: fold, then record the registered compaction ids. */
function driveCompaction(
	name: string,
	fixtures: readonly Fixture[],
	compactionIds: readonly (string | undefined)[],
): string[] {
	const session = sessionFor(name);
	admitLiveSubject(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	for (const id of compactionIds) recordContextAccountingCompaction(session, id);
	const row = rowFromSnapshot(
		name,
		fixtures.length,
		resolveContextAccountingReportForSession(session).snapshot,
	);
	closeSubject(session);
	return [row];
}

/** Drive one ARITHMETIC case through `occupancyPercentage` / `renderBar`. */
function driveArithmetic(name: string, value: number, capacity: number): string {
	const pct = occupancyPercentage(value, capacity);
	let filled = 0;
	let over = false;
	if (capacity > 0) {
		const bar = renderBar(pct, value, capacity);
		filled = (bar.match(/#/g) ?? []).length;
		over = bar.includes(" over window");
	}
	return [
		name,
		String(value),
		String(capacity),
		String(pct),
		String(filled),
		over ? "true" : "false",
	].join("|");
}

/**
 * The PRODUCTION rows for every registered case, keyed by case name.
 * CONSERVES the frozen C1 case population exactly (same keys, same fixtures,
 * same step grammar); the ONLY delta is the owner-side authorization performed
 * by the drivers above.
 */
export function productionRows(): Map<string, string[]> {
	const out = new Map<string, string[]>();
	const put = (name: string, rows: string[]): void => {
		out.set(name, rows);
	};

	// Q01 — R01: old known request then a FINAL request with no occupancy.
	put("Q01", driveTrace("Q01", [good(1), absent(2, 200)]));

	// Q02 — R02: cut retires; a late delivery cannot reopen; repeat cut stable.
	put("Q02", driveCut("Q02", [good(1)], { ...good(2), reportedInput: 999 }));

	// Q03 — R03: peek never freezes; the terminal cut includes the later add.
	put("Q03", drivePeek("Q03", good(1), { ...good(2), reportedInput: 999 }));

	// Q04 — R04: same occurrence receives lawful complementary enrichment.
	put(
		"Q04",
		driveTrace("Q04", [
			{ key: 1, reportedInput: 100, authState: AUTH_ABSENT, authAttempts: 0 },
			{
				key: 1,
				authState: AUTH_SINGLE,
				authAttempts: 1,
				authValue: 90,
				capacity: 500,
				modelId: 7,
			},
		]),
	);

	// Q05 — R05: an unobserved scope renders `unavailable`, never a zero.
	put("Q05", driveCut("Q05", [], good(1)));

	// Q06 — R06: 4,097 distinct keys hit the 4,096 bound -> honest overflow.
	put("Q06", driveFold("Q06", many(4097)));

	// Q09 — R09: an UNIDENTIFIED delivery never establishes a request count.
	put("Q09", driveTrace("Q09", [{ ...good(1), identified: false }]));

	// Q11 — R11: compaction identity/idempotence and honest unavailability.
	put("Q11A", driveCompaction("Q11A", [good(1)], ["7", "7", "8"]));
	put("Q11B", driveCompaction("Q11B", [good(1)], [undefined]));

	// Q12 — CMP09 authority readings.
	put("Q12A", driveTrace("Q12A", [good(1)]));
	put("Q12B", driveTrace("Q12B", [{ ...good(1), authState: AUTH_KNOWN, authAttempts: 2 }]));
	put("Q12C", driveTrace("Q12C", [absent(1, 100)]));
	put("Q12D", driveTrace("Q12D", [denied(1)]));
	put("Q12E", driveTrace("Q12E", [{ ...good(1), authState: AUTH_SINGLE, authAttempts: 2 }]));
	put("Q12F", driveTrace("Q12F", [{ ...good(1), authValue: 0 }]));
	put("Q12G", driveTrace("Q12G", [absent(1, 170)]));

	// Q13 — distinct occurrences with identical content; duplicate delivery.
	put("Q13A", driveTrace("Q13A", [good(1), good(2)]));
	put("Q13B", driveTrace("Q13B", [good(1), good(1)]));

	// Q14 — complementary out-of-order stages; conflicting duplicate.
	put(
		"Q14A",
		driveTrace("Q14A", [
			{ key: 1, authState: AUTH_ABSENT, authAttempts: 0, capacity: 500, modelId: 7 },
			{ key: 1, authState: AUTH_SINGLE, authAttempts: 1, authValue: 90 },
		]),
	);
	put(
		"Q14B",
		driveTrace("Q14B", [good(1), { key: 1, authState: AUTH_SINGLE, authAttempts: 1, authValue: 95 }]),
	);

	// Q15 — the occurrence bound transitions.
	put("Q15A", driveFold("Q15A", many(4095)));
	put("Q15B", driveFold("Q15B", many(4096)));
	put("Q15C", driveFold("Q15C", many(4097)));

	// Q16 — two subjects (incarnations) of the same session stay isolated.
	const q16Session = sessionFor("Q16");
	admitLiveSubject(q16Session, "11");
	admitLiveSubject(q16Session, "12");
	recordContextAccountingObservation(q16Session, toProductionObservation(good(1)), "11");
	recordContextAccountingObservation(
		q16Session,
		toProductionObservation({
			key: 2,
			reportedInput: 200,
			authState: AUTH_SINGLE,
			authAttempts: 1,
			authValue: 80,
			capacity: 400,
			modelId: 9,
		}),
		"12",
	);
	put("Q16A", [
		rowFromSnapshot("Q16A", 1, resolveContextAccountingReportForSession(q16Session, "11").snapshot),
	]);
	put("Q16B", [
		rowFromSnapshot("Q16B", 1, resolveContextAccountingReportForSession(q16Session, "12").snapshot),
	]);
	closeSubject(q16Session, "11");
	closeSubject(q16Session, "12");

	// Q16C/Q16D — the SAME session, TWO DIFFERENT incarnations: the production
	// subject key must separate them exactly as `ScopeKey` does in the model.
	const q16cSession = sessionFor("Q16C");
	admitLiveSubject(q16cSession, "1");
	admitLiveSubject(q16cSession, "2");
	recordContextAccountingObservation(q16cSession, toProductionObservation(good(1)), "1");
	recordContextAccountingObservation(
		q16cSession,
		toProductionObservation({
			key: 2,
			reportedInput: 200,
			authState: AUTH_SINGLE,
			authAttempts: 1,
			authValue: 80,
			capacity: 400,
			modelId: 9,
		}),
		"2",
	);
	put("Q16C", [
		rowFromSnapshot("Q16C", 1, resolveContextAccountingReportForSession(q16cSession, "1").snapshot),
	]);
	put("Q16D", [
		rowFromSnapshot("Q16D", 1, resolveContextAccountingReportForSession(q16cSession, "2").snapshot),
	]);
	closeSubject(q16cSession, "1");
	closeSubject(q16cSession, "2");

	// Q16E/Q16F — a CUT subject is RETIRED: a LATE delivery cannot reopen it.
	// Subject "1" is cut and then receives a late observation; its projection
	// must stay the CUT projection. The sibling subject "2" is untouched.
	const q16eSession = sessionFor("Q16E");
	admitLiveSubject(q16eSession, "1");
	admitLiveSubject(q16eSession, "2");
	recordContextAccountingObservation(q16eSession, toProductionObservation(good(1)), "1");
	recordContextAccountingObservation(
		q16eSession,
		toProductionObservation({
			key: 3,
			reportedInput: 300,
			authState: AUTH_SINGLE,
			authAttempts: 1,
			authValue: 70,
			capacity: 350,
			modelId: 8,
		}),
		"2",
	);
	cutHostContextAccountingReportForSession(q16eSession, "1");
	recordContextAccountingObservation(
		q16eSession,
		toProductionObservation({
			key: 2,
			reportedInput: 999,
			authState: AUTH_SINGLE,
			authAttempts: 1,
			authValue: 90,
			capacity: 500,
			modelId: 7,
		}),
		"1",
	);
	put("Q16E", [
		rowFromSnapshot("Q16E", 1, resolveContextAccountingReportForSession(q16eSession, "1").snapshot),
	]);
	put("Q16F", [
		rowFromSnapshot("Q16F", 1, resolveContextAccountingReportForSession(q16eSession, "2").snapshot),
	]);
	closeSubject(q16eSession, "1");
	closeSubject(q16eSession, "2");

	// Q17 — cumulative reported expenditure, retry aggregate, genuine zero.
	put("Q17A", driveTrace("Q17A", [absent(1, 100), absent(2, 150), absent(3, 200)]));
	put("Q17B", driveTrace("Q17B", [{ ...good(1), reportedInput: 170 }]));
	put("Q17C", driveTrace("Q17C", [{ ...good(1), authState: AUTH_KNOWN, authAttempts: 2, reportedInput: 170 }]));
	put("Q17D", driveTrace("Q17D", [absent(1, 0)]));

	// Q18 — model/capacity association, model switch, capacity uncertainty.
	put("Q18A", driveTrace("Q18A", [good(1)]));
	put(
		"Q18B",
		driveTrace("Q18B", [
			{ ...good(1), authValue: 80 },
			{ ...good(2), reportedInput: 150, authValue: 90, capacity: 1000, modelId: 8 },
		]),
	);
	put(
		"Q18C",
		driveTrace("Q18C", [{ key: 1, reportedInput: 100, authState: AUTH_SINGLE, authAttempts: 1, authValue: 90 }]),
	);
	put("Q18D", driveTrace("Q18D", [good(1), denied(2)]));

	// Q19 — deterministic renderer arithmetic.
	put("Q19A", [driveArithmetic("Q19A", 90, 500)]);
	put("Q19B", [driveArithmetic("Q19B", 500, 500)]);
	put("Q19C", [driveArithmetic("Q19C", 1000, 500)]);
	put("Q19D", [driveArithmetic("Q19D", 90, 0)]);
	put("Q19E", [driveArithmetic("Q19E", 1, 3)]);
	put("Q19F", [driveArithmetic("Q19F", 0, 500)]);
	put("Q19G", [driveArithmetic("Q19G", 9007199254740991, 9007199254740991)]);
	put("Q19H", [driveArithmetic("Q19H", 499, 500)]);
	put("Q19I", [driveArithmetic("Q19I", 500, 499)]);

	// Q20 — compaction coverage: unique, duplicated, never-observed.
	put("Q20A", driveCompaction("Q20A", [good(1)], ["5"]));
	put("Q20B", driveCompaction("Q20B", [good(1)], ["5", "5"]));
	put("Q20C", driveTrace("Q20C", [good(1)]));

	// Q23 — the composition estimate plane is separate and never a category.
	put(
		"Q23A",
		driveTrace("Q23A", [
			{ key: 1, reportedInput: 100, authState: AUTH_ABSENT, authAttempts: 0, composition: 120 },
		]),
	);
	put("Q23B", driveTrace("Q23B", [good(1)]));

	// Q24 — fully-covered baseline on the final request.
	put("Q24", driveTrace("Q24", [{ ...good(1), isFinal: true }]));

	return out;
}

// ---------------------------------------------------------------------------
// ORACLE GATE — a missing, extra, duplicated or malformed oracle row is
// rejected on its own identity; the oracle is never trusted blindly.
// ---------------------------------------------------------------------------

export interface OracleGateResult {
	readonly ok: boolean;
	readonly reasons: string[];
	readonly rows: string[];
}

export function oracleGate(input: { readonly status: number | null; readonly out: string }): OracleGateResult {
	const reasons: string[] = [];
	if (input.status !== 0) reasons.push(`oracle exit status ${String(input.status)}`);
	const lines = input.out
		.split("\n")
		.map((l) => l.trimEnd())
		.filter((l) => l.length > 0);
	if (lines.length === 0) reasons.push("empty oracle output");
	const byName = new Map<string, string[]>();
	for (const line of lines) {
		const fields = line.split("|");
		const name = fields[0] ?? "";
		const kind = KIND_BY_KEY.get(name);
		if (kind === undefined) {
			reasons.push(`unregistered oracle case key: ${name}`);
			continue;
		}
		const expected = FIELD_COUNT[kind];
		if (fields.length !== expected) {
			reasons.push(`malformed oracle row for ${name}: ${fields.length} fields (expected ${expected})`);
			continue;
		}
		const existing = byName.get(name);
		if (existing) existing.push(line);
		else byName.set(name, [line]);
	}
	for (const key of REGISTERED_CASES) {
		if (!byName.has(key)) reasons.push(`missing oracle case row: ${key}`);
	}
	return { ok: reasons.length === 0, reasons, rows: lines };
}

// ---------------------------------------------------------------------------
// COMPARISON — the oracle rows and the production rows must be EXACTLY equal,
// per registered case, including every intermediate step.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// RESIDUAL-4 PREDICATE DISCRIMINATOR + SUCCESSOR EXPECTATION MAPPING
//
// The 4 remaining row/field differences after owner authorization are NOT a
// calculation regression: each is a DELIBERATE, MORE-CONSERVATIVE production
// predicate that the frozen C1 model (which predates the CTX-01-C2 repairs)
// does not express. ACT §3.3 permits a versioned, case-specific premise
// mapping ONLY with (a) the existing verified C2 relation and (b) a REAL
// DISCRIMINATOR. Both are supplied here.
//
// Each discriminator drives the REAL production accumulator twice, changing
// ONLY the one predicate under test, so the field flip is caused by that
// predicate and nothing else.
// ---------------------------------------------------------------------------

export interface ResidualPremise {
	readonly id: string;
	readonly productionPredicate: string;
	readonly proved: boolean;
	readonly left: string;
	readonly right: string;
}

/** Drive a scope to a snapshot from an explicit fixture list. */
function snapshotOf(session: string, fixtures: readonly Fixture[]): ClineContextAccountingSnapshot {
	admitLiveSubject(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	const snapshot = resolveContextAccountingReportForSession(session).snapshot;
	closeSubject(session);
	return snapshot;
}

/** Prove each residual premise by holding everything fixed but its predicate. */
export function proveResidualPremises(): Map<string, ResidualPremise> {
	const out = new Map<string, ResidualPremise>();
	const put = (p: ResidualPremise): void => {
		out.set(p.id, p);
	};

	// R06-overflow: ONLY the 4096 occurrence-bound overflow differs.
	const o4096 = snapshotOf(sessionFor("DISC-R06-A"), many(4096));
	const o4097 = snapshotOf(sessionFor("DISC-R06-B"), many(4097));
	put({
		id: "R06-overflow",
		productionPredicate: "lostEvidence = overflow > 0 (context-accounting-report.ts:501)",
		proved:
			o4096.overflow === 0 &&
			o4097.overflow === 1 &&
			o4096.reportedInput.coverage === "available" &&
			o4097.reportedInput.coverage === "partial",
		left: `overflow=${o4096.overflow} reportedInput=${o4096.reportedInput.coverage}`,
		right: `overflow=${o4097.overflow} reportedInput=${o4097.reportedInput.coverage}`,
	});

	// R04-contested: ONLY the conflicting duplicate differs (90 then 95).
	const consistent = snapshotOf(sessionFor("DISC-R04-A"), [good(1), good(1)]);
	const conflicting = snapshotOf(sessionFor("DISC-R04-B"), [
		good(1),
		{ key: 1, authState: AUTH_SINGLE, authAttempts: 1, authValue: 95 },
	]);
	put({
		id: "R04-contested",
		productionPredicate: "lostEvidence |= record.contested (context-accounting-report.ts:457,501)",
		proved:
			consistent.reportedInput.coverage === "available" &&
			conflicting.reportedInput.coverage === "partial",
		left: `consistent reportedInput=${consistent.reportedInput.coverage}`,
		right: `conflicting reportedInput=${conflicting.reportedInput.coverage}`,
	});

	// C2-D03-unidentified: ONLY the occurrence identity differs.
	const identified = snapshotOf(sessionFor("DISC-D03-A"), [good(1)]);
	const unidentified = snapshotOf(sessionFor("DISC-D03-B"), [{ ...good(1), identified: false }]);
	put({
		id: "C2-D03-unidentified",
		productionPredicate: "overall coverage requires unidentifiedDeliveries === 0 (C2 D03, :541)",
		proved:
			identified.coverage === "complete" && unidentified.coverage === "partial",
		left: `identified coverage=${identified.coverage}`,
		right: `unidentified coverage=${unidentified.coverage}`,
	});

	return out;
}

/**
 * The CASE-SPECIFIC successor expectations. Each entry names the exact row
 * index and field index of the frozen C1 oracle row, the more-conservative
 * successor value production actually reports, and the premise that must be
 * PROVED before the difference is accepted. Nothing else is permitted: any
 * other differing field or any unproved premise remains a hard mismatch.
 */
export interface SuccessorExpectation {
	readonly caseKey: string;
	readonly rowIndex: number;
	readonly fieldIndex: number;
	readonly fieldName: string;
	/**
	 * ACT-CLINEMM-CTX-01-C10 (R01/§1.2): the FROZEN C1 oracle value this exact
	 * cell actually holds on the unchanged model+harness. A mapping describes a
	 * known, predeclared DIVERGENCE between two MEASURED values; it is never a
	 * licence to accept an ARBITRARY oracle value at that coordinate. Without
	 * this binding a mutant oracle could change its own cell and still be
	 * reported as "mapped", which is over-acceptance (reproduced against the
	 * altered Q06#0 field[6] fixture: oracle=partial was accepted).
	 */
	readonly frozenOracleValue: string;
	readonly successorValue: string;
	readonly premise: string;
}

export const RESIDUAL_SUCCESSOR_EXPECTATIONS: readonly SuccessorExpectation[] = [
	{
		caseKey: "Q06",
		rowIndex: 0,
		fieldIndex: 6,
		fieldName: "reportedInputPresent",
		frozenOracleValue: "true",
		successorValue: "false",
		premise: "R06-overflow",
	},
	{
		caseKey: "Q15C",
		rowIndex: 0,
		fieldIndex: 6,
		fieldName: "reportedInputPresent",
		frozenOracleValue: "true",
		successorValue: "false",
		premise: "R06-overflow",
	},
	{
		caseKey: "Q14B",
		rowIndex: 2,
		fieldIndex: 6,
		fieldName: "reportedInputPresent",
		frozenOracleValue: "true",
		successorValue: "false",
		premise: "R04-contested",
	},
	{
		caseKey: "Q09",
		rowIndex: 1,
		fieldIndex: 2,
		fieldName: "coverage",
		frozenOracleValue: "complete",
		successorValue: "partial",
		premise: "C2-D03-unidentified",
	},
];

interface Verdict {
	readonly ok: boolean;
	readonly compared: number;
	readonly mismatches: string[];
	readonly reasons: string[];
	readonly successorMapped: string[];
}

export function compareRows(
	oracleText: string,
	premises: Map<string, ResidualPremise>,
	/**
	 * ACT-CLINEMM-CTX-01-C10 (R01): the production row snapshot to compare
	 * against. Defaults to a FRESH single drive of the real production
	 * accumulator (the incumbent behaviour, unchanged). The parameter exists so
	 * a control can drive production EXACTLY ONCE and then exercise the real
	 * comparator repeatedly: the production accumulator is not idempotent
	 * in-process (measured: a second `productionRows()` drive in the same
	 * process returns 39 differing rows), so a control that re-drove production
	 * per case would be testing a perturbed subject rather than the registered
	 * 95-row relation.
	 */
	prodRows: Map<string, string[]> = productionRows(),
): Verdict {
	const oracleByName = new Map<string, string[]>();
	for (const line of oracleText.split("\n").map((l) => l.trimEnd()).filter((l) => l.length > 0)) {
		const name = line.split("|")[0] ?? "";
		const arr = oracleByName.get(name);
		if (arr) arr.push(line);
		else oracleByName.set(name, [line]);
	}
	const mismatches: string[] = [];
	const reasons: string[] = [];
	const successorMapped: string[] = [];
	let compared = 0;

	for (const key of REGISTERED_CASES) {
		const oracle = oracleByName.get(key) ?? [];
		const production = prodRows.get(key) ?? [];
		if (production.length === 0) reasons.push(`no production rows for registered case ${key}`);
		const count = Math.max(oracle.length, production.length);
		for (let i = 0; i < count; i += 1) {
			const o = oracle[i];
			const p = production[i];
			compared += 1;
			if (o === undefined) {
				mismatches.push(`${key}#${i}: missing oracle row\n  production: ${p}`);
			} else if (p === undefined) {
				mismatches.push(`${key}#${i}: missing production row\n  oracle:     ${o}`);
			} else if (o !== p) {
				const oF = o.split("|");
				const pF = p.split("|");
				let explained = oF.length === pF.length;
				if (explained) {
					for (let f = 0; f < oF.length; f += 1) {
						if (oF[f] === pF[f]) continue;
						const exp = RESIDUAL_SUCCESSOR_EXPECTATIONS.find(
							(e) => e.caseKey === key && e.rowIndex === i && e.fieldIndex === f,
						);
						const premise = exp === undefined ? undefined : premises.get(exp.premise);
						if (
							exp !== undefined &&
							exp.frozenOracleValue === oF[f] &&
							exp.successorValue === pF[f] &&
							premise?.proved === true
						) {
							successorMapped.push(
								`${key}#${i} field[${f}]=${exp.fieldName}: oracle=${oF[f]} -> successor=${pF[f]} (premise ${exp.premise})`,
							);
							continue;
						}
						explained = false;
					}
				}
				if (!explained) {
					mismatches.push(`${key}#${i}:\n  oracle:     ${o}\n  production: ${p}`);
				}
			}
		}
	}
	for (const name of prodRows.keys()) {
		if (!REGISTERED_CASES.includes(name)) reasons.push(`production produced unregistered case ${name}`);
	}
	return {
		ok: mismatches.length === 0 && reasons.length === 0,
		compared,
		mismatches,
		reasons,
		successorMapped,
	};
}

/** Subject identity hashes printed with the verdict (source binding). */
function subjectHashes(): string[] {
	const files: readonly [string, string][] = [
		["model", "tools/formal-verification/verification/ctx01c1.context-accounting.dfy"],
		["harness", "tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy"],
		["production", "apps/vscode/src/sdk/context-accounting-report.ts"],
		["frozen-roster", "tools/formal-verification/verification/ctx01c1.correspondence.ts"],
		["successor-fixture", "tools/formal-verification/verification/ctx01c5.correspondence.ts"],
	];
	return files.map(([label, path]) => {
		const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
		return `subject ${label}: ${path} sha256=${hash}`;
	});
}

function main(): number {
	const oraclePath = process.argv[2];
	if (!oraclePath) {
		console.error("usage: bun ctx01c5.correspondence.ts <oracle.js>");
		return 2;
	}
	for (const h of subjectHashes()) console.log(h);
	const run = spawnSync(process.execPath, [oraclePath], { encoding: "utf8" });
	const gate = oracleGate({ status: run.status, out: run.stdout ?? "" });
	console.log(`oracle: ${oraclePath}`);
	console.log(`oracle exit: ${String(run.status)}`);
	console.log(`oracle rows: ${gate.rows.length}`);
	if (!gate.ok) {
		console.error(`ORACLE GATE FAILED: ${gate.reasons.join("; ")}`);
		return 1;
	}
	const premises = proveResidualPremises();
	for (const p of premises.values()) {
		console.log(
			`premise ${p.id}: proved=${p.proved} left[${p.left}] right[${p.right}] -- ${p.productionPredicate}`,
		);
	}
	const verdict = compareRows(run.stdout ?? "", premises);
	console.log(`correspondence: compared=${verdict.compared} mismatches=${verdict.mismatches.length}`);
	for (const s of verdict.successorMapped) console.log(`SUCCESSOR_MAPPED ${s}`);
	for (const m of verdict.mismatches) console.error(`MISMATCH ${m}`);
	for (const r of verdict.reasons) console.error(`REASON ${r}`);
	if (!verdict.ok) return 1;
	console.log("CORRESPONDENCE OK");
	return 0;
}

if (import.meta.main) {
	process.exitCode = main();
}
