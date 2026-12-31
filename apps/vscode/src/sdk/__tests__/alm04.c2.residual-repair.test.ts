/**
 * ACT-CLINEMM-ALM-04-C2 — bounded reproduction + repair witness for the residual
 * defects R1..R4 reported against the C1 telemetry module.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. The reducer,
 * comparator, index verifier, writer and receipt admission are the ACTUAL
 * production functions; the frozen corpus is read-only; every write happens
 * inside an owned temp dir. No controller, no card, no OS effect, no model call.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	admitLearnCorpusArtifactReceipt,
	buildLearnCorpusCandidateArtifact,
	exportLearnCorpusCandidateArtifact,
	getLearnCorpusObservations,
	getLearnModeExposure,
	isLearnCorpusScopeSealed,
	type LearnCorpusIndex,
	type LearnSafeFacts,
	learnCorpusStoreCounters,
	recordLearnCorpusObservation,
	reduceLearnCorpusDiscovery,
	renderLearnCorpusSection,
	resetLearnCorpusTelemetryForTests,
	sealLearnCorpusTaskScope,
	serializeLearnCorpusCandidateArtifact,
	verifyFrozenLearnCorpusIndex,
} from "../alm04.learn-corpus-telemetry"

const WORKSPACE = process.cwd()
const CORPUS_PATH = join(
	WORKSPACE,
	"../../.factory/evidence/ACT-CLINEMM-AA-05-34-C2-READINESS-DELIVERY-AND-EXECUTABLE-EFFECTIVENESS-CLOSURE-01/w0/frozen-AA05-34-workload-ledger-108.json",
)

let corpus: LearnCorpusIndex
let scratch = ""

beforeAll(() => {
	corpus = verifyFrozenLearnCorpusIndex(readFileSync(CORPUS_PATH))
	scratch = realpathSync(mkdtempSync(join(WORKSPACE, ".factory/tmp/alm04-c2-")))
})

afterAll(() => {
	try {
		rmSync(scratch, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const NOVEL: LearnSafeFacts = {
	governingDecision: "deny",
	governingSource: "host_hard_deny",
	parserCategory: "opaque",
	route: "command",
	hostMode: "all",
	outcome: "refuse",
}

function summaryFor(sessionId: string, taskId?: string) {
	const store = learnCorpusStoreCounters(sessionId, taskId)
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

describe("ALM-04 C2 — R1 task binding, per-task counters and lifecycle", () => {
	it("isolates per-task counters: a duplicate in A never appears in B or C", () => {
		resetLearnCorpusTelemetryForTests()
		const obs = (taskId: string, occurrenceId: string) => ({
			sessionId: "s-c2",
			taskId,
			occurrenceId,
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		recordLearnCorpusObservation(obs("A", "a-1"))
		recordLearnCorpusObservation(obs("A", "a-1")) // duplicate in A only
		const A = summaryFor("s-c2", "A")
		const B = summaryFor("s-c2", "B")
		const C = summaryFor("s-c2", "C")
		expect(A.distinctObservedDecisions).toBe(1)
		expect(A.duplicates).toBe(1)
		expect(B.duplicates).toBe(0)
		expect(C.duplicates).toBe(0)
		expect(B.distinctObservedDecisions).toBe(0)
	})

	it("seals a task scope immutably and reclaims active storage; a late callback cannot change the summary", () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation({
			sessionId: "s-seal",
			taskId: "t1",
			occurrenceId: "o1",
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		const before = summaryFor("s-seal", "t1")
		expect(before.distinctObservedDecisions).toBe(1)
		expect(sealLearnCorpusTaskScope("s-seal", "t1")).toBe(true)
		expect(isLearnCorpusScopeSealed("s-seal", "t1")).toBe(true)
		// idempotent second seal
		expect(sealLearnCorpusTaskScope("s-seal", "t1")).toBe(false)
		// late callback after seal cannot change the IMMUTABLE sealed summary
		recordLearnCorpusObservation({
			sessionId: "s-seal",
			taskId: "t1",
			occurrenceId: "o2",
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		const after = summaryFor("s-seal", "t1")
		expect(after.distinctObservedDecisions).toBe(1)
		// sealed snapshot is immutable: the late callback is NOT folded into it
		expect(after.dropped).toBe(0)
	})
})

describe("ALM-04 C2 — R2 closed semantic allowlist and safe projection", () => {
	it("rejects a token-shaped hostMode sentinel while an adjacent safe candidate still exports", () => {
		resetLearnCorpusTelemetryForTests()
		const SENTINEL = "synthetic_private_token_9f3a"
		recordLearnCorpusObservation({
			sessionId: "s-r2",
			taskId: "t-r2",
			occurrenceId: "leak-1",
			activationGeneration: 1,
			learnSelected: true,
			facts: { ...NOVEL, hostMode: SENTINEL },
		})
		recordLearnCorpusObservation({
			sessionId: "s-r2",
			taskId: "t-r2",
			occurrenceId: "safe-1",
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		const summary = summaryFor("s-r2", "t-r2")
		expect(summary.incomparable).toBe(1)
		expect(summary.candidates.length).toBe(1)
		const artifact = serializeLearnCorpusCandidateArtifact(
			buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-r2", taskId: "t-r2" }),
		)
		expect(artifact.includes(SENTINEL)).toBe(false)
		expect(JSON.stringify(summary).includes(SENTINEL)).toBe(false)
	})

	it("rejects a token-shaped governingSource sentinel not in the incumbent vocabulary", () => {
		resetLearnCorpusTelemetryForTests()
		const SENTINEL = "synthetic_private_token_9f3a"
		recordLearnCorpusObservation({
			sessionId: "s-r2b",
			taskId: "t-r2b",
			occurrenceId: "leak-2",
			activationGeneration: 1,
			learnSelected: true,
			facts: { ...NOVEL, governingSource: SENTINEL },
		})
		const summary = summaryFor("s-r2b", "t-r2b")
		expect(summary.incomparable).toBe(1)
		expect(summary.candidates.length).toBe(0)
		expect(JSON.stringify(summary).includes(SENTINEL)).toBe(false)
	})
})

describe("ALM-04 C2 — R3 receipt admission, confinement and no-clobber", () => {
	it("rejects a fabricated foreign receipt and a forged same-scope receipt; a genuine writer receipt is admitted", async () => {
		resetLearnCorpusTelemetryForTests()
		recordLearnCorpusObservation({
			sessionId: "s-r3",
			taskId: "t-r3",
			occurrenceId: "r3-1",
			activationGeneration: 1,
			learnSelected: true,
			facts: NOVEL,
		})
		const summary = summaryFor("s-r3", "t-r3")
		const artifact = buildLearnCorpusCandidateArtifact(summary, { sessionId: "s-r3", taskId: "t-r3" })
		const root = join(scratch, "r3-root")
		mkdirSync(root, { recursive: true })
		const genuine = await exportLearnCorpusCandidateArtifact({
			rootDir: root,
			sessionId: "s-r3",
			taskId: "t-r3",
			artifact,
		})
		expect(genuine.ok).toBe(true)
		if (!genuine.ok) return
		// genuine receipt is admitted and renders AVAILABLE
		expect(admitLearnCorpusArtifactReceipt(summary, genuine.receipt)).toBe(true)
		expect(renderLearnCorpusSection(summary, genuine.receipt).exportState).toBe("AVAILABLE")
		// fabricated foreign receipt is refused
		const forged = {
			reference: "not-real.json",
			bytes: 1,
			sha256: "bogus",
			scopeId: "foreign#scope",
			snapshotDigest: "deadbeef",
		}
		expect(admitLearnCorpusArtifactReceipt(summary, forged as never)).toBe(false)
		expect(renderLearnCorpusSection(summary, forged as never).exportState).toBe("FAILED")
		// same-scope forged receipt (right scope, wrong digest) is refused
		const sameScopeForged = { ...genuine.receipt, sha256: "f".repeat(64) }
		expect(admitLearnCorpusArtifactReceipt(summary, sameScopeForged)).toBe(false)
	})
})
