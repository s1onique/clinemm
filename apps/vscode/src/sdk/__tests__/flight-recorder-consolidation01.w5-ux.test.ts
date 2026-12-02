/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W5.
 *
 * The executable record of the OPERATOR UX contract.
 *
 * It proves:
 *
 *   - exactly TWO primary diagnostic commands are visible in the
 *     Command Palette (Q19),
 *   - every LEGACY diagnostic command id is still contributed and still
 *     registered, i.e. programmatically callable, and is only HIDDEN
 *     from the palette (Q18),
 *   - the task-header bug button CAPTURES without opening any
 *     destination dialog and acknowledges truthfully (Q01 / W5.1),
 *   - the compact recording status distinguishes recording active,
 *     partial diagnostic availability and the capture outcome (W5.2),
 *   - the Open Diagnostics Quick Pick exposes every entry the ACT
 *     enumerates and keeps the destructive deletion separate and
 *     explicitly confirmed (W5.3), and
 *   - the diagnostic surface has NO execution-semantic delta and no
 *     diagnostic side effect inside a React functional updater (Q20 /
 *     Q21).
 */

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { ExtensionRegistryInfo } from "@/registry"
import {
	getDiagnosticStatus,
	recordManualCaptureOutcome,
	registerDiagnosticArmingProbes,
	resetDiagnosticArmingProbes,
	resetManualCaptureOutcome,
} from "@/sdk/diagnostic-status"
import { clearManualIncidents, getManualIncidentForTask } from "@/sdk/manual-incident-capture"

const packageJson = JSON.parse(readFileSync(join(process.cwd(), "package.json"), "utf8")) as {
	contributes: {
		commands: Array<{ command: string; title: string; category?: string }>
		menus: { commandPalette: Array<{ command: string; when?: string }> }
	}
}

const COMMANDS = packageJson.contributes.commands
const PALETTE = packageJson.contributes.menus.commandPalette

/**
 * The two PRIMARY diagnostic commands.
 */
const PRIMARY_COMMANDS = ["cline.captureTaskIncident", "cline.openDiagnostics"]

/**
 * Every LEGACY diagnostic command id: the developer dump/toggle
 * commands plus the three legacy operator commands.
 */
const LEGACY_DIAGNOSTIC_COMMANDS = COMMANDS.filter(
	(c) =>
		c.command.startsWith("cline.debug.") ||
		c.command === "cline.reportTaskProblem" ||
		c.command === "cline.toggleDetailedLocalDiagnostics" ||
		c.command === "cline.deleteRetainedIncidents",
).map((c) => c.command)

describe("TEL-02 W5 — the two primary Command Palette entries", () => {
	it("Q19 — exactly TWO primary diagnostic commands are visible in the palette", () => {
		for (const command of PRIMARY_COMMANDS) {
			const contributed = COMMANDS.find((c) => c.command === command)
			expect(contributed, `${command} must be contributed`).toBeDefined()
			expect(contributed?.category).toBe("ClineMM")
		}
		expect(COMMANDS.find((c) => c.command === "cline.captureTaskIncident")?.title).toBe("ClineMM: Capture Task Incident")
		expect(COMMANDS.find((c) => c.command === "cline.openDiagnostics")?.title).toBe("ClineMM: Open Diagnostics")

		// The primary commands are NOT hidden from the palette.
		for (const command of PRIMARY_COMMANDS) {
			const entry = PALETTE.find((e) => e.command === command)
			expect(entry, `${command} must have a palette entry`).toBeDefined()
			expect(entry?.when).not.toBe("false")
		}

		// Every LEGACY diagnostic command is hidden from the palette.
		for (const command of LEGACY_DIAGNOSTIC_COMMANDS) {
			const entry = PALETTE.find((e) => e.command === command)
			expect(entry, `${command} must have a palette entry`).toBeDefined()
			expect(entry?.when, `${command} must be hidden from the palette`).toBe("false")
		}

		// The hidden set is EXACTLY the legacy diagnostic set: no
		// unrelated command is hidden.
		const hidden = PALETTE.filter((e) => e.when === "false").map((e) => e.command)
		expect(hidden.sort()).toEqual([...LEGACY_DIAGNOSTIC_COMMANDS].sort())
		// The legacy set is the documented baseline of 28.
		expect(LEGACY_DIAGNOSTIC_COMMANDS.length).toBe(28)
	})
})

describe("TEL-02 W5 — legacy diagnostic command compatibility", () => {
	it("Q18 — every legacy diagnostic command id remains contributed AND registered", () => {
		const registered = Object.values(ExtensionRegistryInfo.commands) as string[]
		for (const command of LEGACY_DIAGNOSTIC_COMMANDS) {
			expect(
				COMMANDS.some((c) => c.command === command),
				`${command} must still be contributed`,
			).toBe(true)
			expect(registered, `${command} must still be registered`).toContain(command)
		}
		const registeredWithPrefix = registered.map((c) => c.replace(/^clinemm\./, "cline."))
		for (const command of PRIMARY_COMMANDS) {
			expect(registeredWithPrefix).toContain(command)
		}
	})
})

describe("TEL-02 W5 — the compact recording status", () => {
	it("W5.2 — the status distinguishes recording active from partial availability", () => {
		resetManualCaptureOutcome()
		resetDiagnosticArmingProbes()
		// The optional collectors are REGISTERED by the extension host.
		// Registering two of them here proves the registry is what the
		// status reads, and that an unarmed collector is reported as a
		// PARTIAL availability.
		registerDiagnosticArmingProbes([
			{ sourceId: "armed_collector", isArmed: () => true },
			{ sourceId: "disarmed_collector", isArmed: () => false },
		])
		const status = getDiagnosticStatus()
		expect(typeof status.recordingActive).toBe("boolean")
		expect(typeof status.partialAvailability).toBe("boolean")
		// The base capture is always applicable, so the applicable set is
		// the base capture plus the registered probes.
		expect(status.applicableSourceCount).toBe(3)
		// Only the ARMED probe counts: the base capture is disarmed in a
		// default test environment.
		expect(status.armedSourceCount).toBe(1)
		// Some applicable source is not armed: that is the truthful
		// PARTIAL-availability state.
		expect(status.partialAvailability).toBe(true)
		resetDiagnosticArmingProbes()
		// The status carries NO content: it is a data projection only.
		expect(Object.keys(status).sort()).toEqual(
			["applicableSourceCount", "armedSourceCount", "partialAvailability", "recordingActive"].sort(),
		)
	})

	it("W5.2 — the last capture outcome is reported truthfully and never omitted while known", () => {
		resetManualCaptureOutcome()
		expect(getDiagnosticStatus().lastCapture).toBeUndefined()
		recordManualCaptureOutcome({
			outcome: "persistence_failed",
			incidentId: "incident-x",
			message: "the disk was full",
		})
		const status = getDiagnosticStatus()
		expect(status.lastCapture?.outcome).toBe("persistence_failed")
		expect(status.lastCapture?.incidentId).toBe("incident-x")
		expect(status.lastCapture?.message).toBe("the disk was full")
		resetManualCaptureOutcome()
	})
})

describe("TEL-02 W5 — the Open Diagnostics Quick Pick", () => {
	it("W5.3 — every entry the ACT enumerates is present, and the DELETION is separate and confirmed", () => {
		const source = readFileSync(join(process.cwd(), "src/hosts/vscode/diagnostics-quick-pick.ts"), "utf8")

		// Every entry the ACT enumerates is present.
		for (const label of [
			"Latest retained incident",
			"Browse retained incidents",
			"Export selected incident",
			"Reveal incident location",
			"Copy privacy-safe incident summary",
			"Inspect evidence availability",
			"Specialized traces",
			"Activation settings",
			"Delete retained incidents",
		]) {
			expect(source, `the Quick Pick must expose "${label}"`).toContain(label)
		}

		// The DELETION is a SEPARATE, explicitly confirmed action: it
		// asks for a modal confirmation and only acts on the "Delete"
		// answer.
		const deleteCase = source.slice(source.indexOf('case "delete"'))
		expect(deleteCase).toContain("showWarningMessage")
		expect(deleteCase).toContain("modal: true")
		expect(deleteCase).toContain('"Delete"')
		expect(deleteCase).toContain('confirmed !== "Delete"')
		// The delete action is the LAST case, so the default workflow
		// (browse / export / inspect) never clears evidence.
		expect(source.indexOf('case "delete"')).toBeGreaterThan(source.indexOf('case "evidence"'))
	})
})

describe("TEL-02 W5 — the bug button captures without a destination dialog", () => {
	it("W5.1 — the button performs NO export and opens NO save dialog", () => {
		const source = readFileSync(
			join(process.cwd(), "webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx"),
			"utf8",
		)
		// The button calls the CAPTURE rpc and nothing else: no export
		// and no save dialog.
		expect(source).toContain("reportTaskProblem")
		expect(source).not.toContain("showSaveDialog")
		expect(source).not.toContain("runAutomaticIncidentExport")
		// The observed subject is sent, and the acknowledgement is
		// rendered from the host's truthful status.
		expect(source).toContain("observedTaskId")
		expect(source).toContain("Capture retained")
		expect(source).toContain("Capture failed")
		expect(source).toContain("Capture in progress")
	})
})

describe("TEL-02 W5 — no execution-semantic delta and no updater side effects", () => {
	it("Q20 — reading the diagnostic status has NO side effect on the incident store", () => {
		clearManualIncidents()
		expect(getManualIncidentForTask("task-tel02-w5")).toBeUndefined()
		const before = JSON.stringify(getDiagnosticStatus())
		for (let i = 0; i < 5; i++) {
			getDiagnosticStatus()
		}
		expect(JSON.stringify(getDiagnosticStatus())).toBe(before)
		expect(getManualIncidentForTask("task-tel02-w5")).toBeUndefined()
	})

	it("Q21 — the diagnostic surface performs NO capture inside a React functional updater", () => {
		// The webview button's ONLY state update is a plain value set.
		// A functional updater would have to CALL the capture seam to be
		// a violation; the source must not do that.
		const source = readFileSync(
			join(process.cwd(), "webview-ui/src/components/chat/task-header/buttons/ReportTaskProblemButton.tsx"),
			"utf8",
		)
		expect(source).not.toMatch(/set[A-Za-z]*\(\s*\(\s*(prev|old)\s*\)\s*=>/)
		expect(source).not.toMatch(/set[A-Za-z]*\(\s*\(\s*(prev|old)\s*\)\s*=>\s*\{[^}]*reportTaskProblem/)
	})
})
