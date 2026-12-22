// ACT-CLINEMM-AA-05-10-REPOSITORY-INSPECTION-WORKFLOW-QUALIFICATION-01
//
// OBSERVED-ROW PRODUCER for the executed correspondence comparator.
//
// Runs the REAL production operation
// (apps/vscode/src/sdk/structured-data-inspection.ts + its tool entry point)
// on INERT fixture text and emits observed rows JSON. Nothing is executed as a
// shell payload; no filesystem path, network or subprocess is touched — the
// operation under observation is itself pure.
//
// Usage:
//   bun tools/formal-verification/verification/aa0510.correspondence-observe.ts [out.json]
import { writeFileSync } from "node:fs"
import { runStructuredDataInspection } from "../../../apps/vscode/src/sdk/structured-data-inspection"
import { runStructuredDataInspectionToolRequest } from "../../../apps/vscode/src/sdk/structured-data-inspection-tool"

/** INERT fixture document (the same shape family as the J04/J06/J07 intents). */
const SIDECAR = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING", note: "a".repeat(80) },
		{ id: "row.beta", state: "STATIC_REVIEWED", note: "b".repeat(80) },
		{ id: "row.gamma", state: "PENDING", note: "c".repeat(80) },
	],
	epoch: { cohorts: { A: 3, B: 4 }, selectableProfiles: ["stable", "dogfood"] },
})

const WIDE = JSON.stringify(
	Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${String(i).padStart(3, "0")}`, i])),
)

const BUDGET = 4096

interface ObservedRow {
	id: string
	status: string
	truncated: boolean
	carriesData: boolean
	emittedChars: number
	emittedCharsLeqBudget: boolean
	dataScope: string
	reason: string
}

function row(id: string, result: ReturnType<typeof runStructuredDataInspection>): ObservedRow {
	const carriesData = result.status === "complete" || result.status === "truncated"
	return {
		id,
		status: result.status,
		truncated: result.truncated,
		carriesData,
		emittedChars: result.emittedChars,
		emittedCharsLeqBudget: result.emittedChars <= BUDGET,
		dataScope: result.dataScope,
		reason: result.reason,
	}
}

const rows: ObservedRow[] = []

// --- positive rows (the selected J04 / J06 / J07 families) ---
rows.push(row("J04-SHAPE", runStructuredDataInspection({ operationId: "obs-j04-shape", content: SIDECAR, mode: "shape" })))
rows.push(
	row("J04-COUNT", runStructuredDataInspection({ operationId: "obs-j04-count", content: SIDECAR, mode: "count", location: ["rows"] })),
)
rows.push(
	row(
		"J06-EXCERPT",
		runStructuredDataInspection({ operationId: "obs-j06", content: SIDECAR, mode: "excerpt", location: ["epoch"] }),
	),
)
rows.push(
	row(
		"J07-RECORD",
		runStructuredDataInspection({
			operationId: "obs-j07",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "id", value: "row.beta" },
		}),
	),
)

// --- negative controls ---
rows.push(
	row("N-MALFORMED", runStructuredDataInspection({ operationId: "obs-n-malformed", content: '{"act_id": "trunc', mode: "excerpt" })),
)
rows.push(
	row(
		"N-MISSING-LOCATION",
		runStructuredDataInspection({ operationId: "obs-n-miss-loc", content: SIDECAR, mode: "count", location: ["rows", 99] }),
	),
)
rows.push(
	row(
		"N-MISSING-FIELD",
		runStructuredDataInspection({ operationId: "obs-n-miss-field", content: SIDECAR, mode: "select", fields: ["act_id"] }),
	),
)
rows.push(
	row(
		"N-AMBIGUOUS",
		runStructuredDataInspection({
			operationId: "obs-n-amb",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "state", value: "PENDING" },
		}),
	),
)
rows.push(
	row(
		"N-RECORD-ABSENT",
		runStructuredDataInspection({
			operationId: "obs-n-absent",
			content: SIDECAR,
			mode: "record",
			location: ["rows"],
			match: { field: "id", value: "row.omega" },
		}),
	),
)
rows.push(
	row(
		"N-TRUNCATED",
		runStructuredDataInspection(
			{ operationId: "obs-n-trunc", content: SIDECAR, mode: "excerpt", location: ["rows", 0, "note"] },
			{
				maxInputChars: 262_144,
				maxOutputChars: 24,
				maxSelectedFields: 32,
				maxLocationDepth: 12,
				maxRecordScan: 4_096,
			},
		),
	),
)
rows.push(row("N-WIDE-KEYS", runStructuredDataInspection({ operationId: "obs-n-wide", content: WIDE, mode: "shape" })))
rows.push(
	row(
		"N-KIND-UNSUPPORTED",
		runStructuredDataInspection({
			operationId: "obs-n-kind",
			content: SIDECAR,
			mode: "record",
			location: ["epoch"],
			match: { field: "id", value: "x" },
		}),
	),
)
rows.push(
	row(
		"N-OVER-IN-BUDGET",
		runStructuredDataInspection(
			{ operationId: "obs-n-budget", content: SIDECAR, mode: "count" },
			{ maxInputChars: 16, maxOutputChars: 4_096, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		),
	),
)
rows.push(
	row(
		"N-FORBIDDEN-FIELD",
		runStructuredDataInspectionToolRequest({
			operationId: "obs-n-forbidden",
			content: SIDECAR,
			mode: "shape",
			path: "/etc/passwd",
		}),
	),
)

const out = process.argv[2] ?? "/tmp/aa0510-observed-rows.json"
writeFileSync(out, JSON.stringify({ budget: BUDGET, rows }, null, 2), "utf8")
console.log(`wrote ${rows.length} observed rows to ${out}`)
