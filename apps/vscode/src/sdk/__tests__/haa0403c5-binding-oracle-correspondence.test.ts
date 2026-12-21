/**
 * ACT-CLINEMM-HAA-04-03-C5 — TRANSLATED DAFNY MODEL <-> ACTUAL TS DECISIONS.
 *
 * The oracle rows come from EXECUTING the verified Dafny binding model
 * (`tools/formal-verification/verification/haa0403c5.harness.dfy`) translated
 * with `dafny translate js --include-runtime` and run under bun by the ACT's
 * runner (`tools/formal-verification/verification/haa0403c5.formal-correspondence.ts`),
 * which supplies the rows through `HAA0403C5_ORACLE_PATH`. Without that env the
 * suite SKIPS (an honest skip); the runner asserts zero skipped tests.
 *
 * The ACTUAL TS decisions are taken from the REAL production seams, never
 * re-implemented here:
 *   A01 -> applyDogfoodFeatureActivationProfile + isPreparationAttributionCaptureArmed
 *   B1/B2/B3R -> joinAutomaticIncidentExportSources (the private exact-identity
 *                join + incident-scope admission) + buildCacheEvidence (the row
 *                decision and the summary reduce) over the REAL retained
 *                preparation ring and the REAL dispatch attribution projection
 *                built through the production adapter ingress
 *                (TDP03_DISPATCH_ATTRIBUTION_SINK / observePreparationAttribution)
 *   B3 -> buildCacheEvidence's projection-attribution availability / coverage
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL (deterministic in-process fixtures; no
 * network, no provider call, no paid inference). The retained/dispatch states
 * are established through the actual production ingress functions; no record,
 * attempt or usage is fabricated by this file.
 */
import { readFileSync } from "node:fs"
import {
	clearPreparationAttribution,
	getPreparationAttributionRetention,
	isPreparationAttributionCaptureArmed,
	observePreparationAttribution,
} from "@cline/core"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"
import { joinAutomaticIncidentExportSources } from "@/sdk/automatic-incident-export-sources"
import { buildCacheEvidence } from "@/sdk/cache-economics-export"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "../dogfood-feature-activation"
import {
	releaseDispatchAttributionForSession,
	setDispatchAttributionBindingResolver,
	TDP03_DISPATCH_ATTRIBUTION_SINK,
} from "../task-work-ledger/dispatch-attribution-runtime"

const ORACLE_PATH = (process.env.HAA0403C5_ORACLE_PATH ?? "").trim()
const HAS_ORACLE = ORACLE_PATH.length > 0

/** The process env the activation seam reads. */
const DOGFOOD_ENV = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
const PUBLIC_ENV = {} as NodeJS.ProcessEnv
const OVERRIDE_ENV = "CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE"

const FIXTURE_USAGE = { inputTokens: 120, outputTokens: 30, cacheReadTokens: 40, cacheWriteTokens: 5 }

const scopeBySession = new Map<string, string>()

function registerScope(sessionId: string, taskId: string): void {
	scopeBySession.set(sessionId, taskId)
}

beforeEach(() => {
	clearPreparationAttribution()
	resetDogfoodFeatureActivationProfile()
	scopeBySession.clear()
	setDispatchAttributionBindingResolver((sessionId) => {
		const taskId = scopeBySession.get(sessionId)
		if (taskId === undefined) return null
		return {
			taskId,
			observationEpoch: 0,
			committedLedgerRevision: null,
			activeItemId: null,
			bindingReadable: true,
		}
	})
})

afterEach(() => {
	for (const sessionId of scopeBySession.keys()) releaseDispatchAttributionForSession(sessionId)
	scopeBySession.clear()
	setDispatchAttributionBindingResolver(undefined)
	resetDogfoodFeatureActivationProfile()
	clearPreparationAttribution()
	delete process.env[OVERRIDE_ENV]
})

function armDogfood(): void {
	applyDogfoodFeatureActivationProfile(DOGFOOD_ENV)
	expect(isPreparationAttributionCaptureArmed()).toBe(true)
}

function armPublic(): void {
	applyDogfoodFeatureActivationProfile(PUBLIC_ENV)
	expect(isPreparationAttributionCaptureArmed()).toBe(false)
}

function observePrep(sessionId: string | undefined, taskId: string | undefined, preparationRequestId?: string): void {
	observePreparationAttribution({
		context: {
			...(sessionId !== undefined ? { sessionId } : {}),
			...(taskId !== undefined ? { taskId } : {}),
			...(preparationRequestId !== undefined ? { preparationRequestId } : {}),
		},
		originalBytes: 14_000,
		projectedBytes: 8_000,
		compositeEdge: false,
		observedAt: 1,
	})
}

function submit(sessionId: string, preparationRequestId: string, attemptId: string, runId = "run-1"): void {
	TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestSubmitted({
		sessionId,
		runId,
		iteration: 1,
		preparationRequestId,
		modelRequestId: attemptId,
		providerId: "anthropic",
	})
}

function complete(sessionId: string, preparationRequestId: string, attemptId: string, runId = "run-1"): void {
	TDP03_DISPATCH_ATTRIBUTION_SINK.onProviderRequestCompleted({
		sessionId,
		runId,
		iteration: 1,
		preparationRequestId,
		modelRequestId: attemptId,
		providerId: "anthropic",
		payload: { usageAvailable: true, ...FIXTURE_USAGE },
	})
}

function mkIncident(sessionId: string, taskId: string): AutomaticIncident {
	return {
		schemaVersion: 1,
		incidentId: `haa0403c5-incident-${sessionId}`,
		identity: {
			sessionId,
			taskId,
			epoch: 0,
			barrierId: "UNOBSERVED",
			coordinatorInstanceId: "UNOBSERVED",
			extensionHostInstanceId: "UNOBSERVED",
		},
		openedAt: new Date(0).toISOString(),
		updatedAt: new Date(0).toISOString(),
		trigger: "auto",
		revision: 1,
		observations: [],
		blockingJobIds: [],
		coverage: [],
		loss: {},
		observedPhase: "UNOBSERVED",
		completionCommitted: false,
		reconciliationTimeline: [],
	} as unknown as AutomaticIncident
}

function runJoin(sessionId: string, taskId: string) {
	const sources = joinAutomaticIncidentExportSources(mkIncident(sessionId, taskId))
	return buildCacheEvidence(sources.cacheEvidence)
}

function countsOf(built: ReturnType<typeof buildCacheEvidence>): string {
	const binding = built.summary.projectionAttribution?.dispatchBinding
	expect(binding, "the summary dispatchBinding disclosure must exist").toBeDefined()
	const c = binding!
	return [
		c.joinedPreparations,
		c.unjoinedPreparations,
		c.ambiguousPreparations,
		c.unknownIdentityPreparations,
		c.certifiedAttempts,
		c.attemptsWithKnownUsage,
		c.attemptsWithUnknownUsage,
	].join(",")
}

function statusOf(dispatch: { readonly status: string; readonly attempts?: readonly unknown[] }): string {
	if (dispatch.status === "joined") return `joined:${dispatch.attempts?.length ?? 0}`
	return dispatch.status
}

function availabilityRow(built: ReturnType<typeof buildCacheEvidence>): string {
	const projection = built.summary.projectionAttribution
	expect(projection, "the summary projectionAttribution disclosure must exist").toBeDefined()
	const coverageCode = projection!.coverage === "PARTIAL" ? 1 : 0
	return `${projection!.availability}|coverage=${coverageCode}`
}

// ---------------------------------------------------------------------------
// A01 — the dogfood activation decision (real activation seam)
// ---------------------------------------------------------------------------

function a01(profile: "dogfood" | "public", override: "absent" | "on" | "off"): string {
	resetDogfoodFeatureActivationProfile()
	clearPreparationAttribution()
	delete process.env[OVERRIDE_ENV]
	const env: NodeJS.ProcessEnv = profile === "dogfood" ? { ...DOGFOOD_ENV } : { ...PUBLIC_ENV }
	if (override === "on") env[OVERRIDE_ENV] = "1"
	if (override === "off") env[OVERRIDE_ENV] = "0"
	applyDogfoodFeatureActivationProfile(env)
	return isPreparationAttributionCaptureArmed() ? "armed" : "off"
}

const A01_DECIDERS: Record<string, () => string> = {
	"dogfood/absent": () => a01("dogfood", "absent"),
	"dogfood/on": () => a01("dogfood", "on"),
	"dogfood/off": () => a01("dogfood", "off"),
	"public/absent": () => a01("public", "absent"),
	"public/on": () => a01("public", "on"),
	"public/off": () => a01("public", "off"),
}

// ---------------------------------------------------------------------------
// B1 — the exact-identity, own-session join (real join + row decision)
// ---------------------------------------------------------------------------

const B1_DECIDERS: Record<string, () => string> = {
	"missing-identity": () => {
		const S = "S-B1-MISSING"
		const T = "T-B1-MISSING"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T)
		return statusOf(runJoin(S, T).projectionAttributionRecords[0]!.dispatch)
	},
	unique: () => {
		const S = "S-B1-UNIQUE"
		const T = "T-B1-UNIQUE"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11")
		complete(S, "PREP-K1", "ATT-11")
		return statusOf(runJoin(S, T).projectionAttributionRecords[0]!.dispatch)
	},
	zero: () => {
		const S = "S-B1-ZERO"
		const T = "T-B1-ZERO"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K2")
		submit(S, "PREP-K1", "ATT-11")
		return statusOf(runJoin(S, T).projectionAttributionRecords[0]!.dispatch)
	},
	multi: () => {
		const S = "S-B1-MULTI"
		const T = "T-B1-MULTI"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11", "run-1")
		submit(S, "PREP-K1", "ATT-12", "run-2")
		return statusOf(runJoin(S, T).projectionAttributionRecords[0]!.dispatch)
	},
	"foreign-scope": () => {
		const S = "S-B1-FOREIGN-OWN"
		const T = "T-B1-FOREIGN-OWN"
		const OTHER = "S-B1-FOREIGN-OTHER"
		registerScope(S, T)
		registerScope(OTHER, "T-B1-FOREIGN-OTHER")
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(OTHER, "PREP-K1", "ATT-11")
		return statusOf(runJoin(S, T).projectionAttributionRecords[0]!.dispatch)
	},
	"other-key-equal-usage": () => {
		const S = "S-B1-OTHER-KEY"
		const T = "T-B1-OTHER-KEY"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K4", "ATT-11")
		complete(S, "PREP-K4", "ATT-11")
		return statusOf(runJoin(S, T).projectionAttributionRecords[0]!.dispatch)
	},
}

// ---------------------------------------------------------------------------
// B2 — the archive row counts / summary reduce (real builder over real join)
// ---------------------------------------------------------------------------

const B2_DECIDERS: Record<string, () => string> = {
	"joined-one-known": () => {
		const S = "S-B2-ONE-KNOWN"
		const T = "T-B2-ONE-KNOWN"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11")
		complete(S, "PREP-K1", "ATT-11")
		return countsOf(runJoin(S, T))
	},
	"joined-two-equal-usage": () => {
		const S = "S-B2-TWO-EQUAL"
		const T = "T-B2-TWO-EQUAL"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11", "run-1")
		submit(S, "PREP-K1", "ATT-12", "run-1")
		complete(S, "PREP-K1", "ATT-11", "run-1")
		complete(S, "PREP-K1", "ATT-12", "run-1")
		return countsOf(runJoin(S, T))
	},
	"joined-known-and-unknown": () => {
		const S = "S-B2-KNOWN-UNKNOWN"
		const T = "T-B2-KNOWN-UNKNOWN"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11", "run-1")
		submit(S, "PREP-K1", "ATT-12", "run-1")
		complete(S, "PREP-K1", "ATT-11", "run-1")
		return countsOf(runJoin(S, T))
	},
	unjoined: () => {
		const S = "S-B2-UNJOINED"
		const T = "T-B2-UNJOINED"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K2")
		submit(S, "PREP-K1", "ATT-11")
		return countsOf(runJoin(S, T))
	},
	ambiguous: () => {
		const S = "S-B2-AMBIGUOUS"
		const T = "T-B2-AMBIGUOUS"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11", "run-1")
		submit(S, "PREP-K1", "ATT-12", "run-2")
		return countsOf(runJoin(S, T))
	},
	"unknown-identity": () => {
		const S = "S-B2-UNKNOWN-ID"
		const T = "T-B2-UNKNOWN-ID"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T)
		return countsOf(runJoin(S, T))
	},
	mixed: () => {
		const S = "S-B2-MIXED"
		const T = "T-B2-MIXED"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		observePrep(S, T, "PREP-K2")
		observePrep(S, T)
		observePrep(S, T, "PREP-K3")
		submit(S, "PREP-K1", "ATT-11", "run-1")
		complete(S, "PREP-K1", "ATT-11", "run-1")
		submit(S, "PREP-K3", "ATT-21", "run-a")
		submit(S, "PREP-K3", "ATT-22", "run-b")
		return countsOf(runJoin(S, T))
	},
}

// ---------------------------------------------------------------------------
// B3 — availability / coverage boundary (real builder disclosure)
// ---------------------------------------------------------------------------

const B3_DECIDERS: Record<string, () => string> = {
	"producer-absent": () => {
		const S = "S-B3-ABSENT"
		const T = "T-B3-ABSENT"
		registerScope(S, T)
		// No activation and no observation: the producer supplied NO evidence and
		// NO arming configuration (`readRetainedPreparationAttribution` undefined).
		return availabilityRow(runJoin(S, T))
	},
	"capture-disabled": () => {
		const S = "S-B3-DISABLED"
		const T = "T-B3-DISABLED"
		registerScope(S, T)
		armPublic()
		return availabilityRow(runJoin(S, T))
	},
	"no-events": () => {
		const S = "S-B3-NOEVENTS"
		const T = "T-B3-NOEVENTS"
		registerScope(S, T)
		armDogfood()
		return availabilityRow(runJoin(S, T))
	},
	truncated: () => {
		const S = "S-B3-TRUNCATED"
		const T = "T-B3-TRUNCATED"
		registerScope(S, T)
		armDogfood()
		// 257 observations into the 256-capacity global ring: one eviction. The
		// LAST observation is the incident's own scope so at least one bound record
		// remains while the ring accounting is truncated.
		for (let i = 0; i < 256; i++) observePrep("S-B3-TRUNCATED-FOREIGN", "T-B3-TRUNCATED-FOREIGN", `PREP-F${i}`)
		observePrep(S, T, "PREP-OWN")
		expect(getPreparationAttributionRetention().recordsEvicted).toBe(1)
		return availabilityRow(runJoin(S, T))
	},
	available: () => {
		const S = "S-B3-AVAILABLE"
		const T = "T-B3-AVAILABLE"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		return availabilityRow(runJoin(S, T))
	},
	"unresolved-public-absent": () => {
		const S = "S-B3-PUBLIC-ABSENT"
		const T = "T-B3-PUBLIC-ABSENT"
		registerScope(S, T)
		// PublishedBit(PublicationFor(PPublic, OAbsent)) is the armed=false bit.
		armPublic()
		return availabilityRow(runJoin(S, T))
	},
}

// ---------------------------------------------------------------------------
// B3R — incident-scope admission + row derivation (real join admission)
// ---------------------------------------------------------------------------

const B3R_DECIDERS: Record<string, () => string> = {
	"own-scope": () => {
		const S = "S-B3R-S7"
		const T = "T-B3R-S7"
		registerScope(S, T)
		registerScope("S-B3R-S8", "T-B3R-S8")
		armDogfood()
		observePrep("S-B3R-S8", "T-B3R-S8", "PREP-K1")
		observePrep(S, T, "PREP-K1")
		submit(S, "PREP-K1", "ATT-11")
		complete(S, "PREP-K1", "ATT-11")
		const built = runJoin(S, T)
		return `rows=${built.projectionAttributionRecords.length}|${countsOf(built)}`
	},
	"unknown-incident": () => {
		armDogfood()
		observePrep("S-B3R-S8", "T-B3R-S8", "PREP-K1")
		const built = runJoin("UNOBSERVED", "UNOBSERVED")
		return `rows=${built.projectionAttributionRecords.length}|${countsOf(built)}`
	},
	fault: () => {
		const S = "S-B3R-FAULT"
		const T = "T-B3R-FAULT"
		registerScope(S, T)
		armDogfood()
		observePrep(S, T, "PREP-K1")
		// The join-failure fallback is the builder's own row default: the catch
		// returns NO binding for any identity, so `buildCacheEvidence` decides the
		// row `unjoined` (identity present) from the empty binding map.
		const sources = joinAutomaticIncidentExportSources(mkIncident(S, T))
		const attribution = sources.cacheEvidence.projectionAttribution
		expect(attribution).toBeDefined()
		const built = buildCacheEvidence({
			...sources.cacheEvidence,
			projectionAttribution: {
				...(attribution!.captureArmed !== undefined ? { captureArmed: attribution!.captureArmed } : {}),
				records: attribution!.records,
				retention: attribution!.retention,
				dispatchBindings: {},
			},
		})
		return `rows=${built.projectionAttributionRecords.length}|${countsOf(built)}`
	},
	"no-retained-record": () => {
		const S = "S-B3R-NONE"
		const T = "T-B3R-NONE"
		registerScope(S, T)
		armDogfood()
		observePrep("S-B3R-S7", "T-B3R-S7", "PREP-K1")
		observePrep("S-B3R-S8", "T-B3R-S8", "PREP-K1")
		const built = runJoin(S, T)
		return `rows=${built.projectionAttributionRecords.length}|${countsOf(built)}`
	},
}

const DECIDERS: Record<string, Record<string, () => string>> = {
	A01: A01_DECIDERS,
	B1: B1_DECIDERS,
	B2: B2_DECIDERS,
	B3: B3_DECIDERS,
	B3R: B3R_DECIDERS,
}

function loadOracle(): Map<string, string> {
	const text = readFileSync(ORACLE_PATH, "utf8")
	const rows = new Map<string, string>()
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		const parts = line.split("|")
		const kind = parts[0] as string
		const tag = parts[1] as string
		expect(DECIDERS[kind], `unexpected oracle grid ${kind}`).toBeDefined()
		const key = `${kind}|${tag}`
		expect(rows.has(key), `duplicate oracle row ${key}`).toBe(false)
		rows.set(key, parts.slice(2).join("|"))
	}
	return rows
}

const oracle = HAS_ORACLE ? loadOracle() : new Map<string, string>()

const grid = HAS_ORACLE ? describe : describe.skip

grid("ACT-CLINEMM-HAA-04-03-C5 — translated Dafny oracle vs the actual TS binding decisions", () => {
	it("ORACLE_ROSTER: the executed model rows are exactly the rows this suite decides", () => {
		const expected = Object.entries(DECIDERS).flatMap(([kind, map]) => Object.keys(map).map((tag) => `${kind}|${tag}`))
		expect([...oracle.keys()].sort()).toEqual(expected.sort())
	})

	for (const [kind, deciders] of Object.entries(DECIDERS)) {
		for (const tag of Object.keys(deciders)) {
			it(`${kind}|${tag}`, () => {
				const key = `${kind}|${tag}`
				const expected = oracle.get(key)
				expect(expected, `missing oracle row ${key}`).toBeDefined()
				const actual = deciders[tag]!()
				expect(actual, `${key}: model row vs actual TS decision`).toBe(expected)
			})
		}
	}
})
