/**
 * ACT-CLINEMM-ASYNC-COMMAND-CONTINUATION-RECON-01 (EAW-01)
 * — W5 + W6 authority witness (EAW-W05 / EAW-W06 / EAW-W07).
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (real production `CommandJobManager`,
 * real `createCommandStatusTool`, real production observation-eligibility
 * predicate, scripted driver instead of a live model).
 *
 * W5 — OBSERVATION ELIGIBILITY
 *   The incumbent AOL-01 authority
 *   (`CommandJobManager.isAuthorizedBoundedObservationTarget`) decides
 *   whether a `command_status` call is an AUTHORIZED BOUNDED OBSERVATION
 *   and therefore exempt from ordinary loop escalation. This witness
 *   establishes the ELIGIBILITY CLASSIFICATION for a positive-`waitMs`
 *   await against the REAL predicate
 *   (`createAuthorizedBoundedObservationEligibility`).
 *
 *   SCOPE LIMIT (EAW-01-C1): this witness establishes OBSERVATION
 *   ELIGIBILITY only. It does NOT execute a full loop-escalation or
 *   stagnation-authority discriminator — no escalation was triggered,
 *   no loop detector was invoked, and no stagnation decision was
 *   produced by any witness. The control case establishes that an
 *   ordinary action is NOT classified as an authorized bounded
 *   observation, which is a classification result, not an executed
 *   escalation outcome.
 *
 * W6 — SAME-MANAGER TERMINAL SNAPSHOT RESOLUTION AND RE-RESOLUTION
 *   The terminal snapshot for a REAL completed command is resolved
 *   through the incumbent resolver on the SAME manager, and the SAME
 *   identity is re-resolved afterwards (retention / idempotence).
 *
 *   SCOPE LIMIT (EAW-01-C1): this witness covers SAME-MANAGER
 *   resolution only. It does NOT claim Factory verification receipt
 *   availability across unexecuted lifecycle transitions (checkpoint /
 *   TWL reselection / Resume) — those transitions were not executed
 *   (see EAW-W08 / EAW-W09).
 *
 * NO production source is modified by this ACT.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { createCommandStatusTool } from "../command-status-tool"
import { createAuthorizedBoundedObservationEligibility } from "../observation-eligibility"

vi.mock("@/shared/services/Logger", () => ({
	Logger: {
		error: vi.fn(),
		log: vi.fn(),
		warn: vi.fn(),
		debug: vi.fn(),
	},
}))

const originalSandbox = process.env.CLINEMM_EXPERIMENTAL_SANDBOX
beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})
afterEach(() => {
	if (originalSandbox === undefined) {
		delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	} else {
		process.env.CLINEMM_EXPERIMENTAL_SANDBOX = originalSandbox
	}
})

const SESSION_ID = "eaw01-session"
const LONG_COMMAND = "sleep 8; printf 'RECEIPT_OK\\n'"

describe("EAW-01 W5+W6 authority witness", () => {
	it("EAW-W05/W06: an authorized bounded await is loop-exempt, while an ordinary repeated command action is NOT", async () => {
		const manager = new CommandJobManager()
		try {
			const start = await manager.start(
				{
					command: LONG_COMMAND,
					cwd: process.cwd(),
					waitBudgetMs: 300,
					executionDeadlineMs: 120_000,
				},
				// The manager stamps `ownerSessionId` from `context?.sessionId`
				// (command-job-manager.ts:2566). A well-formed
				// `AgentToolContext` is required for the ownership authority
				// to be exercised (an absent identity can never authorize an
				// observation — the manager fails closed).
				{ sessionId: SESSION_ID, agentId: "eaw01-agent", iteration: 1 } as never,
			)
			expect(start.state).toBe("running")
			const jobId = start.jobId

			// The REAL production eligibility predicate.
			const eligibility = createAuthorizedBoundedObservationEligibility({
				commandJobManager: manager,
				sessionId: SESSION_ID,
			})

			// ---------------------------------------------------------------
			// W5.1 — EXPLICIT AWAIT CONSERVATION.
			// A `command_status` call with a POSITIVE waitMs against a
			// LIVE, OWNED, IN-BUDGET running job must be an authorized
			// bounded observation => loop-exempt.
			// ---------------------------------------------------------------
			const awaitDecision = eligibility.describeObservationDecision?.({
				name: "command_status",
				input: { jobId, waitMs: 30_000 },
			})
			const awaitEligible =
				awaitDecision?.eligible ??
				eligibility.isAuthorizedBoundedObservation({ name: "command_status", input: { jobId, waitMs: 30_000 } })

			expect(awaitEligible).toBe(true)
			expect(awaitDecision?.requestMode).toBe("single_wait")
			expect(awaitDecision?.reason).toBe("authorized_bounded_observation")

			// The read-mode observation is ALSO eligible (same authority).
			const readDecision = eligibility.describeObservationDecision?.({
				name: "command_status",
				input: { jobId, waitMs: 0 },
			})
			expect(readDecision?.eligible).toBe(true)
			expect(readDecision?.requestMode).toBe("single_read")

			// ---------------------------------------------------------------
			// W5.2 — ELIGIBILITY CONTROL.
			// An ORDINARY repeated action is NOT classified as an
			// authorized bounded observation. This is a CLASSIFICATION
			// result from the real predicate — it is NOT an executed
			// loop-escalation or stagnation-authority outcome.
			// ---------------------------------------------------------------
			const controlDecision = eligibility.describeObservationDecision?.({
				name: "run_commands",
				input: { command: "kubectl get pods" },
			})
			expect(controlDecision?.eligible).toBe(false)
			expect(controlDecision?.reason).toBe("non_observation_operation")
			expect(controlDecision?.operationClass).toBe("other")

			// A foreign-owner observation is refused too (ownership is
			// conserved; the exemption is NOT a blanket exemption).
			const foreignEligibility = createAuthorizedBoundedObservationEligibility({
				commandJobManager: manager,
				sessionId: "some-other-session",
			})
			const foreignDecision = foreignEligibility.describeObservationDecision?.({
				name: "command_status",
				input: { jobId, waitMs: 30_000 },
			})
			expect(foreignDecision?.eligible).toBe(false)

			const measured = {
				witnessId: "EAW-W05/W06",
				evidenceClass: "SYNTHETIC_REAL",
				awaitRequestMode: awaitDecision?.requestMode,
				awaitEligible: awaitEligible,
				awaitReason: awaitDecision?.reason,
				readRequestMode: readDecision?.requestMode,
				readEligible: readDecision?.eligible,
				controlOperationEligible: controlDecision?.eligible,
				controlReason: controlDecision?.reason,
				foreignOwnerEligible: foreignDecision?.eligible,
				foreignOwnerReason: foreignDecision?.reason,
				executedEscalationOutcome: "NOT_EXECUTED (no loop escalation or stagnation decision was produced by this witness)",
				scopeLimit:
					"Observation ELIGIBILITY classification only. Not an executed loop-escalation or stagnation-authority discriminator.",
				verdict: "AWAIT_ELIGIBLE_CONTROL_NOT_ELIGIBLE",
			}
			// eslint-disable-next-line no-console
			console.log(`EAW01_W5 ${JSON.stringify(measured)}`)
		} finally {
			await manager.dispose()
		}
	}, 120_000)

	it("EAW-W05/W07: a terminal receipt resolves through the incumbent resolver, is idempotent, and a cancelled job reports its own distinct terminal state", async () => {
		const manager = new CommandJobManager()
		try {
			const statusTool = createCommandStatusTool(manager)

			// A REAL completed command.
			const start = await manager.start({
				command: "printf 'RECEIPT_OK\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 5_000,
				executionDeadlineMs: 30_000,
			})
			expect(start.state).toBe("exited")
			expect(start.stdout).toContain("RECEIPT_OK")
			const jobId = start.jobId

			// RECEIPT RESOLUTION through the incumbent resolver, on the
			// SAME manager that produced the terminal snapshot.
			const resolved = (await statusTool.execute({ jobId, waitMs: 0 }, undefined as never)) as {
				ok: boolean
				jobId?: string
				state?: string
				stdout?: string
				exitCode?: number
			}[]
			expect(resolved[0].ok).toBe(true)
			expect(resolved[0].jobId).toBe(jobId)
			expect(resolved[0].state).toBe("exited")
			expect(resolved[0].stdout).toContain("RECEIPT_OK")
			expect(resolved[0].exitCode).toBe(0)

			// RE-RESOLVE the SAME identity (retention / idempotence).
			const reResolved = (await statusTool.execute({ jobId, waitMs: 0 }, undefined as never)) as {
				ok: boolean
				jobId?: string
				state?: string
				stdout?: string
			}[]
			expect(reResolved[0].ok).toBe(true)
			expect(reResolved[0].jobId).toBe(jobId)
			expect(reResolved[0].state).toBe("exited")
			expect(reResolved[0].stdout).toContain("RECEIPT_OK")

			// DEADLINE / CANCELLATION BOUNDARY (EAW-W07): a cancelled
			// job reports its OWN distinct terminal state — never a
			// fabricated success, and never a running state.
			const longStart = await manager.start({
				command: "sleep 30",
				cwd: process.cwd(),
				waitBudgetMs: 300,
				executionDeadlineMs: 60_000,
			})
			expect(longStart.state).toBe("running")
			const cancel = await manager.cancel({ jobId: longStart.jobId })
			expect(cancel.ok).toBe(true)
			const afterCancel = await manager.status({ jobId: longStart.jobId, waitMs: 0 })
			expect(afterCancel.ok).toBe(true)
			expect(afterCancel.ok && afterCancel.snapshot.state).toBe("cancelled")

			const measured = {
				witnessId: "EAW-W05/W07",
				evidenceClass: "SYNTHETIC_REAL",
				receiptResolutionResult: "RESOLVED",
				receiptJobId: jobId,
				receiptState: resolved[0].state,
				receiptExitCode: resolved[0].exitCode,
				reResolutionResult: "RESOLVED_AGAIN",
				reResolutionSameIdentity: reResolved[0].jobId === jobId,
				cancelledJobTerminalState: afterCancel.ok ? afterCancel.snapshot.state : "UNOBSERVABLE",
				scopeLimit:
					"Same-manager terminal snapshot resolution and re-resolution only. Factory verification receipt availability across unexecuted lifecycle transitions (checkpoint / TWL reselection / Resume) is NOT claimed — see EAW-W08 / EAW-W09.",
				verdict: "SAME_MANAGER_TERMINAL_SNAPSHOT_RESOLVES_AND_RETAINS",
			}
			// eslint-disable-next-line no-console
			console.log(`EAW01_W6 ${JSON.stringify(measured)}`)
		} finally {
			await manager.dispose()
		}
	}, 120_000)
})
