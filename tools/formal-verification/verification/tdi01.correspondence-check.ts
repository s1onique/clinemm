// ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
//
// EXECUTED FORMAL CORRESPONDENCE COMPARATOR.
//
// Compares the COMPILED verified model's oracle rows (tdi01.correspondence-
// harness.dfy, compiled with `dafny build --target:py` and executed) with the
// REAL production rows (tdi01.observed-rows.produce.ts, which drives the real
// toolchain-dependency-binding and the real materializeEnvironment).
//
// Assertions: every REQUIRED production-observable key is present on BOTH sides
// and all its fields agree; NO extra observed key; no duplicate key; no
// malformed row; every oracle row not observed in production is declared
// model_only and never counted as a production observation. NEGATIVE CONTROLS
// perturb the inputs and REQUIRE the comparator to detect each perturbation.
//
// Usage:
//   bun tdi01.correspondence-check.ts <oracle-rows.txt> <observed-rows.txt>
import { readFileSync } from "node:fs"

const [oraclePath, observedPath] = process.argv.slice(2)
if (!oraclePath || !observedPath) {
	console.error("usage: tdi01.correspondence-check.ts <oracle-rows.txt> <observed-rows.txt>")
	process.exit(2)
}

const ORACLE_PREFIX = "TDI01_ROW|"
const OBS_PREFIX = "TDI01_OBS|"

/** Keys the production receiving path ACTUALLY observed. */
const REQUIRED_OBSERVED_KEYS = [
	"RES-UNIQUE",
	"RES-EMPTY-REQUIREMENTS",
	"RES-MISSING",
	"RES-AMBIGUOUS",
	"RES-FOREIGN-DIR-DOES-NOT-RESOLVE",
	"ENV-PROJECTION-WINS",
	"ENV-NO-AMBIENT-SECRET",
	"ENV-LEGACY-AMBIENT-PATH",
] as const

interface Row {
	key: string
	fields: Record<string, string>
}

function parse(text: string, prefix: string): { rows: Row[]; malformed: string[] } {
	const rows: Row[] = []
	const malformed: string[] = []
	for (const line of text.split("\n")) {
		if (!line.startsWith(prefix)) continue
		const parts = line.slice(prefix.length).split("|")
		const key = parts[0] ?? ""
		if (key.length === 0) {
			malformed.push(line.slice(0, 80))
			continue
		}
		const fields: Record<string, string> = {}
		for (const p of parts.slice(1)) {
			const eq = p.indexOf("=")
			if (eq <= 0) {
				malformed.push(`${key}: unparseable field '${p}'`)
				continue
			}
			const name = p.slice(0, eq)
			if (name in fields) malformed.push(`${key}: duplicate field '${name}'`)
			fields[name] = p.slice(eq + 1)
		}
		rows.push({ key, fields })
	}
	return { rows, malformed }
}

interface Analysis {
	ok: boolean
	failures: string[]
	matchedCorrespondence: number
	modelOnly: string[]
}

function compare(oracleText: string, observedText: string): Analysis {
	const failures: string[] = []
	const oracle = parse(oracleText, ORACLE_PREFIX)
	const observed = parse(observedText, OBS_PREFIX)

	for (const m of [...oracle.malformed, ...observed.malformed]) failures.push(`malformed: ${m}`)

	const oracleByKey = new Map<string, Row>()
	const dupOracle: string[] = []
	for (const r of oracle.rows) {
		if (oracleByKey.has(r.key)) dupOracle.push(r.key)
		oracleByKey.set(r.key, r)
	}
	const obsByKey = new Map<string, Row>()
	const dupObs: string[] = []
	for (const r of observed.rows) {
		if (obsByKey.has(r.key)) dupObs.push(r.key)
		obsByKey.set(r.key, r)
	}
	for (const k of dupOracle) failures.push(`duplicate-oracle: ${k}`)
	for (const k of dupObs) failures.push(`duplicate-observed: ${k}`)

	// every observed key must be one the model oracle also knows
	for (const k of obsByKey.keys()) {
		if (!oracleByKey.has(k)) failures.push(`extra-observed: ${k}`)
	}

	let matched = 0
	for (const key of REQUIRED_OBSERVED_KEYS) {
		const o = oracleByKey.get(key)
		const p = obsByKey.get(key)
		if (o === undefined) {
			failures.push(`missing-oracle: ${key}`)
			continue
		}
		if (p === undefined) {
			failures.push(`missing-observed: ${key}`)
			continue
		}
		const oFields = Object.keys(o.fields)
			.filter((n) => n !== "origin")
			.sort()
		const pFields = Object.keys(p.fields)
			.filter((n) => n !== "origin")
			.sort()
		if (oFields.join(",") !== pFields.join(",")) {
			failures.push(`field-shape: ${key} oracle=[${oFields}] observed=[${pFields}]`)
			continue
		}
		let agree = true
		for (const name of oFields) {
			if (o.fields[name] !== p.fields[name]) {
				failures.push(`mismatch: ${key}.${name} oracle=${o.fields[name]} observed=${p.fields[name]}`)
				agree = false
			}
		}
		if (agree) matched += 1
	}

	const modelOnly = oracle.rows.map((r) => r.key).filter((k) => !obsByKey.has(k))
	for (const k of modelOnly) {
		const row = oracleByKey.get(k)
		if (row !== undefined && row.fields.origin !== "model_only") {
			failures.push(`provenance: ${k} claims origin=${row.fields.origin}`)
		}
	}
	for (const r of observed.rows) {
		if (r.fields.origin !== "production_observed") {
			failures.push(`provenance: ${r.key} origin=${r.fields.origin}`)
		}
	}

	return { ok: failures.length === 0, failures, matchedCorrespondence: matched, modelOnly }
}

const oracleText = readFileSync(oraclePath, "utf8")
const observedText = readFileSync(observedPath, "utf8")

const baseline = compare(oracleText, observedText)
console.log(
	`BASELINE ok=${baseline.ok} matchedCorrespondence=${baseline.matchedCorrespondence} modelOnly=${baseline.modelOnly.length}`,
)
if (!baseline.ok) console.log(`BASELINE failures=${baseline.failures.join(" ; ")}`)

interface Control {
	readonly name: string
	readonly oracle?: string
	readonly observed?: string
}

const flip = (text: string, prefix: string, key: string, from: string, to: string): string =>
	text
		.split("\n")
		.map((line) => (line.startsWith(`${prefix}${key}|`) ? line.replace(from, to) : line))
		.join("\n")

const dropKey = (text: string, prefix: string, key: string): string =>
	text
		.split("\n")
		.filter((l) => !l.startsWith(`${prefix}${key}|`))
		.join("\n")

const controls: Control[] = [
	// structural
	{ name: "missing-observed-row", observed: dropKey(observedText, OBS_PREFIX, "RES-UNIQUE") },
	{ name: "missing-oracle-row", oracle: dropKey(oracleText, ORACLE_PREFIX, "RES-MISSING") },
	{
		name: "extra-observed-row",
		observed: `${observedText}TDI01_OBS|INVENTED-KEY|origin=production_observed|x=1\n`,
	},
	{
		name: "duplicate-observed-row",
		observed: `${observedText}TDI01_OBS|RES-UNIQUE|origin=production_observed|resolution=RESOLVED\n`,
	},
	{
		name: "malformed-row",
		observed: `${observedText}TDI01_OBS|BROKEN|origin=production_observed|notafieldpair\n`,
	},
	// behavioural / value
	{
		name: "ambient-fallback-accepted",
		observed: flip(observedText, OBS_PREFIX, "RES-MISSING", "UNAVAILABLE:tool_missing", "RESOLVED"),
	},
	{
		name: "shadow-accepted",
		observed: flip(observedText, OBS_PREFIX, "RES-AMBIGUOUS", "UNAVAILABLE:tool_ambiguous", "RESOLVED"),
	},
	{
		name: "projection-ignored",
		observed: flip(observedText, OBS_PREFIX, "ENV-PROJECTION-WINS", "pathIsProjection=true", "pathIsProjection=false"),
	},
	{
		name: "ambient-secret-leaked",
		observed: flip(observedText, OBS_PREFIX, "ENV-NO-AMBIENT-SECRET", "leaked=false", "leaked=true"),
	},
	{
		name: "legacy-mode-lost",
		observed: flip(observedText, OBS_PREFIX, "ENV-LEGACY-AMBIENT-PATH", "pathIsAmbient=true", "pathIsAmbient=false"),
	},
	// provenance
	{
		name: "model-row-claims-production",
		oracle: flip(oracleText, ORACLE_PREFIX, "ATT-RESOLVED-IN-CONTEXT", "origin=model_only", "origin=production_observed"),
	},
	{
		name: "observed-row-claims-model",
		observed: flip(observedText, OBS_PREFIX, "RES-UNIQUE", "origin=production_observed", "origin=model_only"),
	},
]

let controlsPassed = 0
const controlFailures: string[] = []
for (const c of controls) {
	const result = compare(c.oracle ?? oracleText, c.observed ?? observedText)
	if (result.ok) {
		controlFailures.push(c.name)
		continue
	}
	controlsPassed += 1
	console.log(`CONTROL ${c.name}: detected (${result.failures.join(" ; ")})`)
}

console.log(
	`RESULT baseline=${baseline.ok ? "PASS" : "FAIL"} matchedCorrespondence=${baseline.matchedCorrespondence} controlsPassed=${controlsPassed}/${controls.length}`,
)
if (controlFailures.length > 0) console.log(`CONTROLS-NOT-DETECTED=${controlFailures.join(",")}`)
process.exit(baseline.ok && controlFailures.length === 0 ? 0 : 1)
