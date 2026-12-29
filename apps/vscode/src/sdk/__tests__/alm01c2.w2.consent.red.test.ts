/**
 * ACT-CLINEMM-ALM-01-C2 (W2) — P0-B RED witness at the REAL host consent
 * boundary (the P0-B twin of the W1 receiving witness).
 *
 * Chain (all REAL production code):
 *
 *   webview RPC payload
 *     → core/controller/state/setSessionAutoApprovalOverride (RPC ingress)
 *     → SdkController.prototype.setSessionAutoApprovalOverride (host)
 *     → SessionAutoApprovalStore (consent + Learn envelope binding)
 *
 * The witness declares the post-fix contract for P0-B. On unchanged C1 bytes
 * the direct Learn selection mints a binding WITHOUT a host-issued preview /
 * explicit confirmation, so the "must not bind" arms FAIL (RED).
 *
 *   H1  direct all-learn with NO confirmed host proposal → no binding
 *   H2  ABA (off→on) DURING the async envelope resolution → no binding
 *   H3  owner/task replacement DURING the async resolution → no binding
 *       (already fail-closed at C1; recorded as CONSERVED)
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No live model, no
 * OS process.
 */
import { setSessionAutoApprovalOverride as rpcSetSessionAutoApprovalOverride } from "@core/controller/state/setSessionAutoApprovalOverride"
import { describe, expect, it, vi } from "vitest"
import { computeLearnEnvelopeIdentity, summarizeLearnEnvelopeScope } from "../alm01c1.learn-admission"
import { Controller as SdkController } from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: { get: () => ({ getGlobalSettingsKey: () => "default" }) },
}))
vi.mock("@services/telemetry", () => ({
	TerminalUserInterventionAction: { PROCESS_WHILE_RUNNING: "process_while_running" },
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))
vi.mock("@/services/telemetry", () => ({
	telemetryService: {
		captureTerminalUserIntervention: () => {},
		captureTerminalExecution: () => {},
		captureGrpcResponseSize: () => {},
	},
}))
vi.mock("../../config", () => ({
	ClineEnv: {
		config: () => ({
			apiBaseUrl: "https://api.cline.bot",
			appBaseUrl: "https://app.cline.bot",
			environment: "test",
		}),
	},
	ClineEndpoint: {
		initialize: vi.fn(),
		get instance() {
			return undefined
		},
		config: () => ({ isSelfHosted: () => false }),
		isSelfHosted: () => false,
	},
}))
vi.mock("../../services/banner/BannerService", () => ({
	BannerService: {
		get: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		initialize: vi.fn(() => ({ getActiveBanners: vi.fn(() => []), getWelcomeBanners: vi.fn(() => []) })),
		reset: vi.fn(),
	},
}))

const SESSION = "session-alm01c2-w2consent"
const WORKSPACE = "/tmp/alm01c2-w2-workspace"

interface Deferred<T> {
	readonly promise: Promise<T>
	resolve: (value: T) => void
}
function deferred<T>(): Deferred<T> {
	let resolve!: (value: T) => void
	const promise = new Promise<T>((res) => {
		resolve = res
	})
	return { promise, resolve }
}

function envelope() {
	const identity = computeLearnEnvelopeIdentity({ cwd: WORKSPACE, workspaceRoots: [WORKSPACE] })
	return {
		supportedRoute: true,
		backendAvailable: true,
		identity,
		summary: summarizeLearnEnvelopeScope(identity),
	}
}

/**
 * The REAL `SdkController.setSessionAutoApprovalOverride` prototype method,
 * driven through the REAL RPC ingress handler. The fixture `this` supplies the
 * production collaborators the method reads (sessions, the real store, the
 * rebuild scheduler hook, postStateToWebview) and an envelope resolver whose
 * value is computed by the REAL identity helper.
 */
function buildHostSeam(options: {
	readonly store?: SessionAutoApprovalStore
	readonly sessionId?: string
	readonly resolve?: () => Promise<ReturnType<typeof envelope>>
}) {
	const store = options.store ?? new SessionAutoApprovalStore()
	let activeSessionId: string | undefined = options.sessionId ?? SESSION
	const envelopePromise = options.resolve ?? (async () => envelope())
	const thisObj = {
		sessions: { getActiveSession: () => (activeSessionId ? { sessionId: activeSessionId } : undefined) },
		sessionAutoApproval: store,
		sessionAutoApprovalRebuild: { handleOverrideChanged: () => false },
		postStateToWebview: async () => undefined,
		resolveLearnEffectiveEnvelope: () => envelopePromise(),
	}
	const controllerProxy = {
		setSessionAutoApprovalOverride: (value: string, learnProposalId?: string) =>
			(
				SdkController.prototype as unknown as {
					setSessionAutoApprovalOverride: (this: unknown, value: string, id?: string) => Promise<void>
				}
			).setSessionAutoApprovalOverride.call(thisObj, value, learnProposalId),
		previewSessionLearnEnvelope: () =>
			(
				SdkController.prototype as unknown as {
					previewSessionLearnEnvelope: (this: unknown) => Promise<{ proposalId: string }>
				}
			).previewSessionLearnEnvelope.call(thisObj),
	}
	const drive = async (override: string, learnProposalId?: string): Promise<void> => {
		await rpcSetSessionAutoApprovalOverride(controllerProxy as never, { override, learnProposalId } as never)
	}
	const preview = async (): Promise<{ proposalId: string }> => {
		return controllerProxy.previewSessionLearnEnvelope()
	}
	return {
		store,
		drive,
		preview,
		setActiveSession: (id: string | undefined) => {
			activeSessionId = id
		},
	}
}

describe("ALM-01-C2 W2 — P0-B host consent boundary (REAL host mutation)", () => {
	it("H1: a direct all-learn selection with NO confirmed host proposal must NOT mint a Learn binding", async () => {
		const seam = buildHostSeam({})
		await seam.drive(LEARN_OVERRIDE)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w2-h1]",
			JSON.stringify({
				override: seam.store.getOverride(SESSION),
				bindingDigest: seam.store.getLearnEnvelopeBinding(SESSION)?.envelopeDigest?.slice(0, 12) ?? "NONE",
				generation: seam.store.getAuthorityGeneration(),
			}),
		)
		// No consent before the confirmation, and no binding without a
		// host-issued preview the operator explicitly confirmed.
		expect(seam.store.getOverride(SESSION)).not.toBe(LEARN_OVERRIDE)
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})

	it("H2: ABA (off→re-enable) DURING the async envelope resolution must NOT bind the stale selection", async () => {
		const gate = deferred<ReturnType<typeof envelope>>()
		const seam = buildHostSeam({ resolve: () => gate.promise })
		const pending = seam.drive(LEARN_OVERRIDE)
		// Off then on while the host is still awaiting the envelope.
		seam.store.setOverride(SESSION, "none")
		seam.store.setOverride(SESSION, LEARN_OVERRIDE)
		const genAfterAba = seam.store.getAuthorityGeneration()
		gate.resolve(envelope())
		await pending
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w2-h2]",
			JSON.stringify({
				override: seam.store.getOverride(SESSION),
				bindingDigest: seam.store.getLearnEnvelopeBinding(SESSION)?.envelopeDigest?.slice(0, 12) ?? "NONE",
				generation: genAfterAba,
			}),
		)
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})

	it("H3 (CONSERVED): owner/task replacement DURING the async resolution already fails closed", async () => {
		const gate = deferred<ReturnType<typeof envelope>>()
		const seam = buildHostSeam({ resolve: () => gate.promise })
		const pending = seam.drive(LEARN_OVERRIDE)
		// The task is replaced: the store clears, the active session changes.
		seam.store.clearActiveOverride()
		seam.setActiveSession("session-alm01c2-w2-other")
		gate.resolve(envelope())
		await pending
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})

	it("G1: preview is NON-AUTHORIZING — selecting nothing, binding nothing", async () => {
		const seam = buildHostSeam({})
		const p = await seam.preview()
		// eslint-disable-next-line no-console
		console.log("[alm01c2-w2-g1]", JSON.stringify({ proposalId: p.proposalId.slice(0, 8) }))
		expect(p.proposalId.length).toBeGreaterThan(0)
		expect(seam.store.getOverride(SESSION)).not.toBe(LEARN_OVERRIDE)
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})

	it("G2: preview → exact confirmed proposal binds ONE authorised Learn envelope", async () => {
		const seam = buildHostSeam({})
		const p = await seam.preview()
		await seam.drive(LEARN_OVERRIDE, p.proposalId)
		const binding = seam.store.getLearnEnvelopeBinding(SESSION)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c2-w2-g2]",
			JSON.stringify({
				override: seam.store.getOverride(SESSION),
				bindingDigest: binding?.envelopeDigest?.slice(0, 12) ?? "NONE",
			}),
		)
		expect(seam.store.getOverride(SESSION)).toBe(LEARN_OVERRIDE)
		expect(binding).toBeDefined()
	})

	it("G3: a FOREIGN/unknown proposal id mints nothing", async () => {
		const seam = buildHostSeam({})
		await seam.preview()
		await seam.drive(LEARN_OVERRIDE, "foreign-proposal-id")
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})

	it("G4: a STALE proposal (generation advanced after preview) mints nothing", async () => {
		const seam = buildHostSeam({})
		const p = await seam.preview()
		// An intervening bound-authority write advances the generation.
		seam.store.setOverride(SESSION, "all")
		await seam.drive(LEARN_OVERRIDE, p.proposalId)
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})

	it("G5: a REPLAYED proposal id mints nothing the second time", async () => {
		const seam = buildHostSeam({})
		const p = await seam.preview()
		await seam.drive(LEARN_OVERRIDE, p.proposalId)
		const first = seam.store.getLearnEnvelopeBinding(SESSION)
		expect(first).toBeDefined()
		seam.store.clearActiveOverride()
		await seam.drive(LEARN_OVERRIDE, p.proposalId)
		expect(seam.store.getLearnEnvelopeBinding(SESSION)).toBeUndefined()
	})
})
