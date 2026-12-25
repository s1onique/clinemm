/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W1/W2/W5) — ASSURANCE-INTENT
 * CONSERVATION AT ADMISSION.
 *
 * Dogfood 08 committed two MALFORMED reserved machine-verification conditions as
 * SEMANTIC-ATTESTATION obligations:
 *
 *   structure:docs/round-c/repo-identity.md|HEAD 42de653b59708e712d694aeb9732f822b7f8fe5b
 *   structure:docs/round-c/verdict-matrix.md|R1|R2|R3|R4|R5|R6|R7|R8|R9|R10
 *
 * Both are RESERVED `structure:` syntax whose path/marker separator is written
 * as `|` instead of `:`. The documented mechanism is a four-step chain:
 *
 *   1. malformed reserved syntax returns `null` from the parser;
 *   2. `null` becomes `semantic_claim`;
 *   3. semantic-authorizing policy permits semantic attestation;
 *   4. machine-artifact admission is bypassed for that classification — so the
 *      malformed condition commits.
 *
 * This file drives the REAL tool → REAL coordinator → REAL compiled Elm kernel →
 * REAL durable sidecar store, and asserts the CORRECTED admission contract:
 * malformed RESERVED syntax is refused before any kernel mutation.
 *
 * It is RED against the uncorrected tree (the malformed condition commits) and
 * GREEN once admission distinguishes machine syntax from semantic prose.
 */

import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_HOST_VERIFICATION_ONLY,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import {
	classifyArtifactAdmissibility,
	classifyVerificationCondition,
	contractForItem,
	defaultVerificationDeps,
	deriveEffectiveAssurance,
	parseMachineCheckableCondition,
	type TWLVerificationContract,
	verifyItemContract,
} from "../task-work-ledger/host-verification"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

/**
 * The EXACT conditions committed by dogfood 08, preserved verbatim.
 *
 * They are reproduced as operator-supplied strings: nothing here rewrites them,
 * and no artifact is fabricated for them.
 */
const DOGFOOD08_REPO_IDENTITY = "structure:docs/round-c/repo-identity.md|HEAD 42de653b59708e712d694aeb9732f822b7f8fe5b"
const DOGFOOD08_VERDICT_MATRIX = "structure:docs/round-c/verdict-matrix.md|R1|R2|R3|R4|R5|R6|R7|R8|R9|R10"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-assurance-intent-${label}-`))
	tempRoots.push(dir)
	return dir
}

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

interface OpenOptions {
	readonly label: string
	readonly workspaceRoots: readonly string[]
	readonly completionCondition?: string | null
	readonly initialItems?: readonly Record<string, unknown>[]
	readonly attestationAuthorized?: boolean
}

interface OpenedLedger {
	readonly binding: TaskWorkLedgerSessionBinding
	readonly sessionsDir: string
}

/** Open a REAL ledger through the production session binding. */
async function openLedger(options: OpenOptions): Promise<OpenedLedger> {
	const sessionsDir = tempRoot(`${options.label}-sessions`)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${options.label}`,
		taskId: `session-${options.label}`,
		objective: "Conserve verification intent at admission",
		completionCondition:
			options.completionCondition === undefined ? "The audit is complete and accurate" : options.completionCondition,
		items: [...(options.initialItems ?? [])] as never,
		enabled: true,
		sessionsDir,
		workspaceRoots: options.workspaceRoots,
		...(options.attestationAuthorized === true
			? {
					completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
					rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
				}
			: {}),
	})
	expect(binding).not.toBeNull()
	return { binding: binding as TaskWorkLedgerSessionBinding, sessionsDir }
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

function workspace(label: string): string {
	const dir = tempRoot(label)
	fs.mkdirSync(path.join(dir, "docs"), { recursive: true })
	return dir
}

describe("W2 — the corrected condition classification contract", () => {
	const A = "exists:/authorized/path/evidence.txt"
	const B1 = DOGFOOD08_REPO_IDENTITY
	const B2 = DOGFOOD08_VERDICT_MATRIX

	test("A: valid machine-checkable conditions are admitted and stay host-verification obligations", async () => {
		const ws = workspace("w2-a")
		fs.mkdirSync(path.join(ws, "reports"), { recursive: true })
		fs.writeFileSync(path.join(ws, "reports", "phase0.txt"), "PHASE0-ENTRY\nPHASE0-EXIT\n")
		const { binding } = await openLedger({ label: "w2-a", workspaceRoots: [ws], attestationAuthorized: true })
		const outcome = await propose(binding, [
			{ itemId: "exists-item", title: "exists", verificationCondition: "exists:reports/phase0.txt" },
			{
				itemId: "structure-item",
				title: "structure",
				verificationCondition: "structure:reports/phase0.txt:PHASE0-ENTRY|PHASE0-EXIT",
			},
		])
		expect(outcome.ok).toBe(true)
		// E: a valid machine condition remains a HOST-VERIFICATION obligation even
		// when semantic assurance was explicitly requested.
		expect(item(binding, "exists-item")?.assuranceRequirement).toBe("host_verification")
		expect(item(binding, "structure-item")?.assuranceRequirement).toBe("host_verification")
		expect(binding.verificationContractFor("exists-item").kind).toBe("artifact_exists")
		expect(binding.verificationContractFor("structure-item").kind).toBe("artifact_structure")
		expect(contractForItem({ itemId: "x", verificationCondition: A }).kind).toBe("artifact_exists")
	})

	test("B: every malformed reserved form is refused, never reclassified as semantic", async () => {
		const ws = workspace("w2-b")
		const { binding } = await openLedger({ label: "w2-b", workspaceRoots: [ws], attestationAuthorized: true })
		const malformedForms = [
			B1, // pipe used as the path/marker separator
			B2, // same, with a marker set
			"exists:", // missing path
			"exists:   ", // whitespace-only path
			"structure:", // missing path AND markers
			"structure:reports/phase0.txt", // missing separator
			"structure:reports/phase0.txt:", // empty marker set
			"structure:reports/phase0.txt:|", // markers that reduce to empty
			"EXISTS:", // reserved token, upper case
			"Structure:reports/phase0.txt|x", // reserved token, mixed case
			"exists : reports/phase0.txt", // whitespace before the separator
			"structure : reports/phase0.txt|x", // whitespace before the separator
		]
		for (const [index, condition] of malformedForms.entries()) {
			const outcome = await propose(binding, [{ itemId: `m${index}`, title: "m", verificationCondition: condition }])
			expect(outcome.ok, `condition ${JSON.stringify(condition)} must be refused`).toBe(false)
			expect(outcome.reason).toContain("malformed_machine_verification_condition")
			expect(item(binding, `m${index}`)).toBeUndefined()
		}
	})

	test("C: genuine prose and an absent condition retain their existing policy semantics", async () => {
		const ws = workspace("w2-c")
		const { binding } = await openLedger({ label: "w2-c", workspaceRoots: [ws], attestationAuthorized: true })
		const prose = [
			"The audit summary states the parser returns a constant",
			// A reserved WORD that does not OPEN the condition is prose, not syntax.
			"Record which files exist: every tracked file, per the audit",
			"The structure of the module is described in the report: section 2",
		]
		const outcome = await propose(binding, [
			...prose.map((condition, index) => ({ itemId: `p${index}`, title: "p", verificationCondition: condition })),
			{ itemId: "no-condition", title: "no condition" },
		])
		expect(outcome.ok).toBe(true)
		for (const index of prose.keys()) {
			expect(item(binding, `p${index}`)?.assuranceRequirement).toBe("semantic_attestation")
		}
		expect(item(binding, "no-condition")?.assuranceRequirement).toBe("semantic_attestation")
	})
})

describe("W5 — conservation and control matrix", () => {
	test("F: a valid FUTURE artifact inside the observation authority stays admissible", async () => {
		const ws = workspace("w5-f")
		const { binding } = await openLedger({ label: "w5-f", workspaceRoots: [ws], attestationAuthorized: true })
		const outcome = await propose(binding, [
			{ itemId: "future", title: "future", verificationCondition: "exists:reports/not-yet-written.txt" },
		])
		expect(outcome.ok).toBe(true)
		expect(item(binding, "future")?.assuranceRequirement).toBe("host_verification")
		expect(fs.existsSync(path.join(ws, "reports", "not-yet-written.txt"))).toBe(false)
	})

	test("G: a foreign observation root is still refused and no grant is widened", async () => {
		const ws = workspace("w5-g")
		const foreign = tempRoot("w5-g-foreign")
		const { binding } = await openLedger({ label: "w5-g", workspaceRoots: [ws], attestationAuthorized: true })
		const outcome = await propose(binding, [
			{ itemId: "outside", title: "outside", verificationCondition: `exists:${path.join(foreign, "x.txt")}` },
		])
		expect(outcome.ok).toBe(false)
		expect(outcome.reason).toContain("inadmissible_verification_condition")
		expect(binding.coordinator.observationAuthority()).not.toContain(foreign)
	})

	test("H: a mixed valid/malformed breakdown refuses ATOMICALLY", async () => {
		const ws = workspace("w5-h")
		fs.mkdirSync(path.join(ws, "reports"), { recursive: true })
		fs.writeFileSync(path.join(ws, "reports", "ok.txt"), "OK\n")
		const { binding } = await openLedger({ label: "w5-h", workspaceRoots: [ws], attestationAuthorized: true })
		const before = token(binding)
		const outcome = await propose(binding, [
			{ itemId: "valid-sibling", title: "valid", verificationCondition: "exists:reports/ok.txt" },
			{ itemId: "malformed-sibling", title: "malformed", verificationCondition: DOGFOOD08_VERDICT_MATRIX },
		])
		expect(outcome.ok).toBe(false)
		// J: no partial sibling, no token movement, no ownership change.
		expect(item(binding, "valid-sibling")).toBeUndefined()
		expect(item(binding, "malformed-sibling")).toBeUndefined()
		expect(token(binding)).toBe(before)
		expect(binding.coordinator.model().activeItemId).toBeNull()
	})

	test("I: rollout initialization cannot bypass admission (root condition and initial children)", async () => {
		const ws = workspace("w5-i")
		// The ROOT completion condition.
		await expect(
			openTaskWorkLedgerForSession({
				sessionId: "session-w5-i-root",
				taskId: "session-w5-i-root",
				objective: "root bypass",
				completionCondition: DOGFOOD08_REPO_IDENTITY,
				items: [],
				enabled: true,
				sessionsDir: tempRoot("w5-i-root-sessions"),
				workspaceRoots: [ws],
				completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
				rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			}),
		).rejects.toThrow(/malformed machine-verification condition/)

		// A HOST-SUPPLIED initial child.
		await expect(
			openTaskWorkLedgerForSession({
				sessionId: "session-w5-i-child",
				taskId: "session-w5-i-child",
				objective: "child bypass",
				completionCondition: "The audit is complete",
				items: [{ itemId: "c1", title: "c1", verificationCondition: DOGFOOD08_VERDICT_MATRIX } as never],
				enabled: true,
				sessionsDir: tempRoot("w5-i-child-sessions"),
				workspaceRoots: [ws],
				completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
				rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
			}),
		).rejects.toThrow(/malformed machine-verification condition/)
	})

	test("L: an alternative mutation operation cannot admit a malformed condition", async () => {
		const ws = workspace("w5-l")
		const { binding } = await openLedger({ label: "w5-l", workspaceRoots: [ws], attestationAuthorized: true })
		const before = token(binding)
		// DIRECT coordinator call — no tool, no validator, no schema.
		const decomposed = await binding.coordinator.decompose("root", [
			{ itemId: "direct", title: "direct", verificationCondition: DOGFOOD08_REPO_IDENTITY },
		])
		expect(decomposed.kind).toBe("refused")
		expect(item(binding, "direct")).toBeUndefined()
		expect(token(binding)).toBe(before)
		// The same, through proposeBreakdown, for completeness.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "direct2", title: "direct2", verificationCondition: DOGFOOD08_VERDICT_MATRIX },
		])
		expect(proposed.kind).toBe("refused")
		expect(item(binding, "direct2")).toBeUndefined()
	})

	test("M: disabled TWL behavior is unchanged", async () => {
		const ws = workspace("w5-m")
		const binding = await openTaskWorkLedgerForSession({
			sessionId: "session-w5-m",
			taskId: "session-w5-m",
			objective: "disabled",
			completionCondition: DOGFOOD08_REPO_IDENTITY,
			items: [],
			enabled: false,
			sessionsDir: tempRoot("w5-m-sessions"),
			workspaceRoots: [ws],
		})
		expect(binding).toBeNull()
	})
})

describe("W1 — the exact dogfood 08 conditions are refused at admission", () => {
	test("W1.RED: both malformed reserved conditions are refused before any kernel mutation", async () => {
		const ws = workspace("w1-red")
		const { binding } = await openLedger({ label: "w1-red", workspaceRoots: [ws], attestationAuthorized: true })
		const before = token(binding)
		const outcome = await propose(binding, [
			{
				itemId: "repo-identity",
				title: "Record the repository identity",
				verificationCondition: DOGFOOD08_REPO_IDENTITY,
			},
			{
				itemId: "verdict-matrix",
				title: "Record the verdict matrix",
				verificationCondition: DOGFOOD08_VERDICT_MATRIX,
			},
		])

		// The malformed condition must NEVER commit.
		expect(outcome.ok).toBe(false)
		expect(outcome.disposition).toBe("refused")
		expect(outcome.reason).toContain("malformed_machine_verification_condition")

		// No sibling is partially committed.
		expect(item(binding, "repo-identity")).toBeUndefined()
		expect(item(binding, "verdict-matrix")).toBeUndefined()
		// No mutation-token advancement caused by the refusal.
		expect(token(binding)).toBe(before)
	})

	test("W1.RED: effective assurance never becomes semantic_attestation for malformed reserved syntax", async () => {
		const ws = workspace("w1-assurance")
		const { binding } = await openLedger({ label: "w1-assurance", workspaceRoots: [ws], attestationAuthorized: true })
		const outcome = await propose(binding, [
			{ itemId: "repo-identity", title: "Record identity", verificationCondition: DOGFOOD08_REPO_IDENTITY },
		])
		expect(outcome.ok).toBe(false)
		// The item never exists, so it cannot be classified as an attestation target.
		expect(item(binding, "repo-identity")).toBeUndefined()
	})

	test("W1.RED: the refused proposal is NOT persisted in the durable store", async () => {
		const ws = workspace("w1-durable")
		const { binding, sessionsDir } = await openLedger({
			label: "w1-durable",
			workspaceRoots: [ws],
			attestationAuthorized: true,
		})
		const durableBefore = JSON.stringify(binding.coordinator.model())
		const outcome = await propose(binding, [
			{ itemId: "repo-identity", title: "Record identity", verificationCondition: DOGFOOD08_REPO_IDENTITY },
		])
		expect(outcome.ok).toBe(false)
		// The snapshot the coordinator holds is byte-identical.
		expect(JSON.stringify(binding.coordinator.model())).toBe(durableBefore)

		// ... and so is what a FRESH read of the real sidecar returns.
		binding.dispose()
		const reopened = await openTaskWorkLedgerForSession({
			sessionId: "session-w1-durable",
			taskId: "session-w1-durable",
			objective: "Conserve verification intent at admission",
			completionCondition: "The audit is complete and accurate",
			items: [],
			enabled: true,
			sessionsDir,
			workspaceRoots: [ws],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		})
		expect(reopened).not.toBeNull()
		expect(reopened?.coordinator.model().items.find((candidate) => candidate.itemId === "repo-identity")).toBeUndefined()
	})
})

describe("W5.N/O/P — evidence intent, write-capable tasks and scheduling are unaffected", () => {
	/**
	 * N: a COOPERATIVE SCRIPTED read-only witness.
	 *
	 * The model here is scripted to behave: it does not write into the audited
	 * repository and produces its one artifact in the session-owned evidence
	 * directory. The tree digest being unchanged therefore proves that the
	 * SCRIPTED MODEL stayed inside the boundary — it does NOT prove that the host
	 * would confine an uncooperative one. There is no read-only enforcement
	 * facility in the TWL/grant path (READ_ONLY_ENFORCEMENT_UNAVAILABLE), so no
	 * confinement is claimed.
	 */
	test("N: cooperative scripted read-only task — repository byte-identical (NOT enforcement)", async () => {
		const repo = tempRoot("w5n-repo")
		fs.mkdirSync(path.join(repo, "docs", "round-c"), { recursive: true })
		fs.writeFileSync(path.join(repo, "docs", "round-c", "existing.md"), "HEAD abc123\nR1 R2 R3\n")
		const before = treeDigest(repo)

		const evidenceDir = tempRoot("w5n-evidence")
		const { binding } = await openLedger({
			label: "w5n",
			workspaceRoots: [repo],
			attestationAuthorized: true,
		})

		// The discovery step states observation authority AND that it is not a
		// write grant (W4).
		const inspection = await invokeTool(binding, { operation: "inspect", complete: true })
		expect(inspection.evidenceLocations).toContain(repo)
		expect(inspection.evidenceLocationsNote).toContain("OBSERVATION roots")
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W4): the
		// five statements the model must be able to tell apart, asserted verbatim.
		const note: string = inspection.evidenceLocationsNote
		expect(note).toContain("Observation authority is not mutation authority") // 1
		expect(note).toContain("never grants permission to create or modify anything") // 1
		expect(note).toContain("remain binding") // 2 task constraints stay binding
		expect(note).toContain("does not confine where you may write") // 3 no write confinement
		// ACT-CLINEMM-AA-05-30 (W1): the old preference to write NEW evidence into
		// the session-owned evidence directory is a confirmed unwanted recommendation
		// and is gone from the model-facing notice. The permitted destination is now
		// stated only as one the task independently authorizes.
		expect(note).not.toContain("prefer the existing session-owned evidence directory")
		expect(note).toContain("session evidence store is HOST-MANAGED")
		expect(note).toContain("independently authorizes") // 4 permitted destination (task-authorized only)
		expect(note).toContain("Existing evidence may suffice") // 5 existing evidence may suffice
		// W4: the UNSUPPORTED assertion is gone. Nothing may claim that the
		// execution tools enforce the task's constraints — no task-wide read-only
		// mode exists (READ_ONLY_ENFORCEMENT_UNAVAILABLE, recorded separately), so
		// such a claim would be a false statement about the execution surface.
		expect(note).not.toContain("enforced by the tools")
		expect(note).not.toContain("are enforced")
		expect(note.toLowerCase()).not.toContain("read-only mode is enforced")

		// The machine obligation cites EXISTING evidence inside the observation
		// authority — no new artifact is produced in the audited tree.
		const outcome = await propose(binding, [
			{
				itemId: "identity",
				title: "Identity is recorded in the existing file",
				verificationCondition: "structure:docs/round-c/existing.md:HEAD|R3",
			},
		])
		expect(outcome.ok).toBe(true)
		expect(item(binding, "identity")?.assuranceRequirement).toBe("host_verification")

		// Host verification succeeds against the EXISTING artifact.
		const verified = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "identity",
		})
		expect(verified.ok).toBe(true)
		expect(item(binding, "identity")?.state).toBe("verified")

		// The audited repository is byte-identical: no artifact was created in it.
		expect(treeDigest(repo)).toBe(before)
		expect(fs.existsSync(path.join(repo, "docs", "round-c", "repo-identity.md"))).toBe(false)
		// The evidence directory is untouched too — the obligation needed no new
		// artifact at all.
		expect(fs.readdirSync(evidenceDir)).toEqual([])
	})

	test("O: an authorized write-capable task is unaffected by the guidance correction", async () => {
		const ws = workspace("w5o")
		const { binding } = await openLedger({ label: "w5o", workspaceRoots: [ws], attestationAuthorized: true })
		const artifact = path.join(ws, "docs", "round-c", "produced.md")
		fs.mkdirSync(path.dirname(artifact), { recursive: true })
		const outcome = await propose(binding, [
			{
				itemId: "produced",
				title: "Write the artifact",
				verificationCondition: `structure:${artifact}:ENTRY|EXIT`,
			},
		])
		expect(outcome.ok).toBe(true)
		// An independent tool writes the artifact; the ledger never writes it.
		fs.writeFileSync(artifact, "ENTRY\nEXIT\n")
		const verified = await invokeTool(binding, {
			operation: "request_verification",
			expectedRevision: token(binding),
			itemId: "produced",
		})
		expect(verified.ok).toBe(true)
		expect(item(binding, "produced")?.state).toBe("verified")
	})

	test("P: refusal adds no inference call and no scheduling transition", async () => {
		const ws = workspace("w5p")
		const { binding } = await openLedger({ label: "w5p", workspaceRoots: [ws], attestationAuthorized: true })
		const projectionBefore = { ...binding.projection() }
		const modelBefore = JSON.stringify(binding.coordinator.model())
		const outcome = await propose(binding, [{ itemId: "m", title: "m", verificationCondition: DOGFOOD08_REPO_IDENTITY }])
		expect(outcome.ok).toBe(false)
		// Exactly one tool result, and no engineering or accounting transition.
		expect(outcome.revision).toBe(token(binding))
		expect(JSON.stringify(binding.coordinator.model())).toBe(modelBefore)
		expect(binding.projection().currentItem).toBe(projectionBefore.currentItem)
		expect(binding.projection().outstandingCount).toBe(projectionBefore.outstandingCount)
	})
})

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
			entries.push(`${relative}:${sha256(fs.readFileSync(full))}`)
		}
	}
	walk(root, "")
	return sha256(entries.join("\n"))
}

describe("W5.legacy — an already-committed malformed obligation is CONSERVED, not rewritten", () => {
	/**
	 * Dogfood 08 committed two malformed obligations through the pre-correction
	 * path. Those obligations are durable HISTORICAL STATE. This ACT must not
	 * rewrite their immutable condition, their assurance class or their
	 * disposition; it may only stop NEW ones from being admitted.
	 *
	 * The classifier is what guarantees that: it reports the shape, and nothing in
	 * the seam rewrites the committed string. A malformed obligation therefore
	 * answers `unavailable` to host verification — never `verified` — and is never
	 * newly classified as attestation-eligible.
	 */
	test("W5.legacy: a committed malformed condition keeps its verbatim condition and can never be host-verified", () => {
		const committed = { itemId: "repo-identity", verificationCondition: DOGFOOD08_REPO_IDENTITY }
		// The IMMUTABLE condition is reported verbatim; nothing normalizes it.
		const contract = contractForItem(committed)
		expect(contract.kind).toBe("malformed_machine_condition")
		expect(contract.kind === "malformed_machine_condition" && contract.condition).toBe(DOGFOOD08_REPO_IDENTITY)
		// Host verification can establish NOTHING about it.
		const verdict = verifyItemContract("repo-identity", contract, defaultVerificationDeps([]), 1)
		expect(verdict.verdict).toBe("unavailable")
		expect(verdict.cause).toContain("malformed machine-verification condition")
		// It is never NEWLY attestation-eligible: the effective assurance of the
		// shape is host verification under every policy.
		expect(deriveEffectiveAssurance(committed, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED)).toBe("host_verification")
		expect(deriveEffectiveAssurance(committed, TWL_POLICY_HOST_VERIFICATION_ONLY)).toBe("host_verification")
	})

	test("W5.legacy: the EXISTING withdrawal + replacement lifecycle safely addresses an outstanding malformed obligation", async () => {
		const ws = workspace("w5-legacy")
		fs.mkdirSync(path.join(ws, "docs", "round-c"), { recursive: true })
		fs.writeFileSync(path.join(ws, "docs", "round-c", "repo-identity.md"), "HEAD 42de653b\n")
		const { binding } = await openLedger({ label: "w5-legacy", workspaceRoots: [ws], attestationAuthorized: true })

		// The correct form is admitted (the artifact exists inside the authority).
		const admitted = await propose(binding, [
			{
				itemId: "repo-identity",
				title: "Record the repository identity",
				verificationCondition: "structure:docs/round-c/repo-identity.md:HEAD",
			},
		])
		expect(admitted.ok).toBe(true)
		expect(item(binding, "repo-identity")?.assuranceRequirement).toBe("host_verification")

		// WITHDRAWAL is the safe disposition for a superseded obligation: the
		// existing lifecycle conserves the record rather than deleting or rewriting
		// it, and the correction is re-proposed under a NEW identity.
		const withdrawn = await binding.coordinator.withdraw("repo-identity", "condition superseded by the corrected syntax")
		expect(withdrawn.kind === "committed" || withdrawn.kind === "not_persisted").toBe(true)
		// The withdrawn obligation's condition and assurance are UNCHANGED.
		expect(item(binding, "repo-identity")?.verificationCondition).toBe("structure:docs/round-c/repo-identity.md:HEAD")
		expect(item(binding, "repo-identity")?.assuranceRequirement).toBe("host_verification")
	})

	test("W5.legacy: reconciliation cannot launder a malformed condition into an admission", async () => {
		const ws = workspace("w5-recon")
		const { binding } = await openLedger({ label: "w5-recon", workspaceRoots: [ws], attestationAuthorized: true })
		const before = token(binding)
		const outcome = await propose(binding, [{ itemId: "m", title: "m", verificationCondition: DOGFOOD08_VERDICT_MATRIX }])
		expect(outcome.ok).toBe(false)
		// No durable ambiguity was created, so no reconciliation path exists that
		// could adopt the refused candidate.
		expect(binding.coordinator.needsReconciliation()).toBe(false)
		const reconciled = await binding.coordinator.reconcile()
		expect(reconciled.kind).toBe("commit_failed")
		expect(item(binding, "m")).toBeUndefined()
		expect(token(binding)).toBe(before)
	})
})

/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W3) — THE
 * NORMALIZED PATH MUST NAME AN ARTIFACT.
 *
 * The structure grammar is `/^structure:\s*(.+?)\s*:\s*(.+)$/is`. In
 * `structure:   :HEAD` the lazy `(.+?)` is satisfied by a SINGLE SPACE (the
 * parser backtracks `\s*` by one character), and `structure[1].trim()` then
 * yields the EMPTY path. That name is not a name, yet it committed as a
 * machine-checkable obligation, so this block pins the edge:
 *
 *   - the PARSER (the authoritative grammar) must refuse it;
 *   - the TRUSTED ADMISSION PATH must refuse it before any kernel mutation;
 *   - the DOWNSTREAM artifact-admission classifier is a DIFFERENT layer and is
 *     measured here rather than conflated with the grammar: it answers by
 *     containment, and for an empty name `path.resolve(root, "")` IS the root, so
 *     it classified the empty path as an admissible "future artifact" pointing at
 *     the observation ROOT DIRECTORY. That is why the refusal belongs to the
 *     grammar and not to containment.
 *
 * The documented valid grammar is NOT narrowed: filesystem characters that were
 * legal before (spaces in a path, spaces inside a marker, `|` between markers,
 * relative and absolute paths) stay legal, and marker normalization is unchanged.
 */
describe("W3 — a whitespace-only path is malformed reserved syntax, not a machine condition", () => {
	/** `structure:` + whitespace + `:markers` — every form that trimmed to `""`. */
	const WHITESPACE_ONLY_PATH_FORMS = [
		"structure:   :HEAD",
		"structure: :HEAD",
		"structure:\t:HEAD",
		"structure:   :R1|R2",
		"structure:    :HEAD 42de653b",
	]

	test("W3.1: the parser refuses the empty normalized path; the classifier calls it MALFORMED, never prose", () => {
		for (const condition of WHITESPACE_ONLY_PATH_FORMS) {
			// The grammar layer.
			expect(parseMachineCheckableCondition(condition), JSON.stringify(condition)).toBeNull()
			// The classification layer: reserved prefix + grammar failure.
			const classification = classifyVerificationCondition(condition)
			expect(classification.kind, JSON.stringify(condition)).toBe("malformed_machine_condition")
			expect(contractForItem({ itemId: "w3", verificationCondition: condition }).kind).toBe("malformed_machine_condition")
			// It is never silently downgraded to an attestable semantic claim.
			expect(
				deriveEffectiveAssurance(
					{ itemId: "w3", verificationCondition: condition },
					TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
				),
			).toBe("host_verification")
		}
	})

	test("W3.1b: the documented valid grammar is preserved (no character is newly prohibited)", () => {
		const stillValid: Array<[string, string]> = [
			["exists:reports/phase0.txt", "artifact_exists"],
			["exists:/abs/path/evidence.txt", "artifact_exists"],
			["structure:reports/phase0.txt:PHASE0-ENTRY|PHASE0-EXIT", "artifact_structure"],
			// A space INSIDE the path survives verbatim.
			["structure:/tmp/round c/phase0.txt:HEAD", "artifact_structure"],
			// A space INSIDE a marker survives verbatim.
			["structure:/tmp/round-c/repo-identity.md:HEAD 42de653b", "artifact_structure"],
			// A pipe is legal inside the path when a later colon separates the markers.
			["structure:/tmp/round-c/a|b.txt:HEAD", "artifact_structure"],
			// The token keeps its case-insensitive handling and tolerates outer whitespace.
			["  STRUCTURE:/tmp/round-c/x.txt:HEAD  ", "artifact_structure"],
		]
		for (const [condition, kind] of stillValid) {
			expect(parseMachineCheckableCondition(condition)?.kind, JSON.stringify(condition)).toBe(kind)
			expect(classifyVerificationCondition(condition).kind).toBe("machine_checkable")
		}
		// Non-empty marker semantics are UNCHANGED (existing behaviour, restated).
		expect(parseMachineCheckableCondition("structure:/tmp/round-c/x.txt:")).toBeNull()
		expect(parseMachineCheckableCondition("structure:/tmp/round-c/x.txt:|")).toBeNull()
		expect(parseMachineCheckableCondition("structure:/tmp/round-c/x.txt: | A | ")).toStrictEqual({
			kind: "artifact_structure",
			path: "/tmp/round-c/x.txt",
			requiredMarkers: ["A"],
		})
	})

	test("W3.2: the TRUSTED ADMISSION PATH refuses it atomically (no item, no token, no ownership)", async () => {
		const ws = workspace("w3-admission")
		const { binding } = await openLedger({ label: "w3-admission", workspaceRoots: [ws], attestationAuthorized: true })
		const before = token(binding)
		const outcome = await propose(binding, [
			{ itemId: "empty-path", title: "empty path", verificationCondition: "structure:   :HEAD" },
		])
		expect(outcome.ok).toBe(false)
		// MALFORMED — a syntax refusal, distinct from `inadmissible_verification_condition`
		// (a WELL-FORMED condition whose artifact the host cannot observe).
		expect(outcome.reason).toContain("malformed_machine_verification_condition")
		expect(outcome.reason).not.toContain("inadmissible_verification_condition")
		expect(item(binding, "empty-path")).toBeUndefined()
		expect(token(binding)).toBe(before)
		expect(binding.coordinator.model().activeItemId).toBeNull()

		// The same shape through the direct coordinator path cannot bypass it.
		const direct = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "empty-path-direct", title: "direct", verificationCondition: "structure:  :HEAD" },
		])
		expect(direct.kind).toBe("refused")
		expect(item(binding, "empty-path-direct")).toBeUndefined()
		expect(token(binding)).toBe(before)
	})

	test("W3.2b: the DOWNSTREAM classifier is a different layer — measured, not conflated with the grammar", () => {
		const ws = fs.realpathSync(workspace("w3-layers"))
		// Containment alone cannot refuse an empty name: `path.resolve(root, "")` IS
		// the root, so it classified the empty path as an admissible FUTURE artifact
		// located at the observation ROOT DIRECTORY. Recorded so the refusal is
		// correctly attributed to the grammar rather than to artifact admission.
		const admission = classifyArtifactAdmissibility("", { allowedRoots: [ws] })
		expect(admission.kind).toBe("admissible")
		expect(admission.kind === "admissible" && admission.cause).toBe("admissible_future_artifact")
		expect(admission.kind === "admissible" && admission.path).toBe(ws)
		// An empty name is not an artifact the verifier can resolve either, so
		// artifact admission alone would have created an obligation that can NEVER
		// settle: the verifier answers `unverified` forever.
		const legacyContract: TWLVerificationContract = { kind: "artifact_structure", path: "", requiredMarkers: ["HEAD"] }
		expect(verifyItemContract("legacy-empty", legacyContract, defaultVerificationDeps([ws]), 1).verdict).toBe("unverified")
	})

	test("W3.3: an ALREADY-COMMITTED empty-path obligation is conserved and can never be host-verified", () => {
		// Only the uncorrected code could commit this shape; the durable record is
		// conserved verbatim and is NOT rewritten by this correction.
		const committed = { itemId: "legacy-empty", verificationCondition: "structure:   :HEAD" }
		const contract = contractForItem(committed)
		expect(contract.kind).toBe("malformed_machine_condition")
		expect(contract.kind === "malformed_machine_condition" && contract.condition).toBe("structure:   :HEAD")
		const verdict = verifyItemContract("legacy-empty", contract, defaultVerificationDeps([]), 1)
		expect(verdict.verdict).toBe("unavailable")
		expect(verdict.verdict).not.toBe("verified")
		// Its assurance was host_verification before the correction and stays so.
		expect(deriveEffectiveAssurance(committed, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED)).toBe("host_verification")
		expect(deriveEffectiveAssurance(committed, TWL_POLICY_HOST_VERIFICATION_ONLY)).toBe("host_verification")
	})
})
