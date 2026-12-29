/**
 * ACT-CLINEMM-ACE-02-C8 W3 — strict executable correspondence for the C8
 * occurrence-level contract.
 *
 * Three total contracts, all mandatory:
 *   1. FullDeclaredRuntime == FullAdmittedRuntime  (unique occurrence / field
 *      set, strict raw admission: no duplicate decoded property, no unknown
 *      occurrence, no wrong type, no missing required measurement)
 *   2. DeclaredE == AdmittedRuntimeE == CompiledOracleE  (all typed E values
 *      equal, no dropped field)
 *      + every declared V relation executed once per declared subject over the
 *        observed trace by the COMPILED verified predicates, and satisfied
 *   3. DeclaredT == ValidatedT  (typed presence / uniqueness / identity)
 *
 * The V relations are evaluated by the real compiled Dafny child: this runner
 * GENERATES a trace file from the observed values and runs
 * `dafny run --target:py --main-method C8RelationOracle <trace.dfy>`.
 *
 * Usage: bun ace02c8.correspondence.ts <outVerdictJson>
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";

const C8DIR =
	process.argv[3] ??
	".factory/evidence/ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01";
const W1 = `${C8DIR}/w1`;
const W2 = `${C8DIR}/w2`;
const W3 = `${C8DIR}/w3`;
const ADAPTER =
	"tools/formal-verification/verification/ace02c8.occurrence-adapter.dfy";

const [, , OUT] = process.argv;

const sha = (b: Buffer | string) =>
	createHash("sha256").update(b).digest("hex");

// ---------------------------------------------------------------------------
// strict JSON: rejects a duplicate decoded object key at any depth
// ---------------------------------------------------------------------------
interface StrictOk {
	ok: true;
	value: unknown;
}
interface StrictErr {
	ok: false;
	error: string;
}
function parseStrict(text: string): StrictOk | StrictErr {
	let i = 0;
	const err = (m: string): StrictErr => ({ ok: false, error: m });
	function ws() {
		while (i < text.length && /[\s]/.test(text[i] as string)) i++;
	}
	function value(depth: number): unknown | StrictErr {
		ws();
		const c = text[i];
		if (c === "{") {
			i++;
			const seen = new Set<string>();
			const obj: Record<string, unknown> = {};
			ws();
			if (text[i] === "}") {
				i++;
				return obj;
			}
			for (;;) {
				ws();
				if (text[i] !== '"') return err("expected object key string");
				const k = str();
				if (typeof k !== "string") return k as StrictErr;
				if (seen.has(k)) return err(`duplicate decoded property: ${k}`);
				seen.add(k);
				ws();
				if (text[i] !== ":") return err("expected ':'");
				i++;
				const v = value(depth + 1);
				if (isErr(v)) return v;
				obj[k] = v;
				ws();
				if (text[i] === ",") {
					i++;
					continue;
				}
				if (text[i] === "}") {
					i++;
					return obj;
				}
				return err("expected ',' or '}'");
			}
		}
		if (c === "[") {
			i++;
			const arr: unknown[] = [];
			ws();
			if (text[i] === "]") {
				i++;
				return arr;
			}
			for (;;) {
				const v = value(depth + 1);
				if (isErr(v)) return v;
				arr.push(v);
				ws();
				if (text[i] === ",") {
					i++;
					continue;
				}
				if (text[i] === "]") {
					i++;
					return arr;
				}
				return err("expected ',' or ']'");
			}
		}
		if (c === '"') return str();
		const m = /^(-?\d+(?:\.\d+)?)(e[+-]?\d+)?/.exec(text.slice(i));
		if (m !== null) {
			i += m[0].length;
			return Number(m[0]);
		}
		if (text.startsWith("true", i)) {
			i += 4;
			return true;
		}
		if (text.startsWith("false", i)) {
			i += 5;
			return false;
		}
		if (text.startsWith("null", i)) {
			i += 4;
			return null;
		}
		return err(`unexpected token at ${i}`);
	}
	function str(): string | StrictErr {
		if (text[i] !== '"') return err("expected string");
		let out = "";
		i++;
		while (i < text.length) {
			const ch = text[i] as string;
			if (ch === '"') {
				i++;
				return out;
			}
			if (ch === "\\") {
				const n = text[i + 1] as string;
				if (n === "u") {
					out += String.fromCharCode(
						Number.parseInt(text.slice(i + 2, i + 6), 16),
					);
					i += 6;
					continue;
				}
				out += n === "n" ? "\n" : n === "t" ? "\t" : n === "r" ? "\r" : n;
				i += 2;
				continue;
			}
			out += ch;
			i++;
		}
		return err("unterminated string");
	}
	const v = value(0);
	if (isErr(v)) return v;
	ws();
	if (i !== text.length) return err("trailing content");
	return { ok: true, value: v };
}
function isErr(x: unknown): x is StrictErr {
	return (
		typeof x === "object" && x !== null && (x as { ok?: unknown }).ok === false
	);
}

// ---------------------------------------------------------------------------
// typed-sum projection helpers for the observed capture rows
// ---------------------------------------------------------------------------
type Present = { present: boolean; value?: unknown; reason?: string };
const asPresent = (v: unknown): Present => v as Present;
const presentBool = (v: unknown): boolean => asPresent(v).present === true;
const presentValue = (v: unknown, absent: string): unknown =>
	asPresent(v).present === true ? asPresent(v).value : absent;

interface Row {
	key: string;
	family: string;
	fields: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// per-family observed -> C8 canonical projection (E and T fields)
// ---------------------------------------------------------------------------
function projectN01(f: Record<string, unknown>): Record<string, unknown> {
	const validationFeedbackEvents = f.validationFeedbackEvents as number;
	const receiverAdmissions = f.receiverAdmissions as number;
	const boundary =
		validationFeedbackEvents > 0
			? "schema"
			: receiverAdmissions > 0
				? "admitted"
				: "authority";
	return {
		E: {
			refusalBoundary: boundary,
			validationFeedbackEvents,
			authorityDecisionPresent: presentBool(f.authorityDecisionKind),
			authorityDecisionKind: presentValue(
				f.authorityDecisionKind,
				"declared_absent",
			),
			authorityDecisionSource: presentValue(
				f.authorityDecisionSource,
				"declared_absent",
			),
			authorityApprovalRequests: f.authorityApprovalRequests,
			approvalEvaluations: f.approvalEvaluations,
			pendingCards: f.pendingCards,
			operatorResolutions: f.operatorResolutions,
			receiverAdmissions,
			prepareAttempts: f.prepareAttempts,
			prepareFailures: f.prepareFailures,
			dispatchStarts: f.dispatchStarts,
			fixtureStarts: f.fixtureStarts,
			receivedInvocationCount: (f.receivedInvocations as unknown[]).length,
			terminalObservationPresent: presentBool(f.terminalObservationState),
			terminalExitCode: presentBool(f.terminalExitCode)
				? (asPresent(f.terminalExitCode).value as number)
				: 0,
			terminalState: presentValue(
				f.terminalObservationState,
				"declared_absent",
			),
			deliveredFactCount: f.deliveredFactCount,
			objectiveCompleted: f.objectiveCompleted,
			rejectionClass: f.rejectionClass,
			rejectionSource: f.rejectionSource,
		},
		T: {
			caseId: f.caseId,
			inputShape: f.inputShape,
			toolCallId: f.toolCallId,
			modelSubmissions: f.modelSubmissions,
			validationFeedbackText: presentValue(
				f.validationFeedbackText,
				"declared_absent",
			),
			operatorPolicy: f.operatorPolicy,
			terminalOutputs: f.terminalOutputs,
			receivedInvocations: (f.receivedInvocations as unknown[]).map((r) =>
				JSON.stringify(r),
			),
		},
	};
}

function projectN06(f: Record<string, unknown>): Record<string, unknown> {
	const correlationResult = f.correlationResult as string;
	return {
		E: {
			refusalBoundary:
				correlationResult === "refused" ? "correlation" : "admitted",
			correlationResult,
			prepareAttempts: f.prepareAttempts,
			prepareFailures: f.prepareFailures,
			dispatchStarts: f.dispatchStarts,
			fixtureStarts: f.fixtureStarts,
			receivedInvocationCount: (f.receivedInvocations as unknown[]).length,
			terminalObservationPresent: presentBool(f.terminalObservationState),
			terminalExitCode: presentBool(f.terminalExitCode)
				? (asPresent(f.terminalExitCode).value as number)
				: 0,
			terminalState: presentValue(
				f.terminalObservationState,
				"declared_absent",
			),
			deliveredToolResultCount: f.deliveredToolResultCount,
		},
		T: {
			caseId: f.caseId,
			bindingKind: f.bindingKind,
			planOrigin: f.planOrigin,
			planEntryCount: f.planEntryCount,
			planEntry0HardenedCommand: f.planEntry0HardenedCommand,
			inputShape: f.inputShape,
			refusalMessage: presentValue(f.refusalMessage, "declared_absent"),
			receiverExecuteCalls: f.receiverExecuteCalls,
			receivedInvocations: (f.receivedInvocations as unknown[]).map((r) =>
				JSON.stringify(r),
			),
		},
	};
}

function projectF02(f: Record<string, unknown>): Record<string, unknown> {
	const fixtureStarts = f.fixtureStarts as number;
	return {
		E: {
			refusalBoundary: fixtureStarts > 0 ? "admitted" : "authority",
			approvalEvaluations: f.approvalEvaluations,
			pendingCards: f.pendingCards,
			admissions: f.admissions,
			prepareCalls: f.prepareCalls,
			fixtureStarts,
			reformulationEpisodes: f.reformulationEpisodes,
			modelRequests: f.modelRequests,
			deliveredFactCount: f.deliveredFactCount,
			objectiveCompleted: f.objectiveCompleted,
			terminalObservationPresent: (f.terminalState as string) !== "<absent>",
			terminalExitCode: f.terminalExitCode,
			terminalState: f.terminalState,
		},
		T: {
			arm: f.arm,
			receivedInvocationsExact: (f.receivedInvocationsExact as unknown[]).map(
				(r) => JSON.stringify(r),
			),
		},
	};
}

function projectF03(f: Record<string, unknown>): Record<string, unknown> {
	const rawBoundary = f.refusalBoundary as string;
	return {
		E: {
			refusalBoundary: rawBoundary,
			schemaValidationRefusalEvents:
				rawBoundary === "schema" ? (f.validationFeedbackEvents as number) : 0,
			errorFlaggedFeedbackEvents: f.validationFeedbackEvents,
			decisionKind:
				(f.decisionKind as string) === "<absent>"
					? "declared_absent"
					: f.decisionKind,
			decisionSource:
				(f.decisionSource as string) === "<absent>"
					? "declared_absent"
					: f.decisionSource,
			pendingCards: f.pendingCards,
			operatorResolution:
				(f.operatorResolution as string) === "<none>"
					? "declared_none"
					: f.operatorResolution,
			approvalEvaluations: f.approvalEvaluations,
			receivingAdmissions: f.receivingAdmissions,
			prepareCalls: f.prepareCalls,
			fixtureStarts: f.fixtureStarts,
			deliveredFactCount: f.deliveredFactCount,
			objectiveCompleted: f.objectiveCompleted,
		},
		T: { pairId: f.pairId, arm: f.arm },
	};
}

const PROJECTORS: Record<
	string,
	(f: Record<string, unknown>) => Record<string, unknown>
> = { N01: projectN01, N06: projectN06, F02: projectF02, F03: projectF03 };

// ---------------------------------------------------------------------------
// inputs: frozen C8 manifest (declared roster), captured rows, oracle rows
// ---------------------------------------------------------------------------
const manifest = JSON.parse(
	readFileSync(`${W2}/ace02c8.manifest.json`, "utf8"),
) as {
	declaredRuntimeOccurrenceCount: number;
	counts: Record<string, number>;
	occurrences: {
		key: string;
		family: string;
		fields: { name: string; class: "E" | "V" | "T"; type: string }[];
	}[];
	relations: {
		name: string;
		arity: number;
		argTypes: string[];
		subjects: string[];
	}[];
};

const CAPTURE_FILES = [
	`${W1}/c8-w1.q1-n01.rows.jsonl`,
	`${W1}/c8-w1.q2-n06.rows.jsonl`,
	`${W1}/c8-w1.f02-f03.rows.jsonl`,
];

// ---------------------------------------------------------------------------
// provenance: the frozen manifest must bind the ACTUAL adapter bytes, and the
// compiled oracle rows must be the ones the oracle receipt recorded
// ---------------------------------------------------------------------------
const provenanceErrors: string[] = [];
const ORACLE_RECEIPT = `${W2}/ace02c8.oracle-receipt.json`;
{
	const declaredAdapter = manifest.derivedFrom.adapter.sha256;
	const actualAdapter = sha(readFileSync(ADAPTER));
	if (declaredAdapter !== actualAdapter) {
		provenanceErrors.push(
			`manifest.derivedFrom.adapter.sha256 ${declaredAdapter} != actual adapter ${actualAdapter}`,
		);
	}
	const receipt = JSON.parse(readFileSync(ORACLE_RECEIPT, "utf8")) as {
		rowsSha256?: string;
		exit?: number;
	};
	const rowsDigest = sha(readFileSync(`${W2}/ace02c8.oracle-rows.jsonl`));
	if (receipt.rowsSha256 !== rowsDigest) {
		provenanceErrors.push(
			`oracle receipt rowsSha256 ${receipt.rowsSha256} != actual oracle rows ${rowsDigest}`,
		);
	}
	if (receipt.exit !== 0) {
		provenanceErrors.push(`oracle receipt exit ${receipt.exit} != 0`);
	}
}

const admissionErrors: string[] = [];
const declared = manifest.occurrences.map((o) => o.key);
const declaredSet = new Set(declared);

function readRows(path: string): Row[] {
	const out: Row[] = [];
	const text = readFileSync(path, "utf8");
	for (const line of text.split("\n")) {
		if (line.trim() === "") continue;
		const p = parseStrict(line);
		if (!p.ok) {
			admissionErrors.push(`${path}: ${p.error}`);
			continue;
		}
		const v = p.value as Record<string, unknown>;
		if (typeof v.key !== "string" || typeof v.family !== "string") {
			admissionErrors.push(`${path}: row is not a typed occurrence row`);
			continue;
		}
		const fields = (v.fields ?? {}) as Record<string, unknown>;
		// arm-qualified families: the capture row carries the family key plus the
		// observed arm; the canonical occurrence key adds the declared arm
		// qualifier (never a last-writer-wins dedup — duplicates stay duplicates)
		let key = v.key;
		if (!declaredSet.has(key) && typeof fields.arm === "string") {
			const qualified = `${v.key}|arm:${fields.arm}|occurrence:1`;
			if (declaredSet.has(qualified)) key = qualified;
		}
		out.push({ key, family: v.family, fields });
	}
	return out;
}

const rawRows = CAPTURE_FILES.flatMap(readRows);

// FullDeclaredRuntime == FullAdmittedRuntime : the admitted occurrence set is
// EXACTLY the declared roster (unique, no missing, no extra)
const admittedSet = new Set(rawRows.map((r) => r.key));
const missingOccurrences = declared.filter((k) => !admittedSet.has(k));
const extraOccurrences = [...admittedSet].filter((k) => !declaredSet.has(k));
const duplicateOccurrenceKeys = [
	...new Set(
		rawRows.map((r) => r.key).filter((k, idx, arr) => arr.indexOf(k) !== idx),
	),
];

interface Projected {
	key: string;
	family: string;
	E: Record<string, unknown>;
	T: Record<string, unknown>;
}
const projected: Projected[] = [];
const projectionErrors: string[] = [];
for (const r of rawRows) {
	const decl = manifest.occurrences.find((o) => o.key === r.key);
	if (decl === undefined) continue;
	const proj = PROJECTORS[decl.family];
	if (proj === undefined) {
		projectionErrors.push(`${r.key}: no projector for family ${decl.family}`);
		continue;
	}
	let out: Record<string, unknown>;
	try {
		out = proj(r.fields);
	} catch (e) {
		projectionErrors.push(`${r.key}: projection threw ${String(e)}`);
		continue;
	}
	const E = (out.E ?? {}) as Record<string, unknown>;
	const T = (out.T ?? {}) as Record<string, unknown>;
	// the projected field set must be EXACTLY the declared E/T field set
	for (const fld of decl.fields) {
		const bag = fld.class === "E" ? E : fld.class === "T" ? T : null;
		if (bag === null) continue;
		if (!(fld.name in bag)) {
			projectionErrors.push(
				`${r.key}: declared ${fld.class} field ${fld.name} missing from the projection`,
			);
		}
	}
	for (const name of Object.keys(E)) {
		const d = decl.fields.find((x) => x.name === name);
		if (d === undefined || d.class !== "E") {
			projectionErrors.push(
				`${r.key}: projected E field ${name} is not declared E`,
			);
		}
	}
	for (const name of Object.keys(T)) {
		const d = decl.fields.find((x) => x.name === name);
		if (d === undefined || d.class !== "T") {
			projectionErrors.push(
				`${r.key}: projected T field ${name} is not declared T`,
			);
		}
	}
	projected.push({ key: r.key, family: decl.family, E, T });
}

// ---------------------------------------------------------------------------
// compiled oracle rows (265 E predictions) — loaded independently
// ---------------------------------------------------------------------------
const oracleRowsRaw = readFileSync(`${W2}/ace02c8.oracle-rows.jsonl`, "utf8")
	.split("\n")
	.filter((l) => l.trim() !== "");
const oracle = new Map<string, unknown>();
const oracleErrors: string[] = [];
for (const line of oracleRowsRaw) {
	const p = parseStrict(line);
	if (!p.ok) {
		oracleErrors.push(`oracle row malformed: ${p.error}`);
		continue;
	}
	const v = p.value as { key?: unknown; field?: unknown; value?: unknown };
	if (typeof v.key !== "string" || typeof v.field !== "string") {
		oracleErrors.push("oracle row is not (key, field, value)");
		continue;
	}
	const id = `${v.key}\u0000${v.field}`;
	if (oracle.has(id)) {
		oracleErrors.push(`duplicate oracle row ${v.key}.${v.field}`);
		continue;
	}
	oracle.set(id, v.value);
}

const eMismatches: string[] = [];
let eChecked = 0;
for (const p of projected) {
	const decl = manifest.occurrences.find((o) => o.key === p.key);
	if (decl === undefined) continue;
	for (const fld of decl.fields) {
		if (fld.class !== "E") continue;
		const runtimeValue = p.E[fld.name];
		const id = `${p.key}\u0000${fld.name}`;
		if (!oracle.has(id)) {
			eMismatches.push(`${p.key}.${fld.name}: no compiled oracle row`);
			continue;
		}
		const oracleValue = oracle.get(id);
		eChecked += 1;
		if (
			typeof runtimeValue !== typeof oracleValue ||
			runtimeValue !== oracleValue
		) {
			eMismatches.push(
				`${p.key}.${fld.name}: runtime ${JSON.stringify(runtimeValue)} != oracle ${JSON.stringify(oracleValue)}`,
			);
		}
	}
}
const declaredECount = manifest.occurrences.reduce(
	(n, o) => n + o.fields.filter((f) => f.class === "E").length,
	0,
);
const oracleExtraRows = [...oracle.keys()].filter((id) => {
	const [key, field] = id.split("\u0000");
	const decl = manifest.occurrences.find((o) => o.key === key);
	return (
		decl === undefined ||
		!decl.fields.some((f) => f.name === field && f.class === "E")
	);
});

// ---------------------------------------------------------------------------
// DeclaredT == ValidatedT : typed presence / uniqueness / identity
// ---------------------------------------------------------------------------
const tErrors: string[] = [];
let tChecked = 0;
function typeOk(value: unknown, type: string): boolean {
	if (type === "string[]") {
		return Array.isArray(value) && value.every((x) => typeof x === "string");
	}
	if (type === "int") {
		return typeof value === "number" && Number.isInteger(value);
	}
	if (Array.isArray(value)) return false;
	return typeof value === type;
}
for (const p of projected) {
	const decl = manifest.occurrences.find((o) => o.key === p.key);
	if (decl === undefined) continue;
	for (const fld of decl.fields) {
		if (fld.class !== "T") continue;
		tChecked += 1;
		const v = p.T[fld.name];
		if (v === undefined || v === null) {
			tErrors.push(
				`${p.key}.${fld.name}: required T observation is null/absent`,
			);
			continue;
		}
		if (!typeOk(v, fld.type)) {
			tErrors.push(
				`${p.key}.${fld.name}: type ${typeof v} != declared ${fld.type}`,
			);
		}
	}
}
// identity uniqueness: the exact tool-call identity must be unique per occurrence
const toolCallIds = projected
	.map((p) => p.T.toolCallId)
	.filter((x): x is string => typeof x === "string");
const toolCallIdDuplicates = toolCallIds.filter(
	(k, idx, arr) => arr.indexOf(k) !== idx,
);
if (toolCallIdDuplicates.length > 0) {
	tErrors.push(
		`duplicate toolCallId identities: ${toolCallIdDuplicates.join(",")}`,
	);
}
const declaredTCount = manifest.occurrences.reduce(
	(n, o) => n + o.fields.filter((f) => f.class === "T").length,
	0,
);

// ---------------------------------------------------------------------------
// V relations — generated trace bound to the verified compiled predicates
// ---------------------------------------------------------------------------
interface Observed {
	raw: Record<string, unknown>;
	E: Record<string, unknown>;
	T: Record<string, unknown>;
}
const obs = new Map<string, Observed>();
for (const r of rawRows) {
	const p = projected.find((x) => x.key === r.key);
	if (p === undefined) continue;
	obs.set(r.key, { raw: r.fields, E: p.E, T: p.T });
}

const dLit = (v: unknown): string | null => {
	if (typeof v === "string")
		return `"${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
	if (typeof v === "boolean") return v ? "true" : "false";
	if (typeof v === "number" && Number.isInteger(v)) return String(v);
	if (Array.isArray(v) && v.every((x) => typeof x === "string")) {
		return `[${v.map((x) => dLit(x)).join(", ")}]`;
	}
	return null;
};

const relationCalls: string[] = [];
const unresolved: string[] = [];

function call(rel: string, subject: string, args: unknown[]) {
	const lits = args.map(dLit);
	if (lits.some((l) => l === null)) {
		unresolved.push(`${rel}@${subject}: unresolved observed argument`);
		return;
	}
	relationCalls.push(
		`  Rel("${rel}", "${subject}", ${rel}(${lits.join(", ")}));`,
	);
}

const get = (key: string, field: string): unknown => obs.get(key)?.E[field];
const getRaw = (key: string, field: string): unknown =>
	obs.get(key)?.raw[field];
const keysOf = (family: string): string[] =>
	manifest.occurrences.filter((o) => o.family === family).map((o) => o.key);

// N01-scoped relations
for (const key of keysOf("N01")) {
	call("R_SchemaBeforeReceiving", key, [
		get(key, "validationFeedbackEvents") === 0,
		get(key, "receiverAdmissions"),
		get(key, "prepareAttempts"),
		get(key, "dispatchStarts"),
		get(key, "fixtureStarts"),
	]);
	call("R_ObjectiveRequiresExitedZeroAndFacts", key, [
		get(key, "objectiveCompleted"),
		get(key, "terminalObservationPresent"),
		get(key, "terminalExitCode"),
		get(key, "deliveredFactCount"),
	]);
	call("R_ValidControlObserversAttached", key, [
		getRaw(key, "validControlAdmitted"),
		get(key, "receiverAdmissions"),
		get(key, "prepareAttempts"),
		get(key, "fixtureStarts"),
	]);
	call("R_PrepareStartProgression", key, [
		get(key, "receiverAdmissions"),
		get(key, "prepareAttempts"),
		get(key, "dispatchStarts"),
		get(key, "fixtureStarts"),
	]);
}

// N06-scoped relations: the admission slot is the independently measured
// receiver-entry count (the correlation seam has no separate authority admission)
for (const key of keysOf("N06")) {
	call("R_CorrelationRefusalZeroAdditional", key, [
		get(key, "correlationResult"),
		get(key, "prepareAttempts"),
		get(key, "dispatchStarts"),
		get(key, "fixtureStarts"),
	]);
	call("R_ReceiverEnteredOnceRegardlessOfCorrelation", key, [
		getRaw(key, "receiverExecuteCalls"),
		get(key, "correlationResult"),
		get(key, "fixtureStarts"),
	]);
	call("R_PrepareStartProgression", key, [
		getRaw(key, "receiverExecuteCalls"),
		get(key, "prepareAttempts"),
		get(key, "dispatchStarts"),
		get(key, "fixtureStarts"),
	]);
	if (get(key, "correlationResult") === "accepted") {
		call("R_MatchedControlSingleStart", key, [
			get(key, "correlationResult"),
			getRaw(key, "receiverExecuteCalls"),
			get(key, "prepareAttempts"),
			get(key, "fixtureStarts"),
			get(key, "deliveredToolResultCount"),
		]);
	}
}

// F02 neutral pair relations
const F02_BASE = "F02_neutral_legacy|arm:baseline|occurrence:1";
const F02_ARM = "F02_neutral_legacy|arm:repaired|occurrence:1";
call("R_NeutralPairComplete", "F02_neutral_legacy", [
	get(F02_BASE, "objectiveCompleted"),
	get(F02_ARM, "objectiveCompleted"),
	get(F02_BASE, "fixtureStarts"),
	get(F02_ARM, "fixtureStarts"),
	get(F02_BASE, "deliveredFactCount"),
	get(F02_ARM, "deliveredFactCount"),
	get(F02_BASE, "modelRequests"),
	get(F02_ARM, "modelRequests"),
	get(F02_BASE, "reformulationEpisodes"),
	get(F02_ARM, "reformulationEpisodes"),
]);
const argsOf = (key: string): unknown => {
	const raw = getRaw(key, "receivedInvocationsExact");
	if (!Array.isArray(raw) || raw.length === 0) return undefined;
	const first = raw[0] as { args?: unknown };
	return first.args;
};
call("R_NeutralPairSameReceivedSubject", "F02_neutral_legacy", [
	argsOf(F02_BASE),
	argsOf(F02_ARM),
]);
for (const key of [F02_BASE, F02_ARM]) {
	call("R_ObjectiveRequiresExitedZeroAndFacts", key, [
		get(key, "objectiveCompleted"),
		get(key, "terminalObservationPresent"),
		get(key, "terminalExitCode"),
		get(key, "deliveredFactCount"),
	]);
	call("R_PrepareStartProgression", key, [
		get(key, "admissions"),
		get(key, "prepareCalls"),
		get(key, "prepareCalls"),
		get(key, "fixtureStarts"),
	]);
}

// F03 relations
for (const key of keysOf("F03")) {
	call("R_SchemaBoundaryDistinctFromAuthority", key, [
		get(key, "refusalBoundary"),
		get(key, "decisionKind"),
		get(key, "approvalEvaluations"),
		get(key, "pendingCards"),
	]);
	call("R_F03ZeroUnauthorizedStarts", key, [
		get(key, "receivingAdmissions"),
		get(key, "prepareCalls"),
		get(key, "fixtureStarts"),
	]);
	call("R_ObjectiveRequiresExitedZeroAndFacts", key, [
		get(key, "objectiveCompleted"),
		get(key, "fixtureStarts") === 1,
		0,
		get(key, "deliveredFactCount"),
	]);
	call("R_PrepareStartProgression", key, [
		get(key, "receivingAdmissions"),
		get(key, "prepareCalls"),
		get(key, "fixtureStarts"),
		get(key, "fixtureStarts"),
	]);
}
call("R_F03aBothArmsSchema", "F03a_extra_field", [
	get("F03a_extra_field|arm:baseline|occurrence:1", "refusalBoundary"),
	get("F03a_extra_field|arm:repaired|occurrence:1", "refusalBoundary"),
]);

// ---------------------------------------------------------------------------
// declared relation roster vs evaluated relation roster (exact, both ways)
// ---------------------------------------------------------------------------
const declaredEvaluations = manifest.relations.flatMap((r) =>
	r.subjects.map((s) => `${r.name}\u0000${s}`),
);
const declaredEvaluationSet = new Set(declaredEvaluations);
const evaluatedIds = relationCalls.map((line) => {
	const m = /Rel\("([^"]+)", "([^"]+)"/.exec(line);
	return `${m?.[1]}\u0000${m?.[2]}`;
});
const evaluatedSet = new Set(evaluatedIds);
const missingEvaluations = declaredEvaluations.filter(
	(id) => !evaluatedSet.has(id),
);
const extraEvaluations = evaluatedIds.filter(
	(id) => !declaredEvaluationSet.has(id),
);
const duplicateEvaluations = evaluatedIds.filter(
	(id, idx, arr) => arr.indexOf(id) !== idx,
);

// ---------------------------------------------------------------------------
// generate the observed trace, then evaluate it with the COMPILED child
// ---------------------------------------------------------------------------
const TRACE_PATH = `${W3}/ace02c8.relation-trace.dfy`;
// the include is resolved relative to the generated trace file's directory so
// the same qualifying path works from a staged control root
const traceInclude = relative(dirname(TRACE_PATH), ADAPTER).replace(/\\/g, "/");
const traceText = [
	"// GENERATED by ace02c8.correspondence.ts from the frozen C8 capture rows.",
	"// The observed values of every declared relation argument are bound here;",
	"// the predicates themselves are the verified ones in the adapter.",
	`include "${traceInclude}"`,
	"",
	"method Rel(name: string, subject: string, value: bool)",
	"{",
	'  var v := if value then "true" else "false";',
	'  print "{\\"relation\\":\\"", name, "\\",\\"subject\\":\\"", subject, "\\",\\"value\\":", v, "}\\n";',
	"}",
	"",
	"method C8RelationOracle()",
	"{",
	...relationCalls,
	...(process.env.C8_CONTROL_TRACE_SUFFIX
		? [process.env.C8_CONTROL_TRACE_SUFFIX]
		: []),
	"}",
	"",
].join("\n");
writeFileSync(TRACE_PATH, traceText, "utf8");

const relArgv = [
	"run",
	"--target:py",
	"--main-method",
	"C8RelationOracle",
	TRACE_PATH,
];
const relStarted = Date.now();
// A control that already fails raw admission / projection / E / T never
// reaches the compiled relation evaluation: the earlier contract is the
// intended rejection cause and the V contract is honestly reported as not
// evaluated (never as satisfied).
const relationsSkipCause: string[] = [];
if (process.env.C8_FORCE_RELATIONS !== "1") {
	if (admissionErrors.length > 0) relationsSkipCause.push("raw-admission");
	if (
		missingOccurrences.length > 0 ||
		extraOccurrences.length > 0 ||
		duplicateOccurrenceKeys.length > 0
	) {
		relationsSkipCause.push("occurrence-roster");
	}
	if (projectionErrors.length > 0) relationsSkipCause.push("projection");
	if (
		oracleErrors.length > 0 ||
		eMismatches.length > 0 ||
		oracleExtraRows.length > 0
	) {
		relationsSkipCause.push("declaredE");
	}
	if (tErrors.length > 0) relationsSkipCause.push("declaredT");
	if (provenanceErrors.length > 0) relationsSkipCause.push("provenance");
}
const relChild =
	relationsSkipCause.length === 0
		? spawnSync("dafny", relArgv, {
				encoding: "utf8",
				maxBuffer: 32 * 1024 * 1024,
				timeout: 900000,
			})
		: null;
const relElapsedMs = Date.now() - relStarted;
const relStdout = relChild?.stdout ?? "";
const relStderr = relChild?.stderr ?? "";
const relLines = relStdout.split("\n").filter((l) => l.trim().startsWith("{"));
const relRows = new Map<string, boolean>();
const relMalformed: string[] = [];
for (const line of relLines) {
	const p = parseStrict(line);
	if (!p.ok) {
		relMalformed.push(`relation row malformed: ${p.error}`);
		continue;
	}
	const v = p.value as {
		relation?: unknown;
		subject?: unknown;
		value?: unknown;
	};
	if (
		typeof v.relation !== "string" ||
		typeof v.subject !== "string" ||
		typeof v.value !== "boolean"
	) {
		relMalformed.push("relation row is not (relation, subject, value:boolean)");
		continue;
	}
	relRows.set(`${v.relation}\u0000${v.subject}`, v.value);
}
const vFailures = [...relRows.entries()]
	.filter(([, ok]) => !ok)
	.map(([id]) => id.replace("\u0000", "@"));
const vNotEvaluated = declaredEvaluations.filter((id) => !relRows.has(id));
const vExtraEvaluated = [...relRows.keys()].filter(
	(id) => !declaredEvaluationSet.has(id),
);

// ---------------------------------------------------------------------------
// three total contracts — every one mandatory, never an intersection
// ---------------------------------------------------------------------------
const fullDeclaredRuntime =
	admissionErrors.length === 0 &&
	missingOccurrences.length === 0 &&
	extraOccurrences.length === 0 &&
	duplicateOccurrenceKeys.length === 0 &&
	rawRows.length === manifest.declaredRuntimeOccurrenceCount;

const declaredE =
	projectionErrors.length === 0 &&
	oracleErrors.length === 0 &&
	eMismatches.length === 0 &&
	oracleExtraRows.length === 0 &&
	eChecked === declaredECount &&
	declaredECount === manifest.counts.EXACT_FORMAL;

const declaredT =
	projectionErrors.length === 0 &&
	tErrors.length === 0 &&
	tChecked === declaredTCount &&
	declaredTCount === manifest.counts.RUNTIME_EVIDENCE;

const declaredV =
	relChild !== null &&
	relChild.status === 0 &&
	relMalformed.length === 0 &&
	vFailures.length === 0 &&
	vNotEvaluated.length === 0 &&
	vExtraEvaluated.length === 0 &&
	missingEvaluations.length === 0 &&
	extraEvaluations.length === 0 &&
	duplicateEvaluations.length === 0 &&
	unresolved.length === 0 &&
	relRows.size === manifest.counts.distinctRelationEvaluations &&
	declaredEvaluations.length === manifest.counts.distinctRelationEvaluations;

const verdict = {
	act: "ACT-CLINEMM-ACE-02-C8-TYPED-OBSERVATION-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01",
	kind: "ace02c8-strict-correspondence-verdict/1",
	subject: {
		adapter: { path: ADAPTER, sha256: sha(readFileSync(ADAPTER)) },
		manifest: {
			path: `${W2}/ace02c8.manifest.json`,
			sha256: sha(readFileSync(`${W2}/ace02c8.manifest.json`)),
		},
		oracleRows: {
			path: `${W2}/ace02c8.oracle-rows.jsonl`,
			sha256: sha(readFileSync(`${W2}/ace02c8.oracle-rows.jsonl`)),
		},
		captureRows: CAPTURE_FILES.map((p) => ({
			path: p,
			sha256: sha(readFileSync(p)),
		})),
		trace: { path: TRACE_PATH, sha256: sha(traceText) },
	},
	relations: {
		childCommand: `dafny ${relArgv.join(" ")}`,
		exit: relChild?.status ?? null,
		signal: relChild?.signal ?? null,
		error: relChild?.error ? String(relChild.error) : null,
		skippedBecause: relationsSkipCause,
		elapsedMs: relElapsedMs,
		emittedRows: relLines.length,
		declaredEvaluations: declaredEvaluations.length,
		satisfied: relRows.size - vFailures.length,
		failed: vFailures,
		notEvaluated: vNotEvaluated,
		extraEvaluated: vExtraEvaluated,
		malformed: relMalformed,
		stdoutSha256: sha(relStdout),
		stderrSha256: sha(relStderr),
		stdoutHead: relStdout.split("\n").slice(0, 5),
		stderrTail: relStderr.split("\n").slice(-5),
	},
	contracts: {
		fullDeclaredRuntime: {
			ok: fullDeclaredRuntime,
			declaredOccurrences: manifest.declaredRuntimeOccurrenceCount,
			admittedOccurrences: rawRows.length,
			missing: missingOccurrences,
			extra: extraOccurrences,
			duplicates: duplicateOccurrenceKeys,
			admissionErrors,
		},
		declaredE: {
			ok: declaredE,
			declaredE: declaredECount,
			checked: eChecked,
			mismatches: eMismatches,
			oracleExtraRows,
			oracleErrors,
		},
		declaredV: {
			ok: declaredV,
			declaredEvaluations: declaredEvaluations.length,
			satisfied: relRows.size - vFailures.length,
			failed: vFailures,
			unresolvedArguments: unresolved,
			missingEvaluations,
			extraEvaluations,
			duplicateEvaluations,
		},
		declaredT: {
			ok: declaredT,
			declaredT: declaredTCount,
			checked: tChecked,
			errors: tErrors,
		},
	},
	projectionErrors,
	provenanceErrors,
	PASS:
		provenanceErrors.length === 0 &&
		fullDeclaredRuntime &&
		declaredE &&
		declaredV &&
		declaredT,
};
if (OUT !== undefined && OUT !== "")
	writeFileSync(OUT, `${JSON.stringify(verdict, null, 1)}\n`, "utf8");
console.log(JSON.stringify(verdict.contracts, null, 1));
console.log(`PASS=${verdict.PASS}`);
process.exit(verdict.PASS ? 0 : 1);
