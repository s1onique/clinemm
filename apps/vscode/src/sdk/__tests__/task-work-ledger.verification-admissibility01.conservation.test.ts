/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W5/W6) — CONSERVATION.
 *
 * W5: what happens to an obligation that was ALREADY committed while a bounded
 * observation grant was in force, and whose grant is then revoked or expires?
 * The grant must not be frozen into permanent verifier authority, and the
 * existing ledger lifecycle must be able to conserve (not silently rewrite) the
 * original obligation.
 *
 * W6: a connected red/green witness of a READ-ONLY engineering task — decompose →
 * discover an authorized evidence location → propose an admissible future-artifact
 * condition → produce the artifact with an ordinary write → checkpoint → host
 * verification → semantic child via admissible evidence → parent completion only
 * after every mandatory obligation is resolved — while the audited repository
 * stays byte-identical.
 *
 * Everything runs through the REAL tool, the REAL coordinator/store seam and the
 * REAL compiled Elm kernel.
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-conservation-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

const MARKERS = "PHASE0-ENTRY|PHASE0-EXIT"
const BODY = "PHASE0-ENTRY\nfinding: nothing mutates the audited tree\nPHASE0-EXIT\n"

/** Byte-level identity of a tree: relative path + content digest, order-independent. */
function treeDigest(root: string): string {
	const entries: string[] = []
	const walk = (dir: string, prefix: string): void => {
		for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
			const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`
			const full = path.join(dir, entry.name)
			if (entry.isDirectory()) {
				walk(full, relative)
				continue
			}
			entries.push(`${relative}:${createHash("sha256").update(fs.readFileSync(full)).digest("hex")}`)
		}
	}
	walk(root, "")
	return createHash("sha256").update(entries.join("\n")).digest("hex")
}

interface OpenOptions {
	readonly label: string
	readonly workspaceRoots: readonly string[]
	readonly observationRoots?: () => readonly string[]
	readonly attestationAuthorized?: boolean
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Audit the tree read-only and report",
		completionCondition: "The read-only audit is complete and accurate",
		items: [],
		enabled: true,
		sessionsDir: tempRoot(`${options.label}-sessions`),
		workspaceRoots: options.workspaceRoots,
		...(options.observationRoots === undefined ? {} : { observationRoots: options.observationRoots }),
		...(options.attestationAuthorized === true
			? {
					completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
					rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				}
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

function propose(binding: TaskWorkLedgerSessionBinding, items: Record<string, unknown>[], parentItemId = "root") {
	return invokeTool(binding, {
		operation: "propose_breakdown",
		expectedRevision: token(binding),
		parentItemId,
		items,
	})
}
describe("W5 — an already-committed obligation whose observation grant is revoked", () => {
	test("W5: the grant is not frozen, the obligation is conserved, and the EXISTING lifecycle recovers it", async () => {
		const workspace = tempRoot("w5-ws")
		const external = tempRoot("w5-evidence")
		const artifact = path.join(external, "phase0.txt")
		fs.writeFileSync(artifact, BODY)

		// A bounded grant is in force when the condition is proposed.
		let grant: string[] = [external]
		const binding = await openLedger({
			label: "w5",
			workspaceRoots: [workspace],
			observationRoots: () => grant,
		})

		const proposal = await propose(binding, [
			{ itemId: "phase0", title: "External report", verificationCondition: `structure:${artifact}:${MARKERS}` },
		])
		expect(proposal.ok).toBe(true)
		expect(item(binding, "phase0")?.assuranceRequirement).toBe("host_verification")

		// The grant is revoked (or has expired). It must NOT remain verifier authority.
		grant = []
		expect(binding.coordinator.observationAuthority()).toEqual([workspace])

		// A NEW equivalent proposal is refused: revocation is honoured at admission.
		const refused = await propose(binding, [
			{ itemId: "phase0-retry", title: "External report again", verificationCondition: `structure:${artifact}:${MARKERS}` },
		])
		expect(refused.ok).toBe(false)
		expect(refused.inadmissibleConditions[0].cause).toBe("artifact_outside_observation_authority")

		// The already-committed obligation now cannot be observed: it stays
		// outstanding, with no pending request and no verdict inflation.
		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "phase0",
		})
		expect(verification.ok).toBe(true)
		expect(item(binding, "phase0")?.state).not.toBe("verified")
		expect(item(binding, "phase0")?.pendingRequestRevision).toBeNull()
		expect(item(binding, "phase0")?.receipts.at(-1)?.verdict).toBe("unverified")

		// Semantic substitution remains REFUSED for a machine-checkable obligation.
		const sub = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "phase0",
			account: "The report says the phase is complete",
			evidenceRefs: [artifact],
		})
		expect(sub.ok).toBe(false)

		// RECOVERY with the EXISTING lifecycle: an explicit withdrawal (conserving
		// the original obligation and its reason), then an admissible replacement.
		const withdrawn = await binding.coordinator.withdraw(
			"phase0",
			"observation grant revoked by the host; obligation re-scoped",
		)
		expect(withdrawn.kind).toBe("committed")
		expect(item(binding, "phase0")?.state).toBe("withdrawn")

		const replacement = await propose(binding, [
			{ itemId: "phase0-in-tree", title: "In-tree report", verificationCondition: "exists:reports/phase0.txt" },
		])
		expect(replacement.ok).toBe(true)
	})

	test("W5.control: a stale mutation token is still refused (mutation authority preserved)", async () => {
		const workspace = tempRoot("w5-token")
		const binding = await openLedger({ label: "w5-token", workspaceRoots: [workspace] })
		const first = await propose(binding, [{ itemId: "a", title: "a", verificationCondition: "exists:a.txt" }])
		expect(first.ok).toBe(true)
		const current = token(binding)
		expect(current).toBeGreaterThan(1)
		const refusal = await invokeTool(binding, {
			operation: "propose_breakdown",
			expectedRevision: current - 1,
			items: [{ itemId: "x", title: "x", verificationCondition: "exists:b.txt" }],
		})
		expect(refusal.ok).toBe(false)
		expect(refusal.disposition).toBe("stale_proposal")
		expect(refusal.revision).toBe(current)
		expect(item(binding, "x")).toBeUndefined()
	})
})

describe("W6 — connected conservation witness: a read-only engineering task", () => {
	test("W6: decompose → authorized evidence → future artifact → verify → semantic child → parent completion, repository byte-identical", async () => {
		// A repository-like fixture that must not change.
		const repo = tempRoot("w6-repo")
		fs.mkdirSync(path.join(repo, "src"), { recursive: true })
		fs.writeFileSync(path.join(repo, "src", "amount-parser.ts"), "export function parseAmount() { return 0 }\n")
		fs.writeFileSync(path.join(repo, "README.md"), "# fixture\n")
		const before = treeDigest(repo)

		// The ONLY legitimate place for evidence outside the audited tree.
		const evidenceDir = tempRoot("w6-evidence")
		const binding = await openLedger({
			label: "w6",
			workspaceRoots: [repo],
			observationRoots: () => [evidenceDir],
			attestationAuthorized: true,
		})

		// 1. DISCOVERY: the host states where evidence may legitimately live.
		const inspection = await invokeTool(binding, { operation: "inspect", complete: true })
		expect(inspection.evidenceLocations).toEqual(expect.arrayContaining([repo, evidenceDir]))

		// 2. DECOMPOSITION into a machine obligation (future artifact) and a
		//    semantic obligation (the audit judgement).
		const auditArtifact = path.join(evidenceDir, "phase0-audit.txt")
		const breakdown = await propose(binding, [
			{
				itemId: "audit-artifact",
				title: "Write the audit report outside the audited tree",
				verificationCondition: `structure:${auditArtifact}:${MARKERS}`,
			},
			{
				itemId: "audit-review",
				title: "Summarize the audit findings",
				verificationCondition: "The audit summary states the finding The parser returns a constant",
			},
		])
		expect(breakdown.ok).toBe(true)
		expect(item(binding, "audit-artifact")?.assuranceRequirement).toBe("host_verification")
		expect(item(binding, "audit-review")?.assuranceRequirement).toBe("semantic_attestation")

		// 3. The PARENT cannot be completed while its children are outstanding.
		const premature = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "The audit is done",
			evidenceRefs: [path.join(repo, "README.md")],
		})
		expect(premature.ok).toBe(false)
		expect(premature.reason).toBe("unresolved_children:root")

		// 4. Produce the artifact with an ordinary write, then checkpoint it.
		await invokeTool(binding, {
			operation: "select",
			expectedRevision: token(binding),
			itemId: "audit-artifact",
		})
		fs.writeFileSync(auditArtifact, BODY)
		const checkpoint = await invokeTool(binding, {
			operation: "checkpoint",
			expectedRevision: token(binding),
			itemId: "audit-artifact",
			checkpointId: "cp-audit",
			summary: "Audit report written outside the audited tree",
			evidenceRefs: [auditArtifact],
		})
		expect(checkpoint.ok).toBe(true)

		// 5. HOST verification of the committed condition.
		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "audit-artifact",
		})
		expect(verification.ok).toBe(true)
		expect(item(binding, "audit-artifact")?.state).toBe("verified")

		// 6. The semantic child is resolved with admissible evidence, cited with the
		//    PRESERVED relative/anchored reference semantics.
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "audit-review",
			account: "The summary reports the constant-return finding in the audited parser",
			evidenceRefs: [`${auditArtifact}#L1-L3`, path.join(repo, "src", "amount-parser.ts")],
		})
		expect(attested.ok).toBe(true)
		expect(item(binding, "audit-review")?.state).toBe("attested")

		// 7. The parent completes ONLY now.
		const parent = await invokeTool(binding, {
			operation: "attest_completion",
			expectedRevision: token(binding),
			itemId: "root",
			account: "Both the artifact obligation and the review obligation are resolved",
			evidenceRefs: [auditArtifact],
		})
		expect(parent.ok).toBe(true)
		// The host's own completion evaluation is the final authority.
		const completion = await binding.coordinator.evaluateCompletion()
		expect(completion.kind).toBe("committed")
		const projection = binding.projection()
		expect(projection.mandatoryOutstanding).toEqual([])
		expect(projection.terminal).not.toBeNull()

		// 8. READ-ONLY CONSERVATION: the audited tree is byte-identical.
		expect(treeDigest(repo)).toBe(before)
	})
})
