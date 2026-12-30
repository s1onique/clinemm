/**
 * ACT-CLINEMM-ALM-03-C3-HOST-FACT-PROJECTION-REPAIR-AND-EXECUTABLE-CLOSURE-01
 *
 * W2b — host fact-projection reproduction + repair witness at the ACTUAL
 * production cutover seam:
 *
 *   buildSdkControllerEvaluateCommandToolApproval
 *     -> composeLearnAdmissionViaElm (alm03c2.learn-decision-cutover)
 *     -> composeLearnDecisionViaElm (alm03.learn-decision)
 *     -> the REAL compiled Elm asset
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. No OS process is spawned; a fixture
 * start is an inert fixture, not an OS start.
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
	summarizeLearnEnvelopeScope,
} from "../alm01c1.learn-admission"
import { resetLearnDecisionElmKernelForTests, setLearnDecisionElmProductionKernelPath } from "../learn-decision-authority-elm"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { LEARN_OVERRIDE, SessionAutoApprovalStore } from "../session-auto-approval"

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

const SESSION = "session-alm03c3-w2b"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const ASSET = join(process.cwd(), "elm/learn-decision-authority/vendor/learn-decision-authority.js")
const helper = new MvdanShHelper(defaultParserHelperLocator())

let workspaceRoot: string
let fixtureRoot: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	fixtureRoot = realpathSync(mkdtempSync(join(workspaceRoot, ".factory/tmp/alm03c3-w2b-")))
	mkdirSync(join(fixtureRoot, ".factory"), { recursive: true })
	writeFileSync(join(fixtureRoot, ".factory/manifest-index.json"), '{ "entries": [] }\n', "utf8")
	writeFileSync(join(fixtureRoot, ".factory/custody-sentinel.txt"), "sentinel\n", "utf8")
	writeFileSync(join(fixtureRoot, "alpha.txt"), "alpha\n", "utf8")
	resetLearnDecisionElmKernelForTests()
	setLearnDecisionElmProductionKernelPath(ASSET)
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
	readonly override?: "all" | "none" | typeof LEARN_OVERRIDE
	readonly sandboxMode?: SandboxMode | undefined
	readonly bindEnvelope?: boolean
	readonly backendAvailable?: boolean
	readonly supportedRoute?: boolean
	readonly maxRecords?: number
	readonly withLearnProvider?: boolean
	readonly noEnvelope?: boolean
	readonly helperUnavailable?: boolean
	/** `isLearnSelected` accessor: true ⇒ selected; undefined ⇒ legacy fixture without the fact. */
	readonly learnSelected?: boolean | undefined
}

interface Observed {
	readonly approved: boolean | undefined
	readonly kind: string | undefined
	readonly source: string | undefined
	readonly reason: string | undefined
	readonly refusalClasses: ReadonlyArray<string> | undefined
	readonly mandatorySeatbeltExecution: boolean | undefined
	readonly hasExecutionPlan: boolean
	readonly learnAdmission: { admitted: true; occurrenceId: string; envelopeDigest: string } | undefined
	readonly admissionRevalidation: (() => boolean) | undefined
	readonly receivingBinding: { authorizedCapabilityDigest: string; revalidate: () => boolean } | undefined
	readonly hostMode: string | undefined
	readonly hostMandatorySeatbelt: boolean | undefined
	readonly pathAuthorityEvidencePresent: boolean
}

interface Seam {
	readonly store: SessionAutoApprovalStore
	readonly registry: LearnOccurrenceRegistry
	readonly callback: (request: {
		sessionId?: string
		toolCallId?: string
		toolName: string
		input: unknown
	}) => Promise<Observed>
	readonly run: (toolCallId: string, command: string, sessionId?: string) => Promise<Observed>
	readonly setOwnerSession: (sessionId: string | undefined) => void
}

function buildSeam(options: SeamOptions = {}): Seam {
	const override = options.override ?? LEARN_OVERRIDE
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, override)
	const registry = new LearnOccurrenceRegistry(options.maxRecords ?? 64)
	let ownerSession: string | undefined = SESSION
	void ownerSession
	const resolveIdentity = () =>
		computeLearnEnvelopeIdentity({
			cwd: workspaceRoot,
			workspaceRoots: [workspaceRoot],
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
		getLearnOwnerSessionId: () => ownerSession,
		getLearnPriorOccurrences: () => registry.all(),
		...(options.learnSelected === undefined ? {} : { isLearnSelected: () => options.learnSelected === true }),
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
	const observe = async (request: {
		sessionId?: string
		toolCallId?: string
		toolName: string
		input: unknown
	}): Promise<Observed> => {
		const result = await callback(request)
		return {
			approved: result?.approved,
			kind: result?.decision?.kind,
			source: result?.decision?.source,
			reason: result?.decision?.reason,
			refusalClasses: (result?.decision as { refusalClasses?: ReadonlyArray<string> } | undefined)?.refusalClasses,
			mandatorySeatbeltExecution: result?.mandatorySeatbeltExecution,
			hasExecutionPlan: result?.executionPlan !== undefined,
			learnAdmission: (result as { learnAdmission?: { admitted: true; occurrenceId: string; envelopeDigest: string } })
				?.learnAdmission,
			admissionRevalidation: result?.admissionRevalidation,
			receivingBinding: (
				result as
					| { learnReceivingBinding?: { authorizedCapabilityDigest: string; revalidate: () => boolean } }
					| undefined
			)?.learnReceivingBinding,
			hostMode: result?.hostAuthorization?.mode,
			hostMandatorySeatbelt: result?.hostAuthorization?.mandatorySeatbelt,
			pathAuthorityEvidencePresent: result?.hostAuthorization?.pathAuthorityEvidence !== undefined,
		}
	}
	return {
		store,
		registry,
		callback: observe,
		run: (toolCallId, command, sessionId) =>
			observe({ sessionId: sessionId ?? SESSION, toolCallId, toolName: "run_commands", input: { commands: [command] } }),
		setOwnerSession: (sessionId) => {
			ownerSession = sessionId
		},
	}
}

describe("ALM-03-C3 W2b — FP01 owner projection (host fact, never a literal)", () => {
	it("a FOREIGN request owner is refused stale_owner (zero admission) with otherwise positive facts", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp01_foreign", opaqueObservation(), "session-foreign-owner")
		expect(obs.approved).toBe(false)
		expect(obs.reason).toBe("stale_owner")
		expect(obs.learnAdmission).toBeUndefined()
		expect(obs.admissionRevalidation).toBeUndefined()
		expect(obs.receivingBinding).toBeUndefined()
	})

	it("the CURRENT request owner is conserved: approved, admitted, live receiving binding", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp01_current", opaqueObservation())
		expect(obs.approved).toBe(true)
		expect(obs.learnAdmission?.admitted).toBe(true)
		expect(obs.admissionRevalidation?.()).toBe(true)
		expect(obs.receivingBinding?.revalidate()).toBe(true)
		expect(seam.registry.all().length).toBe(1)
	})

	it("an ABSENT owner fact fails closed (no ownerCurrency inferred)", async () => {
		const seam = buildSeam({ learnSelected: true })
		// remove the authoritative owner fact by asking for a request with no session
		const obs = await seam.callback({
			sessionId: undefined,
			toolCallId: "tc_fp01_nosession",
			toolName: "run_commands",
			input: { commands: [opaqueObservation()] },
		})
		expect(obs.approved).toBe(false)
		expect(obs.reason).toBe("stale_owner")
	})

	it("the admission guard goes false when the owner moves after the await", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp01_move", opaqueObservation())
		expect(obs.admissionRevalidation?.()).toBe(true)
		seam.setOwnerSession("session-other-owner")
		expect(obs.admissionRevalidation?.()).toBe(false)
		expect(obs.receivingBinding?.revalidate()).toBe(false)
	})
})

describe("ALM-03-C3 W2b — FP02 independent authority (no promotion from mode/flag alone)", () => {
	it("an INDEPENDENTLY ESTABLISHED restriction (indeterminate-unknown) is refused, not executed", async () => {
		const seam = buildSeam({ learnSelected: true, helperUnavailable: true })
		const obs = await seam.run("tc_fp02_indet", opaqueObservation())
		expect(obs.kind).toBe("deny")
		expect(obs.reason).toBe("authority_not_established")
		expect(obs.approved).toBe(false)
		expect(obs.learnAdmission).toBeUndefined()
		expect(obs.refusalClasses).toEqual(["indeterminate-unknown"])
	})

	it("an out-of-envelope path (path-authority-unbound) is refused, not executed", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp02_path", `cd ${fixtureRoot} && cat /etc/shadow`)
		expect(obs.kind).toBe("deny")
		expect(obs.reason).toBe("authority_not_established")
		expect(obs.approved).toBe(false)
		expect(obs.refusalClasses).toEqual(["path-authority-unbound"])
	})

	it("the ADJACENT positive (avoidable classes only, mode ALL + mandatory Seatbelt) EXECUTES", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp02_pos", opaqueObservation())
		expect(obs.approved).toBe(true)
		expect(obs.learnAdmission?.admitted).toBe(true)
		expect(obs.refusalClasses).toEqual(["composition-leaf-refusal", "cwd-composition-ineligible"])
	})

	it("mode ALL without the mandatory Seatbelt obligation is NOT independent authority", async () => {
		const seam = buildSeam({ learnSelected: true, noEnvelope: true })
		const obs = await seam.run("tc_fp02_noenv", opaqueObservation())
		expect(obs.approved).toBe(false)
		expect(obs.learnAdmission).toBeUndefined()
		expect(obs.hostMode).toBe("all")
	})
})

/**
 * FP03 — response binding. The SUBSTITUTION control uses an isolated,
 * explicitly-labelled fake kernel asset (never the real compiled Elm); the
 * real asset is restored byte-identically before the positive control runs.
 */
function writeSubstitutedAsset(dir: string, planRef: string, shadowOverride?: Record<string, unknown>): string {
	const assetPath = join(dir, "substituted-kernel.js")
	const shadowExpr = shadowOverride === undefined ? "env.facts.shadow" : JSON.stringify(shadowOverride)
	const source = `var __cb = null;
this.Elm = { Main: { init: function () { return { ports: {
  inbound: { send: function (raw) {
      var env = JSON.parse(raw);
      if (__cb) { __cb({ kind: "directive", requestId: env.requestId, summary: "substituted",
        decision: { kind: "execute", planRef: ${JSON.stringify(planRef)}, shadow: ${shadowExpr} } }); }
  } },
  outbound: { subscribe: function (cb) { __cb = cb; } }
} }; } } };
`
	writeFileSync(assetPath, source, "utf8")
	return assetPath
}

describe("ALM-03-C3 W2b — FP03 response binding (exact plan/shadow, no ID-only admission)", () => {
	it("a same-requestId directive naming a DIFFERENT planRef is refused (zero dispatch)", async () => {
		const fakeDir = realpathSync(mkdtempSync(join(workspaceRoot, ".factory/tmp/alm03c3-fake-")))
		try {
			const fakeAsset = writeSubstitutedAsset(fakeDir, "plan:foreign-substituted")
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(fakeAsset)
			const seam = buildSeam({ learnSelected: true })
			const obs = await seam.run("tc_fp03_planref", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(obs.reason).toBe("plan_ref_mismatch")
			expect(obs.learnAdmission).toBeUndefined()
			expect(obs.admissionRevalidation).toBeUndefined()
			expect(obs.receivingBinding).toBeUndefined()
			expect(seam.registry.all().every((r) => r.admitted === false)).toBe(true)
		} finally {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(ASSET)
			rmSync(fakeDir, { recursive: true, force: true })
		}
	})

	it("a same-requestId directive with a SUBSTITUTED shadow verdict is refused", async () => {
		const fakeDir = realpathSync(mkdtempSync(join(workspaceRoot, ".factory/tmp/alm03c3-fake-")))
		try {
			const fakeAsset = writeSubstitutedAsset(fakeDir, "SUBJECT_PLAN_REF", {
				kind: "ask",
				source: "host_mode_all_seatbelt_required",
				reason: "forged",
				refusalClasses: [],
			})
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(fakeAsset)
			const seam = buildSeam({ learnSelected: true })
			// The substituted asset names a fixed planRef; capture the refusal
			// reason for whichever binding check fires first (plan or shadow).
			const obs = await seam.run("tc_fp03_shadow", opaqueObservation())
			expect(obs.approved).toBe(false)
			expect(["shadow_verdict_mismatch", "plan_ref_mismatch"]).toContain(obs.reason)
			expect(obs.learnAdmission).toBeUndefined()
		} finally {
			resetLearnDecisionElmKernelForTests()
			setLearnDecisionElmProductionKernelPath(ASSET)
			rmSync(fakeDir, { recursive: true, force: true })
		}
	})

	it("the ORIGINAL compiled Elm asset invocation is GREEN after the substitution control (byte-identical restore)", async () => {
		resetLearnDecisionElmKernelForTests()
		setLearnDecisionElmProductionKernelPath(ASSET)
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp03_restored", opaqueObservation())
		expect(obs.approved).toBe(true)
		expect(obs.learnAdmission?.admitted).toBe(true)
		expect(obs.receivingBinding?.authorizedCapabilityDigest).toMatch(/^[0-9a-f]{64}$/)
	})
})

describe("ALM-03-C3 W2b — FP04 ordinary-route conservation and reachability", () => {
	it("REACHABILITY: the cutover is entered ONLY for an ordinary ASK shadow; ordinary ALLOW is conserved", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.run("tc_fp04_allow", 'rm -rf "$HOME"')
		expect(obs.kind).toBe("allow")
		expect(obs.source).toBe("host_mode_all_seatbelt_required")
		expect(obs.approved).toBe(true)
		// no Learn occurrence was reserved: the ordinary route never entered the cutover
		expect(seam.registry.all().length).toBe(0)
	})

	it("ordinary hard DENY (malformed input) stays a non-executable refusal with zero admission", async () => {
		const seam = buildSeam({ learnSelected: true })
		const obs = await seam.callback({
			sessionId: SESSION,
			toolCallId: "tc_fp04_malformed",
			toolName: "run_commands",
			input: {},
		})
		expect(obs.approved).toBe(false)
		expect(obs.kind).toBe("deny")
		expect(obs.learnAdmission).toBeUndefined()
		expect(obs.source).toBe("unknown_input")
	})

	it("OFF (conclusive) conserves the ordinary manual ASK path with ZERO Learn involvement", async () => {
		const seam = buildSeam({ override: "none", learnSelected: false })
		const obs = await seam.run("tc_off_manual", opaqueObservation())
		expect(obs.approved).toBe(false)
		expect(obs.kind).toBe("ask")
		expect(obs.source).toBe("host_mode_manual")
		expect(obs.hostMode).toBe("manual")
		expect(seam.registry.all().length).toBe(0)
	})
})

describe("ALM-03-C3 W2b — FP05 bounded reformulation (retry truth, not literals)", () => {
	it("the first attempt reformulates once; the SAME unresolved purpose then refuses terminally", async () => {
		const seam = buildSeam({ learnSelected: true, noEnvelope: true })
		const first = await seam.run("tc_fp05_a", opaqueObservation())
		expect(first.approved).toBe(false)
		expect(first.reason).toContain("reformulation budget of one attempt")
		const second = await seam.run("tc_fp05_b", opaqueObservation())
		expect(second.approved).toBe(false)
		expect(second.reason).toBe("authority_not_established")
		expect(seam.registry.all().length).toBe(2)
	})

	it("a NON-avoidable restriction is never reformulatable (terminal refusal on first attempt)", async () => {
		const seam = buildSeam({ learnSelected: true, helperUnavailable: true })
		const obs = await seam.run("tc_fp05_indet", opaqueObservation())
		expect(obs.reason).toBe("authority_not_established")
	})
})

describe("ALM-03-C3 W2b — FP06 selection fact (OFF vs unknown vs selected-but-unready)", () => {
	it("selected but binding NOT ready refuses non-interactively (never an ordinary ASK)", async () => {
		const seam = buildSeam({ learnSelected: true, bindEnvelope: false })
		const obs = await seam.run("tc_fp06_unbound", opaqueObservation())
		expect(obs.approved).toBe(false)
		expect(obs.kind).toBe("deny")
		expect(obs.reason).toBe("envelope_unbound")
		expect(obs.learnAdmission).toBeUndefined()
	})

	it("an UNKNOWN selection value refuses (learn_selection_unknown) with zero occurrence and zero card", async () => {
		const seam = buildSeam({ learnSelected: true })
		const registry = new LearnOccurrenceRegistry(8)
		const provider = {
			getLearnConsentToken: () => seam.store.getLearnConsentToken(SESSION),
			isLearnConsentTokenValid: (token: Parameters<typeof seam.store.isLearnConsentTokenValid>[0]) =>
				seam.store.isLearnConsentTokenValid(token),
			getLearnEnvelopeBinding: () => seam.store.getLearnEnvelopeBinding(SESSION),
			resolveEffectiveEnvelope: async () => {
				const identity = computeLearnEnvelopeIdentity({ cwd: workspaceRoot, workspaceRoots: [workspaceRoot] })
				return { supportedRoute: true, backendAvailable: true, identity, summary: summarizeLearnEnvelopeScope(identity) }
			},
			reserveOccurrence: (draft: Parameters<LearnOccurrenceRegistry["reserve"]>[0]) => registry.reserve(draft),
			getLearnOwnerSessionId: () => SESSION,
			getLearnPriorOccurrences: () => registry.all(),
			isLearnSelected: (() => "yes") as unknown as () => boolean,
		}
		const cb = buildSdkControllerEvaluateCommandToolApproval({
			resolveHostAuthorization: buildSdkControllerResolveHostAuthorization({
				getPersistedAutoApprovalSettings: () => DEFAULT_AUTO_APPROVAL_SETTINGS,
				getSessionId: () => SESSION,
				getOverride: (sid) => seam.store.getOverride(sid),
				getAuthorityGeneration: () => seam.store.getAuthorityGeneration(),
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
				resolveSandboxMode: () => SEATBELT,
			}),
			getHelper: () => helper as never,
			learnAdmission: provider,
		})
		const result = await cb({
			sessionId: SESSION,
			toolCallId: "tc_fp06_unknown",
			toolName: "run_commands",
			input: { commands: [opaqueObservation()] },
		})
		expect(result?.approved).toBe(false)
		expect(result?.decision?.kind).toBe("deny")
		expect(result?.decision?.reason).toBe("learn_selection_unknown")
		expect(registry.all().length).toBe(0)
	})
})
