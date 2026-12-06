/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 (W4) — BLOCKER RECOVERY
 * AVAILABILITY.
 *
 * THE QUESTION THIS FILE ANSWERS
 * ------------------------------
 *   A completion hold names ONE remedy: "Resolve the recorded blockers". This
 *   file establishes, at the REAL seam, whether the model can actually take
 *   that remedy — and whether a STALE prerequisite (one that has in fact
 *   resolved) can be authoritatively resolved through the existing tools.
 *
 * WHAT IS REAL
 * ------------
 *   attachTaskWorkLedgerForStartedSession()   <-- production identity boundary
 *     -> SidecarTWLSnapshotStore              <-- real durable sidecar
 *        -> TaskWorkLedgerCoordinator         <-- real commit engine
 *           -> compiled Elm kernel            <-- sole transition authority
 *   createTaskWorkLedgerTool()                <-- the real model-callable tool
 *
 * WHAT IS DELIBERATELY NOT DONE
 * -----------------------------
 *   - NO real unresolved prerequisite is withdrawn.
 *   - NO blocked obligation is attested to silence the completion hold.
 *   - The witness only OBSERVES which operations exist and which the model
 *     surface exposes.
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

const ITEM = "w1"
const BLOCKER = "external-prerequisite-not-yet-resolved"
const OBJECTIVE = "Blocker recovery: can the model resolve a recorded prerequisite?"
const ITEM_CONDITION = "exists:reports/w1.txt"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-blocker-recovery-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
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
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
})

/**
 * Bring the ledger to the blocked state through REAL kernel transitions:
 * decompose -> select -> report_blocker. Nothing is written as a snapshot.
 */
async function driveToBlocked(sessionId: string) {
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
	writeFileSync(join(workspace, "probe-target.txt"), "deterministic probe target\n")

	const ledgerTool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const execute = (ledgerTool as any).execute.bind(ledgerTool)
	const call = async (input: unknown): Promise<Record<string, unknown>> => {
		const raw = await execute(input)
		return (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown>
	}

	// The mutation token advances after EVERY committed mutation, so each
	// proposal reads the CURRENT revision rather than reusing a stale one.
	const currentRevision = async (): Promise<number> => {
		const state = await call({ operation: "inspect" })
		return Number(state.engineeringRevision ?? 1)
	}

	await call({
		operation: "propose_breakdown",
		parentItemId: "root",
		expectedRevision: await currentRevision(),
		items: [{ itemId: ITEM, title: "the obligation under test", verificationCondition: ITEM_CONDITION }],
	})
	await call({ operation: "select", itemId: ITEM, expectedRevision: await currentRevision() })
	const blocked = await call({
		operation: "report_blocker",
		itemId: ITEM,
		blockers: [BLOCKER],
		expectedRevision: await currentRevision(),
	})

	return { binding, ledgerTool, call, blocked }
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01 / W4 — blocker recovery availability", () => {
	it("W4.1 — the COORDINATOR has an unblock operation that the MODEL-CALLABLE TOOL does not expose", async () => {
		const { binding, call } = await driveToBlocked("SESSION-BLOCKER-RECOVERY-01")

		// The blocked state was really established through kernel transitions.
		const committed = binding.coordinator.model()
		const item = committed.items.find((entry) => entry.itemId === ITEM)
		expect(item?.state).toBe("blocked")
		expect(item?.blockers ?? []).toContain(BLOCKER)

		// The COORDINATOR — the host-side authority — HAS the unblock
		// operation, and it maps onto the REAL kernel transition
		// (`unblock_item`, elm/task-work-ledger/src/Transition.elm:1263).
		expect(typeof binding.coordinator.unblock).toBe("function")

		// The MODEL-CALLABLE TOOL does NOT expose it: `unblock` is absent
		// from the tool's operation table (`TWL_OPERATION_ARGUMENTS`,
		// ledger-tool.ts:152) and has no dispatch case.
		const attempt = await call({
			operation: "unblock",
			itemId: ITEM,
			resolved: [BLOCKER],
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		expect(attempt.ok).toBe(false)
		expect(attempt.disposition).toBe("refused")
		expect(String(attempt.reason)).toContain("unsupported operation: unblock")

		// The refusal names the operations the model DOES have, and `unblock`
		// is not among them.
		const supported = String(attempt.nextStep ?? "")
		expect(supported).toContain("Supported operations:")
		expect(supported).not.toContain("unblock")

		// The blocker is CONSERVED: the refused call changed nothing.
		const after = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(after?.state).toBe("blocked")
		expect(after?.blockers ?? []).toContain(BLOCKER)
	})

	it("W4.2 — a STALE prerequisite IS authoritatively resolvable through the coordinator, but ONLY host-side", async () => {
		const { binding } = await driveToBlocked("SESSION-BLOCKER-RECOVERY-02")

		// The coordinator's unblock resolves blockers BY IDENTITY. A partial
		// unblock leaves the item Blocked with the remaining prerequisites
		// explicit — it never silently drops one.
		const partial = await binding.coordinator.unblock(ITEM, ["a-prerequisite-that-did-not-resolve"])
		expect(partial.kind).toBe("committed")
		const stillBlocked = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(stillBlocked?.state).toBe("blocked")
		expect(stillBlocked?.blockers ?? []).toContain(BLOCKER)

		// The STALE prerequisite — the one that HAS resolved — is resolvable
		// through the existing coordinator operation.
		const full = await binding.coordinator.unblock(ITEM, [BLOCKER])
		expect(full.kind).toBe("committed")
		const recovered = binding.coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(recovered?.state).not.toBe("blocked")
		expect(recovered?.blockers ?? []).not.toContain(BLOCKER)

		// The recovered obligation is STILL OUTSTANDING — it was unblocked, NOT
		// completed, verified, attested or withdrawn.
		expect(["pending", "in_progress"]).toContain(recovered?.state)
		const committed = binding.coordinator.model()
		expect(committed.items.some((entry) => entry.itemId === ITEM && entry.state === "verified")).toBe(false)
		expect(committed.items.some((entry) => entry.itemId === ITEM && entry.state === "attested")).toBe(false)
		expect(committed.items.some((entry) => entry.itemId === ITEM && entry.state === "withdrawn")).toBe(false)
		expect(committed.terminalReason).toBeNull()
		expect(committed.suspended).toBe(false)
	})

	it("W4.3 — a blocked obligation CANNOT be attested to silence the completion hold", async () => {
		const { call } = await driveToBlocked("SESSION-BLOCKER-RECOVERY-03")

		// The model CAN try. The ledger REFUSES: an attestation can never
		// answer a blocked obligation.
		const attestation = await call({
			operation: "attest_completion",
			itemId: ITEM,
			account: "the work is done as far as it can be",
			evidenceRefs: ["apps/vscode/src/sdk/task-work-ledger/session-host.ts"],
			expectedRevision: 1,
		})
		expect(attestation.ok).toBe(false)
	})
})
