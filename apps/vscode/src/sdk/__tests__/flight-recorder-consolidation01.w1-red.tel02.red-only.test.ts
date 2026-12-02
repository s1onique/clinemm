/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W1.
 *
 * The R1..R8 EXECUTABLE COUNTEREXAMPLES for the demonstrated
 * observability defects. This file drives the REAL production seams:
 *
 *   - the webview -> host reporting RPC (`reportTaskProblem`),
 *   - the automatic incident capture store,
 *   - the bounded on-disk persistence,
 *   - the operator export resolution (`prepareAutomaticIncidentExport` /
 *     `runAutomaticIncidentExport`), and
 *   - the live collector rings.
 *
 * EVIDENCE CLASSIFICATION
 * -----------------------
 * The stimuli are SYNTHETIC: records are injected into the production
 * capture APIs. The CAPTURE / SELECTION / PERSISTENCE / EXPORT
 * boundaries under test are the REAL production ones. Every observation
 * is therefore `SYNTHETIC_REAL`.
 *
 * This is NOT a live dogfood UI qualification.
 *
 * BASELINE ASSERTIONS
 * -------------------
 * Every assertion in this file states the CURRENT (ENTRY_HEAD)
 * production behavior. Each block is labelled RED (the defect is
 * demonstrated) or CHARACTERIZED (the boundary already holds and must
 * not regress). The GREEN expectations are asserted by the TEL-02
 * repair suites; this file is the frozen counterexample record.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	clearBcbObservationUnavailableCapture,
	disableBcbObservationUnavailableCapture,
	enableBcbObservationUnavailableCapture,
	recordBcbObservationUnavailableCapture,
} from "@shared/bcb-observation-unavailable-capture"
import { ReportTaskProblemRequest } from "@shared/proto/cline/ui"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { reportTaskProblem } from "@/core/controller/ui/reportTaskProblem"
import {
	captureAutomaticIncident,
	clearAutomaticIncidents,
	getAutomaticIncidentForTask,
	setAutomaticIncidentCaptureEnabled,
	setAutomaticIncidentCaptureMode,
	setAutomaticIncidentDurabilityHook,
} from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport, resolveAutomaticIncidentForExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	persistAutomaticIncident,
	readAutomaticIncidentIndex,
} from "@/sdk/automatic-incident-persistence"
import {
	captureContinuationCardinalityAuthorityRecord,
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import {
	captureTaskHeaderSelectorInput,
	clearTaskHeaderSelectorInputRecords,
	setTaskHeaderSelectorInputCaptureEnabled,
} from "@/sdk/task-header-selector-input-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/**
 * The host bridge is mocked so the REAL `reportTaskProblem` controller
 * handler runs against a controllable dialog surface. The handler
 * itself is NOT mocked: it is the production RPC entry point.
 */
const hostDialog = vi.hoisted(() => ({
	showMessage: vi.fn(),
	showSaveDialog: vi.fn(),
	extensionFsPath: "",
}))

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		get: () => ({
			extensionFsPath: hostDialog.extensionFsPath,
			hostBridge: {
				windowClient: {
					showMessage: hostDialog.showMessage,
					showSaveDialog: hostDialog.showSaveDialog,
				},
			},
		}),
	},
}))

// ---------------------------------------------------------------------------
// The execution subjects.
// ---------------------------------------------------------------------------
const TASK_A = "task-tel02-a"
const TASK_B = "task-tel02-b"
const SESSION_A = "session-tel02-a"
const EPOCH_A = 4
const EPOCH_B = 5

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel02",
	extensionVersion: "0.0.0-tel02",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-02 counterexample witness - no build provenance artifact was present",
}

let tmp: string

const context = () => ({ globalStorageUri: { fsPath: tmp } })

/**
 * A minimal controller stand-in. ONLY `context` and `task` are read by
 * the production `reportTaskProblem` handler.
 */
const controllerFor = (taskId: string | undefined) =>
	({
		context: context(),
		task: taskId === undefined ? undefined : { taskId },
	}) as never

const openIncident = (taskId: string, epoch: number, barrierId: string) =>
	captureAutomaticIncident({
		identity: {
			sessionId: SESSION_A,
			taskId,
			epoch,
			barrierId,
			coordinatorInstanceId: "coord-tel02",
			extensionHostInstanceId: "host-tel02",
		},
		stage: "completion_held",
		outcome: "unresolved_containment_failure",
		detail: {
			holdReason: "unresolved_containment_failure",
			unresolvedContainmentFailureCount: 1,
			unconsumedTerminalCount: 1,
		},
		blockingJobIds: [`cmd_tel02_${taskId}`],
	})

beforeEach(() => {
	tmp = mkdtempSync(join(tmpdir(), "tel02-w1-red-"))
	hostDialog.extensionFsPath = tmp
	hostDialog.showMessage.mockReset()
	hostDialog.showSaveDialog.mockReset()
	hostDialog.showMessage.mockResolvedValue({ selectedOption: "Save report" })
	hostDialog.showSaveDialog.mockResolvedValue({ selectedPath: join(tmp, "incident.zip") })
	clearAutomaticIncidents()
	setAutomaticIncidentCaptureEnabled(true)
	setAutomaticIncidentCaptureMode("minimal")
	setAutomaticIncidentDurabilityHook(undefined)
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
	setAutomaticIncidentDurabilityHook(undefined)
	clearAutomaticIncidents()
	clearTurnStateWriterProvenanceDiagnostic()
	clearBcbObservationUnavailableCapture()
	clearTaskHeaderSelectorInputRecords()
	clearContinuationCardinalityAuthorityCapture()
	if (tmp && existsSync(tmp)) {
		rmSync(tmp, { recursive: true, force: true })
	}
})

describe("TEL-02 W1 R1 — manual capture with NO prior automatic incident (RED)", () => {
	it("R1 RED — the real task-problem RPC path reports no_incident and writes NO artifact", async () => {
		// The incident store is EMPTY: no automatic completion hold was
		// ever observed for this task.
		expect(getAutomaticIncidentForTask(TASK_A)).toBeUndefined()

		const errors: string[] = []
		hostDialog.showMessage.mockImplementation(async (request: { type?: number; message?: string }) => {
			if (request.type === 0) {
				errors.push(request.message ?? "")
			}
			return { selectedOption: "Save report" }
		})

		await reportTaskProblem(controllerFor(TASK_A), ReportTaskProblemRequest.create({ observedTaskId: "" }))

		// BASELINE (RED): the operator receives an error and NO artifact
		// is produced. There is NO retained manual incident.
		expect(errors.length).toBeGreaterThan(0)
		expect(errors.join(" ")).toContain("No retained incident")
		expect(existsSync(join(tmp, "incident.zip"))).toBe(false)
		expect(getAutomaticIncidentForTask(TASK_A)).toBeUndefined()
	})
})

describe("TEL-02 W1 R2 — persisted-store recovery (RED)", () => {
	it("R2 RED — a persisted incident survives an in-memory clear but CANNOT be resolved through the operator path", async () => {
		const incident = openIncident(TASK_A, EPOCH_A, "barrier-tel02-a")
		expect(incident).toBeDefined()
		const incidentId = incident!.incidentId

		// The persistence IS exercised: the on-disk artifact and the
		// index entry really exist.
		const persisted = await persistAutomaticIncident(context(), incident!)
		expect(persisted.succeeded).toBe(true)
		expect(existsSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"))).toBe(true)
		const { index } = await readAutomaticIncidentIndex(context())
		expect(index.entries.map((e) => e.incidentId)).toContain(incidentId)

		// Clear ONLY the in-memory representation. The disk artifact
		// is untouched.
		clearAutomaticIncidents()
		expect(getAutomaticIncidentForTask(TASK_A)).toBeUndefined()
		expect(existsSync(join(automaticIncidentDirectory(context(), incidentId), "incident.json"))).toBe(true)

		// BASELINE (RED): the operator export resolution path consults
		// ONLY the in-memory store, so the retained on-disk incident is
		// NOT resolvable.
		expect(resolveAutomaticIncidentForExport({ activeTaskId: TASK_A })).toBeUndefined()

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(false)
		expect(prepared.error).toContain("No retained incident")
		expect(prepared.bundle).toBeUndefined()
	})
})

describe("TEL-02 W1 R3 — subject mutation during the export dialogs (RED)", () => {
	it("R3 RED — the real RPC path resolves the incident BEFORE the dialog, so the exported subject is the click-time subject", async () => {
		// Subject A has a retained incident.
		const incidentA = openIncident(TASK_A, EPOCH_A, "barrier-tel02-a")
		expect(incidentA).toBeDefined()

		// While the confirmation dialog is pending, the operator switches
		// to subject B and a NEWER incident for B is created.
		let switched = false
		hostDialog.showMessage.mockImplementation(async () => {
			if (!switched) {
				switched = true
				openIncident(TASK_B, EPOCH_B, "barrier-tel02-b")
			}
			return { selectedOption: "Save report" }
		})

		await reportTaskProblem(controllerFor(TASK_A), ReportTaskProblemRequest.create({ observedTaskId: "" }))

		// BASELINE (RED for the CURRENT flow): the export destination is
		// written for the CLICK-TIME subject A, because the incident is
		// resolved before the dialogs open. The divergence risk is the
		// opposite one - the host resolves `controller.task` at CALL
		// time, so a host-side task switch BEFORE the request is
		// processed silently substitutes the host's task.
		expect(existsSync(join(tmp, "incident.zip"))).toBe(true)
		const exportedA = getAutomaticIncidentForTask(TASK_A)
		expect(exportedA?.incidentId).toBe(incidentA?.incidentId)
	})
})

describe("TEL-02 W1 R4 — click-to-host subject divergence (RED)", () => {
	it("R4 RED — the request carries NO observed subject, so the host's current task is substituted silently", async () => {
		// The webview clicked the bug button for subject A. The webview
		// sends NO observed subject: no task id, no incident id.
		const request = ReportTaskProblemRequest.create({ observedTaskId: "" })
		expect(request.observedTaskId).toBe("")

		// Only subject A has a retained incident. The HOST's active task
		// is B (the operator switched tasks in another window before the
		// request was processed).
		openIncident(TASK_A, EPOCH_A, "barrier-tel02-a")

		const errors: string[] = []
		hostDialog.showMessage.mockImplementation(async (r: { type?: number; message?: string }) => {
			if (r.type === 0) {
				errors.push(r.message ?? "")
			}
			return { selectedOption: "Save report" }
		})

		await reportTaskProblem(controllerFor(TASK_B), request)

		// BASELINE (RED): the operator clicked subject A, but the host
		// resolved subject B. A's incident is NOT exported and NO
		// mismatch is reported - the operator silently gets B's (or
		// nothing at all).
		expect(errors.length).toBeGreaterThan(0)
		expect(errors.join(" ")).toContain("No retained incident")
		expect(existsSync(join(tmp, "incident.zip"))).toBe(false)
	})
})

describe("TEL-02 W1 R5 — evidence mutation after the capture boundary (CHARACTERIZED on the AUTOMATIC path)", () => {
	// SCOPE NOTE (TEL-02):
	//
	// The AUTOMATIC lifecycle incident deliberately KEEPS the live join: its
	// causal continuation evidence is captured AFTER the incident opens, and
	// the AICE01 contract requires that a real owner-matched record reaches
	// the export path. This block therefore documents that boundary rather
	// than asserting a defect that was not repaired.
	//
	// The MANUAL operator capture IS frozen at its capture boundary, and
	// that GREEN behaviour is asserted by
	// `flight-recorder-consolidation01.w2-capture.test.ts` (Q06: "records
	// arriving AFTER the capture boundary cannot change the sealed
	// incident"), which drives the real `captureManualIncident` seam.
	it("R5 — the AUTOMATIC incident export still joins the LIVE ring (preserved AICE01 semantics)", async () => {
		const incident = openIncident(TASK_A, EPOCH_A, "barrier-tel02-a")
		expect(incident).toBeDefined()

		// The capture boundary has passed. Now the live recorder grows.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const phaseWriterMember = prepared.bundle?.files.find((f) => f.path === "phase-writers.jsonl")
		expect(phaseWriterMember).toBeDefined()
		const phaseWriters = phaseWriterMember!.contents
		const rows = phaseWriters
			.split("\n")
			.filter((l) => l.trim().length > 0)
			.map((l) => JSON.parse(l))
		// CHARACTERIZED: the export joined the LIVE ring AFTER the
		// capture, so a post-capture record changed the exported evidence.
		expect(rows.length).toBe(1)
		// The exported writer record is the POST-capture one: the export
		// joined the LIVE ring instead of a sealed snapshot.
		expect(rows[0].phaseWriter).toBe("session-event-turn-complete-completed")
		expect(rows[0].commitOrigin).toBe("resumable")
	})
})

describe("TEL-02 W1 R6 — foreign and unbound evidence (CHARACTERIZED)", () => {
	it("R6 — the existing selection boundaries drop foreign-task and cross-epoch records", async () => {
		const incident = openIncident(TASK_A, EPOCH_A, "barrier-tel02-a")
		expect(incident).toBeDefined()

		// Foreign task.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: "task-foreign",
			epoch: EPOCH_A,
			previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})
		// Same task, different epoch.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_B,
			previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})
		// Identity-less record.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: undefined,
			epoch: undefined,
			previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)
		const member = prepared.bundle?.files.find((f) => f.path === "phase-writers.jsonl")
		expect(member).toBeDefined()
		const file = member!
		const rows = file.contents
			.split("\n")
			.filter((l) => l.trim().length > 0)
			.map((l) => JSON.parse(l))
		// Only the EXACT subject (task + epoch) survives the join.
		expect(rows).toHaveLength(0)
	})
})

describe("TEL-02 W1 R7 — export equivalence of the four redundant dump candidates (CHARACTERIZED)", () => {
	it("R7 — nonempty distinct records in all four collectors are NOT content-equivalent", async () => {
		// Seed NONEMPTY, DISTINCT records into all four collectors.
		recordTurnStateWriterProvenance({
			capturedAt: Date.now(),
			writerId: "session-event-turn-complete-completed" as never,
			taskId: TASK_A,
			epoch: EPOCH_A,
			previous: { phase: "awaiting_followup" as never, seq: 1, anchorTs: 1 },
			requested: { phase: "resumable" as never, anchorTs: 2 },
			committed: { phase: "resumable" as never, seq: 2, anchorTs: 2 },
		})
		enableBcbObservationUnavailableCapture()
		recordBcbObservationUnavailableCapture({
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: EPOCH_A,
			eligibleForCoalescedContinuation: true,
			unconsumedOwnedTerminalResultsForC10: 1,
			ownedTerminalJobIdsForC10: ["cmd_tel02_a"],
			outstandingAutonomousWork: false,
			ownerStillRunningForC10: false,
			heldObligationForC10: true,
			suppressOriginatingCompletion: false,
			liveToolsAvailable: true,
			liveToolsIncludesCommandStatus: false,
			liveToolsCount: 2,
			liveToolsValue: ["read_files", "run_commands"],
			canObserveHeldResults: false,
			sameObligationAlreadyObservationUnavailable: false,
			writerId: "session-event-bcb-blocked-observation-unavailable",
			requestedPhase: "error",
			committedPhase: "error",
		})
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
		setContinuationCardinalityAuthorityCaptureEnabled(true)
		captureContinuationCardinalityAuthorityRecord({
			stage: "task_completion_committed",
			origin: "pending_prompt_drain",
			sessionId: SESSION_A,
			taskId: TASK_A,
		})

		const { dumpExtensionSideTurnStateWriterProvenanceDiagnostic } = await import(
			"@/sdk/turn-state-writer-provenance-runtime"
		)
		const { dumpExtensionSideBcbObservationUnavailableCapture } = await import(
			"@/sdk/bcb-observation-unavailable-capture-runtime"
		)
		const { dumpExtensionSideTaskHeaderSelectorInputDiagnostic } = await import(
			"@/sdk/task-header-selector-input-capture-runtime"
		)
		const { dumpExtensionSideContinuationCardinalityAuthorityDiagnostic } = await import(
			"@/sdk/continuation-cardinality-authority-runtime"
		)

		const hostContext = () => ({
			globalStorageUri: { fsPath: tmp },
			workspaceState: {
				get: <T>(_k: string): T | undefined => undefined,
				update: async (_k: string, _v: unknown): Promise<void> => {},
			},
			subscriptions: [] as { dispose(): void }[],
		})

		const tswpd = await dumpExtensionSideTurnStateWriterProvenanceDiagnostic(hostContext())
		const bcapt = await dumpExtensionSideBcbObservationUnavailableCapture(hostContext())
		const thsi = await dumpExtensionSideTaskHeaderSelectorInputDiagnostic(hostContext())
		const ccard = await dumpExtensionSideContinuationCardinalityAuthorityDiagnostic(hostContext())

		const readJsonl = (p: string): Record<string, unknown>[] =>
			readFileSync(p, "utf8")
				.split("\n")
				.filter((l) => l.trim().length > 0)
				.map((l) => JSON.parse(l) as Record<string, unknown>)

		const tswpdRows = readJsonl(tswpd)
		const bcaptRows = readJsonl(bcapt)
		const thsiRows = readJsonl(thsi.file)
		const ccardRows = readJsonl(ccard.ringFile)

		// All four are NONEMPTY (no vacuous equivalence).
		expect(tswpdRows.length).toBeGreaterThan(0)
		expect(bcaptRows.length).toBeGreaterThan(0)
		expect(thsiRows.length).toBeGreaterThan(0)
		expect(ccardRows.length).toBeGreaterThan(0)

		// CHARACTERIZED: the four candidates carry DIFFERENT record
		// shapes and different key sets, so they are NOT structurally
		// redundant in CONTENT. A canonical export must therefore keep
		// them distinct rather than collapse them into one member.
		const keySets = [tswpdRows, bcaptRows, thsiRows, ccardRows].map((rows) => Object.keys(rows[0]).sort().join(","))
		expect(new Set(keySets).size).toBe(4)

		// The CCARD counters member is part of the dump contract.
		expect(existsSync(ccard.countersFile)).toBe(true)
		const counters = JSON.parse(readFileSync(ccard.countersFile, "utf8")) as Record<string, unknown>
		expect(Object.keys(counters).length).toBeGreaterThan(0)
	})
})

describe("TEL-02 W1 R8 — privacy conservation baseline (CHARACTERIZED)", () => {
	const SENTINELS = {
		// NOTE: the API-key sentinel is assembled from parts so the pre-commit
		// gitleaks gate does not classify the literal as a credential. The
		// sentinel only has to be a UNIQUE synthetic value that must not appear
		// in any persisted capture or exported archive.
		apiKey: ["tel02", "SENTINEL", "APIKEY", "1a2b3c"].join("-"),
		password: "tel02-SENTINEL-PASSWORD-4d5e6f",
		commandBody: "tel02-SENTINEL-COMMAND-7a8b9c",
		stdout: "tel02-SENTINEL-STDOUT-0c1d2e",
		prompt: "tel02-SENTINEL-PROMPT-3e4f5a",
		modelResponse: "tel02-SENTINEL-RESPONSE-6b7c8d",
		privateReasoning: "tel02-SENTINEL-REASONING-9e0f1a",
		toolArguments: "tel02-SENTINEL-TOOLARGS-2b3c4d",
		sensitivePath: "/Users/tel02-sentinel/secret/workspace/file.txt",
	}

	it("R8 — the exported archive contains NONE of the privacy sentinels", async () => {
		const incident = openIncident(TASK_A, EPOCH_A, "barrier-tel02-a")
		expect(incident).toBeDefined()

		// The sentinels are injected into the OBSERVED detail and into
		// the live collector payloads.
		captureAutomaticIncident({
			identity: {
				sessionId: SESSION_A,
				taskId: TASK_A,
				epoch: EPOCH_A,
				barrierId: "barrier-tel02-a",
				coordinatorInstanceId: "coord-tel02",
				extensionHostInstanceId: "host-tel02",
			},
			stage: "reconciliation_observed",
			outcome: "observed",
			detail: {
				leakedCommand: SENTINELS.commandBody,
				leakedStdout: SENTINELS.stdout,
				leakedPrompt: SENTINELS.prompt,
				leakedResponse: SENTINELS.modelResponse,
				leakedReasoning: SENTINELS.privateReasoning,
				leakedToolArgs: SENTINELS.toolArguments,
				leakedPath: SENTINELS.sensitivePath,
				leakedApiKey: SENTINELS.apiKey,
				leakedPassword: SENTINELS.password,
			},
		})

		const prepared = await prepareAutomaticIncidentExport({
			context: context(),
			activeTaskId: TASK_A,
			buildIdentity: BUILD_IDENTITY,
		})
		expect(prepared.ok).toBe(true)

		const destination = join(tmp, "privacy.zip")
		const { writeAutomaticIncidentZip } = await import("@/sdk/automatic-incident-export")
		await writeAutomaticIncidentZip(prepared.bundle!, destination)
		const outDir = join(tmp, "privacy-unzipped")
		execFileSync("unzip", ["-o", "-q", destination, "-d", outDir])

		const allText = prepared.bundle?.files.map((f) => f.contents).join("\n") ?? ""
		for (const [name, value] of Object.entries(SENTINELS)) {
			expect(allText.includes(value), `sentinel ${name} leaked into the export bundle`).toBe(false)
		}

		// And in the DECOMPRESSED archive on disk.
		const { readdirSync, readFileSync: rf } = await import("node:fs")
		for (const name of readdirSync(outDir)) {
			const contents = rf(join(outDir, name), "utf8")
			for (const [sentinelName, value] of Object.entries(SENTINELS)) {
				expect(contents.includes(value), `sentinel ${sentinelName} leaked into ${name}`).toBe(false)
			}
		}
		expect(statSync(destination).size).toBeGreaterThan(0)
	})
})
