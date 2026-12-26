/**
 * ACT-CLINEMM-OPD-01-C9-C2-C11-P-PLUS-DECISION-TO-TERMINAL-EXECUTABLE-CORRESPONDENCE-01
 * — STRICT FAIL-CLOSED C11 P+ correspondence comparator (schema v2).
 *
 * Versioned successor of the frozen C9 comparator
 * (`opd01c9c2c9.correspondence-comparator.ts`), which is NOT edited here.
 * It reads ONLY the two RAW artefacts (the freshly compiled C11 oracle stdout
 * and the real-witness stdout) and never copies an expected constant into an
 * observed row. It declares its own INDEPENDENT ordered roster, typed field
 * schema, closed enum vocabularies and per-row numeric floors, and it fails
 * closed on: duplicate row id, duplicate field key, missing/extra row, wrong
 * roster order, wrong field order, wrong type, out-of-enum value, value below
 * its declared floor, malformed line, projected-identity sentinel, raw
 * identity/bijection inconsistency, and any semantic value mismatch.
 *
 * Usage (bun):
 *   bun opd01c9c2c11.p-plus-correspondence-comparator.ts <expected.raw> <observed.raw>
 * Exit 0 = GREEN (every required row executed + every field matched), 1 = RED.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 */
import { readFileSync } from "node:fs";

// =====================================================================
// THE INDEPENDENT ORDERED P+ ROSTER (contract-declared, frozen before the
// final qualification execution)
// =====================================================================
type RowKind = "SNAPSHOT";

const ROSTER: ReadonlyArray<{ id: string; kind: RowKind }> = [
	{ id: "C11_POS_00_PRE_ACTIVATION", kind: "SNAPSHOT" },
	{ id: "C11_POS_01_ACTIVATED_STREAMING", kind: "SNAPSHOT" },
	{ id: "C11_POS_02_BOUND_A_PRE_APPROVAL", kind: "SNAPSHOT" },
	{ id: "C11_POS_03_LIVE_APPROVAL_MINTED", kind: "SNAPSHOT" },
	{ id: "C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED", kind: "SNAPSHOT" },
	{ id: "C11_POS_05_EXECUTOR_ADMITTED", kind: "SNAPSHOT" },
	{ id: "C11_POS_06_SAME_RUN_CONTINUATION", kind: "SNAPSHOT" },
	{ id: "C11_POS_07_TERMINAL_DELIVERED_ADMITTED", kind: "SNAPSHOT" },
	{ id: "C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT", kind: "SNAPSHOT" },
];

const ROW_PREFIX = "opd01c9c2c11:";

// =====================================================================
// CLOSED VOCABULARIES
// =====================================================================
const WRITER_VOCAB = new Set([
	"none",
	"unknown-legacy-writer",
	"task-start-init-task",
	"controller-epoch-transition-reseed",
	"interaction-handle-tool-approval",
	"interaction-resolve-tool-approval-yes-no",
	"controller-ask-response",
	"session-event-turn-complete-resumable-straggler-preserve",
]);
const PHASE_VOCAB = new Set([
	"idle",
	"streaming",
	"awaiting_approval",
	"awaiting_followup",
	"resumable",
	"completed",
	"error",
]);
const STATUS_VOCAB = new Set(["SNAPSHOT", "NOT_REACHED", "REACHED"]);
const APPROVED_VOCAB = new Set(["none", "yes", "no"]);
const ADMIT_VOCAB = new Set(["none", "admitted", "rejected"]);
/** the declared projection sentinel set: a projected identity may ONLY be 0
 * (absent), 11 (the trace's own runtime occurrence) or 1001 (the trace's own
 * minted approval). Anything else (in particular the 999 projection-failure
 * sentinel) is a projection failure, not a value. */
const OWNER_OCC_VOCAB = new Set([0, 11]);
const APPROVAL_SLOT_VOCAB = new Set([0, 1001]);

// =====================================================================
// THE TYPED FIELD SCHEMA (exact order, exact type, declared floor)
// =====================================================================
type FieldType = "bool" | "nat" | "enum" | "wlog";

interface FieldSpec {
	name: string;
	type: FieldType;
	vocab?: Set<string>;
	/** inclusive numeric floor when the field is a nat */
	floor?: number;
}

const SNAPSHOT_SCHEMA: ReadonlyArray<FieldSpec> = [
	{ name: "status", type: "enum", vocab: STATUS_VOCAB },
	{ name: "ownerBound", type: "bool" },
	{ name: "ownerOcc", type: "nat", floor: 0 },
	{ name: "pending", type: "bool" },
	{ name: "gen", type: "nat", floor: 0 },
	{ name: "dispOcc", type: "nat", floor: 0 },
	{ name: "phase", type: "enum", vocab: PHASE_VOCAB },
	{ name: "writer", type: "enum", vocab: WRITER_VOCAB },
	{ name: "normWrites", type: "nat", floor: 0 },
	{ name: "wlog", type: "wlog" },
	{ name: "registered", type: "bool" },
	{ name: "listenersTotal", type: "nat", floor: 0 },
	{ name: "authorityListeners", type: "nat", floor: 0 },
	{ name: "emitted", type: "nat", floor: 0 },
	{ name: "fanoutInvocations", type: "nat", floor: 0 },
	{ name: "authorityDeliveries", type: "nat", floor: 0 },
	{ name: "approvalSlot", type: "nat", floor: 0 },
	{ name: "approvalWriters", type: "nat", floor: 0 },
	{ name: "executor", type: "nat", floor: 0 },
	{ name: "approved", type: "enum", vocab: APPROVED_VOCAB },
	{ name: "admit", type: "enum", vocab: ADMIT_VOCAB },
	{ name: "settlements", type: "nat", floor: 0 },
	{ name: "settledWriters", type: "wlog" },
	{ name: "iterationsStarted", type: "nat", floor: 0 },
];


/**
 * PER-ROW DECLARED FLOORS / TYPE DISCRIMINATORS. These are the contract's
 * boundary claims about WHAT MUST ACTUALLY EXIST at that boundary (a boundary
 * whose claimed authority is absent is rejected, not silently compared).
 */
const ROW_FLOORS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
	C11_POS_01_ACTIVATED_STREAMING: { gen: 1, listenersTotal: 1, normWrites: 2 },
	C11_POS_02_BOUND_A_PRE_APPROVAL: {
		gen: 2,
		listenersTotal: 1,
		authorityDeliveries: 1,
		emitted: 1,
		ownerOcc: 11,
	},
	C11_POS_03_LIVE_APPROVAL_MINTED: {
		gen: 2,
		approvalSlot: 1001,
		approvalWriters: 1,
		ownerOcc: 11,
	},
	C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED: {
		gen: 2,
		normWrites: 6,
		approvalWriters: 2,
		ownerOcc: 11,
	},
	C11_POS_05_EXECUTOR_ADMITTED: { executor: 1, gen: 2, ownerOcc: 11 },
	C11_POS_06_SAME_RUN_CONTINUATION: {
		emitted: 2,
		iterationsStarted: 2,
		fanoutInvocations: 4,
		authorityDeliveries: 2,
		executor: 1,
	},
	C11_POS_07_TERMINAL_DELIVERED_ADMITTED: { emitted: 2, executor: 1 },
	C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT: {
		settlements: 1,
		normWrites: 7,
		emitted: 2,
		executor: 1,
		ownerOcc: 11,
	},
};

// =====================================================================
// PROBLEM ACCUMULATION (fail-closed: every defect is recorded and blocks)
// =====================================================================
const problems: string[] = [];
function problem(message: string): void {
	problems.push(message);
}

const NAT_RE = /^(0|[1-9][0-9]*)$/;

function checkField(side: string, rowId: string, spec: FieldSpec, value: string): void {
	if (spec.type === "bool") {
		if (value !== "true" && value !== "false") {
			problem(`${side}:${rowId}:${spec.name}: expected a boolean, got ${JSON.stringify(value)}`);
		}
		return;
	}
	if (spec.type === "nat") {
		if (!NAT_RE.test(value)) {
			problem(`${side}:${rowId}:${spec.name}: expected a natural, got ${JSON.stringify(value)}`);
			return;
		}
		const n = Number(value);
		const floor = ROW_FLOORS[rowId]?.[spec.name] ?? spec.floor ?? 0;
		if (n < floor) {
			problem(`${side}:${rowId}:${spec.name}: value ${n} is BELOW the declared floor ${floor}`);
		}
		return;
	}
	if (spec.type === "enum") {
		const vocab = spec.vocab;
		if (vocab === undefined || !vocab.has(value)) {
			problem(`${side}:${rowId}:${spec.name}: value ${JSON.stringify(value)} is outside the closed vocabulary`);
		}
		return;
	}
	// wlog: comma-joined ordered writer identities (empty string = no writer)
	if (value === "") return;
	for (const token of value.split(",")) {
		if (!WRITER_VOCAB.has(token)) {
			problem(`${side}:${rowId}:${spec.name}: unknown writer token ${JSON.stringify(token)}`);
		}
	}
}

interface ParsedRow {
	id: string;
	kind: RowKind;
	fields: Map<string, string>;
	order: string[];
}


function parseSide(
	side: "expected" | "observed",
	raw: string,
	beginMarker: string,
	endMarker: string,
): ParsedRow[] {
	const begin = raw.indexOf(beginMarker);
	if (begin < 0) {
		problem(`${side}: begin marker ${JSON.stringify(beginMarker)} is absent`);
		return [];
	}
	const end = raw.indexOf(endMarker, begin);
	if (end < 0) {
		problem(`${side}: end marker ${JSON.stringify(endMarker)} is absent`);
		return [];
	}
	const lines = raw.slice(begin + beginMarker.length, end).split(/\r?\n/);
	const rows: ParsedRow[] = [];
	const seen = new Set<string>();
	for (const line of lines) {
		const trimmed = line.trim();
		if (trimmed === "") continue;
		if (!trimmed.startsWith(ROW_PREFIX)) {
			problem(`${side}: malformed row line ${JSON.stringify(trimmed.slice(0, 120))}`);
			continue;
		}
		const parts = trimmed.slice(ROW_PREFIX.length).split("|");
		const id = parts[0];
		if (seen.has(id)) {
			problem(`${side}:${id}: DUPLICATE row id`);
			continue;
		}
		seen.add(id);
		const rosterEntry = ROSTER.find((entry) => entry.id === id);
		if (rosterEntry === undefined) {
			problem(`${side}:${id}: row id is NOT in the declared roster (extra row)`);
			continue;
		}
		const schema = SNAPSHOT_SCHEMA;
		const fields = new Map<string, string>();
		const order: string[] = [];
		for (const token of parts.slice(1)) {
			const eq = token.indexOf("=");
			if (eq <= 0) {
				problem(`${side}:${id}: malformed field token ${JSON.stringify(token)}`);
				continue;
			}
			const key = token.slice(0, eq);
			const value = token.slice(eq + 1);
			if (fields.has(key)) {
				problem(`${side}:${id}: DUPLICATE field key ${JSON.stringify(key)}`);
				continue;
			}
			fields.set(key, value);
			order.push(key);
		}
		const declared = schema.map((f) => f.name);
		for (const key of order) {
			if (!declared.includes(key)) {
				problem(`${side}:${id}: UNDECLARED field ${JSON.stringify(key)}`);
			}
		}
		for (const key of declared) {
			if (!fields.has(key)) {
				problem(`${side}:${id}: MISSING required field ${JSON.stringify(key)}`);
			}
		}
		const orderMatches = order.length === declared.length && order.every((key, i) => key === declared[i]);
		if (!orderMatches) {
			problem(`${side}:${id}: field order ${JSON.stringify(order)} does not match the declared order`);
		}
		for (const spec of schema) {
			const value = fields.get(spec.name);
			if (value === undefined) continue;
			checkField(side, id, spec, value);
		}
		const ownerOcc = fields.get("ownerOcc");
		if (ownerOcc !== undefined && NAT_RE.test(ownerOcc) && !OWNER_OCC_VOCAB.has(Number(ownerOcc))) {
			problem(`${side}:${id}: ownerOcc ${ownerOcc} is NOT a declared projection value (projection failure)`);
		}
		const approvalSlot = fields.get("approvalSlot");
		if (
			approvalSlot !== undefined &&
			NAT_RE.test(approvalSlot) &&
			!APPROVAL_SLOT_VOCAB.has(Number(approvalSlot))
		) {
			problem(`${side}:${id}: approvalSlot ${approvalSlot} is NOT a declared projection value (projection failure)`);
		}
		rows.push({ id, kind: rosterEntry.kind, fields, order });
	}
	return rows;
}


// =====================================================================
// RAW IDENTITY / BIJECTION VALIDATION (fail-closed)
// The rows carry PROJECTED identities; the RAW block is the only place the
// actual identities survive. It is validated BEFORE any row is compared so
// that a stale or incoherent identity refuses the whole comparison.
// =====================================================================
interface RawBlock {
	runId?: unknown;
	activeSessionId?: unknown;
	approvalRequestId?: unknown;
	initialSessionDispatch?: unknown;
	postDecisionSessionDispatch?: unknown;
	runStatus?: unknown;
	terminalEvents?: unknown;
	settlementWrites?: unknown;
	committedWrites?: unknown;
	executorAdmissions?: unknown;
	terminalAdmissionVerdicts?: unknown;
	approvalResults?: unknown;
	approvalRejection?: unknown;
	boundaryIdsCaptured?: unknown;
	continuationBoundaryCaptured?: unknown;
	postSettlementCaptured?: unknown;
}

function parseRawBlocks(observedRaw: string): RawBlock[] {
	const out: RawBlock[] = [];
	for (const line of observedRaw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed.startsWith("OPD01C9C2C11_RAW_OBSERVATIONS|")) continue;
		try {
			out.push(JSON.parse(trimmed.slice("OPD01C9C2C11_RAW_OBSERVATIONS|".length)) as RawBlock);
		} catch {
			problem("observed: a RAW_OBSERVATIONS block is not valid JSON");
		}
	}
	return out;
}

function nonEmptyString(v: unknown): boolean {
	return typeof v === "string" && v.length > 0;
}

function validateRawIdentities(observedRaw: string): void {
	const raw = parseRawBlocks(observedRaw);
	if (raw.length !== 1) {
		problem(`observed: expected exactly 1 RAW_OBSERVATIONS block, saw ${raw.length}`);
		return;
	}
	const r = raw[0];
	if (!nonEmptyString(r.runId)) problem("observed:raw: runId is absent or empty");
	if (!nonEmptyString(r.activeSessionId)) problem("observed:raw: activeSessionId is absent or empty");
	if (!nonEmptyString(r.approvalRequestId)) problem("observed:raw: approvalRequestId is absent or empty");
	if (r.approvalRequestId === r.runId) {
		problem("observed:raw: approvalRequestId is NOT distinct from runId (identity collapse)");
	}
	if (r.activeSessionId === r.runId) {
		problem("observed:raw: activeSessionId is NOT distinct from runId (identity collapse)");
	}

	const approvals = r.approvalResults;
	if (!Array.isArray(approvals)) {
		problem("observed:raw: approvalResults is not an array");
	} else if (approvals.length !== 1) {
		problem(`observed:raw: expected EXACTLY ONE resolved approval, saw ${approvals.length}`);
	} else {
		const a = approvals[0] as Record<string, unknown>;
		if (a.approved !== true) problem("observed:raw: the resolved approval is not an affirmative YES");
		if (a.resolutionCount !== 1) {
			problem(`observed:raw: resolutionCount ${String(a.resolutionCount)} is not exactly 1`);
		}
		if (a.approvalRequestId !== undefined && a.approvalRequestId !== r.approvalRequestId) {
			problem("observed:raw: the resolved approval is NOT the minted approvalRequestId (stale identity)");
		}
	}
	if (r.approvalRejection !== undefined && r.approvalRejection !== null) {
		problem("observed:raw: an approval REJECTION was recorded on the affirmative leg");
	}

	const exec = r.executorAdmissions;
	if (!Array.isArray(exec)) {
		problem("observed:raw: executorAdmissions is not an array");
	} else if (exec.length !== 1) {
		problem(`observed:raw: expected EXACTLY ONE executor admission, saw ${exec.length}`);
	}

	const verdicts = r.terminalAdmissionVerdicts;
	if (!Array.isArray(verdicts)) {
		problem("observed:raw: terminalAdmissionVerdicts is not an array");
	} else if (verdicts.length !== 1) {
		problem(`observed:raw: expected EXACTLY ONE terminal admission verdict, saw ${verdicts.length}`);
	} else {
		const v = verdicts[0] as Record<string, unknown>;
		if (v.authorized !== true) problem("observed:raw: the terminal admission verdict is NOT authorized");
		if (v.incomingOccurrence !== r.runId) {
			problem("observed:raw: the terminal verdict's incomingOccurrence is NOT this run (stale identity)");
		}
	}

	if (!Array.isArray(r.terminalEvents) || r.terminalEvents.length !== 1) {
		problem(
			`observed:raw: expected EXACTLY ONE authentic terminal delivery, saw ${Array.isArray(r.terminalEvents) ? r.terminalEvents.length : "non-array"}`,
		);
	}
	if (!Array.isArray(r.settlementWrites) || r.settlementWrites.length !== 1) {
		problem(
			`observed:raw: expected EXACTLY ONE effective committed settlement write, saw ${Array.isArray(r.settlementWrites) ? r.settlementWrites.length : "non-array"}`,
		);
	}
	if (r.postSettlementCaptured !== true) {
		problem("observed:raw: the committed settlement was NOT observed (postSettlementCaptured != true)");
	}
	if (r.continuationBoundaryCaptured !== true) {
		problem("observed:raw: the same-run continuation boundary was NOT captured");
	}

	const before = r.initialSessionDispatch as { start?: unknown; send?: unknown } | undefined;
	const after = r.postDecisionSessionDispatch as { start?: unknown; send?: unknown } | undefined;
	if (before === undefined || after === undefined) {
		problem("observed:raw: the host dispatch counts were not both captured");
	} else if (before.start !== after.start || before.send !== after.send) {
		problem(
			`observed:raw: the matched approval caused host dispatch (before=${JSON.stringify(before)}, after=${JSON.stringify(after)})`,
		);
	}

	const ids = r.boundaryIdsCaptured;
	const rosterIds = ROSTER.map((e) => e.id);
	if (!Array.isArray(ids) || ids.length !== rosterIds.length || ids.some((id, i) => id !== rosterIds[i])) {
		problem(`observed:raw: boundaryIdsCaptured ${JSON.stringify(ids)} does not match the declared roster order`);
	}
}

// =====================================================================
// COMPARISON
// =====================================================================
interface RowResult {
	id: string;
	kind: RowKind;
	compared: number;
	passed: number;
	mismatches: Array<{ field: string; expected: string; observed: string }>;
}

function main(): number {
	const [, , expectedPath, observedPath] = process.argv;
	if (expectedPath === undefined || observedPath === undefined) {
		problem("usage: bun <comparator> <expected.raw> <observed.raw>");
		console.log(JSON.stringify({ status: "RED", problems, mismatches: 0 }, null, 1));
		return 1;
	}
	const expectedRaw = readFileSync(expectedPath, "utf8");
	const observedRaw = readFileSync(observedPath, "utf8");

	validateRawIdentities(observedRaw);
	// FAIL-CLOSED IDENTITY REFUSAL: when the raw identity/bijection block is
	// incoherent the comparison is refused BEFORE any row is consumed (the
	// verdict reports zero compared rows, never a partial comparison).
	if (problems.length > 0) {
		console.log(
			JSON.stringify(
				{ requiredRows: ROSTER.length, executedRows: 0, comparedFields: 0, passedFields: 0, problems, mismatches: 0, status: "RED", rows: [] },
				null,
				1,
			),
		);
		return 1;
	}

	const expectedRows = parseSide(
		"expected",
		expectedRaw,
		"OPD01C9C2C11_EXPECTED_ROWS_BEGIN",
		"OPD01C9C2C11_EXPECTED_ROWS_END",
	);
	const observedRows = parseSide(
		"observed",
		observedRaw,
		"OPD01C9C2C11_OBSERVED_ROWS_BEGIN",
		"OPD01C9C2C11_OBSERVED_ROWS_END",
	);

	const requiredIds = ROSTER.map((e) => e.id);
	const sideOrder = (side: "expected" | "observed", rows: Array<{ id: string }>): void => {
		const ids = rows.map((row) => row.id);
		for (const id of requiredIds) {
			if (!ids.includes(id)) problem(`${side}: missing required row "${id}"`);
		}
		if (ids.length !== requiredIds.length || ids.some((id, i) => id !== requiredIds[i])) {
			problem(`${side}: row order ${JSON.stringify(ids)} does not match the declared roster order`);
		}
	};
	sideOrder("expected", expectedRows);
	sideOrder("observed", observedRows);

	const results: RowResult[] = [];
	let comparedFields = 0;
	let passedFields = 0;
	for (const entry of ROSTER) {
		const e = expectedRows.find((row) => row.id === entry.id);
		const o = observedRows.find((row) => row.id === entry.id);
		const result: RowResult = { id: entry.id, kind: entry.kind, compared: 0, passed: 0, mismatches: [] };
		if (e === undefined || o === undefined) {
			results.push(result);
			continue;
		}
		for (const spec of SNAPSHOT_SCHEMA) {
			const ev = e.fields.get(spec.name);
			const ov = o.fields.get(spec.name);
			if (ev === undefined || ov === undefined) {
				problem(
					`${entry.id}: field "${spec.name}" is absent on one side (expected=${ev ?? "<absent>"}, observed=${ov ?? "<absent>"})`,
				);
				continue;
			}
			result.compared += 1;
			comparedFields += 1;
			if (ev === ov) {
				result.passed += 1;
				passedFields += 1;
			} else {
				result.mismatches.push({ field: spec.name, expected: ev, observed: ov });
			}
		}
		results.push(result);
	}

	const mismatches = results.reduce((sum, r) => sum + r.mismatches.length, 0);
	const status = problems.length === 0 && mismatches === 0 ? "GREEN" : "RED";
	const summary = {
		requiredRows: ROSTER.length,
		executedRows: results.filter((r) => r.compared > 0).length,
		requiredFields: results.reduce((sum, r) => sum + r.compared, 0),
		comparedFields,
		passedFields,
		problems,
		mismatches,
		status,
		rows: results,
	};
	console.log(JSON.stringify(summary, null, 1));
	return status === "GREEN" ? 0 : 1;
}

// NOTE: `process.exitCode` (not `process.exit`) so the strict verdict JSON is
// never truncated when stdout is a pipe.
process.exitCode = main();
