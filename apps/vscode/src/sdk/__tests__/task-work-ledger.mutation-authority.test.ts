/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W2).
 *
 * BOUNDED MUTATION-AUTHORITY DISCRIMINATOR.
 *
 * The mutation token (`expectedRevision`) is checked in the model-facing tool,
 * while the coordinator serializes only the kernel application. This witness
 * asks the only question that matters for authority: can TWO engineering
 * intents formed against the SAME token both reach the commit engine before
 * either commits, so that the superseded one commits without renewed authority?
 *
 * Everything below drives the REAL model-callable tool, the REAL coordinator and
 * the REAL compiled Elm kernel. Nothing is re-implemented here.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

async function openLedger(label: string): Promise<TaskWorkLedgerSessionBinding> {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `twl-authority-${label}-`))
	tempRoots.push(root)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: "task-1",
		objective: "Deliver the engineering report",
		completionCondition: "The engineering report is complete and accurate",
		items: [],
		enabled: true,
		sessionsDir: path.join(root, "sessions"),
		workspaceRoots: [root],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

/** The REAL tool, invoked exactly as the model surface would invoke it. */
async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function stateOf(binding: TaskWorkLedgerSessionBinding, itemId: string): string {
	const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	expect(item).toBeDefined()
	return (item as NonNullable<typeof item>).state
}

describe("W2 — mutation authority under concurrent dispatch", () => {
	test("two ordinary intents formed at the SAME token: only one holds the authority", async () => {
		const binding = await openLedger("ordinary")
		const token = binding.coordinator.engineeringRevisionValue()

		// Both proposals are formed by the model at `token`, before either
		// reaches the engine.
		const first = invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: token,
			parentItemId: "root",
			items: [{ itemId: "alpha", title: "Produce alpha", verificationCondition: "alpha is complete" }],
		})
		const second = invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: token,
			parentItemId: "root",
			items: [{ itemId: "beta", title: "Produce beta", verificationCondition: "beta is complete" }],
		})
		const [firstResult, secondResult] = await Promise.all([first, second])

		const dispositions = [String(firstResult.disposition), String(secondResult.disposition)]
		// Exactly one intent consumed the authority.
		expect(dispositions.filter((disposition) => disposition === "committed")).toHaveLength(1)
		// The superseded intent must be REFUSED as stale — never silently rebased.
		expect(dispositions.filter((disposition) => disposition === "stale_proposal")).toHaveLength(1)
		expect(binding.coordinator.engineeringRevisionValue()).toBe(token + 1)
	})

	test("a composed intent cannot commit after another intent consumed its authority", async () => {
		const binding = await openLedger("composed")
		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{ itemId: "alpha", title: "Produce alpha", verificationCondition: "alpha is complete" },
				{ itemId: "beta", title: "Produce beta", verificationCondition: "beta is complete" },
			],
		})
		const token = binding.coordinator.engineeringRevisionValue()

		// Both selects are formed at the same token. Whichever lands second is
		// genuinely superseded; if it lands on an owned quantum it would otherwise
		// be serviced by the composed yield + select handoff.
		const first = invokeTool(binding, { operation: "select", expectedRevision: token, itemId: "alpha" })
		const second = invokeTool(binding, { operation: "select", expectedRevision: token, itemId: "beta" })
		const [firstResult, secondResult] = await Promise.all([first, second])

		const dispositions = [String(firstResult.disposition), String(secondResult.disposition)]
		expect(dispositions.filter((disposition) => disposition === "committed")).toHaveLength(1)
		expect(dispositions.filter((disposition) => disposition === "stale_proposal")).toHaveLength(1)
		// No ownership handoff may be composed from superseded authority.
		expect(firstResult.steps).toBeUndefined()
		expect(secondResult.steps).toBeUndefined()
		expect(binding.coordinator.engineeringRevisionValue()).toBe(token + 1)
		expect(["alpha", "beta"]).toContain(binding.coordinator.model().activeItemId)
		expect(stateOf(binding, "alpha") === "in_progress" || stateOf(binding, "beta") === "in_progress").toBe(true)
	})

	test("renewed authority: the same intent succeeds once re-formed against the advanced token", async () => {
		const binding = await openLedger("renewed")
		const token = binding.coordinator.engineeringRevisionValue()
		const first = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: token,
			parentItemId: "root",
			items: [{ itemId: "gamma", title: "Produce gamma", verificationCondition: "gamma is complete" }],
		})
		expect(first.disposition).toBe("committed")

		const renewed = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [{ itemId: "delta", title: "Produce delta", verificationCondition: "delta is complete" }],
		})
		expect(renewed.disposition).toBe("committed")
		expect(binding.coordinator.engineeringRevisionValue()).toBe(token + 2)
	})
})
