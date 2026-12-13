/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01 (W4) — the REPLACEMENT
 * A–N qualification matrix for the terminal telemetry footer.
 *
 * WHAT IS REAL (nothing here re-implements the seam under test):
 *
 *   openTaskWorkLedgerBinding / disposeTaskWorkLedgerBinding
 *                                    <-- the production attachment lifecycle
 *     -> SidecarTWLSnapshotStore     <-- the real durable sidecar
 *        -> TaskWorkLedgerCoordinator <-- the real commit engine
 *           -> the compiled Elm kernel <-- the sole transition authority
 *   translateSessionEvent            <-- the PRODUCTION translator
 *   SdkSessionEventCoordinator.handleSessionEvent
 *                                    <-- the real event publication path
 *   SdkTaskControlCoordinator.cancelTask / showTaskWithId
 *                                    <-- the real cancel + history-reopen paths
 *   resolveTerminalTelemetryReportForSession
 *                                    <-- the PRODUCTION resolver (never injected)
 *
 * The only replaced boundaries are the two SINKS (`appendAndEmit` /
 * `emitHookMessage`) and the SDK lifecycle object — replaced precisely so the
 * PUBLISHED bytes can be inspected. The telemetry resolver is deliberately NOT
 * injected: every assertion below would fail if the production default stopped
 * validating the committed snapshot, stopped distinguishing "required but
 * absent" from "positively off", or stopped capturing the last committed
 * revision before the binding is disposed.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState, translateSessionEvent } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import { SdkTaskControlCoordinator, type SdkTaskControlCoordinatorOptions } from "../sdk-task-control-coordinator"
import { TaskOperationFence } from "../task-operation-fence"
import { bindSessionExecutionPolicy, clearSessionExecutionPolicy } from "../task-work-ledger/activation-policy"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	disposeTaskWorkLedgerBinding,
	forgetRetainedTerminalTelemetrySnapshots,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"
import {
	renderTerminalTelemetryFooter,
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

const SESSION_ID = "SESSION-TERMINAL-OUTCOME"
const OTHER_SESSION_ID = "SESSION-TERMINAL-OUTCOME-OTHER"
/**
 * ADDENDUM A / W2.6: a session id that NO other witness in this file binds a policy
 * for. The unknown-authority witness used `SESSION_ID`, which earlier witnesses
 * positively enable — so it could pass by inheriting THEIR decision instead of by
 * distinguishing an unestablished authority.
 */
const UNKNOWN_AUTHORITY_SESSION_ID = "SESSION-TERMINAL-OUTCOME-UNKNOWN-AUTHORITY"
const TASK_ID = "TASK-TERMINAL-OUTCOME"

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-terminal-outcome-"))
	forgetRetainedTerminalTelemetrySnapshots()
	// Policy decisions are session-keyed process state: start every witness from NO
	// established authority.
	for (const sessionId of [SESSION_ID, OTHER_SESSION_ID, UNKNOWN_AUTHORITY_SESSION_ID]) {
		clearSessionExecutionPolicy(sessionId)
	}
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	disposeTaskWorkLedgerBinding(OTHER_SESSION_ID)
	disposeTaskWorkLedgerBinding(UNKNOWN_AUTHORITY_SESSION_ID)
	for (const sessionId of [SESSION_ID, OTHER_SESSION_ID, UNKNOWN_AUTHORITY_SESSION_ID]) {
		clearSessionExecutionPolicy(sessionId)
	}
	forgetRetainedTerminalTelemetrySnapshots()
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/** The report is deliberately NOT the expected one, so the kernel keeps the ledger open. */
function openNonTerminalBinding(sessionId: string = SESSION_ID) {
	const reportPath = join(sessionsDir, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n")
	return openTaskWorkLedgerBinding({
		enabled: true,
		sessionId,
		taskId: TASK_ID,
		objective: "qualify terminal telemetry",
		completionCondition: `structure:${reportPath}:| R1 | ok || R2 | ok |`,
		sessionsDir,
		workspaceRoots: [sessionsDir],
	})
}

function countFooters(markdown: string): number {
	return markdown.split(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING).length - 1
}

/** The rows the host actually PUBLISHED, in publication order. */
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

function makeEventCoordinator(sink: ReturnType<typeof makePublishingSink>): SdkSessionEventCoordinator {
	const minter = new MessageIdMinter()
	const translatorState = new MessageTranslatorState(minter)
	const tracker = new TurnStateTracker(minter)
	const options: SdkSessionEventCoordinatorOptions = {
		messageTranslatorState: translatorState,
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: {},
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: true,
			}),
			setRunning: vi.fn(),
		} as never,
		messages: { appendAndEmit: sink.options.appendAndEmit, emitHookMessage: sink.options.emitHookMessage } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((phase: never, anchorTs?: number, writerId?: never) =>
			tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		// The REAL production translator — the failure rows below are the host's
		// own abnormal terminal report, not a hand-built fixture.
		translateSessionEvent: translateSessionEvent as never,
		getElmCompletionAuthorityDecision: () => ({ kind: "authorize", reason: "integration-witness" }),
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

function makeControlCoordinator(
	sink: ReturnType<typeof makePublishingSink>,
	historyMessages: () => Promise<ClineMessage[]> = async () => [],
): SdkTaskControlCoordinator {
	const options: SdkTaskControlCoordinatorOptions = {
		sessions: {
			getActiveSession: () => ({
				sessionId: SESSION_ID,
				sdkHost: { abort: async () => {} },
				unsubscribe: vi.fn(),
				startResult: { sessionId: SESSION_ID },
				isRunning: true,
			}),
			setRunning: vi.fn(),
		} as never,
		interactions: { clearPending: vi.fn() } as never,
		messages: {
			appendAndEmit: sink.options.appendAndEmit,
			emitHookMessage: sink.options.emitHookMessage,
			finalizeMessagesForSave: (messages: ClineMessage[]) => messages,
		} as never,
		taskHistory: {
			isLegacyTask: async () => false,
			getSessionStatus: async () => "completed",
			getClineMessages: historyMessages,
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

describe("A/B — successful publication keeps exactly one footer from the committed revision", () => {
	it("states verified/attested/withdrawn/outstanding/blocked as distinct obligations", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")
		const committed = binding!.coordinator.model()

		const report = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(report?.availability).toBe("available")
		expect(report?.ledgerRevision).toBe(committed.revision)
		expect(countFooters(report!.markdown)).toBe(1)
		// B: the five obligation classes are separately named, not collapsed.
		expect(report!.markdown).toContain("verified")
		expect(report!.markdown).toContain("attested")
		expect(report!.markdown).toContain("withdrawn")
		expect(report!.markdown).toContain("outstanding")
		expect(report!.markdown).toContain("blocked")
		expect(report!.counts?.verified).toBe(0)
		expect(report!.counts?.withdrawn).toBe(0)
		expect(report!.counts?.blocked).toBe(0)
		// B: the five classes are DISTINGUISHABLE and CONSERVED — every obligation
		// is in exactly one of them.
		const counts = report!.counts!
		expect(counts.verified + counts.attested + counts.withdrawn + counts.outstanding).toBe(counts.obligationsTotal)
		expect(counts.settled).toBe(counts.verified + counts.attested)
	})
})

describe("C/D/E — activation authority and snapshot availability", () => {
	it("C: TWL positively OFF publishes NO telemetry field and NO footer", () => {
		bindSessionExecutionPolicy(SESSION_ID, {
			taskWorkLedger: { enabled: false, source: "disabled_default" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
			providerId: null,
			modelId: null,
		})
		expect(resolveTerminalTelemetryReportForSession(SESSION_ID)).toBeUndefined()
	})

	it("D: TWL positively ON without any snapshot produces explicit unavailable telemetry", () => {
		bindSessionExecutionPolicy(SESSION_ID, {
			taskWorkLedger: { enabled: true, source: "environment" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
			providerId: null,
			modelId: null,
		})
		const report = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(report).toBeDefined()
		expect(report!.availability).toBe("unavailable")
		// NOT zeros: an absent snapshot has no counts at all.
		expect(report!.counts).toBeNull()
		expect(report!.ledgerRevision).toBeNull()
		expect(report!.markdown).toContain("unavailable")
		expect(report!.markdown).toContain("this is NOT zero")
	})

	it("E: unknown authority is never presented as a known OFF", () => {
		// No binding, no capture, no requirement, no bound policy — for a session
		// that no other witness in this file has bound a policy for.
		const report = resolveTerminalTelemetryReportForSession(UNKNOWN_AUTHORITY_SESSION_ID)
		expect(report).toBeDefined()
		expect(report!.availability).toBe("unavailable")
		expect(report!.counts).toBeNull()
		// The REASON is asserted, so the witness cannot pass by inheriting a
		// positive-ON decision bound for another session.
		expect(report!.markdown).toContain("TWL activation authority for this session is unknown")
	})

	it("E: an absent snapshot never fabricates zero metrics", () => {
		bindSessionExecutionPolicy(SESSION_ID, {
			taskWorkLedger: { enabled: true, source: "environment" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
			providerId: null,
			modelId: null,
		})
		const report = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(report!.markdown).not.toContain("obligations:")
		expect(report!.counts).toBeNull()
	})
})

describe("F — actual cancellation publication carries incomplete telemetry", () => {
	it("stamps the cancel row from the committed ledger and preserves the captured revision after disposal", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")
		const committed = binding!.coordinator.model()
		expect(committed.status.kind).not.toBe("terminal")

		const sink = makePublishingSink()
		const control = makeControlCoordinator(sink)
		await control.cancelTask()

		const cancelRow = sink.emitted.find((message) => message.type === "ask" && message.ask === "resume_task")
		expect(cancelRow).toBeDefined()
		const report = cancelRow!.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(report!.runtimeOutcome).toBe("aborted")
		expect(report!.availability).toBe("available")
		expect(report!.ledgerRevision).toBe(committed.revision)
		// The ledger is NOT terminal, and the footer says so SEPARATELY from the
		// runtime outcome: cancellation is not a ledger disposition.
		expect(report!.successfulCompletion).toBe(false)
		expect(report!.markdown).toContain("ledger not terminal")
		expect(report!.markdown).toContain("CANCELLED")
		expect(report!.markdown).toContain("incomplete telemetry")
		expect(countFooters(report!.markdown)).toBe(1)

		// The ledger was not mutated to manufacture a terminal report.
		expect(binding!.coordinator.model().revision).toBe(committed.revision)

		// W1: the last applicable committed revision is captured BEFORE disposal,
		// so a publication that happens after teardown still reports it.
		disposeTaskWorkLedgerBinding(SESSION_ID)
		const afterDisposal = resolveTerminalTelemetryReportForSession(SESSION_ID, "aborted")
		expect(afterDisposal?.ledgerRevision).toBe(committed.revision)
		expect(afterDisposal?.markdown).toBe(report!.markdown)
	})
})

describe("G — actual terminal failure publication carries incomplete telemetry", () => {
	it("stamps the host's own api_req_failed row through the real event path", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")
		const committed = binding!.coordinator.model()

		const sink = makePublishingSink()
		const coordinator = makeEventCoordinator(sink)
		await coordinator.handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_ID, event: { type: "error", error: new Error("provider exploded") } },
		} as never)

		const failureRow = sink.emitted.find((message) => message.type === "ask" && message.ask === "api_req_failed")
		expect(failureRow).toBeDefined()
		const report = failureRow!.terminalTelemetryReport
		expect(report).toBeDefined()
		expect(report!.runtimeOutcome).toBe("failed")
		expect(report!.availability).toBe("available")
		expect(report!.ledgerRevision).toBe(committed.revision)
		expect(report!.markdown).toContain("FAILED")
		expect(report!.markdown).toContain("incomplete telemetry")

		// G (critical): a ledger disposition must not make a failed run read as a
		// successful completion, and no completion authority marker is fabricated.
		expect(report!.successfulCompletion).toBe(false)
		expect(failureRow!.isAuthoritativelyCompletedResult).toBeUndefined()
		expect(sink.emitted.some((message) => message.say === "completion_result")).toBe(false)

		// Never more than one footer in the whole published batch.
		for (const message of sink.emitted) {
			if (message.terminalTelemetryReport) {
				expect(countFooters(message.terminalTelemetryReport.markdown)).toBe(1)
			}
		}
		expect(sink.emitted.filter((message) => message.terminalTelemetryReport).length).toBe(1)

		// The ledger was NOT mutated by a failure report.
		expect(binding!.coordinator.model().revision).toBe(committed.revision)
	})
})

describe("H/K — pause/resume and message-history restoration", () => {
	it("reopening a task appends a resume ask with NO fabricated terminal telemetry", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")
		const committed = binding!.coordinator.model()

		const sink = makePublishingSink()
		const control = makeControlCoordinator(sink)
		await control.cancelTask()
		const cancelled = sink.emitted.find((message) => message.ask === "resume_task")!
		expect(cancelled.terminalTelemetryReport).toBeDefined()

		// K: the persisted row is what restoration reads back. Round-trip it
		// through JSON exactly like the message store does.
		const persisted: ClineMessage[] = [JSON.parse(JSON.stringify(cancelled))]
		const persistedBytes = persisted[0].terminalTelemetryReport!.markdown

		// Reopen the SAME task from history through the real path.
		const reopenSink = makePublishingSink()
		const reopened = makeControlCoordinator(reopenSink, async () => JSON.parse(JSON.stringify(persisted)))
		await reopened.showTaskWithId(TASK_ID)

		// H: the synthesized trailing resume ask carries NO telemetry — pausing or
		// resuming must never fabricate a terminal report.
		const appended = reopenSink.emitted.filter((message) => message.ask === "resume_task")
		for (const message of appended) {
			expect(message.terminalTelemetryReport).toBeUndefined()
		}

		// K: the ORIGINAL published revision and bytes are preserved; no newer
		// ledger revision replaced them.
		expect(binding!.coordinator.model().revision).toBe(committed.revision)
		const restored = resolveTerminalTelemetryReportForSession(SESSION_ID, "aborted")
		expect(restored?.markdown).toBe(persistedBytes)
		expect(restored?.ledgerRevision).toBe(committed.revision)
	})
})

describe("I — session identity is bound to the actual subject", () => {
	it("cannot attach another session's ledger", async () => {
		const binding = await openNonTerminalBinding(SESSION_ID)
		await binding!.verifyItem("root")
		const committed = binding!.coordinator.model()

		// A DIFFERENT session that is positively TWL-enabled but has no ledger.
		bindSessionExecutionPolicy(OTHER_SESSION_ID, {
			taskWorkLedger: { enabled: true, source: "environment" },
			semanticAttestation: { enabled: false, source: "disabled_default" },
			executableQualification: { enabled: false, source: "disabled_default" },
			executableQualificationDemonstration: { enabled: false, source: "disabled_default" },
			providerId: null,
			modelId: null,
		})
		const other = resolveTerminalTelemetryReportForSession(OTHER_SESSION_ID)
		expect(other?.availability).toBe("unavailable")
		expect(other?.ledgerRevision).toBeNull()
		expect(other?.counts).toBeNull()
		expect(other!.markdown).not.toContain(`ledger revision ${committed.revision}`)

		// The subject session still resolves its own ledger.
		expect(resolveTerminalTelemetryReportForSession(SESSION_ID)?.ledgerRevision).toBe(committed.revision)
	})

	it("a blank subject publishes nothing at all", () => {
		expect(resolveTerminalTelemetryReportForSession("")).toBeUndefined()
	})
})

describe("M/N — bounded presentation, collision conservation and injected structure", () => {
	function snapshotWithRounds(roundIds: readonly string[], itemId = "root"): TWLSnapshotJson {
		return {
			schemaVersion: 3,
			sessionId: "ses-bounded",
			taskId: "task-bounded",
			revision: 9,
			status: { kind: "initialized", disposition: null, reason: null },
			parent: { objective: "bounded", completionCondition: null },
			items: [
				{
					itemId,
					title: itemId,
					state: "verified",
					parentItemId: null,
					dependencies: [],
					blockers: [],
					evidenceRefs: [],
					checkpoint: null,
					nextAction: null,
					verificationCondition: null,
					conditionId: `cond:${itemId}`,
					pendingRequestRevision: null,
					receipts: [],
					childItemIds: [],
					withdrawalReason: null,
					yieldCount: 0,
					assuranceRequirement: "host_verification",
					attestations: [],
					chargedRoundIds: [...roundIds],
					createdRevision: 1,
					updatedRevision: 1,
				},
			],
			activeItemId: null,
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: "ses-bounded:9:init",
			terminalReason: null,
			completionPolicy: "host_verification_only",
		} as unknown as TWLSnapshotJson
	}

	it("keeps the DISTINCT defect total when truncated display values collide", () => {
		// Two GENUINELY DIFFERENT duplicate-round defects whose identity strings
		// share a prefix longer than the presentation bound, so the RENDERED values
		// are identical after truncation.
		const longCommon = `r-${"x".repeat(400)}`
		const projection = projectTerminalTelemetry(
			snapshotWithRounds([`${longCommon}-A`, `${longCommon}-A`, `${longCommon}-B`, `${longCommon}-B`]),
		)
		// The raw identities differ, so the accounting total is 2 ...
		expect(projection.anomaliesTotal).toBe(2)
		// ... even though what gets rendered collides.
		expect(projection.anomalies).toHaveLength(2)
		expect(projection.anomalies[0]).toBe(projection.anomalies[1])
		// Bounded presentation: the rendered values are bounded, not raw.
		for (const rendered of projection.anomalies) {
			expect(rendered.length).toBeLessThanOrEqual(240)
			expect(rendered.endsWith("...")).toBe(true)
		}
		expect(projection.anomaliesOmitted).toBe(0)
	})

	it("neutralises hostile ledger strings so the Markdown consumer cannot see injected structure", () => {
		const hostile = snapshotWithRounds(["[click](https://evil.example)", "<script>x</script>|a|b", "line\nbreak"])
		const projection = projectTerminalTelemetry(hostile)
		const distributionItemId = "[x](https://evil.example)"
		// Give the hostile item a charged round so it is actually RENDERED in the
		// distribution line (the one place values sit outside an inline-code span).
		const withHostileItem = projectTerminalTelemetry(snapshotWithRounds(["r-1"], distributionItemId))
		const markdown = renderTerminalTelemetryFooter(withHostileItem)
		expect(markdown).not.toContain("<script>")
		expect(markdown).not.toContain("[x](https://evil.example)")
		expect(markdown).toContain("&#91;")
		expect(markdown).toContain("&#93;")
		// The hostile round ids are escaped inside the anomaly list too.
		expect(renderTerminalTelemetryFooter(projection)).not.toContain("](https://evil.example)")
		// Line-injection is impossible: every rendered line is a footer line.
		for (const line of renderTerminalTelemetryFooter(projection).split("\n")) {
			expect(line.startsWith("- ") || line.startsWith("**") || line === "---").toBe(true)
		}
	})

	it("carries every required W3 element, including the distribution it says it shows", () => {
		const projection = projectTerminalTelemetry(snapshotWithRounds(["r-1", "r-2", "r-3"]))
		const markdown = renderTerminalTelemetryFooter(projection)
		expect(markdown).toContain("ledger revision 9")
		expect(markdown).toContain("completion policy `host_verification_only`")
		expect(markdown).toContain("obligations: 1 total")
		expect(markdown).toContain("3 charged rounds")
		// Root and non-root counts travel separately from the share.
		expect(markdown).toContain("3 root / 0 non-root")
		expect(markdown).toContain("100% root share")
		expect(markdown).toContain("charged no round")
		expect(markdown).toContain("recorded yields")
		// Receipt verdicts in their own namespace.
		expect(markdown).toContain("verification receipts: 0 total — 0 verified, 0 unverified, 0 unavailable, 0 unknown")
		expect(markdown).toContain("separate from obligations")
		// The distribution is ACTUALLY shown when the footer refers to it — inside the
		// literal (inline-code) context that keeps ledger-controlled identifiers from
		// becoming Markdown structure (ADDENDUM A / W2.4).
		expect(markdown).toContain("round distribution (most expensive first): `root [verified] 3`")
		expect(markdown).toContain("not provider requests")
	})
})

describe("J — repeated publication does not accumulate or drift", () => {
	it("re-renders byte-identical footers and never stacks them", async () => {
		const binding = await openNonTerminalBinding()
		await binding!.verifyItem("root")

		const first = makePublishingSink()
		await makeEventCoordinator(first).handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_ID, event: { type: "error", error: new Error("boom") } },
		} as never)
		const second = makePublishingSink()
		await makeEventCoordinator(second).handleSessionEvent({
			type: "agent_event",
			payload: { sessionId: SESSION_ID, event: { type: "error", error: new Error("boom") } },
		} as never)

		const firstFooter = first.emitted.find((m) => m.terminalTelemetryReport)!.terminalTelemetryReport!
		const secondFooter = second.emitted.find((m) => m.terminalTelemetryReport)!.terminalTelemetryReport!
		expect(countFooters(firstFooter.markdown)).toBe(1)
		expect(countFooters(secondFooter.markdown)).toBe(1)
		// Deterministic projection: same committed revision, same bytes.
		expect(secondFooter.markdown).toBe(firstFooter.markdown)
	})
})
