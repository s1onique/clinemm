/**
 * ACT-CLINEMM-ALM-04-C1 — bounded reproduction + repair witness for the five
 * reported P0 defects of `alm04.learn-corpus-telemetry.ts`.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. The reducer,
 * comparator, index verifier and confined writer are the ACTUAL production
 * functions; the frozen corpus is read-only; every write happens inside an
 * owned temp dir. No controller, no card, no OS effect, no model call.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	buildLearnCorpusCandidateArtifact,
	classifyLearnOccurrence,
	exportLearnCorpusCandidateArtifact,
	getLearnCorpusObservations,
	getLearnModeExposure,
	type LearnCorpusIndex,
	type LearnSafeFacts,
	learnCorpusStoreCounters,
	recordLearnCorpusObservation,
	reduceLearnCorpusDiscovery,
	resetLearnCorpusTelemetryForTests,
	serializeLearnCorpusCandidateArtifact,
	verifyFrozenLearnCorpusIndex,
	verifyShippedLearnCorpusIndex,
} from "../alm04.learn-corpus-telemetry"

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
	scratch = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm04-c1-")))
})

afterAll(() => {
	try {
		rmSync(scratch, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const COMPLETE: LearnSafeFacts = {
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

function summaryFor(sessionId: string, taskId?: string) {
	const store = learnCorpusStoreCounters()
	return reduceLearnCorpusDiscovery({
		sessionId,
		taskId,
		observations: getLearnCorpusObservations(),
		modeExposure: getLearnModeExposure(sessionId, taskId),
		window: null,
		duplicates: store.duplicates,
		dropped: store.dropped,
		invalid: store.invalid,
		corpus,
	})
}

describe("ALM-04 C1 — P0-01 shipped-index authentication", () => {
	it("verifies the real shipped index as the ONLY authenticated roster", () => {
		expect(corpus.status).toBe("VERIFIED")
		expect(verifyShippedLearnCorpusIndex(readFileSync(INDEX_PATH, "utf8")).status).toBe("VERIFIED")
	})

	it("rejects a header-retained EMPTY index, a substituted case, a duplicate and a label change", () => {
		const raw = readFileSync(INDEX_PATH, "utf8")
		const base = JSON.parse(raw) as { cases: Array<Record<string, unknown>> }
		expect(verifyShippedLearnCorpusIndex(JSON.stringify({ ...base, cases: [] })).status).toBe("INCOMPATIBLE")
		const relabeled = { ...base, cases: base.cases.map((c, i) => (i === 0 ? { ...c, expectedLabel: "deny" } : c)) }
		expect(verifyShippedLearnCorpusIndex(JSON.stringify(relabeled)).status).toBe("INCOMPATIBLE")
		const rekeyed = { ...base, cases: base.cases.map((c, i) => (i === 0 ? { ...c, key: "DHP-I99" } : c)) }
		expect(verifyShippedLearnCorpusIndex(JSON.stringify(rekeyed)).status).toBe("INCOMPATIBLE")
		const duplicated = { ...base, cases: [...base.cases, base.cases[0]] }
		expect(verifyShippedLearnCorpusIndex(JSON.stringify(duplicated)).status).toBe("INCOMPATIBLE")
		const partial = { ...base, cases: base.cases.slice(0, 2) }
		expect(verifyShippedLearnCorpusIndex(JSON.stringify(partial)).status).toBe("INCOMPATIBLE")
		expect(verifyShippedLearnCorpusIndex('{"schemaVersion":"alm04.learn-corpus-index.v2"}').status).toBe("INCOMPATIBLE")
		expect(verifyShippedLearnCorpusIndex(undefined).status).toBe("UNAVAILABLE")
	})
})

describe("ALM-04 C1 — P0-02 comparison semantics", () => {
	it("never claims MATCH when a distinguishing observed fact is unknown or redacted", () => {
		expect(classifyLearnOccurrence(COMPLETE, corpus).classification).toBe("MATCH")
		expect(classifyLearnOccurrence({ ...COMPLETE, outcome: "unknown" }, corpus).classification).toBe("INCOMPARABLE")
		expect(classifyLearnOccurrence({ ...COMPLETE, route: "unknown" }, corpus).classification).toBe("INCOMPARABLE")
		expect(classifyLearnOccurrence({ ...COMPLETE, hostMode: null }, corpus).classification).toBe("INCOMPARABLE")
		expect(classifyLearnOccurrence({ ...COMPLETE, hostMode: "SECRET PROMPT" }, corpus).classification).toBe("INCOMPARABLE")
		expect(classifyLearnOccurrence({ ...COMPLETE, parserCategory: "unknown" }, corpus).classification).toBe("INCOMPARABLE")
	})

	it("keeps a genuinely absent safe source as NEW_FACTS and a same-domain differing decision as DIVERGENCE", () => {
		expect(classifyLearnOccurrence(NOVEL, corpus).classification).toBe("NEW_FACTS")
		const divergent = classifyLearnOccurrence({ ...COMPLETE, governingDecision: "allow" }, corpus)
		expect(divergent.classification).toBe("DIVERGENCE")
		expect(divergent.expectedLabel).toBe("ask")
		expect(divergent.relationKind).toBe("historical_label_fact_only")
		expect(classifyLearnOccurrence(COMPLETE, corpus).relationKind).toBe("historical_label_fact_only")
	})
})

describe("ALM-04 C1 — P0-03 task scoping", () => {
	it("gives each task only its own observations; a never-observed task inherits nothing", () => {
		resetLearnCorpusTelemetryForTests()
		const obs = (taskId: string, occurrenceId: string) => ({
			sessionId: "s-shared",
			taskId,
			occurrenceId,
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		recordLearnCorpusObservation(obs("A", "a-1"))
		recordLearnCorpusObservation(obs("A", "a-2"))
		recordLearnCorpusObservation(obs("B", "b-1"))
		recordLearnCorpusObservation(obs("B", "b-2"))
		expect(summaryFor("s-shared", "A").distinctObservedDecisions).toBe(2)
		expect(summaryFor("s-shared", "B").distinctObservedDecisions).toBe(2)
		const c = summaryFor("s-shared", "C")
		expect(c.distinctObservedDecisions).toBe(0)
		expect(c.modeExposure).toBe("UNKNOWN")
	})
})

describe("ALM-04 C1 — P0-04 privacy at the artifact boundary", () => {
	it("keeps a candidate-capable input clean while dropping an extra non-allowlisted field", () => {
		resetLearnCorpusTelemetryForTests()
		const sentinel = "SECRET_PROMPT_DO_NOT_LEAK_9f3a"
		recordLearnCorpusObservation({
			sessionId: "s-priv",
			taskId: "t-priv",
			occurrenceId: "priv-1",
			activationGeneration: 1,
			learnSelected: true,
			facts: { ...NOVEL, trick: sentinel } as unknown as LearnSafeFacts,
		})
		const summary = summaryFor("s-priv", "t-priv")
		expect(summary.candidates.length).toBe(1)
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-priv", taskId: "t-priv" })
		expect(serializeLearnCorpusCandidateArtifact(artifact).includes(sentinel)).toBe(false)
		expect(JSON.stringify(summary).includes(sentinel)).toBe(false)
	})

	it("normalizes a non-token hostMode sentinel to null and never makes it comparable", () => {
		resetLearnCorpusTelemetryForTests()
		const sentinel = "SECRET_PROMPT_DO_NOT_LEAK_9f3a"
		recordLearnCorpusObservation({
			sessionId: "s-priv",
			taskId: "t-priv",
			occurrenceId: "priv-2",
			activationGeneration: 1,
			learnSelected: true,
			facts: { ...NOVEL, hostMode: sentinel },
		})
		const summary = summaryFor("s-priv", "t-priv")
		expect(summary.incomparable).toBe(1)
		expect(summary.candidates.length).toBe(0)
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-priv", taskId: "t-priv" })
		expect(serializeLearnCorpusCandidateArtifact(artifact).includes(sentinel)).toBe(false)
		expect(JSON.stringify(summary).includes(sentinel)).toBe(false)
	})
})

describe("ALM-04 C1 — P0-05 confined, scoped export", () => {
	it("refuses a foreign-scope artifact and a symlinked learn-corpus directory without writing outside the root", async () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation({
			sessionId: "s-owner",
			taskId: "t-owner",
			occurrenceId: "own-1",
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		const ownerArtifact = buildLearnCorpusCandidateArtifact(summaryFor("s-owner", "t-owner"), {
			sessionId: "s-owner",
			taskId: "t-owner",
		})
		const root = join(scratch, "root")
		mkdirSync(root, { recursive: true })
		const foreign = await exportLearnCorpusCandidateArtifact({
			rootDir: root,
			sessionId: "s-attacker",
			taskId: "t-attacker",
			artifact: ownerArtifact,
		})
		expect(foreign.ok).toBe(false)

		const outside = join(scratch, "outside")
		mkdirSync(outside, { recursive: true })
		const linkRoot = join(scratch, "linkroot")
		mkdirSync(linkRoot, { recursive: true })
		symlinkSync(outside, join(linkRoot, "learn-corpus"))
		const smuggled = await exportLearnCorpusCandidateArtifact({
			rootDir: linkRoot,
			sessionId: "s-owner",
			taskId: "t-owner",
			artifact: ownerArtifact,
		})
		expect(smuggled.ok).toBe(false)

		const cleanRoot = join(scratch, "clean")
		mkdirSync(cleanRoot, { recursive: true })
		const ok = await exportLearnCorpusCandidateArtifact({
			rootDir: cleanRoot,
			sessionId: "s-owner",
			taskId: "t-owner",
			artifact: ownerArtifact,
		})
		expect(ok.ok).toBe(true)
	})
})
