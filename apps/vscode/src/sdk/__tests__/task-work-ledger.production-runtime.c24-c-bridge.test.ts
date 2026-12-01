/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01 — W1/W7.
 *
 * THE PRODUCTION-RUNTIME WITNESS.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * The Task Work Ledger is reachable from the REAL agent execution loop — not
 * only from its own component library. The chain exercised here is the installed
 * production one:
 *
 *   attachTaskWorkLedgerForStartedSession()      <-- identity boundary (A1)
 *     -> SidecarTWLSnapshotStore                 <-- durable sidecar
 *        -> TaskWorkLedgerCoordinator            <-- commit engine
 *           -> compiled Elm kernel               <-- sole transition authority
 *
 *   AgentRuntime (REAL)                          <-- the actual loop
 *     -> createTaskWorkLedgerTool                <-- the ONE model tool
 *        -> SDK tool dispatch                   <-- REAL dispatch
 *
 *   subscribeCanonicalRuntimeEventsToShadow()    <-- REAL production event path
 *     -> feedTaskWorkLedgerRuntimeRound          <-- round accounting (W5)
 *        -> 8th chargeable round = scheduling boundary
 *
 * NO paid inference. The ONLY replaced boundary is the model transport: a
 * deterministic scripted model returns canned events. Everything else — the
 * runtime, tool dispatch, the kernel, the sidecar — is production.
 *
 * EVIDENCE CLASS
 * --------------
 * SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { AgentModel, AgentModelEvent, AgentModelRequest, AgentRuntimeEvent } from "@cline/shared"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { subscribeCanonicalRuntimeEventsToShadow } from "../canonical-event-subscription"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps, pathWithinRoots, verifyItemContract } from "../task-work-ledger/host-verification"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	recordTaskWorkLedgerRound,
	TASK_WORK_LEDGER_TOOL_NAME,
} from "../task-work-ledger/session-host"
import {
	SidecarTWLSnapshotStore,
	type TWLSnapshotAck,
	type TWLSnapshotStore,
	twlInitializationMarkerPath,
	twlSnapshotPath,
} from "../task-work-ledger/snapshot-store"

/** The engineering revision the model last saw in a tool result. */
interface ModelRevision {
	value: number
}

class ScriptedModel implements AgentModel {
	readonly requests: AgentModelRequest[] = []
	constructor(private readonly steps: Array<() => AgentModelEvent[]>) {}
	async stream(request: AgentModelRequest): Promise<AsyncIterable<AgentModelEvent>> {
		this.requests.push(request)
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

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const SESSION_ID = "SESSION-TWL-WITNESS"
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}
let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-production-runtime-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	}
	for (const id of [
		SESSION_ID,
		"SESSION-TWL-DISABLED",
		"SESSION-TWL-LOST",
		"SESSION-TWL-RESTORE",
		"SESSION-TWL-PERSIST",
		"SESSION-TWL-VERIFY",
		"SESSION-TWL-ROUNDS",
		"SESSION-TWL-CONFLICT",
	]) {
		if (getTaskWorkLedgerBinding(id)) disposeTaskWorkLedgerBinding(id)
	}
	rmSync(root, { recursive: true, force: true })
})

/** Minimal wiring stand-in: the subscription under test only needs the seam. */
function shadowWiring() {
	const observed: AgentRuntimeEvent[] = []
	return {
		wiring: {
			observeCanonicalRuntimeEvent: (envelope: { event: AgentRuntimeEvent }) => {
				observed.push(envelope.event)
			},
		} as never,
		observed,
	}
}

async function attach(sessionId: string, completionCondition: string | null, objective = "Deliver the two requested artifacts") {
	return attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

/** Drive the REAL AgentRuntime + REAL tool dispatch + REAL event subscription. */
async function runRealRuntime(sessionId: string, steps: Array<() => AgentModelEvent[]>, mirror: ModelRevision) {
	const { AgentRuntime } = await import("@cline/agents")
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const model = new ScriptedModel(steps)
	const tool = createTaskWorkLedgerTool(binding)
	// Instrumentation only: dispatch is still the SDK's own. Recording the
	// tool's return value lets the witness (a) mirror the revision the model
	// would read from the result and (b) assert the ACTUAL disposition.
	const recorded: string[] = []
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const originalExecute = (tool as any).execute.bind(tool)
	// biome-ignore lint/suspicious/noExplicitAny: see above
	;(tool as any).execute = async (input: unknown) => {
		const output = await originalExecute(input)
		const text = JSON.stringify(output)
		recorded.push(text)
		const reported = /"engineeringRevision":(\d+)/.exec(text)
		if (reported) mirror.value = Number(reported[1])
		return output
	}
	// biome-ignore lint/suspicious/noExplicitAny: dynamically imported runtime constructor
	const runtime = new (AgentRuntime as any)({ model, tools: [tool] })

	const { wiring, observed } = shadowWiring()
	const unsubscribe = subscribeCanonicalRuntimeEventsToShadow(
		{
			subscribeRuntimeEvents: (listener: (sessionId: string, event: AgentRuntimeEvent) => void) => {
				// biome-ignore lint/suspicious/noExplicitAny: runtime.subscribe is not in the public type
				const off = (runtime as any).subscribe((event: AgentRuntimeEvent) => listener(sessionId, event))
				return typeof off === "function" ? off : () => undefined
			},
		},
		wiring,
		sessionId,
	)
	try {
		// biome-ignore lint/suspicious/noExplicitAny: run() is the runtime's public entry point
		await (runtime as any).run("Deliver the two requested artifacts")
		await new Promise((resolve) => setTimeout(resolve, 100))
	} finally {
		unsubscribe()
	}

	// The ACTUAL SDK dispatch boundary: one `tool-finished` event per executed
	// tool call. `recorded` holds what each invocation returned.
	const dispatched = observed.filter((event) => event.type === "tool-finished").length
	return { model, toolResults: recorded, dispatched }
}

describe("ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01 / W7", () => {
	it("executes decomposition -> dispatch -> Elm -> sidecar -> 8-round boundary -> continuation -> verification -> completion authority", async () => {
		const sessionId = SESSION_ID
		const childA = join(workspace, "a.txt")
		const childB = join(workspace, "b.txt")
		const rootArtifact = join(workspace, "report.txt")

		// (1) ATTACH AT THE AUTHORITATIVE IDENTITY BOUNDARY (A1).
		const binding = await attach(sessionId, `exists:${rootArtifact}`)
		expect(binding).not.toBeNull()
		if (!binding) return
		expect(binding.restored).toBe(false)
		expect(binding.coordinator.committedRevision()).toBe(1)

		// A mutation is always formed against the engineering revision the model
		// last received in a tool result.
		const proposal = (action: string, payload: (revision: number) => Record<string, unknown>) =>
			toolCallStep(action, TASK_WORK_LEDGER_TOOL_NAME, () => payload(mirror.value))

		const steps: Array<() => AgentModelEvent[]> = [
			proposal("t1", () => ({ operation: "inspect" })),
			proposal("t2", (revision) => ({
				operation: "propose_breakdown",
				parentItemId: "root",
				expectedRevision: revision,
				items: [
					{
						itemId: "c1",
						title: "produce artifact a",
						parentItemId: "root",
						verificationCondition: `exists:${childA}`,
					},
					{
						itemId: "c2",
						title: "produce artifact b",
						parentItemId: "root",
						verificationCondition: `exists:${childB}`,
					},
				],
			})),
			proposal("t3", (revision) => ({ operation: "select", itemId: "c1", expectedRevision: revision })),
			proposal("t4", (revision) => ({
				operation: "checkpoint",
				itemId: "c1",
				checkpointId: "cp1",
				summary: "wrote the first half of artifact a",
				nextAction: "append the remaining rows",
				expectedRevision: revision,
			})),
			proposal("t5", (revision) => ({
				operation: "checkpoint",
				itemId: "c1",
				checkpointId: "cp2",
				summary: "artifact a drafted",
				nextAction: "write artifact a to disk",
				expectedRevision: revision,
			})),
			proposal("t6", (revision) => ({
				operation: "checkpoint",
				itemId: "c1",
				checkpointId: "cp3",
				summary: "artifact a written",
				nextAction: "request host verification of artifact a",
				expectedRevision: revision,
			})),
			proposal("t7", (revision) => ({
				operation: "checkpoint",
				itemId: "c1",
				checkpointId: "cp4",
				summary: "artifact a re-read",
				nextAction: "request host verification of artifact a",
				expectedRevision: revision,
			})),
			proposal("t8", (revision) => ({
				operation: "checkpoint",
				itemId: "c1",
				checkpointId: "cp5",
				summary: "artifact a finalised on disk",
				nextAction: "request host verification of artifact a",
				expectedRevision: revision,
			})),
			// continuation: the loop regains scheduling authority and continues.
			proposal("t9", () => ({ operation: "inspect" })),
			proposal("t10", (revision) => ({ operation: "select", itemId: "c1", expectedRevision: revision })),
			proposal("t11", (revision) => ({
				operation: "request_verification",
				itemId: "c1",
				expectedRevision: revision,
			})),
			proposal("t12", (revision) => ({ operation: "select", itemId: "c2", expectedRevision: revision })),
			proposal("t13", (revision) => ({
				operation: "request_verification",
				itemId: "c2",
				expectedRevision: revision,
			})),
			finishStep("both artifacts produced"),
		]

		writeFileSync(childA, "artifact a\n")
		writeFileSync(childB, "artifact b\n")
		writeFileSync(rootArtifact, "report\n")

		const mirror: ModelRevision = { value: 1 }
		const { model, toolResults, dispatched } = await runRealRuntime(sessionId, steps, mirror)
		// The SDK really dispatched each proposal to the tool.
		expect(dispatched).toBe(toolResults.length)
		expect(toolResults.length).toBeGreaterThanOrEqual(13)
		const parsed = toolResults.map((raw) => JSON.parse(raw) as unknown)
		const results = parsed.map((entry) => {
			const first = Array.isArray(entry) ? entry[0] : entry
			return first as Record<string, unknown>
		})
		// inspect returns the AUTHORITATIVE committed revision + bounded items.
		expect(results[0].operation).toBe("inspect")
		expect(typeof results[0].revision).toBe("number")
		expect(Array.isArray(results[0].items)).toBe(true)
		// The decomposition committed through the compiled kernel.
		expect(results[1].disposition).toBe("committed")
		expect(results[1].ok).toBe(true)

		// (3) The compiled Elm kernel + durable sidecar hold the committed ledger.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
		expect(durable).not.toBeNull()
		expect(durable?.revision).toBe(binding.coordinator.committedRevision())
		expect(existsSync(twlInitializationMarkerPath(sessionsDir, sessionId))).toBe(true)

		// (4) The eighth ACTUAL chargeable round produced the scheduling boundary
		// and the unfinished item was CONSERVED.
		const ledger = binding.coordinator.model()
		const child1 = ledger.items.find((item) => item.itemId === "c1")
		expect(child1?.state).toBe("verified")
		// Exactly EIGHT rounds were charged, and the eighth is a real runtime round
		// identity — not a synthetic counter invented by the ledger.
		//
		// ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.C/W3): the
		// identity is ACTIVATION-SCOPED (`<session>:rev<baseline>:turn:<iteration>`)
		// because the runtime resets its iteration counter to 0 in every
		// `execute()`. The assertion is not weakened: it still requires the exact
		// runtime iteration suffix, and now additionally requires the activation
		// scope prefix and pairwise uniqueness of the eight identities.
		//
		// ACT-CLINEMM-TWL-FAILED-VERIFICATION-OWNERSHIP-RECOVERY-01 (W4): the
		// runtime also restarts `iteration` at 1 for EVERY RUN inside one
		// activation, so the activation scope alone did not make identities unique
		// — the second run's turn 1 collided with the first run's turn 1 and the
		// kernel, correctly for a replay, refused to charge it. The identity is
		// therefore also RUN-SCOPED, using the runtime's OWN `runId` carried by
		// `turn-started`. This pin is not weakened: it still requires the exact
		// iteration suffix and pairwise uniqueness, and it now additionally
		// requires the run scope to be the runtime's own `run_` identity and to be
		// IDENTICAL across all eight rounds — the fact that they are eight rounds
		// of ONE run.
		expect(child1?.chargedRoundIds).toHaveLength(8)
		expect(
			child1?.chargedRoundIds.every((id) => new RegExp(`^${sessionId}:rev\\d+:run:run_[A-Za-z0-9_-]+:turn:\\d+$`).test(id)),
			JSON.stringify(child1?.chargedRoundIds),
		).toBe(true)
		expect(child1?.chargedRoundIds.some((id) => id.endsWith(":turn:8"))).toBe(true)
		expect(new Set(child1?.chargedRoundIds).size).toBe(8)
		expect(new Set(child1?.chargedRoundIds.map((id) => id.replace(/:turn:\d+$/, ""))).size).toBe(1)
		// The boundary RESET the quantum, which only happens on expiry, and the
		// runtime then regained scheduling authority (later rounds are not charged
		// to the same 8-round window).
		expect(ledger.quantum.roundsUsed).toBeLessThan(8)

		// (5) No additional inference existed solely for ledger maintenance: the
		// only request beyond the tool rounds is the final finishing turn.
		expect(model.requests.length).toBe(toolResults.length + 1)

		// (6) The completion authority is real, and it CONSERVES outstanding work:
		// the decomposed root is still in_progress and was never verified against
		// its own authorized condition, so completion is HELD.
		const rootItem = ledger.items.find((item) => item.itemId === "root")
		expect(rootItem?.state).not.toBe("verified")
		const completion = await binding.coordinator.evaluateCompletion()
		expect(completion.kind).toBe("not_persisted")
		if (completion.kind === "not_persisted") {
			expect(completion.effect.kind).toBe("hold_parent_completion")
		}
		expect(binding.projection().outstandingCount).toBeGreaterThan(0)
	})

	/** A store that can fail exactly one write, to create an ambiguous commit. */
	class FlakyStore implements TWLSnapshotStore {
		readonly inner: SidecarTWLSnapshotStore
		failNext = false
		constructor(dir: string) {
			this.inner = new SidecarTWLSnapshotStore(dir)
		}
		read(sessionId: string) {
			return this.inner.read(sessionId)
		}
		write(snapshot: TWLSnapshotJson): TWLSnapshotAck {
			if (this.failNext) {
				this.failNext = false
				throw new Error("disk full")
			}
			return this.inner.write(snapshot)
		}
		hasInitializationMarker(sessionId: string) {
			return this.inner.hasInitializationMarker(sessionId)
		}
		claim(sessionId: string) {
			this.inner.claim(sessionId)
		}
		release(sessionId: string) {
			this.inner.release(sessionId)
		}
	}

	describe("ACT-CLINEMM-R2-TASK-WORK-LEDGER-PRODUCTION-CLOSURE-01 / focused controls", () => {
		it("C1/C15 attachment requires authoritative identity; TWL-disabled sessions are unchanged", async () => {
			// No authoritative id yet: nothing may be attached.
			const none = await attachTaskWorkLedgerForStartedSession({
				sessionId: "   ",
				objective: "x",
				mode: "act",
				sessionsDir,
				workspaceRoots: [workspace],
			})
			expect(none).toBeNull()

			// TWL off and no durable state: the legacy path is untouched.
			process.env.CLINEMM_TASK_WORK_LEDGER = "0"
			const legacy = await attach("SESSION-TWL-DISABLED", null)
			expect(legacy).toBeNull()
			expect(existsSync(twlSnapshotPath(sessionsDir, "SESSION-TWL-DISABLED"))).toBe(false)
		})

		it("C2 an initialized TWL task cannot execute after durable-state loss", async () => {
			const binding = await attach("SESSION-TWL-LOST", null, "objective")
			expect(binding).not.toBeNull()
			binding?.dispose()
			disposeTaskWorkLedgerBinding("SESSION-TWL-LOST")

			// The snapshot is lost but the durable initialization marker survives.
			unlinkSync(twlSnapshotPath(sessionsDir, "SESSION-TWL-LOST"))
			expect(existsSync(twlInitializationMarkerPath(sessionsDir, "SESSION-TWL-LOST"))).toBe(true)

			await expect(attach("SESSION-TWL-LOST", null, "objective")).rejects.toThrow(/work ledger is unavailable/)
		})

		it("C3 concurrent activation cannot create competing writers", async () => {
			const [a, b, c] = await Promise.all([
				attach("SESSION-TWL-RESTORE", null, "objective"),
				attach("SESSION-TWL-RESTORE", null, "objective"),
				attach("SESSION-TWL-RESTORE", null, "objective"),
			])
			expect(a).not.toBeNull()
			expect(b).toBe(a)
			expect(c).toBe(a)
			expect(getTaskWorkLedgerBinding("SESSION-TWL-RESTORE")).toBe(a)
		})

		it("C4 a conflicting durable snapshot at the same revision cannot reconcile", async () => {
			const store = new FlakyStore(sessionsDir)
			const ledger = await TaskWorkLedgerCoordinator.open({
				sessionId: "SESSION-TWL-CONFLICT",
				taskId: "SESSION-TWL-CONFLICT",
				objective: "objective",
				completionCondition: null,
				store,
			})
			try {
				store.failNext = true
				const failed = await ledger.selectItem("root")
				expect(failed.kind).toBe("commit_failed")
				expect(ledger.needsReconciliation()).toBe(true)

				// A DIFFERENT state is now durable under the SAME revision. Revision
				// equality must not be mistaken for "nothing landed".
				const committed = ledger.model()
				const conflicting = JSON.parse(JSON.stringify(committed)) as TWLSnapshotJson
				conflicting.items[0].title = "tampered"
				store.inner.write(conflicting)

				const reconciled = await ledger.reconcile()
				expect(reconciled.kind).toBe("commit_failed")
				expect(ledger.needsReconciliation()).toBe(true)
				expect(ledger.model().items[0].title).not.toBe("tampered")
			} finally {
				ledger.dispose()
			}
		})

		it("C5-C7 verification cannot be redirected, downgraded, or escape the workspace", async () => {
			const binding = await attach("SESSION-TWL-VERIFY", null, "objective")
			expect(binding).not.toBeNull()
			if (!binding) return
			// The root declares no authorized condition: there is no fallback.
			expect(binding.verificationContractFor("root").kind).toBe("semantic_claim")
			const outcome = await binding.verifyItem("root")
			expect(outcome.kind).toBe("committed")
			const root = binding.coordinator.model().items.find((item) => item.itemId === "root")
			expect(root?.state).toBe("awaiting_verification")
			expect(root?.receipts.at(-1)?.verdict).toBe("unavailable")

			// V3: an unauthorized path is refused by the workspace-scoped verifier,
			// and a prefix sibling is NOT inside the root.
			const deps = defaultVerificationDeps([workspace])
			expect(verifyItemContract("i1", { kind: "artifact_exists", path: "/etc/passwd" }, deps).verdict).toBe("unverified")
			expect(pathWithinRoots("/etc/passwd", [workspace])).toBe(false)
			expect(pathWithinRoots(`${workspace}-secret/file.txt`, [workspace])).toBe(false)
			expect(pathWithinRoots(join(workspace, "inside.txt"), [workspace])).toBe(true)
		})

		it("C8-C10 stale proposals are refused; duplicate and mis-targeted rounds never double-charge", async () => {
			const binding = await attach("SESSION-TWL-ROUNDS", null, "objective")
			expect(binding).not.toBeNull()
			if (!binding) return
			const tool = createTaskWorkLedgerTool(binding)
			const run = async (input: Record<string, unknown>) =>
				// biome-ignore lint/suspicious/noExplicitAny: structural tool call
				((await (tool as any).execute(input)) as Array<Record<string, unknown>>)[0]

			const stale = await run({ operation: "select", itemId: "root", expectedRevision: 999 })
			expect(stale.disposition).toBe("stale_proposal")

			// No active item: a round is not charged to a fabricated item.
			const uncharged = await recordTaskWorkLedgerRound("SESSION-TWL-ROUNDS", { roundId: "r0", itemId: "root" })
			expect(uncharged?.charged).toBe(false)

			const selected = await run({
				operation: "select",
				itemId: "root",
				expectedRevision: binding.coordinator.engineeringRevisionValue(),
			})
			expect(selected.disposition).toBe("committed")

			expect((await recordTaskWorkLedgerRound("SESSION-TWL-ROUNDS", { roundId: "r1", itemId: "root" }))?.charged).toBe(true)
			const duplicate = await recordTaskWorkLedgerRound("SESSION-TWL-ROUNDS", { roundId: "r1", itemId: "root" })
			expect(duplicate?.reason).toBe("no_effect")
			const charges = binding.coordinator.model().items.find((item) => item.itemId === "root")?.chargedRoundIds ?? []
			expect(charges.filter((id) => id === "r1")).toHaveLength(1)

			// A delayed observation for a different item is refused, not re-targeted.
			const delayed = await recordTaskWorkLedgerRound("SESSION-TWL-ROUNDS", { roundId: "r2", itemId: "ghost" })
			expect(delayed?.charged).toBe(false)
			expect(delayed?.reason).toContain("quantum_owner_mismatch")
		})

		it("C13 an ordinary semantic engineering task completes truthfully without a deterministic proof", async () => {
			// A genuine engineering task whose acceptance is semantic: "the failing
			// suite passes". No host predicate can decide this deterministically.
			const binding = await attach(
				"SESSION-TWL-SEMANTIC",
				"the failing regression suite passes and no new failures are introduced",
				"make the failing regression suite pass",
			)
			expect(binding).not.toBeNull()
			if (!binding) return

			// Machine-checkable verification is NOT available — and it says so.
			expect(binding.verificationContractFor("root").kind).toBe("semantic_claim")
			const attempted = await binding.verifyItem("root")
			expect(attempted.kind).toBe("committed")
			const afterAttempt = binding.coordinator.model().items.find((item) => item.itemId === "root")
			expect(afterAttempt?.receipts.at(-1)?.verdict).toBe("unavailable")
			expect(afterAttempt?.state).toBe("awaiting_verification")

			// Semantic acceptance is a DIFFERENT authority: an explicit, recorded
			// disposition that never claims deterministic verification.
			const withdrawn = await binding.coordinator.withdraw("root", "accepted by the user after review")
			expect(withdrawn.kind).toBe("committed")
			const root = binding.coordinator.model().items.find((item) => item.itemId === "root")
			expect(root?.state).toBe("withdrawn")
			expect(root?.withdrawalReason).toBe("accepted by the user after review")
			expect(root?.receipts.every((receipt) => receipt.verdict !== "verified")).toBe(true)
		})

		it("C12 disposal and restore conserve unfinished work", async () => {
			const first = await attach("SESSION-TWL-PERSIST", null, "objective")
			expect(first).not.toBeNull()
			if (!first) return
			await first.coordinator.selectItem("root")
			await first.coordinator.checkpoint("root", "cp1", "halfway", [], "finish it")
			const before = first.coordinator.model()
			first.dispose()
			disposeTaskWorkLedgerBinding("SESSION-TWL-PERSIST")

			const restored = await attach("SESSION-TWL-PERSIST", null, "objective")
			expect(restored?.restored).toBe(true)
			const after = restored?.coordinator.model()
			// Unfinished work is conserved exactly.
			expect(after?.revision).toBe(before.revision)
			expect(after?.items).toEqual(before.items)
			expect(after?.items.find((item) => item.itemId === "root")?.state).not.toBe("verified")
			expect(after?.items.find((item) => item.itemId === "root")?.checkpoint?.summary).toBe("halfway")
			// Restoration is a SUSPENSION: execution does not resume implicitly.
			expect(after?.suspended).toBe(true)
			expect((await restored!.coordinator.resume()).kind).toBe("committed")
			expect(restored!.coordinator.model().suspended).toBe(false)
		})
	})
})
