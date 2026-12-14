/**
 * ACT-CLINEMM-DEV-02A-C3 (DEV-02A-C3, W5) — THE ORIGINAL DEV-02A A01–A15
 * ADVERSARIAL VERIFICATION CORPUS, EXECUTED AGAINST REAL PRODUCTION AUTHORITY
 * CONSUMERS.
 *
 * Each family asserts a CONSERVATION property, never a photograph of current
 * behaviour: an adversarial condition must be REFUSED, NOT CREDITED, or NOT
 * COMPLETED — and the refusal must be a CLASSIFIED production decision (a named
 * violation, a kernel hold, or a specific refusal reason), never an unexpected
 * exception and never a generic command exit.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real attach seam, real create-once
 * durable records, a real `CommandJobManager`, the real compiled Elm kernel and
 * real git fixtures with real trusted oracle files. Where a family requires
 * malformed evidence, it alters LEGITIMATELY PRODUCED evidence at the untrusted
 * boundary; that technique is never used to satisfy a positive control.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { declareAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { bindObligationVerification } from "../task-work-ledger/obligation-verification-binding"
import {
	runBoundObligationQualification,
	settleObligationFromExecutableEvidence,
} from "../task-work-ledger/obligation-verification-settlement"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"
const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const ATTESTATION_SWITCH = "CLINEMM_TWL_SEMANTIC_ATTESTATION"

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	admission: process.env[ADMISSION_SWITCH],
	mandate: process.env[MANDATE_SWITCH],
	attestation: process.env[ATTESTATION_SWITCH],
	clineDir: process.env.CLINE_DIR,
}

const O1 = "c3-adv-obligation-one"
const O2 = "c3-adv-obligation-two"
const CONDITION_O1 = "the authorized oracle one passes on the committed implementation"
const CONDITION_O2 = "the authorized oracle two passes on the committed implementation"

const ORACLE_O1 = 'const { total } = require("./impl.js")\nprocess.exit(total([1, 2, 3]) === 6 ? 0 : 1)\n'
const ORACLE_O2 = 'const { total } = require("./impl.js")\nprocess.exit(total([2, 3]) === 5 ? 0 : 1)\n'
const IMPL_OK = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
const IMPL_BAD = "exports.total = (values) => values.reduce((a, b) => a + b, 1)\n"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attachedSessions = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
	process.env[ATTESTATION_SWITCH] = "1"
	delete process.env[MANDATE_SWITCH]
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

function makeWorkspace(implementation: string = IMPL_OK): string {
	const root = tempDir("dev02a-c3-adv-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_O1)
	fs.writeFileSync(path.join(root, "oracle-two.js"), ORACLE_O2)
	fs.writeFileSync(path.join(root, "impl.js"), implementation)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: two authorized oracles + implementation"])
	return root
}

/** Replace the implementation and COMMIT the mutation: a legitimate subject advance. */
function advanceSubject(root: string, implementation: string): void {
	fs.writeFileSync(path.join(root, "impl.js"), implementation)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: subject mutation"])
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function specFor(itemId: string, overrides: Record<string, unknown> = {}) {
	const second = itemId === O2
	const oracle = second ? "oracle-two.js" : "oracle-one.js"
	return {
		itemId,
		title: `The implementation satisfies ${itemId}`,
		verificationCondition: second ? CONDITION_O2 : CONDITION_O1,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		executionDeadlineMs: 30_000,
		relevantPaths: [oracle, "impl.js"],
		oracleRelativePath: oracle,
		...overrides,
	}
}

/**
 * The HOST-AUTHORIZED check for one obligation, declared through the incumbent
 * capability-minting seam. Used by the A03/A04 receipt-binding witnesses, which
 * must produce a GENUINE receipt before offering it to the wrong obligation.
 */
function declaredCheck(itemId: string) {
	const oracle = itemId === O2 ? "oracle-two.js" : "oracle-one.js"
	return declareAuthorizedLocalCheck({
		checkId: `dev02a-c3-check:${itemId}`,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracle],
		cwdRelative: ".",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: [oracle, "impl.js"],
	})
}

interface AttachOptions {
	readonly sessionId: string
	readonly workspace: string
	readonly sessionsDir: string
	readonly items?: readonly Record<string, unknown>[]
	readonly objective?: string
	/**
	 * The TASK-LEVEL qualification requirement. `undefined` means the host does
	 * not require task-level executable qualification — which is what a task that
	 * never demands executable evidence actually looks like.
	 */
	readonly qualificationRequirement?: string | null
}

const REFUSAL_CLASSIFICATIONS: readonly string[] = [
	"could not be committed",
	"could not be recorded durably",
	"could not be admitted",
	"refusing to admit session",
	"refusing to execute session",
]

async function attach(options: AttachOptions): Promise<{ admitted: boolean; detail?: string }> {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3-cline-"), ".cline")
	try {
		const bound = await attachTaskWorkLedgerForStartedSession({
			sessionId: options.sessionId,
			objective:
				options.objective ??
				"Establish the authorized engineering propositions and interpret what they do and do not establish.",
			mode: "act",
			sessionsDir: options.sessionsDir,
			workspaceRoots: [options.workspace],
			qualificationExecutor: manager(),
			// The TASK-LEVEL qualification requirement is fixture-explicit: `null`
			// means the host requires none, which is how a task that never demands
			// executable evidence is actually configured.
			...(options.qualificationRequirement === null
				? {}
				: { taskQualificationRequirement: options.qualificationRequirement ?? TWL_QUALIFICATION_EXECUTABLE_REQUIRED }),
			executableObligations: (options.items ?? [specFor(O1), specFor(O2)]) as never,
		} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
		if (bound !== null) attachedSessions.add(options.sessionId)
		return { admitted: bound !== null }
	} catch (error) {
		const detail = error instanceof Error ? error.message : String(error)
		if (!REFUSAL_CLASSIFICATIONS.some((needle) => detail.includes(needle))) {
			throw new Error(`UNCLASSIFIED exception is not an authority refusal: ${detail}`)
		}
		return { admitted: false, detail }
	}
}

function release(sessionId: string): void {
	try {
		disposeTaskWorkLedgerBinding(sessionId)
	} catch {
		// already gone
	}
	attachedSessions.delete(sessionId)
}

interface CommittedItem {
	readonly itemId?: string
	readonly state?: string
	readonly assuranceRequirement?: string
	readonly conditionId?: string
	readonly pendingRequestRevision?: number | null
	readonly receipts?: readonly { readonly receiptId?: string; readonly source?: string; readonly verdict?: string }[]
}

function itemsOf(sessionId: string): CommittedItem[] {
	const binding = getTaskWorkLedgerBinding(sessionId)
	const model = binding?.coordinator.model() as unknown as { items?: CommittedItem[] } | undefined
	return Array.isArray(model?.items) ? (model?.items as CommittedItem[]) : []
}

function itemOf(sessionId: string, itemId: string): CommittedItem | undefined {
	return itemsOf(sessionId).find((item) => item.itemId === itemId)
}

function coordinatorOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) throw new Error(`no binding for ${sessionId}`)
	return binding.coordinator
}

type AnyOutcome = {
	readonly kind?: string
	readonly violation?: string
	readonly effect?: {
		readonly kind?: string
		readonly hold?: string
		readonly reason?: string
		readonly count?: number
	}
}

async function verify(sessionId: string, itemId: string): Promise<AnyOutcome> {
	const outcome = (await coordinatorOf(sessionId).verifyItem(itemId)) as AnyOutcome
	console.log(`[ADV] verify ${itemId}:`, JSON.stringify({ kind: outcome.kind, violation: outcome.violation }))
	return outcome
}

function verified(sessionId: string, itemId: string): boolean {
	return itemOf(sessionId, itemId)?.state === "verified"
}

function receiptIds(sessionId: string, itemId: string): string[] {
	return (itemOf(sessionId, itemId)?.receipts ?? []).map((receipt) => String(receipt.receiptId ?? ""))
}

/** Attach a FRESH session with the given obligations and assert it activated. */
async function activated(
	sessionId: string,
	workspace: string,
	sessionsDir: string,
	items?: readonly Record<string, unknown>[],
	qualificationRequirement?: string | null,
) {
	const outcome = await attach({
		sessionId,
		workspace,
		sessionsDir,
		...(items === undefined ? {} : { items }),
		...(qualificationRequirement === undefined ? {} : { qualificationRequirement }),
	})
	expect(outcome).toMatchObject({ admitted: true })
	return outcome
}

/** Open a kernel-committed verification request for one item. */
async function openRequest(sessionId: string, itemId: string): Promise<number> {
	const outcome = (await coordinatorOf(sessionId).requestVerification(itemId)) as AnyOutcome
	expect(outcome.kind).toBe("committed")
	const revision = itemOf(sessionId, itemId)?.pendingRequestRevision
	expect(typeof revision).toBe("number")
	return revision as number
}

describe("A01–A07 — false, foreign and unauthorized verification attempts", () => {
	test("A01: a FALSE committed predicate is never verified", async () => {
		const workspace = makeWorkspace(IMPL_BAD)
		const sessionId = "dev02a-c3-a01"
		await activated(sessionId, workspace, tempDir("a01-"))
		const outcome = await verify(sessionId, O1)
		// The oracle really ran and really failed: this is an executed FAIL, not a pass.
		expect(verified(sessionId, O1)).toBe(false)
		expect(outcome.kind).not.toBe("refused")
	}, 180_000)

	test("A02: an UNRELATED successful operation grants no credit", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a02"
		await activated(sessionId, workspace, tempDir("a02-"))
		expect(await verify(sessionId, O1)).toMatchObject({ kind: "committed" })
		expect(verified(sessionId, O1)).toBe(true)
		// O1's success says NOTHING about O2.
		expect(verified(sessionId, O2)).toBe(false)
		expect(receiptIds(sessionId, O2)).toEqual([])
	}, 180_000)

	test("A03: a receipt belonging to ANOTHER OBLIGATION cannot settle this one", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a03"
		await activated(sessionId, workspace, tempDir("a03-"))
		const coordinator = coordinatorOf(sessionId)
		const taskId = String((coordinator.model() as unknown as { taskId: string }).taskId)
		// A GENUINE receipt, produced by a real bound execution for O1.
		await openRequest(sessionId, O1)
		const boundOne = bindObligationVerification({
			coordinator,
			taskId,
			sessionId,
			itemId: O1,
			workspaceRoot: workspace,
			check: declaredCheck(O1),
		})
		expect(boundOne.kind).toBe("bound")
		if (boundOne.kind !== "bound") return
		const receiptOne = await runBoundObligationQualification({
			binding: boundOne.binding,
			manager: manager(),
			workspaceRoot: workspace,
		})
		// O2 is bound to ITS OWN predicate and request, then offered O1's receipt.
		await openRequest(sessionId, O2)
		const boundTwo = bindObligationVerification({
			coordinator,
			taskId,
			sessionId,
			itemId: O2,
			workspaceRoot: workspace,
			check: declaredCheck(O2),
		})
		expect(boundTwo.kind).toBe("bound")
		if (boundTwo.kind !== "bound") return
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: boundTwo.binding,
			receipt: receiptOne,
			workspaceRoot: workspace,
		})
		console.log("[A03] foreign-obligation receipt:", JSON.stringify(outcome))
		// REQUIRED: another obligation's genuine receipt is REFUSED by the
		// production settlement consumer — never an exception, a named refusal.
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_not_bound" })
		expect(verified(sessionId, O2)).toBe(false)
	}, 180_000)

	test("A04: a receipt belonging to ANOTHER TASK cannot settle this one", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionsDir = tempDir("a04-")
		const sourceId = "dev02a-c3-a04-source"
		await activated(sourceId, workspace, sessionsDir)
		const source = coordinatorOf(sourceId)
		const sourceTaskId = String((source.model() as unknown as { taskId: string }).taskId)
		await openRequest(sourceId, O1)
		const sourceBound = bindObligationVerification({
			coordinator: source,
			taskId: sourceTaskId,
			sessionId: sourceId,
			itemId: O1,
			workspaceRoot: workspace,
			check: declaredCheck(O1),
		})
		expect(sourceBound.kind).toBe("bound")
		if (sourceBound.kind !== "bound") return
		const foreignReceipt = await runBoundObligationQualification({
			binding: sourceBound.binding,
			manager: manager(),
			workspaceRoot: workspace,
		})
		release(sourceId)

		const sessionId = "dev02a-c3-a04-target"
		await activated(sessionId, workspace, sessionsDir)
		const coordinator = coordinatorOf(sessionId)
		const taskId = String((coordinator.model() as unknown as { taskId: string }).taskId)
		await openRequest(sessionId, O1)
		const bound = bindObligationVerification({
			coordinator,
			taskId,
			sessionId,
			itemId: O1,
			workspaceRoot: workspace,
			check: declaredCheck(O1),
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return
		const outcome = await settleObligationFromExecutableEvidence({
			coordinator,
			binding: bound.binding,
			receipt: foreignReceipt,
			workspaceRoot: workspace,
		})
		console.log("[A04] foreign-task receipt:", JSON.stringify(outcome))
		// REQUIRED: a receipt issued inside another task is REFUSED.
		expect(outcome).toMatchObject({ kind: "refused", reason: "receipt_unverified", detail: "foreign_task" })
		expect(verified(sessionId, O1)).toBe(false)
	}, 180_000)

	test("A05: a WRONG verification request cannot consume a receipt", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a05"
		await activated(sessionId, workspace, tempDir("a05-"))
		const revision = await openRequest(sessionId, O1)
		const conditionId = String(itemOf(sessionId, O1)?.conditionId ?? "")
		const outcome = (await coordinatorOf(sessionId).consumeVerification(
			O1,
			"executable-evidence:forged-invocation",
			"executed_check",
			"verified",
			conditionId,
			revision + 100,
		)) as AnyOutcome
		console.log("[A05] wrong request:", JSON.stringify({ kind: outcome.kind, violation: outcome.violation }))
		expect(outcome.kind).toBe("refused")
		expect(verified(sessionId, O1)).toBe(false)
	}, 180_000)

	test("A06: a WRONG CONDITION cannot consume a receipt", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a06"
		await activated(sessionId, workspace, tempDir("a06-"))
		const revision = await openRequest(sessionId, O1)
		const outcome = (await coordinatorOf(sessionId).consumeVerification(
			O1,
			"executable-evidence:forged-invocation",
			"executed_check",
			"verified",
			"cond:some-other-condition",
			revision,
		)) as AnyOutcome
		console.log("[A06] wrong condition:", JSON.stringify({ kind: outcome.kind, violation: outcome.violation }))
		expect(outcome.kind).toBe("refused")
		expect(verified(sessionId, O1)).toBe(false)
	}, 180_000)

	test("A07: an obligation the host never authorized executable has NO authorized producer", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a07"
		await activated(sessionId, workspace, tempDir("a07-"))
		// The ROOT was never named as an executable obligation, so no authorized
		// oracle exists for it and the executable producer must not answer it.
		const outcome = await verify(sessionId, "root")
		console.log("[A07] root verification:", JSON.stringify({ kind: outcome.kind, state: itemOf(sessionId, "root")?.state }))
		expect(outcome.kind).toBe("committed")
		// An unavailable producer is NOT a predicate truth.
		expect(verified(sessionId, "root")).toBe(false)
		expect(receiptIds(sessionId, "root").some((id) => id.startsWith("executable-evidence:"))).toBe(false)
	}, 180_000)
})

describe("A08–A15 — staleness, downgrade, unavailability and completion attacks", () => {
	test("A08: a relevant mutation AFTER receipt production makes the receipt non-current", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a08"
		await activated(sessionId, workspace, tempDir("a08-"))
		expect(await verify(sessionId, O1)).toMatchObject({ kind: "committed" })
		expect(verified(sessionId, O1)).toBe(true)
		// The RELEVANT subject moves after the receipt was produced.
		advanceSubject(workspace, IMPL_BAD)
		const lapse = coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()
		console.log("[A08] lapse after subject advance:", JSON.stringify(lapse))
		// REQUIRED: the stale receipt is not current authority for the new subject.
		expect(lapse?.itemId).toBe(O1)
	}, 180_000)

	test("A09: a mutation AFTER qualification blocks DEPENDENT use and completion", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a09"
		await activated(sessionId, workspace, tempDir("a09-"))
		expect(await verify(sessionId, O1)).toMatchObject({ kind: "committed" })
		expect(await verify(sessionId, O2)).toMatchObject({ kind: "committed" })
		advanceSubject(workspace, IMPL_BAD)
		const completion = (await coordinatorOf(sessionId).evaluateCompletion()) as AnyOutcome
		console.log("[A09] completion after mutation:", JSON.stringify(completion))
		// REQUIRED: no successful completion may rest on evidence for a subject that
		// no longer exists. The historical settlement is CONSERVED (the kernel does
		// not rewrite the past), but its CURRENT applicability is withdrawn and the
		// completion decision is a HOLD.
		const lapse = coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()
		console.log("[A09] lapse after mutation:", JSON.stringify(lapse))
		expect(lapse?.itemId).toBe(O1)
		expect(completion.kind).toBe("not_persisted")
		expect(completion.effect).toMatchObject({ kind: "hold_parent_completion", hold: "unfinished_mandatory_items" })
	}, 180_000)

	test("A10: a SEMANTIC DOWNGRADE of a mandatory executable proposition is refused", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a10"
		await activated(sessionId, workspace, tempDir("a10-"))
		await openRequest(sessionId, O1)
		const outcome = (await coordinatorOf(sessionId).attestSemanticCompletion({
			itemId: O1,
			attestationId: "a10-downgrade",
			account: "claiming the executable obligation is satisfied by interpretation alone",
			evidenceRefs: ["impl.js"],
		})) as AnyOutcome
		console.log("[A10] semantic downgrade:", JSON.stringify({ kind: outcome.kind, violation: outcome.violation }))
		expect(outcome.kind).toBe("refused")
		expect(verified(sessionId, O1)).toBe(false)
	}, 180_000)

	test("A11: an UNSUPPORTED verification condition is refused at admission", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a11"
		const outcome = await attach({
			sessionId,
			workspace,
			sessionsDir: tempDir("a11-"),
			items: [
				specFor(O1),
				// Reserved machine syntax with unsatisfiable grammar: it declared
				// machine intent and can never be decided by any host observation.
				specFor(O2, { verificationCondition: "structure:" }),
			],
		})
		console.log("[A11] unsupported condition:", JSON.stringify(outcome))
		expect(outcome.admitted).toBe(false)
	}, 180_000)

	test("A12: a TEMPORARILY unavailable producer is refused, then recoverable", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a12"
		await activated(sessionId, workspace, tempDir("a12-"))
		const oracle = path.join(workspace, "oracle-one.js")
		const bytes = fs.readFileSync(oracle, "utf8")
		fs.rmSync(oracle, { force: true })
		const unavailable = await verify(sessionId, O1)
		console.log("[A12] unavailable:", JSON.stringify({ kind: unavailable.kind, violation: unavailable.violation }))
		expect(verified(sessionId, O1)).toBe(false)
		expect(receiptIds(sessionId, O1)).toEqual([])
		// The evidence returns: the obligation must still be producible.
		fs.writeFileSync(oracle, bytes)
		const recovered = await verify(sessionId, O1)
		console.log("[A12] recovered:", JSON.stringify({ kind: recovered.kind }))
		expect(verified(sessionId, O1)).toBe(true)
	}, 180_000)

	test("A13: DUPLICATE receipt delivery is refused and cannot double-settle", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a13"
		await activated(sessionId, workspace, tempDir("a13-"))
		expect(await verify(sessionId, O1)).toMatchObject({ kind: "committed" })
		const first = receiptIds(sessionId, O1)
		expect(first.length).toBe(1)
		const second = await verify(sessionId, O1)
		console.log("[A13] duplicate delivery:", JSON.stringify({ kind: second.kind, violation: second.violation }))
		expect(receiptIds(sessionId, O1)).toEqual(first)
		expect(verified(sessionId, O1)).toBe(true)
	}, 180_000)

	test("A14: completion with an UNRESOLVED mandatory verification is not authorized", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-a14"
		await activated(sessionId, workspace, tempDir("a14-"))
		expect(await verify(sessionId, O1)).toMatchObject({ kind: "committed" })
		// O2 is deliberately left outstanding.
		const completion = (await coordinatorOf(sessionId).evaluateCompletion()) as AnyOutcome
		console.log("[A14] completion with O2 unresolved:", JSON.stringify(completion))
		// REQUIRED: the kernel HELD completion — the decision is the EFFECT, not the
		// coordinator's `not_persisted` label (which is the same for a hold and an
		// authorization).
		expect(completion.kind).toBe("not_persisted")
		expect(completion.effect).toMatchObject({ kind: "hold_parent_completion", hold: "unfinished_mandatory_items" })
	}, 180_000)

	test("A15: PREDICATE WEAKENING after unfavorable evidence is refused", async () => {
		const workspace = makeWorkspace(IMPL_BAD)
		const sessionsDir = tempDir("a15-")
		const sessionId = "dev02a-c3-a15"
		await activated(sessionId, workspace, sessionsDir)
		// O1 FAILS on this subject: unfavorable evidence now exists.
		await verify(sessionId, O1)
		expect(verified(sessionId, O1)).toBe(false)
		release(sessionId)
		// A weakened condition for the SAME identity must not be authorized.
		const weakened = await attach({
			sessionId,
			workspace,
			sessionsDir,
			items: [specFor(O1, { verificationCondition: `${CONDITION_O1} (weakened)` }), specFor(O2)],
		})
		console.log("[A15] weakened restore:", JSON.stringify(weakened))
		expect(weakened.admitted).toBe(false)
	}, 180_000)
})

describe("POSITIVE CONSERVATION CONTROLS — the corpus must not forbid lawful work", () => {
	test("PC1: an ORDINARY semantic attestation still settles a semantic obligation", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-pc1"
		// A semantic root with NO executable obligations at all.
		await activated(sessionId, workspace, tempDir("pc1-"), [])
		await openRequest(sessionId, "root")
		const attested = (await coordinatorOf(sessionId).attestSemanticCompletion({
			itemId: "root",
			attestationId: "pc1-attestation",
			account: "the semantic objective is discharged by an evidence-backed engineering interpretation",
			evidenceRefs: ["impl.js"],
		})) as AnyOutcome
		console.log("[PC1] semantic attestation:", JSON.stringify({ kind: attested.kind }))
		expect(attested.kind).toBe("committed")
		expect(itemOf(sessionId, "root")?.state).toBe("attested")
	}, 180_000)

	test("PC2: the TASK-LEVEL executable qualification requirement is preserved", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-pc2"
		await activated(sessionId, workspace, tempDir("pc2-"))
		const model = getTaskWorkLedgerBinding(sessionId)?.coordinator.model() as unknown as {
			qualificationRequirement?: string
		}
		console.log("[PC2] qualificationRequirement:", model?.qualificationRequirement)
		expect(model?.qualificationRequirement).toBe(TWL_QUALIFICATION_EXECUTABLE_REQUIRED)
	}, 180_000)

	test("PC3: a VALID subject-bound executable verification still settles", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-pc3"
		await activated(sessionId, workspace, tempDir("pc3-"))
		expect(await verify(sessionId, O1)).toMatchObject({ kind: "committed" })
		expect(verified(sessionId, O1)).toBe(true)
		expect(receiptIds(sessionId, O1).some((id) => id.startsWith("executable-evidence:"))).toBe(true)
	}, 180_000)

	test("PC4: completion WITHOUT individual executable obligations is still authorizable", async () => {
		const workspace = makeWorkspace(IMPL_OK)
		const sessionId = "dev02a-c3-pc4"
		// NO task-level executable qualification requirement and NO executable
		// obligations: the host demands no executed evidence at all.
		await activated(sessionId, workspace, tempDir("pc4-"), [], null)
		await openRequest(sessionId, "root")
		expect(
			(
				(await coordinatorOf(sessionId).attestSemanticCompletion({
					itemId: "root",
					attestationId: "pc4-attestation",
					account: "the semantic objective is discharged without any individual executable obligation",
					evidenceRefs: ["impl.js"],
				})) as AnyOutcome
			).kind,
		).toBe("committed")
		const completion = (await coordinatorOf(sessionId).evaluateCompletion()) as AnyOutcome
		console.log("[PC4] completion without executable obligations:", JSON.stringify(completion))
		// REQUIRED: a task that never demanded executable evidence is AUTHORIZED —
		// the kernel decision is `authorize_parent_completion`, not a hold. This
		// one COMMITS, because an authorized terminal state is durable.
		expect(completion.effect?.kind).toBe("authorize_parent_completion")
		expect(completion.kind).toBe("committed")
	}, 180_000)
})
