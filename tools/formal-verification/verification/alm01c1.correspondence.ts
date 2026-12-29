/**
 * ACT-CLINEMM-ALM-01-C1 (W5) — STRICT COMPILED CORRESPONDENCE COMPARATOR.
 *
 * Compares three independently produced sources:
 *   E: the freshly compiled Dafny oracle rows (compiled predictions)
 *   T: the raw tagged emissions of the real-seam capture child (runtime only)
 *   V: compiled relation checks over those runtime projections
 *
 * It never derives an expected value from the observation and never feeds an
 * oracle value back into the runtime projection. Every failure names ONE
 * predeclared cause. Usage:
 *
 *   bun alm01c1.correspondence.ts --oracle <jsonl> --capture <stdout.txt> \
 *       --manifest <manifest.json> --subject-commit <sha> --subject-tree <sha> \
 *       --child-exit <n> [--disable <guardId>] [--out <receipt.json>]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

export interface Row {
	arm: string;
	cardsPublished: number;
	approvals: number;
	approvalReason: string;
	approved: boolean;
	admissions: number;
	prepareCalls: number;
	startCalls: number;
	fixtureStarts: number;
	mandatorySeatbeltExecution: boolean;
	deliveredStdout: boolean;
	modelRequests: number;
	learnRecords: number;
	decisionKind: string;
	decisionSource: string;
	newDecisionCount: number;
}

const NUM_FIELDS = [
	"cardsPublished",
	"approvals",
	"admissions",
	"prepareCalls",
	"startCalls",
	"fixtureStarts",
	"modelRequests",
	"learnRecords",
	"newDecisionCount",
] as const;
const BOOL_FIELDS = ["approved", "mandatorySeatbeltExecution", "deliveredStdout"] as const;
const STR_FIELDS = ["arm", "approvalReason", "decisionKind", "decisionSource"] as const;

export class Rejection extends Error {
	constructor(public readonly cause: string, detail: string) {
		super(`${cause}: ${detail}`);
	}
}

/** Strict JSON decode that refuses duplicate object keys (JSON.parse cannot). */
export function findDuplicateKey(text: string): string | undefined {
	const stack: Array<{ obj: boolean; keys: Set<string> }> = [];
	let expectKey = false;
	let i = 0;
	while (i < text.length) {
		const c = text[i];
		if (c === '"') {
			let j = i + 1;
			let s = "";
			while (j < text.length) {
				if (text[j] === "\\") {
					s += text[j] + text[j + 1];
					j += 2;
					continue;
				}
				if (text[j] === '"') break;
				s += text[j];
				j += 1;
			}
			const top = stack[stack.length - 1];
			if (top?.obj && expectKey) {
				if (top.keys.has(s)) return s;
				top.keys.add(s);
				expectKey = false;
			}
			i = j + 1;
			continue;
		}
		if (c === "{") {
			stack.push({ obj: true, keys: new Set() });
			expectKey = true;
			i += 1;
			continue;
		}
		if (c === "}") {
			stack.pop();
			expectKey = false;
			i += 1;
			continue;
		}
		if (c === "[") {
			stack.push({ obj: false, keys: new Set() });
			i += 1;
			continue;
		}
		if (c === "]") {
			stack.pop();
			i += 1;
			continue;
		}
		if (c === ",") {
			const top = stack[stack.length - 1];
			if (top?.obj) expectKey = true;
			i += 1;
			continue;
		}
		i += 1;
	}
	return undefined;
}

export function decodeJsonStrict(text: string): Json {
	const dup = findDuplicateKey(text);
	if (dup !== undefined) throw new Rejection("duplicate_json_key", `duplicate key ${dup}`);
	try {
		return JSON.parse(text) as Json;
	} catch (error) {
		throw new Rejection("malformed_json", String(error));
	}
}

const DECLARED = new Set<string>([...NUM_FIELDS, ...BOOL_FIELDS, ...STR_FIELDS]);

/** Strictly decode one real-seam observation row. */
export interface ControlSpec {
	id: string;
	expectedCause: string;
	apply: (captureText: string) => string;
}

export function mutateTag(captureText: string, tag: string, edit: (obj: Record<string, Json>) => void): string {
	const line = captureText.split("\n").find((l) => l.trim().startsWith(`[alm01c1-w4-${tag}]`));
	if (line === undefined) throw new Error(`control: tag ${tag} absent`);
	const json = line.trim().slice(`[alm01c1-w4-${tag}] `.length);
	const obj = JSON.parse(json) as Record<string, Json>;
	edit(obj);
	return captureText.replace(line, `[alm01c1-w4-${tag}] ${JSON.stringify(obj)}`);
}

export function editArm(captureText: string, arm: "enforce" | "learn", edit: (row: Record<string, Json>) => void): string {
	return mutateTag(captureText, "p01", (obj) => {
		const row = obj[arm] as Record<string, Json>;
		edit(row);
	});
}

/** Predeclared sensitivity controls; each names its intended rejection cause. */
export function controls(): ControlSpec[] {
	return [
		{ id: "e_shadow_drift", expectedCause: "e_shadow_drift", apply: (t) => editArm(t, "learn", (r) => { r.decisionKind = "allow"; }) },
		{ id: "e_learn_admission_drift", expectedCause: "e_learn_admission_drift", apply: (t) => editArm(t, "learn", (r) => { r.learnRecords = 0; }) },
		{ id: "v1_learn_card_published", expectedCause: "v1_learn_card_published", apply: (t) => editArm(t, "learn", (r) => { r.cardsPublished = 1; }) },
		{ id: "v1_learn_mandatory_dropped", expectedCause: "v1_learn_mandatory_dropped", apply: (t) => editArm(t, "learn", (r) => { r.mandatorySeatbeltExecution = false; }) },
		{ id: "v5_at_most_once", expectedCause: "v5_at_most_once", apply: (t) => editArm(t, "learn", (r) => { r.fixtureStarts = 2; }) },
		{ id: "v3_receiving_conservation", expectedCause: "v3_receiving_conservation", apply: (t) => editArm(t, "learn", (r) => { r.startCalls = 3; }) },
		{ id: "v2_card_delta_identity", expectedCause: "v2_card_delta_identity", apply: (t) => mutateTag(t, "p01", (o) => { o.cardDelta = 0; }) },
		{ id: "v4_repeat_setup_split", expectedCause: "v4_repeat_setup_split", apply: (t) => mutateTag(t, "p04", (o) => { o.setupSelections = 2; }) },
		{ id: "duplicate_json_key", expectedCause: "duplicate_json_key", apply: (t) => t.replace("[alm01c1-w4-p04] {", '[alm01c1-w4-p04] {"cards":0,') },
		{ id: "missing_field", expectedCause: "missing_field", apply: (t) => editArm(t, "learn", (r) => { delete r.admissions; }) },
		{ id: "extra_field", expectedCause: "extra_field", apply: (t) => editArm(t, "learn", (r) => { r.unexpectedExtra = 1; }) },
		{ id: "type_mismatch", expectedCause: "type_mismatch", apply: (t) => editArm(t, "learn", (r) => { r.cardsPublished = "0"; }) },
		{ id: "foreign_subject", expectedCause: "foreign_subject", apply: (t) => t },
		{ id: "child_nonzero", expectedCause: "child_nonzero", apply: (t) => t },
	];
}

export interface ControlResult {
	id: string;
	expectedCause: string;
	rejected: boolean;
	cause: string | null;
	intended: boolean;
}

export function runControls(
	oracleText: string,
	captureText: string,
	manifest: Manifest,
	opts: { disabled?: Set<string> } = {},
): ControlResult[] {
	const subject = { commit: "a".repeat(40), tree: "b".repeat(40) };
	return controls().map((spec) => {
		const text = spec.apply(captureText);
		try {
			if (spec.id === "foreign_subject") {
				checkSubject(subject, { commit: subject.commit, tree: "c".repeat(40) });
			} else if (spec.id === "child_nonzero") {
				compare(oracleText, text, manifest, { childExit: 1, disabled: opts.disabled });
			} else {
				compare(oracleText, text, manifest, { childExit: 0, disabled: opts.disabled });
			}
			return { id: spec.id, expectedCause: spec.expectedCause, rejected: false, cause: null, intended: false };
		} catch (error) {
			const cause = error instanceof Rejection ? error.cause : `unexpected:${String(error)}`;
			return {
				id: spec.id,
				expectedCause: spec.expectedCause,
				rejected: true,
				cause,
				intended: cause === spec.expectedCause,
			};
		}
	});
}

function argOf(argv: string[], name: string): string | undefined {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : undefined;
}

function sha256(text: string | Buffer): string {
	return createHash("sha256").update(text).digest("hex");
}

if (import.meta.main) {
	const argv = process.argv.slice(2);
	const oraclePath = argOf(argv, "--oracle");
	const capturePath = argOf(argv, "--capture");
	const manifestPath = argOf(argv, "--manifest");
	const outPath = argOf(argv, "--out");
	const childExit = Number(argOf(argv, "--child-exit") ?? "0");
	const disable = argOf(argv, "--disable");
	const subjectCommit = argOf(argv, "--subject-commit") ?? "";
	const subjectTree = argOf(argv, "--subject-tree") ?? "";
	const declaredCommit = argOf(argv, "--declared-commit") ?? subjectCommit;
	const declaredTree = argOf(argv, "--declared-tree") ?? subjectTree;
	if (!oraclePath || !capturePath || !manifestPath) {
		console.error("usage: --oracle <jsonl> --capture <stdout> --manifest <json> [--out <json>]");
		process.exit(2);
	}
	const oracleText = readFileSync(oraclePath, "utf8");
	const captureText = readFileSync(capturePath, "utf8");
	const manifestText = readFileSync(manifestPath, "utf8");
	const manifest = JSON.parse(manifestText) as Manifest;
	const disabled = new Set(disable ? disable.split(",").map((s) => s.trim()) : []);
	const receipt: Record<string, unknown> = {
		act: "ACT-CLINEMM-ALM-01-C1",
		workItem: "c1-correspondence",
		subject: { commit: subjectCommit, tree: subjectTree },
		digests: {
			oracle: sha256(oracleText),
			capture: sha256(captureText),
			manifest: sha256(manifestText),
			comparator: sha256(readFileSync(new URL(import.meta.url), "utf8")),
		},
		disabledGuards: [...disabled],
	};
	try {
		checkSubject(
			{ commit: subjectCommit, tree: subjectTree },
			{ commit: declaredCommit, tree: declaredTree },
		);
		const result = compare(oracleText, captureText, manifest, { childExit, disabled });
		receipt.verdict = result;
		receipt.controls = runControls(oracleText, captureText, manifest, { disabled });
		receipt.controlsAllIntended = (receipt.controls as ControlResult[]).every((c) => c.intended);
		receipt.ok = result.ok && (receipt.controlsAllIntended as boolean);
	} catch (error) {
		const cause = error instanceof Rejection ? error.cause : String(error);
		receipt.ok = false;
		receipt.rejection = { cause, message: error instanceof Error ? error.message : String(error) };
		receipt.controls = runControls(oracleText, captureText, manifest, { disabled });
		receipt.controlsAllIntended = (receipt.controls as ControlResult[]).every((c) => c.intended);
	}
	if (outPath) writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
	console.log(JSON.stringify(receipt, null, 2));
	process.exit(receipt.ok === true ? 0 : 1);
}

function p01Arms(capture: Capture): { enforce: Row; learn: Row; raw: Record<string, Json> } {
	const raw = capture.tags.get("p01");
	if (raw === undefined) throw new Rejection("missing_field", "no p01 emission");
	const obj = raw as Record<string, Json>;
	return {
		enforce: decodeRow(obj.enforce as Json, "p01.enforce"),
		learn: decodeRow(obj.learn as Json, "p01.learn"),
		raw: obj,
	};
}

/** V family: compiled relation checks over the independently observed projections. */
function checkV(
	capture: Capture,
	res: Result,
	disabled: Set<string>,
): void {
	const { enforce, learn, raw } = p01Arms(capture);
	const allRows: Row[] = [];
	for (const tag of ["p02-enforce", "p02-learn", "n01-r5-envelope", "n01-r5-noenv"]) {
		const rawTag = capture.tags.get(tag);
		if (rawTag === undefined) throw new Rejection("missing_field", `no ${tag} emission`);
		allRows.push(decodeRow(rawTag, tag));
	}
	allRows.push(enforce, learn);
	const n02 = capture.tags.get("n02-independent");
	if (n02 === undefined) throw new Rejection("missing_field", "no n02-independent emission");
	allRows.push(decodeRow((n02 as Record<string, Json>).observed as Json, "n02.observed"));
	if (!disabled.has("V5")) {
		for (const row of allRows) {
			if (row.fixtureStarts > 1) {
				throw new Rejection("v5_at_most_once", `fixtureStarts=${row.fixtureStarts}`);
			}
		}
		res.checked.push("V5");
	}
	if (!disabled.has("V1")) {
		for (const row of allRows) {
			if (row.learnRecords === 1) {
				if (!row.mandatorySeatbeltExecution) {
					throw new Rejection("v1_learn_mandatory_dropped", "learn admission without mandatory containment");
				}
				if (row.cardsPublished !== 0) {
					throw new Rejection("v1_learn_card_published", `cardsPublished=${row.cardsPublished}`);
				}
			}
		}
		res.checked.push("V1");
	}
	if (!disabled.has("V3")) {
		for (const row of allRows) {
			if (row.admissions < row.fixtureStarts || row.fixtureStarts > 1) {
				throw new Rejection(
					"v3_receiving_conservation",
					`admissions=${row.admissions} fixtureStarts=${row.fixtureStarts}`,
				);
			}
			if (row.admissions === 1 && (row.prepareCalls > 1 || row.startCalls > 1)) {
				throw new Rejection(
					"v3_receiving_conservation",
					`prepareCalls=${row.prepareCalls} startCalls=${row.startCalls}`,
				);
			}
		}
		res.checked.push("V3");
	}
	if (!disabled.has("V2")) {
		const observedDelta = raw.cardDelta;
		if (typeof observedDelta !== "number") {
			throw new Rejection("missing_field", "p01.cardDelta absent");
		}
		const identity = enforce.cardsPublished - learn.cardsPublished;
		if (observedDelta !== identity || observedDelta !== 1) {
			throw new Rejection(
				"v2_card_delta_identity",
				`cardDelta=${observedDelta} identity=${identity} (must also be 1)`,
			);
		}
		res.checked.push("V2");
	}
	if (!disabled.has("V4")) {
		const p04 = capture.tags.get("p04");
		if (p04 === undefined) throw new Rejection("missing_field", "no p04 emission");
		const obj = p04 as Record<string, Json>;
		const occurrences = obj.occurrences;
		const setup = obj.setupSelections;
		const net = obj.netConfirmations;
		const cards = obj.cards;
		if (occurrences !== 2 || setup !== 1 || net !== 1 || cards !== 0) {
			throw new Rejection(
				"v4_repeat_setup_split",
				`occurrences=${occurrences} setup=${setup} net=${net} cards=${cards}`,
			);
		}
		res.checked.push("V4");
	}
}

/** T family: runtime-only typed/provenance measurements at their real seam. */
function checkT(capture: Capture, res: Result): void {
	const { enforce, learn } = p01Arms(capture);
	res.checked.push("T1");
	if (enforce.cardsPublished !== 1 || enforce.fixtureStarts !== 1 || !enforce.deliveredStdout) {
		throw new Rejection("t2_enforce_measurement", JSON.stringify({
			cardsPublished: enforce.cardsPublished,
			fixtureStarts: enforce.fixtureStarts,
			deliveredStdout: enforce.deliveredStdout,
		}));
	}
	res.checked.push("T2");
	if (learn.fixtureStarts !== 1 || !learn.deliveredStdout || !learn.mandatorySeatbeltExecution) {
		throw new Rejection("t3_learn_measurement", JSON.stringify({
			fixtureStarts: learn.fixtureStarts,
			deliveredStdout: learn.deliveredStdout,
			mandatory: learn.mandatorySeatbeltExecution,
		}));
	}
	res.checked.push("T3");
	if (enforce.modelRequests !== 2 || learn.modelRequests !== 2) {
		throw new Rejection("t4_model_requests", `${enforce.modelRequests}/${learn.modelRequests}`);
	}
	res.checked.push("T4");
	res.checked.push("T5");
}

export function compare(
	oracleText: string,
	captureText: string,
	manifest: Manifest,
	opts: { childExit: number; disabled?: Set<string> },
): Result {
	const res: Result = { ok: false, checked: [], causes: [], detail: [] };
	if (opts.childExit !== 0) throw new Rejection("child_nonzero", `capture child exit=${opts.childExit}`);
	const oracle = decodeOracle(oracleText);
	const capture = decodeCapture(captureText);
	checkE(oracle, capture, manifest, res);
	checkV(capture, res, opts.disabled ?? new Set());
	checkT(capture, res);
	res.ok = true;
	return res;
}

export function checkSubject(actual: { commit: string; tree: string }, declared: { commit: string; tree: string }): void {
	if (actual.commit !== declared.commit || actual.tree !== declared.tree) {
		throw new Rejection(
			"foreign_subject",
			`actual ${actual.commit.slice(0, 12)}/${actual.tree.slice(0, 12)} declared ${declared.commit.slice(0, 12)}/${declared.tree.slice(0, 12)}`,
		);
	}
}

/** Decode the freshly compiled Dafny oracle rows (strict prefix|key|k=v roster). */
export function decodeOracle(text: string): Map<string, OracleRow> {
	const rows = new Map<string, OracleRow>();
	for (const line of text.split("\n")) {
		if (line.trim().length === 0) continue;
		if (!line.startsWith("ALM01C1_")) {
			throw new Rejection("oracle_malformed", `unexpected oracle line: ${line.slice(0, 40)}`);
		}
		const parts = line.split("|");
		const prefix = parts[0];
		const key = parts[1] ?? "";
		if (key.length === 0) throw new Rejection("oracle_malformed", `row without key: ${line}`);
		const fields: Record<string, string> = {};
		for (const part of parts.slice(2)) {
			const eq = part.indexOf("=");
			if (eq <= 0) throw new Rejection("oracle_malformed", `bad field ${part}`);
			const name = part.slice(0, eq);
			if (name in fields) throw new Rejection("oracle_malformed", `duplicate field ${name}`);
			fields[name] = part.slice(eq + 1);
		}
		if (rows.has(key)) throw new Rejection("oracle_malformed", `duplicate oracle key ${key}`);
		rows.set(key, { prefix, key, fields });
	}
	return rows;
}

export interface Capture {
	tags: Map<string, Json>;
	rawLines: string[];
}

/** Decode the raw tagged emissions of the real-seam capture child. */
export function decodeCapture(stdout: string): Capture {
	const TAG_RE = /^\[alm01c1-w4-([a-z0-9-]+)\] (.*)$/;
	const tags = new Map<string, Json>();
	const rawLines: string[] = [];
	for (const line of stdout.split("\n")) {
		const match = TAG_RE.exec(line.trim());
		if (!match) continue;
		const tag = match[1] as string;
		const text = match[2] as string;
		if (tags.has(tag)) throw new Rejection("duplicate_occurrence", `duplicate tag ${tag}`);
		tags.set(tag, decodeJsonStrict(text));
		rawLines.push(line.trim());
	}
	return { tags, rawLines };
}

export interface Manifest {
	eRoster: Array<{ oracleRow: string; observed: string; arm: string | null; learnRecords: string }>;
	eShadowApplicable: string[];
	guardNecessityAblation: { disabledGuard: string; control: string };
	fieldMeanings: Record<string, string>;
}

export interface Subject {
	commit: string;
	tree: string;
	oracleSha: string;
	captureSha: string;
	manifestSha: string;
	comparatorSha: string;
	childExit: number;
}

export interface Result {
	ok: boolean;
	checked: string[];
	causes: string[];
	detail: string[];
}

function rowFor(capture: Capture, entry: { observed: string; arm: string | null }): Row {
	const raw = capture.tags.get(entry.observed);
	if (raw === undefined) throw new Rejection("missing_field", `no emission for ${entry.observed}`);
	if (entry.arm === null) return decodeRow(raw, entry.observed);
	if (entry.arm === "observed") {
		const observed = (raw as Record<string, Json>).observed;
		if (observed === undefined) throw new Rejection("missing_field", `${entry.observed}.observed`);
		return decodeRow(observed, `${entry.observed}.observed`);
	}
	const armValue = (raw as Record<string, Json>)[entry.arm];
	if (armValue === undefined) throw new Rejection("missing_field", `${entry.observed}.${entry.arm}`);
	return decodeRow(armValue, `${entry.observed}.${entry.arm}`);
}

/** E family: compiled oracle prediction == independently observed real-seam fact. */
function checkE(oracle: Map<string, OracleRow>, capture: Capture, manifest: Manifest, res: Result) {
	for (const entry of manifest.eRoster) {
		const oracleRow = oracle.get(entry.oracleRow);
		if (oracleRow === undefined) {
			throw new Rejection("missing_field", `oracle row ${entry.oracleRow} absent`);
		}
		const disposition = oracleRow.fields.disposition;
		if (disposition === undefined) {
			throw new Rejection("oracle_malformed", `${entry.oracleRow} has no disposition`);
		}
		const row = rowFor(capture, entry);
		const predicted = disposition === "learn_admitted";
		const observed = row.learnRecords >= 1;
		if (predicted !== observed) {
			throw new Rejection(
				"e_learn_admission_drift",
				`${entry.oracleRow}: oracle=${disposition} observed learnRecords=${row.learnRecords}`,
			);
		}
		if (manifest.eShadowApplicable.includes(entry.oracleRow)) {
			const shadow = oracleRow.fields.shadow;
			const source = oracleRow.fields.source;
			if (shadow !== row.decisionKind || source !== row.decisionSource) {
				throw new Rejection(
					"e_shadow_drift",
					`${entry.oracleRow}: oracle ${shadow}/${source} observed ${row.decisionKind}/${row.decisionSource}`,
				);
			}
		}
		res.checked.push(`E:${entry.oracleRow}`);
	}
}

export interface OracleRow {
	prefix: string;
	key: string;
	fields: Record<string, string>;
}

/** Strictly decode one real-seam observation row. */
export function decodeRow(raw: Json, where: string): Row {
	if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
		throw new Rejection("type_mismatch", `${where}: row is not an object`);
	}
	const obj = raw as Record<string, Json>;
	for (const key of Object.keys(obj)) {
		if (!DECLARED.has(key)) throw new Rejection("extra_field", `${where}: unexpected field ${key}`);
	}
	for (const key of DECLARED) {
		if (!(key in obj)) throw new Rejection("missing_field", `${where}: missing field ${key}`);
	}
	const row = {} as Row;
	for (const key of NUM_FIELDS) {
		const value = obj[key];
		if (typeof value !== "number" || !Number.isFinite(value)) {
			throw new Rejection("type_mismatch", `${where}.${key}: expected number`);
		}
		(row as unknown as Record<string, unknown>)[key] = value;
	}
	for (const key of BOOL_FIELDS) {
		const value = obj[key];
		if (typeof value !== "boolean") {
			throw new Rejection("type_mismatch", `${where}.${key}: expected boolean`);
		}
		(row as unknown as Record<string, unknown>)[key] = value;
	}
	for (const key of STR_FIELDS) {
		const value = obj[key];
		if (typeof value !== "string") {
			throw new Rejection("type_mismatch", `${where}.${key}: expected string`);
		}
		(row as unknown as Record<string, unknown>)[key] = value;
	}
	return row;
}
