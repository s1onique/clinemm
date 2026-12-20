/**
 * ACT-CLINEMM-VE-BRQ-04-B-C3 — W3 EXECUTABLE AUTHORITY CONSERVATION (R06-R08).
 *
 * ISOLATED LOCAL SYNTHETIC fixtures — no real user data, no host-issued BRQ
 * credit, no live relative settlement. The production ingress stays CLOSED
 * (R08): these witnesses never open it and never activate a feature.
 *
 *   R06  actual progress / ledger-suffix / terminal-telemetry projections over
 *        relative-capable ledger state: a relative-Verified obligation counts
 *        as a settled obligation UNDER ITS OWN CRITERION and is never shown or
 *        credited as an absolute PASS or as executable qualification. The
 *        all-absolute control is preserved.
 *   R07  the ACTUAL durable adoption route (sidecar -> snapshotValid -> kernel
 *        `restore_snapshot` -> coordinator) reads a valid isolated v4 relative
 *        historical fixture and conserves its historic binding with NO new
 *        receipt, credit, work settlement or qualification authority; the
 *        adjacent legacy v3 absolute recovery control is preserved.
 *   R08  default-off host ingress: the compiled kernel's production
 *        initialization/breakdown decoder refuses a baseline-relative criterion
 *        while the ordinary absolute ingress still initializes and breaks down.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { snapshotValid } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import { loadTaskWorkLedgerKernel, type TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { renderLedgerSuffix } from "../task-work-ledger/projection"
import { deriveTwlProgress } from "../task-work-ledger/progress-projection"
import { SidecarTWLSnapshotStore, twlSnapshotPath } from "../task-work-ledger/snapshot-store"
import { resolveTerminalTelemetryAvailability } from "../task-work-ledger/terminal-telemetry-report"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))

let sessionsDir: string

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-brq04bc3-conservation-"))
})

afterEach(() => {
	rmSync(sessionsDir, { recursive: true, force: true })
})

const SESSION = "session-1"
const TASK = "task-1"

function binding(sessionId: string, taskId: string) {
	return {
		taskId,
		sessionId,
		itemId: "i1",
		conditionId: "cond:condition for i1",
		requestRevision: 3,
		candidateIdentity: "candidate:sha256:aaaa",
		baselineIdentity: "baseline:sha256:bbbb",
		comparisonEpoch: 1,
		comparisonRevision: 1,
		evaluationOccurrenceId: "eval-occ-1",
		policyRevision: "policy:1",
		assuranceClass: "host_verification",
	}
}

/** A complete, VALID v4 relative-capable historical snapshot (READ-ONLY fixture). */
function validRelativeV4(sessionId = SESSION, taskId = TASK): TWLSnapshotJson {
	return {
		schemaVersion: 4,
		sessionId,
		taskId,
		revision: 4,
		status: { kind: "initialized" },
		parent: { objective: "brq04bc3 recovery fixture", completionCondition: "condition for root" },
		items: [
			{
				itemId: "root",
				parentItemId: null,
				title: "brq04bc3 recovery fixture",
				state: "in_progress",
				dependencies: [],
				blockers: [],
				evidenceRefs: [],
				checkpoint: null,
				nextAction: null,
				verificationCondition: "condition for root",
				conditionId: "cond:condition for root",
				pendingRequestRevision: null,
				receipts: [],
				assuranceRequirement: "host_verification",
				criterion: "absolute",
				attestations: [],
				childItemIds: [],
				withdrawalReason: null,
				yieldCount: 0,
				chargedRoundIds: [],
				createdRevision: 1,
				updatedRevision: 1,
				expiryCount: 0,
				renewalCount: 0,
				renewalPending: false,
				qualificationApplicability: "applicable",
			},
			{
				itemId: "i1",
				parentItemId: null,
				title: "work i1",
				state: "verified",
				dependencies: [],
				blockers: [],
				evidenceRefs: [],
				checkpoint: null,
				nextAction: null,
				verificationCondition: "condition for i1",
				conditionId: "cond:condition for i1",
				pendingRequestRevision: null,
				receipts: [
					{
						receiptId: "r-rel",
						itemId: "i1",
						source: "host_observation",
						verdict: "verified",
						revision: 4,
						conditionId: "cond:condition for i1",
						requestRevision: 3,
						criterion: "baseline_relative",
						relativeResult: "pass",
						relativeBinding: binding(sessionId, taskId),
					},
				],
				assuranceRequirement: "host_verification",
				criterion: "baseline_relative",
				attestations: [],
				childItemIds: [],
				withdrawalReason: null,
				yieldCount: 0,
				chargedRoundIds: [],
				createdRevision: 1,
				updatedRevision: 4,
				expiryCount: 0,
				renewalCount: 0,
				renewalPending: false,
				qualificationApplicability: "applicable",
			},
		],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: `${sessionId}:4:consume_verification`,
		terminalReason: null,
		completionPolicy: "host_verification_only",
		qualificationRequirement: "none",
		qualificationEvidence: null,
		qualificationAuthority: null,
		qualificationCoverage: true,
		itemAuthorityCoverage: true,
		allocationTracking: true,
		allocationHistoryComplete: true,
	} as unknown as TWLSnapshotJson
}

/** The adjacent LEGACY v3 absolute-only control (no relative state at all). */
function validLegacyV3(sessionId = SESSION, taskId = TASK): TWLSnapshotJson {
	const snapshot = validRelativeV4(sessionId, taskId) as unknown as Record<string, unknown>
	snapshot.schemaVersion = 3
	const items = snapshot.items as Array<Record<string, unknown>>
	const relativeItem = items[1] as Record<string, unknown>
	relativeItem.criterion = "absolute"
	relativeItem.receipts = [
		{
			receiptId: "r-abs",
			itemId: "i1",
			source: "host_observation",
			verdict: "verified",
			revision: 4,
			conditionId: "cond:condition for i1",
			requestRevision: 3,
			criterion: "absolute",
		},
	]
	return snapshot as unknown as TWLSnapshotJson
}

async function restoreThroughKernel(snapshot: TWLSnapshotJson) {
	const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
	return kernel.apply({ tag: "restore_snapshot", snapshot }, null)
}

describe("ACT-CLINEMM-VE-BRQ-04-B-C3 — R06 typed projections conserve criterion", () => {
	test("R06: a relative-Verified obligation is settled under its own criterion, never an absolute pass", async () => {
		const snapshot = validRelativeV4()
		expect(snapshotValid(snapshot)).toBe(true)
		const step = await restoreThroughKernel(snapshot)
		expect(step.refused).toBeUndefined()

		// The typed criterion / result / occurrence identity survives into the
		// projected committed state that every projection consumes.
		const item = step.model.items.find((candidate) => candidate.itemId === "i1")
		const receipt = item?.receipts[0]
		expect(item?.criterion).toBe("baseline_relative")
		expect(receipt?.criterion).toBe("baseline_relative")
		expect(receipt?.relativeResult).toBe("pass")
		expect(receipt?.relativeBinding?.comparisonRevision).toBe(1)
		expect(receipt?.relativeBinding?.evaluationOccurrenceId).toBe("eval-occ-1")

		// PROGRESS PROJECTION: the relative-Verified obligation counts as settled.
		const progress = deriveTwlProgress(step.projection)
		expect(progress.authority).toBe("available")
		expect(progress.obligations.verified).toEqual({ status: "known", value: 1 })
		expect(progress.obligations.settled).toEqual({ status: "known", value: 1 })
		expect(progress.anomalies).toEqual([])

		// LEDGER SUFFIX: reports the settled count of the ledger; it carries no
		// independent absolute-PASS claim.
		const suffix = renderLedgerSuffix(step.projection)
		expect(suffix).toContain("verified=1")
		expect(suffix).not.toMatch(/\bPASS\b/)
		expect(suffix).not.toMatch(/absolute/i)

		// TERMINAL TELEMETRY: projects the validated committed state and keeps
		// the qualification dimension separate from the settled count.
		const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot: step.model })
		expect(availability.kind).toBe("available")
		if (availability.kind === "available") {
			expect(availability.projection.obligations.verified).toBe(1)
			expect(availability.projection.obligations.settled).toBe(1)
			expect(availability.projection.receiptsByVerdict.verified).toBe(1)
			expect(availability.projection.qualification.status).toBe("not_required")
			expect(availability.projection.schemaVersion).toBe(4)
		}
	})

	test("R06: the incumbent all-absolute control projects identically (conserved)", async () => {
		const legacy = validLegacyV3()
		expect(snapshotValid(legacy)).toBe(true)
		const step = await restoreThroughKernel(legacy)
		expect(step.refused).toBeUndefined()
		const item = step.model.items.find((candidate) => candidate.itemId === "i1")
		expect(item?.criterion).toBe("absolute")
		expect(item?.receipts[0]?.criterion).toBe("absolute")
		// The codec emits `null` for an absent optional relative result/binding:
		// a legacy absolute receipt carries NO relative meaning at all.
		expect(item?.receipts[0]?.relativeResult ?? null).toBeNull()
		expect(item?.receipts[0]?.relativeBinding ?? null).toBeNull()

		const progress = deriveTwlProgress(step.projection)
		expect(progress.obligations.verified).toEqual({ status: "known", value: 1 })
		expect(progress.anomalies).toEqual([])

		const availability = resolveTerminalTelemetryAvailability({ enabled: true, snapshot: step.model })
		expect(availability.kind).toBe("available")
		if (availability.kind === "available") {
			expect(availability.projection.obligations.verified).toBe(1)
			expect(availability.projection.qualification.status).toBe("not_required")
		}
	})
})

describe("ACT-CLINEMM-VE-BRQ-04-B-C3 — R07 durable adoption conserves history, mints no authority", () => {
	function writeSidecar(snapshot: TWLSnapshotJson) {
		writeFileSync(twlSnapshotPath(sessionsDir, snapshot.sessionId), JSON.stringify(snapshot))
	}

	function openRestored(snapshot: TWLSnapshotJson) {
		return TaskWorkLedgerCoordinator.open({
			sessionId: snapshot.sessionId,
			taskId: snapshot.taskId,
			objective: "brq04bc3 recovery",
			completionCondition: "condition for root",
			roundLimit: 8,
			items: [],
			kernelPath: KERNEL_PATH,
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
	}

	test("R07: the durable sidecar reader adopts a valid v4 relative snapshot (incumbent [2,3] reader refused it)", () => {
		const snapshot = validRelativeV4()
		expect(snapshotValid(snapshot)).toBe(true)
		writeSidecar(snapshot)
		const store = new SidecarTWLSnapshotStore(sessionsDir)
		// RED before the C3 repair: `unsupported ledger schemaVersion 4`.
		const read = store.read(SESSION)
		expect(read).not.toBeNull()
		expect(read?.schemaVersion).toBe(4)
		const item = (read?.items ?? []).find((candidate) => candidate.itemId === "i1")
		expect(item?.receipts[0]?.criterion).toBe("baseline_relative")
		expect(item?.receipts[0]?.relativeBinding?.comparisonRevision).toBe(1)
		expect(item?.receipts[0]?.relativeBinding?.evaluationOccurrenceId).toBe("eval-occ-1")
	})

	test("R07: recovery of a valid v4 relative fixture mints no new receipt, credit, settlement or authority", async () => {
		const snapshot = validRelativeV4()
		writeSidecar(snapshot)
		const coordinator = await openRestored(snapshot)
		expect(coordinator.restored).toBe(true)
		const model = coordinator.model()
		// Historical identity is conserved exactly; the load-time restore does not
		// advance the durable revision.
		expect(model.revision).toBe(4)
		expect(model.schemaVersion).toBe(4)
		const item = model.items.find((candidate) => candidate.itemId === "i1")
		expect(item?.state).toBe("verified")
		expect(item?.receipts).toHaveLength(1)
		expect(item?.receipts[0]?.criterion).toBe("baseline_relative")
		expect(item?.receipts[0]?.relativeResult).toBe("pass")
		expect(item?.receipts[0]?.relativeBinding).toEqual(binding(SESSION, TASK))
		// No qualification authority is resurrected by the historical read.
		expect(model.qualificationAuthority).toBeNull()
		// No new settlement was attributed to the recovery: the parent obligation
		// is still outstanding and the ledger is not terminal.
		const root = model.items.find((candidate) => candidate.itemId === "root")
		expect(root?.state).toBe("in_progress")
		expect(root?.receipts).toHaveLength(0)
		expect(model.terminalReason).toBeNull()
		expect(snapshotValid(model)).toBe(true)
	})

	test("R07: the adjacent legacy v3 absolute recovery control restores identically", async () => {
		const legacy = validLegacyV3()
		expect(snapshotValid(legacy)).toBe(true)
		writeSidecar(legacy)
		const coordinator = await openRestored(legacy)
		expect(coordinator.restored).toBe(true)
		const model = coordinator.model()
		expect(model.revision).toBe(4)
		expect(model.schemaVersion).toBe(3)
		const item = model.items.find((candidate) => candidate.itemId === "i1")
		expect(item?.receipts).toHaveLength(1)
		expect(item?.receipts[0]?.criterion).toBe("absolute")
		expect(model.qualificationAuthority).toBeNull()
		expect(snapshotValid(model)).toBe(true)
	})
})

describe("ACT-CLINEMM-VE-BRQ-04-B-C3 — R08 default-off host ingress", () => {
	function wireItem(overrides: Record<string, unknown> = {}) {
		return {
			itemId: "i1",
			title: "work i1",
			dependencies: [],
			verificationCondition: "condition for i1",
			assuranceRequirement: "host_verification",
			...overrides,
		}
	}

	function initializePayload(items: Array<Record<string, unknown>>) {
		return {
			tag: "initialize",
			sessionId: SESSION,
			taskId: TASK,
			objective: "brq04bc3 ingress",
			completionCondition: "condition for root",
			roundLimit: 8,
			items,
			completionPolicy: "host_verification_only",
			rootAssurance: "host_verification",
			qualificationRequirement: "none",
		}
	}

	test("R08: production initialize refuses a baseline-relative criterion (default OFF)", async () => {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		await expect(
			kernel.apply(initializePayload([wireItem({ criterion: "baseline_relative" })]), null),
		).rejects.toThrow(/baseline-relative criterion is not admitted/)
	})

	test("R08: production breakdown refuses a baseline-relative child criterion", async () => {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		const initialized = await kernel.apply(initializePayload([wireItem()]), null)
		expect(initialized.refused).toBeUndefined()
		await expect(
			kernel.apply(
				{
					tag: "propose_breakdown",
					expectRevision: initialized.model.revision,
					parentItemId: "root",
					items: [
						wireItem({
							itemId: "c1",
							title: "child c1",
							parentItemId: "root",
							verificationCondition: "condition for c1",
							criterion: "baseline_relative",
						}),
					],
				},
				initialized.model,
			),
		).rejects.toThrow(/baseline-relative criterion is not admitted/)
	})

	test("R08: ordinary absolute ingress still initializes and breaks down (conserved)", async () => {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		const initialized = await kernel.apply(
			initializePayload([
				wireItem({ criterion: "absolute" }),
				wireItem({ itemId: "i2", title: "work i2", verificationCondition: "condition for i2" }),
			]),
			null,
		)
		expect(initialized.refused).toBeUndefined()
		expect(initialized.model.schemaVersion).toBe(3)
		const item = initialized.model.items.find((candidate) => candidate.itemId === "i1")
		expect(item?.criterion).toBe("absolute")

		const broken = await kernel.apply(
			{
				tag: "propose_breakdown",
				expectRevision: initialized.model.revision,
				parentItemId: "root",
				items: [wireItem({ itemId: "c1", title: "child c1", parentItemId: "root", verificationCondition: "condition for c1" })],
			},
			initialized.model,
		)
		expect(broken.refused).toBeUndefined()
		const child = broken.model.items.find((candidate) => candidate.itemId === "c1")
		expect(child?.criterion).toBe("absolute")
	})

	test("R08: the host item-spec channel carries no criterion at all (structural ingress closure)", async () => {
		const coordinator = await TaskWorkLedgerCoordinator.open({
			sessionId: SESSION,
			taskId: TASK,
			objective: "brq04bc3 host ingress",
			completionCondition: "condition for root",
			roundLimit: 8,
			items: [
				{
					itemId: "i1",
					title: "work i1",
					verificationCondition: "condition for i1",
					// Not part of the host item-spec contract: the host wire mapping
					// forwards only its own fields, so no model/host proposal can
					// reach the kernel with a relative criterion.
					criterion: "baseline_relative",
				} as unknown as never,
			],
			kernelPath: KERNEL_PATH,
			store: new SidecarTWLSnapshotStore(sessionsDir),
			verificationDeps: defaultVerificationDeps([sessionsDir]),
		})
		const model = coordinator.model()
		const item = model.items.find((candidate) => candidate.itemId === "i1")
		expect(item?.criterion).toBe("absolute")
		expect(item?.receipts).toEqual([])
		expect(coordinator.restored).toBe(false)
	})
})




