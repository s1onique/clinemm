/**
 * ACT-CLINEMM-AA-02-C3-C1-COMPOSED-LIFECYCLE-FORMAL-QUALIFICATION-01
 * Shared composed-lifecycle seam (reused by the W1 composed witness AND the
 * executable model-to-production correspondence suite).
 *
 * Composes the REAL production chain over the authentic host seam
 * (`aa01-c3-c3-c2-host-response-seam.ts` — real host authority closures, real
 * `SdkInteractionCoordinator`, real state publication) with a REAL parser
 * helper (`MvdanShHelper`), the REAL production `createShellTool`, and a
 * COUNTED executor (the only effect sink; it spawns nothing).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. NOT LIVE.
 */
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { AgentRuntime } from "@cline/agents"
import { createShellTool, type SandboxMode } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import type { AgentModelEvent, AgentToolContext } from "@cline/shared"
import { expect, vi } from "vitest"
import { __resetV2CaptureForTests } from "../../v2-capture"
import { buildHostSeam, finishStep, type HostSeam, ScriptedModel, toolCallStep } from "./aa01-c3-c3-c2-host-response-seam"

/** The REAL parser-helper capability (the AA-02-C3 load-bearing determination). */
export const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

export interface DisposableRepo {
	repoRoot: string
	repoDafnyFile: string
	dispose: () => void
}

/** A disposable repository with nonsensitive contents. */
export function createDisposableRepo(): DisposableRepo {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	const repoRoot = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c1-repo-")))
	mkdirSync(join(repoRoot, "src"), { recursive: true })
	writeFileSync(join(repoRoot, "src/alpha.ts"), "export const alpha = 1\n", "utf8")
	writeFileSync(join(repoRoot, "src/beta.ts"), "export const beta = 2\n", "utf8")
	const repoDafnyFile = join(repoRoot, "model.dfy")
	writeFileSync(repoDafnyFile, "method M() ensures true {}\n", "utf8")
	writeFileSync(join(repoRoot, "package.json"), '{ "name": "aa02c3c1-inert-fixture", "private": true }\n', "utf8")
	return {
		repoRoot,
		repoDafnyFile,
		dispose: () => {
			try {
				rmSync(repoRoot, { recursive: true, force: true })
			} catch {
				// best effort
			}
		},
	}
}

/** S1/S2/S3: the AA-02-C3 qualified repository-inspection families. */
export const s1 = (repoRoot: string): string => `cd ${repoRoot} && grep -rn "alpha" src | head -20; wc -l src/alpha.ts`
export const s2 = (dafnyFile: string): string => `grep -n "ensures" ${dafnyFile} ${dafnyFile} | wc -l`
export const s3 = (repoRoot: string): string => `cd ${repoRoot} && grep -rn "alpha" src 2>/dev/null | wc -l`

export type Adm = { toolCallId: string; command: unknown; cwd: string; context: AgentToolContext }
export type Route = { runtime: AgentRuntime; admissions: Adm[] }

export function buildShellRuntime(seam: HostSeam, steps: Array<() => AgentModelEvent[]>, extraTools: unknown[] = []): Route {
	const admissions: Adm[] = []
	const executor = vi.fn(async (command: unknown, cwd: string, context: AgentToolContext) => {
		admissions.push({
			toolCallId: String((context as { toolCallId?: string }).toolCallId ?? ""),
			command,
			cwd,
			context,
		})
		return "c3c1-fixture-output"
	})
	const tool = createShellTool(executor as never, { cwd: seam.workspaceRoot })
	const runtime = new AgentRuntime({
		sessionId: seam.currentSessionId(),
		agentId: "agent-aa02c3c1",
		conversationId: "conv-aa02c3c1",
		model: new ScriptedModel(steps),
		tools: [tool, ...extraTools],
		toolPolicies: { "*": { autoApprove: false } },
		requestToolApproval: (request: Parameters<typeof seam.coordinator.handleRequestToolApproval>[0]) =>
			seam.coordinator.handleRequestToolApproval(request),
	} as never)
	return { runtime, admissions }
}

export function collectToolResultParts(runtime: AgentRuntime): Array<{ toolCallId?: string; isError?: boolean }> {
	const toolMessages = runtime.snapshot().messages.filter((m) => m.role === "tool")
	return toolMessages.flatMap((m) => m.content.filter((p) => (p as { type?: string }).type === "tool-result")) as Array<{
		toolCallId?: string
		isError?: boolean
	}>
}

export type PhaseWrite = { phase: string; messageTs: unknown }

/**
 * Transparent observer of COMMITTED turn-phase writes (setWithWriter).
 *
 * Records the phase AND the message identity it is committed against, because
 * the production coordinator asserts `awaiting_approval` TWICE for one manual
 * ASK occurrence (`sdk-interaction-coordinator.ts:857` structured reason and
 * `:900` upstream's bare write) against the SAME ask message. That is an
 * idempotent re-assertion of ONE committed phase, not a second approval wait;
 * `awaitingApprovalDistinct` below is the per-occurrence committed-phase count.
 */
export function phaseProbe(sh: HostSeam): PhaseWrite[] {
	const phases: PhaseWrite[] = []
	const tracker = sh.turnStateTracker as unknown as { setWithWriter: (...a: unknown[]) => void }
	const original = tracker.setWithWriter.bind(tracker)
	tracker.setWithWriter = (...args: unknown[]) => {
		phases.push({ phase: String(args[0]), messageTs: args[1] })
		return original(...args)
	}
	return phases
}

/** Number of DISTINCT committed approval-wait phases in a probe log. */
export function distinctApprovalWaits(phases: PhaseWrite[]): number {
	const committed = phases.filter((p) => p.phase === "awaiting_approval")
	return new Set(committed.map((p) => String(p.messageTs))).size
}

export async function runOne(
	sh: HostSeam,
	toolCallId: string,
	input: unknown,
	placeholder = "run",
	toolName = "run_commands",
	extraTools: unknown[] = [],
) {
	const route = buildShellRuntime(sh, [toolCallStep(toolCallId, input, toolName), finishStep], extraTools)
	const result = await route.runtime.run(placeholder)
	const owner = sh.pendingApprovalOwner()
	return { route, result, owner }
}

export async function waitForPendingOwner(sh: HostSeam) {
	for (let guard = 0; guard < 200; guard++) {
		const owner = sh.pendingApprovalOwner()
		if (owner) return owner
		await sh.waitForFrames(sh.frames.length + 1)
	}
	throw new Error("no pending approval owner was observed")
}

export const LIVE_ALL = async (sh: HostSeam) => {
	await sh.driveSessionAutoApprovalOverride("all")
	expect(sh.boundOverride()).toBe("all")
}

export type Observed = {
	decision: Record<string, unknown> | undefined
	decisions: number
	branchHits: number
	publishedHits: number
	phaseWrites: PhaseWrite[]
	/** Raw `awaiting_approval` phase WRITES (the coordinator writes it twice). */
	awaitingApprovalCommits: number
	/** DISTINCT committed approval-wait phases (per-occurrence lifecycle count). */
	awaitingApprovalDistinct: number
	admissions: Adm[]
	terminalParts: Array<{ toolCallId?: string; isError?: boolean }>
	pendingOwnerAtEnd: unknown
	override: string
}

export function readCapture(path: string): Array<{ codePoint?: string }> {
	let contents = ""
	try {
		contents = readFileSync(path, "utf8")
	} catch {
		return []
	}
	return contents
		.split("\n")
		.filter((l) => l.length > 0)
		.map((l) => JSON.parse(l) as { codePoint?: string })
}

/**
 * Compose ONE occurrence and observe every lifecycle counter the ACT requires:
 * canonical decision + publication + committed phase + executor admission +
 * terminal tool result. Transparent observers only (no fabricated event).
 */
export async function composeAndObserve(
	sessionId: string,
	toolCallId: string,
	input: unknown,
	setup?: (sh: HostSeam) => Promise<void> | void,
	interleave?: (sh: HostSeam, record: Record<string, unknown>) => void,
	opts?: {
		toolName?: string
		extraTools?: unknown[]
		/**
		 * ACT-CLINEMM-AA-02-C3-C2-C1: additive, OPT-IN incident containment
		 * context (the real `buildSdkControllerResolveHostAuthorization`
		 * closure reads it). Absent ⇒ previous behaviour unchanged.
		 */
		sandboxMode?: SandboxMode
		/**
		 * ACT-CLINEMM-AA-02-C3-C2-C1: additive, OPT-IN "parser helper
		 * unavailable" state (the seam's declared `null` substitution, i.e.
		 * what production passes when the trusted helper is unavailable).
		 * Absent ⇒ the REAL `MvdanShHelper` is used (previous behaviour).
		 */
		helperUnavailable?: boolean
	},
): Promise<{ observed: Observed; status: string }> {
	const captureDir = mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c1-cap-"))
	const capturePath = join(captureDir, "capture.jsonl")
	const priorCapture = process.env.CLINEMM_CAPTURE_V2_PATH
	process.env.CLINEMM_CAPTURE_V2_PATH = capturePath
	__resetV2CaptureForTests()
	const sh = await buildHostSeam(sessionId, {
		...(opts?.helperUnavailable ? {} : { parserHelper }),
		...(opts?.sandboxMode === undefined ? {} : { sandboxMode: opts.sandboxMode }),
	})
	try {
		const phases = phaseProbe(sh)
		if (interleave) {
			sh.setDecisionObserver((record) => {
				if (record.toolCallId === toolCallId) interleave(sh, record as never)
			})
		}
		await setup?.(sh)
		const { route, result, owner } = await runOne(
			sh,
			toolCallId,
			input,
			"run",
			opts?.toolName ?? "run_commands",
			opts?.extraTools ?? [],
		)
		return {
			status: result.status,
			observed: {
				decision: sh.decisions.find((d) => d.toolCallId === toolCallId) as never,
				decisions: sh.decisions.length,
				branchHits: readCapture(capturePath).filter((r) => r.codePoint === "approval.ui.branch.v2").length,
				publishedHits: readCapture(capturePath).filter((r) => r.codePoint === "approval.ui.published.v2").length,
				phaseWrites: phases,
				awaitingApprovalCommits: phases.filter((p) => p.phase === "awaiting_approval").length,
				awaitingApprovalDistinct: distinctApprovalWaits(phases),
				admissions: route.admissions,
				terminalParts: collectToolResultParts(route.runtime),
				pendingOwnerAtEnd: owner,
				override: sh.boundOverride(),
			},
		}
	} finally {
		sh.cleanup()
		if (priorCapture === undefined) delete process.env.CLINEMM_CAPTURE_V2_PATH
		else process.env.CLINEMM_CAPTURE_V2_PATH = priorCapture
		__resetV2CaptureForTests()
		try {
			rmSync(captureDir, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
}

export type ManualOutcome = {
	pendingOpened: boolean
	admissionsBeforeAuthorization: number
	approvedByIdentity: boolean
	admissionsAfterAuthorization: number
	terminalParts: Array<{ toolCallId?: string; isError?: boolean }>
	pendingOwnerAtEnd: unknown
	decisionKind: string | undefined
	/** ACT-CLINEMM-AA-02-C3-C2-C1: the ACTUAL governing source label of the decision. */
	decisionSource?: string
	/** ACT-CLINEMM-AA-02-C3-C2-C1: the ACTUAL governing reason / per-member fold. */
	decisionReason?: string
	/** Counters at the moment the occurrence reached its pending owner. */
	beforeAuthorization: { publishedHits: number; awaitingApprovalCommits: number; awaitingApprovalDistinct: number }
	/** Counters after the canonical answer was consumed. */
	afterAuthorization: { publishedHits: number; awaitingApprovalCommits: number; awaitingApprovalDistinct: number }
}

/**
 * Compose a genuinely MANUAL ASK occurrence through the real coordinator and
 * the real webview response ingress. Records the publication / phase counters
 * and the admission count BEFORE any real authorization event, then delivers
 * the occurrence's own canonical answer.
 */
export async function runManual(
	sessionId: string,
	toolCallId: string,
	input: unknown,
	answer: "yesButtonClicked" | "noButtonClicked",
	opts?: {
		/** ACT-CLINEMM-AA-02-C3-C2-C1: additive, OPT-IN incident containment context. */
		sandboxMode?: SandboxMode
		/** ACT-CLINEMM-AA-02-C3-C2-C1: additive, OPT-IN parser-helper-unavailable state. */
		helperUnavailable?: boolean
		/** ACT-CLINEMM-AA-02-C3-C2-C1: bind the REAL task ALL grant before the occurrence. */
		liveAll?: boolean
	},
): Promise<ManualOutcome> {
	const captureDir = mkdtempSync(join(process.cwd(), ".factory/tmp/aa02c3c1-man-"))
	const capturePath = join(captureDir, "capture.jsonl")
	const priorCapture = process.env.CLINEMM_CAPTURE_V2_PATH
	process.env.CLINEMM_CAPTURE_V2_PATH = capturePath
	__resetV2CaptureForTests()
	const sh = await buildHostSeam(sessionId, {
		...(opts?.helperUnavailable ? {} : { parserHelper }),
		...(opts?.sandboxMode === undefined ? {} : { sandboxMode: opts.sandboxMode }),
	})
	try {
		if (opts?.liveAll) await LIVE_ALL(sh)
		const phases = phaseProbe(sh)
		const route = buildShellRuntime(sh, [toolCallStep(toolCallId, input), finishStep])
		const run = route.runtime.run(`manual ${toolCallId}`)
		const owner = await waitForPendingOwner(sh)
		const admissionsBeforeAuthorization = route.admissions.length
		const beforeAuthorization = {
			publishedHits: readCapture(capturePath).filter((r) => r.codePoint === "approval.ui.published.v2").length,
			awaitingApprovalCommits: phases.filter((p) => p.phase === "awaiting_approval").length,
			awaitingApprovalDistinct: distinctApprovalWaits(phases),
		}
		const canonical = sh.buildCanonicalResponse(answer)
		await sh.deliverIngressRequest(canonical)
		const result = await run
		expect(result.status).toBe("completed")
		return {
			pendingOpened: owner.toolCallId === toolCallId,
			admissionsBeforeAuthorization,
			approvedByIdentity: canonical.approvalRequestId === owner.approvalRequestId,
			admissionsAfterAuthorization: route.admissions.length,
			terminalParts: collectToolResultParts(route.runtime),
			pendingOwnerAtEnd: sh.pendingApprovalOwner(),
			decisionKind: sh.decisions.find((d) => d.toolCallId === toolCallId)?.kind as string | undefined,
			decisionSource: sh.decisions.find((d) => d.toolCallId === toolCallId)?.source as string | undefined,
			decisionReason: sh.decisions.find((d) => d.toolCallId === toolCallId)?.reason as string | undefined,
			beforeAuthorization,
			afterAuthorization: {
				publishedHits: readCapture(capturePath).filter((r) => r.codePoint === "approval.ui.published.v2").length,
				awaitingApprovalCommits: phases.filter((p) => p.phase === "awaiting_approval").length,
				awaitingApprovalDistinct: distinctApprovalWaits(phases),
			},
		}
	} finally {
		sh.cleanup()
		if (priorCapture === undefined) delete process.env.CLINEMM_CAPTURE_V2_PATH
		else process.env.CLINEMM_CAPTURE_V2_PATH = priorCapture
		__resetV2CaptureForTests()
		try {
			rmSync(captureDir, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
}
