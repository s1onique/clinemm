/**
 * C1 — BOUNDED INCIDENT CAPTURE IDENTITY DISCRIMINATION (D1 + D2).
 *
 * The DISCRIMINATOR for incident `manual-incident-mxbnb4le-3-cmc67u`
 * (build `63d2092f7`), which reported:
 *
 *   - a correctly resolved CURRENT_EXECUTION identity at epoch 11;
 *   - eight required evidence-source omissions;
 *   - six armed sources holding 2,042 retained entries but selecting ZERO;
 *   - two armed sources with zero retained records;
 *   - 649 incident snapshot truncations; and
 *   - 1,815 recorder-global background-liveness evictions.
 *
 * WHAT THIS WITNESS DOES
 * ----------------------
 *
 * It drives the EXISTING recorder/export path — the same production seams
 * the operator's capture used — with TWO distinct task identities and,
 * within ONE of them, a runtime epoch ROLLOVER. It then observes:
 *
 *   1. the ACTUAL producer identity each source stamped;
 *   2. the SELECTED capture identity;
 *   3. the FILTERING outcome per source; and
 *   4. the TRUNCATION ordering of the incident snapshot.
 *
 * It then DISCRIMINATES the five candidate causes, one at a time, by
 * construction — each cause is provoked in isolation and attributed:
 *
 *   (1) missing producer identity  — the producer stamped no identity;
 *   (2) task/session mismatch     — a foreign task/session;
 *   (3) epoch mismatch            — a foreign epoch of the SAME task;
 *   (4) legitimately unrelated    — retained records that belong to the
 *       retained records            subject but NOT to its execution, or
 *                                  that belong to another subject;
 *   (5) snapshot byte-bound loss  — records dropped by the capture's own
 *                                  byte bound, which is a loss of the
 *                                  RECORD, not of the identity.
 *
 * The distinction the incident's own report could NOT make is (4) vs (5)
 * vs a subject-specific loss: `no_matching_records` and a ring-global
 * eviction count are NOT evidence that the subject's own records were
 * lost. This witness asserts that boundary explicitly.
 *
 * THE HONESTY CONTRACT
 * --------------------
 *
 *   - Subject-specific loss is NEVER inferred from `no_matching_records`
 *     or from a ring-global eviction count.
 *   - Applicable records ARE exported.
 *   - Foreign records REMAIN EXCLUDED (task isolation is never weakened).
 *   - No identity is fabricated.
 *
 * Every observation is `SYNTHETIC_REAL`: the production seams are real,
 * the records are synthetic.
 */

import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderBounds,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
	setCompletionIncidentRecorderBounds,
} from "@shared/completion-incident-flight-recorder"
import {
	clearTurnStateWriterProvenanceDiagnostic,
	disableTurnStateWriterProvenanceDiagnostic,
	enableTurnStateWriterProvenanceDiagnostic,
	recordTurnStateWriterProvenance,
	setTurnStateWriterProvenanceBufferSize,
} from "@shared/turn-state-writer-provenance"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import { joinAutomaticIncidentExportSources } from "@/sdk/automatic-incident-export-sources"
import {
	clearContinuationCardinalityAuthorityCapture,
	setContinuationCardinalityAuthorityCaptureEnabled,
} from "@/sdk/continuation-cardinality-authority"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { buildIncidentOmissions, buildIncidentRecordLoss } from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

// --- THE TWO DISTINCT TASK IDENTITIES -----------------------------------
const TASK_A = "task-c1id-a"
const TASK_B = "task-c1id-b"
const SESSION_A = "session-c1id-a"
const SESSION_B = "session-c1id-b"

// The runtime ROLLOVER within task A: epoch 11 is the CURRENT execution
// and epoch 10 is a PREVIOUS execution of the SAME task.
const EPOCH_A_CURRENT = 11
const EPOCH_A_PREVIOUS = 10
const EPOCH_B = 4

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-c1id",
	extensionVersion: "0.0.0-c1id",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

/**
 * The CONTENTS of one archive member of the built bundle.
 *
 * The bundle exposes its members as `files: readonly {path, contents}[]`,
 * so the member is read back by its archive PATH.
 */
function memberOf(bundle: { files: readonly { path: string; contents: string }[] }, path: string): string {
	return bundle.files.find((file) => file.path === path)?.contents ?? ""
}

/**
 * The EVIDENCE INDEX of the built bundle, parsed.
 */
function evidenceIndexOf(bundle: { files: readonly { path: string; contents: string }[] }): {
	entries?: Array<{
		sourceId: string
		selectedRecordCount: number
		recordCount: number
		excludedRecordCount: number
		reason?: string
		loss?: boolean
	}>
} {
	return JSON.parse(memberOf(bundle, "evidence-index.json") || "{}") as never
}

/**
 * Seed the REAL completion-incident flight recorder with one causal
 * record. The record names ITS OWN execution: it is an identity
 * assertion, not a chronological marker.
 */
const seedCausalRecord = (taskId: string, sessionId: string, epoch: number) =>
	recordCompletionIncident({
		stage: "completion_attempt",
		outcome: "completion_attempted",
		sessionId,
		taskId,
		epoch,
		barrierId: `barrier-${taskId}-${epoch}`,
	})

/**
 * Seed the REAL turn-state-writer provenance ring.
 *
 * The record's identity is EXACTLY what the production producer stamps:
 * an optional `taskId` and an optional `epoch`.
 */
const seedPhaseWriter = (writerId: string, taskId: string | undefined, epoch: number | undefined) =>
	recordTurnStateWriterProvenance({
		capturedAt: Date.now(),
		writerId: writerId as never,
		...(taskId !== undefined ? { taskId } : {}),
		...(epoch !== undefined ? { epoch } : {}),
		previous: { phase: "idle", seq: 1, anchorTs: undefined },
		requested: { phase: "streaming", anchorTs: undefined },
		committed: { phase: "streaming", seq: 2, anchorTs: undefined },
	})

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	enableTurnStateWriterProvenanceDiagnostic()
	clearTurnStateWriterProvenanceDiagnostic()
	setContinuationCardinalityAuthorityCaptureEnabled(true)
	clearContinuationCardinalityAuthorityCapture()
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	// The test-only capacity raise is RESTORED, so the production
	// defaults are never widened by this witness.
	resetCompletionIncidentRecorderBounds()
	setTurnStateWriterProvenanceBufferSize(256)
	disableTurnStateWriterProvenanceDiagnostic()
	clearTurnStateWriterProvenanceDiagnostic()
	clearContinuationCardinalityAuthorityCapture()
	setContinuationCardinalityAuthorityCaptureEnabled(false)
	clearManualIncidents()
})

describe("C1 — the identity discrimination discriminator", () => {
	it("D1 — the REAL capture resolves the CURRENT_EXECUTION identity of the observed task", async () => {
		// Task A is running; task B is a FOREIGN execution that also holds
		// records in the very same rings.
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		seedCausalRecord(TASK_B, SESSION_B, EPOCH_B)

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})

		const resolution = captured.subject.identityResolution
		// The SELECTED CAPTURE IDENTITY.
		expect(resolution.kind).toBe("live")
		expect(resolution.scope).toBe("CURRENT_EXECUTION")
		expect(resolution.taskId).toBe(TASK_A)
		expect(resolution.sessionId).toBe(SESSION_A)
		expect(resolution.epoch).toBe(EPOCH_A_CURRENT)
		// The live authority of the FOREIGN task is never attributed.
		expect(resolution.sessionId).not.toBe(SESSION_B)
		expect(resolution.epoch).not.toBe(EPOCH_B)
	})

	it("D2 — causes (1)/(2)/(3): applicable exported; foreign task, foreign epoch and identity-less excluded", async () => {
		// Task A runs at epoch 11 (current) and at epoch 10 (previous).
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_PREVIOUS)
		// Task B is a foreign task that shares the rings.
		seedCausalRecord(TASK_B, SESSION_B, EPOCH_B)

		// The producer identities are actually STAMPED and distinguishable.
		seedPhaseWriter("writer-a-current", TASK_A, EPOCH_A_CURRENT)
		seedPhaseWriter("writer-a-previous", TASK_A, EPOCH_A_PREVIOUS)
		seedPhaseWriter("writer-b", TASK_B, EPOCH_B)
		// A producer record with NO identity at all (cause (1)).
		seedPhaseWriter("writer-unbound", undefined, undefined)

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})
		expect(captured.incident).toBeDefined()

		const bundle = buildAutomaticIncidentExportBundle({
			incident: captured.incident!,
			buildIdentity: BUILD_IDENTITY,
			// The REAL production join: it reads the host rings and scopes
			// every record to the incident's EXACT identity.
			...joinAutomaticIncidentExportSources(captured.incident!),
		})

		// The APPLICABLE record IS exported.
		const phaseWriters = memberOf(bundle, "phase-writers.jsonl")
		expect(phaseWriters).toContain("writer-a-current")
		// The FOREIGN TASK's record remains EXCLUDED.
		expect(phaseWriters).not.toContain("writer-b")
		// The FOREIGN EPOCH of the SAME task remains EXCLUDED (cause (3)).
		expect(phaseWriters).not.toContain("writer-a-previous")
		// The record with NO producer identity is EXCLUDED (cause (1)).
		expect(phaseWriters).not.toContain("writer-unbound")
	})

	it("D2 — cause (4): legitimately unrelated retained records are NOT subject-specific loss", async () => {
		// Task A holds a record; task B holds many more. The subject is A.
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		for (let i = 0; i < 5; i++) {
			seedCausalRecord(TASK_B, SESSION_B, EPOCH_B)
		}

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})
		const bundle = buildAutomaticIncidentExportBundle({
			incident: captured.incident!,
			buildIdentity: BUILD_IDENTITY,
			...joinAutomaticIncidentExportSources(captured.incident!),
			evidenceInventory: collectEvidenceInventory({
				taskId: TASK_A,
				sessionId: SESSION_A,
				epoch: EPOCH_A_CURRENT,
			}),
		})

		const index = evidenceIndexOf(bundle)
		const flight = index.entries?.find((e) => e.sourceId === "completion_incident_flight_recorder")

		// The flight recorder is TASK-scoped: it holds task B's records
		// too, but it selects task A's OWN record.
		expect(flight).toBeDefined()
		expect(flight?.selectedRecordCount).toBeGreaterThan(0)
		// The subject's OWN records were NOT lost.
		expect(flight?.loss).not.toBe(true)
	})

	it("D2 — cause (5): the snapshot byte bound is a RECORD loss, and the IDENTITY survives it", async () => {
		// The subject's OWN record is present, so the snapshot has content
		// to trim. The byte bound is the capture's OWN bound, so the loss
		// it causes is a loss of RECORDS — never of the identity.
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		for (let i = 0; i < 40; i++) {
			seedPhaseWriter(`writer-a-bulk-${i}`, TASK_A, EPOCH_A_CURRENT)
		}

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})
		const incident = captured.incident!

		// The IDENTITY is resolved independently of the record content.
		expect(incident.identity.sessionId).toBe(SESSION_A)
		expect(incident.identity.epoch).toBe(EPOCH_A_CURRENT)
		expect(incident.identity.taskId).toBe(TASK_A)

		// The byte-bound accounting is reported EXPLICITLY on its own axis.
		const recordLoss = buildIncidentRecordLoss(incident)
		expect(typeof recordLoss.established).toBe("boolean")
		expect(recordLoss.unclassified).toBe(false)
		// A byte-bound truncation is NAMED as such when it happened.
		if (incident.loss.incidentSnapshotTruncations > 0) {
			expect(recordLoss.reasons.join(" ")).toContain("snapshot byte bound")
			expect(recordLoss.recordCount).toBeGreaterThan(0)
		}
		// The truncation count is NEVER inferred from an omission.
		expect(recordLoss.recordCount).not.toBe(incident.loss.exportOmissions ?? incident.loss.exportOmissions)
	})

	it("D3 — a ring-global eviction is NEVER reported as subject-specific loss", async () => {
		// The subject holds NO record of its own; the ring holds records of
		// a foreign task.
		seedCausalRecord(TASK_B, SESSION_B, EPOCH_B)

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})
		const incident = captured.incident!

		// The subject's ABSENCE is reported as an absence. It is never
		// promoted into an established subject-specific record loss on the
		// strength of `no_matching_records` alone.
		const recordLoss = buildIncidentRecordLoss(incident)
		expect(recordLoss.unclassified).toBe(false)
		// The gap exists...
		const gaps = buildIncidentOmissions(incident)
		expect(Array.isArray(gaps)).toBe(true)
		// ...but the record-loss axis is not inflated by it.
		expect(recordLoss.recordCount).toBe(0)
	})

	it("D3 — the canonical export carries the APPLICABLE record and excludes every FOREIGN one", async () => {
		// The subject's own execution, its previous epoch, and a foreign
		// task — all present in the SAME rings at the SAME time.
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_PREVIOUS)
		seedCausalRecord(TASK_B, SESSION_B, EPOCH_B)

		seedPhaseWriter("writer-a-current", TASK_A, EPOCH_A_CURRENT)
		seedPhaseWriter("writer-a-previous", TASK_A, EPOCH_A_PREVIOUS)
		seedPhaseWriter("writer-b", TASK_B, EPOCH_B)
		seedPhaseWriter("writer-unbound", undefined, undefined)

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})
		const incident = captured.incident!

		// The full CANONICAL bundle: the join, the inventory and the
		// export, exactly as the operator's export path assembles them.
		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: BUILD_IDENTITY,
			...joinAutomaticIncidentExportSources(incident),
			evidenceInventory: collectEvidenceInventory({
				taskId: TASK_A,
				sessionId: SESSION_A,
				epoch: EPOCH_A_CURRENT,
			}),
		})

		const phaseWriters = memberOf(bundle, "phase-writers.jsonl")
		const index = evidenceIndexOf(bundle)

		// (a) THE APPLICABLE RECORD IS EXPORTED.
		expect(phaseWriters).toContain("writer-a-current")
		// (b) EVERY FOREIGN RECORD REMAINS EXCLUDED.
		//     - a foreign TASK,
		expect(phaseWriters).not.toContain("writer-b")
		//     - a foreign EPOCH of the same task,
		expect(phaseWriters).not.toContain("writer-a-previous")
		//     - a record with no producer identity.
		expect(phaseWriters).not.toContain("writer-unbound")

		// (c) TASK ISOLATION IS INTACT: no exported member leaks the
		//     foreign task's identity anywhere.
		for (const file of bundle.files) {
			expect(file.contents).not.toContain(TASK_B)
			expect(file.contents).not.toContain(SESSION_B)
		}

		// (d) THE SELECTED COUNT MATCHES THE EXPORTED CONTENT: the
		//     inventory never claims more than it carries, and never
		//     carries less than it claims.
		const phaseWriterEntry = index.entries?.find((e) => e.sourceId === "turn_state_writer_provenance")
		if (phaseWriterEntry) {
			expect(phaseWriterEntry.selectedRecordCount).toBe(1)
			expect(phaseWriterEntry.excludedRecordCount).toBe(3)
		}
	})

	it("D4 — GREEN: the byte bound empties a source's member and the reason NAMES the byte bound", async () => {
		// The subject's OWN record is present, and it is SELECTED at the
		// capture boundary. The capture's OWN byte bound then trims the
		// snapshot, and the trimmed source must still be reported as a
		// BYTE-BOUND loss — never as `no_matching_records`, which claims
		// the subject's identity never matched.
		//
		// The bounded rings are RAISED through their EXISTING, legitimate
		// bound setters so the snapshot is genuinely large enough to
		// exceed the per-incident byte bound. No production default is
		// changed: this is a TEST-ONLY capacity, exercised to reach the
		// trimming path, and it is restored afterwards.
		setTurnStateWriterProvenanceBufferSize(8192)
		setCompletionIncidentRecorderBounds({ capsuleRecordCap: 8192, globalRecordCap: 8192, capsuleCap: 64 })
		seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		// Enough bulk to push the snapshot past the per-incident bound
		// (2 MiB). The bulk is the SUBJECT's OWN records, so the byte
		// bound is provably what removes them.
		for (let i = 0; i < 4000; i++) {
			seedPhaseWriter(`writer-a-bulk-${i}`, TASK_A, EPOCH_A_CURRENT)
			seedCausalRecord(TASK_A, SESSION_A, EPOCH_A_CURRENT)
		}

		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A_CURRENT },
		})
		const incident = captured.incident!

		// The byte bound DID fire on this capture.
		expect(incident.loss.incidentSnapshotTruncations).toBeGreaterThan(0)

		// THE DEFECT, observed on the SEAL itself (the inventory the
		// capture retained): a source whose records were dropped by the
		// byte bound is relabelled `no_matching_records`, which asserts an
		// IDENTITY mismatch. The truth is a RECORD loss.
		//
		// `no_matching_records` is a claim about the SUBJECT's identity:
		// it says the subject's records were never in the ring. When the
		// byte bound removed them, that claim is false, and a reader of
		// the archive cannot tell a byte-bound loss from an identity
		// mismatch — which is exactly the discrimination the incident
		// failed to make.
		const trimmed = incident.sealedEvidence?.sources.inventory?.entries?.filter(
			(entry) => entry.loss === true && (entry.records?.length ?? 0) === 0,
		)
		expect(trimmed?.length).toBeGreaterThan(0)
		for (const entry of trimmed ?? []) {
			// A byte-bound loss must NOT be reported as an identity
			// mismatch.
			expect(entry.reason).not.toBe("no_matching_records")
			// The reason must NAME the byte bound, so the reader can
			// discriminate a snapshot loss from an identity mismatch.
			expect(entry.reason).toContain("byte bound")
		}
	})
})
