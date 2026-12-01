/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W2/W3/W4).
 *
 * THE FROZEN LIVE FAILURE
 * -----------------------
 * Session `1796084199002_v17t8`, run `run_9D7JDtCI`, item `phase0`, six charged
 * rounds, scoped checkpoint committed. The model proposed
 *
 *     structure:/tmp/roundc/phase0.txt:<two markers>
 *
 * The artifact EXISTED (171 bytes; both markers present; canonical identity
 * `/private/tmp/roundc/phase0.txt`). The ledger's effective verification
 * authority was the configured working directory, so `/tmp` was OUTSIDE it. The
 * host produced two `unverified` receipts, left no pending request, and the item
 * stayed outstanding. The canonical completion intent correctly REFUSED semantic
 * substitution in that session — that behaviour is preserved here.
 *
 * WHAT WAS ACTUALLY WRONG
 * -----------------------
 * Not verification: ADMISSION. A machine-checkable condition becomes a
 * host-verification obligation the moment it commits, and it is immutable
 * afterwards. Admitting one whose artifact the host cannot observe creates an
 * obligation that is unsatisfiable by construction.
 *
 * RED / GREEN / ABLATION
 * ----------------------
 * The `W3.RED/GREEN` witness was run against the UNREPAIRED source and produced
 * `propose_breakdown → ok: true`, with the item committed as
 * `assuranceRequirement: "host_verification"`, then `request_verification →
 * unverified` and no pending request — the live failure reproduced through the
 * REAL tool, the REAL coordinator/store seam and the REAL compiled Elm kernel.
 * That pre-repair run is preserved as the RED receipt under
 * `.factory/evidence/TWL-VERIFICATION-ADMISSIBILITY-01/`. After the repair the
 * same witness is REFUSED before the kernel is invoked; that flip is the
 * ablation (with the admission check removed the recorded RED outcome returns).
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { contractForItem, defaultVerificationDeps, verifyItemContract } from "../task-work-ledger/host-verification"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-admissibility-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

const MARKERS = "PHASE0-ENTRY|PHASE0-EXIT"
const BODY = "PHASE0-ENTRY\nbody\nPHASE0-EXIT\n"

interface OpenOptions {
	readonly label: string
	readonly workspaceRoots?: readonly string[]
	readonly observationRoots?: () => readonly string[]
}

async function openLedger(options: OpenOptions): Promise<TaskWorkLedgerSessionBinding> {
	const sessionsDir = tempRoot(`${options.label}-sessions`)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Produce the phase report",
		completionCondition: "The phase report is complete",
		items: [],
		enabled: true,
		sessionsDir,
		...(options.workspaceRoots === undefined ? {} : { workspaceRoots: options.workspaceRoots }),
		...(options.observationRoots === undefined ? {} : { observationRoots: options.observationRoots }),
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

function propose(binding: TaskWorkLedgerSessionBinding, items: Record<string, unknown>[], parentItemId = "root") {
	return invokeTool(binding, {
		operation: "propose_breakdown",
		expectedRevision: binding.coordinator.engineeringRevisionValue(),
		parentItemId,
		items,
	})
}

describe("W3 — bounded admission of machine-checkable conditions", () => {
	test("W3.RED/GREEN: a `structure:` condition outside the observation authority is refused before commitment", async () => {
		const workspace = tempRoot("ws")
		const outside = tempRoot("outside")
		const binding = await openLedger({ label: "outside", workspaceRoots: [workspace] })

		// The artifact EXISTS, outside the workspace, with BOTH required markers —
		// exactly the live situation. Existing-and-correct must NOT make it admissible.
		const artifact = path.join(outside, "phase0.txt")
		fs.writeFileSync(artifact, BODY)

		const before = binding.coordinator.engineeringRevisionValue()
		const committedBefore = JSON.stringify(binding.coordinator.model())
		const refusal = await propose(binding, [
			{
				itemId: "phase0",
				title: "Record the phase0 report outside the repository",
				verificationCondition: `structure:${artifact}:${MARKERS}`,
			},
		])

		expect(refusal.ok).toBe(false)
		expect(refusal.disposition).toBe("refused")
		expect(refusal.reason).toBe("inadmissible_verification_condition:phase0")
		expect(refusal.inadmissibleConditions).toEqual([
			expect.objectContaining({
				itemId: "phase0",
				cause: "artifact_outside_observation_authority",
				artifactPath: artifact,
			}),
		])
		// W4: the refusal is ACTIONABLE and states where evidence may legitimately go.
		expect(refusal.evidenceLocations).toEqual([workspace])
		expect(refusal.nextStep).toContain("Nothing was committed")
		expect(refusal.nextStep).toContain(workspace)

		// Nothing partially committed, no engineering authority advanced, no
		// receipt invented, no obligation created.
		expect(JSON.stringify(binding.coordinator.model())).toBe(committedBefore)
		expect(binding.coordinator.engineeringRevisionValue()).toBe(before)
		expect(item(binding, "phase0")).toBeUndefined()
	})

	test("W3.A: one inadmissible child refuses the WHOLE proposal (no partial breakdown)", async () => {
		const workspace = tempRoot("ws")
		const outside = tempRoot("outside")
		const binding = await openLedger({ label: "partial", workspaceRoots: [workspace] })

		const refusal = await propose(binding, [
			{ itemId: "good", title: "Authorized deliverable", verificationCondition: "exists:reports/phase0.txt" },
			{
				itemId: "bad",
				title: "Unauthorized deliverable",
				verificationCondition: `exists:${path.join(outside, "phase0.txt")}`,
			},
		])

		expect(refusal.ok).toBe(false)
		expect(refusal.inadmissibleConditions.map((entry: { itemId: string }) => entry.itemId)).toEqual(["bad"])
		expect(item(binding, "good")).toBeUndefined()
		expect(item(binding, "bad")).toBeUndefined()
	})

	test("W3.B: a not-yet-created artifact under an authorized future path is ADMITTED and verifies once produced", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "future", workspaceRoots: [workspace] })

		const future = path.join(workspace, "reports", "phase0.txt")
		expect(fs.existsSync(future)).toBe(false)

		const proposal = await propose(binding, [
			{ itemId: "phase0", title: "Produce the phase0 report", verificationCondition: `structure:${future}:${MARKERS}` },
		])
		expect(proposal.ok).toBe(true)
		expect(item(binding, "phase0")?.assuranceRequirement).toBe("host_verification")

		// Inspection exposes the authority decision for the committed condition.
		const inspected = await invokeTool(binding, { operation: "inspect", itemId: "phase0", complete: true })
		expect(inspected.items[0].admissibleArtifact).toEqual(
			expect.objectContaining({ kind: "admissible", cause: "admissible_future_artifact" }),
		)

		// The work produces the artifact, checkpoints it, then verification succeeds.
		fs.mkdirSync(path.dirname(future), { recursive: true })
		fs.writeFileSync(future, BODY)
		await invokeTool(binding, {
			operation: "select",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "phase0",
		})
		await invokeTool(binding, {
			operation: "checkpoint",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "phase0",
			checkpointId: "cp-phase0",
			summary: "Report written with both markers",
			evidenceRefs: [future],
		})
		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "phase0",
		})
		expect(verification.ok).toBe(true)
		expect(item(binding, "phase0")?.state).toBe("verified")
	})

	test("W3.C: an authorized artifact with a missing marker is admitted, then genuinely UNVERIFIED (no fallback)", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "markers", workspaceRoots: [workspace] })
		const artifact = path.join(workspace, "phase0.txt")
		fs.writeFileSync(artifact, "PHASE0-ENTRY\nbody only\n")

		const proposal = await propose(binding, [
			{ itemId: "phase0", title: "Report", verificationCondition: `structure:${artifact}:${MARKERS}` },
		])
		expect(proposal.ok).toBe(true)

		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "phase0",
		})
		expect(verification.ok).toBe(true)
		const settled = item(binding, "phase0")
		expect(settled?.state).not.toBe("verified")
		expect(settled?.receipts.at(-1)?.verdict).toBe("unverified")
		expect(verification.projection.outstandingCount).toBeGreaterThan(0)
		// The missing marker is named by the trusted verifier (the durable receipt
		// records the verdict, not the prose).
		const verdict = verifyItemContract("phase0", contractForItem(settled!), defaultVerificationDeps([workspace]))
		expect(verdict.verdict).toBe("unverified")
		expect(verdict.cause).toContain("PHASE0-EXIT")
	})

	test("W3.D: a missing artifact under an authorized FUTURE path stays distinguishable from an inadmissible path", async () => {
		const workspace = tempRoot("ws")
		const outside = tempRoot("outside")
		const binding = await openLedger({ label: "distinguish", workspaceRoots: [workspace] })

		const inside = path.join(workspace, "reports", "not-yet.txt")
		const proposal = await propose(binding, [
			{ itemId: "future", title: "Future artifact", verificationCondition: `exists:${inside}` },
		])
		expect(proposal.ok).toBe(true)

		const verification = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "future",
		})
		expect(verification.ok).toBe(true)
		const receipt = item(binding, "future")?.receipts.at(-1)
		expect(receipt?.verdict).toBe("unverified")

		// "missing" — i.e. do the work — NOT "outside authority". The durable
		// receipt records the verdict; the trusted verifier supplies the cause.
		const missing = verifyItemContract(
			"future",
			contractForItem(item(binding, "future")!),
			defaultVerificationDeps([workspace]),
		)
		expect(missing.cause).toContain("artifact missing")

		// The same observation through the trusted seam for an out-of-authority
		// artifact names the AUTHORITY, not a phantom file defect.
		const deps = defaultVerificationDeps([workspace])
		const outsideContract = contractForItem({
			itemId: "x",
			verificationCondition: `exists:${path.join(outside, "phase0.txt")}`,
		})
		const verdict = verifyItemContract("x", outsideContract, deps)
		expect(verdict.verdict).toBe("unverified")
		expect(verdict.cause).toContain("outside host observation authority")
	})

	test("W3.E: a symlink escape out of an authorized root is refused", async () => {
		const workspace = tempRoot("ws")
		const outside = tempRoot("outside")
		const binding = await openLedger({ label: "symlink", workspaceRoots: [workspace] })

		const secret = path.join(outside, "phase0.txt")
		fs.writeFileSync(secret, BODY)
		const link = path.join(workspace, "escape.txt")
		try {
			fs.symlinkSync(secret, link)
		} catch {
			return // platform without symlink permission: nothing to assert
		}

		const refusal = await propose(binding, [
			{ itemId: "phase0", title: "Escaped report", verificationCondition: `structure:${link}:${MARKERS}` },
		])
		expect(refusal.ok).toBe(false)
		expect(refusal.inadmissibleConditions[0].cause).toBe("artifact_outside_observation_authority")
	})

	test("W3.F: a `/tmp` alias does not change authority (real-path identity)", async () => {
		// A workspace root whose alias spelling (`/var/folders/...`) differs from its
		// canonical real spelling (`/private/var/folders/...` on macOS).
		const aliasRoot = tempRoot("alias-root")
		const realRoot = fs.realpathSync(aliasRoot)
		const artifact = path.join(realRoot, "phase0.txt")
		fs.writeFileSync(artifact, BODY)

		// Authority declared through the ALIAS, artifact named through the REAL path.
		const byAlias = await openLedger({ label: "alias", workspaceRoots: [aliasRoot] })
		expect(byAlias.coordinator.classifyArtifact(artifact).kind).toBe("admissible")

		// The inverse: authority through the REAL path, artifact named through the alias.
		const byReal = await openLedger({ label: "alias-inverse", workspaceRoots: [realRoot] })
		const aliasedArtifact = path.join(aliasRoot, "phase0.txt")
		expect(byReal.coordinator.classifyArtifact(aliasedArtifact).kind).toBe("admissible")

		// A sibling path outside the root stays outside under BOTH spellings: alias
		// identity must not widen authority either.
		const outside = tempRoot("alias-outside")
		expect(byAlias.coordinator.classifyArtifact(path.join(outside, "x.txt")).kind).toBe("inadmissible")
		expect(byAlias.coordinator.classifyArtifact(path.join(fs.realpathSync(outside), "x.txt")).kind).toBe("inadmissible")
	})

	test("W3.G: an explicitly authorized external artifact verifies while the grant is in force", async () => {
		const workspace = tempRoot("ws")
		const external = tempRoot("granted")
		const artifact = path.join(external, "phase0.txt")
		fs.writeFileSync(artifact, BODY)
		const binding = await openLedger({
			label: "granted",
			workspaceRoots: [workspace],
			observationRoots: () => [external],
		})

		const proposal = await propose(binding, [
			{ itemId: "phase0", title: "External report", verificationCondition: `structure:${artifact}:${MARKERS}` },
		])
		expect(proposal.ok).toBe(true)
		const inspected = await invokeTool(binding, { operation: "inspect", itemId: "phase0", complete: true })
		expect(inspected.evidenceLocations).toEqual(expect.arrayContaining([workspace, external]))

		await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
			itemId: "phase0",
		})
		expect(item(binding, "phase0")?.state).toBe("verified")
	})

	test("W3.H: an ambiguous relative name across two authorized roots is refused, never guessed", async () => {
		const first = tempRoot("ambiguity-a")
		const second = tempRoot("ambiguity-b")
		const binding = await openLedger({ label: "ambiguous", workspaceRoots: [first, second] })
		fs.mkdirSync(path.join(first, "reports"), { recursive: true })
		fs.mkdirSync(path.join(second, "reports"), { recursive: true })
		fs.writeFileSync(path.join(first, "reports", "phase0.txt"), BODY)
		fs.writeFileSync(path.join(second, "reports", "phase0.txt"), BODY)

		const refusal = await propose(binding, [
			{ itemId: "phase0", title: "Ambiguous report", verificationCondition: `structure:reports/phase0.txt:${MARKERS}` },
		])
		expect(refusal.ok).toBe(false)
		expect(refusal.inadmissibleConditions[0].cause).toBe("artifact_ambiguous")
	})

	test("W3.I: NO observation authority is its own cause, never a wrong-path cause", async () => {
		const binding = await openLedger({ label: "unavailable" })
		expect(binding.coordinator.observationAuthority()).toEqual([])

		const refusal = await propose(binding, [
			{ itemId: "phase0", title: "Unobservable report", verificationCondition: "exists:phase0.txt" },
		])
		expect(refusal.ok).toBe(false)
		expect(refusal.inadmissibleConditions[0].cause).toBe("observation_authority_unavailable")
		expect(refusal.nextStep).toContain("NO observation authority")
	})

	test("W3.J: a semantic condition is untouched by admission (host-owned policy preserved)", async () => {
		const workspace = tempRoot("ws")
		const binding = await openLedger({ label: "semantic", workspaceRoots: [workspace] })
		const proposal = await propose(binding, [
			{ itemId: "review", title: "Review the change", verificationCondition: "The review is thorough and correct" },
		])
		expect(proposal.ok).toBe(true)
		// Under `host_verification_only` a semantic obligation stays strict: it is
		// not machine-verifiable and not attestable, and admission does not convert it.
		expect(item(binding, "review")?.assuranceRequirement).toBe("host_verification")
	})

	test("W3.K: initialization with an inadmissible initial condition fails closed (no ledger created)", async () => {
		const workspace = tempRoot("ws")
		const outside = tempRoot("outside")
		await expect(
			openTaskWorkLedgerForSession({
				sessionId: "session-init",
				taskId: "session-init",
				objective: "Initialize with an impossible obligation",
				completionCondition: null,
				items: [
					{
						itemId: "phase0",
						title: "External report",
						verificationCondition: `exists:${path.join(outside, "phase0.txt")}`,
					},
				],
				enabled: true,
				sessionsDir: tempRoot("init-sessions"),
				workspaceRoots: [workspace],
			}),
		).rejects.toThrow(/outside the host observation authority/)
	})

	test("W3.L: TWL-disabled behaviour is unchanged (no binding, no admission)", async () => {
		const workspace = tempRoot("ws")
		const binding = await openTaskWorkLedgerForSession({
			sessionId: "session-disabled",
			taskId: "session-disabled",
			objective: "o",
			completionCondition: null,
			items: [],
			enabled: false,
			sessionsDir: tempRoot("disabled-sessions"),
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
	})
})
