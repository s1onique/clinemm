/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — W4 adversarial qualification.
 *
 * The matrix exercised here:
 *   ordinary charged rounds · exact quantum boundary · duplicate round
 *   identities · rejected transitions · failed persistence and retry ·
 *   explicit handoff before expiry · same-item renewal · different-item
 *   selection · early settlement · host continuation · restoration and
 *   legacy compatibility.
 *
 * Every witness drives the PRODUCTION seams: the compiled Elm kernel through
 * the coordinator, the real round feed, the real model tool, the real durable
 * sidecar and the real projections. The ONLY substituted boundary is the
 * MODEL, whose decisions are issued through the real `task_work_ledger` tool.
 * No fixture imposes a scheduling boundary.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	getTaskWorkLedgerRuntimeObservations,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore, type TWLSnapshotAck, type TWLSnapshotStore } from "../task-work-ledger/snapshot-store"
import { projectTerminalTelemetry } from "../task-work-ledger/terminal-telemetry-projection"

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Qualify the allocation-boundary accounting adversarially"

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-allocation-adversarial-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: NonNullable<Awaited<ReturnType<typeof attachTaskWorkLedgerForStartedSession>>>
	readonly tool: ReturnType<typeof createTaskWorkLedgerTool>
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, completionCondition: string | null = null): Promise<Attached> {
	sessions.push(sessionId)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		tool,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

async function modelToken(attached: Attached): Promise<number> {
	const result = await attached.call({ operation: "inspect" })
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

function itemOf(attached: Attached, itemId: string) {
	const item = attached.binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
	if (!item) throw new Error(`no item ${itemId}`)
	return item
}

/** Charge ONE real runtime round through the production round-feed seam. */
async function chargeRound(sessionId: string, iteration: number) {
	return await feedTaskWorkLedgerRuntimeRound(sessionId, iteration)
}

/**
 * A store whose write fails from the Nth call on, so a persistence failure
 * can be exercised at a chosen point in the transition sequence.
 */
function failingStoreFrom(writeNumber: number): TWLSnapshotStore {
	let writes = 0
	return {
		read: () => null,
		write: (snapshot: TWLSnapshotJson): TWLSnapshotAck => {
			writes += 1
			if (writes >= writeNumber) throw new Error("disk full")
			return {
				sessionId: snapshot.sessionId,
				taskId: snapshot.taskId,
				revision: snapshot.revision,
				transitionId: snapshot.lastTransitionId,
			}
		},
	}
}

// ---------------------------------------------------------------------------
// A1 — ordinary charged rounds and the exact quantum boundary
// ---------------------------------------------------------------------------

describe("A1 — ordinary rounds, and the exact boundary", () => {
	it("counts no expiry below the boundary and exactly one AT it", async () => {
		const sessionId = "SESSION-A1-BOUNDARY"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		// SEVEN ordinary rounds: no boundary, no counter movement.
		for (let round = 1; round <= QUANTUM_ROUNDS - 1; round += 1) {
			const disposition = await chargeRound(sessionId, round)
			expect(disposition?.charged).toBe(true)
			expect(disposition?.quantumAdvanced).toBe(true)
		}
		let telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
		expect(itemOf(attached, "root").expiryCount).toBe(0)
		// The accounting itself is unchanged: seven charged rounds, no yield.
		expect(telemetry.chargedRounds.total).toBe(QUANTUM_ROUNDS - 1)
		expect(telemetry.yields).toBe(0)

		// THE EIGHTH round is the boundary: exactly ONE expiry.
		const boundary = await chargeRound(sessionId, QUANTUM_ROUNDS)
		expect(boundary?.charged).toBe(true)
		expect(boundary?.effect?.kind).toBe("yield_to_parent")
		telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.allocation.expiries).toBe(1)
		expect(telemetry.allocation.renewals).toBe(0)
		expect(itemOf(attached, "root").expiryCount).toBe(1)
		// EXACT INCREMENT: the charged-round accounting is untouched by the
		// counter, and the yield counter is still untouched.
		expect(telemetry.chargedRounds.total).toBe(QUANTUM_ROUNDS)
		expect(telemetry.yields).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// A2 — duplicate round identities
// ---------------------------------------------------------------------------

describe("A2 — a duplicate round identity is never charged twice", () => {
	it("reports the replay without advancing the quantum or the counters", async () => {
		const sessionId = "SESSION-A2-DUPLICATE"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		const first = await chargeRound(sessionId, 1)
		expect(first?.charged).toBe(true)
		expect(first?.quantumAdvanced).toBe(true)
		// The SAME identity is replayed: the kernel recognises it.
		const replay = await chargeRound(sessionId, 1)
		expect(replay?.charged).toBe(true)
		expect(replay?.quantumAdvanced).toBe(false)

		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		// The replay advanced NOTHING: not the round accounting, not the
		// counters, and not the expiry count.
		expect(telemetry.chargedRounds.total).toBe(1)
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
		expect(itemOf(attached, "root").chargedRoundIds.length).toBe(1)
	})
})

// ---------------------------------------------------------------------------
// A3 — rejected transitions
// ---------------------------------------------------------------------------

describe("A3 — a rejected transition carries no counter movement", () => {
	it("leaves the accounting untouched when the kernel refuses", async () => {
		const sessionId = "SESSION-A3-REJECTED"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		await chargeRound(sessionId, 1)

		// The model proposes an item that does not exist.
		const rejected = await attached.call({
			operation: "select",
			itemId: "no-such-item",
			expectedRevision: await modelToken(attached),
		})
		expect(rejected.ok).not.toBe(true)

		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.chargedRounds.total).toBe(1)
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
		// The refused transition advanced no revision either.
		expect(attached.binding.coordinator.model().activeItemId).toBe("root")
	})
})

// ---------------------------------------------------------------------------
// A4 — failed persistence and retry
// ---------------------------------------------------------------------------

/**
 * A store that fails the FIRST write of an EXPIRY CANDIDATE and lets every
 * later write through.
 *
 * The failure is targeted BY CONTENT, not by write ordinal. The expiry
 * candidate is exactly the candidate that raises the committed expiration
 * count, and an ordinal-based failure would silently start failing the WRONG
 * write the moment the transition sequence changed — which is precisely the
 * defect this witness exists to close.
 *
 * The store is otherwise the REAL sidecar store, so the durable state stays on
 * disk and can be compared against the committed state.
 */
function failingOnExpiryStore(inner: TWLSnapshotStore): {
	store: TWLSnapshotStore
	attempts: Array<{ expiries: number; failed: boolean }>
} {
	let armed = true
	let committedExpiries = 0
	const attempts: Array<{ expiries: number; failed: boolean }> = []
	return {
		attempts,
		store: {
			read: (sessionId: string) => inner.read(sessionId),
			hasInitializationMarker: (sessionId: string) => inner.hasInitializationMarker?.(sessionId) ?? false,
			claim: (sessionId: string) => inner.claim?.(sessionId),
			release: (sessionId: string) => inner.release?.(sessionId),
			write: (snapshot: TWLSnapshotJson): TWLSnapshotAck => {
				const expiries = snapshot.items.reduce((total, item) => total + (item.expiryCount ?? 0), 0)
				if (armed && expiries > committedExpiries) {
					// The expiry candidate is DISCARDED: the durable sidecar keeps
					// the previous committed state, and the coordinator marks the
					// durable state ambiguous until it reconciles.
					armed = false
					attempts.push({ expiries, failed: true })
					throw new Error("disk full")
				}
				committedExpiries = expiries
				attempts.push({ expiries, failed: false })
				return inner.write(snapshot)
			},
		},
	}
}

describe("A4 — a failed persistence never publishes the expiry", () => {
	it("discards the candidate, so the expiry is counted only after a successful commit", async () => {
		const sessionId = "SESSION-A4-PERSISTENCE"
		sessions.push(sessionId)
		// The store fails from the SECOND write on: initialization succeeds, the
		// first real transition cannot be persisted.
		const store = failingStoreFrom(2)
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			store,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		const outcome = await binding?.coordinator.selectItem("root")
		expect(outcome?.kind).toBe("commit_failed")
		// The candidate was DISCARDED: no expiry, no renewal, no ownership.
		const model = binding?.coordinator.model()
		expect(model?.activeItemId).toBeNull()
		expect(model?.items.find((item) => item.itemId === "root")?.expiryCount ?? 0).toBe(0)
		expect(model?.items.find((item) => item.itemId === "root")?.renewalCount ?? 0).toBe(0)
		// The committed revision did not advance either.
		expect(binding?.coordinator.committedRevision()).toBe(1)
	})

	it("fails the EIGHTH-ROUND expiry candidate, conserves the committed and durable state, and retries the SAME round identity", async () => {
		const sessionId = "SESSION-A4-EXPIRY-PERSISTENCE"
		sessions.push(sessionId)
		const inner = new SidecarTWLSnapshotStore(sessionsDir)
		const failing = failingOnExpiryStore(inner)
		const binding = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			store: failing.store,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		const coordinator = binding?.coordinator
		await coordinator?.selectItem("root")

		// SEVEN rounds commit normally; the EIGHTH is the quantum boundary.
		for (let round = 1; round < QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		const beforeExpiry = coordinator?.model()
		expect(beforeExpiry?.items.find((item) => item.itemId === "root")?.expiryCount ?? 0).toBe(0)
		expect(beforeExpiry?.items.find((item) => item.itemId === "root")?.chargedRoundIds.length).toBe(QUANTUM_ROUNDS - 1)

		// The EIGHTH round produces the expiry candidate, and its PERSISTENCE
		// fails. This is the candidate that would have published the expiry.
		const failed = await chargeRound(sessionId, QUANTUM_ROUNDS)
		expect(failed?.charged).toBe(false)

		// The failure targeted the EXPIRY CANDIDATE itself: exactly ONE write
		// attempt failed, and the failed candidate carried the raised
		// expiration count — not some earlier transition's candidate.
		const failedAttempts = failing.attempts.filter((attempt) => attempt.failed)
		expect(failedAttempts.length).toBe(1)
		expect(failedAttempts[0]?.expiries).toBe(1)

		// CONSERVATION — the committed state did not move ...
		const committed = coordinator?.model()
		expect(committed?.revision).toBe(beforeExpiry?.revision)
		expect(committed?.items.find((item) => item.itemId === "root")?.expiryCount ?? 0).toBe(0)
		expect(committed?.items.find((item) => item.itemId === "root")?.renewalPending).toBe(false)
		// ... and the DURABLE state on disk is exactly that same committed
		// state. The expiry was NOT published to either.
		const durable = inner.read(sessionId)
		expect(durable?.revision).toBe(committed?.revision)
		expect(durable?.items.find((item) => item.itemId === "root")?.expiryCount ?? 0).toBe(0)
		expect(durable?.items.find((item) => item.itemId === "root")?.renewalPending).toBe(false)

		// The failed write left the durable state AMBIGUOUS. reconcile() re-reads
		// the store and confirms that the durable state IS the committed state.
		const reconciled = await coordinator?.reconcile()
		expect(reconciled?.kind).toBe("not_persisted")
		expect(coordinator?.committedRevision()).toBe(committed?.revision)

		// RETRY the SAME round identity: it now persists, and the expiry commits.
		const retried = await chargeRound(sessionId, QUANTUM_ROUNDS)
		expect(retried?.charged).toBe(true)
		const afterRetry = coordinator?.model()
		expect(afterRetry?.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)
		expect(afterRetry?.items.find((item) => item.itemId === "root")?.renewalPending).toBe(true)
		// The durable state caught up with the committed state.
		const durableAfterRetry = inner.read(sessionId)
		expect(durableAfterRetry?.revision).toBe(afterRetry?.revision)
		expect(durableAfterRetry?.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)

		// The boundary identity was CHARGED and COMMITTED, so it was never
		// ownerless. The runtime observation must say so even though the
		// ledger is ownerless again when the round is replayed.
		const observationsBeforeReplay = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(observationsBeforeReplay?.ownerlessRounds ?? 0).toBe(0)

		// REPLAY the same round identity again: it must not publish a SECOND
		// expiry, and it must not charge a second round.
		await chargeRound(sessionId, QUANTUM_ROUNDS)
		const rootItem = coordinator?.model()?.items.find((item) => item.itemId === "root")

		// EXACTLY ONE committed expiry, and EIGHT unique charged rounds.
		expect(rootItem?.expiryCount).toBe(1)
		expect(rootItem?.chargedRoundIds.length).toBe(QUANTUM_ROUNDS)
		expect(new Set(rootItem?.chargedRoundIds).size).toBe(QUANTUM_ROUNDS)

		// ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (A4 residual P1).
		// The replay of an ALREADY-CHARGED identity must not be classified as
		// an ownerless round: the round was charged to an item and committed,
		// so re-delivering it while the ledger is ownerless does not make it
		// an uncharged execution.
		const observations = getTaskWorkLedgerRuntimeObservations(sessionId)
		expect(observations?.ownerlessRounds ?? 0).toBe(0)
		expect(observations?.ownerlessRoundObservations ?? 0).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// A5 — explicit handoff before expiry
// ---------------------------------------------------------------------------

describe("A5 — an explicit handoff before expiry is NOT a renewal", () => {
	it("counts the yield, not an expiry or a renewal", async () => {
		const sessionId = "SESSION-A5-HANDOFF"
		const attached = await attach(sessionId)
		const breakdown = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [
				{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
				{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
			],
		})
		expect(breakdown.disposition).toBe("committed")
		await attached.call({ operation: "select", itemId: "a", expectedRevision: await modelToken(attached) })
		await chargeRound(sessionId, 1)
		await chargeRound(sessionId, 2)

		// The model hands the obligation over to "b" BEFORE any expiry.
		const handoff = await attached.call({
			operation: "select",
			itemId: "b",
			expectedRevision: await modelToken(attached),
		})
		expect(handoff.disposition).toBe("committed")
		const steps = handoff.steps as Array<{ operation: string }>
		expect(steps.map((step) => step.operation)).toEqual(["yield_quantum", "select"])

		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		// The EXPLICIT yield is recorded exactly as before...
		expect(telemetry.yields).toBe(1)
		expect(itemOf(attached, "a").yieldCount).toBe(1)
		// ...and NO expiry and NO renewal was fabricated by the handoff.
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
		expect(itemOf(attached, "a").expiryCount).toBe(0)
		expect(itemOf(attached, "b").renewalCount).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// A6 — same-item renewal vs different-item selection
// ---------------------------------------------------------------------------

describe("A6 — a same-item renewal is distinguished from a different-item selection", () => {
	it("counts the renewal only for the item whose allocation expired", async () => {
		const sessionId = "SESSION-A6-DISCRIMINATOR"
		const attached = await attach(sessionId)
		const breakdown = await attached.call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await modelToken(attached),
			items: [
				{ itemId: "a", title: "first obligation", verificationCondition: "Set A recorded" },
				{ itemId: "b", title: "second obligation", verificationCondition: "Set B recorded" },
			],
		})
		expect(breakdown.disposition).toBe("committed")
		await attached.call({ operation: "select", itemId: "a", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)

		// "a" expired; the model now takes the OTHER obligation.
		const other = await attached.call({
			operation: "select",
			itemId: "b",
			expectedRevision: await modelToken(attached),
		})
		expect(other.disposition).toBe("committed")
		let telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.allocation.expiries).toBe(1)
		// The DIFFERENT item's allocation is NOT a renewal of "a".
		expect(telemetry.allocation.renewals).toBe(0)
		expect(itemOf(attached, "b").renewalCount).toBe(0)
		// ...and "b"'s allocation did not consume "a"'s marker.
		expect(itemOf(attached, "a").renewalPending).toBe(true)

		// Now the model takes "a" AGAIN: that IS the same-item renewal.
		const renewed = await attached.call({
			operation: "select",
			itemId: "a",
			expectedRevision: await modelToken(attached),
		})
		expect(renewed.disposition).toBe("committed")
		telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		expect(telemetry.allocation.expiries).toBe(1)
		expect(telemetry.allocation.renewals).toBe(1)
		expect(itemOf(attached, "a").renewalCount).toBe(1)
		expect(itemOf(attached, "a").renewalPending).toBe(false)
		// The charged-round accounting is untouched by the renewal.
		expect(telemetry.chargedRounds.total).toBe(QUANTUM_ROUNDS)
	})
})

// ---------------------------------------------------------------------------
// A7 — early settlement
// ---------------------------------------------------------------------------

describe("A7 — an early settlement is not an expiry and not a renewal", () => {
	it("leaves both counters at zero and settles the obligation", async () => {
		const sessionId = "SESSION-A7-SETTLEMENT"
		const artifact = join(workspace, "settlement.md")
		writeFileSync(artifact, "# Settlement\n\nThe obligation was discharged.\n", "utf8")
		const attached = await attach(sessionId, `exists:${artifact}`)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= 3; round += 1) await chargeRound(sessionId, round)

		const settled = await attached.call({
			operation: "request_verification",
			itemId: "root",
			expectedRevision: await modelToken(attached),
		})
		expect(settled.ok).toBe(true)
		expect(itemOf(attached, "root").state).toBe("verified")

		const telemetry = projectTerminalTelemetry(attached.binding.coordinator.model())
		// A settlement is neither an expiry nor a renewal, and it is not a yield.
		expect(telemetry.allocation.expiries).toBe(0)
		expect(telemetry.allocation.renewals).toBe(0)
		expect(telemetry.yields).toBe(0)
		// The charged-round accounting and the quantum are untouched.
		expect(telemetry.chargedRounds.total).toBe(3)
		expect(attached.binding.coordinator.model().quantum.roundsUsed).toBe(3)
	})
})

// ---------------------------------------------------------------------------
// A8 — host continuation
// ---------------------------------------------------------------------------

describe("A8 — the host continuation allocates without fabricating an expiry", () => {
	it("re-authorizes the work under a fresh quantum, counting only the real expiry", async () => {
		const sessionId = "SESSION-A8-CONTINUATION"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		expect(attached.binding.coordinator.model().activeItemId).toBeNull()

		// The bounded grace elapses without a model selection, so the HOST
		// continues the outstanding work through the existing `select_item`.
		for (let round = QUANTUM_ROUNDS + 1; round <= QUANTUM_ROUNDS + 4; round += 1) {
			await chargeRound(sessionId, round)
		}
		const model = attached.binding.coordinator.model()
		// The host's allocation is a COMMITTED selection: it is a renewal of
		// the same item, and the boundary it follows is the one real expiry.
		expect(model.activeItemId).toBe("root")
		const telemetry = projectTerminalTelemetry(model)
		expect(telemetry.allocation.expiries).toBe(1)
		expect(telemetry.allocation.renewals).toBe(1)
		// The renewal is NOT a new expiry: the quantum bounds the allocation,
		// it does not fabricate boundaries.
		expect(telemetry.yields).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// A9 — restoration and legacy compatibility
// ---------------------------------------------------------------------------

describe("A9 — restoration conserves the counters, and a legacy sidecar is honest", () => {
	it("restores the expiry and renewal counters, and reports a legacy sidecar as partial", async () => {
		const sessionId = "SESSION-A9-RESTORE"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		// Reopen the SAME durable sidecar through the production open seam.
		disposeTaskWorkLedgerBinding(sessionId)
		const reopened = await openTaskWorkLedgerBinding({
			sessionId,
			taskId: sessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(reopened?.restored).toBe(true)
		const restored = reopened?.coordinator.model()
		// THE COUNTERS SURVIVED the restart: they are committed ledger state.
		expect(restored?.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)
		expect(restored?.items.find((item) => item.itemId === "root")?.renewalCount).toBe(1)
		const restoredTelemetry = projectTerminalTelemetry(restored as TWLSnapshotJson)
		expect(restoredTelemetry.allocation.expiries).toBe(1)
		expect(restoredTelemetry.allocation.renewals).toBe(1)
		expect(restoredTelemetry.allocation.coverage).toBe("tracked")

		// A LEGACY sidecar — one written before the counters existed — stays
		// adoptable, and its allocation history is reported as PARTIAL, never
		// as a fabricated zero.
		const legacySessionId = "SESSION-A9-LEGACY"
		const legacy = await attach(legacySessionId)
		await legacy.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(legacy) })
		const legacyStore = new SidecarTWLSnapshotStore(sessionsDir)
		const legacyPath = join(sessionsDir, `${legacySessionId}.work-ledger.json`)
		const legacyDurable = legacyStore.read(legacySessionId)
		expect(legacyDurable).toBeDefined()
		// Strip the counters exactly as a pre-ACT sidecar would lack them.
		const stripped = {
			...legacyDurable,
			allocationTracking: undefined,
			allocationHistoryComplete: undefined,
			items: legacyDurable?.items.map((item) => ({
				...item,
				expiryCount: undefined,
				renewalCount: undefined,
				renewalPending: undefined,
			})),
		}
		writeFileSync(legacyPath, `${JSON.stringify(stripped)}\n`, "utf8")

		disposeTaskWorkLedgerBinding(legacySessionId)
		const legacyReopened = await openTaskWorkLedgerBinding({
			sessionId: legacySessionId,
			taskId: legacySessionId,
			objective: OBJECTIVE,
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [workspace],
		})
		expect(legacyReopened?.restored).toBe(true)
		const legacyTelemetry = projectTerminalTelemetry(legacyReopened?.coordinator.model() as TWLSnapshotJson)
		// The legacy ledger's history before the restore is UNKNOWN: the
		// coverage says so, and the count is not presented as a measured zero.
		expect(legacyTelemetry.allocation.coverage).toBe("partial")
		expect(legacyTelemetry.allocation.expiries).toBe(0)
		expect(legacyTelemetry.allocation.renewals).toBe(0)
	})
})

// ---------------------------------------------------------------------------
// A10 — projection parity
// ---------------------------------------------------------------------------

describe("A10 — the exported allocation counters equal the canonical sums", () => {
	it("projects exactly the committed per-item counters", async () => {
		const sessionId = "SESSION-A10-PARITY"
		const attached = await attach(sessionId)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })
		for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) await chargeRound(sessionId, round)
		await attached.call({ operation: "select", itemId: "root", expectedRevision: await modelToken(attached) })

		const snapshot = attached.binding.coordinator.model()
		const canonicalExpiries = snapshot.items.reduce((total, item) => total + (item.expiryCount ?? 0), 0)
		const canonicalRenewals = snapshot.items.reduce((total, item) => total + (item.renewalCount ?? 0), 0)
		const telemetry = projectTerminalTelemetry(snapshot)
		// CONSERVATION: the exported counters ARE the canonical sums.
		expect(telemetry.allocation.expiries).toBe(canonicalExpiries)
		expect(telemetry.allocation.renewals).toBe(canonicalRenewals)
		expect(telemetry.allocation.expiries).toBe(1)
		expect(telemetry.allocation.renewals).toBe(1)
		// The pre-existing accounting is unchanged: the yield counter is still
		// the sum of the per-item yield counts, and the charged-round counter
		// is still the sum of the charged round identities.
		expect(telemetry.yields).toBe(snapshot.items.reduce((total, item) => total + item.yieldCount, 0))
		expect(telemetry.chargedRounds.total).toBe(snapshot.items.reduce((total, item) => total + item.chargedRoundIds.length, 0))
	})
})
