/**
 * ACT-CLINEMM-R2-TWL-SEMANTIC-COMPLETION-AND-LIFECYCLE-01 — W1/W3/W6/W7.
 *
 * THE PRIMARY SEMANTIC-COMPLETION WITNESS.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- authoritative identity (A1)
 *     -> SidecarTWLSnapshotStore              <-- durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   AgentRuntime (REAL)                       <-- the actual loop
 *     -> SDK tool dispatch (REAL)
 *        -> `editor` (REAL production engineering tool)
 *        -> `task_work_ledger` (the one model tool)
 *   completionPolicy.completionGate           <-- THE decision seam
 *
 * The ONLY replaced boundary is model transport: a deterministic scripted model
 * returns canned events. Nothing else is stubbed.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM (not LIVE inference).
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createEditorExecutor, createEditorTool } from "@cline/core"
import type { AgentModel, AgentModelEvent, AgentModelRequest } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { TaskWorkLedgerSessionBinding as Binding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
	taskWorkLedgerProjection,
	taskWorkLedgerSuffix,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, type TWLSnapshotStore, twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const SESSION_ID = "SESSION-TWL-SEMANTIC-COMPLETION"
const OBJECTIVE = "Ship the deterministic amount parser and explain its rounding contract"

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(
		private readonly steps: Array<() => AgentModelEvent[]>,
		private readonly beforeTurn?: (turn: number) => Promise<void>,
	) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
		await this.beforeTurn?.(this.requests.length)
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step()) yield event
		})()
	}
}

function toolCallStep(toolCallId: string, toolName: string, input: () => unknown) {
	return (): AgentModelEvent[] => [
		{ type: "tool-call-delta", toolCallId, toolName, inputText: JSON.stringify(input()) },
		{ type: "finish", reason: "tool-calls" },
	]
}

function finishStep(text: string): () => AgentModelEvent[] {
	return () => [
		{ type: "text-delta", text },
		{ type: "finish", reason: "stop" },
	]
}

let root = ""
let sessionsDir = ""
let workspace = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-semantic-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// THE HOST establishes the effective policy BEFORE model execution.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	disposeTaskWorkLedgerBinding(SESSION_ID)
	rmSync(root, { recursive: true, force: true })
})

const MODULE_NAME = "amount-parser.ts"
const modulePath = () => join(workspace, MODULE_NAME)
const structureCondition = () => `structure:${modulePath()}:export function parseAmount|throw new RangeError`

const MODULE_SOURCE = `/** Parse a decimal amount string into integer minor units. */
export function parseAmount(raw: string): number {
	const trimmed = raw.trim()
	const match = /^(\\d+)(?:\\.(\\d{1,2}))?$/.exec(trimmed)
	if (!match) throw new RangeError(\`invalid amount: \${JSON.stringify(raw)}\`)
	const whole = Number(match[1])
	const fraction = Number((match[2] ?? "").padEnd(2, "0"))
	return whole * 100 + fraction
}
`

async function attach(sessionId: string, completionCondition: string | null) {
	return attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

interface ModelRevision {
	value: number
}

async function runRealRuntime(options: {
	readonly sessionId: string
	readonly completionCondition: string | null
	readonly steps: Array<() => AgentModelEvent[]>
	readonly mirror: ModelRevision
	readonly withCompletionGate: boolean
}) {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = await attach(options.sessionId, options.completionCondition)
	if (!binding) throw new Error("witness requires an attached TWL binding")

	const twlTool = createTaskWorkLedgerTool(binding)
	const editorTool = createEditorTool(createEditorExecutor({ restrictToCwd: true }), { cwd: workspace })

	// Instrumentation only: dispatch stays the SDK's own.
	const recorded: string[] = []
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (twlTool as any).execute.bind(twlTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(twlTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		recorded.push(text)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) options.mirror.value = Number(reported[1])
		return output
	}

	const model = new ScriptedModel(options.steps)
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model,
		tools: [twlTool, editorTool],
		sessionId: options.sessionId,
		...(options.withCompletionGate ? { completionPolicy: { completionGate: taskWorkLedgerCompletionGate } } : {}),
	})
	// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
	const result = await (runtime as any).run(OBJECTIVE)
	return { model, toolResults: recorded, result, binding }
}

describe("ACT-CLINEMM-R2-TWL-SEMANTIC-COMPLETION-AND-LIFECYCLE-01 / W6 primary witness", () => {
	it("completes an ordinary SEMANTIC engineering task through evidence-backed attestation, not operator withdrawal", async () => {
		expect(existsSync(modulePath())).toBe(false)
		const mirror: ModelRevision = { value: 1 }
		const twl = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))
		const semanticDocsCondition = "the module documentation explains why two decimal places are required"

		const steps: Array<() => AgentModelEvent[]> = [
			// 3. a REAL engineering artifact is produced during execution.
			toolCallStep("e1", "editor", () => ({ path: modulePath(), new_text: MODULE_SOURCE })),
			// 2. decomposition through the ACTUAL model-callable tool: one
			//    machine-verifiable child and one SEMANTIC child.
			twl("t1", (revision) => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: revision,
				items: [
					{
						itemId: "impl",
						title: "deliver the parser implementation with the documented range contract",
						parentItemId: "root",
						verificationCondition: structureCondition(),
					},
					{
						itemId: "docs",
						title: "explain the parser's rounding contract",
						parentItemId: "root",
						verificationCondition: semanticDocsCondition,
						assuranceRequirement: "semantic_attestation",
					},
				],
			})),
			twl("t2", (revision) => ({ operation: "select", itemId: "impl", expectedRevision: revision })),
			// 10. PREMATURE completion attempt.
			finishStep("the parser is done"),
			// 12a. the machine-checkable obligation is resolved through its
			//      AUTHORIZED HOST predicate.
			twl("t3", () => ({ operation: "inspect" })),
			twl("t4", (revision) => ({ operation: "request_verification", itemId: "impl", expectedRevision: revision })),
			// 12b. the semantic obligations: ask the host first, then attest.
			twl("t5", (revision) => ({ operation: "request_verification", itemId: "docs", expectedRevision: revision })),
			twl("t6", (revision) => ({
				operation: "attest_completion",
				itemId: "docs",
				account:
					"The module documentation states that minor units require exactly two decimal places and shows the padding rule.",
				evidenceRefs: [modulePath()],
				limitations: ["the README is unchanged"],
				expectedRevision: revision,
			})),
			twl("t7", (revision) => ({ operation: "request_verification", itemId: "root", expectedRevision: revision })),
			twl("t8", (revision) => ({
				operation: "attest_completion",
				itemId: "root",
				account:
					"The parser ships with its documented rounding contract; the machine-checkable implementation obligation and the semantic documentation obligation were both resolved.",
				evidenceRefs: [modulePath()],
				expectedRevision: revision,
			})),
			// 13. complete the semantic root WITHOUT operator scope withdrawal.
			finishStep("implementation and documentation obligations resolved"),
		]

		const { model, toolResults, result, binding } = await runRealRuntime({
			sessionId: SESSION_ID,
			completionCondition: null,
			steps,
			mirror,
			withCompletionGate: true,
		})

		expect(existsSync(modulePath())).toBe(true)
		expect(readFileSync(modulePath(), "utf8")).toContain("throw new RangeError")

		const proposals = toolResults.map((raw) => (JSON.parse(raw) as Array<Record<string, unknown>>)[0])
		expect(proposals[0].disposition).toBe("committed")
		expect(proposals[1].disposition).toBe("committed")

		// 10/11. the premature completion was HELD and the runtime continued.
		expect(model.requests.some((request) => JSON.stringify(request).includes("Completion is HELD"))).toBe(true)

		// 14. the REAL runtime terminated successfully.
		expect(result.status).toBe("completed")

		// 15. durable ledger, committed state and runtime disposition agree.
		const ledger = binding.coordinator.model()
		expect(ledger.completionPolicy).toBe("semantic_attestation_authorized")
		expect(ledger.items.find((item) => item.itemId === "impl")?.state).toBe("verified")
		expect(ledger.items.find((item) => item.itemId === "docs")?.state).toBe("attested")
		expect(ledger.items.find((item) => item.itemId === "root")?.state).toBe("attested")
		expect(ledger.status.kind).toBe("terminal")
		expect(ledger.status.disposition).toBe("completed")
		// A model attestation is NOT host verification.
		expect(binding.projection().verifiedCount).toBe(1)
		expect(binding.projection().attestedCount).toBe(2)

		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_ID)
		expect(durable?.status.kind).toBe("terminal")
		expect(durable?.status.disposition).toBe("completed")
		expect(durable?.revision).toBe(ledger.revision)
		const durableRoot = durable?.items.find((item) => item.itemId === "root")
		expect(durableRoot?.state).toBe("attested")
		expect(durableRoot?.attestations.length).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// W7 focused controls — the PRODUCTION seam, no runtime
// ---------------------------------------------------------------------------

async function attached(sessionId: string, completionCondition: string | null = null) {
	const binding = await attach(sessionId, completionCondition)
	if (!binding) throw new Error("control requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const call = async (input: Record<string, unknown>) => (await (tool as any).execute(input)) as Array<Record<string, unknown>>
	const revision = () => binding.coordinator.engineeringRevisionValue()
	return { binding, tool, call, revision }
}

/** Ask the host to verify, then return the item as committed. */
async function requestVerification(control: Awaited<ReturnType<typeof attached>>, itemId: string) {
	const projected = await control.call({ operation: "request_verification", itemId, expectedRevision: control.revision() })
	return { result: projected[0], item: control.binding.coordinator.model().items.find((i) => i.itemId === itemId) }
}

describe("ACT-CLINEMM-R2-TWL-SEMANTIC-COMPLETION-AND-LIFECYCLE-01 / W7 adversarial controls", () => {
	it("an unauthorized semantic attestation is refused and completion stays held", async () => {
		// The HOST does not establish the dogfood policy for this session.
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		const control = await attached("SESSION-SEM-CONTROL-NOPOLICY")
		try {
			expect(control.binding.coordinator.model().completionPolicy).toBe("host_verification_only")
			await requestVerification(control, "root")
			const attempt = await control.call({
				operation: "attest_completion",
				itemId: "root",
				account: "the work is done, trust me",
				evidenceRefs: [modulePath()],
				expectedRevision: control.revision(),
			})
			expect(attempt[0].disposition).toBe("refused")
			expect(attempt[0].reason).toBe("attestation_not_authorized:root")
			// The model cannot grant itself the policy: the durable policy is unchanged.
			expect(control.binding.coordinator.model().completionPolicy).toBe("host_verification_only")
			expect(await taskWorkLedgerCompletionGate("SESSION-SEM-CONTROL-NOPOLICY")).toBeDefined()
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-SEM-CONTROL-NOPOLICY")
		}
	})

	it("a host-verification requirement cannot be downgraded to an attestation", async () => {
		writeFileSync(modulePath(), MODULE_SOURCE)
		const control = await attached("SESSION-SEM-CONTROL-DOWNGRADE")
		try {
			// `impl` is declared machine-verifiable by the HOST.
			await control.call({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: control.revision(),
				items: [
					{
						itemId: "impl",
						title: "deliver the parser",
						verificationCondition: structureCondition(),
						assuranceRequirement: "host_verification",
					},
				],
			})
			await requestVerification(control, "impl")
			const attempt = await control.call({
				operation: "attest_completion",
				itemId: "impl",
				account: "the parser exists, which I attest",
				evidenceRefs: [modulePath()],
				expectedRevision: control.revision(),
			})
			expect(attempt[0].disposition).toBe("refused")
			expect(attempt[0].reason).toBe("host_verification_required:impl")
			const item = control.binding.coordinator.model().items.find((i) => i.itemId === "impl")
			// The authorized host predicate satisfied it; the point is that it can
			// never ALSO be rewritten as a model attestation.
			expect(item?.state).toBe("verified")
			expect(item?.attestations).toEqual([])
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-SEM-CONTROL-DOWNGRADE")
		}
	})

	it("an unresolved mandatory child REFUSES root attestation and keeps the child outstanding", async () => {
		writeFileSync(modulePath(), MODULE_SOURCE)
		const control = await attached("SESSION-SEM-CONTROL-CHILD")
		try {
			await control.call({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: control.revision(),
				items: [
					{
						itemId: "docs",
						title: "explain the rounding contract",
						verificationCondition: "the docs explain the rounding contract",
						assuranceRequirement: "semantic_attestation",
					},
				],
			})
			await requestVerification(control, "root")
			const attested = await control.call({
				operation: "attest_completion",
				itemId: "root",
				account: "the parser and its documentation are in place",
				evidenceRefs: [modulePath()],
				expectedRevision: control.revision(),
			})
			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W1).
			//
			// The parent-completion prerequisite is checked at the COMPLETION
			// boundary, not only by the terminal gate. An open verification request
			// for the root makes the attestation admissible to the kernel; it does
			// not disposition the mandatory child. The refusal must name the child,
			// and the request must remain open.
			expect(attested[0].disposition).toBe("refused")
			expect(String(attested[0].reason)).toMatch(/^unresolved_children:root/)
			expect(attested[0].blockedItem).toBe("root")
			expect(attested[0].blockedBy).toEqual(["docs"])
			const rootItem = control.binding.coordinator.model().items.find((i) => i.itemId === "root")
			expect(rootItem?.state).toBe("awaiting_verification")
			expect(rootItem?.attestations).toHaveLength(0)
			expect(rootItem?.pendingRequestRevision).not.toBeNull()
			// The child stays mandatory and untouched.
			const child = control.binding.coordinator.model().items.find((i) => i.itemId === "docs")
			expect(child?.state).toBe("pending")
			// The terminal gate STILL holds; it is not the only authority.
			const hold = await taskWorkLedgerCompletionGate("SESSION-SEM-CONTROL-CHILD")
			expect(hold).toBeDefined()
			expect(control.binding.coordinator.model().status.kind).toBe("initialized")
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-SEM-CONTROL-CHILD")
		}
	})

	it("a stale revision is refused instead of being silently rebased", async () => {
		const control = await attached("SESSION-SEM-CONTROL-STALE")
		try {
			const stale = await control.call({ operation: "select", itemId: "root", expectedRevision: 99 })
			expect(stale[0].disposition).toBe("stale_proposal")
			expect(control.binding.coordinator.engineeringRevisionValue()).toBe(1)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-SEM-CONTROL-STALE")
		}
	})

	it("a failed persistence acknowledgement cannot publish the resolution", async () => {
		writeFileSync(modulePath(), MODULE_SOURCE)
		const sidecar = new SidecarTWLSnapshotStore(sessionsDir)
		let failWrites = false
		const failing: TWLSnapshotStore = {
			read: (sessionId) => sidecar.read(sessionId),
			write: (snapshot) => {
				if (failWrites) throw new Error("simulated disk failure")
				return sidecar.write(snapshot)
			},
			claim: (sessionId) => sidecar.claim?.(sessionId),
			release: (sessionId) => sidecar.release?.(sessionId),
			hasInitializationMarker: (sessionId) => sidecar.hasInitializationMarker?.(sessionId) === true,
		}
		const binding = new Binding(
			await TaskWorkLedgerCoordinator.open({
				sessionId: "SESSION-SEM-CONTROL-PERSIST",
				taskId: "SESSION-SEM-CONTROL-PERSIST",
				objective: OBJECTIVE,
				completionCondition: null,
				store: failing,
				kernelPath: resolveTaskWorkLedgerKernelPath(),
				verificationDeps: defaultVerificationDeps([workspace]),
				completionPolicy: "semantic_attestation_authorized",
				rootAssurance: "semantic_attestation",
			}),
			"SESSION-SEM-CONTROL-PERSIST",
		)
		try {
			await binding.coordinator.requestVerification("root")
			failWrites = true
			const outcome = await binding.coordinator.attestSemanticCompletion({
				itemId: "root",
				attestationId: "model:root:persist",
				account: "claimed but not durably recorded",
				evidenceRefs: [modulePath()],
			})
			expect(outcome.kind).toBe("commit_failed")
			// Nothing was published: the committed model still owes the root.
			const root = binding.coordinator.model().items.find((i) => i.itemId === "root")
			expect(root?.state).toBe("awaiting_verification")
			expect(root?.attestations).toEqual([])
			expect(binding.coordinator.needsReconciliation()).toBe(true)
		} finally {
			binding.dispose()
		}
	})

	it("missing or unresolvable evidence references cannot satisfy the attestation contract", async () => {
		writeFileSync(modulePath(), MODULE_SOURCE)
		const control = await attached("SESSION-SEM-CONTROL-EVIDENCE")
		try {
			await requestVerification(control, "root")
			const noEvidence = await control.call({
				operation: "attest_completion",
				itemId: "root",
				account: "asserted without any support",
				expectedRevision: control.revision(),
			})
			expect(noEvidence[0].disposition).toBe("refused")
			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W4): the MODEL-FACING
			// surface refuses the missing citation before proposing anything, which is
			// strictly earlier than the kernel's own guard. The kernel guard is
			// exercised directly below so nothing about it is weakened or unproven.
			expect(noEvidence[0].reason).toBe("missing_required_argument:evidenceRefs")
			const kernelRefusal = await control.binding.coordinator.attestSemanticCompletion({
				itemId: "root",
				attestationId: "kernel:no-evidence",
				account: "asserted without any support",
				evidenceRefs: [],
			})
			expect(kernelRefusal.kind).toBe("refused")
			expect(kernelRefusal.kind === "refused" ? kernelRefusal.violation : "").toBe("attestation_evidence_unresolved:root")

			const bogus = await control.call({
				operation: "attest_completion",
				itemId: "root",
				account: "asserted against an artifact that does not exist",
				evidenceRefs: [join(workspace, "does-not-exist.md")],
				expectedRevision: control.revision(),
			})
			expect(bogus[0].disposition).toBe("refused")
			expect(bogus[0].reason).toBe("attestation_evidence_unresolved:root")
			expect(control.binding.coordinator.model().items.find((i) => i.itemId === "root")?.state).toBe(
				"awaiting_verification",
			)
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-SEM-CONTROL-EVIDENCE")
		}
	})

	it("the model cannot fabricate host or operator authority", async () => {
		writeFileSync(modulePath(), MODULE_SOURCE)
		const control = await attached("SESSION-SEM-CONTROL-FABRICATION")
		try {
			await requestVerification(control, "root")
			const attempt = await control.call({
				operation: "attest_completion",
				itemId: "root",
				account: "asserted with smuggled authority fields",
				evidenceRefs: [modulePath()],
				// The model tries to grant itself the policy, claim a host
				// observation and rewrite the item's assurance class.
				completionPolicy: "semantic_attestation_authorized",
				source: "host_observation",
				verdict: "verified",
				assuranceRequirement: "semantic_attestation",
				expectedRevision: control.revision(),
			})
			expect(attempt[0].disposition).toBe("committed")
			const root = control.binding.coordinator.model().items.find((i) => i.itemId === "root")
			// A model attestation stays an attestation: no host receipt exists.
			expect(root?.state).toBe("attested")
			expect(root?.receipts.some((receipt) => receipt.verdict === "verified")).toBe(false)
			expect(control.binding.projection().verifiedCount).toBe(0)
			expect(control.binding.coordinator.model().completionPolicy).toBe("semantic_attestation_authorized")
		} finally {
			disposeTaskWorkLedgerBinding("SESSION-SEM-CONTROL-FABRICATION")
		}
	})

	it("a predecessor v2 snapshot is upgraded without converting host verification into attestation", async () => {
		const source = "SESSION-SEM-CONTROL-V2-SOURCE"
		const target = "SESSION-SEM-CONTROL-V2-TARGET"
		writeFileSync(modulePath(), MODULE_SOURCE)
		const control = await attached(source)
		await control.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: control.revision(),
			items: [{ itemId: "impl", title: "deliver the parser", verificationCondition: structureCondition() }],
		})
		await requestVerification(control, "impl")
		expect(control.binding.coordinator.model().items.find((i) => i.itemId === "impl")?.state).toBe("verified")
		disposeTaskWorkLedgerBinding(source)

		// Rewrite the durable sidecar into the PREDECESSOR (v2) shape.
		const v3 = JSON.parse(readFileSync(twlSnapshotPath(sessionsDir, source), "utf8")) as Record<string, unknown>
		const items = (v3.items as Array<Record<string, unknown>>).map((item) => {
			const { assuranceRequirement: _a, attestations: _b, ...rest } = item
			return rest
		})
		// A GENUINE predecessor v2 snapshot predates the `itemAuthorityCoverage`
		// marker, which every persisted snapshot has carried since
		// ACT-CLINEMM-DEV-02A-C4-C1. Stripping the committed assurance class while
		// KEEPING the marker describes a different, malformed artifact — a snapshot
		// that declares item-authority coverage it cannot supply — which the codec
		// refuses by design (that refusal is the subject of
		// task-work-ledger.deterministic-execution-verification02a.dev02a-c4c1.w1-schema-authority-omission.test.ts).
		// The predecessor shape is therefore the marker-ABSENT one, which is what
		// the additive legacy decoders are for.
		const { completionPolicy: _p, itemAuthorityCoverage: _c, ...rest } = v3
		const v2 = { ...rest, schemaVersion: 2, sessionId: target, taskId: target, items }
		writeFileSync(twlSnapshotPath(sessionsDir, target), JSON.stringify(v2))

		const restored = await attached(target)
		try {
			expect(restored.binding.restored).toBe(true)
			const model = restored.binding.coordinator.model()
			// The predecessor requirement is preserved EXACTLY: no item is
			// silently converted into an attestation-eligible obligation.
			expect(model.completionPolicy).toBe("host_verification_only")
			for (const item of model.items) expect(item.assuranceRequirement).toBe("host_verification")
			const impl = model.items.find((i) => i.itemId === "impl")
			expect(impl?.state).toBe("verified")
			expect(impl?.receipts.length).toBe(1)
			await restored.call({ operation: "resume" })
			await requestVerification(restored, "root")
			const attempt = await restored.call({
				operation: "attest_completion",
				itemId: "root",
				account: "an upgrade must not authorize attestation",
				evidenceRefs: [modulePath()],
				expectedRevision: restored.revision(),
			})
			expect(attempt[0].disposition).toBe("refused")
			expect(attempt[0].reason).toBe("attestation_not_authorized:root")
		} finally {
			disposeTaskWorkLedgerBinding(target)
		}
	})

	it("interruption conserves outstanding scope and the resumed model sees it without a fabricated notice", async () => {
		const sessionId = "SESSION-SEM-CONTROL-RESUME"
		const first = await attached(sessionId)
		await first.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: first.revision(),
			items: [
				{
					itemId: "docs",
					title: "explain the rounding contract",
					verificationCondition: "the docs explain the rounding contract",
					assuranceRequirement: "semantic_attestation",
				},
			],
		})
		disposeTaskWorkLedgerBinding(sessionId)
		const resumed = await attached(sessionId)
		try {
			expect(resumed.binding.restored).toBe(true)
			const projection = taskWorkLedgerProjection(sessionId)
			expect([...(projection?.mandatoryOutstanding ?? [])].sort()).toEqual(["docs", "root"])
			expect(taskWorkLedgerSuffix(sessionId)).toContain("remaining:")
			// A transient scheduling notice is NOT replayed, and its absence must
			// not hide the conserved work.
			expect(await consumeTaskWorkLedgerSchedulingNotice(sessionId)).toBeNull()
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	it("a stale binding cannot mutate or authorize completion for its successor", async () => {
		const sessionId = "SESSION-SEM-CONTROL-STALE-BINDING"
		const first = await attached(sessionId)
		const staleTool = first.tool
		disposeTaskWorkLedgerBinding(sessionId)
		const successor = await attached(sessionId)
		try {
			const revisionBefore = successor.binding.coordinator.committedRevision()
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const staleResult = (await (staleTool as any).execute({
				operation: "select",
				itemId: "root",
				expectedRevision: first.revision(),
			})) as Array<Record<string, unknown>>
			expect(staleResult[0].disposition).toBe("stale_binding")
			expect(successor.binding.coordinator.committedRevision()).toBe(revisionBefore)
			expect(successor.binding.coordinator.model().activeItemId).toBeNull()
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})

	it("a truthful incomplete terminal disposition is reachable and is never completion", async () => {
		const sessionId = "SESSION-SEM-CONTROL-INCOMPLETE"
		const control = await attached(sessionId)
		try {
			await control.call({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: control.revision(),
				items: [{ itemId: "docs", title: "explain the contract", verificationCondition: "docs explain it" }],
			})
			const cancelled = await control.binding.coordinator.cancel("cannot complete: a product decision is required")
			expect(cancelled.kind).toBe("committed")
			const model = control.binding.coordinator.model()
			expect(model.status.kind).toBe("terminal")
			expect(model.status.disposition).toBe("cancelled")
			// Outstanding work is PRESERVED, not fabricated away.
			expect(model.items.some((item) => item.itemId === "docs")).toBe(true)
			expect(control.binding.projection().outstandingCount).toBeGreaterThan(0)
			// A truthful incomplete disposition never authorizes success.
			expect(await taskWorkLedgerCompletionGate(sessionId)).toBeDefined()
		} finally {
			disposeTaskWorkLedgerBinding(sessionId)
		}
	})
})
