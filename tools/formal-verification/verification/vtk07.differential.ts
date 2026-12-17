// ACT-CLINEMM-VTK-07 — PRODUCTION-SIDE correspondence differential driver.
//
// It imports the ACTUAL production declaration `aggregateClassifications` (no
// overlay, no handwriting) and enumerates exactly the same rosters as
// `harness_vtk07.dfy`, printing the identical `inputs|outputs` line format so
// the two streams can be compared key-by-key.
//
// This is the production side ONLY. The verified executable stream is the
// compiled generated model executed by the gate from the same roster; the
// INDEPENDENT expected identities are constructed in gate/caseKeys.ts.
//
// Run with: bun tools/formal-verification/verification/vtk07.differential.ts
import {
	aggregateClassifications,
	type EditTargetClassification,
} from "../../../apps/vscode/src/sdk/editor-path-authority"

const CLASS_NAME: Record<EditTargetClassification, string> = {
	inside: "inside",
	outside: "outside",
	unavailable: "unavailable",
}

function classOfDigit(d: number): EditTargetClassification {
	return d === 0 ? "inside" : d === 1 ? "outside" : "unavailable"
}

function pow3(n: number): number {
	let p = 1
	for (let i = 0; i < n; i += 1) p *= 3
	return p
}

function seqOfIdx(n: number, idx: number): EditTargetClassification[] {
	if (n === 0) return []
	const out: EditTargetClassification[] = []
	let rest = idx
	for (let i = 0; i < n; i += 1) {
		out.push(classOfDigit(rest % 3))
		rest = Math.floor(rest / 3)
	}
	out.reverse()
	return out
}

function seqKey(cs: EditTargetClassification[]): string {
	return cs.length === 0 ? "EMPTY" : cs.map((c) => CLASS_NAME[c]).join(",")
}

function base3(i: number): EditTargetClassification {
	return i % 3 === 0 ? "inside" : i % 3 === 1 ? "outside" : "unavailable"
}

function rosterClass(kind: number, i: number, L: number): EditTargetClassification {
	switch (kind) {
		case 0:
			return "inside"
		case 1:
			return "outside"
		case 2:
			return "unavailable"
		case 3:
			return i % 2 === 0 ? "inside" : "outside"
		case 4:
			return i === 0 ? "unavailable" : "inside"
		case 5:
			return L > 0 && i === Math.floor(L / 2) ? "unavailable" : "inside"
		case 6:
			return L > 0 && i === L - 1 ? "unavailable" : "inside"
		case 7:
			return base3(i)
		default:
			return L > 0 ? base3((i * 5 + 1) % L) : "inside"
	}
}

const lines: string[] = []

lines.push("#PAIRS_TRIPLES")
for (let n = 2; n < 4; n += 1) {
	for (let idx = 0; idx < pow3(n); idx += 1) {
		const s = seqOfIdx(n, idx)
		lines.push(`${seqKey(s)}|${CLASS_NAME[aggregateClassifications(s)]}`)
	}
}

lines.push("#EXHAUSTIVE")
for (let n = 0; n < 9; n += 1) {
	for (let idx = 0; idx < pow3(n); idx += 1) {
		const s = seqOfIdx(n, idx)
		lines.push(`${seqKey(s)}|${CLASS_NAME[aggregateClassifications(s)]}`)
	}
}

lines.push("#LONG")
const LENGTHS = [9, 16, 64, 256, 1024, 4096]
for (const L of LENGTHS) {
	for (let kind = 0; kind < 9; kind += 1) {
		const s: EditTargetClassification[] = []
		for (let i = 0; i < L; i += 1) s.push(rosterClass(kind, i, L))
		lines.push(`L${L}-K${kind}|${CLASS_NAME[aggregateClassifications(s)]}`)
	}
}

process.stdout.write(`${lines.join("\n")}\n`)
