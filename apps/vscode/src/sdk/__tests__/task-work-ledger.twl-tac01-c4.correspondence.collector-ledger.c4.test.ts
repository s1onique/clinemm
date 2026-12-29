/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (c4-correspondence) — LEDGER PUBLICATION COLLECTOR
 * for the remaining F03/F04/F06 roster rows.
 *
 * It drives the REAL compiled Elm kernel through the production bridge and
 * coordinator (`TaskWorkLedgerCoordinator.open` -> `evaluateCompletion`,
 * `verifyItem`, `cancel`) and emits publication rows for the frozen roster.
 *
 *   F03|unsettled_no_publication   root not settled  -> not_published
 *   F03|settled_publication        root verified     -> published
 *   F04|unresolved_child_blocks    child outstanding -> true (blocked)
 *   F06|stop_no_success            cancelled ledger  -> not_published
 *   F06|failure_no_success         failed verifier   -> not_published
 *   F06|success_publishes          committed gate    -> published
 *
 * No value is derived from the Dafny oracle.
 */

import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../..")
const STREAM_NAME = "production-stream-ledger.txt"
const formalDir = resolve(ROOT, "tools/formal-verification/verification")
const sha = (name: string) =>
	createHash("sha256")
		.update(readFileSync(resolve(formalDir, name)))
		.digest("hex")
const MODEL_SHA = sha("twl-tac01.task-applicability-and-conversational-completion.dfy")
const HARNESS_SHA = sha("twl-tac01.harness.dfy")
const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-tac01-c4-cor-ledger-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

type Outcome = Awaited<ReturnType<TaskWorkLedgerCoordinator["evaluateCompletion"]>>

/** "published" ONLY when the kernel authorizes parent completion. */
const showPub = (outcome: Outcome): string =>
	outcome.kind === "committed" && outcome.effect.kind === "authorize_parent_completion" ? "published" : "not_published"

let ledgerSequence = 0

function openLedger(overrides: Partial<Parameters<typeof TaskWorkLedgerCoordinator.open>[0]> = {}) {
	ledgerSequence += 1
	return TaskWorkLedgerCoordinator.open({
		// a DISTINCT occurrence per ledger: a shared session id would RESTORE the
		// previous ledger's snapshot instead of opening a fresh one.
		sessionId: `cor-ledger-session-${ledgerSequence}`,
		taskId: `cor-ledger-task-${ledgerSequence}`,
		objective: "TAC-01 C4 correspondence publication rows",
		completionCondition: "the requested answer is delivered",
		roundLimit: 8,
		items: [],
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
		...overrides,
	})
}

describe("TAC-01 C4 correspondence: ledger publication rows", () => {
	it("emits the F03/F04/F06 publication rows from the real compiled kernel", async () => {
		const rows: string[] = []

		// ---- F03|unsettled_no_publication: root NOT settled -> not published ----
		const unsettled = await openLedger()
		try {
			const outcome = await unsettled.evaluateCompletion()
			rows.push(`F03|unsettled_no_publication|${showPub(outcome)}`)
		} finally {
			unsettled.dispose()
		}

		// ---- F03|settled_publication: root VERIFIED -> published ----
		const reportPath = join(sessionsDir, "report.md")
		writeFileSync(reportPath, "| R1 | ok |\n", "utf8")
		const settled = await openLedger({ completionCondition: `exists:${reportPath}` })
		try {
			const verified = await settled.verifyItem("root")
			expect(verified.kind).toBe("committed")
			const outcome = await settled.evaluateCompletion()
			rows.push(`F03|settled_publication|${showPub(outcome)}`)
		} finally {
			settled.dispose()
		}

		// ---- F04|unresolved_child_blocks: a mandatory child is outstanding ----
		const withChild = await openLedger({ items: [{ itemId: "c1", title: "outstanding child" }] })
		try {
			const outcome = await withChild.evaluateCompletion()
			rows.push(`F04|unresolved_child_blocks|${showPub(outcome) === "published" ? "false" : "true"}`)
		} finally {
			withChild.dispose()
		}

		// ---- F06|stop_no_success: a cancelled (stopped) ledger never publishes ----
		const stopped = await openLedger()
		try {
			const cancelled = await stopped.cancel("operator_cancelled")
			expect(cancelled.kind).toBe("committed")
			const outcome = await stopped.evaluateCompletion()
			rows.push(`F06|stop_no_success|${showPub(outcome)}`)
		} finally {
			stopped.dispose()
		}

		// ---- F06|failure_no_success: an unsatisfied verifier never publishes ----
		const failingPath = join(sessionsDir, "failing.md")
		writeFileSync(failingPath, "| R1 | ok |\n", "utf8")
		const markers = Array.from({ length: 10 }, (_, index) => `| R${index + 1} | ok |`).join("|")
		const failing = await openLedger({ completionCondition: `structure:${failingPath}:${markers}` })
		try {
			await failing.verifyItem("root")
			const outcome = await failing.evaluateCompletion()
			rows.push(`F06|failure_no_success|${showPub(outcome)}`)
		} finally {
			failing.dispose()
		}

		// ---- F06|success_publishes: committed gate authorizes parent completion ----
		const success = await openLedger({ completionCondition: `exists:${reportPath}` })
		try {
			await success.verifyItem("root")
			const outcome = await success.evaluateCompletion()
			rows.push(`F06|success_publishes|${showPub(outcome)}`)
		} finally {
			success.dispose()
		}

		const stream = [`IDENTITY|model=${MODEL_SHA}|harness=${HARNESS_SHA}`, ...rows].join("\n")
		if (process.env.TWL_TAC01_STREAM_DIR) {
			writeFileSync(resolve(process.env.TWL_TAC01_STREAM_DIR, STREAM_NAME), `${stream}\n`, "utf8")
		}
		expect(rows.length).toBe(6)
	})
})
