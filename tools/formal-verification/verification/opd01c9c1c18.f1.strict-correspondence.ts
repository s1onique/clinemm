/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18 -- F1 STRICT SEMANTIC
 * CORRESPONDENCE COMPARATOR (versioned successor of the C17 F5 strict
 * comparator; the strict duplicate-aware JSON tokenizer and the fail-closed
 * model-row parser below are CONSERVED verbatim -- qualification-only).
 *
 * WHY THIS SUCCESSOR EXISTS (the two reproduced C14 parser defects):
 *   (1) A DUPLICATE model field silently overwrote the earlier value
 *       (`fields[key] = value` on a plain object), so a wrong value placed
 *       immediately before the correct value PASSED.
 *   (2) A DUPLICATE observed JSON row id silently collapsed in `JSON.parse`,
 *       so a wrong row placed immediately before the correct row PASSED.
 * Both were reproduced against the committed C14 comparator + C14 raw inputs
 * and now FAIL CLOSED.
 *
 * This comparator therefore:
 *   - parses the model's `ID|k=v|k=v` raw rows rejecting DUPLICATE row ids and
 *     DUPLICATE field names BEFORE insertion, and rejects malformed/extra
 *     fields and out-of-order rows (the model print order IS frozen);
 *   - parses the observed JSON with a REAL recursive-descent tokenizer that
 *     rejects DUPLICATE keys at EVERY level (top-level and inside each row)
 *     BEFORE information is lost -- an ordinary JSON.parse is NOT used;
 *   - validates the declared roster INDEPENDENTLY of the actual output;
 *   - never counts two absent values as a passed comparison;
 *   - classifies non-semantic fields (`stamp`) EXPLICITLY as diagnostic-only;
 *   - binds the raw expected/observed bytes by SHA-256 and records an optional
 *     execution-receipt binding hash (freshness enforced by W3/W4 routes).
 *
 * Usage:
 *   bun .../opd01c9c1c15.strict-correspondence.ts <model-raw> <observed.json> <out-receipt.json> [exec-receipt.json]
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const sha256 = (buf: Buffer | string) =>
	createHash("sha256").update(buf).digest("hex");

/** DECLARED ROSTER (frozen contract; NEVER derived from actual output). */
const REQUIRED_ROWS = [
	"C18_F1_R1A_00_A_SETTLED",
	"C18_F1_R1A_01_REINIT_PENDING",
	"C18_F1_R1B_00_A_SETTLED",
	"C18_F1_R1B_01_REINIT_PENDING",
	"C18_F1_R1B_02_QUEUED_ACTIVATION",
	"C18_F1_R1B_03_B_BOUND",
	"C18_F1_R1B_04_B_SETTLED",
	"C18_F1_R1B_05_STALE_A_START",
	"C18_F1_R1B_06_STALE_A_DONE",
	"C18_F1_R2_00_A_SETTLED",
	"C18_F1_R2_01_B_AT_SEND",
	"C18_F1_R2_02_B_BOUND",
	"C18_F1_R2_03_B_SETTLED",
	"C18_F1_R3_00_A_SETTLED",
	"C18_F1_R3_01_B_AT_SEND",
	"C18_F1_R3_02_B_BOUND",
	"C18_F1_R3_03_B_SETTLED_BEFORE_RELEASE",
	"C18_F1_R3_04_ABANDONED_RETURN",
	"C18_F1_NC1_00_NO_SUBSCRIPTION_PENDING",
	"C18_F1_NC1_01_UNDELIVERED_START",
] as const;

/** The semantic fields compared per row (declared bijection to the harness). */
const COMPARED_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"writer",
	"dispatch",
	"delivery",
	"eff",
	"ctrl",
	"raw",
	"unclass",
	"reg",
	"srcOcc",
	"cause",
] as const;

/**
 * Fields the harness prints that are NOT part of the compared semantic set.
 * `stamp` is the model internal transition counter; the observed `stamp` is the
 * SHARED minter sequence, never equated to the model stamp. Classifying it here
 * is an EXPLICIT declared decision -- not a silent drop.
 */
const DIAGNOSTIC_ONLY_FIELDS = ["stamp"] as const;

/** Model row-id family prefix this comparator is contracted to compare. */
const ROW_PREFIX = "C18_F1_";

/** FAIL-CLOSED DUPLICATE-AWARE JSON PARSER (real tokenizer, no regex-only). */
class JsonSyntaxError extends Error {}
class DuplicateJsonKeyError extends Error {
	constructor(
		readonly key: string,
		readonly path: string,
	) {
		super(`duplicate JSON key '${key}' at ${path}`);
	}
}

class StrictJsonParser {
	private i = 0;
	constructor(private readonly text: string) {}

	parse(): unknown {
		this.skipWs();
		const value = this.parseValue("$");
		this.skipWs();
		if (this.i !== this.text.length) {
			throw new JsonSyntaxError(`trailing content at index ${this.i}`);
		}
		return value;
	}

	private fail(message: string): never {
		throw new JsonSyntaxError(`${message} at index ${this.i}`);
	}

	private skipWs(): void {
		while (this.i < this.text.length) {
			const ch = this.text[this.i];
			if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
				this.i += 1;
			} else {
				break;
			}
		}
	}

	private parseValue(path: string): unknown {
		this.skipWs();
		if (this.i >= this.text.length) this.fail("unexpected end of input");
		const ch = this.text[this.i];
		if (ch === "{") return this.parseObject(path);
		if (ch === "[") return this.parseArray(path);
		if (ch === '"') return this.parseString();
		if (ch === "t" || ch === "f" || ch === "n") return this.parseLiteral();
		if (ch === "-" || (ch >= "0" && ch <= "9")) return this.parseNumber();
		this.fail(`unexpected character '${ch}'`);
	}

	private parseLiteral(): boolean | null {
		if (this.text.startsWith("true", this.i)) {
			this.i += 4;
			return true;
		}
		if (this.text.startsWith("false", this.i)) {
			this.i += 5;
			return false;
		}
		if (this.text.startsWith("null", this.i)) {
			this.i += 4;
			return null;
		}
		this.fail("invalid literal");
	}

	private parseNumber(): number {
		const start = this.i;
		if (this.text[this.i] === "-") this.i += 1;
		while (
			this.i < this.text.length &&
			this.text[this.i]! >= "0" &&
			this.text[this.i]! <= "9"
		) {
			this.i += 1;
		}
		if (this.text[this.i] === ".") {
			this.i += 1;
			while (
				this.i < this.text.length &&
				this.text[this.i]! >= "0" &&
				this.text[this.i]! <= "9"
			) {
				this.i += 1;
			}
		}
		if (this.text[this.i] === "e" || this.text[this.i] === "E") {
			this.i += 1;
			if (this.text[this.i] === "+" || this.text[this.i] === "-") this.i += 1;
			while (
				this.i < this.text.length &&
				this.text[this.i]! >= "0" &&
				this.text[this.i]! <= "9"
			) {
				this.i += 1;
			}
		}
		const raw = this.text.slice(start, this.i);
		const n = Number(raw);
		if (Number.isNaN(n)) this.fail(`invalid number '${raw}'`);
		return n;
	}

	private parseString(): string {
		if (this.text[this.i] !== '"') this.fail("expected string");
		this.i += 1;
		let out = "";
		while (this.i < this.text.length) {
			const ch = this.text[this.i]!;
			if (ch === '"') {
				this.i += 1;
				return out;
			}
			if (ch === "\\") {
				this.i += 1;
				const esc = this.text[this.i];
				if (esc === undefined) this.fail("unterminated escape");
				if (esc === '"') out += '"';
				else if (esc === "\\") out += "\\";
				else if (esc === "/") out += "/";
				else if (esc === "b") out += "\b";
				else if (esc === "f") out += "\f";
				else if (esc === "n") out += "\n";
				else if (esc === "r") out += "\r";
				else if (esc === "t") out += "\t";
				else if (esc === "u") {
					const hex = this.text.slice(this.i + 1, this.i + 5);
					if (!/^[0-9a-fA-F]{4}$/.test(hex))
						this.fail("invalid unicode escape");
					out += String.fromCharCode(parseInt(hex, 16));
					this.i += 4;
				} else {
					this.fail(`invalid escape '\\${esc}'`);
				}
				this.i += 1;
				continue;
			}
			if (ch < " ") this.fail("unescaped control character in string");
			out += ch;
			this.i += 1;
		}
		this.fail("unterminated string");
	}

	private parseObject(path: string): Record<string, unknown> {
		this.i += 1; // consume '{'
		const seen = new Set<string>();
		const entries: Array<[string, unknown]> = [];
		this.skipWs();
		if (this.text[this.i] === "}") {
			this.i += 1;
			return {};
		}
		for (;;) {
			this.skipWs();
			if (this.text[this.i] !== '"') this.fail("expected object key");
			const key = this.parseString();
			if (seen.has(key)) {
				throw new DuplicateJsonKeyError(key, path);
			}
			seen.add(key);
			this.skipWs();
			if (this.text[this.i] !== ":") this.fail("expected ':' after key");
			this.i += 1;
			const value = this.parseValue(`${path}.${key}`);
			entries.push([key, value]);
			this.skipWs();
			const sep = this.text[this.i];
			if (sep === ",") {
				this.i += 1;
				continue;
			}
			if (sep === "}") {
				this.i += 1;
				break;
			}
			this.fail("expected ',' or '}' in object");
		}
		return Object.fromEntries(entries);
	}

	private parseArray(path: string): unknown[] {
		this.i += 1; // consume '['
		const out: unknown[] = [];
		this.skipWs();
		if (this.text[this.i] === "]") {
			this.i += 1;
			return out;
		}
		for (;;) {
			const value = this.parseValue(`${path}[${out.length}]`);
			out.push(value);
			this.skipWs();
			const sep = this.text[this.i];
			if (sep === ",") {
				this.i += 1;
				continue;
			}
			if (sep === "]") {
				this.i += 1;
				break;
			}
			this.fail("expected ',' or ']' in array");
		}
		return out;
	}
}

/**
 * Model raw row parsing (duplicate row ids and duplicate fields rejected BEFORE
 * insertion; malformed/extra fields and order violations recorded).
 */
interface ModelParse {
	rows: Map<string, Record<string, string>>;
	order: string[];
}

function parseModelRows(text: string, problems: string[]): ModelParse {
	const rows = new Map<string, Record<string, string>>();
	const order: string[] = [];
	for (const line of text.split("\n")) {
		const trimmed = line.trim();
		if (!trimmed.startsWith(ROW_PREFIX)) continue;
		const parts = trimmed.split("|");
		const id = parts[0]!;
		if (rows.has(id)) {
			problems.push(`duplicate model row id: ${id}`);
			continue;
		}
		const fields: Record<string, string> = {};
		const fieldNames = new Set<string>();
		for (const part of parts.slice(1)) {
			const eq = part.indexOf("=");
			if (eq <= 0) {
				problems.push(`malformed model field in ${id}: ${part}`);
				continue;
			}
			const key = part.slice(0, eq);
			const value = part.slice(eq + 1);
			if (fieldNames.has(key)) {
				// REJECT duplicate field BEFORE insertion -- never overwrite.
				problems.push(`duplicate model field in ${id}: ${key}`);
				continue;
			}
			fieldNames.add(key);
			fields[key] = value;
		}
		rows.set(id, fields);
		order.push(id);
	}
	return { rows, order };
}

/** Roster self-validation (independent of actual output). */
function validateDeclaredRoster(problems: string[]): void {
	if (REQUIRED_ROWS.length === 0) problems.push("declared roster is empty");
	if (new Set(REQUIRED_ROWS).size !== REQUIRED_ROWS.length) {
		problems.push("declared roster contains duplicate row ids");
	}
	if (new Set(COMPARED_FIELDS).size !== COMPARED_FIELDS.length) {
		problems.push("declared compared-field set contains duplicates");
	}
	for (const f of DIAGNOSTIC_ONLY_FIELDS) {
		if ((COMPARED_FIELDS as readonly string[]).includes(f)) {
			problems.push(
				`field '${f}' is declared both compared and diagnostic-only`,
			);
		}
	}
}

// CLI (adapted for the F1 route: the five real traces each emit their OWN raw
// observed payload, so the comparator accepts ONE OR MORE observed payload
// documents; every document is parsed by the SAME strict duplicate-aware
// tokenizer and duplicate row ids ACROSS documents fail closed).
const cliArgs = process.argv.slice(2);
const modelRawPath = cliArgs[0];
const outPath = cliArgs[1];
const observedPaths: string[] = [];
let execReceiptPath: string | undefined;
for (let i = 2; i < cliArgs.length; i += 1) {
	const arg = cliArgs[i]!;
	if (arg === "--exec") {
		i += 1;
		execReceiptPath = cliArgs[i];
		continue;
	}
	observedPaths.push(arg);
}
if (
	!modelRawPath ||
	!outPath ||
	observedPaths.length === 0 ||
	(execReceiptPath !== undefined && execReceiptPath.length === 0)
) {
	console.error(
		"usage: bun opd01c9c1c18.f1.strict-correspondence.ts <model-raw> <out-receipt.json> <observed.json> [more-observed.json ...] [--exec <exec-receipt.json>]",
	);
	process.exit(2);
}

const problems: string[] = [];
validateDeclaredRoster(problems);

const expectedFields = new Set<string>([
	...COMPARED_FIELDS,
	...DIAGNOSTIC_ONLY_FIELDS,
]);

const modelRaw = readFileSync(modelRawPath, "utf8");
const model = parseModelRows(modelRaw, problems);

const observedRaws: string[] = [];
const observedRows: Record<string, unknown> = {};
const observedRowSource: Record<string, number> = {};
for (let docIndex = 0; docIndex < observedPaths.length; docIndex += 1) {
	const observedRawDoc = readFileSync(observedPaths[docIndex]!, "utf8");
	observedRaws.push(observedRawDoc);
	let observedDoc: unknown;
	try {
		observedDoc = new StrictJsonParser(observedRawDoc).parse();
	} catch (error) {
		if (error instanceof DuplicateJsonKeyError) {
			console.error(
				`OPD01C9C1C18_STRICT_CORRESPONDENCE_REJECTED=${JSON.stringify({
					reason: "duplicate-json-key",
					key: error.key,
					path: error.path,
					message: error.message,
					document: observedPaths[docIndex],
				})}`,
			);
			process.exit(4);
		}
		console.error(
			`OPD01C9C1C18_STRICT_CORRESPONDENCE_REJECTED=${JSON.stringify({
				reason: "malformed-json",
				message: error instanceof Error ? error.message : String(error),
				document: observedPaths[docIndex],
			})}`,
		);
		process.exit(3);
	}
	if (
		observedDoc === null ||
		typeof observedDoc !== "object" ||
		Array.isArray(observedDoc)
	) {
		problems.push(
			`observed payload ${observedPaths[docIndex]} is not a JSON object`,
		);
		continue;
	}
	for (const [rowId, rowValue] of Object.entries(
		observedDoc as Record<string, unknown>,
	)) {
		if (Object.prototype.hasOwnProperty.call(observedRows, rowId)) {
			problems.push(
				`duplicate observed row ${rowId} across payload documents (${observedPaths[observedRowSource[rowId]!]} and ${observedPaths[docIndex]})`,
			);
			continue;
		}
		observedRows[rowId] = rowValue;
		observedRowSource[rowId] = docIndex;
	}
}
const observedRaw = observedRaws.join("\n");

/** Validate a per-row object's shape/type/extra fields; return typed record. */
function coerceRow(
	side: "model" | "observed",
	id: string,
	row: unknown,
): Record<string, string> {
	const record: Record<string, string> = {};
	if (row === null || typeof row !== "object" || Array.isArray(row)) {
		problems.push(`${side} row ${id} is not an object`);
		return record;
	}
	for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
		if (typeof v !== "string") {
			problems.push(
				`${side} row ${id} field ${k} is type-invalid (expected string, got ${typeof v})`,
			);
			continue;
		}
		if (!expectedFields.has(k)) {
			problems.push(
				`${side} row ${id} has extra field not in declared schema: ${k}`,
			);
			continue;
		}
		record[k] = v;
	}
	return record;
}

// Model order must equal the declared roster order (model print order frozen).
const modelOrderIdx = model.order.filter((id) => id.startsWith(ROW_PREFIX));
for (let i = 0; i < REQUIRED_ROWS.length; i += 1) {
	const want = REQUIRED_ROWS[i]!;
	const actual = modelOrderIdx[i];
	if (actual !== undefined && actual !== want) {
		problems.push(
			`model row order mismatch at index ${i}: expected ${want}, got ${actual}`,
		);
	}
}

const mismatches: Array<{
	id: string;
	field: string;
	expected: string | undefined;
	observed: string | undefined;
}> = [];
let compared = 0;
let passed = 0;
const rowResults: Record<string, { compared: number; passed: number }> = {};
let missingModelRows = 0;

for (const id of REQUIRED_ROWS) {
	const rawExpectedRow = model.rows.get(id);
	const rawObservedRow = observedRows[id];
	if (!rawExpectedRow) {
		problems.push(`missing model row: ${id}`);
		missingModelRows += 1;
		continue;
	}
	if (rawObservedRow === undefined) {
		problems.push(`missing observed row: ${id}`);
		continue;
	}
	const expectedRow = coerceRow("model", id, rawExpectedRow);
	const observedRow = coerceRow("observed", id, rawObservedRow);

	// Model row MUST carry exactly the declared fields (no missing/extra).
	for (const f of expectedFields) {
		if (!(f in expectedRow)) {
			problems.push(`model row ${id} lacks declared field ${f}`);
		}
	}

	let rowCompared = 0;
	let rowPassed = 0;
	for (const field of COMPARED_FIELDS) {
		const e = expectedRow[field];
		const o = observedRow[field];
		rowCompared += 1;
		compared += 1;
		if (e === undefined) problems.push(`model row ${id} lacks field ${field}`);
		if (o === undefined)
			problems.push(`observed row ${id} lacks field ${field}`);
		// Two absent values are NOT a passed comparison.
		if (e === undefined || o === undefined) {
			mismatches.push({ id, field, expected: e, observed: o });
			continue;
		}
		if (e === o) {
			rowPassed += 1;
			passed += 1;
		} else {
			mismatches.push({ id, field, expected: e, observed: o });
		}
	}
	rowResults[id] = { compared: rowCompared, passed: rowPassed };
}

// Exact roster: an extra row on either side fails closed.
const extraModelRows = [...model.rows.keys()].filter(
	(id) => !(REQUIRED_ROWS as readonly string[]).includes(id),
);
if (extraModelRows.length > 0) {
	problems.push(
		`extra model rows not in declared roster: ${extraModelRows.join(", ")}`,
	);
}
const extraObservedRows = Object.keys(observedRows).filter(
	(id) => !(REQUIRED_ROWS as readonly string[]).includes(id),
);
if (extraObservedRows.length > 0) {
	problems.push(
		`extra observed rows not in declared roster: ${extraObservedRows.join(", ")}`,
	);
}

const expectedComparisonCount = REQUIRED_ROWS.length * COMPARED_FIELDS.length;

let execReceiptSha256: string | null = null;
const actualModelSha = sha256(modelRaw);
const actualObservedSha = sha256(observedRaw);
if (execReceiptPath) {
	try {
		const receiptRaw = readFileSync(execReceiptPath, "utf8");
		execReceiptSha256 = sha256(receiptRaw);
		// Optional source/oracle identity anchor: a receipt that declares the
		// expected raw identities MUST match the actual bytes, so a stale/wrong
		// source or oracle identity is rejected by the comparator itself.
		let parsedReceipt: unknown;
		try {
			parsedReceipt = new StrictJsonParser(receiptRaw).parse();
		} catch (error) {
			problems.push(
				`execution receipt is not valid strict JSON: ${error instanceof Error ? error.message : String(error)}`,
			);
			parsedReceipt = undefined;
		}
		if (
			parsedReceipt !== undefined &&
			parsedReceipt !== null &&
			typeof parsedReceipt === "object"
		) {
			const declared = (parsedReceipt as { identity?: unknown }).identity;
			if (declared !== null && typeof declared === "object") {
				const d = declared as {
					modelRawSha256?: unknown;
					observedRawSha256?: unknown;
				};
				if (
					typeof d.modelRawSha256 === "string" &&
					d.modelRawSha256 !== actualModelSha
				) {
					problems.push(
						`stale/wrong source identity: declared modelRawSha256 ${d.modelRawSha256} != actual ${actualModelSha}`,
					);
				}
				if (
					typeof d.observedRawSha256 === "string" &&
					d.observedRawSha256 !== actualObservedSha
				) {
					problems.push(
						`stale/wrong observed identity: declared observedRawSha256 ${d.observedRawSha256} != actual ${actualObservedSha}`,
					);
				}
			}
		}
	} catch {
		problems.push(`execution receipt could not be read: ${execReceiptPath}`);
	}
}

const green =
	problems.length === 0 &&
	mismatches.length === 0 &&
	compared === expectedComparisonCount &&
	passed === expectedComparisonCount;

const receipt = {
	actId: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-18",
	comparator: "opd01c9c1c18.f1.strict-correspondence.ts",
	required: REQUIRED_ROWS.length,
	executed: REQUIRED_ROWS.length - missingModelRows,
	compared,
	passed,
	expectedCompared: expectedComparisonCount,
	green,
	problems,
	mismatches,
	rowResults,
	comparedFields: [...COMPARED_FIELDS],
	diagnosticOnlyFields: [...DIAGNOSTIC_ONLY_FIELDS],
	identity: {
		modelRawSha256: sha256(modelRaw),
		observedRawSha256: sha256(observedRaw),
		observedDocuments: observedPaths.map((path, index) => ({
			path,
			sha256: sha256(observedRaws[index]!),
		})),
		execReceiptSha256,
	},
};
writeFileSync(outPath, `${JSON.stringify(receipt, null, 2)}\n`);
console.log(
	`OPD01C9C1C18_STRICT_CORRESPONDENCE=${JSON.stringify({
		required: receipt.required,
		executed: receipt.executed,
		compared: receipt.compared,
		passed: receipt.passed,
		expectedCompared: receipt.expectedCompared,
		green: receipt.green,
		problems: receipt.problems,
		mismatches: receipt.mismatches.slice(0, 10),
	})}`,
);
process.exit(green ? 0 : 1);
