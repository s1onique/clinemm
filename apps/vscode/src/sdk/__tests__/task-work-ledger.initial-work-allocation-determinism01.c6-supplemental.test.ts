/**
 * ACT-CLINEMM-IWAD-01-C6 — ADDITIVE SUPPLEMENTAL SYNTHETIC EXPORT.
 *
 * The C5 driver executed five SYNTHETIC adversarial assertion tests but did NOT
 * export their raw inputs/outputs as rows. This additive file re-executes the
 * same synthetic identity boundary against the REAL C4 classifier
 * (`isGenuineInitialLedgerState`) and selector (`selectUniqueInitialTarget`),
 * and EXPORTS the observed rows via `IWAD_C6_SUPPLEMENTAL_OUT` for the compiled
 * oracle correspondence comparator. No C5 witness is modified; no production
 * code is modified.
 *
 * These rows are SYNTHETIC (not Elm-reachable). They are a SEPARATE declared
 * roster from the frozen 15-row measured corpus.
 */
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { resolveTaskWorkLedgerKernelPath } from "../task-work-ledger/kernel-path"
import { isGenuineInitialLedgerState, selectUniqueInitialTarget } from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = resolveTaskWorkLedgerKernelPath()
const OBJECTIVE = "IWAD-01-C6: additive supplemental synthetic identity export."
let sessionsDir = ""

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "iwad01c6-supp-"))
})
afterEach(() => {
	if (sessionsDir.length > 0) rmSync(sessionsDir, { recursive: true, force: true })
})

interface ItemProjection {
	readonly itemId: string
	readonly parentItemId: string | null
	readonly state: string
	readonly charged: number
	readonly yieldCount: number
	readonly expiryCount: number | null
	readonly renewalCount: number | null
	readonly pendingRequestRevision: number | null
	readonly dependencies: readonly string[]
	readonly blockers: readonly string[]
	readonly createdRevision: number
	readonly updatedRevision: number
}
interface SnapshotProjection {
	readonly sessionId: string
	readonly taskId: string
	readonly revision: number
	readonly statusKind: string
	readonly suspended: boolean
	readonly activeItemId: string | null
	readonly roundsUsed: number
	readonly roundLimit: number
	readonly lastTransitionId: string | null
	readonly terminalReason: string | null
	readonly completionPolicy: string
	readonly items: readonly ItemProjection[]
}
function projectItem(item: TWLSnapshotJson["items"][number]): ItemProjection {
	const raw = item as unknown as Record<string, unknown>
	return {
		itemId: item.itemId,
		parentItemId: item.parentItemId ?? null,
		state: item.state,
		charged: item.chargedRoundIds.length,
		yieldCount: item.yieldCount,
		expiryCount: typeof raw.expiryCount === "number" ? raw.expiryCount : null,
		renewalCount: typeof raw.renewalCount === "number" ? raw.renewalCount : null,
		pendingRequestRevision: item.pendingRequestRevision ?? null,
		dependencies: [...item.dependencies],
		blockers: [...item.blockers],
		createdRevision: item.createdRevision,
		updatedRevision: item.updatedRevision,
	}
}
function project(model: TWLSnapshotJson): SnapshotProjection {
	return {
		sessionId: model.sessionId,
		taskId: model.taskId,
		revision: model.revision,
		statusKind: model.status.kind,
		suspended: model.suspended,
		activeItemId: model.activeItemId,
		roundsUsed: model.quantum.roundsUsed,
		roundLimit: model.quantum.roundLimit,
		lastTransitionId: model.lastTransitionId ?? null,
		terminalReason: model.terminalReason ?? null,
		completionPolicy: model.completionPolicy,
		items: model.items.map(projectItem),
	}
}

interface ObservationRow {
	readonly rowId: string
	readonly label: string
	readonly transition: string
	readonly outcomeKind: string
	readonly violation: string | null
	readonly snapshot: SnapshotProjection
	readonly classifierGenuineInitial: boolean
	readonly selectorDecision: ReturnType<typeof selectUniqueInitialTarget>
}
const observations: ObservationRow[] = []
function observeSynthetic(rowId: string, label: string, model: TWLSnapshotJson): void {
	observations.push({
		rowId,
		label,
		transition: "synthetic_tamper",
		outcomeKind: "synthetic",
		violation: null,
		snapshot: project(model),
		classifierGenuineInitial: isGenuineInitialLedgerState(model),
		selectorDecision: selectUniqueInitialTarget(model),
	})
}
function writeIfRequested(): void {
	const out = process.env.IWAD_C6_SUPPLEMENTAL_OUT
	if (!out) return
	mkdirSync(dirname(out), { recursive: true })
	appendFileSync(out, `${JSON.stringify({ rows: observations }, null, 2)}\n`, "utf8")
}

async function realFresh(): Promise<TWLSnapshotJson> {
	const ledger = await TaskWorkLedgerCoordinator.open({
		sessionId: "session-iwad-c6",
		taskId: "task-iwad-c6",
		objective: OBJECTIVE,
		completionCondition: null,
		roundLimit: 8,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
	})
	const model = ledger.model()
	ledger.dispose()
	return model
}

describe("IWAD-01-C6 W2 — additive synthetic identity controls (exported)", () => {
	it("exports all synthetic identity variants with real C4 classifier/selector", async () => {
		const base = await realFresh()
		expect(isGenuineInitialLedgerState(base)).toBe(true)
		observeSynthetic("SYN-foreign", "foreign transition identity", {
			...base,
			lastTransitionId: "other-session:1:initialize",
		})
		const variants: Array<[string, string | null]> = [
			["SYN-null", null],
			["SYN-bare", "initialize"],
			["SYN-wrongrev", "session-iwad-c6:2:initialize"],
			["SYN-suffix", "session-iwad-c6:1:initialize:extra"],
			["SYN-restore", "session-iwad-c6:1:restore_snapshot"],
			["SYN-empty", ""],
		]
		for (const [id, value] of variants) {
			observeSynthetic(id, `identity variant ${id}`, {
				...base,
				lastTransitionId: value as string | null,
			})
		}
		const root = base.items.find((entry) => entry.itemId === "root")
		if (!root) throw new Error("expected the kernel root")
		observeSynthetic("SYN-nonroot-inprogress", "non-root in_progress item", {
			...base,
			items: [...base.items, { ...root, itemId: "spec-x", parentItemId: "root", state: "in_progress" }],
		})
		observeSynthetic("SYN-duplicate-root", "two root identities", {
			...base,
			items: [...base.items, { ...root }],
		})
		observeSynthetic("SYN-tampered-session", "tampered sessionId", {
			...base,
			sessionId: "attacker-session",
		})
		for (const row of observations) {
			expect(row.classifierGenuineInitial).toBe(false)
		}
	})
})

afterAll(() => {
	writeIfRequested()
})
