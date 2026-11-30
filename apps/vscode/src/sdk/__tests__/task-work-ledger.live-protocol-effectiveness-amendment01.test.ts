/**
 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 — W1 / W2 / W3 / W4.
 *
 * REGRESSION WITNESS FOR THE TWO REMAINING LOAD-BEARING FINDINGS
 * (`PARTIAL_PROTOCOL_EFFECTIVENESS` on EPIC-CLINEMM-IECR/REC-06):
 *
 *   P0-SCHEDULING-LIVENESS
 *     `ensureInitialSchedulingOwner()` refuses to establish ownership once
 *     `chargedRoundIds.length > 0`, so after the FIRST quantum expiry every later
 *     round is reported `no_active_item` and ordinary engineering continues
 *     unaccounted for as long as the model declines to select.
 *
 *   P0-VERIFICATION-CONSERVATION
 *     `exists` / `readText` / `resolveEvidenceRef` were all routed through the
 *     semantic-evidence-reference parser. That parser rejects any reference
 *     containing whitespace and strips a trailing `#L..` anchor, so it changed
 *     MACHINE-VERIFICATION semantics: an existing absolute artifact whose path
 *     contains a space stopped verifying, and two authorized roots silently
 *     resolved the same relative reference to whichever came first.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()  <-- production identity boundary
 *     -> SidecarTWLSnapshotStore             <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator       <-- real commit engine
 *           -> compiled Elm kernel          <-- sole transition authority
 *   createTaskWorkLedgerTool()               <-- the real model surface
 *   feedTaskWorkLedgerRuntimeRound()         <-- the real round accounting seam
 *   defaultVerificationDeps() / verifyItemContract()  <-- the real host verifier
 *
 * The ONLY replaced boundary is model transport: this file plays the model and
 * receives nothing but ordinary tool results.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	contractForItem,
	defaultVerificationDeps,
	resolveEvidencePath,
	verifyItemContract,
} from "../task-work-ledger/host-verification"
import type { TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const SESSION_A = "SESSION-TWL-AMENDMENT01-A"
const SESSION_B = "SESSION-TWL-AMENDMENT01-B"
const OBJECTIVE = "Audit the parser contract read-only and report what is actually true"

/**
 * The bounded scheduling grace this witness holds the production seam to.
 *
 * A grace is PERMITTED by the repair contract; an UNBOUNDED stretch of
 * unaccounted ordinary execution is not. Three turns is the grace the incumbent
 * bootstrap already uses, applied to every scheduling boundary.
 */

const GRACE_TURNS = 3

let root = ""
let sessionsDir = ""
let workspace = ""
let otherRoot = ""
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-amendment01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	otherRoot = join(root, "other-root")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(otherRoot, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	disposeTaskWorkLedgerBinding(SESSION_A)
	disposeTaskWorkLedgerBinding(SESSION_B)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	else process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	rmSync(root, { recursive: true, force: true })
})

interface Attached {
	readonly binding: TaskWorkLedgerSessionBinding
	call(input: Record<string, unknown>): Promise<Record<string, unknown>>
}

async function attach(sessionId: string, objective = OBJECTIVE): Promise<Attached> {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("witness requires an attached TWL binding")
	const tool = createTaskWorkLedgerTool(binding)
	return {
		binding,
		async call(input) {
			// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
			const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

/** The only token the model may send: whatever the last result called `revision`. */
function token(result: Record<string, unknown>): number {
	const value = result.revision
	if (typeof value !== "number") throw new Error(`result carries no mutation token: ${JSON.stringify(result)}`)
	return value
}

/**
 * Play the model that IGNORES the scheduling instructions: it keeps issuing
 * ordinary engineering turns and never calls `task_work_ledger.select`.
 */
async function ordinaryTurns(sessionId: string, from: number, through: number) {
	const dispositions = []
	for (let iteration = from; iteration <= through; iteration += 1) {
		dispositions.push(await feedTaskWorkLedgerRuntimeRound(sessionId, iteration))
	}
	return dispositions
}

/** The longest run of consecutive uncharged ordinary turns. */
function longestUnchargedRun(dispositions: Array<{ charged: boolean } | null>): number {
	let longest = 0
	let current = 0
	for (const disposition of dispositions) {
		if (disposition?.charged === true) {
			current = 0
			continue
		}
		current += 1
		longest = Math.max(longest, current)
	}
	return longest
}

describe("W1 — ordinary execution cannot indefinitely bypass TWL accounting", () => {
	it("re-establishes accounting within a bounded grace after the first quantum expiry", async () => {
		const { binding } = await attach(SESSION_A)
		// 1..3 bounded bootstrap grace, 4..11 the eight chargeable rounds, so the
		// eighth charge (turn 11) is the first scheduling boundary.
		await ordinaryTurns(SESSION_A, 1, 11)
		const expired = binding.coordinator.model()
		expect(expired.activeItemId).toBeNull()
		expect(expired.status.kind).not.toBe("terminal")

		// The model now ignores every scheduling instruction and keeps issuing
		// ordinary engineering turns. Accounting must resume inside the grace.
		const ignored = await ordinaryTurns(SESSION_A, 12, 11 + GRACE_TURNS + 1)
		expect(ignored.some((disposition) => disposition?.charged === true)).toBe(true)
		expect(binding.coordinator.model().activeItemId).not.toBeNull()
		// Quantum expiry is not completion: the obligation is still outstanding.
		expect(binding.coordinator.model().items.find((item) => item.itemId === "root")?.state).not.toBe("verified")
	})

	it("crosses a second scheduling boundary without any voluntary model selection", async () => {
		const { binding } = await attach(SESSION_A)
		// Long enough for two full quanta plus both graces, with the model never
		// selecting: TWL accounting must still be charging rounds at the end.
		const dispositions = await ordinaryTurns(SESSION_A, 1, 1 + 2 * (8 + GRACE_TURNS) + 2)
		const charged = dispositions.filter((disposition) => disposition?.charged === true)
		expect(charged.length).toBeGreaterThanOrEqual(2)
		// No unbounded unaccounted stretch anywhere in the observed window.
		expect(longestUnchargedRun(dispositions)).toBeLessThanOrEqual(GRACE_TURNS)
		const model = binding.coordinator.model()
		expect(model.items.find((item) => item.itemId === "root")?.state).not.toBe("verified")
		expect(model.status.kind).not.toBe("terminal")
	})

	it("decomposed work keeps an outstanding eligible child continued, never lost", async () => {
		const { binding, call } = await attach(SESSION_A)
		const breakdown = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{ itemId: "child-a", title: "Read the parser implementation", parentItemId: "root" },
				{ itemId: "child-b", title: "Read the parser tests", parentItemId: "root" },
			],
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(breakdown.disposition).toBe("committed")

		// The MODEL owns the first choice: it selects child-a.
		const selected = await call({
			operation: "select",
			itemId: "child-a",
			expectedRevision: token(breakdown),
		})
		expect(selected.disposition).toBe("committed")

		// Eight charged rounds expire child-a's quantum.
		const charged = await ordinaryTurns(SESSION_A, 1, 8)
		expect(charged.filter((disposition) => disposition?.charged === true).length).toBe(8)
		expect(binding.coordinator.model().activeItemId).toBeNull()

		// The model ignores scheduling from here on. An eligible child remains
		// outstanding, so accounting must resume inside the grace and the
		// outstanding obligations must not be erased.
		const ignored = await ordinaryTurns(SESSION_A, 9, 8 + GRACE_TURNS + 1)
		expect(ignored.some((disposition) => disposition?.charged === true)).toBe(true)
		const model = binding.coordinator.model()
		expect(model.activeItemId).not.toBeNull()
		const outstandingIds = model.items
			.filter((item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn")
			.map((item) => item.itemId)
		expect(outstandingIds).toContain("child-a")
		expect(outstandingIds).toContain("child-b")
	})

	it("never preempts a valid model scheduling choice", async () => {
		const { binding, call } = await attach(SESSION_A)
		const breakdown = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [
				{ itemId: "child-a", title: "First eligible child", parentItemId: "root" },
				{ itemId: "child-b", title: "Second eligible child", parentItemId: "root" },
			],
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		// The model's own selection lands INSIDE the grace window and must win.
		const selected = await call({
			operation: "select",
			itemId: "child-b",
			expectedRevision: token(breakdown),
		})
		expect(selected.disposition).toBe("committed")
		// Four ordinary turns stay well inside the eight-round quantum, so this
		// observes only the "who owns the quantum" question.
		const dispositions = await ordinaryTurns(SESSION_A, 1, 4)
		expect(dispositions.filter((disposition) => disposition?.charged === true).length).toBe(4)
		expect(binding.coordinator.model().activeItemId).toBe("child-b")
	})

	it("never resumes awaiting-verification work", async () => {
		const { binding, call } = await attach(SESSION_A)
		await call({ operation: "select", itemId: "root", expectedRevision: token(await call({ operation: "inspect" })) })
		const requested = await call({
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(requested.disposition).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBeNull()
		const awaiting = await ordinaryTurns(SESSION_A, 1, 2 * (GRACE_TURNS + 2))
		expect(awaiting.every((disposition) => disposition?.charged === false)).toBe(true)
		expect(binding.coordinator.model().activeItemId).toBeNull()
	})

	it("does not turn quantum expiry into completion or withdrawal", async () => {
		const { binding } = await attach(SESSION_A)
		await ordinaryTurns(SESSION_A, 1, 1 + 3 * (8 + GRACE_TURNS))
		const model = binding.coordinator.model()
		expect(model.status.kind).not.toBe("terminal")
		expect(model.items.find((item) => item.itemId === "root")?.state).not.toBe("verified")
		// The durable sidecar agrees — this is not in-memory-only accounting.
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)
		expect(durable?.status.kind).not.toBe("terminal")
	})

	it("the durable sidecar records every continuation charge", async () => {
		await attach(SESSION_A)
		await ordinaryTurns(SESSION_A, 1, 1 + 3 * (8 + GRACE_TURNS))
		const durable = new SidecarTWLSnapshotStore(sessionsDir).read(SESSION_A)
		const chargedRounds = durable?.items.flatMap((item) => item.chargedRoundIds) ?? []
		expect(chargedRounds.length).toBeGreaterThanOrEqual(2)
	})
})

describe("W2 — machine-verification conservation", () => {
	/** An absolute artifact path containing a space, exactly as a real workspace produces. */
	function spacedArtifact(): string {
		const dir = join(workspace, "docs and notes")
		mkdirSync(dir, { recursive: true })
		const file = join(dir, "audit report.md")
		writeFileSync(file, "# Audit\n\nMARKER-PRESENT\n", "utf8")
		return file
	}

	it("an existing absolute path containing spaces still verifies", () => {
		const file = spacedArtifact()
		const deps = defaultVerificationDeps([workspace])
		const contract = contractForItem({ itemId: "root", verificationCondition: `exists:${file}` })
		expect(contract.kind).toBe("artifact_exists")
		expect(verifyItemContract("root", contract, deps).verdict).toBe("verified")
	})

	it("structure markers are still read from an existing path containing spaces", () => {
		const file = spacedArtifact()
		const deps = defaultVerificationDeps([workspace])
		const contract = contractForItem({
			itemId: "root",
			verificationCondition: `structure:${file}:MARKER-PRESENT`,
		})
		expect(contract.kind).toBe("artifact_structure")
		expect(verifyItemContract("root", contract, deps).verdict).toBe("verified")
	})

	it("a workspace-relative machine condition resolves to the single authorized artifact", () => {
		mkdirSync(join(workspace, "src"), { recursive: true })
		writeFileSync(join(workspace, "src", "app.ts"), "export const audited = true\n", "utf8")
		const deps = defaultVerificationDeps([workspace])
		const contract = contractForItem({ itemId: "root", verificationCondition: "structure:src/app.ts:audited" })
		expect(verifyItemContract("root", contract, deps).verdict).toBe("verified")
	})

	it("an ambiguous relative path across authorized roots is refused, not guessed", () => {
		mkdirSync(join(workspace, "src"), { recursive: true })
		mkdirSync(join(otherRoot, "src"), { recursive: true })
		writeFileSync(join(workspace, "src", "app.ts"), "workspace copy\n", "utf8")
		writeFileSync(join(otherRoot, "src", "app.ts"), "other copy\n", "utf8")
		const deps = defaultVerificationDeps([workspace, otherRoot])
		// Two distinct artifacts answer the same relative reference: neither may be
		// silently chosen, because that would attach a verdict to an artifact the
		// model did not name.
		expect(resolveEvidencePath("src/app.ts", [workspace, otherRoot])).toBeNull()
		expect(deps.resolveEvidenceRef("src/app.ts")).toBe(false)
	})

	it("a directory does not satisfy a structure condition", () => {
		mkdirSync(join(workspace, "bundle"), { recursive: true })
		const deps = defaultVerificationDeps([workspace])
		const contract = contractForItem({
			itemId: "root",
			verificationCondition: `structure:${join(workspace, "bundle")}:MARKER`,
		})
		expect(verifyItemContract("root", contract, deps).verdict).toBe("unverified")
	})

	it("traversal outside an authorized root and symlink escape stay inadmissible", () => {
		const secret = join(root, "outside-secret.txt")
		writeFileSync(secret, "not admissible\n", "utf8")
		try {
			symlinkSync(secret, join(workspace, "escape.txt"))
		} catch {
			// A platform without symlink permission still keeps the lexical cases.
		}
		const deps = defaultVerificationDeps([workspace])
		expect(deps.exists("../outside-secret.txt")).toBe(false)
		expect(deps.exists(secret)).toBe(false)
		expect(deps.resolveEvidenceRef("../outside-secret.txt")).toBe(false)
		expect(deps.resolveEvidenceRef(secret)).toBe(false)
		// The symlink exists lexically inside the root; resolution still refuses it.
		expect(deps.exists("escape.txt")).toBe(false)
	})

	it("a missing artifact is unverified, never silently satisfied", () => {
		const deps = defaultVerificationDeps([workspace])
		const contract = contractForItem({ itemId: "root", verificationCondition: "exists:missing/artifact.md" })
		const verdict = verifyItemContract("root", contract, deps)
		expect(verdict.verdict).toBe("unverified")
		expect(verdict.cause).toContain("artifact missing")
	})

	it("a line anchor is structurally validated and never claims an observed range", () => {
		mkdirSync(join(workspace, "src"), { recursive: true })
		writeFileSync(join(workspace, "src", "app.ts"), "line1\nline2\n", "utf8")
		const deps = defaultVerificationDeps([workspace])
		// A well-formed anchor is a CITATION of where the model looked; it resolves
		// the artifact and says nothing about the truth of the cited range.
		expect(deps.resolveEvidenceRef("src/app.ts#L1-L2")).toBe(true)
		// A structurally impossible anchor is not a citation of anything.
		expect(deps.resolveEvidenceRef("src/app.ts#L20-L12")).toBe(false)
		expect(deps.resolveEvidenceRef("src/app.ts#L0")).toBe(false)
	})

	it("prose is still not host-verified evidence", () => {
		const deps = defaultVerificationDeps([workspace])
		expect(deps.resolveEvidenceRef("git rev-parse HEAD = 42de65; git status empty")).toBe(false)
		expect(deps.resolveEvidenceRef("the parser looks correct")).toBe(false)
	})

	it("filesystem presence is documented as presence, not observation by a tool", () => {
		// The accepted machine-verification contract for `exists:` is filesystem
		// presence. This witness pins that limitation so it cannot drift into an
		// unstated claim that some engineering tool observed the artifact.
		const unobserved = join(workspace, "never-read-by-any-tool.txt")
		writeFileSync(unobserved, "written by a test fixture only\n", "utf8")
		const deps = defaultVerificationDeps([workspace])
		const contract = contractForItem({ itemId: "root", verificationCondition: `exists:${unobserved}` })
		expect(verifyItemContract("root", contract, deps).verdict).toBe("verified")
	})
})

describe("W3 — one bounded protocol correction", () => {
	it("a stale proposal instructs inspection and reconsideration, not blind resubmission", async () => {
		const { call } = await attach(SESSION_A)
		const stale = await call({
			operation: "select",
			itemId: "root",
			expectedRevision: 999,
		})
		expect(stale.disposition).toBe("stale_proposal")
		const nextStep = String(stale.nextStep)
		expect(nextStep).toMatch(/inspect/i)
		expect(nextStep).toMatch(/reconsider|re-evaluate|reassess/i)
		// Blind resubmission of the same proposal must not be instructed.
		expect(nextStep).not.toMatch(/re-issue the same proposal/i)
	})

	it("the nested projection does not expose a competing revision identity", async () => {
		const { call } = await attach(SESSION_A)
		const inspected = await call({ operation: "inspect" })
		const projection = inspected.projection as Record<string, unknown>
		// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W1): `revision` is the
		// ONE mutation token and NO durable revision identity is exposed anywhere
		// on the model-facing surface — not at the top level and not nested.
		expect(typeof inspected.revision).toBe("number")
		expect(projection.revision).toBeUndefined()
		expect(projection.ledgerRevision).toBeUndefined()
		expect(inspected.ledgerRevision).toBeUndefined()
	})

	it("the provider-visible schema does not contradict its own required-argument rule", async () => {
		const { binding } = await attach(SESSION_A)
		const tool = createTaskWorkLedgerTool(binding) as unknown as {
			description?: string
			inputSchema?: unknown
		}
		const description = String(tool.description ?? "")
		const schema = JSON.stringify(tool.inputSchema ?? {})
		if (/never defaulted/i.test(description)) {
			// If the tool still claims nothing is defaulted, no argument may
			// advertise a default.
			expect(schema).not.toMatch(/defaults to/i)
		}
	})
})

describe("W4 — objective and obligation conservation", () => {
	const longObjective = `${OBJECTIVE}\n${"Bounded context that must remain recoverable after compaction. ".repeat(80).trimEnd()}`

	it("routine results stay bounded while the durable objective stays complete", async () => {
		const { binding, call } = await attach(SESSION_A, longObjective)
		const inspected = await call({ operation: "inspect" })
		const projection = inspected.projection as Record<string, unknown>
		const excerpt = String(projection.activeObjective)
		expect(excerpt.length).toBeLessThanOrEqual(320)
		expect(projection.activeObjectiveTruncated).toBe(true)
		expect(binding.coordinator.model().parent?.objective).toBe(longObjective)
	})

	it("the complete objective is recoverable on an explicit request", async () => {
		const { call } = await attach(SESSION_A, longObjective)
		const complete = await call({ operation: "inspect", complete: true })
		const projection = complete.projection as Record<string, unknown>
		expect(projection.activeObjective).toBe(longObjective)
	})

	it("obligations and completion conditions beyond character 320 stay recoverable", async () => {
		const longTitle = `Investigate the reported parser divergence in the read-only audit path and record precisely what was established ${"with detail ".repeat(20).trimEnd()}`
		const condition = `exists:${join(workspace, "artifact.md")}`
		const { call } = await attach(SESSION_A, longObjective)
		const breakdown = await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			items: [{ itemId: "child-a", title: longTitle, parentItemId: "root", verificationCondition: condition }],
			expectedRevision: token(await call({ operation: "inspect" })),
		})
		expect(breakdown.disposition).toBe("committed")
		const complete = await call({ operation: "inspect", itemId: "child-a", complete: true })
		const items = complete.items as Array<Record<string, unknown>>
		const child = items.find((item) => item.itemId === "child-a")
		expect(child?.title).toBe(longTitle)
		expect(child?.verificationCondition).toBe(condition)
		expect(longTitle.length).toBeGreaterThan(320)
	})
})

describe("W5 — connected witness across two scheduling boundaries", () => {
	it("ordinary engineering turns keep being charged across two boundaries", async () => {
		const { binding, call } = await attach(SESSION_A)
		// Establish the owner through the real model surface once, then behave as
		// an ordinary engineering session: no further scheduling calls at all.
		const before = await call({ operation: "inspect" })
		const selected = await call({ operation: "select", itemId: "root", expectedRevision: token(before) })
		expect(selected.disposition).toBe("committed")

		const dispositions = await ordinaryTurns(SESSION_A, 1, 1 + 2 * (8 + GRACE_TURNS) + 2)
		expect(dispositions.filter((disposition) => disposition?.charged === true).length).toBeGreaterThanOrEqual(2)
		expect(longestUnchargedRun(dispositions)).toBeLessThanOrEqual(GRACE_TURNS)

		// Actual runtime completion agreement: the ledger has NOT authorised
		// completion of an unverified obligation.
		const gate = await binding.coordinator.evaluateCompletion()
		expect(gate.kind === "committed" ? gate.effect.kind : gate.kind).not.toBe("authorize_parent_completion")
		// No silent loss: the root obligation is still recorded.
		expect(binding.coordinator.model().items.map((item) => item.itemId)).toContain("root")
	})
})
