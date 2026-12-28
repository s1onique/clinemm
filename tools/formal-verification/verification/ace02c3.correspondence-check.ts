/**
 * ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01
 * W3b — ADDITIVE strict correspondence comparator with BOUND receipts.
 *
 * The sealed C2 comparator (`ace02c2.correspondence-check.ts`, IMMUTABLE) is a
 * bounded 14-string-field comparison over a five-key subset. Two closure
 * defects were reproduced against it (see w3/old-seam/):
 *
 *   E3  its normal path accepts a runtime row file with NO relation to any
 *       executed child: no invocation id, no subject, no source/output digest,
 *       no child exit/signal/timeout, no emission count. Any hand-typed string
 *       with the right roster passes (`normalPass:true`, 14/14).
 *
 *   E4  its duplicate-property scanner compares RAW escape spellings, so a
 *       property declared twice with the same DECODED name (`"v1"` and
 *       `"\u00761"`) slips through and the later value silently wins.
 *
 * This file is the bounded C3 correction. It is scoped to the ACE-02
 * correspondence panel only (no generic receipt framework) and refuses, with a
 * named cause, every admission defect the review named:
 *
 *   - decoded (not raw) duplicate-property detection, before JSON.parse
 *   - manifest/roster admission: exact expected key + family + field roster
 *   - receipt binding: qualifying subject commit/tree and ACTUAL Git blob
 *     digests for the admitted source files, manifest digest, checker digest,
 *     raw output digest over the bytes actually read, child command/route, and
 *     the child's terminal status (exit, signal, timeout), single complete
 *     emission, and distinct oracle/runtime invocation identities
 *   - typed field admission (strings only; no bool/int coercion, no default)
 *   - exact per-field value comparison with declared provenance
 *
 * Usage: bun ace02c3.correspondence-check.ts <manifest> <oracle-receipt>
 *                                          <runtime-receipt> <out.json>
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

class Refusal extends Error {
	constructor(
		readonly cause: string,
		message: string,
	) {
		super(message);
	}
}

const fail = (cause: string, message: string): never => {
	throw new Refusal(cause, message);
};

const sha256 = (bytes: Buffer | string): string =>
	createHash("sha256").update(bytes).digest("hex");

/** The committing subject identity read from the actual repository. */
function gitBlobDigest(commit: string, path: string): string | null {
	try {
		const out = execFileSync("git", ["show", `${commit}:${path}`], {
			maxBuffer: 64 * 1024 * 1024,
		});
		return sha256(out);
	} catch {
		return null;
	}
}

/**
 * Decode a JSON string BODY (without the surrounding quotes) so that duplicate
 * property names are compared by their DECODED text. `"v1"` and `"\u00761"`
 * decode to the same name and must be reported as a duplicate.
 */
function decodeJsonStringBody(body: string): string {
	let out = "";
	for (let i = 0; i < body.length; i += 1) {
		const c = body[i] as string;
		if (c !== "\\") {
			out += c;
			continue;
		}
		const n = body[i + 1] as string;
		i += 1;
		switch (n) {
			case "u": {
				const hex = body.slice(i + 1, i + 5);
				out += String.fromCharCode(Number.parseInt(hex, 16));
				i += 4;
				break;
			}
			case "n":
				out += "\n";
				break;
			case "t":
				out += "\t";
				break;
			case "r":
				out += "\r";
				break;
			case "b":
				out += "\b";
				break;
			case "f":
				out += "\f";
				break;
			default:
				out += n;
				break;
		}
	}
	return out;
}

/** Pre-parse decoded duplicate-property rejection (one object scope at a time). */
function assertNoDuplicateDecodedProperties(text: string, label: string): void {
	const scopes: Array<Set<string>> = [];
	let expectName = false;
	let i = 0;
	while (i < text.length) {
		const c = text[i] as string;
		if (c === "{") {
			scopes.push(new Set<string>());
			expectName = true;
			i += 1;
			continue;
		}
		if (c === "}") {
			scopes.pop();
			expectName = false;
			i += 1;
			continue;
		}
		if (c === "[") {
			expectName = false;
			i += 1;
			continue;
		}
		if (c === ",") {
			expectName = scopes.length > 0;
			i += 1;
			continue;
		}
		if (c === '"') {
			let j = i + 1;
			while (j < text.length && text[j] !== '"') {
				j += text[j] === "\\" ? 2 : 1;
			}
			const body = text.slice(i + 1, j);
			const after = text.slice(j + 1).match(/^\s*:/);
			const scope = scopes[scopes.length - 1];
			if (after !== null && scope !== undefined) {
				const name = decodeJsonStringBody(body);
				if (scope.has(name)) {
					fail(
						"duplicate_json_property",
						`${label}: duplicate decoded property name ${JSON.stringify(name)} (raw spelling ${JSON.stringify(body)})`,
					);
				}
				scope.add(name);
			}
			expectName = false;
			i = j + 1;
			continue;
		}
		if (expectName && c !== " " && c !== "\t" && c !== "\n" && c !== "\r") {
			expectName = false;
		}
		i += 1;
	}
}

interface Row {
	key: string;
	fields: Record<string, string>;
}

interface ManifestRow {
	key: string;
	family: string;
	fields: string[];
	provenance: Record<string, string>;
}

/** JSONL rows, decoded-duplicate-checked, string fields only. */
function parseJsonlRows(text: string, label: string): Row[] {
	assertNoDuplicateDecodedProperties(text, label);
	const lines = text.split("\n").filter((l) => l.trim() !== "");
	if (lines.length === 0) fail("empty_emission", `${label}: no rows`);
	const rows: Row[] = [];
	for (const line of lines) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(line);
		} catch {
			fail("malformed_row", `${label}: not JSON: ${line.slice(0, 80)}`);
		}
		const obj = parsed as { key?: unknown; fields?: unknown };
		if (typeof obj.key !== "string") {
			fail("malformed_row", `${label}: row key is not a string`);
		}
		if (
			obj.fields === null ||
			typeof obj.fields !== "object" ||
			Array.isArray(obj.fields)
		) {
			fail("malformed_row", `${label}: row fields is not an object`);
		}
		const fields: Record<string, string> = {};
		for (const [k, v] of Object.entries(
			obj.fields as Record<string, unknown>,
		)) {
			if (typeof v !== "string") {
				fail(
					"wrong_field_type",
					`${label}: field ${k} is not a string (no bool/int coercion, no default)`,
				);
			}
			fields[k] = v as string;
		}
		rows.push({ key: obj.key as string, fields });
	}
	return rows;
}

/** Compiled Dafny harness stdout: `KEY|field=value|field=value`. Only named. */
function parseHarnessRows(text: string, label: string): Row[] {
	const lines = text.split("\n").filter((l) => l.includes("|"));
	if (lines.length === 0) fail("empty_emission", `${label}: no rows`);
	const rows: Row[] = [];
	for (const line of lines) {
		const parts = line.split("|");
		const key = parts[0] as string;
		const fields: Record<string, string> = {};
		for (const part of parts.slice(1)) {
			const eq = part.indexOf("=");
			if (eq <= 0) fail("malformed_row", `${label}: field without name`);
			const name = part.slice(0, eq);
			if (name in fields) {
				fail("duplicate_json_property", `${label}: duplicate field ${name}`);
			}
			fields[name] = part.slice(eq + 1);
		}
		rows.push({ key, fields });
	}
	return rows;
}

function loadManifest(text: string): ManifestRow[] {
	assertNoDuplicateDecodedProperties(text, "manifest");
	const parsed = JSON.parse(text) as { rows?: unknown };
	if (!Array.isArray(parsed.rows)) {
		fail("manifest_invalid", "manifest.rows is not an array");
	}
	const rows = parsed.rows as ManifestRow[];
	for (const r of rows) {
		if (typeof r.key !== "string" || typeof r.family !== "string") {
			fail("manifest_invalid", `manifest row without key/family`);
		}
		if (!Array.isArray(r.fields) || r.fields.length === 0) {
			fail("manifest_invalid", `manifest row ${r.key} without fields`);
		}
		if (r.provenance === null || typeof r.provenance !== "object") {
			fail("manifest_invalid", `manifest row ${r.key} without provenance`);
		}
		for (const f of r.fields) {
			if (typeof r.provenance[f] !== "string") {
				fail(
					"manifest_invalid",
					`manifest row ${r.key} field ${f} has no declared provenance`,
				);
			}
		}
	}
	return rows;
}

/** ONE normal admission path over an already-parsed row set and manifest. */
function admitRows(
	rows: Row[],
	manifest: ManifestRow[],
	label: string,
	ablateRoster: boolean,
): Map<string, Record<string, string>> {
	const byKey = new Map<string, Record<string, string>>();
	for (const row of rows) {
		if (byKey.has(row.key)) {
			fail("duplicate_key", `${label}: duplicate key ${row.key}`);
		}
		byKey.set(row.key, row.fields);
	}
	if (!ablateRoster) {
		const expected = manifest.map((m) => m.key);
		const missing = expected.filter((k) => !byKey.has(k));
		if (missing.length > 0) {
			fail("missing_key", `${label}: missing keys ${missing.join(",")}`);
		}
		const extra = [...byKey.keys()].filter((k) => !expected.includes(k));
		if (extra.length > 0) {
			fail("extra_key", `${label}: unexpected keys ${extra.join(",")}`);
		}
		for (const m of manifest) {
			const got = byKey.get(m.key) as Record<string, string>;
			const gotFields = Object.keys(got);
			const missingFields = m.fields.filter((f) => !gotFields.includes(f));
			if (missingFields.length > 0) {
				fail(
					"missing_field",
					`${label}: ${m.key} missing fields ${missingFields.join(",")}`,
				);
			}
			const extraFields = gotFields.filter((f) => !m.fields.includes(f));
			if (extraFields.length > 0) {
				fail(
					"extra_field",
					`${label}: ${m.key} unexpected fields ${extraFields.join(",")}`,
				);
			}
		}
	}
	return byKey;
}

function compareFields(
	oracle: Map<string, Record<string, string>>,
	runtime: Map<string, Record<string, string>>,
	manifest: ManifestRow[],
	ablateValueCompare: boolean,
): { admitted: number; matched: number; perFamily: Record<string, number>; failures: string[] } {
	let admitted = 0;
	let matched = 0;
	const perFamily: Record<string, number> = {};
	const failures: string[] = [];
	for (const m of manifest) {
		const o = oracle.get(m.key);
		const r = runtime.get(m.key);
		for (const f of m.fields) {
			admitted += 1;
			const ov = o?.[f] as string;
			const rv = r?.[f] as string;
			if (ov === rv || ablateValueCompare) {
				matched += 1;
				perFamily[m.family] = (perFamily[m.family] ?? 0) + 1;
			} else {
				failures.push(`${m.key}.${f}: oracle=${ov} runtime=${rv}`);
			}
		}
	}
	return { admitted, matched, perFamily, failures };
}

interface Receipt {
	kind?: unknown;
	childCommand?: unknown;
	route?: unknown;
	exit?: unknown;
	signal?: unknown;
	timeout?: unknown;
	emissionCount?: unknown;
	invocationId?: unknown;
	subject?: { commit?: unknown; tree?: unknown };
	manifestSha256?: unknown;
	checkerSha256?: unknown;
	outputPath?: unknown;
	outputSha256?: unknown;
	source?: Array<{ path?: unknown; sha256?: unknown }>;
}

const REPO_ROOT = process.cwd();

function readBoundOutput(
	receipt: Receipt,
	label: string,
	expectedKind: string,
	commit: string,
	manifestSha256: string,
	checkerDigest: string,
	ablateReceipt: boolean,
): { text: string; invocationId: string } {
	if (ablateReceipt) {
		const p = resolve(REPO_ROOT, receipt.outputPath as string);
		return { text: readFileSync(p, "utf8"), invocationId: `${label}-ablated` };
	}
	if (receipt.kind !== expectedKind) {
		fail(
			"receipt_kind_mismatch",
			`${label}: receipt kind ${String(receipt.kind)} != ${expectedKind}`,
		);
	}
	for (const field of [
		"childCommand",
		"route",
		"invocationId",
		"manifestSha256",
		"checkerSha256",
		"outputPath",
		"outputSha256",
	] as const) {
		if (typeof receipt[field] !== "string" || receipt[field] === "") {
			fail("receipt_incomplete", `${label}: receipt field ${field} missing`);
		}
	}
	if (typeof receipt.exit !== "number") {
		fail("receipt_incomplete", `${label}: receipt exit is not a number`);
	}
	if (typeof receipt.emissionCount !== "number") {
		fail("receipt_incomplete", `${label}: emissionCount is not a number`);
	}
	if (typeof receipt.timeout !== "boolean") {
		fail("receipt_incomplete", `${label}: timeout is not a boolean`);
	}
	if (receipt.signal !== null && typeof receipt.signal !== "string") {
		fail("receipt_incomplete", `${label}: signal is neither null nor string`);
	}
	if (receipt.exit !== 0 || receipt.signal !== null || receipt.timeout) {
		fail(
			"child_terminal_failure",
			`${label}: child terminal status exit=${String(receipt.exit)} signal=${String(receipt.signal)} timeout=${String(receipt.timeout)}`,
		);
	}
	if (receipt.emissionCount !== 1) {
		fail(
			"incomplete_or_multiple_emission",
			`${label}: emissionCount=${String(receipt.emissionCount)} (single complete emission required)`,
		);
	}
	if (receipt.manifestSha256 !== manifestSha256) {
		fail(
			"manifest_digest_mismatch",
			`${label}: receipt manifest digest does not bind the admitted manifest bytes`,
		);
	}
	if (receipt.checkerSha256 !== checkerDigest) {
		fail(
			"checker_digest_mismatch",
			`${label}: receipt does not bind this comparator's bytes`,
		);
	}
	const subject = receipt.subject;
	if (
		subject === undefined ||
		typeof subject.commit !== "string" ||
		typeof subject.tree !== "string"
	) {
		fail("receipt_incomplete", `${label}: receipt subject commit/tree missing`);
	}
	if (subject.commit !== commit) {
		fail(
			"subject_mismatch",
			`${label}: receipt subject commit ${subject.commit} != admitted subject ${commit}`,
		);
	}
	const source = receipt.source;
	if (!Array.isArray(source) || source.length === 0) {
		fail("receipt_incomplete", `${label}: receipt source list missing`);
	}
	for (const entry of source) {
		if (typeof entry.path !== "string" || typeof entry.sha256 !== "string") {
			fail("receipt_incomplete", `${label}: malformed source entry`);
		}
		// The source proof is read from the ACTUAL Git blob of the admitted
		// subject commit — never from the row's self-declaration.
		const actual = gitBlobDigest(commit, entry.path);
		if (actual === null) {
			fail(
				"source_blob_unavailable",
				`${label}: ${entry.path} is not a blob of commit ${commit}`,
			);
		}
		if (actual !== entry.sha256) {
			fail(
				"source_digest_mismatch",
				`${label}: declared digest of ${entry.path} does not match its Git blob at ${commit}`,
			);
		}
	}
	const outputFile = resolve(REPO_ROOT, receipt.outputPath as string);
	let bytes: Buffer;
	try {
		bytes = readFileSync(outputFile);
	} catch {
		fail("output_unavailable", `${label}: cannot read ${String(receipt.outputPath)}`);
	}
	const actualDigest = sha256(bytes);
	if (actualDigest !== receipt.outputSha256) {
		fail(
			"output_digest_mismatch",
			`${label}: raw output digest ${actualDigest} != receipt ${String(receipt.outputSha256)}`,
		);
	}
	return { text: bytes.toString("utf8"), invocationId: receipt.invocationId as string };
}

function run(
	ctx: {
		manifestText: string;
		oracleText: string;
		runtimeText: string;
		oracleReceipt: Receipt;
		runtimeReceipt: Receipt;
		commit: string;
		manifestPath: string;
		checkerDigest: string;
	},
	ablation: { receipt: boolean; value: boolean; roster: boolean },
) {
	const manifest = loadManifest(ctx.manifestText);
	const manifestSha256 = sha256(ctx.manifestText);
	const oracleBound = readBoundOutput(
		ctx.oracleReceipt,
		"oracle",
		"oracle",
		ctx.commit,
		manifestSha256,
		ctx.checkerDigest,
		ablation.receipt,
	);
	const runtimeBound = readBoundOutput(
		ctx.runtimeReceipt,
		"runtime",
		"runtime",
		ctx.commit,
		manifestSha256,
		ctx.checkerDigest,
		ablation.receipt,
	);
	if (!ablation.receipt && runtimeBound.invocationId === oracleBound.invocationId) {
		fail(
			"invocation_not_distinct",
			`oracle and runtime share invocation identity ${oracleBound.invocationId}`,
		);
	}
	const oracleRows = oracleBound.text.trimStart().startsWith("{")
		? parseJsonlRows(oracleBound.text, "oracle")
		: parseHarnessRows(oracleBound.text, "oracle");
	const runtimeRows = parseJsonlRows(runtimeBound.text, "runtime");
	const oracle = admitRows(oracleRows, manifest, "oracle", ablation.roster);
	const runtime = admitRows(runtimeRows, manifest, "runtime", ablation.roster);
	return {
		manifestSha256,
		rows: manifest.length,
		...(compareFields(oracle, runtime, manifest, ablation.value)),
	};
}

const NO_ABLATION = { receipt: false, value: false, roster: false } as const;

const [MANIFEST_PATH, ORACLE_RECEIPT_PATH, RUNTIME_RECEIPT_PATH, OUT_PATH, MODE] =
	process.argv.slice(2);

const checkerDigest = sha256(
	readFileSync(resolve(REPO_ROOT, process.argv[1] as string)),
);
const manifestText = readFileSync(MANIFEST_PATH as string, "utf8");
const oracleReceipt = JSON.parse(
	readFileSync(ORACLE_RECEIPT_PATH as string, "utf8"),
) as Receipt;
const runtimeReceipt = JSON.parse(
	readFileSync(RUNTIME_RECEIPT_PATH as string, "utf8"),
) as Receipt;
const commit = (oracleReceipt.subject?.commit ?? "") as string;

const ctx = {
	manifestText,
	oracleText: "",
	runtimeText: "",
	oracleReceipt,
	runtimeReceipt,
	commit,
	manifestPath: MANIFEST_PATH as string,
	checkerDigest,
};

interface ControlResult {
	name: string;
	intendedCause: string;
	observedCause: string;
	rejectedByIntendedCause: boolean;
}

function classify(
	fn: () => unknown,
	intendedCause: string,
	name: string,
): ControlResult {
	try {
		const result = fn() as { failures?: string[] };
		const observed = (result?.failures?.length ?? 0) > 0
			? "value_mismatch"
			: "ACCEPTED";
		return {
			name,
			intendedCause,
			observedCause: observed,
			rejectedByIntendedCause: observed === intendedCause,
		};
	} catch (e) {
		if (e instanceof Refusal) {
			return {
				name,
				intendedCause,
				observedCause: e.cause,
				rejectedByIntendedCause: e.cause === intendedCause,
			};
		}
		throw e;
	}
}

function runWith(over: {
	manifestText?: string;
	oracleReceipt?: Receipt;
	runtimeReceipt?: Receipt;
	commit?: string;
	ablation?: { receipt: boolean; value: boolean; roster: boolean };
}): unknown {
	return run(
		{
			...ctx,
			...over,
		},
		over.ablation ?? NO_ABLATION,
	);
}

// ---- baseline (no ablation, no hidden flag) --------------------------------
const baseline = runWith({}) as {
	admitted: number;
	matched: number;
	perFamily: Record<string, number>;
	failures: string[];
	rows: number;
};

const controls: ControlResult[] = [];

if (MODE === "controls") {
	const controlDir = resolve(
		REPO_ROOT,
		(OUT_PATH as string).replace(/[^/]+$/, ""),
		"control-outputs",
	);
	mkdirSync(controlDir, { recursive: true });
	const runtimeText = readFileSync(
		resolve(REPO_ROOT, runtimeReceipt.outputPath as string),
		"utf8",
	);
	const lines = runtimeText.split("\n").filter((l) => l.trim() !== "");
	const first = lines[0] as string;

	const runtimeControl = (
		name: string,
		intendedCause: string,
		mutate: (l: string[]) => string[],
	): ControlResult => {
		const mutated = `${mutate([...lines]).join("\n")}\n`;
		const file = resolve(controlDir, `${name}.jsonl`);
		writeFileSync(file, mutated);
		const receipt: Receipt = {
			...runtimeReceipt,
			outputPath: file,
			outputSha256: sha256(mutated),
		};
		return classify(
			() => runWith({ runtimeReceipt: receipt }),
			intendedCause,
			name,
		);
	};

	controls.push(
		runtimeControl("missing_row", "missing_key", (l) => l.slice(1)),
		runtimeControl("extra_row", "extra_key", (l) => [
			...l,
			'{"key":"ZZ","fields":{}}',
		]),
		runtimeControl("identical_duplicate_row", "duplicate_key", (l) => [
			...l,
			first,
		]),
		runtimeControl("conflicting_duplicate_row", "duplicate_key", (l) => [
			...l,
			first.replace("allow/host_mode_safe_only_rule", "deny/host_hard_deny"),
		]),
		runtimeControl(
			"duplicate_property_literal",
			"duplicate_json_property",
			(l) => {
				l[0] = first.replace(
					'"v1":',
					'"v1":"deny/host_hard_deny","v1":',
				);
				return l;
			},
		),
		runtimeControl(
			"duplicate_property_decoded_escaped",
			"duplicate_json_property",
			(l) => {
				l[0] = first.replace(
					'"v1":',
					'"v1":"deny/host_hard_deny","\\u00761":',
				);
				return l;
			},
		),
		runtimeControl("absent_vs_explicit_false", "missing_field", (l) => {
			l[0] = first.replace('"v1":"allow/host_mode_safe_only_rule",', "");
			return l;
		}),
		runtimeControl("wrong_field_type_bool", "wrong_field_type", (l) => {
			l[0] = first.replace('"dispatch":"dispatch"', '"dispatch":true');
			return l;
		}),
		runtimeControl("wrong_field_type_number", "wrong_field_type", (l) => {
			l[3] = (l[3] as string).replace('"Rcausal":"1"', '"Rcausal":1');
			return l;
		}),
		runtimeControl("extra_declared_shape_field", "extra_field", (l) => {
			l[0] = first.replace(
				'"dispatch":"dispatch"',
				'"dispatch":"dispatch","provenance":"typed-in"',
			);
			return l;
		}),
		runtimeControl("value_mismatch_v1", "value_mismatch", (l) => {
			l[0] = first.replace(
				"allow/host_mode_safe_only_rule",
				"ask/host_mode_all_argv_projection_indeterminate",
			);
			return l;
		}),
		runtimeControl("value_mismatch_objective_R", "value_mismatch", (l) => {
			l[3] = (l[3] as string).replace('"Rcausal":"1"', '"Rcausal":"0"');
			return l;
		}),
	);

	controls.push(
		classify(
			() => runWith({ runtimeReceipt: { ...runtimeReceipt, exit: 2 } }),
			"child_terminal_failure",
			"receipt_exit_nonzero",
		),
		classify(
			() => runWith({ runtimeReceipt: { ...runtimeReceipt, signal: "SIGTERM" } }),
			"child_terminal_failure",
			"receipt_signal",
		),
		classify(
			() => runWith({ runtimeReceipt: { ...runtimeReceipt, timeout: true } }),
			"child_terminal_failure",
			"receipt_timeout",
		),
		classify(
			() => runWith({ runtimeReceipt: { ...runtimeReceipt, emissionCount: 2 } }),
			"incomplete_or_multiple_emission",
			"receipt_multiple_emission",
		),
		classify(
			() =>
				runWith({
					runtimeReceipt: { ...runtimeReceipt, outputSha256: "0".repeat(64) },
				}),
			"output_digest_mismatch",
			"receipt_output_digest_substituted",
		),
		classify(
			() =>
				runWith({
					runtimeReceipt: { ...runtimeReceipt, manifestSha256: "1".repeat(64) },
				}),
			"manifest_digest_mismatch",
			"receipt_manifest_digest_stale",
		),
		classify(
			() =>
				runWith({
					runtimeReceipt: {
						...runtimeReceipt,
						subject: { commit: "f".repeat(40), tree: "e".repeat(40) },
					},
				}),
			"subject_mismatch",
			"receipt_foreign_subject",
		),
		classify(
			() =>
				runWith({
					runtimeReceipt: {
						...runtimeReceipt,
						invocationId: oracleReceipt.invocationId,
					},
				}),
			"invocation_not_distinct",
			"receipt_shared_invocation",
		),
		classify(
			() => {
				const omitted = { ...runtimeReceipt };
				delete omitted.route;
				return runWith({ runtimeReceipt: omitted });
			},
			"receipt_incomplete",
			"receipt_missing_field",
		),
		classify(
			() =>
				runWith({
					runtimeReceipt: {
						...runtimeReceipt,
						source: [
							{
								path: "tools/formal-verification/verification/ace02c2.argv-authorization.dfy",
								sha256: "2".repeat(64),
							},
						],
					},
				}),
			"source_digest_mismatch",
			"receipt_source_digest_substituted",
		),
	);

	// Declared necessity ablations (control mode only; never in baseline).
	controls.push(
		classify(
			() =>
				runWith({
					runtimeReceipt: {
						...runtimeReceipt,
						subject: { commit: "f".repeat(40), tree: "e".repeat(40) },
					},
					ablation: { receipt: true, value: false, roster: false },
				}),
			"ACCEPTED",
			"ablation_receipt_guard_disabled_foreign_subject_survives",
		),
		classify(
			() =>
				runWith({
					runtimeReceipt: {
						...runtimeReceipt,
						outputPath: resolve(controlDir, "value_mismatch_v1.jsonl"),
						outputSha256: sha256(
							readFileSync(resolve(controlDir, "value_mismatch_v1.jsonl")),
						),
					},
					ablation: { receipt: false, value: true, roster: false },
				}),
			"ACCEPTED",
			"ablation_value_compare_disabled_v1_mismatch_survives",
		),
	);
}

const rejectedByIntendedCause = controls.filter(
	(c) => c.rejectedByIntendedCause,
).length;

const verdict = {
	act: "ACT-CLINEMM-ACE-02-C3-PRODUCTION-PREMISE-AND-EXACT-SUBJECT-CORRESPONDENCE-CLOSURE-01",
	comparator: "tools/formal-verification/verification/ace02c3.correspondence-check.ts",
	comparatorDigest: checkerDigest,
	manifest: MANIFEST_PATH,
	manifestDigest: baseline.manifestSha256,
	subjectCommit: commit,
	mode: MODE ?? "baseline",
	admitted: {
		rows: baseline.rows,
		fields: baseline.admitted,
		perFamily: baseline.perFamily,
	},
	matched: {
		fields: baseline.matched,
		failures: baseline.failures,
	},
	controlsTotal: controls.length,
	controlsRejectedByIntendedCause: rejectedByIntendedCause,
	controls,
};
if (OUT_PATH !== undefined && OUT_PATH !== "") {
	writeFileSync(OUT_PATH as string, `${JSON.stringify(verdict, null, 2)}\n`);
}
console.log(
	JSON.stringify({
		admitted: baseline.admitted,
		matched: baseline.matched,
		controlsTotal: controls.length,
		controlsRejectedByIntendedCause: rejectedByIntendedCause,
	}),
);
process.exit(
	baseline.failures.length === 0 &&
		(rejectedByIntendedCause === controls.length || controls.length === 0)
		? 0
		: 1,
);
