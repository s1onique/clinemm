/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C1) — the
 * AUTHORITATIVE ARTIFACT-VERIFICATION WITNESS.
 *
 * WHY THIS FILE EXISTS (the P0 the correction is about)
 * ------------------------------------------------------
 * The delivered suite (`...dependency-settlement-recovery01.production-seam.test.ts`)
 * settled its obligations by calling `consumeVerification(itemId, receiptId,
 * "host_observation", "verified" | "unverified", ...)` with the VERDICT LITERALLY
 * SUPPLIED BY THE TEST. That demonstrates RECEIPT CONSUMPTION — that the kernel
 * accepts a receipt bound to a condition identity and a request identity — and
 * NOT that the host independently DERIVED the verdict from an observation. A
 * witness whose expected verdict is an INPUT cannot refute a wrong verifier: it
 * would pass just as happily if the host were inverted.
 *
 * THE BOUNDARY THIS WITNESS ACTUALLY EXERCISES
 * ---------------------------------------------
 * The authoritative derivation lives in ONE production seam:
 *
 *     TaskWorkLedgerCoordinator.verifyItem()          (coordinator.ts)
 *       -> contractForItem(current)                   the contract is DERIVED from
 *                                                    the item's COMMITTED condition
 *                                                    (never caller-supplied);
 *       -> requestVerification(itemId)                the request identity is a
 *                                                    kernel transition;
 *       -> verifyItemContract(id, contract, deps)     the verdict is DERIVED by
 *                                                    observing the LIVE filesystem
 *                                                    through the authorized roots;
 *       -> consumeVerification(..., verdict, ...)     the receipt is bound to the
 *                                                    COMMITTED conditionId and
 *                                                    pendingRequestRevision.
 *
 * The MODEL-FACING path that enters it is the `request_verification` operation
 * of the `task_work_ledger` tool (`ledger-tool.ts`), which calls
 * `binding.verifyItem(itemId)` and returns the host's own observation. This
 * witness drives that MODEL-FACING OPERATION, so the production operation is the
 * thing under test at the admission boundary. The test NEVER supplies a verdict:
 * it creates or omits an artifact and then asserts what the host concluded.
 *
 * THE FIVE CASES
 * --------------
 *   1. the authorized artifact EXISTS BEFORE the declaration;
 *   2. the authorized artifact is CREATED AFTER the declaration;
 *   3. the authorized artifact is ABSENT at verification;
 *   4. a DECOMPOSED PARENT's own artifact is absent after all children settle;
 *   5. the parent's artifact is SUBSEQUENTLY CREATED and the ORIGINAL parent is
 *      legitimately settled.
 *
 * Cases 4 and 5 are the decisive ones for the incident: a missing parent
 * artifact must prevent settlement AND keep the parent's dependents ineligible,
 * and a legitimate late creation must settle the ORIGINAL parent — without
 * creating any replacement obligation.
 *
 * WHAT THIS WITNESS DOES NOT CLAIM
 * --------------------------------
 * It qualifies the authoritative VERIFIER and the kernel's SETTLEMENT
 * REACHABILITY. It does NOT claim that a model chooses the right operation: the
 * model-facing call here is scripted.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

let sessionsDir: string
let workspaceDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-dsr01-c1-sessions-"))
	workspaceDir = mkdtempSync(join(tmpdir(), "twl-dsr01-c1-workspace-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspaceDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/**
 * Open a ledger through the PRODUCTION session binding.
 *
 * The binding is the production seam: it constructs the coordinator with the
 * production `defaultVerificationDeps(workspaceRoots)`, so the verifier's
 * observation authority is exactly the workspace this fixture creates.
 */
async function openLedger(options: {
	readonly items: readonly Record<string, unknown>[]
	readonly completionCondition?: string
}): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: "session-c1",
		taskId: "task-c1",
		objective: "authoritative artifact verification",
		completionCondition: options.completionCondition ?? "exists:evidence/final-report.md",
		items: options.items as never,
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspaceDir],
	})
	expect(binding).not.toBeNull()
	if (binding === null) throw new Error("expected a ledger binding")
	return binding
}

/**
 * Invoke the REAL model-facing `task_work_ledger` tool.
 *
 * This is the production operation a model calls. It is the ADMISSION boundary
 * under test: `request_verification` here is what enters the authoritative
 * verifier.
 */
async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

/** The host's OWN observation, as reported to the model by the tool. */
function observationOf(result: any): { verdict: string; cause: string; receiptId: string } | null {
	const verification = result?.verification
	if (verification === undefined || verification === null) return null
	return verification as { verdict: string; cause: string; receiptId: string }
}

/**
 * Drive the model-facing `request_verification` operation for one item.
 *
 * NOTE what is NOT here: no verdict parameter. The test never states what the
 * host should conclude.
 */
async function requestVerificationThroughTool(
	binding: TaskWorkLedgerSessionBinding,
	itemId: string,
): Promise<{ result: any; observation: { verdict: string; cause: string; receiptId: string } | null }> {
	const result = await invokeTool(binding, {
		operation: "request_verification",
		itemId,
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
	})
	return { result, observation: observationOf(result) }
}

describe("ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C1) — authoritative artifact verification", () => {
	it("the host derives a POSITIVE verdict for an artifact that exists before declaration", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "pre-existing.md"), "present before declaration\n", "utf8")

		const binding = await openLedger({
			items: [
				{
					itemId: "pre-existing",
					title: "artifact present before declaration",
					verificationCondition: "exists:evidence/pre-existing.md",
				},
			],
		})
		try {
			await binding.coordinator.selectItem("pre-existing")
			const { result, observation } = await requestVerificationThroughTool(binding, "pre-existing")

			// THE AUTHORITATIVE VERDICT — derived by the host, not supplied here.
			expect(observation).not.toBeNull()
			expect(observation?.verdict).toBe("verified")
			expect(observation?.cause).toContain("artifact present")

			// The receipt is bound to the COMMITTED condition and request identity.
			const settled = item(binding, "pre-existing")
			expect(settled?.state).toBe("verified")
			expect(settled?.receipts.length).toBe(1)
			expect(settled?.receipts[0]?.verdict).toBe("verified")
			expect(settled?.receipts[0]?.receiptId).toBe(observation?.receiptId)
			expect(settled?.receipts[0]?.conditionId).toBe(settled?.conditionId)
			expect(result?.ok).toBe(true)
		} finally {
			binding.dispose()
		}
	})

	it("the host derives a POSITIVE verdict for an artifact created AFTER declaration", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })

		const binding = await openLedger({
			items: [
				{
					itemId: "late-created",
					title: "artifact created after declaration",
					verificationCondition: "exists:evidence/late.md",
				},
			],
		})
		try {
			// Declared FIRST; the artifact does not exist yet.
			expect(item(binding, "late-created")?.state).toBe("pending")

			writeFileSync(join(evidenceDir, "late.md"), "created after declaration\n", "utf8")

			await binding.coordinator.selectItem("late-created")
			const { observation } = await requestVerificationThroughTool(binding, "late-created")

			// The host re-evaluates the LIVE filesystem at verification time.
			expect(observation?.verdict).toBe("verified")
			expect(item(binding, "late-created")?.state).toBe("verified")
		} finally {
			binding.dispose()
		}
	})

	it("the host derives a NEGATIVE verdict for an artifact absent at verification", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })

		const binding = await openLedger({
			items: [
				{
					itemId: "absent",
					title: "artifact that is never created",
					verificationCondition: "exists:evidence/absent.md",
				},
			],
		})
		try {
			await binding.coordinator.selectItem("absent")
			const { result, observation } = await requestVerificationThroughTool(binding, "absent")

			// THE AUTHORITATIVE VERDICT — absent is NOT verified.
			expect(observation?.verdict).toBe("unverified")
			expect(observation?.cause).toContain("artifact missing")

			// The obligation stays OUTSTANDING and re-verifiable, and the refusal
			// is recorded truthfully on the item's receipts.
			const settled = item(binding, "absent")
			expect(settled?.state).toBe("in_progress")
			expect(settled?.receipts.length).toBe(1)
			expect(settled?.receipts[0]?.verdict).toBe("unverified")
			// The RECEIPT is committed — the kernel accepted the host's negative
			// verdict and recorded it truthfully — so the operation itself
			// succeeded. What did NOT happen is a SETTLEMENT: the obligation is
			// still outstanding and re-verifiable. The exact disposition is
			// therefore the item state, not the operation's `ok` flag.
			expect(result?.ok).toBe(true)
			expect(result?.disposition).toBe("committed")
		} finally {
			binding.dispose()
		}
	})

	it("a DECOMPOSED PARENT whose own artifact is absent cannot settle, and its dependents stay ineligible", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		// The CHILDREN's artifacts exist. The PARENT's own artifact does NOT.
		writeFileSync(join(evidenceDir, "child-a.md"), "child a\n", "utf8")
		writeFileSync(join(evidenceDir, "child-b.md"), "child b\n", "utf8")

		const binding = await openLedger({
			items: [
				{
					itemId: "mutation-accounting",
					title: "mutation accounting",
					verificationCondition: "exists:evidence/mutation-accounting.md",
				},
				{
					itemId: "cross-subnet-isolation",
					title: "cross subnet isolation",
					dependencies: ["mutation-accounting"],
				},
			],
		})
		try {
			// Decompose the parent into two child obligations.
			const breakdown = await invokeTool(binding, {
				operation: "propose_breakdown",
				parentItemId: "mutation-accounting",
				expectedRevision: binding.coordinator.engineeringRevisionValue(),
				items: [
					{
						itemId: "probe-a",
						parentItemId: "mutation-accounting",
						title: "probe a",
						verificationCondition: "exists:evidence/child-a.md",
					},
					{
						itemId: "probe-b",
						parentItemId: "mutation-accounting",
						title: "probe b",
						verificationCondition: "exists:evidence/child-b.md",
					},
				],
			})
			expect(breakdown?.ok).toBe(true)

			// Settle BOTH children through the authoritative path.
			for (const childId of ["probe-a", "probe-b"]) {
				await binding.coordinator.selectItem(childId)
				const child = await requestVerificationThroughTool(binding, childId)
				expect(child.observation?.verdict).toBe("verified")
				expect(item(binding, childId)?.state).toBe("verified")
			}
			expect(item(binding, "mutation-accounting")?.state).toBe("decomposed")

			// THE PARENT's own artifact is absent, so the parent's own
			// verification MUST NOT yield a positive verdict.
			await binding.coordinator.selectItem("mutation-accounting")
			const parent = await requestVerificationThroughTool(binding, "mutation-accounting")
			expect(parent.observation?.verdict).toBe("unverified")
			expect(parent.observation?.cause).toContain("artifact missing")
			expect(item(binding, "mutation-accounting")?.state).toBe("in_progress")

			// MISSING PARENT EVIDENCE PREVENTS SETTLEMENT.
			expect(item(binding, "mutation-accounting")?.state).not.toBe("verified")

			// ... AND DEPENDENT ELIGIBILITY: the dependent MUST stay ineligible.
			const selection = await invokeTool(binding, {
				operation: "select",
				itemId: "cross-subnet-isolation",
				expectedRevision: binding.coordinator.engineeringRevisionValue(),
			})
			expect(selection?.ok).toBe(false)
			expect(selection?.disposition).toBe("refused")
			expect(item(binding, "cross-subnet-isolation")?.state).toBe("pending")
		} finally {
			binding.dispose()
		}
	})

	it("a late-created PARENT artifact settles the ORIGINAL parent, with no replacement obligation", async () => {
		const evidenceDir = join(workspaceDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "child-a.md"), "child a\n", "utf8")
		writeFileSync(join(evidenceDir, "child-b.md"), "child b\n", "utf8")

		const binding = await openLedger({
			items: [
				{
					itemId: "mutation-accounting",
					title: "mutation accounting",
					verificationCondition: "exists:evidence/mutation-accounting.md",
				},
				{
					itemId: "cross-subnet-isolation",
					title: "cross subnet isolation",
					dependencies: ["mutation-accounting"],
				},
			],
		})
		try {
			await invokeTool(binding, {
				operation: "propose_breakdown",
				parentItemId: "mutation-accounting",
				expectedRevision: binding.coordinator.engineeringRevisionValue(),
				items: [
					{
						itemId: "probe-a",
						parentItemId: "mutation-accounting",
						title: "probe a",
						verificationCondition: "exists:evidence/child-a.md",
					},
					{
						itemId: "probe-b",
						parentItemId: "mutation-accounting",
						title: "probe b",
						verificationCondition: "exists:evidence/child-b.md",
					},
				],
			})
			for (const childId of ["probe-a", "probe-b"]) {
				await binding.coordinator.selectItem(childId)
				await requestVerificationThroughTool(binding, childId)
				expect(item(binding, childId)?.state).toBe("verified")
			}

			// First attempt: the parent's artifact is still absent.
			await binding.coordinator.selectItem("mutation-accounting")
			const absent = await requestVerificationThroughTool(binding, "mutation-accounting")
			expect(absent.observation?.verdict).toBe("unverified")
			expect(item(binding, "mutation-accounting")?.state).toBe("in_progress")

			// THE LEGITIMATE LATE CREATION.
			writeFileSync(join(evidenceDir, "mutation-accounting.md"), "the parent artifact\n", "utf8")

			// The ORIGINAL parent — not a replacement — is now settled.
			await binding.coordinator.selectItem("mutation-accounting")
			const settled = await requestVerificationThroughTool(binding, "mutation-accounting")
			expect(settled.observation?.verdict).toBe("verified")
			expect(item(binding, "mutation-accounting")?.state).toBe("verified")

			// NO REPLACEMENT OBLIGATIONS were created by any of this.
			const model = binding.coordinator.model()
			expect(model.items.filter((candidate) => candidate.itemId.includes("-v2"))).toEqual([])
			expect(model.items.length).toBe(5)

			// And the dependent becomes eligible again.
			const selection = await invokeTool(binding, {
				operation: "select",
				itemId: "cross-subnet-isolation",
				expectedRevision: binding.coordinator.engineeringRevisionValue(),
			})
			expect(selection?.ok).toBe(true)
			expect(item(binding, "cross-subnet-isolation")?.state).toBe("in_progress")
		} finally {
			binding.dispose()
		}
	})
})
