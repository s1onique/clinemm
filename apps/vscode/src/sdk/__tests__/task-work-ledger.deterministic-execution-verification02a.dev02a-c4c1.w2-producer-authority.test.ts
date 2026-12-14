/**
 * ACT-CLINEMM-DEV-02A-C4-C1 (W2) — F70: ACTUAL EXECUTABLE PRODUCER APPLICABILITY.
 *
 * THE QUESTION IS NOT THE LABEL
 * ----------------------------
 * The predecessor control proved only that `host_verification` still round-trips
 * as `host_verification`. The question F70 asks is whether such an obligation
 * can RESOLVE, BIND or INVOKE an executable producer without trusted executable
 * authorization.
 *
 * WHAT WAS MEASURED AT ENTRY
 * -------------------------
 * The C2 dual-label branch in `resolveProductAuthorizedCheck` accepted BOTH
 * `executable_verification` and `host_verification` on the stated premise that
 * "the compiled kernel NORMALIZES the class and persists the item as
 * `host_verification`". Driven against a real kernel-produced committed model, a
 * real capability-bearing check and the real provisioning function, an ORDINARY
 * host-verification obligation resolved a producer:
 *
 *   PROBE_ORDINARY_ASSURANCE   = "host_verification"
 *   PROBE_AUTHORITY_PRESENT    = true
 *   PROBE_CHECK_FOR_ORDINARY   = true          <-- the ENTRY observation
 *
 * That premise is stale in three independent, source-grounded ways: the current
 * kernel PERSISTS the host-declared executable class; the production dispatch
 * (`verifyItem`) enters the executable route only for a committed
 * `executable_verification` item; and the BINDING boundary refuses any other
 * committed class with `assurance_mismatch`. The branch therefore granted no
 * authority but made resolution disagree with dispatch and binding.
 *
 * P04 DISPOSITION: `UNNECESSARY_HISTORICAL_COMPATIBILITY` — the branch is
 * NARROWED to the executable class, so a matching assurance label alone can never
 * resolve an executable producer.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — real attach ingress, real compiled Elm
 * kernel, real `CommandJobManager`, real capability checks, the real durable
 * create-once authorization record, and the real provisioning and binding gates.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED } from "../task-work-ledger/contracts"
import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import { declareAuthorizedLocalCheck, type TWLAuthorizedLocalCheck } from "../task-work-ledger/local-working-copy-qualification"
import { bindObligationVerification } from "../task-work-ledger/obligation-verification-binding"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	productExecutableObligationContractDigest,
	readProductExecutableObligationAuthorizationState,
	recordProductExecutableObligationAuthorization,
} from "../task-work-ledger/product-executable-obligation-selection"
import { provisionProductExecutableVerification } from "../task-work-ledger/product-verification-provisioning"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
} from "../task-work-ledger/session-host"

const LEDGER_SWITCH = "CLINEMM_TASK_WORK_LEDGER"
const ADMISSION_SWITCH = "CLINEMM_TWL_WORK_PLANE_ADMISSION"

const SAVED = {
	ledger: process.env[LEDGER_SWITCH],
	admission: process.env[ADMISSION_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
	clineDir: process.env.CLINE_DIR,
}

const O1 = "c4c1-p01-executable-obligation"
const CONDITION_O1 = "the authorized oracle for O1 passes on the committed implementation"
const ORDINARY_CONDITION = "exists:subject.txt"

const ORACLE =
	'const fs = require("node:fs")\nprocess.exit(fs.readFileSync("subject.txt", "utf8").trim() === "subject-v1" ? 0 : 1)\n'
const IMPL = "exports.total = (values) => values.reduce((a, b) => a + b, 0)\n"

const tempRoots: string[] = []
const managers: CommandJobManager[] = []
const attached = new Set<string>()

beforeEach(() => {
	process.env[LEDGER_SWITCH] = "1"
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[ADMISSION_SWITCH] = "1"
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
		[ADMISSION_SWITCH, SAVED.admission],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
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

function committedWorkspace(): string {
	const root = tempDir("c4c1-w2-workspace-")
	gitIn(root, ["init", "-q"])
	gitIn(root, ["config", "user.email", "c4c1-w2@example.invalid"])
	gitIn(root, ["config", "user.name", "C4-C1 W2"])
	gitIn(root, ["config", "commit.gpgsign", "false"])
	fs.writeFileSync(path.join(root, "check.js"), ORACLE)
	fs.writeFileSync(path.join(root, "subject.txt"), "subject-v1\n")
	fs.writeFileSync(path.join(root, "impl.js"), IMPL)
	gitIn(root, ["add", "-A"])
	gitIn(root, ["commit", "-qm", "fixture"])
	return root
}

function manager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 120_000, maxWaitBudgetMs: 120_000 })
	managers.push(created)
	return created
}

/** A real host capability object for `check.js`, independent of any label. */
function authorizedCheck(checkId: string): TWLAuthorizedLocalCheck {
	return declareAuthorizedLocalCheck({
		checkId,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["check.js"],
		cwdRelative: "",
		executionDeadlineMs: 30_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["subject.txt"],
		authorizedOracle: { relativePath: "check.js", digest: createHash("sha256").update(ORACLE).digest("hex") },
	})
}

function executableSpec() {
	return {
		itemId: O1,
		title: `The implementation satisfies ${O1}`,
		verificationCondition: CONDITION_O1,
		executable: resolveBunExecutable() ?? process.execPath,
		argv: ["check.js"],
		executionDeadlineMs: 30_000,
		relevantPaths: ["check.js", "subject.txt"],
		oracleRelativePath: "check.js",
	}
}

type AttachInput = Parameters<typeof attachTaskWorkLedgerForStartedSession>[0]

async function attachExecutable(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("c4c1-w2-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Establish the executable engineering proposition and interpret it.",
		mode: "act",
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
		executableObligations: [executableSpec()],
	} as AttachInput)
	if (bound !== null) attached.add(sessionId)
	return bound
}

/** A session whose ROOT is a genuine ORDINARY host-verification obligation. */
async function attachOrdinary(sessionId: string, workspace: string, sessionsDir: string) {
	process.env.CLINE_DIR = path.join(tempDir("c4c1-w2-cline-"), ".cline")
	const bound = await attachTaskWorkLedgerForStartedSession({
		sessionId,
		objective: "Establish the ordinary artifact proposition.",
		mode: "act",
		completionCondition: ORDINARY_CONDITION,
		sessionsDir,
		workspaceRoots: [workspace],
		qualificationExecutor: manager(),
		taskQualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
	} as AttachInput)
	if (bound !== null) attached.add(sessionId)
	return bound
}

interface CommittedItem {
	readonly itemId?: string
	readonly state?: string
	readonly assuranceRequirement?: string
	readonly conditionId?: string
	readonly verificationCondition?: string
	readonly receipts?: readonly {
		readonly receiptId?: string
		readonly source?: string
		readonly verdict?: string
	}[]
}

function coordinatorOf(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (binding === undefined) throw new Error(`no binding for ${sessionId}`)
	return binding.coordinator
}

function modelOf(sessionId: string) {
	return coordinatorOf(sessionId).model()
}

function itemOf(sessionId: string, itemId: string): CommittedItem | undefined {
	return (modelOf(sessionId).items as unknown as CommittedItem[]).find((item) => item.itemId === itemId)
}

/** Provision the REAL product authority over a session's OWN committed model. */
function authorityOver(sessionId: string, workspace: string, names: readonly string[]) {
	return provisionProductExecutableVerification({
		sessionId,
		manager: manager(),
		workspaceRoot: workspace,
		authorizedObligations: names.map((itemId) => ({ itemId, check: authorizedCheck(`c4c1-${sessionId}-${itemId}`) })),
		readCommittedModel: () => modelOf(sessionId),
	})
}

describe("P01 — a current AUTHORIZED executable obligation reaches a real receipt and settlement", () => {
	test("the real producer resolves, executes and the kernel settles the obligation", async () => {
		const workspace = committedWorkspace()
		const sessionId = "c4c1-p01-authorized"
		const sessionsDir = tempDir("c4c1-p01-sessions-")
		const bound = await attachExecutable(sessionId, workspace, sessionsDir)
		expect(bound).not.toBeNull()

		// The committed class is the HOST-DECLARED executable class, not a label
		// the kernel normalized on its way to disk.
		const committed = itemOf(sessionId, O1)
		expect(committed?.assuranceRequirement).toBe("executable_verification")

		// RESOLUTION: the label is the executable class and the obligation is NAMED,
		// so the authorized producer is applicable.
		const authority = authorityOver(sessionId, workspace, [O1])
		expect(authority).toBeDefined()
		expect(authority?.checkFor(O1)).not.toBeNull()

		// EXECUTION + SETTLEMENT through the incumbent model-facing operation.
		const outcome = (await coordinatorOf(sessionId).verifyItem(O1)) as {
			readonly kind?: string
			readonly violation?: string
		}
		expect(outcome.kind).toBe("committed")

		const settled = itemOf(sessionId, O1)
		expect(settled?.state).toBe("verified")
		const receipts = Array.isArray(settled?.receipts) ? (settled?.receipts ?? []) : []
		expect(receipts.some((receipt) => receipt.source === "executed_check" && receipt.verdict === "verified")).toBe(true)
	}, 120_000)
})

describe("P02 — an ordinary host-verification obligation acquires NO executable authority", () => {
	test("admitted, resolvable by no producer, no receipt, no executable settlement", async () => {
		const workspace = committedWorkspace()
		const sessionId = "c4c1-p02-ordinary"
		const sessionsDir = tempDir("c4c1-p02-sessions-")
		const bound = await attachOrdinary(sessionId, workspace, sessionsDir)
		expect(bound).not.toBeNull()

		// ORDINARY_HOST_VERIFICATION_ADMITTED=true. This is the production
		// derivation for a machine-checkable authorized condition under an
		// executable-qualification task: the host can decide it, so the host
		// verifies it. It is NOT an executable obligation.
		const root = itemOf(sessionId, "root")
		expect(root?.verificationCondition).toBe(ORDINARY_CONDITION)
		expect(root?.assuranceRequirement).toBe("host_verification")

		// TRUSTED_EXECUTABLE_AUTHORIZATION_PRESENT=false: no durable create-once
		// authorization record exists for this obligation.
		expect(readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)).toMatchObject({
			kind: "absent",
		})

		// No host authorization at all => no authority object, and therefore no
		// producer can resolve.
		const unprovisioned = provisionProductExecutableVerification({
			sessionId,
			manager: manager(),
			workspaceRoot: workspace,
			authorizedObligations: [],
			readCommittedModel: () => modelOf(sessionId),
		})
		expect(unprovisioned).toBeUndefined()

		// EXECUTABLE_PRODUCER_AUTHORITY_GRANTED=false, even when the host names the
		// obligation and supplies a REAL capability check: a matching assurance
		// label alone can never resolve an executable producer.
		const named = authorityOver(sessionId, workspace, ["root"])
		expect(named?.checkFor("root") ?? null).toBeNull()

		// UNAUTHORIZED_EXECUTABLE_RECEIPT_ISSUED=false: the ordinary route decides
		// this item, and it never issues an executed-check receipt.
		const outcome = (await coordinatorOf(sessionId).verifyItem("root")) as { readonly kind?: string }
		expect(outcome.kind).toBe("committed")
		const settled = itemOf(sessionId, "root")
		const receipts = Array.isArray(settled?.receipts) ? (settled?.receipts ?? []) : []
		expect(receipts.some((receipt) => receipt.source === "executed_check")).toBe(false)
		// FALSE_EXECUTABLE_SETTLEMENT=false: no executed evidence exists, so any
		// settlement here is an ordinary host observation — never an executable one.
		expect(receipts.every((receipt) => receipt.source !== "executed_check")).toBe(true)
	}, 120_000)

	test("the BINDING boundary refuses the same ordinary obligation with a real outstanding request", async () => {
		// A binding only reaches the ASSURANCE discriminator once a request is
		// committed (an absent request is refused earlier, for an unrelated
		// reason), so this arm opens the request through the incumbent kernel
		// transition and then presents the real capability check.
		const workspace = committedWorkspace()
		const sessionId = "c4c1-p02-binding-arm"
		await attachOrdinary(sessionId, workspace, tempDir("c4c1-p02-binding-sessions-"))
		const requested = (await coordinatorOf(sessionId).requestVerification("root")) as { readonly kind?: string }
		expect(requested.kind).toBe("committed")

		const bindingOutcome = bindObligationVerification({
			coordinator: coordinatorOf(sessionId),
			taskId: modelOf(sessionId).taskId,
			sessionId,
			itemId: "root",
			workspaceRoot: workspace,
			check: authorizedCheck("c4c1-p02-binding-check"),
		})
		expect(bindingOutcome).toMatchObject({ kind: "refused", reason: "assurance_mismatch" })
	}, 120_000)
})

describe("P03 — no supported historical case carries the dual label with executable authority", () => {
	test("an independently established executable authorization does NOT rescue a host_verification class", async () => {
		const workspace = committedWorkspace()
		const sessionId = "c4c1-p03-legacy-shape"
		const sessionsDir = tempDir("c4c1-p03-sessions-")
		const bound = await attachOrdinary(sessionId, workspace, sessionsDir)
		expect(bound).not.toBeNull()
		expect(itemOf(sessionId, "root")?.assuranceRequirement).toBe("host_verification")

		// Establish the executable authorization INDEPENDENTLY of the assurance
		// label: the incumbent durable create-once record, written by the real
		// writer from a real admission of this obligation's own trusted oracle.
		const admitted = admitProductExecutableObligation({
			spec: {
				itemId: "root",
				title: "The ordinary obligation",
				verificationCondition: ORDINARY_CONDITION,
				executable: resolveBunExecutable() ?? process.execPath,
				argv: ["check.js"],
				executionDeadlineMs: 30_000,
				relevantPaths: ["check.js", "subject.txt"],
				oracleRelativePath: "check.js",
			},
			workspaceRoot: workspace,
		})
		expect(admitted).not.toBeNull()
		if (admitted === null) return
		recordProductExecutableObligationAuthorization(sessionsDir, sessionId, {
			itemId: admitted.itemId,
			oracleDigest: admitted.oracleDigest,
			contractDigest: productExecutableObligationContractDigest(admitted),
		})
		// The authorization record IS present, independently of the label.
		expect(readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)).not.toMatchObject({
			kind: "absent",
		})

		// Open the incumbent kernel request so the binding reaches its ASSURANCE
		// discriminator rather than refusing earlier for an absent request.
		const requested = (await coordinatorOf(sessionId).requestVerification("root")) as { readonly kind?: string }
		expect(requested.kind).toBe("committed")

		// The BINDING boundary still refuses, because the COMMITTED CLASS is what
		// authorizes executable evidence — a durable record cannot substitute for it.
		// So the "host_verification label + executable authorization" combination is
		// NOT a supported case at the producer boundary, and the dual-label branch
		// therefore conserves no supported historical authority.
		const bindingOutcome = bindObligationVerification({
			coordinator: coordinatorOf(sessionId),
			taskId: modelOf(sessionId).taskId,
			sessionId,
			itemId: "root",
			workspaceRoot: workspace,
			check: authorizedCheck("c4c1-p03-binding-check"),
		})
		expect(bindingOutcome).toMatchObject({ kind: "refused", reason: "assurance_mismatch" })
	}, 120_000)
})

describe("P04 — the assurance label is not the authorization (narrowed reconciliation)", () => {
	test("only the COMMITTED executable class resolves an executable producer", async () => {
		// Two arms that differ in ONE fact — the committed assurance class — with
		// the SAME host naming, the SAME capability check and the SAME task-level
		// executable qualification requirement.
		const workspace = committedWorkspace()
		const executableSession = "c4c1-p04-executable-arm"
		await attachExecutable(executableSession, workspace, tempDir("c4c1-p04-sessions-a-"))
		const ordinarySession = "c4c1-p04-ordinary-arm"
		await attachOrdinary(ordinarySession, workspace, tempDir("c4c1-p04-sessions-b-"))

		expect(itemOf(executableSession, O1)?.assuranceRequirement).toBe("executable_verification")
		expect(itemOf(ordinarySession, "root")?.assuranceRequirement).toBe("host_verification")

		const executableArm = authorityOver(executableSession, workspace, [O1])
		const ordinaryArm = authorityOver(ordinarySession, workspace, ["root"])

		// The EXECUTABLE arm resolves; the ORDINARY arm does not. The label alone
		// is what changed, and the answer followed the label in the CORRECT
		// direction — towards the class that the binding boundary can actually honour.
		expect(executableArm?.checkFor(O1)).not.toBeNull()
		expect(ordinaryArm?.checkFor("root") ?? null).toBeNull()
	}, 120_000)
})
