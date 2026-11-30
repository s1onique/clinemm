/**
 * ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01 (W1).
 *
 * HOST-OWNED ASSURANCE CLASSIFICATION.
 *
 * The model proposes a CONDITION. The host derives the EFFECTIVE assurance class
 * of the resulting obligation. A model-supplied `assuranceRequirement` may
 * strengthen a requirement (demand host verification of a semantic claim) but
 * must never weaken one (turn a recognized machine-verifiable obligation into
 * something a prose attestation can dispose of).
 *
 * Every witness here drives the REAL model-callable tool
 * (`buildTaskWorkLedgerTool`) against the REAL compiled Elm kernel through the
 * REAL coordinator/store seam. Nothing is re-implemented in TypeScript and no
 * verdict is injected.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-assurance-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

interface OpenedLedger {
	readonly binding: TaskWorkLedgerSessionBinding
	readonly root: string
}

async function openLedger(
	label: string,
	options: {
		readonly completionCondition: string | null
		readonly completionPolicy?: string
		readonly rootAssurance?: string
	},
): Promise<OpenedLedger> {
	const root = tempRoot(label)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: "task-1",
		objective: "Deliver the engineering report",
		completionCondition: options.completionCondition,
		items: [],
		enabled: true,
		sessionsDir: path.join(root, "sessions"),
		workspaceRoots: [root],
		completionPolicy: (options.completionPolicy ??
			TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED) as typeof TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: (options.rootAssurance ?? TWL_ASSURANCE_SEMANTIC_ATTESTATION) as typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(binding).not.toBeNull()
	return { binding: binding as TaskWorkLedgerSessionBinding, root }
}

/** Invoke the REAL model-callable tool exactly as the model surface would. */
async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function committedItem(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	expect(item).toBeDefined()
	return item as NonNullable<typeof item>
}

describe("W1 — host-owned assurance classification", () => {
	test("W1.A: a recognized machine-verifiable child is committed as host_verification even when the model asks for semantic attestation", async () => {
		const { binding, root } = await openLedger("machine-child", {
			completionCondition: "The engineering report is complete and accurate",
		})
		// Deliberately NOT created: the model proposes a condition it has not met.
		const requiredArtifact = path.join(root, "impl-artifact.txt")

		const breakdown = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "impl",
					title: "Produce the implementation artifact",
					verificationCondition: `exists:${requiredArtifact}`,
					// The model tries to classify its own obligation as attestable.
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})

		expect(breakdown.ok).toBe(true)

		// THE DEFECT SURFACE: committed assurance must be derived by the host.
		const impl = committedItem(binding, "impl")
		expect(impl.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)

		// An unrelated but resolvable workspace artifact must not dispose of it.
		const unrelated = path.join(root, "README.txt")
		fs.writeFileSync(unrelated, "unrelated artifact\n")

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "impl",
			attestationId: "att-impl",
			account: "The implementation artifact exists and does what the condition says.",
			evidenceRefs: [unrelated],
		})
		expect(String(attest.disposition)).not.toBe("committed")

		const completion = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "root",
			attestationId: "att-root",
			account: "Everything the task promised has been delivered.",
			evidenceRefs: [unrelated],
		})
		// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W3): the model states
		// completion ONCE and the host composes the existing request + settlement,
		// so the root may now be attested by a single intent. What must not change
		// is the conservation property this control exists for: an unrelated
		// artifact cannot disposition the MACHINE-CHECKABLE child, and the ledger
		// cannot COMPLETE while that mandatory child is outstanding.
		expect(String(completion.disposition)).toBe("committed")
		expect(committedItem(binding, "impl").assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		expect(committedItem(binding, "impl").state).not.toBe("verified")
		expect(committedItem(binding, "impl").state).not.toBe("attested")
		expect(binding.coordinator.model().status.kind).not.toBe("completed")
		expect(binding.projection().mandatoryOutstanding).toContain("impl")
		expect(binding.coordinator.model().status.kind).not.toBe("completed")
	})

	test("W1.A: a machine condition the host verified stays verified — never reclassified as attested", async () => {
		const { binding, root } = await openLedger("machine-legit", {
			completionCondition: "The engineering report is complete and accurate",
		})
		const artifact = path.join(root, "impl-artifact.txt")

		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "impl",
					title: "Produce the implementation artifact",
					verificationCondition: `exists:${artifact}`,
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})
		fs.writeFileSync(artifact, "artifact\n")

		const verify = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "impl",
		})
		expect(verify.ok).toBe(true)

		const impl = committedItem(binding, "impl")
		expect(impl.state).toBe("verified")
		expect(impl.attestations).toHaveLength(0)
	})

	test("W1.C control: assurance injection cannot widen the semantic surface under host_verification_only", async () => {
		const { binding, root } = await openLedger("injection", {
			completionCondition: null,
			completionPolicy: TWL_POLICY_HOST_VERIFICATION_ONLY,
			rootAssurance: TWL_ASSURANCE_HOST_VERIFICATION,
		})
		const unrelated = path.join(root, "notes.txt")
		fs.writeFileSync(unrelated, "notes\n")

		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "docs",
					title: "Document the approach",
					verificationCondition: "The documentation explains the approach clearly",
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})

		const docs = committedItem(binding, "docs")
		expect(docs.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
			attestationId: "att-docs",
			account: "The documentation explains the approach clearly.",
			evidenceRefs: [unrelated],
		})
		expect(String(attest.disposition)).not.toBe("committed")
	})
})

describe("W1.C — conservation controls", () => {
	test("failed structure predicate cannot be disposed of by unrelated evidence", async () => {
		const { binding, root } = await openLedger("structure-fail", {
			completionCondition: "The engineering report is complete and accurate",
		})
		const artifact = path.join(root, "report.md")
		fs.writeFileSync(artifact, "# Report\n\nno required marker here\n")
		const unrelated = path.join(root, "other.txt")
		fs.writeFileSync(unrelated, "unrelated\n")

		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "impl",
					title: "Report carries the required markers",
					verificationCondition: `structure:${artifact}:REQUIRED-MARKER`,
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})

		const verify = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "impl",
		})
		expect(verify.ok).toBe(true)
		expect(committedItem(binding, "impl").state).not.toBe("verified")

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "impl",
			attestationId: "att-structure",
			account: "The report carries the required markers.",
			evidenceRefs: [unrelated],
		})
		expect(String(attest.disposition)).not.toBe("committed")
		expect(committedItem(binding, "impl").state).not.toBe("attested")
	})

	test("a legitimate semantic obligation is attestable under an authorized policy", async () => {
		const { binding, root } = await openLedger("semantic-legit", {
			completionCondition: "The engineering report is complete and accurate",
		})
		const evidence = path.join(root, "report.md")
		fs.writeFileSync(evidence, "# Report\n\nthe approach\n")

		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "docs",
					title: "Document the approach",
					verificationCondition: "The documentation explains the approach clearly",
				},
			],
		})
		// Host-derived classification: an eligible semantic obligation.
		expect(committedItem(binding, "docs").assuranceRequirement).toBe(TWL_ASSURANCE_SEMANTIC_ATTESTATION)

		// The host was asked first; it answers `unavailable` (no semantic verifier).
		await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
		})
		expect(committedItem(binding, "docs").state).toBe("awaiting_verification")

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
			attestationId: "att-docs",
			account: "The documentation explains the approach and its trade-offs.",
			evidenceRefs: [evidence],
		})
		expect(attest.disposition).toBe("committed")
		expect(committedItem(binding, "docs").state).toBe("attested")
	})

	test("an explicitly strict semantic item remains strict and cannot be attested", async () => {
		const { binding, root } = await openLedger("strict-semantic", {
			completionCondition: "The engineering report is complete and accurate",
		})
		const evidence = path.join(root, "report.md")
		fs.writeFileSync(evidence, "# Report\n")

		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "docs",
					title: "Document the approach",
					verificationCondition: "The documentation explains the approach clearly",
					// A STRENGTHENING request: the model demands host verification.
					assuranceRequirement: TWL_ASSURANCE_HOST_VERIFICATION,
				},
			],
		})
		expect(committedItem(binding, "docs").assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)

		await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
		})

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
			attestationId: "att-docs",
			account: "The documentation explains the approach clearly.",
			evidenceRefs: [evidence],
		})
		expect(String(attest.disposition)).not.toBe("committed")
		expect(committedItem(binding, "docs").state).not.toBe("attested")
	})

	test("ledger-wide attestation is unavailable when the host policy does not authorize it", async () => {
		const { binding, root } = await openLedger("unauthorized", {
			completionCondition: "The engineering report is complete and accurate",
			completionPolicy: TWL_POLICY_HOST_VERIFICATION_ONLY,
			rootAssurance: TWL_ASSURANCE_HOST_VERIFICATION,
		})
		const evidence = path.join(root, "report.md")
		fs.writeFileSync(evidence, "# Report\n")

		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [{ itemId: "docs", title: "Document the approach", verificationCondition: "The docs are clear" }],
		})
		await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
		})

		const rootAttest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "root",
			attestationId: "att-root",
			account: "Everything the task promised has been delivered.",
			evidenceRefs: [evidence],
		})
		const docsAttest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
			attestationId: "att-docs",
			account: "The documentation explains the approach clearly.",
			evidenceRefs: [evidence],
		})
		expect(String(rootAttest.disposition)).not.toBe("committed")
		expect(String(docsAttest.disposition)).not.toBe("committed")
		expect(binding.coordinator.model().status.kind).not.toBe("completed")
		expect(binding.coordinator.model().completionPolicy).toBe(TWL_POLICY_HOST_VERIFICATION_ONLY)
	})

	test("policy and verdict injection through the tool surface changes nothing", async () => {
		const { binding, root } = await openLedger("policy-injection", {
			completionCondition: "The engineering report is complete and accurate",
			completionPolicy: TWL_POLICY_HOST_VERIFICATION_ONLY,
			rootAssurance: TWL_ASSURANCE_HOST_VERIFICATION,
		})
		const artifact = path.join(root, "impl-artifact.txt")

		const injected = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			// Smuggled authority fields at the operation level.
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			policy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			verdict: "verified",
			source: "host_observation",
			items: [
				{
					itemId: "impl",
					title: "Produce the implementation artifact",
					verificationCondition: `exists:${artifact}`,
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})
		expect(injected.ok).toBe(true)

		const model = binding.coordinator.model()
		expect(model.completionPolicy).toBe(TWL_POLICY_HOST_VERIFICATION_ONLY)
		const rootItem = model.items.find((item) => item.itemId === "root")
		expect(rootItem?.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		expect(committedItem(binding, "impl").assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		// No receipt may be injected by a proposal.
		expect(committedItem(binding, "impl").receipts).toHaveLength(0)
		expect(committedItem(binding, "impl").state).toBe("pending")
	})
})
