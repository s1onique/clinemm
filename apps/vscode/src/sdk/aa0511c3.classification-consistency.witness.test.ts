/**
 * ACT-CLINEMM-AA-05-11-C3-TOOL-CLASSIFICATION-CONSISTENCY-AND-COMPOSED-QUALIFICATION-01
 *
 * W1 — COMPACT EXECUTED RED WITNESS (ACT-owned, bounded).
 *
 * REAL_PRODUCTION_SEAM / SYNTHETIC_REAL over INERT fixture text. NOT LIVE.
 *
 * This witness binds the classification inconsistency to the exact subject
 * (apps/vscode/src/sdk/sdk-tool-policies.ts) at the real decision seam and at
 * the real approval-publication boundary. Nothing here declares its own counts
 * and no test double substitutes for the approval publication boundary.
 *
 * The witness CHARACTERIZES the present (RED) behaviour. It does NOT assert a
 * repair: the only behavioural repair (adding `inspect_json` to `isReadTool`)
 * would change authorization eligibility, so it is withheld for independent
 * operator review (terminal disposition D4). No production source is changed.
 *
 * SUPERSEDED BY ACT-CLINEMM-AA-05-11-C4 (2026-12-23): the operator explicitly
 * authorized the bounded consistency correction ("Option A") — `inspect_json`
 * joins the `isReadTool` read-class list and is governed by the incumbent
 * `settings.actions.readFiles` consent gate. C4 carries the authoritative
 * contract witness (aa0511c4.bounded-data-inspection-eligibility.witness.test.ts).
 * This file is retained as the historical C3 RED characterization updated to
 * the corrected contract, so the superseded comparison stays visible: RED-1..RED-3
 * now assert the CORRECTED consistency (membership, eligibility under
 * readFiles authority, and zero approval-card publications on the composed route).
 */

import { writeFileSync } from "node:fs"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import { buildToolPolicies, isCommandTool, isEditTool, isReadTool, isToolAutoApproved } from "./sdk-tool-policies"
import { resolveEffectiveAutoApproval, type SessionAutoApprovalOverride } from "./session-auto-approval"
import { runStructuredDataInspectionToolRequest } from "./structured-data-inspection-tool"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

/** INERT fixture document: already-held JSON text of the inspection sub-intent. */
const FIXTURE = JSON.stringify({
	schema_version: 1,
	act_id: "ACT-INERT-FIXTURE",
	rows: [
		{ id: "row.alpha", state: "PENDING" },
		{ id: "row.beta", state: "STATIC_REVIEWED" },
	],
})

const SESSION = "session-aa0511c3"
const OVERRIDE: SessionAutoApprovalOverride = "none"

const INSPECT_REQUEST: ToolApprovalRequest = {
	agentId: "agent-aa0511c3",
	conversationId: "conversation-aa0511c3",
	iteration: 1,
	toolCallId: "call-c3-inspect",
	toolName: "inspect_json",
	input: { operationId: "op-c3-shape", content: FIXTURE, mode: "shape" },
	policy: { autoApprove: false },
}

interface RouteObservation {
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	approved: boolean
}

async function observeInspectRoute(settings: AutoApprovalSettings): Promise<RouteObservation> {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: (approvalRequest: ToolApprovalRequest): boolean => {
			if (isCommandTool(approvalRequest.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(settings, OVERRIDE)
			return isToolAutoApproved(approvalRequest.toolName, effective, undefined, OVERRIDE)
		},
		evaluateCommandToolApproval: () => ({
			approved: false,
			decision: { kind: "ask", reason: "not a command tool", source: "not_command" },
			mandatorySeatbeltExecution: false,
		}),
	})

	const approvalPromise = coordinator.handleRequestToolApproval(INSPECT_REQUEST)
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 75)),
	])

	// Publication = the approval card the coordinator itself appended.
	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")

	if (!settledEarly && askRows.length > 0) {
		coordinator.resolvePendingToolApproval(
			undefined,
			"yesButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}

	const terminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<{ approved: boolean }>((resolve) => setTimeout(() => resolve({ approved: false }), 75)),
			])

	return {
		publications: askRows.length,
		rawAwaitingApprovalPhaseWrites: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		// A raw phase write is NOT an established distinct committed wait. The
		// incumbent observation seam (setTurnPhase) carries no occurrence
		// identity, so distinct committed waits are not independently observable
		// here and are reported honestly as UNKNOWN (C2 label defect corrected).
		distinctCommittedWaits: "UNKNOWN",
		approved: terminal.approved,
	}
}

const OBSERVED: Array<Record<string, unknown>> = []

function flush(): void {
	const out = process.env.AA0511C3_RED_OUT
	if (!out) {
		return
	}
	writeFileSync(out, JSON.stringify({ rows: OBSERVED }, null, 2), "utf8")
}

describe("AA-05-11-C3 W1 — executed RED witness at the real decision/approval seam", () => {
	it("RED-1 discriminator: inspect_json is registered in buildToolPolicies' read group AND is read-class (C4 corrected)", () => {
		const policies = buildToolPolicies(DEFAULT_AUTO_APPROVAL_SETTINGS)
		// Registered so the SDK routes it through the approval callback.
		expect(policies.inspect_json).toEqual({ autoApprove: false })
		// CORRECTED (C4): the read-class predicate that governs readFiles
		// auto-approval now includes the operation, so the two incumbent
		// read-class sets AGREE for this tool.
		expect(isReadTool("inspect_json")).toBe(true)
		// Control: genuine read-class peers ARE in isReadTool.
		expect(isReadTool("read_files")).toBe(true)
		expect(isReadTool("scoped_integrity_verify")).toBe(true)
		OBSERVED.push({
			witness: "RED-1",
			buildToolPoliciesInspectJson: policies.inspect_json,
			isReadToolInspectJson: isReadTool("inspect_json"),
			isReadToolReadFiles: isReadTool("read_files"),
		})
		flush()
	})

	it("RED-2 decision: under legitimate readFiles=true authority inspect_json IS auto-approved like its peers (C4 corrected)", () => {
		const settings: AutoApprovalSettings = DEFAULT_AUTO_APPROVAL_SETTINGS
		expect(settings.actions.readFiles).toBe(true)
		// CORRECTED (C4): the bounded pure transform is eligible under the same
		// incumbent authorization context as its read-class peers:
		expect(isToolAutoApproved("inspect_json", settings)).toBe(true)
		// Control: a genuine read-class peer is auto-approved under the same settings.
		expect(isToolAutoApproved("read_files", settings)).toBe(true)
		OBSERVED.push({
			witness: "RED-2",
			readFiles: settings.actions.readFiles,
			inspectJsonAutoApproved: isToolAutoApproved("inspect_json", settings),
			readFilesAutoApproved: isToolAutoApproved("read_files", settings),
		})
		flush()
	})

	it("RED-3 composed boundary: the real approval coordinator needs NO card for inspect_json under readFiles=true (C4 corrected)", async () => {
		const route = await observeInspectRoute(DEFAULT_AUTO_APPROVAL_SETTINGS)
		// CORRECTED (C4): under the incumbent readFiles authority the bounded
		// pure transform reaches a terminal without a manual approval card.
		expect(route.publications).toBe(0)
		// ... and no awaiting_approval phase is written for this occurrence.
		expect(route.rawAwaitingApprovalPhaseWrites).toBe(0)
		expect(route.distinctCommittedWaits).toBe("UNKNOWN")
		expect(route.approved).toBe(true)
		OBSERVED.push({ witness: "RED-3", ...route })
		flush()
	})

	it("DISCRIMINATOR: no independent restriction or protection requires the prompt — the mismatch is the sole cause", () => {
		// inspect_json is neither an edit nor a command tool (no shell/edit authority).
		expect(isEditTool("inspect_json")).toBe(false)
		expect(isCommandTool("inspect_json")).toBe(false)
		// The operation opens no resource: a resource field is refused before any
		// data work (strict schema, no path/uri/ref/root/grant).
		const refused = runStructuredDataInspectionToolRequest({
			operationId: "op-c3-resource",
			content: FIXTURE,
			mode: "shape",
			path: "/etc/passwd",
		})
		expect(refused.status).toBe("refused")
		expect(refused.reason).toBe("request_invalid")
		expect(refused.emittedChars).toBe(0)
		expect(refused.dataScope).toBe("caller_supplied_content_only")
		// A lawful pure transform over the already-held fixture is complete and
		// reveals only derived shape (no resource access, no disclosure).
		const lawful = runStructuredDataInspectionToolRequest({
			operationId: "op-c3-shape",
			content: FIXTURE,
			mode: "shape",
		})
		expect(lawful.status).toBe("complete")
		expect(lawful.dataScope).toBe("caller_supplied_content_only")
		OBSERVED.push({
			witness: "DISCRIMINATOR",
			isEditTool: isEditTool("inspect_json"),
			isCommandTool: isCommandTool("inspect_json"),
			resourceFieldRefused: refused.status,
			lawfulTransform: lawful.status,
			dataScope: lawful.dataScope,
		})
		flush()
	})
})
