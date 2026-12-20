/**
 * ACT-CLINEMM-TWLP-02 — W1 CAPTURE PROBE (temporary; SYNTHETIC_REAL).
 *
 * Drives the REAL production publication seam:
 *
 *   openTaskWorkLedgerBinding(...)      [REAL — attaches a ledger]
 *     -> the REAL compiled Elm kernel    [REAL — sole transition authority]
 *       -> taskWorkLedgerProgressForSession(...)  [REAL — what SdkController publishes]
 *
 * and prints the EXACT `TWLProjectionJson` and published `TwlProgress` for
 * two states:
 *
 *   CASE A — the captured incident semantic state (revision-126 shape):
 *            root in_progress, one awaiting_verification, one verified,
 *            three total, no withdrawals/omissions.
 *   CASE B — the overlap state: the same three items after the verified
 *            obligation's qualification applicability is withdrawn, so the
 *            kernel counts it in BOTH `verified` and `outstanding`.
 *
 * The printed projections are consumed verbatim by the webview render
 * witness, so the renderer is fed a real production projection rather than
 * an independently recreated fixture.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { defaultVerificationDeps } from "./host-verification"
import { disposeTaskWorkLedgerBinding, openTaskWorkLedgerBinding, taskWorkLedgerProgressForSession } from "./session-host"
import { SidecarTWLSnapshotStore } from "./snapshot-store"

let root = ""
let sessionsDir = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-twlp02-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	writeFileSync(join(workspace, "report.md"), "| R1 | ok |\n")
})

afterEach(() => {
	disposeTaskWorkLedgerBinding("session-a")
	rmSync(root, { recursive: true, force: true })
})

const structureCondition = () => `structure:${join(workspace, "report.md")}:| R1 |`

describe("ACT-CLINEMM-TWLP-02 capture probe", () => {
	it("CAPTURE: emits the real projection + published progress for CASE A and CASE B", async () => {
		const binding = await openTaskWorkLedgerBinding({
			sessionId: "session-a",
			taskId: "task-a",
			objective: "deliver the report",
			completionCondition: structureCondition(),
			roundLimit: 8,
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([workspace]),
			enabled: true,
		})
		if (!binding) throw new Error("the production seam did not attach a ledger")
		try {
			// root in_progress + two children (mirrors the incident's three items).
			await binding.coordinator.proposeBreakdown("root", [
				{ itemId: "extension-typecheck", title: "typecheck the extension" },
				{ itemId: "repository-hygiene", title: "hygiene the repository", verificationCondition: structureCondition() },
			])

			// extension-typecheck -> awaiting_verification (request only, no verdict).
			await binding.coordinator.selectItem("extension-typecheck")
			const requested = await binding.coordinator.requestVerification("extension-typecheck")

			// repository-hygiene -> verified (host observation satisfies the condition).
			await binding.coordinator.selectItem("repository-hygiene")
			const verified = await binding.coordinator.verifyItem("repository-hygiene")

			const projectionA = binding.projection()
			const progressA = taskWorkLedgerProgressForSession("session-a")

			// CASE B — withdraw the verified obligation's qualification applicability.
			const invalidated = await binding.coordinator.invalidateItemQualificationEvidence(
				"repository-hygiene",
				"local_subject_advanced",
			)

			const projectionB = binding.projection()
			const progressB = taskWorkLedgerProgressForSession("session-a")

			// ASSERT THE PRODUCTION-SEAM PRECONDITION EXISTS.
			expect(requested.kind).toBe("committed")
			expect(verified.kind).toBe("committed")
			expect(invalidated.kind).toBe("committed")

			// CASE A (captured incident shape): no overlap.
			expect(projectionA.totalCount).toBe(3)
			expect(projectionA.verifiedCount).toBe(1)
			expect(projectionA.outstandingCount).toBe(2)
			expect(progressA).toBeDefined()
			expect(progressA?.settlement.status).toBe("known")
			expect(progressA?.anomalies).toEqual([])

			// CASE B (after applicability withdrawal): the kernel counts the
			// settled-inapplicable obligation in BOTH `verified` and
			// `outstanding`, so outstanding == total == 3. This OVERLAP is the
			// condition that made the old renderer draw a phantom extra cell.
			expect(projectionB.totalCount).toBe(3)
			expect(projectionB.verifiedCount).toBe(1)
			expect(projectionB.outstandingCount).toBe(3)
			expect(progressB).toBeDefined()
			expect(progressB?.settlement.status).toBe("known")
			expect(progressB?.anomalies).toEqual([])
			const settledB = progressB?.obligations.settled
			const verifiedB = progressB?.obligations.verified
			const outstandingB = progressB?.obligations.outstanding
			expect(settledB?.status === "known" ? settledB.value : null).toBe(1)
			expect(verifiedB?.status === "known" ? verifiedB.value : null).toBe(1)
			expect(outstandingB?.status === "known" ? outstandingB.value : null).toBe(3)

			// Print the ACTUAL values so they can be bound to evidence.
			process.stdout.write(
				`\nTWLP02_CAPTURE ${JSON.stringify(
					{
						outcomes: { requested: requested.kind, verified: verified.kind, invalidated: invalidated.kind },
						projectionA,
						progressA,
						projectionB,
						progressB,
					},
					null,
					2,
				)}\nTWLP02_CAPTURE_END\n`,
			)
		} finally {
			disposeTaskWorkLedgerBinding("session-a")
		}
	})
})
