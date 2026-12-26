/**
 * ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01 — W4 STRICT
 * EXECUTABLE CORRESPONDENCE COMPARATOR.
 *
 * Compares model-derived oracle rows (emitted by executing the verified Dafny
 * harness `iha01b06.harness.dfy`, which computes every value from the verified
 * model functions) against observed rows produced by the real production seam
 * (apps/cli/src/acp/iha01b06.correspondence.observe.test.ts).
 *
 * Fail-closed rules:
 *  - the declared 9-row roster is frozen and validated INDEPENDENTLY of output;
 *  - duplicate model row ids / duplicate field names are REJECTED before
 *    insertion (a wrong value before the correct one must not pass);
 *  - duplicate observed JSON keys are rejected at every level (real tokenizer,
 *    not plain JSON.parse);
 *  - a missing field or row is a failure, never skipped;
 *  - `acpLeak` is compared too: it must be false.
 *
 * Usage:
 *   bun iha01b06.strict-correspondence.ts <model-rows.raw> <observed.json> <out-receipt.json>
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const sha256 = (buf: Buffer | string) =>
	createHash("sha256").update(buf).digest("hex");

const REQUIRED_ROWS = [
	"IHA01_B06_C00_REF_CONFIGURED",
	"IHA01_B06_C01_ACP_ONLY_STDIO",
	"IHA01_B06_C02_ACP_ONLY_HTTP",
	"IHA01_B06_C03_ACP_ONLY_SSE",
	"IHA01_B06_C04_ACP_SAME_NAME_AS_CONFIGURED",
	"IHA01_B06_C05_ACP_DUPLICATE_NAME",
	"IHA01_B06_C06_ACP_MIXED_WITH_CONFIGURED",
	"IHA01_B06_C07_TWO_SESSIONS_ISOLATION",
	"IHA01_B06_C08_TEARDOWN_CONSERVES",
] as const;

const COMPARED_FIELDS = [
	"eff_s",
	"eff_x",
	"eff_y",
	"inv_s",
	"inv_x",
	"inv_y",
	"own_s",
	"own_x",
	"own_y",
	"effCount",
] as const;

type ModelRow = Record<string, string>;

function parseModelRows(raw: string): Map<string, ModelRow> {
	const rows = new Map<string, ModelRow>();
	const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
	for (const line of lines) {
		const parts = line.split("|");
		const id = parts[0];
		if (!id) throw new Error(`malformed model row (no id): ${line}`);
		if (rows.has(id)) throw new Error(`duplicate model row id: ${id}`);
		const row: ModelRow = {};
		for (const kv of parts.slice(1)) {
			const idx = kv.indexOf("=");
			if (idx < 0) throw new Error(`malformed model field: ${kv}`);
			const k = kv.slice(0, idx);
			const v = kv.slice(idx + 1);
			if (k in row) throw new Error(`duplicate model field ${k} in ${id}`);
			row[k] = v;
		}
		rows.set(id, row);
	}
	return rows;
}

// Minimal recursive-descent JSON tokenizer that rejects duplicate keys at every
// level, so a wrong duplicate cannot be silently overwritten by JSON.parse.
function parseObservedStrict(raw: string): unknown {
	let i = 0;
	const n = raw.length;
	function ws() {
		while (i < n && /\s/.test(raw[i]!)) i++;
	}
	function parseObject(): Record<string, unknown> {
		const obj: Record<string, unknown> = {};
		i++;
		ws();
		if (raw[i] === "}") {
			i++;
			return obj;
		}
		while (true) {
			ws();
			const key = parseString();
			if (key in obj) throw new Error(`duplicate observed key: ${key}`);
			ws();
			if (raw[i] !== ":") throw new Error("expected :");
			i++;
			obj[key] = parseValue();
			ws();
			if (raw[i] === ",") {
				i++;
				continue;
			}
			if (raw[i] === "}") {
				i++;
				return obj;
			}
			throw new Error("expected , or }");
		}
	}
	function parseArray(): unknown[] {
		const arr: unknown[] = [];
		i++;
		ws();
		if (raw[i] === "]") {
			i++;
			return arr;
		}
		while (true) {
			arr.push(parseValue());
			ws();
			if (raw[i] === ",") {
				i++;
				continue;
			}
			if (raw[i] === "]") {
				i++;
				return arr;
			}
			throw new Error("expected , or ]");
		}
	}
	function parseString(): string {
		let out = "";
		i++;
		while (i < n) {
			const ch = raw[i]!;
			if (ch === '"') {
				i++;
				return out;
			}
			if (ch === "\\") {
				i++;
				out += raw[i];
				i++;
				continue;
			}
			out += ch;
			i++;
		}
		throw new Error("unterminated string");
	}
	function parsePrimitive(): unknown {
		const start = i;
		while (i < n && !/[,\]}\s]/.test(raw[i]!)) i++;
		const tok = raw.slice(start, i);
		if (tok === "true") return true;
		if (tok === "false") return false;
		if (tok === "null") return null;
		if (/^-?\d+(\.\d+)?$/.test(tok)) return Number(tok);
		throw new Error(`bad primitive: ${tok}`);
	}
	function parseValue(): unknown {
		ws();
		const ch = raw[i];
		if (ch === "{") return parseObject();
		if (ch === "[") return parseArray();
		if (ch === '"') return parseString();
		return parsePrimitive();
	}
	const v = parseValue();
	ws();
	if (i !== n) throw new Error("trailing content");
	return v;
}

function norm(v: unknown): string {
	if (typeof v === "boolean") return v ? "true" : "false";
	if (typeof v === "number") return String(v);
	return String(v);
}

function main() {
	const [modelPath, observedPath, outPath] = process.argv.slice(2);
	if (!modelPath || !observedPath || !outPath) {
		throw new Error(
			"usage: iha01b06.strict-correspondence.ts <model-rows.raw> <observed.json> <out-receipt.json>",
		);
	}
	const modelRaw = readFileSync(modelPath, "utf8");
	const observedRaw = readFileSync(observedPath, "utf8");

	const modelRows = parseModelRows(modelRaw);
	const observed = parseObservedStrict(observedRaw);
	if (!Array.isArray(observed)) throw new Error("observed is not an array");
	const observedById = new Map<string, Record<string, unknown>>();
	for (const r of observed) {
		const rec = r as Record<string, unknown>;
		const id = String(rec.id);
		if (observedById.has(id)) throw new Error(`duplicate observed id: ${id}`);
		observedById.set(id, rec);
	}

	const problems: string[] = [];
	const mismatches: string[] = [];
	let compared = 0;
	let passed = 0;

	for (const id of REQUIRED_ROWS) {
		if (!modelRows.has(id)) problems.push(`missing model row: ${id}`);
		if (!observedById.has(id)) problems.push(`missing observed row: ${id}`);
	}
	for (const id of modelRows.keys()) {
		if (!(REQUIRED_ROWS as readonly string[]).includes(id)) {
			problems.push(`unexpected model row: ${id}`);
		}
	}

	for (const id of REQUIRED_ROWS) {
		const m = modelRows.get(id);
		const o = observedById.get(id);
		if (!m || !o) continue;
		for (const f of COMPARED_FIELDS) {
			if (!(f in m)) {
				problems.push(`${id}: model missing field ${f}`);
				continue;
			}
			if (!(f in o)) {
				problems.push(`${id}: observed missing field ${f}`);
				continue;
			}
			compared++;
			if (norm(m[f]) === norm(o[f])) {
				passed++;
			} else {
				mismatches.push(
					`${id}.${f}: model=${norm(m[f])} observed=${norm(o[f])}`,
				);
			}
		}
		if (o.acpLeak !== false) {
			mismatches.push(
				`${id}.acpLeak: observed=${norm(o.acpLeak)} expected=false`,
			);
		}
	}

	const green = problems.length === 0 && mismatches.length === 0;
	const receipt = {
		act: "ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01",
		requiredRows: REQUIRED_ROWS.length,
		comparedFields: COMPARED_FIELDS,
		compared,
		passed,
		failed: compared - passed,
		problemCount: problems.length,
		mismatchCount: mismatches.length,
		green,
		problems,
		mismatches,
		sha256: {
			modelRows: sha256(modelRaw),
			observed: sha256(observedRaw),
		},
	};
	writeFileSync(outPath, JSON.stringify(receipt, null, 2), "utf8");
	console.log(
		JSON.stringify({
			green,
			compared,
			passed,
			problems: problems.length,
			mismatches: mismatches.length,
		}),
	);
	if (!green) {
		process.exit(1);
	}
}

main();
