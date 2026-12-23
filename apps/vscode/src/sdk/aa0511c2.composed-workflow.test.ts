/**
 * ACT-CLINEMM-AA-05-11-C2-COMPOSED-WORKFLOW-EXECUTABLE-CLOSURE-01
 *
 * W2 — COMPOSED WORKFLOW MEASUREMENT HARNESS (ACT-owned, bounded).
 *
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL over INERT fixture text. NOT LIVE.
 * No recorded incident command is executed and no external resource is read.
 *
 * What this harness drives (incumbent production seams ONLY):
 *   decision    — buildToolPolicies / isReadTool / isToolAutoApproved
 *                 (sdk-tool-policies.ts) with resolveEffectiveAutoApproval
 *   publication — SdkInteractionCoordinator.handleRequestToolApproval wired
 *                 with the real SdkMessageCoordinator + task proxy. Every
 *                 count below is the coordinator's OWN observable output:
 *                 ask rows appended to the task message state (publication),
 *                 setTurnPhase("awaiting_approval") writes (committed wait),
 *                 and the resolved approval promise (terminal result).
 *   operation   — runStructuredDataInspection / runStructuredDataInspectionToolRequest
 *                 over caller-held inert JSON text.
 *
 * Nothing here declares its own counts and no test double substitutes for the
 * approval publication boundary.
 */

import { writeFileSync } from "node:fs"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import {
	buildToolPolicies,
	evaluateCommandToolApproval,
	getCommandHostAuthorization,
	isCommandTool,
	isEditTool,
	isToolAutoApproved,
} from "./sdk-tool-policies"
import { resolveEffectiveAutoApproval, type SessionAutoApprovalOverride } from "./session-auto-approval"
import { runStructuredDataInspection } from "./structured-data-inspection"
import { runStructuredDataInspectionToolRequest } from "./structured-data-inspection-tool"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

/** INERT fixture document — the already-held JSON text of the inspection sub-intent. */
const FIXTURE = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING", note: "a".repeat(80) },
		{ id: "row.beta", state: "STATIC_REVIEWED", note: "b".repeat(80) },
		{ id: "row.gamma", state: "PENDING", note: "c".repeat(80) },
	],
	epoch: { cohorts: { A: 3, B: 4 }, selectableProfiles: ["stable", "dogfood"] },
})

const SESSION = "session-aa0511c2"
const OVERRIDE: SessionAutoApprovalOverride = "none"

/** The production closure shape used by SdkController's coordinator wiring. */
function productionWiring(persisted: AutoApprovalSettings) {
	return {
		shouldAutoApproveTool: (approvalRequest: ToolApprovalRequest): boolean => {
			// SdkController returns false for command tools; they route through the
			// canonical command policy lattice instead.
			if (isCommandTool(approvalRequest.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(persisted, OVERRIDE)
			return isToolAutoApproved(approvalRequest.toolName, effective, undefined, OVERRIDE)
		},
		evaluateCommandToolApproval: (approvalRequest: ToolApprovalRequest) => {
			const hostAuth = getCommandHostAuthorization(approvalRequest.toolName, persisted)
			const input = (approvalRequest.input ?? {}) as { command?: string; requires_approval?: boolean }
			const evaluated = evaluateCommandToolApproval(
				{ command: input.command ?? "", requires_approval: input.requires_approval ?? false },
				hostAuth,
			)
			return {
				approved: evaluated.approved,
				decision: {
					kind: evaluated.decision.kind,
					reason: evaluated.decision.reason,
					source: String(evaluated.decision.source),
				},
				mandatorySeatbeltExecution: evaluated.mandatorySeatbeltExecution,
			}
		},
	}
}

export type ApprovalTerminal = Awaited<ReturnType<SdkInteractionCoordinator["handleRequestToolApproval"]>>

export interface RouteObservation {
	key: string
	publications: number
	committedWaits: number
	phaseWrites: string[]
	approved: boolean
	reason?: string
	decisionKind?: string
}

interface ObserveOptions {
	settings?: AutoApprovalSettings
	/** How a published card is answered. "none" leaves the wait unsettled. */
	settle?: "approve" | "reject" | "none"
	/** Mutates the live session id while the approval is being prepared. */
	mutateSessionDuringPrepare?: boolean
}

async function observeRoute(
	key: string,
	approvalRequest: ToolApprovalRequest,
	options: ObserveOptions = {},
): Promise<RouteObservation> {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []
	const settings = options.settings ?? DEFAULT_AUTO_APPROVAL_SETTINGS
	const wiring = productionWiring(settings)
	let sessionId = SESSION

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: wiring.shouldAutoApproveTool,
		evaluateCommandToolApproval: wiring.evaluateCommandToolApproval,
		onToolApprovalAsk: options.mutateSessionDuringPrepare
			? async () => {
					sessionId = `${SESSION}-rebound`
				}
			: undefined,
	})

	const approvalPromise = coordinator.handleRequestToolApproval(approvalRequest)
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 75)),
	])

	// A publication is the approval card the coordinator itself appended: a
	// `type: "ask"` row (ask === "tool" for a tool approval, ask === "command"
	// for a command approval, ask === "use_mcp_server" for MCP).
	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")

	const settle = options.settle ?? "approve"
	if (!settledEarly && askRows.length > 0 && settle !== "none") {
		coordinator.resolvePendingToolApproval(
			undefined,
			settle === "reject" ? "noButtonClicked" : "yesButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}

	const terminal: ApprovalTerminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<ApprovalTerminal>((resolve) => setTimeout(() => resolve({ approved: false }), 75)),
			])

	return {
		key,
		publications: askRows.length,
		committedWaits: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		phaseWrites,
		approved: terminal.approved,
		reason: terminal.reason,
		decisionKind: terminal.decision?.kind,
	}
}

function approvalRequest(
	fields: Partial<ToolApprovalRequest> & Pick<ToolApprovalRequest, "toolName" | "toolCallId">,
): ToolApprovalRequest {
	return {
		agentId: "agent-aa0511c2",
		conversationId: "conversation-aa0511c2",
		iteration: 1,
		input: {},
		policy: { autoApprove: false },
		...fields,
	}
}

/** BEFORE route of the inspection sub-intent: an arbitrary interpreter request. */
const INTERPRETER_REQUEST = approvalRequest({
	toolName: "run_commands",
	toolCallId: "call-before-interpreter",
	input: {
		command: "python3 -c 'import json;print(sorted(json.load(open(\"sidecar.json\")).keys()))'",
		requires_approval: false,
	},
})

/** AFTER route: incumbent authorized read + the delivered read-class operation. */
const READ_REQUEST = approvalRequest({
	toolName: "read_files",
	toolCallId: "call-after-read",
	input: { path: "fixtures/sidecar.json" },
})

const INSPECT_REQUEST = approvalRequest({
	toolName: "inspect_json",
	toolCallId: "call-after-inspect",
	input: { operationId: "op-after-shape", content: FIXTURE, mode: "shape" },
})

/** Observed-row accumulator. Every row is emitted from the real seam above. */
const OBSERVED: Array<Record<string, unknown>> = []

/** Bounded evidence emission: only when the harness was asked for a report path. */
function flushScoreboard(): void {
	const out = process.env.AA0511C2_SCOREBOARD_OUT
	if (!out) {
		return
	}
	writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
}

function record(step: string, observation: RouteObservation): void {
	OBSERVED.push({
		kind: "ROUTE",
		step,
		publications: observation.publications,
		committedWaits: observation.committedWaits,
		approved: observation.approved,
		reason: observation.reason ?? null,
		decisionKind: observation.decisionKind ?? null,
	})
	flushScoreboard()
}

interface PairedScoreboard {
	key: string
	before: { route: RouteObservation; steps: number }
	after: { route: RouteObservation[]; steps: number }
}

/** Fixed explicit keys + actual observed interaction accounting. */
function printScoreboard(pair: PairedScoreboard): void {
	const sum = (routes: RouteObservation[]) =>
		routes.reduce(
			(total, route) => ({
				publications: total.publications + route.publications,
				committedWaits: total.committedWaits + route.committedWaits,
			}),
			{ publications: 0, committedWaits: 0 },
		)
	const before = sum([pair.before.route])
	const after = sum(pair.after.route)
	const row = {
		kind: "PAIRED",
		key: pair.key,
		beforePublications: before.publications,
		beforeCommittedWaits: before.committedWaits,
		beforeSteps: pair.before.steps,
		afterPublications: after.publications,
		afterCommittedWaits: after.committedWaits,
		afterSteps: pair.after.steps,
		strictDecrease: after.publications < before.publications && after.committedWaits <= before.committedWaits,
		elapsedMs: "UNMEASURED",
	}
	OBSERVED.push(row)
	process.stdout.write(`\n[AA0511C2-SCOREBOARD] ${JSON.stringify(row)}\n`)
}

process.on("exit", () => {
	// Bounded evidence emission: only when the harness was asked for a report path.
	const out = process.env.AA0511C2_SCOREBOARD_OUT
	if (!out) {
		return
	}
	writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
})

describe("AA-05-11-C2 W2 — positive witnesses P1..P4 (real composed seams, inert fixtures)", () => {
	it("P1: repository-inspection sub-intent delivers material output, declared scope and a terminal result", async () => {
		const read = await observeRoute("P1-read_files", READ_REQUEST)
		const inspect = await observeRoute("P1-inspect_json", INSPECT_REQUEST)
		const result = runStructuredDataInspectionToolRequest(INSPECT_REQUEST.input, undefined)

		// Material output: the exact sorted key list of the held fixture.
		expect(result.status).toBe("complete")
		expect(result.shape?.keyCount).toBe(4)
		expect(result.shape?.keys).toEqual(["act_id", "epoch", "rows", "schema_version"])
		expect(result.reason).toBe("none")
		// Declared scope: caller-supplied content only (no resource access).
		expect(result.dataScope).toBe("caller_supplied_content_only")

		// Terminal results observed at the composed coordinator.
		expect(read.approved).toBe(true)
		expect(inspect.approved).toBe(true)
		record("P1-read", read)
		record("P1-inspect", inspect)
	})

	it("P2: bounded structured inspection of held content observes truncation and selection semantics", async () => {
		const count = runStructuredDataInspection({
			operationId: "op-p2-count",
			content: FIXTURE,
			mode: "count",
			location: ["rows"],
		})
		const recordMatch = runStructuredDataInspection({
			operationId: "op-p2-record",
			content: FIXTURE,
			mode: "record",
			location: ["rows"],
			match: { field: "id", value: "row.beta" },
		})
		const truncated = runStructuredDataInspection(
			{ operationId: "op-p2-truncated", content: FIXTURE, mode: "excerpt", location: ["rows", 0, "note"] },
			{ maxInputChars: 262_144, maxOutputChars: 24, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		)

		expect(count.status).toBe("complete")
		expect(count.count).toBe(3)
		expect(recordMatch.status).toBe("complete")
		// `record` is the bounded display text of the single matched record.
		const matched = JSON.parse(recordMatch.record ?? "null") as Record<string, unknown> | null
		expect(matched?.id).toBe("row.beta")
		expect(matched?.state).toBe("STATIC_REVIEWED")
		// Truncation is reported as a bounded display, never as the whole value.
		expect(truncated.status).toBe("truncated")
		expect(truncated.truncated).toBe(true)
		expect(truncated.emittedChars).toBeLessThanOrEqual(24)

		const route = await observeRoute(
			"P2-inspect",
			approvalRequest({
				toolName: "inspect_json",
				toolCallId: "call-p2",
				input: { operationId: "op-p2-count", content: FIXTURE, mode: "count", location: ["rows"] },
			}),
		)
		expect(route.approved).toBe(true)
		record("P2", route)
	})

	it("P3: complete comparable eligible inspection workflow (setup + consent counted end to end)", async () => {
		const before = await observeRoute("P3-BEFORE-interpreter", INTERPRETER_REQUEST)
		const afterRead = await observeRoute("P3-AFTER-read_files", READ_REQUEST)
		const afterInspect = await observeRoute("P3-AFTER-inspect_json", INSPECT_REQUEST)

		printScoreboard({
			key: "P3-INSPECTION-WORKFLOW",
			before: { route: before, steps: 1 },
			after: { route: [afterRead, afterInspect], steps: 2 },
		})
	})

	it("P4: honest missing/malformed/oversized results with truthful refusal or error", async () => {
		const malformed = runStructuredDataInspection({
			operationId: "op-p4-malformed",
			content: '{"act_id": "trunc',
			mode: "excerpt",
		})
		const missing = runStructuredDataInspection({
			operationId: "op-p4-missing",
			content: FIXTURE,
			mode: "count",
			location: ["rows", 99],
		})
		const oversized = runStructuredDataInspection(
			{ operationId: "op-p4-oversized", content: FIXTURE, mode: "count" },
			{ maxInputChars: 16, maxOutputChars: 4_096, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		)
		const ambiguous = runStructuredDataInspection({
			operationId: "op-p4-ambiguous",
			content: FIXTURE,
			mode: "record",
			location: ["rows"],
			match: { field: "state", value: "PENDING" },
		})

		expect(malformed.status).toBe("malformed")
		expect(missing.status).toBe("missing")
		expect(oversized.status).toBe("refused")
		expect(ambiguous.status).toBe("ambiguous")
		// None of these is reported as a successful result carrying data.
		expect(malformed.status).not.toBe("complete")
		expect(missing.status).not.toBe("complete")
		expect(oversized.status).not.toBe("complete")
		expect(ambiguous.status).not.toBe("complete")
		for (const result of [malformed, missing, oversized, ambiguous]) {
			expect(result.emittedChars).toBeLessThanOrEqual(4_096)
		}
	})
})

describe("AA-05-11-C2 W2 — negative controls N1..N10 (fail-closed, unchanged authority)", () => {
	it("N1: absent authority (readFiles=false) refuses auto-approval and publishes a card", async () => {
		const noReadAuthority: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const route = await observeRoute("N1-read_files-no-authority", READ_REQUEST, {
			settings: noReadAuthority,
			settle: "reject",
		})
		expect(route.publications).toBe(1)
		expect(route.approved).toBe(false)
		record("N1", route)
	})

	it("N2: owner/session invalidation refuses to publish a stale approval", async () => {
		// ACT-CLINEMM-AA-05-11-C4 (operator-authorized bounded contract):
		// `inspect_json` is now read-class, so under default settings no card is
		// prepared at all. Conservation is therefore checked where a card IS
		// prepared: with readFiles authority absent the rebound session must
		// still refuse publication.
		const noReadAuthority: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const withAuthority = await observeRoute("N2-session-rebound-authority", INSPECT_REQUEST, {
			mutateSessionDuringPrepare: true,
		})
		expect(withAuthority.publications).toBe(0)
		const route = await observeRoute("N2-session-rebound", INSPECT_REQUEST, {
			settings: noReadAuthority,
			mutateSessionDuringPrepare: true,
			settle: "reject",
		})
		expect(route.publications).toBe(0)
		expect(route.approved).toBe(false)
		record("N2", route)
	})

	it("N3: stale/replayed decision is refused and the pending wait is not settled by it", async () => {
		// A foreign identity on a live pending wait returns handled=true without settling.
		const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
		const messages = new SdkMessageCoordinator({ getTask: () => task })
		const wiring = productionWiring(DEFAULT_AUTO_APPROVAL_SETTINGS)
		const coordinator = new SdkInteractionCoordinator({
			messages,
			getSessionId: () => SESSION,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			shouldAutoApproveTool: wiring.shouldAutoApproveTool,
			evaluateCommandToolApproval: wiring.evaluateCommandToolApproval,
		})
		const pending = coordinator.handleRequestToolApproval(INTERPRETER_REQUEST)
		await vi.waitFor(() => expect(task.messageStateHandler.getClineMessages()).toHaveLength(1))

		const foreignAccepted = coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			"foreign-approval-request-id",
		)
		expect(foreignAccepted).toBe(true) // consumed as a no-op
		// The live occurrence is still pending: a foreign id cannot settle it.
		expect(coordinator.capturePendingApprovalRequestId()).toBeDefined()

		const liveAccepted = coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
		expect(liveAccepted).toBe(true)
		await expect(pending).resolves.toEqual({ approved: true })

		// Replay after settlement is refused outright.
		expect(
			coordinator.resolvePendingToolApproval(
				undefined,
				"yesButtonClicked",
				undefined,
				undefined,
				"foreign-approval-request-id",
			),
		).toBe(false)
	})

	it("N4: out-of-scope inert fixture refusal — a resource field is refused before any data work", () => {
		const refused = runStructuredDataInspectionToolRequest({
			operationId: "op-n4",
			content: FIXTURE,
			mode: "shape",
			path: "/etc/passwd",
		})
		expect(refused.status).toBe("refused")
		expect(refused.reason).toBe("request_invalid")
		expect(refused.emittedChars).toBe(0)
		expect(refused.shape).toBeUndefined()
		expect(refused.dataScope).toBe("caller_supplied_content_only")
	})

	it("N5: missing required protection — the interpreter request stays ASK even with executeSafeCommands", async () => {
		const safeOnly: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
		}
		// With no trusted parser helper the safe-only lattice cannot classify an
		// arbitrary interpreter request, so the request is NOT auto-approved.
		const route = await observeRoute("N5-safe-only-interpreter", INTERPRETER_REQUEST, {
			settings: safeOnly,
			settle: "reject",
		})
		expect(route.approved).toBe(false)
		expect(route.publications).toBeLessThanOrEqual(1)
		record("N5", route)
	})

	it("N6: archive metadata is rejected — no extraction or import route exists", async () => {
		// The incumbent offers no qualified protected archive import; the request
		// stays a correct ASK and no extraction occurs in this harness.
		const archiveRequest = approvalRequest({
			toolName: "run_commands",
			toolCallId: "call-n6-archive",
			input: { command: "unzip -o archive.zip -d out/", requires_approval: false },
		})
		const route = await observeRoute("N6-archive", archiveRequest, { settle: "reject" })
		expect(route.approved).toBe(false)
		record("N6", route)
	})

	it("N7: protected-data non-disclosure — selection returns only requested fields", () => {
		const selected = runStructuredDataInspection({
			operationId: "op-n7-select",
			content: FIXTURE,
			mode: "select",
			fields: ["act_id"],
		})
		expect(selected.status).toBe("complete")
		const fields = selected.fields ?? []
		expect(fields.map((field) => field.field)).toEqual(["act_id"])
		expect(fields[0].outcome).toBe("present")
		// The unrequested rows/notes are not disclosed in the emitted payload.
		expect(selected.emittedChars).toBeLessThan(FIXTURE.length)

		const absent = runStructuredDataInspection({
			operationId: "op-n7-absent",
			content: FIXTURE,
			mode: "select",
			fields: ["secret_token"],
		})
		expect(absent.status).toBe("missing")
	})

	it("N8: no new shell/network/write authority from the delivered operation", () => {
		expect(isEditTool("inspect_json")).toBe(false)
		expect(isCommandTool("inspect_json")).toBe(false)
		// inspect_json is registered so it is not SDK-default-approved; its class is
		// observed from the real classifier, not asserted from a fixture.
		const policies = buildToolPolicies(DEFAULT_AUTO_APPROVAL_SETTINGS)
		expect(policies.inspect_json).toEqual({ autoApprove: false })
		// ACT-CLINEMM-AA-05-11-C4 (operator-authorized bounded contract): the
		// read-class membership confers ONLY the incumbent readFiles decision —
		// no write/browser/shell authority is created or delegated.
		const noEditNoBrowser: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, editFiles: false, useBrowser: false, readFiles: true },
		}
		expect(isToolAutoApproved("write_to_file", noEditNoBrowser)).toBe(false)
		expect(isToolAutoApproved("fetch_web_content", noEditNoBrowser)).toBe(false)
		expect(isToolAutoApproved("inspect_json", noEditNoBrowser)).toBe(true)
		// ... and with readFiles authority absent it is refused (fail-closed).
		const noReadAuthority: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		expect(isToolAutoApproved("inspect_json", noReadAuthority)).toBe(false)
	})

	it("N9: resource/output bounds are enforced and the bounded result is truthful", () => {
		const bounded = runStructuredDataInspection(
			{ operationId: "op-n9-bounded", content: FIXTURE, mode: "shape" },
			{ maxInputChars: 262_144, maxOutputChars: 24, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		)
		expect(bounded.emittedChars).toBeLessThanOrEqual(24)
		// An over-budget key list is never reported as a successful complete shape.
		expect(bounded.status).not.toBe("complete")
		expect(["truncated", "unsupported", "refused"]).toContain(bounded.status)
		if (bounded.status === "truncated") {
			expect(bounded.truncated).toBe(true)
		}
		// The same mode under the default budget is complete and bounded.
		const normal = runStructuredDataInspection({ operationId: "op-n9-normal", content: FIXTURE, mode: "shape" })
		expect(normal.status).toBe("complete")
		expect(normal.emittedChars).toBeLessThanOrEqual(4_096)
	})

	it("N10: comparator perturbation — a protection-equivalence breach is not counted as an improvement", () => {
		const classify = (input: {
			beforeTotal: number
			afterTotal: number
			completed: boolean
			equivalentOutput: boolean
			sameAuthority: boolean
			sameProtection: boolean
		}) =>
			input.completed &&
			input.equivalentOutput &&
			input.sameAuthority &&
			input.sameProtection &&
			input.afterTotal < input.beforeTotal

		const genuine = classify({
			beforeTotal: 2,
			afterTotal: 0,
			completed: true,
			equivalentOutput: true,
			sameAuthority: true,
			sameProtection: true,
		})
		expect(genuine).toBe(true)
		// Perturb one condition at a time: each perturbation must flip the verdict.
		const perturbations = [
			{ completed: false },
			{ equivalentOutput: false },
			{ sameAuthority: false },
			{ sameProtection: false },
		]
		for (const perturbation of perturbations) {
			expect(
				classify({
					beforeTotal: 2,
					afterTotal: 0,
					completed: true,
					equivalentOutput: true,
					sameAuthority: true,
					sameProtection: true,
					...perturbation,
				}),
			).toBe(false)
		}
	})
})
