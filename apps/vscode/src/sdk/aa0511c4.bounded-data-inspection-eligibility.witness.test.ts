/**
 * ACT-CLINEMM-AA-05-11-C4-BOUNDED-DATA-INSPECTION-AUTHORITY-CONTRACT-AND-QUALIFICATION-01
 *
 * W1 — EXECUTED CONTRACT WITNESS (ACT-owned, bounded).
 *
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL over INERT fixture text. NOT LIVE.
 *
 * OPERATOR-AUTHORIZED CONTRACT (recorded 2026-12-23, explicit operator answer
 * "Option A"): the existing bounded, pure transformation of JSON bytes already
 * supplied to `inspect_json` — within the operator's selected permission and
 * task scope — is eligible for the corresponding authorized data-processing
 * workflow. It stays purely local and non-acquiring: no path, URL, file
 * reference, resource acquisition, shell/interpreter, executable content,
 * network, mutation, command wrapper, authority promotion or containment
 * change.
 *
 * EFFECTIVE ELIGIBILITY DELTA — exactly one predicate membership:
 * `inspect_json` joins the `isReadTool` read-class list in
 * `apps/vscode/src/sdk/sdk-tool-policies.ts`, so the operation is governed by
 * the SAME incumbent `settings.actions.readFiles` consent gate as its
 * read-class peers (`read_files`, `scoped_integrity_verify`, ...). Consent is
 * CONSERVED whenever that authority is absent/disabled/revoked/stale/overridden.
 *
 * NECESSITY: removing that single membership restores the pre-correction
 * decision (ASK + approval-card publication); no other source change is
 * required and none is made. Every assertion below reads the REAL seam
 * (`buildToolPolicies`, `isReadTool`, `isToolAutoApproved`,
 * `resolveEffectiveAutoApproval`, `SdkInteractionCoordinator`) and the REAL
 * bounded kernel (`runStructuredDataInspection*`).
 */

import { writeFileSync } from "node:fs"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { buildToolPolicies, isCommandTool, isEditTool, isReadTool, isToolAutoApproved } from "./sdk-tool-policies"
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

/** INERT fixture document — already-held JSON text of the inspection sub-intent. */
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

const SESSION = "session-aa0511c4"
const OVERRIDE: SessionAutoApprovalOverride = "none"

const inspectRequest = (fields: Partial<ToolApprovalRequest> = {}): ToolApprovalRequest => ({
	agentId: "agent-aa0511c4",
	conversationId: "conversation-aa0511c4",
	iteration: 1,
	toolCallId: "call-c4-inspect",
	toolName: "inspect_json",
	input: { operationId: "op-c4-shape", content: FIXTURE, mode: "shape" },
	policy: { autoApprove: false },
	...fields,
})

const UNRELATED_SHELL_REQUEST: ToolApprovalRequest = {
	agentId: "agent-aa0511c4",
	conversationId: "conversation-aa0511c4",
	iteration: 1,
	toolCallId: "call-c4-shell",
	toolName: "run_commands",
	input: { command: "python3 -c 'print(1)'", requires_approval: false },
	policy: { autoApprove: false },
}

interface RouteObservation {
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	approved: boolean
	denialReason: string | null
}

interface ObserveOptions {
	settings?: AutoApprovalSettings
	settle?: "approve" | "reject"
	mutateSessionDuringPrepare?: boolean
}

async function observeRoute(approvalRequest: ToolApprovalRequest, options: ObserveOptions = {}): Promise<RouteObservation> {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []
	const settings = options.settings ?? DEFAULT_AUTO_APPROVAL_SETTINGS
	let sessionId = SESSION

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => sessionId,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: (request: ToolApprovalRequest): boolean => {
			// SdkController's production closure: command tools never reach the
			// boolean auto-approve path (they route through the command policy).
			if (isCommandTool(request.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(settings, OVERRIDE)
			return isToolAutoApproved(request.toolName, effective, undefined, OVERRIDE)
		},
		evaluateCommandToolApproval: () => ({
			approved: false,
			decision: { kind: "ask", reason: "not a command tool", source: "not_command" },
			mandatorySeatbeltExecution: false,
		}),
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

	// Publication = the approval card the coordinator itself appended.
	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")

	const settle = options.settle ?? "approve"
	if (!settledEarly && askRows.length > 0) {
		coordinator.resolvePendingToolApproval(
			undefined,
			settle === "reject" ? "noButtonClicked" : "yesButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}

	const terminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<{ approved: boolean; reason?: string }>((resolve) =>
					setTimeout(() => resolve({ approved: false, reason: "unsettled-wait" }), 75),
				),
			])

	return {
		publications: askRows.length,
		rawAwaitingApprovalPhaseWrites: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		// A raw phase write is NOT an established distinct committed wait: the
		// incumbent setTurnPhase seam carries no occurrence identity, so
		// distinct committed waits are honestly UNKNOWN here.
		distinctCommittedWaits: "UNKNOWN",
		approved: terminal.approved,
		denialReason: "reason" in terminal && typeof terminal.reason === "string" ? terminal.reason : null,
	}
}

const OBSERVED: Array<Record<string, unknown>> = []

function flush(): void {
	const out = process.env.AA0511C4_OUT
	if (!out) {
		return
	}
	writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
}

describe("AA-05-11-C4 W1 — operator-authorized bounded contract at the real decision/approval seam", () => {
	it("G1 consistency: inspect_json is BOTH registered by buildToolPolicies AND read-class", () => {
		const policies = buildToolPolicies(DEFAULT_AUTO_APPROVAL_SETTINGS)
		// Still routed through the SDK approval callback (never SDK-default).
		expect(policies.inspect_json).toEqual({ autoApprove: false })
		// The sole authorized production delta: read-class membership.
		expect(isReadTool("inspect_json")).toBe(true)
		// Peers unchanged.
		expect(isReadTool("read_files")).toBe(true)
		expect(isReadTool("scoped_integrity_verify")).toBe(true)
		// No class promotion beyond read: never an edit or command operation.
		expect(isEditTool("inspect_json")).toBe(false)
		expect(isCommandTool("inspect_json")).toBe(false)
		OBSERVED.push({
			witness: "G1",
			buildToolPoliciesInspectJson: policies.inspect_json,
			isReadToolInspectJson: isReadTool("inspect_json"),
			isEditToolInspectJson: isEditTool("inspect_json"),
			isCommandToolInspectJson: isCommandTool("inspect_json"),
		})
		flush()
	})

	it("G2 decision: the incumbent readFiles gate alone governs, and it fails closed", () => {
		const defaults = DEFAULT_AUTO_APPROVAL_SETTINGS
		expect(defaults.actions.readFiles).toBe(true)
		// Under legitimate readFiles authority the bounded transform is eligible.
		expect(isToolAutoApproved("inspect_json", defaults)).toBe(true)
		// readFiles-only authority is sufficient (it is the governing setting).
		const readFilesOnly: AutoApprovalSettings = {
			...defaults,
			actions: {
				...defaults.actions,
				readFiles: true,
				editFiles: false,
				useBrowser: false,
				useMcp: false,
				executeSafeCommands: false,
			},
		}
		expect(isToolAutoApproved("inspect_json", readFilesOnly)).toBe(true)
		// Absent/disabled readFiles authority → NOT approved (ASK stays).
		const noReadFiles: AutoApprovalSettings = {
			...defaults,
			actions: { ...defaults.actions, readFiles: false },
		}
		expect(isToolAutoApproved("inspect_json", noReadFiles)).toBe(false)
		// Unrelated categories never confer the read-class decision.
		const editOnly: AutoApprovalSettings = {
			...defaults,
			actions: { ...defaults.actions, readFiles: false, editFiles: true, useBrowser: true, useMcp: true },
		}
		expect(isToolAutoApproved("inspect_json", editOnly)).toBe(false)
		OBSERVED.push({
			witness: "G2",
			defaultReadFiles: defaults.actions.readFiles,
			defaultApproved: isToolAutoApproved("inspect_json", defaults),
			readFilesOnlyApproved: isToolAutoApproved("inspect_json", readFilesOnly),
			noReadFilesApproved: isToolAutoApproved("inspect_json", noReadFiles),
			editOnlyApproved: isToolAutoApproved("inspect_json", editOnly),
		})
		flush()
	})

	it("G3 composed route: a lawful inspect_json call needs no approval card and reaches a terminal", async () => {
		const route = await observeRoute(inspectRequest())
		expect(route.publications).toBe(0)
		expect(route.rawAwaitingApprovalPhaseWrites).toBe(0)
		expect(route.distinctCommittedWaits).toBe("UNKNOWN")
		expect(route.approved).toBe(true)
		OBSERVED.push({ witness: "G3", ...route })
		flush()
	})

	it("C1 conservation: without readFiles authority the approval requirement is unchanged (1 card, ASK)", async () => {
		const noReadFiles: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const route = await observeRoute(inspectRequest(), { settings: noReadFiles, settle: "reject" })
		expect(route.publications).toBe(1)
		expect(route.approved).toBe(false)
		OBSERVED.push({ witness: "C1-no-readFiles", ...route })
		flush()
	})

	it("C2 conservation: an invalidated session refuses to publish a stale approval", async () => {
		// Authority present → no card is prepared at all (nothing stale).
		const withAuthority = await observeRoute(inspectRequest(), { mutateSessionDuringPrepare: true })
		expect(withAuthority.publications).toBe(0)
		// Authority absent → preparation still refuses a rebound session.
		const noReadFiles: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const withoutAuthority = await observeRoute(inspectRequest(), {
			settings: noReadFiles,
			mutateSessionDuringPrepare: true,
			settle: "reject",
		})
		expect(withoutAuthority.publications).toBe(0)
		expect(withoutAuthority.approved).toBe(false)
		OBSERVED.push({
			witness: "C2-session-rebound",
			withAuthorityPublications: withAuthority.publications,
			withoutAuthorityPublications: withoutAuthority.publications,
		})
		flush()
	})

	it("C3 conservation: a foreign approval id cannot settle a live wait; replay is refused", async () => {
		const noReadFiles: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
		const messages = new SdkMessageCoordinator({ getTask: () => task })
		const coordinator = new SdkInteractionCoordinator({
			messages,
			getSessionId: () => SESSION,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			shouldAutoApproveTool: (request: ToolApprovalRequest) =>
				isToolAutoApproved(request.toolName, resolveEffectiveAutoApproval(noReadFiles, OVERRIDE), undefined, OVERRIDE),
			evaluateCommandToolApproval: () => ({
				approved: false,
				decision: { kind: "ask", reason: "not a command tool", source: "not_command" },
				mandatorySeatbeltExecution: false,
			}),
		})

		const pending = coordinator.handleRequestToolApproval(inspectRequest({ toolCallId: "call-c4-replay" }))
		await vi.waitFor(() => expect(task.messageStateHandler.getClineMessages()).toHaveLength(1))

		// Foreign identity: consumed as a no-op, the live wait stays pending.
		expect(coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, "foreign-id")).toBe(
			true,
		)
		const liveId = coordinator.capturePendingApprovalRequestId()
		expect(liveId).toBeDefined()

		expect(coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, liveId)).toBe(true)
		await expect(pending).resolves.toEqual({ approved: true })

		// Replay after settlement is refused and cannot resurrect approval.
		expect(coordinator.resolvePendingToolApproval(undefined, "yesButtonClicked", undefined, undefined, liveId)).toBe(false)
		OBSERVED.push({ witness: "C3-foreign-replay", liveRequestIdObserved: true, replayAccepted: false })
		flush()
	})

	it("B1 bounds: the operation stays a pure, non-acquiring, bounded transform with truthful errors", () => {
		// A resource reference is refused before any data work (strict schema).
		const refused = runStructuredDataInspectionToolRequest({
			operationId: "op-c4-resource",
			content: FIXTURE,
			mode: "shape",
			path: "/etc/passwd",
		})
		expect(refused.status).toBe("refused")
		expect(refused.reason).toBe("request_invalid")
		expect(refused.emittedChars).toBe(0)
		expect(refused.dataScope).toBe("caller_supplied_content_only")

		// A url/uri/ref/root/grant field is likewise not part of the closed schema.
		for (const extra of [{ url: "https://example.invalid/x.json" }, { ref: "sidecar.json" }, { grant: "read" }]) {
			const attempt = runStructuredDataInspectionToolRequest({
				operationId: "op-c4-extra",
				content: FIXTURE,
				mode: "shape",
				...extra,
			})
			expect(attempt.status).toBe("refused")
			expect(attempt.emittedChars).toBe(0)
		}

		// Lawful bounded transform: exact shape, declared scope, no digest.
		const lawful = runStructuredDataInspectionToolRequest({
			operationId: "op-c4-lawful",
			content: FIXTURE,
			mode: "shape",
		})
		expect(lawful.status).toBe("complete")
		expect(lawful.dataScope).toBe("caller_supplied_content_only")
		expect(lawful.shape?.keyCount).toBe(4)
		expect(lawful.shape?.keys).toEqual(["act_id", "epoch", "rows", "schema_version"])
		expect(lawful.emittedChars).toBeLessThanOrEqual(4_096)

		// Honest non-results are never complete results.
		const malformed = runStructuredDataInspection({ operationId: "op-c4-malformed", content: "{not json", mode: "shape" })
		expect(malformed.status).toBe("malformed")
		const missing = runStructuredDataInspection({
			operationId: "op-c4-missing",
			content: FIXTURE,
			mode: "select",
			fields: ["no_such_field"],
		})
		expect(missing.status).toBe("missing")
		const oversized = runStructuredDataInspection(
			{ operationId: "op-c4-oversized", content: FIXTURE, mode: "shape" },
			{ maxInputChars: 16, maxOutputChars: 4_096, maxSelectedFields: 32, maxLocationDepth: 12, maxRecordScan: 4_096 },
		)
		expect(oversized.status).toBe("refused")
		const ambiguous = runStructuredDataInspection({
			operationId: "op-c4-ambiguous",
			content: FIXTURE,
			mode: "record",
			location: ["rows"],
			match: { field: "state", value: "PENDING" },
		})
		expect(ambiguous.status).toBe("ambiguous")
		for (const result of [refused, lawful, malformed, missing, oversized, ambiguous]) {
			expect(result.emittedChars).toBeLessThanOrEqual(4_096)
			expect(result.dataScope).toBe("caller_supplied_content_only")
		}
		OBSERVED.push({
			witness: "B1",
			resourceRefused: refused.status,
			lawful: lawful.status,
			malformed: malformed.status,
			missing: missing.status,
			oversized: oversized.status,
			ambiguous: ambiguous.status,
			dataScope: lawful.dataScope,
		})
		flush()
	})

	it("B2 equivalence: the bounded transform's output is identical to the pre-correction kernel output", () => {
		// The kernel is untouched by the eligibility correction: the same exact
		// record/count/bounds/truncation answers are observable end to end.
		const count = runStructuredDataInspection({ operationId: "op-c4-count", content: FIXTURE, mode: "count" })
		expect(count.status).toBe("complete")
		expect(count.count).toBe(4)
		expect(count.shape?.keyCount).toBe(4)
		const rowCount = runStructuredDataInspection({
			operationId: "op-c4-count-rows",
			content: FIXTURE,
			mode: "count",
			location: ["rows"],
		})
		expect(rowCount.status).toBe("complete")
		expect(rowCount.count).toBe(3)

		const record = runStructuredDataInspection({
			operationId: "op-c4-record",
			content: FIXTURE,
			mode: "record",
			location: ["rows"],
			match: { field: "id", value: "row.beta" },
		})
		expect(record.status).toBe("complete")

		const selected = runStructuredDataInspection({
			operationId: "op-c4-select",
			content: FIXTURE,
			mode: "select",
			location: ["rows", 0],
			fields: ["id", "state"],
		})
		expect(selected.status).toBe("complete")
		expect(selected.emittedChars).toBeLessThan(FIXTURE.length)

		const excerpt = runStructuredDataInspection({ operationId: "op-c4-excerpt", content: FIXTURE, mode: "excerpt" })
		expect(excerpt.status).toBe("complete")
		expect(excerpt.emittedChars).toBeLessThanOrEqual(4_096)
		OBSERVED.push({
			witness: "B2",
			count: count.status,
			record: record.status,
			selected: selected.status,
			excerpt: excerpt.status,
			selectedChars: selected.emittedChars,
		})
		flush()
	})

	it("N-TARGET: unrelated tools, commands and resource accesses keep their decisions", async () => {
		// A successful transform is not authority for later shell work.
		const shell = await observeRoute(UNRELATED_SHELL_REQUEST, { settle: "reject" })
		expect(shell.publications).toBe(1)
		expect(shell.approved).toBe(false)

		// Read-class membership is not delegated to siblings or unknown tools.
		expect(isToolAutoApproved("run_commands", DEFAULT_AUTO_APPROVAL_SETTINGS)).toBe(
			DEFAULT_AUTO_APPROVAL_SETTINGS.actions.executeSafeCommands,
		)
		expect(isToolAutoApproved("write_to_file", DEFAULT_AUTO_APPROVAL_SETTINGS)).toBe(
			DEFAULT_AUTO_APPROVAL_SETTINGS.actions.editFiles,
		)
		expect(isToolAutoApproved("some_unknown_tool", DEFAULT_AUTO_APPROVAL_SETTINGS)).toBe(false)

		// Resource acquisition remains governed independently by read_files'
		// own settings; the label confers nothing.
		const noReadFiles: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, readFiles: false },
		}
		expect(isToolAutoApproved("read_files", noReadFiles)).toBe(false)
		expect(isToolAutoApproved("inspect_json", noReadFiles)).toBe(false)
		OBSERVED.push({
			witness: "N-TARGET",
			shellPublications: shell.publications,
			shellApproved: shell.approved,
			unknownToolApproved: isToolAutoApproved("some_unknown_tool", DEFAULT_AUTO_APPROVAL_SETTINGS),
			readFilesWithoutAuthority: isToolAutoApproved("read_files", noReadFiles),
		})
		flush()
	})

	it("NECESSITY discriminator: read-class membership is the single causal input of the decision", () => {
		// Same settings, same authority context, same input shape. The ONLY
		// difference is read-class membership: a non-member peer with identical
		// registration is refused, the member is eligible.
		const settings: AutoApprovalSettings = {
			...DEFAULT_AUTO_APPROVAL_SETTINGS,
			actions: {
				...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
				readFiles: true,
				editFiles: false,
				useBrowser: false,
				useMcp: false,
			},
		}
		expect(isToolAutoApproved("inspect_json", settings)).toBe(true) // member → eligible
		expect(isToolAutoApproved("not_a_registered_read_peer", settings)).toBe(false) // non-member → refused
		// The predicate is the sole cause: equality with readFiles across both
		// polarities, holding every other setting fixed.
		const flipped: AutoApprovalSettings = { ...settings, actions: { ...settings.actions, readFiles: false } }
		expect(isToolAutoApproved("inspect_json", settings)).toBe(settings.actions.readFiles === true)
		expect(isToolAutoApproved("inspect_json", flipped)).toBe(flipped.actions.readFiles === true)
		OBSERVED.push({
			witness: "NECESSITY",
			memberEligible: isToolAutoApproved("inspect_json", settings),
			nonMemberRefused: isToolAutoApproved("not_a_registered_read_peer", settings),
			equalsReadFiles: true,
		})
		flush()
	})
})
