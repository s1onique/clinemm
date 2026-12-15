#!/usr/bin/env bun
/**
 * ACT-CLINEMM-DEV-02C-04-C2 (W4) — THE PERMANENT CANONICAL-ORACLE WITNESSES.
 *
 * WHAT THIS ESTABLISHES
 * ---------------------
 * The corrected canonical predicate for the extension subject is the
 * repository's own gate, `cd apps/vscode && bun run check-types`, which is a
 * COMPOSITION: `bun run protos`, `tsc --noEmit` (extension project),
 * `tsc -p tsconfig.vscode-compat.json --noEmit`, and then the webview LEAF
 * dispatch `tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.node.json`.
 * A predicate is only trustworthy if it can be shown to PASS a clean subject
 * and to FAIL, with correctly attributed diagnostics, on genuinely broken
 * ones — including each webview leaf project SEPARATELY. A vacuous solution
 * file compile cannot exhibit C03 and C04 as distinct, correctly attributed
 * failures.
 *
 *   C01_CANONICAL_CLEAN_SUBJECT_PASS         exit 0, no `error TS`
 *   C02_EXTENSION_IMPLEMENTATION_ERROR_FAIL  extension source error
 *   C03_WEBVIEW_APPLICATION_ERROR_FAIL       webview application error
 *   C04_WEBVIEW_NODE_TOOLING_ERROR_FAIL      webview node-tooling error
 *   C05_LEGITIMATE_SOURCE_REPAIR_PASS        restored subject, exit 0
 *
 * WHY A STANDALONE DRIVER AND NOT A UNIT SUITE
 * --------------------------------------------
 * Each control is a COMPLETE canonical build (inject -> gate -> restore), so
 * folding this into the ordinary fast unit population would impose five full
 * canonical builds on every test run. Per the ACT this is a deterministic,
 * EXPLICITLY INVOKED qualification driver for release qualification and
 * targeted engineering regression:
 *
 *     bun scripts/canonical-oracle-controls.ts [--subject <repo-root>]
 *
 * FIXTURE DISCIPLINE
 * ------------------
 *   * The subject must have NO tracked changes to start with (`git status
 *     --porcelain` empty) — fail closed otherwise, because "restore" cannot be
 *     trusted in a tree whose baseline is unknown.
 *   * Every injected control is undone in a `finally` block with
 *     `git checkout -- <file>`, and the run ends by asserting no tracked
 *     residue and an unchanged subject tree.
 *   * No environment variable is overridden, so nothing needs restoring; the
 *     child inherits this process's environment only.
 *   * Terminal outcomes are reported as measured: the exit status AND the
 *     intended diagnostic must both match, or the control reports FAILED.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { join } from "node:path"

/** A control: whether the subject is mutated, and what the gate must say. */
interface Control {
	readonly id: string
	/** Subject-relative file to inject into; absent means "leave it alone". */
	readonly injectInto?: string
	/** Expected exit status class of `bun run check-types`. */
	readonly expectExit: "zero" | "nonzero"
	/** Substring the emitted diagnostics MUST contain when a failure is expected. */
	readonly expectDiagnostic?: string
}

const CONTROLS: readonly Control[] = [
	{ id: "C01_CANONICAL_CLEAN_SUBJECT_PASS", expectExit: "zero" },
	{
		id: "C02_EXTENSION_IMPLEMENTATION_ERROR_FAIL",
		injectInto: "apps/vscode/src/extension.ts",
		expectExit: "nonzero",
		expectDiagnostic: "src/extension.ts",
	},
	{
		id: "C03_WEBVIEW_APPLICATION_ERROR_FAIL",
		injectInto: "apps/vscode/webview-ui/src/main.tsx",
		expectExit: "nonzero",
		expectDiagnostic: "src/main.tsx",
	},
	{
		id: "C04_WEBVIEW_NODE_TOOLING_ERROR_FAIL",
		injectInto: "apps/vscode/webview-ui/vite.config.ts",
		expectExit: "nonzero",
		expectDiagnostic: "vite.config.ts",
	},
	{ id: "C05_LEGITIMATE_SOURCE_REPAIR_PASS", expectExit: "zero" },
]

/**
 * The injected defect. `TS2322` (not-assignable) is deliberately a TYPING
 * error: it can only be produced by a type checker that actually evaluated the
 * file, so a missing dependency or a broken dispatch cannot masquerade as a
 * predicate failure. The declaration is EXPORTED so a `noUnusedLocals` rule
 * cannot substitute a different diagnostic.
 */
const INJECTION = "\nexport const __canonicalOracleControl: string = 1\n"


function git(subject: string, args: readonly string[]): string {
	return execFileSync("git", ["-C", subject, ...args], { encoding: "utf8" })
}

/** Whether the subject carries any tracked change. */
function trackedResidue(subject: string): string {
	return git(subject, ["status", "--porcelain"]).trim()
}

/** Run the ACTUAL canonical command and return its status and diagnostics. */
function runCanonicalGate(subject: string): { exit: number; output: string } {
	const result = spawnSync("bun", ["run", "check-types"], {
		cwd: join(subject, "apps", "vscode"),
		encoding: "utf8",
		env: process.env,
	})
	const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
	return { exit: result.status ?? -1, output }
}

function parseSubject(argv: readonly string[]): string {
	const index = argv.indexOf("--subject")
	if (index >= 0 && argv[index + 1] !== undefined) return argv[index + 1] as string
	return execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim()
}

/** One control's measured outcome, plus its pass/fail judgement. */
function evaluate(
	control: Control,
	observed: { exit: number; output: string },
): { passed: boolean; outcome: string } {
	const diagnostics = observed.output.split("\n").filter((line) => line.includes("error TS"))
	const exitMatches =
		control.expectExit === "zero" ? observed.exit === 0 : observed.exit !== 0 && diagnostics.length > 0
	const intended =
		control.expectDiagnostic === undefined
			? undefined
			: diagnostics.find(
					(line) => line.includes(control.expectDiagnostic as string) && line.includes("error TS2322"),
				)
	const diagnosticMatches =
		control.expectDiagnostic === undefined ? diagnostics.length === 0 : intended !== undefined
	const passed = exitMatches && diagnosticMatches
	return {
		passed,
		outcome: [
			`CONTROL=${control.id}`,
			`INJECTED=${control.injectInto ?? "none"}`,
			`EXIT=${observed.exit}`,
			`DIAGNOSTIC_COUNT=${diagnostics.length}`,
			`INTENDED_DIAGNOSTIC=${intended?.trim() ?? "none"}`,
			`OUTCOME=${passed ? "PASS" : "FAIL"}`,
		].join(" "),
	}
}

function main(): number {
	const subject = parseSubject(process.argv.slice(2))
	const head = git(subject, ["rev-parse", "HEAD"]).trim()
	const tree = git(subject, ["rev-parse", "HEAD^{tree}"]).trim()
	console.log(`CANONICAL_ORACLE_SUBJECT=${subject}`)
	console.log(`CANONICAL_ORACLE_SUBJECT_HEAD=${head}`)
	console.log(`CANONICAL_ORACLE_SUBJECT_TREE=${tree}`)

	const initialResidue = trackedResidue(subject)
	if (initialResidue.length > 0) {
		console.log("CANONICAL_ORACLE_DRIVER=REFUSED_DIRTY_SUBJECT")
		console.log(initialResidue)
		return 2
	}

	let failures = 0
	for (const control of CONTROLS) {
		try {
			if (control.injectInto !== undefined) {
				appendFileSync(join(subject, control.injectInto), INJECTION, "utf8")
			}
			const { passed, outcome } = evaluate(control, runCanonicalGate(subject))
			if (!passed) failures += 1
			console.log(outcome)
		} finally {
			if (control.injectInto !== undefined) {
				git(subject, ["checkout", "--", control.injectInto])
			}
		}
	}

	const finalResidue = trackedResidue(subject)
	const treeAfter = git(subject, ["rev-parse", "HEAD^{tree}"]).trim()
	console.log(`CANONICAL_ORACLE_CONTROLS=${CONTROLS.length - failures}/${CONTROLS.length}`)
	console.log(`FIXTURE_RESIDUE=${finalResidue.length === 0 ? "none" : finalResidue}`)
	console.log(`SUBJECT_TREE_CONSERVED=${treeAfter === tree}`)
	// The driver must never leave the subject mutated.
	if (finalResidue.length > 0 || treeAfter !== tree) return 3
	return failures === 0 ? 0 : 1
}

if (import.meta.main) {
	process.exit(main())
}
