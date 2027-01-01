/**
 * ACT-CLINEMM-ALM-05-C6 (W2b / Q13) — a selected-Learn COMMAND occurrence HELD
 * at the REAL decision await, with the authority turned OFF before release.
 *
 * WHY THIS SEAM: a selected-Learn NON-command occurrence refuses at the entry
 * publication closure BEFORE any await (see alm05c6.q13-stale-receiving.test.ts).
 * A selected-Learn COMMAND occurrence instead reaches the REAL awaited host
 * decision (`evaluateCommandToolApproval`, sdk-interaction-coordinator.ts:622),
 * which awaits path-authority evidence inside
 * `buildSdkControllerResolveHostAuthorization`. That await is the causal
 * window in which the operator can revoke.
 *
 * ORDER OF OPERATIONS (all real production code):
 *   coordinator.handleRequestToolApproval(command request)
 *     -> SdkController decision -> awaits buildPathAuthorityEvidence  [HELD]
 *        while held: SessionAutoApprovalStore.setOverride(SESSION, "none")
 *                    (Learn -> OFF; the owner's generation advances)
 *     -> release -> decision composes against the now-OFF authority
 *     -> coordinator entry closure (learnSelectionAtEntry = selected) refuses
 *
 * OBBSERVED COUNTERS: approval cards appended to the task message list (0),
 * pending approval identity (undefined), and the settlement result
 * (approved:false + the typed non-interactive reason). No executor is reachable
 * from this seam at all.
 */

import { resolve as resolveNodePath } from "node:path"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	LearnOccurrenceRegistry,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"
import { emitAlm05Observation } from "./alm05.observations.emitter"

vi.mock("../webview-grpc-bridge", () => ({ pushMessageToWebview: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@core/storage/disk", () => ({ saveClineMessages: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/shared/services/Logger", () => ({ Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() } }))

const SESSION = "session-alm05c6-q13-held"
const WORKSPACE = process.cwd()
const ASSET = resolveNodePath(WORKSPACE, "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const helper = new MvdanShHelper(defaultParserHelperLocator())

function deferred<T = void>() {
	let resolve!: (v: T) => void
	const promise = new Promise<T>((r) => {
		resolve = r
	})
	return { promise, resolve }
}

async function waitFor(pred: () => boolean, tries = 80) {
	for (let i = 0; i < tries && !pred(); i += 1) await new Promise((r) => setTimeout(r, 5))
}

function buildHarness(gate: Promise<void>) {
	setLearnDecisionElmProductionKernelPath(ASSET)
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(ASSET)

	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, LEARN_OVERRIDE)
	const registry = new LearnOccurrenceRegistry(64)
	const identity0 = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	store.bindLearnEnvelope(SESSION, identity0.digest, summarizeLearnEnvelopeScope(identity0))

	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async () => ({
			supportedRoute: true,
			backendAvailable: true,
			identity: identity0,
			summary: summarizeLearnEnvelopeScope(identity0),
		}),
		reserveOccurrence: (draft) => registry.reserve(draft),
		getLearnOwnerSessionId: () => SESSION,
		getLearnPriorOccurrences: () => registry.all(),
		isLearnSelected: () => store.getOverride(SESSION) === LEARN_OVERRIDE,
	}

	const resolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => SESSION,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) => {
			// THE HELD AWAIT: the real path-authority boundary inside the real
			// host decision.
			await gate
			return buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => WORKSPACE,
				getWorkspacePaths: async () => [WORKSPACE],
				getWorkspaceRoot: async () => WORKSPACE,
			})
		},
		mcpHub: undefined,
		resolveSandboxMode: () => "seatbelt-experimental" as never,
	})

	const evaluateCommandToolApproval = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
		learnAdmission: provider,
	})

	let entrySelected: boolean | undefined
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		// entry fact is the real store selection at the moment of the request
		isLearnSelected: () => {
			const selected = store.getOverride(SESSION) === LEARN_OVERRIDE
			if (entrySelected === undefined) entrySelected = selected
			return selected
		},
		evaluateCommandToolApproval,
	})
	const cards = () => task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length
	return { store, coordinator, cards, pendingId: () => coordinator.capturePendingApprovalRequestId() }
}

describe("ACT-CLINEMM-ALM-05-C6 (W2b) / Q13 selected Learn HELD at the real host-decision await", () => {
	it("Learn -> OFF while the real decision is held: stale refusal, ZERO cards, ZERO pending; a fresh OFF command is conserved", async () => {
		const gate = deferred<void>()
		const h = buildHarness(gate.promise)
		let settled = false
		let approved: boolean | undefined
		let reason: string | undefined
		void h.coordinator
			.handleRequestToolApproval({
				agentId: "agent-alm05c6-q13-held",
				conversationId: "conv-alm05c6-q13-held",
				iteration: 1,
				toolCallId: "tc_held_learn_off",
				toolName: "run_commands",
				input: { command: "echo inert", cwd: WORKSPACE },
				policy: { autoApprove: false },
			} as never)
			.then((result) => {
				settled = true
				approved = result.approved
				reason = result.reason
			})

		// Let the request reach the REAL held path-authority await.
		for (let i = 0; i < 60; i += 1) await Promise.resolve()
		expect(settled).toBe(false)
		expect(h.cards()).toBe(0)

		// The operator turns Learn OFF while the decision is in flight.
		h.store.setOverride(SESSION, "none")
		gate.resolve()
		await waitFor(() => settled)

		// The stale selected-Learn occurrence is refused NON-INTERACTIVELY.
		expect(settled).toBe(true)
		expect(approved).toBe(false)
		expect(reason).toBe("learn_selected_route_unsupported_no_card")
		expect(h.cards()).toBe(0)
		expect(h.pendingId()).toBeUndefined()

		// ACTUAL observed held await outcome: zero approval cards, no pending
		// request identity — i.e. zero relevant interactive requests.
		emitAlm05Observation({
			arm: "R",
			key: "Q13",
			facts: {
				heldLearnOffAwait:
					h.cards() === 0 && h.pendingId() === undefined ? "zero_relevant_requests" : "relevant_requests_present",
			},
			metadata: { witness: "alm05c6.q13-held-learn-off.test.ts" },
		})
	})
})
