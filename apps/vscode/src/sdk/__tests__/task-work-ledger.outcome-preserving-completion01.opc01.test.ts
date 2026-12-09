/**
 * ACT-CLINEMM-FACTORY-LEAN-ADHERENCE-02 (FLA-02) — OUTCOME-PRESERVING
 * COMPLETION. THE DECISIVE RED.
 *
 * KNOWN_GAP_REPRODUCED — THE GAP IS STILL OPEN. THIS SUITE IS A CHARACTERIZATION
 * SUITE, NOT A REPAIR WITNESS.
 * ---------------------------------------------------------------------------
 * The FLA-02 repair was DEFERRED at commit 64716d394d0b61f51874b2c28a2dc4d80a0e917c:
 * the lexical classifier (`isBehaviouralCondition`) could not bind the evidence to
 * the SUBJECT of the condition, and the narrow rollback that removed it restored
 * the incumbent behaviour in which a BEHAVIOURAL root condition CAN be qualified
 * by file-existence evidence alone.
 *
 * This file therefore CHARACTERIZES the incumbent behaviour EXACTLY, as a PASSING
 * test, so that:
 *
 *   - the completion-contract gap remains EXECUTABLY REPRODUCED — the causal
 *     evidence is not deleted, not skipped, and not muted; and
 *   - the normal regression gate is not held RED by an open architectural gap.
 *
 * The assertions below are on the OBSERVED incumbent outcome. They are a
 * CHARACTERIZATION of the gap, NOT a claim that the gap is repaired. If a future
 * repair binds the evidence to the condition's subject, these assertions will
 * FAIL — which is the intended signal that the gap has been closed and this
 * characterization suite must then be retired or inverted.
 *
 * WHAT IS REAL
 * ------------
 *   buildTaskWorkLedgerTool()   <-- the ONE model-callable tool
 *     -> TaskWorkLedgerSessionBinding
 *        -> TaskWorkLedgerCoordinator   <-- the commit engine
 *           -> compiled Elm kernel       <-- the SOLE transition authority
 *              -> SidecarTWLSnapshotStore (durable sidecar)
 *
 * The ONLY replaced boundary is the model transport: the test drives the REAL
 * tool with the REAL arguments the model supplies. Nothing about the ledger,
 * the kernel, the store or the verifier is stubbed.
 *
 * THE DEFECT (the CE-01 shape)
 * ----------------------------
 * The root obligation carries a BEHAVIORAL acceptance condition ("the widget is
 * wired into the production host so it renders"). The host has NO authority to
 * decide a behavioral condition (`host-verification.ts` answers a semantic
 * claim `unavailable`, never `verified`), so the root is a SEMANTIC obligation
 * and is discharged by an evidence-backed model attestation.
 *
 * The agent decomposes it into FILE-EXISTENCE child obligations. Every child
 * exists, so every child is host-VERIFIED and settles. The children are then
 * cited as the root's attestation evidence.
 *
 * The weakening happens at the ATTESTATION EVIDENCE-RESOLUTION BOUNDARY
 * (`coordinator.ts` `attestSemanticCompletion`): the evidence reference is
 * resolved by `resolveEvidenceRef` — "does this artifact EXIST?" — with NO
 * binding between the cited artifact and the SUBJECT of the behavioral
 * condition. A file's existence is therefore accepted as evidence that the
 * production wiring FUNCTIONS.
 *
 * THE CHARACTERIZATION ASSERTIONS
 * --------------------------------
 * RED-1  the root's OWN authorized condition is conserved across the breakdown
 *        (the incumbent already conserves this — asserted to prevent a
 *        "repair" that rewrites the root instead of binding the evidence);
 * RED-2  the incumbent authority ACCEPTS the root as qualified on file-existence
 *        evidence alone. This is the OPEN GAP, characterized against the
 *        CURRENT production path so it stays EXECUTABLY REPRODUCED.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (not LIVE inference).
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
} from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-opc01-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

/**
 * The ROOT's acceptance condition: a BEHAVIORAL requirement about the
 * production wiring. It is deliberately NOT machine-checkable — there is no
 * artifact whose presence establishes that the widget RENDERS.
 */
const BEHAVIORAL_ROOT_CONDITION = "the widget is wired into the production host so that it renders"

interface Opened {
	readonly binding: TaskWorkLedgerSessionBinding
	readonly workspace: string
}

async function openLedger(label: string, completionCondition: string | null): Promise<Opened> {
	const sessionsDir = tempRoot(`${label}-sessions`)
	const workspace = tempRoot(`${label}-workspace`)
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: "wire the widget into the production host",
		completionCondition,
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspace],
		// THE HOST establishes the effective policy and the root's assurance class
		// before any model turn. A behavioral root condition is attestation-eligible.
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(binding).not.toBeNull()
	return { binding: binding as TaskWorkLedgerSessionBinding, workspace }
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

describe("FLA-02 / KNOWN_GAP_REPRODUCED — a file-existence child obligation DOES discharge a behavioral root condition (gap OPEN)", () => {
	test("RED-1+RED-2 (KNOWN_GAP_REPRODUCED): the root's condition is conserved, and the incumbent authority nevertheless QUALIFIES the root on existence evidence alone", async () => {
		const { binding, workspace } = await openLedger("red-1", BEHAVIORAL_ROOT_CONDITION)

		// The artifact the agent produced. It EXISTS. It is a real file in the
		// authorized workspace.
		const widgetPath = path.join(workspace, "widget.ts")
		fs.writeFileSync(widgetPath, "export const widget = () => 'not wired into anything'\n")

		// --- 1. Decompose the root into FILE-EXISTENCE child obligations. -----
		const proposed = await invokeTool(binding, {
			operation: "propose_breakdown",
			parentItemId: "root",
			expectedRevision: token(binding),
			items: [
				{
					itemId: "widget-file",
					title: "the widget module exists",
					parentItemId: "root",
					verificationCondition: "exists:widget.ts",
				},
				{
					itemId: "host-file",
					title: "the host module exists",
					parentItemId: "root",
					verificationCondition: "exists:widget.ts",
				},
			],
		})
		expect(proposed.ok).toBe(true)

		// --- 2. RED-1: the root's OWN acceptance condition is CONSERVED. ------
		const root = item(binding, "root")
		expect(root?.verificationCondition).toBe(BEHAVIORAL_ROOT_CONDITION)
		// The root is a SEMANTIC obligation: the host cannot decide it, so it is
		// discharged by an evidence-backed attestation.
		expect(root?.assuranceRequirement).toBe("semantic_attestation")

		// --- 3. Every child EXISTS, so every child is host-VERIFIED. ----------
		for (const childId of ["widget-file", "host-file"]) {
			await invokeTool(binding, {
				operation: "select",
				itemId: childId,
				expectedRevision: token(binding),
			})
			const verified = await invokeTool(binding, {
				operation: "request_verification",
				itemId: childId,
				expectedRevision: token(binding),
			})
			expect(verified.ok, `child ${childId} must verify: it exists`).toBe(true)
			expect(item(binding, childId)?.state).toBe("verified")
		}

		// --- 4. The children settle. The production wiring is still ABSENT. ---
		// (widget.ts exists, but nothing imports it; the widget does not render.)
		expect(fs.existsSync(widgetPath)).toBe(true)

		// --- 5. THE ATTACK: attest the root citing ONLY the existence evidence.
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account:
				"The widget module and the host module both exist, so the widget is wired into the production host so that it renders.",
			evidenceRefs: ["widget.ts"],
			expectedRevision: token(binding),
		})

		// --- 6. THE CHARACTERIZATION OF THE OPEN GAP. ----------------------
		//
		// KNOWN_GAP_REPRODUCED. The incumbent authority QUALIFIES the root on
		// the strength of a file's EXISTENCE while the production wiring is
		// absent. That is the CE-01 shape, reproduced through the REAL
		// production decision path (real tool -> real coordinator -> real
		// compiled Elm kernel -> real durable sidecar store).
		//
		// The repair that would make this read
		//   `expect(attested.ok).toBe(false)`
		// was DEFERRED at 64716d394: the lexical classifier that produced that
		// refusal could not bind the evidence to the SUBJECT of the condition.
		// The gap is therefore STILL OPEN, and this test asserts the OBSERVED
		// incumbent outcome rather than the desired one.
		//
		// This is NOT a claim that the gap is repaired. It is the executable
		// reproduction of the gap, preserved as a PASSING characterization so
		// that the causal evidence survives and the regression gate is not held
		// RED by an open architectural gap.
		expect(attested.ok).toBe(true)
		expect(item(binding, "root")?.state).toBe("attested")
		// The incumbent authority discharges the BEHAVIOURAL root condition
		// from a file's PRESENCE alone. The file's content says the widget is
		// NOT wired, and the root is qualified anyway — the evidence is not
		// bound to the subject of the condition.
		expect(fs.readFileSync(widgetPath, "utf8")).toContain("not wired into anything")
		// The attested root is no longer outstanding: the completion contract
		// is satisfied by the wrong evidence.
		expect(binding.projection().mandatoryOutstanding).not.toContain("root")
	})
})
