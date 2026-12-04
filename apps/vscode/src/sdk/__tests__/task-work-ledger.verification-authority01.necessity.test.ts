/**
 * ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W4.3) — THE NECESSITY WITNESS.
 *
 * This file proves the new condition-classification restriction is
 * LOAD-BEARING: with ONLY that restriction disabled, the historical authority
 * regression reappears on the REAL production path — the compound-shaped
 * condition is admitted again, the LITERAL COMPOSITE artifact verifies it, and
 * the obligation settles `verified`.
 *
 * The restriction is disabled in a CONTROLLED TEST CONTEXT only: the reserved
 * grammar module is MOCKED in this file, so the production module itself is
 * untouched. There is NO production flag, NO environment switch and NO
 * diagnostic bypass — a reviewer can read the production source and see no way
 * to turn the restriction off at runtime.
 *
 * Everything else is the REAL seam: the real tool, the real coordinator, the
 * real compiled Elm kernel and a disposable filesystem workspace.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test, vi } from "vitest"

/**
 * Disable ONLY the compound-shape classification. Every other behaviour of the
 * grammar module — the reserved prefix, the token boundaries — is the real
 * one.
 */
vi.mock("../task-work-ledger/machine-condition-grammar", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../task-work-ledger/machine-condition-grammar")>()
	return {
		...actual,
		isCompoundMachineCondition: () => false,
	}
})

const { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } = await import(
	"../task-work-ledger/contracts"
)
const { buildTaskWorkLedgerTool } = await import("../task-work-ledger/ledger-tool")
const { openTaskWorkLedgerForSession } = await import("../task-work-ledger/session-binding")

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-auth01-necessity-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

const COMPOUND = "exists:A|exists:B|exists:C"

describe("NECESSITY — with ONLY the compound-shape restriction disabled, the historical regression reappears", () => {
	test("the compound condition is admitted again and the LITERAL COMPOSITE artifact verifies it", async () => {
		const workspace = tempRoot("ws")
		// The literal composite operand the former permissive parser used.
		fs.writeFileSync(path.join(workspace, "A|exists:B|exists:C"), "literal composite witness")
		// Every INTENDED artifact is absent.
		for (const name of ["A", "B", "C"]) expect(fs.existsSync(path.join(workspace, name))).toBe(false)

		const binding = await openTaskWorkLedgerForSession({
			sessionId: "session-necessity",
			taskId: "session-necessity",
			objective: "Prove the restriction is load-bearing",
			completionCondition: "The obligation is discharged",
			items: [],
			enabled: true,
			sessionsDir: tempRoot("sessions"),
			workspaceRoots: [workspace],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		})
		expect(binding).not.toBeNull()
		const ledger = binding!

		const tool = buildTaskWorkLedgerTool(ledger, () => true)
		const invoke = async (input: Record<string, unknown>) => {
			const raw = await tool.execute(input, {} as never)
			return Array.isArray(raw) ? raw[0] : raw
		}
		const token = () => ledger.coordinator.engineeringRevisionValue()

		// WITHOUT the restriction, the compound condition is ADMITTED again.
		const proposal = await invoke({
			operation: "propose_breakdown",
			expectedRevision: token(),
			parentItemId: "root",
			items: [{ itemId: "compound", title: "All three artifacts", verificationCondition: COMPOUND }],
		})
		expect(proposal.ok).toBe(true)

		// And the LITERAL COMPOSITE artifact verifies it — the historical
		// unauthorized verification-contract outcome.
		const verification = await invoke({
			operation: "request_verification",
			expectedRevision: token(),
			itemId: "compound",
		})
		expect(verification.ok).toBe(true)
		const child = ledger.coordinator.model().items.find((entry) => entry.itemId === "compound")
		expect(child?.state).toBe("verified")
		expect(child?.receipts.at(-1)?.verdict).toBe("verified")
	})
})
