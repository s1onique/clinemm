/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 — TERMINAL ADDENDUM A (W2).
 *
 * The bounded discriminators that the A–N matrix did NOT establish. Each block
 * answers ONE question that this ACT requires to be MEASURED rather than
 * asserted in prose:
 *
 *   W2.1  does a DELAYED publication keep the subject that initiated it when the
 *         active session changes, and does REPLACING a binding under the same
 *         session id conserve the applicable revision (never a stale capture)?
 *   W2.2  what happens at the publication boundary when the committed snapshot
 *         cannot be read — unavailable with NULL counts, or a silently lost
 *         footer and a changed runtime outcome?
 *   W2.3  does the ACTUAL persisted-message reader preserve the ORIGINAL report
 *         revision and bytes after the LIVE ledger has moved on?
 *   W2.5  is the failure-stamping seam restricted to genuinely TERMINAL abnormal
 *         outcomes (a recoverable error or a paused run must not become a
 *         fabricated terminal failure)?
 *   W2.6  is the unknown-authority witness isolated, or does it inherit a
 *         positive-ON decision bound by another test?
 *
 * Nothing here introduces a new lifecycle, cache, scheduler or activation
 * registry: every assertion runs through the PRODUCTION seams
 * (`openTaskWorkLedgerBinding` / `disposeTaskWorkLedgerBinding`,
 * `resolveTerminalTelemetryReportForSession`, `SdkTaskControlCoordinator.cancelTask`,
 * `SdkSessionEventCoordinator.handleSessionEvent`, `readUiMessages`).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { readUiMessages, taskDirPath } from "../legacy-state-reader"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkTaskControlCoordinator, type SdkTaskControlCoordinatorOptions } from "../sdk-task-control-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import {
	bindSessionExecutionPolicy,
	clearSessionExecutionPolicy,
	peekSessionExecutionPolicy,
} from "../task-work-ledger/activation-policy"
import { snapshotValid } from "../task-work-ledger/contracts"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	disposeTaskWorkLedgerBinding,
	forgetRetainedTerminalTelemetrySnapshots,
	getTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
	retainedTerminalTelemetryRevisionForTesting,
} from "../task-work-ledger/session-host"
import {
	buildTerminalTelemetryReport,
	resolveTerminalTelemetryAvailability,
	TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN,
	TWL_TELEMETRY_REASON_SNAPSHOT_UNREADABLE,
	TWL_TERMINAL_TELEMETRY_FOOTER_HEADING,
} from "../task-work-ledger/terminal-telemetry-report"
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

const SUBJECT_SESSION = "SESSION-C01-W2-SUBJECT"
const OTHER_SESSION = "SESSION-C01-W2-OTHER"
/** Never bound by any other witness in this file (W2.6 isolation). */
const UNKNOWN_AUTHORITY_SESSION = "SESSION-C01-W2-UNKNOWN-AUTHORITY"
const TASK_ID = "TASK-C01-W2"
const ALL_SESSIONS = [SUBJECT_SESSION, OTHER_SESSION, UNKNOWN_AUTHORITY_SESSION]

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-c01-w2-"))
	forgetRetainedTerminalTelemetrySnapshots()
	// W2.6: the activation decision is session-keyed process state. Every witness
	// starts from NO authority, so a positive-ON bound by one witness can never be
	// inherited by another.
	for (const sessionId of ALL_SESSIONS) clearSessionExecutionPolicy(sessionId)
})

afterEach(() => {
	for (const sessionId of ALL_SESSIONS) {
		disposeTaskWorkLedgerBinding(sessionId)
		clearSessionExecutionPolicy(sessionId)
	}
	forgetRetainedTerminalTelemetrySnapshots()
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/**
 * Attach a REAL ledger binding. The report body deliberately does NOT satisfy the
 * completion condition, so the kernel keeps the ledger open (non-terminal) — the
 * state a cancelled/failed run actually leaves behind.
 */
async function openBinding(sessionId: string, root: string = sessionsDir): Promise<TaskWorkLedgerSessionBinding> {
	const reportPath = join(root, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n")
	const binding = await openTaskWorkLedgerBinding({
		enabled: true,
		sessionId,
		taskId: `${TASK_ID}-${sessionId}`,
		objective: `qualify bounded discriminators for ${sessionId}`,
		completionCondition: `structure:${reportPath}:| R1 | ok || R2 | ok |`,
		sessionsDir: root,
		workspaceRoots: [root],
	})
	if (binding === null) throw new Error(`expected a TWL binding for ${sessionId}`)
	return binding
}

function makePublishingSink() {
	const emitted: ClineMessage[] = []
	return {
		emitted,
		options: {
			appendAndEmit: (messages: ClineMessage[]) => {
				emitted.push(...messages)
			},
			emitHookMessage: (message: ClineMessage) => {
				emitted.push(message)
			},
		},
	}
}

function sessionStub(sessionId: string) {
	return {
		sessionId,
		sdkHost: { abort: async () => {} },
		unsubscribe: vi.fn(),
		startResult: { sessionId },
		isRunning: true,
	}
}

function makeControlCoordinator(
	sink: ReturnType<typeof makePublishingSink>,
	getActiveSession: () => ReturnType<typeof sessionStub> | undefined = () => sessionStub(SUBJECT_SESSION),
): SdkTaskControlCoordinator {
	const options: SdkTaskControlCoordinatorOptions = {
		sessions: { getActiveSession, setRunning: vi.fn() } as never,
		interactions: { clearPending: vi.fn() } as never,
		messages: {
			appendAndEmit: sink.options.appendAndEmit,
			emitHookMessage: sink.options.emitHookMessage,
			finalizeMessagesForSave: (messages: ClineMessage[]) => messages,
		} as never,
		taskHistory: {
			isLegacyTask: async () => false,
			getSessionStatus: async () => "completed",
			getClineMessages: async () => [],
		} as never,
		taskOperationFence: new TaskOperationFence(),
		getTask: () => undefined,
		setTask: vi.fn(),
		onAskResponse: async () => {},
		resetMessageTranslator: vi.fn(),
		postStateToWebview: async () => {},
		rebuilds: { runTaskTransition: vi.fn() } as never,
		clearTaskSettings: async () => {},
		setTurnPhase: vi.fn(),
		getTurnPhase: () => "streaming",
		raiseCancelFence: vi.fn(),
		// DELIBERATELY OMITTED: `resolveCancelledTerminalTelemetryReport`.
	}
	return new SdkTaskControlCoordinator(options)
}

function makeEventCoordinator(
	sink: ReturnType<typeof makePublishingSink>,
	sessionId: string = SUBJECT_SESSION,
): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: { getActiveSession: () => sessionStub(sessionId), setRunning: vi.fn() } as never,
		messages: { appendAndEmit: sink.options.appendAndEmit, emitHookMessage: sink.options.emitHookMessage } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs?: number, writerId?: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		// The REAL production translator: the failure rows below are the host's own
		// abnormal terminal row, not a hand-built fixture.
		translateSessionEvent: translateSessionEvent as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "bounded-discriminator" }),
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
		// DELIBERATELY OMITTED: `resolveTerminalTelemetryReport`.
	}
	return new SdkSessionEventCoordinator(options)
}

function countFooters(markdown: string): number {
	return markdown.split(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING).length - 1
}

/**
 * A schema-v2 committed snapshot that predates `completionPolicy`.
 *
 * `snapshotValid` accepts it (the policy gate only applies to schema v3), so a
 * POSITIVELY ENABLED session can legitimately reach the projection with this
 * value. The projection reads `completionPolicy` unconditionally, which is the
 * difference the discriminator exploits.
 */
function legacyV2SnapshotWithoutCompletionPolicy() {
	return {
		schemaVersion: 2,
		sessionId: "ses-legacy-v2",
		taskId: "task-legacy-v2",
		revision: 2,
		status: { kind: "initialized", disposition: null, reason: null },
		parent: { objective: "legacy v2 snapshot", completionCondition: null },
		items: [
			{
				itemId: "root",
				title: "root",
				state: "in_progress",
				parentItemId: null,
				dependencies: [],
				blockers: [],
				evidenceRefs: [],
				checkpoint: null,
				nextAction: null,
				verificationCondition: null,
				conditionId: "cond:root",
				pendingRequestRevision: null,
				receipts: [],
				childItemIds: [],
				withdrawalReason: null,
				yieldCount: 0,
				chargedRoundIds: [],
				createdRevision: 1,
				updatedRevision: 1,
			},
		],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "ses-legacy-v2:2:init",
		terminalReason: null,
	}
}

describe("W2.1 — delayed publication conserves the SUBJECT and the APPLICABLE revision", () => {
	it("publishes the ledger of the session that INITIATED the cancellation, not of the session active later", async () => {
		const subject = await openBinding(SUBJECT_SESSION)
		await subject.verifyItem("root")
		const committed = subject.coordinator.model()

		// A SECOND, positively enabled session with its own ledger exists — and
		// becomes the ACTIVE session while the cancellation is still in flight.
		const other = await openBinding(OTHER_SESSION)
		await other.verifyItem("root")
		const otherModel = other.coordinator.model()
		expect(otherModel.sessionId).not.toBe(committed.sessionId)

		let activeSessionId = SUBJECT_SESSION
		let switchedDuringAbort = false
		const sink = makePublishingSink()
		const control = makeControlCoordinator(sink, () => {
			const active = sessionStub(activeSessionId)
			if (activeSessionId === SUBJECT_SESSION) {
				// The task view switches to the OTHER session WHILE the abort is
				// still awaited — i.e. before the cancel row is published.
				active.sdkHost.abort = async () => {
					activeSessionId = OTHER_SESSION
					switchedDuringAbort = true
				}
			}
			return active
		})

		await control.cancelTask()
		// The switch really happened before publication.
		expect(switchedDuringAbort).toBe(true)
		expect(activeSessionId).toBe(OTHER_SESSION)

		const row = sink.emitted.find((message) => message.ask === "resume_task")
		expect(row).toBeDefined()
		const report = row?.terminalTelemetryReport
		expect(report).toBeDefined()
		// The publication subject is conserved by the fence that captured the
		// active session at initiation.
		expect(report?.sessionId).toBe(committed.sessionId)
		expect(report?.ledgerRevision).toBe(committed.revision)
		expect(report?.runtimeOutcome).toBe("aborted")
		expect(countFooters(report!.markdown)).toBe(1)
		// The OTHER session's ledger cannot appear on this row.
		expect(report?.sessionId).not.toBe(otherModel.sessionId)
	})

	it("invalidates the captured snapshot when a NEW binding replaces it under the SAME session id", async () => {
		const firstRoot = mkdtempSync(join(sessionsDir, "first-"))
		const first = await openBinding(SUBJECT_SESSION, firstRoot)
		await first.verifyItem("root")
		const staleRevision = first.coordinator.model().revision
		expect(staleRevision).toBeGreaterThan(1)

		// Disposal CAPTURES the last committed revision (that is the CORRECTION-01
		// seam that makes post-disposal publication truthful).
		disposeTaskWorkLedgerBinding(SUBJECT_SESSION)
		expect(retainedTerminalTelemetryRevisionForTesting(SUBJECT_SESSION)).toBe(staleRevision)

		// A replacement binding for the SAME session id, backed by a DIFFERENT
		// ledger: the capture must not shadow it.
		const replacementRoot = mkdtempSync(join(sessionsDir, "replacement-"))
		const replacement = await openBinding(SUBJECT_SESSION, replacementRoot)
		expect(retainedTerminalTelemetryRevisionForTesting(SUBJECT_SESSION)).toBeUndefined()

		// Advance the replacement so the two revisions are genuinely different.
		await replacement.coordinator.cancel("bounded-discriminator: advance the replacement ledger")
		const advancedRevision = replacement.coordinator.model().revision
		expect(advancedRevision).not.toBe(staleRevision)

		const report = resolveTerminalTelemetryReportForSession(SUBJECT_SESSION, "aborted")
		expect(report?.availability).toBe("available")
		// The APPLICABLE revision is the live one — never the stale capture.
		expect(report?.ledgerRevision).toBe(advancedRevision)
		expect(report?.markdown).toContain(`ledger revision ${advancedRevision}`)
	})
})

describe("W2.2 — a snapshot failure at the publication boundary never loses the footer", () => {
	it("publishes UNAVAILABLE telemetry with NULL counts and preserves the runtime outcome", async () => {
		const binding = await openBinding(SUBJECT_SESSION)
		await binding.verifyItem("root")
		expect(binding.coordinator.model().revision).toBeGreaterThan(1)

		// The committed-snapshot ACCESSOR fails — the shape of a malformed sidecar
		// read, not a value the projection invented.
		binding.coordinator.model = () => {
			throw new Error("malformed durable sidecar")
		}

		const report = resolveTerminalTelemetryReportForSession(SUBJECT_SESSION, "failed")
		expect(report).toBeDefined()
		expect(report?.availability).toBe("unavailable")
		// NULL, never zeros: no accounting fact was established.
		expect(report?.counts).toBeNull()
		expect(report?.ledgerRevision).toBeNull()
		// The footer is NOT silently dropped: it states the reason and the outcome.
		expect(report?.markdown).toContain(TWL_TELEMETRY_REASON_SNAPSHOT_UNREADABLE)
		expect(report?.markdown).toContain("this is NOT zero")
		expect(report?.runtimeOutcome).toBe("failed")
		expect(countFooters(report!.markdown)).toBe(1)
	})

	it("keeps the runtime outcome intact when the failure happens on the real publication path", async () => {
		const binding = await openBinding(SUBJECT_SESSION)
		await binding.verifyItem("root")
		binding.coordinator.model = () => {
			throw new Error("malformed durable sidecar")
		}

		const sink = makePublishingSink()
		await makeEventCoordinator(sink).handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SUBJECT_SESSION, event: { type: "error", error: new Error("provider exploded") } },
		} as never)

		// The host's own abnormal terminal row is still published (the runtime
		// outcome is unchanged) ...
		const failureRow = sink.emitted.find((message) => message.type === "ask" && message.ask === "api_req_failed")
		expect(failureRow).toBeDefined()
		// ... and it still carries an HONEST footer.
		const report = failureRow?.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(report?.availability).toBe("unavailable")
		expect(report?.counts).toBeNull()
		expect(report?.runtimeOutcome).toBe("failed")
		expect(countFooters(report!.markdown)).toBe(1)
		// No completion authority was fabricated by the failed read.
		expect(sink.emitted.some((message) => message.say === "completion_result")).toBe(false)
	})

	it("turns a PROJECTION failure into unavailable telemetry instead of losing the footer", () => {
		// A schema-v2 snapshot that the host's OWN committed-snapshot predicate
		// accepts, but which predates `completionPolicy`. Validation never reads
		// that field for v2, while the projection does — so this is a projection
		// failure, not a read failure.
		const legacy = legacyV2SnapshotWithoutCompletionPolicy()
		expect(snapshotValid(legacy as never)).toBe(true)

		const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot: legacy as never })
		expect(availability.kind).toBe("unavailable")
		if (availability.kind !== "unavailable") throw new Error("expected unavailable")
		expect(availability.reason).toContain("could not be projected")

		// ... and through the REAL publication boundary it must still produce a
		// footer with NULL counts and the runtime outcome preserved.
		const report = buildTerminalTelemetryReport(availability, "failed")
		expect(report).toBeDefined()
		expect(report?.availability).toBe("unavailable")
		expect(report?.counts).toBeNull()
		expect(report?.ledgerRevision).toBeNull()
		expect(report?.runtimeOutcome).toBe("failed")
		expect(report?.markdown).toContain("this is NOT zero")
		expect(countFooters(report!.markdown)).toBe(1)
	})
})

describe("W2.3 — the persisted reader and the restored report survive a live-ledger advance", () => {
	it("preserves the ORIGINAL revision and bytes after the live ledger moves on", async () => {
		const binding = await openBinding(SUBJECT_SESSION)
		await binding.verifyItem("root")
		const committed = binding.coordinator.model()

		const sink = makePublishingSink()
		await makeControlCoordinator(sink).cancelTask()
		const publishedRow = sink.emitted.find((message) => message.ask === "resume_task")
		expect(publishedRow).toBeDefined()
		const original = publishedRow!.terminalTelemetryReport!
		expect(original.ledgerRevision).toBe(committed.revision)

		// Persist EXACTLY where the message store persists, then read it back with
		// the ACTUAL persisted-message reader.
		mkdirSync(taskDirPath(TASK_ID, sessionsDir), { recursive: true })
		writeFileSync(join(taskDirPath(TASK_ID, sessionsDir), "ui_messages.json"), JSON.stringify(sink.emitted, null, 2))
		const restoredRows = readUiMessages(TASK_ID, sessionsDir)
		const restored = restoredRows.find((message) => message.ask === "resume_task")?.terminalTelemetryReport
		expect(restored).toBeDefined()
		expect(restored?.ledgerRevision).toBe(original.ledgerRevision)
		expect(restored?.markdown).toBe(original.markdown)
		expect(restored?.runtimeOutcome).toBe("aborted")

		// Now the LIVE ledger moves on: the same session's binding commits again.
		await binding.coordinator.cancel("bounded-discriminator: advance the live ledger")
		const advancedRevision = binding.coordinator.model().revision
		expect(advancedRevision).not.toBe(committed.revision)
		const live = resolveTerminalTelemetryReportForSession(SUBJECT_SESSION, "aborted")
		expect(live?.ledgerRevision).toBe(advancedRevision)
		expect(live?.markdown).not.toBe(original.markdown)

		// The RESTORED report is still the original: restoration never re-resolves
		// against the live ledger.
		const reread = readUiMessages(TASK_ID, sessionsDir)
		const rereadReport = reread.find((message) => message.ask === "resume_task")?.terminalTelemetryReport
		expect(rereadReport?.ledgerRevision).toBe(original.ledgerRevision)
		expect(rereadReport?.markdown).toBe(original.markdown)
		expect(rereadReport?.markdown).toContain(`ledger revision ${original.ledgerRevision}`)
	})
})

describe("W2.5 — only genuinely terminal abnormal outcomes are stamped as failures", () => {
	it("does not fabricate a terminal failure from a RECOVERABLE error", async () => {
		const binding = await openBinding(SUBJECT_SESSION)
		await binding.verifyItem("root")

		const sink = makePublishingSink()
		await makeEventCoordinator(sink).handleSessionEvent({
			type: "agent_event",
			payload: {
				sessionId: SUBJECT_SESSION,
				event: { type: "error", error: new Error("1 tool call(s) failed: [run_commands]"), recoverable: true },
			},
		} as never)

		// The production translator keeps recoverable errors OUT of the chat, so
		// there is no terminal row for the stamping seam to reach at all.
		expect(sink.emitted.some((message) => message.terminalTelemetryReport !== undefined)).toBe(false)
		expect(sink.emitted.some((message) => message.ask === "api_req_failed")).toBe(false)
		expect(sink.emitted.some((message) => message.say === "error")).toBe(false)
	})

	it("publishes ABORTED — never FAILED — for a paused (cancelled) run", async () => {
		const binding = await openBinding(SUBJECT_SESSION)
		await binding.verifyItem("root")

		const sink = makePublishingSink()
		await makeControlCoordinator(sink).cancelTask()

		const report = sink.emitted.find((message) => message.ask === "resume_task")?.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(report?.runtimeOutcome).toBe("aborted")
		expect(report?.markdown).toContain("CANCELLED")
		expect(report?.markdown).not.toContain("FAILED")
		expect(sink.emitted.some((message) => message.say === "completion_result")).toBe(false)
	})
})

describe("W2.6 — activation-policy fixtures are isolatable", () => {
	it("resolves UNKNOWN authority for a session that was never bound", () => {
		// No other witness binds this id, and every witness starts from a cleared
		// policy map, so this can only pass if the resolver really distinguishes
		// "unknown" from a positive ON/OFF decision.
		expect(peekSessionExecutionPolicy(UNKNOWN_AUTHORITY_SESSION)).toBeUndefined()
		expect(getTaskWorkLedgerBinding(UNKNOWN_AUTHORITY_SESSION)).toBeUndefined()

		const report = resolveTerminalTelemetryReportForSession(UNKNOWN_AUTHORITY_SESSION, "completed")
		expect(report).toBeDefined()
		expect(report?.availability).toBe("unavailable")
		expect(report?.counts).toBeNull()
		expect(report?.markdown).toContain(TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN)
	})

	it("does not inherit a positive-ON decision bound for a different session", () => {
		bindSessionExecutionPolicy(SUBJECT_SESSION, {
			taskWorkLedger: { enabled: true, source: "environment" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
			providerId: null,
			modelId: null,
		})
		expect(peekSessionExecutionPolicy(SUBJECT_SESSION)?.taskWorkLedger.enabled).toBe(true)
		expect(peekSessionExecutionPolicy(UNKNOWN_AUTHORITY_SESSION)).toBeUndefined()
		// The bound session reports the missing SNAPSHOT reason; the unbound one
		// reports UNKNOWN authority. The two are not the same fact.
		expect(resolveTerminalTelemetryReportForSession(SUBJECT_SESSION)?.markdown).not.toContain(
			TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN,
		)
		expect(resolveTerminalTelemetryReportForSession(UNKNOWN_AUTHORITY_SESSION)?.markdown).toContain(
			TWL_TELEMETRY_REASON_AUTHORITY_UNKNOWN,
		)
	})
})
