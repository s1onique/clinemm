/**
 * ACT-CLINEMM-FACTORY-LEAN-ADHERENCE-02 (FLA-02) — CORRECTION 01 (C1).
 * TERMINAL EVIDENCE-AUTHORITY: THE DECISIVE DISCRIMINATOR.
 *
 * WHAT THIS FILE ESTABLISHES
 * --------------------------
 * The FLA-02 repair (commit 70d8d4dd9) bound the completion contract to a
 * LEXICAL CLASSIFIER over the operator's prose condition
 * (`host-verification.ts`: `isBehaviouralCondition`). A condition whose text
 * happens to name a system-level act of the delivered work was then refused
 * unless the attestation cited an executable observation.
 *
 * The classifier is the WRONG MECHANISM, for a reason this file demonstrates
 * executably:
 *
 *   - the classifier decides the KIND OF REQUIREMENT by the SHAPE OF WORDS, so
 *     its verdict is a property of the PROSE, not of the evidence;
 *   - the EVIDENCE it accepts is accepted on the strength of its CARRIER
 *     (`command-job:<jobId>`), not of its SUBJECT. Any terminal observation
 *     that resolves — including one of a completely unrelated command —
 *     satisfies the classifier's "has executable evidence" test.
 *
 * So the classifier does not actually bind the evidence to the condition. It
 * only refuses FILE evidence for prose conditions that mention behaviour, and
 * accepts ANY runtime observation for them.
 *
 * THE DISCRIMINATOR
 * -----------------
 * Through the INCUMBENT PRODUCTION COMPLETION PATH (real tool -> real
 * coordinator -> real compiled Elm kernel -> real durable sidecar store),
 * attest the BEHAVIORAL widget-rendering condition citing a SUCCESSFULLY
 * RESOLVED but UNRELATED command observation.
 *
 * KNOWN_GAP_REPRODUCED — THE GAP IS STILL OPEN.
 * --------------------------------------------
 * The INCUMBENT authority ACCEPTS that attestation: the unrelated observation
 * qualifies the behavioural condition. The witness therefore CHARACTERIZES the
 * observed outcome rather than asserting the desired one.
 *
 * The rollback at 64716d394d0b61f51874b2c28a2dc4d80a0e917c removed the
 * lexical classifier's refusal, because that classifier could not bind the
 * evidence to the SUBJECT of the condition — it only distinguished the
 * evidence CARRIER (runtime observation vs file), so ANY resolved observation
 * satisfied it. The completion-contract gap therefore remains OPEN and is
 * reproduced executably here as a PASSING characterization test, not as a
 * failing one, so the causal evidence survives and the normal regression gate
 * is not held RED by an open architectural gap.
 *
 * A future repair that binds the evidence to the condition's subject will make
 * the load-bearing assertions below FAIL. That is the intended signal that the
 * gap has been closed and this characterization must then be retired or
 * inverted — NOT a claim that the gap is repaired today.
 *
 * EVIDENCE CLASSIFICATION OF THE INJECTED TERMINAL OBSERVATION
 * ------------------------------------------------------------
 * The terminal observation injected here is a **SYNTHETIC_REAL COMPOSITION**,
 * NOT an actual command execution. It is composed from REAL production parts
 * — the declared `TWLRuntimeObservationAuthority` interface that the
 * production resolver consumes, the production `resolveRuntimeEvidenceReference`
 * and the real Elm kernel — but NO PROCESS IS EXECUTED. The observation's
 * terminal facts are COMPOSED, not OBSERVED. It therefore establishes what the
 * completion authority DOES with a resolved runtime observation; it does not
 * establish anything about a real command.
 *
 * This is the same evidence class the incumbent RER-01 witnesses use, and it
 * is stated here explicitly so the finding is not read as a live-execution
 * result.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import type { TWLRuntimeObservation, TWLRuntimeObservationAuthority } from "../task-work-ledger/runtime-evidence-reference"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-opc01c1-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

/**
 * The ROOT's acceptance condition: a BEHAVIOURAL requirement about the
 * production wiring. It is deliberately NOT machine-checkable — there is no
 * artifact whose presence establishes that the widget RENDERS.
 */
const BEHAVIORAL_ROOT_CONDITION = "the widget is wired into the production host so that it renders"

/**
 * A SYNTHETIC_REAL terminal observation of an UNRELATED command.
 *
 * The observation is COMPOSED from the production shapes (the declared
 * `TWLRuntimeObservation` / `TWLRuntimeObservationAuthority` contracts the
 * production resolver consumes). NO PROCESS IS EXECUTED: the terminal facts
 * below are asserted, not observed.
 *
 * The command it stands for is `git --version` — a real command with a real
 * successful exit code and a real (irrelevant) stdout. It establishes NOTHING
 * about whether the widget renders.
 */
const UNRELATED_JOB_ID = "cmd-opc01c1-unrelated-git-version"
const UNRELATED_COMMAND = "git --version"
const UNRELATED_STDOUT = "git version 2.47.1"

function syntheticUnrelatedTerminalObservation(jobId: string, ownerSessionId: string): TWLRuntimeObservationAuthority {
	const observation: TWLRuntimeObservation = {
		jobId,
		kind: "terminal",
		terminalState: "exited",
		exitCode: 0,
		signal: undefined,
		ownerSessionId,
	}
	return {
		observeTerminal: (requested: string) => (requested === jobId ? observation : null),
	}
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

interface Opened {
	readonly binding: TaskWorkLedgerSessionBinding
	readonly workspace: string
}

async function openLedger(label: string, completionCondition: string | null): Promise<Opened> {
	const sessionsDir = tempRoot(`${label}-sessions`)
	const workspace = tempRoot(`${label}-workspace`)
	const sessionId = `session-${label}`
	const binding = await openTaskWorkLedgerForSession({
		sessionId,
		taskId: sessionId,
		objective: "wire the widget into the production host",
		completionCondition,
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspace],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		runtimeObservations: syntheticUnrelatedTerminalObservation(UNRELATED_JOB_ID, sessionId),
		runtimeObservationOwnerSessionId: sessionId,
	})
	expect(binding).not.toBeNull()
	return { binding: binding as TaskWorkLedgerSessionBinding, workspace }
}

describe("FLA-02 / C1 — the DECISIVE DISCRIMINATOR: an unrelated command observation DOES qualify a behavioural condition (KNOWN_GAP_REPRODUCED, gap OPEN)", () => {
	test("G (KNOWN_GAP_REPRODUCED): attesting the behavioural widget-render condition with a SUCCESSFULLY RESOLVED but UNRELATED command observation is ACCEPTED by the incumbent authority", async () => {
		const { binding, workspace } = await openLedger("g", BEHAVIORAL_ROOT_CONDITION)

		// The artifact the agent produced. It EXISTS. It is a real file in the
		// authorized workspace — but its presence establishes nothing about
		// whether the widget RENDERS.
		fs.writeFileSync(path.join(workspace, "widget.ts"), "export const widget = () => 'not wired'\n")

		// --- 1. The root's OWN authorized condition is CONSERVED. -----------
		await invokeTool(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)

		const root = item(binding, "root")
		expect(root?.verificationCondition).toBe(BEHAVIORAL_ROOT_CONDITION)
		expect(root?.assuranceRequirement).toBe("semantic_attestation")

		// --- 2. THE UNRELATED OBSERVATION RESOLVES SUCCESSFULLY. -----------
		//
		// This is the point of the discriminator: the observation is a
		// SUCCESSFUL terminal observation of a real command that has nothing to
		// do with the widget. The incumbent resolver accepts it (authoritative
		// origin, terminal lifecycle, owner equality), so the reference IS a
		// valid evidence CARRIER.
		//
		// What it is NOT is evidence FOR this condition.
		const ref = `command-job:${UNRELATED_JOB_ID}`
		const resolution = binding.coordinator.lastItemObservation("root")
		expect(resolution?.verdict).toBe("unavailable")

		// --- 3. THE ATTACK: attest the behavioural condition citing it. -----
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: `The command \`${UNRELATED_COMMAND}\` ran and printed "${UNRELATED_STDOUT}", so the widget is wired into the production host so that it renders.`,
			evidenceRefs: [ref],
			expectedRevision: token(binding),
		})

		// --- 4. THE CHARACTERIZATION OF THE OPEN GAP. ---------------------
		//
		// KNOWN_GAP_REPRODUCED. The incumbent authority ACCEPTS the
		// attestation, so an unrelated command observation DOES produce a
		// QUALIFIED completion of the behavioural condition. The gap is
		// STILL OPEN.
		//
		// The bound that would refuse this — `behavioural_condition_requires_
		// executable_evidence` — was the lexical classifier's refusal, and it
		// was DEFERRED at 64716d394 because it could not bind the evidence to
		// the SUBJECT of the condition. The classifier refused FILE evidence
		// for prose conditions but accepted ANY resolved runtime observation,
		// so it never actually bound the evidence to the condition.
		//
		// The condition identity IS conserved: an unrelated observation never
		// REBINDS the root's requirement. That half is asserted below and is
		// unaffected by the gap.
		const after = item(binding, "root")
		expect(after?.verificationCondition).toBe(BEHAVIORAL_ROOT_CONDITION)
		for (const receipt of after?.receipts ?? []) {
			expect(receipt.conditionId).toBe(after?.conditionId)
		}
		for (const attestation of after?.attestations ?? []) {
			expect(attestation.conditionId).toBe(after?.conditionId)
		}

		// THE LOAD-BEARING CHARACTERIZATION: the unrelated observation DOES
		// qualify the behavioural condition. The evidence carrier is validated
		// (authoritative origin, terminal lifecycle, owner equality) while the
		// SUBJECT — whether the widget renders — is never established.
		expect(attested.ok).toBe(true)
		expect(after?.state).toBe("attested")
		expect(binding.projection().mandatoryOutstanding).not.toContain("root")
		// The cited command is `git --version`, which establishes NOTHING about
		// whether the widget renders. It qualified the behavioural condition
		// anyway — and the DURABLE record says so: the committed attestation
		// carries the unrelated command-job reference as its evidence.
		expect(UNRELATED_COMMAND).toBe("git --version")
		const committed = after?.attestations?.at(-1)
		expect(committed?.evidenceRefs).toEqual([ref])
		expect(committed?.account).toContain("git --version")
	})

	test("L: the OUTER completion path stays live when the required executable evidence is unavailable", async () => {
		// NO runtime authority at all: the host holds NO executable observation
		// for this session, so the only admissible evidence carrier is
		// unavailable. This is the "required executable evidence is
		// unavailable" shape.
		const sessionsDir = tempRoot("l-sessions")
		const workspace = tempRoot("l-workspace")
		const sessionId = "session-l"
		const binding = await openTaskWorkLedgerForSession({
			sessionId,
			taskId: sessionId,
			objective: "wire the widget into the production host",
			completionCondition: BEHAVIORAL_ROOT_CONDITION,
			enabled: true,
			sessionsDir,
			workspaceRoots: [workspace],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		})
		expect(binding).not.toBeNull()
		const live = binding as TaskWorkLedgerSessionBinding

		await invokeTool(live, { operation: "select", itemId: "root", expectedRevision: token(live) })
		const requested = await invokeTool(live, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(live),
		})
		expect(requested.ok).toBe(true)

		// The host truthfully answers UNAVAILABLE for a condition it cannot
		// decide. It never fabricates `verified`.
		const observation = live.coordinator.lastItemObservation("root")
		expect(observation?.verdict).toBe("unavailable")

		// --- THE OUTER COMPLETION PATH. -----------------------------------
		//
		// Successful qualification MAY be withheld. What must NOT happen is a
		// livelock: the ledger must HOLD truthfully, the operator must be able
		// to take over, and the ledger must not spin.
		const evaluation = await live.coordinator.evaluateCompletion()
		// The ledger HOLDS: it does not authorize a terminal completion. The
		// incumbent kernel answers `not_persisted` with a `hold_parent_completion`
		// effect when work is still outstanding.
		expect(evaluation.kind).not.toBe("committed")
		expect(live.coordinator.model().status.kind).not.toBe("terminal")
		expect(live.projection().mandatoryOutstanding).toContain("root")

		// The operator can TAKE OVER: the incumbent cancel path commits a
		// truthful terminal disposition that does not pass through the
		// success authority.
		const cancelled = await live.coordinator.cancel("operator_cancelled")
		expect(cancelled.kind).toBe("committed")
		expect(live.coordinator.model().status.kind).toBe("terminal")
		expect(live.coordinator.model().status.disposition).not.toBe("completed")
	})
})
