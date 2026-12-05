/**
 * ACT-CLINEMM-TEL-04-INCIDENT-CAPTURE-INTEGRITY-01-CORRECTION-01 (W0).
 *
 * The RED reproduction of the three LOAD-BEARING defects the correction
 * review named. Each witness drives a REAL production seam:
 *
 *   D1  `captureManualIncident` -> `sealIncidentEvidence` ->
 *       `captureEvidenceInventory` -> `getModelBehaviorTraceRecords`
 *       (the integrated identity -> acquisition path).
 *   D2  `buildIncidentGapAcknowledgement` over a RETAINED incident that
 *       carries ACTUAL record loss (the acknowledgement seam).
 *   D3  `resolveManualIncidentIdentity` (the single historical identity
 *       authority).
 *
 * D1. A manual capture RESOLVES the live execution identity and writes
 *     it into `incident.identity`, then SEALS evidence against a subject
 *     whose session is `operatorObservedSessionId ?? hostResolvedSessionId`
 *     - NEVER the session the validated live authority established. The
 *     sealed subject therefore has no session, the model-behavior trace
 *     (a production-shaped session-only record set) selects NOTHING, and
 *     the retained inventory asserts `selectedRecordCount: 0` for an
 *     execution the host had just proven.
 *
 * D2. The acknowledgement is derived from OMISSIONS only. ACTUAL record
 *     loss (`loss.incidentSnapshotTruncations`, the legacy eviction
 *     counters, a per-source `loss` flag) is never consulted, so an
 *     incident with demonstrated loss and zero omissions is announced
 *     as a clean `Capture retained (id).`.
 *
 * D3. `distinctExecutions()` keys on `sessionId|epoch` and keeps the
 *     FIRST candidate per key, so two candidates for ONE execution that
 *     disagree on the coordinator resolve to whichever was supplied
 *     first: the resolved identity is ORDER-DEPENDENT.
 *
 * Source-seam witnesses. This is NOT a live dogfood qualification.
 */

import { mkdtemp, rm } from "node:fs/promises"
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
import { persistAutomaticIncident, restoreAutomaticIncidents } from "@/sdk/automatic-incident-persistence"
import { buildIncidentCaptureCoverage, buildIncidentGapAcknowledgement, buildIncidentGapReport } from "@/sdk/incident-gap-report"
import type { SealedEvidenceSourceEntry } from "@/sdk/incident-sealed-evidence"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { type ManualIncidentIdentityCandidate, resolveManualIncidentIdentity } from "@/sdk/manual-incident-identity"
import {
	_resetModelBehaviorTrace,
	recordModelBehaviorTrace,
	setModelBehaviorTraceEnabled,
} from "@/sdk/model-behavior-trace-runtime"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

const TASK_A = "task-tel04-c1-a"
const SESSION_A = "session-tel04-c1-a"
const SESSION_FOREIGN = "session-tel04-c1-foreign"
const EPOCH_A = 2

/** Seed a model-behavior record EXACTLY as the SDK producer does: session, no task. */
const seedProductionShapedRecord = (sessionId: string): void => {
	recordModelBehaviorTrace("model_request_start", { sessionId, payload: { toolCount: 1 } })
}

const requireDefined = <T>(value: T | undefined, what: string): T => {
	if (value === undefined) {
		throw new Error(`expected ${what} to be defined`)
	}
	return value
}

type ManualIncident = NonNullable<Awaited<ReturnType<typeof captureManualIncident>>["incident"]>

const modelBehaviorEntry = (incident: ManualIncident) =>
	incident.sealedEvidence?.sources.inventory?.entries.find((e) => e.sourceId === "model_behavior_trace")

/** Build one controlled canonical inventory entry for the coverage matrix. */
const source = (overrides: Partial<SealedEvidenceSourceEntry> & { readonly sourceId: string }): SealedEvidenceSourceEntry => ({
	membership: "canonical",
	armed: true,
	availability: "ENABLED_NO_EVENTS",
	identityScope: "TASK_SCOPED",
	acquiredAt: "2026-01-01T00:00:00.000Z",
	recordCount: 0,
	selectedRecordCount: 0,
	excludedRecordCount: 0,
	loss: false,
	...overrides,
})

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(true)
	clearManualIncidents()
})

afterEach(() => {
	clearCompletionIncidentRecorder()
	resetCompletionIncidentRecorderForTests()
	_resetModelBehaviorTrace()
	setModelBehaviorTraceEnabled(false)
	clearManualIncidents()
})

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel04-c1",
	extensionVersion: "0.0.0-tel04-c1",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
}

describe("TEL-04 CORRECTION-01 W0/D1 — the live identity reaches evidence acquisition", () => {
	it("RED — a live-resolved session selects the production-shaped session-only records", async () => {
		seedProductionShapedRecord(SESSION_A)
		seedProductionShapedRecord(SESSION_A)
		seedProductionShapedRecord(SESSION_FOREIGN)

		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A },
		})
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return

		// The incident's OWN identity carries the live session...
		expect(result.subject.identityResolution.kind).toBe("live")
		expect(incident.identity.sessionId).toBe(SESSION_A)

		// ...and the SEALED acquisition subject must agree with it.
		expect(incident.sealedEvidence?.sources.inventory?.subject.sessionId).toBe(SESSION_A)

		const entry = modelBehaviorEntry(incident)
		expect(entry?.recordCount).toBe(3)
		// The two records of the validated live session are eligible...
		expect(entry?.selectedRecordCount).toBe(2)
		// ...and the foreign-session record is excluded.
		expect(entry?.excludedRecordCount).toBe(1)
	})

	it("RED — the incident identity and the acquisition subject establish ONE session", async () => {
		seedProductionShapedRecord(SESSION_A)

		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A },
		})
		expect(result.incident).toBeDefined()
		if (!result.incident) return

		expect(result.subject.capturedSessionId).toBe(SESSION_A)
		expect(result.incident.identity.sessionId).toBe(result.subject.capturedSessionId)
	})
})

describe("TEL-04 CORRECTION-01 W0/D2 — actual record loss is never announced as a clean capture", () => {
	it("RED — legacy eviction counters with NO canonical inventory are disclosed, not concealed", async () => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.incident).toBeDefined()
		if (!result.incident) return

		// The LEGACY shape: the incident carries eviction counters but no
		// canonical inventory, so `buildIncidentGapReport` has NO source
		// to describe and the acknowledgement currently falls through to
		// the clean headline.
		const withLegacyLoss = {
			...result.incident,
			sealedEvidence: undefined,
			loss: {
				...result.incident.loss,
				cifrEvictedCapsules: 1,
				cifrEvictedRecords: 11,
				loss: true,
			},
		}

		const acknowledgement = buildIncidentGapAcknowledgement(withLegacyLoss)

		// Known loss must reach the operator...
		expect(acknowledgement.text.toLowerCase()).toContain("record loss")
		expect(acknowledgement.text).toContain("11")
		// ...and must never be announced as a plain, complete retention.
		expect(acknowledgement.headline).not.toMatch(/^Capture retained \(/)
	})

	it("RED — missing inventory is COVERAGE UNAVAILABLE, not zero established gaps", async () => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.incident).toBeDefined()
		if (!result.incident) return

		const withExportOmissions = {
			...result.incident,
			sealedEvidence: undefined,
			loss: { ...result.incident.loss, exportOmissions: 3 },
		}

		const acknowledgement = buildIncidentGapAcknowledgement(withExportOmissions)

		// The operator must be told the coverage details are unavailable,
		// so an absent inventory can never establish completeness.
		expect(acknowledgement.text.toLowerCase()).toContain("coverage")
		expect(acknowledgement.text.toLowerCase()).toContain("unavailable")
	})

	it("RED — an incident snapshot truncation is disclosed even with zero omissions", async () => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		expect(result.incident).toBeDefined()
		if (!result.incident) return

		const withTruncation = {
			...result.incident,
			sealedEvidence: undefined,
			loss: { ...result.incident.loss, incidentSnapshotTruncations: 3, loss: true },
		}

		const acknowledgement = buildIncidentGapAcknowledgement(withTruncation)

		expect(acknowledgement.text.toLowerCase()).toContain("record loss")
		expect(acknowledgement.headline).not.toMatch(/^Capture retained \(/)
	})
})

describe("TEL-04 CORRECTION-01 W0/D3 — contradictory coordinator identity is order-independent", () => {
	const candidate = (coordinatorInstanceId: string): ManualIncidentIdentityCandidate => ({
		sessionId: SESSION_A,
		epoch: EPOCH_A,
		coordinatorInstanceId,
	})

	it("RED — reversing the contradictory candidates does not change the resolution", () => {
		const forward = resolveManualIncidentIdentity({
			observedTaskId: TASK_A,
			historicalCandidates: [candidate("coordinator-C1"), candidate("coordinator-C2")],
		})
		const reversed = resolveManualIncidentIdentity({
			observedTaskId: TASK_A,
			historicalCandidates: [candidate("coordinator-C2"), candidate("coordinator-C1")],
		})

		expect(forward.kind).toBe(reversed.kind)
		expect(forward.scope).toBe(reversed.scope)
		expect(forward.sessionId).toBe(reversed.sessionId)
		expect(forward.epoch).toBe(reversed.epoch)
		expect(forward.coordinatorInstanceId).toBe(reversed.coordinatorInstanceId)
	})

	it("RED — a contradictory coordinator stays UNRESOLVED instead of being picked", () => {
		const forward = resolveManualIncidentIdentity({
			observedTaskId: TASK_A,
			historicalCandidates: [candidate("coordinator-C1"), candidate("coordinator-C2")],
		})

		// The independently established dimensions are preserved...
		expect(forward.sessionId).toBe(SESSION_A)
		expect(forward.epoch).toBe(EPOCH_A)
		// ...and the CONTRADICTED secondary dimension is not invented.
		expect(forward.coordinatorInstanceId).toBeUndefined()
	})

	it("RED — an agreeing coordinator is preserved", () => {
		const resolution = resolveManualIncidentIdentity({
			observedTaskId: TASK_A,
			historicalCandidates: [candidate("coordinator-C1"), candidate("coordinator-C1")],
		})

		expect(resolution.kind).toBe("historical")
		expect(resolution.coordinatorInstanceId).toBe("coordinator-C1")
	})
})

describe("TEL-04 CORRECTION-01 W1 — the decisive integrated witness", () => {
	it("DECISIVE — live authority -> manual capture -> seal -> MBT collector -> inventory -> export", async () => {
		seedProductionShapedRecord(SESSION_A)
		seedProductionShapedRecord(SESSION_A)
		seedProductionShapedRecord(SESSION_FOREIGN)

		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			liveIdentity: { taskId: TASK_A, sessionId: SESSION_A, epoch: EPOCH_A },
		})
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return
		const inventory = incident.sealedEvidence?.sources.inventory
		expect(inventory).toBeDefined()

		// The incident identity and the ACQUISITION subject agree.
		expect(incident.identity.sessionId).toBe(SESSION_A)
		expect(inventory?.subject.sessionId).toBe(SESSION_A)
		expect(inventory?.subject.taskId).toBe(TASK_A)
		expect(incident.sealedEvidence?.identityProvenance).toBe("authoritative")

		// Only SUPPORTED dimensions are assigned: the live authority named
		// the epoch; it named no barrier and no coordinator.
		expect(incident.identity.epoch).toBe(EPOCH_A)
		expect(incident.identity.barrierId).toBe("UNOBSERVED")
		expect(incident.identity.coordinatorInstanceId).toBe("UNOBSERVED")

		// Eligible session-only records selected; foreign session excluded.
		const entry = modelBehaviorEntry(incident)
		expect(entry?.recordCount).toBe(3)
		expect(entry?.selectedRecordCount).toBe(2)
		expect(entry?.excludedRecordCount).toBe(1)
		expect(entry?.identityScope).toBe("TASK_SCOPED")

		// The RETAINED inventory is what the export writes.
		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})
		const member = bundle.files.find((file) => file.path === "evidence-model-behavior-trace.jsonl")
		expect(member).toBeDefined()
		expect(member?.contents.trim().split("\n")).toHaveLength(2)

		const index = JSON.parse(bundle.files.find((file) => file.path === "evidence-index.json")!.contents) as {
			present: boolean
			subject: { taskId?: string; sessionId?: string }
			entries: Array<{ sourceId: string; selectedRecordCount: number }>
		}
		expect(index.present).toBe(true)
		expect(index.subject.sessionId).toBe(SESSION_A)
		expect(index.entries.find((e) => e.sourceId === "model_behavior_trace")?.selectedRecordCount).toBe(2)
	})

	it("OBSERVED and HOST-RESOLVED session contradictions are CLASSIFIED, not combined", async () => {
		seedProductionShapedRecord("session-tel04-c1-observed")
		seedProductionShapedRecord("session-tel04-c1-host")

		const result = await captureManualIncident({
			operatorObservedTaskId: TASK_A,
			operatorObservedSessionId: "session-tel04-c1-observed",
			hostResolvedTaskId: TASK_A,
			hostResolvedSessionId: "session-tel04-c1-host",
		})
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return

		expect(result.subject.sessionProvenance).toBe("CONFLICTING")
		expect(result.subject.sessionContradiction).toBe(true)
		// No session is silently chosen...
		expect(result.subject.capturedSessionId).toBeUndefined()
		expect(incident.identity.sessionId).toBe("UNOBSERVED")
		// ...so nothing from either session is presented as the subject's.
		const entry = modelBehaviorEntry(incident)
		expect(entry?.selectedRecordCount).toBe(0)
		expect(entry?.reason).toBe("no_session_identity")
	})

	it("a HISTORICAL session keeps its weaker scope and attributes only RETAINED evidence", async () => {
		recordCompletionIncident({
			stage: "completion_attempt",
			outcome: "completion_attempted",
			sessionId: "session-tel04-c1-historical",
			taskId: TASK_A,
			epoch: 7,
			barrierId: "barrier-tel04-c1-historical",
		})
		seedProductionShapedRecord("session-tel04-c1-historical")

		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return

		expect(result.subject.identityResolution.kind).toBe("historical")
		expect(result.subject.identityResolution.scope).toBe("HISTORICAL_EXECUTION")
		// The historical session is WITHHELD from acquisition...
		expect(result.subject.sessionProvenance).toBe("HISTORICAL_WITHHELD")
		expect(result.subject.capturedSessionId).toBeUndefined()
		// ...and no historical epoch/barrier is promoted into the incident.
		expect(incident.identity.sessionId).toBe("UNOBSERVED")
		expect(incident.identity.epoch).toBe("UNOBSERVED")
		expect(incident.identity.barrierId).toBe("UNOBSERVED")

		const entry = modelBehaviorEntry(incident)
		// MC-01A: the HISTORICAL identity ATTRIBUTES the already-retained
		// evidence of that execution — the capture acquires nothing live,
		// and the selected record keeps its weaker, task-level scope.
		expect(entry?.selectedRecordCount).toBe(1)
		expect(entry?.excludedRecordCount).toBe(0)
		expect(entry?.identityScope).toBe("TASK_SCOPED")
		expect(entry?.identityScope).not.toBe("EXACT_SUBJECT")
	})
})

describe("TEL-04 CORRECTION-01 W1 — the resolution survives persistence, reopen and export", () => {
	it("DURABLE — a HISTORICAL resolution is restored and exported with its weaker scope", async () => {
		recordCompletionIncident({
			stage: "completion_attempt",
			outcome: "completion_attempted",
			sessionId: "session-tel04-c1-durable",
			taskId: TASK_A,
			epoch: 5,
			barrierId: "barrier-tel04-c1-durable",
		})

		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return
		expect(incident.identityResolution?.scope).toBe("HISTORICAL_EXECUTION")

		const root = await mkdtemp(join(tmpdir(), "tel04-c1-durable-"))
		try {
			const context = { globalStorageUri: { fsPath: root } }
			// REAL persistence...
			const persisted = await persistAutomaticIncident(context, incident)
			expect(persisted.succeeded).toBe(true)

			// ...REAL reopen...
			const restored = await restoreAutomaticIncidents(context)
			expect(restored.corruptIncidentIds).toEqual([])
			const reopened = restored.incidents.find((i) => i.incidentId === incident.incidentId)
			expect(reopened).toBeDefined()

			// ...and the explicitly weaker scope survived, with no
			// historical epoch promoted into the incident's own identity.
			expect(reopened?.identityResolution?.scope).toBe("HISTORICAL_EXECUTION")
			expect(reopened?.identityResolution?.kind).toBe("historical")
			expect(reopened?.identity.epoch).toBe("UNOBSERVED")
			expect(reopened?.identity.sessionId).toBe("UNOBSERVED")

			// The EXPORT manifest carries the same scope.
			const bundle = buildAutomaticIncidentExportBundle({
				incident: requireDefined(reopened, "the reopened incident"),
				buildIdentity: BUILD_IDENTITY,
				evidenceInventory: reopened?.sealedEvidence?.sources.inventory,
			})
			const manifest = JSON.parse(bundle.files.find((file) => file.path === "manifest.json")!.contents) as {
				incidentIdentity: { epoch: number | string; sessionId: string }
				identityResolution?: { scope: string; kind: string }
			}
			expect(manifest.identityResolution?.scope).toBe("HISTORICAL_EXECUTION")
			expect(manifest.identityResolution?.kind).toBe("historical")
			expect(manifest.incidentIdentity.epoch).toBe("UNOBSERVED")
			expect(manifest.incidentIdentity.sessionId).toBe("UNOBSERVED")
		} finally {
			await rm(root, { recursive: true, force: true })
		}
	})
})

describe("TEL-04 CORRECTION-01 W2 — the deterministic coverage counterexamples", () => {
	const controlledIncident = async (
		entries: readonly SealedEvidenceSourceEntry[],
		lossPatch?: Partial<ManualIncident["loss"]>,
	) => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) throw new Error("capture produced no incident")
		const sealed = incident.sealedEvidence
		const inventory = sealed?.sources.inventory
		expect(inventory).toBeDefined()
		if (!sealed || !inventory) throw new Error("capture produced no inventory")
		return {
			...incident,
			loss: { ...incident.loss, ...(lossPatch ?? {}) },
			sealedEvidence: { ...sealed, sources: { ...sealed.sources, inventory: { ...inventory, entries } } },
		}
	}

	it("1 — an AVAILABLE source with ACTUAL record loss is not a complete capture", async () => {
		const incident = await controlledIncident([
			source({ sourceId: "lost", availability: "AVAILABLE", recordCount: 4, selectedRecordCount: 1, loss: true }),
		])
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.complete).toBe(false)
		expect(coverage.recordLossGaps.map((g) => g.sourceId)).toEqual(["lost"])
		expect(buildIncidentGapAcknowledgement(incident).text.toLowerCase()).toContain("record loss")
	})

	it("2 — snapshot truncation WITHOUT a per-source loss flag is disclosed", async () => {
		const incident = await controlledIncident(
			[source({ sourceId: "kept", availability: "AVAILABLE", recordCount: 1, selectedRecordCount: 1 })],
			{ incidentSnapshotTruncations: 2, loss: true },
		)
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.recordLossGaps).toEqual([])
		expect(coverage.recordLoss.established).toBe(true)
		expect(coverage.complete).toBe(false)
		expect(buildIncidentGapAcknowledgement(incident).headline).toContain("record loss")
	})

	it("3/4 — legacy counters with NO canonical inventory report unavailable coverage", async () => {
		const result = await captureManualIncident({ operatorObservedTaskId: TASK_A })
		const incident = result.incident
		expect(incident).toBeDefined()
		if (!incident) return
		const legacy = {
			...incident,
			sealedEvidence: undefined,
			loss: { ...incident.loss, cifrEvictedRecords: 5, exportOmissions: 3, loss: true },
		}
		const coverage = buildIncidentCaptureCoverage(legacy)
		expect(coverage.inventoryAvailable).toBe(false)
		expect(coverage.complete).toBe(false)
		const ack = buildIncidentGapAcknowledgement(legacy)
		expect(ack.headline).toContain("coverage unavailable")
		expect(ack.text).toContain("coverage details are unavailable")
		expect(ack.text).toContain("3 omission(s)")
		expect(ack.text.toLowerCase()).toContain("record loss")
	})

	it("5 — an ARMED NOT_APPLICABLE source with zero records is not a gap", async () => {
		const incident = await controlledIncident([
			source({ sourceId: "na", availability: "NOT_APPLICABLE", selectedRecordCount: 0 }),
		])
		const report = buildIncidentGapReport(incident)
		expect(report.find((g) => g.sourceId === "na")?.omission).toBe(false)
		expect(report.find((g) => g.sourceId === "na")?.acquisitionFailure).toBe(false)
	})

	it("6/7 — a DISABLED and a privacy-EXCLUDED source are never failures", async () => {
		const incident = await controlledIncident([
			source({ sourceId: "off", availability: "DISABLED", armed: false }),
			source({ sourceId: "private", membership: "excluded", exclusionReason: "privacy" }),
		])
		const report = buildIncidentGapReport(incident)
		expect(report.find((g) => g.sourceId === "off")?.omission).toBe(false)
		expect(report.find((g) => g.sourceId === "private")).toBeUndefined()
	})

	it("8 — an ACQUISITION FAILURE is reported as a failure, not an omission", async () => {
		const incident = await controlledIncident([source({ sourceId: "broken", availability: "CAPTURE_FAILED" })])
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.omissions).toEqual([])
		expect(coverage.acquisitionFailures.map((g) => g.sourceId)).toEqual(["broken"])
		expect(coverage.complete).toBe(false)
		const ack = buildIncidentGapAcknowledgement(incident)
		expect(ack.headline).toContain("acquisition failure")
		expect(ack.text).toContain("the acquisition FAILED (CAPTURE_FAILED)")
	})

	it("9 — a COMPLETE capture is the ONLY complete one", async () => {
		const incident = await controlledIncident([
			source({ sourceId: "ok", availability: "AVAILABLE", recordCount: 1, selectedRecordCount: 1 }),
		])
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.complete).toBe(true)
		expect(buildIncidentGapAcknowledgement(incident).headline).toMatch(/^Capture retained \(/)
	})

	it("10 — a PARTIAL capture without established loss stays a gap, not a loss", async () => {
		const incident = await controlledIncident([source({ sourceId: "empty", availability: "ENABLED_NO_EVENTS" })])
		const coverage = buildIncidentCaptureCoverage(incident)
		expect(coverage.omissions.map((g) => g.sourceId)).toEqual(["empty"])
		expect(coverage.recordLoss.established).toBe(false)
		expect(coverage.complete).toBe(false)
		const ack = buildIncidentGapAcknowledgement(incident)
		expect(ack.headline).toContain("1 gap")
		expect(ack.headline).not.toContain("record loss")
	})

	describe("TEL-04 CORRECTION-01 W3 — the historical conflict matrix", () => {
		const at = (sessionId: string, epoch: number, extra?: Partial<ManualIncidentIdentityCandidate>) => ({
			sessionId,
			epoch,
			...extra,
		})

		it("MULTIPLE DISTINCT EXECUTIONS — the same session at two epochs is never collapsed", () => {
			const resolution = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				historicalCandidates: [at(SESSION_A, 2), at(SESSION_A, 3)],
			})
			expect(resolution.kind).toBe("ambiguous")
			expect(resolution.scope).toBe("TASK_SCOPED")
			expect(resolution.sessionId).toBeUndefined()
			expect(resolution.epoch).toBeUndefined()
			expect(resolution.candidateEpochs).toEqual([2, 3])
		})

		it("MULTIPLE DISTINCT EXECUTIONS — two sessions at the SAME epoch are two executions", () => {
			const resolution = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				historicalCandidates: [at(SESSION_A, 2), at(SESSION_FOREIGN, 2)],
			})
			expect(resolution.kind).toBe("ambiguous")
			expect(resolution.sessionId).toBeUndefined()
			expect(resolution.reason).toContain("2 distinct executions")
		})

		it("MISSING SECONDARY IDENTITY — the established dimensions are preserved alone", () => {
			const resolution = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				historicalCandidates: [at(SESSION_A, 2)],
			})
			expect(resolution.kind).toBe("historical")
			expect(resolution.sessionId).toBe(SESSION_A)
			expect(resolution.epoch).toBe(2)
			expect(resolution.coordinatorInstanceId).toBeUndefined()
			expect(resolution.contradictions).toEqual([])
		})

		it("MULTIPLE COMPLETION BARRIERS — none is bound from historical evidence", () => {
			const resolution = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				historicalCandidates: [
					at(SESSION_A, 2, { barrierId: "barrier-1" }),
					at(SESSION_A, 2, { barrierId: "barrier-2" }),
				],
			})
			expect(resolution.kind).toBe("historical")
			expect(resolution.barrierId).toBeUndefined()
			expect(resolution.reason).toContain("completion barrier")
		})

		it("ORDER INDEPENDENCE — every permutation of a contradictory set agrees", () => {
			const candidates = [
				at(SESSION_A, 2, { coordinatorInstanceId: "C1", barrierId: "b1" }),
				at(SESSION_A, 2, { coordinatorInstanceId: "C2", barrierId: "b2" }),
				at(SESSION_A, 2),
			]
			const forward = resolveManualIncidentIdentity({ observedTaskId: TASK_A, historicalCandidates: candidates })
			const reversed = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				historicalCandidates: [...candidates].reverse(),
			})
			const rotated = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				historicalCandidates: [...candidates.slice(1), candidates[0]],
			})
			for (const resolution of [reversed, rotated]) {
				expect(resolution.kind).toBe(forward.kind)
				expect(resolution.scope).toBe(forward.scope)
				expect(resolution.sessionId).toBe(forward.sessionId)
				expect(resolution.epoch).toBe(forward.epoch)
				expect(resolution.coordinatorInstanceId).toBe(forward.coordinatorInstanceId)
				expect(resolution.barrierId).toBe(forward.barrierId)
				expect(resolution.contradictions).toEqual(forward.contradictions)
			}
		})

		it("NO PROMOTION — a historical resolution is never the live authority", () => {
			const resolution = resolveManualIncidentIdentity({
				observedTaskId: TASK_A,
				// A live authority for ANOTHER task must not be attributed.
				live: { taskId: "task-other", sessionId: "session-other", epoch: 9 },
				historicalCandidates: [at(SESSION_A, 2)],
			})
			expect(resolution.kind).toBe("historical")
			expect(resolution.scope).toBe("HISTORICAL_EXECUTION")
			expect(resolution.extensionHostInstanceId).toBeUndefined()
		})
	})
})
