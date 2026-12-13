/**
 * ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 (AOF-01) — W1/W3/W4.
 *
 * SEMANTIC SETTLEMENT FEASIBILITY: a legitimately authorized semantic obligation
 * must remain deterministically settleable, and must never become settleable
 * without its own authorized prerequisites.
 *
 * Uniform production seam (nothing stubbed):
 *
 *   openTaskWorkLedgerForSession   <-- the real session-open seam
 *     -> TaskWorkLedgerCoordinator <-- the real commit engine
 *        -> compiled Elm kernel    <-- the sole transition authority
 *   buildTaskWorkLedgerTool        <-- the real model-facing tool
 *
 * EVIDENCE CLASS: REPRODUCED_REAL_PRODUCTION_SEAM.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	snapshotValid,
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import { contractForItem } from "../task-work-ledger/host-verification"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []
function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-aof01-${label}-`))
	tempRoots.push(dir)
	return dir
}
afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

const OPENERS = new Map<string, string>()

interface OpenOptions {
	readonly label: string
	readonly workspace: string
	readonly completionCondition?: string
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const sessionsDir = OPENERS.get(options.label) ?? tempRoot(`${options.label}-sessions`)
	OPENERS.set(options.label, sessionsDir)
	const completionCondition = options.completionCondition ?? "The work package is settled and the result is reported"
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Settle the authorized semantic obligation and report the result",
		completionCondition,
		items: [],
		enabled: true,
		sessionsDir,
		workspaceRoots: [options.workspace],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		// The assurance class is derived from the condition exactly as production
		// derives it (session-host.ts: `rootAssurance`). It is a HOST input and
		// never a model claim.
		rootAssurance:
			contractForItem({ itemId: "root", verificationCondition: completionCondition }).kind === "semantic_claim"
				? TWL_ASSURANCE_SEMANTIC_ATTESTATION
				: TWL_ASSURANCE_HOST_VERIFICATION,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

interface ToolResult {
	readonly ok?: boolean
	readonly disposition?: string
	readonly reason?: string
	readonly revision?: number
	readonly verification?: { readonly verdict: string; readonly cause: string; readonly receiptId: string }
}

async function invoke(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<ToolResult> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	const record = Array.isArray(raw) ? raw[0] : raw
	if (record === undefined || record === null || typeof record !== "object") {
		throw new Error("Expected the task work ledger tool to return a result record")
	}
	return record as ToolResult
}

const token = (b: TaskWorkLedgerSessionBinding) => b.coordinator.engineeringRevisionValue()
const itemOf = (b: TaskWorkLedgerSessionBinding, id: string) => b.coordinator.model().items.find((i) => i.itemId === id)

function evidenceArtifact(workspace: string, name = "evidence.txt"): string {
	const artifact = path.join(workspace, name)
	fs.writeFileSync(artifact, "observed evidence\n", "utf8")
	return artifact
}

/** The ONE semantic settlement intent the model expresses. */
function attest(artifact: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		operation: "attest_completion",
		itemId: "root",
		account: "The authorized semantic condition is established by the cited observation",
		evidenceRefs: [artifact],
		...extra,
	}
}

describe("AOF-01 W3 — legitimate semantic settlement remains feasible", () => {
	/**
	 * THE PERMANENT RED (pre-repair).
	 *
	 * An unavailable host verdict leaves the item `awaiting_verification` with a
	 * live request identity. Resuming execution on that item (`select`) is an
	 * ordinary engineering action the kernel admits. The defect: the request
	 * identity survived the transition while the item left the awaiting window,
	 * so the composed `attest_completion` adapter refused to open a fresh request
	 * (an identity was present) AND the kernel refused the attestation (the item
	 * was no longer awaiting) — an unsatisfiable pair.
	 *
	 * The corrected contract: leaving the awaiting window CONSUMES the request
	 * identity, so the model's next settlement intent opens a fresh request and
	 * settles. No authority is added: the kernel still requires a request and an
	 * evidence-backed account.
	 */
	test("C02 — resuming execution after `unavailable` does not strand the obligation", async () => {
		const workspace = tempRoot("c02")
		const binding = await openLedger({ label: "c02", workspace })
		const artifact = evidenceArtifact(workspace)

		const requested = await invoke(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		expect(requested.verification?.verdict).toBe("unavailable")
		expect(itemOf(binding, "root")?.state).toBe("awaiting_verification")

		// An ordinary resumption of work on the same obligation.
		const selected = await invoke(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		expect(selected.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("in_progress")

		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })

		// THE COMPLETION-AUTHORITY OUTCOME: settled by its authorized semantic
		// route, never falsely `verified`.
		expect(attested.reason ?? "").not.toContain("attestation_without_request")
		expect(attested.ok).toBe(true)
		expect(attested.disposition).toBe("committed")
		expect(itemOf(binding, "root")?.state).toBe("attested")
		const projection = binding.coordinator.operatorProjection()
		expect(projection.attestedCount).toBe(1)
		expect(projection.verifiedCount).toBe(0)
		expect(projection.mandatoryOutstanding).toEqual([])
	})

	test("C02b — the stranded combination can never be committed (durable invariant)", async () => {
		const workspace = tempRoot("c02b")
		const binding = await openLedger({ label: "c02b", workspace })

		await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })
		await invoke(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })

		// A committed snapshot that pairs an owner with an outstanding request is
		// refused by the host's own snapshot invariant, so the kernel must never
		// produce it — otherwise the ledger cannot be restored at all.
		const root = itemOf(binding, "root")
		const active = binding.coordinator.model().activeItemId
		expect(active !== null && root?.pendingRequestRevision !== null).toBe(false)
		expect(snapshotValid(binding.coordinator.model() as never)).toBe(true)

		binding.dispose()
		const reopened = await openLedger({ label: "c02b", workspace })
		expect(reopened.restored).toBe(true)
		reopened.dispose()
	})

	test("C02c — block/unblock after `unavailable` does not strand the obligation", async () => {
		const workspace = tempRoot("c02c")
		const binding = await openLedger({ label: "c02c", workspace })
		const artifact = evidenceArtifact(workspace)

		await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })
		const blocked = await invoke(binding, {
			operation: "report_blocker",
			itemId: "root",
			blockers: ["upstream"],
			expectedRevision: token(binding),
		})
		expect(blocked.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("blocked")

		const unblocked = await invoke(binding, {
			operation: "resolve_blocker",
			itemId: "root",
			resolved: ["upstream"],
			expectedRevision: token(binding),
		})
		expect(unblocked.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("pending")

		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(attested.reason ?? "").not.toContain("attestation_without_request")
		expect(attested.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("attested")
	})
})

describe("AOF-01 W4 — protected authority is conserved", () => {
	test("C04 — a machine-checkable obligation is never settled by attestation", async () => {
		const workspace = tempRoot("c04")
		const machineCondition = `exists:${path.join(workspace, "missing-artifact.txt")}`
		const binding = await openLedger({ label: "c04", workspace, completionCondition: machineCondition })
		const artifact = evidenceArtifact(workspace)

		const requested = await invoke(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		// A missing artifact is a DECIDABLE fact, not unavailable verification.
		expect(requested.verification?.verdict).toBe("unverified")
		expect(itemOf(binding, "root")?.assuranceRequirement).toBe("host_verification")

		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(attested.ok).toBe(false)
		expect(itemOf(binding, "root")?.state).not.toBe("attested")
		expect(itemOf(binding, "root")?.attestations).toEqual([])
	})

	test("C09 — a stale mutation token is still refused", async () => {
		const workspace = tempRoot("c09")
		const binding = await openLedger({ label: "c09", workspace })
		const artifact = evidenceArtifact(workspace)
		const stale = token(binding)
		await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })

		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: stale })
		expect(attested.ok).toBe(false)
		expect(itemOf(binding, "root")?.state).not.toBe("attested")
	})

	test("C08 — an attestation with no resolvable evidence is refused", async () => {
		const workspace = tempRoot("c08")
		const binding = await openLedger({ label: "c08", workspace })
		await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })

		const attested = await invoke(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "Assertion without evidence",
			evidenceRefs: [path.join(workspace, "does-not-exist.txt")],
			expectedRevision: token(binding),
		})
		expect(attested.ok).toBe(false)
		expect(itemOf(binding, "root")?.state).not.toBe("attested")
	})

	test("C11 — a repeated attestation cannot add settlement", async () => {
		const workspace = tempRoot("c11")
		const binding = await openLedger({ label: "c11", workspace })
		const artifact = evidenceArtifact(workspace)

		const first = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(first.ok).toBe(true)
		expect(itemOf(binding, "root")?.attestations?.length).toBe(1)

		const second = await invoke(binding, {
			...attest(artifact, { attestationId: "second" }),
			expectedRevision: token(binding),
		})
		expect(second.ok).toBe(false)
		expect(itemOf(binding, "root")?.attestations?.length).toBe(1)
	})

	test("C14 — post-settlement work-plane admission stays refused", async () => {
		const workspace = tempRoot("c14")
		const binding = await openLedger({ label: "c14", workspace })
		const artifact = evidenceArtifact(workspace)

		expect((await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })).ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("attested")

		// A settled ledger offers no allocation: the item cannot reopen.
		const selected = await invoke(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		expect(selected.ok).toBe(false)
		expect(binding.coordinator.model().activeItemId).toBeNull()
	})
})
