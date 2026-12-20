/**
 * ACT-CLINEMM-AA-03-TASK-SCOPED-EVIDENCE-INSPECTION-01 — W3 EXECUTABLE
 * QUALIFICATION ON THE REAL PRODUCTION SEAM.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. Fabricated local
 * fixtures only: no private session records, no production/provider data, no
 * live disclosure, no live model.
 *
 * The seam exercised is the ACTUAL one: the real compiled TWL kernel through
 * `openTaskWorkLedgerBinding` (the registration path `getTaskWorkLedgerBinding`
 * reads), the real host-owned grant registry, the real model-facing
 * `inspect_task_evidence` tool, the real capability resolver
 * (`resolveTaskEvidenceViewEnabled`) and the real registration path
 * (`createVscodeExtraTools`).
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
	resolveTaskEvidenceViewEnabled,
} from "../dogfood-feature-activation"
import type { TWLSnapshotJson } from "../task-work-ledger/elm-bridge"
import {
	createTaskEvidenceViewTool,
	disposeTaskWorkLedgerBinding,
	openTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"
import {
	clearTaskEvidenceViewGrants,
	readTaskEvidenceViewGrant,
	recordTaskEvidenceViewGrant,
	revokeTaskEvidenceViewGrant,
} from "../task-work-ledger/task-evidence-grant"
import { authorizeTaskEvidenceView } from "../task-work-ledger/task-evidence-grant-ingress"
import { buildTaskEvidenceViewTool, TASK_EVIDENCE_VIEW_TOOL_NAME } from "../task-work-ledger/task-evidence-tool"
import {
	decideTaskEvidenceViewAccess,
	projectTaskEvidenceView,
	TASK_EVIDENCE_VIEW_CATEGORIES,
	TASK_EVIDENCE_VIEW_MAX_ITEMS,
	TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS,
	TASK_EVIDENCE_VIEW_SCHEMA,
	type TaskEvidenceViewCategory,
} from "../task-work-ledger/task-evidence-view"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

const roots: string[] = []
const openedSessions: string[] = []

afterEach(() => {
	for (const sessionId of openedSessions.splice(0)) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			/* disposal hygiene only */
		}
		clearTaskEvidenceViewGrants(sessionId)
	}
	resetDogfoodFeatureActivationProfile()
	while (roots.length > 0) {
		fs.rmSync(roots.pop() as string, { recursive: true, force: true })
	}
})

const mcpHubStub = { getServers: () => [] } as never

function enableCapability(enabled = true): void {
	applyDogfoodFeatureActivationProfile({
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_TASK_EVIDENCE_VIEW: enabled ? "1" : "0",
	} as NodeJS.ProcessEnv)
}

function firstResult(raw: unknown): Record<string, unknown> {
	return (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>
}

async function openRealLedger(label: string) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `twl-aa03-${label}-`))
	roots.push(root)
	const sessionId = `session-aa03-${label}`
	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId: `task-aa03-${label}`,
		objective: "Deliver the bounded read-only task evidence view",
		completionCondition: "The evidence view is bounded, truthful and least-privilege",
		enabled: true,
		sessionsDir: path.join(root, "sessions"),
		workspaceRoots: [root],
	} as never)
	expect(binding).toBeTruthy()
	openedSessions.push(sessionId)
	return { root, sessionId, binding: binding as NonNullable<typeof binding> }
}

function fabricatedSnapshot(base: TWLSnapshotJson, overrides: Partial<TWLSnapshotJson>): TWLSnapshotJson {
	return { ...JSON.parse(JSON.stringify(base)), ...overrides } as TWLSnapshotJson
}

describe("W3.1 — authorized positive control (real registration + real grant)", () => {
	test("a valid operator-granted current-task view returns allowlisted facts with the correct revision and status", async () => {
		const { binding, sessionId } = await openRealLedger("positive")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		expect(resolveTaskEvidenceViewEnabled()).toBe(true)

		const recorded = recordTaskEvidenceViewGrant({
			sessionId,
			taskId: snapshot.taskId,
			view: "ledger_state",
			reason: "operator: inspect this task's ledger state",
		})
		expect(recorded.kind).toBe("recorded")

		const tool = createTaskEvidenceViewTool(binding)
		expect(tool.name).toBe(TASK_EVIDENCE_VIEW_TOOL_NAME)
		const result = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))

		expect(result.ok).toBe(true)
		expect(result.admitted).toBe(true)
		expect(result.schema).toBe(TASK_EVIDENCE_VIEW_SCHEMA)
		expect(result.view).toBe("ledger_state")
		expect(result.revision).toBe(snapshot.revision)
		const ledgerState = result.ledgerState as Record<string, unknown>
		expect(ledgerState.revision).toBe(snapshot.revision)
		expect(ledgerState.statusKind).toBe(snapshot.status.kind)
		expect(ledgerState.completionPolicy).toBe(snapshot.completionPolicy)
		const counts = ledgerState.counts as Record<string, number>
		expect(counts.total).toBe(snapshot.items.length)
		expect(counts.verified).toBe(snapshot.items.filter((item) => item.state === "verified").length)
		expect(counts.attested).toBe(snapshot.items.filter((item) => item.state === "attested").length)
		expect((result.outputChars as number) <= TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS).toBe(true)
	})

	test("obligation_summaries and qualification_status are admitted for their own granted view", async () => {
		const { binding, sessionId } = await openRealLedger("views")
		const snapshot = binding.coordinator.model()
		enableCapability(true)

		for (const view of ["obligation_summaries", "qualification_status"] as TaskEvidenceViewCategory[]) {
			recordTaskEvidenceViewGrant({ sessionId, taskId: snapshot.taskId, view, reason: `operator: ${view}` })
			const tool = createTaskEvidenceViewTool(binding)
			const result = firstResult(await tool.execute({ view }, {} as never))
			expect(result.ok).toBe(true)
			expect(result.admitted).toBe(true)
			expect(result.view).toBe(view)
			expect(result.revision).toBe(snapshot.revision)
		}
	})

	test("W3.8 operational usefulness: the view conveys obligation/qualification facts without shell access", async () => {
		const { binding, sessionId } = await openRealLedger("useful")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		recordTaskEvidenceViewGrant({ sessionId, taskId: snapshot.taskId, view: "obligation_summaries", reason: "operator" })

		const tool = createTaskEvidenceViewTool(binding)
		const result = firstResult(await tool.execute({ view: "obligation_summaries" }, {} as never))
		const summaries = result.obligationSummaries as {
			itemCount: number
			emittedItemCount: number
			items: { itemId: string; state: string; assuranceRequirement: string }[]
		}
		expect(summaries.itemCount).toBe(snapshot.items.length)
		expect(summaries.items.some((item) => item.itemId === "root")).toBe(true)
		// Measured output bound (no speculative performance claim).
		expect(result.outputChars).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
	})
})

describe("W3.4 — read-only conservation", () => {
	test("an admitted inspection mutates no ledger revision, no obligation outcome and no grant state", async () => {
		const { binding, sessionId } = await openRealLedger("readonly")
		const snapshotBefore = JSON.stringify(binding.coordinator.model())
		const engineeringRevisionBefore = binding.coordinator.engineeringRevisionValue()
		enableCapability(true)
		const recorded = recordTaskEvidenceViewGrant({
			sessionId,
			taskId: binding.coordinator.model().taskId,
			view: "ledger_state",
			reason: "operator",
		})
		expect(recorded.kind).toBe("recorded")
		const grantBefore = JSON.stringify(readTaskEvidenceViewGrant(sessionId))

		const tool = createTaskEvidenceViewTool(binding)
		for (let i = 0; i < 3; i += 1) {
			const result = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))
			expect(result.ok).toBe(true)
		}

		expect(JSON.stringify(binding.coordinator.model())).toBe(snapshotBefore)
		expect(binding.coordinator.engineeringRevisionValue()).toBe(engineeringRevisionBefore)
		expect(JSON.stringify(readTaskEvidenceViewGrant(sessionId))).toBe(grantBefore)
	})
})

describe("W3.2 — grant and lifecycle conservation", () => {
	test("a disabled capability discloses nothing, even with a valid grant", async () => {
		const { binding, sessionId } = await openRealLedger("disabled")
		const snapshot = binding.coordinator.model()
		recordTaskEvidenceViewGrant({ sessionId, taskId: snapshot.taskId, view: "ledger_state", reason: "operator" })
		enableCapability(false)
		expect(resolveTaskEvidenceViewEnabled()).toBe(false)
		const result = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(result.ok).toBe(false)
		expect(result.admitted).toBe(false)
		expect(result.reason).toBe("capability_disabled")
		expect(result.ledgerState).toBeUndefined()
	})

	test("enabling the flag alone (no grant) discloses nothing", async () => {
		const { binding } = await openRealLedger("nogrant")
		enableCapability(true)
		const result = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(result.ok).toBe(false)
		expect(result.reason).toBe("grant_absent")
		expect(result.ledgerState).toBeUndefined()
	})

	test("a revoked grant, an expired grant and a task-mismatched grant each refuse without data", async () => {
		const { binding, sessionId } = await openRealLedger("lifecycle")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		recordTaskEvidenceViewGrant({ sessionId, taskId: snapshot.taskId, view: "ledger_state", reason: "operator" })

		revokeTaskEvidenceViewGrant(sessionId)
		const revoked = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(revoked.ok).toBe(false)
		expect(revoked.reason).toBe("grant_revoked")

		recordTaskEvidenceViewGrant({
			sessionId,
			taskId: snapshot.taskId,
			view: "ledger_state",
			reason: "operator",
			recordedAt: Date.now() - 10_000,
			expiresAt: Date.now() - 5_000,
		})
		const expired = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(expired.ok).toBe(false)
		expect(expired.reason).toBe("grant_expired")

		recordTaskEvidenceViewGrant({ sessionId, taskId: "some-other-task", view: "ledger_state", reason: "operator" })
		const mismatch = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(mismatch.ok).toBe(false)
		expect(mismatch.reason).toBe("grant_task_mismatch")
	})

	test("a grant scoped to one view cannot authorize a different view or an unadmitted category", async () => {
		const { binding, sessionId } = await openRealLedger("scope")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		recordTaskEvidenceViewGrant({ sessionId, taskId: snapshot.taskId, view: "ledger_state", reason: "operator" })
		const tool = createTaskEvidenceViewTool(binding)
		const crossView = firstResult(await tool.execute({ view: "obligation_summaries" }, {} as never))
		expect(crossView.ok).toBe(false)
		expect(crossView.reason).toBe("view_not_granted")

		const unadmitted = firstResult(await tool.execute({ view: "raw_session_records" }, {} as never))
		expect(unadmitted.ok).toBe(false)
		expect(unadmitted.reason).toBe("view_not_admitted")
		expect(unadmitted.ledgerState).toBeUndefined()
		expect(unadmitted.obligationSummaries).toBeUndefined()
	})

	test("an invalid host task identity refuses before any grant decision", async () => {
		const { binding } = await openRealLedger("identity")
		const snapshot = fabricatedSnapshot(binding.coordinator.model(), { taskId: "" })
		enableCapability(true)
		const tool = buildTaskEvidenceViewTool({
			readSnapshot: () => snapshot,
			isCurrent: () => true,
			capabilityEnabled: () => true,
		})
		const result = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))
		expect(result.ok).toBe(false)
		expect(result.reason).toBe("task_identity_invalid")
	})

	test("the pure decision is closed: every refusing fact yields a stable refusal reason", () => {
		expect(
			decideTaskEvidenceViewAccess({
				capabilityEnabled: true,
				taskIdentityValid: true,
				grant: "active",
				grantedView: "ledger_state",
				requestedView: "ledger_state",
			}),
		).toEqual({ admitted: true })
		for (const facts of [
			{
				capabilityEnabled: false,
				taskIdentityValid: true,
				grant: "active",
				grantedView: "ledger_state",
				requestedView: "ledger_state",
			},
			{
				capabilityEnabled: true,
				taskIdentityValid: false,
				grant: "active",
				grantedView: "ledger_state",
				requestedView: "ledger_state",
			},
			{
				capabilityEnabled: true,
				taskIdentityValid: true,
				grant: "absent",
				grantedView: null,
				requestedView: "ledger_state",
			},
			{
				capabilityEnabled: true,
				taskIdentityValid: true,
				grant: "revoked",
				grantedView: "ledger_state",
				requestedView: "ledger_state",
			},
			{
				capabilityEnabled: true,
				taskIdentityValid: true,
				grant: "expired",
				grantedView: "ledger_state",
				requestedView: "ledger_state",
			},
			{
				capabilityEnabled: true,
				taskIdentityValid: true,
				grant: "task_mismatch",
				grantedView: "ledger_state",
				requestedView: "ledger_state",
			},
			{
				capabilityEnabled: true,
				taskIdentityValid: true,
				grant: "active",
				grantedView: "ledger_state",
				requestedView: null,
			},
		] as const) {
			expect(decideTaskEvidenceViewAccess(facts).admitted).toBe(false)
		}
	})
})

describe("W3.3 — isolation by construction", () => {
	test("the input schema admits only the closed view category — no path, id, URL or filter", async () => {
		const { binding, sessionId } = await openRealLedger("input")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		recordTaskEvidenceViewGrant({ sessionId, taskId: snapshot.taskId, view: "ledger_state", reason: "operator" })
		const tool = createTaskEvidenceViewTool(binding)
		for (const extra of [
			{ path: "/etc/passwd" },
			{ sessionId: "other-session" },
			{ taskId: "other-task" },
			{ url: "file:///private/var/x" },
			{ filter: "state=verified" },
		]) {
			const result = firstResult(await tool.execute({ view: "ledger_state", ...extra }, {} as never))
			expect(result.ok).toBe(false)
			expect(result.reason).toBe("input_not_admitted")
			expect(result.ledgerState).toBeUndefined()
		}
		const invalidShape = firstResult(
			await (tool.execute as (i: unknown, c: never) => Promise<unknown>)("ledger_state", {} as never),
		)
		expect(invalidShape.ok).toBe(false)
	})

	test("fabricated sentinel free-form bodies never appear in the projection", async () => {
		const { binding, sessionId } = await openRealLedger("sentinel")
		const base = binding.coordinator.model()
		const sentinel = "SENTINEL_FREE_FORM_BODY_DO_NOT_DISCLOSE"
		const snapshot = fabricatedSnapshot(base, {
			items: base.items.map((item) => ({
				...item,
				title: `${sentinel}-title`,
				nextAction: `${sentinel}-next`,
				verificationCondition: `exists:${sentinel}-condition`,
				checkpoint: {
					checkpointId: `${sentinel}-cp`,
					summary: `${sentinel}-summary`,
					evidenceRefs: [`/private/${sentinel}-ref`],
					nextAction: `${sentinel}-cpnext`,
					revision: item.checkpoint?.revision ?? 1,
				},
				attestations: [
					{
						attestationId: `${sentinel}-att`,
						itemId: item.itemId,
						conditionId: `${sentinel}-cond`,
						evidenceRefs: [`/private/${sentinel}-attref`],
						account: `${sentinel}-account`,
						limitations: [`${sentinel}-limitation`],
						requestRevision: 1,
						revision: 1,
					},
				],
			})) as TWLSnapshotJson["items"],
		})
		enableCapability(true)
		recordTaskEvidenceViewGrant({ sessionId, taskId: base.taskId, view: "ledger_state", reason: "operator" })
		const tool = buildTaskEvidenceViewTool({
			readSnapshot: () => snapshot,
			isCurrent: () => true,
			capabilityEnabled: () => true,
		})
		for (const view of TASK_EVIDENCE_VIEW_CATEGORIES) {
			recordTaskEvidenceViewGrant({ sessionId, taskId: base.taskId, view, reason: `operator:${view}` })
			const result = firstResult(await tool.execute({ view }, {} as never))
			expect(result.ok).toBe(true)
			expect(JSON.stringify(result)).not.toContain(sentinel)
		}
	})

	test("the projection keys are a strict subset of the allowlist", () => {
		const allowed = new Set([
			"schema",
			"view",
			"revision",
			"completeness",
			"truncated",
			"ledgerState",
			"obligationSummaries",
			"qualificationStatus",
			"outputChars",
			"ok",
			"admitted",
		])
		const snapshot = {
			schemaVersion: 3,
			sessionId: "s",
			taskId: "t",
			revision: 7,
			status: { kind: "in_progress" },
			parent: null,
			items: [],
			activeItemId: null,
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: null,
			terminalReason: null,
			completionPolicy: "host_verification_only",
		} as unknown as TWLSnapshotJson
		for (const view of TASK_EVIDENCE_VIEW_CATEGORIES) {
			const projection = projectTaskEvidenceView(snapshot, view) as unknown as Record<string, unknown>
			for (const key of Object.keys(projection)) {
				expect(allowed.has(key)).toBe(true)
			}
		}
	})
})

describe("W3.5 — evidence truthfulness and bounds", () => {
	test("absent qualification facts stay null (unknown) and are never promoted", async () => {
		const { binding, sessionId } = await openRealLedger("truth")
		const base = binding.coordinator.model()
		const snapshot = fabricatedSnapshot(base, {
			qualificationRequirement: undefined,
			qualificationCoverage: undefined,
			qualificationAuthority: null,
		})
		enableCapability(true)
		recordTaskEvidenceViewGrant({ sessionId, taskId: base.taskId, view: "qualification_status", reason: "operator" })
		const tool = buildTaskEvidenceViewTool({
			readSnapshot: () => snapshot,
			isCurrent: () => true,
			capabilityEnabled: () => true,
		})
		const result = firstResult(await tool.execute({ view: "qualification_status" }, {} as never))
		expect(result.ok).toBe(true)
		const qualification = result.qualificationStatus as Record<string, unknown>
		expect(qualification.qualificationRequirement).toBeNull()
		expect(qualification.qualificationCoverage).toBeNull()
		expect(qualification.authorityOutcome).toBeNull()
	})

	test("an obligation collection larger than the bound reports honest partial/truncated state", () => {
		const many = Array.from({ length: TASK_EVIDENCE_VIEW_MAX_ITEMS + 5 }, (_, index) => ({
			itemId: `item-${String(index).padStart(2, "0")}`,
			parentItemId: "root",
			title: "t",
			state: "pending",
			dependencies: [],
			blockers: [],
			evidenceRefs: [],
			checkpoint: null,
			nextAction: null,
			verificationCondition: null,
			conditionId: "c",
			pendingRequestRevision: null,
			receipts: [],
			childItemIds: [],
			withdrawalReason: null,
			yieldCount: 0,
			assuranceRequirement: "semantic_attestation",
			attestations: [],
			chargedRoundIds: [],
			createdRevision: 1,
			updatedRevision: 1,
		}))
		const snapshot = {
			schemaVersion: 3,
			sessionId: "s",
			taskId: "t",
			revision: 9,
			status: { kind: "in_progress" },
			parent: null,
			items: many,
			activeItemId: null,
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: null,
			terminalReason: null,
			completionPolicy: "semantic_attestation_authorized",
		} as unknown as TWLSnapshotJson
		const projection = projectTaskEvidenceView(snapshot, "obligation_summaries")
		expect(projection.truncated).toBe(true)
		expect(projection.completeness).toBe("partial")
		expect(projection.obligationSummaries?.itemCount).toBe(TASK_EVIDENCE_VIEW_MAX_ITEMS + 5)
		// Both bounds are enforced together: the emitted count never exceeds the
		// cardinality bound, the serialized size never exceeds the char bound, and
		// when the size bound forces fewer items the truncation is reported.
		expect(projection.obligationSummaries?.emittedItemCount).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_ITEMS)
		expect(projection.obligationSummaries?.emittedItemCount).toBeGreaterThan(0)
		expect(projection.obligationSummaries?.truncated).toBe(true)
		expect(projection.outputChars).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
	})

	test("a blocked obligation stays blocked and is not counted as verified or attested", () => {
		const snapshot = {
			schemaVersion: 3,
			sessionId: "s",
			taskId: "t",
			revision: 3,
			status: { kind: "in_progress" },
			parent: null,
			items: [
				{ itemId: "a", state: "blocked" },
				{ itemId: "b", state: "pending" },
			],
			activeItemId: "a",
			quantum: { roundsUsed: 0, roundLimit: 8 },
			suspended: false,
			lastTransitionId: null,
			terminalReason: null,
			completionPolicy: "host_verification_only",
		} as unknown as TWLSnapshotJson
		const ledger = projectTaskEvidenceView(snapshot, "ledger_state")
		expect(ledger.ledgerState?.counts).toEqual({
			total: 2,
			verified: 0,
			attested: 0,
			withdrawn: 0,
			outstanding: 2,
			blocked: 1,
		})
	})
})

describe("W3.6 — real integration witness: registration, trusted ingress, disclosure boundary", () => {
	test("the tool is registered through createVscodeExtraTools only when the capability bit is ON", async () => {
		const { sessionId } = await openRealLedger("registration")

		enableCapability(false)
		const disabledTools = await createVscodeExtraTools(mcpHubStub, { sessionId })
		expect(disabledTools.some((tool) => tool.name === TASK_EVIDENCE_VIEW_TOOL_NAME)).toBe(false)
		expect(disabledTools.some((tool) => tool.name === "task_work_ledger")).toBe(true)

		enableCapability(true)
		const enabledTools = await createVscodeExtraTools(mcpHubStub, { sessionId })
		const registered = enabledTools.find((tool) => tool.name === TASK_EVIDENCE_VIEW_TOOL_NAME)
		expect(registered).toBeDefined()
	})

	test("the trusted operator ingress records a grant only on a deliberate confirmation", async () => {
		const { binding, sessionId } = await openRealLedger("ingress")
		const snapshot = binding.coordinator.model()
		enableCapability(true)

		// Declined confirmation authorizes nothing.
		const declined = await authorizeTaskEvidenceView({
			decision: { sessionId, view: "ledger_state", reason: "operator" },
			control: { confirm: async () => false },
		})
		expect(declined.kind).toBe("refused")
		if (declined.kind === "refused") expect(declined.reason).toBe("operator_declined")

		const refusedRead = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(refusedRead.ok).toBe(false)
		expect(refusedRead.reason).toBe("grant_absent")

		// Confirmed: records the task-bound grant.
		let presented: unknown
		const recorded = await authorizeTaskEvidenceView({
			decision: { sessionId, view: "ledger_state", reason: "operator: inspect ledger state" },
			control: {
				confirm: async (request) => {
					presented = request
					return true
				},
			},
		})
		expect(recorded.kind).toBe("recorded")
		expect(presented).toMatchObject({ sessionId, taskId: snapshot.taskId, view: "ledger_state" })

		const admittedRead = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(admittedRead.ok).toBe(true)
		expect(admittedRead.admitted).toBe(true)
	})

	test("a disposed binding's grant cannot authorize a subsequent view (lifecycle at the disclosure boundary)", async () => {
		const { binding, sessionId } = await openRealLedger("disposal")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		await authorizeTaskEvidenceView({
			decision: { sessionId, view: "ledger_state", reason: "operator" },
			control: { confirm: async () => true },
		})
		expect(readTaskEvidenceViewGrant(sessionId)).toBeDefined()

		disposeTaskWorkLedgerBinding(sessionId)
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()

		// The stale binding object is no longer the current one: it discloses nothing.
		const stale = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(stale.ok).toBe(false)
		expect(stale.reason).toBe("stale_binding")
		expect(stale.ledgerState).toBeUndefined()
		expect(snapshot.revision).toBeGreaterThanOrEqual(0)
	})
})

describe("W3.9 — the capability is DEFAULT_OFF in both profiles", () => {
	test("stable AND dogfood profiles leave the feature OFF with no override; enabling the flag alone is not authority", () => {
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "public" } as NodeJS.ProcessEnv)
		expect(resolveTaskEvidenceViewEnabled()).toBe(false)
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		expect(resolveTaskEvidenceViewEnabled()).toBe(false)
		// An explicit operator override is what makes it reachable — and even then
		// the tool refuses without a host-recorded grant.
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_TASK_EVIDENCE_VIEW: "1",
		} as NodeJS.ProcessEnv)
		expect(resolveTaskEvidenceViewEnabled()).toBe(true)
		applyDogfoodFeatureActivationProfile({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINEMM_TASK_EVIDENCE_VIEW: "0",
		} as NodeJS.ProcessEnv)
		expect(resolveTaskEvidenceViewEnabled()).toBe(false)
	})
})
