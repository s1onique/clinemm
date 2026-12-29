/**
 * ACT-CLINEMM-ALM-01-C1 — W2 capability-bound Learn admission (production seam).
 *
 * Drives the REAL production closures:
 *   buildSdkControllerResolveHostAuthorization
 *     -> buildSdkControllerPathAuthorityEvidence (real filesystem)
 *     -> applySeatbeltAuthorityEnvelope (task-ALL + seatbelt-experimental)
 *   buildSdkControllerEvaluateCommandToolApproval
 *     -> MvdanShHelper (real trusted parser)
 *     -> evaluateCommandToolApprovalWithPlan (ordinary classifier runs ONCE)
 *     -> composeLearnAdmission (Learn selector at the FINAL boundary)
 *
 * Asserts: the shadow verdict is preserved verbatim; admission is possible
 * ONLY with an explicit current consent bound to the EXACT effective envelope
 * and a RESERVED occurrence; negatives fall back to the ordinary ASK.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No OS spawn.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { SandboxMode } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	computeLearnEnvelopeIdentity,
	type LearnAdmissionProvider,
	type LearnEnvelopeResolution,
	LearnOccurrenceRegistry,
	selectLearnAdmission,
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SdkInteractionCoordinator } from "../sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "../sdk-message-coordinator"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"
import { createTaskProxy } from "../task-proxy"

vi.mock("../webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))
vi.mock("@/services/telemetry", () => ({
	telemetryService: { captureGrpcResponseSize: () => {} },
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

const SESSION = "session-alm01c1-w2"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const helper = new MvdanShHelper(defaultParserHelperLocator())

let workspaceRoot: string
let fixtureRoot: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	fixtureRoot = realpathSync(mkdtempSync(join(workspaceRoot, ".factory/tmp/alm01c1-w2-")))
	mkdirSync(join(fixtureRoot, ".factory"), { recursive: true })
	writeFileSync(join(fixtureRoot, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(join(fixtureRoot, ".factory/custody-sentinel.txt"), "sentinel\n", "utf8")
	writeFileSync(join(fixtureRoot, "alpha.txt"), "alpha\n", "utf8")
})

afterAll(() => {
	try {
		rmSync(fixtureRoot, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

const opaqueObservation = (): string =>
	`cd ${fixtureRoot} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

interface SeamOptions {
	readonly override?: "all" | typeof LEARN_OVERRIDE
	readonly sandboxMode?: SandboxMode | undefined
	readonly bindEnvelope?: boolean
	/** Mutable so a test can flip the envelope the provider resolves. */
	readonly envelopeNetworkOverride?: "allow" | "deny" | undefined
	readonly backendAvailable?: boolean
	readonly supportedRoute?: boolean
	readonly maxRecords?: number
	readonly withLearnProvider?: boolean
	/** Run WITHOUT the Seatbelt envelope (no mandatory obligation composed). */
	readonly noEnvelope?: boolean
	/** The trusted parser helper is unavailable (returns the null substitution). */
	readonly helperUnavailable?: boolean
}

interface Seam {
	readonly store: SessionAutoApprovalStore
	readonly registry: LearnOccurrenceRegistry
	readonly setNetworkOverride: (value: "allow" | "deny" | undefined) => void
	readonly callback: (request: {
		sessionId?: string
		toolCallId?: string
		toolName: string
		input: unknown
	}) => Promise<unknown>
	run: (
		toolCallId: string,
		command: string,
	) => Promise<{
		approved: boolean | undefined
		kind: string | undefined
		source: string | undefined
		refusalClasses: ReadonlyArray<string> | undefined
		mandatorySeatbeltExecution: boolean | undefined
		hasExecutionPlan: boolean
		learnAdmission: { admitted: true; occurrenceId: string; envelopeDigest: string } | undefined
		admissionRevalidation: (() => boolean) | undefined
	}>
}

function buildSeam(options: SeamOptions = {}): Seam {
	const override = options.override ?? LEARN_OVERRIDE
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, override)
	const registry = new LearnOccurrenceRegistry(options.maxRecords ?? 64)
	let networkOverride = options.envelopeNetworkOverride
	const resolveIdentity = () =>
		computeLearnEnvelopeIdentity({
			cwd: workspaceRoot,
			workspaceRoots: [workspaceRoot],
			...(networkOverride === undefined ? {} : { networkOverride }),
		})
	if (options.bindEnvelope !== false) {
		const identity = resolveIdentity()
		store.bindLearnEnvelope(SESSION, identity.digest, summarizeLearnEnvelopeScope(identity))
	}
	const provider: LearnAdmissionProvider = {
		getLearnConsentToken: () => store.getLearnConsentToken(SESSION),
		isLearnConsentTokenValid: (token) => store.isLearnConsentTokenValid(token),
		getLearnEnvelopeBinding: () => store.getLearnEnvelopeBinding(SESSION),
		resolveEffectiveEnvelope: async (): Promise<LearnEnvelopeResolution> => {
			const identity = resolveIdentity()
			return {
				supportedRoute: options.supportedRoute !== false,
				backendAvailable: options.backendAvailable !== false,
				identity,
				summary: summarizeLearnEnvelopeScope(identity),
			}
		},
		reserveOccurrence: (draft) => registry.reserve(draft),
	}
	const resolveHostAuthorization = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
		getSessionId: () => SESSION,
		getOverride: (sid) => store.getOverride(sid),
		getAuthorityGeneration: () => store.getAuthorityGeneration(),
		resolveActiveTemporaryExternalCanonicalRoots: () => [],
		buildPathAuthorityEvidence: async (toolInput, temporaryExternalCanonicalRoots) =>
			buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots,
				getLastKnownWorkspaceRoot: () => workspaceRoot,
				getWorkspacePaths: async () => [workspaceRoot],
				getWorkspaceRoot: async () => workspaceRoot,
			}),
		mcpHub: undefined,
		resolveSandboxMode: () => (options.noEnvelope ? undefined : (options.sandboxMode ?? SEATBELT)),
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => (options.helperUnavailable ? ({ invoke: async () => null } as never) : (helper as never)),
		...(options.withLearnProvider === false ? {} : { learnAdmission: provider }),
	})
	return {
		store,
		registry,
		setNetworkOverride: (value) => {
			networkOverride = value
		},
		callback: (request) => callback(request),
		run: async (toolCallId: string, command: string) => {
			const input = { commands: [command] }
			const result = await callback({ sessionId: SESSION, toolCallId, toolName: "run_commands", input })
			return {
				approved: result?.approved,
				kind: result?.decision?.kind,
				source: result?.decision?.source,
				refusalClasses: (result?.decision as { refusalClasses?: ReadonlyArray<string> } | undefined)?.refusalClasses,
				mandatorySeatbeltExecution: result?.mandatorySeatbeltExecution,
				hasExecutionPlan: result?.executionPlan !== undefined,
				learnAdmission: (result as { learnAdmission?: { admitted: true; occurrenceId: string; envelopeDigest: string } })
					?.learnAdmission,
				admissionRevalidation: result?.admissionRevalidation,
			}
		},
	}
}

describe("ALM-01-C1 W2 — normative selector (pure): protections dominate Learn", () => {
	const base = {
		shadowKind: "ask",
		shadowSource: "host_mode_all_opaque_authority_indeterminate",
		shadowRefusalClasses: ["composition-leaf-refusal", "cwd-composition-ineligible"],
		hostMode: "all",
		hostMandatorySeatbelt: true,
		supportedRoute: true,
		backendAvailable: true,
		consentTokenValid: true,
		envelopeBound: true,
		envelopeMatches: true,
		exactSubjectValid: true,
		occurrenceReserved: true,
	} as const

	it("admits the fully bound discretionary opaque ASK", () => {
		const verdict = selectLearnAdmission({ ...base })
		expect(verdict.disposition).toBe("learn_admitted")
		expect(verdict.admitted).toBe(true)
	})

	it("conserves ALLOW, DENY and R5 unchanged", () => {
		expect(
			selectLearnAdmission({ ...base, shadowKind: "allow", shadowSource: "host_mode_all_seatbelt_required" }).disposition,
		).toBe("ordinary_allow")
		expect(selectLearnAdmission({ ...base, shadowKind: "deny", shadowSource: "host_hard_deny" }).disposition).toBe(
			"protected",
		)
		expect(selectLearnAdmission({ ...base, shadowSource: "risk_hard_floor" }).disposition).toBe("protected")
	})

	it("refuses an independently established/mixed refusal class", () => {
		expect(
			selectLearnAdmission({ ...base, shadowRefusalClasses: ["composition-leaf-refusal", "path-authority-unbound"] })
				.disposition,
		).toBe("protected")
		expect(selectLearnAdmission({ ...base, shadowRefusalClasses: undefined }).admitted).toBe(false)
	})

	it("refuses every missing positive predicate (fail closed)", () => {
		const missing = [
			{ hostMandatorySeatbelt: false },
			{ hostMode: "safe-only" },
			{ supportedRoute: false },
			{ backendAvailable: false },
			{ consentTokenValid: false },
			{ envelopeBound: false },
			{ envelopeMatches: false },
			{ exactSubjectValid: false },
			{ occurrenceReserved: false },
		]
		for (const patch of missing) {
			expect(selectLearnAdmission({ ...base, ...patch }).admitted).toBe(false)
		}
	})
})

describe("ALM-01-C1 W2 — capability-bound Learn admission on the production callback", () => {
	it("positive: explicit envelope-bound Learn consent admits the discretionary ASK and preserves the shadow verdict", async () => {
		const seam = buildSeam()
		const obs = await seam.run("tc_w2_pos", opaqueObservation())
		// the SHADOW verdict is preserved verbatim
		expect(obs.kind).toBe("ask")
		expect(obs.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(Array.isArray(obs.refusalClasses)).toBe(true)
		expect(obs.hasExecutionPlan).toBe(true)
		// the admission
		expect(obs.approved).toBe(true)
		expect(obs.mandatorySeatbeltExecution).toBe(true)
		expect(obs.learnAdmission?.admitted).toBe(true)
		expect(obs.learnAdmission?.occurrenceId).toMatch(/^learn:/)
		// the learning record was reserved BEFORE suppression
		expect(seam.registry.all()).toHaveLength(1)
		const rec = seam.registry.all()[0]
		expect(rec?.admitted).toBe(true)
		expect(rec?.shadowKind).toBe("ask")
		expect(rec?.shadowSource).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(rec?.envelopeDigest).toBe(obs.learnAdmission?.envelopeDigest)
		expect(rec?.toolCallId).toBe("tc_w2_pos")
		// the admission guard is live while consent+envelope are current
		expect(typeof obs.admissionRevalidation).toBe("function")
		expect(obs.admissionRevalidation?.()).toBe(true)
	})

	it("ordinary control: without the Learn provider the same invocation stays an unsuppressed ASK", async () => {
		const seam = buildSeam({ override: "all", withLearnProvider: false })
		const obs = await seam.run("tc_w2_ctrl", opaqueObservation())
		expect(obs.kind).toBe("ask")
		expect(obs.approved).toBe(false)
		expect(obs.mandatorySeatbeltExecution).toBe(false)
		expect(obs.learnAdmission).toBeUndefined()
		expect(seam.registry.all()).toHaveLength(0)
	})

	describe("ALM-01-C1 W2 — negative capability/consent cases on the production callback", () => {
		it("a capability change (effective envelope differs) prevents the stale admission", async () => {
			const seam = buildSeam()
			// the effective envelope now permits network — a different identity
			seam.setNetworkOverride("allow")
			const obs = await seam.run("tc_w2_envchange", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("consent revocation after binding admits nothing", async () => {
			const seam = buildSeam()
			seam.store.setOverride(SESSION, "none")
			const obs = await seam.run("tc_w2_revoke", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("ABA (revoke→re-select Learn) invalidates the old binding: no stale admission", async () => {
			const seam = buildSeam()
			seam.store.setOverride(SESSION, "none")
			seam.store.setOverride(SESSION, LEARN_OVERRIDE)
			const obs = await seam.run("tc_w2_aba", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("replacing Learn with plain ALL (Enforce) admits nothing", async () => {
			const seam = buildSeam()
			seam.store.setOverride(SESSION, "all")
			const obs = await seam.run("tc_w2_replaced", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
		})

		it("R5 catastrophic hard floor stays protected: no-envelope route keeps ASK/risk_hard_floor under Learn", async () => {
			// Without a mandatory Seatbelt obligation the R5 hard floor fires
			// unchanged and Learn admits nothing.
			const seam = buildSeam({ noEnvelope: true })
			const obs = await seam.run("tc_w2_r5", 'rm -rf "$HOME"')
			expect(obs.kind).toBe("ask")
			expect(obs.source).toBe("risk_hard_floor")
			expect(obs.approved).toBe(false)
			expect(obs.mandatorySeatbeltExecution).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("R5 under the mandatory envelope is the ORDINARY ALLOW (obligation honored), never a Learn admission", async () => {
			const seam = buildSeam()
			const obs = await seam.run("tc_w2_r5_env", 'rm -rf "$HOME"')
			// incumbent Seatbelt-obligation-honored behavior is UNCHANGED
			expect(obs.kind).toBe("allow")
			expect(obs.source).toBe("host_mode_all_seatbelt_required")
			expect(obs.mandatorySeatbeltExecution).toBe(true)
			// not produced by the Learn selector, and no learning record
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("backend unavailable → no Learn admission", async () => {
			const seam = buildSeam({ backendAvailable: false })
			const obs = await seam.run("tc_w2_nobackend", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("unsupported route → no Learn admission", async () => {
			const seam = buildSeam({ supportedRoute: false })
			const obs = await seam.run("tc_w2_noroute", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
		})

		it("reservation unavailable → ordinary enforcement (no unrecorded suppression)", async () => {
			const seam = buildSeam({ maxRecords: 0 })
			const obs = await seam.run("tc_w2_noreserve", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})

		it("the SAME occurrence is at-most-once: a duplicate callback call is not suppressed twice", async () => {
			const seam = buildSeam()
			const first = await seam.run("tc_w2_dup", opaqueObservation())
			expect(first.approved).toBe(true)
			const second = await seam.run("tc_w2_dup", opaqueObservation())
			expect(second.approved).toBe(false)
			expect(second.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(1)
		})

		it("a distinct occurrence (new toolCallId, same text) is admitted separately", async () => {
			const seam = buildSeam()
			const a = await seam.run("tc_w2_rep1", opaqueObservation())
			const b = await seam.run("tc_w2_rep2", opaqueObservation())
			expect(a.approved).toBe(true)
			expect(b.approved).toBe(true)
			expect(seam.registry.all()).toHaveLength(2)
			expect(a.learnAdmission?.occurrenceId).not.toBe(b.learnAdmission?.occurrenceId)
		})

		it("the admission guard goes false once consent is revoked after admission", async () => {
			const seam = buildSeam()
			const obs = await seam.run("tc_w2_guard", opaqueObservation())
			expect(obs.admissionRevalidation?.()).toBe(true)
			seam.store.setOverride(SESSION, "none")
			expect(obs.admissionRevalidation?.()).toBe(false)
		})

		it("an INDEPENDENT refusal class (indeterminate-unknown) stays protected under Learn", async () => {
			// Helper unavailable => the opaque ASK carries the explicit
			// `indeterminate-unknown` classification (not an avoidable class).
			const seam = buildSeam({ helperUnavailable: true })
			const obs = await seam.run("tc_w2_indet", opaqueObservation())
			expect(obs.kind).toBe("ask")
			expect(obs.refusalClasses).toEqual(["indeterminate-unknown"])
			expect(obs.approved).toBe(false)
			expect(obs.learnAdmission).toBeUndefined()
			expect(seam.registry.all()).toHaveLength(0)
		})
	})

	it("negative: W1 consent alone (no envelope binding) admits nothing", async () => {
		const seam = buildSeam({ bindEnvelope: false })
		const obs = await seam.run("tc_w2_nobind", opaqueObservation())
		expect(obs.approved).toBe(false)
		expect(obs.learnAdmission).toBeUndefined()
		expect(seam.registry.all()).toHaveLength(0)
	})
})

describe("ALM-01-C1 W2 — coordinator level: Learn admission suppresses card/reformulation", () => {
	const makeCoordinator = (seam: Seam) => {
		const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
		const messages = new SdkMessageCoordinator({ getTask: () => task })
		const coordinator = new SdkInteractionCoordinator({
			messages,
			getSessionId: () => SESSION,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			evaluateCommandToolApproval: (request) =>
				seam.callback({
					sessionId: SESSION,
					toolCallId: request.toolCallId,
					toolName: request.toolName,
					input: request.input,
				}) as never,
		})
		return { coordinator, task }
	}

	const request = (toolCallId: string) => ({
		agentId: "agent",
		conversationId: "conv",
		iteration: 1,
		toolCallId,
		toolName: "run_commands",
		input: { commands: [opaqueObservation()] },
		policy: { autoApprove: false },
	})

	it("positive: coordinated Learn admission returns approved with the shadow verdict, NO card and NO reformulation", async () => {
		const seam = buildSeam()
		const { coordinator, task } = makeCoordinator(seam)
		const result = await coordinator.handleRequestToolApproval(request("tc_coord_pos"))
		expect(result.approved).toBe(true)
		// the SHADOW verdict travels verbatim beside the admission
		expect(result.decision?.kind).toBe("ask")
		expect(result.decision?.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(result.mandatorySeatbeltExecution).toBe(true)
		expect(result.executionPlan).toBeDefined()
		expect(typeof result.admissionRevalidation).toBe("function")
		expect(result.admissionRevalidation?.()).toBe(true)
		// NO approval card was published for this occurrence
		expect(task.messageStateHandler.getClineMessages()).toHaveLength(0)
		// the learning record was reserved
		expect(seam.registry.all()).toHaveLength(1)
	})

	it("control: WITHOUT Learn the same request is interrupted (no admission)", async () => {
		const seam = buildSeam({ override: "all", withLearnProvider: false })
		const { coordinator } = makeCoordinator(seam)
		const result = await coordinator.handleRequestToolApproval(request("tc_coord_ctrl"))
		expect(result.approved).toBe(false)
		expect(seam.registry.all()).toHaveLength(0)
	})
})
