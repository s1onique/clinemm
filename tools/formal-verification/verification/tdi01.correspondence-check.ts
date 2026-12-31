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
	"RES-MISSING",
	"RES-AMBIGUOUS",
	"RES-FOREIGN-DIR-DOES-NOT-RESOLVE",
	"ENV-PROJECTION-WINS",
	"ENV-NO-AMBIENT-SECRET",
	"ENV-LEGACY-AMBIENT-PATH",
	// --- C1 successor keys (ACT-CLINEMM-TDI-01-C1 P0.2 / P0.3 repair) ------
	"C01-CONFIGURED-RESOLVED",
	"C01-CONFIGURED-UNAVAILABLE",
	"C02-PINNED-MATCH",
	"C02-WRONG-IDENTITY",
	"C02-EMPTY-INVENTORY",
	"C02-EMPTY-PROJECTION",
	// --- ACT-CLINEMM-TDI-01-C3: K01..K05 (W4) -------------------------------
	// K01 — the operator configuration origin
	"K01-CONFIGURED-ORIGIN-RESOLVED",
	"K01-UNCONFIGURED-LEGACY",
	"K01-INVALID-FAILCLOSED",
	"K01-INVALID-DISTINCT",
	"K01-REVISION-CHANGES",
	// K02 — pinned (version AND content) identity
	"K02-EXACT-IDENTITY-MATCH",
	"K02-OMITTED-VERSION",
	"K02-OMITTED-IDENTITY",
	"K02-UNPINNED-REFUSED",
	"K02-WRONG-VERSION",
	"K02-SAME-VERSION-WRONG-BYTES",
	"K02-AMBIGUOUS",
	"K02-MISSING",
	// K03 — freshness: retarget / same-path replacement invalidate
	"K03-RETARGET-INVALIDATES",
	"K03-SAME-PATH-REPLACEMENT-INVALIDATES",
	// K04 — the ONE shared receiving binding receipt decision
	"K04-SAME-BINDING-ACCEPTED",
	"K04-DIFFERENT-BINDING-REJECTED",
	"K04-OLD-REVISION-REJECTED",
	"K04-DIFFERENT-IDENTITY-REJECTED",
	// K05 — configured lookup, unavailable, no ambient fallback
	"K05-DIRECT-CONFIGURED-LOOKUP",
	"K05-CONFIGURED-UNAVAILABLE-NO-FALLBACK",
	// --- ACT-CLINEMM-TDI-01-C4-C4: freshness of the RECEIVING binding (W4) ---
	// C4-R01 exact retarget: current managed refusal invalidates the env
	"C4R01-INITIAL-VALID",
	"C4R01-RETARGET-UNAVAILABLE",
	"C4R01-OLD-BINDING-INVALIDATED",
	// C4-R03 unchanged validated binding keeps a STABLE effective binding
	"C4R03-UNCHANGED-STABLE",
	// C4-R02 actual receiving producer/consumer (invocation count + receipt)
	"C4R02-PRODUCER-EXECUTES-WHEN-VALID",
	"C4R02-CURRENT-BINDING-RECEIPT-ACCEPTED",
	"C4R02-PRODUCER-REFUSES-BEFORE-INVOKING",
	"C4R02-STALE-RECEIPT-NOT-QUALIFY-AFTER-RETARGET",
	// C4-R04 recovery mints a NEW binding, old receipt rejected
	"C4R04-RECOVERY-NEW-BINDING",
	"C4R04-OLD-RECEIPT-AFTER-RECOVERY-REJECTED",
	// C4-R05 invalid configured route distinct from intentional ambient lane
	"C4R05-INVALID-CONFIGURED-UNAVAILABLE",
	"C4R05-AMBIENT-UNCHANGED-LANE",
	// --- C03 projection safety (F05) ---------------------------------------
	"C03-CANONICAL-ACCEPTED",
	"C03-RELATIVE-REJECTED",
	"C03-EMPTY-ENTRY-REJECTED",
	"C03-SEPARATOR-REJECTED",
	"C03-ALIAS-REJECTED",
	"C03-WRITABLE-REJECTED",
] as const

/**
 * SUPERSEDED predecessor keys, each with its EXPLICIT replacement.
 *
 * RES-EMPTY-REQUIREMENTS recorded the P0.2/R02 defect ("an empty required
 * inventory resolves"). The repair makes production fail closed, so the
 * predecessor key is retired and replaced by C02-EMPTY-INVENTORY. Supersession
 * must be DECLARED, never silently dropped: the comparator rejects a run where
 * the retired key is still observed OR its declared replacement is absent.
 */
const SUPERSEDED_OBSERVED_KEYS: Record<string, string> = {
	"RES-EMPTY-REQUIREMENTS": "C02-EMPTY-INVENTORY",
	// ACT-CLINEMM-TDI-01-C2 (P0.3): the predecessor key C02-UNPINNED-LEGACY
	// recorded that a NAME-ONLY requirement RESOLVED. The C2 repair refuses an
	// unpinned requirement, so the C3 roster retires that key and replaces it
	// with K02-UNPINNED-REFUSED — declared here, never silently dropped.
	"C02-UNPINNED-LEGACY": "K02-UNPINNED-REFUSED",
}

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

	// SUPERSESSION must be EXPLICIT. A retired predecessor key must NOT still be
	// observed, and its declared successor replacement MUST be observed.
	for (const [retiredKey, replacementKey] of Object.entries(SUPERSEDED_OBSERVED_KEYS)) {
		if (obsByKey.has(retiredKey)) {
			failures.push(`superseded-still-observed: ${retiredKey} (replaced by ${replacementKey})`)
		}
		if (!obsByKey.has(replacementKey)) {
			failures.push(`superseded-replacement-missing: ${replacementKey}`)
		}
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
	// --- C1 mandatory comparator negatives (W4) ---------------------------
	// 1. duplicate FIELD inside a single observed row (not a duplicate key)
	{
		name: "duplicate-field",
		observed: flip(
			observedText,
			OBS_PREFIX,
			"C02-PINNED-MATCH",
			"|resolution=RESOLVED",
			"|resolution=RESOLVED|resolution=RESOLVED",
		),
	},
	// 2. STALE binding / wrong context: re-accepting an old success where the
	//    repaired production now fails closed (empty inventory must NOT resolve)
	{
		name: "stale-success-accepted",
		observed: flip(
			observedText,
			OBS_PREFIX,
			"C02-EMPTY-INVENTORY",
			"UNAVAILABLE:toolchain_required_inventory_empty",
			"RESOLVED",
		),
	},
	// 3. SUPERSEDED predecessor key re-emitted (retired row resurrected)
	{
		name: "superseded-key-resurrected",
		observed: `${observedText}TDI01_OBS|RES-EMPTY-REQUIREMENTS|origin=production_observed|resolution=RESOLVED\n`,
	},
	// 4. SUPERSEDED replacement missing (successor key dropped)
	{
		name: "superseded-replacement-dropped",
		observed: dropKey(observedText, OBS_PREFIX, "C02-EMPTY-INVENTORY"),
	},
	// --- C3 mandatory comparator negatives (W4) ---------------------------
	// 1. altered value: a same-version/wrong-content candidate is accepted
	{
		name: "c3-altered-value-wrong-bytes-resolved",
		observed: flip(
			observedText,
			OBS_PREFIX,
			"K02-SAME-VERSION-WRONG-BYTES",
			"UNAVAILABLE:tool_content_mismatch",
			"RESOLVED",
		),
	},
	// 2. missing key (a required K key dropped from the observed side)
	{
		name: "c3-missing-observed-key",
		observed: dropKey(observedText, OBS_PREFIX, "K03-RETARGET-INVALIDATES"),
	},
	// 3. extra key (an invented key on the observed side)
	{
		name: "c3-extra-observed-key",
		observed: `${observedText}TDI01_OBS|K06-INVENTED-KEY|origin=production_observed|resolution=RESOLVED\n`,
	},
	// 4. duplicate key (a second copy of a required K key)
	{
		name: "c3-duplicate-observed-key",
		observed: `${observedText}TDI01_OBS|K04-SAME-BINDING-ACCEPTED|origin=production_observed|receipt=ACCEPTED\n`,
	},
	// 5. plausible wrong binding: an observation taken in a DIFFERENT binding
	{
		name: "c3-different-binding-accepted",
		observed: flip(observedText, OBS_PREFIX, "K04-DIFFERENT-BINDING-REJECTED", "receipt=REJECTED", "receipt=ACCEPTED"),
	},
	// 6. stale receipt: an observation from an OLDER revision accepted
	{
		name: "c3-stale-receipt-accepted",
		observed: flip(observedText, OBS_PREFIX, "K04-OLD-REVISION-REJECTED", "receipt=REJECTED", "receipt=ACCEPTED"),
	},
	// 7. superseded key resurrected (C02-UNPINNED-LEGACY re-emitted)
	{
		name: "c3-superseded-unpinned-legacy-resurrected",
		observed: `${observedText}TDI01_OBS|C02-UNPINNED-LEGACY|origin=production_observed|resolution=RESOLVED\n`,
	},
	// 8. superseded replacement missing (K02-UNPINNED-REFUSED dropped)
	{
		name: "c3-superseded-replacement-dropped",
		observed: dropKey(observedText, OBS_PREFIX, "K02-UNPINNED-REFUSED"),
	},
	// --- C4 mandatory comparator negatives (W4) ---------------------------
	// 1. the retarget did NOT invalidate the old effective binding
	{
		name: "c4-retarget-not-invalidated",
		observed: flip(observedText, OBS_PREFIX, "C4R01-OLD-BINDING-INVALIDATED", "invalidated=true", "invalidated=false"),
	},
	// 2. the producer INVOKED its fixed check after the current refusal
	{
		name: "c4-producer-invoked-after-refusal",
		observed: flip(observedText, OBS_PREFIX, "C4R02-PRODUCER-REFUSES-BEFORE-INVOKING", "executed=false", "executed=true"),
	},
	// 3. a stale receipt (taken at the invalidated binding) still qualified
	{
		name: "c4-stale-receipt-after-retarget-accepted",
		observed: flip(
			observedText,
			OBS_PREFIX,
			"C4R02-STALE-RECEIPT-NOT-QUALIFY-AFTER-RETARGET",
			"receipt=REJECTED",
			"receipt=ACCEPTED",
		),
	},
	// 4. recovery REUSED the old effective binding identity
	{
		name: "c4-recovery-reused-old-binding",
		observed: flip(observedText, OBS_PREFIX, "C4R04-RECOVERY-NEW-BINDING", "newBinding=true", "newBinding=false"),
	},
	// 5. STALE-BUT-PLAUSIBLE binding/receipt: the recovery binding has the SAME
	//    PATH string as the initial binding (only its identity differs), yet the
	//    old receipt must still be REJECTED — the control re-accepts it.
	{
		name: "c4-stale-but-plausible-equal-path-receipt-accepted",
		observed: flip(
			observedText,
			OBS_PREFIX,
			"C4R04-OLD-RECEIPT-AFTER-RECOVERY-REJECTED",
			"receipt=REJECTED",
			"receipt=ACCEPTED",
		),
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
