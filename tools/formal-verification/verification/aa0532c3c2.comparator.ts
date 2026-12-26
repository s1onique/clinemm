// ACT-CLINEMM-AA-05-32-C3-C2 -- W4 STRICT EXECUTABLE-CORRESPONDENCE COMPARATOR.
//
// Compares the MODEL-DERIVED oracle rows (AA0532C3C2_W4|..., emitted by the
// verified actual-execution-context relation through the compiled harness) with
// the INDEPENDENTLY OBSERVED direct witness rows (AA0532C3C2_W1|..., emitted by
// the real producer/provider/consumer composition). No observed field is ever
// substituted from the model or the producer context.
//
// Usage: bun aa0532c3c2.comparator.ts <modelRowsPath> <directRowsPath>
// Exit 0 = PASS (100% of the mandatory roster matched), 1 = FAIL.
import { readFileSync } from "node:fs"

const MODEL_PREFIX = "AA0532C3C2_W4"
const DIRECT_PREFIX = "AA0532C3C2_W1"

const READINESS = new Set(["UNKNOWN", "KNOWN_AVAILABLE", "KNOWN_UNAVAILABLE"])
const MODEL_REASONS = new Set([
	"EFFECTIVE_CONTEXT_UNESTABLISHED",
	"TRUSTED_OBSERVATION_OBSERVED_AVAILABLE",
	"TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE",
	"OWNER_MISMATCH",
	"TOOL_MISMATCH",
	"ENVIRONMENT_MISMATCH",
	"PACKAGE_MISMATCH",
	"REVISION_MISMATCH",
	"CONTEXT_BINDING_MISMATCH",
	"GRANT_REVOKED",
	"FUTURE_OBSERVATION",
	"STALE_OBSERVATION",
])
const DIRECT_REASONS = new Set([
	"EFFECTIVE_CONTEXT_UNESTABLISHED",
	"TRUSTED_OBSERVATION_OBSERVED_AVAILABLE",
	"TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE",
])
const COUNTER = /^(0|[1-9][0-9]*)$/
const BOOL = new Set(["true", "false"])

type Row = { key: string; fields: Map<string, string> }
type Pair = { d: [string, string]; m: [string, string] }
type Unit = { id: string; pairs: Pair[] }

// Frozen mandatory roster: per-key schema. Left = direct witness field,
// right = model-derived field.
const UNITS: Unit[] = [
	{
		id: "U-P",
		pairs: [
			{ d: ["P", "readiness"], m: ["P", "readiness"] },
			{ d: ["P", "reason"], m: ["P", "reason"] },
		],
	},
	{
		id: "U-N1",
		pairs: [
			{ d: ["N1", "readiness"], m: ["N1", "readiness"] },
			{ d: ["N1", "reason"], m: ["N1", "reason"] },
		],
	},
	{
		id: "U-N2",
		pairs: [
			{ d: ["N2", "readiness"], m: ["N2", "readiness"] },
			{ d: ["N2", "reason"], m: ["N2", "reason"] },
		],
	},
	{
		id: "U-N3",
		pairs: [
			{ d: ["N3", "readiness"], m: ["N3", "readiness"] },
			{ d: ["N3", "reason"], m: ["N3", "reason"] },
		],
	},
	{
		id: "U-C",
		pairs: [
			{ d: ["C", "startsDelta"], m: ["C", "started"] },
			{ d: ["C", "intakeDelta"], m: ["C", "acceptedDelta"] },
			{ d: ["C", "carriesPermissionField"], m: ["C", "grantsAuthority"] },
		],
	},
	{
		id: "U-R04",
		pairs: [
			{ d: ["R04", "readinessA"], m: ["R04-A", "readiness"] },
			{ d: ["R04", "reasonA"], m: ["R04-A", "reason"] },
			{ d: ["R04", "readinessB"], m: ["R04-B", "readiness"] },
		],
	},
]

// Model-only rows: present ONLY on the model side, excluded with a per-key
// reason (never promoted to DIRECT).
const MODEL_ONLY: Record<string, string> = {
	"R04-cross":
		"model-only isolation control (cross-binding mismatch ctx10 vs obs11); no independently observed direct counterpart; excluded, not promoted",
}

// Direct-only rows: observed on the witness side, outside the model's abstract
// scope; excluded with a per-key reason.
const DIRECT_ONLY: Record<string, string> = {
	R02: "resolver transient/throw semantics (configured_execution_environment_threw, recovery); the abstract model has no transient state",
	R03: "revision change during child execution; the model encodes revision refusal as a lemma (F4), not as an emitted row",
	E1: "binding shape/canary/path presence; the abstract model carries no strings",
	C4: "snapshot immutability and actual child environment; a native observation outside the abstract relation",
}

function fail(failures: string[], msg: string): void {
	failures.push(msg)
}

function parseRows(path: string, prefix: string, side: string, failures: string[]): Map<string, Row> {
	const out = new Map<string, Row>()
	const text = readFileSync(path, "utf8")
	const lines = text.split(/\r?\n/).filter((l) => l.startsWith(prefix + "|"))
	for (const raw of lines) {
		const parts = raw.split("|")
		if (parts[0] !== prefix) {
			fail(failures, `malformed-prefix:${side}`)
			continue
		}
		const key = parts[1] ?? ""
		if (key.length === 0 || parts.length < 3) {
			fail(failures, `malformed-row:${side}:${key}`)
			continue
		}
		if (out.has(key)) {
			fail(failures, `duplicate-key:${side}:${key}`)
			continue
		}
		const fields = new Map<string, string>()
		let bad = false
		for (const seg of parts.slice(2)) {
			const eq = seg.indexOf("=")
			if (eq <= 0) {
				fail(failures, `malformed-field:${side}:${key}:${seg}`)
				bad = true
				continue
			}
			const name = seg.slice(0, eq)
			const value = seg.slice(eq + 1)
			if (value.length === 0) {
				fail(failures, `empty-value:${side}:${key}:${name}`)
				bad = true
				continue
			}
			if (value.includes("/")) {
				fail(failures, `raw-path-in-value:${side}:${key}:${name}`)
				bad = true
				continue
			}
			fields.set(name, value)
		}
		if (!bad) out.set(key, { key, fields })
	}
	return out
}

function validateField(side: string, field: string, value: string, failures: string[]): void {
	if (field === "readiness" || field.startsWith("readiness")) {
		if (!READINESS.has(value)) fail(failures, `invalid-enum-readiness:${side}:${value}`)
	} else if (field === "reason" || field.startsWith("reason")) {
		const set = side === "model" ? MODEL_REASONS : DIRECT_REASONS
		if (!set.has(value)) fail(failures, `invalid-enum-reason:${side}:${value}`)
	} else if (field === "carriesPermissionField" || field === "grantsAuthority") {
		if (!BOOL.has(value)) fail(failures, `invalid-bool:${side}:${field}:${value}`)
	} else if (field === "startsDelta" || field === "intakeDelta" || field === "started" || field === "acceptedDelta" || field === "attempted") {
		if (!COUNTER.test(value)) fail(failures, `invalid-counter:${side}:${field}:${value}`)
	} else {
		fail(failures, `inappropriate-field:${side}:${field}`)
	}
}

function main(): number {
	const [, , modelPath, directPath] = process.argv
	const failures: string[] = []
	if (!modelPath || !directPath) {
		console.log("AA0532C3C2_CMP|result=FAIL|reason=usage")
		return 1
	}
	const model = parseRows(modelPath, MODEL_PREFIX, "model", failures)
	const direct = parseRows(directPath, DIRECT_PREFIX, "direct", failures)

	const modelExpected = new Set<string>()
	const directExpected = new Set<string>()
	for (const u of UNITS) {
		for (const p of u.pairs) {
			modelExpected.add(p.m[0])
			directExpected.add(p.d[0])
		}
	}
	for (const k of Object.keys(MODEL_ONLY)) modelExpected.add(k)
	for (const k of Object.keys(DIRECT_ONLY)) directExpected.add(k)

	for (const k of model.keys()) if (!modelExpected.has(k)) fail(failures, `extra-row:model:${k}`)
	for (const k of direct.keys()) if (!directExpected.has(k)) fail(failures, `extra-row:direct:${k}`)
	for (const k of modelExpected) if (!model.has(k)) fail(failures, `missing-row:model:${k}`)
	for (const k of directExpected) if (!direct.has(k)) fail(failures, `missing-row:direct:${k}`)

	// EVERY field on a model-derived row must be a known, correctly typed field.
	for (const r of model.values()) {
		for (const [f, v] of r.fields) validateField("model", f, v, failures)
	}

	let pairs = 0
	let matched = 0
	for (const u of UNITS) {
		for (const p of u.pairs) {
			pairs += 1
			const dRow = direct.get(p.d[0])
			const mRow = model.get(p.m[0])
			if (!dRow || !mRow) continue
			const dv = dRow.fields.get(p.d[1])
			const mv = mRow.fields.get(p.m[1])
			if (dv === undefined || mv === undefined) {
				fail(failures, `missing-field:unit=${u.id}:${p.d[0]}.${p.d[1]}<->${p.m[0]}.${p.m[1]}`)
				continue
			}
			validateField("direct", p.d[1], dv, failures)
			validateField("model", p.m[1], mv, failures)
			if (dv === mv) matched += 1
			else fail(failures, `mismatch:unit=${u.id}:${p.d[0]}.${p.d[1]}=${dv}:${p.m[0]}.${p.m[1]}=${mv}`)
		}
	}

	for (const f of failures) console.log(`AA0532C3C2_CMP|failure=${f}`)
	const ok = failures.length === 0 && matched === pairs
	console.log(
		`AA0532C3C2_CMP|result=${ok ? "PASS" : "FAIL"}|units=${UNITS.length}|pairs=${pairs}|matchedPairs=${matched}` +
			`|modelOnlyExcluded=${Object.keys(MODEL_ONLY).length}|directOnlyExcluded=${Object.keys(DIRECT_ONLY).length}` +
			`|modelRows=${model.size}|directRows=${direct.size}|failures=${failures.length}`,
	)
	for (const [k, r] of Object.entries(MODEL_ONLY)) console.log(`AA0532C3C2_CMP|modelOnly|${k}|reason=${r}`)
	for (const [k, r] of Object.entries(DIRECT_ONLY)) console.log(`AA0532C3C2_CMP|directOnly|${k}|reason=${r}`)
	return ok ? 0 : 1
}

process.exit(main())

