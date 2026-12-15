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
import { appendFileSync, realpathSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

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

/**
 * ACT-CLINEMM-DEV-02C-04-C3 (W4/F137) — TERMINATION IS CLASSIFIED, NOT COLLAPSED.
 *
 * The predecessor returned `result.status ?? -1`. Under that collapse a signal
 * kill, a spawn failure (`ENOENT` for a missing `bun`) and a deadline expiry all
 * became the SAME number as a genuine type-checker exit, so a control that never
 * actually ran could be scored. Termination is now a discriminated observation
 * and only a NORMAL EXIT can carry a predicate verdict.
 */
type Termination =
	| { readonly kind: "exited"; readonly exit: number }
	| { readonly kind: "signalled"; readonly signal: string }
	| { readonly kind: "spawn_error"; readonly message: string }
	| { readonly kind: "timeout" }

interface GateObservation {
	readonly termination: Termination
	readonly output: string
}

/** The deadline a single canonical composition is allowed before it is a timeout. */
const GATE_DEADLINE_MS = 1_200_000

/** Run the ACTUAL canonical command and CLASSIFY its termination. */
function runCanonicalGate(subject: string): GateObservation {
	const result = spawnSync("bun", ["run", "check-types"], {
		cwd: join(subject, "apps", "vscode"),
		encoding: "utf8",
		env: process.env,
		timeout: GATE_DEADLINE_MS,
	})
	const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
	if (result.error !== undefined && result.error !== null) {
		const code = (result.error as { code?: string }).code
		if (code === "ETIMEDOUT") return { termination: { kind: "timeout" }, output }
		return { termination: { kind: "spawn_error", message: String(result.error.message ?? result.error) }, output }
	}
	if (result.signal !== null && result.signal !== undefined) {
		return { termination: { kind: "signalled", signal: result.signal }, output }
	}
	return { termination: { kind: "exited", exit: result.status ?? -1 }, output }
}

/**
 * ACT-CLINEMM-DEV-02C-04-C3 (W4/F136) — NO IMPLICIT OPERATOR CHECKOUT.
 *
 * The predecessor defaulted to `git rev-parse --show-toplevel` of its own CWD,
 * i.e. the operator's ACTIVE CHECKOUT, and then mutated that checkout five
 * times in a row. That is a fail-open: a driver whose entire purpose is
 * `inject -> gate -> restore` must never acquire a subject implicitly. An
 * explicit `--subject` is now MANDATORY and an absent one is refused.
 */
function parseSubject(argv: readonly string[]): string {
	const index = argv.indexOf("--subject")
	if (index >= 0 && argv[index + 1] !== undefined) return argv[index + 1] as string
	return ""
}

/** One control's measured outcome, plus its pass/fail judgement. */
function evaluate(control: Control, observed: GateObservation): { passed: boolean; outcome: string } {
	const diagnostics = observed.output.split("\n").filter((line) => line.includes("error TS"))
	const exitCode = observed.termination.kind === "exited" ? observed.termination.exit : null
	const terminationLabel =
		observed.termination.kind === "exited"
			? `exited(${observed.termination.exit})`
			: observed.termination.kind === "signalled"
				? `signalled(${observed.termination.signal})`
				: observed.termination.kind === "timeout"
					? "timeout"
					: `spawn_error(${observed.termination.message})`
	const intended =
		control.expectDiagnostic === undefined
			? undefined
			: diagnostics.find(
					(line) => line.includes(control.expectDiagnostic as string) && line.includes("error TS2322"),
				)
	const diagnosticMatches =
		control.expectDiagnostic === undefined ? diagnostics.length === 0 : intended !== undefined
	// F137: a non-normal termination can never carry a predicate verdict — not
	// even towards "fail", because a kill or a spawn error means the checker
	// never produced an answer about THIS control's injection.
	const passed =
		exitCode === null
			? false
			: control.expectExit === "zero"
				? exitCode === 0 && diagnosticMatches
				: exitCode !== 0 && diagnosticMatches
	return {
		passed,
		outcome: [
			`CONTROL=${control.id}`,
			`INJECTED=${control.injectInto ?? "none"}`,
			`TERMINATION=${terminationLabel}`,
			`EXIT=${exitCode ?? -1}`,
			`DIAGNOSTIC_COUNT=${diagnostics.length}`,
			`INTENDED_DIAGNOSTIC=${intended?.trim() ?? "none"}`,
			`OUTCOME=${passed ? "PASS" : "FAIL"}`,
		].join(" "),
	}
}

/**
 * ACT-CLINEMM-DEV-02C-04-C5 (W4/F136) — AN EXPLICIT SUBJECT IS NOT YET AN OWNED
 * SUBJECT.
 *
 * The predecessor made `--subject` mandatory, which prevents the driver from
 * ACQUIRING a subject implicitly. It does not prevent the operator from PASSING
 * the active checkout, which the driver then mutates five times in a row. A path
 * is not ownership: `--subject $PWD` is syntactically explicit and still
 * destructive.
 *
 * The driver therefore REFUSES the operator's active checkout as a mutable
 * qualification subject. The check is not a path-prefix guess: it compares the
 * subject's own canonical git top level against the canonical git top level of
 * this repository, so a symlinked or differently-spelled path to the same tree
 * is refused too. A disposable subject (a clone or a worktree that is not this
 * checkout) is admitted.
 *
 * ACT-CLINEMM-DEV-02C-04-C6 (W2.2 / F151) — THE OWNERSHIP CONTEXT IS NOT THE
 * INVOCATION CWD.
 *
 * The C5 form of this guard ran `git rev-parse --show-toplevel` with NO `-C`,
 * so it resolved the "operator checkout" from whatever directory the driver
 * happened to be STARTED in. That is a fail-open in one direction and a
 * false refusal in the other:
 *
 *   - started from ANY foreign directory (a disposable clone, a shell that
 *     happens to sit somewhere else) the operator checkout was reported to be
 *     that directory, so a `--subject` naming the REAL active checkout was
 *     ADMITTED and mutated — the protection was bypassed by the CWD alone;
 *   - started from inside a disposable clone, that clone was reported to be the
 *     "operator checkout" and was REFUSED — an owned disposable subject denied.
 *
 * The authoritative context is the DRIVER'S OWN location (an explicit, CWD-
 * independent anchor), and both sides are normalized through the real
 * filesystem, so a symlink alias cannot dodge the comparison. When the context
 * cannot be established the driver FAILS CLOSED and mutates nothing.
 */
const DRIVER_DIRECTORY = dirname(fileURLToPath(import.meta.url))

/** The real filesystem identity of a path, so an alias cannot dodge the guard. */
function canonicalIdentity(target: string): string {
	try {
		return realpathSync(target)
	} catch {
		return resolve(target)
	}
}

/** The operator/source checkout, derived from the DRIVER — never from the CWD. */
function operatorCheckoutTopLevel(): string | null {
	try {
		const top = execFileSync("git", ["-C", DRIVER_DIRECTORY, "rev-parse", "--show-toplevel"], {
			encoding: "utf8",
		}).trim()
		if (top.length === 0) return null
		return canonicalIdentity(top)
	} catch {
		return null
	}
}

/** The subject's own git top level, normalized, or `null` when it is not a repository. */
function subjectTopLevel(subject: string): string | null {
	try {
		// NOTE: the module-level `git()` helper does NOT trim, so the comparison
		// must normalize both sides or a trailing newline makes every subject look
		// "not the operator checkout".
		const top = git(subject, ["rev-parse", "--show-toplevel"]).trim()
		if (top.length === 0) return null
		return canonicalIdentity(top)
	} catch {
		return null
	}
}

function main(): number {
	const subject = parseSubject(process.argv.slice(2))
	if (subject.length === 0) {
		console.log("CANONICAL_ORACLE_DRIVER=REFUSED_NO_EXPLICIT_SUBJECT")
		console.log("reason=--subject is mandatory; the operator checkout is never the implicit subject")
		return 2
	}
	// F151: the ownership CONTEXT must be established explicitly. If the driver
	// cannot determine which checkout it protects, it mutates nothing.
	const operator = operatorCheckoutTopLevel()
	if (operator === null) {
		console.log("CANONICAL_ORACLE_DRIVER=REFUSED_NO_OWNERSHIP_CONTEXT")
		console.log(
			"reason=the driver could not establish the authoritative operator checkout identity; refusing to mutate any subject",
		)
		return 2
	}
	const subjectTop = subjectTopLevel(subject)
	if (subjectTop === null) {
		console.log("CANONICAL_ORACLE_DRIVER=REFUSED_UNRECOGNIZED_SUBJECT")
		console.log(`reason=--subject does not resolve to a git working tree: ${subject}`)
		return 2
	}
	// F136: an explicit path to the ACTIVE checkout is still not an OWNED subject.
	// The comparison is on REAL filesystem identities, so an alias is refused too.
	if (subjectTop === operator) {
		console.log("CANONICAL_ORACLE_DRIVER=REFUSED_OPERATOR_CHECKOUT_AS_SUBJECT")
		console.log("reason=the driver mutates its subject; pass a disposable clone or worktree, never the active checkout")
		return 2
	}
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
