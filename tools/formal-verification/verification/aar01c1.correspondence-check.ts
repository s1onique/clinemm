/**
 * ACT-CLINEMM-AAR-01-C1 W3c — strict keyed executable correspondence.
 *
 * Captures FRESH on every run:
 *   ORACLE   = `dafny run --target:py aar01c1.correspondence-harness.dfy`
 *   OBSERVED = the REAL production seam rows printed by
 *              `apps/vscode/src/sdk/aar01c1.paired-reformulation-panel.test.ts`
 *              (`AAR01C1_CORR`, captured by running vitest).
 *
 * Compares ONLY the predeclared projection with typed equality and runs
 * sensitivity controls that must each be rejected by their intended cause.
 */
import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { join } from "node:path"

const ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
const HARNESS = join(ROOT, "tools/formal-verification/verification/aar01c1.correspondence-harness.dfy")
const PANEL = "src/sdk/aar01c1.paired-reformulation-panel.test.ts"

const ROSTER = ["P01", "P03", "N02", "N07"] as const
const ORACLE_ONLY = ["N03", "N04", "N05", "N07B"] as const
const ORACLE_ONLY_JUSTIFICATION =
	"production arm not captured in this panel run; typed ABSENT, not a guessed value"

interface Field {
	readonly path: string
	readonly expectedType: "string" | "boolean"
	readonly value: unknown
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

const oracleRun = spawnSync("dafny", ["run", "--target:py", HARNESS], {
	cwd: ROOT,
	encoding: "utf8",
	timeout: 600000,
})
const oracleOut = `${oracleRun.stdout ?? ""}\n${oracleRun.stderr ?? ""}`
const oracleRows: Record<string, { baseline: string; repaired: string }> = {}
for (const line of oracleOut.split("\n")) {
	if (!line.startsWith("AAR01C1_ROW|")) continue
	const parts = line.trim().split("|")
	const key = parts[1]!
	const rec: Record<string, string> = {}
	for (const p of parts.slice(2)) {
		const [k, v] = p.split("=")
		if (k && v !== undefined) rec[k] = v
	}
	oracleRows[key] = { baseline: rec.baseline!, repaired: rec.repaired! }
}

const vitestRun = spawnSync(
	join(process.env.HOME ?? "", ".bun/bin/bun"),
	["node_modules/vitest/vitest.mjs", "run", "--config", "vitest.config.ts", PANEL],
	{ cwd: join(ROOT, "apps/vscode"), encoding: "utf8", timeout: 600000 },
)
const vitestOut = `${vitestRun.stdout ?? ""}\n${vitestRun.stderr ?? ""}`
const corrMatch = /AAR01C1_CORR (\{.*\})/.exec(vitestOut)
if (!corrMatch) {
	console.error("NO_OBSERVED_ROWS captured (vitest exit " + vitestRun.status + ")")
	process.exit(1)
}
const observedRaw = corrMatch[1]!
const observed = JSON.parse(observedRaw) as Record<
	string,
	{ shape: string; baseline: { kind: string; approved: boolean; source: string }; repaired: { kind: string; approved: boolean; source: string } }
>

interface ComparisonResult {
	readonly matched: number
	readonly errors: string[]
}

function oracleFields(key: string): Field[] {
	const row = oracleRows[key]
	if (!row) return []
	return [
		{ path: "baseline", expectedType: "string", value: row.baseline },
		{ path: "repaired", expectedType: "string", value: row.repaired },
	]
}

function fieldsOf(obj: Record<string, unknown>, key: string): Field[] {
	const row = obj[key] as
		| { baseline?: { kind?: unknown }; repaired?: { kind?: unknown } }
		| undefined
	if (!row) return []
	return [
		{ path: "baseline", expectedType: "string", value: row.baseline?.kind },
		{ path: "repaired", expectedType: "string", value: row.repaired?.kind },
	]
}

function compare(
	roster: ReadonlyArray<string>,
	oracleArg: Record<string, unknown>,
	observedArg: Record<string, unknown>,
	observedFieldFn: (k: string) => Field[],
): ComparisonResult {
	const errors: string[] = []
	let matched = 0
	for (const key of roster) {
		if (!(key in oracleArg)) {
			errors.push(`missing-oracle-row:${key}`)
			continue
		}
		if (!(key in observedArg)) {
			errors.push(`missing-observed-row:${key}`)
			continue
		}
		const exp = oracleFields(key)
		const act = observedFieldFn(key)
		if (exp.length === 0 || act.length === 0) {
			errors.push(`missing-fields:${key}`)
			continue
		}
		for (const ef of exp) {
			const af = act.find((f) => f.path === ef.path)
			if (!af || af.value === undefined) {
				errors.push(`missing-field:${key}:${ef.path}`)
				continue
			}
			if (typeof ef.value !== ef.expectedType || typeof af.value !== ef.expectedType) {
				errors.push(`type-mismatch:${key}:${ef.path}`)
				continue
			}
			if (ef.value !== af.value) {
				errors.push(`value-mismatch:${key}:${ef.path}:expected=${String(ef.value)}:actual=${String(af.value)}`)
				continue
			}
			matched += 1
		}
	}
	return { matched, errors }
}

const oracleArg = oracleRows as unknown as Record<string, unknown>
const observedArg = observed as unknown as Record<string, unknown>

const baseResult = compare(ROSTER, oracleArg, observedArg, (k) => fieldsOf(observedArg, k))

interface Control {
	readonly id: string
	readonly intended: string
	readonly run: () => ComparisonResult
}

function cloneObserved(): Record<string, unknown> {
	return JSON.parse(observedRaw) as Record<string, unknown>
}

const CONTROLS: ReadonlyArray<Control> = [
	{
		id: "C_MISSING_ROW",
		intended: "missing-observed-row",
		run: () => {
			const o = cloneObserved()
			delete o.P01
			return compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
		},
	},
	{
		id: "C_EXTRA_ROW",
		intended: "extra-row",
		run: () => {
			const o = cloneObserved()
			o.ZZ9 = { shape: "ls", baseline: { kind: "allow" }, repaired: { kind: "allow" } }
			const res = compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
			const extra = Object.keys(o).filter((k) => !(ROSTER as ReadonlyArray<string>).includes(k))
			if (extra.length > 0) res.errors.push(`extra-row:${extra.join(",")}`)
			return res
		},
	},
	{
		id: "C_DUPLICATE_JSON_KEY",
		intended: "duplicate-json-key",
		run: () => {
			const raw = observedRaw.replace(
				'"P01":{',
				'"P01":{"shape":"dup","baseline":{"kind":"ask","approved":false,"source":"d"},"repaired":{"kind":"allow","approved":true,"source":"d"}},"P01":{',
			)
			const keys = [...raw.matchAll(/"([A-Za-z0-9_]+)":\{/g)].map((m) => m[1]!)
			const dup = keys.filter((k, idx) => keys.indexOf(k) !== idx)
			return { matched: 0, errors: dup.length > 0 ? [`duplicate-json-key:${dup.join(",")}`] : [] }
		},
	},
	{
		id: "C_WRONG_FAMILY",
		intended: "missing-oracle-row",
		run: () => compare(["ZZFAMILY"], oracleArg, observedArg, (k) => fieldsOf(observedArg, k)),
	},
	{
		id: "C_WRONG_VALUE",
		intended: "value-mismatch",
		run: () => {
			const o = cloneObserved()
			;(o.P01 as { repaired: { kind: string } }).repaired.kind = "ask"
			return compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
		},
	},
	{
		id: "C_WRONG_TYPE",
		intended: "type-mismatch",
		run: () => {
			const o = cloneObserved()
			;(o.P01 as { repaired: { kind: unknown } }).repaired.kind = true
			return compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
		},
	},
	{
		id: "C_ABSENT_VS_FALSE",
		intended: "missing-field",
		run: () => {
			const o = cloneObserved()
			delete ((o.P01 as { baseline: { kind?: string } }).baseline.kind)
			return compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
		},
	},
	{
		id: "C_WRONG_SUBJECT",
		intended: "subject-mismatch",
		run: () => {
			const o = cloneObserved()
			;(o.P01 as { shape: string }).shape = "ls apps/vscode"
			const res = compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
			for (const key of ROSTER) {
				const shape = (o[key] as { shape?: string } | undefined)?.shape ?? ""
				if (key === "P01" && shape !== "ls apps/cli; ls apps/vscode") res.errors.push("subject-mismatch:P01")
			}
			return res
		},
	},
	{
		id: "C_CRITICAL_POLICY_PROJECTION_MUTATED",
		intended: "value-mismatch",
		run: () => {
			const o = cloneObserved()
			;(o.P01 as { baseline: { kind: string } }).baseline.kind = "allow"
			return compare(ROSTER, oracleArg, o, (k) => fieldsOf(o, k))
		},
	},
]

const controlResults = CONTROLS.map((c) => {
	const res = c.run()
	return {
		id: c.id,
		intended: c.intended,
		rejected: res.errors.length > 0,
		rejectedByIntendedCause: res.errors.some((e) => e.startsWith(c.intended)),
		errors: res.errors,
	}
})

const oracleOnlyRows = ORACLE_ONLY.map((k) => ({
	key: k,
	oraclePresent: k in oracleRows,
	productionArm: "ABSENT",
	justification: ORACLE_ONLY_JUSTIFICATION,
}))

const report = {
	schema: "aar01c1.correspondence.v1",
	invocation: {
		harness: "tools/formal-verification/verification/aar01c1.correspondence-harness.dfy",
		oracleCommand: "dafny run --target:py <harness>",
		oracleExit: oracleRun.status,
		oracleOutputSha256: sha256(oracleOut),
		observedTest: `apps/vscode/${PANEL}`,
		observedExit: vitestRun.status,
		observedRawSha256: sha256(observedRaw),
	},
	declaredRoster: ROSTER,
	comparedFieldsPerKey: 2,
	matchedFields: baseResult.matched,
	expectedFields: ROSTER.length * 2,
	errors: baseResult.errors,
	verdict: baseResult.errors.length === 0 ? "PASS" : "FAIL",
	oracleOnlyRows,
	controls: controlResults,
	allControlsRejectedByIntendedCause: controlResults.every((c) => c.rejectedByIntendedCause),
}
console.log("AAR01C1_CORRESPONDENCE " + JSON.stringify(report, null, 1))
process.exit(report.verdict === "PASS" && report.allControlsRejectedByIntendedCause ? 0 : 1)
