// ACT-CLINEMM-AA-05-34-C6 -- CORRECTED STRICT FULL-PATH COMPARATOR (W2/W4).
//
// Repairs the four C5 correspondence false accepts (Q1a-d) using ONE real
// entrypoint:
//   Q1a duplicate runtime rows (identical or conflicting, even when a later row
//       masks an earlier one) are rejected;
//   Q1b foreign NONEMPTY runId / invocationId are rejected against an immutable
//       independent expected manifest;
//   Q1c substituted subject digests (valid-shape wrong / extra / missing) are
//       rejected against the independent manifest AND actual subject file bytes;
//   Q1d duplicate JSON object properties at ANY depth (RFC 8259 section 4
//       interoperability guidance) are rejected BEFORE admission.
//
// Independent expected-evidence binding: the run manifest and the execution
// receipt are supplied as INDEPENDENT arguments (never reconstructed from the
// candidate envelope). Envelope validity and exact fields are compared only
// after strict parse and independent binding.
//
// Paths (env vars; defaults point at the frozen C5 evidence for the Q1 repro):
//   AA0534C6_ENVELOPE   candidate runtime envelope path
//   AA0534C6_ORACLE     compiled oracle rows path
//   AA0534C6_MANIFEST   independent expected manifest (JSON) path
//   AA0534C6_RECEIPT    independent execution receipt (JSON) path
//   AA0534C6_REPO_ROOT  repository root for subject-file SHA-256 binding
//   AA0534C6_CONTROLS   "0" disables the in-process control battery (default on)
import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { isAbsolute, resolve } from "node:path"

type Typed = string | number | boolean
type Set = Record<string, Record<string, Typed>>
type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

const C5_EVIDENCE =
	".factory/evidence/ACT-CLINEMM-AA-05-34-C5-CAPTURE-FIRST-CORRESPONDENCE-AND-FINAL-QUALIFICATION-01"
const ENVELOPE =
	process.env.AA0534C6_ENVELOPE ??
	`${C5_EVIDENCE}/w1-runtime/envelopes/DNE_RUNTIME/envelope-aa0534c5-w1-dne-run-2026-12-28t02.json`
const ORACLE = process.env.AA0534C6_ORACLE ?? `${C5_EVIDENCE}/w3-correspondence/c5-oracle-rows.txt`
const MANIFEST = process.env.AA0534C6_MANIFEST ?? ""
const RECEIPT = process.env.AA0534C6_RECEIPT ?? ""
const REPO_ROOT = resolve(process.env.AA0534C6_REPO_ROOT ?? process.cwd())
const RUN_CONTROLS = process.env.AA0534C6_CONTROLS !== "0"

function sha256Hex(bytes: Buffer | string): string {
	return createHash("sha256").update(bytes).digest("hex")
}

// ---- STRICT JSON PARSER (duplicate-property detection at every depth) -------
// Builds the value tree while tracking member-name uniqueness per object scope.
// Member names are DECODED (escapes recognised) before the duplicate test, so
// "rowCount" and "row\u0043ount" collide. JSON.parse alone silently accepts the
// last member; this parser records a hard error instead.
class StrictJsonParser {
	private i = 0
	readonly errors: string[] = []
	constructor(private readonly text: string) {}
	private ws(): void {
		while (this.i < this.text.length) {
			const c = this.text[this.i]
			if (c === " " || c === "\t" || c === "\n" || c === "\r") this.i++
			else break
		}
	}
	parse(): Json | undefined {
		this.ws()
		const v = this.value()
		this.ws()
		if (this.i !== this.text.length) this.errors.push(`trailing_bytes:${this.i}`)
		return v
	}
	private value(): Json | undefined {
		this.ws()
		const c = this.text[this.i]
		if (c === undefined) {
			this.errors.push("unexpected_eof")
			return undefined
		}
		if (c === "{") return this.object()
		if (c === "[") return this.array()
		if (c === '"') return this.string()
		if (c === "-" || (c >= "0" && c <= "9")) return this.number()
		if (this.text.startsWith("true", this.i)) {
			this.i += 4
			return true
		}
		if (this.text.startsWith("false", this.i)) {
			this.i += 5
			return false
		}
		if (this.text.startsWith("null", this.i)) {
			this.i += 4
			return null
		}
		this.errors.push(`unexpected_token:${this.i}`)
		return undefined
	}
	private object(): Json {
		this.i++ // {
		const obj: { [k: string]: Json } = {}
		const seen = new Set<string>()
		this.ws()
		if (this.text[this.i] === "}") {
			this.i++
			return obj
		}
		for (;;) {
			this.ws()
			if (this.text[this.i] !== '"') {
				this.errors.push(`object_key_expected:${this.i}`)
				return obj
			}
			const key = this.string()
			if (seen.has(key)) this.errors.push(`duplicate_json_property:${key}`)
			seen.add(key)
			this.ws()
			if (this.text[this.i] !== ":") {
				this.errors.push(`object_colon_expected:${this.i}`)
				return obj
			}
			this.i++
			const val = this.value()
			obj[key] = val === undefined ? null : val
			this.ws()
			const c = this.text[this.i]
			if (c === ",") {
				this.i++
				continue
			}
			if (c === "}") {
				this.i++
				return obj
			}
			this.errors.push(`object_separator_expected:${this.i}`)
			return obj
		}
	}
	private array(): Json {
		this.i++ // [
		const arr: Json[] = []
		this.ws()
		if (this.text[this.i] === "]") {
			this.i++
			return arr
		}
		for (;;) {
			const v = this.value()
			arr.push(v === undefined ? null : v)
			this.ws()
			const c = this.text[this.i]
			if (c === ",") {
				this.i++
				continue
			}
			if (c === "]") {
				this.i++
				return arr
			}
			this.errors.push(`array_separator_expected:${this.i}`)
			return arr
		}
	}
	private string(): string {
		this.i++
		let out = ""
		const escapes: Record<string, string> = { '"': '"', "\\": "\\", "/": "/", b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" }
		for (;;) {
			const c = this.text[this.i]
			if (c === undefined) {
				this.errors.push("unterminated_string")
				return out
			}
			if (c === '"') {
				this.i++
				return out
			}
			if (c === "\\") {
				this.i++
				const e = this.text[this.i]
				if (e === "u") {
					const hex = this.text.slice(this.i + 1, this.i + 5)
					if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
						this.errors.push("bad_unicode_escape")
						return out
					}
					out += String.fromCharCode(parseInt(hex, 16))
					this.i += 5
					continue
				}
				if (e !== undefined && escapes[e] !== undefined) {
					out += escapes[e]
					this.i++
					continue
				}
				this.errors.push("bad_escape")
				return out
			}
			out += c
			this.i++
		}
	}
	private number(): Json {
		const start = this.i
		if (this.text[this.i] === "-") this.i++
		while (this.i < this.text.length) {
			const c = this.text[this.i]
			if ((c >= "0" && c <= "9") || c === "." || c === "e" || c === "E" || c === "+" || c === "-") this.i++
			else break
		}
		const raw = this.text.slice(start, this.i)
		const n = Number(raw)
		if (!Number.isFinite(n)) {
			this.errors.push(`bad_number:${raw}`)
			return 0
		}
		return n
	}
}

function strictParseJson(text: string): { value: Json | undefined; errors: string[] } {
	const parser = new StrictJsonParser(text)
	const value = parser.parse()
	return { value, errors: parser.errors }
}

// ---- DECLARED DOMAIN + COMPILED ORACLE STRICT PARSER -----------------------
const DECLARED_KEYS = [
	"D01", "D02", "D03", "D04", "D05", "D06", "D07",
	"N01", "N02", "N03", "N04", "N05a", "N05b", "N05c", "N05d", "N05e",
	"N06", "N07a", "N07b", "N08", "N09a", "N09b", "N10a", "N10b",
	"N11a", "N11b", "N11c", "N12", "N13", "N14", "N15", "N16",
	"E01", "E01_BASELINE", "E02", "E03", "E03b", "E04a", "E04b", "E05a", "E05b",
	"E05c", "E06a", "E06b", "E07", "E08", "E09",
]

const BOOL_FIELDS = new Set([
	"catalogued", "shell", "launch_allowed", "old_five_inherited",
	"roster_includes_dafny", "roster_equals_catalog", "roster_equals_old_five",
	"old_five_grant_start_allowed", "old_five_roster_start_allowed",
	"model_request_start_allowed", "readiness_derived_start_allowed",
	"nonfixed_argv_allowed", "shell_allowed", "arbitrary_path_allowed",
	"status_read_trigger_launches", "activation_trigger_launches",
	"status_read_start_allowed", "activation_start_allowed",
	"authorised_starts_le_one", "refused_starts_le_one",
	"absent", "unavailable", "invalid", "empty_binding",
])

const INT_FIELDS = new Set([
	"catalog_size", "roster_size", "attempts", "starts",
	"authority_from_known_available", "authority_from_unknown", "diagnostic_grants",
	"refused_attempts", "refused_starts", "probe_starts", "bounded_reads",
])

function familyOf(key: string): string {
	if (key.startsWith("E")) return "E"
	if (key.startsWith("N")) return "N"
	return "D"
}

type ParseResult = { set: Set; errors: string[] }

function parseOracle(text: string): ParseResult {
	const set: Set = {}
	const errors: string[] = []
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (!line) continue
		const parts = line.split("|")
		if (parts[0] !== "AA0534C5_W3") {
			errors.push(`malformed:bad_prefix:${line}`)
			continue
		}
		const key = parts[1]
		if (key in set) {
			errors.push(`duplicate_key:${key}`)
			continue
		}
		const fields: Record<string, Typed> = {}
		for (const seg of parts.slice(2)) {
			const eq = seg.indexOf("=")
			if (eq < 0) {
				errors.push(`malformed:${key}:${seg}`)
				continue
			}
			const name = seg.slice(0, eq)
			const rawVal = seg.slice(eq + 1)
			if (name in fields) {
				errors.push(`duplicate_field:${key}:${name}`)
				continue
			}
			if (BOOL_FIELDS.has(name)) {
				if (rawVal === "true") fields[name] = true
				else if (rawVal === "false") fields[name] = false
				else errors.push(`bad_bool:${key}:${name}:${rawVal}`)
			} else if (INT_FIELDS.has(name)) {
				if (/^\d+$/.test(rawVal)) fields[name] = parseInt(rawVal, 10)
				else errors.push(`bad_int:${key}:${name}:${rawVal}`)
			} else {
				fields[name] = rawVal
			}
		}
		set[key] = fields
	}
	return { set, errors }
}

// ---- INDEPENDENT EXPECTED EVIDENCE (manifest + receipt) ---------------------
// Supplied as independent arguments and NEVER reconstructed from the candidate
// envelope.
interface ManifestShape {
	runId: string
	invocationId: string
	panel: string
	rowCount: number
	keys: string[]
	subject: Record<string, string>
	envelopeDigest: string
}
interface ReceiptShape {
	runId: string
	invocationId: string
	panel: string
	success: boolean
	envelopeDigest: string
	subject: Record<string, string>
}

const HEX64 = /^[0-9a-f]{64}$/
const sameKeySet = (a: string[], b: string[]): boolean =>
	a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000")

type AdmitResult = { set: Set | null; errors: string[]; rowKeys: string[] }

// Admits a candidate runtime envelope ONLY after strict parse and independent
// binding. On any error returns set=null (no set conversion of rejected data).
function admitEnvelope(
	envText: string,
	manifest: ManifestShape,
	receipt: ReceiptShape,
	oracleSet: Set,
): AdmitResult {
	const errors: string[] = []
	const parsed = strictParseJson(envText)
	// Q1d: duplicate JSON property at any depth is a hard pre-admission error.
	for (const e of parsed.errors) errors.push(e)
	if (parsed.errors.length > 0 || parsed.value === null || typeof parsed.value !== "object" || Array.isArray(parsed.value)) {
		if (parsed.errors.length === 0) errors.push("envelope_not_object")
		return { set: null, errors, rowKeys: [] }
	}
	const env = parsed.value as Record<string, Json>
	// Q1b identity binding against the immutable independent manifest.
	if (typeof env.runId !== "string" || env.runId.length === 0) errors.push("absent_run_id")
	else if (env.runId !== manifest.runId) errors.push(`foreign_run_id:${env.runId}`)
	if (typeof env.invocationId !== "string" || env.invocationId.length === 0) errors.push("absent_invocation_id")
	else if (env.invocationId !== manifest.invocationId) errors.push(`foreign_invocation_id:${env.invocationId}`)
	if (env.panel !== manifest.panel) errors.push(`panel_mismatch:${String(env.panel)}`)
	// rowCount / actual array length exact.
	const rows = env.rows
	if (!Array.isArray(rows)) {
		errors.push("rows_not_array")
		return { set: null, errors, rowKeys: [] }
	}
	const declaredRowCount = env.rowCount
	if (typeof declaredRowCount !== "number" || declaredRowCount !== manifest.rowCount) {
		errors.push(`declared_row_count_mismatch:${String(declaredRowCount)}:expected=${manifest.rowCount}`)
	}
	if (rows.length !== manifest.rowCount) {
		errors.push(`row_count_mismatch:actual=${rows.length}:expected=${manifest.rowCount}`)
	}
	const set: Set = {}
	const rowKeys: string[] = []
	const seen = new Set<string>()
	for (const rawRow of rows) {
		if (rawRow === null || typeof rawRow !== "object" || Array.isArray(rawRow)) {
			errors.push("row_not_object")
			continue
		}
		const row = rawRow as Record<string, Json>
		const key = row.key
		if (typeof key !== "string" || key.length === 0) {
			errors.push("row_key_absent")
			continue
		}
		// Q1a: duplicate runtime row (identical OR conflicting) rejected here.
		if (seen.has(key)) {
			errors.push(`duplicate_row_key:${key}`)
			continue
		}
		seen.add(key)
		if (row.family !== familyOf(key)) errors.push(`family_mismatch:${key}:${String(row.family)}`)
		rowKeys.push(key)
		const fields = row.fields
		if (fields === null || typeof fields !== "object" || Array.isArray(fields)) {
			errors.push(`row_fields_not_object:${key}`)
			continue
		}
		const f = fields as Record<string, Json>
		const oracleFields = oracleSet[key]
		if (!oracleFields) {
			errors.push(`undeclared_row_key:${key}`)
			continue
		}
		// exact per-key field schema (names + required types) before set conversion
		const rNames = Object.keys(f)
		const oNames = Object.keys(oracleFields)
		for (const n of oNames) if (!rNames.includes(n)) errors.push(`field_missing:${key}:${n}`)
		for (const n of rNames) if (!oNames.includes(n)) errors.push(`field_extra:${key}:${n}`)
		const conv: Record<string, Typed> = {}
		for (const n of rNames) {
			if (!oNames.includes(n)) continue
			const v = f[n]
			const expectedType = typeof oracleFields[n]
			if (typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") {
				errors.push(`field_bad_type:${key}:${n}:${v === null ? "null" : typeof v}`)
				continue
			}
			if (typeof v !== expectedType) {
				errors.push(`field_type_mismatch:${key}:${n}:runtime=${typeof v}:oracle=${expectedType}`)
				continue
			}
			if (typeof v === "number" && !Number.isInteger(v)) {
				errors.push(`field_not_integer:${key}:${n}:${v}`)
				continue
			}
			conv[n] = v as Typed
		}
		set[key] = conv
	}
	// roster exactness: runtime key set == manifest.keys == DECLARED_KEYS
	if (!sameKeySet(rowKeys, manifest.keys)) errors.push("roster_mismatch_manifest")
	if (!sameKeySet(manifest.keys, DECLARED_KEYS)) errors.push("roster_mismatch_declared")
	if (errors.length > 0) return { set: null, errors, rowKeys }
	return { set, errors, rowKeys }
}

// Binds the candidate envelope's subject + receipt + file bytes to the
// independent manifest. Rejects wrong/missing/extra digest (even valid hex),
// stale/foreign same-shape receipt and any tampered envelope.
function bindEvidence(
	envText: string,
	env: Record<string, Json> | null,
	manifest: ManifestShape,
	receipt: ReceiptShape,
): string[] {
	const errors: string[] = []
	const digest = sha256Hex(envText)
	// envelope file digest vs independent receipt + manifest expectation
	if (!HEX64.test(receipt.envelopeDigest)) errors.push("receipt_envelope_digest_malformed")
	if (!HEX64.test(manifest.envelopeDigest)) errors.push("manifest_envelope_digest_malformed")
	if (receipt.envelopeDigest !== manifest.envelopeDigest) errors.push("receipt_manifest_digest_disagree")
	if (digest !== manifest.envelopeDigest) errors.push(`envelope_digest_mismatch:actual=${digest}:expected=${manifest.envelopeDigest}`)
	// receipt identity + success + freshness fields
	if (receipt.runId !== manifest.runId) errors.push(`receipt_foreign_run_id:${String(receipt.runId)}`)
	if (receipt.invocationId !== manifest.invocationId) errors.push(`receipt_foreign_invocation_id:${String(receipt.invocationId)}`)
	if (receipt.panel !== manifest.panel) errors.push(`receipt_panel_mismatch:${String(receipt.panel)}`)
	if (receipt.success !== true) errors.push("receipt_not_successful")
	// receipt subject must equal manifest subject exactly
	const mSub = manifest.subject
	const rSub = receipt.subject
	if (!sameKeySet(Object.keys(rSub ?? {}), Object.keys(mSub))) errors.push("receipt_subject_key_set_mismatch")
	for (const k of Object.keys(mSub)) {
		if ((rSub ?? {})[k] !== mSub[k]) errors.push(`receipt_subject_digest_mismatch:${k}`)
	}
	// envelope subject == manifest subject (key set + full digest)
	if (env === null) {
		errors.push("envelope_unavailable_for_subject_binding")
		return errors
	}
	const eSub = env.subject
	if (eSub === null || typeof eSub !== "object" || Array.isArray(eSub)) {
		errors.push("envelope_subject_absent")
		return errors
	}
	const eSubObj = eSub as Record<string, Json>
	if (!sameKeySet(Object.keys(eSubObj), Object.keys(mSub))) errors.push("envelope_subject_key_set_mismatch")
	for (const k of Object.keys(mSub)) {
		const v = eSubObj[k]
		if (typeof v !== "string") {
			errors.push(`envelope_subject_digest_absent:${k}`)
			continue
		}
		if (v !== mSub[k]) errors.push(`envelope_subject_digest_mismatch:${k}`)
	}
	// actual executed subject file bytes == manifest digest (independent of the
	// candidate envelope). This is the "actual file contents" binding.
	for (const [rel, expected] of Object.entries(mSub)) {
		const abs = isAbsolute(rel) ? rel : resolve(REPO_ROOT, rel)
		if (!existsSync(abs)) {
			errors.push(`subject_file_absent:${rel}`)
			continue
		}
		const actual = sha256Hex(readFileSync(abs))
		if (actual !== expected) errors.push(`subject_file_digest_mismatch:${rel}:actual=${actual}:expected=${expected}`)
	}
	return errors
}

// ---- STRICT TYPED VALUE COMPARISON (unchanged disposition) ------------------
function typedEqual(a: Typed, b: Typed): boolean {
	return typeof a === typeof b && a === b
}

type Compare = {
	ok: boolean
	reasons: string[]
	matchedKeys: number
	mismatchedKeys: string[]
	fieldComparisons: number
	perFamily: Record<string, { keys: number; fields: number }>
}

function compare(runtime: Set, oracle: Set): Compare {
	const reasons: string[] = []
	const mismatched: string[] = []
	let matchedKeys = 0
	let fieldComparisons = 0
	const perFamily: Record<string, { keys: number; fields: number }> = {
		D: { keys: 0, fields: 0 },
		N: { keys: 0, fields: 0 },
		E: { keys: 0, fields: 0 },
	}
	const declared = new Set(DECLARED_KEYS)
	const seenKeys = new Set([...Object.keys(runtime), ...Object.keys(oracle)])
	for (const key of seenKeys) if (!declared.has(key)) reasons.push(`unexpected_key:${key}`)
	for (const key of DECLARED_KEYS) {
		const fam = familyOf(key)
		perFamily[fam].keys += 1
		const r = runtime[key]
		const o = oracle[key]
		if (!r) {
			reasons.push(`missing_key_runtime:${key}`)
			mismatched.push(key)
			continue
		}
		if (!o) {
			reasons.push(`missing_key_oracle:${key}`)
			mismatched.push(key)
			continue
		}
		let keyOk = true
		const rNames = new Set(Object.keys(r))
		const oNames = new Set(Object.keys(o))
		for (const n of oNames) if (!rNames.has(n)) {
			reasons.push(`field_extra_oracle:${key}:${n}`)
			keyOk = false
		}
		for (const n of rNames) if (!oNames.has(n)) {
			reasons.push(`field_missing_oracle:${key}:${n}`)
			keyOk = false
		}
		for (const n of rNames) {
			if (!oNames.has(n)) continue
			fieldComparisons += 1
			perFamily[fam].fields += 1
			if (!typedEqual(r[n], o[n])) {
				keyOk = false
				const t = typeof r[n] !== typeof o[n] ? "type_mismatch" : "value_mismatch"
				reasons.push(`${t}:${key}:${n}:rt=${String(r[n])}:or=${String(o[n])}`)
			}
		}
		if (keyOk) matchedKeys += 1
		else mismatched.push(key)
	}
	const ok = matchedKeys === DECLARED_KEYS.length && mismatched.length === 0 && reasons.length === 0
	return { ok, reasons, matchedKeys, mismatchedKeys: mismatched, fieldComparisons, perFamily }
}

// ---- IN-PROCESS CONTROL BATTERY (28 preserved + repaired + Q1 payload) ------
type Control = { id: string; expect: string; result: { ok: boolean; reasons: string[] } }

function runControls(args: {
	runtimeSet: Set
	oracleSet: Set
	oracleText: string
	envText: string
	envObj: Record<string, Json>
	manifest: ManifestShape
	receipt: ReceiptShape
}): Control[] {
	const { runtimeSet, oracleSet, oracleText, envText, envObj, manifest, receipt } = args
	const controls: Control[] = []
	const push = (id: string, expect: string, result: { ok: boolean; reasons: string[] }) =>
		controls.push({ id, expect, result })
	const clone = (s: Set): Set => JSON.parse(JSON.stringify(s))
	const evalSet = (s: Set) => {
		const c = compare(runtimeSet, s)
		return { ok: c.ok, reasons: c.reasons }
	}
	const evalText = (t: string) => {
		const p = parseOracle(t)
		const c = compare(runtimeSet, p.set)
		return { ok: c.ok && p.errors.length === 0, reasons: [...p.errors, ...c.reasons] }
	}
	const admitText = (t: string) => {
		const p = strictParseJson(t)
		const eo =
			p.value !== null && typeof p.value === "object" && !Array.isArray(p.value)
				? (p.value as Record<string, Json>)
				: null
		const a = admitEnvelope(t, manifest, receipt, oracleSet)
		const b = bindEvidence(t, eo, manifest, receipt)
		return { ok: p.errors.length === 0 && a.errors.length === 0 && b.length === 0, reasons: [...p.errors, ...a.errors, ...b] }
	}
	const flip = (set: Set, key: string, field: string, val: Typed) => {
		set[key][field] = val
	}

	// Original value/oracle controls preserved (names + intended reason).
	{ const s = clone(oracleSet); flip(s, "E02", "readiness", "KNOWN_AVAILABLE"); push("C01_ready_flip_up", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "E01", "readiness", "UNKNOWN"); push("C01_ready_flip_down", "value_mismatch", evalSet(s)) }
	push("C02_duplicate_key", "duplicate_key", evalText(`${oracleText}AA0534C5_W3|D01|catalogued=true|argv=--version|shell=false|launch_allowed=true\n`))
	push("C03_conflicting_duplicate", "duplicate_key", evalText(`${oracleText}AA0534C5_W3|D01|catalogued=false|argv=x|shell=true|launch_allowed=false\n`))
	{ const s = clone(oracleSet); delete s.N01; push("C04_missing_row", "missing_key_oracle", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "D01", "catalogued", 1); push("C05_bool_as_int", "type_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "N01", "old_five_grant_start_allowed", "false"); push("C06_absent_vs_false", "type_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "D06", "catalog_size", true); push("C07_count_as_bool", "type_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "D01", "undeclared_extra", "x"); push("C08_undeclared_field", "field_extra_oracle", evalSet(s)) }
	push("C09_malformed_property", "malformed", evalText(oracleText.replace("catalogued=true", "cataloguedtrue")))
	{ const s = clone(oracleSet); s.ZZ99 = { x: 1 }; push("C10_unexpected_key", "unexpected_key", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "N08", "reason", "SOME_OTHER_VALID_TOKEN"); push("X_wrong_valid_reason", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "D06", "catalog_size", 5); push("X_cardinality_6_to_5", "value_mismatch", evalSet(s)) }
	push("X_saturation_2plus", "bad_int", evalText(oracleText.replace("catalog_size=6", "catalog_size=2+")))
	{ const s = clone(oracleSet); flip(s, "N08", "attempts", 1); push("X_attempts_falsify", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "E01", "starts", 1); push("X_starts_falsify", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); delete s.E01.attempts; push("X_missing_measured_field", "field_missing_oracle", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "E01_BASELINE", "arm", "SOMETHING_ELSE"); push("X_wrong_arm", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); s.D07.roster_size = "6"; push("X_type_coercion_int_str", "type_mismatch", evalSet(s)) }
	push("X_duplicate_field", "duplicate_field", evalText(oracleText.replace("AA0534C5_W3|E01|readiness=KNOWN_AVAILABLE|", "AA0534C5_W3|E01|readiness=KNOWN_AVAILABLE|readiness=KNOWN_AVAILABLE|")))
	push("X_wrong_key", "unexpected_key", evalText(oracleText.replace("AA0534C5_W3|E01|", "AA0534C5_W3|E01X|")))
	{ const s = clone(oracleSet); flip(s, "E01", "reason", "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"); push("X_foreign_effective_binding_on_ready", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "E04a", "readiness", "KNOWN_AVAILABLE"); push("X_stale_ready_after_revocation", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "N08", "reason", "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"); push("X_forged_acceptance", "value_mismatch", evalSet(s)) }
	{ const s = clone(oracleSet); flip(s, "N08", "attempts", 2); push("X_forged_dispatch_attempts", "value_mismatch", evalSet(s)) }
	// Repaired binding / payload controls act on REAL input fields (not a token).
	{
		const o = JSON.parse(JSON.stringify(envObj))
		o.rows[0].family = "Z"
		push("X_family_mismatch", "family_mismatch", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	{
		// REAL nonempty foreign runId (previously the C5 control blanked the run).
		const o = JSON.parse(JSON.stringify(envObj))
		o.runId = "foreign-run-2026-other"
		push("X_foreign_runId", "foreign_run_id", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	{
		const o = JSON.parse(JSON.stringify(envObj))
		o.subject = {}
		push("X_absent_subject", "subject_key_set_mismatch", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	// Q1 family payload controls hit the REAL admission path.
	{
		const o = JSON.parse(JSON.stringify(envObj))
		o.rows.push(JSON.parse(JSON.stringify(o.rows[0])))
		push("Q1a_dup_row_identical", "duplicate_row_key", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	{
		const o = JSON.parse(JSON.stringify(envObj))
		const conflict = JSON.parse(JSON.stringify(o.rows[0]))
		conflict.fields.catalogued = false
		o.rows = [conflict, ...o.rows]
		push("Q1a_dup_row_conflicting_masked", "duplicate_row_key", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	{
		const o = JSON.parse(JSON.stringify(envObj))
		o.invocationId = "foreign-invocation-2026-other"
		push("Q1b_foreign_invocation", "foreign_invocation_id", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	{
		const o = JSON.parse(JSON.stringify(envObj))
		for (const k of Object.keys(o.subject ?? {})) o.subject[k] = "0".repeat(64)
		push("Q1c_zero_digests", "envelope_subject_digest_mismatch", admitText(`${JSON.stringify(o, null, 2)}\n`))
	}
	{
		const t = envText.replace('"rowCount": 47,', '"rowCount": 47,\n  "rowCount": 47,')
		push("Q1d_dup_rowcount_property", "duplicate_json_property", admitText(t))
	}
	{
		const t = envText.replace(
			'"catalogued": true,\n        "argv": "--version",',
			'"catalogued": true,\n        "catalogued": true,\n        "argv": "--version",',
		)
		push("Q1d_dup_fields_identical", "duplicate_json_property", admitText(t))
	}
	{
		const t = envText.replace(
			'"catalogued": true,\n        "argv": "--version",',
			'"catalogued": false,\n        "catalogued": true,\n        "argv": "--version",',
		)
		push("Q1d_dup_fields_conflicting_masked", "duplicate_json_property", admitText(t))
	}
	return controls
}

// ---- MAIN ENTRYPOINT --------------------------------------------------------
function main(): void {
	const fatal: string[] = []
	const envText = readFileSync(ENVELOPE, "utf8")
	const oracleText = readFileSync(ORACLE, "utf8")
	const oracleParsed = parseOracle(oracleText)
	if (oracleParsed.errors.length > 0) fatal.push(...oracleParsed.errors.map((e) => `oracle:${e}`))
	if (MANIFEST.length === 0 || RECEIPT.length === 0) {
		fatal.push("independent_manifest_or_receipt_not_supplied")
		console.log(JSON.stringify({ baseline: { ok: false, fatal }, controls: [], allControlsOk: false }, null, 2))
		process.exit(1)
	}
	const manifest = JSON.parse(readFileSync(MANIFEST, "utf8")) as ManifestShape
	const receipt = JSON.parse(readFileSync(RECEIPT, "utf8")) as ReceiptShape
	const envelopeStrict = strictParseJson(envText)
	const envObj =
		envelopeStrict.value !== null && typeof envelopeStrict.value === "object" && !Array.isArray(envelopeStrict.value)
			? (envelopeStrict.value as Record<string, Json>)
			: null

	const admission = admitEnvelope(envText, manifest, receipt, oracleParsed.set)
	const binding = bindEvidence(envText, envObj, manifest, receipt)
	const admissionErrors = admission.errors
	const bindingErrors = binding
	let base = { ok: false, matchedKeys: 0, fieldComparisons: 0, perFamily: {}, reasons: [] as string[] }
	let runtimeSet: Set | null = admission.set
	let controls: Array<{ id: string; rejected: boolean; intendedMatched: boolean; sample: string }> = []
	if (runtimeSet !== null && admissionErrors.length === 0 && bindingErrors.length === 0 && oracleParsed.errors.length === 0) {
		const c = compare(runtimeSet, oracleParsed.set)
		base = {
			ok: c.ok,
			matchedKeys: c.matchedKeys,
			fieldComparisons: c.fieldComparisons,
			perFamily: c.perFamily as unknown as Record<string, never>,
			reasons: c.reasons,
		}
		if (RUN_CONTROLS) {
			const cs = runControls({
				runtimeSet,
				oracleSet: oracleParsed.set,
				oracleText,
				envText,
				envObj: envObj as Record<string, Json>,
				manifest,
				receipt,
			})
			controls = cs.map((x) => ({
				id: x.id,
				rejected: !x.result.ok,
				intendedMatched: x.result.reasons.some((r) => r.startsWith(x.expect) || r.includes(x.expect)),
				sample: x.result.reasons[0] ?? "",
			}))
		}
	} else {
		runtimeSet = null
	}
	const allControlsOk = controls.length > 0 && controls.every((c) => c.rejected && c.intendedMatched)
	const summary = {
		baseline: {
			...base,
			admissionErrors,
			bindingErrors,
			oracleParseErrors: oracleParsed.errors,
			envelopeDigest: sha256Hex(envText),
			admittedKeys: admission.rowKeys.length,
		},
		controls,
		allControlsOk,
		controlCount: controls.length,
	}
	console.log(JSON.stringify(summary, null, 2))
	const ok =
		base.ok &&
		admissionErrors.length === 0 &&
		bindingErrors.length === 0 &&
		oracleParsed.errors.length === 0 &&
		(!RUN_CONTROLS || allControlsOk)
	if (!ok) process.exit(1)
}

main()
