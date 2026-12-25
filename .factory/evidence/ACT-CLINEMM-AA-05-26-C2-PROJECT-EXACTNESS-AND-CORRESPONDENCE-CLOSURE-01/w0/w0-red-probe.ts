/**
 * ACT-CLINEMM-AA-05-26-C2 — W0 RED PROBE (temporary; not committed).
 *
 * Drives the ACTUAL registered `inspect_json` tool's `execute` entry point over
 * the seven W0 table cases and positive controls, capturing the raw result.
 */
import { createStructuredDataInspectionTool } from "./structured-data-inspection-tool"

const tool = createStructuredDataInspectionTool()

async function run(label: string, input: unknown, maxRecordScan?: number) {
	let t = tool
	if (maxRecordScan !== undefined) {
		t = createStructuredDataInspectionTool({ limits: { ...limitsFromTool(), maxRecordScan } })
	}
	const raw = (await t.execute(input, { agentId: "c2", iteration: 1 } as never)) as Record<string, unknown>
	const out = {
		label,
		status: raw.status,
		reason: raw.reason,
		truncated: raw.truncated,
		hasScanComplete: "scanComplete" in raw,
		scanComplete: raw.scanComplete,
		rosterExact: raw.rosterExact,
		fieldsComplete: raw.fieldsComplete,
		exactProjection: raw.exactProjection,

		unexpectedKeyCount: raw.unexpectedKeyCount,
		unkeyedRowCount: raw.unkeyedRowCount,
		projectedRows: raw.projectedRows,
	}
	console.log(JSON.stringify(out))
}

function limitsFromTool() {
	return {
		maxInputChars: 262_144,
		maxOutputChars: 4_096,
		maxSelectedFields: 32,
		maxLocationDepth: 12,
		maxRecordScan: 4_096,
	}
}

function project(content: string, expectedKeys: string[], fields: string[], extra: Record<string, unknown> = {}) {
	return {
		operationId: "w0",
		content,
		mode: "project" as const,
		keyField: "id",
		expectedKeys,
		fields,
		...extra,
	}
}

async function main() {
	// The seven W0 table cases.
	await run("Baseline", project(`[{"id":"A","value":"ok"}]`, ["A"], ["value"]))
	await run(
		"Extra",
		project(`[{"id":"A","value":"ok"},{"id":"B","value":"unexpected"}]`, ["A"], ["value"]),
	)
	await run("Unkeyed", project(`[{"id":"A","value":"ok"},{}]`, ["A"], ["value"]))
	await run("AbsentField", project(`[{"id":"A"}]`, ["A"], ["value"]))
	await run("NumericStringCollision", project(`[{"id":1,"value":"ok"}]`, ["1"], ["value"]))
	await run("BooleanStringCollision", project(`[{"id":true,"value":"ok"}]`, ["true"], ["value"]))
	await run("EmptyRosterWithRows", project(`[{"id":"A","value":"ok"}]`, [], ["value"]))

	// Positive controls.
	await run("Ctrl.EmptyRosterEmptyArray", project(`[]`, [], ["value"]))
	await run("Ctrl.LiteralStringOne", project(`[{"id":"1","value":"ok"}]`, ["1"], ["value"]))
	await run("Ctrl.LiteralStringTrue", project(`[{"id":"true","value":"ok"}]`, ["true"], ["value"]))
	await run("Ctrl.NullFieldPresent", project(`[{"id":"A","value":null}]`, ["A"], ["value"]))
	await run(
		"Ctrl.IncompleteScanLaterDuplicate",
		project(`[{"id":"A","value":"1"},{"id":"A","value":"2"}]`, ["A"], ["value"]),
		1,
	)
}

void main()
