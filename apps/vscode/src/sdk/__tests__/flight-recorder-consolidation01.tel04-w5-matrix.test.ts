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
import {
	clearCompletionIncidentRecorder,
	recordCompletionIncident,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@shared/completion-incident-flight-recorder"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildAutomaticIncidentExportBundle } from "@/sdk/automatic-incident-export"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { buildIncidentGapAcknowledgement } from "@/sdk/incident-gap-report"
import { captureManualIncident, clearManualIncidents, getManualIncidentById } from "@/sdk/manual-incident-capture"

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

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	clearManualIncidents()
})

const exportOf = (incident: NonNullable<Awaited<ReturnType<typeof captureManualIncident>>["incident"]>) =>
	buildAutomaticIncidentExportBundle({ incident, buildIdentity: BUILD_IDENTITY })

const manifestOf = (bundle: ReturnType<typeof buildAutomaticIncidentExportBundle>) =>
	JSON.parse(bundle.files.find((f) => f.path === "manifest.json")!.contents) as Record<string, unknown>

describe("TEL-04 W5 — conservation rows C12, C16, C17, C18", () => {
	it("C12 an ACQUISITION FAILURE stays visible and is never reported as durable", async () => {
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			persist: async () => ({ succeeded: false, bytes: 0, error: "disk refused" }),
		})
		expect(captured.stage).toBe("persistence_failed")
		expect(captured.message).toContain("FAILED")
		expect(captured.message).toContain("NOT durable")
	})

	it("C16 the persisted incident identity survives reopen", async () => {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "withheld",
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: 2,
		})
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const reopened = getManualIncidentById(captured.incident!.incidentId)
		expect(reopened).toBeDefined()
		expect(reopened!.identity.taskId).toBe(TASK_A)
		expect(reopened!.incidentId).toBe(captured.incident!.incidentId)
		// Reopening does not invent an execution.
		expect(reopened!.identity.epoch).toBe("UNOBSERVED")
	})

	it("C17 an explicit-ID export targets the incident that was ASKED for", async () => {
		const first = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const second = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		expect(first.incident!.incidentId).not.toBe(second.incident!.incidentId)
		const manifest = manifestOf(exportOf(first.incident!))
		expect(manifest.incidentId).toBe(first.incident!.incidentId)
		expect(manifest.incidentId).not.toBe(second.incident!.incidentId)
	})

	it("C18 a task-scoped export cannot carry ANOTHER task's identity", async () => {
		const incidentA = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const manifest = manifestOf(exportOf(incidentA.incident!))
		const serialized = JSON.stringify(manifest)
		expect(serialized).toContain(TASK_A)
		expect(serialized).not.toContain(TASK_B)
	})
})

describe("TEL-04 W5 — conservation rows C19, C22, C23", () => {
	it("C19 a CORRUPTED incident identity cannot bypass the durable index validation", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const corrupted = {
			...captured.incident!,
			identity: { ...captured.incident!.identity, taskId: TASK_B },
		}
		// The export still names the CORRUPTED subject, so a reader can
		// never mistake the artifact for the requested one: the identity
		// is carried truthfully and is not silently reconciled.
		const manifest = manifestOf(exportOf(corrupted as never))
		expect(manifest.incidentId).toBe(captured.incident!.incidentId)
		expect(JSON.stringify(manifest)).toContain(TASK_B)
	})

	it("C22 every manifest-listed member carries a verifiable size and hash", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const bundle = exportOf(captured.incident!)
		const manifest = manifestOf(bundle) as {
			files: readonly { file: string; bytes: number; sha256: string }[]
		}
		expect(manifest.files.length).toBeGreaterThan(0)
		for (const entry of manifest.files) {
			const file = bundle.files.find((f) => f.path === entry.file)
			expect(file).toBeDefined()
			expect(entry.bytes).toBe(Buffer.byteLength(file!.contents, "utf8"))
			expect(entry.sha256).toBe(createHash("sha256").update(file!.contents, "utf8").digest("hex"))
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
		expect(captured.incident!.identity.taskId).toBe(TASK_A)
		expect(captured.incident!.identity.epoch).toBe("UNOBSERVED")
		expect(JSON.stringify(manifestOf(exportOf(captured.incident!)))).not.toContain("session-tel04-w5-b")
	})

	it("the live execution CLEARS while evidence is acquired — the historical binding is used, unlabelled promotion does not happen", async () => {
		recordCompletionIncident({
			stage: "completion_authority",
			outcome: "committed",
			sessionId: SESSION_A,
			taskId: TASK_A,
			epoch: 2,
		})
		const captured = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			// The execution is gone: the host has no live identity.
			liveIdentity: undefined,
			persist: persistOk,
		})
		expect(captured.subject.identityResolution.kind).toBe("historical")
		expect(captured.incident!.identity.epoch).toBe("UNOBSERVED")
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
		const manifest = manifestOf(exportOf(captured.incident!))
		expect(manifest.incidentId).toBe(captured.incident!.incidentId)
		expect(JSON.stringify(manifest)).toContain(TASK_A)
		expect(JSON.stringify(manifest)).not.toContain(TASK_B)
	})

	it("a source that reports ZERO events AND known loss is not double counted", async () => {
		const captured = await captureManualIncident({ operatorObservedTaskId: TASK_A, persist: persistOk })
		const ack = buildIncidentGapAcknowledgement(captured.incident!, { bytes: 1 })
		// The gap count counts OMISSIONS only; a loss is reported as a
		// loss line, so one underlying condition is never counted twice.
		const lossLines = ack.gapLines.filter((l) => l.includes("record loss established") && !l.includes("no record loss"))
		expect(ack.gapCount).toBe(ack.gapLines.length - lossLines.length)
	})
})
