/**
 * ACT-CLINEMM-VTK-10-01 — OBLIGATION ELIGIBILITY PRODUCTION-SEAM WITNESS.
 *
 * The SMALLEST additional witnesses the reconnaissance needs, and only for the
 * classes the incumbent production-seam suite
 * (`task-work-ledger.dependency-settlement-recovery01.production-seam.test.ts`)
 * does not already cover:
 *
 *   V1/V2  accepted eligible case when the dependency is satisfied, and the
 *          ineligible READ when the very same dependency is unsatisfied — one
 *          ledger, TWO reads, only the dependency fact changes.
 *   V3     identity: an UNKNOWN obligation id is refused by the kernel with
 *          `unknown_item:<id>`; nothing is fabricated for it.
 *   V4     single-fact discrimination: the same dependent flips from refused
 *          to admitted when ONLY its dependency is dispositioned.
 *   V5     negative/control: the TypeScript eligibility PROXY
 *          (`probeTwlEligibleWork`) answers `eligible_work_exists` for a
 *          snapshot in which the kernel REFUSES the only candidate. The proxy
 *          treats a DECOMPOSED dependency as DISPOSED; the kernel's
 *          `hasTerminalDisposition` does NOT (Verified|Attested|Withdrawn).
 *          The divergence establishes that the proxy is not the authority.
 *
 * WHAT IS REAL HERE: the REAL COMPILED Elm kernel
 * (`apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`) driven through
 * the production bridge (`elm-bridge.ts`), the production coordinator
 * (`coordinator.ts`), the production host-verification binding
 * (`host-verification.ts`) and the production durable sidecar
 * (`snapshot-store.ts`). No reducer is re-implemented.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM (fixture-derived, not LIVE).
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { probeTwlEligibleWork } from "../task-work-ledger/before-tool-admission"
import type { TWLItemSpecInput, TWLOpOutcome } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "vtk10-01-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

const ITEMS: TWLItemSpecInput[] = [
	{ itemId: "dep", title: "dependency obligation", verificationCondition: "exists:evidence/dep.txt" },
	{ itemId: "dependent", title: "dependent obligation", dependencies: ["dep"] },
]

function openLedger(items: TWLItemSpecInput[] = ITEMS) {
	return TaskWorkLedgerCoordinator.open({
		sessionId: "session-vtk10-01",
		taskId: "task-vtk10-01",
		objective: "VTK-10-01 obligation eligibility production-seam witness",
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

function committed(outcome: TWLOpOutcome): TWLSnapshotJson {
	expect(outcome.kind).toBe("committed")
	if (outcome.kind !== "committed") throw new Error("expected a committed outcome")
	return outcome.model
}

describe("ACT-CLINEMM-VTK-10-01 — obligation eligibility at the real production seam", () => {
	it("V1/V2/V3/V4 — one dependency fact governs eligibility; identity is required", async () => {
		const evidenceDir = join(sessionsDir, "evidence")
		mkdirSync(evidenceDir, { recursive: true })
		writeFileSync(join(evidenceDir, "dep.txt"), "dependency artifact\n", "utf8")

		const ledger = await openLedger()
		try {
			// V2 — the dependency is NOT dispositioned yet: the dependent must be
			// refused by the KERNEL's own eligibility predicate.
			const refused = await ledger.selectItem("dependent")
			expect(refused.kind).toBe("refused")
			if (refused.kind !== "refused") throw new Error("expected a refusal")
			expect(refused.violation).toContain("unresolved_blockers:dependent")
			expect(itemOf(ledger.model(), "dependent")?.state).toBe("pending")

			// V3 — identity: an UNKNOWN obligation id is refused, never invented.
			const unknown = await ledger.selectItem("no-such-obligation")
			expect(unknown.kind).toBe("refused")
			if (unknown.kind !== "refused") throw new Error("expected a refusal")
			expect(unknown.violation).toContain("unknown_item:no-such-obligation")

			// V1 — settle the dependency through the LEGITIMATE production path
			// (select -> request verification -> consume a host-observed verdict
			// bound to the item's OWN condition identity and request revision).
			committed(await ledger.selectItem("dep"))
			committed(await ledger.requestVerification("dep"))
			const bound = itemOf(ledger.model(), "dep")
			expect(bound).toBeDefined()
			if (!bound) throw new Error("dependency not found")
			const verified = committed(
				await ledger.consumeVerification(
					"dep",
					"receipt-dep",
					"host_observation",
					"verified",
					bound.conditionId,
					bound.pendingRequestRevision ?? 0,
				),
			)
			expect(itemOf(verified, "dep")?.state).toBe("verified")

			// V4 — ONE relevant dependency fact changed (dep pending -> verified),
			// every other input held constant: the SAME dependent is now admitted.
			const admitted = await ledger.selectItem("dependent")
			expect(admitted.kind).toBe("committed")
			expect(itemOf(committed(admitted), "dependent")?.state).toBe("in_progress")
		} finally {
			ledger.dispose()
		}
	})

	it("V5 — DECOMPOSED dependency: the proxy answers eligible_work_exists while the kernel REFUSES the only candidate", async () => {
		const ledger = await openLedger([
			{ itemId: "container", title: "obligation that will be decomposed" },
			{ itemId: "dependent-on-container", title: "dependent obligation", dependencies: ["container"] },
		])
		try {
			// The container is DECOMPOSED (a non-terminal state in the kernel).
			const decomposed = committed(await ledger.decompose("container", [{ itemId: "kid", title: "child obligation" }]))
			expect(itemOf(decomposed, "container")?.state).toBe("decomposed")
			// Every OTHER item is made ineligible so the only candidate the proxy
			// can answer for is the dependent itself.
			committed(await ledger.block("kid", ["held externally"]))
			committed(await ledger.block("root", ["held externally"]))

			const model = ledger.model()

			// THE AUTHORITY: the kernel refuses the dependent, because a DECOMPOSED
			// item is not a terminal disposition (Verified|Attested|Withdrawn only).
			const selection = await ledger.selectItem("dependent-on-container")
			expect(selection.kind).toBe("refused")
			if (selection.kind !== "refused") throw new Error("expected a refusal")
			expect(selection.violation).toContain("unresolved_blockers:dependent-on-container")
			expect(itemOf(ledger.model(), "dependent-on-container")?.state).toBe("pending")

			// THE PROXY (`probeTwlEligibleWork`) does NOT decide this. Its DISPOSED
			// set includes "decomposed" (`TWL_DISPOSED_ITEM_STATES`), so it treats
			// the dependency as RESOLVED and answers that work is available — while
			// the operative authority refuses the ONLY candidate. This divergence is
			// the control: the proxy is not the eligibility authority.
			const proxy = probeTwlEligibleWork({
				items: model.items.map((item) => ({
					itemId: item.itemId,
					state: item.state,
					blockers: item.blockers,
					dependencies: item.dependencies,
					childItemIds: item.childItemIds,
				})),
				suspended: model.suspended,
			})
			expect(proxy).toBe("eligible_work_exists")
		} finally {
			ledger.dispose()
		}
	})
})
