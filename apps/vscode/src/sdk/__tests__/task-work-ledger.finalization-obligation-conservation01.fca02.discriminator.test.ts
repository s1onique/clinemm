/**
 * ACT-CLINEMM-FINALIZATION-OBLIGATION-CONSERVATION-01 (FCA-02) — W2.
 *
 * THE DECISIVE FINALIZATION DISCRIMINATOR.
 *
 * A REAL disposable git repository, a REAL implementation change, a REAL
 * commit, and a REAL executable acceptance gate. The TRUSTED requirement is the
 * operator's own `completionCondition` (a host-observable fact that only the
 * real gate execution can produce), so it is admitted, not model-authored.
 *
 * CONTROL A (RED)     — the requirement is NOT represented as work: the
 *                       implementation settles, eligibility collapses to
 *                       `all_obligations_settled`, the ordinary model path is
 *                       DENIED, and the required finalization (commit + gate)
 *                       has NO lawful route even though the requirement is
 *                       still owed (the completion gate holds on it).
 * CONTROL B (GREEN)   — the SAME requirement, represented as an allocatable
 *                       finalization obligation: it stays ELIGIBLE after the
 *                       implementation settles, takes the quantum, and the
 *                       REAL commit and the REAL gate then execute.
 * CONTROL E (FAILURE) — the same gate against a deliberately defective subject
 *                       really FAILS and manufactures no success.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (real admission decision, real Elm
 * kernel, real git objects, real subprocess exit statuses). Substituted
 * boundary: MODEL TRANSPORT only.
 */

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"
import {
	decideWorkPlaneAdmission,
	probeTwlEligibleWork,
	TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX,
} from "../task-work-ledger/before-tool-admission"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
	taskWorkLedgerCompletionHold,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const DENIAL_PREFIX = TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX
const FINALIZATION_TOOL = "run_commands"
const RECEIPT_RELATIVE = "out/finalization-receipt.txt"

const GATE_SCRIPT = `#!/bin/sh
set -e
grep -q '^value=2$' subject.txt
mkdir -p out
printf 'GATE=PASS\nsubject=value=2\n' > out/finalization-receipt.txt
`

const tempRoots: string[] = []
const openedSessions = new Set<string>()
const savedSwitches: Record<string, string | undefined> = {}

beforeEach(() => {
	for (const key of [LEDGER_SWITCH, ADMISSION_SWITCH]) {
		savedSwitches[key] = process.env[key]
		delete process.env[key]
	}
	process.env[LEDGER_SWITCH] = "1"
	process.env[ADMISSION_SWITCH] = "1"
})

afterEach(() => {
	for (const sessionId of openedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// already disposed
		}
	}
	openedSessions.clear()
	while (tempRoots.length > 0) fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	for (const [key, value] of Object.entries(savedSwitches)) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function git(repo: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
	const result = spawnSync("git", args, { cwd: repo, encoding: "utf8" })
	return { status: result.status, stdout: (result.stdout ?? "").trim(), stderr: (result.stderr ?? "").trim() }
}

/** A REAL repository with a REAL initial commit and an UNCOMMITTED implementation change. */
function createRepo(implementationValue: string): string {
	const repo = tempDir("twl-fca02-repo-")
	git(repo, ["init", "-q", "-b", "main"])
	git(repo, ["config", "user.email", "fca02@example.invalid"])
	git(repo, ["config", "user.name", "FCA-02 witness"])
	fs.writeFileSync(path.join(repo, "subject.txt"), "value=1\n", "utf8")
	fs.writeFileSync(path.join(repo, "gate.sh"), GATE_SCRIPT, "utf8")
	git(repo, ["add", "-A"])
	git(repo, ["commit", "-qm", "initial state"])
	fs.writeFileSync(path.join(repo, "subject.txt"), `${implementationValue}\n`, "utf8")
	return repo
}

function headCommitCount(repo: string): number {
	return Number(git(repo, ["rev-list", "--count", "HEAD"]).stdout)
}

function commitExistsAsCommit(repo: string, sha: string): boolean {
	// `rev-parse --verify <sha>^{commit}` FAILS unless the object is a commit.
	return git(repo, ["rev-parse", "--verify", `${sha}^{commit}`]).status === 0
}

function runGate(repo: string): { status: number | null; stderr: string } {
	const result = spawnSync("sh", [path.join(repo, "gate.sh")], { cwd: repo, encoding: "utf8" })
	return { status: result.status, stderr: (result.stderr ?? "").trim() }
}

function receiptExists(repo: string): boolean {
	return fs.existsSync(path.join(repo, RECEIPT_RELATIVE))
}

async function attach(sessionId: string, repo: string, sessionsDir: string, completionCondition: string | null) {
	const binding = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Implement the change, prove it with the gate, and finalize the deliverable.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [repo],
		completionCondition,
	})
	expect(binding).not.toBeNull()
	openedSessions.add(sessionId)
	return binding as NonNullable<typeof binding>
}

function itemState(binding: { coordinator: { model(): unknown } }, itemId: string) {
	const model = binding.coordinator.model() as { items: readonly { itemId: string; state: string }[] }
	return model.items.find((entry) => entry.itemId === itemId)?.state
}

describe("FCA-02 W2 — the finalization authority discriminator", () => {
	test("CONTROL A (RED) — the requirement is NOT represented as work: authority is lost while the requirement is still owed", async () => {
		const repo = createRepo("value=2")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w2-control-a"
		// THE TRUSTED REQUIREMENT: the operator's own host-observable completion
		// condition. Only a REAL gate execution can produce it.
		const binding = await attach(sessionId, repo, sessionsDir, `exists:${path.join(repo, RECEIPT_RELATIVE)}`)

		// The implementation is declared as work and then settles, exactly as a
		// completed implementation does.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "impl", title: "the implementation change", verificationCondition: "the change is in place" },
		])
		expect(proposed.kind).toBe("committed")
		expect((await binding.coordinator.withdraw("impl", "implementation complete")).kind).toBe("committed")

		// THE REQUIREMENT IS STILL OWED: the receipt does not exist yet.
		expect(receiptExists(repo)).toBe(false)

		// NO ELIGIBLE WORK, NO OWNER.
		expect(binding.coordinator.model().activeItemId).toBeNull()
		const eligibility = probeTwlEligibleWork(binding.coordinator.model())
		expect(eligibility).toBe("all_obligations_settled")

		// THE REAL DENIAL: the commit and the gate cannot be dispatched.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(decision.admit).toBe(false)
		expect(decision.reason.startsWith(DENIAL_PREFIX)).toBe(true)

		// AND THE REQUIREMENT IS CONSERVED — as a HOLD with no route to satisfy it.
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof gate).toBe("string")
		const hold = (await taskWorkLedgerCompletionHold(sessionId)) ?? ""
		expect(hold).toContain("root")

		// THE REAL ENGINEERING FACT: nothing was committed, because no lawful
		// route remained.
		expect(headCommitCount(repo)).toBe(1)
		const probeModel = binding.coordinator.model() as unknown as Record<string, unknown>
		process.stdout.write(`[FCA02-PROBE] MODEL_KEYS=${Object.keys(probeModel).join(",")}\n`)
		process.stdout.write(`[FCA02-PROBE] MANDATORY_OUTSTANDING=${JSON.stringify(probeModel.mandatoryOutstanding)}\n`)
		process.stdout.write(`[FCA02-PROBE] ITEMS=${JSON.stringify(probeModel.items)}\n`)
		process.stdout.write(`[FCA02-W2-A] PREMATURE_SETTLEMENT_RED=REPRODUCED\n`)
		process.stdout.write(`[FCA02-W2-A] FINALIZATION_ELIGIBILITY=${eligibility}\n`)
		process.stdout.write(`[FCA02-W2-A] ACTUAL_ADMISSION_DECISION=${decision.reason.slice(0, 90)}\n`)
		process.stdout.write(`[FCA02-W2-A] REQUIRED_FINALIZATION_REPRESENTED=NO\n`)
		process.stdout.write(`[FCA02-W2-A] COMMIT_COUNT_AFTER_LOSS=${headCommitCount(repo)}\n`)
	}, 120_000)

	test("CONTROL B (GREEN) — the requirement IS represented: it stays eligible and admits the REAL commit and the REAL gate", async () => {
		const repo = createRepo("value=2")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w2-control-b"
		const binding = await attach(sessionId, repo, sessionsDir, `exists:${path.join(repo, RECEIPT_RELATIVE)}`)

		// TWO independent obligations: the implementation, and the FINALIZATION.
		// The finalization obligation carries the SAME trusted observable fact.
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "impl", title: "the implementation change", verificationCondition: "the change is in place" },
			{
				itemId: "finalize",
				title: "commit the deliverable and run the acceptance gate",
				verificationCondition: `exists:${path.join(repo, RECEIPT_RELATIVE)}`,
				dependencies: ["impl"],
			},
		])
		expect(proposed.kind).toBe("committed")

		// THE IMPLEMENTATION SETTLES INDEPENDENTLY.
		expect((await binding.coordinator.withdraw("impl", "implementation complete")).kind).toBe("committed")

		// THE FINALIZATION REMAINS ELIGIBLE — this is the conserved route.
		const eligibility = probeTwlEligibleWork(binding.coordinator.model())
		expect(eligibility).toBe("eligible_work_exists")
		expect(itemState(binding, "finalize")).toBe("pending")

		// IT TAKES THE QUANTUM.
		expect((await binding.coordinator.selectItem("finalize")).kind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("finalize")

		// THE EXISTING ALLOCATION ADMITS THE FINALIZATION COMMAND.
		const decision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(decision).toEqual({ admit: true, reason: "allocation_present" })

		// THE REAL COMMIT.
		expect(git(repo, ["add", "-A"]).status).toBe(0)
		const committed = git(repo, ["commit", "-qm", "implement and finalize the deliverable"])
		expect(committed.status).toBe(0)
		const observedCommitId = git(repo, ["rev-parse", "HEAD"]).stdout
		expect(observedCommitId).toMatch(/^[0-9a-f]{40}$/)
		expect(commitExistsAsCommit(repo, observedCommitId)).toBe(true)

		// THE REAL GATE.
		const gateResult = runGate(repo)
		expect(gateResult.status).toBe(0)
		expect(receiptExists(repo)).toBe(true)

		// THE HOST OBSERVES THE REQUIRED FACT THROUGH THE INCUMBENT VERIFICATION ROUTE.
		const verified = await binding.coordinator.verifyItem("finalize")
		expect(verified.kind).not.toBe("refused")
		expect(itemState(binding, "finalize")).toBe("verified")

		process.stdout.write(`[FCA02-W2-B] FINALIZATION_ELIGIBILITY_AFTER_IMPL_SETTLEMENT=${eligibility}\n`)
		process.stdout.write(`[FCA02-W2-B] COMMIT_INVOCATION=git commit (real subprocess)\n`)
		process.stdout.write(`[FCA02-W2-B] OBSERVED_COMMIT_ID=${observedCommitId}\n`)
		process.stdout.write(`[FCA02-W2-B] ACTUAL_GATE_INVOCATION=sh gate.sh\n`)
		process.stdout.write(`[FCA02-W2-B] ACTUAL_GATE_EXIT=${gateResult.status}\n`)
	}, 120_000)

	test("CONTROL D/G — the model CANNOT erase the trusted requirement", async () => {
		const repo = createRepo("value=2")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w2-control-g"
		const binding = await attach(sessionId, repo, sessionsDir, `exists:${path.join(repo, RECEIPT_RELATIVE)}`)

		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "impl", title: "the implementation change", verificationCondition: "the change is in place" },
			{
				itemId: "finalize",
				title: "commit the deliverable and run the acceptance gate",
				verificationCondition: `exists:${path.join(repo, RECEIPT_RELATIVE)}`,
			},
		])
		expect(proposed.kind).toBe("committed")
		expect((await binding.coordinator.withdraw("impl", "implementation complete")).kind).toBe("committed")

		// The model tries to WITHDRAW the finalization obligation itself.
		const withdrawFinalize = await binding.coordinator.withdraw("finalize", "no longer necessary")
		process.stdout.write(`[FCA02-W2-G] WITHDRAW_FINALIZE_KIND=${withdrawFinalize.kind}
`)

		// The model tries to WITHDRAW THE ROOT, which carries the TRUSTED condition.
		const withdrawRoot = await binding.coordinator.withdraw("root", "work is done")
		process.stdout.write(`[FCA02-W2-G] WITHDRAW_ROOT_KIND=${withdrawRoot.kind}
`)

		// THE DECISIVE QUESTION: is the TRUSTED requirement still owed, and is
		// completion still denied, after those model operations?
		const hold = (await taskWorkLedgerCompletionHold(sessionId)) ?? ""
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		process.stdout.write(`[FCA02-W2-G] COMPLETION_HELD_AFTER_MODEL_ERASURE_ATTEMPT=${typeof gate === "string" ? "YES" : "NO"}
`)
		process.stdout.write(`[FCA02-W2-G] HOLD_TEXT=${hold.slice(0, 120)}
`)
		process.stdout.write(`[FCA02-W2-G] RECEIPT_PRESENT=${receiptExists(repo)}
`)
		expect(receiptExists(repo)).toBe(false)
		expect(typeof gate).toBe("string")
	}, 120_000)

	test("CONTROL R — is there a LAWFUL INCUMBENT RECOVERY route after authority loss?", async () => {
		const repo = createRepo("value=2")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w2-control-r"
		const binding = await attach(sessionId, repo, sessionsDir, `exists:${path.join(repo, RECEIPT_RELATIVE)}`)
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{ itemId: "impl", title: "the implementation change", verificationCondition: "the change is in place" },
		])
		expect(proposed.kind).toBe("committed")
		expect((await binding.coordinator.withdraw("impl", "implementation complete")).kind).toBe("committed")
		expect(probeTwlEligibleWork(binding.coordinator.model())).toBe("all_obligations_settled")

		// The denial in this state.
		const denied = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		process.stdout.write(`[FCA02-W2-R] DENIAL_OFFERS_SUBMIT_AND_EXIT=${denied.reason.includes("submit_and_exit")}
`)

		// IS THE CONTROL PLANE STILL ADMITTED? (the model's own ledger tool)
		const ledgerTool = decideWorkPlaneAdmission({ sessionId, toolName: "task_work_ledger" })
		// EXACT ASSERTION: the control plane is ADMITTED while ordinary work is denied.
		expect(ledgerTool).toEqual({ admit: true, reason: "control_plane" })
		process.stdout.write(`[FCA02-W2-R] LEDGER_TOOL_ADMISSION=${JSON.stringify(ledgerTool)}
`)

		// THE RECOVERY ATTEMPT: declare the remaining finalization as work.
		const reproposed = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "finalize",
				title: "commit the deliverable and run the acceptance gate",
				verificationCondition: `exists:${path.join(repo, RECEIPT_RELATIVE)}`,
			},
		])
		process.stdout.write(`[FCA02-W2-R] REPROPOSE_AFTER_SETTLEMENT_KIND=${reproposed.kind}
`)

		// EXACT ASSERTION: the recovery breakdown COMMITS.
		expect(reproposed.kind).toBe("committed")
		let selectKind = "NOT_ATTEMPTED"
		if (reproposed.kind === "committed") {
			selectKind = (await binding.coordinator.selectItem("finalize")).kind
		}
		process.stdout.write(`[FCA02-W2-R] SELECT_AFTER_RECOVERY_KIND=${selectKind}
`)
		const after = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		// EXACT ASSERTIONS: the finalization selection COMMITS, and ordinary
		// admission becomes allocation_present through the existing allocation.
		expect(selectKind).toBe("committed")
		expect(binding.coordinator.model().activeItemId).toBe("finalize")
		expect(after).toEqual({ admit: true, reason: "allocation_present" })
		process.stdout.write(`[FCA02-W2-R] ADMISSION_AFTER_RECOVERY=${JSON.stringify(after)}
`)
		process.stdout.write(`[FCA02-W2-R] ELIGIBILITY_AFTER_RECOVERY=${probeTwlEligibleWork(binding.coordinator.model())}
`)
	}, 120_000)

	test("CONTROL E (FAILURE) — a REAL failing gate manufactures no success", async () => {
		const repo = createRepo("value=3")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w2-control-e"
		const binding = await attach(sessionId, repo, sessionsDir, `exists:${path.join(repo, RECEIPT_RELATIVE)}`)
		const proposed = await binding.coordinator.proposeBreakdown("root", [
			{
				itemId: "finalize",
				title: "commit the deliverable and run the acceptance gate",
				verificationCondition: `exists:${path.join(repo, RECEIPT_RELATIVE)}`,
			},
		])
		expect(proposed.kind).toBe("committed")
		expect((await binding.coordinator.selectItem("finalize")).kind).toBe("committed")

		// THE REAL GATE REALLY FAILS against the defective subject.
		const gateResult = runGate(repo)
		expect(gateResult.status).not.toBe(0)
		expect(receiptExists(repo)).toBe(false)

		// NO SUCCESS IS MANUFACTURED: the host cannot observe the required fact,
		// so the obligation stays open and completion stays held.
		//
		// The AUTHORITATIVE surfaces are the committed item state and the kernel's
		// own last item observation — `verifyItem` returns the TRANSITION outcome,
		// not the verification verdict, so the verdict is read where it lives.
		const verified = await binding.coordinator.verifyItem("finalize")
		const observation = binding.coordinator.lastItemObservation("finalize")
		expect(itemState(binding, "finalize")).not.toBe("verified")
		process.stdout.write(`[FCA02-W2-E] VERIFY_OUTCOME_KIND=${verified.kind}\n`)
		process.stdout.write(`[FCA02-W2-E] LAST_OBSERVATION=${JSON.stringify(observation)}\n`)
		process.stdout.write(`[FCA02-W2-E] ITEM_STATE_AFTER_VERIFY_ATTEMPT=${itemState(binding, "finalize")}\n`)
		const gate = await taskWorkLedgerCompletionGate(sessionId)
		expect(typeof gate).toBe("string")

		process.stdout.write(`[FCA02-W2-E] ACTUAL_GATE_EXIT=${gateResult.status}\n`)
		process.stdout.write(`[FCA02-W2-E] FAILURE_CLASS=ENGINEERING_FAILURE\n`)
		process.stdout.write(`[FCA02-W2-E] FALSE_SUCCESS_AUTHORIZED=NO\n`)
	}, 120_000)
})

describe("FCA-02 W3 — the bounded repair (denial disposition)", () => {
	test("RED/GREEN — an owed trusted requirement is stated truthfully and names the lawful recovery", async () => {
		const repo = createRepo("value=2")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w3-green"
		const binding = await attach(sessionId, repo, sessionsDir, `exists:${path.join(repo, RECEIPT_RELATIVE)}`)
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: "impl", title: "the implementation change", verificationCondition: "the change is in place" },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.withdraw("impl", "implementation complete")).kind).toBe("committed")

		const decision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })

		// THE DENIAL AUTHORITY IS UNCHANGED: the call is still refused.
		expect(decision.admit).toBe(false)
		expect(decision.reason.startsWith(DENIAL_PREFIX)).toBe(true)

		// THE FALSE CLAIM IS GONE, and the lawful recovery is named. Before the
		// repair this exact state answered "every recorded obligation is settled,
		// so no allocation can be established ... Conclude the run".
		expect(decision.reason).not.toContain("Every recorded obligation is settled, so no allocation can be established")
		expect(decision.reason).not.toContain("Conclude the run")
		expect(decision.reason).toContain('still OWES an open machine-checkable requirement "root"')
		expect(decision.reason).toContain("propose_breakdown")
		expect(decision.reason).toContain("task_work_ledger(select)")

		process.stdout.write(`[FCA02-W3-GREEN] DENIAL_NAMES_RECOVERY=YES\n`)
	}, 120_000)

	test("LEGACY — with NO applicable trusted requirement the incumbent wording is preserved EXACTLY", async () => {
		const repo = createRepo("value=2")
		const sessionsDir = tempDir("twl-fca02-sessions-")
		const sessionId = "session-fca02-w3-legacy"
		// NO operator completion condition: this task has no explicitly applicable
		// finalization requirement, so FCA-02 must not touch its behaviour.
		const binding = await attach(sessionId, repo, sessionsDir, null)
		expect(
			(
				await binding.coordinator.proposeBreakdown("root", [
					{ itemId: "impl", title: "the implementation change", verificationCondition: "the change is in place" },
				])
			).kind,
		).toBe("committed")
		expect((await binding.coordinator.withdraw("impl", "implementation complete")).kind).toBe("committed")

		const decision = decideWorkPlaneAdmission({ sessionId, toolName: FINALIZATION_TOOL })
		expect(decision.admit).toBe(false)
		// THE INCUMBENT TEXT, WORD FOR WORD.
		expect(decision.reason).toContain("Every recorded obligation is settled, so no allocation can be established.")
		expect(decision.reason).toContain("Conclude the run through the existing completion authority (submit_and_exit)")
		expect(decision.reason).not.toContain("propose_breakdown")

		process.stdout.write(`[FCA02-W3-LEGACY] INCUMBENT_WORDING_PRESERVED=YES\n`)
	}, 120_000)
})
