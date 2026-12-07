/**
 * ACT-CLINEMM-TWL-PERSISTENCE-RECOVERY-01-CORRECTION-02 (W1) — N1 RED
 * witness: INTERRUPTED-OPERATION DEBT ESCAPES THE AMBIGUITY GUARD.
 *
 * ── THE DEFECT ──────────────────────────────────────────────────────────
 *
 * The reviewed correction separates the AUTHORITATIVE PERSISTENCE STATE
 * from the INTERRUPTED-OPERATION DEBT, but it does so INCOMPLETELY:
 *
 *   - `clearAmbiguous()` clears the AMBIGUITY LATCH — the durable-state
 *     ambiguity — while the interrupted operation's OWED identity is
 *     retained in `ambiguousOperation`;
 *   - `ambiguousCause` therefore becomes `null`, so the ambiguity GUARD in
 *     `runExclusive()` no longer fires, and the ledger accepts a NEW
 *     operation B as if nothing were owed;
 *   - but the debt is only DISCHARGED on the path where A is re-driven
 *     (`redriveInterruptedOperation()`), which sets `ambiguousOperation =
 *     null` only when the re-drive COMMITS.
 *
 * So there is a window in which the debt is OWED but the guard no longer
 * holds it: A's replay can fail or be REFUSED (without establishing a new
 * persistence ambiguity), and then B proceeds and BYPASSES the still-owed A.
 *
 * The required property: an unresolved owed operation must remain
 * ADMISSION-RELEVANT after a successful reconciliation, and the
 * interrupted-operation debt must be cleared ONLY after its legitimate
 * disposition has been established.
 *
 * This file ASSERTS THE DEFECT and is EXPECTED TO FAIL against the
 * reviewed correction. It is NOT part of the default GREEN gate; it is run
 * explicitly:
 *
 *   cd apps/vscode
 *   bun node_modules/vitest/vitest.mjs run --config vitest.config.ts \
 *     src/sdk/__tests__/task-work-ledger.persistence-recovery01.correction02.n1.twlprc02.test.ts
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson, TWLStepResult } from "../task-work-ledger/elm-bridge"
import { TaskWorkLedgerKernel } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { SidecarTWLSnapshotStore, TWLSnapshotError } from "../task-work-ledger/snapshot-store"

let sessionsDir: string
let workspace: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-prc02-n1-"))
	workspace = mkdtempSync(join(tmpdir(), "twl-prc02-n1-ws-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	rmSync(workspace, { recursive: true, force: true })
})

/**
 * The production durable sidecar with a controllable fault seam.
 *
 * `fail_before` — nothing reaches the disk, so the interrupted candidate
 * provably did NOT land and the interrupted mutation is still OWED.
 */
class FaultStore extends SidecarTWLSnapshotStore {
	private mode: "persist" | "lose_ack" | "fail_before" = "persist"
	private armedWrites = 0

	/**
	 * ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N1): the number of
	 * PERSISTENCE WRITES this store actually attempted.
	 *
	 * The cardinality of the durable side effects is what distinguishes a
	 * single legitimate commit from a double application of the same
	 * transition, so it is observed here rather than inferred.
	 */
	writeAttempts = 0

	constructor(dir: string) {
		super(dir)
	}

	/**
	 * `fail_before` — nothing reaches the disk, so the interrupted candidate
	 * provably did NOT land and the interrupted mutation is still OWED.
	 */
	armFailBefore(times = 1): void {
		this.mode = "fail_before"
		this.armedWrites = times
	}

	/**
	 * `lose_ack` — the candidate DID land on the disk but the acknowledgement
	 * was lost, so the coordinator cannot know the write succeeded. The
	 * outcome is ambiguous until a reconciliation proves it.
	 */
	armLoseAcknowledgement(times = 1): void {
		this.mode = "lose_ack"
		this.armedWrites = times
	}

	clear(): void {
		this.mode = "persist"
		this.armedWrites = 0
	}

	override write(snapshot: Parameters<SidecarTWLSnapshotStore["write"]>[0]): ReturnType<SidecarTWLSnapshotStore["write"]> {
		this.writeAttempts += 1
		if (this.armedWrites <= 0) {
			return super.write(snapshot)
		}
		this.armedWrites -= 1
		const mode = this.mode
		if (mode === "fail_before") {
			throw new TWLSnapshotError(
				`cannot commit ledger sidecar (Error: ENOSPC: no space left on device, write)`,
				"write_failed",
			)
		}
		// `lose_ack`: the candidate DID land; only the acknowledgement was lost.
		super.write(snapshot)
		throw new TWLSnapshotError(`cannot commit sidecar (Error: EIO: i/o error, read)`, "write_failed")
	}
}

async function openLedger(store: SidecarTWLSnapshotStore, items: Array<{ itemId: string; title: string }> = []) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "prc02-n1-session",
		taskId: "prc02-n1-task",
		objective: "qualify the correction",
		completionCondition: null,
		roundLimit: 8,
		items,
		kernelPath: resolveTaskWorkLedgerKernelPath(),
		store,
		verificationDeps: defaultVerificationDeps([workspace]),
	})
}

/**
 * ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N1): the KERNEL
 * EVALUATION COUNT.
 *
 * Every operation the coordinator posts to the Elm kernel is one evaluation
 * of that operation against the committed snapshot. The cardinality of those
 * evaluations is what distinguishes a single legitimate application of a
 * transition from a DOUBLE application of the same transition, so it is
 * observed directly rather than inferred from the returned outcome.
 *
 * The counter is a prototype spy over the kernel bridge's `apply`, so it
 * observes EVERY kernel instance the coordinator creates — including the
 * re-drive instances — without touching production code.
 */
class KernelEvaluationCounter {
	private readonly original = TaskWorkLedgerKernel.prototype.apply
	readonly calls: Array<{ tag: string; baseRevision: number | null }> = []
	private installed = false

	install(): void {
		if (this.installed) return
		this.installed = true
		const self = this
		const original = this.original
		TaskWorkLedgerKernel.prototype.apply = function (
			operation: Record<string, unknown>,
			base: TWLSnapshotJson | null,
			timeoutMs?: number,
		): Promise<TWLStepResult> {
			self.calls.push({ tag: String(operation.tag), baseRevision: base?.revision ?? null })
			return original.call(this, operation, base, timeoutMs)
		}
	}

	uninstall(): void {
		if (!this.installed) return
		this.installed = false
		TaskWorkLedgerKernel.prototype.apply = this.original
	}

	/** The evaluations of one operation tag, in order. */
	evaluationsOf(tag: string): number {
		return this.calls.filter((call) => call.tag === tag).length
	}
}

describe("W1 N1 RED — interrupted-operation debt must remain admission-relevant", () => {
	it("RED: a discharged A leaves a FALSE outstanding operation debt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// Operation A: a SELECTION whose persistence FAILS BEFORE IT
			// LANDS, so A provably did NOT reach the disk: A is still OWED.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// The fault is removed, so the recovery can establish the outcome.
			store.clear()

			// ── RECONCILE SUCCESSFULLY TO THE PREVIOUS AUTHORITATIVE
			// SNAPSHOT ───────────────────────────────────────────────────
			//
			// The reconciliation PROVES that A did not land, so the durable
			// state is re-established at the previous authoritative revision
			// and the ambiguity is resolved. The interrupted-operation debt
			// is NOT discharged by this: A's owed mutation is still owed.
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.needsReconciliation()).toBe(false)

			// A is STILL OWED: the debt survived the reconciliation.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// ── THE EXACT RE-PROPOSAL OF A (the legitimate discharge path) ──
			//
			// A's own mutation is re-driven through the ordinary path — it is
			// the SAME request, against the re-established authoritative
			// state, exactly once. A is therefore DISCHARGED.
			const redrive = await ledger.selectItem("child-c")
			expect(redrive.kind).toBe("committed")
			expect(ledger.model().activeItemId).toBe("child-c")

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// A has been DISCHARGED — it was committed. The debt must be
			// cleared after its legitimate disposition has been established.
			// But the predecessor clears `ambiguousOperation` ONLY inside
			// `redriveInterruptedOperation()` (the path taken when the
			// incoming operation is DISTINCT from A), so on this path the
			// debt record SURVIVES its own discharge and the ledger reports a
			// FALSE OUTSTANDING OPERATION DEBT forever.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
		} finally {
			ledger.dispose()
		}
	})

	it("RED: a still-owed A is NOT admission-relevant — a distinct C BYPASSES it", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// Operation A: a SELECTION whose persistence FAILS BEFORE IT
			// LANDS, so A provably did NOT reach the disk: A is still OWED.
			// Nothing is active yet, so the kernel WOULD admit a selection
			// of either item — which is exactly what makes the distinct
			// operation C below a proper admission probe.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			// The fault is removed, so the recovery can establish the outcome.
			store.clear()

			// ── RECONCILE SUCCESSFULLY TO THE PREVIOUS AUTHORITATIVE
			// SNAPSHOT ───────────────────────────────────────────────────
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.needsReconciliation()).toBe(false)

			// A is STILL OWED: the debt survived the reconciliation.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// ── THE REPLAY OF A FAILS ─────────────────────────────────────
			//
			// The storage fault is armed again, so the REPLAY of A cannot
			// be committed. The replay fails at the persistence seam, so the
			// debt is NOT discharged: A is still owed, and the ledger is
			// carrying an obligation it cannot settle on its own.
			//
			// The replay is submitted as A's OWN request — the exact
			// re-proposal of the interrupted operation — so the failure is
			// attributable to A's replay alone and not to C.
			store.armFailBefore()
			const replay = await ledger.selectItem("child-c")
			expect(replay.kind).toBe("commit_failed")

			// A is STILL owed after the failed replay: the debt was never
			// discharged.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// ── THE DISTINCT OPERATION C ──────────────────────────────────
			//
			// C selects a DIFFERENT item. It is a genuinely distinct request
			// and the kernel WOULD admit it (nothing is active).
			//
			// The storage fault is armed AGAIN, so A's owed mutation cannot
			// be re-driven on this attempt either: the debt REMAINS owed, and
			// C must not be admitted while it is owed.
			store.armFailBefore()
			const c = await ledger.selectItem("child-a")

			// ── THE DEFECT ─────────────────────────────────────────────────
			//
			// C must NOT be ADMITTED while A's owed mutation is still owed.
			// The predecessor keyed the ambiguity guard on `ambiguousCause`,
			// which the successful reconciliation cleared, so the guard held
			// nothing: C was evaluated as if the owed mutation had been
			// settled, and the debt was never discharged by anyone.
			expect(c.kind).not.toBe("committed")

			// A's debt is STILL owed: it was never discharged. The owed
			// mutation survives — nothing erased it.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// The refusal NAMES the debt: the distinct request was not
			// admitted because A's owed mutation was still owed, not for
			// some unrelated reason.
			if (c.kind === "refused") {
				expect(String(c.violation)).toContain("interrupted_operation")
			}
		} finally {
			ledger.dispose()
		}
	})
})

/**
 * The TWO SUCCESSFUL DISCHARGE PATHS.
 *
 * Neither may leave a false outstanding operation debt: the debt is
 * cleared only after its legitimate disposition has been established.
 */
describe("W1 N1 GREEN — the successful discharge paths leave NO false outstanding debt", () => {
	it("an APPLIED A recovered WITHOUT replay leaves no outstanding debt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate DID land on the disk, but the acknowledgement was
			// lost — so the coordinator cannot know it.
			store.armLoseAcknowledgement()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()

			// The reconciliation PROVES that A reached the disk and adopts
			// it verbatim. A is therefore already committed: it must NOT be
			// replayed.
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("committed")
			expect(ledger.needsReconciliation()).toBe(false)

			// A's legitimate disposition has been established (it is
			// committed), so NO outstanding operation debt may remain.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)

			// A was NOT replayed: the committed state carries A's own single
			// selection, and the durable revision did not advance twice.
			const durable = store.read("prc02-n1-session")
			expect(durable?.activeItemId).toBe("child-c")
			expect(ledger.model().activeItemId).toBe("child-c")
		} finally {
			ledger.dispose()
		}
	})

	it("a NOT-APPLIED A re-driven through an EXACT retry leaves no outstanding debt", async () => {
		const store = new FaultStore(sessionsDir)
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate provably did NOT land.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")

			// A is still owed after the reconciliation.
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(true)

			// The EXACT retry of A: the same request, re-driven through its
			// own legitimate authority.
			const retry = await ledger.selectItem("child-c")
			expect(retry.kind).toBe("committed")

			// A's legitimate disposition has been established (it committed),
			// so NO outstanding operation debt may remain.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
			expect(ledger.model().activeItemId).toBe("child-c")
		} finally {
			ledger.dispose()
		}
	})

	/**
	 * ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N1): the EXACT-RETRY
	 * CARDINALITY witness.
	 *
	 * The exact-retry path re-drives A through A's OWN recorded payload and
	 * clears the debt when that re-drive commits. It then returns `null`,
	 * which the caller reads as "the re-drive succeeded, proceed" — and the
	 * caller PROCEEDS with the ordinary processing of the incoming
	 * operation, which IS A again.
	 *
	 * So the successful exact-retry path applies A TWICE: once through the
	 * re-drive, and once through the ordinary fall-through. The outcome the
	 * caller receives is A's SECOND application, and the durable revision
	 * advances by TWO deltas for one logical request.
	 *
	 * This witness asserts the CARDINALITY directly:
	 *
	 *   - the kernel evaluates the operation EXACTLY ONCE across the whole
	 *     exact-retry path;
	 *   - the durable revision advances by EXACTLY ONE delta;
	 *   - EXACTLY ONE persistence write is attempted.
	 */
	it("the EXACT retry applies A EXACTLY ONCE (kernel, revision and write cardinality)", async () => {
		const store = new FaultStore(sessionsDir)
		const counter = new KernelEvaluationCounter()
		counter.install()
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate provably did NOT land: A is still OWED.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()

			// ── THE MEASUREMENT BASELINE ─────────────────────────────────
			//
			// Everything counted from here on belongs to the EXACT RETRY
			// itself, so the counters are reset at the boundary of the
			// request under examination.
			const revisionBeforeRetry = ledger.committedRevision()
			store.writeAttempts = 0
			counter.calls.length = 0

			// The EXACT retry of A: the same request, re-driven through its
			// own legitimate authority.
			const retry = await ledger.selectItem("child-c")
			expect(retry.kind).toBe("committed")

			// ── THE CONSERVATION EVIDENCE ────────────────────────────────
			//
			// The three cardinalities are recorded as OBSERVATIONS first, so
			// the reproduction reports what actually happened rather than
			// stopping at the first failed assertion.
			const selectEvaluations = counter.evaluationsOf("select_item")
			const revisionAfterRetry = ledger.committedRevision()
			const revisionDelta = revisionAfterRetry - revisionBeforeRetry
			const writeAttempts = store.writeAttempts
			const durable = store.read("prc02-n1-session")

			console.log(
				`[TWLPR-CARDINALITY] evaluations=${selectEvaluations} revisionDelta=${revisionDelta} writes=${writeAttempts} ` +
					`baseRevisions=${counter.calls.map((call) => String(call.baseRevision)).join(",")} ` +
					`durableRevision=${String(durable?.revision)} activeItem=${String(durable?.activeItemId)}`,
			)

			// ── (a) KERNEL EVALUATION CARDINALITY ─────────────────────────
			//
			// A is ONE logical request. The exact-retry path evaluates it
			// once through the re-drive and, if the caller falls through,
			// once more through the ordinary processing. Exactly ONE
			// evaluation is the correct cardinality.
			expect(selectEvaluations).toBe(1)

			// ── (b) DURABLE REVISION DELTA ────────────────────────────────
			//
			// One request commits one transition, which advances the
			// durable revision by exactly one delta.
			expect(revisionDelta).toBe(1)

			// ── (c) PERSISTENCE WRITE CARDINALITY ────────────────────────
			//
			// One committed transition is ONE durable write.
			expect(writeAttempts).toBe(1)

			// The durable state agrees with the coordinator's committed
			// state: A's single selection, at the single revision.
			expect(durable?.revision).toBe(revisionAfterRetry)
			expect(durable?.activeItemId).toBe("child-c")
			expect(ledger.model().activeItemId).toBe("child-c")

			// A's legitimate disposition has been established (it committed),
			// so NO outstanding operation debt may remain.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
		} finally {
			ledger.dispose()
			counter.uninstall()
		}
	})

	/**
	 * ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N4): an EXPLICIT
	 * RECONCILIATION of an ALREADY-APPLIED A, followed by an EXACT RETRY.
	 *
	 * Here A's candidate DID reach the disk and only the acknowledgement was
	 * lost. The reconciliation PROVES that A landed and adopts it verbatim,
	 * so A is already committed and must NEVER be replayed. The re-proposal
	 * of that very request must be recognised — through the SETTLED identity,
	 * which survives the reconciliation — and answered with the committed
	 * state rather than committed a second time.
	 *
	 * The settled-operation identity must be EFFECTIVE AT THE ADMISSION
	 * BOUNDARY: the incoming request is compared against it BEFORE the
	 * ordinary processing of the request begins.
	 */
	it("an EXPLICIT reconciliation of an APPLIED A followed by an exact retry does NOT replay A", async () => {
		const store = new FaultStore(sessionsDir)
		const counter = new KernelEvaluationCounter()
		counter.install()
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate DID land on the disk; only the acknowledgement was
			// lost, so the coordinator cannot know it.
			store.armLoseAcknowledgement()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()
			const reconciled = await ledger.reconcile()
			// The reconciliation PROVED that A reached the disk and adopted
			// it verbatim: A is already committed.
			expect(reconciled.kind).toBe("committed")
			expect(ledger.needsReconciliation()).toBe(false)

			// ── THE MEASUREMENT BASELINE ─────────────────────────────────
			const revisionBeforeRetry = ledger.committedRevision()
			store.writeAttempts = 0
			counter.calls.length = 0

			// ── THE EXACT RETRY OF THE ALREADY-APPLIED A ─────────────────
			const retry = await ledger.selectItem("child-c")

			// The settled identity is EFFECTIVE AT THE ADMISSION BOUNDARY:
			// the re-proposal of the already-committed A is recognised and
			// answered with the committed state — it is NOT committed again.
			expect(retry.kind).toBe("not_persisted")

			// A was NOT replayed: the kernel evaluated the operation ONCE
			// (the recognition), and the durable state did not advance.
			const selectEvaluations = counter.evaluationsOf("select_item")
			const revisionDelta = ledger.committedRevision() - revisionBeforeRetry
			const writeAttempts = store.writeAttempts
			console.log(
				`[TWLPR-N4-SETTLED] evaluations=${selectEvaluations} revisionDelta=${revisionDelta} writes=${writeAttempts} ` +
					`outcome=${retry.kind}`,
			)

			expect(selectEvaluations).toBe(1)
			expect(revisionDelta).toBe(0)
			expect(writeAttempts).toBe(0)

			// The durable state still carries A's SINGLE selection, at the
			// revision A committed — A was not replayed.
			const durable = store.read("prc02-n1-session")
			expect(durable?.revision).toBe(revisionBeforeRetry)
			expect(durable?.activeItemId).toBe("child-c")
			expect(ledger.model().activeItemId).toBe("child-c")

			// A's legitimate disposition was established by the
			// reconciliation, so no debt remains owed.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
		} finally {
			ledger.dispose()
			counter.uninstall()
		}
	})

	/**
	 * ACT-CLINEMM-TWL-PR-EXACT-RETRY-CARDINALITY-01 (N5): a DISTINCT
	 * incoming operation B is evaluated against the CURRENT authoritative
	 * state.
	 *
	 * A's owed mutation is re-driven through A's OWN payload and commits, so
	 * the authoritative state MOVES. The distinct request B must then be
	 * evaluated against the state A's commit actually produced — never
	 * against the snapshot that was captured BEFORE the recovery.
	 *
	 * The base revision the kernel was given for B is the observable: a
	 * pre-recovery snapshot carries the OLD revision, and the current
	 * authoritative state carries A's committed revision.
	 */
	it("a DISTINCT B is evaluated against the CURRENT authoritative state, not a pre-recovery snapshot", async () => {
		const store = new FaultStore(sessionsDir)
		const counter = new KernelEvaluationCounter()
		counter.install()
		const ledger = await openLedger(store, [
			{ itemId: "child-a", title: "obligation A" },
			{ itemId: "child-c", title: "obligation C" },
		])
		try {
			// A's candidate provably did NOT land: A is still OWED.
			store.armFailBefore()
			const a = await ledger.selectItem("child-c")
			expect(a.kind).toBe("commit_failed")
			expect(ledger.needsReconciliation()).toBe(true)

			store.clear()
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.pendingInterruptedOperation?.()).not.toBeNull()

			// The revision BEFORE any recovery work: this is the snapshot
			// the incoming request could be evaluated against if it were
			// captured before the recovery.
			const revisionBeforeRecovery = ledger.committedRevision()

			store.writeAttempts = 0
			counter.calls.length = 0

			// ── THE DISTINCT INCOMING OPERATION B ────────────────────────
			//
			// B selects a DIFFERENT item, so it is a genuinely distinct
			// request. A's owed mutation is re-driven FIRST, through A's own
			// payload; only then is B processed.
			const b = await ledger.selectItem("child-a")

			// The authoritative state AFTER A's re-drive commit.
			const revisionAfterRecovery = ledger.committedRevision()

			// The base revision the kernel was given for EACH evaluation.
			const bases = counter.calls.map((call) => call.baseRevision)
			const bBaseRevision = bases[bases.length - 1]
			console.log(
				`[TWLPR-N5-DISTINCT-B] revisionBeforeRecovery=${revisionBeforeRecovery} ` +
					`revisionAfterRecovery=${revisionAfterRecovery} bases=${bases.join(",")} ` +
					`bBaseRevision=${String(bBaseRevision)} outcome=${b.kind} ` +
					`violation=${b.kind === "refused" ? b.violation : "none"}`,
			)

			// ── THE LOAD-BEARING ASSERTION ──────────────────────────────
			//
			// A's re-drive moved the authoritative state, so B was evaluated
			// against the CURRENT revision — the one A's commit produced —
			// and NOT against the pre-recovery revision. The base the kernel
			// was given IS the observable of that, and it is the CURRENT
			// one.
			expect(revisionAfterRecovery).toBeGreaterThan(revisionBeforeRecovery)
			expect(bBaseRevision).toBe(revisionAfterRecovery)
			expect(bBaseRevision).not.toBe(revisionBeforeRecovery)

			// The committed state is A's committed state, unchanged by B:
			// B was evaluated against that state and REFUSED by the kernel
			// (`duplicate_active_execution`) because A's selection is
			// active. That refusal is the CORRECT outcome against the
			// current authoritative state.
			//
			// The predecessor evaluated B against the PRE-recovery
			// snapshot, where no selection was active, and so it
			// COMMITTED B — applying B on top of a state that no longer
			// existed and silently discarding A's committed selection.
			expect(b.kind).toBe("refused")
			if (b.kind === "refused") {
				expect(b.violation).toContain("duplicate_active_execution")
			}

			// The durable state still carries A's committed selection: B did
			// not overwrite it.
			const durable = store.read("prc02-n1-session")
			expect(durable?.revision).toBe(revisionAfterRecovery)
			expect(durable?.activeItemId).toBe("child-c")
			expect(ledger.model().activeItemId).toBe("child-c")
			expect(ledger.model().revision).toBe(revisionAfterRecovery)

			// B was never consumed by A: it was evaluated in its own right
			// against the current authoritative state, and A's debt was
			// discharged by A's own request.
			expect(ledger.pendingInterruptedOperation?.()).toBeNull()
			expect(ledger.recoveryStatus().operationOwed).toBe(false)
		} finally {
			ledger.dispose()
			counter.uninstall()
		}
	})
})
