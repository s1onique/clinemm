/**
 * ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 — W1.A / W1.C / W3 / W7.
 *
 * FOCUSED CONSERVATION CONTROLS for the production lifecycle corrections.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  <-- the production attachment seam
 *     -> SidecarTWLSnapshotStore             <-- the real durable sidecar
 *        -> TaskWorkLedgerCoordinator        <-- the real commit engine
 *           -> compiled Elm kernel           <-- the sole transition authority
 *   createTaskWorkLedgerTool()               <-- the real model-callable tool
 *   feedTaskWorkLedgerRuntimeRound()         <-- the real production round feed
 *   taskWorkLedgerCompletionGate()           <-- the real completion gate
 *
 * Nothing is re-implemented here: the controls drive the SAME functions the
 * extension calls, against a real filesystem sidecar in a temporary directory.
 *
 * EVIDENCE CLASS: structural (production seam), not live inference.
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	consumeTaskWorkLedgerSchedulingNotice,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerBinding,
	recordTaskWorkLedgerRound,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, twlInitializationMarkerPath, twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const OBJECTIVE = "Ship the deterministic amount parser with its contract documentation"
const QUANTUM_ROUNDS = 8
const IMPL = "impl"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attachedSessions = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-lifecycle-closure-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	// W1.C: temporary fixture cleanup — every durable sidecar lives inside the
	// per-test temp root, which is removed here.
	for (const sessionId of attachedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attachedSessions.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
	} else {
		process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	}
})

function track(sessionId: string): string {
	attachedSessions.add(sessionId)
	return sessionId
}

async function attach(sessionId: string, completionCondition: string | null = null) {
	track(sessionId)
	return attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
	})
}

function requireBinding(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`expected an attached TWL binding for ${sessionId}`)
	return binding
}

/** Invoke the REAL model-callable tool and return its single result record. */
async function callTool(sessionId: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
	const tool = createTaskWorkLedgerTool(requireBinding(sessionId))
	// biome-ignore lint/suspicious/noExplicitAny: the tool's execute is structurally typed
	const output = await (tool as any).execute(payload)
	const first = Array.isArray(output) ? output[0] : output
	return first as Record<string, unknown>
}

/** Decompose into one obligation and make it the active execution item. */
async function prepareSelected(sessionId: string): Promise<void> {
	const binding = requireBinding(sessionId)
	await callTool(sessionId, {
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
		items: [
			{
				itemId: IMPL,
				title: "deliver the parser implementation with the documented range contract",
				parentItemId: "root",
				verificationCondition: `exists:${join(workspace, "amount-parser.ts")}`,
			},
		],
	})
	await callTool(sessionId, {
		operation: "select",
		itemId: IMPL,
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
	})
}

function chargedIds(sessionId: string, itemId = IMPL): readonly string[] {
	const item = requireBinding(sessionId)
		.coordinator.model()
		.items.find((candidate) => candidate.itemId === itemId)
	return item?.chargedRoundIds ?? []
}

/** Charge real runtime rounds, asserting each one genuinely advanced quanta. */
async function charge(sessionId: string, iterations: readonly number[]): Promise<void> {
	for (const iteration of iterations) {
		const disposition = await feedTaskWorkLedgerRuntimeRound(sessionId, iteration)
		expect(disposition).not.toBeNull()
		expect(disposition?.quantumAdvanced).toBe(true)
	}
}

/** Drive the active item's quantum to its boundary through real charges. */
async function driveToBoundary(sessionId: string): Promise<string | null> {
	if (!getTaskWorkLedgerBinding(sessionId)) await attach(sessionId)
	await prepareSelected(sessionId)
	await charge(
		sessionId,
		Array.from({ length: QUANTUM_ROUNDS - 1 }, (_, index) => index + 1),
	)
	const boundary = await feedTaskWorkLedgerRuntimeRound(sessionId, QUANTUM_ROUNDS)
	expect(boundary?.effect?.kind).toBe("yield_to_parent")
	return consumeTaskWorkLedgerSchedulingNotice(sessionId)
}

// ---------------------------------------------------------------------------
// W1.A — attachment lifetime
// ---------------------------------------------------------------------------

describe("W1.A attachment lifetime", () => {
	it("a required ledger disposed during execution keeps holding completion", async () => {
		const sessionId = track("SESSION-LIFECYCLE-DISPOSED")
		await attach(sessionId)
		await prepareSelected(sessionId)

		// Sanity: while attached there is no "absent ledger" hold.
		const attachedHold = await taskWorkLedgerCompletionGate(sessionId)
		expect(attachedHold ?? "").not.toMatch(/no ledger is attached/)

		// The EXECUTION binding goes away, but the task still requires a ledger.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()

		const disposedHold = await taskWorkLedgerCompletionGate(sessionId)
		expect(disposedHold).toBeDefined()
		expect(disposedHold).toMatch(/requires a work ledger/)
		expect(disposedHold).toMatch(/binding_disposed/)
		expect(disposedHold).toMatch(/An absent ledger is not a disabled ledger/)
	})

	it("a never-initialized, explicitly disabled session keeps incumbent completion semantics", async () => {
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		const sessionId = "SESSION-LIFECYCLE-NEVER-INITIALIZED"
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId,
			objective: OBJECTIVE,
			mode: "act",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
		expect(existsSync(twlSnapshotPath(sessionsDir, sessionId))).toBe(false)
	})

	it("an initialized task resumed with the opt-in removed restores instead of re-initializing", async () => {
		const sessionId = track("SESSION-LIFECYCLE-OPTIN-REMOVED")
		await attach(sessionId)
		await prepareSelected(sessionId)
		await charge(sessionId, [1, 2])
		const before = requireBinding(sessionId).coordinator.model()
		disposeTaskWorkLedgerBinding(sessionId)

		// Operator turns the feature flag OFF after the ledger exists.
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		const restored = await attach(sessionId)

		expect(restored).not.toBeNull()
		expect(restored?.restored).toBe(true)
		const after = requireBinding(sessionId).coordinator.model()
		expect(after.sessionId).toBe(before.sessionId)
		expect(after.revision).toBeGreaterThanOrEqual(before.revision)
		expect(after.items.find((item) => item.itemId === IMPL)?.chargedRoundIds).toEqual(
			before.items.find((item) => item.itemId === IMPL)?.chargedRoundIds,
		)
	})

	it("a durable initialization marker without a snapshot fails closed", async () => {
		const sessionId = track("SESSION-LIFECYCLE-LOST")
		await attach(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		// The marker survives; the snapshot is gone. This must not start a new
		// ledger over lost engineering work.
		expect(existsSync(twlInitializationMarkerPath(sessionsDir, sessionId))).toBe(true)
		rmSync(twlSnapshotPath(sessionsDir, sessionId), { force: true })

		await expect(attach(sessionId)).rejects.toThrow(/refusing to execute session|initialization marker/)
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})

	it("a corrupt durable snapshot fails closed", async () => {
		const sessionId = track("SESSION-LIFECYCLE-CORRUPT")
		await attach(sessionId)
		disposeTaskWorkLedgerBinding(sessionId)
		const snapshotPath = twlSnapshotPath(sessionsDir, sessionId)
		writeFileSync(snapshotPath, "{ not json", "utf8")
		expect(readFileSync(snapshotPath, "utf8")).toBe("{ not json")

		await expect(attach(sessionId)).rejects.toThrow(/refusing to execute session/)
		expect(getTaskWorkLedgerBinding(sessionId)).toBeUndefined()
	})

	it("a terminally completed ledger is not turned into a held one by disposal", async () => {
		const sessionId = track("SESSION-LIFECYCLE-COMPLETED-DISPOSED")
		const donePath = join(workspace, "done.txt")
		writeFileSync(donePath, "done\n", "utf8")
		await attach(sessionId, `exists:${donePath}`)
		// Resolve the root's authorized condition through the REAL host predicate.
		const verified = await callTool(sessionId, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: requireBinding(sessionId).coordinator.engineeringRevisionValue(),
		})
		expect(verified.ok).toBe(true)
		expect(verified.disposition).toBe("committed")
		// The completion gate performs the kernel's own terminal evaluation.
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
		expect(requireBinding(sessionId).coordinator.model().status.kind).toBe("terminal")
		expect(requireBinding(sessionId).coordinator.model().status.kind).toBe("terminal")
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()

		disposeTaskWorkLedgerBinding(sessionId)
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
	})
})

// ---------------------------------------------------------------------------
// W3 — exact round identity across activations
// ---------------------------------------------------------------------------

describe("W3 durable round identity", () => {
	async function firstActivation(sessionId: string) {
		await attach(sessionId)
		await prepareSelected(sessionId)
		await charge(sessionId, [1, 2, 3])
		const ids = [...chargedIds(sessionId)]
		expect(ids).toHaveLength(3)
		disposeTaskWorkLedgerBinding(sessionId)
		return ids
	}

	/** Restore the same durable session as a NEW execution activation. */
	async function restore(sessionId: string) {
		const binding = await attach(sessionId)
		expect(binding?.restored).toBe(true)
		await requireBinding(sessionId).coordinator.resume()
		await callTool(sessionId, {
			operation: "select",
			itemId: IMPL,
			expectedRevision: requireBinding(sessionId).coordinator.engineeringRevisionValue(),
		})
	}

	it("charges genuinely new rounds after a restore instead of treating them as replays", async () => {
		const sessionId = track("SESSION-LIFECYCLE-ROUND-IDENTITY")
		const firstIds = await firstActivation(sessionId)
		await restore(sessionId)

		// The runtime restarts its iteration counter at 1 on every activation.
		await charge(sessionId, [1, 2])

		const ids = chargedIds(sessionId)
		expect(ids).toHaveLength(5)
		expect(new Set(ids).size).toBe(5)
		// The predecessors stay conserved, and the NEW rounds carry identities
		// that no predecessor activation produced.
		const newIds = ids.slice(3)
		for (const predecessor of firstIds) expect(newIds).not.toContain(predecessor)
		// The NEW rounds really are the runtime's own iteration numbers.
		expect(newIds.every((id) => /:turn:[12]$/.test(id))).toBe(true)
	})

	it("does not double-charge a replayed round inside one activation", async () => {
		const sessionId = track("SESSION-LIFECYCLE-ROUND-REPLAY")
		await attach(sessionId)
		await prepareSelected(sessionId)
		await charge(sessionId, [1])

		const replay = await feedTaskWorkLedgerRuntimeRound(sessionId, 1)
		expect(replay?.charged).toBe(true)
		expect(replay?.quantumAdvanced).toBe(false)
		expect(chargedIds(sessionId)).toHaveLength(1)
	})

	it("does not double-charge the exact predecessor round identity after a restore", async () => {
		const sessionId = track("SESSION-LIFECYCLE-PREDECESSOR-REPLAY")
		const firstIds = await firstActivation(sessionId)
		await restore(sessionId)

		const replay = await recordTaskWorkLedgerRound(sessionId, { roundId: firstIds[1], itemId: IMPL })
		expect(replay?.charged).toBe(true)
		expect(replay?.quantumAdvanced).toBe(false)
		expect(chargedIds(sessionId)).toHaveLength(3)
	})
})

// ---------------------------------------------------------------------------
// W1.C — scheduling notice labels
// ---------------------------------------------------------------------------

describe("W1.C scheduling notice labels", () => {
	it("names the round that reached the quantum boundary", async () => {
		const sessionId = track("SESSION-LIFECYCLE-NOTICE-COUNT")
		const notice = await driveToBoundary(sessionId)
		expect(notice).not.toBeNull()
		expect(notice).toMatch(new RegExp(`quantum_expired, ${QUANTUM_ROUNDS}/${QUANTUM_ROUNDS} chargeable rounds`))
		expect(notice).not.toMatch(/, 0\/\d+ chargeable rounds/)
	})

	it("advertises the engineering revision the model-callable tool accepts", async () => {
		const sessionId = track("SESSION-LIFECYCLE-NOTICE-REVISION")
		const notice = await driveToBoundary(sessionId)
		expect(notice).not.toBeNull()
		const advertised = /at revision (\d+)/.exec(notice ?? "")
		expect(advertised).not.toBeNull()
		const expectedRevision = Number(advertised?.[1])
		expect(expectedRevision).toBe(requireBinding(sessionId).coordinator.engineeringRevisionValue())

		// The label must be CONSUMABLE: a proposal formed exactly from it is not
		// refused as stale.
		const proposal = await callTool(sessionId, { operation: "select", itemId: IMPL, expectedRevision })
		expect(proposal.disposition).toBe("committed")
		expect(proposal.ok).toBe(true)
	})

	it("is not fabricated after execution is interrupted and restored", async () => {
		const sessionId = track("SESSION-LIFECYCLE-NOTICE-LOST")
		const notice = await driveToBoundary(sessionId)
		expect(notice).not.toBeNull()

		// Interruption: the committed effect was never consumed by a model turn.
		disposeTaskWorkLedgerBinding(sessionId)
		const restored = await attach(sessionId)
		expect(restored?.restored).toBe(true)

		// A restored activation does not re-deliver an effect it has no evidence
		// for, and the durable ledger still holds the outstanding item.
		expect(await consumeTaskWorkLedgerSchedulingNotice(sessionId)).toBeNull()
		const item = requireBinding(sessionId)
			.coordinator.model()
			.items.find((candidate) => candidate.itemId === IMPL)
		expect(item?.state).not.toBe("verified")
		expect(item?.chargedRoundIds).toHaveLength(QUANTUM_ROUNDS)
	})
})

// ---------------------------------------------------------------------------
// W1.A — stale runtime cannot mutate a successor binding
// ---------------------------------------------------------------------------

describe("W1.A stale runtime authority", () => {
	it("a stale binding cannot mutate the successor binding's durable state", async () => {
		const sessionId = track("SESSION-LIFECYCLE-STALE")
		await attach(sessionId)
		await prepareSelected(sessionId)
		const staleBinding = requireBinding(sessionId)
		const staleTool = createTaskWorkLedgerTool(staleBinding)

		disposeTaskWorkLedgerBinding(sessionId)
		const successor = await attach(sessionId)
		expect(successor).not.toBeNull()
		const successorBinding = requireBinding(sessionId)
		expect(successorBinding).not.toBe(staleBinding)
		const revisionBefore = successorBinding.coordinator.committedRevision()
		const durableBefore = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)?.revision

		// biome-ignore lint/suspicious/noExplicitAny: the tool's execute is structurally typed
		const output = await (staleTool as any).execute({ operation: "select", itemId: "root", expectedRevision: 1 })
		const result = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
		expect(result.ok).toBe(false)
		expect(result.disposition).toBe("stale_binding")

		expect(successorBinding.coordinator.committedRevision()).toBe(revisionBefore)
		expect(new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)?.revision).toBe(durableBefore)
	})
})
