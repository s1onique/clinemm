/**
 * ACT-CLINEMM-ALM-04 (W1) — deterministic Learn telemetry, corpus comparison
 * and review-only candidate export.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. The comparator and
 * reducer are the ACTUAL production functions; the frozen corpus is the REAL
 * 108-entry corpus bytes read from the admitted evidence path; writes happen
 * only inside an owned temp dir. No controller, no card, no OS effect.
 */
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	buildLearnCorpusCandidateArtifact,
	canonicalSafeFacts,
	classifyLearnOccurrence,
	exportLearnCorpusCandidateArtifact,
	FROZEN_LEARN_CORPUS_IDENTITY,
	getLearnCorpusObservations,
	getLearnModeExposure,
	type LearnCorpusIndex,
	type LearnSafeFacts,
	learnCorpusStoreCounters,
	recordLearnCorpusObservation,
	recordLearnModeExposure,
	reduceLearnCorpusDiscovery,
	renderLearnCorpusSection,
	resetLearnCorpusIndexCacheForTests,
	resetLearnCorpusTelemetryForTests,
	serializeLearnCorpusCandidateArtifact,
	verifyFrozenLearnCorpusIndex,
	verifyShippedLearnCorpusIndex,
} from "../alm04.learn-corpus-telemetry"

const getObservations = getLearnCorpusObservations

const WORKSPACE = process.cwd()
const CORPUS_PATH = join(
	WORKSPACE,
	"../../.factory/evidence/ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01/w0/frozen-AA05-34-workload-ledger-108.json",
)
const INDEX_PATH = join(WORKSPACE, "src/sdk/alm04.learn-corpus-index.json")

let corpus: LearnCorpusIndex
let scratch = ""

beforeAll(() => {
	corpus = verifyFrozenLearnCorpusIndex(readFileSync(CORPUS_PATH))
	scratch = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm04-w1-")))
})

afterAll(() => {
	try {
		rmSync(scratch, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const MATCHING: LearnSafeFacts = {
	governingDecision: "ask",
	governingSource: "host_mode_all_opaque_authority_indeterminate",
	parserCategory: "opaque",
	route: "command",
	hostMode: "all",
	outcome: "execute",
}

const NOVEL: LearnSafeFacts = {
	governingDecision: "deny",
	governingSource: "host_hard_deny",
	parserCategory: "opaque",
	route: "command",
	hostMode: "all",
	outcome: "refuse",
}

const DIVERGENT: LearnSafeFacts = { ...MATCHING, governingDecision: "allow" }

function observation(occurrenceId: string, facts: LearnSafeFacts, generation = 0) {
	return {
		sessionId: "s-alm04",
		occurrenceId,
		activationGeneration: generation,
		learnSelected: true,
		facts,
	}
}

describe("ALM-04 W1 — frozen corpus identity and fail-closed verification", () => {
	it("verifies the REAL 108-entry frozen corpus and derives only closed-vocabulary comparable cases", () => {
		expect(corpus.status).toBe("VERIFIED")
		expect(corpus.cardinality).toBe(FROZEN_LEARN_CORPUS_IDENTITY.cardinality)
		expect(corpus.sha256).toBe(FROZEN_LEARN_CORPUS_IDENTITY.sha256)
		expect(corpus.cases.length).toBe(3)
		expect(corpus.cases.every((c) => c.governingSource === "host_mode_all_opaque_authority_indeterminate")).toBe(true)
		expect(corpus.cases.every((c) => c.expectedLabel === "ask")).toBe(true)
	})

	it("rejects a digest-mismatched, malformed, partial or absent corpus and establishes nothing from it", () => {
		const tampered = readFileSync(CORPUS_PATH, "utf8").replace('"DHP-I01"', '"DHP-I99"')
		expect(verifyFrozenLearnCorpusIndex(tampered).status).toBe("INCOMPATIBLE")
		expect(verifyFrozenLearnCorpusIndex("{ not json").status).toBe("INCOMPATIBLE")
		expect(verifyFrozenLearnCorpusIndex("{}").status).toBe("INCOMPATIBLE")
		expect(verifyFrozenLearnCorpusIndex(undefined).status).toBe("UNAVAILABLE")
		// A needle inserted into the shipped index must not diverge: it is
		// verified against the SAME frozen identity.
		expect(verifyShippedLearnCorpusIndex(readFileSync(INDEX_PATH, "utf8")).status).toBe("VERIFIED")
		expect(verifyShippedLearnCorpusIndex('{"schemaVersion":"other"}').status).toBe("INCOMPATIBLE")
		expect(verifyShippedLearnCorpusIndex(undefined).status).toBe("UNAVAILABLE")
	})

	it("never infers novelty or a match from an unverified corpus", () => {
		for (const status of ["UNAVAILABLE", "INCOMPATIBLE"] as const) {
			const bad: LearnCorpusIndex = {
				status,
				cardinality: null,
				sha256: null,
				schema: null,
				cases: [],
				reason: "test",
			}
			expect(classifyLearnOccurrence(NOVEL, bad).classification).toBe("INCOMPARABLE")
			expect(classifyLearnOccurrence(MATCHING, bad).classification).toBe("INCOMPARABLE")
		}
	})

	it("classifies a real comparable known case as MATCH, an absent case as NEW_FACTS, a differing outcome as DIVERGENCE", () => {
		expect(classifyLearnOccurrence(MATCHING, corpus).classification).toBe("MATCH")
		expect(classifyLearnOccurrence(NOVEL, corpus).classification).toBe("NEW_FACTS")
		const divergence = classifyLearnOccurrence(DIVERGENT, corpus)
		expect(divergence.classification).toBe("DIVERGENCE")
		expect(divergence.expectedLabel).toBe("ask")
	})

	it("marks a redacted or incomplete projection INCOMPARABLE rather than fabricating an equality", () => {
		const redacted: LearnSafeFacts = { ...MATCHING, governingSource: null }
		expect(classifyLearnOccurrence(redacted, corpus).classification).toBe("INCOMPARABLE")
		const unknownDecision: LearnSafeFacts = { ...MATCHING, governingDecision: "unknown" }
		expect(classifyLearnOccurrence(unknownDecision, corpus).classification).toBe("INCOMPARABLE")
		// a free-text source is NOT a closed token and is projected to null
		const freeText = classifyLearnOccurrence({ ...MATCHING, governingSource: "host source with free text /tmp/x" }, corpus)
		expect(freeText.classification).toBe("INCOMPARABLE")
	})
})

describe("ALM-04 W1 — capture idempotence, distinctness and scope isolation", () => {
	it("counts a repeated callback for the SAME occurrence once and keeps distinct equal-fact occurrences distinct", () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation(observation("occ-1", NOVEL))
		recordLearnCorpusObservation(observation("occ-1", NOVEL)) // duplicate callback
		recordLearnCorpusObservation(observation("occ-2", NOVEL)) // distinct, SAME facts
		const store = learnCorpusStoreCounters()
		expect(store.duplicates).toBe(1)
		const summary = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		expect(summary.distinctObservedDecisions).toBe(2)
		expect(summary.newFactOccurrences).toBe(2)
		// one candidate row with multiplicity 2 (equal facts, distinct occurrences)
		expect(summary.candidates.length).toBe(1)
		expect(summary.candidates[0]!.multiplicity).toBe(2)
		expect(summary.candidateOccurrenceCount).toBe(2)
		expect(summary.candidates[0]!.disposition).toBe("REVIEW_REQUIRED")
		expect(summary.candidates[0]!.expectedLabelAssignment).toBe("UNASSIGNED")
	})

	it("separates the four classes disjointly and conserves the total", () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation(observation("m-1", MATCHING))
		recordLearnCorpusObservation(observation("n-1", NOVEL))
		recordLearnCorpusObservation(observation("d-1", DIVERGENT))
		recordLearnCorpusObservation(observation("i-1", { ...MATCHING, governingSource: null }))
		const store = learnCorpusStoreCounters()
		const summary = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		expect(summary.exactMatches).toBe(1)
		expect(summary.newFactOccurrences).toBe(1)
		expect(summary.divergentOutcomes).toBe(1)
		expect(summary.incomparable).toBe(1)
		expect(summary.exactMatches + summary.newFactOccurrences + summary.divergentOutcomes + summary.incomparable).toBe(
			summary.distinctObservedDecisions,
		)
		// candidates come ONLY from NEW_FACTS / DIVERGENCE
		expect(summary.candidates.length).toBe(2)
		expect(summary.candidates.every((c) => c.classification === "NEW_FACTS" || c.classification === "DIVERGENCE")).toBe(true)
	})

	it("isolates a foreign scope and never lets it leak into this scope's report", () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation(observation("own-1", NOVEL))
		recordLearnCorpusObservation({ ...observation("foreign-1", NOVEL), sessionId: "s-foreign" })
		const store = learnCorpusStoreCounters()
		const own = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		expect(own.distinctObservedDecisions).toBe(1)
		const foreign = reduceLearnCorpusDiscovery({
			sessionId: "s-other",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-other"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		expect(foreign.distinctObservedDecisions).toBe(0)
	})

	it("keeps the selected-Learn mode exposure sticky across a later OFF transition", () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation(observation("sticky-1", NOVEL))
		expect(getLearnModeExposure("s-alm04")).toBe("OBSERVED_LEARN")
		recordLearnModeExposure("s-alm04", undefined, "PROVEN_OFF_ONLY")
		expect(getLearnModeExposure("s-alm04")).toBe("OBSERVED_LEARN")
		// an unknown scope stays UNKNOWN — never implied OFF, never implied zero
		expect(getLearnModeExposure("s-never-seen")).toBe("UNKNOWN")
	})
})

describe("ALM-04 W1 — coverage honesty (COMPLETE vs lower bound vs unavailable)", () => {
	function summaryOf(
		window: null | { intervalComplete: boolean; ingressSettlementConserved: boolean; observabilityGap: boolean },
	) {
		const store = learnCorpusStoreCounters()
		return reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
	}

	it("reports UNAVAILABLE (not zero and not COMPLETE) when there is no observation window", () => {
		resetLearnCorpusTelemetryForTests()
		const summary = summaryOf(null)
		expect(summary.coverage).toBe("UNAVAILABLE")
		expect(summary.coverageReasons).toContain("no_observation_window")
	})

	it("reports COMPLETE zero only with a full trusted window and conserved ingress/settlement", () => {
		resetLearnCorpusTelemetryForTests()
		const summary = summaryOf({ intervalComplete: true, ingressSettlementConserved: true, observabilityGap: false })
		expect(summary.coverage).toBe("COMPLETE")
		expect(summary.distinctObservedDecisions).toBe(0)
		expect(summary.candidates.length).toBe(0)
		expect(summary.countsAreLowerBound).toBe(false)
	})

	it("never promotes an incomplete window, a gap or a drop to COMPLETE", () => {
		resetLearnCorpusTelemetryForTests()
		expect(summaryOf({ intervalComplete: false, ingressSettlementConserved: true, observabilityGap: false }).coverage).toBe(
			"OBSERVED_LOWER_BOUND",
		)
		expect(summaryOf({ intervalComplete: true, ingressSettlementConserved: false, observabilityGap: false }).coverage).toBe(
			"OBSERVED_LOWER_BOUND",
		)
		expect(summaryOf({ intervalComplete: true, ingressSettlementConserved: true, observabilityGap: true }).coverage).toBe(
			"OBSERVED_LOWER_BOUND",
		)
		expect(summaryOf(null).coverageReasons.length).toBeGreaterThan(0)
	})
})

describe("ALM-04 W1 — review-only candidate export and the host terminal section", () => {
	it("publishes a deterministic artifact, binds its digest to the written bytes, and is idempotent", async () => {
		resetLearnCorpusTelemetryForTests()
		resetLearnCorpusIndexCacheForTests()
		recordLearnCorpusObservation(observation("exp-1", NOVEL))
		recordLearnCorpusObservation(observation("exp-2", NOVEL))
		const store = learnCorpusStoreCounters()
		const summary = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-alm04", taskId: "t-alm04" })
		expect(artifact.candidates.length).toBe(1)
		expect(artifact.candidates[0]!.multiplicity).toBe(2)
		const first = await exportLearnCorpusCandidateArtifact({
			rootDir: scratch,
			sessionId: "s-alm04",
			taskId: "t-alm04",
			artifact,
		})
		expect(first.ok).toBe(true)
		if (!first.ok) return
		// the digest binds the ACTUAL written bytes
		const onDisk = readFileSync(join(scratch, "learn-corpus/t-alm04.json"), "utf8")
		expect(onDisk).toBe(serializeLearnCorpusCandidateArtifact(artifact))
		expect(first.receipt.bytes).toBe(Buffer.byteLength(onDisk, "utf8"))
		// idempotent repeated publication resolves the SAME receipt
		const second = await exportLearnCorpusCandidateArtifact({
			rootDir: scratch,
			sessionId: "s-alm04",
			taskId: "t-alm04",
			artifact,
		})
		expect(second.ok).toBe(true)
		if (second.ok) expect(second.receipt.sha256).toBe(first.receipt.sha256)

		// the host terminal section reports the receipt and reconciles the counts
		const report = renderLearnCorpusSection(summary, first.receipt)
		expect(report.exportState).toBe("AVAILABLE")
		expect(report.exportSha256).toBe(first.receipt.sha256)
		expect(report.candidateCount).toBe(1)
		expect(report.candidateOccurrenceCount).toBe(2)
		expect(report.markdown).toContain("Learn mode (host-generated)")
		expect(report.markdown).toContain("REVIEW_REQUIRED".length > 0 ? "expected labels: UNASSIGNED" : "")
		expect(report.markdown).toContain("expected labels: UNASSIGNED")
		expect(report.markdown).toContain(String(first.receipt.sha256))
	})

	it("reports an explicit export FAILURE with no fake path or digest, and never claims availability", async () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation(observation("fail-1", NOVEL))
		const store = learnCorpusStoreCounters()
		const summary = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-alm04", taskId: "t-fail" })
		const failed = await exportLearnCorpusCandidateArtifact({
			rootDir: undefined,
			sessionId: "s-alm04",
			taskId: "t-fail",
			artifact,
		})
		expect(failed.ok).toBe(false)
		const report = renderLearnCorpusSection(summary, null, failed.ok ? undefined : failed.reason)
		expect(report.exportState).toBe("FAILED")
		expect(report.exportReference).toBeNull()
		expect(report.exportSha256).toBeNull()
		expect(report.markdown).toContain("FAILED")
		expect(report.markdown).toContain("no file is available")
	})

	it("keeps synthetic secret/argv/prompt/path sentinels OUT of the projected facts, the artifact and the footer", async () => {
		resetLearnCorpusTelemetryForTests()
		const SECRET = "SENTINEL_NON_CREDENTIAL_VALUE_ALM04_9F3A"
		const ARGV = "curl -H Authorization:SENTINEL_HEADER_VALUE --data /Users/sentinel/private"
		// A governing source that carries free text is NOT a closed token.
		const leaky: LearnSafeFacts = {
			governingDecision: "ask",
			governingSource: `${SECRET} ${ARGV}`,
			parserCategory: "opaque",
			route: "command",
			hostMode: "all",
			outcome: "execute",
		}
		recordLearnCorpusObservation({ ...observation("secret-1", leaky), toolCallId: ARGV })
		const store = learnCorpusStoreCounters()
		const summary = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		// the leaky projection is INCOMPARABLE (never a fabricated match)
		expect(summary.incomparable).toBe(1)
		expect(summary.candidates.length).toBe(0)
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-alm04", taskId: "t-secret" })
		const bytes = serializeLearnCorpusCandidateArtifact(artifact)
		const report = renderLearnCorpusSection(summary, null)
		for (const sink of [bytes, report.markdown, canonicalSafeFacts(leaky)]) {
			expect(sink).not.toContain(SECRET)
			expect(sink).not.toContain("Bearer-SENTINEL")
			expect(sink).not.toContain("/Users/sentinel/private")
		}
	})

	it("refuses to overwrite an existing DIFFERENT artifact for the same task", async () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation(observation("mismatch-1", NOVEL))
		const store = learnCorpusStoreCounters()
		const summary = reduceLearnCorpusDiscovery({
			sessionId: "s-alm04",
			observations: getObservations(),
			modeExposure: getLearnModeExposure("s-alm04"),
			window: null,
			duplicates: store.duplicates,
			dropped: store.dropped,
			invalid: store.invalid,
			corpus,
		})
		const artifactA = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-alm04", taskId: "t-swap" })
		const artifactB = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-alm04", taskId: "t-swap" })
		const mutated = { ...artifactB, modeExposure: "PROVEN_OFF_ONLY" as const }
		const first = await exportLearnCorpusCandidateArtifact({
			rootDir: scratch,
			sessionId: "s-alm04",
			taskId: "t-swap",
			artifact: artifactA,
		})
		expect(first.ok).toBe(true)
		const second = await exportLearnCorpusCandidateArtifact({
			rootDir: scratch,
			sessionId: "s-alm04",
			taskId: "t-swap",
			artifact: mutated,
		})
		expect(second.ok).toBe(false)
		if (!second.ok) expect(second.reason).toBe("existing_artifact_mismatch")
		// the original artifact bytes are conserved (no overwrite)
		const onDisk = readFileSync(join(scratch, "learn-corpus/t-swap.json"), "utf8")
		expect(onDisk).toBe(serializeLearnCorpusCandidateArtifact(artifactA))
	})
})
