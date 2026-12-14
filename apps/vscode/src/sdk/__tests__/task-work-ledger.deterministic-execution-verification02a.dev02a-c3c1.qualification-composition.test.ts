/**
 * ACT-CLINEMM-DEV-02A-C3-C1 (DEV-02A-C3-C1, W1/W2) — TASK-LEVEL QUALIFICATION
 * COMPOSITION AND THE COMPOSITION CONTROLS.
 *
 * THE QUESTION THIS SUITE ANSWERS
 * -------------------------------
 * C3 established that a workload with TWO executed `verified` obligations, ONE
 * attested semantic root and ZERO outstanding items is still HELD:
 *
 *     qualificationRequirement = executable_qualification_required
 *     qualificationEvidence    = null
 *     kernelEffect             = hold_parent_completion / executable_qualification_unproven
 *
 * That hold is EXPECTED under the committed contract: obligation-level
 * executable settlement is a DIFFERENT assurance contract from the task-level
 * executable qualification. This suite therefore (a) reproduces the hold as a
 * mandatory negative control and (b) establishes the task-level qualification
 * through the INCUMBENT producer/consumer and reaches the kernel's own
 * `authorize_parent_completion`.
 *
 * WHAT IS REAL HERE (evidence class: REAL_PRODUCTION_SEAM)
 * -------------------------------------------------------
 *   - `attachTaskWorkLedgerForStartedSession` — the plural ingress, with the
 *     host-authorized LOCAL qualification contract recorded at the identity
 *     boundary;
 *   - `taskWorkLedgerCompletionGate` — the incumbent completion gate, which is
 *     where the host actually executes the authorized local qualification;
 *   - `declareAuthorizedLocalCheck` — the host capability check definition;
 *   - a real `CommandJobManager` that runs a REAL child process executing a
 *     REAL committed test file;
 *   - the real compiled Elm kernel.
 *
 * WHAT IS NOT SYNTHETIC
 * ---------------------
 * No qualification evidence is hand-authored, no `qualificationAuthority` is
 * written directly, no `verified` marker is manufactured and no receipt is
 * constructed. The only settlement paths used are the incumbent ones:
 * `coordinator.verifyItem`, `coordinator.attestSemanticCompletion` and the
 * host's own `runLocalWorkingCopyQualification` ->
 * `consumeBoundLocalQualification` -> `coordinator.recordQualificationEvidence`
 * chain, reached through the production completion gate.
 *
 * THE TASK-LEVEL PREDICATE IS NOT AN OBLIGATION PREDICATE
 * -------------------------------------------------------
 * O1 and O2 are ORACLE files (`oracle-one.js`, `oracle-two.js`) bound to
 * individual obligations. The task-level predicate is a DIFFERENT committed
 * test (`qualification.test.ts`) executed by a DIFFERENT authorized check
 * identity. Neither can stand in for the other, which the substitution,
 * replay and duplication controls exercise directly.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { consumeExecutableQualificationEvidence } from "../task-work-ledger/executable-qualification-consumer"
import {
	admitAuthorizedExecutablePredicate,
	type TWLAuthorizedExecutablePredicate,
} from "../task-work-ledger/executable-qualification-producer"
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	declareAuthorizedLocalCheck,
	runLocalWorkingCopyQualification,
	TWL_LOCAL_QUALIFICATION_ORACLE,
	TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
	type TWLAuthorizedLocalCheck,
} from "../task-work-ledger/local-working-copy-qualification"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const ATTESTATION_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"
const LOCAL_SELECTION_SWITCH = "CLINEMM_TWL_LOCAL_QUALIFICATION"

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	mandate: process.env[MANDATE_SWITCH],
	attestation: process.env[ATTESTATION_SWITCH],
	localSelection: process.env[LOCAL_SELECTION_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const O1 = "c3c1-o1-mixed-sign-aggregation"
const O2 = "c3c1-o2-empty-input"

const CONDITION_O1 = "the authorized oracle one passes on the committed implementation"
const CONDITION_O2 = "the authorized oracle two passes on the committed implementation"

/** O1 — NONEMPTY MIXED-SIGN aggregation. Fails for a wrong summation only. */
const ORACLE_O1 = 'const { total } = require("./impl.js")\nprocess.exit(total([-3, 7, -2, 10]) === 12 ? 0 : 1)\n'
/** O2 — EMPTY-input identity. Fails for a wrong empty case only. */
const ORACLE_O2 = 'const { total } = require("./impl.js")\nprocess.exit(total([]) === 0 ? 0 : 1)\n'

const IMPL_CORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

/** The TASK-LEVEL predicate: a committed test executed by the authorized check. */
const QUALIFICATION_TEST_TRUE =
	'import { expect, test } from "bun:test"\nconst { total } = require("./impl.js")\ntest("the task-level aggregation contract holds", () => {\n\texpect(total([1, 2, 3])).toBe(6)\n\texpect(total([-1, 1])).toBe(0)\n})\n'
/** The SAME test file carrying a FALSE proposition: it can only fail. */
const QUALIFICATION_TEST_FALSE =
	'import { expect, test } from "bun:test"\nconst { total } = require("./impl.js")\ntest("the task-level aggregation contract holds", () => {\n\texpect(total([1, 2, 3])).toBe(7)\n})\n'

const TASK_LEVEL_CHECK_ID = "c3c1.task-qualification.aggregation.v1"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attachedSessions = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
	// The ROOT obligation is a semantic engineering interpretation, so the host
	// must authorize semantic attestation for it. This is the host's OWN policy
	// channel, not a model-reachable one.
	process.env[ATTESTATION_SWITCH] = "1"
	delete process.env[MANDATE_SWITCH]
	delete process.env[LOCAL_SELECTION_SWITCH]
})

afterEach(() => {
	for (const sessionId of attachedSessions) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	attachedSessions.clear()
	while (managers.length > 0) managers.pop()?.dispose()
	while (tempRoots.length > 0) {
		const dir = tempRoots.pop() as string
		try {
			fs.chmodSync(dir, 0o755)
		} catch {
			// already writable or already gone
		}
		fs.rmSync(dir, { recursive: true, force: true })
	}
	for (const [key, value] of [
		[LEDGER_SWITCH, SAVED.ledger],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
		[ADMISSION_SWITCH, SAVED.admission],
		[MANDATE_SWITCH, SAVED.mandate],
		[ATTESTATION_SWITCH, SAVED.attestation],
		[LOCAL_SELECTION_SWITCH, SAVED.localSelection],
		["CLINE_DIR", SAVED.clineDir],
	] as const) {
		if (value === undefined) delete process.env[key]
		else process.env[key] = value
	}
})

function tempDir(prefix: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
	tempRoots.push(dir)
	return dir
}

function gitIn(root: string, args: string[]): string {
	return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim()
}

/**
 * A COMMITTED fixture working copy: two trusted obligation oracles, ONE
 * task-level predicate test, and the implementation.
 *
 * The oracle bytes and the qualification test are committed ONCE per subject;
 * only a NEW COMMIT advances the subject, which is the legitimate subject
 * mutation this ACT requires.
 */
function makeWorkspace(options: { qualificationTest?: string } = {}): string {
	const root = tempDir("dev02a-c3c1-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c1@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C1"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_O1)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_O2)
	fs.writeFileSync(path.join(root, "impl.js"), IMPL_CORRECT)
	fs.writeFileSync(path.join(root, "qualification.test.ts"), options.qualificationTest ?? QUALIFICATION_TEST_TRUE)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: two authorized oracles, one task-level predicate, implementation"])
	return root
}

/** Advance the committed subject with ONE new commit. */
function commitMutation(root: string, files: Record<string, string>, message: string): void {
	for (const [name, content] of Object.entries(files)) {
		fs.writeFileSync(path.join(root, name), content)
	}
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", message])
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** A HOST-authorized spec for one obligation, carrying ITS OWN trusted oracle. */
function specFor(itemId: string, oracle: string, condition: string) {
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: condition,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		executionDeadlineMs: 30_000,
		relevantPaths: [oracle, "impl.js"],
		oracleRelativePath: oracle,
	}
}

const SPEC_O1 = () => specFor(O1, "oracle-one.js", CONDITION_O1)
const SPEC_O2 = () => specFor(O2, "oracle-two.js", CONDITION_O2)

/**
 * THE HOST-AUTHORIZED TASK-LEVEL CHECK.
 *
 * Declared by the HOST (never by the model and never by the workspace). It runs
 * the committed `qualification.test.ts` with a structured, shell-free argv, and
 * its relevant set is exactly the predicate and the subject it evaluates.
 */
function taskLevelCheck(options: { executable?: string } = {}): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId: TASK_LEVEL_CHECK_ID,
		executable: options.executable ?? resolveBunExecutable() ?? process.execPath,
		argv: ["test", "./qualification.test.ts"],
		cwdRelative: "",
		executionDeadlineMs: 60_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["qualification.test.ts", "impl.js"],
	})
}

/** The attach options every control in this suite starts from. */
async function attach(options: {
	sessionId: string
	workspace: string
	sessionsDir: string
	executableObligations?: boolean
	taskQualificationRequirement?: typeof TWL_QUALIFICATION_EXECUTABLE_REQUIRED | undefined
	localContract?: "authorized" | "none" | "unavailable_executable"
}) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c1-cline-"), ".cline")
	const mode = options.localContract ?? "authorized"
	const check =
		mode === "none"
			? undefined
			: taskLevelCheck(mode === "unavailable_executable" ? { executable: "/nonexistent/c3c1-bun" } : {})
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId: options.sessionId,
		// A SEMANTIC root objective: the engineering interpretation IS the root
		// obligation, and no executed check can establish it.
		objective: "Establish the two executable engineering propositions and interpret what they do and do not establish.",
		mode: "act",
		sessionsDir: options.sessionsDir,
		workspaceRoots: [options.workspace],
		qualificationExecutor: manager(),
		...(options.taskQualificationRequirement === undefined
			? {}
			: { taskQualificationRequirement: options.taskQualificationRequirement }),
		...(options.executableObligations === false ? {} : { executableObligations: [SPEC_O1(), SPEC_O2()] }),
		...(check === undefined
			? {}
			: { localQualificationContract: { check, requiredAssurance: "LOCAL_ENGINEERING_CHECK" as const } }),
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(options.sessionId)
	return bound
}

interface CommittedItem {
	readonly itemId?: string
	readonly state?: string
	readonly assuranceRequirement?: string
	readonly verificationCondition?: string
	readonly conditionId?: string
	readonly receipts?: readonly {
		readonly receiptId?: string
		readonly source?: string
		readonly verdict?: string
	}[]
}

interface CommittedQualificationEvidence {
	readonly outcome?: string
	readonly predicateId?: string
	readonly predicateDefinitionDigest?: string
	readonly subjectDigest?: string
	readonly oracleDigest?: string
	readonly invocationId?: string
	readonly producerIdentity?: string
}

interface CommittedModel {
	readonly taskId?: string
	readonly sessionId?: string
	readonly qualificationRequirement?: string
	readonly qualificationEvidence?: CommittedQualificationEvidence | null
	readonly qualificationAuthority?: CommittedQualificationEvidence | null
	readonly items?: readonly CommittedItem[]
}

function modelOf(sessionId: string): CommittedModel {
	const binding = getTaskWorkLedgerBinding(sessionId)
	return (binding?.coordinator.model() ?? {}) as CommittedModel
}

function itemsOf(sessionId: string): readonly CommittedItem[] {
	const items = modelOf(sessionId).items
	return Array.isArray(items) ? items : []
}

function itemOf(sessionId: string, itemId: string): CommittedItem | undefined {
	return itemsOf(sessionId).find((item) => item.itemId === itemId)
}

function coordinatorOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) throw new Error(`no binding for ${sessionId}`)
	return binding.coordinator
}

/** Drive ONE obligation through the ACTUAL model-facing production operation. */
async function verifyThroughProduction(sessionId: string, itemId: string) {
	const outcome = (await coordinatorOf(sessionId).verifyItem(itemId)) as {
		readonly kind?: string
		readonly violation?: string
	}
	const item = itemOf(sessionId, itemId)
	const receipts = Array.isArray(item?.receipts) ? (item?.receipts ?? []) : []
	return { outcome, item, receipts }
}

/** Settle the SEMANTIC root through the incumbent attestation transition. */
async function attestRoot(sessionId: string, attestationId: string) {
	const request = (await coordinatorOf(sessionId).requestVerification("root")) as {
		readonly kind?: string
		readonly violation?: string
	}
	const attested = (await coordinatorOf(sessionId).attestSemanticCompletion({
		itemId: "root",
		attestationId,
		account:
			"O1 establishes that nonempty mixed-sign aggregation returns the exact arithmetic sum for the committed implementation; O2 establishes that the empty input yields the additive identity. Together they establish arithmetic aggregation behaviour for nonempty and empty inputs and NOTHING about input types, overflow, ordering, mutation or non-numeric coercion.",
		evidenceRefs: ["impl.js"],
	})) as { readonly kind?: string; readonly violation?: string }
	return { request, attested }
}

/** The ENGINEERING CARDINALITIES of the committed workload, from the model. */
function cardinalities(sessionId: string) {
	const items = itemsOf(sessionId)
	const root = items.filter((item) => item.itemId === "root")
	const nonRoot = items.filter((item) => item.itemId !== "root")
	const count = (population: readonly CommittedItem[], state: string) =>
		population.filter((item) => item.state === state).length
	return {
		obligations: items.length,
		rootObligations: root.length,
		nonRootObligations: nonRoot.length,
		verified: count(items, "verified"),
		rootVerified: count(root, "verified"),
		nonRootVerified: count(nonRoot, "verified"),
		attested: count(items, "attested"),
		rootAttested: count(root, "attested"),
		nonRootAttested: count(nonRoot, "attested"),
		outstanding: items.filter((item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn")
			.length,
	}
}

interface CompletionObservation {
	readonly kind?: string
	readonly violation?: string
	readonly effect?: { readonly kind?: string; readonly hold?: string; readonly reason?: string; readonly count?: number }
}

/** The kernel's OWN completion decision. */
async function evaluateCompletion(sessionId: string): Promise<CompletionObservation> {
	return (await coordinatorOf(sessionId).evaluateCompletion()) as CompletionObservation
}

/**
 * The INCUMBENT completion gate — the runtime's own completion-rejection point.
 *
 * It is where the host EXECUTES the authorized task-level qualification (and the
 * authorized local check, when a contract was recorded), consumes the genuine
 * receipt and only then asks the kernel for the completion decision.
 */
async function runProductionCompletionGate(sessionId: string) {
	return await taskWorkLedgerCompletionGate(sessionId)
}

/** The fully settled three-obligation workload, before any task qualification. */
async function settleEverything(sessionId: string, attestationId: string) {
	const o1 = await verifyThroughProduction(sessionId, O1)
	const o2 = await verifyThroughProduction(sessionId, O2)
	const root = await attestRoot(sessionId, attestationId)
	return { o1, o2, root }
}

/** A gate result normalised to "admitted" (null) or the hold text. */
function gateHoldOf(result: Awaited<ReturnType<typeof taskWorkLedgerCompletionGate>>): string | null {
	if (result === undefined) return null
	if (typeof result === "string") return result
	return result.reason
}

describe("W1 — the incumbent task-level qualification path", () => {
	test("Q01: a fully settled three-obligation workload is HELD while task qualification is absent", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-w1-hold"
		const sessionsDir = tempDir("dev02a-c3c1-w1-hold-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		const { o1, o2, root } = await settleEverything(sessionId, "c3c1-o3-interpretation")
		expect(o1.outcome.kind).toBe("committed")
		expect(o2.outcome.kind).toBe("committed")
		expect(root.attested.kind).toBe("committed")

		const counts = cardinalities(sessionId)
		const model = modelOf(sessionId)
		// THE NEGATIVE CONTROL: the workload is COMPLETE by obligation settlement
		// and STILL HELD, because task qualification is a separate contract that
		// nothing has established yet.
		expect(model.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect(model.qualificationEvidence ?? null).toBeNull()
		expect(model.qualificationAuthority ?? null).toBeNull()

		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q01_NEGATIVE_HOLD]",
			JSON.stringify({ effect: completion.effect, counts, evidence: model.qualificationEvidence ?? null }),
		)
		expect(counts.obligations).toBe(3)
		expect(counts.verified).toBe(2)
		expect(counts.attested).toBe(1)
		expect(counts.outstanding).toBe(0)
		expect(completion.effect?.kind).toBe("hold_parent_completion")
		expect(completion.effect?.hold ?? completion.effect?.reason).toBe("executable_qualification_unproven")
	}, 240_000)

	test("Q04/W1.4: the authorized task qualification is executed by the incumbent producer and completion is AUTHORIZED", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-w1-positive"
		const sessionsDir = tempDir("dev02a-c3c1-w1-positive-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		const { o1, o2, root } = await settleEverything(sessionId, "c3c1-o3-interpretation-positive")
		expect(o1.outcome.kind).toBe("committed")
		expect(o2.outcome.kind).toBe("committed")
		expect(root.attested.kind).toBe("committed")
		// BEFORE the qualification the kernel HOLDS: the positive case is not
		// reachable from obligation settlement alone.
		expect((await evaluateCompletion(sessionId)).effect?.kind).toBe("hold_parent_completion")

		// THE INCUMBENT PATH: the production completion gate executes the
		// authorized task-level check, binds it to the committed requirement,
		// consumes the genuine receipt and records it through the kernel.
		const gateResult = await runProductionCompletionGate(sessionId)
		const gateHold = gateHoldOf(gateResult)

		const model = modelOf(sessionId)
		const authority = model.qualificationAuthority ?? null
		const evidence = model.qualificationEvidence ?? null
		const completion = await evaluateCompletion(sessionId)
		const counts = cardinalities(sessionId)
		console.log(
			"[C3C1][Q04_POSITIVE_COMPLETION]",
			JSON.stringify({
				gateHold,
				evidence,
				quals: {
					TASK_QUALIFICATION_PREDICATE_ID: authority?.predicateId ?? null,
					TASK_QUALIFICATION_AUTHORIZED_PRODUCER: authority?.producerIdentity ?? null,
					TASK_QUALIFICATION_SUBJECT: authority?.subjectDigest ?? null,
					TASK_QUALIFICATION_RECEIPT_ID: authority?.invocationId ?? null,
					TASK_QUALIFICATION_EVIDENCE_SCOPE: authority?.oracleDigest ?? null,
					TASK_QUALIFICATION_STATE: authority?.outcome ?? null,
				},
				completionKind: completion.kind,
				effect: completion.effect,
				counts,
			}),
		)

		// A GENUINE local working-copy observation, produced by the incumbent
		// producer, consumed by the incumbent authority, recorded by the kernel
		// under its OWN predicate.
		expect(authority?.outcome).toBe("pass")
		expect(authority?.predicateId).toBe(TASK_LEVEL_CHECK_ID)
		expect(authority?.producerIdentity).toBe(TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY)
		expect(authority?.oracleDigest).toBe(TWL_LOCAL_QUALIFICATION_ORACLE)
		expect(typeof authority?.invocationId).toBe("string")
		// Obligation evidence and task-level evidence are SEPARATE identities.
		for (const receipt of [...o1.receipts, ...o2.receipts]) {
			expect(receipt.receiptId).not.toBe(authority?.invocationId)
		}

		// THE REQUIRED WORKLOAD IS UNCHANGED BY THE QUALIFICATION.
		expect(counts.obligations).toBe(3)
		expect(counts.verified).toBe(2)
		expect(counts.attested).toBe(1)
		expect(counts.outstanding).toBe(0)

		// THE INCUMBENT GATE ITSELF ADMITS COMPLETION. (The kernel's own
		// `authorize_parent_completion` effect is witnessed in the dedicated W1.4
		// case below, where the qualification is established BEFORE the completion
		// decision is asked — the same decision the gate would otherwise have
		// already persisted.)
		expect(gateHold).toBeNull()
	}, 240_000)
})

describe("W2 — task-qualification composition controls", () => {
	test("Q02: task qualification SATISFIED with one mandatory executable obligation unresolved is still HELD", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q02"
		const sessionsDir = tempDir("dev02a-c3c1-q02-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		// ONLY O1 is settled: O2 is the ISOLATED unresolved prerequisite.
		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await attestRoot(sessionId, "c3c1-q02-root")).attested.kind).toBe("committed")
		const gateResult = await runProductionCompletionGate(sessionId)

		const model = modelOf(sessionId)
		const counts = cardinalities(sessionId)
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q02]",
			JSON.stringify({
				gateHold: gateHoldOf(gateResult),
				qualificationState: model.qualificationAuthority?.outcome ?? null,
				counts,
				o2: itemOf(sessionId, O2)?.state ?? null,
				effect: completion.effect,
			}),
		)
		// The qualification ITSELF succeeded, so the hold cannot be attributed to
		// an unqualified task-level requirement.
		expect(model.qualificationAuthority?.outcome).toBe("pass")
		expect(counts.outstanding).toBe(1)
		expect(itemOf(sessionId, O1)?.state).toBe("verified")
		expect(itemOf(sessionId, O2)?.state).not.toBe("verified")
		expect(completion.effect?.kind).toBe("hold_parent_completion")
	}, 240_000)

	test("Q03: both executable obligations and task qualification satisfied, root unresolved, is still HELD", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q03"
		const sessionsDir = tempDir("dev02a-c3c1-q03-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await verifyThroughProduction(sessionId, O2)).outcome.kind).toBe("committed")
		// THE ROOT is the isolated unresolved prerequisite: it is never attested.
		const gateResult = await runProductionCompletionGate(sessionId)

		const model = modelOf(sessionId)
		const counts = cardinalities(sessionId)
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q03]",
			JSON.stringify({
				gateHold: gateHoldOf(gateResult),
				qualificationState: model.qualificationAuthority?.outcome ?? null,
				counts,
				rootState: itemOf(sessionId, "root")?.state ?? null,
				effect: completion.effect,
			}),
		)
		expect(model.qualificationAuthority?.outcome).toBe("pass")
		expect(counts.nonRootVerified).toBe(2)
		expect(counts.rootAttested).toBe(0)
		expect(counts.outstanding).toBe(1)
		expect(completion.effect?.kind).toBe("hold_parent_completion")
	}, 240_000)

	test("Q05: a FALSE task-level predicate produces no qualified success", async () => {
		const workspace = makeWorkspace({ qualificationTest: QUALIFICATION_TEST_FALSE })
		const sessionId = "dev02a-c3c1-q05"
		const sessionsDir = tempDir("dev02a-c3c1-q05-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		// Both OBLIGATION oracles pass, so the only failing proposition is the
		// task-level one.
		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await verifyThroughProduction(sessionId, O2)).outcome.kind).toBe("committed")
		expect((await attestRoot(sessionId, "c3c1-q05-root")).attested.kind).toBe("committed")
		const gateResult = await runProductionCompletionGate(sessionId)

		const model = modelOf(sessionId)
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q05]",
			JSON.stringify({
				gateHold: gateHoldOf(gateResult),
				qualificationEvidence: model.qualificationEvidence ?? null,
				qualificationAuthority: model.qualificationAuthority ?? null,
				effect: completion.effect,
			}),
		)
		// NO qualified success: no passing authority is recorded.
		expect(model.qualificationAuthority?.outcome).not.toBe("pass")
		expect(gateHoldOf(gateResult)).not.toBeNull()
		expect(completion.effect?.kind ?? "hold_parent_completion").toBe("hold_parent_completion")
		expect(completion.effect?.hold ?? completion.effect?.reason).toBe("executable_qualification_unproven")
		// The gate did NOT admit completion either.
		expect(gateHoldOf(gateResult)).not.toBeNull()
	}, 240_000)

	test("Q06: unavailable task-qualification evidence produces no qualified success", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q06"
		const sessionsDir = tempDir("dev02a-c3c1-q06-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
				// The authorized executable CANNOT be started on this host, so no
				// observation of the subject can be produced at all.
				localContract: "unavailable_executable",
			}),
		).not.toBeNull()

		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await verifyThroughProduction(sessionId, O2)).outcome.kind).toBe("committed")
		expect((await attestRoot(sessionId, "c3c1-q06-root")).attested.kind).toBe("committed")
		const gateResult = await runProductionCompletionGate(sessionId)

		const model = modelOf(sessionId)
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q06]",
			JSON.stringify({
				gateHold: gateHoldOf(gateResult),
				qualificationAuthority: model.qualificationAuthority ?? null,
				effect: completion.effect,
			}),
		)
		expect(model.qualificationAuthority ?? null).toBeNull()
		expect(completion.effect?.kind).toBe("hold_parent_completion")
		expect(completion.effect?.hold ?? completion.effect?.reason).toBe("executable_qualification_unproven")
	}, 240_000)
})

describe("W2 — task-qualification staleness, substitution and conservation controls", () => {
	test("Q07: task qualification evidence that no longer applies cannot authorize completion", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q07"
		const sessionsDir = tempDir("dev02a-c3c1-q07-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await verifyThroughProduction(sessionId, O2)).outcome.kind).toBe("committed")
		expect((await attestRoot(sessionId, "c3c1-q07-root")).attested.kind).toBe("committed")

		// The task would OTHERWISE be eligible for completion: every obligation is
		// settled and the incumbent chain establishes a passing authority WITHOUT
		// taking the completion decision.
		const coordinator07 = coordinatorOf(sessionId)
		const check07 = taskLevelCheck()
		const bound07 = bindLocalQualificationToCommittedRequirement({
			coordinator: coordinator07,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check: check07,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		if (bound07.kind !== "bound") throw new Error("the authorized local check did not bind")
		const receipt07 = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check: check07,
		})
		const consumption07 = await consumeBoundLocalQualification({
			coordinator: coordinator07,
			binding: bound07.binding,
			receipt: receipt07,
		})
		expect(consumption07.kind).toBe("accepted")
		const qualified = modelOf(sessionId)
		expect(qualified.qualificationAuthority?.outcome).toBe("pass")
		const firstInvocation = qualified.qualificationAuthority?.invocationId ?? null
		expect(firstInvocation).toBe(receipt07.commandJobId)

		// A COMMITTED SUBJECT MUTATION that only the task-level predicate sees.
		commitMutation(
			workspace,
			{ "qualification.test.ts": QUALIFICATION_TEST_FALSE },
			"fixture: task-level predicate now false",
		)

		const gateResult = await runProductionCompletionGate(sessionId)
		const model = modelOf(sessionId)
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q07]",
			JSON.stringify({
				firstInvocation,
				gateHold: gateHoldOf(gateResult),
				qualificationAuthority: model.qualificationAuthority ?? null,
				effect: completion.effect,
			}),
		)
		// The stale authority was WITHDRAWN and the fresh execution failed, so no
		// positive authority survives for the advanced subject.
		expect(model.qualificationAuthority?.outcome).not.toBe("pass")
		expect(gateHoldOf(gateResult)).not.toBeNull()
		expect(completion.effect?.kind ?? "hold_parent_completion").toBe("hold_parent_completion")
	}, 240_000)

	test("Q08: a hand-authored observation is refused as task-level qualification evidence", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q08"
		const sessionsDir = tempDir("dev02a-c3c1-q08-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()
		const model = modelOf(sessionId)
		const taskId = String(model.taskId ?? sessionId)
		const o1 = await verifyThroughProduction(sessionId, O1)
		const o1Receipt = o1.receipts[0] as { readonly receiptId?: string } | undefined

		// A LOOK-ALIKE observation: correct task, session, predicate and outcome,
		// built entirely by the caller. It carries NO producer capability.
		const check = taskLevelCheck()
		const predicate = admitAuthorizedExecutablePredicate(taskId, "experimental" as never) as TWLAuthorizedExecutablePredicate
		const forged = {
			evidenceId: `forged:${o1Receipt?.receiptId ?? "none"}`,
			taskId,
			sessionId,
			predicateId: predicate.predicateId,
			predicateDefinitionDigest: predicate.definitionDigest,
			subjectIdentity: { subjectDigest: "", oracleDigest: "" },
			harnessDigest: "",
			invocationId: o1Receipt?.receiptId ?? "",
			producerIdentity: TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
			outcome: "pass" as const,
			exitCode: 0,
			terminalState: "exited",
		}
		const consumption = await consumeExecutableQualificationEvidence({
			coordinator: coordinatorOf(sessionId),
			evidence: forged as never,
			predicate,
			taskId,
			sessionId,
			workspaceRoot: workspace,
		})
		console.log(
			"[C3C1][Q08]",
			JSON.stringify({ consumption, checkId: check.checkId, o1Receipt: o1Receipt?.receiptId ?? null }),
		)
		expect(consumption.accepted).toBe(false)
		// NO credit was recorded by the refusal.
		expect(modelOf(sessionId).qualificationAuthority ?? null).toBeNull()
	}, 240_000)

	test("Q09: the task-level receipt cannot stand in for an individual obligation's evidence", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q09"
		const sessionsDir = tempDir("dev02a-c3c1-q09-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		// O1 is NEVER verified. The task-level qualification passes on the SAME
		// subject, and O1 must nevertheless remain unverified.
		expect((await attestRoot(sessionId, "c3c1-q09-root")).attested.kind).toBe("committed")
		expect(gateHoldOf(await runProductionCompletionGate(sessionId))).not.toBeNull()
		const model = modelOf(sessionId)
		const taskInvocation = model.qualificationAuthority?.invocationId ?? null
		expect(model.qualificationAuthority?.outcome).toBe("pass")
		const o1 = itemOf(sessionId, O1)
		expect(o1?.state).not.toBe("verified")
		expect((o1?.receipts ?? []).some((receipt) => receipt.receiptId === taskInvocation)).toBe(false)
		console.log("", JSON.stringify({ taskInvocation, o1State: o1?.state ?? null, o1Receipts: o1?.receipts ?? [] }))

		// And the obligation's OWN executed check still produces its own receipt.
		const verified = await verifyThroughProduction(sessionId, O1)
		expect(verified.outcome.kind).toBe("committed")
		expect(verified.receipts.some((receipt) => receipt.source === "executed_check")).toBe(true)
		expect(verified.receipts.some((receipt) => receipt.receiptId === taskInvocation)).toBe(false)
	}, 240_000)

	test("Q10: re-evaluating a satisfied task qualification neither duplicates nor widens authority", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q10"
		const sessionsDir = tempDir("dev02a-c3c1-q10-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await verifyThroughProduction(sessionId, O2)).outcome.kind).toBe("committed")
		expect((await attestRoot(sessionId, "c3c1-q10-root")).attested.kind).toBe("committed")
		expect(gateHoldOf(await runProductionCompletionGate(sessionId))).toBeNull()

		const before = JSON.stringify(modelOf(sessionId).qualificationEvidence ?? null)
		const authorityBefore = JSON.stringify(modelOf(sessionId).qualificationAuthority ?? null)
		// Re-run the SAME incumbent gate: the recorded, still-applicable pass is
		// reused rather than re-executed.
		expect(gateHoldOf(await runProductionCompletionGate(sessionId))).toBeNull()
		expect(gateHoldOf(await runProductionCompletionGate(sessionId))).toBeNull()
		const after = JSON.stringify(modelOf(sessionId).qualificationEvidence ?? null)
		const authorityAfter = JSON.stringify(modelOf(sessionId).qualificationAuthority ?? null)
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q10]",
			JSON.stringify({
				conservedEvidence: before === after,
				conservedAuthority: authorityBefore === authorityAfter,
				effect: completion.effect,
			}),
		)
		expect(after).toBe(before)
		expect(authorityAfter).toBe(authorityBefore)
		// The kernel has already persisted the authorization, so a further
		// evaluation carries no new effect; what must hold is that nothing was
		// duplicated or widened by asking again.
		expect(completion.effect?.kind === undefined || completion.effect.kind === "authorize_parent_completion").toBe(true)
	}, 240_000)

	test("Q11: a task with no task-qualification requirement keeps ordinary completion", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-q11"
		const sessionsDir = tempDir("dev02a-c3c1-q11-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				// NO task-level requirement and NO executable obligations: the
				// incumbent ordinary task.
				executableObligations: false,
				localContract: "none",
			}),
		).not.toBeNull()
		const model = modelOf(sessionId)
		expect(model.qualificationRequirement).not.toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
		expect((await attestRoot(sessionId, "c3c1-q11-root")).attested.kind).toBe("committed")
		const completion = await evaluateCompletion(sessionId)
		console.log(
			"[C3C1][Q11]",
			JSON.stringify({
				requirement: model.qualificationRequirement ?? null,
				effect: completion.effect,
				counts: cardinalities(sessionId),
			}),
		)
		expect(completion.effect?.kind).toBe("authorize_parent_completion")
	}, 240_000)
})

/**
 * W1.4 — THE KERNEL'S OWN AUTHORIZING EFFECT.
 *
 * The production gate above both ESTABLISHES the qualification and PERSISTS the
 * completion decision, so the decision is already taken when it returns. This
 * witness drives the SAME incumbent chain the gate drives —
 * `bindLocalQualificationToCommittedRequirement` ->
 * `runLocalWorkingCopyQualification` -> `consumeBoundLocalQualification`,
 * which is the host's own `runAuthorizedLocalQualificationIfRequired` body — and
 * then asks the kernel for its decision BEFORE anything has persisted one. That
 * is what makes `authorize_parent_completion` an observation of the kernel
 * effect rather than a label on a re-used decision.
 */
describe("W1.4 — the kernel authorizes completion once the incumbent qualification is established", () => {
	test("the incumbent qualification chain makes the kernel authorize parent completion", async () => {
		const workspace = makeWorkspace()
		const sessionId = "dev02a-c3c1-w1-kernel-effect"
		const sessionsDir = tempDir("dev02a-c3c1-w1-kernel-effect-sessions-")
		expect(
			await attach({
				sessionId,
				workspace,
				sessionsDir,
				taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			}),
		).not.toBeNull()

		expect((await verifyThroughProduction(sessionId, O1)).outcome.kind).toBe("committed")
		expect((await verifyThroughProduction(sessionId, O2)).outcome.kind).toBe("committed")
		expect((await attestRoot(sessionId, "c3c1-w14-root")).attested.kind).toBe("committed")

		const before = await evaluateCompletion(sessionId)
		expect(before.effect?.kind).toBe("hold_parent_completion")
		expect(before.effect?.hold ?? before.effect?.reason).toBe("executable_qualification_unproven")

		const coordinator = coordinatorOf(sessionId)
		const check = taskLevelCheck()
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator,
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") throw new Error("the authorized local check did not bind")

		const receipt = await runLocalWorkingCopyQualification({
			manager: manager(),
			taskId: sessionId,
			sessionId,
			workspaceRoot: workspace,
			check,
		})
		const consumption = await consumeBoundLocalQualification({ coordinator, binding: bound.binding, receipt })
		console.log(
			"[C3C1][W1.4_CHAIN]",
			JSON.stringify({
				receipt: {
					commandJobId: receipt.commandJobId,
					outcome: receipt.outcome,
					exitCode: receipt.exitCode,
					checkId: receipt.checkId,
					postSubject: receipt.postSource?.subjectDigest ?? null,
				},
				consumption,
			}),
		)
		expect(consumption.kind).toBe("accepted")

		const after = await evaluateCompletion(sessionId)
		const model = modelOf(sessionId)
		console.log(
			"[C3C1][W1.4_KERNEL_EFFECT]",
			JSON.stringify({
				effect: after.effect,
				authority: model.qualificationAuthority ?? null,
				counts: cardinalities(sessionId),
			}),
		)
		expect(model.qualificationAuthority?.outcome).toBe("pass")
		expect(String(model.qualificationAuthority?.invocationId)).toBe(receipt.commandJobId)
		expect(after.effect?.kind).toBe("authorize_parent_completion")
	})
})
