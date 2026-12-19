/**
 * ACT-CLINEMM-VTK-10-02 — L3 PRODUCTION-CONSUMER CORRESPONDENCE WITNESS.
 *
 * The SMALLEST additional production-admissible classes the ACT contract asks
 * for, driven through the REAL compiled Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`), the
 * production bridge, the production coordinator and the production durable
 * sidecar. No reducer is re-implemented and no selection guard is bypassed.
 *
 *   L3-A  multiple direct dependencies with ONE unresolved: the kernel refuses
 *         until ALL resolve (the exact ALL-quantified dependency condition).
 *   L3-B  a terminal-but-INAPPLICABLE dependency does not satisfy the
 *         dependency relation: two ledgers differing ONLY in current
 *         applicability (withdrawn through the incumbent revocation
 *         transition) — CONTROL admits, STALE refuses.
 *   L3-C  refusal precedence observable at the boundary: suspending the ledger
 *         moves the dependent's refusal from `unresolved_blockers` to
 *         `item_not_eligible`; resuming restores it.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (fixture-derived, not LIVE).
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
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "vtk10-02-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

function writeEvidence(name: string): void {
	const dir = join(sessionsDir, "evidence")
	mkdirSync(dir, { recursive: true })
	writeFileSync(join(dir, name), "artifact\n", "utf8")
}

function openLedger(items: TWLItemSpecInput[], sessionId: string) {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: "task-vtk10-02",
		objective: "VTK-10-02 production-consumer correspondence witness",
		completionCondition: "exists:evidence/final-report.md",
		roundLimit: 12,
		items,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		// The fixture's sessions dir IS the authorized observation boundary.
		verificationDeps: defaultVerificationDeps([sessionsDir]),
	})
}

function itemOf(model: TWLSnapshotJson, itemId: string) {
	return model.items.find((candidate) => candidate.itemId === itemId)
}

/**
 * The snapshot JSON type does not declare `qualificationApplicability`; the
 * committed snapshot DOES carry it (the kernel emits `applicable` /
 * `not_applicable:<reason>`). Read it through an explicit unknown cast, as the
 * incumbent applicability suites do.
 */
function applicabilityOf(model: TWLSnapshotJson, itemId: string): string {
	const item = itemOf(model, itemId) as unknown as { readonly qualificationApplicability?: unknown } | undefined
	return String(item?.qualificationApplicability ?? "absent")
}

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	expect(outcome.kind).toBe("committed")
	if (outcome.kind !== "committed") throw new Error("expected a committed outcome")
	return outcome.model
}

function refusalOf(outcome: TWLOpOutcome): string {
	expect(outcome.kind).toBe("refused")
	if (outcome.kind !== "refused") throw new Error("expected a refusal")
	return outcome.violation
}

async function settleVerified(ledger: TaskWorkLedgerCoordinator, itemId: string): Promise<void> {
	committed(await ledger.selectItem(itemId))
	committed(await ledger.requestVerification(itemId))
	const bound = itemOf(ledger.model(), itemId)
	if (!bound) throw new Error(`item not found: ${itemId}`)
	const verified = committed(
		await ledger.consumeVerification(
			itemId,
			`receipt-${itemId}`,
			"host_observation",
			"verified",
			bound.conditionId,
			bound.pendingRequestRevision ?? 0,
		),
	)
	expect(itemOf(verified, itemId)?.state).toBe("verified")
}

describe("ACT-CLINEMM-VTK-10-02 — L3 production-consumer correspondence", () => {
	it("L3-A — multiple direct dependencies with ONE unresolved: refused until ALL resolve", async () => {
		writeEvidence("dep1.txt")
		writeEvidence("dep2.txt")
		const ledger = await openLedger(
			[
				{ itemId: "dep1", title: "dependency 1", verificationCondition: "exists:evidence/dep1.txt" },
				{ itemId: "dep2", title: "dependency 2", verificationCondition: "exists:evidence/dep2.txt" },
				{ itemId: "dependent", title: "dependent obligation", dependencies: ["dep1", "dep2"] },
			],
			"session-vtk10-02-a",
		)
		try {
			await settleVerified(ledger, "dep1")
			// ONE of two direct dependencies unresolved -> the kernel refuses.
			expect(refusalOf(await ledger.selectItem("dependent"))).toContain("unresolved_blockers:dependent")
			expect(itemOf(ledger.model(), "dependent")?.state).toBe("pending")

			await settleVerified(ledger, "dep2")
			// Now BOTH are resolved -> the same candidate is admitted.
			const admitted = await ledger.selectItem("dependent")
			expect(admitted.kind).toBe("committed")
			expect(itemOf(committed(admitted), "dependent")?.state).toBe("in_progress")
		} finally {
			ledger.dispose()
		}
	})

	it("L3-B — a terminal-but-INAPPLICABLE dependency does not satisfy the dependency relation", async () => {
		writeEvidence("dep.txt")
		const items: TWLItemSpecInput[] = [
			{ itemId: "dep", title: "dependency obligation", verificationCondition: "exists:evidence/dep.txt" },
			{ itemId: "dependent", title: "dependent obligation", dependencies: ["dep"] },
		]

		// CONTROL: terminal AND applicable -> eligible.
		const applicableLedger = await openLedger(items, "session-vtk10-02-b1")
		try {
			await settleVerified(applicableLedger, "dep")
			expect(applicabilityOf(applicableLedger.model(), "dep")).toBe("applicable")
			expect((await applicableLedger.selectItem("dependent")).kind).toBe("committed")
		} finally {
			applicableLedger.dispose()
		}

		// STALE: the SAME terminal item with current applicability withdrawn ->
		// the dependency is unresolved and the dependent is refused.
		const inapplicableLedger = await openLedger(items, "session-vtk10-02-b2")
		try {
			await settleVerified(inapplicableLedger, "dep")
			committed(await inapplicableLedger.invalidateItemQualificationEvidence("dep", "requalification-required"))
			expect(itemOf(inapplicableLedger.model(), "dep")?.state).toBe("verified")
			expect(applicabilityOf(inapplicableLedger.model(), "dep")).toBe("not_applicable:requalification-required")
			expect(refusalOf(await inapplicableLedger.selectItem("dependent"))).toContain("unresolved_blockers:dependent")
			expect(itemOf(inapplicableLedger.model(), "dependent")?.state).toBe("pending")
		} finally {
			inapplicableLedger.dispose()
		}
	})

	it("L3-C — refusal precedence observable at the boundary: suspension wins over the dependency refusal label", async () => {
		const ledger = await openLedger(
			[
				{ itemId: "dep", title: "dependency obligation", verificationCondition: "exists:evidence/never.txt" },
				{ itemId: "dependent", title: "dependent obligation", dependencies: ["dep"] },
			],
			"session-vtk10-02-c",
		)
		try {
			// Dependency guard active -> UnresolvedBlockers label.
			expect(refusalOf(await ledger.selectItem("dependent"))).toContain("unresolved_blockers:dependent")

			// Suspend: the EARLIER suspension guard now wins; the boundary maps
			// it to the OTHER label (ItemNotEligible).
			committed(await ledger.suspend())
			expect(ledger.model().suspended).toBe(true)
			expect(refusalOf(await ledger.selectItem("dependent"))).toContain("item_not_eligible:dependent")

			// Resume: the dependency label returns — the distinction is causal.
			committed(await ledger.resume())
			expect(refusalOf(await ledger.selectItem("dependent"))).toContain("unresolved_blockers:dependent")
		} finally {
			ledger.dispose()
		}
	})
})
