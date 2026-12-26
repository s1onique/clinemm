/**
 * ACT-CLINEMM-OPD-01-C9-C2-C9-REGISTERED-BOUND-START-FINAL-QUALIFICATION-CLOSURE-01
 * — STRICT FAIL-CLOSED C9 correspondence comparator (schema v1).
 *
 * It reads ONLY the two RAW artefacts (the freshly compiled C9 oracle stdout
 * and the real-witness stdout) and never copies an expected constant into an
 * observed row. It declares its own INDEPENDENT ordered roster, typed field
 * schema, closed enum vocabularies and per-row numeric floors, and it fails
 * closed on: duplicate row id, duplicate field key, missing/extra row, wrong
 * roster order, wrong field order, wrong type, out-of-enum value, value below
 * its declared floor, malformed line, projected-identity sentinel, raw
 * identity/bijection inconsistency, and any semantic value mismatch.
 *
 * Usage (bun):
 *   bun opd01c9c2c9.correspondence-comparator.ts <expected.raw> <observed.raw>
 * Exit 0 = GREEN (every required row executed + every field matched), 1 = RED.
 *
 * QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
 */
import { readFileSync } from "node:fs";

// =====================================================================
// THE INDEPENDENT ORDERED ROSTER (contract-declared, frozen before execution)
// =====================================================================
type RowKind = "SNAPSHOT" | "STATUS";

const ROSTER: ReadonlyArray<{ id: string; kind: RowKind }> = [
	{ id: "C9_POS_00_PRE_ACTIVATION", kind: "SNAPSHOT" },
	{ id: "C9_POS_01_ACTIVATED_STREAMING", kind: "SNAPSHOT" },
	{ id: "C9_POS_02_BOUND_ROW00_PRE_APPROVAL", kind: "SNAPSHOT" },
	{ id: "C9_POS_03_APPROVAL_MINTED_AFTER_RELEASE", kind: "SNAPSHOT" },
	{ id: "C9_NC_00_PRE_ACTIVATION", kind: "SNAPSHOT" },
	{ id: "C9_NC_01_ACTIVATED_STREAMING", kind: "SNAPSHOT" },
	{ id: "C9_NC_02_EMITTED_NO_DELIVERY", kind: "SNAPSHOT" },
	{ id: "C9_NC_03_APPROVAL_BOUNDARY_NOT_REACHED", kind: "STATUS" },
];

const ROW_PREFIX = "opd01c9c2c9:";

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
]);
const PHASE_VOCAB = new Set([
	"idle",
	"streaming",
	"awaiting_approval",
	"awaiting_followup",
	"resumable",
]);
const STATUS_VOCAB = new Set(["SNAPSHOT", "NOT_REACHED", "REACHED"]);
/** the declared projection sentinel set: a projected identity may ONLY be 0
 * (absent), 11 (the trace's own runtime occurrence) or 1001 (the trace's own
 * minted approval). Anything else is a projection failure, not a value. */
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
];

const STATUS_SCHEMA: ReadonlyArray<FieldSpec> = [
	{ name: "status", type: "enum", vocab: STATUS_VOCAB },
];

/**
 * PER-ROW DECLARED FLOORS / TYPE DISCRIMINATORS. These are the contract's
 * boundary claims about WHAT MUST ACTUALLY EXIST at that boundary (a boundary
 * whose claimed authority is absent is rejected, not silently compared).
 */
const ROW_FLOORS: Readonly<Record<string, Readonly<Record<string, number>>>> = {
	C9_POS_01_ACTIVATED_STREAMING: { gen: 1, listenersTotal: 1, normWrites: 2 },
	C9_POS_02_BOUND_ROW00_PRE_APPROVAL: {
		gen: 2,
		listenersTotal: 1,
		authorityDeliveries: 1,
		emitted: 1,
		ownerOcc: 11,
	},
	C9_POS_03_APPROVAL_MINTED_AFTER_RELEASE: {
		gen: 2,
		approvalSlot: 1001,
		approvalWriters: 1,
		ownerOcc: 11,
	},
	C9_NC_01_ACTIVATED_STREAMING: { gen: 1, normWrites: 2 },
	C9_NC_02_EMITTED_NO_DELIVERY: { gen: 1, emitted: 1 },
};

// =====================================================================
// PROBLEM ACCUMULATION (fail-closed: every defect is recorded and blocks)
// =====================================================================
const problems: string[] = [];
function problem(message: string): void {
	if (!problems.includes(message)) problems.push(message);
}

const NAT_RE = /^(0|[1-9][0-9]*)$/;

function checkField(
	rowId: string,
	side: string,
	spec: FieldSpec,
	value: string,
): boolean {
	switch (spec.type) {
		case "bool":
			if (value !== "true" && value !== "false") {
				problem(
					`${side}:${rowId}: field "${spec.name}" is not a bool: "${value}"`,
				);
				return false;
			}
			return true;
		case "nat": {
			if (!NAT_RE.test(value)) {
				problem(
					`${side}:${rowId}: field "${spec.name}" is not a nat: "${value}"`,
				);
				return false;
			}
			const n = Number(value);
			const floor = ROW_FLOORS[rowId]?.[spec.name] ?? spec.floor ?? 0;
			if (n < floor) {
				problem(
					`${side}:${rowId}: field "${spec.name}"=${n} is below its declared floor ${floor}`,
				);
				return false;
			}
			return true;
		}
		case "enum":
			if (!spec.vocab?.has(value)) {
				problem(
					`${side}:${rowId}: field "${spec.name}" value "${value}" is outside the closed vocabulary`,
				);
				return false;
			}
			return true;
		case "wlog": {
			if (value === "") return true;
			for (const token of value.split(",")) {
				if (!WRITER_VOCAB.has(token)) {
					problem(
						`${side}:${rowId}: wlog token "${token}" is outside the closed writer vocabulary`,
					);
					return false;
				}
			}
			return true;
		}
	}
}

/** Parse + strictly validate ONE side's raw artefact. Returns rows in file
 * order; every defect is recorded as a problem (never silently skipped). */
function parseSide(
	side: "expected" | "observed",
	raw: string,
): Array<{ id: string; kind: RowKind; fields: Map<string, string> }> {
	const begin =
		side === "expected"
			? "OPD01C9C2C9_EXPECTED_ROWS_BEGIN"
			: "OPD01C9C2C9_OBSERVED_ROWS_BEGIN";
	const end =
		side === "expected"
			? "OPD01C9C2C9_EXPECTED_ROWS_END"
			: "OPD01C9C2C9_OBSERVED_ROWS_END";
	const lines = raw.split(/\r?\n/);
	// Every BEGIN..END block in the artefact is parsed, in file order; the
	// blocks of one side are concatenated so the declared roster decides the
	// row set and order (no block is skipped, no marker may nest or dangle).
	const blocks: Array<[number, number]> = [];
	let openAt = -1;
	lines.forEach((line, i) => {
		const trimmed = line.trim();
		if (trimmed === begin) {
			if (openAt >= 0) problem(`${side}: nested BEGIN marker`);
			openAt = i;
		} else if (trimmed === end) {
			if (openAt < 0) problem(`${side}: END marker without a BEGIN marker`);
			else {
				blocks.push([openAt, i]);
				openAt = -1;
			}
		}
	});
	if (openAt >= 0) problem(`${side}: unterminated BEGIN marker`);
	if (blocks.length === 0) {
		problem(`${side}: the raw artefact carries no row block`);
		return [];
	}
	const rows: Array<{
		id: string;
		kind: RowKind;
		fields: Map<string, string>;
	}> = [];
	const seen = new Set<string>();
	const rowLineIndexes: number[] = [];
	for (const [beginIdx, endIdx] of blocks) {
		for (let i = beginIdx + 1; i < endIdx; i++) rowLineIndexes.push(i);
	}
	for (const i of rowLineIndexes) {
		const line = lines[i].trim();
		if (line === "") continue;
		if (!line.startsWith(ROW_PREFIX)) {
			problem(
				`${side}: malformed row line (missing "${ROW_PREFIX}" prefix): "${line}"`,
			);
			continue;
		}
		const parts = line.slice(ROW_PREFIX.length).split("|");
		const id = parts[0];
		if (id === "") {
			problem(`${side}: row with an empty id`);
			continue;
		}
		if (seen.has(id)) {
			// REJECTED BEFORE INSERTION — a duplicate row id is never merged.
			problem(`${side}: duplicate row id "${id}"`);
			continue;
		}
		seen.add(id);
		const rosterEntry = ROSTER.find((entry) => entry.id === id);
		if (rosterEntry === undefined) {
			problem(`${side}: extra row id "${id}" is not in the ordered roster`);
			continue;
		}
		const schema =
			rosterEntry.kind === "SNAPSHOT" ? SNAPSHOT_SCHEMA : STATUS_SCHEMA;
		const fields = new Map<string, string>();
		const order: string[] = [];
		for (const token of parts.slice(1)) {
			const eq = token.indexOf("=");
			if (eq <= 0) {
				problem(`${side}:${id}: malformed field token "${token}"`);
				continue;
			}
			const key = token.slice(0, eq);
			const value = token.slice(eq + 1);
			if (fields.has(key)) {
				problem(`${side}:${id}: duplicate field key "${key}"`);
				continue;
			}
			fields.set(key, value);
			order.push(key);
		}
		// exact field set AND exact declared field order
		const declared = schema.map((f) => f.name);
		for (const key of order) {
			if (!declared.includes(key))
				problem(`${side}:${id}: extra field key "${key}"`);
		}
		for (const key of declared) {
			if (!fields.has(key))
				problem(`${side}:${id}: missing field key "${key}"`);
		}
		const orderMatches =
			order.length === declared.length &&
			order.every((key, idx) => key === declared[idx]);
		if (!orderMatches && order.length > 0) {
			problem(
				`${side}:${id}: field order ${JSON.stringify(order)} does not match the declared order`,
			);
		}
		for (const spec of schema) {
			const value = fields.get(spec.name);
			if (value !== undefined) checkField(id, side, spec, value);
		}
		rows.push({ id, kind: rosterEntry.kind, fields });
	}
	return rows;
}

// =====================================================================
// RAW IDENTITY / BIJECTION VALIDATION OF THE OBSERVED SIDE
//
// The observed rows are a READ-ONLY PROJECTION of the actual identities onto
// the modeled trace-local namespaces. The RAW identity block is preserved in
// the artefact and re-validated here, so a projection can never invent or
// alias an identity:
//   the trace's own runtime occurrence  <-> 11   (modeled RunOccA)
//   the trace's own minted approval     <-> 1001 (modeled ApvOccA)
// A projected identity outside the declared vocabulary (the 999 sentinel) or
// an inconsistent raw block is a problem, never a normalised value.
// =====================================================================
interface RawObservation {
	trace?: string;
	runId?: string;
	approvalRequestId?: string | null;
	activeSessionId?: string;
	registeredListeners?: number;
	authorityListenerCount?: number;
	listenerSources?: Array<{
		index: number;
		listenerId: number;
		source: string;
	}>;
	emittedStart?: number;
	fanoutInvocations?: number;
	authorityDeliveries?: number;
	coordinatorAuthorityEntries?: number;
	coordinatorEntriesOutsideFanout?: number;
	executorInvocations?: number;
	approvalBoundaryStatus?: string;
}

function parseRawObservations(raw: string): RawObservation[] {
	const out: RawObservation[] = [];
	for (const line of raw.split(/\r?\n/)) {
		const trimmed = line.trim();
		if (!trimmed.startsWith("OPD01C9C2C9_RAW_OBSERVATIONS|")) continue;
		try {
			out.push(
				JSON.parse(
					trimmed.slice("OPD01C9C2C9_RAW_OBSERVATIONS|".length),
				) as RawObservation,
			);
		} catch {
			problem("observed: a RAW_OBSERVATIONS block is not valid JSON");
		}
	}
	return out;
}

function validateRawIdentities(observedRaw: string): void {
	const raw = parseRawObservations(observedRaw);
	if (raw.length !== 2) {
		problem(
			`observed: expected exactly 2 RAW_OBSERVATIONS blocks, saw ${raw.length}`,
		);
		return;
	}
	const [positive, negative] = raw;
	if (positive.trace !== "positive")
		problem("observed: the first raw trace is not the positive trace");
	if (negative.trace !== "registration-disabled") {
		problem(
			"observed: the second raw trace is not the registration-disabled trace",
		);
	}
	// DISTINCT RUN and APPROVAL identities (never one aliased identity)
	if (!positive.runId || !negative.runId)
		problem("observed: a trace has no runtime occurrence identity");
	if (positive.runId === negative.runId)
		problem("observed: the two traces share one runtime occurrence identity");
	if (!positive.activeSessionId || !negative.activeSessionId)
		problem("observed: a trace has no active session identity");
	if (positive.activeSessionId === negative.activeSessionId) {
		problem("observed: the two traces share one active session identity");
	}
	if (!positive.approvalRequestId)
		problem(
			"observed: the positive trace has no minted approval-request identity",
		);
	if (positive.approvalRequestId === positive.runId) {
		problem(
			"observed: the minted approval identity aliases the runtime occurrence",
		);
	}
	if (
		negative.approvalRequestId !== null &&
		negative.approvalRequestId !== undefined
	) {
		problem(
			"observed: the registration-disabled trace minted an approval identity",
		);
	}
	// ROLE / COUNT MAPPING: the fan-out total and the authority delivery count
	// are separately reported and must be internally consistent with the roles.
	const pReg = positive.registeredListeners ?? -1;
	const pAuth = positive.authorityListenerCount ?? -1;
	const pEmit = positive.emittedStart ?? 0;
	const pFan = positive.fanoutInvocations ?? -1;
	const pDel = positive.authorityDeliveries ?? -1;
	const pEntries = positive.coordinatorAuthorityEntries ?? -1;
	const pListenerSources = positive.listenerSources ?? [];
	if (pReg <= 0) problem("observed: the positive trace registered no listener");
	if (pAuth <= 0 || pAuth > pReg)
		problem(
			`observed: positive authority listener count ${pAuth} is not within (0, ${pReg}]`,
		);
	if (pListenerSources.length !== pReg) {
		problem(
			"observed: the registration source map does not cover every registered listener",
		);
	}
	for (const src of pListenerSources) {
		if (!NAT_RE.test(String(src.listenerId)))
			problem("observed: a registration source entry has no listener identity");
		if (typeof src.source !== "string" || src.source.length === 0) {
			problem("observed: a registration source entry has no bounded source");
		}
	}
	if (pEmit < 1)
		problem("observed: the positive trace attempted no authentic emission");
	if (pFan !== pReg * pEmit) {
		problem(
			`observed: positive fan-out ${pFan} is not the registration multiplicity of ${pEmit} emission(s)`,
		);
	}
	if (pDel !== pAuth * pEmit) {
		problem(
			`observed: positive authority deliveries ${pDel} is not the authority multiplicity of ${pEmit} emission(s)`,
		);
	}
	if (pDel >= pFan)
		problem(
			"observed: the positive authority deliveries are not a strict subset of the fan-out",
		);
	if (pEntries !== pDel)
		problem(
			"observed: the coordinator-handler entries do not equal the authority delivery count",
		);
	if (positive.approvalBoundaryStatus !== "REACHED")
		problem("observed: the positive approval boundary was not REACHED");
	if ((positive.executorInvocations ?? -1) !== 0)
		problem("observed: the positive trace ran an executor before any decision");
	// NEGATIVE CONTROL: registration disabled
	const nReg = negative.registeredListeners ?? -1;
	const nEmit = negative.emittedStart ?? 0;
	if (nReg !== 0)
		problem("observed: the registration-disabled trace registered a listener");
	if ((negative.authorityListenerCount ?? -1) !== 0)
		problem(
			"observed: the registration-disabled trace has an authority listener",
		);
	if (nEmit < 1)
		problem(
			"observed: the registration-disabled trace attempted no authentic emission",
		);
	if ((negative.fanoutInvocations ?? -1) !== 0)
		problem("observed: the registration-disabled trace invoked a listener");
	if ((negative.authorityDeliveries ?? -1) !== 0) {
		problem(
			"observed: the registration-disabled trace delivered to the authority route",
		);
	}
	if ((negative.coordinatorAuthorityEntries ?? -1) !== 0) {
		problem(
			"observed: the registration-disabled trace entered the coordinator handler",
		);
	}
	if (negative.approvalBoundaryStatus !== "NOT_REACHED") {
		problem(
			"observed: the registration-disabled approval boundary was not NOT_REACHED",
		);
	}
	if ((negative.executorInvocations ?? -1) !== 0)
		problem("observed: the registration-disabled trace ran an executor");
	if ((negative.listenerSources ?? []).length !== 0) {
		problem(
			"observed: the registration-disabled trace has a registration source entry",
		);
	}
}

/** PROJECTED-IDENTITY check applied to the observed SNAPSHOT rows only. */
function validateProjectedIdentities(
	rows: Array<{ id: string; kind: RowKind; fields: Map<string, string> }>,
): void {
	for (const row of rows) {
		if (row.kind !== "SNAPSHOT") continue;
		const ownerOcc = row.fields.get("ownerOcc");
		const dispOcc = row.fields.get("dispOcc");
		const approvalSlot = row.fields.get("approvalSlot");
		if (ownerOcc !== undefined && !OWNER_OCC_VOCAB.has(Number(ownerOcc))) {
			problem(
				`observed:${row.id}: ownerOcc=${ownerOcc} is not a declared projection value`,
			);
		}
		if (dispOcc !== undefined && !OWNER_OCC_VOCAB.has(Number(dispOcc))) {
			problem(
				`observed:${row.id}: dispOcc=${dispOcc} is not a declared projection value`,
			);
		}
		if (
			approvalSlot !== undefined &&
			!APPROVAL_SLOT_VOCAB.has(Number(approvalSlot))
		) {
			problem(
				`observed:${row.id}: approvalSlot=${approvalSlot} is not a declared projection value`,
			);
		}
	}
}

// =====================================================================
// THE STRICT COMPARISON
// =====================================================================
interface RowResult {
	id: string;
	kind: RowKind;
	compared: number;
	passed: number;
	mismatches: Array<{ field: string; expected: string; observed: string }>;
}

function main(): number {
	const [expectedPath, observedPath] = process.argv.slice(2);
	if (!expectedPath || !observedPath) {
		console.error(
			"usage: bun opd01c9c2c9.correspondence-comparator.ts <expected.raw> <observed.raw>",
		);
		return 2;
	}
	const expectedRaw = readFileSync(expectedPath, "utf8");
	const observedRaw = readFileSync(observedPath, "utf8");

	const expectedRows = parseSide("expected", expectedRaw);
	const observedRows = parseSide("observed", observedRaw);
	validateRawIdentities(observedRaw);
	validateProjectedIdentities(observedRows);

	const requiredIds = ROSTER.map((entry) => entry.id);
	// EXACT ROSTER ORDER and EXACT ROW SET on both sides (no skipping).
	const sideOrder = (
		side: "expected" | "observed",
		rows: Array<{ id: string }>,
	): void => {
		const ids = rows.map((row) => row.id);
		for (const id of requiredIds) {
			if (!ids.includes(id)) problem(`${side}: missing required row "${id}"`);
		}
		if (
			ids.length !== requiredIds.length ||
			ids.some((id, i) => id !== requiredIds[i])
		) {
			problem(
				`${side}: row order ${JSON.stringify(ids)} does not match the declared roster order`,
			);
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
		const result: RowResult = {
			id: entry.id,
			kind: entry.kind,
			compared: 0,
			passed: 0,
			mismatches: [],
		};
		if (e === undefined || o === undefined) {
			results.push(result);
			continue;
		}
		const schema = entry.kind === "SNAPSHOT" ? SNAPSHOT_SCHEMA : STATUS_SCHEMA;
		for (const spec of schema) {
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
				result.mismatches.push({
					field: spec.name,
					expected: ev,
					observed: ov,
				});
			}
		}
		results.push(result);
	}

	const mismatches = results.reduce((sum, r) => sum + r.mismatches.length, 0);
	const status = problems.length === 0 && mismatches === 0 ? "GREEN" : "RED";
	const traceSummary = (prefix: string): Record<string, number> => {
		const rows = results.filter((r) => r.id.startsWith(prefix));
		return {
			requiredRows: rows.length,
			executedRows: rows.filter((r) => r.compared > 0).length,
			comparedFields: rows.reduce((sum, r) => sum + r.compared, 0),
			passedFields: rows.reduce((sum, r) => sum + r.passed, 0),
			mismatches: rows.reduce((sum, r) => sum + r.mismatches.length, 0),
		};
	};
	const summary = {
		requiredRows: ROSTER.length,
		executedRows: results.filter((r) => r.compared > 0).length,
		comparedFields,
		passedFields,
		problems,
		mismatches,
		status,
		perTrace: {
			POSITIVE: traceSummary("C9_POS"),
			NEGATIVE: traceSummary("C9_NC"),
		},
		rows: results,
	};
	console.log(JSON.stringify(summary, null, 1));
	return status === "GREEN" ? 0 : 1;
}

process.exit(main());
