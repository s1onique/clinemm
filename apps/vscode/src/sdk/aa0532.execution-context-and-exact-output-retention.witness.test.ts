/**
 * ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01
 *
 * W1 — REAL_PRODUCTION_SEAM witness for the W01 execution-context family.
 *
 * Every observation is produced by a REAL incumbent production seam:
 *   - the REAL context-bound readiness consumer
 *     (`deriveContextBoundToolchainReadiness`),
 *   - the REAL host-owned trusted observation provider
 *     (`createHostToolchainReadinessObservationProvider`), and
 *   - the REAL bounded verification producer (`createToolchainVerificationProducer`)
 *     with a host-minted operator authorization
 *     (`mintOperatorToolchainVerificationAuthorization`).
 *
 * No child process is spawned: the W1 cases here are the pure context-bound
 * readiness and producer-refusal routes. NOT LIVE. No operator PATH/HOME/secret
 * is read or mutated. Rows are emitted only when AA0532_OUT is set.
 */
import * as fs from "node:fs"
import { describe, expect, it } from "vitest"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import { createHostToolchainReadinessObservationProvider } from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	mintOperatorToolchainVerificationAuthorization,
} from "./toolchain-verification-producer"

function emitRow(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0532_OUT
	if (!out) return
	const line = `AA0532_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}`
	fs.appendFileSync(out, `${line}
`, "utf8")
}

const NOW = 1800000000000
const owner = "owner-1"
const rev = "cfg:rev-1"
const ctxA: ToolchainExecutionContext = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:inert-a",
	configurationRevision: rev,
}
const ctxB: ToolchainExecutionContext = {
	environment: "sandboxExec",
	packageIdentity: "pkg:inert-a",
	configurationRevision: rev,
}
const ctxC: ToolchainExecutionContext = {
	environment: "vscodeTerminal",
	packageIdentity: "pkg:inert-b",
	configurationRevision: rev,
}

function makeProvider() {
	return createHostToolchainReadinessObservationProvider({
		ownerId: owner,
		resolveConfigurationRevision: () => rev,
		now: () => NOW,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	})
}

describe("aa0532 W1 execution-context real-seam witness", () => {
	it("w1a: a lookup diagnostic is NOT trusted readiness", () => {
		const status = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: ctxA,
			observations: [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = status.entries[0]
		emitRow("w1a-lookup-not-readiness", { readiness: entry.readiness, reason: entry.reason })
		expect(entry.readiness).toBe("UNKNOWN")
	})

	it("w1b: a context-bound observation is consumed only in its actual context", () => {
		const provider = makeProvider()
		const recorded = provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: ctxA.environment,
			packageIdentity: ctxA.packageIdentity,
			observedAt: NOW,
		})
		expect(recorded).toBe(true)
		const observations = provider.getObservations()
		const inA = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: ctxA,
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const inB = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: ctxB,
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const rA = inA.entries[0].readiness
		const rB = inB.entries[0].readiness
		emitRow("w1b-context-bound", { readinessA: rA, readinessB: rB })
		expect(rA).toBe("KNOWN_AVAILABLE")
		expect(rB).toBe("UNKNOWN")
	})

	it("w1c: a LABEL-ONLY match with a different package is not matching readiness", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: ctxA.environment,
			packageIdentity: ctxA.packageIdentity,
			observedAt: NOW,
		})
		const observations = provider.getObservations()
		const inC = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: ctxC,
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const entry = inC.entries[0]
		emitRow("w1c-label-only-mismatch", { readiness: entry.readiness, reason: entry.reason })
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("WRONG_PACKAGE")
	})

	it("w1d: an unavailable/throwing context provider refuses and executes nothing", async () => {
		const provider = makeProvider()
		const producer = createToolchainVerificationProducer({
			provider,
			resolveWorkspaceTrust: () => true,
			resolveContext: () => {
				throw new Error("no execution context available")
			},
			now: () => NOW,
		})
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context: ctxA,
			now: NOW,
		})
		const result = await producer.verify(authorization)
		emitRow("w1d-throwing-resolver", {
			executed: result.executed,
			reason: result.results[0].reason,
		})
		expect(result.executed).toBe(false)
		expect(result.results[0].reason).toBe("context_unavailable")
	})

	it("w1e: replacing the owner withholds the earlier observation", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: ctxA.environment,
			packageIdentity: ctxA.packageIdentity,
			observedAt: NOW,
		})
		expect(provider.getObservations()?.length ?? 0).toBe(1)
		provider.replaceOwner("owner-2")
		const afterReplace = provider.getObservations()
		const status = deriveContextBoundToolchainReadiness({
			tools: ["bun"],
			context: ctxA,
			observations: afterReplace ?? [],
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		emitRow("w1e-owner-replaced", { readiness: status.entries[0].readiness })
		expect(status.entries[0].readiness).toBe("UNKNOWN")
	})

	it("w1f: readiness is scoped to the observed tool and grants nothing else", () => {
		const provider = makeProvider()
		provider.recordHostObservation({
			tool: "bun",
			observed: "AVAILABLE",
			environment: ctxA.environment,
			packageIdentity: ctxA.packageIdentity,
			observedAt: NOW,
		})
		const observations = provider.getObservations()
		const status = deriveContextBoundToolchainReadiness({
			tools: ["bun", "node"],
			context: ctxA,
			observations,
			now: NOW,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
		})
		const ready = status.entries[0].readiness
		const other = status.entries[1].readiness
		emitRow("w1f-authority-conserved", { readyToolStatus: ready, otherToolStatus: other })
		expect(ready).toBe("KNOWN_AVAILABLE")
		expect(other).toBe("UNKNOWN")
	})
})
