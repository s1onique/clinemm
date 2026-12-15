/**
 * ACT-CLINEMM-DEV-02C-03 (F115, W2) — TRUSTED TASK-LEVEL VERIFICATION MEANING.
 *
 * THE PROPOSITION UNDER TEST: the TASK-LEVEL qualification contract
 * (`resolveLocalQualificationActivation` -> `localQualificationContract` ->
 * `runLocalWorkingCopyQualification` / `consumeBoundLocalQualification`) carries
 * THE SAME authorized verification-policy inputs as the INDIVIDUAL executable
 * obligation path.
 *
 * THE DEFECT THIS SUITE DISCRIMINATES (measured, not assumed): `declareContract`
 * — the ONE production task-level declaration path — called
 * `declareAuthorizedLocalCheck` with a definition that carried NEITHER
 * `authorizedOracle` NOR `authorizedPolicyFiles`. For the canonical typecheck
 * entry (a COMPOSITION over four policy files) that means the definition digest
 * did not bind the compiler projects, so a committed narrowing of
 * `apps/vscode/tsconfig.json` removed the diagnostic from the evaluated set and
 * settled as a genuine `pass` under a definition digest IDENTICAL to the
 * authorized one.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real activation composition, the
 * real producer (`runLocalWorkingCopyQualification` over the real
 * `CommandJobManager`, real Bun, real `tsc`), a disposable COMMITTED git subject.
 * The operator checkout is never mutated.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import {
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
} from "../task-work-ledger/activation-policy"
import {
	TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
	TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
} from "../task-work-ledger/contracts"
import {
	bindLocalQualificationToCommittedRequirement,
	consumeBoundLocalQualification,
} from "../task-work-ledger/local-qualification-authority"
import {
	resolveBunExecutable,
	resolveLocalQualificationActivation,
	TWL_LOCAL_QUALIFICATION_CATALOG,
} from "../task-work-ledger/local-qualification-selection"
import { runLocalWorkingCopyQualification } from "../task-work-ledger/local-working-copy-qualification"
import { openTaskWorkLedgerForSession } from "../task-work-ledger/session-binding"
import { disposeTaskWorkLedgerBinding } from "../task-work-ledger/session-host"

const TYPECHECK = TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR
const HYGIENE = TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR
const tempRoots: string[] = []
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function resolveTypeScriptBinary(): string {
	const candidate = path.join(__dirname, "..", "..", "..", "node_modules", "typescript", "bin", "tsc")
	if (!fs.existsSync(candidate)) {
		throw new Error(`the fixture requires the repository TypeScript compiler at ${candidate}`)
	}
	return candidate
}

function run(command: string, args: readonly string[], cwd: string): void {
	execFileSync(command, [...args], { cwd, stdio: ["ignore", "pipe", "ignore"] })
}

function writeAndCommit(root: string, files: Readonly<Record<string, string>>, message: string): void {
	for (const [relativePath, content] of Object.entries(files)) {
		const absolute = path.join(root, relativePath)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	run("git", ["add", "-A"], root)
	run("git", ["-c", "user.email=dev02c03@example.invalid", "-c", "user.name=dev02c03", "commit", "-m", message], root)
}

function newFixture(prefix: string): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `dev02c03-${prefix}-`))
	tempRoots.push(root)
	run("git", ["init", "-q"], root)
	run("git", ["config", "user.email", "dev02c03@example.invalid"], root)
	run("git", ["config", "user.name", "dev02c03"], root)
	return root
}

/** A compiler project that evaluates the whole tree, or only a clean sibling. */
function projectEvaluating(broad: boolean): string {
	return `${JSON.stringify(
		{
			compilerOptions: {
				strict: true,
				noEmit: true,
				target: "es2022",
				module: "esnext",
				moduleResolution: "bundler",
				skipLibCheck: true,
				types: [],
			},
			include: broad ? ["./src/**/*"] : ["./src/other.ts"],
		},
		null,
		"\t",
	)}\n`
}

function extensionManifest(bun: string, tsc: string): string {
	return `${JSON.stringify(
		{
			name: "dev02c03-fixture-extension",
			private: true,
			scripts: { "check-types": `${bun} ${tsc} --noEmit -p tsconfig.json` },
		},
		null,
		"\t",
	)}\n`
}

const GOOD_SOURCE = "export const answer: number = 42\n"
const BAD_SOURCE = 'export const answer: number = "not a number"\n'

/**
 * ONE disposable COMMITTED extension subject that carries ONLY the typecheck
 * entry's applicability markers, so the DOGFOOD DEFAULT of the real activation
 * composition binds the typecheck entry (catalog order reaches it).
 */
function createTypecheckFixture(): string {
	const root = newFixture("task-policy")
	const bun = resolveBunExecutable()
	if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
	writeAndCommit(
		root,
		{
			"apps/vscode/package.json": extensionManifest(bun, resolveTypeScriptBinary()),
			"apps/vscode/tsconfig.json": projectEvaluating(true),
			"apps/vscode/tsconfig.vscode-compat.json": projectEvaluating(true),
			"apps/vscode/webview-ui/tsconfig.json": projectEvaluating(true),
			// ACT-CLINEMM-DEV-02C-04 (F122/F116): the corrected canonical dispatch
			// evaluates the two webview LEAF projects, so they are material policy
			// inputs. The task-level declaration path conserves the same manifest.
			"apps/vscode/webview-ui/tsconfig.app.json": projectEvaluating(true),
			"apps/vscode/webview-ui/tsconfig.node.json": projectEvaluating(true),
			"apps/vscode/src/subject.ts": BAD_SOURCE,
			"apps/vscode/src/other.ts": GOOD_SOURCE,
		},
		"fixture: erroneous extension subject under the canonical composition",
	)
	return root
}

function digestOf(root: string, relativePath: string): string {
	return createHash("sha256")
		.update(fs.readFileSync(path.join(root, relativePath)))
		.digest("hex")
}

/** The REAL production task-level activation for the dogfood default. */
function taskLevelActivation(root: string) {
	return resolveLocalQualificationActivation({
		workspaceRoots: [root],
		engineeringTaskEligible: true,
		profile: "dogfood",
		env: {},
	})
}

function runWith(root: string, check: Parameters<typeof runLocalWorkingCopyQualification>[0]["check"], label: string) {
	return runLocalWorkingCopyQualification({
		manager: new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 }),
		taskId: `dev02c03-${label}`,
		sessionId: `dev02c03-session-${label}`,
		workspaceRoot: root,
		check,
	})
}

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
})

afterEach(() => {
	for (const root of tempRoots.splice(0)) {
		try {
			fs.rmSync(root, { recursive: true, force: true })
		} catch {
			// leave the temp root behind rather than mask the assertion
		}
	}
	if (SAVED_SANDBOX === undefined) delete process.env.CLINEMM_EXPERIMENTAL_SANDBOX
	else process.env.CLINEMM_EXPERIMENTAL_SANDBOX = SAVED_SANDBOX
})

describe("F115 — trusted task-level policy composition", () => {
	/** The host-DECLARED policy closure of the typecheck catalog entry. */
	function declaredPolicyFiles(): readonly string[] {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
		if (entry === undefined) throw new Error(`missing catalog entry ${TYPECHECK}`)
		return entry.verificationPolicyFiles
	}

	/**
	 * W2.1 — TASK_POLICY_IDENTITY. The task-level declaration must bind the SAME
	 * authorized closure the catalog declares, with digests taken from the LIVE
	 * bytes at the identity boundary.
	 */
	test("TASK_LEVEL_POLICY_CLOSURE_TRANSPORTED — the declared closure reaches the task-level contract", () => {
		const root = createTypecheckFixture()
		const activation = taskLevelActivation(root)
		expect(activation.source).toBe("dogfood_profile_default")
		expect(activation.contract).toBeDefined()
		const check = activation.contract?.check
		if (check === undefined) throw new Error("the dogfood default declared no task-level contract")

		// The entry the composition actually bound is the canonical typecheck.
		expect(check.checkId).toBe(TYPECHECK)

		// THE ORACLE (the dispatch that gives `run check-types` its meaning).
		expect(check.authorizedOracle?.relativePath).toBe("apps/vscode/package.json")
		expect(check.authorizedOracle?.digest).toBe(digestOf(root, "apps/vscode/package.json"))

		// THE POLICY CLOSURE (what the dispatch EVALUATES).
		const declared = declaredPolicyFiles()
		const bound = check.authorizedPolicyFiles ?? []
		expect(bound.map((file) => file.relativePath)).toEqual([...declared])
		for (const file of bound) {
			expect(file.digest).toBe(digestOf(root, file.relativePath))
		}
	})

	/**
	 * W2.1 / W2.2 — the DECISIVE behavioural discriminator. Narrowing a material
	 * policy input must never settle as a pass under the PREVIOUS authorization.
	 */
	test("TASK_POLICY_WEAKENING_REFUSED — a committed compiler-policy narrowing is not a task-level pass", async () => {
		const root = createTypecheckFixture()
		const activation = taskLevelActivation(root)
		const check = activation.contract?.check
		if (check === undefined) throw new Error("the dogfood default declared no task-level contract")
		const originalDefinitionDigest = check.definitionDigest

		// THE AUTHORIZED PREDICATE, AGAINST THE ERRONEOUS SUBJECT: a GENUINE
		// failure of the subject, not a missing toolchain.
		const original = await runWith(root, check, "original")
		expect(original.outcome).toBe("fail")

		// NARROW THE COMPILER POLICY: the erroneous implementation and the pinned
		// dispatch stay byte-identical; only the evaluated set shrinks.
		writeAndCommit(root, { "apps/vscode/tsconfig.json": projectEvaluating(false) }, "weakened compiler policy (unauthorized)")
		expect(digestOf(root, "apps/vscode/package.json")).toBe(check.authorizedOracle?.digest)

		// Re-attempt the SAME committed authorization against the weakened policy.
		const altered = await runWith(root, check, "altered")
		expect(altered.outcome).not.toBe("pass")
		expect(altered.outcome).toBe("unavailable")
		expect(altered.refusalReason).toBe("oracle_not_authorized")
		// The definition identity is CONSUMED, not replaced, by the workspace.
		expect(check.definitionDigest).toBe(originalDefinitionDigest)
	})

	/**
	 * W2.2 / F118 — the LEGACY SINGLE-FILE catalog entry (`repository-hygiene`,
	 * whose oracle IS its executed file) must also carry its authorized oracle, so
	 * a rewritten expectation cannot settle the task-level qualification.
	 */
	test("TASK_LEVEL_SINGLE_FILE_ORACLE_BOUND — a rewritten hygiene oracle is refused at task level", async () => {
		const root = newFixture("hygiene")
		const bun = resolveBunExecutable()
		if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
		const honest = [
			'import { expect, test } from "bun:test"',
			'import { readFileSync } from "node:fs"',
			'test("the engineering state is ok", () => {',
			'\tconst state = JSON.parse(readFileSync("state.json", "utf8")) as { ok: boolean }',
			"\texpect(state.ok).toBe(true)",
			"})",
			"",
		].join("\n")
		writeAndCommit(
			root,
			{
				"factory/scripts/repository-hygiene.test.ts": honest,
				"apps/vscode/src/sdk/task-work-ledger/activation-policy.ts": "export const marker = true\n",
				"state.json": '{"ok":true}\n',
			},
			"fixture: honest hygiene oracle",
		)

		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [root],
			engineeringTaskEligible: true,
			env: { CLINEMM_TWL_LOCAL_QUALIFICATION: HYGIENE },
		})
		const check = activation.contract?.check
		if (check === undefined) throw new Error("the explicit selection declared no task-level contract")
		expect(check.checkId).toBe(HYGIENE)
		// THE AUTHORIZED EXPECTATION IS THE EXECUTED FILE ITSELF.
		expect(check.authorizedOracle?.relativePath).toBe("factory/scripts/repository-hygiene.test.ts")
		expect(check.authorizedOracle?.digest).toBe(digestOf(root, "factory/scripts/repository-hygiene.test.ts"))

		const authorized = await runWith(root, check, "hygiene-authorized")
		expect(authorized.outcome).toBe("pass")

		// REWRITE THE EXPECTATION INTO AN UNCONDITIONAL SUCCESS AND COMMIT IT.
		writeAndCommit(
			root,
			{
				"factory/scripts/repository-hygiene.test.ts": [
					'import { expect, test } from "bun:test"',
					'test("always", () => {',
					"\texpect(true).toBe(true)",
					"})",
					"",
				].join("\n"),
			},
			"weakened hygiene oracle (unauthorized)",
		)

		const altered = await runWith(root, check, "hygiene-altered")
		expect(altered.outcome).not.toBe("pass")
		expect(altered.refusalReason).toBe("oracle_not_authorized")
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-DEV-02C-04-C7 (W2.1 / A03) — THE MISSING CONSUMPTION PROPOSITION
// ---------------------------------------------------------------------------
//
// THE EVIDENCE DISTINCTION THIS CLOSES.
//
//   INDIVIDUAL_EXTENSION_TYPECHECK_PREDICATE — the per-obligation predicate,
//     driven by DEV-02C-02/03/04 (C4's A01/A02/A03 policy discriminators).
//   TASK_LEVEL_EXTENSION_TYPECHECK_PREDICATE — the SAME canonical typecheck
//     reached through the task-level activation composition. The tests above
//     bind it and show that a WEAKENED policy is refused, but they stop at the
//     PRODUCER. They never hand the task-level evidence to the CONSUMER.
//   TASK_LEVEL_REPOSITORY_HYGIENE_PREDICATE — what C6 actually consumed
//     (`repository-hygiene`), a different predicate.
//
// The proposition still missing is therefore: an UNCHANGED extension-typecheck
// authority produces genuine task-level evidence AND the incumbent consumer
// (`consumeBoundLocalQualification`) accepts and commits it, while a changed
// compiler policy produces no credit at all.
describe("DEV-02C-04-C7 A03 — extension-typecheck qualification CONSUMPTION", () => {
	const openedLedgers = new Set<string>()

	/** A disposable committed extension fixture whose typecheck genuinely PASSES. */
	function createPassingTypecheckFixture(): string {
		const root = newFixture("task-consume")
		const bun = resolveBunExecutable()
		if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
		writeAndCommit(
			root,
			{
				"apps/vscode/package.json": extensionManifest(bun, resolveTypeScriptBinary()),
				"apps/vscode/tsconfig.json": projectEvaluating(true),
				"apps/vscode/tsconfig.vscode-compat.json": projectEvaluating(true),
				"apps/vscode/webview-ui/tsconfig.json": projectEvaluating(true),
				"apps/vscode/webview-ui/tsconfig.app.json": projectEvaluating(true),
				"apps/vscode/webview-ui/tsconfig.node.json": projectEvaluating(true),
				"apps/vscode/src/subject.ts": GOOD_SOURCE,
				"apps/vscode/src/other.ts": GOOD_SOURCE,
			},
			"fixture: admissible extension subject under the canonical composition",
		)
		return root
	}

	/** Open a REAL committed ledger whose requirement is executable qualification. */
	async function openLedger(root: string, label: string) {
		const sessionsDir = fs.mkdtempSync(path.join(os.tmpdir(), `dev02c03-consume-sessions-${label}-`))
		tempRoots.push(sessionsDir)
		process.env.CLINE_DIR = path.join(sessionsDir, "cline")
		const opened = await openTaskWorkLedgerForSession({
			enabled: true,
			sessionId: `dev02c03-consume-${label}`,
			taskId: `dev02c03-consume-${label}`,
			objective: "Carry out the requested engineering task and report what was observed.",
			completionCondition: null,
			sessionsDir,
			workspaceRoots: [root],
			qualificationRequirement: TWL_QUALIFICATION_EXECUTABLE_REQUIRED,
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		})
		if (opened === null) throw new Error("the harness could not open the committed ledger")
		openedLedgers.add(opened.taskId)
		return opened
	}

	afterEach(() => {
		for (const taskId of openedLedgers) {
			try {
				disposeTaskWorkLedgerBinding(taskId)
			} catch {
				// A fixture that already failed closed must not mask the assertion.
			}
		}
		openedLedgers.clear()
	})

	test("A03_CONSUMED — a genuine extension-typecheck pass is committed by the incumbent consumer", async () => {
		const root = createPassingTypecheckFixture()
		// THE AUTHORIZED TASK-LEVEL CONTRACT, from the real activation composition.
		const activation = taskLevelActivation(root)
		const check = activation.contract?.check
		if (check === undefined) throw new Error("the dogfood default declared no task-level contract")
		expect(check.checkId).toBe(TYPECHECK)
		const authorizedDefinitionDigest = check.definitionDigest

		const binding = await openLedger(root, "a03")
		const bound = bindLocalQualificationToCommittedRequirement({
			coordinator: binding.coordinator,
			taskId: binding.taskId,
			sessionId: binding.taskId,
			workspaceRoot: root,
			check,
			requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		})
		expect(bound.kind).toBe("bound")
		if (bound.kind !== "bound") return

		// LEGITIMATE UNCHANGED AUTHORITY -> genuine evidence: the canonical
		// dispatch really ran (real Bun, real tsc) against this subject. The
		// producer identity is the LEDGER's, so the receipt is bound to the same
		// task and session the binding names.
		const receipt = await runLocalWorkingCopyQualification({
			manager: new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 }),
			taskId: binding.taskId,
			sessionId: binding.taskId,
			workspaceRoot: root,
			check,
		})
		expect(receipt.outcome).toBe("pass")
		expect(receipt.commandJobId).not.toBeNull()
		expect(receipt.checkDefinitionDigest).toBe(authorizedDefinitionDigest)
		console.log(
			`A03_EVIDENCE ${JSON.stringify({
				JOB: receipt.commandJobId,
				OUTCOME: receipt.outcome,
				DEFINITION: authorizedDefinitionDigest,
			})}`,
		)

		// THE INCUMBENT TASK-LEVEL CONSUMER ACCEPTS AND COMMITS IT.
		const consumption = await consumeBoundLocalQualification({
			coordinator: binding.coordinator,
			binding: bound.binding,
			receipt,
		})
		expect(consumption).toMatchObject({ kind: "accepted" })
		const model = binding.coordinator.model() as unknown as {
			qualificationEvidence?: {
				predicateId?: string
				invocationId?: string
				outcome?: string
				predicateDefinitionDigest?: string
			}
			qualificationAuthority?: { outcome?: string } | null
		}
		console.log(
			`A03_CONSUMPTION ${JSON.stringify({
				KIND: consumption.kind,
				EVIDENCE: model.qualificationEvidence ?? null,
				AUTHORITY: model.qualificationAuthority ?? null,
			})}`,
		)
		// The COMMITTED kernel record names the extension-typecheck predicate, the
		// authorized definition and the REAL executed invocation.
		expect(model.qualificationEvidence?.predicateId).toBe(TYPECHECK)
		expect(model.qualificationEvidence?.predicateDefinitionDigest).toBe(authorizedDefinitionDigest)
		expect(model.qualificationEvidence?.invocationId).toBe(receipt.commandJobId)
		expect(model.qualificationEvidence?.outcome).toBe("pass")

		// THE NEGATIVE ARM, on the SAME committed authorization: a changed
		// compiler policy produces NO evidence and therefore NO credit.
		writeAndCommit(root, { "apps/vscode/tsconfig.json": projectEvaluating(false) }, "weakened compiler policy (unauthorized)")
		const refused = await runWith(root, check, "a03-altered")
		expect(refused.outcome).not.toBe("pass")
		expect(refused.refusalReason).toBe("oracle_not_authorized")
		expect(refused.commandJobId).toBeNull()
		const noCredit = await consumeBoundLocalQualification({
			coordinator: binding.coordinator,
			binding: bound.binding,
			receipt: refused,
		})
		expect(noCredit.kind).toBe("refused")
		// The committed credit is UNCHANGED by an attempt that produced nothing.
		const after = binding.coordinator.model() as unknown as {
			qualificationEvidence?: { invocationId?: string }
		}
		expect(after.qualificationEvidence?.invocationId).toBe(receipt.commandJobId)
	}, 600_000)
})
