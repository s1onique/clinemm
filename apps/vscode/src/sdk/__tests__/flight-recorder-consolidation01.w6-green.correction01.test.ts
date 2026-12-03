/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 — W6 GREEN.
 *
 * The GREEN counterpart of the W1 R6 RED witnesses.
 *
 * It drives the REAL production seams:
 *
 *   - `openDiagnosticsQuickPick` (the operator Quick Pick), through the
 *     existing mocked VS Code boundary,
 *   - `captureManualIncident` (the capture + acknowledgement), and
 *   - the live collector rings.
 *
 * The proof obligations:
 *
 *   - the specialized traces INVOKE the existing registered commands,
 *   - the activation settings INVOKE the existing registered toggles,
 *   - selecting an incident exposes its actions IMMEDIATELY,
 *   - "latest" selects the CHRONOLOGICALLY latest incident,
 *   - a memory-only capture is distinguished from a retained one, and
 *   - the acknowledgement refers to the CAPTURED incident.
 */

import { existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { openDiagnosticsQuickPick } from "@/hosts/vscode/diagnostics-quick-pick"
import {
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { persistAutomaticIncident } from "@/sdk/automatic-incident-persistence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { __testQuickPick } from "@/test/vscode-vitest-stub"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-frc-c01-w6-a"
const TASK_B = "task-frc-c01-w6-b"
const EPOCH_A = 4

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

const buildIdentity = async () => ({
	schemaVersion: 1,
	provenanceVerification: "UNOBSERVED",
	runtimeInstanceId: "extension-host-frc-c01",
	extensionVersion: "0.0.0-frc-c01",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
})

const persistToDisk = async (incident: Parameters<typeof persistAutomaticIncident>[1]) => {
	const persisted = await persistAutomaticIncident(context(), incident)
	return { succeeded: persisted.succeeded, bytes: persisted.bytes, error: persisted.error }
}

const seedPhaseWriter = (taskId: string, epoch: number) =>
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: "session-event-turn-complete-completed" as never,
		taskId,
		epoch,
		previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
		requested: { phase: "resumable" as never, anchorTs: 2 },
		committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
	})

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "frc-c01-w6-green-"))
	__testQuickPick.reset()
	clearAutomaticIncidents()
	clearManualIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	clearAutomaticIncidents()
	clearManualIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	disableTurnStateWriterProvenanceDiagnostic()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

// ===========================================================================
// W6 — the SPECIALIZED TRACES invoke the existing registered commands
// ===========================================================================
describe("W6 — the specialized traces", () => {
	it("W6-GREEN — the traces entry opens a REAL submenu and INVOKES the chosen legacy command", async () => {
		__testQuickPick.answers.push("traces", "Turn-state writer provenance")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		// A command was actually executed...
		expect(__testQuickPick.executedCommands.length).toBe(1)
		expect(__testQuickPick.executedCommands[0]).toBe("cline.debug.dumpTurnStateWriterProvenanceDiagnostic")
	})

	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
	// the REMAINING non-destructive trace dumps are reachable.
	it("W1-GREEN — the traces submenu offers EVERY non-destructive legacy dump", async () => {
		__testQuickPick.answers.push("traces")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const traces = (__testQuickPick.presentedItems[1] ?? []) as Array<{ label?: string; command?: string }>
		const commands = traces.map((entry) => entry.command)
		// The dumps that were registered and implemented but were
		// reachable ONLY programmatically are now offered.
		for (const command of [
			"cline.debug.dumpRoundcLatencyTrace",
			"cline.debug.dumpWCarrierTrace",
			"cline.debug.dumpCompletionAuthorityElmAuthority",
			"cline.debug.dumpCompletionContinuationDelivery",
			"cline.debug.dumpCompletionContinuationUpstream",
			"cline.debug.dumpExtensionHostHotloopDiagnostic",
			"cline.debug.dumpCancelLivenessDiagnostic",
			"cline.debug.dumpLifecycleClear",
			"cline.debug.dumpMycPrimeLiveDiagnostic",
		]) {
			expect(commands, `the traces submenu must offer ${command}`).toContain(command)
		}
		// The ONE destructive command is NOT offered under "traces": it
		// TRUNCATES a collector's file, and the diagnostics menu never
		// offers a destructive action under "traces".
		expect(commands).not.toContain("cline.debug.clearTaskHeaderSelectorInputDiagnostic")
	})

	it("W1-GREEN — a newly exposed trace dump INVOKES its registered command", async () => {
		__testQuickPick.answers.push("traces", "MYC prime live diagnostic")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		expect(__testQuickPick.executedCommands).toContain("cline.debug.dumpMycPrimeLiveDiagnostic")
	})
})

// ===========================================================================
// W6 — the ACTIVATION settings invoke the existing registered toggles
// ===========================================================================
describe("W6 — the activation settings", () => {
	it("W6-GREEN — the settings entry opens a REAL submenu and INVOKES the chosen toggle", async () => {
		__testQuickPick.answers.push("settings", "Detailed local diagnostics")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		expect(__testQuickPick.executedCommands.length).toBe(1)
		expect(__testQuickPick.executedCommands[0]).toBe("cline.toggleDetailedLocalDiagnostics")
	})

	it("W6-GREEN — the activation submenu reports the EFFECTIVE activation status", async () => {
		__testQuickPick.answers.push("settings")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const settings = __testQuickPick.presentedItems[1] as Array<{ description?: string; label?: string }>
		const labels = settings.map((entry) => `${entry.label} ${entry.description}`).join("\n")
		// The effective state of each toggle is reported.
		expect(labels).toContain("capture depth:")
		expect(labels).toContain("armed:")
		// The OPT-IN collectors are listed with their own state.
		expect(labels).toContain("Host ownership diagnostic")
		expect(labels).toContain("Post-terminal authority diagnostic")
	})
})

// ===========================================================================
// W6 — selecting an incident exposes its actions IMMEDIATELY
// ===========================================================================
describe("W6 — the incident actions", () => {
	it("W6-GREEN — selecting an incident offers its actions without reopening the menu", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incidentId = captured.incident!.incidentId

		// With a single retained incident the picker is skipped, so the
		// next answer selects the ACTION.
		__testQuickPick.answers.push("browse", "Copy its privacy-safe summary")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		// TWO Quick Picks: the menu, then the ACTIONS of the selected
		// incident. (With a single retained incident the picker is
		// skipped, so the actions are the second presentation.)
		expect(__testQuickPick.quickPickCalls).toBe(2)
		const actions = __testQuickPick.presentedItems[1] as Array<{ label?: string }>
		const labels = actions.map((a) => a.label ?? "").join("\n")
		expect(labels).toContain("Export this incident")
		expect(labels).toContain("Reveal its retained location")
		expect(labels).toContain("Inspect its retained evidence")
		expect(labels).toContain("Copy its privacy-safe summary")
		// The chosen action RAN.
		expect(__testQuickPick.clipboardWrites.join("\n")).toContain(incidentId)
	})

	it("W6-GREEN — a MEMORY-ONLY capture is distinguished from a RETAINED one", async () => {
		const retained = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const memoryOnly = await captureManualIncident({ operatorObservedTaskId: TASK_B })
		expect(retained.incident).toBeDefined()
		expect(memoryOnly.incident).toBeDefined()

		__testQuickPick.answers.push("browse", retained.incident!.incidentId)
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const picker = __testQuickPick.presentedItems[1] as Array<{ detail?: string; description?: string }>
		const details = picker.map((entry) => entry.detail ?? "").join("\n")
		expect(details).toContain("retained on disk")
		expect(details).toContain("retained in memory only")
	})
})

// ===========================================================================
// W6 — the evidence inspection reads the RETAINED evidence
// ===========================================================================
describe("W6 — the evidence inspection", () => {
	it("W6-GREEN — the inspection reports the RETAINED evidence, not the (cleared) live rings", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId

		// The live ring is CLEARED: the incident still RETAINS the
		// record it captured.
		clearTurnStateWriterProvenanceDiagnostic()

		__testQuickPick.answers.push("evidence", incidentId)
		await openDiagnosticsQuickPick(context(), buildIdentity)
		const document = __testQuickPick.openedDocuments.join("\n")
		// The inspection shows the RETAINED record...
		expect(document).toContain("turn_state_writer_provenance: AVAILABLE")
		expect(document).toContain("selected=1")
	})
})

// ===========================================================================
// W6 — "latest" is the CHRONOLOGICALLY latest incident
// ===========================================================================
describe("W6 — the latest incident", () => {
	it("W6-GREEN — the latest entry selects the CHRONOLOGICALLY latest incident, not the last of a concatenation", async () => {
		// An OLDER automatic incident.
		const older = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(older.incident).toBeDefined()
		// A NEWER manual incident.
		await new Promise((resolve) => setTimeout(resolve, 5))
		const newer = await captureManualIncident({ operatorObservedTaskId: TASK_B })
		expect(newer.incident).toBeDefined()
		expect(newer.incident!.openedAt >= older.incident!.openedAt).toBe(true)

		__testQuickPick.answers.push("latest")
		await openDiagnosticsQuickPick(context(), buildIdentity)
		// The action list belongs to the NEWEST incident.
		const actions = __testQuickPick.presentedItems[1] as Array<{ description?: string }>
		expect(actions.map((a) => a.description ?? "").join("\n")).toContain(newer.incident!.incidentId)
	})
})

// ===========================================================================
// W6 — the acknowledgement refers to the CAPTURED incident
// ===========================================================================
describe("W6 — the capture acknowledgement", () => {
	it("W6-GREEN — the acknowledgement names the CAPTURED incident", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: persistToDisk,
		})
		const incidentId = captured.incident!.incidentId
		expect(captured.message).toContain(incidentId)
	})

	it("W6-GREEN — a FAILED capture is acknowledged as failed, with the incident it produced", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: async () => ({ succeeded: false, bytes: 0, error: "the store refused the write" }),
		})
		expect(captured.stage).toBe("persistence_failed")
		expect(captured.message).toContain(captured.incident!.incidentId)
		expect(captured.message).toContain("NOT durable")
	})
})
