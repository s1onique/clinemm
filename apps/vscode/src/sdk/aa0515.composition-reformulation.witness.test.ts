/**
 * ACT-CLINEMM-AA-05-15-FACTORY-INSPECTION-UX-REPAIR-01
 *
 * W1 — FOCUSED BOUNDED-DELIVERY WITNESS (REAL_PRODUCTION_SEAM / SYNTHETIC_INERT).
 * NOT LIVE. No command is spawned; no approval event is forged; no policy input
 * is widened. No historical command string is reproduced.
 *
 * The repair under test is the SECOND bounded reformulation delivery family:
 * the avoidable opaque-composition class (mode-ALL conservative
 * `ask / host_mode_all_opaque_authority_indeterminate`) is delivered back to
 * the agent as bounded guidance WITHOUT publishing an approval card, driven
 * only by structured inputs (decision kind/source, evaluated host
 * authorization mode, structured refusal classification).
 *
 * CONSERVATION asserted here:
 *   - the raw composed request is still never executed and is still not
 *     approved (`approved === false`);
 *   - the canonical decision (kind/source/approved/containment obligation) is
 *     unchanged by the additive structured classification;
 *   - a genuinely new access (`path-authority-unbound`), an unresolvable cause
 *     (`indeterminate-unknown`), a mixed classification, an absent
 *     classification and every non-ALL host mode still publish the approval
 *     card — that card IS the required consent;
 *   - the one-shot slot stays bounded (the very next proposal receives
 *     ordinary policy);
 *   - the reformulated work is still governed by the incumbent consent gate
 *     (`readFiles`), which fails closed.
 */

import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { buildPathAuthorityEvidence, type CommandHostAuthorization } from "@cline/core"
import { defaultParserHelperLocator, MvdanShHelper } from "@cline/core/internal/parser-helper-runtime"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { SdkInteractionCoordinator, type ToolApprovalRequest } from "./sdk-interaction-coordinator"
import { SdkMessageCoordinator } from "./sdk-message-coordinator"
import {
	evaluateCommandToolApprovalWithPlan,
	getCommandHostAuthorization,
	isCommandTool,
	isReadTool,
	isToolAutoApproved,
} from "./sdk-tool-policies"
import {
	resolveEffectiveAutoApproval,
	resolveSessionHostAuthorization,
	type SessionAutoApprovalOverride,
} from "./session-auto-approval"
import { createTaskProxy } from "./task-proxy"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

vi.mock("@core/storage/disk", () => ({
	saveClineMessages: vi.fn().mockResolvedValue(undefined),
}))

const SESSION = "session-aa0515"
const OVERRIDE: SessionAutoApprovalOverride = "none"
const ANY_COMMAND = "cd /nonexistent-inert && printf inert"
const parserHelper = new MvdanShHelper(defaultParserHelperLocator())

let inertWorkspace: string

beforeAll(() => {
	mkdirSync(join(process.cwd(), ".factory/tmp"), { recursive: true })
	inertWorkspace = realpathSync(mkdtempSync(join(process.cwd(), ".factory/tmp/aa0515-witness-")))
	mkdirSync(join(inertWorkspace, ".factory"), { recursive: true })
	const files: Record<string, string> = {
		"package.json": '{ "name": "aa0515-inert-fixture", "private": true }\n',
		SHA256SUMS: "deadbeef  subjects.json\n",
		".factory/manifest.md": "# inert manifest\n",
	}
	for (const [rel, body] of Object.entries(files)) {
		writeFileSync(join(inertWorkspace, rel), body, "utf8")
	}
})

afterAll(() => {
	try {
		rmSync(inertWorkspace, { recursive: true, force: true })
	} catch {
		/* best effort */
	}
})

/**
 * INERT incident-SHAPED composed shell payloads. They mirror the corpus
 * composition SHAPE (a `cd` into an inert fixture workspace plus a composed
 * inspection member) without reproducing any historical command string.
 */
function inertPayloads(): Array<{ key: string; command: string }> {
	return [
		{ key: "M01", command: `cd ${inertWorkspace} && shasum -a 256 -c SHA256SUMS 2>&1 | tail -15` },
		{
			key: "M02",
			command: `cd ${inertWorkspace} && ls .factory/ 2>&1 | head -80; echo '--- manifest'; ls .factory/ | grep -i -E 'manifest'`,
		},
	]
}

const safeOnlySettings: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: { ...DEFAULT_AUTO_APPROVAL_SETTINGS.actions, executeSafeCommands: true },
}

/**
 * The REAL governing seam: path-authority evidence -> host authorization ->
 * session ALL projection -> trusted parser helper -> canonical plan.
 */
async function taskAllEvaluation(commands: string[]) {
	const evidence = buildPathAuthorityEvidence({ workspaceRoots: [inertWorkspace], cwd: inertWorkspace, command: commands })
	const base = getCommandHostAuthorization(
		"run_commands",
		safeOnlySettings,
		undefined,
		{
			workspaceRoots: evidence.ok ? evidence.evidence.roots : undefined,
			cwd: evidence.ok ? (evidence.evidence.cwd ?? undefined) : undefined,
			pathAuthorityEvidence: evidence.ok ? evidence.evidence : undefined,
		},
		commands,
	)
	const hostAuthorization = resolveSessionHostAuthorization(base, "all") ?? base
	const parserResult = await parserHelper.invoke(commands)
	const result = evaluateCommandToolApprovalWithPlan(commands, hostAuthorization, { parserResult: parserResult as never })
	return { hostAuthorization, result }
}

interface RouteObservation {
	publications: number
	rawAwaitingApprovalPhaseWrites: number
	distinctCommittedWaits: number | "UNKNOWN"
	approved: boolean
	reason: string | null
}

interface RouteOptions {
	/** Replacement command-tool evaluator result (structured fixtures only). */
	evaluateOverride?: () => {
		approved: boolean
		decision?: {
			kind: "allow" | "ask" | "deny"
			reason: string
			source: string
			refusalClasses?: ReadonlyArray<string>
		}
		hostAuthorization?: CommandHostAuthorization
		mandatorySeatbeltExecution?: boolean
	}
	settings?: AutoApprovalSettings
}

async function observeRoute(request: ToolApprovalRequest, options: RouteOptions = {}): Promise<RouteObservation> {
	const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
	const messages = new SdkMessageCoordinator({ getTask: () => task })
	const phaseWrites: string[] = []
	const settings = options.settings ?? DEFAULT_AUTO_APPROVAL_SETTINGS

	const coordinator = new SdkInteractionCoordinator({
		messages,
		getSessionId: () => SESSION,
		postStateToWebview: vi.fn().mockResolvedValue(undefined),
		setTurnPhase: (phase) => {
			phaseWrites.push(phase)
		},
		shouldAutoApproveTool: (candidate: ToolApprovalRequest): boolean => {
			if (isCommandTool(candidate.toolName)) {
				return false
			}
			const effective = resolveEffectiveAutoApproval(settings, OVERRIDE)
			return isToolAutoApproved(candidate.toolName, effective, undefined, OVERRIDE)
		},
		evaluateCommandToolApproval: options.evaluateOverride
			? () => options.evaluateOverride!()
			: async () => {
					const command = (request.input as { command?: string }).command ?? ""
					const { hostAuthorization, result } = await taskAllEvaluation([command])
					return { ...result, hostAuthorization }
				},
	})

	const approvalPromise = coordinator.handleRequestToolApproval(request)
	const settledEarly = await Promise.race([
		approvalPromise.then(() => true),
		new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 60)),
	])

	const askRows = task.messageStateHandler.getClineMessages().filter((message) => message.type === "ask")
	if (!settledEarly && askRows.length > 0) {
		coordinator.resolvePendingToolApproval(
			undefined,
			"noButtonClicked",
			undefined,
			undefined,
			coordinator.capturePendingApprovalRequestId(),
		)
	}
	const terminal = settledEarly
		? await approvalPromise
		: await Promise.race([
				approvalPromise,
				new Promise<{ approved: boolean; reason?: string }>((resolve) =>
					setTimeout(() => resolve({ approved: false, reason: "unsettled-wait" }), 60),
				),
			])

	return {
		publications: askRows.length,
		rawAwaitingApprovalPhaseWrites: phaseWrites.filter((phase) => phase === "awaiting_approval").length,
		// A raw phase write is NOT an established distinct committed wait: the
		// incumbent setTurnPhase seam carries no occurrence identity.
		distinctCommittedWaits: "UNKNOWN",
		approved: terminal.approved,
		reason: "reason" in terminal && typeof terminal.reason === "string" ? terminal.reason : null,
	}
}

const composedRequest = (command: string, toolCallId: string): ToolApprovalRequest => ({
	agentId: "agent-aa0515",
	conversationId: "conversation-aa0515",
	iteration: 1,
	toolCallId,
	toolName: "run_commands",
	input: { command, requires_approval: false },
	policy: { autoApprove: false },
})

describe("AA-05-15 W1 — avoidable opaque-composition bounded reformulation delivery", () => {
	it("S0 structured classification is ADDITIVE: the canonical decision is unchanged", async () => {
		for (const { command } of inertPayloads()) {
			const { result } = await taskAllEvaluation([command])
			// The incumbent conservative ASK is untouched.
			expect(result.decision.kind).toBe("ask")
			expect(result.decision.source).toBe("host_mode_all_opaque_authority_indeterminate")
			expect(result.approved).toBe(false)
			expect(result.mandatorySeatbeltExecution).toBe(false)
			// The structured classification is present, non-empty and AVOIDABLE
			// (a pure composition-form refusal, not a genuine new access).
			expect(Array.isArray(result.decision.refusalClasses)).toBe(true)
			expect((result.decision.refusalClasses ?? []).length).toBeGreaterThan(0)
			for (const cls of result.decision.refusalClasses ?? []) {
				expect(["composition-leaf-refusal", "cwd-composition-ineligible"]).toContain(cls)
			}
		}
	})

	it("G1 GREEN: an avoidable composition class publishes NO approval card and returns bounded guidance", async () => {
		for (const [index, { command }] of inertPayloads().entries()) {
			const route = await observeRoute(composedRequest(command, `call-aa0515-green-${index}`))
			expect(route.publications).toBe(0)
			expect(route.rawAwaitingApprovalPhaseWrites).toBe(0)
			expect(route.distinctCommittedWaits).toBe("UNKNOWN")
			// Nothing was authorized or executed.
			expect(route.approved).toBe(false)
			expect(route.reason ?? "").toContain("composed shell request")
			// The guidance names incumbent bounded surfaces, not a bypass syntax.
			expect(route.reason ?? "").toContain("read_files")
			expect(route.reason ?? "").toContain("inspect_json")
			// No raw command text leaks into the delivered guidance.
			expect(route.reason ?? "").not.toContain("nonexistent-inert")
		}
	})

	it("C1 CONSERVATION: a genuinely new access (path-authority-unbound) still publishes the consent card", async () => {
		const route = await observeRoute(composedRequest(ANY_COMMAND, "call-aa0515-c1"), {
			evaluateOverride: () => ({
				approved: false,
				decision: {
					kind: "ask",
					reason: "opaque composition indeterminate [refusal class: path authority]",
					source: "host_mode_all_opaque_authority_indeterminate",
					refusalClasses: ["path-authority-unbound"],
				},
				hostAuthorization: { mode: "all" } as never,
				mandatorySeatbeltExecution: false,
			}),
		})
		expect(route.publications).toBe(1)
		expect(route.approved).toBe(false)
	})

	it("C2 CONSERVATION: an unresolvable cause, a mixed classification and an absent classification keep the card", async () => {
		const cases: Array<{ name: string; refusalClasses?: ReadonlyArray<string> }> = [
			{ name: "indeterminate-unknown", refusalClasses: ["indeterminate-unknown"] },
			{ name: "mixed", refusalClasses: ["composition-leaf-refusal", "path-authority-unbound"] },
			{ name: "absent", refusalClasses: undefined },
			{ name: "empty", refusalClasses: [] },
		]
		for (const [index, entry] of cases.entries()) {
			const route = await observeRoute(composedRequest(ANY_COMMAND, `call-aa0515-c2-${index}`), {
				evaluateOverride: () => ({
					approved: false,
					decision: {
						kind: "ask",
						reason: `opaque composition indeterminate (${entry.name})`,
						source: "host_mode_all_opaque_authority_indeterminate",
						...(entry.refusalClasses === undefined ? {} : { refusalClasses: entry.refusalClasses }),
					},
					hostAuthorization: { mode: "all" } as never,
					mandatorySeatbeltExecution: false,
				}),
			})
			expect(route.publications).toBe(1)
			expect(route.approved).toBe(false)
		}
	})

	it("C3 CONSERVATION: a non-ALL host mode never reaches the bounded delivery", async () => {
		for (const mode of ["manual", "safe-only"] as const) {
			const route = await observeRoute(composedRequest(ANY_COMMAND, `call-aa0515-c3-${mode}`), {
				evaluateOverride: () => ({
					approved: false,
					decision: {
						kind: "ask",
						reason: "opaque composition indeterminate",
						source: "host_mode_all_opaque_authority_indeterminate",
						refusalClasses: ["composition-leaf-refusal"],
					},
					hostAuthorization: { mode } as never,
					mandatorySeatbeltExecution: false,
				}),
			})
			expect(route.publications).toBe(1)
			expect(route.approved).toBe(false)
		}
	})

	it("C4 CONSERVATION: a non-opaque decision source is not eligible (source predicate is load-bearing)", async () => {
		for (const source of ["host_mode_manual", "host_mode_safe_only_fallthrough"] as const) {
			const route = await observeRoute(composedRequest(ANY_COMMAND, `call-aa0515-c4-${source}`), {
				evaluateOverride: () => ({
					approved: false,
					decision: {
						kind: "ask",
						reason: "ordinary ask",
						source,
						refusalClasses: ["composition-leaf-refusal"],
					},
					hostAuthorization: { mode: "all" } as never,
					mandatorySeatbeltExecution: false,
				}),
			})
			expect(route.publications).toBe(1)
		}
	})

	it("C5 CONSERVATION: the one-shot slot stays bounded — the next proposal receives ordinary policy", async () => {
		const task = createTaskProxy(SESSION, vi.fn(), vi.fn())
		const messages = new SdkMessageCoordinator({ getTask: () => task })
		const avoidableAsk = () => ({
			approved: false,
			decision: {
				kind: "ask" as const,
				reason: "opaque composition indeterminate",
				source: "host_mode_all_opaque_authority_indeterminate",
				refusalClasses: ["composition-leaf-refusal"],
			},
			hostAuthorization: { mode: "all" } as never,
			mandatorySeatbeltExecution: false,
		})
		const coordinator = new SdkInteractionCoordinator({
			messages,
			getSessionId: () => SESSION,
			postStateToWebview: vi.fn().mockResolvedValue(undefined),
			shouldAutoApproveTool: () => false,
			evaluateCommandToolApproval: () => avoidableAsk(),
		})

		// First proposal: bounded delivery — no card, no consent wait.
		const first = await coordinator.handleRequestToolApproval(composedRequest(ANY_COMMAND, "call-aa0515-c5-first"))
		expect(first.approved).toBe(false)
		expect(first.reason ?? "").toContain("composed shell request")
		expect(task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask")).toHaveLength(0)

		// Second proposal in the same conversation: the one-shot slot is consumed,
		// so the ordinary ASK policy governs: the approval card IS published and
		// the call WAITS for operator consent (it does not settle on its own).
		const pending = coordinator.handleRequestToolApproval(composedRequest(ANY_COMMAND, "call-aa0515-c5-second"))
		void pending.catch(() => undefined)
		await vi.waitFor(
			() => expect(task.messageStateHandler.getClineMessages().filter((m) => m.type === "ask").length).toBe(1),
			{ timeout: 3_000, interval: 20 },
		)
		const settledOnItsOwn = await Promise.race([
			pending.then(() => true),
			new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 200)),
		])
		expect(settledOnItsOwn).toBe(false)
		coordinator.clearPending("test teardown")
	})

	it("C6 CONSERVATION: the reformulated read-class work is still governed by readFiles and fails closed", () => {
		const defaults = DEFAULT_AUTO_APPROVAL_SETTINGS
		expect(isReadTool("read_files")).toBe(true)
		expect(isReadTool("inspect_json")).toBe(true)
		// Reformulation confers nothing: the read class obeys its own consent gate.
		expect(isToolAutoApproved("read_files", defaults)).toBe(defaults.actions.readFiles)
		const noReadFiles: AutoApprovalSettings = {
			...defaults,
			actions: { ...defaults.actions, readFiles: false },
		}
		expect(isToolAutoApproved("read_files", noReadFiles)).toBe(false)
		expect(isToolAutoApproved("inspect_json", noReadFiles)).toBe(false)
		// The shell class is never promoted by this ACT.
		expect(isToolAutoApproved("run_commands", defaults)).toBe(defaults.actions.executeSafeCommands)
	})

	it("N-TARGET: an unrelated allow / deny decision shape is untouched", async () => {
		const allow = await observeRoute(composedRequest(ANY_COMMAND, "call-aa0515-allow"), {
			evaluateOverride: () => ({
				approved: true,
				decision: { kind: "allow", reason: "host_mode_all", source: "host_mode_all" },
				hostAuthorization: { mode: "all" } as never,
				mandatorySeatbeltExecution: false,
			}),
		})
		expect(allow.publications).toBe(0)
		expect(allow.approved).toBe(true)

		const deny = await observeRoute(composedRequest(ANY_COMMAND, "call-aa0515-deny"), {
			evaluateOverride: () => ({
				approved: false,
				decision: { kind: "deny", reason: "hard deny", source: "execution_plan_invalid" },
				hostAuthorization: { mode: "all" } as never,
				mandatorySeatbeltExecution: false,
			}),
		})
		expect(deny.publications).toBe(0)
		expect(deny.approved).toBe(false)
	})
})
