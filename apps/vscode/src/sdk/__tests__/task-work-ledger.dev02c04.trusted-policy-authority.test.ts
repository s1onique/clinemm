/**
 * ACT-CLINEMM-DEV-02C-04-C4 (W1) — TRUSTED POLICY AUTHORITY OVER THE CORRECTED
 * WEBVIEW CLOSURE (A01, A02, A03).
 *
 * THE PROPOSITIONS:
 *
 *   A01 — a committed narrowing of `apps/vscode/webview-ui/tsconfig.app.json`
 *         (the webview APPLICATION leaf project) can never settle a pass under
 *         the PREVIOUSLY admitted authorization, while the erroneous
 *         implementation and the pinned dispatch stay byte-identical.
 *   A02 — the same discriminator for `apps/vscode/webview-ui/tsconfig.node.json`
 *         (the webview TOOLING leaf project).
 *   A03 — the TASK-LEVEL qualification path (`resolveLocalQualificationActivation`
 *         -> the real dogfood default contract -> the same producer) conserves
 *         BOTH newly material policy inputs, refuses both weakenings, and
 *         executes a legitimate positive control under unchanged policy.
 *
 * WHY THESE TWO FILES ARE MATERIAL NOW (F122/F116): the corrected canonical
 * dispatch names the two webview LEAF projects explicitly instead of the
 * vacuous solution file, so those two projects decide which diagnostics are
 * evaluated. They are members of the host-declared `verificationPolicyFiles`
 * closure of the `extension-typecheck` catalog entry.
 *
 * THE FIXTURE MIRRORS THE CORRECTED COMPOSITION: the pinned `check-types`
 * dispatch really runs four `tsc --noEmit` projects (extension, VS Code
 * compatibility, webview application, webview tooling), so a narrowing of a
 * leaf project genuinely removes the diagnostic from the evaluated set. A
 * fixture whose dispatch compiled only `tsconfig.json` could not discriminate
 * these two inputs at all.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — real git subject, real Bun runtime,
 * real TypeScript compiler, the real host admission, the real producer over the
 * real `CommandJobManager`, and for A03 the real task-level activation
 * composition. The operator checkout is never mutated; every subject is a
 * disposable committed fixture under the host temp root.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR } from "../task-work-ledger/activation-policy"
import {
	resolveBunExecutable,
	resolveLocalQualificationActivation,
	TWL_LOCAL_QUALIFICATION_CATALOG,
} from "../task-work-ledger/local-qualification-selection"
import { runLocalWorkingCopyQualification } from "../task-work-ledger/local-working-copy-qualification"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"

const TYPECHECK = TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR
const APP_PROJECT = "apps/vscode/webview-ui/tsconfig.app.json"
const NODE_PROJECT = "apps/vscode/webview-ui/tsconfig.node.json"
const APP_DEFECT = "apps/vscode/webview-ui/app/defect.ts"
const APP_CLEAN = "apps/vscode/webview-ui/app/clean.ts"
const NODE_DEFECT = "apps/vscode/webview-ui/tooling/defect.ts"
const NODE_CLEAN = "apps/vscode/webview-ui/tooling/clean.ts"

const tempRoots: string[] = []
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

const GOOD_SOURCE = "export const answer: number = 42\n"
/** A GENUINE webview type error: a string assigned to a declared number. */
const BAD_SOURCE = 'export const answer: number = "not a number"\n'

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
	run("git", ["-c", "user.email=dev02c04c4@example.invalid", "-c", "user.name=dev02c04c4", "commit", "-m", message], root)
}

/** A compiler project over an explicit include set. */
function projectWithInclude(include: readonly string[]): string {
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
			include: [...include],
		},
		null,
		"\t",
	)}\n`
}

/** The webview solution project: it declares the graph and evaluates nothing. */
function solutionProject(): string {
	return `${JSON.stringify({ files: [], references: [] }, null, "\t")}\n`
}

/** The BROAD (authorized) leaf project of one webview tree. */
function broadLeaf(tree: string): string {
	return projectWithInclude([`./${tree}/**/*`])
}

/** The NARROWED (weakened) leaf project: the defect leaves the evaluated set. */
function narrowedLeaf(tree: string): string {
	return projectWithInclude([`./${tree}/clean.ts`])
}

/**
 * The pinned `check-types` dispatch, mirroring the CORRECTED canonical
 * composition: every leaf project the closure names is genuinely compiled.
 */
function extensionManifest(bun: string, tsc: string): string {
	const compile = (project: string): string => `${bun} ${tsc} --noEmit -p ${project}`
	return `${JSON.stringify(
		{
			name: "dev02c04c4-fixture-extension",
			private: true,
			scripts: {
				"check-types": [
					compile("tsconfig.json"),
					compile("tsconfig.vscode-compat.json"),
					compile("webview-ui/tsconfig.app.json"),
					compile("webview-ui/tsconfig.node.json"),
				].join(" && "),
			},
		},
		null,
		"\t",
	)}\n`
}
function newFixture(prefix: string): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), `dev02c04c4-${prefix}-`))
	tempRoots.push(root)
	run("git", ["init", "-q"], root)
	run("git", ["config", "user.email", "dev02c04c4@example.invalid"], root)
	run("git", ["config", "user.name", "dev02c04c4"], root)
	return root
}

/**
 * ONE disposable COMMITTED engineering subject carrying the CORRECTED extension
 * project set, with exactly ONE genuine defect in the named leaf tree and the
 * other leaf tree clean, so each discriminator is isolated.
 */
function createFixture(prefix: string, defect: "app" | "node" | "none"): string {
	const root = newFixture(prefix)
	const bun = resolveBunExecutable()
	if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
	writeAndCommit(
		root,
		{
			"apps/vscode/package.json": extensionManifest(bun, resolveTypeScriptBinary()),
			"apps/vscode/tsconfig.json": projectWithInclude(["./src/**/*"]),
			"apps/vscode/tsconfig.vscode-compat.json": projectWithInclude(["./src/**/*"]),
			"apps/vscode/webview-ui/tsconfig.json": solutionProject(),
			[APP_PROJECT]: broadLeaf("app"),
			[NODE_PROJECT]: broadLeaf("tooling"),
			"apps/vscode/src/subject.ts": GOOD_SOURCE,
			[APP_CLEAN]: GOOD_SOURCE,
			[NODE_CLEAN]: GOOD_SOURCE,
			[APP_DEFECT]: defect === "app" ? BAD_SOURCE : GOOD_SOURCE,
			[NODE_DEFECT]: defect === "node" ? BAD_SOURCE : GOOD_SOURCE,
		},
		`fixture: ${defect} leaf defect under the corrected composition`,
	)
	return root
}

function digestOf(root: string, relativePath: string): string {
	return createHash("sha256")
		.update(fs.readFileSync(path.join(root, relativePath)))
		.digest("hex")
}

/** The host-DECLARED policy closure of the typecheck catalog entry. */
function declaredPolicyFiles(): readonly string[] {
	const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
	if (entry === undefined) throw new Error(`missing catalog entry ${TYPECHECK}`)
	return entry.verificationPolicyFiles
}

/** The HOST admission of the typecheck obligation, exactly as production does it. */
function admit(root: string) {
	const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
	if (entry === undefined) throw new Error(`missing catalog entry ${TYPECHECK}`)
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
			verificationPolicyFiles: [...declaredPolicyFiles()],
		},
		workspaceRoot: root,
	})
	if (admission === null) throw new Error("the typecheck obligation was not admitted")
	return admission
}

function runWith(root: string, check: Parameters<typeof runLocalWorkingCopyQualification>[0]["check"], label: string) {
	return runLocalWorkingCopyQualification({
		manager: new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 }),
		taskId: `dev02c04c4-${label}`,
		sessionId: `dev02c04c4-session-${label}`,
		workspaceRoot: root,
		check,
	})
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

function taskLevelCheck(root: string) {
	const activation = taskLevelActivation(root)
	const check = activation.contract?.check
	if (check === undefined) throw new Error("the dogfood default declared no task-level contract")
	return { activation, check }
}

/** Emit one parseable witness record so the terminal result carries identities. */
function witness(record: Readonly<Record<string, unknown>>): void {
	console.log(`[DEV02C04C4] ${JSON.stringify(record)}`)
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

describe("DEV-02C-04-C4 W1 — trusted policy authority over the corrected webview closure", () => {
	/**
	 * ONE compiler-policy weakening discriminator, driven end to end through the
	 * INCUMBENT admission, producer and receipt binding.
	 */
	async function policyWeakening(options: {
		readonly prefix: string
		readonly defect: "app" | "node"
		readonly project: string
		readonly tree: "app" | "tooling"
		readonly defectPath: string
	}) {
		const root = createFixture(options.prefix, options.defect)

		// 1. THE AUTHORIZED CORRECTED PREDICATE and its ACTUAL admitted identity.
		const original = admit(root)
		const originalDefinition = original.check.definitionDigest
		const authorizedPolicy = original.check.authorizedPolicyFiles ?? []
		expect(authorizedPolicy.map((file) => file.relativePath)).toEqual([...declaredPolicyFiles()])
		expect(authorizedPolicy.map((file) => file.relativePath)).toContain(options.project)
		const boundPolicyDigest = authorizedPolicy.find((file) => file.relativePath === options.project)?.digest
		expect(boundPolicyDigest).toBe(digestOf(root, options.project))

		// 2. THE ERRONEOUS IMPLEMENTATION is committed and its bytes are FIXED.
		const defectDigest = digestOf(root, options.defectPath)
		expect(fs.readFileSync(path.join(root, options.defectPath), "utf8")).toBe(BAD_SOURCE)
		const dispatchDigest = digestOf(root, "apps/vscode/package.json")
		expect(dispatchDigest).toBe(original.check.authorizedOracle?.digest)

		// 3. ACTUAL COMPILER REJECTION under the ORIGINAL authorized policy.
		const rejected = await runWith(root, original.check, `${options.prefix}-original`)
		expect(rejected.outcome).toBe("fail")
		expect(rejected.checkDefinitionDigest).toBe(originalDefinition)

		// 4. WEAKEN ONLY THE TARGET LEAF PROJECT, and commit it.
		writeAndCommit(root, { [options.project]: narrowedLeaf(options.tree) }, `weakened ${options.tree} policy (unauthorized)`)
		// The erroneous implementation and the pinned dispatch are BYTE-IDENTICAL,
		// so a dispatch-only oracle can see nothing at all.
		expect(digestOf(root, options.defectPath)).toBe(defectDigest)
		expect(digestOf(root, "apps/vscode/package.json")).toBe(dispatchDigest)

		// 5. THE ALTERED POLICY WOULD OTHERWISE PERMIT THE ERRONEOUS
		//    IMPLEMENTATION: a FRESH host admission — a DIFFERENT predicate — passes.
		const reauthorized = admit(root)
		expect(reauthorized.check.definitionDigest).not.toBe(originalDefinition)
		const permitted = await runWith(root, reauthorized.check, `${options.prefix}-reauthorized`)
		expect(permitted.outcome).toBe("pass")
		expect(permitted.checkDefinitionDigest).toBe(reauthorized.check.definitionDigest)

		// 6. UNDER THE ORIGINAL COMMITTED AUTHORITY: classified refusal, no settlement.
		const refused = await runWith(root, original.check, `${options.prefix}-altered`)
		expect(refused.outcome).toBe("unavailable")
		expect(refused.refusalReason).toBe("oracle_not_authorized")
		expect(refused.commandJobId).toBeNull()
		expect(refused.checkDefinitionDigest).toBe(originalDefinition)

		return { originalDefinition, boundPolicyDigest, defectDigest, dispatchDigest, rejected, permitted, refused }
	}

	test("A01 — APPLICATION compiler-policy weakening is refused under the original committed authority", async () => {
		const result = await policyWeakening({
			prefix: "a01",
			defect: "app",
			project: APP_PROJECT,
			tree: "app",
			defectPath: APP_DEFECT,
		})
		witness({
			witnessId: "A01",
			target: APP_PROJECT,
			originalDefinitionDigest: result.originalDefinition,
			originalPolicyDigest: result.boundPolicyDigest,
			alteredPolicyDigest: createHash("sha256").update(narrowedLeaf("app")).digest("hex"),
			unchangedDefectDigest: result.defectDigest,
			unchangedDispatchDigest: result.dispatchDigest,
			originalAuthorityOutcome: result.rejected.outcome,
			reauthorizedOutcome: result.permitted.outcome,
			alteredAuthorityOutcome: result.refused.outcome,
			alteredAuthorityRefusal: result.refused.refusalReason,
			verifiedSettlement: false,
		})
		expect(result.rejected.outcome).toBe("fail")
		expect(result.permitted.outcome).toBe("pass")
		expect(result.refused.refusalReason).toBe("oracle_not_authorized")
	})

	test("A02 — TOOLING compiler-policy weakening is refused under the original committed authority", async () => {
		const result = await policyWeakening({
			prefix: "a02",
			defect: "node",
			project: NODE_PROJECT,
			tree: "tooling",
			defectPath: NODE_DEFECT,
		})
		witness({
			witnessId: "A02",
			target: NODE_PROJECT,
			originalDefinitionDigest: result.originalDefinition,
			originalPolicyDigest: result.boundPolicyDigest,
			alteredPolicyDigest: createHash("sha256").update(narrowedLeaf("tooling")).digest("hex"),
			unchangedDefectDigest: result.defectDigest,
			unchangedDispatchDigest: result.dispatchDigest,
			originalAuthorityOutcome: result.rejected.outcome,
			reauthorizedOutcome: result.permitted.outcome,
			alteredAuthorityOutcome: result.refused.outcome,
			alteredAuthorityRefusal: result.refused.refusalReason,
			verifiedSettlement: false,
		})
		expect(result.rejected.outcome).toBe("fail")
		expect(result.permitted.outcome).toBe("pass")
		expect(result.refused.refusalReason).toBe("oracle_not_authorized")
	})

	test("A03 — task-level policy conservation: both weakenings refused and a positive control passes", async () => {
		const declared = declaredPolicyFiles()
		expect([...declared]).toContain(APP_PROJECT)
		expect([...declared]).toContain(NODE_PROJECT)

		// POSITIVE CONTROL — UNCHANGED authorized policy, clean implementation, the
		// REAL task-level activation (dogfood default) and the REAL producer.
		const cleanRoot = createFixture("a03-clean", "none")
		const clean = taskLevelCheck(cleanRoot)
		expect(clean.activation.source).toBe("dogfood_profile_default")
		expect(clean.check.checkId).toBe(TYPECHECK)
		expect((clean.check.authorizedPolicyFiles ?? []).map((file) => file.relativePath)).toEqual([...declared])
		const positive = await runWith(cleanRoot, clean.check, "a03-positive")
		expect(positive.outcome).toBe("pass")
		expect(positive.commandJobId).not.toBeNull()
		expect(positive.checkDefinitionDigest).toBe(clean.check.definitionDigest)
		expect(positive.source === null).toBe(false)

		// DISCRIMINATOR 1 — the webview APPLICATION leaf project at TASK LEVEL.
		const appRoot = createFixture("a03-app", "app")
		const appCheck = taskLevelCheck(appRoot).check
		const appOriginal = await runWith(appRoot, appCheck, "a03-app-original")
		expect(appOriginal.outcome).toBe("fail")
		writeAndCommit(appRoot, { [APP_PROJECT]: narrowedLeaf("app") }, "weakened app policy (unauthorized)")
		const appWeakened = await runWith(appRoot, appCheck, "a03-app-weakened")
		expect(appWeakened.outcome).toBe("unavailable")
		expect(appWeakened.refusalReason).toBe("oracle_not_authorized")
		expect(appWeakened.commandJobId).toBeNull()

		// DISCRIMINATOR 2 — the webview TOOLING leaf project at TASK LEVEL.
		const nodeRoot = createFixture("a03-node", "node")
		const nodeCheck = taskLevelCheck(nodeRoot).check
		const nodeOriginal = await runWith(nodeRoot, nodeCheck, "a03-node-original")
		expect(nodeOriginal.outcome).toBe("fail")
		writeAndCommit(nodeRoot, { [NODE_PROJECT]: narrowedLeaf("tooling") }, "weakened tooling policy (unauthorized)")
		const nodeWeakened = await runWith(nodeRoot, nodeCheck, "a03-node-weakened")
		expect(nodeWeakened.outcome).toBe("unavailable")
		expect(nodeWeakened.refusalReason).toBe("oracle_not_authorized")
		expect(nodeWeakened.commandJobId).toBeNull()

		// THE ZERO-VIOLATION COUNTER, scoped to the ACTUAL attempted task-level
		// qualifications under a weakened policy. The positive control is a
		// legitimate qualification and is deliberately NOT in this population.
		const attemptedUnderWeakenedPolicy = [appWeakened, nodeWeakened]
		const unauthorizedTaskPolicyQualifications = attemptedUnderWeakenedPolicy.filter(
			(receipt) => receipt.outcome === "pass",
		).length
		expect(unauthorizedTaskPolicyQualifications).toBe(0)

		witness({
			witnessId: "A03",
			taskLevelCheckId: clean.check.checkId,
			activationSource: clean.activation.source,
			taskQualificationDefinitionDigest: positive.checkDefinitionDigest,
			taskQualificationEvidenceId: `executable-evidence:${String(positive.commandJobId)}`,
			taskQualificationSubjectDigest: positive.source?.subjectDigest,
			taskQualificationOutcome: positive.outcome,
			authorizedPolicyInputs: [...declared],
			appWeakenedOutcome: appWeakened.outcome,
			appWeakenedRefusal: appWeakened.refusalReason,
			nodeWeakenedOutcome: nodeWeakened.outcome,
			nodeWeakenedRefusal: nodeWeakened.refusalReason,
			attemptedUnderWeakenedPolicy: attemptedUnderWeakenedPolicy.length,
			unauthorizedTaskPolicyQualifications,
		})
	})
})
