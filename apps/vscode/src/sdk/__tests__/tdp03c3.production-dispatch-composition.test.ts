/**
 * ACT-CLINEMM-TDP-03-C3 — W1 FIRST MANDATORY EXECUTABLE MILESTONE.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (deterministic offline
 * provider transport; no paid or live call).
 *
 * WHAT IS REAL:
 *   - the shipped SDK `AgentRuntime`;
 *   - the PRODUCTION dispatch-attribution adapter
 *     (`TDP03_DISPATCH_ATTRIBUTION_SINK` + the session host's registered
 *     binding resolver) — NOT a test-local substitute;
 *   - the real Task Work Ledger session host / coordinator / Elm kernel.
 *
 * The ONLY test-local injections are the deterministic provider transport and
 * the authoritative epoch resolver (the host that owns the epoch authority
 * wires the same seam in production — `SdkController`).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { composeModelBehaviorTraceSinks } from "../roundc-latency-trace-runtime"
import {
	dispatchAttributionProjectionForSession,
	dispatchAttributionTimingForSession,
	TDP03_DISPATCH_ATTRIBUTION_SINK,
} from "../task-work-ledger/dispatch-attribution-runtime"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	setTaskWorkLedgerSessionEpochResolver,
} from "../task-work-ledger/session-host"

const SESSION = "SESSION-TDP03C3-PRODUCTION-DISPATCH"
const OBJECTIVE = "Establish the production-wired dispatch attribution witness read-only"
const EPOCH = 0

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tdp03c3-production-dispatch-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	writeFileSync(join(workspace, "notes.md"), "# fixture\n", "utf8")
	// The host that owns the epoch authority wires this seam in production.
	setTaskWorkLedgerSessionEpochResolver(() => EPOCH)
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	setTaskWorkLedgerSessionEpochResolver(undefined)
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

// ---------------------------------------------------------------------------
// W1 — the PRODUCTION-WIRED dispatch witness (owner A, select B, release)
// ---------------------------------------------------------------------------

describe("W1 production dispatch attribution composition", () => {
	it("freezes the original binding/revision at the real provider dispatch seam through the PRODUCTION adapter", async () => {
		const { binding, call } = await attach()
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")
		const broke = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: token(selectedA),
			items: [{ itemId: "item-B", title: "second item", parentItemId: "root", dependencies: [] }],
		})
		expect(broke.disposition).toBe("committed")
		const reselected = await call({ operation: "select", itemId: "root", expectedRevision: token(broke) })
		expect(reselected.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("root")
		const revisionAtDispatch = binding.coordinator.model().revision

		const { model, submitted, release } = heldModel()
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 2,
			// THE PRODUCTION ADAPTER — no test-local substitute.
			modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
		} as never)

		const runPromise = runtime.run("go")
		await submitted

		// BEFORE the provider result is released: select B through the real authority.
		const currentToken = binding.coordinator.engineeringRevisionValue()
		const selectedB = await call({ operation: "select", itemId: "item-B", expectedRevision: currentToken })
		expect(selectedB.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("item-B")

		// Release the original provider result (delayed completion).
		release()
		await runPromise

		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection).not.toBeNull()
		expect(projection?.scope.sessionId).toBe(SESSION)
		expect(projection?.scope.taskId).toBe(binding.taskId)
		expect(projection?.scope.observationEpoch).toBe(EPOCH)
		expect(projection?.invocations).toHaveLength(1)
		const view = projection?.invocations[0]
		// The FROZEN original owner/revision survived a later real selection.
		expect(view?.record.ownerClassification).toBe("owned")
		expect(view?.record.ownerItemId).toBe("root")
		expect(view?.record.revisionKnown).toBe(true)
		expect(view?.record.committedLedgerRevision).toBe(revisionAtDispatch)
		// The LIVE committed owner is now B — distinct from the frozen dispatch owner.
		expect(binding.coordinator.model().activeItemId).toBe("item-B")
		// The logical identity is the runtime's OWN preparation identity.
		expect(typeof view?.record.key.preparationRequestId).toBe("string")
		// Timing was observed through the incumbent monotonic source.
		const timings = dispatchAttributionTimingForSession(SESSION)
		expect(timings).toHaveLength(1)
		expect(typeof timings[0].dispatchedAtMonotonicMs).toBe("number")
		expect(timings[0].endpointState).toBe("observed")
		expect(timings[0].attemptCount).toBeGreaterThanOrEqual(1)
		// No usage receipt was admitted by the test: usage stays UNKNOWN, not zero.
		expect(view?.effective).toBeNull()
	}, 30000)

	it("a before-model STOP performs NO logical dispatch in the production adapter", async () => {
		const { binding, call } = await attach()
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")

		const { model, requests } = heldModel()
		let beforeModelRan = 0
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 1,
			modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
			hooks: {
				beforeModel: async () => {
					beforeModelRan += 1
					return { stop: true, reason: "preparation_only_stop" }
				},
			},
		} as never)

		await runtime.run("go")

		expect(beforeModelRan).toBeGreaterThanOrEqual(1)
		expect(requests).toHaveLength(0)
		// No certified dispatch was fabricated from preparation alone.
		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection?.invocations ?? []).toHaveLength(0)
		expect(binding.coordinator.model().activeItemId).toBe("root")
	}, 30000)

	it("a throwing observer composed alongside the production adapter does not change dispatch or attribution", async () => {
		const { call } = await attach()
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")

		const requests: unknown[] = []
		const model = {
			async stream(request: unknown) {
				requests.push(request)
				return (async function* () {
					yield { type: "text-delta", text: "done" }
					yield { type: "finish", reason: "stop" }
				})()
			},
		}
		const throwing = {
			onProviderRequestSubmitted: () => {
				throw new Error("injected observer failure")
			},
			onProviderRequestCompleted: () => {
				throw new Error("injected observer failure")
			},
		}
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 2,
			modelBehaviorTraceSink: composeModelBehaviorTraceSinks(TDP03_DISPATCH_ATTRIBUTION_SINK, throwing),
		} as never)

		await runtime.run("go")

		// The provider dispatch cardinality is unchanged by the failing observer.
		expect(requests.length).toBeGreaterThanOrEqual(1)
		// The production adapter still captured the real dispatch.
		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection?.invocations.length).toBeGreaterThanOrEqual(1)
	}, 30000)
})
