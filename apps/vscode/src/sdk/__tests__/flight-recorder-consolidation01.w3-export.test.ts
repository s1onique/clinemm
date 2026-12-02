/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W3.
 *
 * The GREEN suite for the CANONICAL AICE export.
 *
 * It drives the REAL production seams:
 *
 *   - `prepareAutomaticIncidentExport` (the operator export path),
 *   - `buildAutomaticIncidentExportBundle` / `writeAutomaticIncidentZip`,
 *   - the live collector rings, and
 *   - the bounded durable store.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * The stimuli are SYNTHETIC: records are injected into the production
 * capture APIs. The SELECTION / SERIALIZATION / PERSISTENCE / EXPORT
 * boundaries under test are the REAL production ones. Every observation
 * is `SYNTHETIC_REAL`.
 *
 * This is NOT a live dogfood UI qualification.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearBcbObservationUnavailableCapture,
	disableBcbObservationUnavailableCapture,
} from "@shared/bcb-observation-unavailable-capture"
import {
	clearCompletionIncidentRecorder,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { persistAutomaticIncident } from "@/sdk/automatic-incident-persistence"
import {
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { captureManualIncident } from "@/sdk/manual-incident-capture"
import {
	captureTaskHeaderSelectorInput,
	clearTaskHeaderSelectorInputRecords,
	setTaskHeaderSelectorInputCaptureEnabled,
} from "@/sdk/task-header-selector-input-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel02-w3-a"
const TASK_B = "task-tel02-w3-b"
const SESSION_A = "session-tel02-w3-a"
const EPOCH_A = 4

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel02-w3",
	extensionVersion: "0.0.0-tel02-w3",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-02 W3 witness - no build provenance artifact was present",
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

const openIncident = (taskId: string, epoch: number) =>
	captureAutomaticIncident({
		identity: {
			sessionId: SESSION_A,
			taskId,
			epoch,
			barrierId: `barrier-tel02-w3-${taskId}`,
			coordinatorInstanceId: "coord-tel02-w3",
			extensionHostInstanceId: "host-tel02-w3",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: {
			holdReason: "unresolved_containment_failure",
			unresolvedContainmentFailureCount: 1,
			unconsumedTerminalCount: 0,
		},
		blockingJobIds: [`cmd_tel02_w3_${taskId}`],
	})

const _readJsonl = (path: string): Record<string, unknown>[] =>
	readFileSync(path, "utf8")
		.split("\n")
		.filter((l) => l.trim().length > 0)
		.map((l) => JSON.parse(l) as Record<string, unknown>)

/**
 * Read one archive member's JSONL records out of the bundle.
 */
const readJsonlMember = (
	files: readonly { path: string; contents: string }[] | undefined,
	memberPath: string,
): Record<string, unknown>[] => {
	const member = files?.find((f) => f.path === memberPath)
	if (!member) {
		return []
	}
	return member.contents
		.split("\n")
		.filter((l) => l.trim().length > 0)
		.map((l) => JSON.parse(l) as Record<string, unknown>)
}

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel02-w3-export-"))
	clearAutomaticIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	clearCompletionIncidentRecorder()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearTurnStateWriterProvenanceDiagnostic()
	disableTurnStateWriterProvenanceDiagnostic()
	clearBcbObservationUnavailableCapture()
	disableBcbObservationUnavailableCapture()
	clearTaskHeaderSelectorInputRecords()
	setTaskHeaderSelectorInputCaptureEnabled(false)
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(false)
})

afterEach(() => {
	setAutomaticIncidentCaptureEnabled(false)
	setCompletionIncidentFlightRecorderEnabled(false)
	clearAutomaticIncidents()
	clearCompletionIncidentRecorder()
	clearTurnStateWriterProvenanceDiagnostic()
	clearBcbObservationUnavailableCapture()
	clearTaskHeaderSelectorInputRecords()
	clearContinuationCardinalityAuthorityCapture()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

describe("TEL-02 W3 — the evidence index classifies every inventoried collector", () => {
	it("Q12 — every inventoried collector has an explicit disposition and an availability/identity scope", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		openIncident(TASK_A, EPOCH_A)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		const index = JSON.parse(prepared.bundle?.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			present: boolean
			entries: Array<{
				sourceId: string
				membership: string
				availability: string
				identityScope: string
				recordCount: number
				selectedRecordCount: number
				excludedRecordCount: number
				loss: boolean
				reason?: string
				exclusionReason?: string
			}>
		}
		expect(index.present).toBe(true)

		for (const source of index.entries) {
			expect(["canonical", "excluded"]).toContain(source.membership)
			expect([
				"AVAILABLE",
				"ENABLED_NO_EVENTS",
				"DISABLED",
				"EVICTED",
				"NOT_APPLICABLE",
				"CAPTURE_FAILED",
				"LIVE_UNOBSERVABLE",
			]).toContain(source.availability)
			expect(["EXACT_SUBJECT", "TASK_SCOPED", "SESSION_SCOPED", "HOST_SCOPED", "IDENTITY_UNBOUND"]).toContain(
				source.identityScope,
			)
			expect(typeof source.recordCount).toBe("number")
			expect(typeof source.selectedRecordCount).toBe("number")
			expect(typeof source.excludedRecordCount).toBe("number")
			expect(typeof source.loss).toBe("boolean")
		}

		// The Provider Request Capture is EXPLICITLY excluded, with a reason.
		const provider = index.entries.find((e) => e.sourceId === "provider_request_capture")
		expect(provider).toBeDefined()
		expect(provider?.membership).toBe("excluded")
		expect(provider?.exclusionReason).toBeTruthy()

		// The lifecycle domains the ACT enumerates are all inventoried.
		const sourceIds = index.entries.map((e) => e.sourceId)
		for (const expected of [
			"completion_incident_flight_recorder",
			"turn_state_writer_provenance",
			"bcb_observation_unavailable_capture",
			"continuation_cardinality_authority",
			"task_header_selector_input",
			"completion_authority_elm_counters",
			"completion_continuation_delivery_counters",
			"completion_continuation_upstream_counters",
			"background_job_liveness_authority",
			"background_owner_correlation",
			"lifecycle_clear_recorder",
			"cancel_liveness_diagnostic",
			"extension_host_hotloop_diagnostic",
			"model_behavior_trace",
			"roundc_latency_trace",
			"host_ownership_diagnostic",
			"post_terminal_authority_diagnostic",
		]) {
			expect(sourceIds).toContain(expected)
		}
	})
})

describe("TEL-02 W3 — exact subject versus contextual evidence", () => {
	it("Q09 — a FOREIGN task's records are excluded from the exported evidence", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)
		seedPhaseWriter(TASK_B, EPOCH_A)
		openIncident(TASK_A, EPOCH_A)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		const writers = readJsonlMember(prepared.bundle?.files, "evidence-turn-state-writers.jsonl")
		expect(writers.length).toBe(1)
		expect(writers[0].taskId).toBe(TASK_A)
		// The foreign record is ACCOUNTED for, not silently dropped.
		const index = JSON.parse(prepared.bundle?.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			entries: Array<{ sourceId: string; recordCount: number; selectedRecordCount: number; excludedRecordCount: number }>
		}
		const tswpd = index.entries.find((e) => e.sourceId === "turn_state_writer_provenance")
		expect(tswpd?.recordCount).toBe(2)
		expect(tswpd?.selectedRecordCount).toBe(1)
		expect(tswpd?.excludedRecordCount).toBe(1)
	})

	it("Q09 — a DIFFERENT EPOCH of the same task is excluded from the exact-subject evidence", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)
		seedPhaseWriter(TASK_A, EPOCH_A + 1)
		openIncident(TASK_A, EPOCH_A)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		const writers = readJsonlMember(prepared.bundle?.files, "evidence-turn-state-writers.jsonl")
		expect(writers.length).toBe(1)
		expect(writers[0].epoch).toBe(EPOCH_A)
	})

	it("Q10 — identity-less presentation evidence is IDENTITY_UNBOUND and is never attributed to the subject", async () => {
		setTaskHeaderSelectorInputCaptureEnabled(true)
		captureTaskHeaderSelectorInput({
			stateVersion: 11,
			publicationShadowBinding: "UNBOUND",
			canonicalShadowPhase: "resumable" as never,
			localShadowTurnSeq: 4,
			currentLegacyPhase: "streaming" as never,
			seq: 4,
			selectedPhase: "resumable" as never,
			selectedSource: "shadow",
		})
		openIncident(TASK_A, EPOCH_A)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		const index = JSON.parse(prepared.bundle?.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			entries: Array<{ sourceId: string; identityScope: string }>
		}
		const thsi = index.entries.find((e) => e.sourceId === "task_header_selector_input")
		// The selector input carries NO identity, so it can never satisfy
		// exact-subject coverage.
		expect(thsi?.identityScope).toBe("IDENTITY_UNBOUND")

		// The identity-less records carry no task id at all.
		const selector = readJsonlMember(prepared.bundle?.files, "evidence-task-header-selector-input.jsonl")
		expect(selector.length).toBe(1)
		expect(selector[0].taskId).toBeUndefined()
	})

	it("Q11 — counter-only evidence stays CONTEXTUAL and is never attributed to the subject", async () => {
		openIncident(TASK_A, EPOCH_A)
		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		const index = JSON.parse(prepared.bundle?.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			entries: Array<{ sourceId: string; identityScope: string }>
		}
		for (const sourceId of [
			"completion_authority_elm_counters",
			"completion_continuation_delivery_counters",
			"completion_continuation_upstream_counters",
			"lifecycle_clear_recorder",
			"cancel_liveness_diagnostic",
			"extension_host_hotloop_diagnostic",
		]) {
			const source = index.entries.find((e) => e.sourceId === sourceId)
			expect(source, `${sourceId} must be inventoried`).toBeDefined()
			expect(["SESSION_SCOPED", "HOST_SCOPED"]).toContain(source?.identityScope)
		}
		// The counter member carries NO task id: no per-task attribution
		// is manufactured for a collector that does not carry one.
		const counters = readJsonlMember(prepared.bundle?.files, "evidence-contextual-counters.jsonl")
		for (const counter of counters) {
			expect(counter.taskId).toBeUndefined()
		}
	})
})

describe("TEL-02 W3 — the operator path reaches a persisted incident", () => {
	it("Q02 — a persisted incident is exported after the in-memory representation is cleared", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		const incident = openIncident(TASK_A, EPOCH_A)!
		const persisted = await persistAutomaticIncident(context(), incident)
		expect(persisted.succeeded).toBe(true)

		// Clear ONLY the in-memory representation. The disk artifact stays.
		clearAutomaticIncidents()
		expect(existsSync(join(tmp, "completion-incidents", incident.incidentId, "incident.json"))).toBe(true)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(incident.incidentId)
		expect(prepared.persisted).toBe(true)
	})

	it("Q14 — a repeated export does not mutate or destroy the retained capture", async () => {
		seedPhaseWriter(TASK_A, EPOCH_A)
		const incident = openIncident(TASK_A, EPOCH_A)!
		await persistAutomaticIncident(context(), incident)

		const first = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		const second = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(first.ok).toBe(true)
		expect(second.ok).toBe(true)
		const firstWriters = readJsonlMember(first.bundle?.files, "evidence-turn-state-writers.jsonl")
		const secondWriters = readJsonlMember(second.bundle?.files, "evidence-turn-state-writers.jsonl")
		expect(secondWriters).toEqual(firstWriters)
		expect(existsSync(join(tmp, "completion-incidents", incident.incidentId, "incident.json"))).toBe(true)
	})
})

describe("TEL-02 W3 — the MANUAL operator artifact exports from its SEALED snapshot", () => {
	it("Q06 — a record written AFTER the manual capture boundary cannot change the exported evidence", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)

		// The REAL operator capture seam.
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(captured.incident).toBeDefined()
		const incidentId = captured.incident!.incidentId

		// The live recorder grows AND is then cleared after the boundary.
		seedPhaseWriter(TASK_A, EPOCH_A)
		clearTurnStateWriterProvenanceDiagnostic()

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			requestedIncidentId: incidentId,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		expect(prepared.incident?.incidentId).toBe(incidentId)

		// The exported evidence is the SEALED copy: exactly the record
		// that existed at the capture boundary.
		const writers = readJsonlMember(prepared.bundle?.files, "evidence-turn-state-writers.jsonl")
		expect(writers.length).toBe(1)
		expect(writers[0].taskId).toBe(TASK_A)
	})
})

describe("TEL-02 W3 — export integrity and privacy", () => {
	it("W3.5 — every member carries its byte size and hash, and the archive validates after decompression", async () => {
		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)
		openIncident(TASK_A, EPOCH_A)

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		const destination = join(tmp, "incident.zip")
		await writeAutomaticIncidentZip(prepared.bundle!, destination)
		const outDir = join(tmp, "unzipped")
		execFileSync("unzip", ["-o", "-q", destination, "-d", outDir])

		const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8")) as {
			files: Array<{ file: string; sha256: string; bytes: number }>
			manifestIntegrity: { selfExcluded: boolean; selfPath: string; memberCount: number }
		}

		// The manifest self-exclusion convention is EXPLICIT.
		expect(manifest.manifestIntegrity.selfExcluded).toBe(true)
		expect(manifest.manifestIntegrity.selfPath).toBe("manifest.json")
		expect(manifest.manifestIntegrity.memberCount).toBe(manifest.files.length + 1)

		// Every listed member's hash and byte size match the ACTUAL bytes.
		const { createHash } = await import("node:crypto")
		for (const listed of manifest.files) {
			const bytes = readFileSync(join(outDir, listed.file))
			expect(listed.bytes).toBe(bytes.length)
			expect(listed.sha256).toBe(createHash("sha256").update(bytes).digest("hex"))
		}
	})

	it("Q16 — the privacy sentinels appear NOWHERE in the exported archive", async () => {
		const SENTINELS = [
			"tel02-w3-SENTINEL-COMMAND",
			"tel02-w3-SENTINEL-STDOUT",
			"tel02-w3-SENTINEL-PROMPT",
			"tel02-w3-SENTINEL-RESPONSE",
			"tel02-w3-SENTINEL-REASONING",
			"tel02-w3-SENTINEL-TOOLARGS",
			"tel02-w3-SENTINEL-APIKEY",
			"/Users/tel02-w3-sentinel/secret/workspace/file.txt",
		]

		enableTurnStateWriterProvenanceDiagnostic()
		seedPhaseWriter(TASK_A, EPOCH_A)
		openIncident(TASK_A, EPOCH_A)
		captureAutomaticIncident({
			identity: {
				sessionId: SESSION_A,
				taskId: TASK_A,
				epoch: EPOCH_A,
				barrierId: "barrier-tel02-w3-a",
				coordinatorInstanceId: "coord-tel02-w3",
				extensionHostInstanceId: "host-tel02-w3",
			},
			stage: "reconciliation_observed",
			outcome: "observed",
			detail: {
				leakedCommand: SENTINELS[0],
				leakedStdout: SENTINELS[1],
				leakedPrompt: SENTINELS[2],
				leakedResponse: SENTINELS[3],
				leakedReasoning: SENTINELS[4],
				leakedToolArgs: SENTINELS[5],
				leakedApiKey: SENTINELS[6],
				leakedPath: SENTINELS[7],
			},
		})

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		const destination = join(tmp, "privacy.zip")
		await writeAutomaticIncidentZip(prepared.bundle!, destination)
		const outDir = join(tmp, "privacy-unzipped")
		execFileSync("unzip", ["-o", "-q", destination, "-d", outDir])

		const { readdirSync } = await import("node:fs")
		for (const name of readdirSync(outDir)) {
			const contents = readFileSync(join(outDir, name), "utf8")
			for (const sentinel of SENTINELS) {
				expect(contents.includes(sentinel), `sentinel ${sentinel} leaked into ${name}`).toBe(false)
			}
		}
	})
})
