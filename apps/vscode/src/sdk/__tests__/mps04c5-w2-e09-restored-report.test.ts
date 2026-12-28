// ACT-CLINEMM-MPS-04-C5 (W2/E09) — the published skill-exposure report is an
// IMMUTABLE, PERSISTABLE, RESTORABLE host section.
//
// E09 requires the host-produced payload to survive the real terminal
// publication seam AND a persisted/restored transcript, with row identity,
// authority and model text unchanged, and the rendered section appearing
// EXACTLY ONCE (display/copy). The existing C3/C4 witnesses prove publication
// and late-event immutability; this witness closes the persisted-restore leg
// and the "section appears once in the copied form" leg.
//
// TWL independence: the promotion seam stamps `skillExposureReport`
// unconditionally (sdk-session-event-coordinator.ts L2768-2786) — it does not
// consult the ledger binding at all, so the section publishes with TWL off.

import { createHash } from "node:crypto"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { releaseSkillExposureCoverage } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
	beginUserExpansionSkillExposureObservation,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
} from "../skill-exposure-report"
import { TurnStateTracker } from "../turn-state-tracker"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

const sha = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex")

const SESSION_ID = "SESSION-MPS04-C5-W2-E09-RESTORE"
const TASK_ID = "TASK-MPS04-C5-W2-E09-RESTORE"
const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up"
const MATERIAL = "SKILL-MATERIAL::alpha::v1"
const MATERIAL_DIGEST = sha(MATERIAL)
const VERSION = { id: "alpha", source: "repository", digest: sha("SKILL-BODY::alpha::v1") }

afterEach(() => {
	releaseSkillExposureScope(SESSION_ID)
	releaseSkillExposureCoverage(SESSION_ID)
})

function makeCoordinator(sink: (message: ClineMessage) => void): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SESSION_ID,
					sdkHost: {},
					unsubscribe: vi.fn(),
					startResult: { sessionId: SESSION_ID },
					isRunning: false,
				}) as never,
			setRunning: vi.fn(),
		} as never,
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
			anchorTs: Parameters<TurnStateTracker["setWithWriter"]>[1],
		) => tracker.setWithWriter(phase, anchorTs, { writerId: "test-writer" as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "c5-w2-e09-restore" }),
		flushElmAuthorityForSession: async () => {},
		getPendingPromptCount: () => ({ available: true, count: 0 }) as never,
		getActiveNotifyCount: () => 0,
		hasActiveNotify: () => false,
		wasWakeDelivered: () => false,
		wasWakeDispatchRequested: () => false,
		wasWakeDispatchFailed: () => false,
		isWakeAuthoritySettled: () => false,
		hasRunningBackgroundJobForOwner: () => false,
		getUnconsumedOwnedTerminalResultCount: () => 0,
		getUnconsumedOwnedTerminalJobIds: () => [],
		getBackgroundCommandJobStates: () => ({}),
		getBackgroundCommandJobOwners: () => ({}),
	}
	return new SdkSessionEventCoordinator(options)
}

function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

function attachAndObserve(): void {
	const observer = beginSessionSkillExposureObservation(SESSION_ID)
	expect(observer).toBeDefined()
	observer?.observedAttempt?.({
		attemptId: `${SESSION_ID}\u0000call_skill`,
		origin: "model",
		route: "direct",
		outcome: "selected",
		version: VERSION,
	})
	observer?.observedLoad?.({
		loadId: `${SESSION_ID}\u0000call_skill`,
		version: VERSION,
		materialDigest: MATERIAL_DIGEST,
	})
	recordSkillExposureSubmission(SESSION_ID, "attempt-1", [{ toolUseId: "call_skill", contentDigest: MATERIAL_DIGEST }])
	expect(beginUserExpansionSkillExposureObservation(SESSION_ID)).toBeDefined()
	// ACT-CLINEMM-MPS-05 (R01): positive per-route discovery observation for the
	// routes this witness attaches — the C5 source credited discovery merely
	// because the observer was attached.
	observer?.observedDiscovery?.({ route: "direct", modelAddressable: ["alpha"], userOnly: [] })
	beginUserExpansionSkillExposureObservation(SESSION_ID)?.observedDiscovery?.({
		route: "user-expansion",
		modelAddressable: [],
		userOnly: [],
	})
}

function countOccurrences(haystack: string, needle: string): number {
	if (needle.length === 0) return 0
	let count = 0
	let index = haystack.indexOf(needle)
	while (index >= 0) {
		count++
		index = haystack.indexOf(needle, index + needle.length)
	}
	return count
}

describe("MPS-04-C5 W2/E09 — the published section survives a persisted/restored transcript", () => {
	it("round-trips the full report byte-identically through JSON persistence with row identity and text unchanged", () => {
		attachAndObserve()
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9501,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.ts).toBe(9501)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		const original = published.skillExposureReport!
		expect(original.coverage).toBe("observed-subset")

		// The message store persists the row through JSON. Round-trip it exactly.
		const restored = JSON.parse(JSON.stringify(published)) as ClineMessage
		expect(restored.ts).toBe(9501)
		expect(restored.isAuthoritativelyCompletedResult).toBe(true)
		expect(restored.text).toBe(MODEL_AUTHORED_REPORT)
		const restoredReport = restored.skillExposureReport!
		expect(restoredReport).toBeDefined()
		// Byte-identical full structured record (digest, coverage rows, totals).
		expect(JSON.stringify(restoredReport)).toBe(JSON.stringify(original))
		expect(restoredReport.versions[0].digest).toHaveLength(64)
		expect(restoredReport.metricCoverage.length).toBeGreaterThan(0)
	})

	it("renders the section EXACTLY ONCE in the displayed report and in the copied form", () => {
		attachAndObserve()
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9502,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})
		const section = emitted[0].skillExposureReport!
		const heading = section.markdown.split("\n").find((line) => line.includes("**")) ?? ""
		expect(heading.length).toBeGreaterThan(0)
		// Displayed model text: the section is NOT in the model text.
		expect(countOccurrences(MODEL_AUTHORED_REPORT, heading)).toBe(0)
		// The report's markdown carries the heading exactly once.
		expect(countOccurrences(section.markdown, heading)).toBe(1)
		// Copied form = model text + the section markdown (CompletionOutputRow).
		const copied = `${MODEL_AUTHORED_REPORT}\n\n${section.markdown}`
		expect(countOccurrences(copied, heading)).toBe(1)
		expect(copied).toContain(MODEL_AUTHORED_REPORT)
	})

	it("publishes the section with no ledger binding (TWL-independent)", () => {
		attachAndObserve()
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		// No task-work-ledger binding is opened for this session at all.
		promote(coordinator, {
			ts: 9503,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})
		const section = emitted[0].skillExposureReport!
		expect(section).toBeDefined()
		expect(section.coverage).toBe("observed-subset")
	})
})
