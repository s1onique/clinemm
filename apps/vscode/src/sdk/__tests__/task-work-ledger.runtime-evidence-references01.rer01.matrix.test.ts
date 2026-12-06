/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01) — W2 CONSERVATION
 * MATRIX.
 *
 * This file exercises the MINIMUM CONSERVATION MATRIX the ACT specifies, row by
 * row, against the REAL production seams: the real `CommandJobManager` (the
 * host's command runtime), the real TWL coordinator, the real durable sidecar
 * store, the real compiled Elm kernel, and the real evidence resolver.
 *
 * It does NOT substitute a fixture for the resolver. Every row below drives the
 * same `resolveEvidenceRef` chain the attestation path uses.
 *
 * THE ROWS (ACT §6 minimum conservation matrix)
 * ---------------------------------------------
 *  1. Valid same-owner runtime observation  -> ACCEPTED under the applicable
 *     assurance policy.
 *  2. Fabricated or unknown reference        -> REJECTED.
 *  3. Foreign task/session evidence          -> REJECTED unless the incumbent
 *     reuse policy explicitly authorizes it.
 *  4. Running job presented as terminal      -> REJECTED as terminal evidence.
 *  5. Actual nonzero command exit            -> the FAILURE outcome is
 *     preserved; no manufactured success.
 *  6. Missing or evicted evidence             -> truthful unavailable/rejected.
 *  7. Machine-checkable verification item     -> CANNOT be bypassed through
 *     semantic attestation.
 *  8. Existing valid file reference           -> CONSERVED.
 *  9. Existing forbidden filesystem path      -> STILL REJECTED.
 * 10. Authorized evidence reuse               -> CONSERVED where the incumbent
 *     contract permits it.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { createRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-authority"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `rer01-matrix-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function token(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

interface LedgerOptions {
	readonly label: string
	readonly sessionId: string
	readonly manager: CommandJobManager
	readonly ownerSessionId?: string
}

/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1).
 *
 * The REAL launch ownership of a command.
 *
 * The incumbent `CommandJobManager` stamps `ownerSessionId: context?.sessionId`
 * on every job it launches (`command-job-manager.ts:2566`). A command launched
 * WITHOUT a session-bearing context therefore produces an OWNERLESS
 * observation — and under the CORRECTED (fail-closed) ownership contract such
 * an observation is NOT citable by any session unless an incumbent authority
 * explicitly authorizes it.
 *
 * The positive fixtures MUST therefore supply the ACTUAL launch ownership.
 * This helper returns the same `AgentToolContext` shape the production runtime
 * passes, carrying the session identity, so the manager stamps the real owner
 * and the attestation path can assert the resulting owner stamp.
 */
function launchContext(sessionId: string): { sessionId: string; agentId: string; iteration: number } {
	return { sessionId, agentId: `agent-${sessionId}`, iteration: 0 }
}

async function openLedger(options: LedgerOptions): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: options.sessionId,
		taskId: options.sessionId,
		objective: "Qualify the runtime evidence reference contract",
		completionCondition: "The runtime evidence contract behaves as specified",
		items: [],
		enabled: true,
		sessionsDir: tempRoot(options.label + "-sessions"),
		workspaceRoots: [tempRoot(options.label + "-ws")],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		runtimeObservations: createRuntimeObservationAuthority(options.manager),
		runtimeObservationOwnerSessionId: options.ownerSessionId ?? options.sessionId,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

async function proposeAndSelect(ledger: TaskWorkLedgerSessionBinding, itemId: string, condition: string): Promise<void> {
	const proposed = await invokeTool(ledger, {
		operation: "propose_breakdown",
		expectedRevision: token(ledger),
		parentItemId: "root",
		items: [{ itemId, title: itemId, verificationCondition: condition }],
	})
	expect(proposed.ok).toBe(true)
	const selected = await invokeTool(ledger, {
		operation: "select",
		expectedRevision: token(ledger),
		itemId,
	})
	expect(selected.ok).toBe(true)
}

describe("RER-01 W2 — runtime evidence reference conservation matrix", () => {
	test("row 1: a valid same-owner runtime observation is ACCEPTED and yields an ATTESTED (not verified) item", async () => {
		const manager = new CommandJobManager()
		const ledger = await openLedger({ label: "row1", sessionId: "rer01-row1", manager })
		const started = await manager.start(
			{
				command: "printf 'RER01_ROW1_OK\\n'",
				cwd: tempRoot("row1-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			// RER-01 C1: supply the ACTUAL launch ownership, so the manager
			// stamps the owner the ownership contract requires.
			launchContext("rer01-row1") as never,
		)
		expect(started.state).not.toBe("running")
		// The resulting owner stamp is the REAL launch owner.
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe("rer01-row1")
		await proposeAndSelect(ledger, "ok01", "The command printed RER01_ROW1_OK")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "ok01",
			account: "The command printed RER01_ROW1_OK",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(true)
		const settled = item(ledger, "ok01")
		expect(settled?.state).toBe("attested")
		// I04: the assurance class is NOT upgraded by a runtime reference.
		expect(settled?.state).not.toBe("verified")
		expect(settled?.assuranceRequirement).toBe("semantic_attestation")
		// The durable record binds the claim to the observation it cites.
		expect(settled?.attestations?.at(-1)?.evidenceRefs).toContain(`command-job:${started.jobId}`)
	})

	test("row 2: a fabricated or unknown reference is REJECTED and names the unusable reference", async () => {
		const manager = new CommandJobManager()
		const ledger = await openLedger({ label: "row2", sessionId: "rer01-row2", manager })
		await proposeAndSelect(ledger, "fake01", "A command ran that the host never observed")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "fake01",
			account: "A command ran",
			evidenceRefs: ["command-job:cmd_does_not_exist"],
		})
		expect(attested.ok).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain("command-job:cmd_does_not_exist")
		// No manufactured success.
		expect(item(ledger, "fake01")?.state).not.toBe("attested")
		expect(item(ledger, "fake01")?.state).not.toBe("verified")
	})

	test("row 4: a RUNNING job is REFUSED as terminal evidence", async () => {
		const manager = new CommandJobManager()
		const ledger = await openLedger({ label: "row4", sessionId: "rer01-row4", manager })
		// A job that is still running: `waitBudgetMs: 0` returns immediately
		// with the job still in the "running" class.
		const started = await manager.start({
			command: "sleep 5",
			cwd: tempRoot("row4-cwd"),
			waitBudgetMs: 0,
			executionDeadlineMs: 30_000,
		})
		expect(started.state).toBe("running")
		await proposeAndSelect(ledger, "running01", "The long command finished")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "running01",
			account: "The command finished",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain(`command-job:${started.jobId}`)
		expect(item(ledger, "running01")?.state).not.toBe("attested")
		await manager.cancel({ jobId: started.jobId, origin: "other:test" })
	})

	test("row 5: a NONZERO command exit is valid evidence of a FAILURE — no manufactured success", async () => {
		const manager = new CommandJobManager()
		const ledger = await openLedger({ label: "row5", sessionId: "rer01-row5", manager })
		const started = await manager.start(
			{
				command: "exit 3",
				cwd: tempRoot("row5-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			// RER-01 C1: supply the ACTUAL launch ownership.
			launchContext("rer01-row5") as never,
		)
		expect(started.state).toBe("exited")
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe("rer01-row5")
		await proposeAndSelect(ledger, "fail01", "The command exited with code 3")

		// Negative evidence is NOT rejected merely because it is negative: the
		// reference resolves against the REAL terminal observation.
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "fail01",
			account: "The command exited with code 3",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(true)
		expect(item(ledger, "fail01")?.state).toBe("attested")
		expect(item(ledger, "fail01")?.state).not.toBe("verified")
	})

	test("row 6: an EVICTED / missing observation is truthfully unavailable", async () => {
		const manager = new CommandJobManager({ maxTerminalJobs: 1 })
		const ledger = await openLedger({ label: "row6", sessionId: "rer01-row6", manager })
		const first = await manager.start(
			{
				command: "printf 'RER01_ROW6_FIRST\\n'",
				cwd: tempRoot("row6-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			// RER-01 C1: supply the ACTUAL launch ownership.
			launchContext("rer01-row6") as never,
		)
		expect(first.state).toBe("exited")
		// A second terminal job evicts the first (bounded FIFO, max 1).
		const second = await manager.start(
			{
				command: "printf 'RER01_ROW6_SECOND\\n'",
				cwd: tempRoot("row6-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext("rer01-row6") as never,
		)
		expect(second.state).toBe("exited")

		await proposeAndSelect(ledger, "evicted01", "The first command printed RER01_ROW6_FIRST")
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "evicted01",
			account: "The first command printed RER01_ROW6_FIRST",
			evidenceRefs: [`command-job:${first.jobId}`],
		})
		// The evicted observation is NOT reported as valid merely because its
		// identifier once existed.
		expect(attested.ok).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain(`command-job:${first.jobId}`)
		expect(item(ledger, "evicted01")?.state).not.toBe("attested")
	})

	test("row 3: a FOREIGN session's runtime observation is REJECTED", async () => {
		const manager = new CommandJobManager()
		// The job is launched under a DIFFERENT owner session than the ledger's.
		const started = await manager.start(
			{
				command: "printf 'RER01_ROW3_FOREIGN\\n'",
				cwd: tempRoot("row3-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			{ sessionId: "the-other-session" } as never,
		)
		expect(started.state).not.toBe("running")
		expect(started.jobId).toBeTruthy()

		// The ledger's owner is a DIFFERENT session, so the observation is
		// foreign to it (I03).
		const ledger = await openLedger({
			label: "row3",
			sessionId: "rer01-row3",
			manager,
			ownerSessionId: "rer01-row3",
		})
		await proposeAndSelect(ledger, "foreign01", "A command ran in another session")
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "foreign01",
			account: "A command ran",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain(`command-job:${started.jobId}`)
		expect(item(ledger, "foreign01")?.state).not.toBe("attested")
	})

	test("row 7: a MACHINE-CHECKABLE obligation cannot be bypassed through semantic attestation", async () => {
		const manager = new CommandJobManager()
		const ledger = await openLedger({ label: "row7", sessionId: "rer01-row7", manager })
		const started = await manager.start(
			{
				command: "printf 'RER01_ROW7_OK\\n'",
				cwd: tempRoot("row7-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			// RER-01 C1: supply the ACTUAL launch ownership.
			launchContext("rer01-row7") as never,
		)
		expect(started.state).not.toBe("running")
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe("rer01-row7")

		// A machine-checkable condition: the host owns its disposition.
		const proposed = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: token(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "machine01",
					title: "Machine-checkable obligation",
					verificationCondition: "exists:never-written-by-this-witness.txt",
				},
			],
		})
		expect(proposed.ok).toBe(true)
		expect(item(ledger, "machine01")?.assuranceRequirement).toBe("host_verification")

		const selected = await invokeTool(ledger, {
			operation: "select",
			expectedRevision: token(ledger),
			itemId: "machine01",
		})
		expect(selected.ok).toBe(true)

		// The runtime reference must NOT discharge it.
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "machine01",
			account: "The command ran",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(false)
		const settled = item(ledger, "machine01")
		expect(settled?.state).not.toBe("attested")
		expect(settled?.state).not.toBe("verified")
		expect(settled?.assuranceRequirement).toBe("host_verification")
	})

	test("row 8: an EXISTING valid file reference is CONSERVED, and row 9: a forbidden path is STILL rejected", async () => {
		const manager = new CommandJobManager()
		const workspace = tempRoot("row8-ws")
		const binding = await openTaskWorkLedgerForSession({
			sessionId: "rer01-row8",
			taskId: "rer01-row8",
			objective: "Qualify the runtime evidence reference contract",
			completionCondition: "The runtime evidence contract behaves as specified",
			items: [],
			enabled: true,
			sessionsDir: tempRoot("row8-sessions"),
			workspaceRoots: [workspace],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			runtimeObservations: createRuntimeObservationAuthority(manager),
			runtimeObservationOwnerSessionId: "rer01-row8",
		})
		expect(binding).not.toBeNull()
		const ledger = binding as TaskWorkLedgerSessionBinding

		// An ordinary file inside the authorized workspace.
		const artifact = path.join(workspace, "report.txt")
		fs.writeFileSync(artifact, "RER01_ROW8_CONTENT\n")

		await proposeAndSelect(ledger, "file01", "The report file contains RER01_ROW8_CONTENT")
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "file01",
			account: "The report file contains RER01_ROW8_CONTENT",
			evidenceRefs: [artifact],
		})
		// Row 8: the incumbent filesystem reference still works.
		expect(attested.ok).toBe(true)
		expect(item(ledger, "file01")?.state).toBe("attested")

		// Row 9: a forbidden path (outside the authorized roots) is still
		// rejected. The runtime reference capability did NOT relax the
		// filesystem containment boundary (I06).
		const outside = tempRoot("row8-outside")
		const secret = path.join(outside, "secret.txt")
		fs.writeFileSync(secret, "RER01_ROW8_SECRET\n")

		await proposeAndSelect(ledger, "forbidden01", "A file outside the workspace was read")
		const forbidden = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "forbidden01",
			account: "The file outside the workspace was read",
			evidenceRefs: [secret],
		})
		expect(forbidden.ok).toBe(false)
		expect(forbidden.unresolvedEvidenceRefs).toContain(secret)
		expect(item(ledger, "forbidden01")?.state).not.toBe("attested")
	})

	test("row 10: an AUTHORIZED reuse of the SAME runtime observation across two obligations is CONSERVED", async () => {
		const manager = new CommandJobManager()
		const ledger = await openLedger({ label: "row10", sessionId: "rer01-row10", manager })
		const started = await manager.start(
			{
				command: "printf 'RER01_ROW10_OK\\n'",
				cwd: tempRoot("row10-cwd"),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			// RER-01 C1: supply the ACTUAL launch ownership.
			launchContext("rer01-row10") as never,
		)
		expect(started.state).not.toBe("running")
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe("rer01-row10")

		// The SAME observation cites two obligations of the SAME owner session.
		// The incumbent contract permits reuse of a valid reference within the
		// session's own scope; RER-01 must not introduce a stricter ownership
		// restriction merely because the reference is a runtime reference (I03).
		await proposeAndSelect(ledger, "reuse01", "The command printed RER01_ROW10_OK")
		const first = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "reuse01",
			account: "The command printed RER01_ROW10_OK",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(first.ok).toBe(true)

		await proposeAndSelect(ledger, "reuse02", "The command printed RER01_ROW10_OK")
		const second = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "reuse02",
			account: "The command printed RER01_ROW10_OK",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(second.ok).toBe(true)
		expect(item(ledger, "reuse01")?.state).toBe("attested")
		expect(item(ledger, "reuse02")?.state).toBe("attested")
	})
})
