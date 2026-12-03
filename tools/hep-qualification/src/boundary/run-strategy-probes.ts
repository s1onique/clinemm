/**
 * ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01 — W2 candidate probes.
 *
 * Executes the decisive probes against the `cel-go` reference helper so the
 * strategy selection rests on MEASURED behaviour rather than on the
 * predecessor's characterisation.
 *
 * The helper binary is a build artefact of the ACT-local tooling and is not
 * a production dependency.
 */
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { mkdirSync, writeFileSync } from "node:fs"

const TOOL_ROOT = join(import.meta.dirname, "..", "..")
const BINARY = join(TOOL_ROOT, ".bin", "celeval")
const OUT = join(
	TOOL_ROOT,
	"..",
	"..",
	".factory",
	"acts",
	"ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
	"STRATEGY-PROBES.json",
)

interface Probe {
	readonly name: string
	readonly property: string
	readonly request: unknown
	readonly response: string
}

const invoke = (request: unknown): string => {
	const result = spawnSync(BINARY, [], { input: JSON.stringify(request), encoding: "utf8" })
	return (result.stdout ?? result.stderr ?? "").trim()
}

const probes: Probe[] = [
	{
		name: "cel-go-undeclared-field-untaken-branch",
		property:
			"Static rejection of undeclared field references (reference in a branch the sample input never takes)",
		request: {
			expr: 'h.measurementAvailable ? "A" : h.unknownField',
			vars: {
				h: {
					measurementAvailable: true,
					pressureHigh: true,
					experimentActive: false,
					atWorkBoundary: false,
				},
			},
			limit: 0,
		},
		response: "",
	},
	{
		name: "cel-go-undeclared-field-taken-branch",
		property: "Static rejection of undeclared field references (reference in the taken branch)",
		request: {
			expr: 'h.unknownField ? "A" : "B"',
			vars: {
				h: {
					measurementAvailable: true,
					pressureHigh: true,
					experimentActive: false,
					atWorkBoundary: false,
				},
			},
			limit: 0,
		},
		response: "",
	},
	{
		name: "cel-go-compile-recursion-bound",
		property: "Bounded compilation (pathological but source-size-admissible expression)",
		request: {
			expr: `${"(".repeat(5000)}true${")".repeat(5000)}`,
			vars: { h: {} },
			limit: 0,
		},
		response: "",
	},
	{
		name: "cel-go-cost-limit-exhaustion",
		property: "Terminable evaluation (evaluator-internal cost limit)",
		request: { expr: "h.a + h.b", vars: { h: { a: 1, b: 2 } }, limit: 1 },
		response: "",
	},
	{
		name: "cel-go-regex-is-linear",
		property:
			"Evaluation blowup vector: RE2 has no catastrophic backtracking, so the S14 vector does not exist here",
		request: { expr: 'h.t.matches("^(a+)+$")', vars: { h: { t: `${"a".repeat(40)}!` } }, limit: 0 },
		response: "",
	},
]

const measured = probes.map((probe) => ({
	...probe,
	response: invoke(probe.request),
}))

const payload = {
	act: "ACT-CLINEMM-HEP-FOUNDATION-01-CORRECTION-01",
	candidate: "cel-go@0.26.1 (ACT-local reference helper)",
	binary: existsSync(BINARY) ? BINARY : null,
	note:
		"The helper infers the type of `h` from the JSON value as map<string, dyn>, so field SELECTION on it is not statically constrained by the checker.",
	probes: measured,
}

mkdirSync(join(OUT, ".."), { recursive: true })
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`)
for (const probe of measured) {
	process.stdout.write(`${probe.name}: ${probe.response}\n`)
}
process.stdout.write(`\nwrote ${OUT}\n`)
