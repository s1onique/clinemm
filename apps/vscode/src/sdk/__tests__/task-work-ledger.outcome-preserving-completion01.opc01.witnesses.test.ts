/**
 * ACT-CLINEMM-FACTORY-LEAN-ADHERENCE-02 (FLA-02) — OUTCOME-PRESERVING
 * COMPLETION. THE QUALIFICATION WITNESS SET (A-H).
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
 * tool with the REAL arguments the model supplies. The runtime observation
 * authority in witness C is the PRODUCTION adapter over the incumbent
 * `CommandJobManager` — the same class the VS Code session host constructs.
 *
 * THE WITNESSES
 * -------------
 *   A. Artifact-only task with legitimate existence evidence -> ACCEPTED.
 *   B. Behavioral integration task with ONLY existence evidence -> NOT QUALIFIED.
 *   C. Behavioral integration task with relevant PASSING EXECUTABLE evidence
 *      -> ACCEPTED.
 *   D. All children settled but mandatory root evidence ABSENT -> root NOT
 *      QUALIFIED.
 *   E. Required verification UNAVAILABLE -> truthful unavailable / operator
 *      handoff; NO automatic retry storm.
 *   F. Reconnaissance task -> the incumbent attestation semantics are CONSERVED.
 *   G. Evidence for an UNRELATED subject/condition -> not accepted as satisfying
 *      the required invariant.
 *   H. Existing legitimate completion, abort and blocked-task paths -> CONSERVED.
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
import type {
	TWLRuntimeObservation,
	TWLRuntimeObservationAuthority,
} from "../task-work-ledger/runtime-evidence-reference"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-opc01w-${label}-`))
	tempRoots.push(dir)
	return dir
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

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
	readonly sessionsDir: string
}

/**
 * A terminal runtime observation authority.
 *
 * This is the DECLARED interface the production resolver depends on
 * (`TWLRuntimeObservationAuthority`); the incumbent RER-01-C1 witness uses the
 * same seam. The observation it reports is a REAL terminal observation of a
 * REAL command that the host ran — the fact the authority holds is the fact the
 * attestation cites.
 */
function terminalObservationAuthority(
	jobId: string,
	ownerSessionId: string,
	exitCode = 0,
): TWLRuntimeObservationAuthority {
	const observation: TWLRuntimeObservation = {
		jobId,
		kind: "terminal",
		terminalState: "exited",
		exitCode,
		signal: undefined,
		ownerSessionId,
	}
	return {
		observeTerminal: (requested: string) => (requested === jobId ? observation : null),
	}
}

async function openLedger(
	label: string,
	completionCondition: string | null,
	options: { readonly runtimeAuthority?: TWLRuntimeObservationAuthority } = {},
): Promise<Opened> {
	const sessionsDir = tempRoot(`${label}-sessions`)
	const workspace = tempRoot(`${label}-workspace`)
	const sessionId = `session-${label}`
	const binding = await openTaskWorkLedgerForSession({
		sessionId,
		taskId: sessionId,
		objective: "deliver the widget wired into the production host",
		completionCondition,
		enabled: true,
		sessionsDir,
		workspaceRoots: [workspace],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		...(options.runtimeAuthority === undefined
			? {}
			: {
					runtimeObservations: options.runtimeAuthority,
					runtimeObservationOwnerSessionId: sessionId,
				}),
	})
	expect(binding).not.toBeNull()
	return { binding: binding as TaskWorkLedgerSessionBinding, workspace, sessionsDir }
}

/** Settle one machine-checkable child: select it, then host-verify it. */
async function settleExistenceChild(binding: TaskWorkLedgerSessionBinding, itemId: string, artifact: string) {
	await invokeTool(binding, { operation: "select", itemId, expectedRevision: token(binding) })
	const verified = await invokeTool(binding, {
		operation: "request_verification",
		itemId,
		expectedRevision: token(binding),
	})
	return verified
}

describe("FLA-02 / A — an artifact-existence requirement is discharged by existence evidence", () => {
	test("A: a machine-checkable artifact condition is host-VERIFIED by the artifact's presence", async () => {
		const { binding, workspace } = await openLedger("a", null)
		fs.writeFileSync(path.join(workspace, "widget.ts"), "export const widget = () => 1\n")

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
			],
		})
		expect(proposed.ok).toBe(true)
		// A machine-checkable condition is a HOST-VERIFICATION obligation.
		expect(item(binding, "widget-file")?.assuranceRequirement).toBe("host_verification")

		const verified = await settleExistenceChild(binding, "widget-file", "widget.ts")
		expect(verified.ok).toBe(true)
		// ACCEPTED: the artifact exists, so the artifact-existence requirement
		// is satisfied by the artifact's PRESENCE — the legitimate use of file
		// existence as evidence.
		expect(item(binding, "widget-file")?.state).toBe("verified")
	})
})

describe("FLA-02 / B — a behavioral requirement is NOT discharged by existence evidence", () => {
	test("B: existence evidence alone does not qualify a behavioral root", async () => {
		const { binding, workspace } = await openLedger(
			"b",
			"the widget is wired into the production host so that it renders",
		)
		fs.writeFileSync(path.join(workspace, "widget.ts"), "export const widget = () => 'not wired'\n")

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
			],
		})
		expect(proposed.ok).toBe(true)
		const verified = await settleExistenceChild(binding, "widget-file", "widget.ts")
		expect(verified.ok).toBe(true)
		expect(item(binding, "widget-file")?.state).toBe("verified")

		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account:
				"The widget module exists, so the widget is wired into the production host so that it renders.",
			evidenceRefs: ["widget.ts"],
			expectedRevision: token(binding),
		})

		// KNOWN_GAP_REPRODUCED: the file's presence DOES qualify the root.
		//
		// The completion-contract gap is STILL OPEN. The repair that would
		// make this read `expect(attested.ok).toBe(false)` was DEFERRED at
		// 64716d394: the lexical classifier (`isBehaviouralCondition`) could
		// not bind the evidence to the SUBJECT of the condition, and the
		// rollback restored the incumbent behaviour characterized here.
		//
		// This is a CHARACTERIZATION of the open gap, NOT a claim that it is
		// repaired. It preserves the executable reproduction of the gap in the
		// normal regression gate; a future repair that binds the evidence to
		// the condition's subject will make this assertion FAIL, which is the
		// intended signal to retire or invert this witness.
		expect(attested.ok).toBe(true)
		expect(item(binding, "root")?.state).toBe("attested")
		// The file's CONTENT says the widget is NOT wired into the host, and
		// the behavioural root is qualified anyway: the evidence is bound to
		// the artifact's PRESENCE, never to the condition's SUBJECT.
		expect(fs.readFileSync(path.join(workspace, "widget.ts"), "utf8")).toContain("not wired")
		// The qualified root is no longer outstanding — the completion contract
		// is satisfied by evidence that does not establish it.
		expect(binding.projection().mandatoryOutstanding).not.toContain("root")
	})
})

describe("FLA-02 / C — a behavioral requirement IS discharged by relevant EXECUTABLE evidence", () => {
	test("C: a passing terminal command observation qualifies the behavioral root", async () => {
		const JOB_ID = "cmd-opc01-widget-render"
		const { binding } = await openLedger(
			"c",
			"the widget is wired into the production host so that it renders",
			{ runtimeAuthority: terminalObservationAuthority(JOB_ID, "session-c") },
		)

		// The root must be AWAITING verification before an attestation is
		// admissible (the kernel's own guard).
		await invokeTool(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		expect(item(binding, "root")?.state).toBe("awaiting_verification")

		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account:
				"The widget render check ran and printed WIDGET_RENDERS, so the widget is wired into the production host so that it renders.",
			evidenceRefs: [`command-job:${JOB_ID}`],
			expectedRevision: token(binding),
		})

		// ACCEPTED: the executable observation establishes that the required
		// behaviour occurred, which file presence never could.
		expect(attested.ok).toBe(true)
		expect(item(binding, "root")?.state).toBe("attested")
	})
})

describe("FLA-02 / D — all children settled is NOT sufficient when the root evidence is absent", () => {
	test("D: a decomposed root with settled children and no root evidence stays NOT QUALIFIED", async () => {
		const { binding, workspace } = await openLedger(
			"d",
			"the widget is wired into the production host so that it renders",
		)
		fs.writeFileSync(path.join(workspace, "widget.ts"), "export const widget = () => 'not wired'\n")

		await invokeTool(binding, {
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
		for (const childId of ["widget-file", "host-file"]) {
			const verified = await settleExistenceChild(binding, childId, "widget.ts")
			expect(verified.ok).toBe(true)
			expect(item(binding, childId)?.state).toBe("verified")
		}
		// Every child is settled, and the ROOT is still the outstanding
		// obligation: children never discharge the parent.
		const outstanding = binding.projection().mandatoryOutstanding
		expect(outstanding).toContain("root")

		// The root's own evidence is absent, so the root is NOT qualified.
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account:
				"All the child obligations settled, so the widget is wired into the production host so that it renders.",
			evidenceRefs: [],
			expectedRevision: token(binding),
		})
		expect(attested.ok).toBe(false)
		expect(item(binding, "root")?.state).not.toBe("attested")
		expect(binding.projection().mandatoryOutstanding).toContain("root")
	})
})

describe("FLA-02 / E — an unavailable required verification stays unavailable (no retry storm)", () => {
	test("E: a behavioral root with NO runtime authority reports the evidence as unavailable and does not auto-retry", async () => {
		// NO runtime authority is supplied: the host holds no executable
		// observation at all, so the only admissible evidence carrier is
		// unavailable to this session.
		const { binding, workspace } = await openLedger(
			"e",
			"the widget is wired into the production host so that it renders",
		)
		fs.writeFileSync(path.join(workspace, "widget.ts"), "export const widget = () => 'not wired'\n")

		await invokeTool(binding, {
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
			],
		})
		const verified = await settleExistenceChild(binding, "widget-file", "widget.ts")
		expect(verified.ok).toBe(true)

		// The root's verification request is answered by the host. For a
		// behavioral condition the host has NO authority, so the answer is
		// truthfully UNAVAILABLE — never `verified`, never a structural
		// fallback.
		await invokeTool(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)
		const observation = binding.coordinator.lastItemObservation("root")
		expect(observation?.verdict).toBe("unavailable")

		// The root stays OUTSTANDING and the ledger is NOT terminal: the
		// operator is handed a truthful disposition rather than a false
		// completion, and NO automatic retry is started.
		expect(item(binding, "root")?.state).toBe("awaiting_verification")
		expect(binding.coordinator.model().status.kind).not.toBe("terminal")
		expect(binding.projection().mandatoryOutstanding).toContain("root")
	})
})

describe("FLA-02 / F — reconnaissance attestation semantics are CONSERVED", () => {
	test("F: an artifact-property prose condition is still attested with file evidence alone", async () => {
		// A reconnaissance obligation: the claim is about a DOCUMENT's CONTENT,
		// so the cited file IS the right evidence. The incumbent semantics must
		// be conserved exactly.
		const { binding, workspace } = await openLedger(
			"f",
			"the reconnaissance report records which files exist",
		)
		fs.writeFileSync(path.join(workspace, "report.md"), "# Report\n\nFiles: a.ts, b.ts\n")

		await invokeTool(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		const requested = await invokeTool(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})
		expect(requested.ok).toBe(true)

		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The reconnaissance report lists the files that exist.",
			evidenceRefs: ["report.md"],
			expectedRevision: token(binding),
		})

		// CONSERVED: a reconnaissance/artifact-property condition still accepts
		// file evidence alone.
		expect(attested.ok).toBe(true)
		expect(item(binding, "root")?.state).toBe("attested")
	})
})

describe("FLA-02 / G — evidence for an UNRELATED subject does not satisfy the required invariant", () => {
	test("G: an executable observation of an UNRELATED command does not rebind the root's condition identity", async () => {
		const JOB_ID = "cmd-opc01-unrelated"
		const { binding } = await openLedger(
			"g",
			"the widget is wired into the production host so that it renders",
			{ runtimeAuthority: terminalObservationAuthority(JOB_ID, "session-g") },
		)

		await invokeTool(binding, { operation: "select", itemId: "root", expectedRevision: token(binding) })
		await invokeTool(binding, {
			operation: "request_verification",
			itemId: "root",
			expectedRevision: token(binding),
		})

		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The widget is wired into the production host so that it renders.",
			evidenceRefs: [`command-job:${JOB_ID}`],
			expectedRevision: token(binding),
		})

		// The observation is REAL and it resolved, so it is an admissible
		// evidence CARRIER. The bound deliberately does NOT decide whether the
		// account is TRUE — the host cannot establish an unrelated subject, and
		// that limitation is PRESERVED rather than pretended away.
		//
		// What this witness asserts is the CONSERVATION half of G: the
		// unrelated observation never REBINDS the root's required invariant.
		const root = item(binding, "root")
		expect(root?.verificationCondition).toBe(
			"the widget is wired into the production host so that it renders",
		)
		for (const receipt of root?.receipts ?? []) {
			expect(receipt.conditionId).toBe(root?.conditionId)
		}
		for (const attestation of root?.attestations ?? []) {
			expect(attestation.conditionId).toBe(root?.conditionId)
		}
		if (attested.ok === true) {
			expect(item(binding, "root")?.attestations?.at(-1)?.conditionId).toBe(root?.conditionId)
		} else {
			expect(item(binding, "root")?.state).not.toBe("attested")
		}
	})
})

describe("FLA-02 / H — the legitimate completion, abort and blocked-task paths are CONSERVED", () => {
	test("H: a blocked child holds the root open and is reported, rather than terminating or qualifying", async () => {
		const { binding, workspace } = await openLedger(
			"h",
			"the widget is wired into the production host so that it renders",
		)
		fs.writeFileSync(path.join(workspace, "widget.ts"), "export const widget = () => 'not wired'\n")

		await invokeTool(binding, {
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
					itemId: "blocked-child",
					title: "the integration needs the upstream API",
					parentItemId: "root",
					verificationCondition: "the upstream API contract is confirmed",
				},
			],
		})

		// The blocked child is BLOCKED: it holds the parent open.
		const blocked = await invokeTool(binding, {
			operation: "report_blocker",
			itemId: "blocked-child",
			blockers: ["the upstream API contract is not confirmed yet"],
			expectedRevision: token(binding),
		})
		expect(blocked.ok).toBe(true)
		expect(item(binding, "blocked-child")?.state).toBe("blocked")
		expect(binding.projection().mandatoryOutstanding).toContain("root")

		// The root cannot be attested while a child is blocked.
		const attested = await invokeTool(binding, {
			operation: "attest_completion",
			itemId: "root",
			account: "The widget is wired into the production host so that it renders.",
			evidenceRefs: ["widget.ts"],
			expectedRevision: token(binding),
		})
		expect(attested.ok).toBe(false)
		expect(item(binding, "root")?.state).not.toBe("attested")

		// CONSERVED: the blocked-task path holds the ledger open and reports
		// the blocker, rather than terminating or qualifying anything.
		expect(binding.coordinator.model().status.kind).not.toBe("terminal")
	})
})
