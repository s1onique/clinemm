// ACT-CLINEMM-CTX-01-C1 — NATIVE EXECUTABLE CORRESPONDENCE (CTX-01 accounting).
//
// The compiled VERIFIED Dafny oracle (`ctx01c1.correspondence-harness.dfy`,
// translated with verification enabled and executed as a native Bun process)
// emits one canonical row per REGISTERED case transfer. This runner
// independently captures the REAL PRODUCTION accumulator's rows for the SAME
// case population — through the production `recordContextAccountingObservation`
// / `recordContextAccountingCompaction` / `cutHostContextAccountingReportForSession`
// / `resolveContextAccountingReportForSession` / `occupancyPercentage` /
// `renderBar` functions themselves, not a restatement of their arithmetic — and
// requires an EXACT match.
//
// NORMALIZATION (documented abstraction boundary): the model's occurrence keys
// are `nat` while production identities are strings; the fixtures use the
// decimal string of the same number in both directions, so the correspondence
// is over IDENTICAL identities. The model's `modelId` is a `nat`; production's
// is a string: the fixtures use the decimal string of the same number. The
// bounded model does not model the CACHE planes (`cacheReadTotal` /
// `cacheWriteTotal`) nor the `stage` provenance labels; those are covered by
// the production regression witness and are NOT compared here.
//
// NECESSARY-BUT-NOT-SUFFICIENT: this establishes executable correspondence of
// the ACCOUNTING PROJECTION and the RENDERER ARITHMETIC only. It is not
// provider adherence or efficacy.
//
//   ~/.bun/bin/bun tools/formal-verification/verification/ctx01c1.correspondence.ts <oracle.js>
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
	cutHostContextAccountingReportForSession,
	occupancyPercentage,
	recordContextAccountingCompaction,
	recordContextAccountingObservation,
	releaseContextAccountingScope,
	renderBar,
	resolveContextAccountingReportForSession,
	type ContextAccountingObservation,
} from "../../../apps/vscode/src/sdk/context-accounting-report.ts";
import type { ClineContextAccountingSnapshot } from "../../../apps/vscode/src/shared/ExtensionMessage.ts";

/** The registry family a registered case belongs to. */
export type CaseKind =
	| "trace"
	| "fold"
	| "cut"
	| "peek"
	| "compaction"
	| "registry-pair"
	| "arithmetic";

/** The REGISTERED case roster — frozen before execution. */
export const REGISTERED_ROSTER: readonly { readonly key: string; readonly kind: CaseKind }[] = [
	{ key: "Q01", kind: "trace" },
	{ key: "Q02", kind: "cut" },
	{ key: "Q03", kind: "peek" },
	{ key: "Q04", kind: "trace" },
	{ key: "Q05", kind: "cut" },
	{ key: "Q06", kind: "fold" },
	{ key: "Q09", kind: "trace" },
	{ key: "Q11A", kind: "compaction" },
	{ key: "Q11B", kind: "compaction" },
	{ key: "Q12A", kind: "trace" },
	{ key: "Q12B", kind: "trace" },
	{ key: "Q12C", kind: "trace" },
	{ key: "Q12D", kind: "trace" },
	{ key: "Q12E", kind: "trace" },
	{ key: "Q12F", kind: "trace" },
	{ key: "Q12G", kind: "trace" },
	{ key: "Q13A", kind: "trace" },
	{ key: "Q13B", kind: "trace" },
	{ key: "Q14A", kind: "trace" },
	{ key: "Q14B", kind: "trace" },
	{ key: "Q15A", kind: "fold" },
	{ key: "Q15B", kind: "fold" },
	{ key: "Q15C", kind: "fold" },
	{ key: "Q16A", kind: "registry-pair" },
	{ key: "Q16B", kind: "registry-pair" },
	{ key: "Q16C", kind: "registry-pair" },
	{ key: "Q16D", kind: "registry-pair" },
	{ key: "Q16E", kind: "registry-pair" },
	{ key: "Q16F", kind: "registry-pair" },
	{ key: "Q17A", kind: "trace" },
	{ key: "Q17B", kind: "trace" },
	{ key: "Q17C", kind: "trace" },
	{ key: "Q17D", kind: "trace" },
	{ key: "Q18A", kind: "trace" },
	{ key: "Q18B", kind: "trace" },
	{ key: "Q18C", kind: "trace" },
	{ key: "Q18D", kind: "trace" },
	{ key: "Q19A", kind: "arithmetic" },
	{ key: "Q19B", kind: "arithmetic" },
	{ key: "Q19C", kind: "arithmetic" },
	{ key: "Q19D", kind: "arithmetic" },
	{ key: "Q19E", kind: "arithmetic" },
	{ key: "Q19F", kind: "arithmetic" },
	{ key: "Q19G", kind: "arithmetic" },
	{ key: "Q19H", kind: "arithmetic" },
	{ key: "Q19I", kind: "arithmetic" },
	{ key: "Q20A", kind: "compaction" },
	{ key: "Q20B", kind: "compaction" },
	{ key: "Q20C", kind: "trace" },
	{ key: "Q23A", kind: "trace" },
	{ key: "Q23B", kind: "trace" },
	{ key: "Q24", kind: "trace" },
];

/** The registered case keys, in roster order. */
export const REGISTERED_CASES: readonly string[] = REGISTERED_ROSTER.map((c) => c.key);

/** Exact field count per row family (case key included). */
const FIELD_COUNT: Readonly<Record<CaseKind, number>> = {
	// name|step|coverage|overflow|logicalRequests|logicalRequestsCoverage|
	// reportedInputPresent|reportedInputTotal|occupancyCoverage|finalValue|
	// lastValue|peakValue|peakKey|knownOccupancy|unknownOccupancy|
	// capacityCoverage|capacityValue|compositionPresent|compositionTokens|
	// compactionCoverage|committedCount|finalCapacity|finalModelId|
	// lastModelId|lastCapacity|peakModelId|peakCapacity|capacityModelId
	trace: 28,
	fold: 28,
	cut: 28,
	peek: 28,
	compaction: 28,
	"registry-pair": 28,
	// name|value|capacity|pct|barfill|overWindow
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
 * Map one model fixture observation to the REAL production observation shape.
 * Identity normalization: `key` (nat) → decimal string `occurrenceKey`;
 * `modelId` (nat) → decimal string. `authState` → the CMP09 three-valued
 * `PhysicalRequestOccupancy` record; `AUTH_ABSENT` → no authority record.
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
	return `CTX01:${name}`;
}

/** Drive ONE trace case through the REAL production intake and emit rows. */
function driveTrace(name: string, fixtures: readonly Fixture[]): string[] {
	const session = sessionFor(name);
	releaseContextAccountingScope(session);
	const rows: string[] = [];
	rows.push(rowFromSnapshot(name, 0, resolveContextAccountingReportForSession(session).snapshot));
	for (let i = 0; i < fixtures.length; i += 1) {
		recordContextAccountingObservation(session, toProductionObservation(fixtures[i]));
		rows.push(
			rowFromSnapshot(name, i + 1, resolveContextAccountingReportForSession(session).snapshot),
		);
	}
	releaseContextAccountingScope(session);
	return rows;
}

/** Drive ONE fold case (single final row, step = observation count). */
function driveFold(name: string, fixtures: readonly Fixture[]): string[] {
	const session = sessionFor(name);
	releaseContextAccountingScope(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	const row = rowFromSnapshot(
		name,
		fixtures.length,
		resolveContextAccountingReportForSession(session).snapshot,
	);
	releaseContextAccountingScope(session);
	return [row];
}

/**
 * Drive ONE CUT case (R02): fold, CUT, deliver a LATE observation, CUT again.
 * The production terminal cut retires the subject, so steps 1..3 must agree.
 */
function driveCut(name: string, fixtures: readonly Fixture[], late: Fixture): string[] {
	const session = sessionFor(name);
	releaseContextAccountingScope(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	const rows: string[] = [];
	rows.push(
		rowFromSnapshot(name, 1, cutHostContextAccountingReportForSession(session).snapshot),
	);
	recordContextAccountingObservation(session, toProductionObservation(late));
	rows.push(
		rowFromSnapshot(name, 2, resolveContextAccountingReportForSession(session).snapshot),
	);
	rows.push(
		rowFromSnapshot(name, 3, cutHostContextAccountingReportForSession(session).snapshot),
	);
	releaseContextAccountingScope(session);
	return rows;
}

/**
 * Drive ONE PEEK case (R03): add, resolve (peek), add, terminal cut.
 * The production resolver is PURE — it must not freeze the accumulator.
 */
function drivePeek(name: string, o1: Fixture, o2: Fixture): string[] {
	const session = sessionFor(name);
	releaseContextAccountingScope(session);
	const rows: string[] = [];
	recordContextAccountingObservation(session, toProductionObservation(o1));
	rows.push(rowFromSnapshot(name, 1, resolveContextAccountingReportForSession(session).snapshot));
	rows.push(rowFromSnapshot(name, 2, resolveContextAccountingReportForSession(session).snapshot));
	recordContextAccountingObservation(session, toProductionObservation(o2));
	rows.push(rowFromSnapshot(name, 3, resolveContextAccountingReportForSession(session).snapshot));
	rows.push(
		rowFromSnapshot(name, 4, cutHostContextAccountingReportForSession(session).snapshot),
	);
	releaseContextAccountingScope(session);
	return rows;
}

/** Drive ONE COMPACTION case: fold, then record the registered compaction ids. */
function driveCompaction(
	name: string,
	fixtures: readonly Fixture[],
	compactionIds: readonly (string | undefined)[],
): string[] {
	const session = sessionFor(name);
	releaseContextAccountingScope(session);
	for (const f of fixtures) recordContextAccountingObservation(session, toProductionObservation(f));
	for (const id of compactionIds) recordContextAccountingCompaction(session, id);
	const row = rowFromSnapshot(
		name,
		fixtures.length,
		resolveContextAccountingReportForSession(session).snapshot,
	);
	releaseContextAccountingScope(session);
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
	return [name, String(value), String(capacity), String(pct), String(filled), over ? "true" : "false"].join(
		"|",
	);
}

/** The PRODUCTION rows for every registered case, keyed by case name. */
function productionRows(): Map<string, string[]> {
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
	releaseContextAccountingScope(q16Session, "11");
	releaseContextAccountingScope(q16Session, "12");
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
	releaseContextAccountingScope(q16Session, "11");
	releaseContextAccountingScope(q16Session, "12");

	// Q16C/Q16D — the SAME session, TWO DIFFERENT incarnations: the production
	// subject key must separate them exactly as `ScopeKey` does in the model.
	const q16cSession = sessionFor("Q16C");
	releaseContextAccountingScope(q16cSession, "1");
	releaseContextAccountingScope(q16cSession, "2");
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
	releaseContextAccountingScope(q16cSession, "1");
	releaseContextAccountingScope(q16cSession, "2");

	// Q16E/Q16F — a CUT subject is RETIRED: a LATE delivery cannot reopen it.
	// Subject "1" is cut and then receives a late observation; its projection
	// must stay the CUT projection. The sibling subject "2" is untouched.
	const q16eSession = sessionFor("Q16E");
	releaseContextAccountingScope(q16eSession, "1");
	releaseContextAccountingScope(q16eSession, "2");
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
	releaseContextAccountingScope(q16eSession, "1");
	releaseContextAccountingScope(q16eSession, "2");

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
	put("Q18C", driveTrace("Q18C", [{ key: 1, reportedInput: 100, authState: AUTH_SINGLE, authAttempts: 1, authValue: 90 }]));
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

interface OracleGateResult {
	readonly ok: boolean;
	readonly reasons: string[];
	readonly rows: string[];
}

function oracleGate(input: { readonly status: number | null; readonly out: string }): OracleGateResult {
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

interface Verdict {
	readonly ok: boolean;
	readonly compared: number;
	readonly mismatches: string[];
	readonly reasons: string[];
}

function compareRows(oracleText: string): Verdict {
	const oracleByName = new Map<string, string[]>();
	for (const line of oracleText.split("\n").map((l) => l.trimEnd()).filter((l) => l.length > 0)) {
		const name = line.split("|")[0] ?? "";
		const arr = oracleByName.get(name);
		if (arr) arr.push(line);
		else oracleByName.set(name, [line]);
	}
	const prodRows = productionRows();
	const mismatches: string[] = [];
	const reasons: string[] = [];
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
				mismatches.push(`${key}#${i}:\n  oracle:     ${o}\n  production: ${p}`);
			}
		}
	}
	for (const name of prodRows.keys()) {
		if (!REGISTERED_CASES.includes(name)) reasons.push(`production produced unregistered case ${name}`);
	}
	return { ok: mismatches.length === 0 && reasons.length === 0, compared, mismatches, reasons };
}

/** Subject identity hashes printed with the verdict (source binding). */
function subjectHashes(): string[] {
	const files: readonly [string, string][] = [
		["model", "tools/formal-verification/verification/ctx01c1.context-accounting.dfy"],
		["harness", "tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy"],
		["production", "apps/vscode/src/sdk/context-accounting-report.ts"],
	];
	return files.map(([label, path]) => {
		const hash = createHash("sha256").update(readFileSync(path)).digest("hex");
		return `subject ${label}: ${path} sha256=${hash}`;
	});
}

function main(): number {
	const oraclePath = process.argv[2];
	if (!oraclePath) {
		console.error("usage: bun ctx01c1.correspondence.ts <oracle.js>");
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
	const verdict = compareRows(run.stdout ?? "");
	console.log(`correspondence: compared=${verdict.compared} mismatches=${verdict.mismatches.length}`);
	for (const m of verdict.mismatches) console.error(`MISMATCH ${m}`);
	for (const r of verdict.reasons) console.error(`REASON ${r}`);
	if (!verdict.ok) return 1;
	console.log("CORRESPONDENCE OK");
	return 0;
}

if (import.meta.main) {
	process.exitCode = main();
}


