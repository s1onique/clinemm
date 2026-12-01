/**
 * ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01 (W4) — the FIRST executable integration
 * witness for the operator-facing terminal telemetry footer.
 *
 * WHAT IS REAL (nothing here is a re-implementation):
 *
 *   openTaskWorkLedgerBinding            <-- the production attachment seam
 *     -> SidecarTWLSnapshotStore         <-- the real durable sidecar
 *        -> TaskWorkLedgerCoordinator    <-- the real commit engine
 *           -> the compiled Elm kernel   <-- the sole transition authority
 *   resolveTerminalTelemetryReportForSession  <-- the PRODUCTION resolver the
 *                                                 coordinator uses by default
 *   SdkSessionEventCoordinator.promoteCompletionAuthorityMarker
 *                                        <-- the ACTUAL completion-authorization
 *                                            publication seam
 *
 * The ONLY replaced boundary is the presentation sink (`emitHookMessage`), which
 * is a test double *precisely so the published row can be inspected*. The
 * telemetry resolver is NOT injected: the coordinator is left to use its own
 * production default, so the witness fails if that default ever stops validating
 * the committed snapshot or stops reading the attached ledger.
 *
 * THE FOUR CLAIMS (the ACT's W4 requirement, in order):
 *
 *   1. a REAL committed ledger reaches completion authorization;
 *   2. the corresponding operator-facing closing report contains EXACTLY ONE
 *      telemetry footer;
 *   3. its revision and counts MATCH the committed snapshot;
 *   4. the model-authored report and the provider-bound messages are UNCHANGED.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ClineMessage } from "@/shared/ExtensionMessage"
import { MessageIdMinter } from "../message-id-minter"
import { MessageTranslatorState } from "../message-translator"
import { SdkSessionEventCoordinator, type SdkSessionEventCoordinatorOptions } from "../sdk-session-event-coordinator"
import {
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"
import { TWL_TERMINAL_TELEMETRY_FOOTER_HEADING } from "../task-work-ledger/terminal-telemetry-report"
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

const SESSION_ID = "SESSION-TERMINAL-TELEMETRY-INTEGRATION"
const TASK_ID = "TASK-TERMINAL-TELEMETRY-INTEGRATION"
const MODEL_AUTHORED_REPORT = "Shipped the parser.\n\n- rounding is half-up\n- tests pass"

let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-terminal-telemetry-"))
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

/** A report that satisfies an `exists:` condition inside the authorized root. */
function writeAuthorizedReport(): string {
	const reportPath = join(sessionsDir, "report.md")
	writeFileSync(reportPath, "| R1 | ok |\n| R2 | ok |\n")
	return reportPath
}

/**
 * The MINIMAL coordinator that can execute the real promotion seam.
 *
 * Every option here is inert with respect to the claim under test: the BCB
 * predicates all report "no obligation", and nothing is asserted about the
 * C9/C10 decision itself (that contract is proven elsewhere). What matters is
 * that the seam under test is the production function, reached with production
 * inputs.
 */
function makeCoordinator(sink: (message: ClineMessage) => void): SdkSessionEventCoordinator {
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
				isRunning: false,
			}),
			setRunning: vi.fn(),
		} as never,
		messages: { appendAndEmit: vi.fn(), emitHookMessage: sink } as never,
		taskHistory: { updateTaskUsage: vi.fn() } as never,
		getTask: () => ({ taskId: TASK_ID }) as never,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: ((
			phase: Parameters<TurnStateTracker["setWithWriter"]>[0],
			anchorTs: Parameters<TurnStateTracker["setWithWriter"]>[1],
			writerId: Parameters<TurnStateTracker["setWithWriter"]>[2] extends { writerId?: infer W } ? W : never,
		) => tracker.setWithWriter(phase, anchorTs, { writerId: (writerId ?? "test-writer") as never })) as never,
		getTurnPhase: () => tracker.currentPhase,
		translateSessionEvent: (() => []) as never,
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
		// The coordinator must fall back to the PRODUCTION resolver, which reads the
		// REAL attached ledger. Injecting it would make this witness prove nothing.
	}
	return new SdkSessionEventCoordinator(options)
}

/** Invoke the production promotion seam with a tracked completion row. */
function promote(coordinator: SdkSessionEventCoordinator, row: ClineMessage): void {
	const internal = coordinator as unknown as {
		pendingCompletionAuthorityRow?: ClineMessage
		promoteCompletionAuthorityMarker: (event: unknown) => void
	}
	internal.pendingCompletionAuthorityRow = row
	internal.promoteCompletionAuthorityMarker({ type: "done" })
}

function countFooters(markdown: string): number {
	return markdown.split(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING).length - 1
}

describe("terminal telemetry at the real completion-authorization seam", () => {
	it("attaches exactly one footer whose revision and counts match the committed snapshot", async () => {
		const reportPath = writeAuthorizedReport()
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "ship the terminal telemetry footer",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		expect(binding).not.toBeNull()

		// --- CLAIM 1: a REAL committed ledger reaches completion authorization ---
		const verified = await binding!.verifyItem("root")
		expect(verified.kind).toBe("committed")
		const completion = await binding!.coordinator.evaluateCompletion()
		expect(completion.kind).toBe("committed")

		const committed = binding!.coordinator.model()
		expect(committed.status.kind).toBe("terminal")
		expect(committed.status.disposition).toBe("completed")

		// The production resolver is the one under test; assert it agrees with the
		// committed snapshot BEFORE the seam is exercised.
		const direct = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(direct?.availability).toBe("available")
		expect(direct?.ledgerRevision).toBe(committed.revision)

		// --- the publication seam ---
		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		const completionRow: ClineMessage = {
			ts: 4242,
			type: "say",
			say: "completion_result",
			text: MODEL_AUTHORED_REPORT,
			partial: false,
		}
		promote(coordinator, completionRow)

		// --- CLAIM 2: exactly one footer on exactly one published row ---
		expect(emitted).toHaveLength(1)
		const published = emitted[0]
		expect(published.ts).toBe(completionRow.ts)
		expect(published.isAuthoritativelyCompletedResult).toBe(true)
		expect(published.terminalTelemetryReport).toBeDefined()
		expect(countFooters(published.terminalTelemetryReport!.markdown)).toBe(1)

		// --- CLAIM 3: the footer's revision and counts match the COMMITTED snapshot ---
		const projected = projectTerminalTelemetry(committed)
		expect(published.terminalTelemetryReport!.ledgerRevision).toBe(committed.revision)
		expect(published.terminalTelemetryReport!.sessionId).toBe(committed.sessionId)
		expect(published.terminalTelemetryReport!.successfulCompletion).toBe(true)
		expect(published.terminalTelemetryReport!.counts).toEqual({
			obligationsTotal: projected.obligations.total,
			settled: projected.obligations.settled,
			verified: projected.obligations.verified,
			attested: projected.obligations.attested,
			withdrawn: projected.obligations.withdrawn,
			outstanding: projected.obligations.outstanding,
			blocked: projected.obligations.blocked,
			chargedRounds: projected.chargedRounds.total,
			anomaliesTotal: projected.anomaliesTotal,
		})
		expect(projected.terminal.successfulCompletion).toBe(true)
		expect(published.terminalTelemetryReport!.markdown).toContain(`ledger revision ${committed.revision}`)

		// --- CLAIM 4: the model's bytes and the provider stream are untouched ---
		// The published text is BYTE-IDENTICAL to what the model wrote.
		expect(published.text).toBe(MODEL_AUTHORED_REPORT)
		// The footer was NOT inserted into the model-authored report.
		expect(published.text).not.toContain(TWL_TERMINAL_TELEMETRY_FOOTER_HEADING)
		expect(published.text).not.toContain("---")
		// No NEW row was published, so no provider-bound conversation message was
		// affected by attaching the footer.
		expect(
			(coordinator as unknown as { options: { messages: { appendAndEmit: () => void } } }).options.messages.appendAndEmit,
		).not.toHaveBeenCalled()
	})

	it("never publishes a second footer when the same row is promoted again or the history is restored", async () => {
		const reportPath = writeAuthorizedReport()
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "ship the terminal telemetry footer",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		await binding!.verifyItem("root")
		await binding!.coordinator.evaluateCompletion()
		const committed = binding!.coordinator.model()

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		const row: ClineMessage = { ts: 7, type: "say", say: "completion_result", text: MODEL_AUTHORED_REPORT }
		promote(coordinator, row)
		expect(emitted).toHaveLength(1)

		// A SECOND authorized promotion replaces the SAME row in place (`ts` is the
		// row identity). The invariant is that the footer never ACCUMULATES: each
		// publication of that row carries exactly one footer, not two.
		promote(coordinator, row)
		expect(emitted).toHaveLength(2)
		expect(emitted[1].ts).toBe(emitted[0].ts)
		for (const message of emitted) {
			expect(countFooters(message.terminalTelemetryReport!.markdown)).toBe(1)
		}
		// Byte-identical: re-publication cannot double or drift the footer.
		expect(emitted[1].terminalTelemetryReport!.markdown).toBe(emitted[0].terminalTelemetryReport!.markdown)

		// The footer is a pure function of the COMMITTED snapshot, so a restored
		// transcript re-derives the SAME bytes rather than appending a new footer.
		const restored = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(restored?.markdown).toBe(emitted[0].terminalTelemetryReport!.markdown)
		expect(countFooters(restored!.markdown)).toBe(1)

		// The committed ledger itself was not advanced by any of this.
		expect(binding!.coordinator.model().revision).toBe(committed.revision)
	})
})

describe("terminal telemetry on unsuccessful and restored outcomes", () => {
	it("attaches explicitly incomplete telemetry to a real non-terminal ledger without mutating it (W3)", async () => {
		// The condition the host will actually evaluate is NOT satisfied, so the
		// real kernel refuses the completion. Nothing is fabricated: this is a
		// genuine unsuccessful path, not hand-written terminal JSON.
		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "| R1 | ok |\n")
		const binding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "ship the terminal telemetry footer",
			completionCondition: `structure:${reportPath}:| R1 | ok || R2 | ok |`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		await binding!.verifyItem("root")
		const held = await binding!.coordinator.evaluateCompletion()
		expect(held.kind).not.toBe("committed")

		const before = binding!.coordinator.model()
		expect(before.status.kind).not.toBe("terminal")
		const revisionBefore = before.revision

		const emitted: ClineMessage[] = []
		const coordinator = makeCoordinator((message) => emitted.push(message))
		promote(coordinator, { ts: 99, type: "say", say: "completion_result", text: MODEL_AUTHORED_REPORT })
		expect(emitted).toHaveLength(1)

		// A cancelled runtime is NOT a ledger disposition, and the footer says so.
		const report = emitted[0].terminalTelemetryReport!
		expect(report.availability).toBe("available")
		expect(report.successfulCompletion).toBe(false)
		expect(report.markdown).toContain("ledger not terminal")
		expect(report.ledgerRevision).toBe(revisionBefore)
		// The counts are reported: an unfinished ledger still HAS an accounting.
		expect(report.counts?.obligationsTotal).toBe(1)

		// The decisive W3 clause: attaching telemetry did NOT advance the ledger.
		expect(binding!.coordinator.model().revision).toBe(revisionBefore)
		// ...and the model's report is still byte-identical.
		expect(emitted[0].text).toBe(MODEL_AUTHORED_REPORT)
	})

	it("re-derives the identical footer after the binding is restored (restored-report path)", async () => {
		const reportPath = writeAuthorizedReport()
		const first = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "ship the terminal telemetry footer",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		await first!.verifyItem("root")
		await first!.coordinator.evaluateCompletion()
		const committed = first!.coordinator.model()
		const live = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(live?.availability).toBe("available")

		// Restore the SAME durable sidecar into a fresh binding: this is the
		// reopen-a-finished-task path, not a fabricated fixture.
		disposeTaskWorkLedgerBinding(SESSION_ID)
		const restoredBinding = await openTaskWorkLedgerBinding({
			enabled: true,
			sessionId: SESSION_ID,
			taskId: TASK_ID,
			objective: "ship the terminal telemetry footer",
			completionCondition: `exists:${reportPath}`,
			sessionsDir,
			workspaceRoots: [sessionsDir],
		})
		expect(restoredBinding!.restored).toBe(true)
		expect(restoredBinding!.coordinator.model().revision).toBe(committed.revision)

		const restored = resolveTerminalTelemetryReportForSession(SESSION_ID)
		expect(restored?.availability).toBe("available")
		expect(restored?.ledgerRevision).toBe(committed.revision)
		// Identical bytes: a restored report does not accumulate a second footer.
		expect(restored?.markdown).toBe(live?.markdown)
		expect(countFooters(restored!.markdown)).toBe(1)
	})
})
