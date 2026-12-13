/**
 * ACT-CLINEMM-OBLIGATION-VERIFICATION-PRODUCER-COVERAGE-01 (OVPC-01) — W3.
 *
 * THE DECISIVE OBLIGATION-LEVEL VERIFICATION COMPOSITION WITNESS.
 *
 * WHAT THIS QUALIFIES
 * -------------------
 * The incident reported, across many engineering sessions:
 *
 *     executable qualification: satisfied
 *     obligations:              verified = 0, attested = N
 *     verification receipts:    unavailable = N
 *
 * and asked WHY real executable engineering evidence never produced
 * obligation-level verification receipts. This witness answers it by exercising
 * ONE complete verification trajectory per class through the REAL production
 * ingress — `buildTaskWorkLedgerTool` (the single model-callable tool) over
 * `openTaskWorkLedgerForSession` (the real session binding, durable sidecar
 * store and compiled Elm kernel). Nothing is stubbed except the temporary
 * filesystem root.
 *
 * THE TWO CLASSES, ESTABLISHED SEPARATELY
 * ---------------------------------------
 *   1. A SUPPORTED machine-checkable condition (`exists:` / `structure:`)
 *      commits a real `host:` receipt with verdict `verified` and settles the
 *      obligation as `verified`. The obligation-level executable producer is
 *      present, registered and reachable in production. (AC01)
 *
 *   2. A PROSE condition is `semantic_claim`. `verifyItemContract` answers
 *      `unavailable` BY DESIGN — no host authority establishes the semantic
 *      correctness of prose — and under `semantic_attestation_authorized` the
 *      item then settles by `attest_completion`. That is EXACTLY the reported
 *      `verified = 0 / attested = N / unavailable = N` pattern, and it is
 *      CORRECT behaviour, not a producer defect. (Incident reproduction)
 *
 * The remaining cases are the adversarial controls that must never produce a
 * verified obligation: an unmet predicate, a wrong subject, unsupported
 * reserved syntax, a model-authored "PASS" file, and a duplicate request.
 *
 * WHAT THIS IS NOT
 * ----------------
 * No verdict is injected, no Elm model is mutated by hand, no internal verifier
 * is called on a path the production request cannot reach, and no model prose is
 * substituted for authoritative evidence. `attest_completion` here is a real
 * attestation through the real tool; it is never presented as host verification.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real tool + real coordinator + real
 * compiled Elm kernel; scripted inputs, temporary filesystem).
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-ovpc01-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

interface OpenOptions {
	readonly label: string
	readonly workspaceRoots: readonly string[]
	/** The HOST establishes the effective policy BEFORE model execution. */
	readonly semanticAuthorized?: boolean
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const sessionsDir = tempRoot(`${options.label}-sessions`)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "OVPC-01 obligation-level verification composition",
		completionCondition: null,
		items: [],
		enabled: true,
		sessionsDir,
		workspaceRoots: options.workspaceRoots,
		...(options.semanticAuthorized === true
			? { completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED }
			: {}),
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function item(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

function token(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

function propose(binding: TaskWorkLedgerSessionBinding, items: Record<string, unknown>[]) {
	return invokeTool(binding, {
		operation: "propose_breakdown",
		expectedRevision: token(binding),
		parentItemId: "root",
		items,
	})
}

function digest(file: string): string {
	return createHash("sha256").update(fs.readFileSync(file)).digest("hex")
}

describe("OVPC-01 W3 — obligation-level verification composition through the real tool ingress", () => {
	test("AC01: a SUPPORTED machine-checkable condition commits a verified host receipt and settles the obligation verified", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "ac01", workspaceRoots: [workspace] })

		// A real engineering artifact, produced once by ordinary work.
		const artifact = path.join(workspace, "reports", "phase0.md")
		fs.mkdirSync(path.dirname(artifact), { recursive: true })

		// 1. ACTUAL obligation declaration through the real tool.
		const proposal = await propose(binding, [
			{ itemId: "phase0", title: "Produce the phase0 report", verificationCondition: "exists:reports/phase0.md" },
		])
		expect(proposal.ok).toBe(true)
		// The HOST derived the assurance class from the CONDITION, not from the model.
		expect(item(binding, "phase0")?.assuranceRequirement).toBe("host_verification")
		expect(item(binding, "phase0")?.verificationCondition).toBe("exists:reports/phase0.md")

		// The engineering work produces the artifact.
		fs.writeFileSync(artifact, "# phase 0\nall markers present\n")
		const producedDigest = digest(artifact)

		// 2. ACTUAL verification request through the real production ingress.
		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "phase0",
		})
		expect(verification.ok).toBe(true)

		// 3. The ACTUAL host observation is reported back (verdict + cause).
		expect(verification.verification.verdict).toBe("verified")
		expect(verification.verification.cause).toContain("artifact present")
		// 4. A REAL host receipt identity — never a model-supplied one.
		expect(verification.verification.receiptId).toMatch(/^host:phase0:artifact_exists:/)

		// 5. The COMMITTED obligation state and the durable receipt.
		const settled = item(binding, "phase0")
		expect(settled?.state).toBe("verified")
		const receipt = settled?.receipts.at(-1)
		expect(receipt?.verdict).toBe("verified")
		expect(receipt?.source).toBe("host_observation")
		expect(receipt?.receiptId).toMatch(/^host:phase0:artifact_exists:/)

		// 6. THE DENOMINATOR: one host-verified obligation, zero attestations.
		expect(verification.projection.verifiedCount).toBe(1)
		expect(verification.projection.attestedCount).toBe(0)

		// AC04/AC15 — EVIDENCE REUSE AND EXECUTION CARDINALITY.
		// `exists:` is a read-only OBSERVATION of an artifact ordinary work already
		// produced. Verification does not re-run, regenerate or rewrite it.
		expect(digest(artifact)).toBe(producedDigest)
		expect(fs.readFileSync(artifact, "utf8")).toBe("# phase 0\nall markers present\n")

		// A host-verification obligation can NEVER be discharged by a model account.
		const attest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "phase0",
			account: "The phase report is complete",
			evidenceRefs: ["reports/phase0.md"],
		})
		expect(attest.ok).toBe(false)
		expect(item(binding, "phase0")?.state).toBe("verified")
	})

	test("INCIDENT PATTERN: a PROSE condition yields `unavailable` by design and settles by attestation — exactly the reported verified=0 / attested=N / unavailable=N", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "pattern", workspaceRoots: [workspace], semanticAuthorized: true })

		const artifact = path.join(workspace, "report.md")
		fs.writeFileSync(artifact, "# findings\nthe predicate was reproduced\n")

		const proposal = await propose(binding, [
			{
				itemId: "investigate",
				title: "Investigate the reported predicate",
				// Free-text engineering claim: NOT a reserved machine condition.
				verificationCondition:
					"The investigation establishes that the predicate reproduces under the incumbent seam",
			},
		])
		expect(proposal.ok).toBe(true)
		// Under an authorizing host policy a semantic claim is attestation-eligible.
		expect(item(binding, "investigate")?.assuranceRequirement).toBe("semantic_attestation")

		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "investigate",
		})
		expect(verification.ok).toBe(true)

		// THE OBSERVED INCIDENT RECEIPT, explained: no host authority establishes
		// the semantic correctness of prose. `unavailable` is NOT a failed check
		// and NOT a negative engineering outcome.
		expect(verification.verification.verdict).toBe("unavailable")
		expect(verification.verification.cause).toContain("no host authority establishes semantic correctness")
		expect(item(binding, "investigate")?.state).not.toBe("verified")
		expect(item(binding, "investigate")?.state).toBe("awaiting_verification")

		// The incumbent authorized semantic path legitimately settles it.
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "investigate",
			account: "Reproduced the predicate against the incumbent seam with the recorded evidence.",
			evidenceRefs: ["report.md"],
		})
		expect(attested.ok).toBe(true)
		expect(item(binding, "investigate")?.state).toBe("attested")

		// THE EXACT REPORTED SHAPE — and it is truthful: attested work is not
		// host-verified work, so `verifiedCount` stays 0.
		expect(attested.projection.verifiedCount).toBe(0)
		expect(attested.projection.attestedCount).toBe(1)
		// The unavailable receipt is retained as the historical record of the request.
		expect(item(binding, "investigate")?.receipts.some((entry) => entry.verdict === "unavailable")).toBe(true)
	})
	test("AC02: an applicable check that does not hold yields an honest `unverified` verdict, never `verified`", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "ac02", workspaceRoots: [workspace] })

		const proposal = await propose(binding, [
			{
				itemId: "missing",
				title: "A report that does not exist",
				verificationCondition: "exists:reports/not-yet.md",
			},
		])
		expect(proposal.ok).toBe(true)

		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "missing",
		})
		expect(verification.ok).toBe(true)
		// The predicate is FALSE: honest non-success, and the obligation stays owed.
		expect(verification.verification.verdict).toBe("unverified")
		expect(item(binding, "missing")?.state).not.toBe("verified")
		expect(item(binding, "missing")?.receipts.at(-1)?.verdict).toBe("unverified")
		expect(item(binding, "missing")?.pendingRequestRevision).toBeNull()
		expect(verification.projection.verifiedCount).toBe(0)
	})

	test("AC05/AC07: a successful but UNRELATED artifact cannot verify the obligation (wrong subject refused)", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "ac05", workspaceRoots: [workspace] })

		fs.mkdirSync(path.join(workspace, "reports"), { recursive: true })
		const proposal = await propose(binding, [
			{ itemId: "wanted", title: "The wanted artifact", verificationCondition: "exists:reports/wanted.md" },
			{ itemId: "other", title: "An unrelated artifact", verificationCondition: "exists:reports/other.md" },
		])
		expect(proposal.ok).toBe(true)

		// Only the UNRELATED artifact is produced.
		fs.writeFileSync(path.join(workspace, "reports", "other.md"), "# other\n")

		const wanted = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "wanted",
		})
		// A present-but-different artifact does not establish THIS subject.
		expect(wanted.verification.verdict).toBe("unverified")
		expect(item(binding, "wanted")?.state).not.toBe("verified")

		// The matching subject does verify — the discriminator is the SUBJECT.
		const other = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "other",
		})
		expect(other.verification.verdict).toBe("verified")
		expect(item(binding, "other")?.state).toBe("verified")
	})

	test("AC10: unsupported reserved syntax is refused by default — it is never silently verified", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "ac10", workspaceRoots: [workspace] })
		fs.writeFileSync(path.join(workspace, "a.txt"), "A\n")
		fs.writeFileSync(path.join(workspace, "b.txt"), "B\n")

		// A COMPOUND reserved shape declares machine intent but has no accepted
		// meaning: default-deny, and nothing is committed.
		const before = JSON.stringify(binding.coordinator.model().items)
		const refused = await propose(binding, [
			{ itemId: "compound", title: "Compound", verificationCondition: "exists:a.txt|exists:b.txt" },
		])
		expect(refused.ok).toBe(false)
		expect(item(binding, "compound")).toBeUndefined()
		expect(JSON.stringify(binding.coordinator.model().items)).toBe(before)
	})

	test("AC12: a model-authored file containing PASS does not elevate a prose claim into a verified obligation", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "ac12", workspaceRoots: [workspace], semanticAuthorized: true })

		// The model writes its own "success" artifact.
		fs.writeFileSync(path.join(workspace, "pass.txt"), "PASS\nALL TESTS GREEN\n")

		const proposal = await propose(binding, [
			{
				itemId: "claim",
				title: "The whole canonical suite passes",
				verificationCondition: "The canonical suite passes and the result is trustworthy",
			},
		])
		expect(proposal.ok).toBe(true)

		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "claim",
		})
		// A model-generated PASS file is not a trusted test receipt: prose stays
		// `unavailable` and NO authority elevation occurs.
		expect(verification.verification.verdict).toBe("unavailable")
		expect(item(binding, "claim")?.state).not.toBe("verified")
		expect(verification.projection.verifiedCount).toBe(0)
	})

	test("AC13/AC14: a duplicate verification request does not double-settle the obligation", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "dup", workspaceRoots: [workspace] })
		fs.mkdirSync(path.join(workspace, "reports"), { recursive: true })
		fs.writeFileSync(path.join(workspace, "reports", "done.md"), "# done\n")

		const proposal = await propose(binding, [
			{ itemId: "done", title: "The done artifact", verificationCondition: "exists:reports/done.md" },
		])
		expect(proposal.ok).toBe(true)

		const first = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "done",
		})
		expect(first.verification.verdict).toBe("verified")
		expect(first.projection.verifiedCount).toBe(1)

		// A second request on an already-verified obligation cannot inflate the count.
		await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "done",
		})
		expect(item(binding, "done")?.state).toBe("verified")
		expect(binding.projection().verifiedCount).toBe(1)
	})

})
