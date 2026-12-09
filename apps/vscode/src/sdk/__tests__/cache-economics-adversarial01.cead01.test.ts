/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01) — the W6 ADVERSARIAL WITNESSES.
 *
 * These are the twelve adversarial cases the ACT enumerates, each exercised
 * against the REAL production seams. A witness that cannot be expressed
 * truthfully is reported as such rather than being forced into a passing
 * assertion.
 */
import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
	aggregateSessionCacheAccounting,
	computeCacheEconomics,
	computeCacheReadShare,
	normalizeCacheAccounting,
	type CacheAccountingAttempt,
	type CachePricingRates,
} from "@cline/shared"

import {
	AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
	buildAutomaticIncidentExportBundle,
	writeAutomaticIncidentZip,
} from "@/sdk/automatic-incident-export"
import { buildCacheEvidence } from "@/sdk/cache-economics-export"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"

/**
 * The REAL incident shape the exporter consumes.
 */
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

const RATES: CachePricingRates = {
	uncachedInputRate: 3,
	cacheReadRate: 0.3,
	cacheWriteRate: 3.75,
	currency: "USD",
	pricingSource: "ce01-adversarial",
}

const attempt = (
	receiptId: string,
	total: number | undefined,
	read: number | undefined,
	write: number | undefined,
): CacheAccountingAttempt => ({
	receiptId,
	accounting: normalizeCacheAccounting({
		semantics: "DISJOINT",
		counters: {
			totalInputTokens: total,
			cacheReadInputTokens: read,
			cacheWriteInputTokens: write,
			reportedUncachedInputTokens:
				total !== undefined && read !== undefined && write !== undefined
					? total - read - write
					: undefined,
		},
	}),
})

describe("CE-01 W6 — adversarial witnesses", () => {
	it("A1: cache reads exceeding the total input yield NO share", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 1_200 },
		})
		expect(accounting.cacheAvailability).toBe("CONTRADICTORY")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("A2: unknown values are NOT treated as zero", () => {
		const accounting = normalizeCacheAccounting({
			counters: { totalInputTokens: 1_000 },
		})
		expect(accounting.cacheReadInputTokens).toBeUndefined()
		expect(accounting.cacheAvailability).toBe("PROVIDER_UNAVAILABLE")
		expect(computeCacheReadShare(accounting).share).toBeUndefined()
	})

	it("A3: cached tokens are subtracted exactly once", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "INCLUSIVE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-03 (CE-01-C03): the
		// cache-write count is UNKNOWN here, so the ordinary uncached bucket
		// is NOT established — `total - cacheRead` is the NON-READ remainder,
		// which still contains the unreported cache writes.
		expect(accounting.ordinaryUncachedInputTokens).toBeUndefined()
		expect(accounting.nonReadInputTokens).toBe(200)
		// The cache reads were subtracted EXACTLY ONCE: the NON-READ
		// remainder plus the cache reads conserves the inclusive total.
		expect(
			(accounting.nonReadInputTokens ?? 0) + (accounting.cacheReadInputTokens ?? 0),
		).toBe(accounting.totalInputTokens)
	})

	it("A4: duplicate receipts are counted once", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 800, 0),
			attempt("r1", 1_000, 800, 0),
		])
		expect(session.totalCacheReadInputTokens).toBe(800)
		expect(session.totalInputTokens).toBe(1_000)
		expect(session.anomalies.map((a) => a.kind)).toContain("DUPLICATE_RECEIPT")
	})

	it("A5: unequal request percentages are NOT arithmetically averaged", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 100, 0),
			attempt("r2", 100_000, 90_000, 0),
		])
		expect(session.sessionCacheReadShare).toBeCloseTo(90_100 / 101_000, 10)
		expect(session.sessionCacheReadShare).not.toBeCloseTo(0.5, 3)
	})

	it("A6: a model or provider change during a session keeps both visible", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 800, 0),
			attempt("r2", 1_000, 200, 0),
		])
		expect(session.totalCacheReadInputTokens).toBe(1_000)
		expect(session.totalInputTokens).toBe(2_000)
		// The aggregate spans both; the per-attempt records keep the
		// provider/model identity distinct.
		const { attemptRecords } = buildCacheEvidence({
			captureArmed: true,
			observations: [
				{ tokensIn: 200, cacheReads: 800, cacheWrites: 0, totalInputTokens: 1_000 },
				{ tokensIn: 800, cacheReads: 200, cacheWrites: 0, totalInputTokens: 1_000 },
			],
			identities: [
				{
					modelId: "model-a",
					requestedProviderId: "prov-a",
					servingProviderId: "prov-a",
				},
				{
					modelId: "model-b",
					requestedProviderId: "prov-b",
					servingProviderId: "prov-c",
				},
			],
		})
		expect(attemptRecords[0].modelId).toBe("model-a")
		expect(attemptRecords[1].modelId).toBe("model-b")
		// The requested and the serving provider stay SEPARATE facts.
		expect(attemptRecords[1].requestedProviderId).toBe("prov-b")
		expect(attemptRecords[1].servingProviderId).toBe("prov-c")
	})

	it("A7: a cache write costing more than the read saves is a NEGATIVE benefit", () => {
		const accounting = normalizeCacheAccounting({
			semantics: "DISJOINT",
			counters: {
				totalInputTokens: 1_000_000,
				cacheReadInputTokens: 100_000,
				cacheWriteInputTokens: 900_000,
				reportedUncachedInputTokens: 0,
			},
		})
		const economics = computeCacheEconomics(accounting, RATES)
		expect(economics.estimatedNetCacheBenefit).toBeLessThan(0)
	})

	it("A8: compaction correlated with degradation is NOT proven causation", () => {
		const session = aggregateSessionCacheAccounting([
			attempt("r1", 1_000, 900, 0),
			attempt("r2", 1_000, 100, 0),
		])
		// The degradation is OBSERVED (the share fell)...
		expect(session.sessionCacheReadShare).toBeCloseTo(0.5, 10)
		// ...but the accounting establishes no cause for it.
		expect(session.anomalies).toHaveLength(0)
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			observations: [
				{ tokensIn: 100, cacheReads: 900, cacheWrites: 0, totalInputTokens: 1_000 },
				{ tokensIn: 900, cacheReads: 100, cacheWrites: 0, totalInputTokens: 1_000 },
			],
			identities: [{ receiptId: "r1" }, { receiptId: "r2" }],
			contextBoundaries: [
				{ kind: "COMPACTION", timestamp: 1, relation: "TEMPORAL_ONLY" },
			],
		})
		// The boundary is reported as a TEMPORAL association only.
		expect(summary.contextBoundaryCount).toBe(1)
	})

	it("A9: partial accounting is NOT displayed as complete", () => {
		const { summary } = buildCacheEvidence({
			captureArmed: true,
			observations: [
				{ tokensIn: 100, cacheReads: 900, cacheWrites: 0, totalInputTokens: 1_000 },
				{ tokensIn: 2_000 },
			],
			identities: [{ receiptId: "r1" }, { receiptId: "r2" }],
		})
		expect(summary.coverage).toBe("PARTIAL")
		expect(summary.availability).toBe("PARTIAL")
		expect(summary.attemptsObserved).toBe(1)
		expect(summary.attemptsMissing).toBe(1)
	})

	it("A10: missing cache data in an incident archive stays unavailable", () => {
		const { summary, attemptRecords } = buildCacheEvidence({
			captureArmed: false,
			observations: [],
			identities: [],
		})
		expect(summary.availability).toBe("CAPTURE_DISABLED")
		expect(summary.sessionCacheReadShare).toBeUndefined()
		expect(summary.totalCacheReadInputTokens).toBe(0)
		expect(attemptRecords).toHaveLength(0)
	})

	it("A11: a session identity or attempt identity mismatch is not invented", () => {
		const { attemptRecords } = buildCacheEvidence({
			captureArmed: true,
			observations: [{ tokensIn: 100, cacheReads: 900, cacheWrites: 0, totalInputTokens: 1_000 }],
			// NO identity supplied for the observation.
			identities: [],
		})
		expect(attemptRecords).toHaveLength(1)
		expect(attemptRecords[0].receiptId).toBeUndefined()
		expect(attemptRecords[0].modelId).toBeUndefined()
		expect(attemptRecords[0].cacheReadInputTokens).toBe(900)
	})

	it("A12: a response-cache hit is NOT confused with a prompt-cache read", () => {
		const fullResponse = normalizeCacheAccounting({
			mechanism: "FULL_RESPONSE_CACHE_HIT",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		expect(fullResponse.mechanism).toBe("FULL_RESPONSE_CACHE_HIT")
		expect(fullResponse.cacheReadInputTokens).toBe(800)

		// A LOCAL prefix/KV-cache reuse carries no equivalent token
		// semantics, so it is excluded from the prompt-cache accounting.
		const local = normalizeCacheAccounting({
			mechanism: "LOCAL_PREFIX_CACHE_REUSE",
			counters: { totalInputTokens: 1_000, cacheReadInputTokens: 800 },
		})
		expect(local.cacheAvailability).toBe("LIVE_UNOBSERVABLE")
		expect(local.anomalies.map((a) => a.kind)).toContain(
			"LOCAL_MECHANISM_WITH_PROMPT_CACHE_COUNTERS",
		)
	})
})

describe("CE-01 W6 — the REAL archive boundary", () => {
	it("generates and reopens an actual ZIP carrying the mandatory cache evidence", async () => {
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
			cacheEvidence: {
				captureArmed: true,
				sessionId: "session-1",
				observations: [
					{
						tokensIn: 126_720,
						cacheReads: 757_568,
						cacheWrites: 0,
						tokensOut: 100,
						totalInputTokens: 884_288,
					},
				],
				identities: [
					{ receiptId: "r1", modelRequestId: "mr1", modelId: "m", providerRequestId: "pr1" },
				],
			},
		})

		const root = mkdtempSync(join(tmpdir(), "ce01-zip-"))
		try {
			const zipPath = join(root, "incident.zip")
			await writeAutomaticIncidentZip(bundle, zipPath)

			// The archive EXISTS and is non-empty.
			const zipBytes = statSync(zipPath).size
			expect(zipBytes).toBeGreaterThan(0)

			// Reopen the ACTUAL archive and read the members back.
			const outDir = join(root, "unzipped")
			execFileSync("unzip", ["-q", zipPath, "-d", outDir], { stdio: "pipe" })
			const members = readdirSync(outDir)

			// The mandatory cache members are IN the archive.
			expect(members).toContain("cache-evidence-summary.json")
			expect(members).toContain("cache-evidence-attempts.jsonl")
			expect(members).toContain("cache-evidence-context-boundaries.jsonl")

			// The manifest references RESOLVE to real members.
			const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8")) as {
				files?: { file: string; sha256: string; bytes: number }[]
			}
			expect(manifest.files?.length).toBeGreaterThan(0)
			for (const file of manifest.files ?? []) {
				expect(members).toContain(file.file)
			}

			// The summary's counts RECONCILE with the attempt member.
			const summary = JSON.parse(
				readFileSync(join(outDir, "cache-evidence-summary.json"), "utf8"),
			) as {
				availability: string
				totalCacheReadInputTokens: number
				totalInputTokens: number
				attemptsObserved: number
				sessionCacheReadShare?: number
			}
			const attemptLines = readFileSync(
				join(outDir, "cache-evidence-attempts.jsonl"),
				"utf8",
			)
				.trim()
				.split("\n")
				.filter((line) => line.length > 0)
			const attemptRecords = attemptLines.map((line) => JSON.parse(line) as {
				cacheReadInputTokens?: number
				totalInputTokens?: number
			})

			expect(summary.availability).toBe("AVAILABLE")
			expect(attemptRecords).toHaveLength(summary.attemptsObserved)
			const readSum = attemptRecords.reduce(
				(sum, r) => sum + (r.cacheReadInputTokens ?? 0),
				0,
			)
			const totalSum = attemptRecords.reduce(
				(sum, r) => sum + (r.totalInputTokens ?? 0),
				0,
			)
			expect(summary.totalCacheReadInputTokens).toBe(readSum)
			expect(summary.totalInputTokens).toBe(totalSum)
			expect(summary.sessionCacheReadShare).toBeCloseTo(readSum / totalSum, 10)

			// The INCREMENTAL archive size for the cache members.
			const cacheBytes = bundle.files
				.filter((f) => f.path.startsWith("cache-evidence-"))
				.reduce((sum, f) => sum + Buffer.byteLength(f.contents, "utf8"), 0)
			expect(cacheBytes).toBeGreaterThan(0)
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})

	it("keeps the existing ZIP contents conserved", async () => {
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
		})
		const paths = bundle.files.map((f) => f.path)
		// Every incumbent member that existed before CE-01 is still there.
		for (const incumbent of [
			"manifest.json",
			"summary.json",
			"build-identity.json",
			"coverage.json",
			"completion-timeline.jsonl",
			"containment-provenance.json",
			"README.txt",
			"evidence-index.json",
		]) {
			expect(paths).toContain(incumbent)
		}
	})
})
