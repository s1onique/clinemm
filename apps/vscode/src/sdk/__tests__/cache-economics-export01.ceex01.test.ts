/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the W4 executable witnesses.
 *
 * These exercise the REAL incumbent incident export bundle builder with the
 * MANDATORY cache evidence, and verify the archive boundary itself (the
 * bundle the exporter produces, not a serializer unit in isolation).
 */
import { describe, expect, it } from "vitest"

import {
	AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
	buildAutomaticIncidentExportBundle,
	EXPORT_ARCHIVE_PATHS,
} from "@/sdk/automatic-incident-export"
import { buildCacheEvidence } from "@/sdk/cache-economics-export"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"

const incident = (): AutomaticIncident =>
	({
		schemaVersion: 1,
		incidentId: "inc-1",
		identity: { incidentId: "inc-1" },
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

const buildIdentity = {
	schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
	provenanceVerification: "UNOBSERVED" as const,
}

const observation = (tokensIn: number, cacheReads: number, cacheWrites = 0) => ({
	tokensIn,
	cacheReads,
	cacheWrites,
	tokensOut: 10,
	// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
	// producer's INCLUSIVE total.
	//
	// The legacy disjoint buckets cannot reconstruct it: with the cache-write
	// counter absent, `tokensIn` is a FABRICATED zero, and summing it with the
	// cache reads yields the cache reads alone. The producer therefore
	// carries its own inclusive total, and the fixture must carry it too.
	totalInputTokens: tokensIn + cacheReads + cacheWrites,
})

describe("CE-01 W4 — the mandatory cache members", () => {
	it("writes the cache members on EVERY export", () => {
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
		})
		const paths = bundle.files.map((f) => f.path)
		for (const member of [
			"cache-evidence-summary.json",
			"cache-evidence-attempts.jsonl",
			"cache-evidence-context-boundaries.jsonl",
		]) {
			expect(paths).toContain(member)
		}
		// The member set stays FIXED: the new members are part of it.
		expect(paths.length).toBe(EXPORT_ARCHIVE_PATHS.length)
	})

	it("discloses a DISABLED capture truthfully when no cache evidence is present", () => {
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
		})
		const summary = JSON.parse(
			bundle.files.find((f) => f.path === "cache-evidence-summary.json")!.contents,
		) as { availability: string; attemptsObserved: number }
		expect(summary.availability).toBe("CAPTURE_DISABLED")
		expect(summary.attemptsObserved).toBe(0)
		// The attempt member is EMPTY, but the availability says why.
		const attempts = bundle.files.find(
			(f) => f.path === "cache-evidence-attempts.jsonl",
		)!.contents
		expect(attempts).toBe("")
	})

	it("reports NO_EVENTS distinctly from a DISABLED capture", () => {
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			observations: [],
			identities: [],
		})
		expect(summary.availability).toBe("NO_EVENTS")
	})

	it("reports PROVIDER_UNAVAILABLE when the provider exposes no cache accounting", () => {
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			observations: [observation(1_000, 0)],
			identities: [{}],
		})
		// A zero cache-read counter IS a report, so this is AVAILABLE with a
		// measured zero — not an unavailable accounting.
		expect(summary.availability).toBe("AVAILABLE")
		expect(summary.attemptsObserved).toBe(1)

		const { summary: unknownProvider } = buildCacheEvidence({
			captureArmed: true,
			observations: [{ tokensIn: 1_000, tokensOut: 10 }],
			identities: [{}],
		})
		expect(unknownProvider.availability).toBe("PROVIDER_UNAVAILABLE")
		expect(unknownProvider.sessionCacheReadShare).toBeUndefined()
	})

	it("reports a PARTIAL capture when some attempts carry no cache accounting", () => {
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			observations: [observation(100, 900), { tokensIn: 2_000, tokensOut: 10 }],
			identities: [{ receiptId: "r1" }, { receiptId: "r2" }],
		})
		expect(summary.availability).toBe("PARTIAL")
		expect(summary.attemptsObserved).toBe(1)
		expect(summary.attemptsMissing).toBe(1)
		expect(summary.coverage).toBe("PARTIAL")
	})

	it("carries the session identity, the capture interval and the source identity", () => {
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			sessionId: "session-1",
			taskId: "task-1",
			observations: [observation(100, 900)],
			identities: [{ receiptId: "r1", timestamp: 1_700_000_000_000 }],
			contextBoundaries: [
				{
					kind: "COMPACTION",
					timestamp: 1_700_000_000_000,
					relation: "TEMPORAL_ONLY",
				},
			],
			sourceIdentity: { sourceHead: "abc123" },
			exportedAt: 1_700_000_100_000,
		})
		expect(summary.sessionId).toBe("session-1")
		expect(summary.taskId).toBe("task-1")
		expect(summary.captureInterval).toEqual({ from: 1_700_000_000_000, to: 1_700_000_000_000 })
		expect(summary.sourceIdentity).toEqual({ sourceHead: "abc123" })
		expect(summary.exportedAt).toBe(1_700_000_100_000)
		expect(summary.schemaVersion).toBe(1)
	})

	it("publishes the token-weighted session share", () => {
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			observations: [observation(126_720, 757_568)],
			identities: [{}],
		})
		expect(summary.sessionCacheReadShare).toBeCloseTo(757_568 / 884_288, 10)
		expect(summary.totalInputTokens).toBe(884_288)
		expect(summary.totalCacheReadInputTokens).toBe(757_568)
	})
})
