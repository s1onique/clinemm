/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 — W1 / W2 / W3 / W4 / W5.
 *
 * FROZEN LIVE EVIDENCE: session `1796056917701_ui0tc`.
 *
 * In messages 126..235 that session produced 19 TWL mutation attempts: 7
 * committed, 12 unsuccessful — 5 `stale_proposal`, 3
 * `duplicate_active_execution`, 2 `unresolved_blockers`, 1 missing
 * `expectedRevision`, 1 `attestation_without_request`, and no successful
 * attestation. The three durable-counter substitutions were `expectedRevision`
 * 81 (current 77), 97 (current 90) and 104 (current 100): every result carried
 * the durable counter as `ledgerRevision` next to the mutation token, and the
 * model sent the durable counter back. The two tokens that had been VALID when
 * the model received them were 76 (current 77) and 99 (current 100).
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
 *     -> SidecarTWLSnapshotStore              <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- real commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   createTaskWorkLedgerTool()                <-- the real model surface
 *   AgentRuntime + the real canonical-event subscription <-- real ordering
 *   feedTaskWorkLedgerRuntimeRound()          <-- the real round accounting seam
 *
 * The ONLY replaced boundary is model transport: a deterministic scripted model
 * plays the model and receives ordinary tool results. Results are NOT claimed as
 * live-model effectiveness; they are a scripted-model protocol comparison.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION = "SESSION-TWL-ENGINEERING-INTENT"
const SESSION_PREDECESSOR = "SESSION-TWL-ENGINEERING-INTENT-PREDECESSOR"
const OBJECTIVE = "Audit the parser contract read-only, resolve the verdict matrix, and report what is true"

const NOTES_1 = "notes-r1-r5.md"
const NOTES_2 = "notes-r6-r10.md"
const MATRIX = "verdict-matrix.md"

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
	root = mkdtempSync(join(tmpdir(), "twl-engineering-intent-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	writeFileSync(join(workspace, NOTES_1), "# R1-R5\n\nFive claims survive falsification.\n", "utf8")
	writeFileSync(join(workspace, NOTES_2), "# R6-R10\n\nOne claim was falsified; three were narrowed.\n", "utf8")
	writeFileSync(join(workspace, MATRIX), "# Verdict matrix\n\nAll ten rows are dispositioned.\n", "utf8")
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION)
	disposeTaskWorkLedgerBinding(SESSION_PREDECESSOR)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, objective = OBJECTIVE): Promise<Attached> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

/** The sole token the model may send back: the `revision` in the last result. */
function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function itemOf(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	const item = binding.coordinator.model().items.find((entry) => entry.itemId === itemId)
	if (!item) throw new Error(`no item ${itemId}`)
	return item
}

function durableRevision(sessionId: string): number {
	const snapshot = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
	if (!snapshot) throw new Error("no durable snapshot")
	return snapshot.revision
}

// ---------------------------------------------------------------------------
// W1 — one model-visible mutation token
// ---------------------------------------------------------------------------

describe("W1 — the durable counter is not a model-facing identity", () => {
	it("a result carries exactly one revision identity, top level and nested", async () => {
		const { call } = await attach(SESSION)
		const inspected = await call({ operation: "inspect" })
		const projection = inspected.projection as Record<string, unknown>

		// The frozen live session read `ledgerRevision` here three times.
		expect(inspected.ledgerRevision).toBeUndefined()
		expect(projection.ledgerRevision).toBeUndefined()
		expect(projection.revision).toBeUndefined()
		expect(typeof inspected.revision).toBe("number")
		// `engineeringRevision` cannot disagree with the token.
		expect(inspected.engineeringRevision).toBe(inspected.revision)

		const numericIdentities = Object.entries(inspected)
			.filter(([key, value]) => typeof value === "number" && /revision/i.test(key))
			.map(([key]) => key)
		expect(numericIdentities.sort()).toEqual(["engineeringRevision", "revision"])
	})

	it("the durable counter is still refused as a mutation token and the refusal names the one token", async () => {
		const { binding, call } = await attach(SESSION)
		const startToken = token(await call({ operation: "inspect" }))
		const selected = await call({ operation: "select", itemId: "root", expectedRevision: startToken })
		expect(selected.disposition).toBe("committed")
		const modelToken = token(selected)

		// Round accounting advances ONLY the durable counter.
		for (const round of [1, 2, 3]) expect((await feedTaskWorkLedgerRuntimeRound(SESSION, round))?.charged).toBe(true)
		const durable = durableRevision(SESSION)
		expect(durable).toBeGreaterThan(modelToken)
		expect(binding.coordinator.engineeringRevisionValue()).toBe(modelToken)

		// Exactly the substitution the live model made (81 for 77).
		const substituted = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-durable-substitution",
			summary: "formed against the durable counter instead of the token",
			expectedRevision: durable,
		})
		expect(substituted.disposition).toBe("stale_proposal")
		expect(substituted.ledgerRevision).toBeUndefined()
		expect(substituted.revision).toBe(modelToken)

		// The token the model was actually given still commits.
		const committed = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-token",
			summary: "formed against the mutation token the result carried",
			expectedRevision: modelToken,
		})
		expect(committed.disposition).toBe("committed")
	})
})

// ---------------------------------------------------------------------------
// W2 — runtime-owned scheduling vs the model's mutation authority
// ---------------------------------------------------------------------------

describe("W2 — host scheduling never invalidates a proposal formed against visible state", () => {
	it("bounded host continuation does not consume the model's token, and is notified", async () => {
		const { binding, call } = await attach(SESSION)
		const selected = await call({
			operation: "select",
			itemId: "root",
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(selected.disposition).toBe("committed")
		const modelToken = token(selected)

		// Eight chargeable turns expire the quantum: accounting, not intent.
		for (const round of [1, 2, 3, 4, 5, 6, 7, 8]) await feedTaskWorkLedgerRuntimeRound(SESSION, round)
		expect(binding.coordinator.model().activeItemId).toBeNull()
		expect(binding.coordinator.engineeringRevisionValue()).toBe(modelToken)
		const expiryNotice = await consumeTaskWorkLedgerSchedulingNotice(SESSION)
		expect(expiryNotice).toContain("expired")
		expect(expiryNotice).toContain(`revision ${modelToken}`)

		// The bounded grace, then the HOST continues the outstanding work. In the
		// frozen live session this commit advanced the token behind the model's
		// back (76 -> 77) and made its next proposal stale.
		for (const round of [9, 10, 11]) await feedTaskWorkLedgerRuntimeRound(SESSION, round)
		expect(binding.coordinator.model().activeItemId).toBeNull()
		await feedTaskWorkLedgerRuntimeRound(SESSION, 12)
		expect(binding.coordinator.model().activeItemId).toBe("root")

		// THE AUTHORITY CONFLICT IS REMOVED: runtime-owned scheduling advanced the
		// durable revision (persisted and acknowledged) but not the token.
		expect(durableRevision(SESSION)).toBeGreaterThan(modelToken)
		expect(binding.coordinator.engineeringRevisionValue()).toBe(modelToken)

		// The model learns that ownership changed, without any token movement.
		const continuation = await consumeTaskWorkLedgerSchedulingNotice(SESSION)
		expect(continuation).toContain("HOST continued")
		expect(continuation).toContain("is now the active execution item")
		expect(continuation).toContain(`mutation token is still ${modelToken}`)

		// A proposal formed against provider-visible state still commits.
		const checkpoint = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-after-host-continuation",
			summary: "recorded the observed rounding rule while the host owned the quantum",
			expectedRevision: modelToken,
		})
		expect(checkpoint.disposition).toBe("committed")
	})

	it("genuine engineering movement still refuses a stale proposal", async () => {
		const { call } = await attach(SESSION)
		const startToken = token(await call({ operation: "inspect" }))
		const selected = await call({ operation: "select", itemId: "root", expectedRevision: startToken })
		expect(selected.disposition).toBe("committed")
		const currentToken = token(selected)
		expect(currentToken).not.toBe(startToken)

		// Formed against superseded ENGINEERING state: refused, never rebased.
		const stale = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-stale",
			summary: "formed before the selection committed",
			expectedRevision: startToken,
		})
		expect(stale.disposition).toBe("stale_proposal")
		expect(stale.revision).toBe(currentToken)
		expect(String(stale.nextStep)).toMatch(/inspect/i)
	})

	it("selecting another item hands ownership over through the existing transitions", async () => {
		const { binding, call } = await attach(SESSION)
		const breakdown = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: token(await call({ operation: "inspect" })),
			items: [
				{ itemId: "a", title: "Collect the first evidence set", verificationCondition: "Set A recorded" },
				{ itemId: "b", title: "Collect the second evidence set", verificationCondition: "Set B recorded" },
			],
		})
		expect(breakdown.disposition).toBe("committed")
		const selectedA = await call({ operation: "select", itemId: "a", expectedRevision: token(breakdown) })
		expect(selectedA.disposition).toBe("committed")
		const checkpointed = await call({
			operation: "checkpoint",
			itemId: "a",
			checkpointId: "cp-a",
			summary: "first evidence set recorded",
			expectedRevision: token(selectedA),
		})
		expect(checkpointed.disposition).toBe("committed")

		// ONE engineering intent: work on "b" now. The frozen live session was
		// refused here three times with `duplicate_active_execution`.
		const handoff = await call({ operation: "select", itemId: "b", expectedRevision: token(checkpointed) })
		expect(handoff.ok).toBe(true)
		expect(handoff.disposition).toBe("committed")
		const steps = handoff.steps as Array<{ operation: string; itemId: string; disposition: string }>
		expect(steps.map((step) => step.operation)).toEqual(["yield_quantum", "select"])
		expect(steps[0].itemId).toBe("a")
		expect(steps[1].itemId).toBe("b")

		// Single active ownership; "a" was handed back as UNFINISHED work, not
		// withdrawn, not abandoned, and not completed.
		expect(binding.coordinator.model().activeItemId).toBe("b")
		expect(["pending", "in_progress"]).toContain(itemOf(binding, "a").state)
		expect(itemOf(binding, "a").yieldCount).toBe(1)
		expect(itemOf(binding, "a").checkpoint?.summary).toBe("first evidence set recorded")
		expect(binding.projection().mandatoryOutstanding).toContain("a")
	})
})

// ---------------------------------------------------------------------------
// W3 — one semantic completion intent
// ---------------------------------------------------------------------------

describe("W3 — completion is one engineering intent, not a lifecycle sequence", () => {
	it("one attest_completion composes the request, the settlement and the attestation", async () => {
		const { binding, call } = await attach(SESSION)
		const completed = await call({
			operation: "attest_completion",
			itemId: "root",
			account: "notes-r1-r5.md states that five claims survive falsification; the audit wrote nothing.",
			evidenceRefs: [NOTES_1],
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(completed.ok).toBe(true)
		expect(completed.disposition).toBe("committed")
		const steps = completed.steps as Array<{ operation: string; disposition: string }>
		expect(steps.map((step) => step.operation)).toEqual(["request_verification", "attest_completion"])
		expect(steps.every((step) => step.disposition === "committed")).toBe(true)
		expect(itemOf(binding, "root").state).toBe("attested")
		// A model attestation is never a host verification.
		expect(itemOf(binding, "root").receipts.some((receipt) => receipt.verdict === "verified")).toBe(false)
	})

	it("a machine-checkable obligation can never be dispositioned by attestation", async () => {
		const { binding, call } = await attach(SESSION)
		const missing = join(workspace, "deliverable.md")
		const breakdown = await call({
			operation: "propose_breakdown",
			expectedRevision: token(await call({ operation: "inspect" })),
			items: [{ itemId: "deliverable", title: "Write the deliverable", verificationCondition: `exists:${missing}` }],
		})
		expect(breakdown.disposition).toBe("committed")

		const refused = await call({
			operation: "attest_completion",
			itemId: "deliverable",
			account: "The deliverable is done.",
			evidenceRefs: [NOTES_1],
			expectedRevision: token(breakdown),
		})
		expect(refused.ok).toBe(false)
		expect(String(refused.reason)).toBe("attestation_not_admissible:deliverable")
		expect(itemOf(binding, "deliverable").state).not.toBe("attested")
		expect(itemOf(binding, "deliverable").state).not.toBe("verified")
		expect(String(refused.nextStep)).toMatch(/machine-checkable/)

		// Writing the artifact makes the host verification succeed — and then no
		// attestation is needed, or admissible.
		writeFileSync(missing, "deliverable\n", "utf8")
		const verified = await call({
			operation: "attest_completion",
			itemId: "deliverable",
			account: "The deliverable is done.",
			evidenceRefs: [NOTES_1],
			expectedRevision: token(refused),
		})
		expect(verified.disposition).toBe("already_verified")
		expect(itemOf(binding, "deliverable").state).toBe("verified")
	})
})

// ---------------------------------------------------------------------------
// W4 — actionable refusal contract (the captured families)
// ---------------------------------------------------------------------------

describe("W4 — every recoverable refusal names the blocker and the next valid action", () => {
	it("missing required argument: one bounded refusal, no thrown message", async () => {
		const { binding, call } = await attach(SESSION)
		// The frozen live call: a checkpoint with neither checkpointId nor summary.
		const refused = await call({
			operation: "checkpoint",
			itemId: "root",
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(refused.ok).toBe(false)
		expect(refused.disposition).toBe("refused")
		expect(String(refused.reason)).toBe("missing_required_argument:checkpointId")
		expect(refused.missingArgument).toBe("checkpointId")
		expect(refused.requiredArguments).toEqual(["itemId", "checkpointId", "summary"])
		expect(typeof refused.revision).toBe("number")
		expect(String(refused.nextStep)).toContain("checkpointId")
		expect(String(refused.nextStep)).toContain("expectedRevision")
		// Nothing was committed by the malformed call.
		expect(itemOf(binding, "root").checkpoint).toBeNull()
	})

	it("missing revision names the token and the operation's required set", async () => {
		const { call } = await attach(SESSION)
		const refused = await call({ operation: "select", itemId: "root" })
		expect(String(refused.reason)).toBe("expectedRevision is required for mutation proposals (select)")
		expect(refused.requiredArguments).toEqual(["itemId", "expectedRevision"])
		expect(typeof refused.revision).toBe("number")
		expect(String(refused.nextStep)).toMatch(/expectedRevision: \d+/)
	})

	it("stale proposal names both revisions without rebasing or resending", async () => {
		const { call } = await attach(SESSION)
		const startToken = token(await call({ operation: "inspect" }))
		const selected = await call({ operation: "select", itemId: "root", expectedRevision: startToken })
		const stale = await call({
			operation: "checkpoint",
			itemId: "root",
			checkpointId: "cp-stale",
			summary: "formed before the selection",
			expectedRevision: startToken,
		})
		expect(String(stale.reason)).toContain(`proposal formed at revision ${startToken}`)
		expect(String(stale.reason)).toContain(`the current mutation token is ${token(selected)}`)
		expect(stale.revision).toBe(token(selected))
		expect(String(stale.nextStep)).toMatch(/inspect/i)
		expect(String(stale.nextStep)).toMatch(/reconsider/i)
		expect(String(stale.nextStep)).not.toContain(`expectedRevision: ${token(selected)}`)
	})

	it("unresolved blockers name the outstanding prerequisites and what to do next", async () => {
		const { call } = await attach(SESSION)
		const breakdown = await call({
			operation: "propose_breakdown",
			expectedRevision: token(await call({ operation: "inspect" })),
			items: [
				{ itemId: "first", title: "First evidence set", verificationCondition: "Set one recorded" },
				{ itemId: "second", title: "Second evidence set", verificationCondition: "Set two recorded" },
				{
					itemId: "verdict-matrix",
					title: "Resolve the verdict matrix",
					dependencies: ["first", "second"],
					verificationCondition: "Every row is dispositioned",
				},
			],
		})
		const refused = await call({
			operation: "select",
			itemId: "verdict-matrix",
			expectedRevision: token(breakdown),
		})
		expect(refused.disposition).toBe("refused")
		expect(String(refused.reason)).toBe("unresolved_blockers:verdict-matrix")
		expect(refused.blockedBy).toEqual(["first", "second"])
		expect(String(refused.nextStep)).toContain("first, second")
		expect(String(refused.nextStep)).toMatch(/disposition the prerequisite work first/i)
	})

	it("attestation without an open request names the composition that resolves it", async () => {
		const { call } = await attach(SESSION)
		const breakdown = await call({
			operation: "propose_breakdown",
			expectedRevision: token(await call({ operation: "inspect" })),
			items: [{ itemId: "blocked-item", title: "Blocked work", verificationCondition: "It is done" }],
		})
		const blocked = await call({
			operation: "report_blocker",
			itemId: "blocked-item",
			blockers: ["upstream-access"],
			expectedRevision: token(breakdown),
		})
		expect(blocked.disposition).toBe("committed")
		// The item is not awaiting verification and is not eligible for the
		// composed request, so the kernel's own guard answers — with guidance.
		const refused = await call({
			operation: "attest_completion",
			itemId: "blocked-item",
			account: "It is done.",
			evidenceRefs: [NOTES_1],
			expectedRevision: token(blocked),
		})
		expect(refused.ok).toBe(false)
		expect(String(refused.reason)).toContain("attestation_without_request")
		expect(String(refused.nextStep)).toMatch(/verification request|blocker|outstanding/i)
	})

	it("routine refusals stay bounded", async () => {
		const { call } = await attach(SESSION)
		const inspected = await call({ operation: "inspect" })
		const refused = await call({ operation: "checkpoint", itemId: "root", expectedRevision: token(inspected) })
		expect(Buffer.byteLength(JSON.stringify(refused), "utf8")).toBeLessThan(1500)
	})
})

// ---------------------------------------------------------------------------
// W5 — connected engineering task: predecessor protocol vs repaired protocol
// ---------------------------------------------------------------------------

interface ProtocolStats {
	/** task_work_ledger calls the model had to make. */
	interactions: number
	/** Accepted engineering intents (committed, or a truthful no_effect). */
	accepted: number
	committed: number
	stale: number
	ownership: number
	completionRefusals: number
	argumentRefusals: number
	/** Serialized bytes of every TWL result the model received. */
	bytes: number
}

function emptyStats(): ProtocolStats {
	return {
		interactions: 0,
		accepted: 0,
		committed: 0,
		stale: 0,
		ownership: 0,
		completionRefusals: 0,
		argumentRefusals: 0,
		bytes: 0,
	}
}

class ScriptedModel {
	constructor(private readonly steps: Array<() => unknown>) {}
	async stream(_request: unknown): Promise<AsyncIterable<unknown>> {
		const step = this.steps.shift()
		return (async function* () {
			if (!step) return
			for (const event of step() as unknown[]) yield event
		})()
	}
}

const toolCallStep = (id: string, name: string, input: () => unknown) => () => [
	{ type: "tool-call-delta", toolCallId: id, toolName: name, inputText: JSON.stringify(input()) },
	{ type: "finish", reason: "tool-calls" },
]

function readFileSyncQuiet(path: string): string {
	try {
		return readFileSync(path, "utf8")
	} catch {
		return ""
	}
}

interface ConnectedRun {
	stats: ProtocolStats
	finalStatus: string
	durableRevision: number
	itemStates: Record<string, string>
	chargedRounds: number
	yields: number
	expiries: number
	continuations: number
}

async function runConnectedTask(sessionId: string, mode: "predecessor" | "repaired"): Promise<ConnectedRun> {
	const { AgentRuntime } = await import("@cline/agents")
	const { createTool } = await import("@cline/shared")
	const { subscribeCanonicalRuntimeEventsToShadow } = await import("../canonical-event-subscription")

	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("connected witness requires an attached TWL binding")

	const readTool = createTool({
		name: "read_only_file",
		description: "Read a file from the workspace (read only).",
		inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
		execute: async (input: unknown) => {
			const path = (input as { path?: string }).path ?? ""
			return [{ path, content: readFileSyncQuiet(join(workspace, path)) }]
		},
	})

	const twlTool = createTaskWorkLedgerTool(binding)
	const stats = emptyStats()
	const notices: string[] = []
	const mirror = { token: 1, durable: 1 }
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (twlTool as any).execute.bind(twlTool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(twlTool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		const result = (JSON.parse(text) as Array<Record<string, unknown>>)[0]
		stats.interactions += 1
		const decorated =
			mode === "predecessor"
				? // The predecessor surface published the durable counter next to the
					// token; the scripted model sees exactly that field and nothing else.
					{ ...result, ledgerRevision: binding.coordinator.committedRevision() }
				: result
		stats.bytes += Buffer.byteLength(JSON.stringify(decorated), "utf8")
		if (typeof result.revision === "number") mirror.token = result.revision
		if (typeof decorated.ledgerRevision === "number") mirror.durable = decorated.ledgerRevision
		const reason = String(result.reason ?? "")
		if (result.disposition === "committed") {
			stats.committed += 1
			stats.accepted += 1
		} else if (result.disposition === "no_effect") {
			stats.accepted += 1
		} else if (result.disposition === "stale_proposal") {
			stats.stale += 1
		} else if (reason.startsWith("duplicate_active_execution")) {
			stats.ownership += 1
		} else if (reason.startsWith("missing_required_argument") || reason.startsWith("expectedRevision is required")) {
			stats.argumentRefusals += 1
		} else if (/attestation_without_request|attestation_not_admissible|unresolved_children/.test(reason)) {
			stats.completionRefusals += 1
		}
		return [{ ...decorated }]
	}

	const twl = (id: string, payload: () => Record<string, unknown>) => toolCallStep(id, "task_work_ledger", payload)
	const read = (id: string, path: string) => toolCallStep(id, "read_only_file", () => ({ path }))
	const pads = (prefix: string, count: number) =>
		Array.from({ length: count }, (_, index) => twl(`${prefix}-${index}`, () => ({ operation: "inspect" })))
	// The token the model last saw is held ACROSS the padding turns: only the
	/**
	 * One scope of engineering work: select the item, acquire the evidence, record
	 * it, then CROSS A QUANTUM BOUNDARY while the obligation is still unfinished,
	 * and only then state completion for it.
	 */
	const phase = (
		prefix: string,
		itemId: string,
		notes: string,
		checkpointId: string,
		summary: string,
		account: string,
		substituteDurable: boolean,
	): Array<() => unknown> => {
		const checkpoint = (expected: () => number) =>
			twl(`${prefix}-c`, () => ({
				operation: "checkpoint",
				itemId,
				checkpointId,
				summary,
				evidenceRefs: [notes],
				expectedRevision: expected(),
			}))
		return [
			twl(`${prefix}-s`, () => ({ operation: "select", itemId, expectedRevision: mirror.token })),
			read(`${prefix}-r`, notes),
			// Eight chargeable turns: the quantum EXPIRES while the obligation is
			// still unfinished. Then the bounded grace, then host continuation.
			...pads(`${prefix}-p`, 8),
			...pads(`${prefix}-g`, 4),
			...(substituteDurable
				? [
						// THE PREDECESSOR SUBSTITUTION: the last result the model saw
						// carried the durable counter ahead of the token, and the live
						// model sent it back (81 for 77, 97 for 90, 104 for 100). The
						// repaired surface exposes one token only, so the same decision
						// commits first time.
						checkpoint(() => (mode === "predecessor" ? mirror.durable : mirror.token)),
						...(mode === "predecessor"
							? [twl(`${prefix}-i`, () => ({ operation: "inspect" })), checkpoint(() => mirror.token)]
							: []),
					]
				: [checkpoint(() => mirror.token)]),
			// Completion of this obligation.
			...(mode === "repaired"
				? [
						twl(`${prefix}-a`, () => ({
							operation: "attest_completion",
							itemId,
							account,
							evidenceRefs: [notes],
							expectedRevision: mirror.token,
						})),
					]
				: [
						twl(`${prefix}-v`, () => ({ operation: "request_verification", itemId, expectedRevision: mirror.token })),
						twl(`${prefix}-i2`, () => ({ operation: "inspect" })),
						twl(`${prefix}-a`, () => ({
							operation: "attest_completion",
							itemId,
							account,
							evidenceRefs: [notes],
							expectedRevision: mirror.token,
						})),
					]),
		]
	}

	const steps: Array<() => unknown> = [
		twl("i0", () => ({ operation: "inspect" })),
		twl("b1", () => ({
			operation: "propose_breakdown",
			expectedRevision: mirror.token,
			items: [
				{ itemId: "r1-r5-evidence", title: "Collect R1-R5 evidence", verificationCondition: "R1-R5 evidence recorded" },
				{
					itemId: "r6-r10-evidence",
					title: "Collect R6-R10 evidence",
					verificationCondition: "R6-R10 evidence recorded",
				},
				{
					itemId: "verdict-matrix",
					title: "Resolve the verdict matrix",
					dependencies: ["r1-r5-evidence", "r6-r10-evidence"],
					verificationCondition: "Every verdict row is dispositioned",
				},
			],
		})),
		...phase(
			"p1",
			"r1-r5-evidence",
			NOTES_1,
			"cp-r1-r5",
			"read notes-r1-r5.md; five claims survive falsification",
			"notes-r1-r5.md records that five claims survive falsification.",
			false,
		),
		...phase(
			"p2",
			"r6-r10-evidence",
			NOTES_2,
			"cp-r6-r10",
			"read notes-r6-r10.md; one claim falsified, three narrowed",
			"notes-r6-r10.md records one falsified and three narrowed claims.",
			true,
		),
		// The dependent item only becomes eligible once both evidence
		// obligations are dispositioned.
		twl("s3", () => ({ operation: "select", itemId: "verdict-matrix", expectedRevision: mirror.token })),
		read("r3", MATRIX),
		...(mode === "repaired"
			? [
					twl("a3", () => ({
						operation: "attest_completion",
						itemId: "verdict-matrix",
						account: "verdict-matrix.md records that all ten rows are dispositioned.",
						evidenceRefs: [MATRIX],
						expectedRevision: mirror.token,
					})),
				]
			: [
					twl("v3", () => ({
						operation: "request_verification",
						itemId: "verdict-matrix",
						expectedRevision: mirror.token,
					})),
					twl("i4", () => ({ operation: "inspect" })),
					twl("a3", () => ({
						operation: "attest_completion",
						itemId: "verdict-matrix",
						account: "verdict-matrix.md records that all ten rows are dispositioned.",
						evidenceRefs: [MATRIX],
						expectedRevision: mirror.token,
					})),
				]),
		// Parent completion: one intent.
		twl("ar", () => ({
			operation: "attest_completion",
			itemId: "root",
			account: "All three evidence obligations are dispositioned and the matrix agrees.",
			evidenceRefs: [NOTES_1, NOTES_2, MATRIX],
			expectedRevision: mirror.token,
		})),
		() => [
			{ type: "text-delta", text: "the read-only audit is complete" },
			{ type: "finish", reason: "stop" },
		],
	]

	// repaired protocol is guaranteed it is still current afterwards.

	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({
		model: new ScriptedModel(steps),
		tools: [twlTool, readTool],
		sessionId,
		maxIterations: 90,
		completionPolicy: { completionGate: taskWorkLedgerCompletionGate },
		hooks: {
			beforeModel: async (context: { snapshot: { sessionId?: string }; request: { messages: unknown[] } }) => {
				// The PRODUCTION consumption seam: it awaits the current turn's
				// charge and delivers the committed scheduling effect, once.
				const notice = await consumeTaskWorkLedgerSchedulingNotice(context.snapshot.sessionId)
				if (!notice) return undefined
				notices.push(notice)
				return {
					messages: [
						...context.request.messages,
						{
							id: `twl-notice-${notices.length}`,
							role: "user",
							content: [{ type: "text", text: notice }],
							createdAt: Date.now(),
							metadata: { userRunSpan: 0, taskWorkLedgerScheduling: true },
						},
					],
				}
			},
		},
	})

	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: never) => void) =>
				// biome-ignore lint/suspicious/noExplicitAny: the runtime's own emitter
				(runtime as any).subscribe((event: never) => listener(sessionId, event)),
		},
		{ observeCanonicalRuntimeEvent: () => undefined } as unknown as Parameters<
			typeof subscribeCanonicalRuntimeEventsToShadow
		>[1],
		sessionId,
	)
	let result: { status: string }
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the public entry point
		result = await (runtime as any).run(OBJECTIVE)
	} finally {
		unsubscribe()
	}

	// Settle the last accounting observation so the assertion reads a state in
	// which every dispatched turn is accounted for.
	await consumeTaskWorkLedgerSchedulingNotice(sessionId)
	const settled = binding.coordinator.model()
	const itemStates: Record<string, string> = {}
	for (const item of settled.items) itemStates[item.itemId] = item.state
	return {
		stats,
		finalStatus: result.status,
		durableRevision: binding.coordinator.committedRevision(),
		itemStates,
		chargedRounds: settled.items.reduce((total, item) => total + item.chargedRoundIds.length, 0),
		yields: settled.items.reduce((total, item) => total + item.yieldCount, 0),
		expiries: notices.filter((notice) => notice.includes("expired")).length,
		continuations: notices.filter((notice) => notice.includes("HOST continued")).length,
	}
}

describe("W5 — connected read-only engineering task, predecessor vs repaired", () => {
	it("the repaired protocol completes the same work with no stale, ownership or completion refusals", async () => {
		const repaired = await runConnectedTask(SESSION, "repaired")
		const predecessor = await runConnectedTask(SESSION_PREDECESSOR, "predecessor")

		// EQUIVALENT ENGINEERING WORK: both runs reach the same durable outcome.
		for (const run of [repaired, predecessor]) {
			expect(run.finalStatus).toBe("completed")
			expect(run.itemStates.root).toBe("attested")
			expect(run.itemStates["r1-r5-evidence"]).toBe("attested")
			expect(run.itemStates["r6-r10-evidence"]).toBe("attested")
			expect(run.itemStates["verdict-matrix"]).toBe("attested")
			// At least two quantum boundaries were crossed under accounting, and
			// each was a scheduling boundary, never completion.
			expect(run.chargedRounds).toBeGreaterThanOrEqual(16)
			expect(run.expiries).toBeGreaterThanOrEqual(2)
			expect(run.continuations).toBeGreaterThanOrEqual(2)
		}

		// REPAIRED: no durable-counter substitution, no redundant lifecycle driving.
		expect(repaired.stats.stale).toBe(0)
		expect(repaired.stats.ownership).toBe(0)
		expect(repaired.stats.completionRefusals).toBe(0)
		expect(repaired.stats.argumentRefusals).toBe(0)

		// PREDECESSOR: the durable-counter substitution costs a refusal and a
		// re-inspection per phase, and every attestation needs its own request.
		expect(predecessor.stats.stale).toBeGreaterThanOrEqual(1)
		expect(predecessor.stats.interactions).toBeGreaterThan(repaired.stats.interactions)
		expect(predecessor.stats.bytes).toBeGreaterThan(repaired.stats.bytes)

		// Recorded as a PROTOCOL comparison, never as live-model effectiveness.
		console.log(
			"W5-COMPARISON",
			JSON.stringify({
				repaired: {
					...repaired.stats,
					chargedRounds: repaired.chargedRounds,
					expiries: repaired.expiries,
					continuations: repaired.continuations,
					durableRevision: repaired.durableRevision,
					items: repaired.itemStates,
				},
				predecessor: {
					...predecessor.stats,
					chargedRounds: predecessor.chargedRounds,
					expiries: predecessor.expiries,
					continuations: predecessor.continuations,
					durableRevision: predecessor.durableRevision,
					items: predecessor.itemStates,
				},
			}),
		)
	}, 120_000)
})
