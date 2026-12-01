/**
 * ACT-CLINEMM-R2-TASK-WORK-LEDGER-ELM01 (W8) — TypeScript integration tests.
 *
 * These tests drive the REAL COMPILED Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) through the
 * production bridge (`elm-bridge.ts`), the production persistence adapter
 * (`snapshot-store.ts`), the production host-verification binding
 * (`host-verification.ts`) and the production coordinator (`coordinator.ts`).
 *
 * Nothing here re-implements a transition. Where a test asserts a semantic, the
 * semantic is produced by the Elm kernel.
 */

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator, TWLIdentityError } from "../task-work-ledger/coordinator"
import { loadTaskWorkLedgerKernel, TWLKernelUnavailableError, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import {
	applyLedgerSuffix,
	isTaskWorkLedgerEnabled,
	renderLedgerSuffix,
	TWL_PROJECTION_MAX_CHARS,
} from "../task-work-ledger/projection"
import { allowsBoundedObjectiveRecovery, openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import {
	SidecarTWLSnapshotStore,
	type TWLSnapshotAck,
	type TWLSnapshotStore,
	twlSnapshotPath,
} from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-elm01-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
	delete process.env.CLINEMM_TASK_WORK_LEDGER
})

function openWithStore(store: TWLSnapshotStore, overrides: Partial<Parameters<typeof TaskWorkLedgerCoordinator.open>[0]> = {}) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-1",
		taskId: "task-1",
		objective: "produce a falsification report",
		completionCondition: "report exists with a 10-row matrix",
		roundLimit: 8,
		items: [],
		kernelPath: KERNEL_PATH,
		store,
		// The fixture's sessions dir IS the authorized observation boundary: an
		// absent/empty authority authorizes nothing, so the test declares it.
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		...overrides,
	})
}

describe("Task Work Ledger — compiled Elm kernel through the production bridge", () => {
	it("T22 loads the compiled kernel and drives a transition sequence", async () => {
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir))
		try {
			expect(ledger.model().revision).toBe(1)
			expect(ledger.restored).toBe(false)
			expect((await ledger.selectItem("root")).kind).toBe("committed")
			expect(ledger.model().revision).toBe(2)
		} finally {
			ledger.dispose()
		}
	})

	it("T22 fails closed when the compiled kernel asset is absent (negative control)", async () => {
		const missing = join(sessionsDir, "missing-kernel.js")
		await expect(async () => loadTaskWorkLedgerKernel(missing)).rejects.toThrow(TWLKernelUnavailableError)
		await expect(
			TaskWorkLedgerCoordinator.open({
				sessionId: "session-1",
				taskId: "task-1",
				objective: "x",
				completionCondition: null,
				kernelPath: missing,
				store: new SidecarTWLSnapshotStore(sessionsDir),
			}),
		).rejects.toThrow(TWLKernelUnavailableError)
	})

	it("T1 eight-round quantum expiry conserves the unfinished item", async () => {
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir), {
			items: [{ itemId: "i1", title: "gather evidence" }],
		})
		try {
			expect((await ledger.selectItem("i1")).kind).toBe("committed")
			expect((await ledger.observeProgress("i1", ["evidence:matrix"], true)).kind).toBe("committed")
			expect((await ledger.checkpoint("i1", "cp-1", "matrix assembled", ["evidence:matrix"], "verify matrix")).kind).toBe(
				"committed",
			)
			const yielded = await ledger.yieldQuantum("i1", "yield")
			expect(yielded.kind).toBe("committed")
			if (yielded.kind !== "committed") return
			expect(yielded.effect.kind).toBe("yield_to_parent")
			const item = yielded.model.items.find((candidate) => candidate.itemId === "i1")
			expect(item?.state).toBe("in_progress")
			expect(item?.checkpoint?.checkpointId).toBe("cp-1")
			expect(item?.nextAction).toBe("verify matrix")
			expect(item?.evidenceRefs).toEqual(["evidence:matrix"])
			expect(yielded.model.activeItemId).toBeNull()
		} finally {
			ledger.dispose()
		}
	})

	it("T2/T8 restores the committed snapshot and conserves progress across a restart", async () => {
		const store = new SidecarTWLSnapshotStore(sessionsDir)
		const first = await openWithStore(store, { items: [{ itemId: "i1", title: "gather evidence" }] })
		let committedRevision = 0
		try {
			await first.selectItem("i1")
			await first.checkpoint("i1", "cp-1", "matrix assembled", [], "verify matrix")
			expect((await first.yieldQuantum("i1", "yield")).kind).toBe("committed")
			committedRevision = first.committedRevision()
		} finally {
			first.dispose()
		}

		const second = await openWithStore(store, { items: [{ itemId: "i1", title: "gather evidence" }] })
		try {
			expect(second.restored).toBe(true)
			expect(second.committedRevision()).toBe(committedRevision)
			expect(second.model().suspended).toBe(true)
			expect(second.model().activeItemId).toBeNull()
			const item = second.model().items.find((candidate) => candidate.itemId === "i1")
			expect(item?.state).toBe("in_progress")
			expect(item?.checkpoint?.checkpointId).toBe("cp-1")
			expect(item?.nextAction).toBe("verify matrix")
			expect((await second.resume()).kind).toBe("committed")
			expect((await second.selectItem("i1")).kind).toBe("committed")
		} finally {
			second.dispose()
		}
	})

	it("T19 the production host binding produces an admissible positive verification", async () => {
		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "| R1 | ok |\n| R2 | ok |\n| R3 | ok |\n")
		// V2: the evaluated predicate is DERIVED from the item's AUTHORIZED
		// condition. No caller-supplied contract exists, so the test initializes
		// the ledger with a machine-checkable authorized condition instead.
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir), {
			completionCondition: `exists:${reportPath}`,
		})
		try {
			const verified = await ledger.verifyItem("root")
			expect(verified.kind).toBe("committed")
			const root = ledger.model().items.find((candidate) => candidate.itemId === "root")
			expect(root?.state).toBe("verified")
			expect(root?.receipts.at(-1)?.source).toBe("host_observation")
			expect(root?.receipts.at(-1)?.conditionId).toBe(`cond:exists:${reportPath}`)

			const completion = await ledger.evaluateCompletion()
			expect(completion.kind).toBe("committed")
			if (completion.kind === "committed") {
				expect(completion.effect.kind).toBe("authorize_parent_completion")
			}
		} finally {
			ledger.dispose()
		}
	})

	it("adversarial negative: apparent tool success does not satisfy the completion condition", async () => {
		const reportPath = join(sessionsDir, "report.md")
		// The file exists — a tool that wrote it would have "succeeded" — but the
		// required structure is absent.
		writeFileSync(reportPath, "| R1 | ok |\n")
		const markers = Array.from({ length: 10 }, (_, index) => `| R${index + 1} | ok |`).join("|")
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir), {
			completionCondition: `structure:${reportPath}:${markers}`,
		})
		try {
			const attempted = await ledger.verifyItem("root")
			expect(attempted.kind).toBe("committed")
			const root = ledger.model().items.find((candidate) => candidate.itemId === "root")
			expect(root?.state).not.toBe("verified")
			expect(root?.receipts.at(-1)?.verdict).toBe("unverified")

			const completion = await ledger.evaluateCompletion()
			expect(completion.kind).toBe("not_persisted")
			if (completion.kind === "not_persisted") {
				expect(completion.effect.kind).toBe("hold_parent_completion")
			}
		} finally {
			ledger.dispose()
		}
	})

	it("semantic claims are UNAVAILABLE, never structurally verified", async () => {
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir))
		try {
			const outcome = await ledger.verifyItem("root")
			expect(outcome.kind).toBe("committed")
			const root = ledger.model().items.find((candidate) => candidate.itemId === "root")
			expect(root?.state).toBe("awaiting_verification")
			expect(root?.receipts.at(-1)?.verdict).toBe("unavailable")
		} finally {
			ledger.dispose()
		}
	})

	it("T18 a model-authored completion claim cannot manufacture a host receipt", async () => {
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir))
		try {
			expect((await ledger.requestVerification("root")).kind).toBe("committed")
			const awaited = ledger.model().items.find((candidate) => candidate.itemId === "root")
			expect(awaited?.pendingRequestRevision).not.toBeNull()
			const refused = await ledger.consumeVerification(
				"root",
				"model-says-done",
				"model_assertion",
				"verified",
				awaited?.conditionId ?? "",
				awaited?.pendingRequestRevision ?? 0,
			)
			expect(refused.kind).toBe("refused")
			if (refused.kind === "refused") {
				expect(refused.violation).toContain("verification_not_from_host")
			}
			const root = ledger.model().items.find((candidate) => candidate.itemId === "root")
			expect(root?.state).toBe("awaiting_verification")
			expect(root?.receipts).toHaveLength(0)
		} finally {
			ledger.dispose()
		}
	})

	it("T16 a failed persistence write never publishes the candidate", async () => {
		const failing: TWLSnapshotStore = {
			read: () => null,
			write: () => {
				throw new Error("disk full")
			},
		}
		await expect(openWithStore(failing)).rejects.toThrow(TWLIdentityError)

		// A store that succeeds once (initialization) then fails shows the
		// candidate is discarded and the committed revision is retained.
		let writes = 0
		const flaky: TWLSnapshotStore = {
			read: () => null,
			write: (snapshot: TWLSnapshotJson): TWLSnapshotAck => {
				writes += 1
				if (writes > 1) {
					throw new Error("disk full")
				}
				return {
					sessionId: snapshot.sessionId,
					taskId: snapshot.taskId,
					revision: snapshot.revision,
					transitionId: snapshot.lastTransitionId,
				}
			},
		}
		const ledger = await openWithStore(flaky)
		try {
			const outcome = await ledger.selectItem("root")
			expect(outcome.kind).toBe("commit_failed")
			if (outcome.kind === "commit_failed") {
				expect(outcome.committedRevision).toBe(1)
			}
			expect(ledger.committedRevision()).toBe(1)
			expect(ledger.model().activeItemId).toBeNull()
		} finally {
			ledger.dispose()
		}
	})

	it("T17 a delayed or mismatched acknowledgement cannot advance the wrong revision", async () => {
		let writes = 0
		const staleAck: TWLSnapshotStore = {
			read: () => null,
			write: (snapshot: TWLSnapshotJson): TWLSnapshotAck => {
				writes += 1
				return {
					sessionId: snapshot.sessionId,
					taskId: snapshot.taskId,
					// A durable write that reports an older revision must not be
					// accepted as the candidate's acknowledgement.
					revision: writes === 1 ? snapshot.revision : snapshot.revision - 1,
					transitionId: snapshot.lastTransitionId,
				}
			},
		}
		const ledger = await openWithStore(staleAck)
		try {
			expect((await ledger.selectItem("root")).kind).toBe("commit_failed")
			expect(ledger.committedRevision()).toBe(1)
		} finally {
			ledger.dispose()
		}
	})

	it("T15 a durable ledger bound to another session is refused", async () => {
		const store = new SidecarTWLSnapshotStore(sessionsDir)
		const first = await openWithStore(store)
		const snapshot = first.model()
		first.dispose()

		// (a) an adapter that hands back the session-1 snapshot for session-2
		const misKeyed: TWLSnapshotStore = {
			read: () => snapshot,
			write: () => {
				throw new Error("not used")
			},
		}
		await expect(openWithStore(misKeyed, { sessionId: "session-2" })).rejects.toThrow(TWLIdentityError)

		// (b) a sidecar whose contents belong to another session fails closed
		writeFileSync(join(sessionsDir, "session-2.work-ledger.json"), JSON.stringify(snapshot))
		expect(() => store.read("session-2")).toThrow(/belongs to session session-1/)
	})

	it("T11 TWL stays opt-in and the durable carrier is task-local", async () => {
		expect(isTaskWorkLedgerEnabled()).toBe(false)
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		expect(isTaskWorkLedgerEnabled()).toBe(true)
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir))
		ledger.dispose()
		expect(twlSnapshotPath(sessionsDir, "session-1").endsWith("session-1.work-ledger.json")).toBe(true)
	})

	it("T21 the ledger projection only appends — the preceding prefix is untouched", async () => {
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir), {
			items: [{ itemId: "i1", title: "gather evidence" }],
		})
		try {
			await ledger.selectItem("i1")
			const projection = ledger.operatorProjection()
			const prefix = "SYSTEM PREAMBLE\nTOOL LIST\nEARLIER MESSAGE BOUNDARY"
			const suffixed = applyLedgerSuffix(prefix, projection)
			expect(suffixed.startsWith(prefix)).toBe(true)
			expect(suffixed.slice(0, prefix.length)).toBe(prefix)
			expect(renderLedgerSuffix(projection).length).toBeLessThanOrEqual(TWL_PROJECTION_MAX_CHARS)
			expect(projection.outstandingCount).toBeGreaterThan(0)
			expect(projection.activeObjective).toBe("produce a falsification report")
		} finally {
			ledger.dispose()
		}
	})
})

describe("Task Work Ledger — session seam", () => {
	const baseOptions = {
		sessionId: "session-seam",
		taskId: "task-seam",
		objective: "produce a falsification report",
		completionCondition: "report exists with a 10-row matrix",
	}

	it("T11 a TWL-disabled session keeps the legacy path unchanged", async () => {
		const binding = await openTaskWorkLedgerForSession({
			...baseOptions,
			sessionsDir,
			enabled: false,
		})
		expect(binding).toBeNull()
		expect(allowsBoundedObjectiveRecovery({ attached: false })).toBe(true)
	})

	it("T12 R2 is suppressed only by an ACTUALLY attached TWL binding", () => {
		// No attachment information: the incumbent architecture stays available.
		expect(allowsBoundedObjectiveRecovery()).toBe(true)
		expect(allowsBoundedObjectiveRecovery(null)).toBe(true)
		expect(allowsBoundedObjectiveRecovery({ attached: false })).toBe(true)
		// An attached ledger owns the activation.
		expect(allowsBoundedObjectiveRecovery({ attached: true })).toBe(false)
		// An already-initialized TWL task must not silently fall back.
		expect(allowsBoundedObjectiveRecovery({ attached: false, expected: true })).toBe(false)
	})

	it("T9/T19 the session binding verifies through real host observations only", async () => {
		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "artifact\n")
		const binding = await openTaskWorkLedgerForSession({
			...baseOptions,
			sessionsDir,
			enabled: true,
			items: [{ itemId: "i1", title: "gather evidence", dependencies: [] }],
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		try {
			// An item with no evidence references cannot be machine-verified: the
			// derived contract is a semantic claim and must answer `unavailable`.
			expect(binding.verificationContractFor("i1").kind).toBe("semantic_claim")
			const unavailable = await binding.verifyItem("i1")
			expect(unavailable.kind).toBe("committed")
			const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === "i1")
			expect(item?.state).toBe("awaiting_verification")
			expect(item?.receipts.at(-1)?.verdict).toBe("unavailable")

			// An item with evidence references but NO authorized condition remains
			// unverifiable: evidence references are an observation about what the
			// item mentions, not a completion condition (V1). Attaching a real,
			// resolvable artifact must never manufacture a pass.
			await binding.coordinator.observeProgress("i1", [reportPath], true)
			expect(binding.verificationContractFor("i1").kind).toBe("semantic_claim")
			await binding.coordinator.selectItem("i1")
			const second = await binding.verifyItem("i1")
			expect(second.kind).toBe("committed")
			const after = binding.coordinator.model().items.find((candidate) => candidate.itemId === "i1")
			expect(after?.state).toBe("awaiting_verification")
			expect(after?.receipts.at(-1)?.verdict).toBe("unavailable")
		} finally {
			binding.dispose()
		}
	})
})

// ---------------------------------------------------------------------------
// AMENDMENT-01 (W1/W8) — RED discriminators against the unchanged surfaces
// ---------------------------------------------------------------------------

interface MemoryStore extends TWLSnapshotStore {
	readonly durable: TWLSnapshotJson | null
	readonly writeCount: number
}

/** In-memory store that can be told to fail specific write ordinals. */
function memoryStore(failWrites: number[] = []): MemoryStore {
	let durable: TWLSnapshotJson | null = null
	let writeCount = 0
	return {
		get durable() {
			return durable
		},
		get writeCount() {
			return writeCount
		},
		read: () => durable,
		write: (snapshot: TWLSnapshotJson): TWLSnapshotAck => {
			writeCount += 1
			if (failWrites.includes(writeCount)) {
				throw new Error("disk full")
			}
			durable = snapshot
			return {
				sessionId: snapshot.sessionId,
				taskId: snapshot.taskId,
				revision: snapshot.revision,
				transitionId: snapshot.lastTransitionId,
			}
		},
		hasInitializationMarker: () => durable !== null,
	}
}

describe("AMENDMENT-01 discriminators — verification authority", () => {
	it("D1/W8-1 an unmet SEMANTIC completion condition cannot be downgraded by attaching an unrelated artifact", async () => {
		// An artifact that exists and even resolves as a path — the classic
		// "attach an unrelated existing file" move.
		const unrelated = join(sessionsDir, "unrelated.md")
		writeFileSync(unrelated, "nothing to do with the completion condition\n")

		const binding = await openTaskWorkLedgerForSession({
			sessionId: "d1-session",
			taskId: "d1-task",
			objective: "produce a falsification report",
			completionCondition: "report exists with a 10-row matrix",
			sessionsDir,
			enabled: true,
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		try {
			const root = binding.coordinator.model().items.find((item) => item.itemId === "root")
			expect(root?.verificationCondition).toBe("report exists with a 10-row matrix")

			// Attaching the unrelated file must NOT change the contract.
			expect((await binding.coordinator.observeProgress("root", [unrelated], true)).kind).toBe("committed")
			const contract = binding.verificationContractFor("root")
			expect(contract.kind).toBe("semantic_claim")

			await binding.coordinator.selectItem("root")
			const outcome = await binding.verifyItem("root")
			expect(outcome.kind).toBe("committed")
			const after = binding.coordinator.model().items.find((item) => item.itemId === "root")
			expect(after?.state).not.toBe("verified")
			expect(after?.receipts.at(-1)?.verdict).toBe("unavailable")
			expect(after?.conditionId).toBe("cond:report exists with a 10-row matrix")
		} finally {
			binding.dispose()
		}
	})

	it("D1/W8-2 a machine-checkable AUTHORIZED condition is what positive verification satisfies", async () => {
		const report = join(sessionsDir, "report.md")
		writeFileSync(report, "| R1 | ok |\n| R2 | ok |\n")
		const binding = await openTaskWorkLedgerForSession({
			sessionId: "d1b-session",
			taskId: "d1b-task",
			objective: "produce a falsification report",
			completionCondition: `structure:${report}:| R1 || R2 |`,
			sessionsDir,
			// The fixture's sessions dir is the authorized observation boundary.
			workspaceRoots: [sessionsDir],
			enabled: true,
		})
		expect(binding).not.toBeNull()
		if (!binding) return
		try {
			expect(binding.verificationContractFor("root").kind).toBe("artifact_structure")
			await binding.coordinator.selectItem("root")
			expect((await binding.verifyItem("root")).kind).toBe("committed")
			const after = binding.coordinator.model().items.find((item) => item.itemId === "root")
			expect(after?.state).toBe("verified")
			expect(after?.receipts.at(-1)?.conditionId).toBe(`cond:structure:${report}:| R1 || R2 |`)
		} finally {
			binding.dispose()
		}
	})

	it("W8-3 wrong-condition and wrong-request receipts are refused by the kernel", async () => {
		const ledger = await openWithStore(memoryStore())
		try {
			expect((await ledger.selectItem("root")).kind).toBe("committed")
			expect((await ledger.requestVerification("root")).kind).toBe("committed")
			const awaited = ledger.model().items.find((item) => item.itemId === "root")
			expect(awaited?.pendingRequestRevision).not.toBeNull()

			const wrongCondition = await ledger.consumeVerification(
				"root",
				"receipt-wrong-condition",
				"host_observation",
				"verified",
				"cond:something else",
				awaited?.pendingRequestRevision ?? 0,
			)
			expect(wrongCondition.kind).toBe("refused")
			if (wrongCondition.kind === "refused") {
				expect(wrongCondition.violation).toContain("verification_condition_mismatch")
			}

			const wrongRequest = await ledger.consumeVerification(
				"root",
				"receipt-wrong-request",
				"host_observation",
				"verified",
				awaited?.conditionId ?? "",
				(awaited?.pendingRequestRevision ?? 0) + 7,
			)
			expect(wrongRequest.kind).toBe("refused")
			if (wrongRequest.kind === "refused") {
				expect(wrongRequest.violation).toContain("verification_request_mismatch")
			}

			const after = ledger.model().items.find((item) => item.itemId === "root")
			expect(after?.receipts).toHaveLength(0)
			expect(after?.state).toBe("awaiting_verification")
		} finally {
			ledger.dispose()
		}
	})
})

describe("AMENDMENT-01 discriminators — commit semantics", () => {
	it("D2/W8-4 a failed persistence does not poison the next transition, and a successful retry preserves state", async () => {
		// Write 1 = initialization. Write 2 = the select that fails.
		const store = memoryStore([2])
		const ledger = await openWithStore(store)
		try {
			const failed = await ledger.selectItem("root")
			expect(failed.kind).toBe("commit_failed")
			expect(ledger.committedRevision()).toBe(1)
			expect(ledger.needsReconciliation()).toBe(true)

			// The durable state is ambiguous: further mutation is refused rather
			// than applied from a worker that ran ahead of committed state.
			const blocked = await ledger.selectItem("root")
			expect(blocked.kind).toBe("commit_failed")
			if (blocked.kind === "commit_failed") {
				expect(blocked.cause).toContain("ambiguous")
			}

			// Reconcile: nothing landed, so the committed revision stands.
			const reconciled = await ledger.reconcile()
			expect(reconciled.kind).toBe("not_persisted")
			expect(ledger.needsReconciliation()).toBe(false)

			// The retry now proceeds correctly FROM the committed revision.
			const retried = await ledger.selectItem("root")
			expect(retried.kind).toBe("committed")
			expect(ledger.committedRevision()).toBe(2)
			expect(ledger.model().activeItemId).toBe("root")
			expect(store.durable?.revision).toBe(2)
		} finally {
			ledger.dispose()
		}
	})

	it("D2/W8-5 concurrent operations are serialized and cannot overwrite each other", async () => {
		const store = memoryStore()
		const ledger = await openWithStore(store)
		try {
			const [first, second] = await Promise.all([ledger.selectItem("root"), ledger.resume()])
			expect(first.kind).toBe("committed")
			// The second operation was evaluated against the revision the FIRST
			// one committed — never against a half-applied state.
			expect(second.kind).toBe("committed")
			expect(ledger.committedRevision()).toBe(3)
			expect(store.durable?.revision).toBe(3)
			// Both effects landed in order: select (rev 2) then resume (rev 3).
			expect(ledger.model().activeItemId).toBe("root")
		} finally {
			ledger.dispose()
		}
	})

	it("D4/W8-7 a deleted sidecar for an initialized ledger fails closed instead of re-initializing", async () => {
		const store = new SidecarTWLSnapshotStore(sessionsDir)
		const first = await openWithStore(store)
		expect(first.committedRevision()).toBe(1)
		first.dispose()

		// Simulate loss of the snapshot while the initialization marker survives.
		rmSync(twlSnapshotPath(sessionsDir, "session-1"), { force: true })

		await expect(openWithStore(new SidecarTWLSnapshotStore(sessionsDir))).rejects.toThrow(/missing|initialization marker/)
		// The lost-work path must not have created a replacement ledger.
		expect(existsSync(twlSnapshotPath(sessionsDir, "session-1"))).toBe(false)
	})

	it("W8-8 a corrupt but structurally decodable snapshot fails closed", async () => {
		const store = new SidecarTWLSnapshotStore(sessionsDir)
		const probe = await openWithStore(store)
		const snapshot = probe.model()
		probe.dispose()

		// Decodes as JSON, carries the right schema/identity, but claims a
		// revision of 0 and an item set with no root obligation.
		const corrupt = {
			...snapshot,
			revision: 0,
			items: snapshot.items.filter((item) => item.itemId !== "root"),
		}
		writeFileSync(twlSnapshotPath(sessionsDir, "session-1"), JSON.stringify(corrupt))

		await expect(openWithStore(new SidecarTWLSnapshotStore(sessionsDir))).rejects.toThrow(/invariants/)
	})
})

describe("AMENDMENT-01 discriminators — lifecycle and quantum", () => {
	it("D5/W8-11 a yield for an inactive item is refused and does not disturb the active one", async () => {
		const ledger = await openWithStore(memoryStore(), {
			items: [
				{ itemId: "i1", title: "gather evidence" },
				{ itemId: "i2", title: "answer questions" },
			],
		})
		try {
			expect((await ledger.selectItem("i1")).kind).toBe("committed")
			const refused = await ledger.yieldQuantum("i2", "yield")
			expect(refused.kind).toBe("refused")
			if (refused.kind === "refused") {
				expect(refused.violation).toContain("inactive_item_execution")
			}
			expect(ledger.model().activeItemId).toBe("i1")
		} finally {
			ledger.dispose()
		}
	})

	it("D6/W8-12 eight actual recorded rounds produce a conserved quantum expiry", async () => {
		const store = memoryStore()
		const ledger = await openWithStore(store, { items: [{ itemId: "i1", title: "gather evidence" }] })
		try {
			expect((await ledger.selectItem("i1")).kind).toBe("committed")
			expect((await ledger.observeProgress("i1", ["evidence:matrix"], true)).kind).toBe("committed")
			expect((await ledger.checkpoint("i1", "cp-1", "matrix assembled", ["evidence:matrix"], "verify matrix")).kind).toBe(
				"committed",
			)

			let boundaryEffect: string | undefined
			for (let round = 1; round <= 8; round += 1) {
				const outcome = await ledger.recordRound("i1", `round-${round}`)
				expect(outcome.kind === "committed" || outcome.kind === "not_persisted").toBe(true)
				if (outcome.kind === "committed") {
					boundaryEffect = outcome.effect.kind
				}
			}

			// The EIGHTH real round performed the scheduling boundary; nothing
			// explicitly called yield.
			expect(boundaryEffect).toBe("yield_to_parent")
			const item = ledger.model().items.find((candidate) => candidate.itemId === "i1")
			expect(item?.state).toBe("in_progress")
			expect(item?.checkpoint?.checkpointId).toBe("cp-1")
			expect(item?.nextAction).toBe("verify matrix")
			expect(item?.evidenceRefs).toEqual(["evidence:matrix"])
			expect(item?.chargedRoundIds).toHaveLength(8)
			expect(ledger.model().activeItemId).toBeNull()
			expect(store.durable?.revision).toBe(ledger.committedRevision())
		} finally {
			ledger.dispose()
		}
	})

	it("D13/W8-13 a duplicated round observation does not double-charge", async () => {
		const ledger = await openWithStore(memoryStore(), { items: [{ itemId: "i1", title: "gather evidence" }] })
		try {
			await ledger.selectItem("i1")
			const first = await ledger.recordRound("i1", "round-1")
			expect(first.kind).toBe("committed")
			const revisionAfterFirst = ledger.committedRevision()
			const replay = await ledger.recordRound("i1", "round-1")
			expect(replay.kind).toBe("not_persisted")
			expect(ledger.committedRevision()).toBe(revisionAfterFirst)
			const item = ledger.model().items.find((candidate) => candidate.itemId === "i1")
			expect(item?.chargedRoundIds).toEqual(["round-1"])
		} finally {
			ledger.dispose()
		}
	})

	it("D3/W8-9 a decomposed non-root parent reaches legitimate verification of its ORIGINAL condition", async () => {
		const report = join(sessionsDir, "report.md")
		writeFileSync(report, "matrix content\n")
		const ledger = await openWithStore(memoryStore(), {
			items: [{ itemId: "i1", title: "gather evidence", verificationCondition: `exists:${report}` }],
		})
		try {
			expect(
				(
					await ledger.decompose("i1", [
						{ itemId: "i1a", title: "child a", parentItemId: "i1", verificationCondition: `exists:${report}` },
						{ itemId: "i1b", title: "child b", parentItemId: "i1", verificationCondition: `exists:${report}` },
					])
				).kind,
			).toBe("committed")

			const decomposed = ledger.model().items.find((item) => item.itemId === "i1")
			expect(decomposed?.state).toBe("decomposed")

			// Children still outstanding: no verification request is legitimate.
			expect((await ledger.requestVerification("i1")).kind).toBe("refused")

			for (const child of ["i1a", "i1b"]) {
				expect((await ledger.selectItem(child)).kind).toBe("committed")
				const childOutcome = await ledger.verifyItem(child)
				expect(childOutcome.kind).toBe("committed")
			}

			// Both children resolved: the PARENT is now verifiable — and only then.
			// `verifyItem` issues the request itself, so the parent's ORIGINAL
			// condition is what the receipt answers.
			const verified = await ledger.verifyItem("i1")
			expect(verified.kind).toBe("committed")
			const parent = ledger.model().items.find((item) => item.itemId === "i1")
			expect(parent?.state).toBe("verified")
			// The parent was verified against its OWN condition, not its children.
			expect(parent?.conditionId).toBe(`cond:exists:${report}`)
		} finally {
			ledger.dispose()
		}
	})
})
