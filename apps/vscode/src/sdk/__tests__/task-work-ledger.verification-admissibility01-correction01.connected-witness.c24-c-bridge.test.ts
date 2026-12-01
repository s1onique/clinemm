/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W3) — CONNECTED
 * PRODUCTION WITNESS.
 *
 * WHAT THE PREDECESSOR WITNESS DID NOT ESTABLISH
 * ----------------------------------------------
 * It supplied `observationRoots` DIRECTLY and created the artifact with
 * `fs.writeFileSync`. Both are test-only acts. The ordinary VS Code path
 * supplied workspace authority only, so the connected claim ("a real session can
 * establish a machine-checkable obligation and have the real verifier settle
 * it") was never made of production wiring.
 *
 * THIS WITNESS STARTS WHERE PRODUCTION DOES
 * -----------------------------------------
 *   attachTaskWorkLedgerForStartedSession()   <-- the ordinary identity boundary
 *     (NO observation grant is supplied by this test)
 *     -> session-owned evidence location      <-- host-created, session-bound
 *     -> TaskWorkLedgerCoordinator            <-- commit engine
 *        -> compiled Elm kernel               <-- sole transition authority
 *
 *   AgentRuntime (REAL)
 *     -> createTaskWorkLedgerTool (REAL model tool: inspect/propose/verify)
 *     -> createShellTool (REAL engineering tool: run_commands)  <-- writes the artifact
 *
 * Required engine domain: the REAL `createShellTool` lives in the `@cline/core`
 * bundle, which the base vitest config aliases to a stub. This witness therefore
 * runs under `vitest.config.c2-4-c-bridge.ts` (same domain as the ACO01/ACO03
 * real-shell witnesses) and is excluded from the base config.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (scripted model, real runtime,
 * real tools, real filesystem, real kernel, real sidecar).
 */

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { contractForItem } from "../task-work-ledger/host-verification"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

function ledgerStep(toolCallId: string, input: () => unknown) {
	return (): AgentModelEvent[] => [
		{ type: "tool-call-delta", toolCallId, toolName: TASK_WORK_LEDGER_TOOL_NAME, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function commandStep(toolCallId: string, commands: string[]) {
	return (): AgentModelEvent[] => [
		{ type: "tool-call-delta", toolCallId, toolName: "run_commands", inputText: JSON.stringify({ commands }) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(text: string): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

/** The engineering revision the model last read from a tool result. */
interface ModelRevision {
	value: number
}

const SESSION_ID = "SESSION-TWL-EVIDENCE-WITNESS"
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
	CLINEMM_EXPERIMENTAL_SANDBOX: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
}

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-evidence-witness-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The semantic child must be attestable under the dogfood policy.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	// HOST-SUBSTRATE workaround (same as ACO01/ACO03): the darwin seatbelt is not
	// the subject of this witness, and the real command must reach the filesystem.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	if (getTaskWorkLedgerBinding(SESSION_ID)) disposeTaskWorkLedgerBinding(SESSION_ID)
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	rmSync(root, { recursive: true, force: true })
})

const MARKERS = "PHASE0-ENTRY|PHASE0-EXIT"

/**
 * Drive the REAL AgentRuntime with the REAL TWL tool and the REAL shell tool.
 *
 * Everything here is production composition: the SDK's own dispatch executes
 * each tool call, the TWL tool is the one the extension registers, and
 * `run_commands` is the engineering tool the model actually uses.
 */
async function runRealRuntime(
	steps: Array<() => AgentModelEvent[]>,
	mirror: ModelRevision,
): Promise<Array<Record<string, unknown>>> {
	const { AgentRuntime } = await import("@cline/agents")
	const { createDefaultShellExecutor, createShellTool } = await import("@cline/core")
	const binding = getTaskWorkLedgerBinding(SESSION_ID)
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const model = new ScriptedModel(steps)
	const twlTool = createTaskWorkLedgerTool(binding)
	// The SDK's OWN default shell executor: this is the production `run_commands`
	// implementation, not a test stand-in for it.
	const shellTool = createShellTool(createDefaultShellExecutor(), { cwd: workspace, bashTimeoutMs: 30_000 })

	const results: Array<Record<string, unknown>> = []
	// Instrumentation only: dispatch remains the SDK's. Recording the TWL tool's
	// return value lets the witness read the revision the model would have read,
	// and lets the assertions inspect the ACTUAL disposition of each call.
	type Executable = { execute: (input: unknown) => Promise<unknown> }
	const executable = twlTool as unknown as Executable
	const originalExecute = executable.execute.bind(executable)
	executable.execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const first = Array.isArray(output) ? output[0] : output
		results.push(first as Record<string, unknown>)
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) mirror.value = Number(reported[1])
		return output
	}

	type Runnable = { run: (prompt: string) => Promise<unknown> }
	const Runtime = AgentRuntime as unknown as new (options: unknown) => Runnable
	const runtime = new Runtime({ model, tools: [twlTool, shellTool] })
	await runtime.run("Produce the phase report in the host-observable evidence location")
	return results
}

describe("W3 — connected production witness", () => {
	it("attaches at the ordinary boundary, exposes the evidence location, admits a future artifact, has the REAL tool create it, and has the REAL verifier settle it", async () => {
		// (1) THE ORDINARY BOUNDARY. Nothing test-only is supplied: no observation
		// grant, no artifact, no evidence directory.
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "Produce the phase report in the host-observable evidence location",
			mode: "act",
			// A SEMANTIC root condition: the parent is settled by attestation, so the
			// witness can observe the HOLD and then the resolution.
			completionCondition: "The phase report is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		const coordinator = binding.coordinator

		// The evidence location is HOST-created at the identity boundary.
		const evidenceDir = join(sessionsDir, `${SESSION_ID}.evidence`)
		expect(existsSync(evidenceDir)).toBe(true)
		// (10, pre-condition) The audited repository was not touched by any of it.
		expect(readdirSync(workspace)).toEqual([])

		const artifact = join(evidenceDir, "phase0.txt")
		expect(existsSync(artifact)).toBe(false)
		expect(contractForItem({ itemId: "c1", verificationCondition: `structure:${artifact}:${MARKERS}` }).kind).toBe(
			"artifact_structure",
		)

		const mirror: ModelRevision = { value: 1 }
		const proposal = (toolCallId: string, payload: () => Record<string, unknown>) =>
			ledgerStep(toolCallId, () => ({ ...payload(), expectedRevision: mirror.value }))

		const steps: Array<() => AgentModelEvent[]> = [
			// (2) MODEL-FACING INSPECT exposes the host's own evidence locations.
			ledgerStep("t1", () => ({ operation: "inspect" })),
			// (3) A FUTURE external artifact is ADMITTED (it does not exist yet).
			proposal("t2", () => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				items: [
					{
						itemId: "c1",
						title: "produce the phase report",
						parentItemId: "root",
						verificationCondition: `structure:${artifact}:${MARKERS}`,
					},
					{
						itemId: "c2",
						title: "account for the phase report",
						parentItemId: "root",
						verificationCondition: "The phase report accounts for both phases",
					},
				],
			})),
			// (4) THE REAL ENGINEERING TOOL creates the artifact.
			commandStep("t3", [`mkdir -p '${evidenceDir}' && printf 'PHASE0-ENTRY\\nbody\\nPHASE0-EXIT\\n' > '${artifact}'`]),
			// (5) The item owns the quantum, then the REAL verifier observes it.
			proposal("t4", () => ({ operation: "select", itemId: "c1" })),
			proposal("t5", () => ({ operation: "request_verification", itemId: "c1" })),
			// (6) The semantic child is attested, citing the SAME bounded authority.
			proposal("t6", () => ({ operation: "select", itemId: "c2" })),
			proposal("t7", () => ({
				operation: "attest_completion",
				itemId: "c2",
				account: "Both phases are present in the report the engineering tool produced.",
				evidenceRefs: [artifact],
			})),
			finishStep("phase report produced and accounted for"),
		]

		const results = await runRealRuntime(steps, mirror)

		// (2) The model-facing inspect really exposed the evidence location.
		const inspected = results[0] as { evidenceLocations?: string[] }
		expect(inspected.evidenceLocations).toEqual(expect.arrayContaining([evidenceDir]))
		expect(inspected.evidenceLocations).toEqual(expect.arrayContaining([workspace]))
		// (3) The future artifact was ADMITTED, not refused.
		expect(results[1].disposition).toBe("committed")
		// (4) The REAL engineering tool really wrote the artifact.
		expect(existsSync(artifact)).toBe(true)
		expect(readFileSync(artifact, "utf8")).toContain("PHASE0-EXIT")

		// (5)/(6) The real verifier settled the machine-checkable obligation.
		const ledger = coordinator.model()
		expect(ledger.items.find((item) => item.itemId === "c1")?.state).toBe("verified")

		// (7)/(8) The parent's completion is still HELD while its own obligation is
		// unresolved, and the mandatory children no longer block it.
		expect(ledger.status.kind).not.toBe("terminal")
		const hold = await taskWorkLedgerCompletionHold(SESSION_ID)
		expect(typeof hold).toBe("string")

		// (9) Runtime and durable ledger agree.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)
		expect(durable).not.toBeNull()
		expect(durable?.revision).toBe(coordinator.committedRevision())
		expect(durable?.status).toEqual(ledger.status)

		// (10) The audited repository remains unchanged.
		expect(readdirSync(workspace)).toEqual([])
	})

	/**
	 * ABLATION — the same obligation WITHOUT the production evidence authority.
	 *
	 * The ablation of the WIRING: a session whose evidence location is REFUSED (it
	 * would land inside the audited repository) gets NO grant, so the production
	 * path falls back to the predecessor authority and the predecessor refusal
	 * returns. That is what proves the AUTHORITY — not the test — made the witness
	 * above possible.
	 */
	it("ABLATION: without the production evidence authority the same external condition is REFUSED", async () => {
		const evidenceDir = join(sessionsDir, `${SESSION_ID}.evidence`)
		const artifact = join(evidenceDir, "phase0.txt")

		const insideRepo = join(workspace, ".sessions")
		mkdirSync(insideRepo, { recursive: true })
		const ablated = await attachTaskWorkLedgerForStartedSession({
			sessionId: "SESSION-TWL-ABLATED",
			objective: "Produce the phase report",
			mode: "act",
			completionCondition: "The phase report is complete",
			sessionsDir: insideRepo,
			workspaceRoots: [workspace],
		})
		expect(ablated).not.toBeNull()
		if (!ablated) return
		try {
			// No evidence authority was granted, so the external artifact is outside
			// observation authority and the proposal is refused BEFORE anything is
			// committed.
			const refused = await ablated.coordinator.proposeBreakdown("root", [
				{
					itemId: "c9",
					title: "produce the phase report",
					parentItemId: "root",
					verificationCondition: `exists:${artifact}`,
				},
			])
			expect(refused.kind).toBe("refused")
			if (refused.kind === "refused") {
				expect(refused.violation).toContain("inadmissible_verification_condition")
			}
			const authority = ablated.coordinator.observationAuthority()
			expect(authority).not.toContain(evidenceDir)
			expect(authority).not.toContain(join(insideRepo, "SESSION-TWL-ABLATED.evidence"))
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-ABLATED")
		}
	})

	/**
	 * CROSS-SESSION through the ACTUAL lifecycle: two sessions attached from the
	 * same ordinary boundary. Neither can observe the other's evidence, and the
	 * host never advertises the other session's location.
	 */
	it("CROSS-SESSION: a second session cannot observe the first session's evidence", async () => {
		const first = await attachTaskWorkLedgerForStartedSession({
			sessionId: "SESSION-TWL-X-A",
			objective: "Produce artifact A",
			mode: "act",
			completionCondition: "Artifact A is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(first).not.toBeNull()
		if (!first) return
		const dirA = join(sessionsDir, "SESSION-TWL-X-A.evidence")
		const artifactA = join(dirA, "a.txt")
		mkdirSync(dirA, { recursive: true })
		writeFileSync(artifactA, "A\n", "utf8")

		const second = await attachTaskWorkLedgerForStartedSession({
			sessionId: "SESSION-TWL-X-B",
			objective: "Produce artifact B",
			mode: "act",
			completionCondition: "Artifact B is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(second).not.toBeNull()
		if (!second) return
		try {
			const authorityB = second.coordinator.observationAuthority()
			expect(authorityB).toContain(join(sessionsDir, "SESSION-TWL-X-B.evidence"))
			expect(authorityB).not.toContain(dirA)

			const refused = await second.coordinator.proposeBreakdown("root", [
				{ itemId: "cx", title: "cite A", parentItemId: "root", verificationCondition: `exists:${artifactA}` },
			])
			expect(refused.kind).toBe("refused")
			// ... while its OWNER can observe it.
			expect(first.coordinator.classifyArtifact(artifactA).kind).toBe("admissible")
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-TWL-X-A")
			disposeTaskWorkLedgerBinding("SESSION-TWL-X-B")
		}
	})

	/**
	 * RESTORE through the ACTUAL lifecycle: the binding is disposed (the
	 * legitimate interruption) and re-attached from the durable sidecar. The
	 * evidence location is rediscovered and the previously produced artifact is
	 * still observable — no separate root collection is injected anywhere.
	 */
	it("RESTORE: the same session rediscovers its evidence location and still admits its artifact", async () => {
		const evidenceDir = join(sessionsDir, `${SESSION_ID}.evidence`)
		const artifact = join(evidenceDir, "restore.txt")

		const before = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "Produce the restore artifact",
			mode: "act",
			completionCondition: "The restore artifact is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(before).not.toBeNull()
		if (!before) return
		const committedBefore = before.coordinator.committedRevision()
		// The artifact the restored session must still be able to observe.
		writeFileSync(artifact, "R-ENTRY\nR-EXIT\n", "utf8")
		expect(existsSync(artifact)).toBe(true)

		// Interruption: the in-memory binding is released; durable state remains.
		disposeTaskWorkLedgerBinding(SESSION_ID)
		expect(getTaskWorkLedgerBinding(SESSION_ID)).toBeUndefined()

		const after = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: null,
			mode: "act",
			completionCondition: "The restore artifact is complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(after).not.toBeNull()
		if (!after) return
		expect(after.restored).toBe(true)
		expect(after.coordinator.committedRevision()).toBe(committedBefore)
		// The location was REDISCOVERED from the session identity, not injected.
		expect(after.coordinator.observationAuthority()).toContain(evidenceDir)

		const outcome = await after.coordinator.proposeBreakdown("root", [
			{
				itemId: "cr",
				title: "the restored artifact",
				parentItemId: "root",
				verificationCondition: `structure:${artifact}:R-ENTRY|R-EXIT`,
			},
		])
		expect(outcome.kind).toBe("committed")
	})
})
