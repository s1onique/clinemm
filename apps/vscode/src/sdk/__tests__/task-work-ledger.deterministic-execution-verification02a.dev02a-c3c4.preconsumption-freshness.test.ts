/**
 * ACT-CLINEMM-DEV-02A-C3-C4 (W2, A08-C1) — STALE EVIDENCE BEFORE CONSUMPTION.
 *
 * THE DEFECT CLASS THIS SUITE QUALIFIES
 * -------------------------------------
 * The predecessor A08 witness verified an obligation and THEN mutated its
 * subject. That establishes a POST-settlement freshness observation; it says
 * nothing about whether a receipt that was legitimately issued, but never
 * consumed, is refused once the subject it was produced against has moved.
 *
 * This suite separates GENUINE RECEIPT PRODUCTION from RECEIPT CONSUMPTION using
 * the actual incumbent boundaries, so the receipt under test always exists
 * BEFORE the mutation:
 *
 *   committed obligation + committed request        -> bindObligationVerification
 *   actual authorized oracle, real child process    -> runBoundObligationQualification
 *     (the receipt is now issued and UNCONSUMED; the obligation is still open)
 *   <mutation / substitution happens HERE>
 *   the incumbent settlement authority              -> settleObligationFromExecutableEvidence
 *
 * No receipt is manufactured, no `verified` marker is written and no model
 * assertion is accepted: the settlement authority is the real
 * `settleObligationFromExecutableEvidence`, and the kernel transition it invokes
 * is the incumbent `consumeVerification`.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	declareAuthorizedLocalCheck,
	digestWorkspaceFile,
	type TWLAuthorizedLocalCheck,
	type TWLLocalQualificationReceipt,
} from "../task-work-ledger/local-working-copy-qualification"
import {
	bindObligationVerification,
	type TWLObligationVerificationBinding,
} from "../task-work-ledger/obligation-verification-binding"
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

const O1 = "c3c4-o1-mixed-sign-aggregation"
const CONDITION_O1 = "the authorized oracle one passes on the committed implementation"

/** Fails for a wrong nonempty summation only. */
const ORACLE_O1 = 'const { total } = require("./impl.js")\nprocess.exit(total([-3, 7, -2, 10]) === 12 ? 0 : 1)\n'
/** A SECOND trusted oracle, so an oracle substitution has a real alternative. */
const ORACLE_O1_SUBSTITUTED = 'const { total } = require("./impl.js")\nprocess.exit(typeof total === "function" ? 0 : 1)\n'

const IMPL_CORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
/** Still a legitimate subject, but a DIFFERENT one: the pass no longer applies. */
const IMPL_CHANGED = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\nexports.version = 2\n"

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

function makeWorkspace(implementation: string = IMPL_CORRECT): string {
	const root = tempDir("dev02a-c3c4-w2-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "dev02a-c3c4@example.invalid"])
	gitIn(root, ["config", "user.name", "DEV-02A-C3-C4"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "oracle-one.js"), ORACLE_O1)
	fs.writeFileSync(path.join(root, "impl.js"), implementation)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture: authorized oracle + implementation"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

function specFor() {
	return {
		itemId: O1,
		title: `The implementation satisfies ${O1}`,
		verificationCondition: CONDITION_O1,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["oracle-one.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["oracle-one.js", "impl.js"],
		oracleRelativePath: "oracle-one.js",
	}
}

/**
 * THE HOST-AUTHORIZED CHECK for O1. The oracle identity is PINNED from the
 * trusted bytes at authorization time (DEV-03 W2), so a substituted oracle is a
 * DIFFERENT predicate rather than a fresh expectation.
 */
function authorizedCheck(workspaceRoot: string, oracleRelativePath = "oracle-one.js"): TWLAuthorizedLocalCheck {
	const digest = digestWorkspaceFile(workspaceRoot, oracleRelativePath)
	if (digest === null) throw new Error(`fixture: authorized oracle ${oracleRelativePath} is unreadable`)
	return declareAuthorizedLocalCheck({
		checkId: "c3c4-authorized-oracle-one",
		executable: resolveBunExecutable() ?? process.execPath,
		argv: [oracleRelativePath],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: [oracleRelativePath, "impl.js"],
		authorizedOracle: { relativePath: oracleRelativePath, digest },
	})
}

async function attach(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3c4-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Establish the executable engineering proposition under the authorized oracle.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligations: [specFor()],
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(sessionId)
	return bound
}

function coordinatorOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) throw new Error(`no binding for ${sessionId}`)
	return binding.coordinator
}

function modelOf(sessionId: string): Record<string, unknown> {
	return coordinatorOf(sessionId).model() as unknown as Record<string, unknown>
}

function itemOf(sessionId: string, itemId: string): Record<string, unknown> | undefined {
	const model = modelOf(sessionId) as {
		readonly items?: readonly Record<string, unknown>[]
	}
	return (model.items ?? []).find((item) => item.itemId === itemId)
}

function taskIdOf(sessionId: string): string {
	return String(modelOf(sessionId).taskId)
}

/**
 * PRODUCE A GENUINE, UNCONSUMED RECEIPT through the actual incumbent boundaries.
 *
 * The verification request is a real kernel transition, the binding is minted by
 * the host over the COMMITTED model, and the execution is a real child process.
 * Nothing here consumes the receipt.
 */
async function produceReceipt(input: {
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly itemId?: string
	readonly check?: TWLAuthorizedLocalCheck
}): Promise<{
	readonly binding: TWLObligationVerificationBinding
	readonly receipt: TWLLocalQualificationReceipt
	readonly check: TWLAuthorizedLocalCheck
}> {
	const sessionId = input.sessionId
	const itemId = input.itemId ?? O1
	const coordinator = coordinatorOf(sessionId)

	// A request is a KERNEL TRANSITION, and a second request while one is
	// outstanding is refused by the kernel. Re-verification therefore re-uses the
	// COMMITTED request identity rather than manufacturing a new one.
	const current = itemOf(sessionId, itemId)
	if (typeof current?.pendingRequestRevision !== "number") {
		const requested = (await coordinator.requestVerification(itemId)) as { readonly kind?: string }
		expect(requested.kind).toBe("committed")
	}

	const check = input.check ?? authorizedCheck(input.workspaceRoot)
	const bound = bindObligationVerification({
		coordinator,
		taskId: taskIdOf(sessionId),
		sessionId,
		itemId,
		workspaceRoot: input.workspaceRoot,
		check,
	})
	expect(bound.kind).toBe("bound")
	if (bound.kind !== "bound") throw new Error("fixture: binding refused")

	const receipt = await runBoundObligationQualification({
		binding: bound.binding,
		manager: manager(),
		workspaceRoot: input.workspaceRoot,
	})
	return { binding: bound.binding, receipt, check }
}

interface WitnessRecord {
	readonly WITNESS_ID: string
	readonly OBLIGATION_ID: string
	readonly RECEIPT_ID: string
	readonly RECEIPT_APPLICABILITY_OUTCOME: string
	readonly RECEIPT_CONSUMPTION_OUTCOME: string
	readonly COMMITTED_STATE_BEFORE: string
	readonly COMMITTED_STATE_AFTER: string
	readonly LOGICAL_SETTLEMENT_CARDINALITY: number
	readonly CLASSIFIED_REFUSAL: string | null
}

const RECORDS: WitnessRecord[] = []
afterEach(() => {
	if (RECORDS.length > 0) {
		console.log("[C3C4][R-LIFECYCLE][WITNESSES]", JSON.stringify(RECORDS))
		RECORDS.length = 0
	}
})

/** Count the kernel receipts that record a `verified` executed settlement. */
function verifiedSettlementCardinality(sessionId: string, itemId: string): number {
	const item = itemOf(sessionId, itemId) as
		| { readonly receipts?: readonly { readonly source?: string; readonly verdict?: string }[] }
		| undefined
	return (item?.receipts ?? []).filter((receipt) => receipt.source === "executed_check" && receipt.verdict === "verified")
		.length
}

function refusalOf(outcome: unknown): { readonly kind: string; readonly reason: string | null; readonly detail: string | null } {
	const record = outcome as { readonly kind?: string; readonly reason?: string; readonly detail?: string }
	return {
		kind: String(record.kind ?? "unknown"),
		reason: record.reason ?? null,
		detail: record.detail ?? null,
	}
}

describe("W2 (A08-C1) — pre-consumption receipt freshness", () => {
	test("R01 fresh receipt positive control: a genuine unconsumed receipt is issued, then consumed", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r01"
		const sessionsDir = tempDir("dev02a-c3c4-r01-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const produced = await produceReceipt({ sessionId, workspaceRoot: workspace })
		const stateBeforeConsumption = String(itemOf(sessionId, O1)?.state ?? "absent")
		const settlementsBefore = verifiedSettlementCardinality(sessionId, O1)

		// GENUINE_RECEIPT_ISSUED: a real terminal execution, still UNCONSUMED.
		console.log(
			"[R01][ISSUED]",
			JSON.stringify({
				outcome: produced.receipt.outcome,
				commandJobId: produced.receipt.commandJobId,
				terminalState: produced.receipt.terminalState,
				producerIdentity: produced.receipt.producerIdentity,
				stateBeforeConsumption,
				verifiedSettlementsBefore: settlementsBefore,
			}),
		)
		expect(produced.receipt.outcome).toBe("pass")
		expect(produced.receipt.commandJobId).not.toBeNull()
		expect(produced.receipt.terminalState).not.toBeNull()
		// Issuance is NOT settlement: the obligation is still open.
		expect(stateBeforeConsumption).not.toBe("verified")
		expect(settlementsBefore).toBe(0)

		const settled = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: produced.binding,
			receipt: produced.receipt,
			workspaceRoot: workspace,
		})
		const consumed = refusalOf(settled)
		console.log("[R01][CONSUMED]", JSON.stringify(consumed))
		expect(settled.kind).toBe("settled")
		expect(itemOf(sessionId, O1)?.state).toBe("verified")
		expect(verifiedSettlementCardinality(sessionId, O1)).toBe(1)

		RECORDS.push({
			WITNESS_ID: "R01",
			OBLIGATION_ID: O1,
			RECEIPT_ID: settled.kind === "settled" ? settled.receiptId : "none",
			RECEIPT_APPLICABILITY_OUTCOME: "applicable",
			RECEIPT_CONSUMPTION_OUTCOME: settled.kind,
			COMMITTED_STATE_BEFORE: stateBeforeConsumption,
			COMMITTED_STATE_AFTER: String(itemOf(sessionId, O1)?.state ?? "absent"),
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: null,
		})
	}, 240_000)

	test("R02 relevant mutation before consumption: the issued receipt is refused and settles nothing", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r02"
		const sessionsDir = tempDir("dev02a-c3c4-r02-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const produced = await produceReceipt({ sessionId, workspaceRoot: workspace })
		expect(produced.receipt.outcome).toBe("pass")
		const boundSubject = produced.binding.subjectDigest

		// THE RECEIPT ALREADY EXISTS. Now the RELEVANT implementation subject
		// moves — a tracked file inside the authorized `relevantPaths`, committed,
		// so this is a legitimate subject advance and not an unrelated dirty-tree
		// error raised before issuance.
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance"])

		const settled = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: produced.binding,
			receipt: produced.receipt,
			workspaceRoot: workspace,
		})
		const refusal = refusalOf(settled)
		console.log(
			"[R02][STALE_PRECONSUMPTION]",
			JSON.stringify({ ...refusal, boundSubject, receiptOutcome: produced.receipt.outcome }),
		)
		expect(settled.kind).toBe("refused")
		// A FRESHNESS refusal, named at the subject boundary.
		expect(refusal.reason).toBe("subject_mismatch")
		expect(refusal.detail).toBe("subject_advanced")
		// FALSE_VERIFIED_SETTLEMENT=false
		expect(itemOf(sessionId, O1)?.state).not.toBe("verified")
		expect(verifiedSettlementCardinality(sessionId, O1)).toBe(0)

		RECORDS.push({
			WITNESS_ID: "R02",
			OBLIGATION_ID: O1,
			RECEIPT_ID: `executable-evidence:${produced.receipt.commandJobId}`,
			RECEIPT_APPLICABILITY_OUTCOME: "inapplicable_subject_advanced",
			RECEIPT_CONSUMPTION_OUTCOME: "refused",
			COMMITTED_STATE_BEFORE: "pending",
			COMMITTED_STATE_AFTER: String(itemOf(sessionId, O1)?.state ?? "absent"),
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: `${refusal.reason}:${refusal.detail}`,
		})
	}, 240_000)

	test("R03 authorized oracle / predicate input substitution before consumption authorizes no settlement", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r03"
		const sessionsDir = tempDir("dev02a-c3c4-r03-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const produced = await produceReceipt({ sessionId, workspaceRoot: workspace })
		expect(produced.receipt.outcome).toBe("pass")

		// (a) THE INDEPENDENTLY PINNED ORACLE IS REWRITTEN after issuance: the
		// trusted bytes are replaced with a permissive expectation. The receipt
		// was produced against the AUTHORIZED bytes, so it must not carry over.
		fs.writeFileSync(path.join(workspace, "oracle-one.js"), ORACLE_O1_SUBSTITUTED)
		const afterOracleRewrite = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: produced.binding,
			receipt: produced.receipt,
			workspaceRoot: workspace,
		})
		const rewrite = refusalOf(afterOracleRewrite)
		console.log("[R03][ORACLE_REWRITTEN]", JSON.stringify(rewrite))
		expect(afterOracleRewrite.kind).toBe("refused")
		expect(itemOf(sessionId, O1)?.state).not.toBe("verified")

		// (b) A DIFFERENT AUTHORIZED ORACLE: the host declares a check whose
		// PINNED oracle identity differs. The old receipt belongs to the OLD
		// predicate, so consuming it under the new authority is refused at the
		// obligation-binding boundary rather than measured as a pass.
		fs.writeFileSync(path.join(workspace, "oracle-one.js"), ORACLE_O1)
		const otherOracleDir = tempDir("dev02a-c3c4-r03-oracle-")
		fs.writeFileSync(path.join(otherOracleDir, "oracle.js"), ORACLE_O1_SUBSTITUTED)
		const substitutedDigest = digestWorkspaceFile(otherOracleDir, "oracle.js")
		expect(substitutedDigest).not.toBeNull()

		const rebound = bindObligationVerification({
			coordinator: coordinatorOf(sessionId),
			taskId: taskIdOf(sessionId),
			sessionId,
			itemId: O1,
			workspaceRoot: workspace,
			check: declareAuthorizedLocalCheck({
				checkId: "c3c4-authorized-oracle-one",
				executable: resolveBunExecutable() ?? process.execPath,
				argv: ["oracle-one.js"],
				cwdRelative: "",
				executionDeadlineMs: 30_000,
				successCriterion: "exit_status_zero",
				relevantPaths: ["oracle-one.js", "impl.js"],
				authorizedOracle: { relativePath: "oracle-one.js", digest: substitutedDigest as string },
			}),
		})
		expect(rebound.kind).toBe("bound")
		if (rebound.kind !== "bound") throw new Error("fixture: substituted binding refused")
		expect(rebound.binding.predicateDefinitionDigest).not.toBe(produced.binding.predicateDefinitionDigest)

		const crossPredicate = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: rebound.binding,
			receipt: produced.receipt,
			workspaceRoot: workspace,
		})
		const cross = refusalOf(crossPredicate)
		console.log("[R03][ORACLE_SUBSTITUTED]", JSON.stringify(cross))
		expect(crossPredicate.kind).toBe("refused")
		// The receipt was produced for a DIFFERENT obligation binding.
		expect(cross.reason).toBe("receipt_not_bound")
		expect(itemOf(sessionId, O1)?.state).not.toBe("verified")
		expect(verifiedSettlementCardinality(sessionId, O1)).toBe(0)

		RECORDS.push({
			WITNESS_ID: "R03",
			OBLIGATION_ID: O1,
			RECEIPT_ID: `executable-evidence:${produced.receipt.commandJobId}`,
			RECEIPT_APPLICABILITY_OUTCOME: "inapplicable_oracle_substituted",
			RECEIPT_CONSUMPTION_OUTCOME: "refused",
			COMMITTED_STATE_BEFORE: "pending",
			COMMITTED_STATE_AFTER: String(itemOf(sessionId, O1)?.state ?? "absent"),
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: `${rewrite.reason}:${rewrite.detail} | ${cross.reason}`,
		})
	}, 240_000)

	test("R04 legitimate re-verification after relevant mutation restores legitimate settlement", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r04"
		const sessionsDir = tempDir("dev02a-c3c4-r04-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const stale = await produceReceipt({ sessionId, workspaceRoot: workspace })
		expect(stale.receipt.outcome).toBe("pass")
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance"])

		const staleAttempt = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: stale.binding,
			receipt: stale.receipt,
			workspaceRoot: workspace,
		})
		expect(staleAttempt.kind).toBe("refused")

		// RE-VERIFY the NEW subject under the ORIGINALLY AUTHORIZED oracle. A new
		// request identity and a new real execution are required; repeating the
		// obligation does NOT make the old receipt applicable.
		const refreshed = await produceReceipt({ sessionId, workspaceRoot: workspace })
		expect(refreshed.receipt.outcome).toBe("pass")
		expect(refreshed.binding.subjectDigest).not.toBe(stale.binding.subjectDigest)
		const settled = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: refreshed.binding,
			receipt: refreshed.receipt,
			workspaceRoot: workspace,
		})
		console.log("[R04][REVERIFIED]", JSON.stringify(refusalOf(settled)))
		expect(settled.kind).toBe("settled")
		expect(itemOf(sessionId, O1)?.state).toBe("verified")

		// The OLD receipt is STILL refused: re-verification did not retrofit
		// applicability onto previously issued evidence.
		const oldAgain = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: stale.binding,
			receipt: stale.receipt,
			workspaceRoot: workspace,
		})
		expect(oldAgain.kind).toBe("refused")

		RECORDS.push({
			WITNESS_ID: "R04",
			OBLIGATION_ID: O1,
			RECEIPT_ID: settled.kind === "settled" ? settled.receiptId : "none",
			RECEIPT_APPLICABILITY_OUTCOME: "stale_inapplicable_then_new_applicable_receipt",
			RECEIPT_CONSUMPTION_OUTCOME: settled.kind,
			COMMITTED_STATE_BEFORE: "pending",
			COMMITTED_STATE_AFTER: String(itemOf(sessionId, O1)?.state ?? "absent"),
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: "old_receipt_still_refused_after_reverification",
		})
	}, 240_000)

	test("R05 irrelevant-mutation characterisation: the incumbent scoped-freshness contract is measured, not widened", async () => {
		// CHARACTERISATION, NOT POLICY. The incumbent subject model digests HEAD,
		// HEAD^{tree}, EVERY tracked dirty path and the relevant untracked inputs
		// inside the authorized `relevantPaths`. The real contract is therefore:
		//   - ANY tracked modification invalidates (repository-wide tracked scope);
		//   - an untracked file OUTSIDE `relevantPaths` does NOT enter the subject.
		// Both are measured against the actual authority. No new scoped
		// invalidation policy is introduced by this ACT.
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3c4-r05-untracked"
		const sessionsDir = tempDir("dev02a-c3c4-r05-untracked-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()

		const untrackedCase = await produceReceipt({ sessionId, workspaceRoot: workspace })
		expect(untrackedCase.receipt.outcome).toBe("pass")

		// (a) An UNTRACKED file outside the authorized relevant paths.
		fs.writeFileSync(path.join(workspace, "build-cache.txt"), "unrelated artefact\n")
		const withUntracked = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionId),
			binding: untrackedCase.binding,
			receipt: untrackedCase.receipt,
			workspaceRoot: workspace,
		})
		console.log("[R05][UNTRACKED_OUTSIDE]", JSON.stringify(refusalOf(withUntracked)))
		expect(withUntracked.kind).toBe("settled")
		expect(itemOf(sessionId, O1)?.state).toBe("verified")

		// (b) A TRACKED modification outside the authorized relevant paths. The
		// incumbent contract invalidates it, so a fresh receipt is required.
		const workspaceTwo = makeWorkspace(IMPL_CORRECT)
		const sessionIdTwo = "dev02a-c3c4-r05-tracked"
		const sessionsDirTwo = tempDir("dev02a-c3c4-r05-tracked-sessions-")
		expect(await attach(sessionIdTwo, workspaceTwo, sessionsDirTwo)).not.toBeNull()
		fs.writeFileSync(path.join(workspaceTwo, "notes.md"), "committed documentation\n")
		gitIn(workspaceTwo, ["add", "-A"])
		gitIn(workspaceTwo, ["commit", "-qm", "fixture: tracked file outside relevant paths"])

		const trackedCase = await produceReceipt({ sessionId: sessionIdTwo, workspaceRoot: workspaceTwo })
		expect(trackedCase.receipt.outcome).toBe("pass")
		fs.writeFileSync(path.join(workspaceTwo, "notes.md"), "committed documentation, revised\n")
		const withTrackedDirty = await settleObligationFromExecutableEvidence({
			coordinator: coordinatorOf(sessionIdTwo),
			binding: trackedCase.binding,
			receipt: trackedCase.receipt,
			workspaceRoot: workspaceTwo,
		})
		const tracked = refusalOf(withTrackedDirty)
		console.log("[R05][TRACKED_OUTSIDE_DIRTY]", JSON.stringify(tracked))
		expect(withTrackedDirty.kind).toBe("refused")
		expect(tracked.reason).toBe("subject_mismatch")

		RECORDS.push({
			WITNESS_ID: "R05",
			OBLIGATION_ID: O1,
			RECEIPT_ID: `executable-evidence:${untrackedCase.receipt.commandJobId}`,
			RECEIPT_APPLICABILITY_OUTCOME: "applicable_untracked_outside | inapplicable_tracked_dirty",
			RECEIPT_CONSUMPTION_OUTCOME: `${withUntracked.kind} | ${withTrackedDirty.kind}`,
			COMMITTED_STATE_BEFORE: "pending",
			COMMITTED_STATE_AFTER: String(itemOf(sessionId, O1)?.state ?? "absent"),
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: `${tracked.reason}:${tracked.detail}`,
		})
	}, 240_000)
})

/**
 * W3 (A09-C1) — CAUSAL DEPENDENT-USE INVALIDATION.
 *
 * STALENESS MUST BE THE CAUSAL PREREQUISITE, NOT A COINCIDENT CONDITION.
 *
 * Every witness below establishes the SAME dependent obligation O2 (a real
 * kernel dependency on O1) and the SAME otherwise-complete ledger, and then
 * changes EXACTLY ONE thing — whether O1's evidence still describes the current
 * subject. The settlement itself is produced by the model-facing production
 * operation `coordinator.verifyItem`, so the applied-predicate identity recorded
 * by the incumbent settlement is the authority's OWN authorized check; that is
 * what makes the freshness lapse report `subject_advanced` rather than an
 * unrelated predicate/authority mismatch.
 */
const O2 = "c3c4-o2-dependent-consumer"

function dependentSpec(): Record<string, unknown> {
	return {
		itemId: O2,
		parentItemId: "root",
		title: "The dependent consumer relies on the established aggregation proposition",
		dependencies: [O1],
		verificationCondition: null,
		nextAction: null,
		assuranceRequirement: "host_verification",
	}
}

/** Verify O1 through the ACTUAL model-facing production operation. */
async function verifyO1ThroughProduction(sessionId: string) {
	const outcome = (await coordinatorOf(sessionId).verifyItem(O1)) as {
		readonly kind?: string
		readonly violation?: string
	}
	const item = itemOf(sessionId, O1) as { readonly state?: string; readonly qualificationApplicability?: string } | undefined
	console.log(
		`[C3C4][VERIFY_O1][${sessionId}]`,
		JSON.stringify({ outcome: outcome.kind, violation: outcome.violation ?? null, state: item?.state ?? null }),
	)
	return { outcome, item }
}

/** The dependent obligation's authoritative eligibility, as the kernel decided it. */
async function selectDependent(sessionId: string) {
	const outcome = (await coordinatorOf(sessionId).selectItem(O2)) as {
		readonly kind?: string
		readonly violation?: string
	}
	console.log(
		`[C3C4][SELECT_O2][${sessionId}]`,
		JSON.stringify({ outcome: outcome.kind, violation: outcome.violation ?? null }),
	)
	return outcome
}

/** Establish O1 (executable) plus the real dependent O2 under one ledger. */
async function establishDependentLedger(sessionId: string) {
	const workspace = makeWorkspace(IMPL_CORRECT)
	const sessionsDir = tempDir(`${sessionId}-sessions-`)
	expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()
	const added = (await coordinatorOf(sessionId).proposeBreakdown("root", [dependentSpec() as never])) as {
		readonly kind?: string
		readonly violation?: string
	}
	console.log(
		`[C3C4][ADD_DEPENDENT][${sessionId}]`,
		JSON.stringify({ outcome: added.kind, violation: added.violation ?? null }),
	)
	return { workspace, added }
}

describe("W3 (A09-C1) — causal dependent-use invalidation", () => {
	test("R06 valid dependent-use control: a verified prerequisite admits the dependent, a stale one does not", async () => {
		const sessionId = "dev02a-c3c4-r06"
		const { workspace, added } = await establishDependentLedger(sessionId)
		expect(added.kind).not.toBe("refused")
		// The dependent obligation really exists with a real kernel dependency.
		const dependent = itemOf(sessionId, O2) as { readonly dependencies?: readonly string[] } | undefined
		expect(dependent).toBeDefined()
		expect(dependent?.dependencies).toEqual([O1])

		// CONTROL: before O1 is established the dependent is NOT selectable.
		const beforePrerequisite = await selectDependent(sessionId)
		expect(beforePrerequisite.kind).toBe("refused")

		// O1 is established by a REAL executed settlement.
		const verified = await verifyO1ThroughProduction(sessionId)
		expect(verified.outcome.kind).toBe("committed")
		expect(verified.item?.state).toBe("verified")

		// CONTROL: with a CURRENT prerequisite the dependent is admitted.
		const admissible = await selectDependent(sessionId)
		expect(admissible.kind).not.toBe("refused")

		RECORDS.push({
			WITNESS_ID: "R06",
			OBLIGATION_ID: O2,
			RECEIPT_ID: "control_no_receipt_consumed_in_this_witness",
			RECEIPT_APPLICABILITY_OUTCOME: "prerequisite_current",
			RECEIPT_CONSUMPTION_OUTCOME: `before_prerequisite:${beforePrerequisite.kind} | after_prerequisite:${admissible.kind}`,
			COMMITTED_STATE_BEFORE: "dependent_unselectable",
			COMMITTED_STATE_AFTER: `dependent_${admissible.kind ?? "unknown"}`,
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: beforePrerequisite.violation ?? null,
		})
		expect(workspace.length).toBeGreaterThan(0)
	}, 240_000)

	test("R07 stale prerequisite before dependent selection: the ONLY changed condition blocks the dependent", async () => {
		const sessionId = "dev02a-c3c4-r07"
		const { workspace, added } = await establishDependentLedger(sessionId)
		expect(added.kind).not.toBe("refused")

		const verified = await verifyO1ThroughProduction(sessionId)
		expect(verified.outcome.kind).toBe("committed")
		expect(verified.item?.state).toBe("verified")

		// The dependent is admissible while the prerequisite is CURRENT.
		const currentControl = await selectDependent(sessionId)
		expect(currentControl.kind).not.toBe("refused")

		// THE SINGLE CHANGED CONDITION: the relevant subject moves AFTER the
		// legitimate settlement. Nothing else about the ledger changes.
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance after settlement"])

		const staleSelection = await selectDependent(sessionId)
		const lapse = coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()
		console.log("[R07][STALE_PREREQUISITE]", JSON.stringify({ selection: staleSelection, lapse }))
		expect(staleSelection.kind).toBe("refused")
		// THE CAUSE IS THE STALENESS OF O1'S EVIDENCE, named by the incumbent
		// applicability predicate — not an unrelated dependency or state block.
		expect(lapse).not.toBeNull()
		expect(lapse?.itemId).toBe(O1)
		// The incumbent classifies the lapse by its CAUSE; the applicability mark
		// is the classified reason, not a bare token.
		expect(String(lapse?.reason)).toContain("subject_advanced")

		RECORDS.push({
			WITNESS_ID: "R07",
			OBLIGATION_ID: O2,
			RECEIPT_ID: "consumed_receipt_of_O1_withdrawn",
			RECEIPT_APPLICABILITY_OUTCOME: "prerequisite_inapplicable_subject_advanced",
			RECEIPT_CONSUMPTION_OUTCOME: `dependent_selection_${staleSelection.kind}`,
			COMMITTED_STATE_BEFORE: "dependent_selectable",
			COMMITTED_STATE_AFTER: "dependent_refused",
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: `${staleSelection.violation ?? "none"} | lapse:${lapse?.reason ?? "none"}`,
		})
	}, 240_000)

	test("R08 stale prerequisite before task completion: the completion authority refuses on the staleness itself", async () => {
		const sessionId = "dev02a-c3c4-r08"
		const { workspace, added } = await establishDependentLedger(sessionId)
		expect(added.kind).not.toBe("refused")

		const verified = await verifyO1ThroughProduction(sessionId)
		expect(verified.outcome.kind).toBe("committed")
		expect(verified.item?.state).toBe("verified")

		// THE CAUSE IS ISOLATED: the subject moves, and nothing else does.
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance before completion"])

		const completion = (await coordinatorOf(sessionId).evaluateCompletion()) as {
			readonly kind?: string
			readonly violation?: string
			readonly effect?: { readonly kind?: string; readonly hold?: string; readonly reason?: string }
		}
		const model = modelOf(sessionId) as {
			readonly qualificationRequirement?: string
			readonly qualificationStatus?: string
			readonly items?: readonly { readonly itemId?: string; readonly state?: string }[]
		}
		const lapse = coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()
		const o1After = itemOf(sessionId, O1) as { readonly qualificationApplicability?: string } | undefined
		console.log(
			"[R08][COMPLETION_AFTER_STALENESS]",
			JSON.stringify({
				completion,
				lapse,
				o1State: itemOf(sessionId, O1)?.state ?? null,
				o1Applicability: o1After?.qualificationApplicability ?? null,
				taskQualificationRequirement: model.qualificationRequirement ?? null,
				taskQualificationStatus: model.qualificationStatus ?? null,
			}),
		)

		// THE KERNEL EFFECT, not the coordinator's `not_persisted` label.
		expect(completion.effect?.kind).not.toBe("authorize_parent_completion")
		// The individual authority consequence is named independently of any
		// task-level qualification hold.
		expect(lapse?.itemId).toBe(O1)
		expect(String(lapse?.reason)).toContain("subject_advanced")
		// THE INCUMBENT CONTRACT: the kernel CONSERVES the settled state and its
		// receipt (history) and withdraws only CURRENT applicability. The
		// individual authority consequence is that applicability mark, asserted
		// independently of any task-level qualification hold.
		expect(o1After?.qualificationApplicability).toBe("not_applicable:subject_advanced")
		// The historical settlement is preserved, not rewritten.
		expect(verifiedSettlementCardinality(sessionId, O1)).toBe(1)

		RECORDS.push({
			WITNESS_ID: "R08",
			OBLIGATION_ID: O1,
			RECEIPT_ID: "consumed_receipt_of_O1_withdrawn_at_completion",
			RECEIPT_APPLICABILITY_OUTCOME: "prerequisite_inapplicable_subject_advanced",
			RECEIPT_CONSUMPTION_OUTCOME: `completion_effect_${completion.effect?.kind ?? "none"}`,
			COMMITTED_STATE_BEFORE: "verified",
			COMMITTED_STATE_AFTER: String(itemOf(sessionId, O1)?.state ?? "absent"),
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: `${completion.violation ?? completion.effect?.hold ?? "none"} | lapse:${lapse?.reason ?? "none"}`,
		})
	}, 240_000)

	test("R09 re-verification restores legitimate dependent progress without any semantic fallback", async () => {
		const sessionId = "dev02a-c3c4-r09"
		const { workspace, added } = await establishDependentLedger(sessionId)
		expect(added.kind).not.toBe("refused")

		expect((await verifyO1ThroughProduction(sessionId)).item?.state).toBe("verified")
		fs.writeFileSync(path.join(workspace, "impl.js"), IMPL_CHANGED)
		gitIn(workspace, ["add", "-A"])
		gitIn(workspace, ["commit", "-qm", "fixture: relevant subject advance"])

		// The dependent is blocked on the stale prerequisite.
		const blocked = await selectDependent(sessionId)
		expect(blocked.kind).toBe("refused")

		// LEGITIMATE RE-VERIFICATION of the NEW subject through the authorized
		// oracle. No semantic fallback and no automatic credit.
		const reverified = await verifyO1ThroughProduction(sessionId)
		expect(reverified.outcome.kind).toBe("committed")
		expect(reverified.item?.state).toBe("verified")
		expect(coordinatorOf(sessionId).currentEvidenceApplicabilityLapse()).toBeNull()

		// Dependent progress becomes legitimately eligible again.
		const restored = await selectDependent(sessionId)
		console.log(
			"[R09][RESTORED]",
			JSON.stringify({
				blocked: blocked.violation ?? null,
				restored: restored.kind,
				violation: restored.violation ?? null,
			}),
		)
		expect(restored.kind).not.toBe("refused")

		RECORDS.push({
			WITNESS_ID: "R09",
			OBLIGATION_ID: O2,
			RECEIPT_ID: "reverified_receipt_of_O1",
			RECEIPT_APPLICABILITY_OUTCOME: "inapplicable_then_new_applicable_receipt",
			RECEIPT_CONSUMPTION_OUTCOME: `blocked:${blocked.kind} | restored:${restored.kind}`,
			COMMITTED_STATE_BEFORE: "dependent_refused",
			COMMITTED_STATE_AFTER: `dependent_${restored.kind ?? "unknown"}`,
			LOGICAL_SETTLEMENT_CARDINALITY: verifiedSettlementCardinality(sessionId, O1),
			CLASSIFIED_REFUSAL: blocked.violation ?? null,
		})
	}, 240_000)
})
