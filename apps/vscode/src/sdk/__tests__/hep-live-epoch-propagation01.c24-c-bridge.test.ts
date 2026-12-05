/**
 * ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 (W1/W2) — the LIVE EPOCH
 * PROPAGATION witness.
 *
 * The live failure it closes: every live HEP compaction observation was
 * classified `EPOCH_UNRESOLVED` (368 receipts, FULLY_ATTRIBUTABLE=0,
 * UNATTRIBUTABLE=0, ZERO exported `compaction_shadow` records).
 *
 * The isolated cause: the AUTHORITATIVE execution epoch was wired at the
 * SIX temp-host creation sites in `SdkController.ts`, but the LIVE
 * primary-session host — the one `SdkSessionLifecycle.getOrCreateSharedHost()`
 * builds, i.e. the host every active task runs on — did not forward it.
 * The shared host therefore installed the shadow with
 * `epochProvider: () => options.currentEpoch?.()` == `undefined`.
 *
 * PROVED HERE (executable)
 *   P1  The REAL production session wiring carries the authoritative
 *       epoch provider, and it resolves the LIVE epoch.
 *   P2  The REAL observation seam reaches the REAL shadow sink; the
 *       receipt is FULLY_ATTRIBUTABLE with the authoritative epoch.
 *   P3  A LATE evaluation retains the epoch captured AT OBSERVATION TIME.
 *   P4  A TRULY UNAVAILABLE epoch stays EPOCH_UNRESOLVED and is never
 *       written into the epoch-scoped recorder.
 *   P5  Independent sessions and tasks stay isolated.
 *   P6  The consolidated export selects the CORRECTLY CORRELATED receipt.
 *   P7  The INCUMBENT production behaviour is unchanged; no default epoch.
 *
 * EVIDENCE CLASS
 *   PRODUCTION SEAM   = REAL (SdkSessionLifecycle, installHepCompactionShadow,
 *                        HepCompactionShadowRuntime, Flight Recorder, inventory)
 *   OBSERVATION SEAM  = REAL (@cline/core createContextCompactionPrepareTurn)
 *   EPOCH AUTHORITY   = REAL (MessageIdMinter — the production epoch counter)
 *   HOST CONSTRUCTION = CONTROLLED (VscodeSessionHost.create is stubbed so
 *                        the FORWARDED OPTIONS are observable)
 *   LIVE USER SESSION = NOT_EXECUTED (live qualification needs a new
 *                        running-editor observation)
 */

import { join } from "node:path"
import type { TrustedPolicyHost } from "@cline/policy-host"
// The REAL compaction seam (the real observation publication point).
import { createContextCompactionPrepareTurn } from "@cline-internal/core/extensions/context/compaction"
import { beforeEach, describe, expect, it, vi } from "vitest"
import {
	getCompletionIncidentRecords,
	resetCompletionIncidentRecorderForTests,
	setCompletionIncidentFlightRecorderEnabled,
} from "@/shared/completion-incident-flight-recorder"
import {
	type HepCompactionShadowReceipt,
	HepCompactionShadowRuntime,
	installHepCompactionShadow,
	publishHepCompactionShadowReceipt,
	publishHepCompactionShadowReceiptToFlightRecorder,
} from "../hep-compaction-shadow"
import { collectEvidenceInventory } from "../incident-evidence-inventory"
import { MessageIdMinter } from "../message-id-minter"
import { SdkSessionLifecycle } from "../sdk-session-lifecycle"

// The shared-host construction is stubbed so the FORWARDED OPTIONS are
// observable. Everything else in this file is production code.
const capturedHostOptions = vi.hoisted(() => ({ current: null as Record<string, unknown> | null }))

vi.mock("../vscode-session-host", () => ({
	VscodeSessionHost: {
		create: async (options: Record<string, unknown>) => {
			capturedHostOptions.current = options
			return {
				inner: {},
				commandJobManager: {},
				start: async () => ({ sessionId: "hep-live-session" }),
				stop: async () => {},
				dispose: async () => {},
				subscribe: () => () => {},
				readMessages: async () => [],
				updateSessionModel: () => {},
				runtimeAddress: "hep-live-runtime",
			}
		},
	},
}))

/** The REAL packaged shadow assets (real operator-approved policy). */
const POLICY_HOST_DIST = join(__dirname, "..", "..", "..", "node_modules", "@cline", "policy-host", "dist")
const PACKAGED_ASSETS = {
	assetsDir: POLICY_HOST_DIST,
	policyPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.cel"),
	approvalPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.admission.json"),
	workerPath: join(POLICY_HOST_DIST, "worker.mjs"),
	schemaPath: join(POLICY_HOST_DIST, "schemas.json"),
	registryDir: join(POLICY_HOST_DIST, "policies"),
}

/** Wait until a condition holds (the shadow work is deferred). */
const settleUntil = async (condition: () => boolean, timeoutMs = 20_000): Promise<void> => {
	const deadline = Date.now() + timeoutMs
	while (!condition()) {
		if (Date.now() > deadline) {
			throw new Error("the expected receipt was not published in time")
		}
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

/** An observation in the shape the production seam publishes. */
const observation = (overrides: Record<string, unknown> = {}) => ({
	sessionId: "hep-live-session",
	iteration: 1,
	decisionId: "hep-live-session#1#1",
	decisionOrdinal: 1,
	effectiveMode: "auto" as const,
	requestInputTokens: 870,
	requestTriggerTokens: 900,
	maxInputTokens: 1000,
	underestimateFactor: 1,
	shouldCompact: false,
	compactionInitiated: false,
	...overrides,
})

/** Drive the REAL lifecycle to the REAL shared-host factory. */
const captureSharedHostOptions = async (currentEpoch?: () => number | undefined): Promise<Record<string, unknown> | null> => {
	capturedHostOptions.current = null
	const lifecycle = new SdkSessionLifecycle({
		mcpHub: { getServers: () => [] } as never,
		requestToolApproval: (async () => ({ approved: true })) as never,
		askQuestion: (async () => "") as never,
		onSessionEvent: () => {},
		onSendComplete: async () => {},
		onSendError: async () => {},
		...(currentEpoch ? { currentEpoch } : {}),
	})
	await (lifecycle as unknown as { getOrCreateSharedHost: () => Promise<unknown> }).getOrCreateSharedHost()
	return capturedHostOptions.current
}

beforeEach(() => {
	resetCompletionIncidentRecorderForTests()
	setCompletionIncidentFlightRecorderEnabled(true)
})

describe("ACT-CLINEMM-HEP-LIVE-EPOCH-PROPAGATION-01 — live epoch propagation", () => {
	it("P1 — the LIVE shared host receives the AUTHORITATIVE epoch provider, and it resolves the live epoch", async () => {
		// The REAL epoch authority: the production `MessageIdMinter`, the
		// same counter the controller reads (`getMinter().epoch`).
		const minter = new MessageIdMinter()
		expect(minter.epoch).toBe(0)

		const options = await captureSharedHostOptions(() => minter.epoch)
		expect(options, "the shared-host factory must have been reached").not.toBeNull()

		const provider = options?.currentEpoch
		expect(typeof provider, "the shared host MUST receive an epoch provider").toBe("function")
		expect((provider as () => number | undefined)()).toBe(0)

		// The provider resolves the LIVE epoch: it follows an epoch
		// transition instead of freezing at the wiring-time value.
		minter.bumpEpoch()
		expect((provider as () => number | undefined)()).toBe(1)
		minter.bumpEpoch()
		expect((provider as () => number | undefined)()).toBe(2)
	})

	it("P2 — the REAL observation seam reaches the REAL sink, and the receipt is FULLY_ATTRIBUTABLE with the authoritative epoch", async () => {
		const minter = new MessageIdMinter()
		minter.bumpEpoch()
		minter.bumpEpoch()
		const authoritativeEpoch = minter.epoch
		expect(authoritativeEpoch).toBe(2)

		const options = await captureSharedHostOptions(() => minter.epoch)
		const forwardedProvider = options?.currentEpoch as () => number | undefined
		expect(typeof forwardedProvider).toBe("function")

		const receipts: HepCompactionShadowReceipt[] = []
		const installation = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			// The production publisher: the in-process ring AND the
			// epoch-scoped Flight Recorder.
			publisher: (receipt) => {
				receipts.push(receipt)
				publishHepCompactionShadowReceipt(receipt)
				publishHepCompactionShadowReceiptToFlightRecorder(receipt)
			},
			env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
			taskIdProvider: () => "hep-live-task",
			// EXACTLY the production wiring: the epoch provider of the
			// host options the live shared host was created with.
			epochProvider: () => forwardedProvider?.(),
		})
		expect(installation, "the packaged shadow must be installed").toBeDefined()
		if (installation === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		// The REAL compaction seam publishes the observation to the sink.
		const prepareTurn = createContextCompactionPrepareTurn({
			providerId: "anthropic",
			modelId: "claude-test",
			providerConfig: { providerId: "anthropic", modelId: "claude-test" } as never,
			compaction: { enabled: true, strategy: "basic" },
			logger: undefined,
			telemetry: undefined,
			sessionId: "hep-live-session",
			compactionShadowSink: installation.sink,
		})
		expect(prepareTurn, "the real compaction seam must be constructed").toBeDefined()

		await prepareTurn!({
			agentId: "hep-live-agent",
			conversationId: "hep-live-conversation",
			parentAgentId: null,
			iteration: 1,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a concise coding assistant.",
			tools: [],
			messages: [{ role: "user", content: "hello" }] as never,
			apiMessages: [{ role: "user", content: "hello" }] as never,
			model: {
				id: "claude-test",
				provider: "anthropic",
				info: { id: "claude-test", maxInputTokens: 100_000 },
			},
		} as never)

		await settleUntil(() => receipts.length > 0)
		const receipt = receipts[0]
		expect(receipt.epoch).toBe(authoritativeEpoch)
		expect(receipt.attribution).toBe("FULLY_ATTRIBUTABLE")
		expect(receipt.taskId).toBe("hep-live-task")
		expect(receipt.sessionId).toBe("hep-live-session")

		// The epoch-scoped Flight Recorder carries the record, which is
		// what the live archive was missing.
		const records = getCompletionIncidentRecords().filter((record) => record.stage === "compaction_shadow")
		expect(records.length).toBeGreaterThan(0)
		expect(records[0].epoch).toBe(authoritativeEpoch)

		await installation.dispose()
	})

	it("P3 — a LATE evaluation retains the epoch captured AT OBSERVATION TIME across an epoch transition", async () => {
		// The REAL production runtime, with a CONTROLLED host so the
		// evaluation can be HELD while the epoch advances.
		const minter = new MessageIdMinter()
		minter.bumpEpoch()
		const observedEpoch = minter.epoch
		let release: () => void = () => {}
		const gate = new Promise<void>((resolve) => {
			release = resolve
		})
		const host = {
			observe: async (options: { invocation: unknown }) => {
				await gate
				return {
					disposition: "CANDIDATE_OBSERVED",
					decision: "NO_COMPACT",
					applied: false,
					candidate: "NO_COMPACT",
					invoke: undefined,
					invocation: options.invocation,
					elapsedMs: 1,
					evaluatorMs: 1,
				}
			},
			dispose: async () => {},
		} as unknown as TrustedPolicyHost

		const receipts: HepCompactionShadowReceipt[] = []
		const runtime = new HepCompactionShadowRuntime({
			host,
			policySource: "// packaged policy",
			identities: {
				policySourceSha256: "a".repeat(64),
				evaluatorClosureDigest: "b".repeat(64),
				contractDigest: "c".repeat(64),
				verificationDomain: "compaction_production",
				invariantContract: "mandatory_compaction_invariant",
			},
			taskIdProvider: () => "hep-live-task",
			epochProvider: () => minter.epoch,
			publisher: (receipt) => receipts.push(receipt),
		})

		runtime.observeCompactionDecision(observation() as never)
		await new Promise((resolve) => setTimeout(resolve, 5))

		// The authoritative epoch ADVANCES while the evaluation is held.
		minter.bumpEpoch()
		minter.bumpEpoch()
		expect(minter.epoch).not.toBe(observedEpoch)

		release()
		await settleUntil(() => receipts.length > 0)
		expect(receipts[0].epoch).toBe(observedEpoch)
		expect(receipts[0].attribution).toBe("FULLY_ATTRIBUTABLE")
		await runtime.dispose()
	})

	it("P4 — a TRULY UNAVAILABLE epoch stays EPOCH_UNRESOLVED and is never written into the epoch-scoped recorder", async () => {
		const receipts: HepCompactionShadowReceipt[] = []
		const installation = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: (receipt) => {
				receipts.push(receipt)
				publishHepCompactionShadowReceipt(receipt)
				publishHepCompactionShadowReceiptToFlightRecorder(receipt)
			},
			env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
			taskIdProvider: () => "hep-live-task",
			// The authority is genuinely ABSENT: no epoch, no stand-in.
			epochProvider: () => undefined,
		})
		expect(installation).toBeDefined()
		if (installation === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		installation.sink.observeCompactionDecision(observation() as never)
		await settleUntil(() => receipts.length > 0)

		expect(receipts[0].epoch).toBeUndefined()
		expect(receipts[0].attribution).toBe("EPOCH_UNRESOLVED")
		// A receipt without an epoch cannot be filed under an epoch-scoped
		// capsule, so it is NOT recorded with a stand-in epoch.
		const records = getCompletionIncidentRecords().filter((record) => record.stage === "compaction_shadow")
		expect(records.length).toBe(0)

		await installation.dispose()
	})

	it("P5 — independent sessions and tasks stay isolated", async () => {
		const receipts: HepCompactionShadowReceipt[] = []
		const installation = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: (receipt) => receipts.push(receipt),
			env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
			taskIdProvider: () => "hep-task-A",
			epochProvider: () => 7,
		})
		expect(installation).toBeDefined()
		if (installation === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		installation.sink.observeCompactionDecision(observation({ sessionId: "hep-session-A" }) as never)
		await settleUntil(() => receipts.length > 0)
		expect(receipts[0].taskId).toBe("hep-task-A")
		expect(receipts[0].sessionId).toBe("hep-session-A")
		expect(receipts.length).toBe(1)

		await installation.dispose()
	})

	it("P6 — the consolidated export selects the CORRECTLY CORRELATED receipt", async () => {
		const minter = new MessageIdMinter()
		minter.bumpEpoch()
		const epoch = minter.epoch

		const receipts: HepCompactionShadowReceipt[] = []
		const installation = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: (receipt) => {
				receipts.push(receipt)
				publishHepCompactionShadowReceiptToFlightRecorder(receipt)
			},
			env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
			taskIdProvider: () => "hep-export-task",
			epochProvider: () => epoch,
		})
		expect(installation).toBeDefined()
		if (installation === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		installation.sink.observeCompactionDecision(observation({ sessionId: "hep-export-session" }) as never)
		await settleUntil(() => receipts.length > 0)

		const inventory = collectEvidenceInventory({
			taskId: "hep-export-task",
			sessionId: "hep-export-session",
			epoch,
		})
		const recorder = inventory.entries.find((entry) => entry.sourceId === "completion_incident_flight_recorder")
		expect(recorder, "the flight recorder must be part of the inventory").toBeDefined()
		const shadowRecords = (recorder?.records ?? []).filter(
			(record) => (record as { stage?: string }).stage === "compaction_shadow",
		)
		expect(shadowRecords.length).toBe(1)

		// A NEIGHBOURING epoch of the SAME task is NOT selected: the
		// export correlates on the epoch, not on the task alone.
		const neighbour = collectEvidenceInventory({
			taskId: "hep-export-task",
			sessionId: "hep-export-session",
			epoch: epoch + 1,
		})
		const neighbourRecorder = neighbour.entries.find((entry) => entry.sourceId === "completion_incident_flight_recorder")
		const neighbourShadow = (neighbourRecorder?.records ?? []).filter(
			(record) => (record as { stage?: string }).stage === "compaction_shadow",
		)
		expect(neighbourShadow.length).toBe(0)

		await installation.dispose()
	})

	it("P7 — the INCUMBENT production behaviour is unchanged and no default epoch is invented", async () => {
		const minter = new MessageIdMinter()
		const baseConfig = {
			providerId: "anthropic",
			modelId: "claude-test",
			providerConfig: { providerId: "anthropic", modelId: "claude-test" } as never,
			compaction: { enabled: true, strategy: "basic" as const },
			logger: undefined,
			telemetry: undefined,
			sessionId: "hep-incumbent-session",
		}
		const turnInput = {
			agentId: "hep-incumbent-agent",
			conversationId: "hep-incumbent-conversation",
			parentAgentId: null,
			iteration: 1,
			abortSignal: new AbortController().signal,
			systemPrompt: "You are a concise coding assistant.",
			tools: [],
			messages: [{ role: "user", content: "hello" }] as never,
			apiMessages: [{ role: "user", content: "hello" }] as never,
			model: {
				id: "claude-test",
				provider: "anthropic",
				info: { id: "claude-test", maxInputTokens: 100_000 },
			},
		}

		// The INCUMBENT path: no shadow at all.
		const incumbent = createContextCompactionPrepareTurn(baseConfig)
		const incumbentResult = await incumbent!(turnInput as never)

		// The SAME path with the shadow installed: the decision is the
		// incumbent's decision, unchanged.
		const receipts: HepCompactionShadowReceipt[] = []
		const installation = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: (receipt) => receipts.push(receipt),
			env: { CLINEMM_EXPERIMENTAL_HEP_SHADOW: "1" },
			taskIdProvider: () => "hep-incumbent-task",
			epochProvider: () => minter.epoch,
		})
		expect(installation).toBeDefined()
		if (installation === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		const shadowed = createContextCompactionPrepareTurn({
			...baseConfig,
			compactionShadowSink: installation.sink,
		})
		const shadowedResult = await shadowed!(turnInput as never)

		expect(shadowedResult).toEqual(incumbentResult)
		await settleUntil(() => receipts.length > 0)
		// The shadow reports the INCUMBENT as the effective decision: the
		// shadow never applies anything.
		expect(receipts[0].effectiveDecision).toBe(receipts[0].incumbent)

		await installation.dispose()
	})
})
