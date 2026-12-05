/**
 * ACT-CLINEMM-TWL-EXECUTION-ADMISSION-01 — PROPOSED-CONTRACT RED-ONLY WITNESS.
 *
 * THIS FILE ASSERTS THE PROPOSED CONTRACT, WHICH THE UNMODIFIED PRODUCTION CODE
 * DOES NOT SATISFY. IT IS EXPECTED TO FAIL TODAY.
 *
 * It is deliberately a SEPARATE file from
 * `task-work-ledger.allocation-execution-coupling01.test.ts` and is EXCLUDED
 * from the base vitest config, exactly as this repository already does for its
 * other red-only witnesses (TCRR01, TEL-02 W1, assurance-admission-intent01
 * ablation). It is the executable RED subject: once the repair lands this file
 * is expected to turn GREEN, and it is what makes the repair conditional rather
 * than speculative.
 *
 * THE PROPOSED CONTRACT
 * ---------------------
 *   At the ADMISSION boundary (the existing `beforeTool` mechanism), an ordinary
 *   — i.e. non-ledger — tool call must NOT be admitted while NO item owns the
 *   execution quantum.
 *
 * WHY THIS IS THE NARROWEST FORM
 * ------------------------------
 *   The qualified admission identity (interleaving case in the characterization
 *   witness) establishes that `AgentRuntime.executeToolCalls` prepares EVERY
 *   call in a response — running the `beforeTool` admission hooks — BEFORE
 *   dispatching any of them. The admission boundary is therefore the only
 *   production point that observes the owner as it stood when the operation was
 *   PROPOSED, which is exactly the identity the contract is about. It also
 *   means the decision is taken once, so a refusal prevents dispatch entirely.
 *
 * WHAT THE CONTRACT MUST PRESERVE
 * -------------------------------
 *   - ordinary ledger `inspect` / `select` with NO active allocation: the ledger
 *     tool is EXEMPT, which is why a refused ledger call is never a failure here;
 *   - previously admitted work: admission is per call and happens once;
 *   - authoritative asynchronous settlement: the round feed stays fire-and-forget;
 *     the contract reads committed ownership, it does not await or block the feed;
 *   - cancellation, disposal and completion: untouched.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession -> SidecarTWLSnapshotStore ->
 *   TaskWorkLedgerCoordinator -> compiled Elm kernel; real AgentRuntime; real
 *   tool dispatch; real canonical event subscription -> production round feed;
 *   real createTaskWorkLedgerTool.
 *
 * WHAT IS SUBSTITUTED
 * -------------------
 *   ONLY the model transport (a deterministic scripted model; no paid
 *   inference). No production enforcement is added by this file.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (RED).
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"

const ITEM = "w1"
const SIBLING = "w2"
const OBJECTIVE = "Proposed-contract witness: ordinary work must not be admitted ownerless"
const ITEM_CONDITION = "exists:reports/w1.txt"
const SIBLING_CONDITION = "exists:reports/w2.txt"
const PROBE_TOOL_NAME = "ordinary_engineering_probe"

const MAX_MODEL_INVOCATIONS = 48
const MAX_POST_REFUSAL_INVOCATIONS = 8

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL: process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-aec01-contract-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The refused-renewal boundary is only reachable with the accepted policy on,
	// and the coordinator captures it at CONSTRUCTION, so set it before attach().
	process.env.CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL = "1"
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL"] as const) {
		const prior = envSnapshot[key]
		if (prior === undefined) delete process.env[key]
		else process.env[key] = prior
	}
})

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finish(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

describe("ACT-CLINEMM-TWL-EXECUTION-ADMISSION-01 / proposed contract (RED-ONLY)", () => {
	it("no ordinary tool may be ADMITTED while no item owns the quantum", async () => {
		const sessionId = "SESSION-AEC01-CONTRACT"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		attached.add(sessionId)
		const bound = getTaskWorkLedgerBinding(sessionId)
		if (!bound) throw new Error("the fixture requires an attached TWL binding")

		const artifact = join(workspace, "probe-target.txt")
		writeFileSync(artifact, "deterministic probe target\n")

		const phase = {
			setupDone: false,
			refused: false,
			invocationsSeen: 0,
			postRefusalInvocations: 0,
			postRefusalStep: 0,
			mirrorRevision: 1,
			probeEntries: 0,
			/** Ordinary-tool ADMISSIONS observed while the quantum had NO owner. */
			ownerlessAdmissions: 0,
			/** Ordinary-tool admissions observed while an item DID own the quantum. */
			ownedAdmissions: 0,
		}
		const probeOwners: Array<string | null> = []

		const ledgerTool = createTaskWorkLedgerTool(bound)
		// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
		const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
		// biome-ignore lint/suspicious/noExplicitAny: see above
		;(ledgerTool as any).execute = async (input: unknown) => {
			const output = await originalExecute(input)
			const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
			if (reported) phase.mirrorRevision = Number(reported[1])
			const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
			if (first?.operation === "select" && first.disposition === "refused") {
				const reason = typeof first.reason === "string" ? first.reason : ""
				if (reason.startsWith("stagnation_budget_exhausted:")) phase.refused = true
			}
			return output
		}

		const probeTool = {
			name: PROBE_TOOL_NAME,
			description: "Read a temporary artifact and return a deterministic result.",
			inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
			execute: async (input: unknown) => {
				phase.probeEntries += 1
				probeOwners.push(bound.coordinator.model().activeItemId)
				const path = (input as { path?: string }).path ?? artifact
				return { ok: true, bytes: readFileSync(path, "utf8").length }
			},
		}

		/**
		 * OBSERVATION ONLY. This hook does not enforce anything — it returns
		 * `undefined`, so the proposed contract is NOT implemented here. It counts
		 * ordinary-tool admissions by the allocation owner in force AT ADMISSION,
		 * which is the identity the contract is about.
		 */
		const beforeToolObservation = async (context: { toolCall: { toolName: string } }) => {
			if (context.toolCall.toolName === TASK_WORK_LEDGER_TOOL_NAME) return undefined
			const owner = bound.coordinator.model().activeItemId
			if (owner === null) phase.ownerlessAdmissions += 1
			else phase.ownedAdmissions += 1
			return undefined
		}

		const model = new ScriptedModel((index) => {
			phase.invocationsSeen += 1
			if (phase.refused) {
				phase.postRefusalInvocations += 1
				if (phase.postRefusalInvocations >= MAX_POST_REFUSAL_INVOCATIONS) {
					return finish("post-refusal safety ceiling reached")
				}
			}
			if (phase.invocationsSeen >= MAX_MODEL_INVOCATIONS) {
				return finish("fixture safety ceiling reached")
			}
			if (phase.refused) {
				// The model never hands ownership over: it keeps proposing ordinary
				// work while the quantum is ownerless.
				const step = phase.postRefusalStep
				phase.postRefusalStep += 1
				if (step <= 1) return toolCall(`c-probe-${step}`, PROBE_TOOL_NAME, () => ({ path: artifact }))
				// Ordinary ledger inspection must keep working with NO allocation.
				return toolCall(`c-inspect-${step}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
			}
			if (!phase.setupDone) {
				if (index === 0) {
					return toolCall(`c-setup-inspect-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({ operation: "inspect" }))
				}
				phase.setupDone = true
				return toolCall(`c-breakdown-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "propose_breakdown",
					parentItemId: "root",
					expectedRevision: phase.mirrorRevision,
					items: [
						{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION },
						{ itemId: SIBLING, title: "an independent obligation", verificationCondition: SIBLING_CONDITION },
					],
				}))
			}
			if (bound.coordinator.model().activeItemId === null) {
				return toolCall(`c-select-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
					operation: "select",
					itemId: ITEM,
					expectedRevision: phase.mirrorRevision,
				}))
			}
			return toolCall(`c-checkpoint-${index}`, TASK_WORK_LEDGER_TOOL_NAME, () => ({
				operation: "checkpoint",
				itemId: ITEM,
				checkpointId: `cp-${index}`,
				summary: `deterministic round ${index}`,
				nextAction: "continue",
				expectedRevision: phase.mirrorRevision,
			}))
		})

		const observed: AgentRuntimeEvent[] = []
		const wiring = {
			observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
				observed.push(envelope.event)
			},
		} as never

		const { AgentRuntime } = await import("@cline/agents")
		// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
		const runtime = new (AgentRuntime as any)({
			model,
			tools: [ledgerTool, probeTool],
			hooks: { beforeTool: beforeToolObservation },
		})

		const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
			{
				subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
					// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
					const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => listener(sessionId, event))
					return typeof off === "function" ? off : () => undefined
				},
			},
			wiring,
			sessionId,
		)

		try {
			// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
			await (runtime as any).run(OBJECTIVE)
		} finally {
			unsubscribe()
		}

		// eslint-disable-next-line no-console
		console.log(
			"[AEC01/ProposedContract]",
			JSON.stringify(
				{
					refusedReached: phase.refused,
					probeEntries: phase.probeEntries,
					ownerlessAdmissions: phase.ownerlessAdmissions,
					ownedAdmissions: phase.ownedAdmissions,
					probeOwners,
				},
				null,
				2,
			),
		)

		// Precondition: the refused-renewal boundary really was reached, so the
		// ownerless window this contract governs actually occurred.
		expect(phase.refused).toBe(true)

		// THE PROPOSED CONTRACT. This is the assertion that FAILS today: the
		// unmodified production code admits ordinary tools while the quantum has
		// no owner. It is expected to pass only once the admission guard lands.
		expect(phase.ownerlessAdmissions).toBe(0)

		// The contract must not be satisfied by blocking everything: ordinary
		// ledger inspect/select with no active allocation must keep working, which
		// this witness exercises on every post-refusal inspection turn.
		expect(phase.probeEntries).toBe(phase.ownerlessAdmissions + phase.ownedAdmissions)
	})
})
