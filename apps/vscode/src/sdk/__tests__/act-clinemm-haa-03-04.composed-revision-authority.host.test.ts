/**
 * ACT-CLINEMM-HAA-03-04 — Composed Revision Authority Correspondence
 * (CA03 / CA04 / CA05).
 *
 * The ONE composed producer-to-effect route this witness drives, on a
 * disposable fixture inside the seam's own workspace tmp dir:
 *
 *   real `read_files` tool (`createReadFilesTool` + `createFileReadExecutor`)
 *     -> real `ToolOperationResult.sourceRevision` on the runtime tool result
 *     -> REAL AgentRuntime model request (the scripted transport LOOKS the
 *        assertion up in the delivered request — it never reads a test-local
 *        variable)
 *     -> ordinary `editor` tool call carrying the DELIVERED revision
 *     -> real `createEditorTool` schema validation + incumbent occurrence-bound
 *        approval ASK through `SdkInteractionCoordinator`
 *     -> own YES/NO through the REAL webview response ingress
 *     -> REAL `createEditorExecutor` guarded replacement (dispatch observed at
 *        the tool's executor boundary; the executor itself is NOT substituted)
 *     -> fixture read back from disk + occurrence-bound tool result
 *
 * Controlled substitutions (declared): scripted model transport
 * (`ScriptedModel`); fixture `this` / inert StateManager reader owned by the
 * incumbent `aa01-c3-c3-c2` host seam; the human click replaced by a canonical
 * `AskResponseRequest` delivered through the real ingress. No provider call.
 */
import * as fs from "node:fs/promises"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import type { AgentModelEvent, AgentToolContext } from "@cline/shared"
import { AskResponseRequest } from "@shared/proto/cline/task"
import { describe, expect, it, vi } from "vitest"
// The REAL SDK tool factories, resolved through the incumbent `@cline/core`
// vitest stub alias (which re-exports the live SDK source) and typed by the
// real `@cline/core` barrel.
import {
	createDefaultExecutors,
	createDefaultTools,
	createEditorExecutor,
} from "@cline/core"
import type { AgentTool } from "@cline/shared"
import {
	buildHostSeam,
	finishStep,
	type HostSeam,
	type PendingApprovalOwner,
	ScriptedModel,
	toolCallStep,
} from "./fixtures/aa01-c3-c3-c2-host-response-seam"

vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
}))
vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		initialize: vi.fn(() => ({
			getActiveBanners: vi.fn(() => []),
			getWelcomeBanners: vi.fn(() => []),
		})),
		reset: vi.fn(),
	},
}))

/** Deterministic wait for the committed AWAITING_APPROVAL frame with a live pending owner. */
const waitForPendingApproval = async (seam: HostSeam): Promise<PendingApprovalOwner> => {
	for (let guard = 0; guard < 200; guard++) {
		const owner = seam.pendingApprovalOwner()
		const last = seam.frames[seam.frames.length - 1]
		if (owner && last?.turnPhase === "awaiting_approval") {
			return owner
		}
		await seam.waitForFrames(seam.frames.length + 1)
	}
	throw new Error("no awaiting_approval frame with a pending owner was observed")
}

/**
 * The revision assertion the scripted transport ACTUALLY RECEIVED in the
 * model-facing request. This is the consumer-side lookup: the transport reads
 * the delivered tool result, never a test-local variable.
 */
function deliveredRevisionFromModelRequest(
	model: ScriptedModel,
	readToolCallId: string,
): { revision: string | undefined; resultText: string | undefined; requestIndex: number } {
	for (let index = model.requests.length - 1; index >= 0; index--) {
		const request = model.requests[index]
		for (const message of request.messages) {
			for (const part of message.content) {
				const p = part as {
					type?: string
					toolCallId?: string
					output?: unknown
				}
				if (p.type !== "tool-result" || p.toolCallId !== readToolCallId) {
					continue
				}
				const entries = Array.isArray(p.output) ? p.output : [p.output]
				const entry = entries[0] as
					| { result?: unknown; sourceRevision?: unknown }
					| undefined
				return {
					revision:
						typeof entry?.sourceRevision === "string"
							? entry.sourceRevision
							: undefined,
					resultText:
						typeof entry?.result === "string" ? entry.result : undefined,
					requestIndex: index,
				}
			}
		}
	}
	return { revision: undefined, resultText: undefined, requestIndex: -1 }
}

/** The occurrence-bound tool result the runtime recorded for a tool call. */
function toolResultForToolCall(
	runtime: AgentRuntime,
	toolCallId: string,
): {
	found: boolean
	isError: boolean | undefined
	entries: Array<Record<string, unknown>>
} {
	const toolMessages = runtime.snapshot().messages.filter((m) => m.role === "tool")
	for (const message of toolMessages) {
		for (const part of message.content) {
			const p = part as {
				type?: string
				toolCallId?: string
				isError?: boolean
				output?: unknown
			}
			if (p.type !== "tool-result" || p.toolCallId !== toolCallId) {
				continue
			}
			const entries = Array.isArray(p.output)
				? (p.output as Array<Record<string, unknown>>)
				: [p.output as Record<string, unknown>]
			return { found: true, isError: p.isError, entries }
		}
	}
	return { found: false, isError: undefined, entries: [] }
}

type EditDispatch = {
	input: Record<string, unknown>
	context: AgentToolContext
}

/**
 * An INDEPENDENT real observation of the fixture: the REAL `read_files` tool
 * (built by the real `createDefaultTools` envelope over the real read executor)
 * driven once directly. It gives the witness the assertion the fixture's
 * CURRENT bytes produce, without using the runtime under test.
 */
async function probeReadRevision(
	filePath: string,
): Promise<string | undefined> {
	const tools = createDefaultTools({
		executors: { readFile: createDefaultExecutors().readFile },
		enableSearch: false,
		enableBash: false,
		enableWebFetch: false,
		enableSkills: false,
		enableAskQuestion: false,
		enableApplyPatch: false,
		enableEditor: false,
		enableReadFiles: true,
	})
	const readTool = tools.find((tool) => tool.name === "read_files")
	const results = await readTool?.execute(
		{ path: filePath } as never,
		{
			agentId: "agent-haa0304-probe",
			conversationId: "conv-haa0304-probe",
			iteration: 1,
		} as never,
	)
	const entries = Array.isArray(results) ? results : [results]
	const first = entries[0] as { sourceRevision?: string } | undefined
	return first?.sourceRevision
}

type ComposedRoute = {
	seam: HostSeam
	runtime: AgentRuntime
	model: ScriptedModel
	/** Effective arguments that reached the REAL editor executor boundary. */
	dispatches: EditDispatch[]
	filePath: string
}

/**
 * Build the ONE composed route: real `read_files` + real `editor` tool (wrapping
 * the REAL `createEditorExecutor` behind a transparent dispatch observer) on the
 * seam's REAL approval coordinator.
 */
async function buildComposedRoute(
	sessionId: string,
	options: {
		fixtureContent: string
		editToolCallId: string
		editInputFactory: (
			deliveredRevision: string | undefined,
			filePath: string,
		) => Record<string, unknown>
	},
): Promise<ComposedRoute> {
	const seam = await buildHostSeam(sessionId)
	const filePath = join(seam.insideDir, "haa0304-fixture.txt")
	await fs.writeFile(filePath, options.fixtureContent, "utf-8")

	const dispatches: EditDispatch[] = []
	const editorExecutor = createEditorExecutor()
	const observedExecutor = async (
		input: unknown,
		cwd: string,
		context: AgentToolContext,
	) => {
		// Transparent dispatch observer: record the EFFECTIVE argument the tool
		// validated, then delegate to the REAL guarded executor unchanged.
		dispatches.push({
			input: input as Record<string, unknown>,
			context,
		})
		return editorExecutor(
			input as Parameters<typeof editorExecutor>[0],
			cwd,
			context,
		)
	}
	// The REAL `createDefaultTools` envelope builds BOTH the `read_files` tool
	// (with the additive source-revision reporter the real envelope installs)
	// and the `editor` tool over the observed executor.
	const builtTools = createDefaultTools({
		executors: {
			readFile: createDefaultExecutors().readFile,
			editor: observedExecutor as never,
		},
		cwd: seam.workspaceRoot,
		enableSearch: false,
		enableBash: false,
		enableWebFetch: false,
		enableSkills: false,
		enableAskQuestion: false,
		enableApplyPatch: false,
		enableEditor: true,
		enableReadFiles: true,
	})
	const readTool = builtTools.find((tool) => tool.name === "read_files") as AgentTool
	const editorTool = builtTools.find((tool) => tool.name === "editor") as AgentTool

	const model = new ScriptedModel([
		toolCallStep("tc_haa0304_read", { path: filePath }, "read_files"),
		() => {
			const delivered = deliveredRevisionFromModelRequest(
				model,
				"tc_haa0304_read",
			)
			return [
				{
					type: "tool-call-delta",
					toolCallId: options.editToolCallId,
					toolName: "editor",
					input: options.editInputFactory(delivered.revision, filePath),
				},
				{ type: "finish", reason: "tool-calls" },
			] satisfies AgentModelEvent[]
		},
		finishStep,
	])
	const runtime = new AgentRuntime({
		sessionId: seam.currentSessionId(),
		agentId: "agent-haa0304",
		conversationId: "conv-haa0304",
		model,
		tools: [readTool, editorTool],
		toolPolicies: {
			read_files: { autoApprove: true },
			"*": { autoApprove: false },
		},
		requestToolApproval: (
			request: Parameters<typeof seam.coordinator.handleRequestToolApproval>[0],
		) => seam.coordinator.handleRequestToolApproval(request),
	} as never)
	return { seam, runtime, model, dispatches, filePath }
}


describe("ACT-CLINEMM-HAA-03-04 W2 — composed revision authority correspondence", () => {
	it("CA03: delivered read assertion -> incumbent occurrence-bound approval -> real guarded replacement -> correlated result", async () => {
		const route = await buildComposedRoute("task-haa0304-ca03", {
			fixtureContent: "alpha\nbeta\ngamma\n",
			editToolCallId: "tc_haa0304_edit",
			editInputFactory: (deliveredRevision, filePath) => ({
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				...(deliveredRevision === undefined
					? {}
					: { expected_revision: deliveredRevision }),
			}),
		})
		try {
			const { seam, runtime, model, dispatches, filePath } = route
			// The fixture's own assertion, observed by an independent real read.
			const expectedRevision = await probeReadRevision(filePath)
			expect(expectedRevision).toMatch(
				/^cline-source-revision:1:[0-9a-f]{64}:[0-9a-f]{64}$/,
			)
			const run = runtime.run("read the fixture, then apply the guarded edit")

			// The genuine pending ASK for the editor occurrence.
			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe("tc_haa0304_edit")
			expect(owner.approvalRequestId).toBeDefined()
			// Nothing was dispatched before the human decision.
			expect(dispatches).toHaveLength(0)
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			)

			// Own YES through the REAL webview response ingress.
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: owner.approvalRequestId,
				}),
			)
			const result = await run
			expect(result.status).toBe("completed")

			// 1) The assertion the scripted transport ACTUALLY RECEIVED in the
			//    model-facing request is the exact assertion an INDEPENDENT real
			//    read of this fixture path produces.
			const delivered = deliveredRevisionFromModelRequest(
				model,
				"tc_haa0304_read",
			)
			expect(delivered.revision).toBe(expectedRevision)
			expect(delivered.resultText).toContain("beta")

			// 2) The EFFECTIVE argument dispatched to the REAL guarded executor
			//    carries that exact delivered assertion.
			expect(dispatches).toHaveLength(1)
			const dispatched = dispatches[0]
			expect(dispatched.input.expected_revision).toBe(expectedRevision)
			expect(dispatched.input.old_text).toBe("beta")
			expect(dispatched.input.new_text).toBe("BETA")

			// 3) The guarded replacement really happened on the disposable
			//    fixture, conserving the unaffected content.
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nBETA\ngamma\n",
			)

			// 4) The occurrence-bound result is correlated to the same tool call
			//    and reports a successful guarded edit.
			const editResult = toolResultForToolCall(runtime, "tc_haa0304_edit")
			expect(editResult.found).toBe(true)
			expect(editResult.isError).toBeFalsy()
			expect(editResult.entries[0]?.success).toBe(true)
			expect(String(editResult.entries[0]?.result)).toContain("Edited")
			expect(editResult.entries[0]?.result).toContain("BETA")
		} finally {
			route.seam.cleanup()
		}
	})
})


describe("ACT-CLINEMM-HAA-03-04 W2 — composed guarded refusal and decline", () => {
	it("CA04: an outdated assertion submitted through the real approval/dispatch route is refused with no edit", async () => {
		let staleRevision: string | undefined
		const route = await buildComposedRoute("task-haa0304-ca04", {
			fixtureContent: "alpha\nbeta\ngamma\ndelta\n",
			editToolCallId: "tc_haa0304_edit_stale",
			editInputFactory: (_deliveredRevision, filePath) => ({
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				// The well-formed assertion the SAME file produced before its
				// content changed: an ordinary outdated assertion.
				expected_revision: staleRevision,
			}),
		})
		try {
			const { seam, runtime, dispatches, filePath } = route
			// Ordinary bench sequence: the assertion the file produced while it
			// still held the earlier content (real producer, same path).
			await fs.writeFile(filePath, "alpha\nbeta\ngamma\n", "utf-8")
			staleRevision = await probeReadRevision(filePath)
			expect(staleRevision).toBeDefined()
			await fs.writeFile(
				filePath,
				"alpha\nbeta\ngamma\ndelta\n",
				"utf-8",
			)

			const run = runtime.run("read the fixture, then submit an outdated assertion")

			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe("tc_haa0304_edit_stale")
			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "yesButtonClicked",
					approvalRequestId: owner.approvalRequestId,
				}),
			)
			const result = await run
			expect(result.status).toBe("completed")

			// The authorized operation DID reach the guarded executor boundary...
			expect(dispatches).toHaveLength(1)
			expect(dispatches[0].input.expected_revision).toBeDefined()

			// ...and the guarded executor refused BEFORE any write.
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\ndelta\n",
			)

			// The occurrence-bound result reports the refusal, not a success.
			const editResult = toolResultForToolCall(
				runtime,
				"tc_haa0304_edit_stale",
			)
			expect(editResult.found).toBe(true)
			expect(editResult.entries[0]?.success).toBe(false)
			const errorText = String(editResult.entries[0]?.error)
			expect(errorText).toContain("No edit performed")
			expect(errorText).toContain("Re-read")
			// F3: the refusal guidance does not encourage dropping the obligation.
			expect(errorText).not.toMatch(/without `expected_revision`/i)
		} finally {
			route.seam.cleanup()
		}
	})

	it("CA05: a declined occurrence stays declined regardless of the source assertion; no editor mutation", async () => {
		const route = await buildComposedRoute("task-haa0304-ca05", {
			fixtureContent: "alpha\nbeta\ngamma\n",
			editToolCallId: "tc_haa0304_edit_declined",
			editInputFactory: (deliveredRevision, filePath) => ({
				path: filePath,
				old_text: "beta",
				new_text: "BETA",
				...(deliveredRevision === undefined
					? {}
					: { expected_revision: deliveredRevision }),
			}),
		})
		try {
			const { seam, runtime, model, dispatches, filePath } = route
			const run = runtime.run("read the fixture, then decline the guarded edit")

			const owner = await waitForPendingApproval(seam)
			expect(owner.toolCallId).toBe("tc_haa0304_edit_declined")
			// The assertion WAS delivered to the model request, and the
			// incumbent occurrence-bound approval authority still governs.
			const delivered = deliveredRevisionFromModelRequest(
				model,
				"tc_haa0304_read",
			)
			expect(delivered.revision).toBeDefined()

			await seam.deliverIngressRequest(
				AskResponseRequest.create({
					responseType: "noButtonClicked",
					approvalRequestId: owner.approvalRequestId,
				}),
			)
			const result = await run
			expect(result.status).toBe("completed")

			// Declined: the editor executor was NEVER invoked.
			expect(dispatches).toHaveLength(0)
			expect(await fs.readFile(filePath, "utf-8")).toBe(
				"alpha\nbeta\ngamma\n",
			)

			// The occurrence-bound result is an honest denial, not a success.
			const editResult = toolResultForToolCall(
				runtime,
				"tc_haa0304_edit_declined",
			)
			expect(editResult.found).toBe(true)
			expect(editResult.isError).toBe(true)
		} finally {
			route.seam.cleanup()
		}
	})
})

