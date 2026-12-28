/**
 * ACT-CLINEMM-AAR-01-C3-MEASURED-WITNESS-ADMISSION-AND-EXECUTABLE-
 * QUALIFICATION-CLOSURE-01
 *
 * STRICT SHARED EXECUTABLE CORRESPONDENCE (one admission/validation/compare
 * path for the genuine run AND for every negative control).
 *
 * Fresh capture on every run:
 *   ORACLE   = `dafny run --target:py tools/formal-verification/verification/
 *               aar01c3.correspondence-harness.dfy` (verification enabled)
 *   OBSERVED = the ACTUAL production-seam rows of
 *               apps/vscode/src/sdk/aar01c2.measured-receiving.witness.test.ts
 *               (`AAR01C3_OBSERVED {json}`, captured by running vitest)
 *
 * No hard-coded machine path: the repository root is discovered from this
 * file's own location, and the committed-blob binding is checked with git.
 */
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const SELF_PATH = fileURLToPath(import.meta.url)
const SELF_DIR = dirname(SELF_PATH)
const ROOT = resolve(SELF_DIR, "../../..")

const HARNESS_REL = "tools/formal-verification/verification/aar01c3.correspondence-harness.dfy"
const MODEL_REL = "tools/formal-verification/verification/aar01c1.exact-parsed-operand-authority.dfy"
const CHECKER_REL = "tools/formal-verification/verification/aar01c3.correspondence-check.ts"
const WITNESS_REL = "apps/vscode/src/sdk/aar01c2.measured-receiving.witness.test.ts"

const BOUND_FILES = [
	WITNESS_REL,
	MODEL_REL,
	HARNESS_REL,
	CHECKER_REL,
	"sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts",
	"sdk/packages/core/src/runtime/command-policy/path-authority-evidence-builder.ts",
	"sdk/packages/core/src/runtime/command-policy/command-risk-internal.ts",
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/aar01c1.exact-parsed-operand-authority.witness.test.ts",
	"apps/vscode/src/sdk/aar01c1.paired-reformulation-panel.test.ts",
	"tools/formal-verification/verification/aar01c1.correspondence-harness.dfy",
	"tools/formal-verification/verification/aar01c1.correspondence-check.ts",
] as const

const ROSTER = ["P01", "P03", "N02", "N02B", "N07"] as const
const ARMS = ["baseline", "repaired"] as const
const DECLARED_SHAPE: Record<string, string> = {
	P01: "ls apps/cli; ls apps/vscode",
	P03: "ls apps/cli",
	N02: "ls apps/cli; ls apps/missing",
	N02B: "ls /etc; ls apps/cli",
	N07: "ls apps/cli; ls apps/vscode > /dev/null",
}
const COMPARED_FIELDS = ["parseState", "decision", "armBound", "supplementObeys", "inputs"] as const
const ORACLE_FIELDS = [
	"key",
	"arm",
	"parseState",
	"decision",
	"armBound",
	"supplementObeys",
	"inputs",
] as const

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/* ------------------------------------------------------------------ */
/* Strict JSON (RFC 8259 §4): a real recursive-descent parser that     */
/* REJECTS duplicate member names AFTER unescaping, at every depth.    */
/* ------------------------------------------------------------------ */

class StrictJsonFailure extends Error {}

function parseStrictJson(text: string): { ok: boolean; value: unknown; errors: string[] } {
	const errors: string[] = []
	let pos = 0
	const n = text.length
	const fail = (code: string): never => {
		errors.push(code)
		throw new StrictJsonFailure(code)
	}
	const skipWs = () => {
		while (
			pos < n &&
			(text[pos] === " " || text[pos] === "\n" || text[pos] === "\r" || text[pos] === "\t")
		)
			pos += 1
	}
	const parseString = (): string => {
		if (text[pos] !== '"') fail(`malformed-string-at:${pos}`)
		let out = ""
		pos += 1
		while (pos < n) {
			const ch = text[pos]!
			if (ch === '"') {
				pos += 1
				return out
			}
			if (ch === "\\") {
				const esc = text[pos + 1]
				pos += 2
				if (esc === "u") {
					const hex = text.slice(pos, pos + 4)
					if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail(`malformed-escape-at:${pos}`)
					out += String.fromCharCode(Number.parseInt(hex, 16))
					pos += 4
				} else if (esc === "n") out += "\n"
				else if (esc === "t") out += "\t"
				else if (esc === "r") out += "\r"
				else if (esc === "b") out += "\b"
				else if (esc === "f") out += "\f"
				else if (esc === '"' || esc === "\\" || esc === "/") out += esc
				else fail(`malformed-escape-at:${pos}`)
				continue
			}
			if (ch < " ") fail(`malformed-string-char-at:${pos}`)
			out += ch
			pos += 1
		}
		return fail("malformed-unterminated-string")
	}
	const parseObject = (path: string): Record<string, unknown> => {
		const out: Record<string, unknown> = {}
		const seen = new Set<string>()
		pos += 1
		skipWs()
		if (text[pos] === "}") {
			pos += 1
			return out
		}
		for (;;) {
			skipWs()
			if (text[pos] !== '"') fail(`malformed-member-at:${pos}`)
			const name = parseString()
			if (seen.has(name)) fail(`duplicate-json-key:${path}.${name}`)
			seen.add(name)
			skipWs()
			if (text[pos] !== ":") fail(`malformed-colon-at:${pos}`)
			pos += 1
			skipWs()
			out[name] = parseValue(`${path}.${name}`)
			skipWs()
			if (text[pos] === ",") {
				pos += 1
				continue
			}
			if (text[pos] === "}") {
				pos += 1
				return out
			}
			fail(`malformed-object-at:${pos}`)
		}
	}
	const parseArray = (path: string): unknown[] => {
		const out: unknown[] = []
		pos += 1
		skipWs()
		if (text[pos] === "]") {
			pos += 1
			return out
		}
		for (;;) {
			skipWs()
			out.push(parseValue(`${path}[${out.length}]`))
			skipWs()
			if (text[pos] === ",") {
				pos += 1
				continue
			}
			if (text[pos] === "]") {
				pos += 1
				return out
			}
			fail(`malformed-array-at:${pos}`)
		}
	}
	const parseValue = (path: string): unknown => {
		skipWs()
		const ch = text[pos]
		if (ch === "{") return parseObject(path)
		if (ch === "[") return parseArray(path)
		if (ch === '"') return parseString()
		if (text.startsWith("true", pos)) {
			pos += 4
			return true
		}
		if (text.startsWith("false", pos)) {
			pos += 5
			return false
		}
		if (text.startsWith("null", pos)) {
			pos += 4
			return null
		}
		const num = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(pos))
		if (num && num[0].length > 0) {
			pos += num[0].length
			return Number(num[0])
		}
		return fail(`malformed-token-at:${pos}`)
	}
	try {
		const value = parseValue("$")
		skipWs()
		if (pos !== n) fail(`malformed-trailing-content-at:${pos}`)
		return { ok: true, value, errors }
	} catch (error) {
		if (error instanceof StrictJsonFailure) return { ok: false, value: undefined, errors }
		return { ok: false, value: undefined, errors: [...errors, "parser-internal-error"] }
	}
}

/* ------------------------------------------------------------------ */
/* Child receipts, emission extraction, oracle row parsing             */
/* ------------------------------------------------------------------ */

interface ChildReceipt {
	readonly present: boolean
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	readonly timedOut: boolean
	readonly stdout: string
	readonly stderr: string
}

function childGate(label: string, child: ChildReceipt): string[] {
	const errors: string[] = []
	if (!child.present) errors.push(`child-${label}-receipt-missing`)
	if (child.error !== null) errors.push(`child-${label}-spawn:${child.error}`)
	if (child.timedOut) errors.push(`child-${label}-timeout`)
	if (child.signal !== null) errors.push(`child-${label}-signal:${child.signal}`)
	if (child.status === null) errors.push(`child-${label}-exit:NULL`)
	else if (child.status !== 0) errors.push(`child-${label}-exit:${child.status}`)
	return errors
}

function runChild(
	executable: string,
	args: string[],
	cwd: string,
	timeoutMs: number,
): ChildReceipt {
	const result = spawnSync(executable, args, {
		cwd,
		encoding: "utf8",
		timeout: timeoutMs,
		maxBuffer: 64 * 1024 * 1024,
	})
	const errorCode =
		result.error === undefined || result.error === null
			? null
			: `${(result.error as NodeJS.ErrnoException).code ?? "ERR"}:${String((result.error as Error).message).slice(0, 120)}`
	return {
		present: true,
		status: result.status,
		signal: result.signal === null || result.signal === undefined ? null : String(result.signal),
		error: errorCode,
		timedOut: errorCode !== null && errorCode.includes("ETIMEDOUT"),
		stdout: result.stdout ?? "",
		stderr: result.stderr ?? "",
	}
}

const OBSERVED_PREFIX = "AAR01C3_OBSERVED "
const ORACLE_ROW_PREFIX = "AAR01C3_ROW|"

interface EmissionExtraction {
	readonly count: number
	readonly text: string
	readonly errors: string[]
}

function extractObservedEmission(stdout: string): EmissionExtraction {
	const lines = stdout.split("\n")
	const emissions: string[] = []
	for (const line of lines) {
		const trimmed = line.trimStart()
		if (!trimmed.startsWith(OBSERVED_PREFIX)) continue
		emissions.push(trimmed.slice(OBSERVED_PREFIX.length))
	}
	if (emissions.length === 0) return { count: 0, text: "", errors: ["missing-observed-emission"] }
	if (emissions.length > 1)
		return {
			count: emissions.length,
			text: "",
			errors: [`duplicate-observed-emission:${emissions.length}`],
		}
	return { count: 1, text: emissions[0]!, errors: [] }
}

interface OracleRow {
	readonly key: string
	readonly arm: string
	readonly fields: Record<string, string>
	readonly fieldOrder: string[]
}

const MODEL_INPUT_FIELDS = [
	"key",
	"arm",
	"invocationId",
	"toolCallId",
	"commandText",
	"parserInvoked",
	"parseStatus",
	"parseState",
	"parseConfidence",
	"literalInventoryComplete",
	"leavesFromRiskProjection",
	"literalInventoryLeaves",
	"evidenceOperands",
	"supplementOperands",
	"supplementBuilderState",
	"snapshot",
	"aggregate",
	"riskReasons",
	"decisionKind",
	"decisionSource",
	"refusalClasses",
	"approved",
] as const

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

function operandList(value: unknown): Array<{ operand: string; resolved: boolean; contained: boolean }> | null {
	if (!Array.isArray(value)) return null
	const out: Array<{ operand: string; resolved: boolean; contained: boolean }> = []
	for (const entry of value) {
		if (!isRecord(entry)) return null
		if (typeof entry.operand !== "string") return null
		if (typeof entry.resolved !== "boolean") return null
		if (typeof entry.contained !== "boolean") return null
		out.push({ operand: entry.operand, resolved: entry.resolved, contained: entry.contained })
	}
	return out
}

function leafList(value: unknown): Array<{ source: string; operands: string[] }> | null {
	if (!Array.isArray(value)) return null
	const out: Array<{ source: string; operands: string[] }> = []
	for (const entry of value) {
		if (!isRecord(entry)) return null
		if (typeof entry.source !== "string") return null
		if (!Array.isArray(entry.operands)) return null
		if (!entry.operands.every((op) => typeof op === "string")) return null
		out.push({ source: entry.source, operands: [...(entry.operands as string[])] })
	}
	return out
}

function deriveBound(
	leaves: ReadonlyArray<{ source: string; operands: string[] }>,
	entries: ReadonlyArray<{ operand: string; resolved: boolean; contained: boolean }>,
): boolean {
	return leaves.every((leaf) =>
		leaf.operands.every((operand) =>
			entries.some((e) => e.operand === operand && e.resolved && e.contained),
		),
	)
}

function deriveSupplementObeys(
	literalInventoryComplete: boolean,
	leaves: ReadonlyArray<{ source: string; operands: string[] }>,
	extra: ReadonlyArray<{ operand: string; resolved: boolean; contained: boolean }>,
): boolean {
	return (
		literalInventoryComplete &&
		extra.every(
			(e) =>
				e.resolved &&
				e.contained &&
				leaves.some((leaf) => leaf.operands.includes(e.operand)),
		)
	)
}

function renderLeaves(leaves: ReadonlyArray<{ source: string; operands: string[] }>): string {
	if (leaves.length === 0) return "[]"
	return leaves.map((leaf) => `${leaf.source}%${leaf.operands.join(",")}`).join("~")
}

function renderEvidence(
	entries: ReadonlyArray<{ operand: string; resolved: boolean; contained: boolean }>,
): string {
	if (entries.length === 0) return "[]"
	return entries
		.map((e) => `${e.operand}%${e.resolved ? "1" : "0"}%${e.contained ? "1" : "0"}`)
		.join("~")
}

function canonicalInputs(args: {
	parseState: string
	mode: string
	grantLive: boolean
	subjectMatches: boolean
	leaves: ReadonlyArray<{ source: string; operands: string[] }>
	evidence: ReadonlyArray<{ operand: string; resolved: boolean; contained: boolean }>
	extra: ReadonlyArray<{ operand: string; resolved: boolean; contained: boolean }>
}): string {
	return [
		args.parseState,
		args.mode,
		args.grantLive ? "1" : "0",
		args.subjectMatches ? "1" : "0",
		renderLeaves(args.leaves),
		renderEvidence(args.evidence),
		renderEvidence(args.extra),
	].join("%")
}

/* ------------------------------------------------------------------ */
/* ONE admission / validation / compare path                           */
/* ------------------------------------------------------------------ */

interface ValidationInputs {
	readonly oracle: ChildReceipt
	readonly observed: ChildReceipt
}

interface ValidationResult {
	readonly errors: string[]
	readonly matched: number
	readonly expectedFields: number
}

interface ObservedStructure {
	readonly model: Map<string, Record<string, unknown>>
	readonly armRecords: Map<string, Record<string, unknown>>
}

function admitObservedStructure(observedObj: Record<string, unknown>, errors: string[]): ObservedStructure {
	const model = new Map<string, Record<string, unknown>>()
	const armRecords = new Map<string, Record<string, unknown>>()
	for (const k of Object.keys(observedObj))
		if (k !== "declaredKeys" && k !== "rows" && k !== "modelInputs")
			errors.push(`extra-observed-field:${k}`)
	for (const k of ["declaredKeys", "rows", "modelInputs"])
		if (!(k in observedObj)) errors.push(`missing-observed-field:${k}`)
	const declaredKeys = observedObj.declaredKeys
	if (
		!Array.isArray(declaredKeys) ||
		declaredKeys.length !== ROSTER.length ||
		declaredKeys.some((k, i) => k !== ROSTER[i])
	)
		errors.push("declared-keys-mismatch")
	const rows = isRecord(observedObj.rows) ? observedObj.rows : null
	if (rows === null) errors.push("observed-shape:rows")
	else {
		for (const k of Object.keys(rows))
			if (!(ROSTER as readonly string[]).includes(k)) errors.push(`extra-observed-row:${k}`)
		for (const k of ROSTER) {
			if (!(k in rows)) {
				errors.push(`missing-observed-row:${k}`)
				continue
			}
			const row = rows[k]
			if (!isRecord(row)) {
				errors.push(`observed-shape:row:${k}`)
				continue
			}
			for (const a of Object.keys(row))
				if (!(ARMS as readonly string[]).includes(a)) errors.push(`extra-observed-arm:${k}:${a}`)
			for (const a of ARMS) {
				if (!(a in row)) {
					errors.push(`missing-observed-arm:${k}:${a}`)
					continue
				}
				const rec = row[a]
				if (isRecord(rec)) armRecords.set(`${k}|${a}`, rec)
				else errors.push(`observed-shape:arm:${k}:${a}`)
			}
		}
	}
	const modelInputs = isRecord(observedObj.modelInputs) ? observedObj.modelInputs : null
	if (modelInputs === null) errors.push("observed-shape:modelInputs")
	else {
		for (const k of Object.keys(modelInputs))
			if (!(ROSTER as readonly string[]).includes(k))
				errors.push(`extra-observed-model-input:${k}`)
		for (const k of ROSTER) {
			const row = modelInputs[k]
			if (!isRecord(row)) {
				errors.push(`missing-observed-model-input:${k}`)
				continue
			}
			for (const a of Object.keys(row))
				if (!(ARMS as readonly string[]).includes(a))
					errors.push(`extra-observed-model-input:${k}:${a}`)
			for (const a of ARMS) {
				const mi = row[a]
				if (!isRecord(mi)) {
					errors.push(`missing-observed-model-input:${k}:${a}`)
					continue
				}
				model.set(`${k}|${a}`, mi)
			}
		}
	}
	return { model, armRecords }
}

function validateAndCompare(inputs: ValidationInputs): ValidationResult {
	const errors: string[] = []
	const expectedFields = ROSTER.length * ARMS.length * COMPARED_FIELDS.length
	let matched = 0

	// 1. child receipt gates (C12): nonzero exit, signal, timeout, spawn
	//    failure and a missing receipt are rejected BEFORE any comparison,
	//    even when plausible matching rows are present.
	errors.push(...childGate("oracle", inputs.oracle))
	errors.push(...childGate("observed", inputs.observed))

	// 2. complete-emission admission (C11)
	const emission = extractObservedEmission(inputs.observed.stdout)
	errors.push(...emission.errors)

	// 3. oracle rows (C01..C06)
	const oracleRowsParsed = parseOracleRows(inputs.oracle.stdout)
	errors.push(...oracleRowsParsed.errors)
	const oracleByKey = new Map<string, OracleRow[]>()
	for (const row of oracleRowsParsed.rows) {
		const id = `${row.key}|${row.arm}`
		const bucket = oracleByKey.get(id)
		if (bucket) {
			bucket.push(row)
			errors.push(`duplicate-oracle-row:${id}`)
		} else oracleByKey.set(id, [row])
	}
	const declaredRowIds = new Set<string>()
	for (const key of ROSTER) for (const arm of ARMS) declaredRowIds.add(`${key}|${arm}`)
	for (const id of oracleByKey.keys())
		if (!declaredRowIds.has(id)) errors.push(`extra-oracle-row:${id}`)
	if (oracleRowsParsed.rows.length !== declaredRowIds.size)
		errors.push(
			`row-cardinality-mismatch:expected=${declaredRowIds.size}:actual=${oracleRowsParsed.rows.length}`,
		)

	// 4. observed emission strict JSON (C04/C11)
	let observedObj: Record<string, unknown> | null = null
	if (emission.count === 1) {
		const parsed = parseStrictJson(emission.text)
		errors.push(...parsed.errors.map((e) => `observed-json:${e}`))
		if (parsed.ok) {
			observedObj = isRecord(parsed.value) ? parsed.value : null
			if (observedObj === null) errors.push("observed-shape:not-object")
		}
	}

	// 5. observed shape (C01/C02/C05/C06)
	let structure: ObservedStructure = { model: new Map(), armRecords: new Map() }
	if (observedObj !== null) structure = admitObservedStructure(observedObj, errors)

	// 6. per-(key, arm) typed admission and comparison (C06..C10)
	const runIds = new Set<string>()
	const invocationIds = new Set<string>()
	const toolCallIds = new Set<string>()
	for (const key of ROSTER) {
		for (const arm of ARMS) {
			const id = `${key}|${arm}`
			const oracleRows = oracleByKey.get(id) ?? []
			if (oracleRows.length === 0) {
				errors.push(`missing-oracle-row:${id}`)
				continue
			}
			const oracleRow = oracleRows[0]!
			for (const f of ORACLE_FIELDS)
				if (!(f in oracleRow.fields)) errors.push(`missing-oracle-field:${id}:${f}`)
			for (const f of Object.keys(oracleRow.fields))
				if (!(ORACLE_FIELDS as readonly string[]).includes(f))
					errors.push(`extra-oracle-field:${id}:${f}`)
			const mi = structure.model.get(id)
			if (!mi) {
				errors.push(`missing-observed-model-input:${id}`)
				continue
			}
			for (const f of MODEL_INPUT_FIELDS)
				if (!(f in mi)) errors.push(`missing-field:${key}:${arm}:${f}`)
			for (const f of Object.keys(mi))
				if (!(MODEL_INPUT_FIELDS as readonly string[]).includes(f))
					errors.push(`extra-field:${key}:${arm}:${f}`)
			matched += compareOne(
				errors,
				key,
				arm,
				id,
				oracleRow,
				mi,
				structure,
				runIds,
				invocationIds,
				toolCallIds,
			)
		}
	}

	return { errors, matched, expectedFields }
}

function compareOne(
	errors: string[],
	key: string,
	arm: string,
	id: string,
	oracleRow: OracleRow,
	mi: Record<string, unknown>,
	structure: ObservedStructure,
	runIds: Set<string>,
	invocationIds: Set<string>,
	toolCallIds: Set<string>,
): number {
	const parseState = mi.parseState
	const decisionKind = mi.decisionKind
	const leaves = leafList(mi.leavesFromRiskProjection)
	const evidence = operandList(mi.evidenceOperands)
	const extra = operandList(mi.supplementOperands)
	const snapshot = isRecord(mi.snapshot) ? mi.snapshot : null
	if (typeof parseState !== "string") {
		errors.push(`type-mismatch:${key}:${arm}:parseState`)
		return 0
	}
	if (typeof decisionKind !== "string") {
		errors.push(`type-mismatch:${key}:${arm}:decision`)
		return 0
	}
	if (leaves === null) {
		errors.push(`type-mismatch:${key}:${arm}:leavesFromRiskProjection`)
		return 0
	}
	if (evidence === null) {
		errors.push(`type-mismatch:${key}:${arm}:evidenceOperands`)
		return 0
	}
	if (extra === null) {
		errors.push(`type-mismatch:${key}:${arm}:supplementOperands`)
		return 0
	}
	if (typeof mi.literalInventoryComplete !== "boolean") {
		errors.push(`type-mismatch:${key}:${arm}:literalInventoryComplete`)
		return 0
	}
	if (
		snapshot === null ||
		typeof snapshot.mode !== "string" ||
		typeof snapshot.cwd !== "string" ||
		typeof snapshot.grantLive !== "boolean" ||
		typeof snapshot.subjectMatches !== "boolean" ||
		!Array.isArray(snapshot.roots)
	) {
		errors.push(`type-mismatch:${key}:${arm}:snapshot`)
		return 0
	}

	// Subject binding (C09)
	const commandText = typeof mi.commandText === "string" ? mi.commandText : ""
	if (commandText !== DECLARED_SHAPE[key] || mi.key !== key || mi.arm !== arm)
		errors.push(`subject-mismatch:${key}:${arm}`)
	// Effective snapshot projection (observed, never assumed)
	const roots = snapshot.roots as unknown[]
	if (
		roots.length !== 1 ||
		typeof roots[0] !== "string" ||
		snapshot.cwd !== roots[0] ||
		snapshot.mode !== "all" ||
		snapshot.grantLive !== true ||
		snapshot.subjectMatches !== true
	)
		errors.push(`snapshot-projection-mismatch:${key}:${arm}`)

	// Unique / foreign identity (C10)
	const armRecord = structure.armRecords.get(id)
	const runId = armRecord?.runId
	if (typeof runId !== "string") errors.push(`missing-field:${key}:${arm}:runId`)
	else if (runIds.has(runId)) errors.push(`duplicate-run-id:${runId}`)
	else runIds.add(runId)
	const invocationId = mi.invocationId
	if (typeof invocationId !== "string") errors.push(`type-mismatch:${key}:${arm}:invocationId`)
	else if (invocationIds.has(invocationId)) errors.push(`duplicate-invocation-id:${invocationId}`)
	else invocationIds.add(invocationId)
	const toolCallId = mi.toolCallId
	if (typeof toolCallId !== "string") errors.push(`type-mismatch:${key}:${arm}:toolCallId`)
	else {
		if (toolCallIds.has(toolCallId)) errors.push(`duplicate-tool-call-id:${toolCallId}`)
		toolCallIds.add(toolCallId)
		const ownIds = Array.isArray(armRecord?.submittedToolCallIds)
			? (armRecord.submittedToolCallIds as unknown[])
			: []
		if (!ownIds.includes(toolCallId)) errors.push(`foreign-tool-call-id:${key}:${arm}`)
		for (const [otherId, otherRecord] of structure.armRecords) {
			if (otherId === id) continue
			const otherIds = Array.isArray(otherRecord.submittedToolCallIds)
				? (otherRecord.submittedToolCallIds as unknown[])
				: []
			if (otherIds.includes(toolCallId)) errors.push(`foreign-tool-call-id:${key}:${arm}`)
		}
	}

	// Derived binding/receiving projection from the OBSERVED inputs
	if (arm === "baseline" && extra.length > 0) errors.push(`baseline-supplement-claimed:${key}:${arm}`)
	const armEntries = arm === "baseline" ? evidence : [...evidence, ...extra]
	const armBound = deriveBound(leaves, armEntries)
	const supplementObeys = deriveSupplementObeys(mi.literalInventoryComplete, leaves, extra)
	const inputsCanon = canonicalInputs({
		parseState,
		mode: snapshot.mode,
		grantLive: snapshot.grantLive,
		subjectMatches: snapshot.subjectMatches,
		leaves,
		evidence,
		extra,
	})

	const oracleDecision = oracleRow.fields.decision
	const oracleBound = oracleRow.fields.armBound
	const oracleObeys = oracleRow.fields.supplementObeys
	if (oracleDecision !== "allow" && oracleDecision !== "ask" && oracleDecision !== "deny")
		errors.push(`oracle-type-mismatch:${id}:decision`)
	if (oracleBound !== "true" && oracleBound !== "false")
		errors.push(`oracle-type-mismatch:${id}:armBound`)
	if (oracleObeys !== "true" && oracleObeys !== "false")
		errors.push(`oracle-type-mismatch:${id}:supplementObeys`)

	let matched = 0
	const pairs: Array<[string, string | undefined, string]> = [
		["parseState", oracleRow.fields.parseState, parseState],
		["decision", oracleDecision, decisionKind],
		["armBound", oracleBound, armBound ? "true" : "false"],
		["supplementObeys", oracleObeys, supplementObeys ? "true" : "false"],
		["inputs", oracleRow.fields.inputs, inputsCanon],
	]
	for (const [field, oracleValue, actualValue] of pairs) {
		if (oracleValue === undefined) continue
		if (oracleValue !== actualValue) {
			errors.push(`value-mismatch:${key}:${arm}:${field}`)
			continue
		}
		matched += 1
	}
	return matched
}

/* ------------------------------------------------------------------ */
/* Fresh capture, committed-blob binding, controls and ablation        */
/* ------------------------------------------------------------------ */

const BUN = process.execPath
const DAFNY = process.env.DAFNY_BIN ?? "dafny"

function obj(value: unknown): Record<string, unknown> {
	return value as Record<string, unknown>
}

function gitBlobBinding(): {
	ok: boolean
	records: Array<Record<string, unknown>>
	errors: string[]
} {
	const errors: string[] = []
	const records: Array<Record<string, unknown>> = []
	for (const rel of BOUND_FILES) {
		const abs = join(ROOT, rel)
		const digest = sha256(readFileSync(abs, "utf8"))
		const objectId = spawnSync("git", ["hash-object", "--", rel], { cwd: ROOT, encoding: "utf8" })
			.stdout.trim()
		const committed = spawnSync("git", ["rev-parse", `HEAD:${rel}`], {
			cwd: ROOT,
			encoding: "utf8",
		}).stdout.trim()
		const committedBlobMatches = objectId.length > 0 && objectId === committed
		if (!committedBlobMatches)
			errors.push(
				`blob-binding:${rel}:worktree-blob=${objectId.slice(0, 12)}:committed=${committed.slice(0, 12) || "ABSENT"}`,
			)
		records.push({ path: rel, worktreeSha256: digest, worktreeBlob: objectId, committedBlob: committed, committedBlobMatches })
	}
	return { ok: errors.length === 0, records, errors }
}

function abort(message: string): never {
	console.error("AAR01C3_CORRESPONDENCE_REPORT " + JSON.stringify({ verdict: "FAIL", errors: [message] }))
	process.exit(2)
}

if (process.argv.includes("--ablation-probe")) {
	const probeIndex = process.argv.indexOf("--ablation-probe")
	const probeFile = process.argv[probeIndex + 1]
	if (probeFile === undefined) abort("ablation-probe needs a receipts file")
	const receipts = JSON.parse(readFileSync(probeFile, "utf8")) as ValidationInputs
	const result = validateAndCompare(receipts)
	console.log(
		"AAR01C3_ABLATION_PROBE " +
			JSON.stringify({
				errorCount: result.errors.length,
				errors: result.errors.slice(0, 12),
				matched: result.matched,
				expectedFields: result.expectedFields,
			}),
	)
	process.exit(0)
}

const CHILD_TIMEOUT_MS = 600_000

interface Control {
	readonly id: string
	readonly family: string
	readonly intended: string
	readonly build: () => ValidationInputs
}

interface MutationKit {
	readonly oracle: ChildReceipt
	readonly observed: ChildReceipt
	readonly withObservedText: (text: string) => ValidationInputs
	readonly mutatedObserved: (mutate: (clone: Record<string, unknown>) => void) => ValidationInputs
	readonly withOracleRows: (transform: (rows: string[]) => string[]) => ValidationInputs
	readonly rowStarting: (rows: string[], prefix: string) => string
}

function buildControls(kit: MutationKit): Control[] {
	const { oracle, observed, withObservedText, mutatedObserved, withOracleRows, rowStarting } = kit
	const emissionText = extractObservedEmission(observed.stdout).text
	return [
		{
			id: "C01_MISSING_ROW",
			family: "C01",
			intended: "missing-observed-row:P01",
			build: () =>
				mutatedObserved((o) => {
					delete obj(o.rows).P01
				}),
		},
		{
			id: "C02_EXTRA_ROW",
			family: "C02",
			intended: "extra-observed-row:ZZ9",
			build: () =>
				mutatedObserved((o) => {
					obj(o.rows).ZZ9 = { baseline: {}, repaired: {} }
				}),
		},
		{
			id: "C03_DUPLICATE_ORACLE_ROW_IDENTICAL",
			family: "C03",
			intended: "duplicate-oracle-row:P01|baseline",
			build: () =>
				withOracleRows((rows) => [...rows, rowStarting(rows, "AAR01C3_ROW|key=P01|arm=baseline")]),
		},
		{
			id: "C03_DUPLICATE_ORACLE_ROW_CONFLICTING",
			family: "C03",
			intended: "duplicate-oracle-row:P01|baseline",
			build: () =>
				withOracleRows((rows) => [
					...rows,
					rowStarting(rows, "AAR01C3_ROW|key=P01|arm=baseline").replace("decision=ask", "decision=allow"),
				]),
		},
		{
			id: "C04_DUPLICATE_JSON_PROPERTY_IDENTICAL",
			family: "C04",
			intended: "duplicate-json-key",
			build: () => {
				const declared = JSON.stringify(ROSTER)
				return withObservedText(
					emissionText.replace(
						`"declaredKeys":${declared}`,
						`"declaredKeys":${declared},"declaredKeys":${declared}`,
					),
				)
			},
		},
		{
			id: "C04_DUPLICATE_JSON_PROPERTY_NESTED_SAME_VALUE",
			family: "C04",
			intended: "duplicate-json-key",
			build: () =>
				withObservedText(
					emissionText.replace(
						'"parseState":"Complete"',
						'"parseState":"Complete","parseState":"Complete"',
					),
				),
		},
		{
			id: "C04_DUPLICATE_JSON_PROPERTY_ESCAPED_NAME",
			family: "C04",
			intended: "duplicate-json-key",
			build: () =>
				withObservedText(
					emissionText.replace(
						'"parseState":"Complete"',
						'"parseState":"Complete","parse\\u0053tate":"Complete"',
					),
				),
		},
		{
			id: "C04_DUPLICATE_ORACLE_FIELD",
			family: "C04",
			intended: "duplicate-oracle-field:P01|baseline",
			build: () =>
				withOracleRows((rows) =>
					rows.map((r) =>
						r.startsWith("AAR01C3_ROW|key=P01|arm=baseline") ? `${r}|decision=ask` : r,
					),
				),
		},
		{
			id: "C05_FOREIGN_ORACLE_FAMILY",
			family: "C05",
			intended: "extra-oracle-row:ZZFAMILY|baseline",
			build: () =>
				withOracleRows((rows) => [
					...rows,
					rowStarting(rows, "AAR01C3_ROW|key=P01|arm=baseline").replace("key=P01", "key=ZZFAMILY"),
				]),
		},
		{
			id: "C05_FOREIGN_ORACLE_ARM",
			family: "C05",
			intended: "extra-oracle-row:P01|foreign",
			build: () =>
				withOracleRows((rows) => [
					...rows,
					rowStarting(rows, "AAR01C3_ROW|key=P01|arm=baseline").replace("arm=baseline", "arm=foreign"),
				]),
		},
		{
			id: "C05_FOREIGN_OBSERVED_FAMILY",
			family: "C05",
			intended: "declared-keys-mismatch",
			build: () =>
				mutatedObserved((o) => {
					o.declaredKeys = ["ZZFAMILY"]
				}),
		},
		{
			id: "C06_MISSING_ORACLE_FIELD",
			family: "C06",
			intended: "missing-oracle-field:P01|baseline:parseState",
			build: () =>
				withOracleRows((rows) =>
					rows.map((r) =>
						r.startsWith("AAR01C3_ROW|key=P01|arm=baseline")
							? r.replace("|parseState=Complete", "")
							: r,
					),
				),
		},
		{
			id: "C06_MISSING_OBSERVED_FIELD",
			family: "C06",
			intended: "missing-field:P01:baseline:decisionKind",
			build: () =>
				mutatedObserved((o) => {
					delete obj(obj(obj(o.modelInputs).P01).baseline).decisionKind
				}),
		},
		{
			id: "C06_EXTRA_OBSERVED_FIELD",
			family: "C06",
			intended: "extra-field:P01:baseline:bogus",
			build: () =>
				mutatedObserved((o) => {
					obj(obj(obj(o.modelInputs).P01).baseline).bogus = 1
				}),
		},
		{
			id: "C06_ABSENT_VS_FALSE",
			family: "C06",
			intended: "missing-field:P03:baseline:supplementOperands",
			build: () =>
				mutatedObserved((o) => {
					delete obj(obj(obj(o.modelInputs).P03).baseline).supplementOperands
				}),
		},
		{
			id: "C07_WRONG_TYPE",
			family: "C07",
			intended: "type-mismatch:P01:baseline:decision",
			build: () =>
				mutatedObserved((o) => {
					obj(obj(obj(o.modelInputs).P01).baseline).decisionKind = true
				}),
		},
		{
			id: "C08_WRONG_ORACLE_DECISION",
			family: "C08",
			intended: "value-mismatch:P01:repaired:decision",
			build: () =>
				withOracleRows((rows) =>
					rows.map((r) =>
						r.startsWith("AAR01C3_ROW|key=P01|arm=repaired")
							? r.replace("decision=allow", "decision=ask")
							: r,
					),
				),
		},
		{
			id: "C08_WRONG_BINDING_PROJECTION",
			family: "C08",
			intended: "value-mismatch:P01:repaired:armBound",
			build: () =>
				mutatedObserved((o) => {
					const extras = obj(obj(obj(o.modelInputs).P01).repaired).supplementOperands as unknown[]
					obj(extras[0]).contained = false
				}),
		},
		{
			id: "C09_WRONG_SUBJECT",
			family: "C09",
			intended: "subject-mismatch:P03:baseline",
			build: () =>
				mutatedObserved((o) => {
					obj(obj(obj(o.modelInputs).P03).baseline).commandText = "ls apps/vscode"
				}),
		},
		{
			id: "C09_WRONG_ORACLE_INPUT_DIGEST",
			family: "C09",
			intended: "value-mismatch:N02:repaired:inputs",
			build: () =>
				withOracleRows((rows) =>
					rows.map((r) => (r.startsWith("AAR01C3_ROW|key=N02|arm=repaired") ? `${r}X` : r)),
				),
		},
		{
			id: "C10_DUPLICATE_RUN_ID",
			family: "C10",
			intended: "duplicate-run-id",
			build: () =>
				mutatedObserved((o) => {
					const p01 = obj(obj(o.rows).P01)
					obj(p01.baseline).runId = obj(p01.repaired).runId
				}),
		},
		{
			id: "C10_FOREIGN_TOOL_CALL_ID",
			family: "C10",
			intended: "foreign-tool-call-id",
			build: () =>
				mutatedObserved((o) => {
					const p01 = obj(o.modelInputs).P01
					obj(p01.baseline).toolCallId = obj(p01.repaired).toolCallId
				}),
		},
		{
			id: "C10_MISSING_OBSERVED_RECEIPT",
			family: "C10",
			intended: "child-observed-receipt-missing",
			build: () => ({ oracle, observed: { ...observed, present: false } }),
		},
		{
			id: "C10_MISSING_ORACLE_RECEIPT",
			family: "C10",
			intended: "child-oracle-receipt-missing",
			build: () => ({ oracle: { ...oracle, present: false }, observed }),
		},
		{
			id: "C11_TRUNCATED_EMISSION",
			family: "C11",
			intended: "malformed",
			build: () => withObservedText(emissionText.slice(0, Math.floor(emissionText.length / 2))),
		},
		{
			id: "C11_DUPLICATE_EMISSION",
			family: "C11",
			intended: "duplicate-observed-emission",
			build: () => ({
				oracle,
				observed: {
					...observed,
					stdout: `${observed.stdout}\n${OBSERVED_PREFIX}${emissionText}`,
				},
			}),
		},
		{
			id: "C11_MISSING_EMISSION",
			family: "C11",
			intended: "missing-observed-emission",
			build: () => ({
				oracle,
				observed: {
					...observed,
					stdout: observed.stdout.replace(OBSERVED_PREFIX + emissionText, ""),
				},
			}),
		},
		{
			id: "C12_NONZERO_OBSERVED_EXIT",
			family: "C12",
			intended: "child-observed-exit:1",
			build: () => ({ oracle, observed: { ...observed, status: 1 } }),
		},
		{
			id: "C12_ORACLE_SIGNAL",
			family: "C12",
			intended: "child-oracle-signal:SIGKILL",
			build: () => ({ oracle: { ...oracle, signal: "SIGKILL" }, observed }),
		},
		{
			id: "C12_ORACLE_SPAWN_FAILURE",
			family: "C12",
			intended: "child-oracle-spawn:ENOENT",
			build: () => ({
				oracle: { ...oracle, error: "ENOENT:spawn dafny ENOENT", status: null },
				observed,
			}),
		},
	]
}

function reportAndExit(
	oracle: ChildReceipt,
	observed: ChildReceipt,
	base: ValidationResult,
	emissionText: string,
	controls: Control[],
	controlResults: Array<Record<string, unknown>>,
): void {
	// ONE-SITE NORMAL-PATH GUARD ABLATION in a TEMP COPY only (the source is
	// never mutated in place): remove the child nonzero-exit guard, show the
	// C12 exit control is no longer rejected, verify the source bytes are
	// unchanged, then rerun the control in-process.
	const sourceBefore = readFileSync(SELF_PATH, "utf8")
	const shaBefore = sha256(sourceBefore)
	const GUARD_SITE = "\telse if (child.status !== 0) errors.push(`child-${label}-exit:${child.status}`)"
	const guardOccurrences = sourceBefore.split(GUARD_SITE).length - 1
	let ablation: Record<string, unknown>
	if (guardOccurrences !== 1) {
		ablation = { ok: false, reason: `guard-site-occurrences:${guardOccurrences}` }
	} else {
		const ablatedSource = sourceBefore.replace(GUARD_SITE, "\telse if (false) errors.push(`ablated`)")
		const stamp = `${process.pid}-${Date.now()}`
		const ablationFile = join(tmpdir(), `aar01c3-ablation-${stamp}.ts`)
		const receiptsFile = join(tmpdir(), `aar01c3-ablation-receipts-${stamp}.json`)
		const exitControl = controls.find((c) => c.id === "C12_NONZERO_OBSERVED_EXIT")
		if (exitControl === undefined) {
			ablation = { ok: false, reason: "exit-control-missing" }
		} else {
			writeFileSync(ablationFile, ablatedSource, "utf8")
			writeFileSync(receiptsFile, JSON.stringify(exitControl.build()), "utf8")
			const probe = runChild(BUN, [ablationFile, "--ablation-probe", receiptsFile], ROOT, 120_000)
			try {
				unlinkSync(ablationFile)
				unlinkSync(receiptsFile)
			} catch {
				/* best effort */
			}
			const probeMatch = /AAR01C3_ABLATION_PROBE (\{.*\})/.exec(probe.stdout)
			const probeValue = probeMatch ? (JSON.parse(probeMatch[1]!) as Record<string, unknown>) : null
			const shaAfter = sha256(readFileSync(SELF_PATH, "utf8"))
			const restored = shaBefore === shaAfter
			const survives = probeValue !== null && probeValue.errorCount === 0
			const rerun = validateAndCompare(exitControl.build())
			const rerunRejected = rerun.errors.some((e) => e.includes(exitControl.intended))
			ablation = {
				guardSite: "childGate nonzero-exit guard",
				probeExit: probe.status,
				probe: probeValue,
				controlSurvivesWithoutGuard: survives,
				sourceByteIdenticalAfter: restored,
				rerunRejectedByIntendedCause: rerunRejected,
				ok: survives && restored && rerunRejected,
			}
		}
	}

	const binding = gitBlobBinding()
	const allControlsRejectedByIntendedCause = controlResults.every(
		(c) => c.rejectedByIntendedCause === true,
	)
	const verdict =
		base.errors.length === 0 &&
		base.matched === base.expectedFields &&
		binding.ok &&
		allControlsRejectedByIntendedCause &&
		ablation.ok === true
			? "PASS"
			: "FAIL"

	const report = {
		schema: "aar01c3.correspondence.v1",
		verdict,
		declaredRoster: ROSTER,
		declaredArms: ARMS,
		comparedFieldsPerRow: COMPARED_FIELDS,
		expectedMatchedFields: base.expectedFields,
		matchedFields: base.matched,
		errorCount: base.errors.length,
		errors: base.errors.slice(0, 40),
		children: {
			oracle: {
				command: `dafny run --target:py ${HARNESS_REL}`,
				exit: oracle.status,
				signal: oracle.signal,
				error: oracle.error,
				stdoutSha256: sha256(oracle.stdout),
				stderr: oracle.stderr.slice(0, 2000),
			},
			observed: {
				command: `bun --cwd apps/vscode vitest run ${WITNESS_REL}`,
				exit: observed.status,
				signal: observed.signal,
				error: observed.error,
				stdoutSha256: sha256(observed.stdout),
				emissionSha256: sha256(emissionText),
				stderr: observed.stderr.slice(0, 2000),
			},
		},
		blobBinding: binding,
		controls: controlResults,
		controlCount: controlResults.length,
		controlFamilyCount: new Set(controlResults.map((c) => c.family)).size,
		allControlsRejectedByIntendedCause,
		ablation,
	}
	console.log("AAR01C3_CORRESPONDENCE " + JSON.stringify(report, null, 1))
	process.exit(verdict === "PASS" ? 0 : 1)
}

function runOracleChild(): ChildReceipt {
	// The harness + unchanged model are compiled in a TEMP directory so the
	// dafny Python build artifacts never land in the audited repository tree.
	const workDir = join(tmpdir(), `aar01c3-oracle-${process.pid}-${Date.now()}`)
	const harnessName = HARNESS_REL.split("/").pop()!
	const modelName = MODEL_REL.split("/").pop()!
	try {
		mkdirSync(workDir, { recursive: true })
		writeFileSync(join(workDir, harnessName), readFileSync(join(ROOT, HARNESS_REL), "utf8"), "utf8")
		writeFileSync(join(workDir, modelName), readFileSync(join(ROOT, MODEL_REL), "utf8"), "utf8")
		return runChild(DAFNY, ["run", "--target:py", harnessName], workDir, CHILD_TIMEOUT_MS)
	} finally {
		try {
			rmSync(workDir, { recursive: true, force: true })
		} catch {
			/* best effort */
		}
	}
}

function main(): void {
	// FRESH capture of both children on every run.
	const oracle = runOracleChild()
	const observed = runChild(
		BUN,
		[
			"--cwd",
			"apps/vscode",
			"node_modules/vitest/vitest.mjs",
			"run",
			"--config",
			"vitest.config.ts",
			"src/sdk/aar01c2.measured-receiving.witness.test.ts",
		],
		ROOT,
		CHILD_TIMEOUT_MS,
	)
	const base = validateAndCompare({ oracle, observed })

	const emissionText = extractObservedEmission(observed.stdout).text
	const emissionValue = parseStrictJson(emissionText).value
	const withObservedText = (text: string): ValidationInputs => ({
		oracle,
		observed: {
			...observed,
			stdout: observed.stdout.replace(OBSERVED_PREFIX + emissionText, OBSERVED_PREFIX + text),
		},
	})
	const mutatedObserved = (mutate: (clone: Record<string, unknown>) => void): ValidationInputs => {
		const clone = JSON.parse(JSON.stringify(emissionValue)) as Record<string, unknown>
		mutate(clone)
		return withObservedText(JSON.stringify(clone))
	}
	const withOracleRows = (transform: (rows: string[]) => string[]): ValidationInputs => {
		const lines = oracle.stdout.split("\n")
		const rows = lines.filter((l) => l.startsWith(ORACLE_ROW_PREFIX))
		const others = lines.filter((l) => !l.startsWith(ORACLE_ROW_PREFIX))
		return { oracle: { ...oracle, stdout: [...others, ...transform(rows)].join("\n") }, observed }
	}
	const rowStarting = (rows: string[], prefix: string): string => {
		const found = rows.find((r) => r.startsWith(prefix))
		if (found === undefined) {
			console.error(`oracle row not found: ${prefix}`)
			process.exit(2)
		}
		return found
	}
	const controls = buildControls({
		oracle,
		observed,
		withObservedText,
		mutatedObserved,
		withOracleRows,
		rowStarting,
	})
	const controlResults = controls.map((control) => {
		const result = validateAndCompare(control.build())
		return {
			id: control.id,
			family: control.family,
			intended: control.intended,
			rejected: result.errors.length > 0,
			rejectedByIntendedCause: result.errors.some((e) => e.includes(control.intended)),
			errors: result.errors.slice(0, 6),
		}
	})
	reportAndExit(oracle, observed, base, emissionText, controls, controlResults)
}

function parseOracleRows(stdout: string): { rows: OracleRow[]; errors: string[] } {
	const rows: OracleRow[] = []
	const errors: string[] = []
	for (const line of stdout.split("\n")) {
		if (!line.startsWith(ORACLE_ROW_PREFIX)) continue
		const body = line.slice(ORACLE_ROW_PREFIX.length)
		const fields: Record<string, string> = {}
		const fieldOrder: string[] = []
		let duplicateField: string | null = null
		for (const part of body.split("|")) {
			const eq = part.indexOf("=")
			if (eq <= 0) {
				errors.push(`malformed-oracle-field:${part.slice(0, 40)}`)
				continue
			}
			const name = part.slice(0, eq)
			const value = part.slice(eq + 1)
			if (name in fields) duplicateField = name
			fields[name] = value
			fieldOrder.push(name)
		}
		const key = fields.key ?? ""
		const arm = fields.arm ?? ""
		if (duplicateField !== null) errors.push(`duplicate-oracle-field:${key}|${arm}:${duplicateField}`)
		rows.push({ key, arm, fields, fieldOrder })
	}
	return { rows, errors }
}

main()
