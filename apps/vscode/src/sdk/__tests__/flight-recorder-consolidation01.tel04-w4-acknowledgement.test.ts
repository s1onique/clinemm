/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W4).
 *
 * The ACTIONABLE CAPTURE ACKNOWLEDGEMENT witnesses.
 *
 * They drive the REAL production seam — `captureManualIncident` (the
 * capture) and `buildIncidentGapAcknowledgement` (the ONE authoritative
 * projection the UI renders) — with synthetic records injected into the
 * production collector rings.
 *
 * The acknowledgement used to say only:
 *
 *   "Capture retained with gaps (manual-incident-...)"
 *
 * It named no source and explained no absence. These witnesses pin that
 * it now names every gap, states its reason, its identity scope, its
 * record counts and whether record loss is established — and that a
 * disabled or privacy-excluded source is NOT counted as a gap.
 *
 * This is NOT a live dogfood UI qualification.
 */

import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildIncidentGapAcknowledgement, buildIncidentOmissions } from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-w4-a"
const SESSION_A = "session-tel04-w4-a"

const persistOk = async () => ({ succeeded: true, bytes: 4242 })

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	clearTurnStateWriterProvenanceDiagnostic()
	clearManualIncidents()
})

type CapturedResult = Awaited<ReturnType<typeof captureManualIncident>>

const requireDefined = <T>(value: T | undefined, what: string): T => {
	if (value === undefined) {
		throw new Error(`expected ${what} to be defined`)
	}
	return value
}

const requireIncident = (captured: CapturedResult) => requireDefined(captured.incident, "a captured incident")

describe("TEL-04 W4 — the acknowledgement names its gaps", () => {
	it("a capture WITH gaps states the count and names every source", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const incident = requireIncident(captured)
		const ack = buildIncidentGapAcknowledgement(incident, { bytes: 4242 })

		const omissions = buildIncidentOmissions(incident)
		expect(omissions.length).toBeGreaterThan(1)

		// The headline carries the AUTHORITATIVE count and the incident id.
		expect(ack.gapCount).toBe(omissions.length)
		expect(ack.headline).toContain(`Capture retained with ${omissions.length} gaps`)
		expect(ack.headline).toContain(incident.incidentId)
		expect(ack.headline).toContain("4242 bytes")

		// EVERY omission is named, with its reason and its scope.
		for (const omission of omissions) {
			const line = ack.gapLines.find((l) => l.startsWith(`${omission.sourceId}:`))
			expect(line).toBeDefined()
			expect(line).toContain(`identity scope ${omission.identityScope}`)
			expect(line).toContain(`${omission.selectedRecordCount} of ${omission.recordCount} retained records`)
			// A reason is ALWAYS stated. A specific reason is preferred
			// and "unknown" is used only when nothing more specific is
			// observable — neither is invented.
			expect(line).toMatch(/reason: [^;]+/)
			expect(line).toContain("no record loss established")
		}
	})

	it("the host MESSAGE is the same authoritative text the UI renders", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const ack = buildIncidentGapAcknowledgement(requireIncident(captured), { bytes: 4242 })
		// The message the webview receives is the projection's own text.
		expect(captured.message).toBe(ack.text)
		expect(captured.stage).toBe("partial_capture")
	})

	it("a DISABLED collector is presented SEPARATELY from the gaps", async () => {
		disableTurnStateWriterProvenanceDiagnostic()
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const ack = buildIncidentGapAcknowledgement(requireIncident(captured), { bytes: 1 })

		const disabledLine = ack.notGapLines.find((l) => l.startsWith("turn_state_writer_provenance:"))
		expect(disabledLine).toBeDefined()
		expect(disabledLine).toContain("not a capture gap")
		expect(disabledLine).toContain("disabled")
		// It is NOT counted as a gap.
		expect(ack.gapLines.some((l) => l.startsWith("turn_state_writer_provenance:"))).toBe(false)
	})

	it("a source that PRODUCED records is not a gap, and its scope is truthful", async () => {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: 2,
		})
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const ack = buildIncidentGapAcknowledgement(requireIncident(captured), { bytes: 1 })
		// It produced records, so it is neither an omission nor a gap.
		expect(ack.gapLines.some((l) => l.startsWith("completion_incident_flight_recorder:"))).toBe(false)
		expect(ack.notGapLines.some((l) => l.startsWith("completion_incident_flight_recorder:"))).toBe(true)
	})

	it("an ESTABLISHED record loss is stated as loss, never as an omission", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const incident = requireIncident(captured)
		const evicted = {
			...incident,
			sealedEvidence: incident.sealedEvidence
				? {
						...incident.sealedEvidence,
						sources: {
							...incident.sealedEvidence.sources,
							inventory: incident.sealedEvidence.sources.inventory
								? {
										...incident.sealedEvidence.sources.inventory,
										entries: incident.sealedEvidence.sources.inventory.entries.map((entry, index) =>
											index === 0 ? { ...entry, loss: true } : entry,
										),
									}
								: undefined,
						},
					}
				: undefined,
		}
		const ack = buildIncidentGapAcknowledgement(evicted, { bytes: 1 })
		// The loss is stated on the RECORD-LOSS axis...
		expect(ack.lossLines.some((l) => l.includes("record loss established"))).toBe(true)
		expect(ack.headline).toContain("record loss")
		// ...and is never presented as an OMISSION.
		expect(ack.gapLines.some((l) => l.includes("record loss established") && !l.includes("no record loss established"))).toBe(
			false,
		)
	})

	it("a capture with NO retainable inventory reports UNAVAILABLE coverage, not zero established gaps", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const withoutInventory = { ...requireIncident(captured), sealedEvidence: undefined }
		const ack = buildIncidentGapAcknowledgement(withoutInventory, { bytes: 7 })
		// No source can be NAMED, so no gap COUNT can be asserted...
		expect(ack.gapCount).toBe(0)
		// ...and completeness is explicitly NOT established: missing
		// inventory means the coverage details are unavailable.
		expect(ack.inventoryAvailable).toBe(false)
		expect(ack.complete).toBe(false)
		expect(ack.headline).toContain("Evidence coverage unavailable")
		expect(ack.headline).not.toBe(`Capture retained (${withoutInventory.incidentId}). Persisted (7 bytes).`)
		expect(ack.coverageLines.join(" ")).toContain("coverage details are unavailable")
	})
})
