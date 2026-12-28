// ACT-CLINEMM-MPS-04-C7 (W1.2) — CONNECTED BOUNDARY RECEIVER WITNESS.
//
// QUALIFICATION-ONLY. PRODUCTION_DELTA = NONE. This fixture drives the REAL
// production seams and records the three correlated boundary legs so the C7
// admission gate can require the actual VALUES/IDENTITY (never the lengths or
// mere presence) of the produced observation to survive the connected path:
//
//   producer  the host-owned coverage authority's own window facts, read
//             BEFORE the terminal cut (skillExposureWindowFacts);
//   handoff   the host-owned terminal cut report as stamped onto the promoted
//             completion row by the REAL coordinator publication seam
//             (promoteCompletionAuthorityMarker -> promoted.skillExposureReport);
//   receiver  the report as actually RECEIVED back from the emitted
//             completion row after it round-trips through the persisted
//             transcript carrier (the E09 restored-report path).
//
// The three legs are written as machine-readable JSON so the admission gate can
// compare task/session identity, version/full digest and the per-(route,
// metric) coverage values (including an honest unknown reason) across legs.

import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { releaseSkillExposureCoverage, skillExposureWindowFacts } from "../skill-exposure-coverage"
import {
	beginSessionSkillExposureObservation,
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

vi.mock("@/services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: { captureTerminalUserIntervention: () => {}, captureTerminalExecution: () => {} },
}))

/** The fixed qualification scope + identities the gate and the witness share. */
const SCOPE = "MPS04C7:BOUNDARY:CONNECTED"
const TASK_ID = "TASK-MPS04C7-BOUNDARY-CONNECTED"
const OCCURRENCE = "call-1"
const MODEL_AUTHORED_REPORT = "Report body."
const VERSION = {
	id: "trace",
	source: "repository",
	digest: createHash("sha256").update("BOUNDARY-TRACE-MATERIAL").digest("hex"),
}
const OUT = process.env.MPS04C7_BOUNDARY_OUT ?? "/tmp/mps04c7-boundary-receiver.json"

afterEach(() => {
	releaseSkillExposureScope(SCOPE)
	releaseSkillExposureCoverage(SCOPE)
})

function rowText(rows: ReadonlyArray<{ route: string; metric: string; coverage: string; reason: string }>): string {
	return rows.map((r) => [r.route, r.metric, r.coverage, r.reason].join("/")).join(";")
}

function makeCoordinator(sink: (message: ClineMessage) => void): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () =>
				({
					sessionId: SCOPE,
					sdkHost: {},
					unsubscribe: vi.fn(),
					startResult: { sessionId: SCOPE },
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
		) => tracker.setWithWriter(phase, anchorTs, { writerId: "c7-boundary-writer" as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "c7-boundary-receiver" }),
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

function driveObservation(): void {
	releaseSkillExposureCoverage(SCOPE)
	releaseSkillExposureScope(SCOPE)
	const observer = beginSessionSkillExposureObservation(SCOPE)
	expect(observer).toBeDefined()
	observer?.observedAttempt?.({
		attemptId: `${SCOPE}\u0000${OCCURRENCE}`,
		origin: "model",
		route: "direct",
		outcome: "selected",
		version: VERSION,
	})
	observer?.observedLoad?.({
		loadId: `${SCOPE}\u0000${OCCURRENCE}`,
		version: VERSION,
		materialDigest: VERSION.digest,
	})
	recordSkillExposureSubmission(SCOPE, "attempt-1", [{ toolUseId: OCCURRENCE, contentDigest: VERSION.digest }])
}

describe("MPS-04-C7 W1.2 — connected boundary receiver witness", () => {
	it("records correlated producer/handoff/receiver legs across real publication + restore seams", () => {
		driveObservation()

		// PRODUCER leg: the host coverage authority's own window facts, read
		// BEFORE the terminal cut.
		const facts = skillExposureWindowFacts(SCOPE)
		const producerLeg = {
			scopeId: SCOPE,
			versionDigest: VERSION.digest,
			metricCoverage: rowText(facts.metricCoverage),
		}

		// Publish through the REAL coordinator terminal publication seam.
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, {
			ts: 9701,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		})

		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		const handoff = published.skillExposureReport
		expect(handoff).toBeDefined()
		const handoffLeg = {
			scopeId: handoff!.scopeId,
			versionDigest: handoff!.versions[0]?.digest ?? "",
			metricCoverage: rowText(handoff!.metricCoverage),
		}

		// RECEIVER leg: the report as actually RECEIVED back from the persisted
		// transcript carrier (the restored published row) — never a round-trip of
		// the raw cut object alone.
		const restored = JSON.parse(JSON.stringify(published)) as ClineMessage
		const received = restored.skillExposureReport
		expect(received).toBeDefined()
		const receiverLeg = {
			scopeId: received!.scopeId,
			versionDigest: received!.versions[0]?.digest ?? "",
			metricCoverage: rowText(received!.metricCoverage),
		}

		// Sanity: the real seams produced a non-trivial, honest observation.
		expect(producerLeg.metricCoverage.length).toBeGreaterThan(0)
		expect(handoffLeg.metricCoverage).toBe(producerLeg.metricCoverage)
		expect(receiverLeg).toEqual(handoffLeg)

		writeFileSync(
			OUT,
			JSON.stringify({
				scopeId: SCOPE,
				taskId: TASK_ID,
				occurrenceId: OCCURRENCE,
				version: VERSION,
				producer: producerLeg,
				handoff: handoffLeg,
				receiver: receiverLeg,
				emittedTs: published.ts,
				restoredTs: restored.ts,
			}),
			"utf8",
		)
	})
})
