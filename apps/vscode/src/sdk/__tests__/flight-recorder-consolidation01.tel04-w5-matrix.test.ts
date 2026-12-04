/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01 (W5).
 *
 * The INTEGRATED CONSERVATION AND ADVERSARIAL matrix.
 *
 * This file covers the matrix rows and adversaries that are NOT already
 * witnessed by the TEL-04 W1/W2/W3/W4 suites or by the predecessor
 * TEL-02 / TEL-03 conservation suites. Rows witnessed elsewhere are
 * listed in the map below and are NOT duplicated here, per the ACT:
 *
 *   C01/C07  W1  "A is currently active" + "historical binding never
 *                becomes the incident's own execution"
 *   C02/C03  W1  clear/restore + ambiguous + unavailable witnesses
 *   C04/C06  W1  "A is selected while B executes" + foreign-candidate
 *                isolation + "barrier id is NEVER bound from
 *                historical evidence"
 *   C05      W1  "A has MULTIPLE historical epochs"
 *   C08/C10  W2  scope-distinction witnesses
 *   C09      W2  manifest/summary typed-observation witnesses
 *   C11      W2  disabled + privacy-excluded witnesses
 *   C13      W2  established-record-loss witnesses
 *   C14/C15  W3  selector witnesses
 *   C20      W2/W4 privacy-excluded collector is not a gap
 *   C21      TEL-03 tel03-w2-qualification terminal allocation
 *   C24      W4  host + DOM acknowledgement witnesses
 *   C25      W2  disabled-collector arming witness
 *
 * COVERED HERE: C12 (acquisition failure stays visible), C16/C17/C18
 * (persisted identity, explicit-ID export, task-scoped export
 * authority), C19 (corrupted identity), C22 (manifest integrity),
 * C23 (capture does not mutate execution authority), plus the
 * capture-consistency ADVERSARIES.
 */

import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	restoreAutomaticIncidents,
} from "@/sdk/automatic-incident-persistence"
import { captureEvidenceInventory, collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { sealFromInventory } from "@/sdk/incident-evidence-seal"
import { buildIncidentCaptureCoverage, buildIncidentGapAcknowledgement } from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-w5-a"
const TASK_B = "task-tel04-w5-b"
const SESSION_A = "session-tel04-w5-a"

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel04-w5",
	extensionVersion: "0.0.0-tel04-w5",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

const persistOk = async () => ({ succeeded: true, bytes: 64 })

let tmp: string | undefined
const context = () => ({ globalStorageUri: { fsPath: requireDefined(tmp, "the temp directory") } })
const persistToDisk = async (incident: Parameters<typeof persistAutomaticIncident>[1]) =>
	persistAutomaticIncident(context(), incident)

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel04-c1-w4-matrix-"))
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	clearManualIncidents()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
	tmp = undefined
})

const exportOf = (incident: NonNullable<Awaited<ReturnType<typeof captureManualIncident>>["incident"]>) =>
	buildAutomaticIncidentExportBundle({ incident, buildIdentity: BUILD_IDENTITY })

const manifestOf = (bundle: ReturnType<typeof buildAutomaticIncidentExportBundle>) =>
	JSON.parse(bundle.files.find((f) => f.path === "manifest.json")!.contents) as Record<string, unknown>

type CapturedResult = Awaited<ReturnType<typeof captureManualIncident>>

const requireDefined = <T>(value: T | undefined, what: string): T => {
	if (value === undefined) {
		throw new Error(`expected ${what} to be defined`)
	}
	return value
}

const requireIncident = (captured: CapturedResult) => requireDefined(captured.incident, "a captured incident")

describe("TEL-04 W5 — conservation rows C12, C16, C17, C18", () => {
	it("C12 a PERSISTENCE failure stays visible and is never reported as durable", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: async () => ({ succeeded: false, bytes: 0, error: "disk refused" }),
		})
		expect(captured.stage).toBe("persistence_failed")
		expect(captured.message).toContain("FAILED")
		expect(captured.message).toContain("NOT durable")
	})

	it("C12b an ACQUISITION outcome is classified AT the acquisition boundary, not via persistence", async () => {
		// The acquisition boundary is driven DIRECTLY: no persister is
		// involved, so a failure here cannot be confused with durability.
		const acquired = captureEvidenceInventory({ taskId: TASK_A, sessionId: SESSION_A })
		expect(acquired.entries.length).toBeGreaterThan(0)
		const broken = {
			...acquired,
			entries: acquired.entries.map((entry) =>
				entry.sourceId === "turn_state_writer_provenance"
					? { ...entry, armed: true, availability: "CAPTURE_FAILED" as const }
					: entry,
			),
		}
		const sealed = sealFromInventory(broken, "authoritative", "2026-01-01T00:00:00.000Z")
		// The acquisition result is what was acquired - it is never
		// silently reconstructed.
		expect(sealed.sources.inventory?.entries.length).toBe(acquired.entries.length)
		expect(sealed.acquisitionBoundary).toContain("NOT a cross-realm atomic snapshot")
		// A source the acquisition could NOT read is an ACQUISITION
		// FAILURE, never an omission.
		const base = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = { ...requireIncident(base), sealedEvidence: sealed }
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.acquisitionFailures.map((g) => g.sourceId)).toContain("turn_state_writer_provenance")
		expect(coverage.omissions.map((g) => g.sourceId)).not.toContain("turn_state_writer_provenance")
	})

	it("C16 the persisted incident identity survives a REAL reopen", async () => {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: 2,
		})
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		// The in-memory store is CLEARED, so only the durable artifact can
		// supply the identity after the restart.
		clearManualIncidents()
		const restored = await restoreAutomaticIncidents(context())
		const reopened = restored.incidents.find((i) => i.incidentId === requireIncident(captured).incidentId)
		expect(reopened).toBeDefined()
		expect(requireDefined(reopened, "the reopened incident").identity.taskId).toBe(TASK_A)
		expect(requireDefined(reopened, "the reopened incident").incidentId).toBe(requireIncident(captured).incidentId)
		// Reopening does not invent an execution.
		expect(requireDefined(reopened, "the reopened incident").identity.epoch).toBe("UNOBSERVED")
	})

	it("C17 an explicit-ID export exercises the ACTUAL selection boundary", async () => {
		const first = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		const second = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		expect(requireIncident(first).incidentId).not.toBe(requireIncident(second).incidentId)
		// The SELECTION boundary is driven with an explicit id, so the
		// subject chosen by the exporter is the incident that was ASKED
		// for - not the active task's default.
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: requireIncident(first).incidentId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(requireIncident(first).incidentId)
		expect(prepared.incident?.incidentId).not.toBe(requireIncident(second).incidentId)
	})

	it("C18 a task-scoped export cannot carry ANOTHER task's identity", async () => {
		const incidentA = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const manifest = manifestOf(exportOf(requireIncident(incidentA)))
		const serialized = JSON.stringify(manifest)
		expect(serialized).toContain(TASK_A)
		expect(serialized).not.toContain(TASK_B)
	})
})

describe("TEL-04 W5 — conservation rows C19, C22, C23", () => {
	it("C19 a CORRUPTED incident identity cannot bypass the DURABLE INDEX validation", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistToDisk })
		const id = requireIncident(captured).incidentId
		const artifactPath = join(automaticIncidentDirectory(context(), id), "incident.json")
		// The artifact is altered AFTER it was indexed: its identity now
		// contradicts the durable index entry.
		const artifact = JSON.parse(readFileSync(artifactPath, "utf8")) as {
			identity: Record<string, unknown>
		}
		writeFileSync(artifactPath, JSON.stringify({ ...artifact, identity: { ...artifact.identity, taskId: TASK_B } }, null, 2))
		clearManualIncidents()

		const restored = await restoreAutomaticIncidents(context())
		expect(restored.incidents.map((i) => i.incidentId)).not.toContain(id)
		expect(restored.corruptIncidentIds).toContain(id)
	})

	it("C22 every manifest-listed member carries a verifiable size and hash", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const bundle = exportOf(requireIncident(captured))
		const manifest = manifestOf(bundle) as {
			files: readonly { file: string; bytes: number; sha256: string }[]
		}
		expect(manifest.files.length).toBeGreaterThan(0)
		for (const entry of manifest.files) {
			const file = requireDefined(
				bundle.files.find((f) => f.path === entry.file),
				`the exported member ${entry.file}`,
			)
			expect(entry.bytes).toBe(Buffer.byteLength(file.contents, "utf8"))
			expect(entry.sha256).toBe(createHash("sha256").update(file.contents, "utf8").digest("hex"))
		}
		// The manifest itself is SELF-EXCLUDED, so it never lists itself.
		expect(manifest.files.some((f) => f.file === "manifest.json")).toBe(false)
	})

	it("C23 a capture does not mutate execution authority or the live rings", async () => {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: 2,
		})
		const before = collectEvidenceInventory({ taskId: TASK_A })
			.entries.map((e) => `${e.sourceId}:${e.recordCount}/${e.selectedRecordCount}`)
			.sort()
		await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const after = collectEvidenceInventory({ taskId: TASK_A })
			.entries.map((e) => `${e.sourceId}:${e.recordCount}/${e.selectedRecordCount}`)
			.sort()
		expect(after).toEqual(before)
	})
})

describe("TEL-04 W5 — capture consistency ADVERSARIES", () => {
	it("the selected task CHANGES while capture is in progress — no foreign identity is bound", async () => {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: "session-tel04-w5-b",
			taskId: TASK_B,
			epoch: 9,
		})
		// The operator observed A; by the time the host processes the
		// request the live authority owns B.
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			hostResolvedTaskId: TASK_B,
			liveIdentity: { taskId: TASK_B, sessionId: "session-tel04-w5-b", epoch: 9 },
			persist: persistOk,
		})
		expect(captured.subject.subjectMismatch).toBe(true)
		expect(requireIncident(captured).identity.taskId).toBe(TASK_A)
		expect(requireIncident(captured).identity.epoch).toBe("UNOBSERVED")
		expect(JSON.stringify(manifestOf(exportOf(requireIncident(captured))))).not.toContain("session-tel04-w5-b")
	})

	it("the live execution CLEARS between captures — the TRANSITION itself is exercised", async () => {
		// FIRST capture: the live authority owns the subject.
		const live = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: 2 },
			persist: persistOk,
		})
		expect(live.subject.identityResolution.kind).toBe("live")
		expect(requireIncident(live).identity.sessionId).toBe(SESSION_A)

		// The retained causal record that survives the clear.
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "committed",
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: 2,
		})
		// SECOND capture, AFTER the transition: the live execution is
		// gone, so the same resolver now yields the historical binding.
		const cleared = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: undefined,
			persist: persistOk,
		})
		expect(cleared.subject.identityResolution.kind).toBe("historical")
		expect(cleared.subject.identityResolution.scope).toBe("HISTORICAL_EXECUTION")
		expect(requireIncident(cleared).identity.epoch).toBe("UNOBSERVED")
		expect(requireIncident(cleared).identity.sessionId).toBe("UNOBSERVED")
	})

	it("a DIFFERENT task starts before export — the retained incident still exports its own subject", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		// A different task now dominates the live rings.
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: "session-tel04-w5-b",
			taskId: TASK_B,
			epoch: 11,
		})
		const manifest = manifestOf(exportOf(requireIncident(captured)))
		expect(manifest.incidentId).toBe(requireIncident(captured).incidentId)
		expect(JSON.stringify(manifest)).toContain(TASK_A)
		expect(JSON.stringify(manifest)).not.toContain(TASK_B)
	})

	it("a source that reports ZERO events AND a source with KNOWN LOSS are BOTH injected", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const incident = requireIncident(captured)
		const sealed = requireDefined(incident.sealedEvidence, "the sealed evidence")
		const inventory = requireDefined(sealed.sources.inventory, "the canonical inventory")
		// BOTH conditions are injected: one armed subject-scoped source
		// with ZERO events (an omission) and one with ACTUAL record loss.
		const entries = [
			{
				sourceId: "injected_zero_events",
				membership: "canonical" as const,
				armed: true,
				availability: "ENABLED_NO_EVENTS" as const,
				identityScope: "TASK_SCOPED" as const,
				acquiredAt: "2026-01-01T00:00:00.000Z",
				recordCount: 0,
				selectedRecordCount: 0,
				excludedRecordCount: 0,
				loss: false,
			},
			{
				sourceId: "injected_known_loss",
				membership: "canonical" as const,
				armed: true,
				availability: "AVAILABLE" as const,
				identityScope: "TASK_SCOPED" as const,
				acquiredAt: "2026-01-01T00:00:00.000Z",
				recordCount: 2,
				selectedRecordCount: 1,
				excludedRecordCount: 1,
				loss: true,
			},
		]
		const both = {
			...incident,
			sealedEvidence: { ...sealed, sources: { ...sealed.sources, inventory: { ...inventory, entries } } },
		}
		const ack = buildIncidentGapAcknowledgement(both, { bytes: 1 })
		// Exactly ONE omission, stated once...
		expect(ack.gapCount).toBe(1)
		expect(ack.gapLines).toHaveLength(1)
		// ...and the loss is stated on its OWN axis, never as a second gap.
		expect(ack.lossLines.length).toBeGreaterThan(0)
		expect(ack.complete).toBe(false)
	})
})
