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
		// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W1).
		//
		// RESTORED INVARIANT. W3 lets the model express completion ONCE and have
		// the host compose the existing request + settlement + attestation. That
		// composition expresses an ENGINEERING INTENT; it cannot manufacture a
		// PREREQUISITE. A parent-completion claim must still consult the
		// authoritative child-obligation contract, so the root may not commit an
		// attestation while its mandatory machine-verifiable child is outstanding.
		// The terminal gate holding the ledger open is NOT a substitute for
		// refusing the premature parent attestation itself.
		expect(String(completion.disposition)).not.toBe("committed")
		expect(committedItem(binding, "root").state).not.toBe("attested")
		expect(committedItem(binding, "root").attestations).toHaveLength(0)
		expect(committedItem(binding, "impl").assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		expect(committedItem(binding, "impl").state).not.toBe("verified")
		expect(committedItem(binding, "impl").state).not.toBe("attested")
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

/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W1).
 *
 * PARENT ASSURANCE CONSERVATION MATRIX.
 *
 * The composed single-intent completion (W3 of the predecessor ACT) must not
 * weaken the parent-completion prerequisite. This matrix drives the REAL
 * tool → coordinator → compiled kernel seam through every reachable lifecycle
 * shape of a semantic parent that has a mandatory machine-verifiable child, and
 * records the ACTUAL parent state, tool disposition, attestation records,
 * receipts, pending request and durable terminal status.
 *
 * Predecessor defect: the adapter consulted unresolved children only when the
 * parent's state was `decomposed`. The kernel sets a NON-root container to
 * `Decomposed` but leaves the ROOT parent `InProgress` after a breakdown, so the
 * root path skipped the check entirely and committed a parent attestation while
 * a mandatory child was outstanding.
 */
describe("W1 — parent assurance conservation matrix", () => {
	interface ParentFixture {
		readonly binding: TaskWorkLedgerSessionBinding
		readonly root: string
		readonly childArtifact: string
	}

	/**
	 * A semantic ROOT with one mandatory machine-verifiable child. After the
	 * breakdown the root is `in_progress` and the child is `pending`.
	 */
	async function rootWithOutstandingChild(label: string): Promise<ParentFixture> {
		const { binding, root } = await openLedger(label, {
			completionCondition: "The engineering report is complete and accurate",
		})
		const childArtifact = path.join(root, "child-artifact.txt")
		const breakdown = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "child",
					title: "Produce the child artifact",
					verificationCondition: `exists:${childArtifact}`,
					// The model asks for a weaker class; the HOST must keep it strict.
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})
		expect(breakdown.ok).toBe(true)
		expect(committedItem(binding, "child").assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		expect(committedItem(binding, "child").state).toBe("pending")
		return { binding, root, childArtifact }
	}

	function resolvableEvidence(root: string, name: string): string {
		const file = path.join(root, name)
		fs.writeFileSync(file, "# Evidence\n")
		return file
	}

	function rootAttestInput(
		binding: TaskWorkLedgerSessionBinding,
		attestationId: string,
		evidenceRefs: string[],
	): Record<string, unknown> {
		return {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "root",
			attestationId,
			account: "Everything the task promised has been delivered.",
			evidenceRefs,
		}
	}

	test("arm 1 — parent in_progress with an unresolved mandatory child: the parent attestation is REFUSED and nothing opens", async () => {
		const { binding, root } = await rootWithOutstandingChild("matrix-in-progress")
		// The kernel leaves the ROOT parent InProgress after a breakdown. This is
		// the exact lifecycle shape the predecessor adapter skipped.
		expect(committedItem(binding, "root").state).toBe("in_progress")
		const evidence = resolvableEvidence(root, "report.md")

		const attest = await invokeTool(binding, rootAttestInput(binding, "att-root-in-progress", [evidence]))

		expect(String(attest.disposition)).toBe("refused")
		expect(String(attest.reason)).toMatch(/^unresolved_children:root/)
		expect(attest.blockedItem).toBe("root")
		expect(attest.blockedBy).toEqual(["child"])

		const rootItem = committedItem(binding, "root")
		expect(rootItem.state).toBe("in_progress")
		expect(rootItem.attestations).toHaveLength(0)
		expect(rootItem.receipts).toHaveLength(0)
		expect(rootItem.pendingRequestRevision).toBeNull()
		expect(binding.coordinator.model().status.kind).not.toBe("completed")
		// No host verification was composed for the blocked parent.
		expect(committedItem(binding, "child").state).toBe("pending")
	})

	test("arm 2 — non-root parent decomposed with an unresolved grandchild: refused, and the child obligation stays mandatory", async () => {
		const { binding, root } = await openLedger("matrix-decomposed", {
			completionCondition: "The engineering report is complete and accurate",
		})
		const leafArtifact = path.join(root, "leaf-artifact.txt")
		const containerEvidence = path.join(root, "container.md")
		fs.writeFileSync(containerEvidence, "# Container\n")

		const first = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "container",
					title: "Complete the container work",
					verificationCondition: "The container work is complete",
				},
			],
		})
		expect(first.ok).toBe(true)
		const second = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "container",
			items: [
				{
					itemId: "leaf",
					title: "Produce the leaf artifact",
					verificationCondition: `exists:${leafArtifact}`,
					assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				},
			],
		})
		expect(second.ok).toBe(true)
		expect(committedItem(binding, "container").state).toBe("decomposed")
		expect(committedItem(binding, "leaf").state).toBe("pending")

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "container",
			attestationId: "att-container",
			account: "The container work is complete.",
			evidenceRefs: [containerEvidence],
		})

		expect(String(attest.disposition)).toBe("refused")
		expect(String(attest.reason)).toMatch(/^unresolved_children:container/)
		expect(attest.blockedBy).toEqual(["leaf"])

		const container = committedItem(binding, "container")
		expect(container.state).toBe("decomposed")
		expect(container.attestations).toHaveLength(0)
		expect(container.receipts).toHaveLength(0)
		expect(container.pendingRequestRevision).toBeNull()
		expect(committedItem(binding, "leaf").state).toBe("pending")
		expect(binding.coordinator.model().status.kind).not.toBe("completed")
	})

	test("arm 3 — an ALREADY-OPEN parent verification request does not launder an unresolved child", async () => {
		const { binding, root } = await rootWithOutstandingChild("matrix-existing-request")
		const evidence = resolvableEvidence(root, "report.md")

		// Reach the state through a VALID production transition: the model asks the
		// host to verify the semantic root condition first. The host answers
		// `unavailable`, which opens the attestation window.
		const request = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "root",
		})
		expect(request.ok).toBe(true)
		const opened = committedItem(binding, "root")
		expect(opened.state).toBe("awaiting_verification")
		expect(opened.pendingRequestRevision).not.toBeNull()
		expect(committedItem(binding, "child").state).toBe("pending")

		const attest = await invokeTool(binding, rootAttestInput(binding, "att-root-open-request", [evidence]))

		// The open request makes the attestation ADMISSIBLE to the kernel; it does
		// not make the parent's outstanding child disappear. The refusal must name
		// the real blocker, and the request must remain open (not consumed).
		expect(String(attest.disposition)).toBe("refused")
		expect(String(attest.reason)).toMatch(/^unresolved_children:root/)
		expect(attest.blockedBy).toEqual(["child"])

		const rootItem = committedItem(binding, "root")
		expect(rootItem.state).toBe("awaiting_verification")
		expect(rootItem.attestations).toHaveLength(0)
		expect(rootItem.pendingRequestRevision).toBe(opened.pendingRequestRevision)
		expect(binding.coordinator.model().status.kind).not.toBe("completed")
	})

	test("arm 4 — every mandatory child truthfully resolved: the parent completes and the machine child stays host-verified", async () => {
		const { binding, root, childArtifact } = await rootWithOutstandingChild("matrix-resolved")
		const evidence = resolvableEvidence(root, "report.md")

		// The machine-checkable condition is now genuinely true; ONLY the host may
		// disposition it.
		fs.writeFileSync(childArtifact, "artifact\n")
		const verifyChild = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "child",
		})
		expect(verifyChild.ok).toBe(true)
		const verifiedChild = committedItem(binding, "child")
		expect(verifiedChild.state).toBe("verified")
		expect(verifiedChild.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		expect(verifiedChild.attestations).toHaveLength(0)
		expect(verifiedChild.receipts.length).toBeGreaterThan(0)
		expect(verifiedChild.receipts.every((receipt) => receipt.source === "host_observation")).toBe(true)

		const attest = await invokeTool(binding, rootAttestInput(binding, "att-root-resolved", [evidence]))

		// With the child dispositioned by the host, the composed intent is admissible.
		expect(String(attest.disposition)).toBe("committed")
		const rootItem = committedItem(binding, "root")
		expect(rootItem.state).toBe("attested")
		expect(rootItem.attestations).toHaveLength(1)
		expect(rootItem.pendingRequestRevision).toBeNull()
		// The child was NOT re-dispositioned by the parent's attestation.
		expect(committedItem(binding, "child").state).toBe("verified")
		expect(committedItem(binding, "child").attestations).toHaveLength(0)
		expect(binding.projection().mandatoryOutstanding).toEqual([])

		// The terminal gate is a SEPARATE kernel transition (session-host invokes
		// `coordinator.evaluateCompletion()` at the runtime's terminal boundary).
		// With every prerequisite satisfied it authorizes completion; the ledger
		// becomes terminally `completed` rather than staying active.
		const completion = await binding.coordinator.evaluateCompletion()
		expect(completion.kind).toBe("committed")
		const terminal = binding.coordinator.model().status
		expect(terminal.kind).toBe("terminal")
		expect(terminal.disposition).toBe("completed")
		expect(terminal.reason).toBe("parent_completion_authorized")
		expect(binding.projection().terminal).toBe("completed")
	})
})

/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W3).
 *
 * BOUNDED REFUSAL DIAGNOSTIC. A blocked obligation cannot be attested, so a
 * refusal that tells the model to "resend attest_completion" prescribes an
 * identical inadmissible retry. It must name the blocker instead.
 */
describe("W3 — blocked-item attestation refusal", () => {
	test("names the actual blocker instead of prescribing an identical retry", async () => {
		const { binding, root } = await openLedger("blocked-attest", {
			completionCondition: "The engineering report is complete and accurate",
		})
		const evidence = path.join(root, "notes.md")
		fs.writeFileSync(evidence, "# Notes\n")
		await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			parentItemId: "root",
			items: [
				{
					itemId: "docs",
					title: "Document the approach",
					verificationCondition: "The documentation explains the approach",
				},
			],
		})
		expect(committedItem(binding, "docs").assuranceRequirement).toBe(TWL_ASSURANCE_SEMANTIC_ATTESTATION)

		const blocked = await invokeTool(binding, {
			operation: "report_blocker",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
			blockers: ["upstream-contract"],
		})
		expect(blocked.ok).toBe(true)
		expect(committedItem(binding, "docs").state).toBe("blocked")

		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "docs",
			attestationId: "att-blocked",
			account: "The documentation explains the approach.",
			evidenceRefs: [evidence],
		})

		expect(String(attest.disposition)).toBe("refused")
		expect(String(attest.reason)).toMatch(/^attestation_without_request:docs/)
		expect(attest.blockedItem).toBe("docs")
		expect(attest.blockedBy).toContain("upstream-contract")
		expect(String(attest.nextStep)).toMatch(/blocked/i)
		expect(String(attest.nextStep)).not.toMatch(/Resend attest_completion/)
		expect(committedItem(binding, "docs").state).toBe("blocked")
		expect(committedItem(binding, "docs").attestations).toHaveLength(0)
	})
})
