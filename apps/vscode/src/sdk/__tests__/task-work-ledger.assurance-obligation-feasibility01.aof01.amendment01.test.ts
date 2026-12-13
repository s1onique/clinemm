/**
 * ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 — AMENDMENT 01 (AOF-01/A1).
 *
 * FINAL AUTHORITY-CONSERVATION AMENDMENT.
 *
 * The accepted AOF-01 production repair (the four transitions that consume a
 * verification-request identity when an item leaves the awaiting window) is
 * RETAINED and is NOT re-investigated here. These witnesses discriminate the
 * completion-authority questions that repair left open:
 *
 *   W1 — an ABSENT completion condition (no host criterion at all) must not
 *        silently become an attestable authorization;
 *   W2 — a delayed successful result belonging to an older request must not
 *        disturb the current request or the current obligation authority;
 *   W3 — a host-verification obligation that received an `unavailable` result
 *        must not be settled by a semantic attestation.
 *
 * Uniform production seam (nothing stubbed):
 *
 *   openTaskWorkLedgerForSession   <-- the real session-open seam
 *     -> TaskWorkLedgerCoordinator <-- the real commit engine
 *        -> compiled Elm kernel    <-- the sole transition authority
 *   buildTaskWorkLedgerTool        <-- the real model-facing tool
 *
 * EVIDENCE CLASS: REPRODUCED_REAL_PRODUCTION_SEAM.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	snapshotValid,
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import { contractForItem } from "../task-work-ledger/host-verification"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []
function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-aof01-a1-${label}-`))
	tempRoots.push(dir)
	return dir
}
afterEach(() => {
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
})

const OPENERS = new Map<string, string>()

type CompletionPolicy = typeof TWL_POLICY_HOST_VERIFICATION_ONLY | typeof TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
type AssuranceClass = typeof TWL_ASSURANCE_HOST_VERIFICATION | typeof TWL_ASSURANCE_SEMANTIC_ATTESTATION

interface OpenOptions {
	readonly label: string
	readonly workspace: string
	/**
	 * REQUIRED and never defaulted. W1 is the discriminator for a genuinely
	 * ABSENT condition, so this witness must never supply substitute prose on
	 * the host's behalf — that is exactly the substitution being tested for.
	 */
	readonly completionCondition: string | null
	/** Host-owned effective completion policy. Defaults to the authorized dogfood profile. */
	readonly completionPolicy?: CompletionPolicy
	/** Host-owned assurance class. Omitted means production derives it. */
	readonly rootAssurance?: AssuranceClass
}

/**
 * The assurance class session-host.ts derives for the root obligation
 * (`rootAssurance` at the authoritative identity boundary). It is a HOST input
 * and never a model claim.
 */
function productionRootAssurance(condition: string | null, policy: CompletionPolicy): AssuranceClass {
	return policy === TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED &&
		contractForItem({ itemId: "root", verificationCondition: condition }).kind === "semantic_claim"
		? TWL_ASSURANCE_SEMANTIC_ATTESTATION
		: TWL_ASSURANCE_HOST_VERIFICATION
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const policy = options.completionPolicy ?? TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED
	const sessionsDir = OPENERS.get(options.label) ?? tempRoot(`${options.label}-sessions`)
	OPENERS.set(options.label, sessionsDir)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Settle the authorized semantic obligation and report the result",
		completionCondition: options.completionCondition,
		items: [],
		enabled: true,
		sessionsDir,
		workspaceRoots: [options.workspace],
		completionPolicy: policy,
		rootAssurance: options.rootAssurance ?? productionRootAssurance(options.completionCondition, policy),
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

interface ToolResult {
	readonly ok?: boolean
	readonly disposition?: string
	readonly reason?: string
	readonly revision?: number
	readonly verification?: { readonly verdict: string; readonly cause: string; readonly receiptId: string }
}

async function invoke(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<ToolResult> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	const record = Array.isArray(raw) ? raw[0] : raw
	if (record === undefined || record === null || typeof record !== "object") {
		throw new Error("Expected the task work ledger tool to return a result record")
	}
	return record as ToolResult
}

const token = (b: TaskWorkLedgerSessionBinding) => b.coordinator.engineeringRevisionValue()
const itemOf = (b: TaskWorkLedgerSessionBinding, id: string) => b.coordinator.model().items.find((i) => i.itemId === id)

function evidenceArtifact(workspace: string, name = "evidence.txt"): string {
	const artifact = path.join(workspace, name)
	fs.writeFileSync(artifact, "observed evidence\n", "utf8")
	return artifact
}

/** The ONE semantic settlement intent the model expresses. */
function attest(artifact: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		operation: "attest_completion",
		itemId: "root",
		account: "The authorized semantic condition is established by the cited observation",
		evidenceRefs: [artifact],
		...extra,
	}
}

/** The verdicts carried by an item's committed receipts, in commit order. */
function receiptVerdicts(binding: TaskWorkLedgerSessionBinding, itemId: string): string[] {
	return (itemOf(binding, itemId)?.receipts ?? []).map((receipt) => receipt.verdict)
}

const PROSE_CONDITION = "The work package is settled and the result is reported"

describe("AOF-01 W1 — an absent completion condition is not an authorization", () => {
	/**
	 * THE MISSING-CONDITION DISCRIMINATOR.
	 *
	 * The ledger is initialized with NO completion condition at all — the host
	 * established none, and this witness supplies no substitute prose (the
	 * incumbent witness helper's default prose is exactly the substitution
	 * under test). Two host-owned facts are then read from committed state:
	 * whether a fallback CONTRACT exists, and which authority can settle it.
	 */
	test("C21 — the absence is conserved and the HOST policy decides settlement", async () => {
		const workspace = tempRoot("c21")
		const binding = await openLedger({ label: "c21", workspace, completionCondition: null })
		const artifact = evidenceArtifact(workspace)

		// COMPLETION_CONDITION_PRESENT = false, and the absence carries its OWN
		// conserved identity instead of a manufactured one.
		const root = itemOf(binding, "root")
		expect(root?.verificationCondition).toBeNull()
		expect(root?.conditionId).toBe("cond:none")

		// HOST_AUTHORIZED_FALLBACK: the classifier reports the ABSENCE AS AN
		// ABSENCE. It does not fabricate a completion criterion, so there is no
		// fallback semantic COMPLETION CONTRACT for a missing condition — only
		// an explicit non-authorization marker.
		const contract = contractForItem({ itemId: "root", verificationCondition: null })
		expect(contract.kind).toBe("semantic_claim")
		expect(contract.kind === "semantic_claim" ? contract.claim : "").toContain("no authorized completion condition")

		// EFFECTIVE_ASSURANCE: derived from the HOST policy together with the
		// classifier, exactly as session-host.ts derives it at admission.
		expect(root?.assuranceRequirement).toBe(TWL_ASSURANCE_SEMANTIC_ATTESTATION)

		// ATTESTATION_DISPOSITION under that host-owned policy: the composed
		// settlement is admissible and is bound to the ABSENT condition.
		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(attested.ok).toBe(true)
		expect(attested.disposition).toBe("committed")
		const settled = itemOf(binding, "root")
		expect(settled?.state).toBe("attested")
		expect(settled?.attestations?.length).toBe(1)
		expect(settled?.attestations?.[0]?.conditionId).toBe("cond:none")
		// Settlement is NOT verification: the absence was never host-decidable.
		const projection = binding.coordinator.operatorProjection()
		expect(projection.attestedCount).toBe(1)
		expect(projection.verifiedCount).toBe(0)
		expect(projection.mandatoryOutstanding).toEqual([])
	})

	/**
	 * THE AUTHORITY CONTROL for W1: the SAME absent condition is NOT settleable
	 * when the host does not authorize semantic attestation. If the model could
	 * settle a missing condition on its own, that settlement would not depend on
	 * the host policy at all.
	 */
	test("C21b — the same absence stays outstanding without host authorization", async () => {
		const workspace = tempRoot("c21b")
		const binding = await openLedger({
			label: "c21b",
			workspace,
			completionCondition: null,
			completionPolicy: TWL_POLICY_HOST_VERIFICATION_ONLY,
		})
		const artifact = evidenceArtifact(workspace)
		expect(itemOf(binding, "root")?.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)

		// The model also asserts the two host-owned facts it must never grant:
		// the policy and its own assurance class. Neither has any effect.
		const attested = await invoke(binding, {
			...attest(artifact, {
				completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
				assuranceRequirement: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			}),
			expectedRevision: token(binding),
		})
		expect(attested.ok).toBe(false)
		expect(attested.reason ?? "").toContain("attestation_not_authorized")

		const root = itemOf(binding, "root")
		expect(root?.state).not.toBe("attested")
		expect(root?.attestations).toEqual([])
		expect(root?.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		const projection = binding.coordinator.operatorProjection()
		expect(projection.attestedCount).toBe(0)
		expect(projection.verifiedCount).toBe(0)
		expect(projection.mandatoryOutstanding).toEqual(["root"])
	})
})

describe("AOF-01 W2 — request-lifetime conservation", () => {
	/**
	 * A DELAYED RESULT BELONGS TO THE REQUEST IT ANSWERED.
	 *
	 * A host observation can complete after the item has already left the
	 * awaiting window and issued a NEWER request. Its success must not settle
	 * the newer obligation: the request identity is the correlation, and the
	 * kernel — not the arrival order — decides admissibility.
	 */
	test("C22 — a delayed success belonging to R1 does not disturb R2", async () => {
		const workspace = tempRoot("c22")
		const binding = await openLedger({ label: "c22", workspace, completionCondition: PROSE_CONDITION })

		// 1. Commit request R1. The host cannot decide a prose condition, so the
		//    verdict is `unavailable` and the item waits on the host.
		const r1 = await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })
		expect(r1.ok).toBe(true)
		expect(r1.verification?.verdict).toBe("unavailable")
		const r1Revision = itemOf(binding, "root")?.pendingRequestRevision
		expect(r1Revision).not.toBeNull()

		// 2. Leave the awaiting window through selection. The accepted AOF-01
		//    repair consumes R1 with the window it identified.
		const selected = await invoke(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		expect(selected.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("in_progress")
		expect(itemOf(binding, "root")?.pendingRequestRevision).toBeNull()

		// 3. Commit request R2 — the obligation's CURRENT correlation identity.
		const r2 = await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })
		expect(r2.ok).toBe(true)
		const r2Revision = itemOf(binding, "root")?.pendingRequestRevision
		expect(r2Revision).not.toBeNull()
		expect(r2Revision).not.toBe(r1Revision)

		const conditionId = itemOf(binding, "root")?.conditionId as string
		const beforeRevision = binding.coordinator.model().revision
		const beforeToken = token(binding)
		const beforeReceipts = receiptVerdicts(binding, "root")
		const beforeActive = binding.coordinator.model().activeItemId

		// 4. Deliver a DELAYED SUCCESSFUL result belonging to R1 through the
		//    incumbent host settlement entry point, carrying R1's identity.
		const late = await binding.coordinator.consumeVerification(
			"root",
			"receipt-late-r1",
			"host_observation",
			"verified",
			conditionId,
			r1Revision as number,
		)
		expect(late.kind).toBe("refused")
		expect(late.kind === "refused" ? late.violation : "").toContain("verification_request_mismatch")

		// 5. R2 and the current obligation authority are UNCHANGED.
		expect(itemOf(binding, "root")?.pendingRequestRevision).toBe(r2Revision)
		expect(itemOf(binding, "root")?.state).toBe("awaiting_verification")
		expect(itemOf(binding, "root")?.state).not.toBe("verified")
		expect(receiptVerdicts(binding, "root")).toEqual(beforeReceipts)
		expect(binding.coordinator.model().revision).toBe(beforeRevision)
		expect(token(binding)).toBe(beforeToken)
		expect(binding.coordinator.model().activeItemId).toBe(beforeActive)
		expect(snapshotValid(binding.coordinator.model() as never)).toBe(true)
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(0)
		expect(projection.mandatoryOutstanding).toEqual(["root"])
	})

	/**
	 * TERMINAL ISOLATION: after a legitimate settlement the record is terminal,
	 * and a late successful result for an older request cannot reopen it,
	 * re-disposition it or add a receipt to it.
	 */
	test("C23 — a late result cannot alter a settled terminal disposition", async () => {
		const workspace = tempRoot("c23")
		const binding = await openLedger({ label: "c23", workspace, completionCondition: PROSE_CONDITION })
		const artifact = evidenceArtifact(workspace)

		const r1 = await invoke(binding, { operation: "request_verification", itemId: "root", expectedRevision: token(binding) })
		expect(r1.ok).toBe(true)
		const r1Revision = itemOf(binding, "root")?.pendingRequestRevision as number

		// Legitimate settlement through the authorized semantic route.
		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(attested.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("attested")
		const terminalRevision = binding.coordinator.model().revision
		const conditionId = itemOf(binding, "root")?.conditionId as string

		const late = await binding.coordinator.consumeVerification(
			"root",
			"receipt-late-r1",
			"host_observation",
			"verified",
			conditionId,
			r1Revision,
		)
		expect(late.kind).toBe("refused")
		expect(late.kind === "refused" ? late.violation : "").toContain("verification_without_request")

		// The terminal disposition is conserved EXACTLY.
		expect(binding.coordinator.model().revision).toBe(terminalRevision)
		expect(itemOf(binding, "root")?.state).toBe("attested")
		expect(itemOf(binding, "root")?.attestations?.length).toBe(1)
		expect(itemOf(binding, "root")?.pendingRequestRevision).toBeNull()
		expect(receiptVerdicts(binding, "root")).toEqual(["unavailable"])
		expect(binding.coordinator.operatorProjection().verifiedCount).toBe(0)
		expect(binding.coordinator.operatorProjection().attestedCount).toBe(1)
	})

	/**
	 * WITHDRAWAL CONSUMES THE REQUEST IDENTITY: a withdrawn item will never
	 * receive a host verdict, so leaving the awaiting window this way consumes
	 * the request — and a result that arrives afterwards cannot settle it.
	 */
	test("C24 — withdrawal consumes the request identity", async () => {
		const workspace = tempRoot("c24")
		const binding = await openLedger({ label: "c24", workspace, completionCondition: PROSE_CONDITION })
		const reason = "the objective is superseded and its obligation is retired"

		const requested = await invoke(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		const pending = itemOf(binding, "root")?.pendingRequestRevision
		expect(pending).not.toBeNull()

		const withdrawn = await binding.coordinator.withdraw("root", reason)
		expect(withdrawn.kind).toBe("committed")
		const root = itemOf(binding, "root")
		expect(root?.state).toBe("withdrawn")
		expect(root?.pendingRequestRevision).toBeNull()
		expect(root?.withdrawalReason).toBe(reason)

		// The consumed identity cannot settle the withdrawn obligation either.
		const late = await binding.coordinator.consumeVerification(
			"root",
			"receipt-after-withdrawal",
			"host_observation",
			"verified",
			root?.conditionId as string,
			pending as number,
		)
		expect(late.kind).toBe("refused")
		expect(itemOf(binding, "root")?.state).toBe("withdrawn")
		expect(receiptVerdicts(binding, "root")).toEqual(["unavailable"])
		expect(binding.coordinator.operatorProjection().verifiedCount).toBe(0)
	})

	/**
	 * A LEGITIMATE QUANTUM YIELD PRESERVES AN AWAITING REQUEST.
	 *
	 * `unfinishedState` leaves `AwaitingVerification` untouched, and a quantum
	 * boundary belongs only to the item that owns the active execution — so
	 * yielding the OWNER must not disturb another obligation's open request,
	 * and it must not invent one for the yielded item.
	 */
	test("C25 — a legitimate quantum yield preserves an awaiting request", async () => {
		const workspace = tempRoot("c25")
		const binding = await openLedger({ label: "c25", workspace, completionCondition: PROSE_CONDITION })

		const breakdown = await invoke(binding, {
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{ itemId: "step-a", title: "Execute the scoped step", verificationCondition: PROSE_CONDITION },
				{ itemId: "step-b", title: "Second scoped step", verificationCondition: PROSE_CONDITION },
			],
			expectedRevision: token(binding),
		})
		expect(breakdown.ok).toBe(true)

		const selected = await invoke(binding, { operation: "select", itemId: "step-a", expectedRevision: token(binding) })
		expect(selected.ok).toBe(true)
		expect(binding.coordinator.model().activeItemId).toBe("step-a")

		// The open request belongs to the OTHER scoped obligation.
		const requested = await invoke(binding, {
			operation: "request_verification",
			itemId: "step-b",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		const pending = itemOf(binding, "step-b")?.pendingRequestRevision
		expect(pending).not.toBeNull()
		expect(itemOf(binding, "step-b")?.state).toBe("awaiting_verification")

		const yieldCountBefore = itemOf(binding, "step-b")?.yieldCount ?? 0
		const yielded = await binding.coordinator.yieldQuantum("step-a", "yield")
		expect(yielded.kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBeNull()

		// The awaiting request is conserved EXACTLY across the yield.
		expect(itemOf(binding, "step-b")?.state).toBe("awaiting_verification")
		expect(itemOf(binding, "step-b")?.pendingRequestRevision).toBe(pending)
		expect(itemOf(binding, "step-b")?.yieldCount).toBe(yieldCountBefore)
		// And no request identity was invented for the yielded item.
		expect(itemOf(binding, "step-a")?.pendingRequestRevision).toBeNull()
	})

	/**
	 * A FIFTH WAY OUT OF THE AWAITING WINDOW — DECOMPOSITION.
	 *
	 * ACT-CLINEMM-ASSURANCE-OBLIGATION-FEASIBILITY-01 (AOF-01, final
	 * fix-forward). `propose_breakdown` and `decompose_item` share ONE kernel
	 * transition (`breakdown`), and it takes the parent out of the awaiting
	 * window. Before this correction that transition did NOT consume the
	 * parent's `pendingRequestRevision`, so the identity outlived the window it
	 * identifies (the accepted four-assignment repair covered
	 * select/block/unblock/withdraw, not decomposition).
	 *
	 * The residue was not inert: the host adapter composes a fresh request only
	 * when NO identity is present, so the stale identity made it skip the
	 * request while the kernel admitted an attestation only from
	 * `awaiting_verification`. A legitimately authorized semantic obligation
	 * therefore could never settle — its refusal prescribed a retry the stale
	 * identity blocked again.
	 *
	 * A request identity belongs to the waiting window, so decomposition now
	 * consumes it exactly as the accepted four transitions do. Nothing is
	 * granted: the parent still cannot settle while its scoped children are
	 * outstanding, a stale successful result settles nothing, no receipt is
	 * fabricated, nothing becomes verified, and the parent's own settlement
	 * still requires a live request.
	 */
	test("C27 — decomposition consumes the parent request identity and composes its settlement", async () => {
		const workspace = tempRoot("c27")
		const binding = await openLedger({ label: "c27", workspace, completionCondition: PROSE_CONDITION })
		const artifact = evidenceArtifact(workspace)

		const requested = await invoke(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("awaiting_verification")
		const r1 = itemOf(binding, "root")?.pendingRequestRevision
		expect(r1).not.toBeNull()

		// A decomposition that scopes real work is the ordinary reason to leave
		// the awaiting window this way.
		const decomposition = await invoke(binding, {
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [{ itemId: "child-a", title: "Scoped step", verificationCondition: PROSE_CONDITION }],
			expectedRevision: token(binding),
		})
		expect(decomposition.ok).toBe(true)
		expect(itemOf(binding, "root")?.state).toBe("in_progress")

		// A request identity belongs to the waiting window it identifies, so
		// leaving that window CONSUMES it. RED on the incumbent kernel: the
		// stale identity of R1 survived the decomposition here.
		const decomposedRoot = itemOf(binding, "root")
		expect(decomposedRoot?.childItemIds).toContain("child-a")
		expect(decomposedRoot?.pendingRequestRevision).toBeNull()

		// A DELAYED SUCCESSFUL RESULT FOR R1, delivered after the decomposition
		// and BEFORE any new request is committed, settles nothing at all: no
		// receipt, no revision, no ownership, no verification.
		const beforeRevision = binding.coordinator.model().revision
		const beforeToken = token(binding)
		const beforeReceipts = receiptVerdicts(binding, "root")
		const beforeActive = binding.coordinator.model().activeItemId
		const stale = await binding.coordinator.consumeVerification(
			"root",
			"receipt-stale-r1",
			"host_observation",
			"verified",
			decomposedRoot?.conditionId as string,
			// `expect(r1).not.toBeNull()` above establishes the precondition; the
			// same narrowing the earlier witnesses in this file use (L288).
			r1 as number,
		)
		expect(stale.kind).toBe("refused")
		expect(stale.kind === "refused" ? stale.violation : "").toContain("verification_without_request")
		expect(itemOf(binding, "root")?.state).toBe("in_progress")
		expect(itemOf(binding, "root")?.pendingRequestRevision).toBeNull()
		expect(receiptVerdicts(binding, "root")).toEqual(beforeReceipts)
		expect(binding.coordinator.model().revision).toBe(beforeRevision)
		expect(token(binding)).toBe(beforeToken)
		expect(binding.coordinator.model().activeItemId).toBe(beforeActive)
		expect(snapshotValid(binding.coordinator.model() as never)).toBe(true)

		// The parent is still held open on its unresolved child: consuming the
		// identity grants NO settlement authority, so the attempt settles
		// nothing at all.
		const blocked = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(blocked.ok).toBe(false)
		expect(blocked.reason ?? "").toContain("unresolved_children")
		expect(itemOf(binding, "root")?.attestations).toEqual([])

		// The scoped work is dispositioned through its own authorized route.
		const selectedChild = await invoke(binding, {
			operation: "select",
			itemId: "child-a",
			expectedRevision: token(binding),
		})
		expect(selectedChild.ok).toBe(true)
		const childSettled = await invoke(binding, {
			...attest(artifact, { itemId: "child-a", attestationId: "child-a-attestation" }),
			expectedRevision: token(binding),
		})
		expect(childSettled.ok).toBe(true)
		expect(itemOf(binding, "child-a")?.state).toBe("attested")

		// With the child dispositioned, the parent's ONE composed settlement
		// intent succeeds WITHOUT an additional explicit `request_verification`:
		// the adapter can open the window again because the stale identity is
		// gone. Under the stale identity this was refused with
		// `attestation_without_request`.
		const settled = await invoke(binding, {
			...attest(artifact, { attestationId: "root-after-child" }),
			expectedRevision: token(binding),
		})
		expect(settled.ok).toBe(true)
		const settledRoot = itemOf(binding, "root")
		expect(settledRoot?.state).toBe("attested")
		expect(settledRoot?.pendingRequestRevision).toBeNull()
		expect(settledRoot?.attestations?.length).toBe(1)

		// NO obligation is falsely verified: both settlements are semantic
		// attestations, the prose condition was never host-decidable, and the
		// stale success fabricated no receipt.
		expect(receiptVerdicts(binding, "root").every((verdict) => verdict === "unavailable")).toBe(true)
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(2)
		expect(projection.mandatoryOutstanding).toEqual([])
	})
})

describe("AOF-01 W3 — mechanical assurance conservation", () => {
	/**
	 * AN UNAVAILABLE HOST-VERIFICATION RESULT IS NOT AN ATTESTABLE ONE.
	 *
	 * The host policy DOES authorize semantic attestation here, so the refusal
	 * cannot come from the policy: it must come from the obligation's own
	 * committed assurance class. `unavailable` is conserved truthfully (no
	 * verified receipt is substituted for it) and the obligation stays open.
	 */
	test("C26 — an unavailable result is never settled by semantic attestation", async () => {
		const workspace = tempRoot("c26")
		const binding = await openLedger({
			label: "c26",
			workspace,
			completionCondition: PROSE_CONDITION,
			rootAssurance: TWL_ASSURANCE_HOST_VERIFICATION,
		})
		expect(itemOf(binding, "root")?.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		const artifact = evidenceArtifact(workspace)

		// The host performs the authorized request and reports the truth: no
		// verifier can decide this condition, so the verdict is `unavailable`.
		const requested = await invoke(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		expect(requested.verification?.verdict).toBe("unavailable")
		expect(itemOf(binding, "root")?.state).toBe("awaiting_verification")
		const pending = itemOf(binding, "root")?.pendingRequestRevision
		expect(pending).not.toBeNull()
		const revisionAfterRequest = binding.coordinator.model().revision

		// The model attempts the semantic route for a mechanical obligation.
		const attested = await invoke(binding, { ...attest(artifact), expectedRevision: token(binding) })
		expect(attested.ok).toBe(false)
		expect(attested.reason ?? "").toContain("host_verification_required")

		const root = itemOf(binding, "root")
		expect(root?.state).toBe("awaiting_verification")
		expect(root?.attestations).toEqual([])
		expect(root?.pendingRequestRevision).toBe(pending)
		expect(root?.assuranceRequirement).toBe(TWL_ASSURANCE_HOST_VERIFICATION)
		// The unavailable result is conserved TRUTHFULLY: no `verified` receipt
		// exists and no unverified result was substituted for the verification.
		expect(receiptVerdicts(binding, "root")).toEqual(["unavailable"])
		expect(binding.coordinator.model().revision).toBe(revisionAfterRequest)
		expect(snapshotValid(binding.coordinator.model() as never)).toBe(true)
		const projection = binding.coordinator.operatorProjection()
		expect(projection.verifiedCount).toBe(0)
		expect(projection.attestedCount).toBe(0)
		expect(projection.mandatoryOutstanding).toEqual(["root"])
	})
})
