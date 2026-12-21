/**
 * ACT-CLINEMM-TDP-03-C1 — W0.2 EXECUTABLE DISPATCH-AUTHORITY DISCRIMINATOR.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 *
 * WHAT IS REAL:
 *   AgentRuntime (the shipped SDK runtime) with the REAL provider-dispatch
 *   observation seam (`modelBehaviorTraceSink.onProviderRequestSubmitted`,
 *   invoked immediately before `config.model.stream`) and the REAL Task Work
 *   Ledger session host (`attachTaskWorkLedgerForStartedSession` -> real
 *   coordinator -> compiled Elm kernel -> real tool surface).
 *
 * The ONLY replaced boundary is model transport: a deterministic offline fake
 * provider whose stream can be HELD in flight. No paid or live call.
 *
 * WHAT THIS DISCRIMINATES:
 *   Q01 — a dispatch under committed item A, a LATER real selection of item B,
 *   a delayed completion of the original dispatch, and the FROZEN original
 *   binding/revision: the dispatch owner is A, the later selection is B, and
 *   the frozen record is never relabelled.
 *   Negative witness — preparation-without-dispatch: a before-model STOP
 *   before the provider stream leaves preparation evidence (beforeModel ran)
 *   but NO dispatch observation; neither a round tick nor preparation alone
 *   certifies a dispatch.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	canonicalLogicalInvocationKey,
	type DispatchAttributionRecord,
	DispatchAttributionStore,
} from "../task-work-ledger/dispatch-attribution"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const SESSION = "SESSION-TDP03C1-DISPATCH-AUTHORITY"
const OBJECTIVE = "Establish the dispatch-authority discriminator read-only"
const SCOPE = { sessionId: SESSION, taskId: "task-tdp03c1", observationEpoch: 0 } as const

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tdp03c1-dispatch-authority-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	writeFileSync(join(workspace, "notes.md"), "# fixture\n", "utf8")
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

async function attach(): Promise<{
	binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId: SESSION,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`no mutation token: ${JSON.stringify(result)}`)
	return value
}

/** A deterministic offline fake provider whose stream can be HELD in flight. */
function heldModel() {
	const requests: unknown[] = []
	let releaseProvider!: () => void
	const release = new Promise<void>((resolve) => {
		releaseProvider = resolve
	})
	let markSubmitted!: () => void
	const submitted = new Promise<void>((resolve) => {
		markSubmitted = resolve
	})
	const model = {
		async stream(request: unknown) {
			requests.push(request)
			markSubmitted()
			return (async function* () {
				await release
				yield { type: "text-delta", text: "done" }
				yield { type: "finish", reason: "stop" }
			})()
		},
	}
	return { model, requests, submitted, release: () => releaseProvider() }
}

interface DispatchObservation {
	sessionId?: string
	runId?: string
	iteration?: number
	modelRequestId?: string
	preparationRequestId?: string
}

// ---------------------------------------------------------------------------
// Q01 — dispatch under A, later selection of B, delayed completion
// ---------------------------------------------------------------------------

describe("W0.2 dispatch authority", () => {
	it("freezes the dispatch owner at the real provider-dispatch seam across a later selection and delayed completion", async () => {
		const { binding, call } = await attach()
		// select root (item A) through the real authority
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")
		// create a second item (B) so a real handoff is reachable
		const broke = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: token(selectedA),
			items: [{ itemId: "item-B", title: "second item", parentItemId: "root", dependencies: [] }],
		})
		expect(broke.disposition).toBe("committed")
		// Decomposing the active item releases the quantum: re-select item A so the
		// dispatch happens under committed item A.
		const reselected = await call({ operation: "select", itemId: "root", expectedRevision: token(broke) })
		expect(reselected.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("root")

		const { model, submitted, release } = heldModel()
		const store = new DispatchAttributionStore(SCOPE)
		const observations: DispatchObservation[] = []
		const capturedAtDispatch: { record: DispatchAttributionRecord | null } = { record: null }
		let ownerAtDispatch: string | null = null
		let revisionAtDispatch = -1

		const sink = {
			onProviderRequestSubmitted: (observation: DispatchObservation) => {
				observations.push(observation)
				// The committed ledger owner read SYNCHRONOUSLY at the dispatch instant.
				const committed = binding.coordinator.model()
				ownerAtDispatch = committed.activeItemId
				revisionAtDispatch = committed.revision
				capturedAtDispatch.record = store.captureDispatch({
					key: {
						sessionId: SCOPE.sessionId,
						taskId: SCOPE.taskId,
						observationEpoch: SCOPE.observationEpoch,
						runId: observation.runId ?? "missing-run",
						iteration: observation.iteration ?? 0,
						preparationRequestId: observation.preparationRequestId ?? "missing-prep",
					},
					committedLedgerRevision: committed.revision,
					activeItemId: committed.activeItemId,
					bindingReadable: true,
					boundAtMonotonicMs: 1000,
				})
			},
		}

		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 2,
			modelBehaviorTraceSink: sink,
		} as never)

		const runPromise = runtime.run("go")
		await submitted

		// BEFORE releasing the provider result: select B through the real authority.
		const currentToken = binding.coordinator.engineeringRevisionValue()
		const selectedB = await call({ operation: "select", itemId: "item-B", expectedRevision: currentToken })
		expect(selectedB.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("item-B")

		// Release the original provider result (delayed completion).
		release()
		await runPromise

		// 1) The real dispatch observation carries the runtime's own identities.
		expect(observations).toHaveLength(1)
		const observation = observations[0]
		expect(observation.sessionId).toBe(SESSION)
		expect(typeof observation.preparationRequestId).toBe("string")
		expect(typeof observation.modelRequestId).toBe("string")
		// preparation and attempt identities are DISTINCT namespaces
		expect(observation.preparationRequestId).not.toBe(observation.modelRequestId)

		// 2) The owner observed AT dispatch was A.
		expect(ownerAtDispatch).toBe("root")
		expect(revisionAtDispatch).toBeGreaterThanOrEqual(0)

		// 3) The frozen record keeps A, revision recorded, never relabelled by B.
		expect(capturedAtDispatch.record?.ownerClassification).toBe("owned")
		expect(capturedAtDispatch.record?.ownerItemId).toBe("root")
		expect(capturedAtDispatch.record?.revisionKnown).toBe(true)
		// The store's own frozen record still says A after B was selected.
		const frozenKey = {
			sessionId: SCOPE.sessionId,
			taskId: SCOPE.taskId,
			observationEpoch: SCOPE.observationEpoch,
			runId: observation.runId ?? "",
			iteration: observation.iteration ?? 0,
			preparationRequestId: observation.preparationRequestId ?? "",
		}
		expect(store.recordFor(frozenKey)?.ownerItemId).toBe("root")
		// The LIVE committed owner is now B — distinct from the frozen dispatch owner.
		expect(binding.coordinator.model().activeItemId).toBe("item-B")
		// canonical identity is collision-free and carries the full tuple
		// the canonical identity carries the full authoritative tuple (and the owner
		// is NOT part of the identity)
		expect(canonicalLogicalInvocationKey(frozenKey)).toContain(observation.preparationRequestId ?? "")
		expect(canonicalLogicalInvocationKey(frozenKey)).toContain(observation.runId ?? "")
	}, 20000)

	it("preparation without dispatch is NOT a dispatch: a before-model STOP leaves beforeModel evidence but no dispatch observation", async () => {
		const { binding, call } = await attach()
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")

		const { model, requests } = heldModel()
		let beforeModelRan = 0
		const dispatchObservations: DispatchObservation[] = []
		const sink = {
			onProviderRequestSubmitted: (observation: DispatchObservation) => {
				dispatchObservations.push(observation)
			},
		}
		const stopHooks = {
			beforeModel: async () => {
				beforeModelRan += 1
				// Stop BEFORE the provider is dispatched.
				return { stop: true, reason: "preparation_only_stop" }
			},
		}
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 1,
			modelBehaviorTraceSink: sink,
			hooks: stopHooks,
		} as never)

		await runtime.run("go")

		// preparation ran, but NO provider request was dispatched and NO dispatch was observed
		expect(beforeModelRan).toBeGreaterThanOrEqual(1)
		expect(requests).toHaveLength(0)
		expect(dispatchObservations).toHaveLength(0)
		// the committed owner is untouched by preparation
		expect(binding.coordinator.model().activeItemId).toBe("root")
	}, 20000)
})
