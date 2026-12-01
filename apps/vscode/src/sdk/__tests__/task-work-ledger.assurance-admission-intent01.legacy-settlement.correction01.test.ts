/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W2) — LEGACY
 * SETTLEMENT DISCRIMINATOR.
 *
 * The predecessor legacy controls handed a condition STRING to `contractForItem`
 * and called that "an already-committed malformed obligation". That is not a
 * committed obligation: nothing was durable, nothing was restored, and the
 * settlement boundary was never exercised. This discriminator loads a GENUINELY
 * COMMITTED one.
 *
 * The two fixtures under
 * `.factory/evidence/ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01/fixtures/`
 * are durable TWL sidecars produced by the ACTUAL PREDECESSOR PRODUCTION
 * IMPLEMENTATION (source tree of commit 162a16b2b, the reviewed head), driving the
 * real tool -> real coordinator -> real compiled Elm kernel -> real sidecar store:
 *
 *   aaei01-predecessor-legacy.work-ledger.json
 *       session initialized with a prose root condition under
 *       `semantic_attestation_authorized`, then `proposeBreakdown` committed ONE
 *       EXACT dogfood-08 malformed reserved condition
 *       (`structure:docs/round-c/repo-identity.md|HEAD 42de653b...`, pipe instead of
 *       the path/marker colon) as a `semantic_attestation` CHILD obligation.
 *       sha256 6fb0adc49f828cccf242c6a949332ff096c3add005b451669e6ad0f18a309d5b
 *
 *   aaei01-predecessor-legacy-attested.work-ledger.json
 *       the same, with the predecessor additionally settling that obligation by
 *       model attestation — a HISTORICAL TERMINAL DISPOSITION this correction must
 *       conserve untouched.
 *       sha256 6c08e18679d0a93c9be5da6d05779a87db4f50062e928b1857b057bc5a4b1a53
 *
 * The snapshots are opened through the CORRECTED production restore path
 * (`openTaskWorkLedgerForSession` -> `TaskWorkLedgerCoordinator.open` ->
 * `restore_snapshot`) and then driven through the REAL task_work_ledger tool and
 * the coordinator, with legitimate evidence and the existing settlement
 * prerequisites.
 *
 * RED, on the pre-correction settlement boundary: the malformed obligation was
 * STILL attestation-dischargeable. `attest_completion` committed, the child became
 * `attested`, that satisfied the parent's outstanding-child contract, and a
 * PREMATURE PARENT ATTESTATION COMMITTED (`root` became `attested`). Reproduced
 * from the durable fixture before the correction; GREEN after it. No kernel change
 * was needed, and the committed record is never rewritten — what the correction
 * refuses is a NEW semantic discharge of it.
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { defaultVerificationDeps, verifyItemContract } from "../task-work-ledger/host-verification"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

/** The exact condition the dogfood-08 session committed, preserved verbatim. */
const DOGFOOD08_REPO_IDENTITY = "structure:docs/round-c/repo-identity.md|HEAD 42de653b59708e712d694aeb9732f822b7f8fe5b"

const FIXTURE_DIR = path.resolve(
	__dirname,
	"../../../../../.factory/evidence/ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01/fixtures",
)
const OUTSTANDING_FIXTURE = "aaei01-predecessor-legacy"
const ATTESTED_FIXTURE = "aaei01-predecessor-legacy-attested"
/** Digests of the preserved durable snapshots (the fixtures are never regenerated). */
const FIXTURE_DIGESTS: Record<string, string> = {
	"aaei01-predecessor-legacy.work-ledger.json": "6fb0adc49f828cccf242c6a949332ff096c3add005b451669e6ad0f18a309d5b",
	"aaei01-predecessor-legacy-attested.work-ledger.json": "6c08e18679d0a93c9be5da6d05779a87db4f50062e928b1857b057bc5a4b1a53",
}

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-legacy-settlement-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

interface Restored {
	readonly binding: TaskWorkLedgerSessionBinding
	readonly workspace: string
	readonly sessionsDir: string
}

/** Copy the durable predecessor snapshot into a fresh sessions dir and RESTORE it. */
async function restoreFixture(fixtureSessionId: string, label: string): Promise<Restored> {
	const sessionsDir = tempRoot(`${label}-sessions`)
	for (const name of fs.readdirSync(FIXTURE_DIR)) {
		if (!name.startsWith(fixtureSessionId)) continue
		fs.copyFileSync(path.join(FIXTURE_DIR, name), path.join(sessionsDir, name))
	}
	const workspace = tempRoot(`${label}-ws`)
	fs.mkdirSync(path.join(workspace, "docs", "round-c"), { recursive: true })
	// A LEGITIMATE, EXISTING observation inside the host's authority: the evidence a
	// model would cite for this obligation, and the artifact the corrected syntax
	// points at.
	fs.writeFileSync(path.join(workspace, "docs", "round-c", "observed.md"), "HEAD 42de653b59708e712d694aeb9732f822b7f8fe5b\n")
	const binding = await openTaskWorkLedgerForSession({
		sessionId: fixtureSessionId,
		taskId: fixtureSessionId,
		objective: "restored predecessor ledger",
		completionCondition: null,
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspace],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(binding, "the durable predecessor snapshot must restore").not.toBeNull()
	return { binding: binding as TaskWorkLedgerSessionBinding, workspace, sessionsDir }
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

/** The preserved fixtures really are the snapshots the digests name. */
function assertFixtureIntegrity(): void {
	for (const [name, digest] of Object.entries(FIXTURE_DIGESTS)) {
		expect(
			createHash("sha256")
				.update(fs.readFileSync(path.join(FIXTURE_DIR, name)))
				.digest("hex"),
			name,
		).toBe(digest)
	}
}

describe("W2.legacy — a GENUINELY COMMITTED malformed obligation, restored and driven", () => {
	test("W2.0: the preserved durable snapshots are byte-identical to their recorded digests", () => {
		assertFixtureIntegrity()
	})

	test("W2.1: the durable snapshot restores and the committed condition and assurance are byte-identical", async () => {
		const before = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, `${OUTSTANDING_FIXTURE}.work-ledger.json`), "utf8"))
		const committedChild = before.items.find((entry: { itemId: string }) => entry.itemId === "repo-identity")
		const { binding } = await restoreFixture(OUTSTANDING_FIXTURE, "w21")

		// It really is a RESTORE of durable state, not a fresh initialization.
		expect(binding.restored).toBe(true)
		expect(binding.coordinator.model().revision).toBe(before.revision)

		// CONSERVATION, byte for byte: the immutable condition, its identity, the
		// assurance class the predecessor committed, and the parent link.
		const restoredChild = item(binding, "repo-identity")
		expect(restoredChild?.verificationCondition).toBe(committedChild.verificationCondition)
		expect(restoredChild?.verificationCondition).toBe(DOGFOOD08_REPO_IDENTITY)
		expect(restoredChild?.conditionId).toBe(committedChild.conditionId)
		expect(restoredChild?.assuranceRequirement).toBe("semantic_attestation")
		expect(restoredChild?.assuranceRequirement).toBe(committedChild.assuranceRequirement)
		expect(restoredChild?.parentItemId).toBe(committedChild.parentItemId)
		expect(item(binding, "root")?.childItemIds).toContain("repo-identity")
		// The predecessor committed this under an authorizing policy, and that policy
		// is conserved (it is durable state, not a host re-derivation).
		expect(binding.coordinator.model().completionPolicy).toBe(TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED)
		// The obligation is outstanding: the parent cannot complete past it.
		expect(binding.projection().mandatoryOutstanding).toEqual(expect.arrayContaining(["repo-identity"]))
	})

	test("W2.2: host verification cannot return verified for the committed condition", async () => {
		const { binding, workspace } = await restoreFixture(OUTSTANDING_FIXTURE, "w22")
		const contract = binding.verificationContractFor("repo-identity")
		expect(contract.kind).toBe("malformed_machine_condition")
		expect(contract.kind === "malformed_machine_condition" && contract.condition).toBe(DOGFOOD08_REPO_IDENTITY)

		// Directly, with a real observation authority that DOES contain the cited
		// artifact: the answer is still `unavailable`, never `verified`.
		const verdict = verifyItemContract("repo-identity", contract, defaultVerificationDeps([workspace]), 1)
		expect(verdict.verdict).toBe("unavailable")
		expect(verdict.verdict).not.toBe("verified")

		// And through the real tool: the request settles with an `unavailable`
		// observation, so the item can never become `verified`.
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "repo-identity",
		})
		expect(requested.ok).toBe(true)
		expect(item(binding, "repo-identity")?.state).not.toBe("verified")
		const observation = binding.coordinator.lastItemObservation("repo-identity")
		expect(observation?.verdict).toBe("unavailable")
		expect(observation?.cause).toContain("malformed machine-verification condition")
	})

	test("W2.3: a NEW attest_completion CANNOT settle the malformed obligation", async () => {
		const { binding } = await restoreFixture(OUTSTANDING_FIXTURE, "w23")
		const revisionBefore = binding.coordinator.model().revision
		const tokenBefore = token(binding)

		// The whole settlement prerequisite chain the model would use, with
		// LEGITIMATE evidence: request the verification (a real host observation),
		// then attest the completion.
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "repo-identity",
		})
		expect(requested.ok).toBe(true)
		const revisionAfterRequest = binding.coordinator.model().revision
		const tokenAfterRequest = token(binding)
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "repo-identity",
			account: "The repository identity was recorded and the marker is present in the observed artifact.",
			evidenceRefs: ["docs/round-c/observed.md"],
		})
		expect(attested.ok).toBe(false)
		expect(attested.reason).toBe("malformed_machine_condition_not_attestable:repo-identity")

		// NOTHING was settled and nothing was rewritten. The verification request is a
		// legitimate host observation (it commits and leaves the item outstanding), so
		// the durable revision it produced is captured as the baseline: the REFUSED
		// attestation must not advance it.
		const child = item(binding, "repo-identity")
		expect(child?.state).not.toBe("attested")
		expect(child?.state).toBe("awaiting_verification")
		expect(child?.attestations).toEqual([])
		expect(child?.verificationCondition).toBe(DOGFOOD08_REPO_IDENTITY)
		expect(child?.assuranceRequirement).toBe("semantic_attestation")
		expect(binding.coordinator.model().revision).toBe(revisionAfterRequest)
		expect(token(binding)).toBe(tokenAfterRequest)
		// It is still MANDATORY outstanding: the parent cannot complete past it.
		expect(binding.projection().mandatoryOutstanding).toContain("repo-identity")
	})

	test("W2.3b: the refusal happens BEFORE any mutation, for a direct coordinator caller too", async () => {
		const { binding } = await restoreFixture(OUTSTANDING_FIXTURE, "w23b")
		const snapshotBefore = JSON.stringify(binding.coordinator.model())
		const tokenBefore = token(binding)
		// Direct call: no tool, no validator, no schema, no composed prerequisite.
		const direct = await binding.attestSemanticCompletion({
			itemId: "repo-identity",
			attestationId: "model:repo-identity:direct:1",
			account: "direct attempt",
			evidenceRefs: ["docs/round-c/observed.md"],
		})
		expect(direct.kind).toBe("refused")
		expect(direct.kind === "refused" && direct.violation).toBe("malformed_machine_condition_not_attestable:repo-identity")
		// The durable candidate is untouched: same model, same token, same state.
		expect(JSON.stringify(binding.coordinator.model())).toBe(snapshotBefore)
		expect(token(binding)).toBe(tokenBefore)
		expect(item(binding, "repo-identity")?.state).toBe("pending")
	})

	test("W2.4: premature parent completion cannot be authorized through that settlement", async () => {
		const { binding } = await restoreFixture(OUTSTANDING_FIXTURE, "w24")
		await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "repo-identity",
		})
		// The model tries to settle the child (refused), then claims the parent is done.
		await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "repo-identity",
			account: "attempt",
			evidenceRefs: ["docs/round-c/observed.md"],
		})
		const parentAttest = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The round-C audit records are complete and accurate.",
			evidenceRefs: ["docs/round-c/observed.md"],
		})
		// The unresolved child still holds the parent open.
		expect(parentAttest.ok).toBe(false)
		expect(parentAttest.reason).toBe("unresolved_children:root")
		expect(item(binding, "root")?.state).not.toBe("attested")
		expect(item(binding, "root")?.state).not.toBe("verified")
		expect(item(binding, "root")?.attestations).toEqual([])
		expect(item(binding, "root")?.state).toBe("in_progress")
		expect(binding.projection().terminal).toBeNull()
	})

	test("W2.5: the EXISTING authorized withdrawal + additive replacement lifecycle recovers it", async () => {
		const { binding } = await restoreFixture(OUTSTANDING_FIXTURE, "w25")
		// 1. WITHDRAW through the existing lifecycle. The record is conserved: the
		//    condition, its identity and the committed assurance are not rewritten.
		const withdrawn = await binding.coordinator.withdraw("repo-identity", "condition superseded by the corrected syntax")
		expect(withdrawn.kind === "committed" || withdrawn.kind === "not_persisted").toBe(true)
		const retired = item(binding, "repo-identity")
		expect(retired?.state).toBe("withdrawn")
		expect(retired?.verificationCondition).toBe(DOGFOOD08_REPO_IDENTITY)
		expect(retired?.assuranceRequirement).toBe("semantic_attestation")
		expect(retired?.withdrawalReason).toContain("superseded")

		// 2. ADD the replacement under a NEW identity with the accepted syntax. It is
		//    admitted as a HOST-VERIFICATION obligation (the corrected derivation).
		const replacement = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: token(binding),
			parentItemId: "root",
			items: [
				{
					itemId: "repo-identity-corrected",
					title: "Record the repository identity (accepted syntax)",
					verificationCondition: "structure:docs/round-c/observed.md:42de653b59708e712d694aeb9732f822b7f8fe5b",
				},
			],
		})
		expect(replacement.ok).toBe(true)
		const added = item(binding, "repo-identity-corrected")
		expect(added?.state).toBe("pending")
		expect(added?.assuranceRequirement).toBe("host_verification")
		expect(added?.verificationCondition).toBe("structure:docs/round-c/observed.md:42de653b59708e712d694aeb9732f822b7f8fe5b")

		// 3. The replacement is a REAL host-verification obligation: it verifies
		//    against the existing artifact, which the malformed one never could.
		const verified = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "repo-identity-corrected",
		})
		expect(verified.ok).toBe(true)
		expect(item(binding, "repo-identity-corrected")?.state).toBe("verified")
		// The retired obligation keeps its historical condition and disposition.
		expect(item(binding, "repo-identity")?.state).toBe("withdrawn")
		expect(item(binding, "repo-identity")?.verificationCondition).toBe(DOGFOOD08_REPO_IDENTITY)
	})

	test("W2.6: a HISTORICAL terminal disposition is conserved, not reopened or rewritten", async () => {
		const before = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, `${ATTESTED_FIXTURE}.work-ledger.json`), "utf8"))
		const committedChild = before.items.find((entry: { itemId: string }) => entry.itemId === "repo-identity")
		// The predecessor really did settle it: the fixture carries the attestation.
		expect(committedChild.state).toBe("attested")
		expect(committedChild.attestations.length).toBeGreaterThan(0)

		const { binding } = await restoreFixture(ATTESTED_FIXTURE, "w26")
		expect(binding.restored).toBe(true)
		// Restoring an already-attested malformed obligation must NOT fail and must NOT
		// rewrite it: no migration, no reclassification, no deletion.
		const restored = item(binding, "repo-identity")
		expect(restored?.state).toBe("attested")
		expect(restored?.assuranceRequirement).toBe(committedChild.assuranceRequirement)
		expect(restored?.verificationCondition).toBe(committedChild.verificationCondition)
		expect(restored?.attestations).toEqual(committedChild.attestations)
		// No NEW discharge is possible for it, and host verification still cannot
		// return `verified` — the historical record is conserved AS a historical fact.
		const again = await binding.attestSemanticCompletion({
			itemId: "repo-identity",
			attestationId: "model:repo-identity:second:1",
			account: "second attempt",
			evidenceRefs: ["docs/round-c/observed.md"],
		})
		expect(again.kind).toBe("refused")
		expect(item(binding, "repo-identity")?.attestations).toEqual(committedChild.attestations)
		expect(item(binding, "repo-identity")?.assuranceRequirement).toBe(committedChild.assuranceRequirement)
	})
})
