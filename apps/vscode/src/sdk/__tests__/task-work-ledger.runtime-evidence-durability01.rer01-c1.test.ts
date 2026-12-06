/**
 * ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1)
 * — BOUNDED EVIDENCE CORRECTIONS.
 *
 * This file carries the three bounded evidence corrections the C1 correction
 * names, each against the REAL production seam:
 *
 *   1. THE FOREGROUND `run_commands` AFFORDANCE. The advertised reference
 *      syntax is `command-job:<jobId>` — "the job id is shown in the command's
 *      tool result". The BACKGROUND path exposes `jobId`; the FOREGROUND path
 *      returned bare stdout, so the model could never construct the
 *      reference it was told to cite. This file asserts the foreground
 *      terminal result DOES expose the job id, and that the id it exposes is
 *      the REAL one the manager holds.
 *
 *   2. THE DURABILITY CONTRACT. A successful attestation, followed by
 *      OBSERVATION EVICTION (the runtime observation is bounded and evicted),
 *      followed by REOPENING the PERSISTED ledger. The attested item and its
 *      citation must SURVIVE the reopening: the attestation is a committed
 *      ledger fact, and the loss of the runtime observation afterwards does
 *      not un-commit it. NO new persistence is introduced — the incumbent
 *      durable sidecar store is used exactly as it already is.
 *
 *   3. REFERENCE ADMISSIBILITY vs SEMANTIC RELEVANCE. These are DIFFERENT
 *      questions and are recorded as such: resolving a reference establishes
 *      ADMISSIBILITY (the observation exists, is terminal, and is owned by
 *      the requester); it NEVER establishes that the attestation's ACCOUNT is
 *      true. There is deliberately NO semantic-entailment verifier, and this
 *      file asserts the CONSERVATION of that separation: a citation of a real,
 *      owned, terminal observation is admissible even when the account it
 *      supports is plainly false, and the item still becomes `attested`, never
 *      `verified`.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { createRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-authority"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import { createVscodeRunCommandsTool } from "../vscode-run-commands-tool"

// The foreground tool reads the host's global settings through the
// `StateManager` singleton. The singleton is a PROCESS-wide host facility
// that this focused witness does not initialize; the sibling production
// witness (`background-command-notify-on-terminal01.bcnt01.test.ts`) stubs
// it the same way. The stub is confined to the settings READ the tool
// performs and grants no authority over the evidence path under test.
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `rer01-c1-${label}-`))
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

function launchContext(sessionId: string): { sessionId: string; agentId: string; iteration: number } {
	return { sessionId, agentId: `agent-${sessionId}`, iteration: 0 }
}

describe("RER-01 C1 — bounded evidence corrections", () => {
	test("1: the FOREGROUND run_commands terminal result exposes the REAL job id the advertised reference syntax needs", async () => {
		const manager = new CommandJobManager({ maxWaitBudgetMs: 5_000 })
		const tool = createVscodeRunCommandsTool({
			cwd: process.cwd(),
			getTerminalManager: () => {
				throw new Error("foreground not used")
			},
			vscodeTerminalExecutionMode: "backgroundExec",
			commandJobManager: manager,
			backgroundWaitBudgetMs: 5_000,
		})

		const result = await tool.execute(
			// `notifyOnCompletion` is deliberately NOT set: it is the BACKGROUND
			// notify feature, and enabling it requires the BCB admission
			// authority the host supplies in production. The FOREGROUND terminal
			// result is the affordance under test.
			{ commands: ["echo RER01_C1_FG"] },
			{ sessionId: "rer01-c1-fg", agentId: "fg-agent", iteration: 1 } as never,
		)
		const arr = Array.isArray(result) ? result : []
		const first = arr[0] as { result?: string; error?: string; success?: boolean } | undefined
		const text = first?.result ?? ""

		// The command's own output is preserved VERBATIM.
		expect(text).toContain("RER01_C1_FG")

		// The job id the reference syntax needs is present in the tool result.
		const match = /\[command-job-id\]\s*(\S+)/.exec(text)
		expect(match).not.toBeNull()
		const jobId = match?.[1] ?? ""

		// It is the REAL job id: the manager holds that exact job, and its
		// terminal observation is the one the reference names.
		const observed = manager.observeTerminalJob(jobId)
		expect(observed).not.toBeNull()
		expect(observed?.state).not.toBe("running")

		// And the advertised reference resolves against it for the OWNING
		// session — the foreground affordance is not decorative.
		const authority = createRuntimeObservationAuthority(manager)
		const { resolveRuntimeEvidenceReference } = await import("../task-work-ledger/runtime-evidence-reference")
		expect(resolveRuntimeEvidenceReference(`command-job:${jobId}`, authority, "rer01-c1-fg")).not.toBeNull()
	})

	test("2: an attestation SURVIVES observation eviction and the reopening of the PERSISTED ledger", async () => {
		const manager = new CommandJobManager({ maxTerminalJobs: 1 })
		const sessionsDir = tempRoot("sessions")
		const workspace = tempRoot("ws")
		const SESSION_ID = "rer01-c1-durable"

		const binding = await openTaskWorkLedgerForSession({
			sessionId: SESSION_ID,
			taskId: SESSION_ID,
			objective: "Attest a command's terminal result and keep the attestation across a reopen",
			completionCondition: "The attested command result survives observation eviction and a ledger reopen",
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			runtimeObservations: createRuntimeObservationAuthority(manager),
			runtimeObservationOwnerSessionId: SESSION_ID,
		})
		expect(binding).not.toBeNull()
		const ledger = binding as TaskWorkLedgerSessionBinding

		const proposed = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: token(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "durable01",
					title: "The command printed RER01_C1_DURABLE",
					verificationCondition: "The command printed RER01_C1_DURABLE",
				},
			],
		})
		expect(proposed.ok).toBe(true)
		const selected = await invokeTool(ledger, {
			operation: "select",
			expectedRevision: token(ledger),
			itemId: "durable01",
		})
		expect(selected.ok).toBe(true)

		const started = await manager.start(
			{
				command: "printf 'RER01_C1_DURABLE\\n'",
				cwd: workspace,
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION_ID) as never,
		)
		expect(started.state).not.toBe("running")
		expect(manager.observeTerminalJob(started.jobId)?.ownerSessionId).toBe(SESSION_ID)

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "durable01",
			account: "The command printed RER01_C1_DURABLE",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(true)
		expect(item(ledger, "durable01")?.state).toBe("attested")

		// EVICTION: a further terminal job evicts the observed one (bounded
		// FIFO, maxTerminalJobs = 1). The runtime observation is GONE.
		const evicting = await manager.start(
			{
				command: "printf 'RER01_C1_EVICT\\n'",
				cwd: workspace,
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION_ID) as never,
		)
		expect(evicting.state).not.toBe("running")
		expect(manager.observeTerminalJob(started.jobId)).toBeNull()

		// REOPEN: the persisted ledger is opened again from the SAME durable
		// store. The attestation is a COMMITTED ledger fact: it survives both
		// the eviction of the runtime observation and the reopening.
		ledger.dispose()
		const reopened = await openTaskWorkLedgerForSession({
			sessionId: SESSION_ID,
			taskId: SESSION_ID,
			objective: "Attest a command's terminal result and keep the attestation across a reopen",
			completionCondition: "The attested command result survives observation eviction and a ledger reopen",
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			runtimeObservations: createRuntimeObservationAuthority(manager),
			runtimeObservationOwnerSessionId: SESSION_ID,
		})
		expect(reopened).not.toBeNull()
		const restored = reopened as TaskWorkLedgerSessionBinding
		expect(restored.restored).toBe(true)

		const restoredItem = item(restored, "durable01")
		expect(restoredItem?.state).toBe("attested")
		expect(restoredItem?.state).not.toBe("verified")
		// The citation survives verbatim in the durable record.
		expect(restoredItem?.attestations?.at(-1)?.evidenceRefs).toContain(`command-job:${started.jobId}`)

		// And the item is no longer outstanding: the ledger settled through
		// its existing completion authority.
		expect(restored.projection().mandatoryOutstanding).not.toContain("durable01")
		restored.dispose()
	})

	test("3: reference ADMISSIBILITY is distinct from semantic RELEVANCE — no entailment verifier exists", async () => {
		const manager = new CommandJobManager()
		const SESSION_ID = "rer01-c1-relevance"
		const binding = await openTaskWorkLedgerForSession({
			sessionId: SESSION_ID,
			taskId: SESSION_ID,
			objective: "Record the admissibility/relevance distinction",
			completionCondition: "The distinction between admissibility and relevance is recorded",
			items: [],
			enabled: true,
			sessionsDir: tempRoot("sessions"),
			workspaceRoots: [tempRoot("ws")],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			runtimeObservations: createRuntimeObservationAuthority(manager),
			runtimeObservationOwnerSessionId: SESSION_ID,
		})
		expect(binding).not.toBeNull()
		const ledger = binding as TaskWorkLedgerSessionBinding

		const proposed = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: token(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "relevance01",
					title: "The command printed something entirely different",
					verificationCondition: "The command printed RER01_C1_NEVER_PRINTED",
				},
			],
		})
		expect(proposed.ok).toBe(true)
		const selected = await invokeTool(ledger, {
			operation: "select",
			expectedRevision: token(ledger),
			itemId: "relevance01",
		})
		expect(selected.ok).toBe(true)

		const started = await manager.start(
			{
				command: "printf 'RER01_C1_SOMETHING_ELSE\\n'",
				cwd: process.cwd(),
				waitBudgetMs: 15_000,
				executionDeadlineMs: 30_000,
			},
			launchContext(SESSION_ID) as never,
		)
		expect(started.state).not.toBe("running")

		// The account is plainly FALSE of the observation: the observation
		// exists, is terminal, and is owned by the requester — so it is
		// ADMISSIBLE — but it does not establish the account's truth.
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: token(ledger),
			itemId: "relevance01",
			account: "The command printed RER01_C1_NEVER_PRINTED",
			evidenceRefs: [`command-job:${started.jobId}`],
		})
		expect(attested.ok).toBe(true)

		const settled = item(ledger, "relevance01")
		// ADMISSIBLE: the reference resolved, so the attestation was admitted.
		expect(settled?.state).toBe("attested")
		// NOT RELEVANT-VERIFIED: there is no semantic-entailment verifier, so
		// the item can never reach `verified` through a runtime reference.
		expect(settled?.state).not.toBe("verified")
		expect(settled?.assuranceRequirement).toBe("semantic_attestation")
		ledger.dispose()
	})
})
