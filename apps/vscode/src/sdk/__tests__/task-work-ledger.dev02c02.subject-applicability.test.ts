/**
 * ACT-CLINEMM-DEV-02C-02 — F95: CURRENT ENGINEERING-SUBJECT APPLICABILITY.
 *
 * THE PROPERTY: verified typecheck evidence is evidence for the subject that was
 * ACTUALLY observed. Advancing one engineering-subject dimension must make the
 * earlier evidence INAPPLICABLE, and dependent use must be REFUSED by the
 * incumbent consumption boundary — not merely produce a different digest.
 *
 * The suite drives the real host admission, the real producer (real Bun, real
 * TypeScript, real `CommandJobManager`) and the real consumer
 * (`consumeLocalWorkingCopyQualification`). Receipts are never hand-built.
 */

import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { CommandJobManager } from "../command-job-manager"
import { TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR } from "../task-work-ledger/activation-policy"
import { resolveBunExecutable, TWL_LOCAL_QUALIFICATION_CATALOG } from "../task-work-ledger/local-qualification-selection"
import {
	consumeLocalWorkingCopyQualification,
	runLocalWorkingCopyQualification,
} from "../task-work-ledger/local-working-copy-qualification"
import { admitProductExecutableObligation } from "../task-work-ledger/product-executable-obligation"

const TYPECHECK = TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR
const tempRoots: string[] = []
const SAVED_SANDBOX = process.env.CLINEMM_EXPERIMENTAL_SANDBOX

function resolveTypeScriptBinary(): string {
	const candidate = path.join(__dirname, "..", "..", "..", "node_modules", "typescript", "bin", "tsc")
	if (!fs.existsSync(candidate)) throw new Error(`the fixture requires the compiler at ${candidate}`)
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

function project(): string {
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
			include: ["./src/**/*"],
		},
		null,
		"\t",
	)}\n`
}

function manifest(bun: string, tsc: string): string {
	return `${JSON.stringify(
		{
			name: "dev02c02-subject-fixture",
			private: true,
			scripts: { "check-types": `${bun} ${tsc} --noEmit -p tsconfig.json` },
		},
		null,
		"\t",
	)}\n`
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

describe("F95 — current engineering-subject applicability", () => {
	function catalogEntry() {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
		if (entry === undefined) throw new Error(`missing catalog entry ${TYPECHECK}`)
		return entry
	}

	function createFixture(): string {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev02c02-subject-"))
		tempRoots.push(root)
		run("git", ["init", "-q"], root)
		run("git", ["config", "user.email", "dev02c02@example.invalid"], root)
		run("git", ["config", "user.name", "dev02c02"], root)
		const bun = resolveBunExecutable()
		if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
		writeAndCommit(
			root,
			{
				"apps/vscode/package.json": manifest(bun, resolveTypeScriptBinary()),
				"apps/vscode/tsconfig.json": project(),
				"apps/vscode/tsconfig.vscode-compat.json": project(),
				"apps/vscode/webview-ui/tsconfig.json": project(),
				// ACT-CLINEMM-DEV-02C-04 (F122/F116): the corrected dispatch
				// evaluates the webview leaf projects; they are policy inputs.
				"apps/vscode/webview-ui/tsconfig.app.json": project(),
				"apps/vscode/webview-ui/tsconfig.node.json": project(),
				"apps/vscode/src/subject.ts": "export const answer: number = 42\n",
				"apps/vscode/webview-ui/src/panel.ts": "export const panel: number = 1\n",
				"proto/fixture.proto": 'syntax = "proto3";\nmessage Fixture { string name = 1; }\n',
			},
			"fixture: initial subject",
		)
		return root
	}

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
				verificationPolicyFiles: [...entry.verificationPolicyFiles],
			},
			workspaceRoot: root,
		})
		if (admission === null) throw new Error("the typecheck obligation was not admitted")
		return admission
	}

	function produce(root: string, check: ReturnType<typeof admit>["check"], label: string) {
		return runLocalWorkingCopyQualification({
			manager: new CommandJobManager({ maxExecutionDeadlineMs: 300_000, maxWaitBudgetMs: 300_000 }),
			taskId: `dev02c02-subject-${label}`,
			sessionId: `dev02c02-subject-session-${label}`,
			workspaceRoot: root,
			check,
		})
	}

	/** Offer previously produced evidence to the INCUMBENT dependent-use boundary. */
	function consume(root: string, check: ReturnType<typeof admit>["check"], receipt: Awaited<ReturnType<typeof produce>>) {
		return consumeLocalWorkingCopyQualification({
			// The receipt's OWN identities, so a refusal can only ever come from
			// freshness / applicability and never from an identity mismatch.
			receipt,
			taskId: receipt.taskId,
			sessionId: receipt.sessionId,
			workspaceRoot: root,
			check,
		})
	}

	/** The implementation dimensions a change to which must invalidate evidence. */
	const DIMENSIONS: readonly (readonly [string, string, string])[] = [
		["EXTENSION_IMPLEMENTATION_SOURCE", "apps/vscode/src/subject.ts", "export const answer: number = 43\n"],
		["WEBVIEW_IMPLEMENTATION_SOURCE", "apps/vscode/webview-ui/src/panel.ts", "export const panel: number = 2\n"],
		[
			"RELEVANT_PROTOBUF_SOURCE",
			"proto/fixture.proto",
			'syntax = "proto3";\nmessage Fixture { string name = 1; int32 size = 2; }\n',
		],
	]

	test("each subject-dimension advance refuses the EARLIER receipt and requires reverification", async () => {
		const root = createFixture()
		const admission = admit(root)

		let applicable = await produce(root, admission.check, "initial")
		expect(applicable.outcome).toBe("pass")
		expect(consume(root, admission.check, applicable).accepted).toBe(true)

		for (const [dimension, relativePath, mutated] of DIMENSIONS) {
			const previous = applicable
			const previousSubject = previous.source?.subjectDigest
			expect(previousSubject).toBeDefined()

			// Advance ONLY this dimension, on the committed disposable subject.
			writeAndCommit(root, { [relativePath]: mutated }, `fixture: advance ${dimension}`)

			// 1. DEPENDENT USE of the earlier evidence must be REFUSED.
			const staleLabel = `stale-${dimension}`
			const stale = consume(root, admission.check, previous)
			expect(stale.accepted).toBe(false)

			// 2. LEGITIMATE REVERIFICATION against the ADVANCED subject.
			const reverified = await produce(root, admission.check, staleLabel)
			expect(reverified.outcome).toBe("pass")
			expect(reverified.source?.subjectDigest).not.toBe(previousSubject)
			expect(consume(root, admission.check, reverified).accepted).toBe(true)
			applicable = reverified
		}
	})

	test("the authoritative COMPILER_POLICY dimension is refused, not silently reverified", async () => {
		const root = createFixture()
		const admission = admit(root)
		const before = await produce(root, admission.check, "policy-before")
		expect(before.outcome).toBe("pass")

		writeAndCommit(
			root,
			{ "apps/vscode/tsconfig.json": project().replace("./src/**/*", "./src/subject.ts") },
			"fixture: advance COMPILER_POLICY",
		)

		const after = await produce(root, admission.check, "policy-after")
		expect(after.outcome).not.toBe("pass")
		expect(after.outcome).toBe("unavailable")
		expect(after.refusalReason).toBe("oracle_not_authorized")
	})

	/**
	 * GENERATED_DERIVATIVE exclusion plus the two supported UNCOMMITTED controls.
	 * The fixture's dispatch REPRODUCES the canonical composition (`protos` then
	 * `tsc`), so the exclusion is justified by EXECUTION, not by argument.
	 */
	function createRegeneratingFixture(): string {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), "dev02c02-generated-"))
		tempRoots.push(root)
		run("git", ["init", "-q"], root)
		run("git", ["config", "user.email", "dev02c02@example.invalid"], root)
		run("git", ["config", "user.name", "dev02c02"], root)
		const bun = resolveBunExecutable()
		if (bun === null) throw new Error("the fixture requires the Bun runtime this host resolves")
		const tsc = resolveTypeScriptBinary()
		writeAndCommit(
			root,
			{
				".gitignore": "apps/vscode/src/generated/\n",
				"apps/vscode/scripts/gen.mjs":
					'import { mkdirSync, writeFileSync } from "node:fs"\nmkdirSync("src/generated", { recursive: true })\nwriteFileSync("src/generated/types.ts", "export const generated: number = 7\\n")\n',
				"apps/vscode/package.json": `${JSON.stringify(
					{
						name: "dev02c02-generated-fixture",
						private: true,
						scripts: {
							protos: `${bun} scripts/gen.mjs`,
							"check-types": `${bun} run protos && ${bun} ${tsc} --noEmit -p tsconfig.json`,
						},
					},
					null,
					"\t",
				)}\n`,
				"apps/vscode/tsconfig.json": project(),
				"apps/vscode/tsconfig.vscode-compat.json": project(),
				"apps/vscode/webview-ui/tsconfig.json": project(),
				"apps/vscode/webview-ui/tsconfig.app.json": project(),
				"apps/vscode/webview-ui/tsconfig.node.json": project(),
				"apps/vscode/src/subject.ts": "export const answer: number = 42\n",
				"proto/fixture.proto": 'syntax = "proto3";\nmessage Fixture { string name = 1; }\n',
			},
			"fixture: regenerating subject",
		)
		return root
	}

	test("GENERATED_DERIVATIVE exclusion is safe by REGENERATION, and uncommitted controls hold", async () => {
		const root = createRegeneratingFixture()
		const admission = admit(root)
		const before = await produce(root, admission.check, "generated-before")
		expect(before.outcome).toBe("pass")
		const subject = before.source?.subjectDigest
		expect(subject).toBeDefined()

		// (a) An UNTRACKED, GIT-IGNORED derivative is mutated into something that
		// would fail the compile if it were evaluated as written.
		const generatedPath = path.join(root, "apps/vscode/src/generated/types.ts")
		fs.writeFileSync(generatedPath, 'export const generated: number = "broken"\n')

		const after = await produce(root, admission.check, "generated-after")
		// The derivative is NOT part of the source identity, and that is SAFE ONLY
		// because the authorized verification REGENERATES it before evaluating.
		expect(after.outcome).toBe("pass")
		expect(after.source?.subjectDigest).toBe(subject)
		expect(fs.readFileSync(generatedPath, "utf8")).toContain("export const generated: number = 7")

		// (b) An UNCOMMITTED mutation of a TRACKED input mints NO evidence at all.
		fs.writeFileSync(path.join(root, "apps/vscode/src/subject.ts"), "export const answer: number = 44\n")
		const dirty = await produce(root, admission.check, "dirty-tracked")
		expect(dirty.outcome).not.toBe("pass")
		expect(dirty.outcome).toBe("unavailable")
		expect(dirty.refusalReason).toBeDefined()
	})
})
