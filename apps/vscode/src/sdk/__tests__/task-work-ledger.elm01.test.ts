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

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator, TWLIdentityError } from "../task-work-ledger/coordinator"
import { loadTaskWorkLedgerKernel, TWLKernelUnavailableError, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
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
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir))
		try {
			const verified = await ledger.verifyItem("root", { kind: "artifact_exists", path: reportPath })
			expect(verified.kind).toBe("committed")
			const root = ledger.model().items.find((candidate) => candidate.itemId === "root")
			expect(root?.state).toBe("verified")
			expect(root?.receipts.at(-1)?.source).toBe("host_observation")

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
		const ledger = await openWithStore(new SidecarTWLSnapshotStore(sessionsDir))
		try {
			const attempted = await ledger.verifyItem("root", {
				kind: "artifact_structure",
				path: reportPath,
				requiredMarkers: ["| R"],
				minMatchesPerMarker: 10,
			})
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
			const outcome = await ledger.verifyItem("root", { kind: "semantic_claim", claim: "the analysis is correct" })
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
			const refused = await ledger.consumeVerification("root", "model-says-done", "model_assertion", "verified")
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
		expect(allowsBoundedObjectiveRecovery(false)).toBe(true)
	})

	it("T12 TWL and the predecessor R2 recovery are mutually exclusive per activation", () => {
		expect(allowsBoundedObjectiveRecovery(true)).toBe(false)
		process.env.CLINEMM_TASK_WORK_LEDGER = "1"
		expect(allowsBoundedObjectiveRecovery()).toBe(false)
		process.env.CLINEMM_TASK_WORK_LEDGER = "0"
		expect(allowsBoundedObjectiveRecovery()).toBe(true)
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

			// An item with resolvable evidence references IS machine-checkable.
			// (The kernel keeps the item in `awaiting_verification` after an
			// `unavailable` verdict, so it must be explicitly re-selected before
			// another verification request — no silent re-request.)
			await binding.coordinator.observeProgress("i1", [reportPath], true)
			await binding.coordinator.selectItem("i1")
			const verified = await binding.verifyItem("i1")
			expect(verified.kind).toBe("committed")
			const after = binding.coordinator.model().items.find((candidate) => candidate.itemId === "i1")
			expect(after?.state).toBe("verified")
		} finally {
			binding.dispose()
		}
	})
})
