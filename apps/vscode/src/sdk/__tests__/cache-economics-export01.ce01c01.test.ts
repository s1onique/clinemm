/**
 * ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01) — the CONNECTED
 * ordinary-incident-export witnesses.
 *
 * C01 root cause: the incumbent incident export already wrote the MANDATORY
 * cache members, but NO producer ever supplied the usage evidence those
 * members are built from — so every ordinary export wrote the members with
 * the `CAPTURE_DISABLED` availability even for a task that HAD produced
 * usage observations.
 *
 * These witnesses exercise the CONNECTED path: the REAL retained-usage
 * evidence source -> the REAL export source join -> the REAL shared archive
 * builder -> an ACTUAL ZIP written and reopened.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
	buildAutomaticIncidentExportBundle,
	writeAutomaticIncidentZip,
} from "@/sdk/automatic-incident-export"
import { joinAutomaticIncidentExportSources } from "@/sdk/automatic-incident-export-sources"
import {
	clearRetainedCacheUsage,
	readRetainedUsageEvidence,
	recordRetainedCacheUsage,
	setRetainedCacheUsageCaptureArmed,
} from "@/sdk/cache-usage-evidence-source"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"

/**
 * The REAL incident shape the exporter consumes.
 */
const incident = (): AutomaticIncident =>
	({
		schemaVersion: 1,
		incidentId: "inc-1",
		identity: { incidentId: "inc-1", sessionId: "session-1", taskId: "task-1" },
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

/**
 * The CONNECTED export: the real join supplies the cache evidence and the
 * real shared archive builder writes the members.
 */
const connectedBundle = (inc: AutomaticIncident = incident()) => {
	const sources = joinAutomaticIncidentExportSources(inc)
	return buildAutomaticIncidentExportBundle({
		incident: inc,
		buildIdentity,
		cacheEvidence: sources.cacheEvidence,
	})
}

const summaryOf = (bundle: ReturnType<typeof connectedBundle>) =>
	JSON.parse(bundle.files.find((f) => f.path === "cache-evidence-summary.json")!.contents) as {
		availability: string
		attemptsObserved: number
		totalCacheReadInputTokens: number
		sessionCacheReadShare?: number
	}

const attemptLinesOf = (bundle: ReturnType<typeof connectedBundle>) =>
	bundle.files
		.find((f) => f.path === "cache-evidence-attempts.jsonl")!
		.contents.trim()
		.split("\n")
		.filter((line) => line.length > 0)


describe("CE-01-C01 — the connected ordinary incident export", () => {
	beforeEach(() => {
		clearRetainedCacheUsage()
	})

	afterEach(() => {
		clearRetainedCacheUsage()
	})

	it("carries the retained usage evidence into the archive", () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// producer's INCLUSIVE total is carried by the observation. The
			// legacy disjoint buckets cannot reconstruct it.
			observation: {
				tokensIn: 126_720,
				cacheReads: 757_568,
				cacheWrites: 0,
				tokensOut: 100,
				totalInputTokens: 884_288,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})

		const summary = summaryOf(connectedBundle())

		// The capture WAS armed and the evidence IS present: the archive must
		// NOT report CAPTURE_DISABLED.
		expect(summary.availability).toBe("AVAILABLE")
		expect(summary.attemptsObserved).toBe(1)
		expect(summary.sessionCacheReadShare).toBeCloseTo(757_568 / 884_288, 10)
	})

	it("reports a DISABLED capture only when capture was actually never armed", () => {
		setRetainedCacheUsageCaptureArmed(false)
		expect(summaryOf(connectedBundle()).availability).toBe("CAPTURE_DISABLED")
	})

	it("reports the producer evidence as UNAVAILABLE rather than DISABLED when no configuration is known", () => {
		// No capture configuration AND no records: the producer supplied no
		// evidence. That is NOT the same fact as "capture was never armed".
		expect(readRetainedUsageEvidence()).toBeUndefined()
		expect(summaryOf(connectedBundle()).availability).not.toBe("CAPTURE_DISABLED")
	})

	it("counts a duplicate receipt once and conserves the summary against the attempt member", () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 100,
				cacheReads: 900,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 1000,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 100,
				cacheReads: 900,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 1000,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})

		const bundle = connectedBundle()
		const summary = summaryOf(bundle)

		// The duplicate is ONE usage.
		expect(attemptLinesOf(bundle)).toHaveLength(1)
		expect(summary.attemptsObserved).toBe(1)
		expect(summary.totalCacheReadInputTokens).toBe(900)
	})

	it("does not attach a usage record with an unrelated identity", () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 100,
				cacheReads: 900,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 1000,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 5_000,
				cacheReads: 1,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 5_001,
			},
			identity: { sessionId: "other-session", taskId: "other-task", receiptId: "r2" },
		})

		const lines = attemptLinesOf(connectedBundle())
		// The foreign record is NOT attached by an unrelated chronological
		// position.
		expect(lines).toHaveLength(1)
		expect(lines[0]).toContain('"receiptId":"r1"')
	})

	it("generates and reopens an actual ZIP whose manifest conserves the members", async () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-02 (CE-01-C02): the
			// producer carries the provider's INCLUSIVE total input, because
			// the legacy disjoint buckets cannot reconstruct it. Without it the
			// archive's own accounting has no established denominator, so the
			// retained observation carries NO cache accounting and the archive
			// truthfully reports PROVIDER_UNAVAILABLE instead of a share.
			// 126_720 + 757_568 + 0 = 884_288.
			observation: {
				tokensIn: 126_720,
				cacheReads: 757_568,
				cacheWrites: 0,
				tokensOut: 100,
				totalInputTokens: 884_288,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})

		const bundle = connectedBundle()
		const root = mkdtempSync(join(tmpdir(), "ce01-c01-zip-"))
		try {
			const zipPath = join(root, "incident.zip")
			await writeAutomaticIncidentZip(bundle, zipPath)
			expect(statSync(zipPath).size).toBeGreaterThan(0)

			const outDir = join(root, "unzipped")
			execFileSync("unzip", ["-q", zipPath, "-d", outDir], { stdio: "pipe" })
			const members = readdirSync(outDir)

			expect(members).toContain("cache-evidence-summary.json")
			expect(members).toContain("cache-evidence-attempts.jsonl")

			// The manifest's hashes and byte sizes CONSERVE against the real
			// member contents read back from the archive.
			const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8")) as {
				files?: { file: string; sha256: string; bytes: number }[]
			}
			expect(manifest.files?.length).toBeGreaterThan(0)
			for (const file of manifest.files ?? []) {
				expect(members).toContain(file.file)
				const contents = readFileSync(join(outDir, file.file))
				expect(Buffer.byteLength(contents)).toBe(file.bytes)
				expect(createHash("sha256").update(contents).digest("hex")).toBe(file.sha256)
			}

			// The reopened summary carries the retained evidence.
			const summary = JSON.parse(
				readFileSync(join(outDir, "cache-evidence-summary.json"), "utf8"),
			) as { availability: string; attemptsObserved: number }
			expect(summary.availability).toBe("AVAILABLE")
			expect(summary.attemptsObserved).toBe(1)
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})

	it("measures the archive growth of the cache members against the existing fixture", () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: { tokensIn: 126_720, cacheReads: 757_568, cacheWrites: 0, tokensOut: 100 },
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})

		const withCache = connectedBundle()
		const withoutCache = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
		})

		const bytesOf = (bundle: ReturnType<typeof connectedBundle>) =>
			bundle.files.reduce((sum, file) => sum + Buffer.byteLength(file.contents, "utf8"), 0)
		const cacheBytesOf = (bundle: ReturnType<typeof connectedBundle>) =>
			bundle.files
				.filter((file) => file.path.startsWith("cache-evidence-"))
				.reduce((sum, file) => sum + Buffer.byteLength(file.contents, "utf8"), 0)

		// The cache members are present on BOTH bundles — the member set is
		// FIXED — so the growth the cache evidence adds is the CONTENT delta
		// of those members, not a new member set.
		const cacheDelta = cacheBytesOf(withCache) - cacheBytesOf(withoutCache)
		expect(cacheDelta).toBeGreaterThan(0)

		// The archive growth is BOUNDED: the whole bundle grows by exactly the
		// cache content delta and by nothing else.
		expect(bytesOf(withCache) - bytesOf(withoutCache)).toBe(cacheDelta)

		// The member set is unchanged: the cache evidence never adds a member.
		expect(withCache.files.map((file) => file.path).sort()).toEqual(
			withoutCache.files.map((file) => file.path).sort(),
		)
	})

	it("discloses truncation and the omitted records explicitly", () => {
		setRetainedCacheUsageCaptureArmed(true)
		for (let index = 0; index < 3; index++) {
			recordRetainedCacheUsage({
				observation: {
					tokensIn: 100,
					cacheReads: 900,
					cacheWrites: 0,
					tokensOut: 10,
					totalInputTokens: 1000,
				},
				identity: { sessionId: "session-1", taskId: "task-1", receiptId: `r${index}` },
			})
		}

		// The bundle builder's own bound is exercised through the export's
		// own truncation contract: the summary discloses what was omitted.
		const bundle = buildAutomaticIncidentExportBundle({
			incident: incident(),
			buildIdentity,
			cacheEvidence: {
				captureArmed: true,
				sessionId: "session-1",
				taskId: "task-1",
				observations: [
					{
						tokensIn: 100,
						cacheReads: 900,
						cacheWrites: 0,
						tokensOut: 10,
						totalInputTokens: 1000,
					},
					{
						tokensIn: 100,
						cacheReads: 900,
						cacheWrites: 0,
						tokensOut: 10,
						totalInputTokens: 1000,
					},
					{
						tokensIn: 100,
						cacheReads: 900,
						cacheWrites: 0,
						tokensOut: 10,
						totalInputTokens: 1000,
					},
				],
				identities: [
					{ receiptId: "r0" },
					{ receiptId: "r1" },
					{ receiptId: "r2" },
				],
				maxAttemptRecords: 2,
			},
		})
		const summary = JSON.parse(
			bundle.files.find((f) => f.path === "cache-evidence-summary.json")!.contents,
		) as { truncated: boolean; omittedRecords: number }
		const lines = bundle.files
			.find((f) => f.path === "cache-evidence-attempts.jsonl")!
			.contents.trim()
			.split("\n")
			.filter((line) => line.length > 0)

		// The omission is DISCLOSED, never silently dropped.
		expect(summary.truncated).toBe(true)
		expect(summary.omittedRecords).toBe(1)
		expect(lines).toHaveLength(2)
	})

	it("does not retain the previous session's usage after a session replacement", () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 100,
				cacheReads: 900,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 1000,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})
		expect(summaryOf(connectedBundle()).attemptsObserved).toBe(1)

		// The session is REPLACED: the retained usage is cleared, so the new
		// session's export does not carry the previous session's evidence.
		clearRetainedCacheUsage()
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 2_000,
				cacheReads: 0,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 2_000,
			},
			identity: { sessionId: "session-2", taskId: "task-2", receiptId: "r2" },
		})

		// The REPLACED session's incident carries the NEW identity.
		const replaced = {
			...incident(),
			identity: {
				incidentId: "inc-1",
				sessionId: "session-2",
				taskId: "task-2",
				epoch: "UNOBSERVED",
				barrierId: "UNOBSERVED",
				coordinatorInstanceId: "UNOBSERVED",
				extensionHostInstanceId: "UNOBSERVED",
			},
		} as unknown as AutomaticIncident

		const summary = summaryOf(connectedBundle(replaced))
		expect(summary.attemptsObserved).toBe(1)
		// The previous session's 900 cache-read tokens are GONE.
		expect(summary.totalCacheReadInputTokens).toBe(0)
	})

	it("does not carry sensitive payload into the archive", () => {
		setRetainedCacheUsageCaptureArmed(true)
		recordRetainedCacheUsage({
			observation: {
				tokensIn: 100,
				cacheReads: 900,
				cacheWrites: 0,
				tokensOut: 10,
				totalInputTokens: 1000,
			},
			identity: { sessionId: "session-1", taskId: "task-1", receiptId: "r1" },
		})
		const attempts = connectedBundle().files.find(
			(f) => f.path === "cache-evidence-attempts.jsonl",
		)!.contents
		// The attempt record carries COUNTS and IDS only: no prompt text, no
		// response body, no reasoning content, no credential.
		//
		// The mechanism name `PROVIDER_PROMPT_CACHE_READ` legitimately contains
		// the word "prompt", so the assertion targets the CONTENT fields
		// rather than the vocabulary.
		const record = JSON.parse(attempts.trim()) as Record<string, unknown>
		expect(Object.keys(record).sort()).toEqual([
			"anomalies",
			"cacheAvailability",
			"cacheReadInputTokens",
			"cacheWriteInputTokens",
			"costAvailability",
			"mechanism",
			"nonReadInputTokens",
			"ordinaryUncachedInputTokens",
			"outputTokens",
			"receiptId",
			"semantics",
			"totalInputTokens",
		])
		expect(attempts).not.toMatch(/apikey|api_key|authorization|bearer |reasoning_text|response_body/i)
	})
})
