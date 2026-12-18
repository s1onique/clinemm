/**
 * ACT-CLINEMM-VTK-08-C2 (W2) — THE DECISIVE MANDATORY-WORK AUTHORITY
 * DISCRIMINATOR.
 *
 * THE QUESTION
 * ------------
 * Can a GENUINELY OUTSTANDING, MANDATORY TWL obligation for the same TWL
 * root/task be present while the completion authority AUTHORIZES a successful
 * terminal completion? Or is that state ruled out by an actual upstream
 * authority?
 *
 * WHAT IS REAL (not substituted)
 * ------------------------------
 *   attachTaskWorkLedgerForStartedSession()  <- production identity boundary
 *     -> SidecarTWLSnapshotStore              <- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <- real commit engine
 *           -> compiled Elm kernel            <- sole transition authority
 *   taskWorkLedgerCompletionGate()            <- the REAL production gate
 *                                                installed at
 *                                                completionPolicy.completionGate
 *                                                (cline-session-factory.ts:1920)
 *   coordinator.verifyItem()                  <- the REAL host verification
 *                                                of a machine condition
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - No hand-built snapshot, no seeded item list, no UI marker.
 *   - The mandatory obligation is established by a REAL kernel transition
 *     (`proposeBreakdown`), and settled by a REAL host verification.
 *   - The gate is NOT stubbed: the production function is called directly.
 *
 * A01 — mandatory outstanding  -> the gate HOLDS (a string, never undefined).
 * A02 — matched eligible task  -> after real settlement the gate RELEASES.
 * A03 — wrong / missing oracle -> the host verification answers `unavailable`;
 *        the obligation is still mandatory outstanding and the gate still holds.
 * A04 — unrelated obligation   -> a SECOND, unrelated ledger's unsettled
 *        obligation cannot manufacture a hold in THIS ledger's gate.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "VTK-08-C2: is an outstanding mandatory obligation compatible with a released completion gate?"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "vtk08c2-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	} else {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	}
})

const ARTIFACT = "reports/vtk08c2-done.txt"

async function openLedger(sessionId: string) {
	const artifact = join(workspace, ARTIFACT)
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: `exists:${artifact}`,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)
	return { binding, artifact }
}

describe("ACT-CLINEMM-VTK-08-C2 W2 — mandatory work vs completion authority", () => {
	it("A01 — a genuinely mandatory outstanding obligation HOLDS the completion gate", async () => {
		const sessionId = "SESSION-VTK08C2-A01"
		const { binding, artifact } = await openLedger(sessionId)

		// The obligation is created by a REAL kernel transition, not seeded.
		const breakdown = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "mandatory-child",
				title: "a genuinely mandatory obligation",
				verificationCondition: `exists:${artifact}`,
			},
		])
		expect(breakdown.kind).toBe("committed")

		// It really is authoritative mandatory outstanding work.
		expect(binding.projection().mandatoryOutstanding).toContain("mandatory-child")
		expect(binding.coordinator.model().revision).toBeGreaterThan(0)

		// The REAL production completion gate is asked.
		const hold = await taskWorkLedgerCompletionHold(sessionId)
		expect(typeof hold).toBe("string")
		expect(hold ?? "").toContain("TASK WORK LEDGER")
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		// A HOLD is a string; a TERMINATION is {terminate:true}; only
		// `undefined` would be a released completion.
		expect(gate).toBeDefined()
	})

	it("A02 — the matched eligible control RELEASES the gate after real settlement", async () => {
		const sessionId = "SESSION-VTK08C2-A02"
		const { binding, artifact } = await openLedger(sessionId)

		const breakdown = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "mandatory-child",
				title: "a genuinely mandatory obligation",
				verificationCondition: `exists:${artifact}`,
			},
		])
		expect(breakdown.kind).toBe("committed")

		// Before settlement the gate HOLDS — the matched negative in the SAME
		// fixture shape.
		expect(await taskWorkLedgerCompletionHold(sessionId)).toBeDefined()

		// The MACHINE CONDITION is actually created: legitimate work is done.
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(artifact, "done\n")

		// The REAL host verification settles the obligation.
		const verifiedChild = await binding.coordinator.verifyItem("mandatory-child")
		expect(verifiedChild.kind).toBe("committed")
		const verifiedRoot = await binding.coordinator.verifyItem("root")
		expect(verifiedRoot.kind).toBe("committed")

		const model = binding.coordinator.model()
		const outstanding = model.items.filter(
			(item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn",
		)
		expect(outstanding.map((item) => item.itemId)).not.toContain("mandatory-child")
		expect(outstanding.length).toBe(0)

		// The SAME production gate now releases.
		expect(await taskWorkLedgerCompletionHold(sessionId)).toBeUndefined()
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeUndefined()
	})

	it("A03 — a missing / wrong-oracle observation cannot satisfy the obligation", async () => {
		const sessionId = "SESSION-VTK08C2-A03"
		const { binding, artifact } = await openLedger(sessionId)

		const breakdown = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "mandatory-child",
				title: "a genuinely mandatory obligation",
				verificationCondition: `exists:${artifact}`,
			},
		])
		expect(breakdown.kind).toBe("committed")

		// The artifact does NOT exist: the real host verification cannot answer
		// `verified` — it answers the bounded `unavailable`.
		const attempted = await binding.coordinator.verifyItem("mandatory-child")
		expect(attempted.kind).not.toBe("refused")
		const observation = binding.coordinator.lastItemObservation("mandatory-child")
		expect(observation?.verdict).not.toBe("verified")

		// The obligation is STILL mandatory outstanding and the gate STILL holds.
		expect(binding.projection().mandatoryOutstanding).toContain("mandatory-child")
		expect(await taskWorkLedgerCompletionGate(sessionId)).toBeDefined()
	})

	it("A04 — an unrelated ledger's outstanding obligation cannot manufacture THIS ledger's hold", async () => {
		const settledSession = "SESSION-VTK08C2-A04-SETTLED"
		const unrelatedSession = "SESSION-VTK08C2-A04-UNRELATED"

		// Ledger 1: its own mandatory work is done, and the gate releases.
		const first = await openLedger(settledSession)
		mkdirSync(join(workspace, "reports"), { recursive: true })
		writeFileSync(first.artifact, "done\n")
		const firstRoot = await first.binding.coordinator.verifyItem("root")
		expect(firstRoot.kind).toBe("committed")
		expect(await taskWorkLedgerCompletionGate(settledSession)).toBeUndefined()

		// Ledger 2: an INDEPENDENT ledger with its own outstanding mandatory work.
		const second = await openLedger(unrelatedSession)
		const breakdown = await second.binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "unrelated-child",
				title: "another ledger's obligation",
				verificationCondition: `exists:${join(workspace, "reports", "other.txt")}`,
			},
		])
		expect(breakdown.kind).toBe("committed")
		expect(second.binding.projection().mandatoryOutstanding).toContain("unrelated-child")
		expect(await taskWorkLedgerCompletionGate(unrelatedSession)).toBeDefined()

		// The FIRST ledger's released gate is NOT affected by the second
		// ledger's obligation (identity is conserved per session binding).
		expect(await taskWorkLedgerCompletionGate(settledSession)).toBeUndefined()
	})
})
