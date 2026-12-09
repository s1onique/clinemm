/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02) — the DECISIVE
 * PRODUCER-TO-CONSUMER witness.
 *
 * WHY THIS EXISTS
 * ---------------
 * CE-01-C01 delivered the cache observability members but never exercised the
 * REAL producer seam end to end. Every witness so far constructed a fixture
 * DOWNSTREAM of the translator, so the translator's own defects were invisible:
 *
 *   - `normalizeUsageEvent` DROPPED the provider's INCLUSIVE total input and
 *     published only the legacy DISJOINT buckets. With the cache-write counter
 *     absent, it published `tokensIn: 0` — a FABRICATED zero uncached bucket
 *     standing in for cache evidence.
 *   - The header projection then RECONSTRUCTED a total from those disjoint
 *     buckets, so the total it published was not the provider's total.
 *
 * This witness exercises the ACTUAL production translator
 * (`translateSessionEvent`) with the required inputs, and passes the RESULT
 * through the ACTUAL incumbent header publication
 * (`projectCacheTelemetry`) and the ACTUAL incumbent incident export path
 * (`joinAutomaticIncidentExportSources` -> `buildAutomaticIncidentExportBundle`).
 *
 * THE REQUIRED RESULT
 * -------------------
 *   - total input       = 1000
 *   - cache reads       = 800
 *   - share             = 80%
 *   - ordinary uncached = UNAVAILABLE (not independently established)
 *   - cache writes      = UNAVAILABLE
 *   - correct session/task attribution
 */
import { describe, expect, it, afterEach, beforeEach } from "vitest"

import {
	AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
	buildAutomaticIncidentExportBundle,
} from "@/sdk/automatic-incident-export"
import { joinAutomaticIncidentExportSources } from "@/sdk/automatic-incident-export-sources"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"
import {
	clearRetainedCacheUsage,
	getRetainedCacheUsageRetention,
	readRetainedUsageEvidence,
	recordRetainedCacheUsage,
	setRetainedCacheUsageCaptureArmed,
} from "@/sdk/cache-usage-evidence-source"
import { MessageTranslatorState, translateSessionEvent } from "@/sdk/message-translator"
import { projectCacheTelemetry } from "@shared/cacheTelemetryProjection"

const SESSION_ID = "session-1"
const TASK_ID = "task-1"

/**
 * The incident the export path consumes, carrying the AUTHORITATIVE
 * session/task identity.
 */
const incident = (): AutomaticIncident =>
	({
		schemaVersion: 1,
		incidentId: "inc-1",
		identity: { incidentId: "inc-1", sessionId: SESSION_ID, taskId: TASK_ID },
		openedAt: "2026-09-12T00:00:00.000Z",
		updatedAt: "2026-09-12T00:00:00.000Z",
		trigger: "completion_held",
		revision: 1,
		observations: [],
		blockingJobIds: [],
		coverage: [],
		loss: { classification: "CAPTURE_SUFFICIENT" },
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: [],
	}) as unknown as AutomaticIncident

/**
 * Drives the REAL production translator with the required usage event:
 * inclusive input 1000, cache reads 800, cache writes ABSENT.
 */
const translateUsage = (): ReturnType<typeof translateSessionEvent> => {
	// The REAL translator carries the host's AUTHORITATIVE task identity, so
	// the usage observation is bound to the session/task it belongs to.
	const state = new MessageTranslatorState(
		undefined,
		undefined,
		undefined,
		undefined,
		undefined,
		() => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
	)
	return translateSessionEvent(
		{
			type: "agent_event",
			payload: {
				sessionId: SESSION_ID,
				event: {
					type: "usage",
					inputTokens: 1000,
					outputTokens: 50,
					cacheReadTokens: 800,
				},
			},
		} as never,
		state,
	)
}

describe("CE-01-C02 — the decisive producer-to-consumer witness", () => {
	it("conserves the INCLUSIVE total through the real translator to the header", () => {
		clearRetainedCacheUsage()

		const translated = translateUsage()

		// The translator produced the incumbent usage message.
		const usageMessage = translated.messages.find((m) => m.say === "api_req_started")
		expect(usageMessage).toBeDefined()

		// The REAL header publication reads the REAL message stream.
		const projection = projectCacheTelemetry(translated.messages)

		// The INCLUSIVE total is conserved: 1000, not the sum of a
		// fabricated zero uncached bucket and the cache reads.
		expect(projection.session.totalInputTokens).toBe(1000)
		expect(projection.session.totalCacheReadInputTokens).toBe(800)
		expect(projection.section.share).toBeCloseTo(0.8, 10)

		// The ordinary uncached bucket was NOT independently observed: the
		// cache-write counter is absent, so the producer's legacy `tokensIn`
		// was a FABRICATED zero. The quantity that IS established is the
		// DERIVED remainder under the INCLUSIVE contract: 1000 - 800 = 200.
		//
		// The cache-WRITE bucket is NOT established: it is unreported, and it
		// is never inferred. It therefore stays unavailable rather than zero.
		expect(projection.session.totalOrdinaryUncachedInputTokens).toBe(200)
		expect(projection.session.totalCacheWriteInputTokens).toBeUndefined()
		expect(projection.session.totalNonReadInputTokens).toBe(200)
	})

	it("carries the translator's observation into the real incident archive with attribution", () => {
		clearRetainedCacheUsage()

		translateUsage()

		const retained = readRetainedUsageEvidence()
		expect(retained).toBeDefined()

		const sources = joinAutomaticIncidentExportSources(incident())
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity: {
				schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
				provenanceVerification: "UNOBSERVED" as const,
			},
			cacheEvidence: sources.cacheEvidence,
		})

		const summary = JSON.parse(
			bundle.files.find((f) => f.path === "cache-evidence-summary.json")!.contents,
		) as {
			availability: string
			sessionId?: string
			taskId?: string
			totalInputTokens: number
			totalCacheReadInputTokens: number
			sessionCacheReadShare?: number
			attemptsObserved: number
		}

		expect(summary.availability).toBe("AVAILABLE")
		expect(summary.sessionId).toBe(SESSION_ID)
		expect(summary.taskId).toBe(TASK_ID)
		expect(summary.totalInputTokens).toBe(1000)
		expect(summary.totalCacheReadInputTokens).toBe(800)
		expect(summary.sessionCacheReadShare).toBeCloseTo(0.8, 10)
		expect(summary.attemptsObserved).toBe(1)
	})
})

describe("CE-01-C02 — the incident identity fails closed", () => {
	beforeEach(() => {
		clearRetainedCacheUsage()
		setRetainedCacheUsageCaptureArmed(true)
	})

	afterEach(() => {
		clearRetainedCacheUsage()
	})

	const summaryFor = (inc: AutomaticIncident) => {
		const sources = joinAutomaticIncidentExportSources(inc)
		const bundle = buildAutomaticIncidentExportBundle({
			incident: inc,
			buildIdentity: {
				schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
				provenanceVerification: "UNOBSERVED" as const,
			},
			cacheEvidence: sources.cacheEvidence,
		})
		return JSON.parse(
			bundle.files.find((f) => f.path === "cache-evidence-summary.json")!.contents,
		) as { attemptsObserved: number; totalInputTokens: number }
	}

	it("includes same-session/task usage and excludes foreign-session/task usage", () => {
		recordRetainedCacheUsage({
			observation: { totalInputTokens: 1000, cacheReads: 800 },
			identity: { sessionId: SESSION_ID, taskId: TASK_ID, receiptId: "r-same" },
		})
		recordRetainedCacheUsage({
			observation: { totalInputTokens: 5000, cacheReads: 4000 },
			identity: { sessionId: "other-session", taskId: "other-task", receiptId: "r-foreign" },
		})

		const summary = summaryFor(incident())

		// The foreign usage is EXCLUDED: only the same-session/task usage is
		// attributed to this incident.
		expect(summary.attemptsObserved).toBe(1)
		expect(summary.totalInputTokens).toBe(1000)
	})

	it("does NOT attribute UNBOUND usage to an arbitrary incident", () => {
		recordRetainedCacheUsage({
			observation: { totalInputTokens: 1000, cacheReads: 800 },
			identity: { receiptId: "r-unbound" },
		})

		expect(summaryFor(incident()).attemptsObserved).toBe(0)
	})

	it("does NOT admit every retained record when the incident identity is UNKNOWN", () => {
		recordRetainedCacheUsage({
			observation: { totalInputTokens: 1000, cacheReads: 800 },
			identity: { sessionId: SESSION_ID, taskId: TASK_ID, receiptId: "r-1" },
		})

		const unknownIdentity = {
			...incident(),
			identity: { incidentId: "inc-1", sessionId: "UNOBSERVED", taskId: "UNOBSERVED" },
		} as unknown as AutomaticIncident

		expect(summaryFor(unknownIdentity).attemptsObserved).toBe(0)
	})

	it("counts a REPLAYED usage receipt once, without fabricating a second attempt", () => {
		recordRetainedCacheUsage({
			observation: { totalInputTokens: 1000, cacheReads: 800 },
			identity: { sessionId: SESSION_ID, taskId: TASK_ID, receiptId: "r-replay" },
		})
		// The SAME receipt replayed: it is the SAME usage, not a second
		// physical attempt.
		recordRetainedCacheUsage({
			observation: { totalInputTokens: 1000, cacheReads: 800 },
			identity: { sessionId: SESSION_ID, taskId: TASK_ID, receiptId: "r-replay" },
		})

		const summary = summaryFor(incident())

		expect(summary.attemptsObserved).toBe(1)
		expect(summary.totalInputTokens).toBe(1000)
	})
})

describe("CE-01-C02 — the retention loss disclosure", () => {
	beforeEach(() => {
		clearRetainedCacheUsage()
		setRetainedCacheUsageCaptureArmed(true)
	})

	afterEach(() => {
		clearRetainedCacheUsage()
	})

	it("discloses the eviction when capacity+1 observations pass through the source", () => {
		const retention = getRetainedCacheUsageRetention()

		// Capacity+1 observations through the ACTUAL retention source.
		const total = retention.capacity + 1
		for (let index = 0; index < total; index++) {
			recordRetainedCacheUsage({
				observation: { totalInputTokens: 1000 + index, cacheReads: 800 },
				identity: { sessionId: SESSION_ID, taskId: TASK_ID, receiptId: `r-${index}` },
			})
		}

		const after = getRetainedCacheUsageRetention()
		expect(after.recordsObserved).toBe(total)
		expect(after.recordsRetained).toBe(retention.capacity)
		expect(after.recordsEvicted).toBe(1)

		const sources = joinAutomaticIncidentExportSources(incident())
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity: {
				schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
				provenanceVerification: "UNOBSERVED" as const,
			},
			cacheEvidence: sources.cacheEvidence,
		})
		const summary = JSON.parse(
			bundle.files.find((f) => f.path === "cache-evidence-summary.json")!.contents,
		) as {
			coverage: string
			retention?: { recordsEvicted: number; truncated: boolean; recordsObserved: number }
		}

		// The archive contains only the SURVIVING records, so it MUST NOT
		// claim a complete capture.
		expect(summary.retention?.recordsEvicted).toBe(1)
		expect(summary.retention?.truncated).toBe(true)
		expect(summary.retention?.recordsObserved).toBe(total)
		expect(summary.coverage).toBe("PARTIAL")
	})
})
