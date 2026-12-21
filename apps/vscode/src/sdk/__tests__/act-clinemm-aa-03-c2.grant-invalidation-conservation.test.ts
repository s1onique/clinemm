/**
 * ACT-CLINEMM-AA-03-C2-GRANT-INVALIDATION-CONSERVATION-01 — real-seam
 * qualification of R1 (outstanding operator decisions and grant invalidation
 * conservation) and R2 (disabled-capability issuance semantics).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM / SYNTHETIC_REAL. Fabricated disposable
 * task/session identities, harmless synthetic ledger state and a scripted
 * operator port only: no private session records, no credentials, no live model
 * and no live disclosure.
 *
 * The seam exercised is the ACTUAL production one: the real TWL kernel binding
 * (`openTaskWorkLedgerBinding`, the path `getTaskWorkLedgerBinding` reads), the
 * real operator control functions the registered VS Code commands call
 * (`runAuthorizeTaskEvidenceViewControl`, `runRevokeTaskEvidenceViewControl`),
 * the real trusted ingress (`authorizeTaskEvidenceView` + the pure
 * `decideTaskEvidenceGrantCommit`), the real host grant registry, the real
 * feature-activation resolver (`resolveTaskEvidenceViewEnabled`) and the real
 * model-facing `inspect_task_evidence` tool.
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
import {
	authorizeTaskEvidenceView,
	decideTaskEvidenceGrantCommit,
	type TaskEvidenceGrantCommitFacts,
	type TaskEvidenceViewGrantConfirmationRequest,
} from "../task-work-ledger/task-evidence-grant-ingress"
import {
	describeTaskEvidenceViewGrantStatus,
	runAuthorizeTaskEvidenceViewControl,
	runRevokeTaskEvidenceViewControl,
	type TaskEvidenceViewOperatorPort,
} from "../task-work-ledger/task-evidence-operator-surface"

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

function setCapability(enabled: boolean): void {
	applyDogfoodFeatureActivationProfile({
		CLINEMM_RUNTIME_PROFILE: "dogfood",
		CLINEMM_TASK_EVIDENCE_VIEW: enabled ? "1" : "0",
	} as NodeJS.ProcessEnv)
}

function firstResult(raw: unknown): Record<string, unknown> {
	return (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>
}

async function openRealLedger(label: string) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `twl-aa03c2-${label}-`))
	roots.push(root)
	const sessionId = `session-aa03c2-${label}`
	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId: `task-aa03c2-${label}`,
		objective: "Conserve grant invalidation and disabled-capability issuance semantics",
		completionCondition: "Invalidated or disabled contexts establish no new grant authority",
		enabled: true,
		sessionsDir: path.join(root, "sessions"),
		workspaceRoots: [root],
	} as never)
	expect(binding).toBeTruthy()
	openedSessions.push(sessionId)
	return { root, sessionId, binding: binding as NonNullable<typeof binding> }
}

/** A SCRIPTED operator: records exactly what the control was asked and answers. */
function scriptedOperator(options: {
	readonly pick?: "ledger_state" | "obligation_summaries" | "qualification_status" | undefined
	readonly confirmGrant?: boolean | ((request: TaskEvidenceViewGrantConfirmationRequest) => Promise<boolean> | boolean)
}) {
	const messages: string[] = []
	const selected: (readonly string[])[] = []
	const grantRequests: TaskEvidenceViewGrantConfirmationRequest[] = []
	const operator: TaskEvidenceViewOperatorPort = {
		selectView: async (candidates) => {
			selected.push([...candidates])
			return options.pick
		},
		confirmGrant: async (request) => {
			grantRequests.push(request)
			if (typeof options.confirmGrant === "function") return options.confirmGrant(request)
			return options.confirmGrant === true
		},
		confirmRevoke: async () => false,
		notify: (message) => {
			messages.push(message)
		},
	}
	return { operator, messages, selected, grantRequests }
}

/** A fully valid, current commitment context (the positive control). */
function currentFacts(overrides: Partial<TaskEvidenceGrantCommitFacts> = {}): TaskEvidenceGrantCommitFacts {
	return {
		operatorConfirmed: true,
		capabilityEnabled: true,
		bindingPresent: true,
		bindingOccurrenceCurrent: true,
		taskIdentityUnchanged: true,
		grantLifecycleUnchanged: true,
		conflictingStandingGrant: false,
		...overrides,
	} as TaskEvidenceGrantCommitFacts
}

describe("R2 — a disabled capability establishes NO new grant at the issuance boundary", () => {
	test("the operator control refuses before presenting anything, records no grant and discloses nothing", async () => {
		const { binding, sessionId } = await openRealLedger("disabled-control")
		setCapability(false)
		expect(resolveTaskEvidenceViewEnabled()).toBe(false)

		const scripted = scriptedOperator({ pick: "ledger_state", confirmGrant: true })
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})

		expect(outcome.kind).toBe("capability_disabled")
		// NOTHING was offered or asked: a disabled capability cannot even request.
		expect(scripted.selected).toHaveLength(0)
		expect(scripted.grantRequests).toHaveLength(0)
		// The authoritative registry state is UNCHANGED (no dormant grant recorded).
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		expect(describeTaskEvidenceViewGrantStatus(sessionId)).toBeUndefined()
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.ok).toBe(false)
		expect(read.reason).toBe("capability_disabled")
		expect(read.ledgerState).toBeUndefined()
	})

	test("the trusted ingress itself refuses a disabled capability WITHOUT asking the operator", async () => {
		const { binding, sessionId } = await openRealLedger("disabled-ingress")
		setCapability(false)
		let asked = 0
		const outcome = await authorizeTaskEvidenceView({
			decision: {
				sessionId,
				view: "ledger_state",
				reason: "fabricated disabled-capability request",
			},
			control: {
				confirm: async () => {
					asked += 1
					return true
				},
			},
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("capability_disabled")
		expect(asked).toBe(0)
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.ok).toBe(false)
		expect(read.reason).toBe("capability_disabled")
	})

	test("the COMMITMENT boundary conserves it: a capability disabled while the confirmation is open commits nothing", async () => {
		const { binding, sessionId } = await openRealLedger("disabled-inflight")
		setCapability(true)
		const scripted = scriptedOperator({
			pick: "ledger_state",
			confirmGrant: async () => {
				// The capability becomes unavailable while the operator dialog is open.
				setCapability(false)
				return true
			},
		})
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})
		// Attendance at presentation is NOT sufficient: the commit boundary refuses.
		expect(scripted.grantRequests).toHaveLength(1)
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("capability_disabled")
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.ok).toBe(false)
		expect(read.reason).toBe("capability_disabled")
		expect(read.ledgerState).toBeUndefined()
	})

	test("a standing grant established while enabled discloses NOTHING once the capability is disabled", async () => {
		const { binding, sessionId } = await openRealLedger("disabled-after-grant")
		setCapability(true)
		const recorded = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(recorded.kind).toBe("recorded")
		// Sanity: it really discloses while enabled.
		const admitted = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(admitted.ok).toBe(true)

		setCapability(false)
		const refused = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(refused.ok).toBe(false)
		expect(refused.reason).toBe("capability_disabled")
		expect(refused.ledgerState).toBeUndefined()
		// The grant record itself is not mutated by mere unavailability.
		expect(readTaskEvidenceViewGrant(sessionId)?.revoked).toBe(false)
	})

	test("the pure commitment decision: a disabled issuance context never commits", () => {
		const decision = decideTaskEvidenceGrantCommit(currentFacts({ capabilityEnabled: false }))
		expect(decision.commit).toBe(false)
		if (!decision.commit) expect(decision.reason).toBe("capability_disabled")
	})
})

describe("R1 — an invalidated outstanding authorization request cannot establish or restore authority", () => {
	test("an explicit revocation while the confirmation is open is CONTROLLING: the stale confirmation commits nothing", async () => {
		const { binding, sessionId } = await openRealLedger("revoked-inflight")
		setCapability(true)
		const recorded = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(recorded.kind).toBe("recorded")
		const before = readTaskEvidenceViewGrant(sessionId)
		expect(before?.revoked).toBe(false)

		// The operator opens a second authorize dialog for the SAME view; while it
		// is open, the standing grant is EXPLICITLY revoked.
		const scripted = scriptedOperator({
			pick: "ledger_state",
			confirmGrant: async () => {
				expect(revokeTaskEvidenceViewGrant(sessionId)).toBe(true)
				return true
			},
		})
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})

		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("authorization_request_superseded")
		// The revocation is NOT silently undone by the obsolete confirmation.
		const after = readTaskEvidenceViewGrant(sessionId)
		expect(after?.revoked).toBe(true)
		expect(describeTaskEvidenceViewGrantStatus(sessionId)?.lifecycle).toBe("revoked")
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.ok).toBe(false)
		expect(read.reason).toBe("grant_revoked")
		expect(read.ledgerState).toBeUndefined()
	})

	test("a grant recorded in the same window (concurrent control) is CONSERVED, not overwritten", async () => {
		const { sessionId } = await openRealLedger("concurrent-record")
		setCapability(true)
		const snapshotTaskId = "task-aa03c2-concurrent-record"
		const scripted = scriptedOperator({
			pick: "ledger_state",
			confirmGrant: async () => {
				// A concurrent trusted record establishes a standing grant for this
				// session while the dialog is open.
				const concurrent = recordTaskEvidenceViewGrant({
					sessionId,
					taskId: snapshotTaskId,
					view: "obligation_summaries",
					reason: "concurrent trusted record (fabricated)",
				})
				expect(concurrent.kind).toBe("recorded")
				return true
			},
		})
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("authorization_request_superseded")
		// The unrelated standing grant is preserved (never widened or replaced).
		const after = readTaskEvidenceViewGrant(sessionId)
		expect(after?.view).toBe("obligation_summaries")
		expect(after?.taskId).toBe(snapshotTaskId)
		expect(after?.revoked).toBe(false)
	})

	test("a FRESH operator authorization after invalidation qualifies under the ordinary issuance policy", async () => {
		const { binding, sessionId } = await openRealLedger("fresh-after-revoke")
		setCapability(true)
		const first = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(first.kind).toBe("recorded")
		// Explicit revocation (real operator revoke control).
		const revoked = await runRevokeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: { ...scriptedOperator({}).operator, confirmRevoke: async () => true },
		})
		expect(revoked.kind).toBe("revoked")
		const refusedAfterRevoke = firstResult(
			await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never),
		)
		expect(refusedAfterRevoke.reason).toBe("grant_revoked")

		// A NEW, valid, explicitly confirmed decision (no invalidation in flight)
		// establishes the scoped grant again — distinguished from the stale one.
		const fresh = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(fresh.kind).toBe("recorded")
		if (fresh.kind === "recorded") expect(fresh.registration).toBe("recorded")
		const grant = readTaskEvidenceViewGrant(sessionId)
		expect(grant?.revoked).toBe(false)
		expect(grant?.view).toBe("ledger_state")
		const admitted = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(admitted.ok).toBe(true)
		expect(admitted.admitted).toBe(true)
	})

	test("declining the confirmation changes nothing, even when the grant state moved meanwhile", async () => {
		const { sessionId } = await openRealLedger("declined-with-movement")
		setCapability(true)
		const recorded = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(recorded.kind).toBe("recorded")
		const scripted = scriptedOperator({
			pick: "ledger_state",
			confirmGrant: async () => {
				revokeTaskEvidenceViewGrant(sessionId)
				return false
			},
		})
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("operator_declined")
		// The revocation that DID happen stays in force: no restoration, no new grant.
		expect(readTaskEvidenceViewGrant(sessionId)?.revoked).toBe(true)
	})

	test("the pure commitment decision: a lifecycle transition during the request refuses and preserves precedence", () => {
		const decision = decideTaskEvidenceGrantCommit(currentFacts({ grantLifecycleUnchanged: false }))
		expect(decision.commit).toBe(false)
		if (!decision.commit) expect(decision.reason).toBe("authorization_request_superseded")
		// Frozen precedence conserved: an earlier fact still names the refusal.
		const declined = decideTaskEvidenceGrantCommit(currentFacts({ operatorConfirmed: false, grantLifecycleUnchanged: false }))
		expect(declined.commit).toBe(false)
		if (!declined.commit) expect(declined.reason).toBe("operator_declined")
		const disabled = decideTaskEvidenceGrantCommit(currentFacts({ capabilityEnabled: false, grantLifecycleUnchanged: false }))
		expect(disabled.commit).toBe(false)
		if (!disabled.commit) expect(disabled.reason).toBe("capability_disabled")
	})
})

describe("Positive control and conservation — legitimate unchanged requests keep working", () => {
	test("a valid current enabled explicitly confirmed request commits; repeated reads stay admitted", async () => {
		const { binding, sessionId } = await openRealLedger("positive")
		setCapability(true)
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "obligation_summaries", confirmGrant: true }).operator,
		})
		expect(outcome.kind).toBe("recorded")
		const tool = createTaskEvidenceViewTool(binding)
		for (let attempt = 0; attempt < 3; attempt += 1) {
			const read = firstResult(await tool.execute({ view: "obligation_summaries" }, {} as never))
			expect(read.ok).toBe(true)
			expect(read.admitted).toBe(true)
			expect(read.schema).toBe("aa03.task-evidence-view.v1")
		}
		// One-view scope is conserved: a different view is still refused.
		const crossView = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))
		expect(crossView.ok).toBe(false)
		expect(crossView.reason).toBe("view_not_granted")
		// Re-authorizing the SAME unchanged view is honestly `already_applicable`.
		const repeat = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "obligation_summaries", confirmGrant: true }).operator,
		})
		expect(repeat.kind).toBe("recorded")
		if (repeat.kind === "recorded") expect(repeat.registration).toBe("already_applicable")
	})

	test("the pure commitment decision: the valid current context commits and every single failure refuses", () => {
		expect(decideTaskEvidenceGrantCommit(currentFacts())).toEqual({ commit: true })
		const singleFailures: Array<[Partial<TaskEvidenceGrantCommitFacts>, string]> = [
			[{ operatorConfirmed: false }, "operator_declined"],
			[{ capabilityEnabled: false }, "capability_disabled"],
			[{ bindingPresent: false }, "task_unbound_before_commit"],
			[{ bindingOccurrenceCurrent: false }, "binding_superseded"],
			[{ taskIdentityUnchanged: false }, "task_identity_changed"],
			[{ grantLifecycleUnchanged: false }, "authorization_request_superseded"],
			[{ conflictingStandingGrant: true }, "existing_grant_conflict"],
		]
		for (const [override, reason] of singleFailures) {
			const decision = decideTaskEvidenceGrantCommit(currentFacts(override))
			expect(decision.commit).toBe(false)
			if (!decision.commit) expect(decision.reason).toBe(reason)
		}
	})
})
