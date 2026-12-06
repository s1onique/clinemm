/**
 * ACT-CLINEMM-TWL-BLOCKER-RECOVERY-01 (W1/W2) — THE BLOCKER-RECOVERY
 * TRANSITION, QUALIFIED THROUGH THE REAL MODEL-CALLABLE TOOL.
 *
 * THE INCIDENT
 * ------------
 *   A resolved prerequisite must not permanently prevent completion of an
 *   otherwise satisfied engineering obligation. At source delivery `0f3b4880e`
 *   a stale blocker state caused repeated verification, denied commands,
 *   artificial decomposition and continued inference after successful
 *   delivery: the model had NO operation through which it could clear a
 *   prerequisite that had in fact resolved, so the obligation stayed blocked
 *   forever.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
 *     -> SidecarTWLSnapshotStore              <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- real commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   createTaskWorkLedgerTool()                <-- the real model-callable tool
 *
 * The `resolve_blocker` operation under test routes to the EXISTING
 * coordinator/kernel transition (`unblock_item`,
 * `apps/vscode/elm/task-work-ledger/src/Transition.elm:1263`). No second
 * blocker registry, proof framework or lifecycle owner is introduced.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const OBJECTIVE =
	"Blocker recovery: a resolved prerequisite must not permanently prevent completion of an otherwise satisfied obligation."

const CHILD = "child-obligation"
const ROOT_CHILD = "root-child"
const STALE_BLOCKER = "external-prerequisite-that-has-since-resolved"
const OTHER_BLOCKER = "external-prerequisite-still-unresolved"
const FOREIGN_BLOCKER = "a-prerequisite-this-ledger-never-recorded"

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-blocker-recovery01-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// The SEMANTIC ATTESTATION policy is AUTHORIZED so the completion arm can
	// reach a REAL runtime completion; without it every attestation is refused
	// as `attestation_not_authorized` — a DIFFERENT cause.
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const sessionId of attached) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attached.clear()
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	if (envSnapshot.CLINE_DIR === undefined) delete process.env.CLINE_DIR
	else process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	if (envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION === undefined) {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
	} else {
		process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = envSnapshot.CLINEMM_TWL_SEMANTIC_ATTESTATION
	}
})

interface ToolResult {
	ok: boolean
	operation?: string
	disposition?: string
	reason?: string
	nextStep?: string
	verification?: Record<string, unknown>
	[key: string]: unknown
}

/**
 * Open the ledger and return the REAL model-callable tool plus a `call`
 * helper. Every mutation sends the CURRENT engineering revision, read from
 * the coordinator, so a stale token can never masquerade as a different
 * refusal cause.
 */
async function openLedger(sessionId: string) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: OBJECTIVE,
		mode: "act",
		completionCondition: null,
		sessionsDir,
		workspaceRoots: [workspace],
	})
	if (!binding) throw new Error("the fixture requires an attached TWL binding")
	attached.add(sessionId)

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const execute = (ledgerTool as any).execute.bind(ledgerTool)
	const call = async (input: Record<string, unknown>): Promise<ToolResult> => {
		const raw = await execute(input)
		return (Array.isArray(raw) ? raw[0] : raw) as ToolResult
	}
	const revision = async (): Promise<number> => {
		const state = await call({ operation: "inspect" })
		return Number(state.engineeringRevision ?? 1)
	}
	return { binding, ledgerTool, call, revision }
}

describe("ACT-CLINEMM-TWL-BLOCKER-RECOVERY-01 / W1-W2 — the blocker-recovery transition", () => {
	it("W2.1 — the model-callable tool EXPOSES the blocker-resolution operation", async () => {
		const { ledgerTool } = await openLedger("SESSION-RECOVERY-SURFACE")

		// The operation is ADVERTISED on the schema enum — the model can
		// discover it without being told.
		const schema = ledgerTool.inputSchema as { properties?: { operation?: { enum?: string[] } } }
		expect(schema.properties?.operation?.enum).toContain("resolve_blocker")
	})

	it("W2.2 — the incident journey: report blocker -> resolved -> resolve -> settle child -> settle root", async () => {
		const { binding, call, revision } = await openLedger("SESSION-RECOVERY-JOURNEY")
		const coordinator = binding.coordinator

		// A SEMANTIC obligation (so completion is an attestation, not a host
		// verification) with a CHILD under it — the shape the incident showed.
		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [
				{ itemId: CHILD, title: "the blocked child obligation", verificationCondition: null },
				{ itemId: ROOT_CHILD, title: "the root obligation", verificationCondition: null },
			],
		})
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })

		// 1. REPORT A BLOCKER representing an unavailable prerequisite.
		const reported = await call({
			operation: "report_blocker",
			itemId: CHILD,
			blockers: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})
		expect(reported.ok).toBe(true)
		const blockedItem = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		expect(blockedItem?.state).toBe("blocked")
		expect(blockedItem?.blockers).toContain(STALE_BLOCKER)

		// 2. THE PREREQUISITE IS SUBSEQUENTLY RESOLVED. The world changes;
		//    the ledger does not know yet.
		const evidence = join(workspace, "prerequisite-artifact.txt")
		writeFileSync(evidence, "resolved\n")

		// 3. RECOVER THROUGH THE ACTUAL MODEL-CALLABLE TOOL.
		const resolved = await call({
			operation: "resolve_blocker",
			itemId: CHILD,
			resolved: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})
		expect(resolved.ok).toBe(true)
		expect(resolved.disposition).toBe("committed")

		// 4. NORMAL ELIGIBILITY IS RESTORED. The obligation is unblocked, NOT
		//    completed, verified, attested or withdrawn.
		const recovered = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		expect(recovered?.state).not.toBe("blocked")
		expect(recovered?.blockers ?? []).not.toContain(STALE_BLOCKER)
		expect(["pending", "in_progress"]).toContain(recovered?.state)
		expect(coordinator.model().terminalReason).toBeNull()

		// 5. SETTLE THE ORIGINAL CHILD — through the EXISTING authority.
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })
		const settledChild = await call({
			operation: "attest_completion",
			itemId: CHILD,
			account: "the prerequisite resolved and the blocked obligation was completed in full",
			evidenceRefs: [evidence],
			expectedRevision: await revision(),
		})
		expect(settledChild.ok).toBe(true)

		// 6. SETTLE THE ROOT.
		await call({ operation: "select", itemId: ROOT_CHILD, expectedRevision: await revision() })
		const settledRoot = await call({
			operation: "attest_completion",
			itemId: ROOT_CHILD,
			account: "the root obligation is complete once the child is settled",
			evidenceRefs: [evidence],
			expectedRevision: await revision(),
		})
		expect(settledRoot.ok).toBe(true)

		// 6b. SETTLE THE ROOT OBLIGATION ITSELF — the ledger's own root item
		//     is settled through the SAME attestation authority, which is what
		//     drives the runtime to completion.
		const settledLedgerRoot = await call({
			operation: "attest_completion",
			itemId: "root",
			account: "the root obligation is complete: the blocker was resolved and every child settled",
			evidenceRefs: [evidence],
			expectedRevision: await revision(),
		})
		expect(settledLedgerRoot.ok).toBe(true)

		// 7. NO OUTSTANDING OBLIGATIONS, NO REMAINING ACTIVE BLOCKERS, NO
		//    ARTIFICIAL PROOF CHILDREN, AND ACTUAL RUNTIME COMPLETION.
		const final = coordinator.model()
		expect(final.items.filter((entry) => entry.state === "blocked")).toHaveLength(0)
		const outstanding = final.items.filter((entry) => ["pending", "in_progress", "blocked"].includes(entry.state))
		expect(outstanding.map((entry) => entry.itemId)).toEqual([])
		// No artificial proof children were added by the recovery: the item
		// set is exactly the root plus the two declared children.
		expect(final.items.map((entry) => entry.itemId).sort()).toEqual(["root", CHILD, ROOT_CHILD].sort())

		// ACTUAL RUNTIME COMPLETION: the EXISTING completion authority
		// evaluates the ledger and authorizes the parent completion. Before
		// the recovery this was unreachable — the stale blocker held the
		// ledger in a blocked, non-completable state.
		const evaluation = await coordinator.evaluateCompletion()
		expect(evaluation.kind).toBe("committed")
		if (evaluation.kind === "committed") {
			expect(evaluation.effect.kind).toBe("authorize_parent_completion")
		}
		const terminal = coordinator.model().status
		expect(terminal.kind).toBe("terminal")
		if (terminal.kind === "terminal") {
			expect(terminal.disposition).toBe("completed")
		}
	})

	it("W2.3 — NEGATIVE CONTROL: a FOREIGN blocker identity is refused and the recorded one survives", async () => {
		const { binding, call, revision } = await openLedger("SESSION-RECOVERY-UNRESOLVED")
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: CHILD, title: "the blocked obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: CHILD,
			blockers: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})

		// A FOREIGN prerequisite identity — one this ledger NEVER recorded —
		// clears nothing. The recorded prerequisite SURVIVES, so the
		// obligation stays blocked and the unresolved prerequisite remains
		// effective.
		const foreign = await call({
			operation: "resolve_blocker",
			itemId: CHILD,
			resolved: [FOREIGN_BLOCKER],
			expectedRevision: await revision(),
		})
		expect(foreign.ok).toBe(true)
		const after = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		expect(after?.state).toBe("blocked")
		expect(after?.blockers ?? []).toContain(STALE_BLOCKER)
		expect(after?.blockers ?? []).not.toContain(FOREIGN_BLOCKER)
	})

	it("W2.4 — NEGATIVE CONTROL: resolving ONE of TWO blockers preserves the other", async () => {
		const { binding, call, revision } = await openLedger("SESSION-RECOVERY-TWO-BLOCKERS")
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: CHILD, title: "the twice-blocked obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: CHILD,
			blockers: [STALE_BLOCKER, OTHER_BLOCKER],
			expectedRevision: await revision(),
		})

		const partial = await call({
			operation: "resolve_blocker",
			itemId: CHILD,
			resolved: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})
		expect(partial.ok).toBe(true)

		const after = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		// THE OTHER SURVIVES: the obligation is STILL blocked.
		expect(after?.state).toBe("blocked")
		expect(after?.blockers ?? []).not.toContain(STALE_BLOCKER)
		expect(after?.blockers ?? []).toContain(OTHER_BLOCKER)
	})

	it("W2.5 — NEGATIVE CONTROL: a STALE revision is refused and changes nothing", async () => {
		const { binding, call, revision } = await openLedger("SESSION-RECOVERY-STALE")
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: CHILD, title: "the blocked obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: CHILD,
			blockers: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})

		const stale = await call({
			operation: "resolve_blocker",
			itemId: CHILD,
			resolved: [STALE_BLOCKER],
			expectedRevision: 1,
		})
		expect(stale.ok).toBe(false)
		// The EXISTING revision-token discipline names the stale proposal
		// specifically — the token is refused, never silently rebased.
		expect(stale.disposition).toBe("stale_proposal")

		// CONSERVATION: the refused call changed nothing.
		const after = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		expect(after?.state).toBe("blocked")
		expect(after?.blockers ?? []).toContain(STALE_BLOCKER)
	})

	it("W2.6 — the resolution is IDEMPOTENT and does not resurrect the blocker", async () => {
		const { binding, call, revision } = await openLedger("SESSION-RECOVERY-IDEMPOTENT")
		const coordinator = binding.coordinator

		await call({
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: await revision(),
			items: [{ itemId: CHILD, title: "the blocked obligation", verificationCondition: null }],
		})
		await call({ operation: "select", itemId: CHILD, expectedRevision: await revision() })
		await call({
			operation: "report_blocker",
			itemId: CHILD,
			blockers: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})

		const first = await call({
			operation: "resolve_blocker",
			itemId: CHILD,
			resolved: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})
		expect(first.ok).toBe(true)

		// A DUPLICATE resolution is idempotent in EFFECT: the item is no
		// longer blocked, so the kernel refuses it as not-eligible — and
		// CRUCIALLY the recorded blocker is not re-added and the state is
		// unchanged.
		const beforeDuplicate = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		const duplicate = await call({
			operation: "resolve_blocker",
			itemId: CHILD,
			resolved: [STALE_BLOCKER],
			expectedRevision: await revision(),
		})
		const afterDuplicate = coordinator.model().items.find((entry) => entry.itemId === CHILD)
		expect(afterDuplicate?.state).toBe(beforeDuplicate?.state)
		expect(afterDuplicate?.blockers ?? []).toEqual([])
		expect(duplicate.ok).toBe(false)
	})
})
