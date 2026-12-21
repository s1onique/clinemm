/**
 * ACT-CLINEMM-AA-03-C1-OPERATOR-INGRESS-AND-LIFECYCLE-CLOSURE-01 — real-seam
 * qualification of R1 (operator reachability), R2 (grant lifecycle at the
 * commitment boundary) and R3 (final serialized response bounds).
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
 * the real trusted ingress (`authorizeTaskEvidenceView`), the real host grant
 * registry, and the real model-facing `inspect_task_evidence` tool.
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
} from "../task-work-ledger/task-evidence-grant"
import type { TaskEvidenceViewGrantConfirmationRequest } from "../task-work-ledger/task-evidence-grant-ingress"
import {
	describeTaskEvidenceViewGrantStatus,
	runAuthorizeTaskEvidenceViewControl,
	runRevokeTaskEvidenceViewControl,
	type TaskEvidenceViewGrantRevocationRequest,
	type TaskEvidenceViewOperatorPort,
} from "../task-work-ledger/task-evidence-operator-surface"
import { buildTaskEvidenceViewTool, TASK_EVIDENCE_VIEW_TOOL_NAME } from "../task-work-ledger/task-evidence-tool"
import {
	TASK_EVIDENCE_VIEW_CATEGORIES,
	TASK_EVIDENCE_VIEW_MAX_ITEMS,
	TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS,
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

async function openRealLedger(label: string, taskIdOverride?: string) {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `twl-aa03c1-${label}-`))
	roots.push(root)
	const sessionId = `session-aa03c1-${label}`
	const binding = await openTaskWorkLedgerBinding({
		sessionId,
		taskId: taskIdOverride ?? `task-aa03c1-${label}`,
		objective: "Close the operator ingress and grant lifecycle for the read-only evidence view",
		completionCondition: "The operator can authorize and revoke the current task's admitted evidence view",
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
	readonly pick?: TaskEvidenceViewCategory | undefined
	readonly confirmGrant?: boolean | ((request: TaskEvidenceViewGrantConfirmationRequest) => Promise<boolean> | boolean)
	readonly confirmRevoke?: boolean | ((request: TaskEvidenceViewGrantRevocationRequest) => Promise<boolean> | boolean)
}) {
	const messages: string[] = []
	const selected: (readonly string[])[] = []
	const grantRequests: TaskEvidenceViewGrantConfirmationRequest[] = []
	const revokeRequests: TaskEvidenceViewGrantRevocationRequest[] = []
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
		confirmRevoke: async (request) => {
			revokeRequests.push(request)
			if (typeof options.confirmRevoke === "function") return options.confirmRevoke(request)
			return options.confirmRevoke === true
		},
		notify: (message) => {
			messages.push(message)
		},
	}
	return { operator, messages, selected, grantRequests, revokeRequests }
}

describe("R1 — the operator control is really registered and really reaches the ingress", () => {
	test("the production command names are contributed AND registered in the extension, and both bind to the operator surface", () => {
		const repo = path.resolve(__dirname, "../../..")
		const pkg = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8")) as {
			contributes: { commands: { command: string }[]; menus?: Record<string, { command: string }[]> }
		}
		const contributed = pkg.contributes.commands.map((entry) => entry.command)
		expect(contributed).toContain("cline.authorizeTaskEvidenceView")
		expect(contributed).toContain("cline.revokeTaskEvidenceView")
		const palette = (pkg.contributes.menus?.commandPalette ?? []).map((entry) => entry.command)
		expect(palette).toContain("cline.authorizeTaskEvidenceView")
		expect(palette).toContain("cline.revokeTaskEvidenceView")

		const registrySource = fs.readFileSync(path.join(repo, "src/registry.ts"), "utf8")
		expect(registrySource).toContain("AuthorizeTaskEvidenceView: `${prefix}.authorizeTaskEvidenceView`")
		expect(registrySource).toContain("RevokeTaskEvidenceView: `${prefix}.revokeTaskEvidenceView`")

		const extensionSource = fs.readFileSync(path.join(repo, "src/extension.ts"), "utf8")
		// The ORDINARY extension registration of both operator commands, wired to
		// the production operator surface functions under test here.
		expect(extensionSource).toContain("vscode.commands.registerCommand(commands.AuthorizeTaskEvidenceView")
		expect(extensionSource).toContain("vscode.commands.registerCommand(commands.RevokeTaskEvidenceView")
		expect(extensionSource).toContain("runAuthorizeTaskEvidenceViewControl(")
		expect(extensionSource).toContain("runRevokeTaskEvidenceViewControl(")
		// The operator confirmation is a MODAL dialog, and the active task comes
		// from host authority (never from model input).
		expect(extensionSource).toContain("modal: true")
		expect(extensionSource).toContain("resolveActiveTaskIdForIncidentExport()")
	})

	test("positive chain: control exposed -> view selected -> explicit confirmation -> scoped grant -> ordinary tool disclosure", async () => {
		const { binding, sessionId } = await openRealLedger("positive")
		const snapshot = binding.coordinator.model()
		enableCapability(true)

		const scripted = scriptedOperator({ pick: "obligation_summaries", confirmGrant: true })
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})

		// ONLY the closed view vocabulary was offered.
		expect(scripted.selected).toHaveLength(1)
		expect(scripted.selected[0]).toEqual([...TASK_EVIDENCE_VIEW_CATEGORIES])
		// The confirmation named the exact task and the ONE selected view.
		expect(scripted.grantRequests).toHaveLength(1)
		expect(scripted.grantRequests[0]).toMatchObject({
			sessionId,
			taskId: snapshot.taskId,
			view: "obligation_summaries",
		})
		expect(outcome.kind).toBe("recorded")

		// The grant is REAL registry state (no UI-only grant state).
		const status = describeTaskEvidenceViewGrantStatus(sessionId)
		expect(status).toMatchObject({ view: "obligation_summaries", lifecycle: "active", taskId: snapshot.taskId })
		expect(readTaskEvidenceViewGrant(sessionId)?.view).toBe("obligation_summaries")

		// The ordinary model-facing tool now discloses the allowlisted facts.
		const tools = await createVscodeExtraTools(mcpHubStub, { sessionId })
		expect(tools.some((tool) => tool.name === TASK_EVIDENCE_VIEW_TOOL_NAME)).toBe(true)
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "obligation_summaries" }, {} as never))
		expect(read.ok).toBe(true)
		expect(read.admitted).toBe(true)
		expect(read.schema).toBe("aa03.task-evidence-view.v1")
		expect(read.view).toBe("obligation_summaries")
		expect(read.revision).toBe(snapshot.revision)
		const summaries = read.obligationSummaries as { itemCount: number; items: unknown[] }
		expect(summaries.itemCount).toBe(snapshot.items.length)
		expect(Array.isArray(summaries.items)).toBe(true)
		// A DIFFERENT view of the same task is still refused (one-view grant).
		const otherView = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(otherView.ok).toBe(false)
		expect(otherView.reason).toBe("view_not_granted")
		// Truthful, attributable operator feedback.
		expect(scripted.messages.join(" ")).toContain("obligation_summaries")
	})

	test("cancelling the view selection records nothing and discloses nothing", async () => {
		const { binding, sessionId } = await openRealLedger("cancel")
		enableCapability(true)
		const scripted = scriptedOperator({ pick: undefined, confirmGrant: true })
		const outcome = await runAuthorizeTaskEvidenceViewControl({ activeTaskId: sessionId, operator: scripted.operator })
		expect(outcome.kind).toBe("cancelled")
		expect(scripted.grantRequests).toHaveLength(0)
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.ok).toBe(false)
		expect(read.reason).toBe("grant_absent")
		expect(read.ledgerState).toBeUndefined()
	})

	test("declining the confirmation records nothing; unavailable task contexts refuse before asking", async () => {
		const { binding, sessionId } = await openRealLedger("decline")
		enableCapability(true)

		const declined = scriptedOperator({ pick: "ledger_state", confirmGrant: false })
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: declined.operator,
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("operator_declined")
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.reason).toBe("grant_absent")

		// No active task: no selection, no confirmation, no grant.
		const noTask = scriptedOperator({ pick: "ledger_state", confirmGrant: true })
		const noTaskOutcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: undefined,
			operator: noTask.operator,
		})
		expect(noTaskOutcome.kind).toBe("no_active_task")
		expect(noTask.selected).toHaveLength(0)
		expect(noTask.grantRequests).toHaveLength(0)

		// A task with no committed ledger: refuses before presenting any view.
		const noLedger = scriptedOperator({ pick: "ledger_state", confirmGrant: true })
		const noLedgerOutcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: "session-aa03c1-never-opened",
			operator: noLedger.operator,
		})
		expect(noLedgerOutcome.kind).toBe("no_ledger_for_task")
		expect(noLedger.selected).toHaveLength(0)
		expect(noLedger.grantRequests).toHaveLength(0)
	})

	test("revocation control is reachable and truthful; a declined revocation changes nothing", async () => {
		const { binding, sessionId } = await openRealLedger("revoke")
		enableCapability(true)
		const recorded = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(recorded.kind).toBe("recorded")

		// Declined revoke: the grant is untouched.
		const declined = scriptedOperator({ confirmRevoke: false })
		const declinedOutcome = await runRevokeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: declined.operator,
		})
		expect(declinedOutcome.kind).toBe("declined")
		expect(declined.revokeRequests).toHaveLength(1)
		expect(declined.revokeRequests[0]).toMatchObject({ sessionId, view: "ledger_state" })
		expect(describeTaskEvidenceViewGrantStatus(sessionId)?.lifecycle).toBe("active")
		const stillAdmitted = firstResult(
			await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never),
		)
		expect(stillAdmitted.ok).toBe(true)

		// Confirmed revoke: the registry really reports it revoked and disclosure stops.
		const confirmed = scriptedOperator({ confirmRevoke: true })
		const revokedOutcome = await runRevokeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: confirmed.operator,
		})
		expect(revokedOutcome.kind).toBe("revoked")
		expect(readTaskEvidenceViewGrant(sessionId)?.revoked).toBe(true)
		expect(describeTaskEvidenceViewGrantStatus(sessionId)?.lifecycle).toBe("revoked")
		const refusedAfter = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(refusedAfter.ok).toBe(false)
		expect(refusedAfter.reason).toBe("grant_revoked")
		expect(refusedAfter.ledgerState).toBeUndefined()

		// Revoking with no grant present is reported truthfully, not fabricated.
		clearTaskEvidenceViewGrants(sessionId)
		const noGrant = await runRevokeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ confirmRevoke: true }).operator,
		})
		expect(noGrant.kind).toBe("no_grant")
	})

	test("enabling the flag alone is still NOT authority: the registry must hold the grant", async () => {
		const { binding, sessionId } = await openRealLedger("flagalone")
		enableCapability(true)
		expect(resolveTaskEvidenceViewEnabled()).toBe(true)
		const read = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(read.ok).toBe(false)
		expect(read.reason).toBe("grant_absent")
	})
})

describe("R2 — the grant lifecycle is revalidated at the confirmation commitment boundary", () => {
	test("a binding disposed while the confirmation is open commits NO grant", async () => {
		const { binding, sessionId } = await openRealLedger("disposeinflight")
		enableCapability(true)
		const scripted = scriptedOperator({
			pick: "ledger_state",
			confirmGrant: async () => {
				// The task's binding is released while the operator dialog is open.
				disposeTaskWorkLedgerBinding(sessionId)
				return true
			},
		})
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("task_unbound_before_commit")
		// NOTHING was recorded, and the stale binding discloses nothing.
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		const stale = firstResult(await createTaskEvidenceViewTool(binding).execute({ view: "ledger_state" }, {} as never))
		expect(stale.ok).toBe(false)
		expect(stale.reason).toBe("stale_binding")
		expect(stale.ledgerState).toBeUndefined()
	})

	test("a binding REPLACED while the confirmation is open is a different lifecycle occurrence: superseded, no grant", async () => {
		const { binding, sessionId } = await openRealLedger("rebindinflight")
		enableCapability(true)
		const scripted = scriptedOperator({
			pick: "ledger_state",
			confirmGrant: async () => {
				// Same session id and same task id string, but a NEW binding
				// occurrence: the earlier confirmation no longer names the subject.
				disposeTaskWorkLedgerBinding(sessionId)
				const rebound = await openTaskWorkLedgerBinding({
					sessionId,
					taskId: binding.coordinator.model().taskId,
					objective: "Successor binding occurrence for the same fabricate task id",
					completionCondition: "The successor must not inherit the stale confirmation",
					enabled: true,
					sessionsDir: path.join(roots[roots.length - 1], "sessions-successor"),
					workspaceRoots: [roots[roots.length - 1]],
				} as never)
				expect(rebound).toBeTruthy()
				return true
			},
		})
		const outcome = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scripted.operator,
		})
		expect(outcome.kind).toBe("refused")
		if (outcome.kind === "refused") expect(outcome.reason).toBe("binding_superseded")
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
	})

	test("an unrelated standing grant is never overwritten or widened by a different view request", async () => {
		const { binding, sessionId } = await openRealLedger("conflict")
		const snapshot = binding.coordinator.model()
		enableCapability(true)
		const first = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({
				pick: "ledger_state",
				confirmGrant: async () => {
					const html = snapshot as unknown as { items: unknown[] }
					expect(Array.isArray(html.items)).toBe(true)
					return true
				},
			}).operator,
		})
		expect(first.kind).toBe("recorded")

		// The operator now asks for a DIFFERENT view: the ingress refuses rather
		// than silently replacing the standing grant.
		const second = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "qualification_status", confirmGrant: true }).operator,
		})
		expect(second.kind).toBe("refused")
		if (second.kind === "refused") expect(second.reason).toBe("existing_grant_conflict")
		const preserved = readTaskEvidenceViewGrant(sessionId)
		expect(preserved?.view).toBe("ledger_state")
		expect(preserved?.revoked).toBe(false)
		// The unrelated view is still refused at the disclosure boundary.
		const crossView = firstResult(
			await createTaskEvidenceViewTool(binding).execute({ view: "qualification_status" }, {} as never),
		)
		expect(crossView.ok).toBe(false)
		expect(crossView.reason).toBe("view_not_granted")
		// A re-authorization of the SAME view is honestly reported as already standing.
		const repeat = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(repeat.kind).toBe("recorded")
		if (repeat.kind === "recorded") expect(repeat.registration).toBe("already_applicable")
	})

	test("legitimate repeated reads under an unchanged valid grant stay available, and disposal conserves revocation", async () => {
		const { binding, sessionId } = await openRealLedger("repeats")
		enableCapability(true)
		const recorded = await runAuthorizeTaskEvidenceViewControl({
			activeTaskId: sessionId,
			operator: scriptedOperator({ pick: "ledger_state", confirmGrant: true }).operator,
		})
		expect(recorded.kind).toBe("recorded")
		const tool = createTaskEvidenceViewTool(binding)
		for (let attempt = 0; attempt < 3; attempt += 1) {
			const read = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))
			expect(read.ok).toBe(true)
			expect(read.admitted).toBe(true)
		}
		// Disposal releases the grant: the next read is refused, never silently renewed.
		disposeTaskWorkLedgerBinding(sessionId)
		expect(readTaskEvidenceViewGrant(sessionId)).toBeUndefined()
		const afterDisposal = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))
		expect(afterDisposal.ok).toBe(false)
		expect(afterDisposal.reason).toBe("stale_binding")
	})
})

/** A harmless synthetic snapshot carrying `count` fabricated obligations. */
function syntheticSnapshot(options: {
	readonly count: number
	readonly idPrefix?: string
	readonly suffix?: string
}): TWLSnapshotJson {
	const prefix = options.idPrefix ?? "item"
	const suffix = options.suffix ?? ""
	const items = Array.from({ length: options.count }, (_, index) => ({
		itemId: `${prefix}-${String(index).padStart(3, "0")}${suffix}`,
		state: index % 3 === 0 ? "pending" : index % 3 === 1 ? "verified" : "attested",
		parentItemId: null,
		title: `Fabricated obligation ${index}`,
		nextAction: "fabricated next action",
		assuranceRequirement: "semantic_attestation",
		verificationCondition: index % 2 === 0 ? "fabricated condition text" : null,
		receipts: [],
		attestations: [],
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
	}))
	return {
		schemaVersion: 3,
		sessionId: "session-aa03c1-synthetic",
		taskId: "task-aa03c1-synthetic",
		revision: 11,
		status: { kind: "in_progress" },
		parent: null,
		items,
		activeItemId: null,
		quantum: { roundsUsed: 2, roundLimit: 8 },
		suspended: false,
		lastTransitionId: null,
		terminalReason: null,
		completionPolicy: "semantic_attestation_authorized",
		qualificationRequirement: "host_verification",
		qualificationCoverage: true,
		qualificationAuthority: { outcome: "pending" },
	} as unknown as TWLSnapshotJson
}

/** A tool bound to a fabricated snapshot with an admitted, granted capability. */
function toolForSnapshot(snapshot: TWLSnapshotJson, view: TaskEvidenceViewCategory) {
	recordTaskEvidenceViewGrant({
		sessionId: snapshot.sessionId,
		taskId: snapshot.taskId,
		view,
		reason: "fabricated operator grant",
	})
	return buildTaskEvidenceViewTool({
		readSnapshot: () => snapshot,
		isCurrent: () => true,
		capabilityEnabled: () => true,
	})
}

describe("R3 — the 4096 bound is measured and enforced on the EXACT serialized response", () => {
	test("every view's reported outputChars equals the real serialized payload length and stays within the bound", async () => {
		const snapshot = syntheticSnapshot({ count: 3 })
		for (const view of TASK_EVIDENCE_VIEW_CATEGORIES) {
			const result = firstResult(await toolForSnapshot(snapshot, view).execute({ view }, {} as never))
			expect(result.ok).toBe(true)
			expect(result.admitted).toBe(true)
			// POSITIVE CONTROL: authorized data is actually present, so the bound
			// cannot be satisfied by emitting nothing.
			expect(result.schema).toBe("aa03.task-evidence-view.v1")
			expect(result.revision).toBe(11)
			if (view === "ledger_state") expect(result.ledgerState).toBeDefined()
			if (view === "obligation_summaries") {
				expect((result.obligationSummaries as { items: unknown[] }).items.length).toBe(3)
			}
			if (view === "qualification_status") expect(result.qualificationStatus).toBeDefined()
			// THE MEASURED BOUNDARY: the reported size IS the serialized payload size.
			const serialized = JSON.stringify(result).length
			expect(result.outputChars).toBe(serialized)
			expect(serialized).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
		}
	})

	test("a large obligation set is bounded by BOTH cardinality and size, with honest truncation and truthful size", async () => {
		const snapshot = syntheticSnapshot({ count: 60 })
		const result = firstResult(
			await toolForSnapshot(snapshot, "obligation_summaries").execute({ view: "obligation_summaries" }, {} as never),
		)
		expect(result.ok).toBe(true)
		const summaries = result.obligationSummaries as {
			itemCount: number
			emittedItemCount: number
			truncated: boolean
			items: unknown[]
		}
		expect(summaries.itemCount).toBe(60)
		expect(summaries.emittedItemCount).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_ITEMS)
		expect(summaries.items.length).toBe(summaries.emittedItemCount)
		expect(summaries.truncated).toBe(true)
		expect(result.truncated).toBe(true)
		expect(result.completeness).toBe("partial")
		const serialized = JSON.stringify(result).length
		expect(result.outputChars).toBe(serialized)
		expect(serialized).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
		// Cardinality never exceeds the bound even when the size bound does not bind.
		const small = syntheticSnapshot({ count: TASK_EVIDENCE_VIEW_MAX_ITEMS + 6 })
		const smallResult = firstResult(
			await toolForSnapshot(small, "obligation_summaries").execute({ view: "obligation_summaries" }, {} as never),
		)
		const smallSummaries = smallResult.obligationSummaries as { emittedItemCount: number; truncated: boolean }
		expect(smallSummaries.emittedItemCount).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_ITEMS)
		expect(smallSummaries.truncated).toBe(true)
		expect(smallResult.outputChars).toBe(JSON.stringify(smallResult).length)
	})

	test("UTF-16 code units are the metric: Unicode and escaping effects are counted, never conflated with bytes or codepoints", async () => {
		// Non-ASCII, an emoji (a surrogate PAIR: 2 UTF-16 code units) and a quote
		// that JSON escapes. The metric is String.length of the serialized payload.
		const snapshot = syntheticSnapshot({ count: 4, idPrefix: '"item-Ω-😀', suffix: "-«tail»" })
		const result = firstResult(
			await toolForSnapshot(snapshot, "obligation_summaries").execute({ view: "obligation_summaries" }, {} as never),
		)
		expect(result.ok).toBe(true)
		const serialized = JSON.stringify(result)
		// The reported size is the UTF-16 code-unit length of the exact payload.
		expect(result.outputChars).toBe(serialized.length)
		expect(serialized.length).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
		// It is NOT the byte length and NOT the code-point count of the same text.
		const bytes = new TextEncoder().encode(serialized).length
		const codepoints = [...serialized].length
		expect(bytes).toBeGreaterThanOrEqual(serialized.length)
		expect(codepoints).toBeLessThan(serialized.length)
	})

	test("unsupported input and error responses are bounded and never echo caller-supplied free-form content", async () => {
		const snapshot = syntheticSnapshot({ count: 2 })
		const tool = toolForSnapshot(snapshot, "ledger_state")
		const sentinel = "FREEFORM-SENTINEL".repeat(120)

		const unadmitted = firstResult(await tool.execute({ view: sentinel }, {} as never))
		expect(unadmitted.ok).toBe(false)
		expect(unadmitted.reason).toBe("view_not_admitted")
		expect(unadmitted.view).toBeNull()
		expect(JSON.stringify(unadmitted)).not.toContain("FREEFORM-SENTINEL")

		// A locator-style argument is refused and is not reflected back either.
		const locator = firstResult(await tool.execute({ view: "ledger_state", path: "/etc/passwd" }, {} as never))
		expect(locator.ok).toBe(false)
		expect(locator.reason).toBe("input_not_admitted")
		expect(JSON.stringify(locator)).not.toContain("/etc/passwd")
		expect(locator.ledgerState).toBeUndefined()
		// Error payloads stay far below the bound.
		expect(JSON.stringify(unadmitted).length).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
		expect(JSON.stringify(locator).length).toBeLessThanOrEqual(TASK_EVIDENCE_VIEW_MAX_OUTPUT_CHARS)
	})

	test("no-data semantics are preserved: a refusal carries no view body at all", async () => {
		// Capability ON, but no grant for THIS session -> a refusal, not data.
		const snapshot = syntheticSnapshot({ count: 2 })
		clearTaskEvidenceViewGrants(snapshot.sessionId)
		const tool = buildTaskEvidenceViewTool({
			readSnapshot: () => snapshot,
			isCurrent: () => true,
			capabilityEnabled: () => true,
		})
		const refused = firstResult(await tool.execute({ view: "ledger_state" }, {} as never))
		expect(refused.ok).toBe(false)
		expect(refused.admitted).toBe(false)
		expect(refused.reason).toBe("grant_absent")
		expect(refused.ledgerState).toBeUndefined()
		expect(refused.obligationSummaries).toBeUndefined()
		expect(refused.qualificationStatus).toBeUndefined()
	})
})
