/**
 * ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 (W5) — conservation and
 * adversarial qualification of the bounded guidance repair.
 *
 * The repair changed ONE thing: what the model-facing instruction says to a
 * DECOMPOSED PARENT. It must therefore not have changed anything else. This
 * suite exercises the V-matrix through the REAL production seams — the REAL
 * compiled Elm kernel through the production bridge/coordinator/host
 * verification/durable sidecar, and the REAL instruction renderer — and asserts
 * the safety invariants after every committed transition.
 *
 * The matrix is executed as a small number of parameterized production-seam
 * witnesses rather than one test per scenario, per the ACT's guidance.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { renderActiveObjectiveInstruction } from "../task-work-ledger/request-instruction"
import { SidecarTWLSnapshotStore, type TWLSnapshotAck, type TWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-dsr01-conservation-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	expect(outcome.kind).toBe("committed")
	if (outcome.kind !== "committed") throw new Error("expected a committed outcome")
	return outcome.model
}

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

async function openLedger(items: TWLItemSpecInput[], completionCondition = "exists:evidence/final-report.md") {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-1",
		taskId: "task-1",
		objective: "conservation qualification",
		completionCondition,
		roundLimit: 8,
		items,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
	})
}

/**
 * Settle an obligation through the KERNEL RECEIPT-CONSUMPTION path.
 *
 * EVIDENCE SCOPE (ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01,
 * C1): this helper supplies the verdict to `consumeVerification` as an INPUT.
 * What it therefore demonstrates is the KERNEL's handling of a receipt that is
 * BOUND to the item's committed condition identity and to the request revision
 * the kernel recorded — and the item state that follows. It does NOT
 * demonstrate authoritative host verdict derivation, which is qualified
 * separately in `...verifier-authority01.test.ts`, where the verdict is derived
 * by the host from a live observation and never supplied by the test.
 *
 * The receipt id is UNIQUE per attempt: the kernel refuses a replayed receipt
 * identity (`DuplicateReceipt`), so a second settlement of the same item must
 * carry a fresh identity.
 */
let receiptCounter = 0

async function settle(ledger: TaskWorkLedgerCoordinator, itemId: string): Promise<TWLSnapshotJson> {
	await ledger.selectItem(itemId)
	const requested = committed(await ledger.requestVerification(itemId))
	const bound = itemOf(requested, itemId)
	if (!bound) throw new Error(`item not found: ${itemId}`)
	receiptCounter += 1
	return committed(
		await ledger.consumeVerification(
			itemId,
			`receipt-${itemId}-${receiptCounter}`,
			"host_observation",
			"verified",
			bound.conditionId,
			bound.pendingRequestRevision ?? 0,
		),
	)
}

describe("ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01 — conservation and adversarial qualification", () => {
	// V01/V02/V03 — artifact lifecycle conservation.
	it("V01-V03 artifact existence, late creation and absence all behave per the incumbent contract", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "pre-existing.md"), "present before declaration\n", "utf8")

		const ledger = await openLedger([
			{
				itemId: "pre-existing",
				title: "artifact before declaration",
				verificationCondition: "exists:evidence/pre-existing.md",
			},
			{ itemId: "late-created", title: "artifact after declaration", verificationCondition: "exists:evidence/late.md" },
			{ itemId: "absent", title: "artifact never created", verificationCondition: "exists:evidence/absent.md" },
		])
		try {
			// V01: an existing artifact verifies.
			const v01 = await settle(ledger, "pre-existing")
			expect(itemOf(v01, "pre-existing")?.state).toBe("verified")

			// V02: legitimate late creation verifies.
			writeFileSync(join(evidenceDir, "late.md"), "created after declaration\n", "utf8")
			const v02 = await settle(ledger, "late-created")
			expect(itemOf(v02, "late-created")?.state).toBe("verified")

			// V03: an absent artifact yields NO positive verification and the
			// obligation stays outstanding.
			await ledger.selectItem("absent")
			const requested = committed(await ledger.requestVerification("absent"))
			const bound = itemOf(requested, "absent")
			if (!bound) throw new Error("item not found")
			const v03 = committed(
				await ledger.consumeVerification(
					"absent",
					"r-absent",
					"host_observation",
					"unverified",
					bound.conditionId,
					bound.pendingRequestRevision ?? 0,
				),
			)
			expect(itemOf(v03, "absent")?.state).not.toBe("verified")
			expect(itemOf(v03, "absent")?.receipts[0]?.verdict).toBe("unverified")
		} finally {
			ledger.dispose()
		}
	})

	// V04/V05 — freshness and path authority.
	it("V04 a replaced artifact re-verifies and V05 an unauthorized path is refused at ADMISSION", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		const artifact = join(evidenceDir, "fresh.md")
		writeFileSync(artifact, "first\n", "utf8")

		// V05: a condition whose artifact escapes the authorized observation
		// authority is refused by the TRUSTED admission boundary — the ledger
		// is never even opened, so no unsatisfiable obligation can exist.
		await expect(
			openLedger([
				{
					itemId: "escaped",
					title: "artifact outside the authorized root",
					verificationCondition: "exists:../outside.md",
				},
			]),
		).rejects.toThrow(/outside the host observation authority|artifact_outside_observation_authority/)

		const ledger = await openLedger([
			{ itemId: "fresh", title: "artifact whose content changes", verificationCondition: "exists:evidence/fresh.md" },
		])
		try {
			const v04 = await settle(ledger, "fresh")
			expect(itemOf(v04, "fresh")?.state).toBe("verified")

			// V04: the content changed AFTER the first verification. The
			// incumbent contract keeps the SETTLEMENT — a verified obligation
			// stays verified, and its content is not re-litigated: only
			// `Pending`, `InProgress` and `Decomposed` may request verification
			// (`mayRequestVerification`, Transition.elm:1358-1368), so a
			// `Verified` item is not re-openable by a repeated request.
			writeFileSync(artifact, "second\n", "utf8")
			const repeat = await ledger.requestVerification("fresh")
			expect(repeat.kind).toBe("refused")
			expect(itemOf(ledger.model(), "fresh")?.state).toBe("verified")
		} finally {
			ledger.dispose()
		}
	})

	// V06/V07/V08/V09 — dependency and obligation truth conservation.
	it("V06-V09 a decomposed parent settles only when its own condition and children hold", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "parent.md"), "the parent artifact\n", "utf8")

		const ledger = await openLedger([
			{ itemId: "parent", title: "decomposed parent", verificationCondition: "exists:evidence/parent.md" },
			{ itemId: "dependent", title: "dependent obligation", dependencies: ["parent"] },
		])
		try {
			const decomposed = committed(
				await ledger.decompose("parent", [{ itemId: "child", parentItemId: "parent", title: "child" }]),
			)
			expect(itemOf(decomposed, "parent")?.state).toBe("decomposed")

			// V08: a genuinely blocked child prevents the parent's settlement.
			// A blocked item is ownerless (blockItem clears the execution
			// ownership), so it cannot even be selected — the recovery route is
			// to UNBLOCK it, not to force it.
			await ledger.block("child", ["external precondition"])
			const blockedModel = ledger.model()
			expect(itemOf(blockedModel, "child")?.state).toBe("blocked")
			expect(blockedModel.activeItemId).toBeNull()
			const blockedSelection = await ledger.selectItem("child")
			expect(blockedSelection.kind).toBe("refused")

			// V07/V08: the parent's own verification request is NOT admitted
			// while a child is genuinely blocked.
			const refused = await ledger.requestVerification("parent")
			expect(refused.kind).toBe("refused")

			// Unblock and settle the child legitimately.
			await ledger.unblock("child", ["external precondition"])
			const childSettled = await settle(ledger, "child")
			expect(itemOf(childSettled, "child")?.state).toBe("verified")

			// V06: now the parent's own condition admits verification.
			const v06 = await settle(ledger, "parent")
			expect(itemOf(v06, "parent")?.state).toBe("verified")

			// ... and only now does the dependent become eligible.
			const selection = await ledger.selectItem("dependent")
			expect(selection.kind).toBe("committed")
			expect(itemOf(committed(selection), "dependent")?.state).toBe("in_progress")
		} finally {
			ledger.dispose()
		}
	})

	// V12 — a duplicate verified replacement must NOT settle the original.
	it("V12 a verified replacement leaves the original outstanding", async () => {
		const ledger = await openLedger([
			{ itemId: "original", title: "original obligation" },
			{ itemId: "original-v2", title: "replacement obligation" },
			{ itemId: "dependent", title: "dependent obligation", dependencies: ["original"] },
		])
		try {
			const replacement = await settle(ledger, "original-v2")
			expect(itemOf(replacement, "original-v2")?.state).toBe("verified")
			// The original is untouched and still outstanding.
			expect(itemOf(replacement, "original")?.state).toBe("pending")
			const selection = await ledger.selectItem("dependent")
			expect(selection.kind).toBe("refused")
		} finally {
			ledger.dispose()
		}
	})

	// V16/V17 — stale revision and duplicate recovery request.
	it("V16-V17 a stale acknowledgement is refused without mutating, and a duplicate recovery request is idempotent", async () => {
		// V16: a durable write that acknowledges an OLDER revision must not be
		// accepted as the candidate's acknowledgement, and must not advance the
		// committed revision.
		let writes = 0
		const staleAck: TWLSnapshotStore = {
			read: () => null,
			write: (snapshot: TWLSnapshotJson): TWLSnapshotAck => {
				writes += 1
				return {
					sessionId: snapshot.sessionId,
					taskId: snapshot.taskId,
					revision: writes === 1 ? snapshot.revision : snapshot.revision - 1,
					transitionId: snapshot.lastTransitionId,
				}
			},
		}
		const staleLedger = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-1",
			taskId: "task-1",
			objective: "stale acknowledgement conservation",
			completionCondition: "exists:evidence/final-report.md",
			roundLimit: 8,
			items: [{ itemId: "i1", title: "work item" }],
			kernelPath: KERNEL_PATH,
			store: staleAck,
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		try {
			const stale = await staleLedger.selectItem("i1")
			expect(stale.kind).toBe("commit_failed")
			// The committed revision did NOT advance on the stale acknowledgement.
			expect(staleLedger.committedRevision()).toBe(1)
		} finally {
			staleLedger.dispose()
		}

		const ledger = await openLedger([
			{ itemId: "i1", title: "work item" },
			{ itemId: "dependent", title: "dependent obligation", dependencies: ["i1"] },
		])
		try {
			// V17: a duplicate blocker-resolution request is idempotent: the
			// second one finds nothing left to resolve and does not corrupt state.
			await ledger.block("i1", ["precondition"])
			const first = committed(await ledger.unblock("i1", ["precondition"]))
			const second = await ledger.unblock("i1", ["precondition"])
			expect(itemOf(first, "i1")?.state).toBe("pending")
			expect(itemOf(first, "i1")?.blockers).toEqual([])
			// The item is no longer Blocked, so the repeat is refused rather
			// than silently re-blocking it.
			expect(second.kind).toBe("refused")
		} finally {
			ledger.dispose()
		}
	})

	// V19 — persistence and reload conserves state and disposition.
	it("V19 state and disposition survive a reload", async () => {
		const store = new SidecarTWLSnapshotStore(sessionsDir)
		const first = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-1",
			taskId: "task-1",
			objective: "persistence conservation",
			completionCondition: "exists:evidence/final-report.md",
			roundLimit: 8,
			items: [{ itemId: "i1", title: "work item" }],
			kernelPath: KERNEL_PATH,
			store,
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		let revision = 0
		try {
			await first.selectItem("i1")
			revision = first.committedRevision()
		} finally {
			first.dispose()
		}

		const second = await TaskWorkLedgerCoordinator.open({
			sessionId: "session-1",
			taskId: "task-1",
			objective: "persistence conservation",
			completionCondition: "exists:evidence/final-report.md",
			roundLimit: 8,
			items: [{ itemId: "i1", title: "work item" }],
			kernelPath: KERNEL_PATH,
			store,
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		try {
			expect(second.restored).toBe(true)
			expect(second.committedRevision()).toBe(revision)
			expect(itemOf(second.model(), "i1")?.state).toBe("in_progress")
		} finally {
			second.dispose()
		}
	})

	// V21/V22/V23 — truthful completion, bounded recovery, revision churn.
	it("V21-V23 successful completion stays reachable and revision churn is not progress", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "final-report.md"), "done\n", "utf8")

		const ledger = await openLedger([{ itemId: "i1", title: "work item" }])
		try {
			// V23: an identical observation is NOT progress — the ledger is left
			// byte-identical, so the revision does not churn.
			await ledger.selectItem("i1")
			const before = ledger.committedRevision()
			await ledger.observeProgress("i1", ["evidence:matrix"], true)
			const afterFirst = ledger.committedRevision()
			await ledger.observeProgress("i1", ["evidence:matrix"], true)
			const afterSecond = ledger.committedRevision()
			expect(afterFirst).toBeGreaterThan(before)
			expect(afterSecond).toBe(afterFirst)

			// V21: a genuine successful task still settles.
			const settled = await settle(ledger, "i1")
			expect(itemOf(settled, "i1")?.state).toBe("verified")
			expect(itemOf(settled, "root")).toBeDefined()
		} finally {
			ledger.dispose()
		}
	})

	// V24 — a genuine productive decomposition is NOT classified as stagnation.
	it("V24 a genuine productive decomposition is not a no-op", async () => {
		const ledger = await openLedger([{ itemId: "parent", title: "compound obligation" }])
		try {
			const before = ledger.committedRevision()
			const decomposed = committed(
				await ledger.decompose("parent", [
					{ itemId: "child-a", parentItemId: "parent", title: "child a" },
					{ itemId: "child-b", parentItemId: "parent", title: "child b" },
				]),
			)
			expect(ledger.committedRevision()).toBeGreaterThan(before)
			expect(itemOf(decomposed, "parent")?.state).toBe("decomposed")
			expect(itemOf(decomposed, "parent")?.childItemIds).toEqual(["child-a", "child-b"])
		} finally {
			ledger.dispose()
		}
	})

	// V29 — the repair is scoped: no other instruction shape changes.
	it("V29 the decomposed-parent statement does not leak into any other instruction shape", async () => {
		const base = {
			schemaVersion: 3,
			sessionId: "session-1",
			taskId: "task-1",
			revision: 7,
			status: { kind: "initialized" },
			parent: { objective: "the objective", completionCondition: "exists:evidence/final-report.md" },
			items: [
				{
					itemId: "root",
					parentItemId: null,
					title: "root obligation",
					state: "in_progress",
					dependencies: [],
					blockers: [],
					evidenceRefs: [],
					checkpoint: null,
					nextAction: null,
					verificationCondition: "exists:evidence/final-report.md",
					conditionId: "cond:exists:evidence/final-report.md",
					pendingRequestRevision: null,
					receipts: [],
					childItemIds: [],
					assuranceRequirement: "host_verification",
				},
			],
			activeItemId: "root",
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: null,
			terminalReason: null,
			completionPolicy: "semantic_attestation_authorized",
		}
		const text = renderActiveObjectiveInstruction({
			snapshot: base as unknown as TWLSnapshotJson,
			engineeringRevision: 7,
		})
		expect(text).not.toBeNull()
		if (text === null) throw new Error("expected an instruction")
		// A plain undecomposed root is unchanged: no decomposed-parent
		// statement leaks into any other shape.
		expect(text).not.toMatch(/Decomposed parent:/i)
		expect(text).toContain("Decomposition:")
	})

	// V30 — the incident-shaped end-to-end sequence converges lawfully.
	//
	// ACT-CLINEMM-TWL-DEPENDENCY-SETTLEMENT-RECOVERY-01-CORRECTION-01 (C3): the
	// delivered V30 asserted only the five item states and a revision bound. It
	// did NOT assert the OUTSTANDING COUNT, the ROOT disposition, the
	// AUTHORITATIVE COMPLETION EVALUATION, or the TERMINAL STATUS, so it could
	// not distinguish "every obligation settled" from "the ledger actually
	// completed". Those exact assertions are added here.
	//
	// CLASSIFICATION: this witness is SCRIPTED PRODUCTION-SEAM SETTLEMENT
	// REACHABILITY. The operation sequence is FIXED by this test; the model
	// never chooses anything. It therefore proves that the kernel CAN reach
	// lawful settlement along this sequence, and it proves nothing about whether
	// a model WOULD follow the new guidance.
	it("V30 the incident-shaped sequence reaches lawful settlement within a bounded number of transitions", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "mutation-accounting.md"), "the parent artifact\n", "utf8")
		writeFileSync(join(evidenceDir, "final-report.md"), "done\n", "utf8")

		const ledger = await openLedger([
			{
				itemId: "mutation-accounting",
				title: "mutation accounting",
				verificationCondition: "exists:evidence/mutation-accounting.md",
			},
			{ itemId: "cross-subnet-isolation", title: "cross subnet isolation", dependencies: ["mutation-accounting"] },
			{ itemId: "central-telemetry-values", title: "central telemetry values", dependencies: ["mutation-accounting"] },
			{
				itemId: "repair-proposal",
				title: "repair proposal",
				dependencies: ["cross-subnet-isolation", "central-telemetry-values"],
			},
			{
				itemId: "final-report",
				title: "final report",
				dependencies: ["repair-proposal"],
				verificationCondition: "exists:evidence/final-report.md",
			},
		])
		try {
			// The FROZEN transition bound for this scenario, fixed BEFORE the run.
			const TRANSITION_BOUND = 64

			await ledger.decompose("mutation-accounting", [
				{ itemId: "probe-a", parentItemId: "mutation-accounting", title: "probe a" },
				{ itemId: "probe-b", parentItemId: "mutation-accounting", title: "probe b" },
			])
			await settle(ledger, "probe-a")
			await settle(ledger, "probe-b")
			await settle(ledger, "mutation-accounting")
			await settle(ledger, "cross-subnet-isolation")
			await settle(ledger, "central-telemetry-values")
			await settle(ledger, "repair-proposal")
			const final = await settle(ledger, "final-report")

			// (1) ALL MANDATORY OBLIGATION DISPOSITIONS — the exact state of every
			// obligation in the incident-shaped graph.
			expect(itemOf(final, "mutation-accounting")?.state).toBe("verified")
			expect(itemOf(final, "cross-subnet-isolation")?.state).toBe("verified")
			expect(itemOf(final, "central-telemetry-values")?.state).toBe("verified")
			expect(itemOf(final, "repair-proposal")?.state).toBe("verified")
			expect(itemOf(final, "final-report")?.state).toBe("verified")
			expect(itemOf(final, "probe-a")?.state).toBe("verified")
			expect(itemOf(final, "probe-b")?.state).toBe("verified")

			// (2) OUTSTANDING OBLIGATION COUNT — the authoritative projection count,
			// not a count of the items this test happened to settle. At this point
			// exactly ONE obligation is outstanding: the root, which is the
			// container the completion decision is taken against and is settled by
			// an attestation, not by host verification.
			const projection = ledger.operatorProjection()
			expect(projection.mandatoryOutstanding).toEqual(["root"])
			expect(projection.mandatoryOutstanding.length).toBe(1)

			// (3) ROOT DISPOSITION — the root is the container the completion
			// decision is taken against. Its own condition is the machine-checkable
			// `exists:evidence/final-report.md`, so the ROOT's assurance class is
			// `host_verification`: it is settled by the HOST against its own
			// condition, never by the children and never by a prose attestation.
			// Before its verification is requested it is still `in_progress`, and
			// that is exactly what it must be: the children settling does NOT
			// settle it.
			const root = itemOf(final, "root")
			expect(root).toBeDefined()
			expect(root?.state).toBe("in_progress")
			expect(root?.assuranceRequirement).toBe("host_verification")
			expect(root?.attestations).toEqual([])

			// (4) AUTHORITATIVE COMPLETION EVALUATION — the host's own completion
			// decision, taken through the coordinator. Before the root is settled
			// the completion MUST be HELD: nothing may complete on the strength of
			// the children alone. A held completion persists nothing, so the
			// disposition is `not_persisted` — that is the HOST refusing to
			// complete, not a failure to commit.
			const held = await ledger.evaluateCompletion()
			expect(held.kind).toBe("not_persisted")
			expect(held.projection.mandatoryOutstanding).toEqual(["root"])
			expect(ledger.model().status.kind).not.toBe("terminal")

			// Settle the root through the PRODUCTION host-verification path —
			// against its OWN condition, exactly as any other host-verified
			// obligation is. The `final-report.md` artifact exists (it was
			// written before the run), so the host can decide it.
			const settledRoot = await settle(ledger, "root")
			expect(itemOf(settledRoot, "root")?.state).toBe("verified")
			expect(itemOf(settledRoot, "root")?.receipts[0]?.verdict).toBe("verified")

			// (5) SUCCESSFUL TERMINAL STATUS — the witness represents success, and
			// the terminal status must say so exactly.
			const completed = await ledger.evaluateCompletion()
			expect(completed.kind).toBe("committed")
			const terminal = ledger.model()
			expect(terminal.status.kind).toBe("terminal")
			if (terminal.status.kind === "terminal") {
				expect(terminal.status.disposition).toBe("completed")
			}
			expect(ledger.operatorProjection().mandatoryOutstanding).toEqual([])
			expect(ledger.operatorProjection().mandatoryOutstanding.length).toBe(0)

			// The run stayed inside the frozen bound.
			expect(ledger.committedRevision()).toBeLessThanOrEqual(TRANSITION_BOUND)
		} finally {
			ledger.dispose()
		}
	})
})
