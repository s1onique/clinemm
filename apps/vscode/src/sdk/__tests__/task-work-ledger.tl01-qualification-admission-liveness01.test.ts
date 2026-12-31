/**
 * ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01 (TL01)
 * — THE SETTLED-BUT-NONTERMINAL QUALIFICATION DEADLOCK (R01).
 *
 * THE INCIDENT CONJUNCTION THIS REPRODUCES (H01–H07)
 * --------------------------------------------------
 *   H01/H02  the durable ledger is initialized/nonterminal and every obligation
 *            is SETTLED (leaf attested, root attested): no selectable owner;
 *   H03      executable qualification is REQUIRED and UNPROVEN — qualified
 *            success is NOT authorized;
 *   H05      the runtime's completion-rejection gate returns a HOLD text (not a
 *            terminating decision), so the run keeps being re-prompted;
 *   H07      the unchanged state re-probes the same ledger and holds again.
 *
 * THE CAUSAL PREMISE (production, not a test-only shape)
 * ------------------------------------------------------
 * Production ALWAYS registers the incumbent `CommandJobManager` as the
 * qualification executor (`vscode-session-host.ts:1056`). The executor registry
 * membership (`hasAuthorizedQualificationExecutor`) is therefore TRUE for every
 * production session. But the EXECUTABLE predicate is only authorized when the
 * operator selected the DEDICATED EXPERIMENTAL PROFILE
 * (`CLINEMM_TWL_QUALIFICATION_DEMONSTRATION=experimental-demonstration`); with no
 * such selection the demonstration authorization is never recorded
 * (`session-host.ts:5611-5620`), so `runAuthorizedQualificationIfRequired`
 * returns early (`session-host.ts:3631`) and NOTHING can ever be executed.
 *
 * So the current recovery observer (`completion-hold-dead-end.ts`
 * `observeQualificationRecovery`) reports `producerAvailable: true` on mere
 * registry membership — a theoretical capability the runtime can NEVER invoke —
 * so `decideCompletionHoldDeadEnd` (`terminate: false,
 * reason:"qualification_producer_available"`) never produces the truthful
 * unqualified termination, and the run HOLDS completion forever. That is TL01.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "../command-job-manager"
import { TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE } from "../task-work-ledger/activation-policy"
import { composeTaskWorkLedgerBeforeModel } from "../task-work-ledger/before-model-composition"
import { composeTaskWorkLedgerBeforeTool } from "../task-work-ledger/before-tool-admission"
import { observeQualificationRecovery, TWL_QUALIFICATION_DEAD_END_PREFIX } from "../task-work-ledger/completion-hold-dead-end"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	hasApplicableAuthorizedQualificationRoute,
	observeTaskWorkLedgerAdmissionRefusal,
	observeTaskWorkLedgerCompletionHoldReason,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}))
vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({
			getGlobalSettingsKey: () => "default",
			getGlobalStateKey: () => undefined,
			setGlobalState: vi.fn(),
		}),
	},
}))

const SESSION_ID = "1799tl01qualificationadmission"
const OBJECTIVE = "Execute the qualification suite and report the observed result."
const ITEM = "q1"
const SETTLED_REPORT_FILE = "settled-report.txt"
const SEMANTIC_ITEM_CONDITION = "the obligation under test was settled by this run"
const FIXTURE_MAX_ITERATIONS = 12

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()
const managers: CommandJobManager[] = []

const envSnapshot = {
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_COMPLETION_HOLD_DEAD_END: process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END,
	CLINEMM_TWL_EXECUTABLE_QUALIFICATION: process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION,
	CLINEMM_TWL_QUALIFICATION_DEMONSTRATION: process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-tl01-qualification-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	delete process.env.CLINEMM_TWL_COMPLETION_HOLD_DEAD_END
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// An already-failed fixture must not mask the assertion.
		}
	}
	attached.clear()
	while (managers.length > 0) managers.pop()?.dispose?.()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	for (const [key, value] of Object.entries(envSnapshot)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	private index = 0
	constructor(private readonly plan: (index: number) => AgentModelEvent[]) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		const events = this.plan(this.index)
		this.index += 1
		return (async function* () {
			for (const event of events) yield event
		})()
	}
}

function toolCall(id: string, name: string, input: () => unknown): AgentModelEvent[] {
	return [
		{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}
function partialCompletion(text: string): AgentModelEvent[] {
	return [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

interface RuntimeOutcome {
	readonly status: string | null
	readonly reason: string | null
	readonly assistantTexts: string[]
	readonly ledgerState: string
	readonly qualificationRequirement: string | undefined
	readonly modelInvocations: number
}

async function attachWithExecutor(sessionId: string) {
	const manager = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(manager)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
		// PRODUCTION ALWAYS passes an executor (vscode-session-host.ts:1056).
		qualificationExecutor: manager,
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	return { binding, manager }
}

/**
 * ACT-CLINEMM-TWL-TL01-C1 — THE AUTHENTIC LATE-LOSS / RESTORE PATH.
 *
 * A FRESH required task with no applicable authorized route is now REFUSED at
 * the start seam (A1), so the settled-but-nonterminal state can no longer be
 * produced by admitting an impossible fresh task. It IS reachable the way the
 * incident actually produced it: a LEGITIMATELY admitted route (the dedicated
 * experimental profile) that has GONE by the time the session is restored.
 *
 * Nothing committed is rewritten and no impossible state is fabricated: the
 * requirement stays in force and the route is simply no longer there — which is
 * exactly the state the incumbent truthful dead-end stop exists for.
 */
async function attachRestoredWithoutRoute(sessionId: string) {
	process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
	await attachWithExecutor(sessionId)
	expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(true)
	disposeTaskWorkLedgerBinding(sessionId)
	attached.delete(sessionId)
	delete process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION
	const restored = await attachWithExecutor(sessionId)
	expect(hasApplicableAuthorizedQualificationRoute(sessionId)).toBe(false)
	return restored
}

/** Settle the whole ledger through the REAL model-callable tool. */
async function settleLedger(binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>) {
	const ledgerTool = createTaskWorkLedgerTool(binding)
	writeFileSync(join(workspace, SETTLED_REPORT_FILE), "settled\n")
	const rev = { value: 1 }
	// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
	const exec = async (input: unknown) => {
		// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
		const out = await (ledgerTool as any).execute(input)
		const m = /"engineeringRevision":(\d+)/.exec(JSON.stringify(out))
		if (m) rev.value = Number(m[1])
		return out
	}
	await exec({ operation: "inspect" })
	await exec({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: rev.value,
		items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: SEMANTIC_ITEM_CONDITION }],
	})
	await exec({ operation: "select", itemId: ITEM, expectedRevision: rev.value })
	await exec({
		operation: "attest_completion",
		itemId: ITEM,
		account: "settled",
		evidenceRefs: [SETTLED_REPORT_FILE],
		expectedRevision: rev.value,
	})
	await exec({
		operation: "attest_completion",
		itemId: "root",
		account: "settled",
		evidenceRefs: [SETTLED_REPORT_FILE],
		expectedRevision: rev.value,
	})
}

async function driveRealRuntime(
	sessionId: string,
	attach: (sessionId: string) => Promise<{
		binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	}> = attachWithExecutor,
): Promise<RuntimeOutcome> {
	const { binding } = await attach(sessionId)
	const ledgerTool = createTaskWorkLedgerTool(binding)
	writeFileSync(join(workspace, SETTLED_REPORT_FILE), "the obligation under test was settled by this run\n")
	const phase = { decomposed: false, selected: false, attested: false, rootAttested: false, mirrorRevision: 1 }
	// biome-ignore lint/suspicious/noExplicitAny: structurally typed tool
	const originalExecute = (ledgerTool as any).execute.bind(ledgerTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(ledgerTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const reported = /"engineeringRevision":(\d+)/.exec(JSON.stringify(output))
		if (reported) phase.mirrorRevision = Number(reported[1])
		return output
	}

	const model = new ScriptedModel((index) => {
		if (index === 0) return toolCall(`setup-inspect-${index}`, "task_work_ledger", () => ({ operation: "inspect" }))
		if (!phase.decomposed) {
			phase.decomposed = true
			return toolCall(`setup-breakdown-${index}`, "task_work_ledger", () => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: phase.mirrorRevision,
				items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: SEMANTIC_ITEM_CONDITION }],
			}))
		}
		if (!phase.selected) {
			phase.selected = true
			return toolCall(`select-${index}`, "task_work_ledger", () => ({
				operation: "select",
				itemId: ITEM,
				expectedRevision: phase.mirrorRevision,
			}))
		}
		if (!phase.attested) {
			phase.attested = true
			return toolCall(`attest-${index}`, "task_work_ledger", () => ({
				operation: "attest_completion",
				itemId: ITEM,
				account: "The obligation under test was settled by this run; the report is retained in the transcript.",
				evidenceRefs: [SETTLED_REPORT_FILE],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		if (!phase.rootAttested) {
			phase.rootAttested = true
			return toolCall(`attest-root-${index}`, "task_work_ledger", () => ({
				operation: "attest_completion",
				itemId: "root",
				account: "The parent objective is settled: every child obligation carries a terminal disposition.",
				evidenceRefs: [SETTLED_REPORT_FILE],
				expectedRevision: phase.mirrorRevision,
			}))
		}
		return partialCompletion("THE-PARTIAL-REPORT: the qualification was never established.")
	})

	const { AgentRuntime } = await import("@cline/agents")
	const productionHooks = composeTaskWorkLedgerBeforeTool(
		composeTaskWorkLedgerBeforeModel({
			beforeModel: async (context) => {
				await taskWorkLedgerCompletionGate(context.snapshot.sessionId)
				return undefined
			},
		}),
	)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [ledgerTool],
		maxIterations: FIXTURE_MAX_ITERATIONS,
		completionPolicy: {
			completionGate: async (sid: string | undefined) => taskWorkLedgerCompletionGate(sid),
		},
		hooks: productionHooks,
		sessionId,
	})
	let result: {
		status?: string
		error?: { message?: string }
		messages?: Array<{ role?: string; content?: Array<{ type?: string; text?: string }> }>
	} | null = null
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		result = await (runtime as any).run(OBJECTIVE)
	} catch {
		result = null
	}
	// biome-ignore lint/suspicious/noExplicitAny: the runtime is structurally typed
	const snapshot = runtime.snapshot() as { lastError?: string; status?: string }
	const controlledStopReason =
		typeof snapshot.lastError === "string" && snapshot.lastError.length > 0
			? snapshot.lastError
			: typeof result?.error?.message === "string"
				? result.error.message
				: null
	const assistantTexts = (result?.messages ?? [])
		.filter((message) => message.role === "assistant")
		.flatMap((message) => (message.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? ""))

	return {
		status: typeof result?.status === "string" ? result.status : (snapshot.status ?? null),
		reason: controlledStopReason,
		assistantTexts,
		ledgerState: binding.coordinator
			.model()
			.items.map((entry) => `${entry.itemId}=${entry.state}`)
			.join(","),
		qualificationRequirement: binding.coordinator.model().qualificationRequirement,
		modelInvocations: model.requests.length,
	}
}

describe("TL01 R01 — settled-but-nonterminal qualification deadlock", () => {
	it("REQUIRED + executor registered but NO applicable predicate must terminate truthfully, not hold forever", async () => {
		const sessionId = SESSION_ID
		// TL01-C1: a fresh impossible admission is now refused, so the
		// settled-but-nonterminal state is constructed the authentic way — a
		// legitimately admitted route that is GONE at the restore.
		const { binding } = await attachRestoredWithoutRoute(sessionId)

		expect(binding.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")

		// The recovery observer must NOT treat mere executor-registry membership
		// as a reachable route when no applicable predicate is authorized.
		const recovery = observeQualificationRecovery(sessionId)
		expect(recovery).toBeDefined()
		expect(recovery?.producerAvailable).toBe(false)

		await settleLedger(binding)
		const ledgerState = binding.coordinator
			.model()
			.items.map((entry) => `${entry.itemId}=${entry.state}`)
			.join(",")
		expect(ledgerState).toContain(`${ITEM}=attested`)
		expect(ledgerState).toContain("root=attested")

		const holdReason = await observeTaskWorkLedgerCompletionHoldReason(sessionId)
		expect(holdReason).toBe("executable_qualification_unproven")

		// Two consecutive rejections on unchanged state must both TERMINATE with
		// the same truthful reason (idempotent dead-end liveness).
		const gate1 = await taskWorkLedgerCompletionGate(sessionId)
		const gate2 = await taskWorkLedgerCompletionGate(sessionId)
		expect(gate1 && typeof gate1 === "object").toBe(true)
		expect(gate1 && typeof gate1 === "object" && gate1.terminate).toBe(true)
		const reason1 = gate1 && typeof gate1 === "object" && "reason" in gate1 ? (gate1 as { reason: string }).reason : ""
		expect(reason1).toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
		expect(gate2).toEqual(gate1)
	}, 240_000)

	it("REQUIRED + executor registered, no predicate: the REAL runtime ends the run truthfully (no infinite hold)", async () => {
		const outcome = await driveRealRuntime(`${SESSION_ID}rt`, attachRestoredWithoutRoute)

		expect(outcome.qualificationRequirement).toBe("executable_qualification_required")
		expect(outcome.ledgerState).toContain(`${ITEM}=attested`)
		expect(outcome.ledgerState).toContain("root=attested")

		expect(outcome.status).toBe("aborted")
		expect(outcome.reason ?? "").toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
		expect(outcome.assistantTexts.join("\n")).toContain("THE-PARTIAL-REPORT")
		expect(outcome.modelInvocations).toBeLessThan(FIXTURE_MAX_ITERATIONS)
	}, 240_000)
})

describe("TL01 causal discriminator — one variable at a time (R02/R05)", () => {
	it("R02 — registry present + dispatch LAWFUL: the same settled state advertises a REAL producer route and does NOT terminate", async () => {
		// R02: same requirement, same registered executor, same settled ledger.
		// ONLY the route applicability varies: the dedicated experimental
		// profile (the exact authorization `runAuthorizedQualificationIfRequired`
		// requires) is recorded. This is the "dispatch lawful" arm; the R01
		// witness above is the "dispatch denied" arm. If the observer were still
		// answering on registry membership alone, this arm could not differ from
		// R01 — so the pair is the causal discriminator for the repair.
		process.env.CLINEMM_TWL_QUALIFICATION_DEMONSTRATION = "experimental-demonstration"
		const sessionId = `${SESSION_ID}r02`
		const { binding } = await attachWithExecutor(sessionId)
		expect(binding.coordinator.model().qualificationRequirement).toBe("executable_qualification_required")
		// The route is now actually applicable, so the producer is reachable.
		expect(observeQualificationRecovery(sessionId)?.producerAvailable).toBe(true)
	}, 240_000)

	it("R05 — no requirement: qualification recovery does not exist and ordinary completion is untouched", async () => {
		// R05 control: SAME settled-ledger shape, but NO qualification mandate.
		// The qualification hold/recovery must not apply, and the gate must not
		// terminate with the TL01 qualification needed prefix.
		delete process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION
		const sessionId = `${SESSION_ID}r05`
		const { binding } = await attachWithExecutor(sessionId)
		expect(binding.coordinator.model().qualificationRequirement).not.toBe("executable_qualification_required")
		expect(observeQualificationRecovery(sessionId)).toBeUndefined()
		await settleLedger(binding)
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		const terminated =
			gate !== null &&
			typeof gate === "object" &&
			"terminate" in gate &&
			(gate as { terminate?: boolean }).terminate === true
		expect(terminated).toBe(false)
	}, 240_000)
})

describe("TL01 causal discriminator — admission and observation class (R03/R04)", () => {
	it("R03 — a fresh required task with NO applicable authorized route is REFUSED, conserving the requirement", async () => {
		// R03: FRESH admission. TL01-C1 (A1) — a fresh required task must not be
		// admitted when no applicable authorized route exists: the requirement
		// is CONSERVED (recorded as required, never erased and never downgraded)
		// and NO binding, obligation or grant is produced. The retired shape of
		// this arm ACCEPTED the impossible admission (`root=in_progress`); the
		// C1 witness `task-work-ledger.tl01c1.fresh-admission-route.test.ts`
		// carries the real-ingress refusal and its lawful-route discriminator.
		const sessionId = `${SESSION_ID}r03`
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
			qualificationExecutor: new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 }),
		})
		// No ledger was admitted for a task that could never be qualified...
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(sessionId) ?? null).toBeNull()
		// ...and the requirement is CONSERVED as an explicit required record
		// naming exactly the missing prerequisite (never "TWL not requested").
		expect(observeTaskWorkLedgerAdmissionRefusal(sessionId)).toBe(TWL_FRESH_QUALIFICATION_ADMISSION_UNROUTABLE)
	}, 240_000)

	it("R04 — an observation CLASS decides the hold: pending HOLDS, unavailable TERMINATES, on the same settled state", async () => {
		// R04: SAME qualification hold, SAME settled ledger, SAME (absent) fresh
		// route. ONLY the observed execution CLASS varies, recorded through the
		// real HOST-to-KERNEL transition (`recordQualificationEvidence`, which is
		// deliberately unreachable from the model-facing tool surface).
		//
		// The pending arm is the legitimate progress path: a result is genuinely
		// in flight, so the completion MUST hold and the pending result can still
		// be consumed. The unavailable arm produced NO verdict, so no repair is
		// advertised and the hold is a truthful dead end.
		const evidence = {
			predicateId: "twl.executable.predicate.v1",
			predicateDefinitionDigest: "0".repeat(64),
			subjectDigest: "1".repeat(64),
			oracleDigest: "2".repeat(64),
			invocationId: "tl01-r04-invocation",
			producerIdentity: "twl.executable.producer.v1",
		}

		// PENDING arm.
		const pendingSession = `${SESSION_ID}r04pending`
		const pending = await attachRestoredWithoutRoute(pendingSession)
		await settleLedger(pending.binding)
		await pending.binding.coordinator.recordQualificationEvidence({ ...evidence, outcome: "pending" })

		const pendingRecovery = observeQualificationRecovery(pendingSession)
		expect(pendingRecovery?.verificationPending).toBe(true)
		// No fresh producer route exists (the R01 arm), so the ONLY recovery is
		// the pending result — and it must keep the run alive.
		expect(pendingRecovery?.producerAvailable).toBe(false)
		expect(pendingRecovery?.repairAvailable).toBe(false)

		const pendingGate = await taskWorkLedgerCompletionGate(pendingSession)
		const pendingTerminated =
			pendingGate !== null &&
			typeof pendingGate === "object" &&
			"terminate" in pendingGate &&
			(pendingGate as { terminate?: boolean }).terminate === true
		expect(pendingTerminated).toBe(false)

		// UNAVAILABLE arm — same settled state, ONE variable changed.
		const unavailableSession = `${SESSION_ID}r04unavailable`
		const unavailable = await attachRestoredWithoutRoute(unavailableSession)
		await settleLedger(unavailable.binding)
		await unavailable.binding.coordinator.recordQualificationEvidence({ ...evidence, outcome: "unavailable" })

		const unavailableRecovery = observeQualificationRecovery(unavailableSession)
		expect(unavailableRecovery?.verificationPending).toBe(false)
		expect(unavailableRecovery?.repairAvailable).toBe(false)
		expect(unavailableRecovery?.producerAvailable).toBe(false)

		const unavailableGate = await taskWorkLedgerCompletionGate(unavailableSession)
		const unavailableTerminated =
			unavailableGate !== null &&
			typeof unavailableGate === "object" &&
			"terminate" in unavailableGate &&
			(unavailableGate as { terminate?: boolean }).terminate === true
		expect(unavailableTerminated).toBe(true)
		const reason =
			unavailableGate && typeof unavailableGate === "object" && "reason" in unavailableGate
				? (unavailableGate as { reason: string }).reason
				: ""
		expect(reason).toContain(TWL_QUALIFICATION_DEAD_END_PREFIX)
	}, 240_000)
})
