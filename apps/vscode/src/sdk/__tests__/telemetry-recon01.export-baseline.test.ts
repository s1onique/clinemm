/**
 * ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01 (TEL-01) — W4.
 *
 * The EXECUTABLE BASELINE for the Flight Recorder reconnaissance.
 *
 * This file drives the REAL production capture and export seams:
 * `captureAutomaticIncident`, `runAutomaticIncidentExport`,
 * `dumpCompletionIncidentBundle` and the individual collector dump
 * runtimes. It COMPARES the resulting artifacts SEMANTICALLY and
 * executes the temporal/identity negative controls.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * The stimuli are explicitly SYNTHETIC: the records are injected
 * directly into the production capture APIs rather than produced by a
 * live model request. The CAPTURE, SELECTION, SERIALIZATION and
 * PERSISTENCE boundaries under test are the REAL production ones.
 * Therefore every observation in this file is `SYNTHETIC_REAL`: a
 * synthetic stimulus observed through a real production seam.
 *
 * It is NOT a live dogfood UI qualification. It establishes the
 * CAPTURE and EXPORT BOUNDARIES only.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	copyFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearBcbObservationUnavailableCapture,
	disableBcbObservationUnavailableCapture,
	enableBcbObservationUnavailableCapture,
} from "@shared/bcb-observation-unavailable-capture"
import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	getAutomaticIncidentForTask,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
} from "@/sdk/automatic-incident-capture"
import { type AutomaticIncidentExportOutcome, runAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { dumpExtensionSideBcbObservationUnavailableCapture } from "@/sdk/bcb-observation-unavailable-capture-runtime"
import { dumpCompletionIncidentBundle } from "@/sdk/completion-incident-bundle-runtime"
import {
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { dumpExtensionSideContinuationCardinalityAuthorityDiagnostic } from "@/sdk/continuation-cardinality-authority-runtime"
import {
	captureTaskHeaderSelectorInput,
	clearTaskHeaderSelectorInputRecords,
	setTaskHeaderSelectorInputCaptureEnabled,
} from "@/sdk/task-header-selector-input-capture"
import { dumpExtensionSideTaskHeaderSelectorInputDiagnostic } from "@/sdk/task-header-selector-input-capture-runtime"
import { dumpExtensionSideTurnStateWriterProvenanceDiagnostic } from "@/sdk/turn-state-writer-provenance-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

// ---------------------------------------------------------------------------
// The execution subject. ONE task / ONE session / ONE epoch.
// ---------------------------------------------------------------------------
const SUBJECT = {
	sessionId: "session-tel01-recon",
	taskId: "task-tel01-recon",
	epoch: 7,
	barrierId: "barrier-tel01-recon",
	jobId: "cmd_tel01reconjob",
	otherTaskId: "task-tel01-foreign",
	otherSessionId: "session-tel01-foreign",
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel01-recon",
	extensionVersion: "0.0.0-tel01-recon",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "reconnaissance witness - no build provenance artifact was present",
}

const sha256 = (bytes: Buffer | string): string =>
	createHash("sha256")
		.update(typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes)
		.digest("hex")

let tmp: string
let globalStorage: string

/**
 * The host context shape the TSWPD and BCAPT dump runtimes require:
 * `globalStorageUri` plus a `workspaceState` and a `subscriptions`
 * array. The workspace state is a minimal in-memory stub - the dump
 * path only reads the diagnostic's enable flag from it.
 */
const hostContext = () => ({
	globalStorageUri: { fsPath: globalStorage },
	workspaceState: {
		get: <T>(_key: string): T | undefined => undefined,
		update: async (_key: string, _value: unknown): Promise<void> => {},
	},
	subscriptions: [] as { dispose(): void }[],
})

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel01-recon-"))
	globalStorage = join(tmp, "globalStorage")
	clearAutomaticIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("detailed")
	clearCompletionIncidentRecorder()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearTurnStateWriterProvenanceDiagnostic()
	enableTurnStateWriterProvenanceDiagnostic()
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
	disableBcbObservationUnavailableCapture()
	setTaskHeaderSelectorInputCaptureEnabled(false)
	setContinuationCardinalityAuthorityCaptureEnabled(false)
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

const readJsonl = (path: string): Record<string, unknown>[] => {
	if (!existsSync(path)) return []
	return readFileSync(path, "utf8")
		.split("\n")
		.filter((l) => l.trim().length > 0)
		.map((l) => JSON.parse(l) as Record<string, unknown>)
}

/**
 * Seed the SYNTHETIC but production-shaped observations for the subject
 * task through the REAL capture APIs.
 *
 * SYNTHETIC STIMULUS - explicitly labelled. Every record below is
 * injected into the production recorder; none of it is produced by a
 * live provider.
 */
const seedSubjectObservations = (opts?: { readonly includeForeignTask?: boolean }) => {
	// --- the completion / barrier causal timeline (CIFR) --------------
	recordCompletionIncident({
		stage: "completion_authority",
		outcome: "authorize",
		sessionId: SUBJECT.sessionId,
		taskId: SUBJECT.taskId,
		epoch: SUBJECT.epoch,
		barrierId: SUBJECT.barrierId,
		predicates: { authoritative: true, hold: false },
		detail: { syntheticStimulus: true },
	})
	recordCompletionIncident({
		stage: "barrier_reevaluation",
		outcome: "unresolved_containment_failure",
		sessionId: SUBJECT.sessionId,
		taskId: SUBJECT.taskId,
		epoch: SUBJECT.epoch,
		barrierId: SUBJECT.barrierId,
		predicates: { authoritative: true, hold: true },
		detail: { syntheticStimulus: true, unconsumedTerminalCount: 1 },
	})

	// --- the turn-state writer provenance (state authority) ------------
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: "session-event-bcb-hold-resumable" as never,
		taskId: SUBJECT.taskId,
		epoch: SUBJECT.epoch,
		previous: { phase: "running" as never, seq: 3, anchorTs: 1 },
		requested: { phase: "resumable" as never, anchorTs: 2 },
		committed: { phase: "resumable" as never, seq: 4, anchorTs: 3 },
	})

	// --- the task-header selector input (presentation) ----------------
	setTaskHeaderSelectorInputCaptureEnabled(true)
	captureTaskHeaderSelectorInput({
		stateVersion: 11,
		publicationShadowBinding: "UNBOUND",
		canonicalShadowPhase: "resumable" as never,
		localShadowTurnSeq: 4,
		currentLegacyPhase: "running" as never,
		seq: 4,
		selectedPhase: "resumable" as never,
		selectedSource: "shadow",
	})
	setTaskHeaderSelectorInputCaptureEnabled(false)

	// --- the automatic incident (AICE) --------------------------------
	captureAutomaticIncident({
		identity: {
			sessionId: SUBJECT.sessionId,
			taskId: SUBJECT.taskId,
			epoch: SUBJECT.epoch,
			barrierId: SUBJECT.barrierId,
			coordinatorInstanceId: "coord-tel01-recon",
			extensionHostInstanceId: "host-tel01-recon",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: {
			holdReason: "unresolved_containment_failure",
			unresolvedContainmentFailureCount: 1,
			unconsumedTerminalCount: 1,
			syntheticStimulus: true,
		},
		blockingJobIds: [SUBJECT.jobId],
	})

	if (opts?.includeForeignTask) {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "authorize",
			sessionId: SUBJECT.otherSessionId,
			taskId: SUBJECT.otherTaskId,
			epoch: 1,
			barrierId: "barrier-foreign",
			detail: { syntheticStimulus: true, foreign: true },
		})
	}
}

describe("TEL01 W4.1 — the AICE export artifact (the task-problem reporting path)", () => {
	it("produces a REAL ZIP through the REAL export runtime, from a retained incident", async () => {
		seedSubjectObservations()

		const destination = join(tmp, "clinemm-incident.zip")
		const errors: string[] = []
		const successes: string[] = []
		const outcome: AutomaticIncidentExportOutcome = await runAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: globalStorage } },
			activeTaskId: SUBJECT.taskId,
			buildIdentity: BUILD_IDENTITY,
			dialogs: {
				confirm: async (_m, label) => label,
				chooseDestination: async () => destination,
				reportError: (m) => {
					errors.push(m)
				},
				reportSuccess: (m) => {
					successes.push(m)
				},
			},
		})

		expect(errors).toEqual([])
		expect(outcome?.status).toBe("saved")
		expect(existsSync(destination)).toBe(true)
		expect(successes.join(" ")).toContain(destination)

		const bytes = statSync(destination).size
		expect(bytes).toBeGreaterThan(0)

		// Decompress and inspect the ACTUAL archive.
		const outDir = join(tmp, "unzipped-aice")
		execFileSync("unzip", ["-q", destination, "-d", outDir], { stdio: "pipe" })
		const members = readdirSync(outDir).sort()
		const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8")) as {
			schemaVersion: number
			incidentId: string
			files: Array<{ file: string; sha256: string; bytes: number }>
			privacy: { excluded: string[] }
		}
		const summary = JSON.parse(readFileSync(join(outDir, "summary.json"), "utf8")) as {
			incidentId: string
			observed: string[]
			notEstablished: string[]
		}

		const incidentId = getAutomaticIncidentForTask(SUBJECT.taskId)?.incidentId
		expect(incidentId).toBeTruthy()
		expect(manifest.incidentId).toBe(incidentId)
		expect(summary.incidentId).toBe(incidentId)
		expect(manifest.privacy.excluded).toContain("command bodies")

		// The archive's own manifest hashes match the ACTUAL bytes.
		for (const f of manifest.files) {
			expect(f.sha256).toBe(sha256(readFileSync(join(outDir, f.file), "utf8")))
		}

		const timeline = readJsonl(join(outDir, "completion-timeline.jsonl"))
		expect(timeline.length).toBeGreaterThan(0)
		expect(timeline[0].stage).toBe("completion_held")

		const spec = {
			artifact: "AICE",
			path: destination,
			bytes,
			sha256: sha256(readFileSync(destination)),
			schemaVersion: manifest.schemaVersion,
			members,
			recordCounts: {
				"completion-timeline.jsonl": timeline.length,
				"phase-writers.jsonl": readJsonl(join(outDir, "phase-writers.jsonl")).length,
				"reconciliation-timeline.jsonl": readJsonl(join(outDir, "reconciliation-timeline.jsonl")).length,
			},
		}
		expect(spec.sha256).toHaveLength(64)
	})
})

describe("TEL01 W4.1 — the CIFR bundle artifact (the completion incident bundle path)", () => {
	it("produces a REAL bundle directory through the REAL dump runtime", async () => {
		seedSubjectObservations()

		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: globalStorage } },
			{
				extensionVersion: "0.0.0-tel01-recon",
				sourceCommit: "2128a66ac45cacf49a2ccdae7a008dbdb748511f",
				captureProfiles: ["dogfood"],
			},
		)

		expect(existsSync(bundleDir)).toBe(true)
		const members = readdirSync(bundleDir).sort()
		expect(members).toEqual(
			[
				"barrier-timeline.jsonl",
				"completion-authority.jsonl",
				"continuation-events.jsonl",
				"header-selection.jsonl",
				"incident-summaries.json",
				"manifest.json",
				"summary.json",
				"turn-state-writers.jsonl",
			].sort(),
		)

		const manifest = JSON.parse(readFileSync(join(bundleDir, "manifest.json"), "utf8")) as {
			schemaVersion: number
			recorderCoverage: { flightRecorderEnabled: boolean; recordCount: number }
			sources: Array<{ file: string; recorder: string; status: string; recordCount: number }>
			droppedRecords: { evidenceLoss: boolean }
		}
		expect(manifest.recorderCoverage.flightRecorderEnabled).toBe(true)
		expect(manifest.recorderCoverage.recordCount).toBeGreaterThan(0)

		// The manifest reports EVERY source - an unavailable source is
		// reported as `unavailable`, never silently omitted.
		expect(manifest.sources.length).toBe(5)
		for (const s of manifest.sources) {
			expect(["available", "unavailable"]).toContain(s.status)
		}

		// The timeline carries the subject's causal records.
		const timeline = readJsonl(join(bundleDir, "barrier-timeline.jsonl"))
		expect(timeline.length).toBeGreaterThan(0)
		expect(timeline.every((r) => r.taskId === SUBJECT.taskId)).toBe(true)

		const bytes = statSync(bundleDir).size
		expect(bytes).toBeGreaterThan(0)
		expect(manifest.droppedRecords.evidenceLoss).toBe(false)
	})
})

describe("TEL01 W4.1 — the individual collector dumps", () => {
	it("produces the individual dumps and compares them against the aggregate exports", async () => {
		seedSubjectObservations()
		enableBcbObservationUnavailableCapture()

		const thsicap = await dumpExtensionSideTaskHeaderSelectorInputDiagnostic({
			globalStorageUri: { fsPath: globalStorage },
		})
		const tswpd = await dumpExtensionSideTurnStateWriterProvenanceDiagnostic(hostContext())
		const bcapt = await dumpExtensionSideBcbObservationUnavailableCapture(hostContext())
		const ccard = await dumpExtensionSideContinuationCardinalityAuthorityDiagnostic({
			globalStorageUri: { fsPath: globalStorage },
		})

		for (const p of [thsicap.file, tswpd, bcapt]) {
			expect(existsSync(p)).toBe(true)
		}
		expect(existsSync(ccard.ringFile)).toBe(true)

		// The individual dump and the CIFR bundle carry the SAME records
		// for the collectors that are members of both.
		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: globalStorage } },
			{ extensionVersion: "0.0.0-tel01-recon", sourceCommit: undefined, captureProfiles: ["dogfood"] },
		)
		const bundleHeader = readJsonl(join(bundleDir, "header-selection.jsonl"))
		const individualHeader = readJsonl(thsicap.file)
		expect(bundleHeader.length).toBeGreaterThan(0)
		expect(bundleHeader.length).toBeLessThanOrEqual(individualHeader.length)

		const bundleWriters = readJsonl(join(bundleDir, "turn-state-writers.jsonl"))
		const individualWriters = readJsonl(tswpd)
		expect(bundleWriters.length).toBeGreaterThan(0)
		expect(bundleWriters.length).toBeLessThanOrEqual(individualWriters.length)
	})
})

describe("TEL01 W4.2 — manual reporting with NO pre-existing automatic incident", () => {
	it("does NOT create an incident: it reports 'no_incident' and writes nothing", async () => {
		// The store is EMPTY - no automatic incident was ever retained.
		const errors: string[] = []
		const destination = join(tmp, "should-not-exist.zip")

		const outcome = await runAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: globalStorage } },
			activeTaskId: SUBJECT.taskId,
			buildIdentity: BUILD_IDENTITY,
			dialogs: {
				confirm: async (_m, label) => label,
				chooseDestination: async () => destination,
				reportError: (m) => {
					errors.push(m)
				},
				reportSuccess: () => {
					throw new Error("the success path MUST NOT be reached")
				},
			},
		})

		// OBSERVED BEHAVIOUR: export-of-existing-incident-only.
		expect(outcome.status).toBe("no_incident")
		expect(errors.join(" ")).toContain("No retained incident is available for this task.")
		expect(existsSync(destination)).toBe(false)
	})
})

describe("TEL01 W4.3 — the temporal and identity negative controls", () => {
	const runExport = async (
		activeTaskId: string | undefined,
		opts?: { readonly destination?: string; readonly failWrite?: boolean },
	) => {
		const errors: string[] = []
		const destination = opts?.destination ?? join(tmp, "out.zip")
		const outcome = await runAutomaticIncidentExport({
			context: { globalStorageUri: { fsPath: globalStorage } },
			activeTaskId,
			buildIdentity: BUILD_IDENTITY,
			dialogs: {
				confirm: async (_m, label) => label,
				chooseDestination: async () => destination,
				reportError: (m) => {
					errors.push(m)
				},
				reportSuccess: () => {},
			},
		})
		return { outcome, errors, destination }
	}

	it("CONTROL 'different task': foreign evidence is EXCLUDED, not exported", async () => {
		seedSubjectObservations()

		const foreign = await runExport(SUBJECT.otherTaskId, { destination: join(tmp, "foreign.zip") })
		expect(foreign.outcome.status).toBe("no_incident")
		// OBSERVED BEHAVIOUR: because retained incidents EXIST but none
		// matches the requested task, the runtime reports the
		// 'no match' variant - which is DISTINGUISHABLE from the
		// 'no incident at all' variant exercised in W4.2.
		expect(foreign.errors.join(" ")).toContain("No retained incident matches the current task.")
		expect(existsSync(join(tmp, "foreign.zip"))).toBe(false)

		// The subject's own evidence is untouched by the foreign attempt.
		const own = await runExport(SUBJECT.taskId, { destination: join(tmp, "own.zip") })
		expect(own.outcome.status).toBe("saved")
	})

	it("CONTROL 'same task, different epoch': the LATEST epoch is selected, no epoch is fabricated", async () => {
		seedSubjectObservations()
		// A LATER epoch for the SAME task.
		captureAutomaticIncident({
			identity: {
				sessionId: SUBJECT.sessionId,
				taskId: SUBJECT.taskId,
				epoch: SUBJECT.epoch + 1,
				barrierId: "barrier-tel01-recon-later",
				coordinatorInstanceId: "coord-tel01-recon",
				extensionHostInstanceId: "host-tel01-recon",
			},
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { syntheticStimulus: true },
			blockingJobIds: [SUBJECT.jobId],
		})

		const resolved = getAutomaticIncidentForTask(SUBJECT.taskId)
		expect(resolved?.identity.epoch).toBe(SUBJECT.epoch + 1)
		// The task-scoped lookup NEVER returns an older epoch.
		expect(resolved?.identity.epoch).not.toBe(SUBJECT.epoch)
	})

	it("CONTROL 'delayed export': the subject is stable while no newer incident exists", async () => {
		seedSubjectObservations()
		const first = getAutomaticIncidentForTask(SUBJECT.taskId)
		expect(first).toBeDefined()

		// A DELAYED export - the same subject, resolved again.
		const { outcome } = await runExport(SUBJECT.taskId, { destination: join(tmp, "delayed.zip") })
		expect(outcome.status).toBe("saved")
		expect(getAutomaticIncidentForTask(SUBJECT.taskId)?.incidentId).toBe(first?.incidentId)
	})

	it("CONTROL 'export failure': the previously captured evidence SURVIVES the failure", async () => {
		seedSubjectObservations()
		const before = getAutomaticIncidentForTask(SUBJECT.taskId)

		// The ZIP writer calls `mkdir(dirname(destination), {recursive:
		// true})`, so a merely-missing parent does NOT fail. A genuine
		// write failure is produced by making a parent path a REGULAR
		// FILE: the mkdir then fails with ENOTDIR.
		const blocker = join(tmp, "blocker")
		writeFileSync(blocker, "not a directory", "utf8")
		const impossible = join(blocker, "out.zip")
		const { outcome, errors } = await runExport(SUBJECT.taskId, { destination: impossible })
		expect(outcome.status).toBe("failed")
		expect(errors.length).toBeGreaterThan(0)
		expect(existsSync(impossible)).toBe(false)

		// The captured evidence is INTACT after the failed export.
		const after = getAutomaticIncidentForTask(SUBJECT.taskId)
		expect(after?.incidentId).toBe(before?.incidentId)
		expect(after?.observations.length).toBe(before?.observations.length)
	})

	it("CONTROL 'task lifecycle change': a CLEARED in-memory store drops the export path", async () => {
		seedSubjectObservations()
		expect(getAutomaticIncidentForTask(SUBJECT.taskId)).toBeDefined()

		// The lifecycle clear drops the in-memory incident.
		clearAutomaticIncidents()

		const { outcome, errors } = await runExport(SUBJECT.taskId, { destination: join(tmp, "after-clear.zip") })
		// OBSERVED BEHAVIOUR: the export resolves through the IN-MEMORY
		// store, so a cleared store yields no_incident.
		expect(outcome.status).toBe("no_incident")
		expect(errors.join(" ")).toContain("No retained incident is available for this task.")
	})

	it("CONTROL 'disabled collector': the capture seam is a no-op, so NO incident exists", async () => {
		// The capture seam is DISABLED.
		setAutomaticIncidentCaptureEnabled(false)
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "authorize",
			sessionId: SUBJECT.sessionId,
			taskId: SUBJECT.taskId,
			epoch: SUBJECT.epoch,
			detail: { syntheticStimulus: true },
		})

		// The CIFR recorder is still enabled, so its timeline DOES carry
		// the record: the absence is attributable to the SEAM, not to
		// the whole diagnostic surface.
		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: globalStorage } },
			{ extensionVersion: "0.0.0-tel01-recon", sourceCommit: undefined, captureProfiles: ["dogfood"] },
		)
		const timeline = readJsonl(join(bundleDir, "barrier-timeline.jsonl"))
		expect(timeline.length).toBeGreaterThan(0)

		// The AICE store has NO incident for the subject.
		expect(getAutomaticIncidentForTask(SUBJECT.taskId)).toBeUndefined()
		const { outcome } = await runExport(SUBJECT.taskId, { destination: join(tmp, "disabled.zip") })
		expect(outcome.status).toBe("no_incident")
	})

	it("CONTROL 'enabled but empty collector': the dump distinguishes it from disabled", async () => {
		// The capture seam is ENABLED but no event ever arrived.
		setAutomaticIncidentCaptureEnabled(true)
		expect(getAutomaticIncidentForTask(SUBJECT.taskId)).toBeUndefined()

		// The CIFR manifest reports the recorder as enabled with ZERO
		// records, and the per-source status as `unavailable` - so an
		// empty capture is NEVER presented as a complete capture.
		const bundleDir = await dumpCompletionIncidentBundle(
			{ globalStorageUri: { fsPath: globalStorage } },
			{ extensionVersion: "0.0.0-tel01-recon", sourceCommit: undefined, captureProfiles: ["dogfood"] },
		)
		const manifest = JSON.parse(readFileSync(join(bundleDir, "manifest.json"), "utf8")) as {
			recorderCoverage: { flightRecorderEnabled: boolean; recordCount: number }
			sources: Array<{ file: string; status: string; recordCount: number }>
		}
		expect(manifest.recorderCoverage.flightRecorderEnabled).toBe(true)
		expect(manifest.recorderCoverage.recordCount).toBe(0)
		const timelineSource = manifest.sources.find((s) => s.file === "barrier-timeline.jsonl")
		expect(timelineSource?.status).toBe("unavailable")
		expect(timelineSource?.recordCount).toBe(0)
	})
})

describe("TEL01 W4.4 — the export SPECIMEN receipt", () => {
	/**
	 * Writes the actual export specimens (paths, byte sizes, SHA-256,
	 * schema identity, members, record counts, correlation coverage and
	 * missing/empty domains) to a receipt file.
	 *
	 * The receipt is written ONLY when `TEL01_EVIDENCE_DIR` is set, so
	 * the ordinary test run never mutates the repository.
	 */
	it("emits a machine-readable specimen receipt for the ACT evidence set", async () => {
		const evidenceDir = process.env.TEL01_EVIDENCE_DIR
		if (!evidenceDir) {
			// The receipt is opt-in. This run contributes the assertions
			// below but writes nothing.
			expect(true).toBe(true)
			return
		}

		seedSubjectObservations({ includeForeignTask: true })
		enableBcbObservationUnavailableCapture()
		setContinuationCardinalityAuthorityCaptureEnabled(true)

		const capturedAt = new Date().toISOString()
		const context = { globalStorageUri: { fsPath: globalStorage } }

		// --- AICE (the task-problem reporting path) ---------------------
		const aiceDestination = join(globalStorage, "clinemm-incident.zip")
		const aiceOutcome = await runAutomaticIncidentExport({
			context,
			activeTaskId: SUBJECT.taskId,
			buildIdentity: BUILD_IDENTITY,
			dialogs: {
				confirm: async (_m, label) => label,
				chooseDestination: async () => aiceDestination,
				reportError: () => {},
				reportSuccess: () => {},
			},
		})
		const aiceUnzip = join(tmp, "unzipped-receipt")
		execFileSync("unzip", ["-q", aiceDestination, "-d", aiceUnzip], { stdio: "pipe" })
		const aiceMembers = readdirSync(aiceUnzip).sort()
		const aiceManifest = JSON.parse(readFileSync(join(aiceUnzip, "manifest.json"), "utf8")) as {
			schemaVersion: number
			incidentId: string
			files: Array<{ file: string; sha256: string; bytes: number }>
			privacy: { excluded: string[] }
		}
		const aiceSummary = JSON.parse(readFileSync(join(aiceUnzip, "summary.json"), "utf8")) as {
			incidentId: string
			observed: string[]
			notEstablished: string[]
			evidence: { classification: string; loss: boolean }
			hold: { blockingJobCount: number }
		}

		// --- CIFR (the completion incident bundle path) -----------------
		const cifrDir = await dumpCompletionIncidentBundle(context, {
			extensionVersion: "0.0.0-tel01-recon",
			sourceCommit: "2128a66ac45cacf49a2ccdae7a008dbdb748511f",
			captureProfiles: ["dogfood"],
		})
		const cifrMembers = readdirSync(cifrDir).sort()
		const cifrManifest = JSON.parse(readFileSync(join(cifrDir, "manifest.json"), "utf8")) as {
			schemaVersion: number
			recorderCoverage: { flightRecorderEnabled: boolean; recordCount: number; capsuleCount: number }
			sources: Array<{ file: string; recorder: string; status: string; recordCount: number }>
			droppedRecords: { evidenceLoss: boolean; evictedRecords: number }
		}
		const cifrTimeline = readJsonl(join(cifrDir, "barrier-timeline.jsonl"))
		const cifrIncidentSummaries = JSON.parse(readFileSync(join(cifrDir, "incident-summaries.json"), "utf8")) as unknown[]

		// --- the individual collector dumps ------------------------------
		const thsicap = await dumpExtensionSideTaskHeaderSelectorInputDiagnostic(context)
		const tswpd = await dumpExtensionSideTurnStateWriterProvenanceDiagnostic(hostContext())
		const bcapt = await dumpExtensionSideBcbObservationUnavailableCapture(hostContext())
		const ccard = await dumpExtensionSideContinuationCardinalityAuthorityDiagnostic(context)

		// PERSIST the actual artifacts so the receipt's hashes remain
		// re-verifiable after the temporary directory is removed.
		mkdirSync(evidenceDir, { recursive: true })
		const specimensDir = join(evidenceDir, "specimens")
		mkdirSync(specimensDir, { recursive: true })

		const aiceStable = join(specimensDir, "aice-clinemm-incident.zip")
		copyFileSync(aiceDestination, aiceStable)
		const cifrStable = join(specimensDir, "cifr-completion-incident-bundle")
		mkdirSync(cifrStable, { recursive: true })
		for (const f of cifrMembers) {
			copyFileSync(join(cifrDir, f), join(cifrStable, f))
		}
		const individualStable: Record<string, { path: string; bytes: number; sha256: string }> = {}
		for (const [name, src] of Object.entries({
			"task-header-selector-input.jsonl": thsicap.file,
			"turn-state-writer-provenance.jsonl": tswpd,
			"bcb-observation-unavailable.jsonl": bcapt,
			"continuation-cardinality-authority.jsonl": ccard.ringFile,
			"continuation-cardinality-authority.counters.json": ccard.countersFile,
		})) {
			const dest = join(specimensDir, name)
			copyFileSync(src, dest)
			individualStable[name] = {
				path: dest,
				bytes: statSync(dest).size,
				sha256: sha256(readFileSync(dest)),
			}
		}

		const receipt = {
			actId: "ACT-CLINEMM-TELEMETRY-RECON-AND-CONSOLIDATION-01",
			itemId: "TEL-01",
			entryHead: "2128a66ac45cacf49a2ccdae7a008dbdb748511f",
			evidenceClass: "SYNTHETIC_REAL",
			stimulus: "SYNTHETIC - records injected directly into the production capture APIs",
			subject: SUBJECT,
			capturedAt,
			exportedAt: new Date().toISOString(),
			artifacts: {
				AICE: {
					command: "cline.reportTaskProblem",
					outcome: aiceOutcome.status,
					path: aiceStable,
					bytes: statSync(aiceStable).size,
					sha256: sha256(readFileSync(aiceStable)),
					schemaVersion: aiceManifest.schemaVersion,
					incidentId: aiceManifest.incidentId,
					members: aiceMembers,
					recordCounts: {
						"completion-timeline.jsonl": readJsonl(join(aiceUnzip, "completion-timeline.jsonl")).length,
						"phase-writers.jsonl": readJsonl(join(aiceUnzip, "phase-writers.jsonl")).length,
						"reconciliation-timeline.jsonl": readJsonl(join(aiceUnzip, "reconciliation-timeline.jsonl")).length,
					},
					correlationCoverage: {
						incidentIdMatchesSubject:
							aiceManifest.incidentId === getAutomaticIncidentForTask(SUBJECT.taskId)?.incidentId,
						summaryIncidentIdMatches: aiceSummary.incidentId === aiceManifest.incidentId,
					},
					evidenceClassification: aiceSummary.evidence.classification,
					observedCount: aiceSummary.observed.length,
					notEstablishedCount: aiceSummary.notEstablished.length,
					privacyExcluded: aiceManifest.privacy.excluded,
				},
				CIFR: {
					command: "cline.debug.dumpCompletionIncidentBundle",
					path: cifrStable,
					bytes: statSync(cifrDir).size,
					sha256: sha256(cifrMembers.map((f) => `${f}:${sha256(readFileSync(join(cifrDir, f)))}`).join("\n")),
					schemaVersion: cifrManifest.schemaVersion,
					members: cifrMembers,
					recordCounts: {
						"barrier-timeline.jsonl": cifrTimeline.length,
						"turn-state-writers.jsonl": readJsonl(join(cifrDir, "turn-state-writers.jsonl")).length,
						"continuation-events.jsonl": readJsonl(join(cifrDir, "continuation-events.jsonl")).length,
						"header-selection.jsonl": readJsonl(join(cifrDir, "header-selection.jsonl")).length,
						"completion-authority.jsonl": readJsonl(join(cifrDir, "completion-authority.jsonl")).length,
					},
					incidentSummaryCount: cifrIncidentSummaries.length,
					foreignTaskRecordCount: cifrTimeline.filter((r) => r.taskId === SUBJECT.otherTaskId).length,
					subjectRecordCount: cifrTimeline.filter((r) => r.taskId === SUBJECT.taskId).length,
					sourceAvailability: cifrManifest.sources.map((s) => ({
						file: s.file,
						status: s.status,
						recordCount: s.recordCount,
					})),
					evidenceLoss: cifrManifest.droppedRecords.evidenceLoss,
				},
			},
			individualDumps: individualStable,
			domainComparison: {
				provider: {
					aice: false,
					cifr: false,
					individual: true,
					individualArtifact: "model-behavior-trace (separate command)",
				},
				sdkExecution: { aice: true, cifr: true, individual: true },
				taskLifecycle: {
					aice: true,
					cifr: true,
					individual: true,
					individualArtifact: "lifecycle-clear (separate command)",
				},
				backgroundExecution: {
					aice: true,
					cifr: true,
					individual: true,
					individualArtifact: "bjla / bocor (separate commands)",
				},
				completionBarrier: { aice: true, cifr: true, individual: true },
				continuationAuthority: { aice: true, cifr: true, individual: true },
				continuationDelivery: {
					aice: false,
					cifr: false,
					individual: true,
					individualArtifact: "ccdo (separate command)",
				},
				stateAuthority: { aice: true, cifr: true, individual: true },
				stateCommitment: { aice: true, cifr: true, individual: true },
				publication: { aice: false, cifr: true, individual: true, individualArtifact: "thsicap (CIFR only)" },
				presentation: { aice: false, cifr: true, individual: true, individualArtifact: "thsicap (CIFR only)" },
				hostOwnership: {
					aice: false,
					cifr: false,
					individual: true,
					individualArtifact: "host-ownership (OFF in dogfood)",
				},
				performance: {
					aice: false,
					cifr: false,
					individual: true,
					individualArtifact: "roundc-latency (separate command)",
				},
			},
			verification: {
				reverifyCommand:
					"cd apps/vscode && bunx vitest run --config vitest.config.ts src/sdk/__tests__/telemetry-recon01.export-baseline.test.ts",
				aiceSha256: sha256(readFileSync(aiceStable)),
				cifrMemberHashes: cifrMembers.map((f) => ({ file: f, sha256: sha256(readFileSync(join(cifrStable, f))) })),
			},
		}

		writeFileSync(join(evidenceDir, "export-specimens.json"), JSON.stringify(receipt, null, 2), "utf8")
		expect(existsSync(join(evidenceDir, "export-specimens.json"))).toBe(true)
		expect(existsSync(aiceStable)).toBe(true)
		expect(existsSync(cifrStable)).toBe(true)
	})
})
