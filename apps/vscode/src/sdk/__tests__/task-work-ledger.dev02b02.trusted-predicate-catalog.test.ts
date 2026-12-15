/**
 * ACT-CLINEMM-DEV-02B-02 — TRUSTED PREDICATE-CATALOG EXPANSION AND ORDINARY
 * PLURAL EXECUTABLE VERIFICATION.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 *   W1  a SECOND substantive independent trusted predicate
 *       (`extension-typecheck` = the canonical `cd apps/vscode && bun run
 *       check-types` contract), declared by the incumbent closed catalog;
 *   W1.5 two DISTINCT check identities, predicate contracts and oracle bindings;
 *   W2  actual PASS / FAIL / UNAVAILABLE / ORACLE-SUBSTITUTION / SUBJECT-MUTATION
 *       discrimination through the REAL producer and a REAL child process;
 *   W2/C06 the independence discriminator over four committed fixture subjects;
 *   W3  the trusted capability-SET selection contract with complete trusted-set
 *       conservation (absent / hygiene-only / typecheck-only / both / duplicate /
 *       unknown / malformed / inapplicable);
 *   W4  the plural authorization SET the REAL product caller now supplies.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM. Every witness below drives production
 * code — `readLocalQualificationCapabilitySelection`,
 * `findApplicableLocalQualificationChecks`, `resolveProductExecutableObligationsActivation`,
 * `admitProductExecutableObligation`, `runLocalWorkingCopyQualification` and the
 * real `CommandJobManager`. Nothing is stubbed, no receipt is hand-built and no
 * settlement is written by hand.
 *
 * THE FIXTURE IS A REAL GIT REPOSITORY carrying BOTH host catalog marker sets, so
 * both capabilities are genuinely APPLICABLE, and its `check-types` script runs
 * the REAL TypeScript compiler against REAL sources. The two propositions can
 * therefore fail independently, which is what makes the four-way discriminator a
 * measurement rather than an assertion about digests.
 */

import { execFileSync } from "node:child_process"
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
	findApplicableLocalQualificationCheck,
	findApplicableLocalQualificationChecks,
	readLocalQualificationCapabilitySelection,
	resolveBunExecutable,
	TWL_LOCAL_QUALIFICATION_CATALOG,
} from "../task-work-ledger/local-qualification-selection"
import { observeLocalSourceSubject, runLocalWorkingCopyQualification } from "../task-work-ledger/local-working-copy-qualification"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"
import {
	assertProductExecutableObligationsProvisioning,
	resolveProductExecutableObligationsActivation,
} from "../task-work-ledger/product-executable-obligation-selection"

const MANDATE_SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION"
const SELECTION_SWITCH = "CLINEMM_TWL_LOCAL_QUALIFICATION"
const PROFILE_SWITCH = "CLINEMM_RUNTIME_PROFILE"

const SAVED = {
	mandate: process.env[MANDATE_SWITCH],
	selection: process.env[SELECTION_SWITCH],
	profile: process.env[PROFILE_SWITCH],
	sandbox: process.env.CLINEMM_EXPERIMENTAL_SANDBOX,
}

const HYGIENE = TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR
const TYPECHECK = TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR

const tempRoots: string[] = []
const managers: CommandJobManager[] = []

/**
 * The REAL TypeScript compiler this repository installs. The fixture's
 * `check-types` script invokes it through the REAL Bun runtime, so the check is a
 * genuine compile — not a fabricated exit code.
 */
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

/** One committed fixture revision: real git history, clean working tree. */
function writeAndCommit(root: string, files: Readonly<Record<string, string>>, message: string): void {
	for (const [relativePath, content] of Object.entries(files)) {
		const absolute = path.join(root, relativePath)
		fs.mkdirSync(path.dirname(absolute), { recursive: true })
		fs.writeFileSync(absolute, content)
	}
	run("git", ["add", "-A"], root)
	run("git", ["-c", "user.email=dev02b02@example.invalid", "-c", "user.name=dev02b02", "commit", "-m", message], root)
}

const HYGIENE_PASS = 'import { expect, test } from "bun:test"\ntest("fixture hygiene", () => { expect(1).toBe(1) })\n'
const HYGIENE_FAIL = 'import { expect, test } from "bun:test"\ntest("fixture hygiene", () => { expect(1).toBe(2) })\n'

const TSCONFIG = `${JSON.stringify(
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
		include: ["./src/**/*"],
	},
	null,
	"\t",
)}\n`

const GOOD_SOURCE = "export const answer: number = 42\n"
/** A GENUINE type error inside the extension scope: a string where a number is declared. */
const BAD_SOURCE = 'export const answer: number = "not a number"\n'

/**
 * The fixture's extension manifest. Its `check-types` script IS the dispatch the
 * trusted oracle pins: it invokes the REAL compiler through the REAL Bun runtime.
 */
function extensionManifest(bun: string, tsc: string): string {
	return `${JSON.stringify(
		{
			name: "dev02b02-fixture-extension",
			private: true,
			scripts: { "check-types": `${bun} ${tsc} --noEmit -p tsconfig.json` },
		},
		null,
		"\t",
	)}\n
`
}
/**
 * Build ONE committed fixture workspace that carries BOTH host catalog marker
 * sets, so both capabilities are genuinely APPLICABLE.
 */
function createFixture(input: { hygieneSource: string; extensionSource: string }): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev02b02-catalog-"))
	tempRoots.push(root)
	run("git", ["init", "-q"], root)
	run("git", ["config", "user.email", "dev02b02@example.invalid"], root)
	run("git", ["config", "user.name", "dev02b02"], root)
	const bun = resolveBunExecutable()
	if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
	const tsc = resolveTypeScriptBinary()
	writeAndCommit(
		root,
		{
			// BOTH applicability marker sets, so both catalog entries apply here.
			"factory/scripts/repository-hygiene.test.ts": input.hygieneSource,
			"apps/vscode/src/sdk/task-work-ledger/activation-policy.ts": "export const fixture = true\n",
			"apps/vscode/package.json": extensionManifest(bun, tsc),
			"apps/vscode/tsconfig.json": TSCONFIG,
			// Every RELEVANT path the catalog names must exist (a missing
			// ancestor is reported as an unsupported relevant input), so the
			// fixture mirrors the real extension's project set.
			"apps/vscode/tsconfig.vscode-compat.json": TSCONFIG,
			"apps/vscode/webview-ui/tsconfig.json": TSCONFIG,
			// ACT-CLINEMM-DEV-02C-04 (F122/F116): the corrected canonical
			// dispatch evaluates the webview LEAF projects, so the fixture
			// mirrors the corrected project set.
			"apps/vscode/webview-ui/tsconfig.app.json": TSCONFIG,
			"apps/vscode/webview-ui/tsconfig.node.json": TSCONFIG,
			"apps/vscode/src/subject.ts": input.extensionSource,
		},
		"fixture: initial subject",
	)
	return root
}

function createCommandJobManager(): CommandJobManager {
	const created = new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 })
	managers.push(created)
	return created
}

beforeEach(() => {
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	process.env[PROFILE_SWITCH] = "dogfood"
	process.env[MANDATE_SWITCH] = "1"
	delete process.env[SELECTION_SWITCH]
})

afterEach(() => {
	for (const manager of managers.splice(0)) {
		try {
			manager.dispose?.()
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	for (const root of tempRoots.splice(0)) {
		try {
			fs.rmSync(root, { recursive: true, force: true })
		} catch {
			// best effort
		}
	}
	const restore: ReadonlyArray<readonly [string, string | undefined]> = [
		[MANDATE_SWITCH, SAVED.mandate],
		[SELECTION_SWITCH, SAVED.selection],
		[PROFILE_SWITCH, SAVED.profile],
		["CLINEMM_EXPERIMENTAL_SANDBOX", SAVED.sandbox],
	]
	for (const [name, value] of restore) {
		if (value === undefined) delete process.env[name]
		else process.env[name] = value
	}
})

describe("W1.1/W1.5 — the incumbent catalog, expanded by exactly one substantive entry", () => {
	test("the catalog carries TWO independent propositions and no more", () => {
		// The predecessor's finding (CATALOG_SIZE=1) is the baseline this repairs.
		expect(TWL_LOCAL_QUALIFICATION_CATALOG.length).toBe(2)
		expect([...TWL_LOCAL_QUALIFICATION_CATALOG.map((entry) => entry.checkId)]).toEqual([HYGIENE, TYPECHECK])
	})

	test("the new entry's authorized contract is HOST data and names the canonical gate", () => {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
		expect(entry).toBeDefined()
		if (entry === undefined) return
		// THE CANONICAL CONTRACT, not a narrower `tsc` invocation.
		expect(entry.argv).toEqual(["run", "check-types"])
		expect(entry.cwdRelative).toBe("apps/vscode")
		expect(entry.successCriterion).toBe("exit_status_zero")
		expect(entry.executionDeadlineMs).toBeGreaterThan(0)
		expect(entry.requiredAssurance).toBe("LOCAL_ENGINEERING_CHECK")
		// The trusted oracle is the DISPATCH, and it is also part of the subject.
		expect(entry.oracleRelativePath).toBe("apps/vscode/package.json")
		expect([...entry.relevantPaths]).toContain(entry.oracleRelativePath)
		// Applicability is the extension itself, not a generic layout signal.
		expect([...entry.applicableArtifacts]).toEqual(["apps/vscode/package.json", "apps/vscode/tsconfig.json"])
	})

	test("the two entries declare DISTINCT check identities, oracles and predicate contracts", () => {
		const hygiene = TWL_LOCAL_QUALIFICATION_CATALOG.find((entry) => entry.checkId === HYGIENE)
		const typecheck = TWL_LOCAL_QUALIFICATION_CATALOG.find((entry) => entry.checkId === TYPECHECK)
		expect(hygiene).toBeDefined()
		expect(typecheck).toBeDefined()
		if (hygiene === undefined || typecheck === undefined) return
		expect(hygiene.checkId).not.toBe(typecheck.checkId)
		expect(hygiene.oracleRelativePath).not.toBe(typecheck.oracleRelativePath)
		expect([...hygiene.argv]).not.toEqual([...typecheck.argv])

		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const executable = resolveBunExecutable() ?? "bun"
		const hygieneAdmission = admitProductExecutableObligation({
			spec: {
				itemId: hygiene.checkId,
				title: "hygiene",
				verificationCondition: "hygiene passes",
				executable,
				argv: [...hygiene.argv],
				cwdRelative: hygiene.cwdRelative,
				executionDeadlineMs: hygiene.executionDeadlineMs,
				relevantPaths: [...hygiene.relevantPaths],
				oracleRelativePath: hygiene.oracleRelativePath,
			},
			workspaceRoot: root,
		})
		const typecheckAdmission = admitProductExecutableObligation({
			spec: {
				itemId: typecheck.checkId,
				title: "typecheck",
				verificationCondition: "typecheck passes",
				executable,
				argv: [...typecheck.argv],
				cwdRelative: typecheck.cwdRelative,
				executionDeadlineMs: typecheck.executionDeadlineMs,
				relevantPaths: [...typecheck.relevantPaths],
				oracleRelativePath: typecheck.oracleRelativePath,
			},
			workspaceRoot: root,
		})
		expect(hygieneAdmission).not.toBeNull()
		expect(typecheckAdmission).not.toBeNull()
		if (hygieneAdmission === null || typecheckAdmission === null) return
		// DISTINCT OBLIGATION IDENTITIES, ORACLE DIGESTS and DEFINITION DIGESTS:
		// one obligation's authority can never stand in for the other's.
		expect(hygieneAdmission.itemId).not.toBe(typecheckAdmission.itemId)
		expect(hygieneAdmission.oracleDigest).not.toBe(typecheckAdmission.oracleDigest)
		expect(hygieneAdmission.check.definitionDigest).not.toBe(typecheckAdmission.check.definitionDigest)
		expect(hygieneAdmission.check.checkId).not.toBe(typecheckAdmission.check.checkId)
	})

	test("W3.1 — the incumbent SINGULAR resolver still reports exactly ONE applicable entry", () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		expect(findApplicableLocalQualificationCheck([root])?.checkId).toBe(HYGIENE)
		// Catalog expansion does NOT establish plural activation by itself.
		expect([...findApplicableLocalQualificationChecks([root]).map((entry) => entry.checkId)]).toEqual([HYGIENE, TYPECHECK])
	})

	test("a workspace carrying only the extension artifacts is applicable ONLY to the typecheck", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev02b02-extonly-"))
		tempRoots.push(root)
		run("git", ["init", "-q"], root)
		writeAndCommit(
			root,
			{
				"apps/vscode/package.json": extensionManifest(resolveBunExecutable() ?? "bun", resolveTypeScriptBinary()),
				"apps/vscode/tsconfig.json": TSCONFIG,
			},
			"fixture: extension only",
		)
		expect([...findApplicableLocalQualificationChecks([root]).map((entry) => entry.checkId)]).toEqual([TYPECHECK])
	})
})

describe("W2 — the new predicate is executed, and pass/fail is discriminated for real", () => {
	function admitted(root: string, checkId: typeof HYGIENE | typeof TYPECHECK) {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === checkId)
		if (entry === undefined) throw new Error(`missing catalog entry ${checkId}`)
		const admission = admitProductExecutableObligation({
			spec: {
				itemId: entry.checkId,
				title: `${entry.checkId} check`,
				verificationCondition: `the ${entry.checkId} check exits zero`,
				executable: resolveBunExecutable() ?? "bun",
				argv: [...entry.argv],
				cwdRelative: entry.cwdRelative,
				executionDeadlineMs: entry.executionDeadlineMs,
				relevantPaths: [...entry.relevantPaths],
				oracleRelativePath: entry.oracleRelativePath,
			},
			workspaceRoot: root,
		})
		if (admission === null) throw new Error(`the ${checkId} obligation was not admitted`)
		return admission
	}

	async function qualify(root: string, checkId: typeof HYGIENE | typeof TYPECHECK) {
		const admission = admitted(root, checkId)
		return runLocalWorkingCopyQualification({
			manager: createCommandJobManager(),
			taskId: `dev02b02-${checkId}`,
			sessionId: `dev02b02-session-${checkId}`,
			workspaceRoot: root,
			check: admission.check,
		})
	}

	test("C01 — a genuinely qualifying subject PASSES through the real producer", async () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const receipt = await qualify(root, TYPECHECK)
		expect(receipt.outcome).toBe("pass")
		expect(receipt.exitCode).toBe(0)
		// A REAL child process produced this, and the receipt is a genuine
		// capability-marked receipt naming that command identity.
		expect(receipt.commandJobId).not.toBeNull()
		expect(receipt.terminalState).toBe("exited")
		expect(receipt.source).not.toBeNull()
		expect(receipt.postSource).not.toBeNull()
		// The observed subject did not move while the check ran.
		expect(receipt.source?.subjectDigest).toBe(receipt.postSource?.subjectDigest)
	})

	test("C02 — a GENUINE type error in the qualified scope FAILS the same predicate", async () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: BAD_SOURCE })
		const typecheck = await qualify(root, TYPECHECK)
		expect(typecheck.outcome).toBe("fail")
		expect(typecheck.exitCode).not.toBe(0)
		// THE INDEPENDENCE OF THE TWO PROPOSITIONS: the SAME failing subject
		// still satisfies the hygiene proposition.
		const hygiene = await qualify(root, HYGIENE)
		expect(hygiene.outcome).toBe("pass")
	})

	test("C03 — a genuinely unavailable executable is reported UNAVAILABLE, never downgraded", async () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		// A REAL authorized check whose executable does not exist on this host.
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
		if (entry === undefined) throw new Error("missing catalog entry")
		const admission = admitProductExecutableObligation({
			spec: {
				itemId: entry.checkId,
				title: "typecheck",
				verificationCondition: "the typecheck exits zero",
				executable: path.join(root, "no-such-runtime-binary"),
				argv: [...entry.argv],
				cwdRelative: entry.cwdRelative,
				executionDeadlineMs: 30_000,
				relevantPaths: [...entry.relevantPaths],
				oracleRelativePath: entry.oracleRelativePath,
			},
			workspaceRoot: root,
		})
		if (admission === null) throw new Error("the obligation was not admitted")
		const receipt = await runLocalWorkingCopyQualification({
			manager: createCommandJobManager(),
			taskId: "dev02b02-unavailable",
			sessionId: "dev02b02-session-unavailable",
			workspaceRoot: root,
			check: admission.check,
		})
		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.outcome).not.toBe("pass")
		expect(receipt.refusalReason).toBeDefined()
	})
})

describe("W2 — trusted oracle binding, subject mutation and the four-way independence matrix", () => {
	function admitted(root: string, checkId: typeof HYGIENE | typeof TYPECHECK) {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === checkId)
		if (entry === undefined) throw new Error(`missing catalog entry ${checkId}`)
		const admission = admitProductExecutableObligation({
			spec: {
				itemId: entry.checkId,
				title: `${entry.checkId} check`,
				verificationCondition: `the ${entry.checkId} check exits zero`,
				executable: resolveBunExecutable() ?? "bun",
				argv: [...entry.argv],
				cwdRelative: entry.cwdRelative,
				executionDeadlineMs: entry.executionDeadlineMs,
				relevantPaths: [...entry.relevantPaths],
				oracleRelativePath: entry.oracleRelativePath,
			},
			workspaceRoot: root,
		})
		if (admission === null) throw new Error(`the ${checkId} obligation was not admitted`)
		return admission
	}

	function runWith(root: string, check: ReturnType<typeof admitted>["check"], label: string) {
		return runLocalWorkingCopyQualification({
			manager: createCommandJobManager(),
			taskId: `dev02b02-${label}`,
			sessionId: `dev02b02-session-${label}`,
			workspaceRoot: root,
			check,
		})
	}

	test("C04 — an oracle substituted AFTER authorization can never re-acquire that authority", async () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const admission = admitted(root, TYPECHECK)
		// The host authorized against the COMMITTED dispatch.
		expect(admission.oracleDigest.length).toBe(64)
		// Substitute the trusted oracle: replace the check-types dispatch with
		// something that always succeeds.
		fs.writeFileSync(
			path.join(root, "apps/vscode/package.json"),
			`${JSON.stringify({ name: "dev02b02-fixture-extension", private: true, scripts: { "check-types": "exit 0" } }, null, "\t")}\n`,
		)
		const receipt = await runWith(root, admission.check, "oracle-substitution")
		// The LIVE oracle no longer matches the authorized digest, so the check is
		// never executed and NOTHING is reported as a pass.
		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.refusalReason).toBe("oracle_not_authorized")
		expect(receipt.commandJobId).toBeNull()
	})

	test("C05 — a mutated engineering subject makes the earlier evidence inapplicable", async () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const before = await runWith(root, admitted(root, TYPECHECK).check, "subject-before")
		expect(before.outcome).toBe("pass")
		const authorizedSubject = before.source?.subjectDigest
		expect(authorizedSubject).toBeDefined()

		// Mutate a RELEVANT SUBJECT input (the compiler project) and commit it.
		writeAndCommit(
			root,
			{
				"apps/vscode/tsconfig.json": TSCONFIG.replace(
					'"strict": true',
					'"strict": true,\n\t\t"exactOptionalPropertyTypes": true',
				),
			},
			"subject: tighten the compiler project",
		)

		const typecheckEntry = TWL_LOCAL_QUALIFICATION_CATALOG.find((entry) => entry.checkId === TYPECHECK)
		const live = observeLocalSourceSubject(root, typecheckEntry?.relevantPaths ?? ["apps/vscode/tsconfig.json"])
		expect(live).not.toBeNull()
		// STALE EVIDENCE: the incumbent applicability mechanism binds the subject
		// identity into the receipt, so the earlier pass cannot authorize the
		// mutated subject.
		expect(live?.subjectDigest).not.toBe(authorizedSubject)

		// Re-executing legitimately produces FRESH applicable evidence.
		const after = await runWith(root, admitted(root, TYPECHECK).check, "subject-after")
		expect(after.outcome).toBe("pass")
		expect(after.source?.subjectDigest).toBe(live?.subjectDigest)
	})

	test("C06 — the four-way independence matrix uses REAL fixture defects", async () => {
		const observed: string[] = []
		for (const source of [GOOD_SOURCE, BAD_SOURCE]) {
			for (const hygieneSource of [HYGIENE_PASS, HYGIENE_FAIL]) {
				const root = createFixture({ hygieneSource, extensionSource: source })
				const hygiene = await runWith(root, admitted(root, HYGIENE).check, `c06-${observed.length}-hygiene`)
				const typecheck = await runWith(root, admitted(root, TYPECHECK).check, `c06-${observed.length}-typecheck`)
				const hygieneExpected = hygieneSource === HYGIENE_PASS
				const typecheckExpected = source === GOOD_SOURCE
				expect(hygiene.outcome).toBe(hygieneExpected ? "pass" : "fail")
				expect(typecheck.outcome).toBe(typecheckExpected ? "pass" : "fail")
				observed.push(
					`${hygiene.outcome === "pass" ? "HYGIENE_PASS" : "HYGIENE_FAIL"}/${
						typecheck.outcome === "pass" ? "TYPECHECK_PASS" : "TYPECHECK_FAIL"
					}`,
				)
			}
		}
		expect(observed).toEqual([
			"HYGIENE_PASS/TYPECHECK_PASS",
			"HYGIENE_FAIL/TYPECHECK_PASS",
			"HYGIENE_PASS/TYPECHECK_FAIL",
			"HYGIENE_FAIL/TYPECHECK_FAIL",
		])
	})
})

describe("W3 — the trusted capability-SET selection contract", () => {
	test("the four selection states are distinguished, never collapsed", () => {
		expect(readLocalQualificationCapabilitySelection({})).toEqual({ kind: "absent" })
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: "   " })).toEqual({ kind: "absent" })
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: "off" })).toMatchObject({
			kind: "explicit_opt_out",
		})
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: HYGIENE })).toEqual({
			kind: "selected",
			checkIds: [HYGIENE],
		})
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: TYPECHECK })).toEqual({
			kind: "selected",
			checkIds: [TYPECHECK],
		})
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: `${TYPECHECK},${HYGIENE}` })).toEqual({
			kind: "selected",
			// CANONICAL (catalog) ORDER: the selection is a SET.
			checkIds: [HYGIENE, TYPECHECK],
		})
	})

	test("duplicate, unknown and malformed selections are REFUSED, never de-duplicated away", () => {
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: `${HYGIENE},${HYGIENE}` })).toMatchObject({
			kind: "malformed",
		})
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: "not-a-capability" })).toMatchObject({
			kind: "malformed",
		})
		expect(readLocalQualificationCapabilitySelection({ [SELECTION_SWITCH]: `${HYGIENE},` })).toMatchObject({
			kind: "malformed",
		})
	})

	test("NO_MANDATE — a selection alone authorizes no obligation", () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const decision = resolveProductExecutableObligationsActivation({
			workspaceRoots: [root],
			env: { [SELECTION_SWITCH]: `${HYGIENE},${TYPECHECK}` },
		})
		expect(decision.specs).toEqual([])
		expect(decision.source).toBe("requirement_not_explicit")
	})

	test("NO_SELECTION — the incumbent SINGULAR behaviour is preserved verbatim", () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const decision = resolveProductExecutableObligationsActivation({
			workspaceRoots: [root],
			env: { [MANDATE_SWITCH]: "1" },
		})
		expect(decision.source).toBe("operator_mandated_catalog_check")
		expect([...decision.specs.map((spec) => spec.itemId)]).toEqual([HYGIENE])
	})

	test("HYGIENE_ONLY / TYPECHECK_ONLY / BOTH_AUTHORIZED select exactly the named set", () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const only = (value: string) =>
			resolveProductExecutableObligationsActivation({
				workspaceRoots: [root],
				env: { [MANDATE_SWITCH]: "1", [SELECTION_SWITCH]: value },
			})

		const hygiene = only(HYGIENE)
		expect(hygiene.source).toBe("operator_mandated_capability_set")
		expect([...hygiene.specs.map((spec) => spec.itemId)]).toEqual([HYGIENE])

		const typecheck = only(TYPECHECK)
		expect([...typecheck.specs.map((spec) => spec.itemId)]).toEqual([TYPECHECK])

		const both = only(`${HYGIENE},${TYPECHECK}`)
		expect(both.source).toBe("operator_mandated_capability_set")
		expect([...both.specs.map((spec) => spec.itemId)]).toEqual([HYGIENE, TYPECHECK])
		// TWO INDEPENDENT OBLIGATION IDENTITIES, each with its OWN oracle.
		expect(both.specs[0].oracleRelativePath).not.toBe(both.specs[1].oracleRelativePath)
	})

	test("INAPPLICABLE_CAPABILITY refuses the WHOLE set instead of silently contracting it", () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev02b02-inapplicable-"))
		tempRoots.push(root)
		run("git", ["init", "-q"], root)
		writeAndCommit(
			root,
			{
				"apps/vscode/package.json": extensionManifest(resolveBunExecutable() ?? "bun", resolveTypeScriptBinary()),
				"apps/vscode/tsconfig.json": TSCONFIG,
			},
			"fixture: extension only",
		)
		const decision = resolveProductExecutableObligationsActivation({
			workspaceRoots: [root],
			env: { [MANDATE_SWITCH]: "1", [SELECTION_SWITCH]: `${HYGIENE},${TYPECHECK}` },
		})
		expect(decision.source).toBe("capability_not_applicable")
		// MANDATORY SET CONSERVATION (P08): NOT the single admissible capability.
		expect(decision.specs).toEqual([])
		expect(() => assertProductExecutableObligationsProvisioning(decision)).toThrow()
	})

	test("a MALFORMED selection is a provisioning REFUSAL, not an absence", () => {
		const root = createFixture({ hygieneSource: HYGIENE_PASS, extensionSource: GOOD_SOURCE })
		const decision = resolveProductExecutableObligationsActivation({
			workspaceRoots: [root],
			env: { [SELECTION_SWITCH]: "unknown-capability" },
		})
		expect(decision.source).toBe("selection_malformed")
		expect(decision.specs).toEqual([])
		expect(() => assertProductExecutableObligationsProvisioning(decision)).toThrow()
		// A LAWFUL absence stays silent: the assert must NOT throw for it.
		expect(() =>
			assertProductExecutableObligationsProvisioning(
				resolveProductExecutableObligationsActivation({ workspaceRoots: [root], env: {} }),
			),
		).not.toThrow()
	})

	test("W3.4 — the feature registry conserves the qualified dogfood policy", async () => {
		const { getDogfoodFeatureDefinition } = await import("../dogfood-feature-profile")
		const definition = getDogfoodFeatureDefinition("twl-trusted-capability-set-selection")
		expect(definition).toBeDefined()
		if (definition === undefined) return
		expect(definition.classification).toBe("DOGFOOD_DEFAULT_ON_QUALIFIED")
		expect(definition.stableDefault).toBe(false)
		expect(definition.dogfoodDefault).toBe(true)
		expect(definition.justification).toBeDefined()
	})
})
