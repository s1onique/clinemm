/**
 * ACT-CLINEMM-ALM-01-C1 — W1 DECISIVE EXECUTABLE DISCRIMINATOR (RED receipt).
 *
 * Runs on UNMODIFIED source. It establishes, in one causal chain through the
 * REAL production seam (no hand-constructed verdict):
 *
 *   buildSdkControllerResolveHostAuthorization (REAL production closure)
 *     -> buildSdkControllerPathAuthorityEvidence (REAL, real filesystem)
 *     -> getCommandHostAuthorization / resolveSessionHostAuthorization
 *     -> applySeatbeltAuthorityEnvelope (task-ALL + seatbelt-experimental)
 *   -> buildSdkControllerEvaluateCommandToolApproval (REAL callback factory)
 *     -> MvdanShHelper (REAL trusted parser helper)
 *     -> evaluateCommandToolApprovalWithPlan (REAL canonical policy + R5)
 *   -> SdkInteractionCoordinator.handleRequestToolApproval (REAL coordinator)
 *   -> AgentRuntime -> counted fixture executor (no OS spawn)
 *
 * OBSERVATIONS:
 *  1. actual host authorization carries mandatory Seatbelt BEFORE policy;
 *  2. ordinary classifier returns a genuine DISCRETIONARY ASK
 *     (host_mode_all_opaque_authority_indeterminate) with refusal classes
 *     and an execution plan;
 *  3. returned EXECUTOR-SIDE obligation is FALSE on that ASK path;
 *  4. real coordinator publishes a pending approval card, NO admission
 *     before consent;
 *  5. determinate ALLOW control on the same route carries
 *     mandatorySeatbeltExecution === true; protected controls unsuppressed.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT. No OS spawn, no
 * destructive command, no live model call.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { SandboxMode } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SessionAutoApprovalStore } from "../session-auto-approval"
import { composeAndObserve, LIVE_ALL, parserHelper } from "./fixtures/aa02c3c1.composed-lifecycle-seam"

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

const SESSION = "session-alm01c1-disc"
const SEATBELT: SandboxMode = "seatbelt-experimental"
const helper = parserHelper ?? new MvdanShHelper(defaultParserHelperLocator())

let workspaceRoot: string
let fixtureRoot: string

beforeAll(() => {
	workspaceRoot = realpathSync(process.cwd())
	mkdirSync(join(workspaceRoot, ".factory/tmp"), { recursive: true })
	fixtureRoot = realpathSync(mkdtempSync(join(workspaceRoot, ".factory/tmp/alm01c1-disc-")))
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

/** Inert in-roots opaque composition whose redirects/pipeline are opaque shell tokens. */
const opaqueObservation = (): string =>
	`cd ${fixtureRoot} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`

interface ChainObservation {
	hostAuthorizationMode: string | undefined
	hostAuthorizationMandatorySeatbelt: boolean | undefined
	approved: boolean | undefined
	kind: string | undefined
	source: string | undefined
	refusalClasses: ReadonlyArray<string> | undefined
	mandatorySeatbeltExecution: boolean | undefined
	hasExecutionPlan: boolean
}

async function observeProductionChain(sandboxMode: SandboxMode | undefined, command: string): Promise<ChainObservation> {
	const store = new SessionAutoApprovalStore()
	store.setOverride(SESSION, "all")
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
		resolveSandboxMode: () => sandboxMode,
	})
	const callback = buildSdkControllerEvaluateCommandToolApproval({
		resolveHostAuthorization: (toolName, requestInput) => resolveHostAuthorization(toolName, requestInput),
		getHelper: () => helper as never,
	})
	const input = { commands: [command] }
	const resolved = await resolveHostAuthorization("run_commands", input)
	const result = await callback({ sessionId: SESSION, toolName: "run_commands", input })
	return {
		hostAuthorizationMode: resolved.hostAuthorization.mode,
		hostAuthorizationMandatorySeatbelt: resolved.hostAuthorization.mandatorySeatbelt,
		approved: result?.approved,
		kind: result?.decision?.kind,
		source: result?.decision?.source,
		refusalClasses: (result?.decision as { refusalClasses?: ReadonlyArray<string> } | undefined)?.refusalClasses,
		mandatorySeatbeltExecution: result?.mandatorySeatbeltExecution,
		hasExecutionPlan: result?.executionPlan !== undefined,
	}
}

describe("ALM-01-C1 W1 — decisive discriminator on unmodified source", () => {
	it("A — task-ALL Seatbelt envelope: opaque observation is a DISCRETIONARY ASK and the returned obligation is FALSE", async () => {
		const obs = await observeProductionChain(SEATBELT, opaqueObservation())
		expect(obs.hostAuthorizationMode).toBe("all")
		expect(obs.hostAuthorizationMandatorySeatbelt).toBe(true)
		expect(obs.kind).toBe("ask")
		expect(obs.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(obs.approved).toBe(false)
		expect(obs.hasExecutionPlan).toBe(true)
		expect(Array.isArray(obs.refusalClasses) || obs.refusalClasses === undefined).toBe(true)
		expect(obs.mandatorySeatbeltExecution).toBe(false)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w1-A]", JSON.stringify(obs))
	})

	it("B — real coordinator interrupts (card or causal reformulation) and admits NO execution absent consent", async () => {
		const { observed, status } = await composeAndObserve(
			SESSION,
			"tc_alm01c1_ask",
			{ commands: [opaqueObservation()] },
			async (sh) => {
				await LIVE_ALL(sh)
			},
			undefined,
			{ sandboxMode: SEATBELT },
		)
		expect(status).toBe("completed")
		// the verdict is the conservative discretionary ASK
		expect(observed.decision?.kind).toBe("ask")
		expect(observed.decision?.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(observed.decision?.approved).toBe(false)
		// NO command admission without consent
		expect(observed.admissions.length).toBe(0)
		// the interruption is visible: either a published card or the causal
		// reformulation delivery (a one-shot {approved:false, reason})
		const errorParts = observed.terminalParts.filter((p) => p.isError === true)
		expect(observed.publishedHits >= 1 || errorParts.length >= 1).toBe(true)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c1-w1-B]",
			JSON.stringify({
				status,
				kind: observed.decision?.kind,
				source: observed.decision?.source,
				admissions: observed.admissions.length,
				publishedHits: observed.publishedHits,
				branchHits: observed.branchHits,
				pendingOwnerAtEnd: observed.pendingOwnerAtEnd !== undefined,
				terminalParts: observed.terminalParts,
			}),
		)
	})

	it("C — determinate ALLOW control on the same route carries mandatorySeatbeltExecution === true", async () => {
		const { observed, status } = await composeAndObserve(
			SESSION,
			"tc_alm01c1_allow",
			{ commands: ["pwd"] },
			async (sh) => {
				await LIVE_ALL(sh)
			},
			undefined,
			{ sandboxMode: SEATBELT },
		)
		expect(status).toBe("completed")
		expect(observed.decision?.kind).toBe("allow")
		expect(observed.decision?.source).toBe("host_mode_all_seatbelt_required")
		expect(observed.admissions.length).toBe(1)
		const admissionContext = observed.admissions[0]?.context as { mandatorySeatbeltExecution?: boolean }
		expect(admissionContext?.mandatorySeatbeltExecution).toBe(true)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c1-w1-C]",
			JSON.stringify({
				kind: observed.decision?.kind,
				source: observed.decision?.source,
				admissions: observed.admissions.length,
				contextObligation: admissionContext?.mandatorySeatbeltExecution,
			}),
		)
	})
})

describe("ALM-01-C1 W1 — protected and no-envelope controls", () => {
	it("D — no-envelope control: same opaque invocation stays an unsuppressed ASK with obligation false", async () => {
		const obs = await observeProductionChain(undefined, opaqueObservation())
		expect(obs.hostAuthorizationMode).toBe("all")
		expect(obs.hostAuthorizationMandatorySeatbelt).toBeUndefined()
		expect(obs.kind).toBe("ask")
		expect(obs.source).toBe("host_mode_all_opaque_authority_indeterminate")
		expect(obs.mandatorySeatbeltExecution).toBe(false)
		// eslint-disable-next-line no-console
		console.log("[alm01c1-w1-D]", JSON.stringify(obs))
	})

	it("E — ungranted path authority and R5 no-envelope stay unsuppressed ASK", async () => {
		const ungranted = await observeProductionChain(SEATBELT, `cd ${fixtureRoot} && cat /etc/hosts 2>&1 | head -3; echo done`)
		expect(ungranted.kind).toBe("ask")
		expect(ungranted.approved).toBe(false)
		expect(ungranted.mandatorySeatbeltExecution).toBe(false)

		const r5 = await observeProductionChain(undefined, 'rm -rf "$HOME"')
		expect(r5.kind).toBe("ask")
		expect(r5.source).toBe("risk_hard_floor")
		expect(r5.mandatorySeatbeltExecution).toBe(false)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c1-w1-E]",
			JSON.stringify({
				ungranted: { kind: ungranted.kind, source: ungranted.source, obligation: ungranted.mandatorySeatbeltExecution },
				r5: { kind: r5.kind, source: r5.source, obligation: r5.mandatorySeatbeltExecution },
			}),
		)
	})

	it("F — explicit hard DENY dominates even under a stamped mandatory Seatbelt envelope", async () => {
		const { commandHostAuthorization } = await import("@cline/core")
		const { evaluateCommandToolApprovalWithPlan } = await import("../sdk-tool-policies")
		const base = commandHostAuthorization({
			mode: "all",
			mandatorySeatbelt: true,
			explicitDenyRules: [{ source: "alm01c1_fixture_hard_deny", pattern: /^\s*cd\s/u }],
		})
		expect(base.mode).toBe("all")
		expect(base.mandatorySeatbelt).toBe(true)
		const result = evaluateCommandToolApprovalWithPlan({ commands: [opaqueObservation()] }, base)
		expect(result.decision.kind).toBe("deny")
		expect(result.decision.source).toBe("host_hard_deny")
		expect(result.approved).toBe(false)
		expect(result.mandatorySeatbeltExecution).toBe(false)
		// eslint-disable-next-line no-console
		console.log(
			"[alm01c1-w1-F]",
			JSON.stringify({
				kind: result.decision.kind,
				source: result.decision.source,
				obligation: result.mandatorySeatbeltExecution,
			}),
		)
	})
})
