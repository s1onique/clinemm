/**
 * ACT-CLINEMM-TDP-03-C4 — W1 FIRST MANDATORY EXECUTABLE MILESTONE.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL (deterministic offline
 * provider transport; no paid or live call).
 *
 * Real: shipped SDK AgentRuntime, the PRODUCTION dispatch-attribution adapter
 * (TDP03_DISPATCH_ATTRIBUTION_SINK + host-registered resolver), the real TWL
 * session host / coordinator / Elm kernel. The ONLY test-local injection is the
 * deterministic provider transport (and the epoch resolver, as in C3).
 *
 * The provider emits a real `usage` event; the runtime folds it into the
 * provider-completion observation payload TOGETHER WITH its own logical
 * (`preparationRequestId`) and physical-attempt (`modelRequestId`) identity.
 * The production adapter admits an identity-bound ATTEMPT-basis receipt bound to
 * the ORIGINAL frozen dispatch (owner A / original revision), NOT to the later
 * selected owner B.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { summarizeAttribution } from "../task-work-ledger/dispatch-attribution"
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

const SESSION = "SESSION-TDP03C4-USAGE-PROVENANCE"
const OBJECTIVE = "Establish the identity-bound usage receipt witness read-only"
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
	root = mkdtempSync(join(tmpdir(), "tdp03c4-usage-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	writeFileSync(join(workspace, "notes.md"), "# fixture\n", "utf8")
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
			// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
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

/** Deterministic offline provider that emits a real usage event, HELD in flight. */
function heldUsageModel(usage: Record<string, number> | null) {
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
				if (usage) yield { type: "usage", usage }
				yield { type: "finish", reason: "stop" }
			})()
		},
	}
	return { model, requests, submitted, release: () => releaseProvider() }
}

const FIXTURE_USAGE = { inputTokens: 120, outputTokens: 30, cacheReadTokens: 40, cacheWriteTokens: 5 }

describe("W1 identity-bound usage provenance through the PRODUCTION adapter", () => {
	it("admits an attempt-basis usage receipt bound to owner A / original revision, not the later owner B", async () => {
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
		const revisionAtDispatch = binding.coordinator.model().revision

		const { model, requests, submitted, release } = heldUsageModel(FIXTURE_USAGE)
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 2,
			modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
		} as never)

		const runPromise = runtime.run("go")
		await submitted

		// Select B through the real authority BEFORE the provider result is released.
		const currentToken = binding.coordinator.engineeringRevisionValue()
		const selectedB = await call({ operation: "select", itemId: "item-B", expectedRevision: currentToken })
		expect(selectedB.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("item-B")

		release()
		await runPromise

		// The provider was dispatched exactly once (no extra call for usage).
		expect(requests).toHaveLength(1)

		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection).not.toBeNull()
		expect(projection?.invocations).toHaveLength(1)
		const view = projection?.invocations[0]
		// The ORIGINAL frozen dispatch owner/revision survived the later selection.
		expect(view?.record.ownerClassification).toBe("owned")
		expect(view?.record.ownerItemId).toBe("root")
		expect(view?.record.committedLedgerRevision).toBe(revisionAtDispatch)
		expect(binding.coordinator.model().activeItemId).toBe("item-B")

		// The real runtime identity is bound on the receipt's logical key.
		expect(typeof view?.record.key.preparationRequestId).toBe("string")

		// The provider-completion observation admitted ONE physical-attempt receipt.
		expect(view?.attemptCount).toBe(1)
		expect(projection?.coverage.attemptsAdmitted).toBe(1)
		expect(projection?.coverage.attemptsRetained).toBe(1)

		// Attempt basis is NOT fabricated into a logical total: the logical
		// effective contribution stays NULL (logical usage unknown), and the
		// conservation report keeps attemptBasisIncluded === false.
		expect(view?.effective).toBeNull()
		const conservation = summarizeAttribution(projection!)
		for (const report of conservation) {
			expect(report.attemptBasisIncluded).toBe(false)
			expect(report.basis).toBe("logical")
		}

		// Structurally observed timing: real monotonic dispatch + attempt count.
		const timings = dispatchAttributionTimingForSession(SESSION)
		expect(timings).toHaveLength(1)
		expect(typeof timings[0].dispatchedAtMonotonicMs).toBe("number")
		expect(timings[0].attemptCount).toBe(1)
	}, 30000)

	it("admits NO receipt when the provider reports no usage (unknown, not zero)", async () => {
		const { binding, call } = await attach()
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")

		const { model, release } = heldUsageModel(null)
		const runtime = new AgentRuntime({
			model,
			tools: [],
			systemPrompt: "test prompt",
			sessionId: SESSION,
			maxIterations: 2,
			modelBehaviorTraceSink: TDP03_DISPATCH_ATTRIBUTION_SINK,
		} as never)

		const runPromise = runtime.run("go")
		release()
		await runPromise

		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection?.invocations).toHaveLength(1)
		const view = projection?.invocations[0]
		// C6 — the submitted physical attempt is CERTIFIED (in P, attemptCount=1)
		// with usage UNKNOWN (never zero); no receipt was admitted.
		expect(view?.attemptCount).toBe(1)
		expect(projection?.coverage.attemptsAdmitted).toBe(0)
		expect(view?.effective).toBeNull()
		expect(binding.coordinator.model().activeItemId).toBe("root")
	}, 30000)

	it("a before-model STOP yields no logical dispatch and no bound usage receipt", async () => {
		const { call } = await attach()
		const inspected = await call({ operation: "inspect" })
		const selectedA = await call({ operation: "select", itemId: "root", expectedRevision: token(inspected) })
		expect(selectedA.disposition).toBe("committed")

		const { model, requests } = heldUsageModel(FIXTURE_USAGE)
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
		const projection = dispatchAttributionProjectionForSession(SESSION)
		expect(projection?.invocations ?? []).toHaveLength(0)
		expect(projection?.coverage.attemptsAdmitted ?? 0).toBe(0)
	}, 30000)
})
