// ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — Q04/Q05
// PRODUCTION-SIDE driver.
//
// Imports the ACTUAL production declarations (no overlay, no handwriting):
//   - `aggregateClassifications`        (apps/vscode/src/sdk/editor-path-authority.ts)
//   - `evaluateEditAutoApproval`        (apps/vscode/src/sdk/editor-auto-approval-policy.ts)
// and enumerates EXACTLY the same frozen Q04/Q05 rosters as
// `harness_vtk07_composition.dfy`, printing the identical `inputs|outputs` row
// format so the compiled composed model and production can be compared
// key-by-key. The INDEPENDENT expected outputs live in gate/caseKeys.ts.
//
// Run with: bun tools/formal-verification/verification/vtk07.composition.differential.ts
import { evaluateEditAutoApproval } from "../../../apps/vscode/src/sdk/editor-auto-approval-policy"
import {
	aggregateClassifications,
	type EditTargetClassification,
} from "../../../apps/vscode/src/sdk/editor-path-authority"

const CLASSES: readonly EditTargetClassification[] = ["inside", "outside", "unavailable"]

/** The 7 frozen representative Q04 sequences (mirrors `SeqOf`). */
const SEQS: readonly (readonly EditTargetClassification[])[] = [
	["inside"],
	["outside"],
	["unavailable"],
	["inside", "outside"],
	["inside", "unavailable"],
	["outside", "unavailable"],
	["inside", "outside", "unavailable"],
]

/** The 8 frozen Q05 populations (mirrors `PopOf`). */
const POPS: readonly (readonly EditTargetClassification[])[] = [
	[],
	["inside"],
	["outside"],
	["unavailable"],
	["inside", "outside"],
	["inside", "unavailable"],
	["outside", "unavailable"],
	["inside", "outside", "unavailable"],
]

function seqKey(cs: readonly EditTargetClassification[]): string {
	return cs.length === 0 ? "EMPTY" : cs.map((c) => c).join(",")
}

function reverse<T>(xs: readonly T[]): T[] {
	return [...xs].reverse()
}

function decisionName(d: ReturnType<typeof evaluateEditAutoApproval>): string {
	return d.kind === "allow" ? "allow" : `ask:${d.reason}`
}

const lines: string[] = []

// ------------------------------------------------------------- Q04 concat
lines.push("#Q04_CONCAT_NONEMPTY")
for (const a of SEQS)
	for (const b of SEQS)
		lines.push(`CONCAT_NONEMPTY:${seqKey(a)};${seqKey(b)}|${aggregateClassifications([...a, ...b])}`)

lines.push("#Q04_CONCAT_EMPTY")
for (const b of SEQS) lines.push(`CONCAT_EMPTY_LEFT:${seqKey(b)}|${aggregateClassifications([...b])}`)
for (const a of SEQS) lines.push(`CONCAT_EMPTY_RIGHT:${seqKey(a)}|${aggregateClassifications([...a])}`)
lines.push(`CONCAT_EMPTY_BOTH|${aggregateClassifications([])}`)

lines.push("#Q04_PERMUTATION")
for (const s of SEQS.slice(3))
	lines.push(`PERMUTATION:${seqKey(s)}|${aggregateClassifications(reverse(s))}`)

lines.push("#Q04_INSERT_EXISTING")
for (const s of SEQS) {
	const c = s[0]!
	lines.push(`INSERT_EXISTING:${seqKey(s)};${c}|${aggregateClassifications([c, ...s])}`)
}

lines.push("#Q04_REPEAT")
for (const s of SEQS) lines.push(`REPEAT:${seqKey(s)}|${aggregateClassifications([...s, ...s])}`)

lines.push("#Q04_APPEND_NONEMPTY")
for (const s of SEQS)
	for (const c of CLASSES)
		lines.push(`APPEND_NONEMPTY:${seqKey(s)};${c}|${aggregateClassifications([...s, c])}`)

lines.push("#Q04_REPLACE_GREATER")
const REPLACE_CASES: ReadonlyArray<{
	base: readonly EditTargetClassification[]
	index: number
	replacement: EditTargetClassification
}> = [
	{ base: ["inside"], index: 0, replacement: "outside" },
	{ base: ["inside"], index: 0, replacement: "unavailable" },
	{ base: ["outside"], index: 0, replacement: "unavailable" },
	{ base: ["inside", "outside"], index: 0, replacement: "outside" },
	{ base: ["inside", "outside"], index: 0, replacement: "unavailable" },
	{ base: ["inside", "outside", "unavailable"], index: 1, replacement: "unavailable" },
]
for (const rc of REPLACE_CASES) {
	const replaced = [...rc.base]
	replaced[rc.index] = rc.replacement
	lines.push(
		`REPLACE_GREATER:${seqKey(rc.base)}@${rc.index}->${rc.replacement}|${aggregateClassifications(replaced)}`,
	)
}

lines.push("#Q04_FALSE_LAWS")
// Join of the classification algebra (I < O < U) — the law under test, not a
// production authority.
const join = (a: EditTargetClassification, b: EditTargetClassification): EditTargetClassification =>
	a === "unavailable" || b === "unavailable" ? "unavailable" : a === "outside" || b === "outside" ? "outside" : "inside"
const rank = (c: EditTargetClassification): number => (c === "unavailable" ? 2 : c === "outside" ? 1 : 0)
for (const s of [SEQS[0]!, SEQS[1]!, SEQS[3]!]) {
	const holds = aggregateClassifications(s) === join(aggregateClassifications([]), aggregateClassifications(s))
	lines.push(`FALSE_EMPTY_IDENTITY:${seqKey(s)}|${holds ? "true" : "false"}`)
}
for (const c of ["inside", "outside"] as const) {
	const holds = rank(aggregateClassifications([c])) >= rank(aggregateClassifications([]))
	lines.push(`FALSE_EMPTY_MONOTONICITY:${c}|${holds ? "true" : "false"}`)
}

lines.push("#Q05_POLICY")
for (const editFiles of [false, true])
	for (const editFilesExternally of [false, true])
		for (const pop of POPS) {
			const aggregate = aggregateClassifications([...pop])
			const decision = evaluateEditAutoApproval({ editFiles, editFilesExternally, classification: aggregate })
			lines.push(`${editFiles},${editFilesExternally},${seqKey(pop)}|${decisionName(decision)}`)
		}

process.stdout.write(`${lines.join("\n")}\n`)
