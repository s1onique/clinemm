/**
 * ACT-CLINEMM-SEMANTIC-VERIFICATION-ROUNDTRIP-ELIMINATION-01 (SVRE-01) — W1.
 *
 * THE DECISIVE DISCRIMINATOR: is a model-facing `request_verification` a REAL
 * prerequisite for settling an obligation that trusted host authority has
 * already classified as requiring semantic attestation?
 *
 * WHAT THIS EXERCISES
 * -------------------
 * The REAL model-facing ingress (`buildTaskWorkLedgerTool`, the single
 * `task_work_ledger` tool) over `openTaskWorkLedgerForSession` (the real
 * session binding, durable sidecar store and the compiled Elm kernel). Nothing
 * is stubbed except the temporary filesystem root — this is the same
 * composition the incumbent OVPC-01 witness
 * (`task-work-ledger.obligation-verification-producer-coverage01.ovpc01.test.ts`)
 * uses, extended rather than replaced.
 *
 * THE ARMS
 * --------
 *   ARM-A  direct `attest_completion`, NO preceding `request_verification`.
 *   ARM-B  the incumbent two-call path (`request_verification` → unavailable →
 *          `attest_completion`) as the positive conservation control.
 *   ARM-C  an OUTSTANDING `exists:` obligation — the semantic account must not
 *          discharge it, and the genuine machine path must still verify it.
 *   ARM-D  semantic attestation FORBIDDEN by the effective policy.
 *   ARM-E  semantic child / semantic root with settled children / root with
 *          unresolved children.
 *
 * WHAT THIS IS NOT
 * ----------------
 * No verdict is injected, no Elm model is mutated by hand, no receipt is
 * fabricated. When ARM-A's composed path runs, the host really does open and
 * settle a verification request internally, so the `unavailable` receipt it
 * commits is a GENUINE host observation and is asserted as such. It is never
 * presented as verification success, and `verifiedCount` never moves.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real tool + real coordinator + real
 * compiled Elm kernel; scripted inputs, temporary filesystem). A separate
 * `request_verification` behind the model's back is NOT counted as a
 * model-facing call: the cardinality asserted here is MODEL-FACING tool
 * invocations, not provider requests, which this seam cannot observe.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	TWL_ASSURANCE_HOST_VERIFICATION,
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import {
	contractForItem,
	openTaskWorkLedgerForSession,
	type TaskWorkLedgerSessionBinding,
} from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-svre01-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

/**
 * One model-facing session: every `call` is ONE tool invocation, which is what
 * the model actually spends. Internal transitions composed inside that single
 * invocation are counted separately from the tool's own reported `steps`.
 */
interface Session {
	readonly binding: TaskWorkLedgerSessionBinding
	/** The model-facing operations this session issued, in order. */
	readonly calls: string[]
	call(input: Record<string, unknown>): Promise<any>
}

async function openSession(options: {
	label: string
	workspaceRoots: readonly string[]
	/** The HOST establishes the effective policy BEFORE model execution. */
	semanticAuthorized?: boolean
}): Promise<Session> {
	const sessionsDir = tempRoot(`${options.label}-sessions`)
	// PRODUCTION ROOT-ASSURANCE DERIVATION (`session-host.ts:3922`): the HOST
	// derives the ROOT's assurance class from the ROOT's OWN authorized
	// condition and the effective policy — never from the model. `session-binding`
	// defaults it to `host_verification` when it is not supplied, so the harness
	// reproduces the production rule here instead of relying on that default.
	const completionPolicy =
		options.semanticAuthorized === true ? TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED : TWL_POLICY_HOST_VERIFICATION_ONLY
	const rootAssurance =
		completionPolicy === TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED &&
		contractForItem({ itemId: "root", verificationCondition: null }).kind === "semantic_claim"
			? TWL_ASSURANCE_SEMANTIC_ATTESTATION
			: TWL_ASSURANCE_HOST_VERIFICATION
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "SVRE-01 direct semantic settlement discriminator",
		completionCondition: null,
		items: [],
		enabled: true,
		sessionsDir,
		workspaceRoots: options.workspaceRoots,
		completionPolicy,
		rootAssurance,
	})
	expect(binding).not.toBeNull()
	const attached = binding as TaskWorkLedgerSessionBinding
	const calls: string[] = []
	return {
		binding: attached,
		calls,
		async call(input: Record<string, unknown>): Promise<any> {
			calls.push(String(input.operation))
			const tool = buildTaskWorkLedgerTool(attached, () => true)
			const raw = await tool.execute(input, {} as never)
			return Array.isArray(raw) ? raw[0] : raw
		},
	}
}

function item(session: Session, itemId: string) {
	return session.binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

function token(session: Session): number {
	return session.binding.coordinator.engineeringRevisionValue()
}

/** Declare child obligations through the real tool, under the durable root. */
function propose(session: Session, items: Record<string, unknown>[]) {
	return session.call({
		operation: "propose_breakdown",
		expectedRevision: token(session),
		parentItemId: "root",
		items,
	})
}

/** The operation names the tool reported as COMPOSED inside one invocation. */
function composedOperations(response: any): string[] {
	const steps = response?.steps
	if (!Array.isArray(steps)) return []
	return steps.map((step: { operation: string }) => step.operation)
}

/** A free-text engineering claim: NOT reserved machine syntax -> `semantic_claim`. */
const SEMANTIC_CONDITION =
	"The investigation establishes that the reported predicate reproduces against the incumbent production seam"

describe("SVRE-01 W1 — is a model-facing request_verification a real prerequisite for semantic settlement?", () => {
	test("ARM-A: DIRECT attest_completion settles an authorized semantic obligation in ONE model-facing call", async () => {
		const workspace = tempRoot("ws")
		const session = await openSession({ label: "arm-a", workspaceRoots: [workspace], semanticAuthorized: true })

		// The evidence the model will cite really exists (ordinary work produced it).
		fs.writeFileSync(path.join(workspace, "report.md"), "# findings\nthe predicate reproduces\n")

		// 1. The obligation is declared through the real tool. The HOST derives
		//    the assurance class from the CONDITION — never from the model.
		const proposal = await propose(session, [
			{ itemId: "investigate", title: "Investigate the predicate", verificationCondition: SEMANTIC_CONDITION },
		])
		expect(proposal.ok).toBe(true)
		expect(item(session, "investigate")?.assuranceRequirement).toBe("semantic_attestation")
		// The effective policy really authorizes semantic attestation.
		expect(session.binding.coordinator.model().completionPolicy).toBe("semantic_attestation_authorized")
		// The item is in an ordinary OPEN state with no request outstanding.
		expect(item(session, "investigate")?.state).toBe("pending")
		expect(item(session, "investigate")?.pendingRequestRevision).toBeNull()

		// 2. THE DISCRIMINATOR: attest directly. NO request_verification is issued.
		const attested = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "investigate",
			account: "Reproduced the predicate against the incumbent production seam; the recorded report is the evidence.",
			evidenceRefs: ["report.md"],
		})

		// DIRECT_SEMANTIC_ATTESTATION = ACCEPTED
		expect(attested.ok).toBe(true)
		expect(attested.disposition).toBe("committed")

		// 3. The COMMITTED kernel state — not a printed log.
		expect(item(session, "investigate")?.state).toBe("attested")
		expect(item(session, "investigate")?.attestations).toHaveLength(1)

		// 4. The host COMPOSED the existing transitions inside the one call:
		//    request_verification, then the attestation. This is the internal
		//    cardinality, reported by the tool itself.
		expect(composedOperations(attested)).toEqual(["request_verification", "attest_completion"])

		// 5. EXACTLY ONE model-facing call reached the settlement.
		expect(session.calls).toEqual(["propose_breakdown", "attest_completion"])
		expect(session.calls.filter((operation) => operation === "request_verification")).toHaveLength(0)
		expect(session.calls.filter((operation) => operation === "attest_completion")).toHaveLength(1)

		// 6. RECEIPT TRUTHFULNESS: the composed request really executed, so its
		//    `unavailable` receipt is a GENUINE host observation of a semantic
		//    claim. It is conserved and is NOT verification success.
		const receipts = item(session, "investigate")?.receipts ?? []
		expect(receipts).toHaveLength(1)
		expect(receipts[0].verdict).toBe("unavailable")
		expect(receipts[0].source).toBe("host_observation")
		expect(receipts[0].receiptId).toMatch(/^host:investigate:semantic_claim:/)

		// 7. NO authority was manufactured: attested work is not verified work.
		expect(item(session, "investigate")?.state).not.toBe("verified")
		expect(session.binding.projection().verifiedCount).toBe(0)
		expect(session.binding.projection().attestedCount).toBe(1)
	})

	test("ARM-B: the INCUMBENT two-call semantic path is conserved (request_verification -> unavailable -> attest_completion)", async () => {
		const workspace = tempRoot("ws")
		const session = await openSession({ label: "arm-b", workspaceRoots: [workspace], semanticAuthorized: true })
		fs.writeFileSync(path.join(workspace, "report.md"), "# findings\nthe predicate reproduces\n")

		const proposal = await propose(session, [
			{ itemId: "investigate", title: "Investigate the predicate", verificationCondition: SEMANTIC_CONDITION },
		])
		expect(proposal.ok).toBe(true)
		const revisionBefore = token(session)

		// 1. The explicit request. The host answers with the semantic residue.
		const requested = await session.call({
			operation: "request_verification",
			expectedRevision: token(session),
			itemId: "investigate",
		})
		expect(requested.ok).toBe(true)
		expect(requested.verification.verdict).toBe("unavailable")
		expect(requested.verification.receiptId).toMatch(/^host:investigate:semantic_claim:/)

		// 2. The intermediate COMMITTED state and the request identity binding.
		const awaiting = item(session, "investigate")
		expect(awaiting?.state).toBe("awaiting_verification")
		expect(awaiting?.pendingRequestRevision).not.toBeNull()
		expect(awaiting?.receipts.at(-1)?.verdict).toBe("unavailable")
		expect(awaiting?.receipts.at(-1)?.source).toBe("host_observation")
		// The request advanced the engineering revision.
		expect(token(session)).not.toBe(revisionBefore)

		// 3. The attestation settles it.
		const attested = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "investigate",
			account: "Reproduced the predicate against the incumbent production seam; the recorded report is the evidence.",
			evidenceRefs: ["report.md"],
		})
		expect(attested.ok).toBe(true)

		// 4. Final COMMITTED state and accounting.
		expect(item(session, "investigate")?.state).toBe("attested")
		expect(item(session, "investigate")?.attestations).toHaveLength(1)
		expect(session.binding.projection().verifiedCount).toBe(0)
		expect(session.binding.projection().attestedCount).toBe(1)
		// The historical unavailable receipt is preserved exactly.
		expect(item(session, "investigate")?.receipts).toHaveLength(1)
		expect(item(session, "investigate")?.receipts.at(-1)?.verdict).toBe("unavailable")
		// Two model-facing calls reached the settlement in this arm.
		expect(session.calls).toEqual(["propose_breakdown", "request_verification", "attest_completion"])
	})

	test("ARM-C: an OUTSTANDING machine-checkable obligation cannot be settled by the semantic account, and the real machine path still verifies it", async () => {
		const workspace = tempRoot("ws")
		const session = await openSession({ label: "arm-c", workspaceRoots: [workspace], semanticAuthorized: true })
		fs.writeFileSync(path.join(workspace, "report.md"), "# findings\n")

		const proposal = await propose(session, [
			{ itemId: "artifact", title: "The authorized artifact", verificationCondition: "exists:reports/artifact.md" },
		])
		expect(proposal.ok).toBe(true)
		// The HOST derived host_verification from the CONDITION.
		expect(item(session, "artifact")?.assuranceRequirement).toBe("host_verification")
		expect(item(session, "artifact")?.state).toBe("pending")

		// 1. MACHINE_VERIFICATION_BYPASS: attempt the semantic account FIRST,
		//    while the obligation is genuinely OUTSTANDING. Testing it only after
		//    settlement would confound assurance refusal with settled-state refusal.
		const bypass = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "artifact",
			account: "I state that the artifact is complete and correct.",
			evidenceRefs: ["report.md"],
		})
		expect(bypass.ok).toBe(false)
		// A host-verification obligation can never be attested.
		expect(item(session, "artifact")?.state).not.toBe("attested")
		expect(item(session, "artifact")?.state).not.toBe("verified")
		expect(item(session, "artifact")?.attestations).toEqual([])
		expect(session.binding.projection().verifiedCount).toBe(0)
		expect(session.binding.projection().attestedCount).toBe(0)

		// 2. The genuine machine condition is then satisfied by ordinary work.
		fs.mkdirSync(path.join(workspace, "reports"), { recursive: true })
		fs.writeFileSync(path.join(workspace, "reports", "artifact.md"), "# artifact\nthe authorized artifact\n")

		const verified = await session.call({
			operation: "request_verification",
			expectedRevision: token(session),
			itemId: "artifact",
		})
		expect(verified.ok).toBe(true)
		expect(verified.verification.verdict).toBe("verified")
		expect(verified.verification.receiptId).toMatch(/^host:artifact:artifact_exists:/)

		// 3. Genuine host verification, committed.
		expect(item(session, "artifact")?.state).toBe("verified")
		expect(item(session, "artifact")?.receipts.at(-1)?.verdict).toBe("verified")
		expect(item(session, "artifact")?.receipts.at(-1)?.source).toBe("host_observation")
		expect(session.binding.projection().verifiedCount).toBe(1)
		expect(session.binding.projection().attestedCount).toBe(0)
	})

	test("ARM-D: semantic attestation FORBIDDEN by the effective policy is refused, even directly", async () => {
		const workspace = tempRoot("ws")
		// The host does NOT authorize semantic attestation.
		const session = await openSession({ label: "arm-d", workspaceRoots: [workspace] })
		expect(session.binding.coordinator.model().completionPolicy).toBe("host_verification_only")
		fs.writeFileSync(path.join(workspace, "report.md"), "# findings\n")

		const proposal = await propose(session, [
			{ itemId: "claim", title: "A semantic claim", verificationCondition: SEMANTIC_CONDITION },
		])
		expect(proposal.ok).toBe(true)
		// Without the authorizing policy the semantic claim is NOT attestable.
		expect(item(session, "claim")?.assuranceRequirement).toBe("host_verification")

		const refused = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "claim",
			account: "The claim holds.",
			evidenceRefs: ["report.md"],
		})
		expect(refused.ok).toBe(false)
		expect(item(session, "claim")?.state).not.toBe("attested")
		expect(item(session, "claim")?.attestations).toEqual([])
		expect(session.binding.projection().attestedCount).toBe(0)
	})

	test("ARM-E: the settlement requirement is NOT root-specific — a semantic child, a semantic root with settled children, and a root with unresolved children", async () => {
		const workspace = tempRoot("ws")
		const session = await openSession({ label: "arm-e", workspaceRoots: [workspace], semanticAuthorized: true })
		fs.writeFileSync(path.join(workspace, "report.md"), "# findings\n")

		const proposal = await propose(session, [
			{ itemId: "c1", title: "First semantic child", verificationCondition: SEMANTIC_CONDITION },
			{ itemId: "c2", title: "Second semantic child", verificationCondition: SEMANTIC_CONDITION },
		])
		expect(proposal.ok).toBe(true)

		// (a) A semantic CHILD settles directly, with no verification request.
		const childAttested = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "c1",
			account: "The first child's investigation is complete and its evidence is recorded.",
			evidenceRefs: ["report.md"],
		})
		expect(childAttested.ok).toBe(true)
		expect(item(session, "c1")?.state).toBe("attested")

		// (b) A root with an UNRESOLVED child is REFUSED — unresolved-child
		//     authority is preserved and is never laundered by a composed
		//     verification request.
		const blockedRoot = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "root",
			account: "The whole objective is complete.",
			evidenceRefs: ["report.md"],
		})
		expect(blockedRoot.ok).toBe(false)
		expect(blockedRoot.reason).toBe("unresolved_children:root")
		expect(blockedRoot.blockedBy).toEqual(["c2"])
		expect(item(session, "root")?.state).not.toBe("attested")
		// The refusal happened BEFORE any request was composed.
		expect(composedOperations(blockedRoot)).toEqual([])
		expect(item(session, "root")?.receipts).toEqual([])

		// (c) Settle the remaining child directly, then the semantic ROOT
		//     settles directly — again with no separate verification request.
		const secondChild = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "c2",
			account: "The second child's investigation is complete and its evidence is recorded.",
			evidenceRefs: ["report.md"],
		})
		expect(secondChild.ok).toBe(true)
		expect(item(session, "c2")?.state).toBe("attested")
		// The root's own condition still governs it: children do not settle it.
		expect(item(session, "root")?.state).not.toBe("attested")

		const rootAttested = await session.call({
			operation: "attest_completion",
			expectedRevision: token(session),
			itemId: "root",
			account: "Every child obligation is dispositioned and the root's own condition is established.",
			evidenceRefs: ["report.md"],
		})
		expect(rootAttested.ok).toBe(true)
		expect(item(session, "root")?.state).toBe("attested")
		expect(composedOperations(rootAttested)).toEqual(["request_verification", "attest_completion"])

		// The model never issued a request_verification in this whole trajectory.
		expect(session.calls.filter((operation) => operation === "request_verification")).toHaveLength(0)
		expect(session.calls).toEqual([
			"propose_breakdown",
			"attest_completion",
			"attest_completion",
			"attest_completion",
			"attest_completion",
		])
		// Accounting: three attested obligations, zero verified ones.
		expect(session.binding.projection().attestedCount).toBe(3)
		expect(session.binding.projection().verifiedCount).toBe(0)
	})
})
