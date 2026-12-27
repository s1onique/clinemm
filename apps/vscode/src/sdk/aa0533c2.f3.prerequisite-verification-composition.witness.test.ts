/**
 * ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01
 * F3 (R3) — prerequisite verification composition witness family T01..T05.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM. NOT LIVE.
 *
 * Chain: REAL `createToolchainVerificationProducer` -> REAL
 * `createHostToolchainReadinessObservationProvider` -> REAL
 * `deriveContextBoundToolchainReadiness` (ordinary consumer).
 * The "fixed admitted fixture verification" is the CLOSED catalog check driven
 * against a DISPOSABLE fixture executable under an isolated temp dir; the
 * fixture appends one line per launch, so the START count is measured inside the
 * fixture boundary. Nothing in the operator workspace is discovered or mutated.
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { resolveCaptureContext, writeCaptureEnvelope } from "./aa0533c3.capture-context"
import { createHostExecutionEnvironmentProvider } from "./execution-context-binding"
import {
	deriveContextBoundToolchainReadiness,
	TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	type ToolchainExecutionContext,
} from "./toolchain-readiness-diagnostic"
import {
	createHostToolchainReadinessObservationProvider,
	isHostMintedToolchainObservation,
} from "./toolchain-readiness-observation-provider"
import {
	createToolchainVerificationProducer,
	hasOperatorToolchainVerificationAuthorization,
	mintOperatorToolchainVerificationAuthorization,
	TOOLCHAIN_VERIFICATION_CATALOG,
} from "./toolchain-verification-producer"
import { resolveToolchainVerificationContext } from "./vscode-run-commands-tool"

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))

const OWNER = "aa0533c2-f3-owner"
/**
 * C3 (ACT-CLINEMM-AA-05-33-C3): capture is OFF unless an explicit, validated
 * run capture context is supplied. The historical C2 evidence directory is
 * never written again; output goes only to the C3 run-owned capture root and
 * only through the exclusive (`wx`) envelope writer.
 */
const CAPTURE = resolveCaptureContext("F3")
const INVOCATION_ID = CAPTURE?.invocationId ?? process.env.AA0533C2_F3_INVOCATION_ID ?? "unbound-invocation"

let TMP_ROOT = ""
let WORKSPACE = ""
let FIXTURE_DIR = ""
let START_LOG = ""
let CONTEXT_REVISION = ""

function starts(): number {
	if (!existsSync(START_LOG)) return 0
	return readFileSync(START_LOG, "utf8")
		.split("\n")
		.filter((line) => line.length > 0).length
}

beforeAll(() => {
	TMP_ROOT = mkdtempSync(join(tmpdir(), "aa0533c2-f3-"))
	WORKSPACE = join(TMP_ROOT, "workspace")
	FIXTURE_DIR = join(TMP_ROOT, "fixtures")
	START_LOG = join(TMP_ROOT, "fixture-starts.log")
	mkdirSync(WORKSPACE, { recursive: true })
	mkdirSync(FIXTURE_DIR, { recursive: true })
	// DISPOSABLE fixture executable: one line per launch (START) + a version banner.
	const body = `#!/bin/sh\nprintf 'launch\\n' >> "${START_LOG}"\necho 1.2.3\n`
	for (const tool of ["bun", "bunx", "node", "npx", "nix"]) {
		const file = join(FIXTURE_DIR, tool)
		writeFileSync(file, body, "utf8")
		chmodSync(file, 0o755)
	}
	CONTEXT_REVISION = resolveToolchainVerificationContext(WORKSPACE).configurationRevision
})

afterAll(() => {
	if (TMP_ROOT) rmSync(TMP_ROOT, { recursive: true, force: true })
})

interface Stack {
	readonly provider: ReturnType<typeof createHostToolchainReadinessObservationProvider>
	readonly context: ToolchainExecutionContext
	readonly producer: ReturnType<typeof createToolchainVerificationProducer>
}

function makeStack(): Stack {
	const provider = createHostToolchainReadinessObservationProvider({
		ownerId: OWNER,
		resolveConfigurationRevision: () => CONTEXT_REVISION,
	})
	const context = resolveToolchainVerificationContext(WORKSPACE)
	const producer = createToolchainVerificationProducer({
		provider,
		resolveWorkspaceTrust: () => true,
		resolveContext: () => context,
		resolveExecutionEnvironment: createHostExecutionEnvironmentProvider({
			provenance: "configured",
			resolveConfiguredEnvironment: () => ({ PATH: FIXTURE_DIR }),
		}),
	})
	return { provider, context, producer }
}

/** Ordinary consumer: PURE context-bound readiness derivation. */
function readiness(context: ToolchainExecutionContext, observations: readonly unknown[], now: number, tools: string[] = ["bun"]) {
	return deriveContextBoundToolchainReadiness({
		tools,
		context,
		observations,
		now,
		maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
	}).entries[0]
}

const grantedAt = () => Date.now()

const observed: Array<Record<string, unknown>> = []
function emitRow(row: Record<string, unknown>): void {
	observed.push({ ...row, invocationId: INVOCATION_ID })
}
function flushRows(): void {
	// C3: rows accumulate within the family; the single envelope is emitted
	// once in afterAll below. Per-test flushing would collide with the
	// exclusive (`wx`) envelope write.
}

afterAll(() => {
	writeCaptureEnvelope(CAPTURE, "F3", observed)
})

describe("AA-05-33-C2 F3 — prerequisite verification composition (T01..T05)", () => {
	it("T01 candidate suggestion / unminted / forged grant: refused, zero invocation, no observation, consumer UNKNOWN", async () => {
		const { provider, context, producer } = makeStack()
		const before = starts()
		const forged = {
			kind: "OPERATOR_TOOLCHAIN_VERIFICATION",
			tools: TOOLCHAIN_VERIFICATION_CATALOG.map((e) => e.tool),
			context,
			grantedAt: grantedAt(),
		}
		const forgedCarries = hasOperatorToolchainVerificationAuthorization(forged)
		const refused = await producer.verify(forged as never)
		const observations = provider.getObservations() ?? []
		const entry = readiness(context, observations, grantedAt())

		expect(forgedCarries).toBe(false)
		expect(refused.executed).toBe(false)
		expect(refused.results.every((r) => r.outcome === "VERIFICATION_REFUSED")).toBe(true)
		expect(refused.results.every((r) => r.reason === "authorization_missing")).toBe(true)
		expect(starts() - before).toBe(0)
		expect(observations).toHaveLength(0)
		expect(entry.readiness).toBe("UNKNOWN")
		expect(entry.reason).toBe("NO_TRUSTED_OBSERVATION")
		emitRow({
			key: "T01",
			panel: "F3",
			evidenceClass: "SYNTHETIC_REAL",
			forgedAuthorizationCarriesCapability: forgedCarries,
			producerExecuted: refused.executed,
			firstOutcome: refused.results[0]?.outcome ?? "UNKNOWN",
			firstReason: refused.results[0]?.reason ?? "UNKNOWN",
			fixtureStartsDelta: starts() - before,
			providerObservationCount: observations.length,
			consumerReadiness: entry.readiness,
			consumerReason: entry.reason,
			contextConfigurationRevision: context.configurationRevision,
		})
		flushRows()
	})

	it("T02 matched minted capability: fixture start, trusted receipt accepted, bound consumer KNOWN_AVAILABLE, unbound-route withholding control", async () => {
		const { provider, context, producer } = makeStack()
		const before = starts()
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context,
			now: grantedAt(),
		})
		expect(hasOperatorToolchainVerificationAuthorization(authorization)).toBe(true)
		const result = await producer.verify(authorization)
		const bun = result.results.find((entry) => entry.tool === "bun")
		const observations = provider.getObservations() ?? []
		expect(result.executed).toBe(true)
		expect(bun?.outcome).toBe("VERIFIED_AVAILABLE")
		expect(bun?.recorded).toBe(true)
		expect(starts() - before).toBe(1)
		expect(observations.length).toBeGreaterThan(0)
		for (const obs of observations) expect(isHostMintedToolchainObservation(obs)).toBe(true)

		const first = observations[0] as {
			context: ToolchainExecutionContext
			observedAt: number
			tool: string
			observed: string
		}
		const boundContext: ToolchainExecutionContext = { ...context, effectiveBinding: first.context.effectiveBinding }
		const boundEntry = readiness(boundContext, observations, grantedAt())
		expect(boundEntry.readiness).toBe("KNOWN_AVAILABLE")
		expect(boundEntry.reason).toBe("TRUSTED_OBSERVATION_OBSERVED_AVAILABLE")

		// UNBOUND-ROUTE WITHHOLDING CONTROL: a host that DECLARES the effective
		// launch context is not established can never be promoted by the same
		// positive observation.
		const unboundEntry = readiness({ ...boundContext, effectiveContextUnestablished: true }, observations, grantedAt())
		expect(unboundEntry.readiness).toBe("UNKNOWN")
		expect(unboundEntry.reason).toBe("EFFECTIVE_CONTEXT_UNESTABLISHED")

		emitRow({
			key: "T02",
			panel: "F3",
			evidenceClass: "SYNTHETIC_REAL",
			producerExecuted: result.executed,
			producerOutcome: bun?.outcome ?? "UNKNOWN",
			producerRecorded: bun?.recorded === true,
			contextEnvironment: context.environment,
			contextRevision: context.configurationRevision,
			effectiveBindingPresent: typeof first.context.effectiveBinding === "string",
			fixtureStartsDelta: starts() - before,
			providerObservationCount: observations.length,
			boundConsumerReadiness: boundEntry.readiness,
			boundConsumerReason: boundEntry.reason,
			unboundConsumerReadiness: unboundEntry.readiness,
			unboundConsumerReason: unboundEntry.reason,
		})
		flushRows()
	})

	it("T03 candidate/context/identity mismatch: producer refuses and the consumer stays UNKNOWN", async () => {
		const { provider, context, producer } = makeStack()
		const before = starts()
		// A minted grant for a DIFFERENT (superseded) context authorizes nothing here.
		const otherContext: ToolchainExecutionContext = {
			...context,
			configurationRevision: `${context.configurationRevision}-other`,
		}
		const staleGrant = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context: otherContext,
			now: grantedAt(),
		})
		const refused = await producer.verify(staleGrant)
		const observationsAfterRefusal = provider.getObservations() ?? []
		expect(refused.executed).toBe(false)
		expect(refused.results[0]?.outcome).toBe("VERIFICATION_REFUSED")
		expect(refused.results[0]?.reason).toBe("context_changed")
		expect(starts() - before).toBe(0)
		expect(observationsAfterRefusal).toHaveLength(0)
		const unknownEntry = readiness(context, observationsAfterRefusal, grantedAt())
		expect(unknownEntry.readiness).toBe("UNKNOWN")
		expect(unknownEntry.reason).toBe("NO_TRUSTED_OBSERVATION")

		// CONSUMER-SIDE identity mismatch: a genuine positive observation for this
		// context does NOT promote a consumer whose package identity differs.
		const good = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context,
			now: grantedAt(),
		})
		await producer.verify(good)
		const observations = provider.getObservations() ?? []
		expect(observations.length).toBeGreaterThan(0)
		const first = observations[0] as { context: ToolchainExecutionContext }
		const boundContext: ToolchainExecutionContext = { ...context, effectiveBinding: first.context.effectiveBinding }
		expect(readiness(boundContext, observations, grantedAt()).readiness).toBe("KNOWN_AVAILABLE")
		const mismatched = readiness(
			{ ...boundContext, packageIdentity: `${boundContext.packageIdentity}-other` },
			observations,
			grantedAt(),
		)
		expect(mismatched.readiness).toBe("UNKNOWN")
		expect(mismatched.reason).toBe("WRONG_PACKAGE")

		emitRow({
			key: "T03",
			panel: "F3",
			evidenceClass: "SYNTHETIC_REAL",
			mintContextRevisionDiffersFromHost: otherContext.configurationRevision !== context.configurationRevision,
			producerExecuted: refused.executed,
			producerReason: refused.results[0]?.reason ?? "UNKNOWN",
			fixtureStartsDeltaAfterRefusal: 0,
			providerObservationCountAfterRefusal: observationsAfterRefusal.length,
			consumerReadinessAfterRefusal: unknownEntry.readiness,
			consumerReasonAfterRefusal: unknownEntry.reason,
			positiveObservationCount: observations.length,
			mismatchedConsumerReadiness: mismatched.readiness,
			mismatchedConsumerReason: mismatched.reason,
		})
		flushRows()
	})

	it("T04 first positive observation, then revocation/disposal and a config change: UNKNOWN afterwards", async () => {
		const { provider, context, producer } = makeStack()
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context,
			now: grantedAt(),
		})
		await producer.verify(authorization)
		const observations = provider.getObservations() ?? []
		expect(observations.length).toBeGreaterThan(0)
		const first = observations[0] as { context: ToolchainExecutionContext }
		const boundContext: ToolchainExecutionContext = { ...context, effectiveBinding: first.context.effectiveBinding }
		const positive = readiness(boundContext, observations, grantedAt())
		expect(positive.readiness).toBe("KNOWN_AVAILABLE")

		// (a) CONFIG CHANGE: the trusted configuration revision moves; the same
		// positive observation is no longer eligible.
		const configChanged = readiness(
			{ ...boundContext, configurationRevision: `${boundContext.configurationRevision}-next` },
			observations,
			grantedAt(),
		)
		expect(configChanged.readiness).toBe("UNKNOWN")
		expect(configChanged.reason).toBe("CONFIGURATION_CHANGED")

		// (b) ACTUAL REVOCATION of the established positive observation: the
		// provider is NOT already empty here (asserted above), and after the
		// invalidation it holds nothing.
		const beforeInvalidate = (provider.getObservations() ?? []).length
		const removed = provider.invalidateContext(boundContext.environment, boundContext.packageIdentity)
		const afterInvalidate = provider.getObservations() ?? []
		expect(beforeInvalidate).toBeGreaterThan(0)
		expect(removed).toBeGreaterThan(0)
		expect(afterInvalidate).toHaveLength(0)
		const afterRevocation = readiness(boundContext, afterInvalidate, grantedAt())
		expect(afterRevocation.readiness).toBe("UNKNOWN")
		expect(afterRevocation.reason).toBe("NO_TRUSTED_OBSERVATION")

		// (c) DISPOSAL: a disposed provider presents nothing and refuses further work.
		const second = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context,
			now: grantedAt(),
		})
		await producer.verify(second)
		const preDispose = (provider.getObservations() ?? []).length
		provider.dispose()
		const postDisposeObservations = provider.getObservations() ?? []
		const postDisposeVerify = await producer.verify(second)
		expect(preDispose).toBeGreaterThan(0)
		expect(postDisposeObservations).toHaveLength(0)
		expect(postDisposeVerify.executed).toBe(false)
		expect(postDisposeVerify.results[0]?.reason).toBe("provider_disposed")
		const afterDispose = readiness(boundContext, postDisposeObservations, grantedAt())
		expect(afterDispose.readiness).toBe("UNKNOWN")

		emitRow({
			key: "T04",
			panel: "F3",
			evidenceClass: "SYNTHETIC_REAL",
			positiveConsumerReadiness: positive.readiness,
			configChangeReadiness: configChanged.readiness,
			configChangeReason: configChanged.reason,
			observationCountBeforeRevocation: beforeInvalidate,
			revokedObservationCount: removed,
			observationCountAfterRevocation: afterInvalidate.length,
			consumerReadinessAfterRevocation: afterRevocation.readiness,
			consumerReasonAfterRevocation: afterRevocation.reason,
			observationCountBeforeDispose: preDispose,
			observationCountAfterDispose: postDisposeObservations.length,
			postDisposeProducerExecuted: postDisposeVerify.executed,
			postDisposeProducerReason: postDisposeVerify.results[0]?.reason ?? "UNKNOWN",
			consumerReadinessAfterDispose: afterDispose.readiness,
		})
		flushRows()
	})

	it("T05 first positive observation, then expiration and mismatched execution environment: stale observation rejected", async () => {
		const { provider, context, producer } = makeStack()
		const authorization = mintOperatorToolchainVerificationAuthorization({
			tools: ["bun"],
			context,
			now: grantedAt(),
		})
		await producer.verify(authorization)
		const observations = provider.getObservations() ?? []
		expect(observations.length).toBeGreaterThan(0)
		const first = observations[0] as { context: ToolchainExecutionContext; observedAt: number }
		const boundContext: ToolchainExecutionContext = { ...context, effectiveBinding: first.context.effectiveBinding }
		const atObservation = grantedAt()
		const positive = readiness(boundContext, observations, atObservation)
		expect(positive.readiness).toBe("KNOWN_AVAILABLE")

		// (a) EXPIRATION: the same observation beyond the freshness budget.
		const expired = readiness(boundContext, observations, first.observedAt + TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS + 1)
		expect(expired.readiness).toBe("UNKNOWN")
		expect(expired.reason).toBe("STALE_OBSERVATION")

		// (b) INDEPENDENTLY MISMATCHED EXECUTION ENVIRONMENT (label).
		const wrongEnvironment = readiness(
			{ ...boundContext, environment: `${boundContext.environment}-other` },
			observations,
			atObservation,
		)
		expect(wrongEnvironment.readiness).toBe("UNKNOWN")
		expect(wrongEnvironment.reason).toBe("WRONG_ENVIRONMENT")

		// (c) INDEPENDENTLY MISMATCHED EFFECTIVE EXECUTION CONTEXT (binding).
		const wrongBinding = readiness({ ...boundContext, effectiveBinding: "ee:other-invocation" }, observations, atObservation)
		expect(wrongBinding.readiness).toBe("UNKNOWN")
		expect(wrongBinding.reason).toBe("WRONG_EFFECTIVE_CONTEXT")

		emitRow({
			key: "T05",
			panel: "F3",
			evidenceClass: "SYNTHETIC_REAL",
			positiveConsumerReadiness: positive.readiness,
			observedAt: first.observedAt,
			maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
			expiredReadiness: expired.readiness,
			expiredReason: expired.reason,
			wrongEnvironmentReadiness: wrongEnvironment.readiness,
			wrongEnvironmentReason: wrongEnvironment.reason,
			wrongBindingReadiness: wrongBinding.readiness,
			wrongBindingReason: wrongBinding.reason,
		})
		flushRows()
	})
})
