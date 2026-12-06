/**
 * ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W2) — THE BLOCKER
 * WITNESSES.
 *
 * THE QUESTION
 * ------------
 * A blocked obligation can never be answered by an attestation. The W1
 * termination depends on that: the run is terminated precisely because NO
 * admissible action remains. This file qualifies that premise executably.
 *
 * WHAT IT PROVES
 * --------------
 *   W2.1 — an attestation on a BLOCKED obligation is refused SPECIFICALLY
 *          because the obligation is blocked — not because of a stale
 *          revision and not because the item does not exist. The refusal names
 *          the blocked item and its blockers.
 *   W2.2 — TWO REAL BLOCKERS are established; one is resolved through the
 *          EXISTING HOST AUTHORITY (the coordinator's `unblock`), and the
 *          OTHER SURVIVES: the obligation remains blocked by the unresolved
 *          prerequisite.
 *   W2.3 — the model-callable tool surface exposes NO unrestricted `unblock`
 *          operation: an attempt to unblock through the tool is refused as an
 *          unsupported operation, so a blocked obligation can only be cleared
 *          by the host.
 *
 * The CURRENT ENGINEERING REVISION is used throughout: the witnesses read it
 * from the coordinator rather than hard-coding one, so a stale token can never
 * masquerade as a blocker refusal.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL_PRODUCTION_SEAM.
 */

import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const OBJECTIVE = "Blocker witnesses: is the attestation refusal specifically about the blocked state?"

const ITEM = "w2"
const FIRST_BLOCKER = "external-prerequisite-a"
const SECOND_BLOCKER = "external-prerequisite-b"

let root = ""
let sessionsDir = ""
let workspace = ""
const attached = new Set<string>()

const envSnapshot = {
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-blockers-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	// ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 (W2): the
	// SEMANTIC ATTESTATION policy is AUTHORIZED in this fixture. Without it
	// every attestation is refused as `attestation_not_authorized` — a
	// DIFFERENT cause — and the blocked state could never be shown to be the
	// distinguishing one. With the policy authorized, an attestation on a
	// blocked obligation is refused SPECIFICALLY because it is blocked.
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

async function openSession(sessionId: string) {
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
	return binding
}

/** The model's own view of the ledger, through the REAL model-callable tool. */
async function callTool(
	binding: Awaited<ReturnType<typeof openSession>>,
	operation: string,
	payload: Record<string, unknown>,
): Promise<{ ok: boolean; reason?: string; disposition?: string }> {
	const tool = createTaskWorkLedgerTool(binding)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const output = await (tool as any).execute({ operation, ...payload })
	const first = (Array.isArray(output) ? output[0] : output) as Record<string, unknown>
	return first as { ok: boolean; reason?: string; disposition?: string }
}

describe("ACT-CLINEMM-TWL-COMPLETION-CONTROL-LOOP-01-CORRECTION-01 / W2 — blocker witnesses", () => {
	it("W2.1 — the attestation refusal is SPECIFICALLY about the blocked state", async () => {
		const sessionId = "SESSION-W2-REFUSAL"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		expect(
			(
				await coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the blocked obligation", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await coordinator.selectItem(ITEM)).kind).toBe("committed")
		expect((await coordinator.block(ITEM, [FIRST_BLOCKER])).kind).toBe("committed")

		// The CURRENT engineering revision — never a hard-coded one, so a stale
		// token can never masquerade as a blocker refusal.
		const revision = coordinator.engineeringRevisionValue()
		expect(Number.isInteger(revision)).toBe(true)
		expect(revision).toBeGreaterThan(0)

		const refused = await callTool(binding, "attest_completion", {
			itemId: ITEM,
			account: "a bounded completion account for the blocked obligation",
			evidenceRefs: ["reports/w2.txt"],
			expectedRevision: revision,
		})

		// The refusal is REAL: the attestation was not applied.
		expect(refused.ok).toBe(false)
		expect(refused.disposition).toBe("refused")

		// And it is refused BECAUSE THE OBLIGATION IS BLOCKED. The committed
		// state proves the item exists and is blocked — so neither a stale
		// revision nor a nonexistent item can explain the refusal.
		const committed = coordinator.model()
		const item = committed.items.find((entry) => entry.itemId === ITEM)
		expect(item).toBeDefined()
		expect(item?.state).toBe("blocked")
		expect(item?.blockers).toContain(FIRST_BLOCKER)

		// The refusal NAMES the blocked item and its blocker.
		const serialized = JSON.stringify(refused)
		expect(serialized).toContain(ITEM)
		expect(serialized).toContain(FIRST_BLOCKER)

		// CONSERVATION: nothing was attested and the obligation is unchanged.
		const after = coordinator.model()
		expect(after.items.find((entry) => entry.itemId === ITEM)?.state).toBe("blocked")
		expect(after.items.find((entry) => entry.itemId === ITEM)?.attestations ?? []).toHaveLength(0)
	})

	it("W2.2 — two real blockers: one resolved through the host authority, the other SURVIVES", async () => {
		const sessionId = "SESSION-W2-TWO-BLOCKERS"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		expect(
			(
				await coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the twice-blocked obligation", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await coordinator.selectItem(ITEM)).kind).toBe("committed")
		// TWO REAL BLOCKERS are established on the SAME obligation.
		expect((await coordinator.block(ITEM, [FIRST_BLOCKER, SECOND_BLOCKER])).kind).toBe("committed")

		const blocked = coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(blocked?.state).toBe("blocked")
		expect(blocked?.blockers).toContain(FIRST_BLOCKER)
		expect(blocked?.blockers).toContain(SECOND_BLOCKER)

		// The EXISTING HOST AUTHORITY resolves exactly ONE of them. `unblock` is
		// coordinator-side (host-side) — the model's tool surface has no such
		// operation (asserted in W2.3).
		const unblocked = await coordinator.unblock(ITEM, [FIRST_BLOCKER])
		expect(unblocked.kind).toBe("committed")

		const after = coordinator.model().items.find((entry) => entry.itemId === ITEM)
		// THE OTHER SURVIVES: the obligation is STILL blocked, because one
		// prerequisite remains unresolved.
		expect(after?.state).toBe("blocked")
		expect(after?.blockers).not.toContain(FIRST_BLOCKER)
		expect(after?.blockers).toContain(SECOND_BLOCKER)

		// And the attestation is STILL refused — the surviving blocker is
		// sufficient on its own.
		const refused = await callTool(binding, "attest_completion", {
			itemId: ITEM,
			account: "a bounded completion account after one blocker resolved",
			evidenceRefs: ["reports/w2.txt"],
			expectedRevision: coordinator.engineeringRevisionValue(),
		})
		expect(refused.ok).toBe(false)
		expect(JSON.stringify(refused)).toContain(SECOND_BLOCKER)
	})

	it("W2.3 — the model-callable surface exposes NO unrestricted unblock operation", async () => {
		const sessionId = "SESSION-W2-NO-TOOL-UNBLOCK"
		const binding = await openSession(sessionId)
		const coordinator = binding.coordinator

		expect(
			(
				await coordinator.proposeBreakdown("root", [
					{ itemId: ITEM, title: "the blocked obligation", verificationCondition: null },
				])
			).kind,
		).toBe("committed")
		expect((await coordinator.selectItem(ITEM)).kind).toBe("committed")
		expect((await coordinator.block(ITEM, [FIRST_BLOCKER])).kind).toBe("committed")

		// The model cannot unblock through its tool surface.
		const attempted = await callTool(binding, "unblock", {
			itemId: ITEM,
			resolved: [FIRST_BLOCKER],
			expectedRevision: coordinator.engineeringRevisionValue(),
		})
		expect(attempted.ok).toBe(false)
		expect(String(attempted.reason ?? "")).toContain("unsupported operation")

		// CONSERVATION: the obligation is STILL blocked and the blocker STILL
		// stands — the model could not clear it.
		const after = coordinator.model().items.find((entry) => entry.itemId === ITEM)
		expect(after?.state).toBe("blocked")
		expect(after?.blockers).toContain(FIRST_BLOCKER)
	})
})
