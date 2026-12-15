/**
 * ACT-CLINEMM-DEV-02C-02 — F94: TRUSTED VERIFICATION-POLICY MEANING.
 *
 * THE PROPOSITION: THE IDENTIFIED EXTENSION SUBJECT SATISFIES THE
 * INDEPENDENTLY AUTHORIZED CANONICAL TYPECHECK CONTRACT — not "the
 * repository-defined command exits zero".
 *
 * The canonical command is a COMPOSITION (`bun run check-types` ->
 * `bunx tsc --noEmit` -> `apps/vscode/tsconfig.json`). Pinning only the
 * DISPATCH file (`apps/vscode/package.json`) leaves the COMPILER PROJECT free
 * to redefine what "passing" means, while the pinned dispatch and the erroneous
 * implementation stay byte-identical.
 *
 * ENTRY RED WITNESS (produced by running THIS suite against the incumbent seam
 * before the correction): ORIGINAL_VERIFICATION_OUTCOME=fail,
 * ALTERED_POLICY_VERIFICATION_OUTCOME=pass.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — real git fixture, real Bun runtime,
 * real TypeScript compiler, real admission and producer boundaries.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR } from "../task-work-ledger/activation-policy"
import { resolveBunExecutable, TWL_LOCAL_QUALIFICATION_CATALOG } from "../task-work-ledger/local-qualification-selection"
import { runLocalWorkingCopyQualification } from "../task-work-ledger/local-working-copy-qualification"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"

const TYPECHECK = TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR
const tempRoots: string[] = []
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

/** The repository TypeScript compiler the fixture's dispatch really invokes. */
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
	run("git", ["-c", "user.email=dev02c02@example.invalid", "-c", "user.name=dev02c02", "commit", "-m", message], root)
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

/** The fixture's pinned `check-types` dispatch: the real compiler, really run. */
function extensionManifest(bun: string, tsc: string): string {
	return `${JSON.stringify(
		{
			name: "dev02c02-fixture-extension",
			private: true,
			scripts: { "check-types": `${bun} ${tsc} --noEmit -p tsconfig.json` },
		},
		null,
		"\t",
	)}\n`
}

const GOOD_SOURCE = "export const answer: number = 42\n"
/** A GENUINE type error inside the extension scope. */
const BAD_SOURCE = 'export const answer: number = "not a number"\n'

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

describe("F94 — trusted verification-policy meaning", () => {
	function catalogEntry() {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
		if (entry === undefined) throw new Error(`missing catalog entry ${TYPECHECK}`)
		return entry
	}

	/** The host-DECLARED verification-policy file set of the typecheck entry. */
	function declaredPolicyFiles(): readonly string[] {
		const entry = catalogEntry() as { verificationPolicyFiles?: readonly string[] }
		return entry.verificationPolicyFiles ?? []
	}

	/**
	 * ONE disposable COMMITTED engineering subject carrying the extension's real
	 * project set, so the canonical composition is observable end to end.
	 */
	function createFixture(): string {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev02c02-policy-"))
		tempRoots.push(root)
		run("git", ["init", "-q"], root)
		run("git", ["config", "user.email", "dev02c02@example.invalid"], root)
		run("git", ["config", "user.name", "dev02c02"], root)
		const bun = resolveBunExecutable()
		if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
		writeAndCommit(
			root,
			{
				"apps/vscode/package.json": extensionManifest(bun, resolveTypeScriptBinary()),
				"apps/vscode/tsconfig.json": projectEvaluating(true),
				"apps/vscode/tsconfig.vscode-compat.json": projectEvaluating(true),
				"apps/vscode/webview-ui/tsconfig.json": projectEvaluating(true),
				// ACT-CLINEMM-DEV-02C-04 (F122/F116): the corrected canonical
				// dispatch names the two intended webview LEAF projects instead of
				// the vacuous solution file, so both are now declared policy inputs
				// and the fixture subject must carry them or the admission refuses.
				"apps/vscode/webview-ui/tsconfig.app.json": projectEvaluating(true),
				"apps/vscode/webview-ui/tsconfig.node.json": projectEvaluating(true),
				"apps/vscode/src/subject.ts": BAD_SOURCE,
				"apps/vscode/src/other.ts": GOOD_SOURCE,
			},
			"fixture: erroneous extension subject",
		)
		return root
	}

	/** The HOST admission of the typecheck obligation, exactly as production does it. */
	function admit(root: string) {
		const entry = catalogEntry()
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

	function authorizedPolicyFiles(check: object): readonly { relativePath: string; digest: string }[] {
		const declared = (check as { authorizedPolicyFiles?: readonly { relativePath: string; digest: string }[] })
			.authorizedPolicyFiles
		return declared ?? []
	}

	function runWith(root: string, check: ReturnType<typeof admit>["check"], label: string) {
		return runLocalWorkingCopyQualification({
			manager: new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 }),
			taskId: `dev02c02-${label}`,
			sessionId: `dev02c02-session-${label}`,
			workspaceRoot: root,
			check,
		})
	}

	/**
	 * F94 / W2.1 + W2.3 — the POLICY CLOSURE is host data, and the admission BINDS
	 * it to the obligation. The dispatch file alone is not the policy.
	 */
	test("CANONICAL_POLICY_INPUTS_AUTHORIZED — the policy closure is declared and bound", () => {
		const entry = catalogEntry()
		// The dispatch that gives the authorized argv its meaning is still pinned.
		expect(entry.oracleRelativePath).toBe("apps/vscode/package.json")
		const declared = declaredPolicyFiles()
		for (const policyFile of [
			"apps/vscode/package.json",
			"apps/vscode/tsconfig.json",
			"apps/vscode/tsconfig.vscode-compat.json",
			"apps/vscode/webview-ui/tsconfig.json",
		]) {
			expect([...declared]).toContain(policyFile)
		}

		// LEGACY_SINGLE_FILE_ORACLE_COMPATIBILITY: the incumbent single-file
		// identity is preserved verbatim alongside the manifest.
		const admission = admit(createFixture())
		expect(admission.check.authorizedOracle?.relativePath).toBe("apps/vscode/package.json")
		expect(admission.check.authorizedOracle?.digest.length).toBe(64)
		const bound = authorizedPolicyFiles(admission.check)
		expect(bound.length).toBe(declared.length)
		for (const file of bound) {
			expect(declared).toContain(file.relativePath)
			expect(file.digest.length).toBe(64)
		}
	})

	/**
	 * W2.2 / W2.4 — ORIGINAL_POLICY_FAILING_SOURCE then
	 * UNAUTHORIZED_COMPILER_POLICY_CHANGE, then explicit trusted reauthorization.
	 */
	test("UNAUTHORIZED_COMPILER_POLICY_CHANGE cannot execute under the old authority", async () => {
		const root = createFixture()

		// 1. ORIGINAL authorized policy against a GENUINELY erroneous implementation.
		const original = admit(root)
		const originalRun = await runWith(root, original.check, "original-failing")
		expect(originalRun.outcome).toBe("fail")
		expect(originalRun.outcome).not.toBe("pass")
		const originalDefinition = original.check.definitionDigest

		// 2. THE ENTRY WEAKENING: the COMPILER PROJECT stops evaluating the
		// diagnostic. The pinned dispatch and the erroneous implementation are
		// BYTE-IDENTICAL, so a dispatch-only oracle cannot see a policy change.
		writeAndCommit(root, { "apps/vscode/tsconfig.json": projectEvaluating(false) }, "fixture: weakened policy")
		expect(fs.readFileSync(path.join(root, "apps/vscode/src/subject.ts"), "utf8")).toBe(BAD_SOURCE)
		expect(JSON.parse(fs.readFileSync(path.join(root, "apps/vscode/package.json"), "utf8")).scripts["check-types"]).toBe(
			`${resolveBunExecutable() ?? "bun"} ${resolveTypeScriptBinary()} --noEmit -p tsconfig.json`,
		)

		// 3. The altered policy must NOT settle the original committed proposition.
		const weakened = await runWith(root, original.check, "weakened-policy")
		expect(weakened.outcome).not.toBe("pass")
		expect(weakened.refusalReason).toBe("oracle_not_authorized")

		// 4. ALTERED_POLICY_REQUIRES_TRUSTED_REAUTHORIZATION: only a fresh host
		// admission may evaluate it, and it mints a DIFFERENT predicate identity.
		const reauthorized = admit(root)
		expect(reauthorized.check.definitionDigest).not.toBe(originalDefinition)
		const reauthorizedRun = await runWith(root, reauthorized.check, "reauthorized-policy")
		expect(reauthorizedRun.outcome).toBe("pass")
		expect(reauthorizedRun.checkDefinitionDigest).toBe(reauthorized.check.definitionDigest)
		expect(reauthorizedRun.checkDefinitionDigest).not.toBe(originalRun.checkDefinitionDigest)
	})

	/** W2.4 — a redefined DELEGATED script is a policy change; it is refused. */
	test("UNAUTHORIZED_DELEGATED_CHECK_CHANGE is refused by the dispatch oracle", async () => {
		const root = createFixture()
		const admission = admit(root)
		writeAndCommit(
			root,
			{
				"apps/vscode/package.json": `${JSON.stringify(
					{ name: "dev02c02-fixture-extension", private: true, scripts: { "check-types": "exit 0" } },
					null,
					"\t",
				)}\n`,
			},
			"fixture: substituted delegated check",
		)
		const receipt = await runWith(root, admission.check, "delegated-substitution")
		expect(receipt.outcome).toBe("unavailable")
		expect(receipt.refusalReason).toBe("oracle_not_authorized")
		expect(receipt.commandJobId).toBeNull()
	})

	/** W2.4 — LEGITIMATE_SOURCE_REPAIR leaves every trusted policy input alone. */
	test("LEGITIMATE_SOURCE_REPAIR is evaluated by the AUTHORIZED contract", async () => {
		const root = createFixture()
		const admission = admit(root)
		const before = await runWith(root, admission.check, "repair-before")
		expect(before.outcome).toBe("fail")

		writeAndCommit(root, { "apps/vscode/src/subject.ts": GOOD_SOURCE }, "fixture: legitimate source repair")
		const after = await runWith(root, admission.check, "repair-after")
		expect(after.outcome).toBe("pass")
		// The policy identity is unchanged: nothing was weakened, so the repair is
		// judged by the same authorized contract that rejected the defect.
		expect(after.checkDefinitionDigest).toBe(before.checkDefinitionDigest)
		expect(after.source?.subjectDigest).not.toBe(before.source?.subjectDigest)
	})
})
