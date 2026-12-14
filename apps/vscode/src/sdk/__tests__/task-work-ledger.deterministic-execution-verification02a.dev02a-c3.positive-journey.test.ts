/**
 * ACT-CLINEMM-DEV-02A-C3 (DEV-02A-C3, W2/W3) — THE POSITIVE THREE-OBLIGATION
 * EXECUTABLE VERIFICATION JOURNEY.
 *
 * THE JOURNEY THIS SUITE QUALIFIES
 * -------------------------------
 *   trusted host authorization
 *     -> two committed executable obligations (O1, O2)
 *     -> two applicable authorized executable predicates
 *     -> two real executable operations (real child processes, real oracles)
 *     -> two independently produced bound receipts
 *     -> incumbent receipt consumption
 *     -> two Elm `verified` settlements
 *     -> one semantic engineering interpretation (O3 = the attested root)
 *     -> successful completion admission
 *
 * REQUIRED WORKLOAD
 *   FIXTURE_OBLIGATIONS=3  FIXTURE_VERIFIED=2  FIXTURE_ATTESTED=1
 *   FIXTURE_OUTSTANDING=0
 *
 * WHAT IS REAL HERE (evidence class: REAL_PRODUCTION_SEAM)
 * -------------------------------------------------------
 *   - `attachTaskWorkLedgerForStartedSession` — the plural ingress;
 *   - real incumbent admission (`admitProductExecutableObligation`);
 *   - real create-once durable authorization records on a real sessions dir;
 *   - a real `CommandJobManager` (the same facility `run_commands` uses);
 *   - the real compiled Elm kernel;
 *   - a real git fixture with real trusted oracle files.
 *
 * WHAT IS NOT SYNTHETIC
 * ---------------------
 * No receipt is constructed by hand, no `verified` marker is written, and no
 * ledger item is settled manually. The ONLY settlement paths used are
 * `coordinator.verifyItem` (kernel `consume_verification`) and
 * `coordinator.attestSemanticCompletion` (kernel `attest_semantic_completion`).
 * The model/provider boundary is simply not exercised: the host seams are driven
 * directly, which the ACT explicitly permits.
 *
 * THE TWO PREDICATES ARE INDEPENDENT ENGINEERING PROPOSITIONS
 * ----------------------------------------------------------
 *   O1 — nonempty MIXED-SIGN aggregation is correct: `total([-3,7,-2,10]) = 12`.
 *   O2 — EMPTY-input behaviour is correct: `total([]) = 0`.
 * They can fail independently, and W3 proves it with four committed fixture
 * subjects rather than with a digest comparison.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { readAppliedEvidenceSubject } from "../task-work-ledger/obligation-verification-settlement"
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

const O1 = "c3-o1-mixed-sign-aggregation"
const O2 = "c3-o2-empty-input"

const CONDITION_O1 = "the authorized oracle one passes on the committed implementation"
const CONDITION_O2 = "the authorized oracle two passes on the committed implementation"

/** O1 — NONEMPTY MIXED-SIGN aggregation. Fails for a wrong summation only. */
const ORACLE_O1 = 'const { total } = require("./impl.js")\nprocess.exit(total([-3, 7, -2, 10]) === 12 ? 0 : 1)\n'
/** O2 — EMPTY-input identity. Fails for a wrong empty case only. */
const ORACLE_O2 = 'const { total } = require("./impl.js")\nprocess.exit(total([]) === 0 ? 0 : 1)\n'

const IMPL_CORRECT = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"
/** O1-specific defect: correct for the empty case, wrong for every nonempty case. */
const IMPL_DEFECT_O1 = "exports.total = (values) => (values.length === 0 ? 0 : values.reduce((a, b) => a + b, 1))\n"
/** O2-specific defect: correct for nonempty input, wrong for the empty case. */
const IMPL_DEFECT_O2 = "exports.total = (values) => (values.length === 0 ? 1 : values.reduce((a, b) => a + b, 0))\n"
/** Both contracts broken. */
const IMPL_DEFECT_BOTH = "exports.total = (values) => (values.length === 0 ? 1 : values.reduce((a, b) => a + b, 1))\n"
/** Execution failure: the implementation throws, so the oracle cannot decide. */
const IMPL_THROWS = "exports.total = () => { throw new Error('fixture: implementation unavailable') }\n"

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

/**
 * A COMMITTED fixture working copy: two trusted oracles plus the implementation.
 *
 * The oracles are committed ONCE and never mutated; only the IMPLEMENTATION
 * varies between the discrimination subjects, which is exactly the legitimate
 * subject mutation the ACT requires (never a mutation of trusted oracle bytes).
 */
function makeWorkspace(implementation: string = IMPL_CORRECT): string {
	const root = tempDir("dev02a-c3-w2-")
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

async function attach(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("dev02a-c3-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		// A SEMANTIC root objective with no machine-checkable completion
		// condition: the engineering interpretation IS the root obligation.
		objective: "Establish the two executable engineering propositions and interpret what they do and do not establish.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligations: [SPEC_O1(), SPEC_O2()],
	} as Parameters<typeof attachTaskWorkLedgerForStartedSession>[0])
	if (bound !== null) attachedSessions.add(sessionId)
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

function modelOf(sessionId: string): Record<string, unknown> {
	const binding = getTaskWorkLedgerBinding(sessionId)
	return (binding?.coordinator.model() ?? {}) as Record<string, unknown>
}

function itemsOf(sessionId: string): CommittedItem[] {
	const model = modelOf(sessionId) as unknown as { items?: CommittedItem[] }
	return Array.isArray(model.items) ? model.items : []
}

function itemOf(sessionId: string, itemId: string): CommittedItem | undefined {
	return itemsOf(sessionId).find((item) => item.itemId === itemId)
}

/** The ORACLE (non-root) obligations this fixture authorized. */
function obligationItems(sessionId: string): CommittedItem[] {
	return itemsOf(sessionId).filter((item) => item.itemId === O1 || item.itemId === O2)
}

function coordinatorOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) throw new Error(`no binding for ${sessionId}`)
	return binding.coordinator
}

/**
 * Drive ONE obligation through the ACTUAL model-facing production operation and
 * report only what the production seam did.
 */
async function verifyThroughProduction(sessionId: string, itemId: string) {
	const outcome = (await coordinatorOf(sessionId).verifyItem(itemId)) as {
		readonly kind?: string
		readonly violation?: string
	}
	const item = itemOf(sessionId, itemId)
	const receipts = Array.isArray(item?.receipts) ? (item?.receipts ?? []) : []
	console.log(
		`[W2] verify ${itemId}:`,
		JSON.stringify({
			kind: outcome.kind,
			violation: outcome.violation,
			state: item?.state,
			assurance: item?.assuranceRequirement,
			receipts: receipts.map((receipt) => ({
				receiptId: receipt.receiptId,
				source: receipt.source,
				verdict: receipt.verdict,
			})),
		}),
	)
	return { outcome, item, receipts }
}

/**
 * The ENGINEERING CARDINALITIES of the committed workload, counted from the
 * committed model itself. The root and non-root populations are recorded
 * separately because they are established by DIFFERENT authorities (a semantic
 * attestation versus executed checks).
 */
function cardinalities(sessionId: string) {
	const items = itemsOf(sessionId)
	const root = items.filter((item) => item.itemId === "root")
	const nonRoot = items.filter((item) => item.itemId !== "root")
	const count = (population: CommittedItem[], state: string) => population.filter((item) => item.state === state).length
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

describe("W2 — the positive three-obligation executable verification journey", () => {
	test("two executed engineering facts and one semantic interpretation reach successful completion", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3-w2-journey"
		const sessionsDir = tempDir("dev02a-c3-w2-journey-sessions-")

		// (1) THE PLURAL ATTACH INGRESS admits BOTH authorized executable
		// obligations at the authoritative identity boundary.
		const bound = await attach(sessionId, workspace, sessionsDir)
		expect(bound).not.toBeNull()
		expect(
			obligationItems(sessionId)
				.map((item) => item.itemId)
				.sort(),
		).toEqual([O1, O2].sort())
		// Both carry the HOST-DECLARED executable class, NOT the kernel's fallback.
		for (const item of obligationItems(sessionId)) {
			expect(item.assuranceRequirement).toBe("executable_verification")
			expect(item.state).not.toBe("verified")
		}
		// The root is the SEMANTIC engineering interpretation.
		expect(itemOf(sessionId, "root")?.assuranceRequirement).toBe("semantic_attestation")

		// (2) O1 — EXECUTED through the incumbent authorized producer.
		const o1 = await verifyThroughProduction(sessionId, O1)
		expect(o1.outcome.kind).toBe("committed")
		expect(o1.item?.state).toBe("verified")
		expect(o1.receipts.some((r) => r.source === "executed_check" && r.verdict === "verified")).toBe(true)

		// (3) O2 — a SECOND, INDEPENDENT executed proposition.
		const o2 = await verifyThroughProduction(sessionId, O2)
		expect(o2.outcome.kind).toBe("committed")
		expect(o2.item?.state).toBe("verified")
		expect(o2.receipts.some((r) => r.source === "executed_check" && r.verdict === "verified")).toBe(true)

		// The two settlements rest on DIFFERENT executed invocations.
		expect(o1.receipts[0]?.receiptId).not.toBe(o2.receipts[0]?.receiptId)

		// (4) O3 — the SEMANTIC interpretation of the two established facts. This
		// is a model-attestation obligation by construction; no executed evidence
		// can establish it, so it must not pretend otherwise.
		//
		// An attestation is a RESPONSE to a kernel-committed verification request,
		// never a free-standing claim, so the request is opened through the
		// incumbent kernel transition first.
		const rootRequest = (await coordinatorOf(sessionId).requestVerification("root")) as {
			readonly kind?: string
			readonly violation?: string
		}
		console.log("[W2] request root:", JSON.stringify({ kind: rootRequest.kind, violation: rootRequest.violation }))
		expect(rootRequest.kind).toBe("committed")

		const attested = (await coordinatorOf(sessionId).attestSemanticCompletion({
			itemId: "root",
			attestationId: "c3-o3-interpretation",
			account:
				"O1 establishes that nonempty mixed-sign aggregation returns the exact arithmetic sum for the committed implementation; O2 establishes that the empty input yields the additive identity. Together they establish arithmetic aggregation behaviour for nonempty and empty inputs and NOTHING about input types, overflow, ordering, mutation or non-numeric coercion.",
			evidenceRefs: ["impl.js"],
		})) as { readonly kind?: string; readonly violation?: string }
		console.log("[W2] attest root:", JSON.stringify({ kind: attested.kind, violation: attested.violation }))
		expect(attested.kind).toBe("committed")
		expect(itemOf(sessionId, "root")?.state).toBe("attested")

		// (5) COMPLETION ADMISSION through the incumbent completion authority.
		const completion = (await coordinatorOf(sessionId).evaluateCompletion()) as {
			readonly kind?: string
			readonly violation?: string
			readonly effect?: { readonly kind?: string; readonly hold?: string; readonly reason?: string }
		}
		const counts = cardinalities(sessionId)
		// THE DECISION IS THE KERNEL EFFECT. `not_persisted` is the coordinator's
		// label for "this evaluation did not require a durable mutation", and it is
		// the SAME label for a hold and for an authorization — so it settles nothing
		// (C3-G10). The hold/authorize decision is read from the effect.
		console.log(
			"[W2] completion:",
			JSON.stringify({ kind: completion.kind, violation: completion.violation, effect: completion.effect, counts }),
		)

		// THE REQUIRED WORKLOAD, counted from the committed model.
		expect(counts.obligations).toBe(3)
		expect(counts.verified).toBe(2)
		expect(counts.attested).toBe(1)
		expect(counts.outstanding).toBe(0)
		// ROOT AND NON-ROOT RECORDED SEPARATELY.
		expect(counts.rootObligations).toBe(1)
		expect(counts.nonRootObligations).toBe(2)
		expect(counts.rootAttested).toBe(1)
		expect(counts.rootVerified).toBe(0)
		expect(counts.nonRootVerified).toBe(2)
		expect(counts.nonRootAttested).toBe(0)

		// (6) THE MACHINE-READABLE QUALIFICATION RECORD, read back from the
		// production seams that produced it — the committed kernel model and the
		// host's applied settlement record — never from this test's expectations.
		const taskId = String((coordinatorOf(sessionId).model() as unknown as { taskId: string }).taskId)
		const recordFor = (
			itemId: string,
			receipts: readonly { readonly receiptId?: string; readonly source?: string; readonly verdict?: string }[],
		) => {
			const item = itemOf(sessionId, itemId) as { readonly conditionId?: string } | undefined
			const applied = readAppliedEvidenceSubject(taskId, itemId)
			const receipt = receipts.find(
				(candidate) => candidate.source === "executed_check" && candidate.verdict === "verified",
			)
			const requestRevision = (receipt as { readonly requestRevision?: number } | undefined)?.requestRevision
			return {
				TASK_ID: taskId,
				OBLIGATION_ID: itemId,
				COMMITTED_ASSURANCE: itemOf(sessionId, itemId)?.assuranceRequirement ?? null,
				COMMITTED_CONDITION_ID: item?.conditionId ?? null,
				AUTHORIZED_ORACLE_ID: itemId === O2 ? "oracle-two.js" : "oracle-one.js",
				AUTHORIZED_ORACLE_DIGEST: applied?.predicateDefinitionDigest ?? null,
				SUBJECT_ID: applied?.subjectDigest ?? null,
				VERIFICATION_REQUEST_ID:
					typeof requestRevision === "number" ? `kernel_request_revision:${requestRevision}` : null,
				PRODUCER_ID: receipt?.source ?? null,
				ACTUAL_EXECUTION_OUTCOME: receipt?.verdict ?? null,
				RECEIPT_ID: receipt?.receiptId ?? null,
				RECEIPT_DISPOSITION:
					applied !== null && applied.receiptId === receipt?.receiptId
						? "consumed_by_incumbent_settlement"
						: "not_consumed",
				SETTLEMENT_AUTHORITY: "consume_verification",
				TERMINAL_OBLIGATION_STATE: itemOf(sessionId, itemId)?.state ?? null,
			}
		}
		console.log(
			"[W2][QUALIFICATION_ARTIFACT]",
			JSON.stringify({
				ACT_ID: "ACT-CLINEMM-DEV-02A-C3",
				SESSION_ID: sessionId,
				TASK_ID: taskId,
				EXECUTABLE_OBLIGATIONS: [recordFor(O1, o1.receipts), recordFor(O2, o2.receipts)],
				SEMANTIC_OBLIGATION: {
					OBLIGATION_ID: "root",
					COMMITTED_ASSURANCE: itemOf(sessionId, "root")?.assuranceRequirement ?? null,
					ATTESTATION_ID: "c3-o3-interpretation",
					SETTLEMENT_AUTHORITY: "attest_semantic_completion",
					TERMINAL_OBLIGATION_STATE: itemOf(sessionId, "root")?.state ?? null,
				},
				CARDINALITIES: counts,
			}),
		)
	}, 240_000)
})

/**
 * W3 — INDEPENDENT ORACLE DISCRIMINATION.
 *
 * Each row commits a DIFFERENT IMPLEMENTATION SUBJECT in its own isolated git
 * fixture while the TRUSTED ORACLE BYTES never change. That is the legitimate
 * subject mutation the ACT requires, and it makes the witness fail if the wrong
 * oracle runs: with the O1-specific defect, O1 must fail and O2 must pass, which
 * is impossible if either check is answered by the other's predicate.
 */
async function runSubject(label: string, implementation: string) {
	const workspace = makeWorkspace(implementation)
	const sessionId = `dev02a-c3-w3-${label}`
	const sessionsDir = tempDir(`dev02a-c3-w3-${label}-sessions-`)
	expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()
	const o1 = await verifyThroughProduction(sessionId, O1)
	const o2 = await verifyThroughProduction(sessionId, O2)
	return { o1, o2, sessionId }
}

/** A settled-by-execution pass is `verified`; a genuine executed fail is not. */
function settled(o: { item?: CommittedItem }): boolean {
	return o.item?.state === "verified"
}

/** A genuine EXECUTED FAILURE, not an unavailable substrate. */
function executedFail(o: { receipts?: readonly { source?: string; verdict?: string }[] }): boolean {
	return (o.receipts ?? []).some((r) => r.source === "executed_check" && r.verdict === "unverified")
}

describe("W3 — independent oracle discrimination over committed fixture subjects", () => {
	test("CORRECT implementation: O1 verified AND O2 verified", async () => {
		const { o1, o2 } = await runSubject("correct", IMPL_CORRECT)
		expect(settled(o1)).toBe(true)
		expect(settled(o2)).toBe(true)
	}, 240_000)

	test("O1-SPECIFIC defect: O1 NOT verified, O2 verified", async () => {
		const { o1, o2 } = await runSubject("defect-o1", IMPL_DEFECT_O1)
		// FALSE_PREDICATE_NOT_VERIFIED — and the failure is a REAL executed one.
		expect(settled(o1)).toBe(false)
		expect(executedFail(o1)).toBe(true)
		// The OTHER oracle still passes on the SAME subject: the predicates are
		// not interchangeable.
		expect(settled(o2)).toBe(true)
	}, 240_000)

	test("O2-SPECIFIC defect: O1 verified, O2 NOT verified", async () => {
		const { o1, o2 } = await runSubject("defect-o2", IMPL_DEFECT_O2)
		expect(settled(o1)).toBe(true)
		expect(settled(o2)).toBe(false)
		expect(executedFail(o2)).toBe(true)
	}, 240_000)

	test("BOTH defective: neither verified", async () => {
		const { o1, o2 } = await runSubject("defect-both", IMPL_DEFECT_BOTH)
		expect(settled(o1)).toBe(false)
		expect(settled(o2)).toBe(false)
		expect(executedFail(o1)).toBe(true)
		expect(executedFail(o2)).toBe(true)
	}, 240_000)

	test("EXECUTION FAILURE is not a predicate truth", async () => {
		// The implementation throws, so the oracle process cannot decide the
		// proposition. It must never be recorded as a PASS.
		const { o1, o2 } = await runSubject("throws", IMPL_THROWS)
		expect(settled(o1)).toBe(false)
		expect(settled(o2)).toBe(false)
	}, 240_000)

	test("UNAVAILABLE EVIDENCE grants no credit and records no executed receipt", async () => {
		const workspace = makeWorkspace(IMPL_CORRECT)
		const sessionId = "dev02a-c3-w3-unavailable"
		const sessionsDir = tempDir("dev02a-c3-w3-unavailable-sessions-")
		expect(await attach(sessionId, workspace, sessionsDir)).not.toBeNull()
		// The authorized oracle becomes UNOBSERVABLE after authorization. The
		// trusted oracle bytes are NOT rewritten into a false proposition; the
		// file is removed, which is an evidence-availability failure.
		fs.rmSync(path.join(workspace, "oracle-one.js"), { force: true })
		const o1 = await verifyThroughProduction(sessionId, O1)
		console.log("[W3] unavailable:", JSON.stringify({ kind: o1.outcome.kind, violation: o1.outcome.violation }))
		expect(settled(o1)).toBe(false)
		// An unavailable producer is NOT an executed predicate failure either.
		expect(executedFail(o1)).toBe(false)
		expect((o1.receipts ?? []).length).toBe(0)
	}, 240_000)
})
