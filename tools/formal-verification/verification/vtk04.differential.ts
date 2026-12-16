// ACT-CLINEMM-VTK-04 — PRODUCTION-SIDE exhaustive differential driver.
//
// It imports the ACTUAL production declaration `evaluateEditAutoApproval` (no
// overlay, no handwriting) and enumerates exactly the same finite Cartesian
// product as `harness_editor_approval.dfy`, printing the identical
// `inputs|outputs` line format so the two streams can be compared byte-for-byte
// and case-key by case-key.
//
// Run with: bun tools/formal-verification/verification/vtk04.differential.ts
import {
	evaluateEditAutoApproval,
	type EditTargetClassification,
} from "../../../apps/vscode/src/sdk/editor-auto-approval-policy"

const CLASSIFICATIONS: EditTargetClassification[] = ["inside", "outside", "unavailable"]
const BOOLS = [false, true]
const lines: string[] = []

for (const editFiles of BOOLS)
	for (const editFilesExternally of BOOLS)
		for (const classification of CLASSIFICATIONS) {
			const decision = evaluateEditAutoApproval({ editFiles, editFilesExternally, classification })
			// The COMPLETE observable result: kind AND the exact reason payload.
			const observable = decision.kind === "allow" ? "allow" : `ask:${decision.reason}`
			lines.push(`${editFiles},${editFilesExternally},${classification}|${observable}`)
		}

process.stdout.write(`${lines.join("\n")}\n`)
