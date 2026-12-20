/**
 * ACT-CLINEMM-VE-BRQ-04-C2 — HOST-OWNED RELATIVE OBLIGATION ADMISSION (A01–A07).
 *
 * ISOLATED LOCAL SYNTHETIC fixtures — no real user data, no host-issued BRQ
 * credit, no relative settlement. The production ingress stays CLOSED: the
 * generic initialize/breakdown path keeps refusing a baseline-relative
 * criterion, and no model-facing tool gains an admission operation.
 *
 * A01 and A06 drive the ACTUAL production owner (TaskWorkLedgerCoordinator),
 * the REAL compiled Elm kernel (vendor/task-work-ledger.js) and the REAL v4
 * sidecar persistence/restore route. A02–A05 and A07 drive scoped positive and
 * negative fixtures at the actual enforcing boundaries (host coordinator,
 * compiled kernel, bridge capability probe, activation policy + tool schema).
 */

import { createHash } from "node:crypto"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import { getDogfoodFeatureDefinition, isDogfoodFeatureEnabled } from "../dogfood-feature-profile"
import {
	resolveBaselineRelativeAdmissionMandate,
	TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID,
} from "../task-work-ledger/activation-policy"
import { snapshotValid, TWL_CRITERION_BASELINE_RELATIVE } from "../task-work-ledger/contracts"
import { TaskWorkLedgerCoordinator } from "../task-work-ledger/coordinator"
import {
	loadTaskWorkLedgerKernel,
	TaskWorkLedgerKernel,
	TWLKernelUnavailableError,
	type TWLSnapshotJson,
} from "../task-work-ledger/elm-bridge"
import { defaultVerificationDeps } from "../task-work-ledger/host-verification"
import { TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY } from "../task-work-ledger/kernel-integrity"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { SidecarTWLSnapshotStore, twlSnapshotPath } from "../task-work-ledger/snapshot-store"

const KERNEL_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/vendor/task-work-ledger.js", import.meta.url))
const BUILD_RECORD_PATH = `${KERNEL_PATH}.build.json`
const CODEC_SOURCE_PATH = fileURLToPath(new URL("../../../elm/task-work-ledger/src/Codec.elm", import.meta.url))

const ADMISSION_ENV = "CLINEMM_TWL_BASELINE_RELATIVE_ADMISSION"
let sessionsDir: string
let previousAdmissionEnv: string | undefined

beforeEach(() => {
	sessionsDir = mkdtempSync(join(tmpdir(), "twl-brq04c2-admission-"))
	previousAdmissionEnv = process.env[ADMISSION_ENV]
	delete process.env[ADMISSION_ENV]
})

afterEach(() => {
	if (previousAdmissionEnv === undefined) delete process.env[ADMISSION_ENV]
	else process.env[ADMISSION_ENV] = previousAdmissionEnv
	rmSync(sessionsDir, { recursive: true, force: true })
})

function enableAdmissionFixture(): void {
	process.env[ADMISSION_ENV] = "1"
}

function openLedger(
	sessionId: string,
	options: { items?: Array<Record<string, unknown>>; completionCondition?: string | null } = {},
): Promise<TaskWorkLedgerCoordinator> {
	return TaskWorkLedgerCoordinator.open({
		sessionId,
		taskId: `task-${sessionId}`,
		objective: "brq04c2 host relative admission",
		completionCondition: options.completionCondition ?? "condition for root",
		roundLimit: 8,
		items: (options.items ?? []) as never,
		kernelPath: KERNEL_PATH,
		store: new SidecarTWLSnapshotStore(sessionsDir),
		verificationDeps: defaultVerificationDeps([sessionsDir]),
	})
}

function itemOf(model: TWLSnapshotJson, itemId: string): Record<string, unknown> | undefined {
	return (model.items as unknown as Array<Record<string, unknown>>).find((candidate) => candidate.itemId === itemId)
}

function wireRelativeItem(itemId: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		itemId,
		parentItemId: null,
		title: "relative obligation",
		dependencies: [],
		verificationCondition: "candidate preserves the baseline behaviour",
		nextAction: null,
		assuranceRequirement: "host_verification",
		criterion: TWL_CRITERION_BASELINE_RELATIVE,
		...overrides,
	}
}

/**
 * An ELM-PORTS-SHAPED structural stub declaring a fixed capability vocabulary.
 * Used ONLY to exercise the bridge's fail-closed capability gate for an
 * artifact that cannot declare relative admission (A02/A05); the positive
 * side always loads the REAL compiled artifact.
 */
function structuralKernelDeclaring(capabilities: string[]): TaskWorkLedgerKernel {
	let subscriber: ((value: unknown) => void) | null = null
	const model = {
		schemaVersion: 3,
		sessionId: "stub-session",
		taskId: "stub-task",
		revision: 0,
		status: { kind: "uninitialized" },
		parent: null,
		items: [],
		activeItemId: null,
		quantum: { roundsUsed: 0, roundLimit: 8 },
		suspended: false,
		lastTransitionId: null,
		terminalReason: null,
		completionPolicy: "host_verification_only",
	}
	const projection = {
		schemaVersion: 3,
		sessionId: "stub-session",
		taskId: "stub-task",
		revision: 0,
		activeObjective: null,
		verifiedCount: 0,
		attestedCount: 0,
		withdrawnCount: 0,
		decomposedCount: 0,
		totalCount: 0,
		roundsUsed: 0,
		roundLimit: 8,
		completionPolicy: "host_verification_only",
		outstandingCount: 0,
		blockedCount: 0,
		currentItem: null,
		currentCheckpoint: null,
		suspended: false,
		terminal: null,
		mandatoryOutstanding: [],
	}
	const ports = {
		inbound: {
			send: (value: unknown) => {
				const operation = value as { opId: string }
				queueMicrotask(() => {
					subscriber?.({
						kind: "state",
						opId: operation.opId,
						model,
						effect: { kind: "declared_protocol_capabilities", capabilities },
						projection,
					})
				})
			},
		},
		outbound: {
			subscribe: (callback: (value: unknown) => void) => {
				subscriber = callback
			},
		},
	}
	return new TaskWorkLedgerKernel(ports)
}

// ---------------------------------------------------------------------------
// A01 — authorized host admission commits exactly one pending relative item
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A01 host-owned pending relative obligation", () => {
	test("A01: an authorized fixture opt-in commits exactly one pending baseline-relative obligation and no credit", async () => {
		enableAdmissionFixture()
		const coordinator = await openLedger("session-brq04c2-a01")
		const before = coordinator.model()
		expect(before.revision).toBe(1)
		expect(before.schemaVersion).toBe(3)
		expect(itemOf(before, "rel-1")).toBeUndefined()

		const outcome = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "baseline-relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
			dependencies: [],
		})
		expect(outcome.kind).toBe("committed")
		if (outcome.kind !== "committed") return

		const after = outcome.model
		// BEFORE -> AFTER: exactly ONE committed item, one revision step.
		expect(after.revision).toBe(before.revision + 1)
		expect(after.items).toHaveLength(before.items.length + 1)
		const relative = itemOf(after, "rel-1")
		expect(relative).toBeDefined()
		expect(relative?.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		expect(relative?.state).toBe("pending")
		expect(relative?.parentItemId).toBe("root")
		expect(relative?.pendingRequestRevision).toBeNull()
		expect(relative?.receipts).toEqual([])
		expect(relative?.conditionId).toBe("cond:candidate preserves the baseline behaviour")
		expect(relative?.assuranceRequirement).toBe("host_verification")

		// Parent linkage and the honest absence of a verification request.
		const root = itemOf(after, "root")
		expect(root?.childItemIds).toContain("rel-1")

		// NO receipt / verification / credit / settlement anywhere.
		expect(after.items.every((item) => (item.receipts ?? []).length === 0)).toBe(true)
		expect(outcome.projection.verifiedCount).toBe(0)
		expect(outcome.settlementBefore.verifiedCount).toBe(0)
		expect(outcome.projection.attestedCount).toBe(0)
		expect(outcome.projection.terminal).toBeNull()

		// Transition identity.
		expect(outcome.effect.kind).toBe("persist_snapshot")
		if (outcome.effect.kind === "persist_snapshot") {
			expect(outcome.effect.transitionId).toBe(`session-brq04c2-a01:${after.revision}:admit_relative_obligation`)
		}
		expect(after.lastTransitionId).toBe(`session-brq04c2-a01:${after.revision}:admit_relative_obligation`)

		// The v4 snapshot is durable.
		expect(after.schemaVersion).toBe(4)
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read("session-brq04c2-a01")
		expect(durable).not.toBeNull()
		expect(itemOf(durable as TWLSnapshotJson, "rel-1")?.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		expect(JSON.stringify(durable)).toBe(JSON.stringify(after))
	})
})

function kernelAdmissionPayload(
	model: TWLSnapshotJson,
	overrides: {
		expectRevision?: number
		sessionId?: string
		taskId?: string
		parentItemId?: string
		item?: Record<string, unknown>
	} = {},
): Record<string, unknown> {
	return {
		tag: "admit_relative_obligation",
		expectRevision: overrides.expectRevision ?? model.revision,
		parentItemId: overrides.parentItemId ?? "root",
		sessionId: overrides.sessionId ?? model.sessionId,
		taskId: overrides.taskId ?? model.taskId,
		item: overrides.item ?? wireRelativeItem("rel-kernel"),
	}
}

// ---------------------------------------------------------------------------
// A02 — disabled / unsupported / generic admission have no state effect
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A02 disabled, unsupported and generic admission refuse", () => {
	test("A02: the default-OFF policy refuses admission with no state effect", async () => {
		const coordinator = await openLedger("session-brq04c2-a02-off")
		const before = coordinator.model()
		const outcome = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-off",
			title: "refused relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind !== "refused") return
		expect(outcome.violation).toBe("relative_admission_disabled")
		expect(coordinator.model().revision).toBe(before.revision)
		expect(itemOf(coordinator.model(), "rel-off")).toBeUndefined()
		expect(JSON.stringify(coordinator.model())).toBe(JSON.stringify(before))
	})

	test("A02: a kernel that cannot declare relative admission is refused (fail closed)", async () => {
		const incapable = structuralKernelDeclaring(["host_verification", "executable_verification", "semantic_attestation"])
		await expect(incapable.requireRelativeAdmissionCapability()).rejects.toBeInstanceOf(TWLKernelUnavailableError)
		await expect(incapable.requireRelativeAdmissionCapability()).rejects.toMatchObject({
			stage: "relative_admission_capability_mismatch",
		})
		expect(incapable.authoritySemantics()).not.toContain(TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY)
	})

	test("A02: generic ingress refuses a relative criterion; the absolute fixture is conserved", async () => {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		const initializePayload = (items: Array<Record<string, unknown>>) => ({
			tag: "initialize",
			sessionId: "session-brq04c2-generic",
			taskId: "task-brq04c2-generic",
			objective: "generic ingress",
			completionCondition: "condition for root",
			roundLimit: 8,
			items,
			completionPolicy: "host_verification_only",
			rootAssurance: "host_verification",
			qualificationRequirement: "none",
		})
		await expect(
			kernel.apply(
				initializePayload([
					{
						itemId: "i1",
						title: "work i1",
						verificationCondition: "cond",
						criterion: TWL_CRITERION_BASELINE_RELATIVE,
					},
				]),
				null,
			),
		).rejects.toThrow(/baseline-relative criterion is not admitted/)

		// Adjacent accepted absolute fixture.
		const initialized = await kernel.apply(
			initializePayload([{ itemId: "i1", title: "work i1", verificationCondition: "cond" }]),
			null,
		)
		expect(initialized.refused).toBeUndefined()
		expect(itemOf(initialized.model, "i1")?.criterion).toBe("absolute")

		await expect(
			kernel.apply(
				{
					tag: "propose_breakdown",
					expectRevision: initialized.model.revision,
					parentItemId: "root",
					items: [
						{
							itemId: "c1",
							title: "child c1",
							dependencies: [],
							verificationCondition: "child condition",
							criterion: TWL_CRITERION_BASELINE_RELATIVE,
						},
					],
				},
				initialized.model,
			),
		).rejects.toThrow(/baseline-relative criterion is not admitted/)

		// The host item-spec channel carries NO criterion: a smuggled one is stripped.
		const coordinator = await openLedger("session-brq04c2-generic-host")
		const committed = await coordinator.proposeBreakdown("root", [
			{
				itemId: "c1",
				title: "generic child",
				verificationCondition: "child condition",
				criterion: TWL_CRITERION_BASELINE_RELATIVE,
			} as unknown as never,
		])
		expect(committed.kind).toBe("committed")
		if (committed.kind !== "committed") return
		expect(itemOf(committed.model, "c1")?.criterion).toBe("absolute")
	})
})

// ---------------------------------------------------------------------------
// A03 — exact binding, revision and identity conservation
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A03 binding, revision and identity conservation", () => {
	test("A03: the committed obligation retains exact task/session/parent/item/condition/assurance binding", async () => {
		enableAdmissionFixture()
		const coordinator = await openLedger("session-brq04c2-a03")
		const model = coordinator.model()
		const outcome = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-bound",
			title: "bound relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
			dependencies: [],
		})
		expect(outcome.kind).toBe("committed")
		if (outcome.kind !== "committed") return
		expect(outcome.model.sessionId).toBe(model.sessionId)
		expect(outcome.model.taskId).toBe(model.taskId)
		const item = itemOf(outcome.model, "rel-bound")
		expect(item?.parentItemId).toBe("root")
		expect(item?.conditionId).toBe("cond:candidate preserves the baseline behaviour")
		expect(item?.assuranceRequirement).toBe("host_verification")
		expect(item?.dependencies).toEqual([])
		// Request identity is an honest ABSENCE until a request exists.
		expect(item?.pendingRequestRevision).toBeNull()
		expect(itemOf(outcome.model, "root")?.childItemIds).toContain("rel-bound")
	})

	test("A03: stale revision, foreign session/task and unknown parent refuse in the real compiled kernel", async () => {
		enableAdmissionFixture()
		const coordinator = await openLedger("session-brq04c2-a03-neg")
		const base = coordinator.model()
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)

		const stale = await kernel.apply(kernelAdmissionPayload(base, { expectRevision: base.revision - 1 }), base)
		expect(stale.refused).toBe("stale_revision:0:1")

		const foreignSession = await kernel.apply(kernelAdmissionPayload(base, { sessionId: "other-session" }), base)
		expect(foreignSession.refused).toBe("session_mismatch:other-session:session-brq04c2-a03-neg")

		const foreignTask = await kernel.apply(kernelAdmissionPayload(base, { taskId: "other-task" }), base)
		expect(foreignTask.refused).toBe("task_mismatch:other-task:task-session-brq04c2-a03-neg")

		const unknownParent = await kernel.apply(kernelAdmissionPayload(base, { parentItemId: "ghost" }), base)
		expect(unknownParent.refused).toBe("unknown_item:ghost")

		const wrongCriterion = await kernel.apply(
			kernelAdmissionPayload(base, { item: wireRelativeItem("rel-wrong", { criterion: "absolute" }) }),
			base,
		)
		expect(wrongCriterion.refused).toBe("relative_admission_requires_relative_criterion:rel-wrong")
	})

	test("A03: duplicate and disposed-scope admission preserve incumbent semantics with no extra item", async () => {
		enableAdmissionFixture()
		const coordinator = await openLedger("session-brq04c2-a03-dup")
		const first = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "first relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(first.kind).toBe("committed")
		if (first.kind !== "committed") return
		const committed = first.model

		// Duplicate identity: incumbent duplicate_item_id refusal, no extra item.
		const duplicate = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "duplicate relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour differently",
		})
		expect(duplicate.kind).toBe("refused")
		if (duplicate.kind !== "refused") return
		expect(duplicate.violation).toContain("duplicate_item_id")
		expect(coordinator.model().revision).toBe(committed.revision)
		expect(coordinator.model().items).toHaveLength(committed.items.length)

		// Disposed parent scope: withdraw the parent, then admit under it.
		const withdrawn = await coordinator.withdraw("root", "scope closed for admission")
		expect(withdrawn.kind).toBe("committed")
		const underWithdrawn = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-after-withdraw",
			title: "relative obligation under disposed parent",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(underWithdrawn.kind).toBe("refused")
		if (underWithdrawn.kind !== "refused") return
		expect(underWithdrawn.violation).toContain("implicit_scope_expansion")
		expect(itemOf(coordinator.model(), "rel-after-withdraw")).toBeUndefined()
	})
})

// ---------------------------------------------------------------------------
// A04 — absolute non-interference and no relative credit
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A04 absolute non-interference and no credit", () => {
	test("A04: an incumbent absolute obligation cannot be converted into relative", async () => {
		enableAdmissionFixture()
		const coordinator = await openLedger("session-brq04c2-a04-abs", {
			items: [{ itemId: "abs-1", title: "absolute work", verificationCondition: "absolute condition" }],
		})
		const before = coordinator.model()
		expect(itemOf(before, "abs-1")?.criterion).toBe("absolute")
		const outcome = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "abs-1",
			title: "attempted conversion",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind !== "refused") return
		expect(outcome.violation).toContain("duplicate_item_id")
		expect(itemOf(coordinator.model(), "abs-1")?.criterion).toBe("absolute")
		expect(coordinator.model().revision).toBe(before.revision)
	})

	test("A04: relative admission satisfies no absolute verification and gains no relative receipt", async () => {
		enableAdmissionFixture()
		const coordinator = await openLedger("session-brq04c2-a04-nocredit")
		const admitted = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(admitted.kind).toBe("committed")
		if (admitted.kind !== "committed") return
		expect(admitted.projection.verifiedCount).toBe(0)
		expect(itemOf(admitted.model, "root")?.state).not.toBe("verified")

		// The generic verification path cannot settle a relative item with an
		// absolute (default) criterion receipt.
		const requested = await coordinator.requestVerification("rel-1")
		expect(requested.kind).toBe("committed")
		if (requested.kind !== "committed") return
		const requestedItem = itemOf(requested.model, "rel-1")
		expect(requestedItem?.state).toBe("awaiting_verification")
		const denied = await coordinator.consumeVerification(
			"rel-1",
			"receipt-generic-absolute",
			"host_observation",
			"verified",
			String(requestedItem?.conditionId),
			Number(requestedItem?.pendingRequestRevision),
		)
		expect(denied.kind).toBe("refused")
		if (denied.kind !== "refused") return
		expect(denied.violation).toContain("verification_criterion_mismatch")
		expect(itemOf(coordinator.model(), "rel-1")?.receipts).toEqual([])
		expect(coordinator.model().revision).toBe(requested.model.revision)
	})

	test("A04: the legacy absolute positive control still settles normally", async () => {
		const coordinator = await openLedger("session-brq04c2-a04-absolute-control", {
			items: [{ itemId: "abs-1", title: "absolute work", verificationCondition: "absolute condition" }],
		})
		const selected = await coordinator.selectItem("abs-1")
		expect(selected.kind).toBe("committed")
		const requested = await coordinator.requestVerification("abs-1")
		expect(requested.kind).toBe("committed")
		if (requested.kind !== "committed") return
		const requestedItem = itemOf(requested.model, "abs-1")
		const settled = await coordinator.consumeVerification(
			"abs-1",
			"receipt-absolute",
			"host_observation",
			"verified",
			String(requestedItem?.conditionId),
			Number(requestedItem?.pendingRequestRevision),
		)
		expect(settled.kind).toBe("committed")
		if (settled.kind !== "committed") return
		expect(itemOf(settled.model, "abs-1")?.state).toBe("verified")
		expect(settled.projection.verifiedCount).toBe(1)
		const settledItem = itemOf(settled.model, "abs-1") as { receipts?: Array<{ criterion?: string }> } | undefined
		expect(settledItem?.receipts?.[0]?.criterion).toBe("absolute")
		expect(settled.model.schemaVersion).toBe(3)
	})
})

// ---------------------------------------------------------------------------
// A05 — protocol capability and artifact/source binding
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A05 capability and artifact binding", () => {
	test("A05: the supported rebuilt artifact declares relative admission; source binding is intact", async () => {
		const kernel = loadTaskWorkLedgerKernel(KERNEL_PATH)
		const capabilities = await kernel.probeAuthorityCapabilities()
		expect(capabilities).toContain(TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY)
		for (const incumbent of ["host_verification", "executable_verification", "semantic_attestation"]) {
			expect(capabilities).toContain(incumbent)
		}
		await expect(kernel.requireRelativeAdmissionCapability()).resolves.toContain(
			TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY,
		)

		const record = JSON.parse(readFileSync(BUILD_RECORD_PATH, "utf8")) as {
			artifactDigest: string
			materialInputs: Array<{ path: string; digest: string }>
		}
		const artifactDigest = `sha256:${createHash("sha256").update(readFileSync(KERNEL_PATH)).digest("hex")}`
		expect(record.artifactDigest).toBe(artifactDigest)
		const codecInput = record.materialInputs.find((input) => input.path === "src/Codec.elm")
		const codecDigest = `sha256:${createHash("sha256").update(readFileSync(CODEC_SOURCE_PATH)).digest("hex")}`
		expect(codecInput?.digest).toBe(codecDigest)
	})

	test("A05: an artifact that cannot declare relative admission is treated as incapable", async () => {
		// Structural bridge witness: the capability gate is fail-closed.
		const incapable = structuralKernelDeclaring(["host_verification", "executable_verification", "semantic_attestation"])
		await expect(incapable.requireRelativeAdmissionCapability()).rejects.toMatchObject({
			stage: "relative_admission_capability_mismatch",
		})
		expect(incapable.authoritySemantics()).not.toContain(TWL_KERNEL_REQUIRED_RELATIVE_ADMISSION_CAPABILITY)

		// A staged artifact whose provenance declares a foreign protocol is
		// refused by the SAME loader before it can be treated as capable.
		const stagedDir = join(sessionsDir, "runtime-assets")
		mkdirSync(stagedDir, { recursive: true })
		const staged = join(stagedDir, "task-work-ledger.js")
		copyFileSync(KERNEL_PATH, staged)
		copyFileSync(`${KERNEL_PATH}.sha256`, `${staged}.sha256`)
		const provenance = JSON.parse(readFileSync(BUILD_RECORD_PATH, "utf8")) as Record<string, unknown>
		provenance.protocolCompatibility = "clinemm.task-work-ledger.protocol.v99"
		writeFileSync(`${staged}.build.json`, JSON.stringify(provenance), "utf8")
		expect(() => loadTaskWorkLedgerKernel(staged, { consumer: "installed" })).toThrow(/protocol_compatibility_mismatch/)
	})
})

// ---------------------------------------------------------------------------
// A06 — actual v4 persistence/restore round-trip and legacy conservation
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A06 v4 round-trip and legacy conservation", () => {
	test("A06: the emitted snapshot is v4 and the durable route restores the pending relative item", async () => {
		enableAdmissionFixture()
		const sessionId = "session-brq04c2-a06"
		const coordinator = await openLedger(sessionId)
		const outcome = await coordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(outcome.kind).toBe("committed")
		if (outcome.kind !== "committed") return
		const emitted = outcome.model
		expect(emitted.schemaVersion).toBe(4)
		expect(snapshotValid(emitted)).toBe(true)
		expect(itemOf(emitted, "rel-1")?.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)

		const onDisk = JSON.parse(readFileSync(twlSnapshotPath(sessionsDir, sessionId), "utf8")) as TWLSnapshotJson
		expect(onDisk.schemaVersion).toBe(4)
		coordinator.dispose()

		// Real restore: a NEW coordinator reads the durable snapshot, the compiled
		// kernel restores it, and the pending relative identity survives unchanged.
		const restored = await openLedger(sessionId)
		expect(restored.restored).toBe(true)
		const restoredModel = restored.model()
		expect(restoredModel.schemaVersion).toBe(4)
		expect(restoredModel.revision).toBe(emitted.revision)
		const item = itemOf(restoredModel, "rel-1")
		expect(item?.criterion).toBe(TWL_CRITERION_BASELINE_RELATIVE)
		expect(item?.state).toBe("pending")
		expect(item?.pendingRequestRevision).toBeNull()
		expect(item?.receipts).toEqual([])
		expect(item?.conditionId).toBe("cond:candidate preserves the baseline behaviour")
		expect(item?.parentItemId).toBe("root")
		// No new receipt or authority on restore.
		expect(restored.operatorProjection().verifiedCount).toBe(0)
		expect(restoredModel.items.every((candidate) => (candidate.receipts ?? []).length === 0)).toBe(true)
	})

	test("A06: legacy v3 absolute control is conserved and the v4 barrier still refuses relative state under v3", async () => {
		const coordinator = await openLedger("session-brq04c2-a06-legacy", {
			items: [{ itemId: "abs-1", title: "absolute work", verificationCondition: "absolute condition" }],
		})
		const model = coordinator.model()
		expect(model.schemaVersion).toBe(3)
		expect(snapshotValid(model)).toBe(true)
		coordinator.dispose()
		const restored = await openLedger("session-brq04c2-a06-legacy")
		expect(restored.restored).toBe(true)
		expect(restored.model().schemaVersion).toBe(3)

		enableAdmissionFixture()
		const relativeCoordinator = await openLedger("session-brq04c2-a06-barrier")
		const admitted = await relativeCoordinator.admitBaselineRelativeObligation("root", {
			itemId: "rel-1",
			title: "relative obligation",
			verificationCondition: "candidate preserves the baseline behaviour",
		})
		expect(admitted.kind).toBe("committed")
		if (admitted.kind !== "committed") return
		const downgraded = JSON.parse(JSON.stringify(admitted.model)) as TWLSnapshotJson
		downgraded.schemaVersion = 3
		expect(snapshotValid(downgraded)).toBe(false)
	})
})

// ---------------------------------------------------------------------------
// A07 — defaults OFF in every profile and no public model-facing ingress
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-VE-BRQ-04-C2 — A07 profile defaults and ingress", () => {
	test("A07: dogfood default ON (C3-C2 promotion); stable/default/unset OFF; explicit override wins in either direction", () => {
		// ACT-CLINEMM-VE-BRQ-04-C3-C2 W3: after the composed settlement source
		// qualification closed (D1), the DOGFOOD-only default is restored through
		// the incumbent registry. Stable, default, unset and other profiles stay
		// OFF; an explicit override wins in either direction.
		expect(resolveBaselineRelativeAdmissionMandate({}).enabled).toBe(false)
		expect(resolveBaselineRelativeAdmissionMandate({}).authority).toBe("SDK_DEFAULT")
		expect(resolveBaselineRelativeAdmissionMandate({ CLINEMM_RUNTIME_PROFILE: "stable" }).enabled).toBe(false)

		// DOGFOOD DEFAULT ON, without any explicit operator enable.
		const dogfood = resolveBaselineRelativeAdmissionMandate({ CLINEMM_RUNTIME_PROFILE: "dogfood" })
		expect(dogfood.enabled).toBe(true)
		expect(dogfood.authority).toBe("DOGFOOD_PROFILE_DEFAULT")
		// default / unset / other profiles stay OFF.
		for (const profile of [undefined, "default", "other-profile"]) {
			const env = profile === undefined ? {} : { CLINEMM_RUNTIME_PROFILE: profile }
			expect(resolveBaselineRelativeAdmissionMandate(env).enabled).toBe(false)
			expect(resolveBaselineRelativeAdmissionMandate(env).authority).toBe("SDK_DEFAULT")
		}

		const definition = getDogfoodFeatureDefinition(TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID as never)
		expect(definition).toBeDefined()
		expect(definition?.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(definition?.stableDefault).toBe(false)
		expect(definition?.dogfoodDefault).toBe(true)
		expect(isDogfoodFeatureEnabled(TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID as never, {}, "dogfood")).toBe(true)
		expect(isDogfoodFeatureEnabled(TWL_BASELINE_RELATIVE_ADMISSION_FEATURE_ID as never, {}, "stable")).toBe(false)

		const explicit = resolveBaselineRelativeAdmissionMandate({ [ADMISSION_ENV]: "1" })
		expect(explicit.enabled).toBe(true)
		expect(explicit.authority).toBe("EXPLICIT_ENVIRONMENT_OVERRIDE")
		expect(
			resolveBaselineRelativeAdmissionMandate({ CLINEMM_RUNTIME_PROFILE: "stable", [ADMISSION_ENV]: "1" }).enabled,
		).toBe(true)
		expect(
			resolveBaselineRelativeAdmissionMandate({ CLINEMM_RUNTIME_PROFILE: "dogfood", [ADMISSION_ENV]: "1" }).enabled,
		).toBe(true)
		// Explicit operator opt-out wins even under dogfood.
		expect(
			resolveBaselineRelativeAdmissionMandate({ CLINEMM_RUNTIME_PROFILE: "dogfood", [ADMISSION_ENV]: "0" }).enabled,
		).toBe(false)
		expect(resolveBaselineRelativeAdmissionMandate({ [ADMISSION_ENV]: "0" }).enabled).toBe(false)
	})

	test("A07: the model-facing tool exposes no relative-admission operation", () => {
		const tool = buildTaskWorkLedgerTool({} as never, () => true)
		const schema = tool.inputSchema as {
			properties?: { operation?: { enum?: string[] } }
		}
		const operations = schema.properties?.operation?.enum ?? []
		expect(operations.length).toBeGreaterThan(0)
		expect(operations).not.toContain("admit_relative_obligation")
		expect(operations.some((operation) => operation.toLowerCase().includes("relative"))).toBe(false)
		expect(operations.some((operation) => operation.toLowerCase().includes("admit"))).toBe(false)
	})
})
