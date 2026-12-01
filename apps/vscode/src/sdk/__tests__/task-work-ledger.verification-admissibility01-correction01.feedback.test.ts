/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W5) — BOUNDED
 * FEEDBACK AND ADMISSION CONTROLS.
 *
 * WHY
 * ---
 * A refusal is only useful if the MODEL can tell the six different facts apart.
 * The frozen live session was told `artifact unreadable: /tmp/roundc/phase0.txt`
 * while the artifact was present and readable by the operator: the message named
 * the wrong cause and pointed the model at the wrong repair.
 *
 * WHAT IS PINNED HERE (through ACTUAL TOOL RESULTS, not direct verifier calls)
 * --------------------------------------------------------------------------
 *   1. MISSING ARTIFACT               — the artifact is not there;
 *   2. MISSING REQUIRED MARKER        — the artifact is there and lacks a marker;
 *   3. OUTSIDE OBSERVATION AUTHORITY  — the name is not inside any root;
 *   4. AMBIGUOUS REFERENCE            — the name identifies two artifacts;
 *   5. UNREADABLE AUTHORIZED ARTIFACT — inside a root, present, unreadable;
 *   6. UNAVAILABLE OBSERVATION AUTHORITY — the host has no roots at all.
 *
 * Also pinned:
 *
 *   - a COMMITTED operation is not a VERIFIED predicate (the item is committed
 *     and still unverified);
 *   - ordinary read-only `inspect` does not classify artifacts that carry no
 *     machine-checkable condition (no unnecessary work);
 *   - the INITIAL ROOT condition is subject to the SAME admission guard (this
 *     was a real bypass: the root condition was never checked, and a session
 *     could be initialized with an unobservable root obligation).
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

class ScriptedModel implements AgentModel {
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(_request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

const SESSION_ID = "SESSION-TWL-W5-FEEDBACK"
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}
let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = fs.mkdtempSync(path.join(os.tmpdir(), "twl-w5-"))
	sessionsDir = path.join(root, "sessions")
	workspace = path.join(root, "workspace")
	fs.mkdirSync(sessionsDir, { recursive: true })
	fs.mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = path.join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const id of [SESSION_ID, "SESSION-TWL-W5-NOAUTH"]) {
		if (getTaskWorkLedgerBinding(id)) disposeTaskWorkLedgerBinding(id)
	}
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
	fs.rmSync(root, { recursive: true, force: true })
})

interface ToolRun {
	readonly results: Array<Record<string, unknown>>
	readonly classifications: number
}

/** Drive the REAL TWL tool through the REAL runtime dispatch. */
async function runTool(
	steps: Array<() => AgentModelEvent[]>,
	mirror: { value: number },
	counter: { value: number },
): Promise<ToolRun> {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = getTaskWorkLedgerBinding(SESSION_ID)
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	const results: Array<Record<string, unknown>> = []
	type Executable = { execute: (input: unknown) => Promise<unknown> }
	const executable = tool as unknown as Executable
	const originalExecute = executable.execute.bind(executable)
	executable.execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const first = Array.isArray(output) ? output[0] : output
		results.push(first as Record<string, unknown>)
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) mirror.value = Number(reported[1])
		return output
	}
	// Count the artifact classification a read-only inspect performs.
	type Coordinator = { classifyArtifact: (value: string) => unknown }
	const coordinator = binding.coordinator as unknown as Coordinator
	const originalClassify = coordinator.classifyArtifact.bind(coordinator)
	coordinator.classifyArtifact = (value: string) => {
		counter.value += 1
		return originalClassify(value)
	}

	type Runnable = { run: (prompt: string) => Promise<unknown> }
	const Runtime = AgentRuntime as unknown as new (options: unknown) => Runnable
	await new Runtime({ model: new ScriptedModel(steps), tools: [tool] }).run("inspect and verify")
	return { results, classifications: counter.value }
}

function step(toolCallId: string, payload: () => Record<string, unknown>, revision: { value: number }) {
	return (): AgentModelEvent[] => [
		{
			type: "tool-call-delta",
			toolCallId,
			toolName: TASK_WORK_LEDGER_TOOL_NAME,
			inputText: JSON.stringify({ ...payload(), expectedRevision: revision.value }),
		},
		{ type: "finish", reason: "tool-calls" },
	]
}

describe("W5 — model-facing verification feedback distinguishes the six facts", () => {
	it("names missing artifact, missing marker, outside authority, ambiguity and unreadable differently", async () => {
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: "Produce and account for the phase artifacts",
			mode: "act",
			completionCondition: "The phase artifacts are complete",
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		const coordinator = binding.coordinator
		const evidenceDir = path.join(sessionsDir, `${SESSION_ID}.evidence`)

		// Fixtures for the distinct causes.
		const absent = path.join(evidenceDir, "absent.txt")
		const noMarker = path.join(evidenceDir, "nomarker.txt")
		fs.writeFileSync(noMarker, "SOMETHING ELSE\n", "utf8")
		const locked = path.join(evidenceDir, "locked.txt")
		fs.writeFileSync(locked, "NEEDLE\n", "utf8")
		fs.chmodSync(locked, 0o000)
		const outside = path.join(root, "outside", "phase0.txt")
		fs.mkdirSync(path.dirname(outside), { recursive: true })
		fs.writeFileSync(outside, "NEEDLE\n", "utf8")
		// Ambiguity: the same RELATIVE name under two authorized roots.
		fs.writeFileSync(path.join(evidenceDir, "dup.txt"), "E\n", "utf8")
		fs.writeFileSync(path.join(workspace, "dup.txt"), "W\n", "utf8")

		// The items exist first (committed through the trusted seam), so the
		// scripted tool calls below are about RESULT TEXT, not about ownership.
		const requested = await coordinator.proposeBreakdown("root", [
			{ itemId: "cA", title: "produce absent", parentItemId: "root", verificationCondition: `exists:${absent}` },
			{ itemId: "cB", title: "marked file", parentItemId: "root", verificationCondition: `structure:${noMarker}:NEEDLE` },
			{ itemId: "cE", title: "locked file", parentItemId: "root", verificationCondition: `structure:${locked}:NEEDLE` },
			{ itemId: "cS", title: "semantic account", parentItemId: "root", verificationCondition: "The account is accurate" },
		])
		expect(requested.kind).toBe("committed")

		const revision = { value: coordinator.engineeringRevisionValue() }
		const counter = { value: 0 }
		const steps = [
			// (3) OUTSIDE OBSERVATION AUTHORITY — refused at admission.
			step(
				"s2",
				() => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					items: [{ itemId: "cC", title: "outside", parentItemId: "root", verificationCondition: `exists:${outside}` }],
				}),
				revision,
			),
			// (4) AMBIGUOUS REFERENCE — refused at admission.
			step(
				"s3",
				() => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					items: [{ itemId: "cD", title: "duplicate", parentItemId: "root", verificationCondition: "exists:dup.txt" }],
				}),
				revision,
			),
			step("s4", () => ({ operation: "request_verification", itemId: "cA" }), revision),
			step("s5", () => ({ operation: "request_verification", itemId: "cB" }), revision),
			step("s6", () => ({ operation: "request_verification", itemId: "cE" }), revision),
			step("s7", () => ({ operation: "inspect" }), revision),
		]
		const run = await runTool(steps, revision, counter)
		const [outsideResult, ambiguousResult, missingResult, markerResult, unreadableResult, inspectResult] = run.results

		expect(outsideResult?.ok).toBe(false)
		expect(JSON.stringify(outsideResult)).toContain("artifact_outside_observation_authority")
		expect(JSON.stringify(ambiguousResult)).toContain("artifact_ambiguous")
		expect(JSON.stringify(missingResult)).toContain("artifact missing")
		expect(JSON.stringify(markerResult)).toContain("structure marker")
		// UNREADABLE but AUTHORIZED: names the artifact, and never claims that the
		// location is outside the host's authority.
		expect(JSON.stringify(unreadableResult)).toContain("artifact unreadable")
		expect(JSON.stringify(unreadableResult)).not.toContain("outside host observation authority")

		// COMMITTED is not VERIFIED.
		const ledger = coordinator.model()
		for (const itemId of ["cA", "cB", "cE", "cS"]) {
			expect(ledger.items.find((item) => item.itemId === itemId)?.state).not.toBe("verified")
		}
		expect(inspectResult?.operation).toBe("inspect")
		expect(coordinator.model().items.filter((item) => item.state === "verified")).toEqual([])
		// Read-only inspect performs no UNNECESSARY classification: only items with a
		// machine-checkable condition are classified, never the semantic one.
		expect(run.classifications).toBeLessThanOrEqual(3)
	})

	/**
	 * (6) UNAVAILABLE OBSERVATION AUTHORITY, and the INITIAL ROOT bypass.
	 *
	 * These two go together because they are the two ways an obligation can be
	 * unsatisfiable BY CONSTRUCTION rather than by missing work: no authority at
	 * all, and a root condition that was never checked against the authority.
	 */
	it("reports unavailable observation authority, and refuses an unobservable INITIAL ROOT condition", async () => {
		// (6) A session with NO observation authority at all. `workspaceRoots: []`
		// and no grant: the ledger exists but the host can observe nothing.
		const noAuthority = await openTaskWorkLedgerForSession({
			sessionId: "SESSION-TWL-W5-NOAUTH",
			taskId: "SESSION-TWL-W5-NOAUTH",
			objective: "Produce an artifact",
			completionCondition: "The artifact is produced",
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [],
		})
		expect(noAuthority).not.toBeNull()
		if (!noAuthority) return
		const tool = buildTaskWorkLedgerTool(noAuthority, () => true)
		const result = (await tool.execute(
			{
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: noAuthority.coordinator.engineeringRevisionValue(),
				items: [{ itemId: "c1", title: "produce", parentItemId: "root", verificationCondition: "exists:anything.txt" }],
			},
			// The tool takes the SDK's AgentToolContext; this control exercises the
			// ledger seam only, and the tool does not read it.
			{} as never,
		)) as Array<Record<string, unknown>>
		const refusal = result[0] as Record<string, unknown>
		expect(refusal.ok).toBe(false)
		expect(JSON.stringify(refusal)).toContain("observation_authority_unavailable")
		// The guidance says the honest thing: the host has NO authority, rather than
		// blaming the artifact's location.
		expect(JSON.stringify(refusal)).toContain("NO observation authority")

		// The INITIAL ROOT condition is subject to the SAME admission guard. Before
		// the correction the root was exempt, so this initialization committed an
		// unobservable host-verification obligation that could never be settled.
		const outside = path.join(root, "outside", "phase0.txt")
		let refusalMessage = ""
		try {
			await openTaskWorkLedgerForSession({
				sessionId: "SESSION-TWL-W5-ROOT",
				taskId: "SESSION-TWL-W5-ROOT",
				objective: "Produce the phase report",
				completionCondition: `structure:${outside}:PHASE0-ENTRY|PHASE0-EXIT`,
				items: [],
				enabled: true,
				sessionsDir,
				workspaceRoots: [workspace],
			})
		} catch (error) {
			refusalMessage = error instanceof Error ? error.message : String(error)
		}
		expect(refusalMessage).toContain("root (artifact_outside_observation_authority")
	})
})
