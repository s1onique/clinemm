/**
 * ACT-CLINEMM-AA-05-34-C4 — STRICT TYPED CORRESPONDENCE COMPARATOR (W4).
 *
 * Runs the COMPILED Dafny oracle harness itself (no hand-written expected JSON),
 * parses its rows STRICTLY, checks exact key/field totality over the DECLARED
 * roster, and applies NAMED NEGATIVE CONTROLS that must each be rejected for
 * their intended cause.
 *
 * Honesty boundary: the independently captured RUNTIME row set for the full
 * D/N/E panel does NOT exist yet. With no runtime row set the comparator reports
 * the comparison as NOT_COLLECTED and still evaluates oracle totality + control
 * sensitivity. It never invents a runtime row.
 */
import { spawnSync } from "node:child_process"

const HARNESS = "tools/formal-verification/verification/aa0534c4.correspondence-harness.dfy"
const DAFNY = "/run/current-system/sw/bin/dafny"
const PREFIX = "AA0534C4_W4"

/** DECLARED finite key roster (47 keys) — never inferred from the output. */
const DECLARED_KEYS: readonly string[] = [
	"D01", "D02", "D03", "D04", "D05", "D06", "D07",
	"N01", "N02", "N03", "N04", "N05a", "N05b", "N05c", "N05d", "N05e", "N06",
	"N07a", "N07b", "N08", "N09a", "N09b", "N10a", "N10b", "N11a", "N11b", "N11c",
	"N12", "N13", "N14", "N15", "N16",
	"E01", "E01_BASELINE", "E02", "E03", "E03b", "E04a", "E04b", "E05a", "E05b",
	"E05c", "E06a", "E06b", "E07", "E08", "E09",
]

type FieldKind = "bool" | "count" | "token" | "text"
const FIELD_KINDS: Readonly<Record<string, FieldKind>> = {
	readiness: "token",
	repeated_readiness: "token",
	reason: "token",
	outcome: "token",
	catalogued: "bool",
	shell: "bool",
	launch_allowed: "bool",
	old_five_inherited: "bool",
	roster_includes_dafny: "bool",
	roster_equals_catalog: "bool",
	roster_equals_old_five: "bool",
	old_five_grant_start_allowed: "bool",
	old_five_roster_start_allowed: "bool",
	model_request_start_allowed: "bool",
	readiness_derived_start_allowed: "bool",
	nonfixed_argv_allowed: "bool",
	shell_allowed: "bool",
	arbitrary_path_allowed: "bool",
	status_read_trigger_launches: "bool",
	activation_trigger_launches: "bool",
	status_read_start_allowed: "bool",
	activation_start_allowed: "bool",
	authorised_starts_le_one: "bool",
	refused_starts_le_one: "bool",
	absent: "bool",
	unavailable: "bool",
	invalid: "bool",
	empty_binding: "bool",
	attempts: "count",
	starts: "count",
	catalog_size: "count",
	roster_size: "count",
	authority_from_known_available: "count",
	authority_from_unknown: "count",
	diagnostic_grants: "count",
	refused_attempts: "count",
	refused_starts: "count",
	probe_starts: "count",
	bounded_reads: "count",
	argv: "text",
	mutation: "text",
	arm: "text",
}

interface Row {
	key: string
	fields: Map<string, string>
}

const BOOL_VALUES = new Set(["true", "false"])
const COUNT_VALUES = new Set(["0", "1", "2+"])

function parseRows(text: string): { rows: Row[]; faults: string[] } {
	const rows: Row[] = []
	const faults: string[] = []
	const seenKeys = new Set<string>()
	const lines = text.split("\n").filter((line) => line.startsWith(`${PREFIX}|`))
	for (const line of lines) {
		const parts = line.split("|")
		if (parts.length < 3) {
			faults.push(`MALFORMED_ROW:${line.slice(0, 40)}`)
			continue
		}
		const key = parts[1]
		if (key === undefined || key.length === 0) {
			faults.push("EMPTY_KEY")
			continue
		}
		if (seenKeys.has(key)) faults.push(`DUPLICATE_KEY:${key}`)
		seenKeys.add(key)
		const fields = new Map<string, string>()
		for (const segment of parts.slice(2)) {
			const index = segment.indexOf("=")
			if (index <= 0) {
				faults.push(`MALFORMED_PROPERTY:${key}:${segment}`)
				continue
			}
			const name = segment.slice(0, index)
			const value = segment.slice(index + 1)
			if (fields.has(name)) faults.push(`DUPLICATE_FIELD:${key}:${name}`)
			if (value.length === 0) faults.push(`ABSENT_VALUE:${key}:${name}`)
			const kind = FIELD_KINDS[name]
			if (kind === undefined) {
				faults.push(`UNDECLARED_FIELD:${key}:${name}`)
				continue
			}
			if (kind === "bool" && !BOOL_VALUES.has(value)) {
				faults.push(`WRONG_TYPE_BOOL:${key}:${name}:${value}`)
			}
			if (kind === "count" && !COUNT_VALUES.has(value)) {
				faults.push(`WRONG_TYPE_COUNT:${key}:${name}:${value}`)
			}
			fields.set(name, value)
		}
		rows.push({ key, fields })
	}
	return { rows, faults }
}

function checkTotality(rows: Row[]): string[] {
	const faults: string[] = []
	const present = new Set(rows.map((row) => row.key))
	for (const key of DECLARED_KEYS) {
		if (!present.has(key)) faults.push(`MISSING_KEY:${key}`)
	}
	for (const key of present) {
		if (!DECLARED_KEYS.includes(key)) faults.push(`UNEXPECTED_KEY:${key}`)
	}
	return faults
}

function runOracle(): string {
	const result = spawnSync(DAFNY, ["run", "--target:py", HARNESS], { encoding: "utf8" })
	return `${result.stdout ?? ""}${result.stderr ?? ""}`
}

const NEGATIVE_CONTROLS: ReadonlyArray<{
	id: string
	mutate: (text: string) => string
	intendedCause: string
}> = [
	{
		id: "C01_readiness_flip",
		mutate: (t) => t.replace("E01|readiness=KNOWN_AVAILABLE", "E01|readiness=UNKNOWN"),
		intendedCause: "KNOWN_AVAILABLE to UNKNOWN drift on a ready row",
	},
	{
		id: "C02_duplicate_row",
		mutate: (t) => `${t}\nAA0534C4_W4|E01|readiness=KNOWN_AVAILABLE|reason=NONE|attempts=0|starts=0`,
		intendedCause: "identical duplicate row in the same envelope",
	},
	{
		id: "C03_conflicting_duplicate",
		mutate: (t) => `${t}\nAA0534C4_W4|E02|readiness=KNOWN_AVAILABLE|reason=NONE|attempts=0|starts=0`,
		intendedCause: "conflicting duplicate row for an already-present key",
	},
	{
		id: "C04_missing_row",
		mutate: (t) =>
			t
				.split("\n")
				.filter((line) => !line.startsWith("AA0534C4_W4|E08|"))
				.join("\n"),
		intendedCause: "omitted required key breaks exact totality",
	},
	{
		id: "C05_bool_as_int",
		mutate: (t) => t.replace("D01|catalogued=true", "D01|catalogued=1"),
		intendedCause: "boolean vs integer coercion",
	},
	{
		id: "C06_absent_value",
		mutate: (t) => t.replace("E01|readiness=KNOWN_AVAILABLE", "E01|readiness="),
		intendedCause: "absent value must not read as false or zero",
	},
	{
		id: "C07_count_as_bool",
		mutate: (t) => t.replace("N15|refused_attempts=0", "N15|refused_attempts=false"),
		intendedCause: "count field carrying a boolean token",
	},
	{
		id: "C08_undeclared_field",
		mutate: (t) => t.replace("D06|catalogued=true", "D06|catalogued=true|invented=yes"),
		intendedCause: "undeclared field rejected",
	},
	{
		id: "C09_malformed_property",
		mutate: (t) => t.replace("E09|readiness=KNOWN_UNAVAILABLE", "E09|readinessKNOWN_UNAVAILABLE"),
		intendedCause: "malformed property without a separator",
	},
	{
		id: "C10_unexpected_key",
		mutate: (t) => `${t}\nAA0534C4_W4|Z99|readiness=UNKNOWN|reason=NONE|attempts=0|starts=0`,
		intendedCause: "undeclared key rejected",
	},
]

function main(): void {
	const oracleText = runOracle()
	const base = parseRows(oracleText)
	const baseTotality = checkTotality(base.rows)
	const allFaults = [...base.faults, ...baseTotality]
	const observedKeys = new Set(base.rows.map((row) => row.key))

	console.log(
		JSON.stringify({
			stage: "baseline",
			oracle_rows: base.rows.length,
			declared_keys: DECLARED_KEYS.length,
			faults: allFaults,
			verdict: allFaults.length === 0 ? "TOTALITY_OK" : "TOTALITY_FAILED",
		}),
	)

	const controlResults: Array<Record<string, unknown>> = []
	for (const control of NEGATIVE_CONTROLS) {
		const parsed = parseRows(control.mutate(oracleText))
		const faults = [...parsed.faults, ...checkTotality(parsed.rows)]
		controlResults.push({
			control: control.id,
			intendedCause: control.intendedCause,
			rejected: faults.length > 0,
			faults: faults.slice(0, 4),
		})
	}
	const rejectedCount = controlResults.filter((entry) => entry.rejected === true).length
	console.log(
		JSON.stringify({
			stage: "controls",
			controls: controlResults.length,
			rejected: rejectedCount,
			allRejected: rejectedCount === controlResults.length,
			detail: controlResults,
		}),
	)
	console.log(
		JSON.stringify({
			stage: "runtime_comparison",
			verdict: "NOT_COLLECTED",
			note:
				"no independently captured runtime D/N/E row set exists for this panel; the " +
				"comparator will not fabricate one, so exact totality against observed runtime " +
				"rows is NOT demonstrated",
			oracle_only_key_count: observedKeys.size,
			declared_key_count: DECLARED_KEYS.length,
		}),
	)
}

main()
