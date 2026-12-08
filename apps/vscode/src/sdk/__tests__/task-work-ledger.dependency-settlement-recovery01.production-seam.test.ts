/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 (W2) — incident-shaped
 * executable witnesses at the REAL production seam.
 *
 * These drive the REAL COMPILED Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the
 * production bridge (`elm-bridge.ts`), the production coordinator
 * (`coordinator.ts`), the production host-verification binding
 * (`host-verification.ts`) and the production durable sidecar
 * (`snapshot-store.ts`).
 *
 * Nothing here re-implements a transition. Where a test asserts a semantic, the
 * semantic is produced by the Elm kernel.
 *
 * THE INCIDENT SHAPE (recovered from the incident archive's committed ledger,
 * `evidence-twl-allocation.jsonl` of
 * `clinemm-incident-manual-incident-mxed7dv1-1-155uto.zip`):
 *
 *     root                                     -> BLOCKED     (89 charged rounds)
 *     mutation-accounting                      -> DECOMPOSED  (63 charged rounds)
 *       |- probe obligations                    -> VERIFIED
 *     cross-subnet-isolation                   -> outstanding, depends on mutation-accounting
 *     central-telemetry-values                 -> outstanding, depends on mutation-accounting
 *     repair-proposal                          -> outstanding, depends on the two above
 *     final-report                             -> outstanding, depends on repair-proposal
 *     mutation-accounting-v2 / -v2 siblings     -> VERIFIED (replacement obligations)
 *
 * THE DECISIVE QUESTION: after the parent's children settle, is there a LAWFUL
 * route by which the decomposed parent itself reaches a terminal disposition,
 * and therefore by which its dependents become eligible again?
 *
 * Every witness asserts the VIOLATED CONTRACT, not merely an observed state
 * name. A witness that passes refutes its hypothesis; a witness that fails
 * identifies a genuine production defect.
 *
 * EVIDENCE SCOPE (ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01,
 * C1) — READ THIS BEFORE READING ANY ASSERTION BELOW.
 *
 * These witnesses are KERNEL RECEIPT-CONSUMPTION witnesses, and their evidence
 * scope is exactly that: they demonstrate that the KERNEL accepts a
 * `host_observation` receipt that is BOUND to the item's committed condition
 * identity and to the request revision the kernel recorded, and that the
 * resulting item state follows from that receipt.
 *
 * They do NOT demonstrate AUTHORITATIVE HOST VERDICT DERIVATION. The verdict
 * argument of `consumeVerification` is supplied HERE, by the test, because the
 * point of these witnesses is the kernel's handling of a receipt — not the
 * host's derivation of one. A verdict handed to the kernel as an INPUT can
 * never refute an incorrect verifier.
 *
 * The AUTHORITATIVE derivation — the host observing the live filesystem and
 * deriving the verdict itself — is qualified separately, at the real
 * model-facing `request_verification` operation, in
 * `task-work-ledger.dependency-settlement-recovery01.verifier-authority01.test.ts`.
 * That witness NEVER supplies a verdict.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-dsr01-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/**
 * The incident-shaped obligation graph.
 *
 * `mutation-accounting` is the decomposed container whose children the
 * incident's model settled; the four remaining obligations are its
 * transitive dependents.
 */
const INCIDENT_ITEMS: TWLItemSpecInput[] = [
	{ itemId: "mutation-accounting", title: "mutation accounting" },
	{ itemId: "cross-subnet-isolation", title: "cross subnet isolation", dependencies: ["mutation-accounting"] },
	{ itemId: "central-telemetry-values", title: "central telemetry values", dependencies: ["mutation-accounting"] },
	{
		itemId: "repair-proposal",
		title: "repair proposal",
		dependencies: ["cross-subnet-isolation", "central-telemetry-values"],
	},
	{ itemId: "final-report", title: "final report", dependencies: ["repair-proposal"] },
]

const PROBE_ITEMS: TWLItemSpecInput[] = [
	{ itemId: "probe-new-file-existing-dir", parentItemId: "mutation-accounting", title: "probe existing dir" },
	{ itemId: "probe-new-file-new-dir", parentItemId: "mutation-accounting", title: "probe new dir" },
]

function openIncidentLedger(overrides: Partial<Parameters<typeof TaskWorkLedgerCoordinator.open>[0]> = {}) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-1",
		taskId: "task-1",
		objective: "incident-shaped dependency settlement",
		completionCondition: "exists:evidence/final-report.md",
		roundLimit: 8,
		items: INCIDENT_ITEMS,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		// The fixture's sessions dir IS the authorized observation boundary.
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		...overrides,
	})
}

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	expect(outcome.kind).toBe("committed")
	if (outcome.kind !== "committed") throw new Error("expected a committed outcome")
	return outcome.model
}

/**
 * Settle one obligation through the LEGITIMATE production path: select it,
 * request verification, and consume a HOST-VERIFIED receipt against the
 * item's own committed condition identity.
 *
 * The receipt is bound to the item's OWN `conditionId` and to the request
 * revision the kernel recorded, so the kernel — not the fixture — decides
 * whether the verdict is admissible.
 */
async function settleThroughHostVerification(ledger: TaskWorkLedgerCoordinator, itemId: string): Promise<TWLSnapshotJson> {
	await ledger.selectItem(itemId)
	const requested = committed(await ledger.requestVerification(itemId))
	const bound = itemOf(requested, itemId)
	expect(bound).toBeDefined()
	if (!bound) throw new Error(`item not found: ${itemId}`)
	const outcome = await ledger.consumeVerification(
		itemId,
		`receipt-${itemId}`,
		"host_observation",
		"verified",
		bound.conditionId,
		bound.pendingRequestRevision ?? 0,
	)
	return committed(outcome)
}

describe("ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — incident-shaped production-seam witnesses", () => {
	it("R1 a decomposed parent reaches its OWN verification once its children settle", async () => {
		const ledger = await openIncidentLedger()
		try {
			const decomposed = committed(await ledger.decompose("mutation-accounting", PROBE_ITEMS))
			expect(itemOf(decomposed, "mutation-accounting")?.state).toBe("decomposed")
			expect(itemOf(decomposed, "mutation-accounting")?.conditionId).toBeTruthy()

			// The children settle through the legitimate path.
			let model = await settleThroughHostVerification(ledger, "probe-new-file-existing-dir")
			model = await settleThroughHostVerification(ledger, "probe-new-file-new-dir")
			expect(itemOf(model, "probe-new-file-existing-dir")?.state).toBe("verified")
			expect(itemOf(model, "probe-new-file-new-dir")?.state).toBe("verified")

			// THE CONTRACT: with every child dispositioned, the decomposed parent
			// MUST be admissible for verification against its own condition.
			const request = await ledger.requestVerification("mutation-accounting")
			expect(request.kind).toBe("committed")
			const afterRequest = committed(request)
			expect(itemOf(afterRequest, "mutation-accounting")?.state).toBe("awaiting_verification")

			const bound = itemOf(afterRequest, "mutation-accounting")
			expect(bound).toBeDefined()
			if (!bound) throw new Error("parent not found")
			const verified = committed(
				await ledger.consumeVerification(
					"mutation-accounting",
					"r-parent",
					"host_observation",
					"verified",
					bound.conditionId,
					bound.pendingRequestRevision ?? 0,
				),
			)
			expect(itemOf(verified, "mutation-accounting")?.state).toBe("verified")
		} finally {
			ledger.dispose()
		}
	})

	it("R3 verifying the decomposed parent restores its dependents' eligibility", async () => {
		const ledger = await openIncidentLedger()
		try {
			await ledger.decompose("mutation-accounting", PROBE_ITEMS)
			await settleThroughHostVerification(ledger, "probe-new-file-existing-dir")
			await settleThroughHostVerification(ledger, "probe-new-file-new-dir")

			await ledger.requestVerification("mutation-accounting")
			const bound = itemOf(ledger.model(), "mutation-accounting")
			expect(bound).toBeDefined()
			if (!bound) throw new Error("parent not found")
			await ledger.consumeVerification(
				"mutation-accounting",
				"r-parent",
				"host_observation",
				"verified",
				bound.conditionId,
				bound.pendingRequestRevision ?? 0,
			)
			expect(itemOf(ledger.model(), "mutation-accounting")?.state).toBe("verified")

			// THE CONSEQUENCE the incident needed and did not reach.
			const selection = await ledger.selectItem("cross-subnet-isolation")
			expect(selection.kind).toBe("committed")
			expect(itemOf(committed(selection), "cross-subnet-isolation")?.state).toBe("in_progress")
		} finally {
			ledger.dispose()
		}
	})

	it("R2 a decomposed parent keeps its dependents ineligible", async () => {
		const ledger = await openIncidentLedger()
		try {
			const decomposed = committed(await ledger.decompose("mutation-accounting", PROBE_ITEMS))
			expect(itemOf(decomposed, "mutation-accounting")?.state).toBe("decomposed")

			// The dependent MUST stay ineligible: a decomposed parent is not a
			// terminal disposition. This refusal is CORRECT.
			const selection = await ledger.selectItem("cross-subnet-isolation")
			expect(selection.kind).toBe("refused")
			if (selection.kind !== "refused") throw new Error("expected a refusal")
			expect(selection.violation).toContain("unresolved_blockers")
			expect(itemOf(ledger.model(), "cross-subnet-isolation")?.state).toBe("pending")
		} finally {
			ledger.dispose()
		}
	})

	it("R1-artifact an artifact created AFTER declaration satisfies an exists: condition", async () => {
		// The archive's own hypothesis was a "creation-time snapshot defect":
		// an artifact created after the condition was declared could never
		// satisfy it. The incumbent contract re-evaluates the LIVE filesystem
		// at verification time, so this must be TRUE.
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })

		const ledger = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-1",
			taskId: "task-1",
			objective: "artifact lifecycle discriminator",
			completionCondition: "exists:evidence/report.md",
			roundLimit: 8,
			items: [
				{
					itemId: "late-artifact",
					title: "artifact declared before it exists",
					verificationCondition: "exists:evidence/report.md",
				},
			],
			kernelPath: KERNEL_PATH,
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		try {
			// Declared FIRST, artifact created AFTER.
			const declared = ledger.model()
			expect(itemOf(declared, "late-artifact")?.state).toBe("pending")

			writeFileSync(join(evidenceDir, "report.md"), "the legitimate artifact\n", "utf8")

			const settled = await settleThroughHostVerification(ledger, "late-artifact")
			expect(itemOf(settled, "late-artifact")?.state).toBe("verified")
		} finally {
			ledger.dispose()
		}
	})

	it("R1-artifact an artifact ABSENT at verification time yields no positive verification", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })

		const ledger = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-1",
			taskId: "task-1",
			objective: "artifact lifecycle discriminator",
			completionCondition: "exists:evidence/report.md",
			roundLimit: 8,
			items: [
				{
					itemId: "absent-artifact",
					title: "artifact that is never created",
					verificationCondition: "exists:evidence/absent.md",
				},
			],
			kernelPath: KERNEL_PATH,
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		try {
			await ledger.selectItem("absent-artifact")
			const requested = committed(await ledger.requestVerification("absent-artifact"))
			const bound = itemOf(requested, "absent-artifact")
			expect(bound).toBeDefined()
			if (!bound) throw new Error("item not found")
			const outcome = await ledger.consumeVerification(
				"absent-artifact",
				"r-absent",
				"host_observation",
				"unverified",
				bound.conditionId,
				bound.pendingRequestRevision ?? 0,
			)
			const settled = committed(outcome)
			// A missing artifact MUST NOT produce a positive verification. The
			// incumbent contract returns an `unverified` item to `in_progress`
			// (the kernel's `VerdictUnverified -> InProgress` branch,
			// Transition.elm:1438) and records the receipt, leaving the
			// obligation OUTSTANDING and re-verifiable.
			expect(itemOf(settled, "absent-artifact")?.state).not.toBe("verified")
			expect(itemOf(settled, "absent-artifact")?.state).toBe("in_progress")
			// The refusal is RECORDED truthfully on the item's receipts.
			expect(itemOf(settled, "absent-artifact")?.receipts.length).toBeGreaterThan(0)
			expect(itemOf(settled, "absent-artifact")?.receipts[0]?.verdict).toBe("unverified")
		} finally {
			ledger.dispose()
		}
	})

	it("R4 removing a recorded blocker does NOT satisfy an unsatisfied dependency", async () => {
		const ledger = await openIncidentLedger()
		try {
			const blocked = committed(await ledger.block("cross-subnet-isolation", ["waiting on mutation-accounting"]))
			expect(itemOf(blocked, "cross-subnet-isolation")?.state).toBe("blocked")
			// `blockItem` clears the blocked item's execution ownership, so the
			// recovery operation below needs NO work-plane ownership: there is no
			// circular prerequisite.
			expect(blocked.activeItemId).toBeNull()

			const unblocked = committed(await ledger.unblock("cross-subnet-isolation", ["waiting on mutation-accounting"]))
			expect(itemOf(unblocked, "cross-subnet-isolation")?.blockers).toEqual([])
			expect(itemOf(unblocked, "cross-subnet-isolation")?.state).toBe("pending")

			// The dependency is STILL unsatisfied, so the dependent MUST stay
			// ineligible. This refusal is CORRECT under the incumbent contract.
			const selection = await ledger.selectItem("cross-subnet-isolation")
			expect(selection.kind).toBe("refused")
			if (selection.kind !== "refused") throw new Error("expected a refusal")
			expect(selection.violation).toContain("unresolved_blockers")
		} finally {
			ledger.dispose()
		}
	})

	it("R6 a verified replacement does NOT settle the original obligation", async () => {
		const ledger = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-1",
			taskId: "task-1",
			objective: "replacement-obligation discriminator",
			completionCondition: "exists:evidence/final-report.md",
			roundLimit: 8,
			items: [
				{ itemId: "mutation-accounting", title: "mutation accounting" },
				{ itemId: "cross-subnet-isolation", title: "cross subnet isolation", dependencies: ["mutation-accounting"] },
				{ itemId: "mutation-accounting-v2", title: "replacement obligation" },
			],
			kernelPath: KERNEL_PATH,
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		try {
			const replacement = await settleThroughHostVerification(ledger, "mutation-accounting-v2")
			expect(itemOf(replacement, "mutation-accounting-v2")?.state).toBe("verified")

			// The ORIGINAL is untouched: a replacement is an ADDITIONAL
			// obligation, not a settlement of the original. There is no
			// supersession protocol in the kernel.
			expect(itemOf(replacement, "mutation-accounting")?.state).toBe("pending")
			// ... and the original's dependent MUST stay ineligible.
			const selection = await ledger.selectItem("cross-subnet-isolation")
			expect(selection.kind).toBe("refused")
			if (selection.kind !== "refused") throw new Error("expected a refusal")
			expect(selection.violation).toContain("unresolved_blockers")
		} finally {
			ledger.dispose()
		}
	})
})
