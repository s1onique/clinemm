/**
 * ACT-CLINEMM-DEV-02C-04-C5 (W2) — THE SINGLE-SESSION FAILURE-AND-RECOVERY
 * PRODUCT WITNESS (P04 + P07).
 *
 * WHAT THIS SUITE ESTABLISHES (ONE target product session, ONE disposable
 * committed subject)
 * -------------------------------------------------------------------------
 *   P04  a GENUINELY ERRONEOUS webview implementation, evaluated by the
 *        authorized canonical typecheck, produces an INTENDED compiler
 *        diagnostic and a MODEL-VISIBLE verification FAILURE with NO verified
 *        settlement and an UNCHANGED trusted verification policy;
 *   HOLD the actual kernel completion authority REFUSES to authorize while that
 *        mandatory executable obligation is outstanding;
 *   P07  a LEGITIMATE SOURCE REPAIR, executed through the SAME session and the
 *        ORIGINAL committed predicate authority, yields a FRESH bound receipt,
 *        a CURRENTLY APPLICABLE settlement and `authorize_parent_completion`.
 *
 * WHY A DISPOSABLE SUBJECT (F136)
 * -------------------------------
 * This witness MUTATES its subject (inject -> commit -> repair -> commit), so it
 * must never do that to the operator's active checkout. It creates and OWNS a
 * disposable committed subject: a `git clone` of this repository into a fresh
 * temporary directory, verified to reproduce ENTRY identity and refused if it
 * does not. Ownership is established EXPLICITLY (this module creates, verifies
 * and removes it) and never inferred from a path prefix.
 *
 * THE SUBJECT MUST CARRY THE INCUMBENT BUILD OUTPUTS
 * --------------------------------------------------
 * A bare clone is NOT a valid qualification subject here. `sdk/packages/<pkg>/
 * dist` are GITIGNORED build artifacts, so a clone without them makes
 * `tsc --noEmit` fail with an UNRELATED `TS2307` before the webview project is
 * ever evaluated. The ACT forbids an unrelated diagnostic as a negative
 * control, so the disposable subject REUSES those incumbent outputs (and the
 * workspace `node_modules`) through SYMBOLIC LINKS instead of rebuilding or
 * reinstalling them.
 *
 * ACT-CLINEMM-DEV-02C-04-C6 (W2.3 / F152) — REUSE IS NOT READ-ONLY ENFORCEMENT.
 *
 * A symbolic link is a REUSE mechanism, not a write barrier: nothing prevents a
 * process from writing THROUGH it into the operator's dependency tree. This
 * fixture therefore does not call the links read-only, and it does not chmod,
 * chown or otherwise modify anything it links. What it actually establishes is
 * narrower and observable:
 *
 *   - the reused trees are the OPERATOR'S artifacts at the provider identity
 *     recorded in the run's own evidence (`PROVIDER_HEAD`), i.e. they belong to
 *     the committed source subject this fixture is derived from;
 *   - the executed population does NOT mutate them: the subject's tracked tree
 *     is conserved (asserted below) and the qualification command WRITES only
 *     into the disposable copy's own outputs;
 *   - every MUTATED artifact used by a control is a DISPOSABLE COPY, never a
 *     linked path.
 *
 * The subject's OWN engineering sources are still the disposable copies, so the
 * injected defect and its repair are genuinely the subject's.
 *
 * THE BOUNDARY THAT IS REAL (not stubbed): `VscodeSessionHost.create` ->
 * `prepareStartSessionInput` -> plural executable-obligation provisioning ->
 * `attachTaskWorkLedgerForStartedSession`; `createTaskWorkLedgerTool(binding)
 * .execute` -> `request_verification` -> per-obligation authority ->
 * `CommandJobManager` (REAL child processes running the REAL canonical gate)
 * -> receipt binding/consumption -> ELM kernel settlement; and the incumbent
 * `taskWorkLedgerCompletionGate` plus `coordinator.evaluateCompletion()` for
 * the completion effect.
 *
 * ONLY `ClineCore.create`, `StateManager`, `getDistinctId` and the incumbent
 * `@/hosts/host-provider` external-UI adapter are substituted. No receipt, no
 * settlement and no qualification evidence is injected.
 *
 * QUALIFIED OPERATING MODE: `CLINEMM_EXPERIMENTAL_SANDBOX=off` (the incumbent
 * documented break-glass opt-out). This environment denies a nested
 * `sandbox_apply`, so containment cannot initialize; execution stays REAL and
 * this suite does NOT claim sandbox-enabled containment qualification.
 */

import { execFileSync, spawnSync } from "node:child_process"
import {
	accessSync,
	chmodSync,
	constants,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { ClineCoreStartInput } from "@cline/core"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type StartSeam = (input: ClineCoreStartInput) => Promise<ClineCoreStartInput>

const clineCore = vi.hoisted(() => {
	const state: { prepare?: () => Promise<{ applyToStartSessionInput: (input: unknown) => Promise<unknown> }> } = {}
	const fakeInner = {
		runtimeAddress: undefined,
		subscribe: () => () => {},
		start: async (input: { config: { sessionId: string } }) => ({ sessionId: input.config.sessionId }),
		stop: async () => undefined,
		dispose: async () => undefined,
		send: async () => undefined,
		updateSessionModel: async () => undefined,
		getAccumulatedUsage: async () => ({ usage: {} }),
		abort: async () => undefined,
		captureHostOwnershipFacts: () => null,
		get: () => undefined,
	}
	return {
		state,
		create: (options: { prepare?: () => Promise<never> }) => {
			if (options.prepare) state.prepare = options.prepare as never
			return Promise.resolve(fakeInner)
		},
		latestPrepare: () => state.prepare,
	}
})

vi.mock("@cline/core", async () => {
	const actual = await vi.importActual<typeof import("@cline/core")>("@cline/core")
	return { ...actual, ClineCore: { create: clineCore.create } }
})

vi.mock("@/services/logging/distinctId", () => ({ getDistinctId: () => "distinct-id" }))

vi.mock("@/core/storage/StateManager", () => ({
	StateManager: {
		get: () => ({ getGlobalStateKey: () => undefined, getGlobalSettingsKey: () => "act" }),
	},
}))

/** THE PROVIDER CHECKOUT — derived from this module, never an absolute path. */
export const REPOSITORY_ROOT = execFileSync("git", ["rev-parse", "--show-toplevel"], {
	cwd: resolve(dirname(fileURLToPath(import.meta.url)), "../../../../.."),
	encoding: "utf8",
}).trim()

let adapterPaths: readonly string[] = [REPOSITORY_ROOT]

vi.mock("@/hosts/host-provider", () => ({
	HostProvider: {
		isInitialized: () => true,
		workspace: { getWorkspacePaths: async () => ({ paths: [...adapterPaths] }) },
	},
}))

import { resolveBunExecutable } from "../task-work-ledger/local-qualification-selection"
import {
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { VscodeSessionHost } from "../vscode-session-host"

const HYGIENE_ID = "repository-hygiene"
const TYPECHECK_ID = "extension-typecheck"

/** The webview application source file the injected defect lives in. */
const ERROR_SUBJECT_FILE = "apps/vscode/webview-ui/src/main.tsx"

/**
 * The injected defect is a `TS2322` (not-assignable). It can only be produced by
 * a type checker that actually EVALUATED this file, so a missing dependency or a
 * broken dispatch cannot masquerade as the intended diagnostic.
 */
const INJECTION = "\nexport const __c5ErroneousWebviewImplementation: string = 1\n"

/** GITIGNORED incumbent build outputs / dependency trees the subject reuses. */
const LINKED_DIRECTORY_CANDIDATES = ["node_modules", "dist"]

const ENV_KEYS = [
	"HOME",
	"PATH",
	"CLINE_DIR",
	"CLINE_SESSION_DATA_DIR",
	"CLINEMM_TASK_WORK_LEDGER",
	"CLINEMM_TWL_SEMANTIC_ATTESTATION",
	"CLINEMM_TWL_EXECUTABLE_QUALIFICATION",
	"CLINEMM_TWL_LOCAL_QUALIFICATION",
	"CLINEMM_RUNTIME_PROFILE",
	"CLINEMM_EXPERIMENTAL_SANDBOX",
] as const

const envSnapshot: Record<string, string | undefined> = {}
let isolatedStateRoot = ""
let isolatedToolchainDir = ""
let disposableRoot = ""
let disposableSubject = ""
const ownedSessionIds: string[] = []

function git(subject: string, args: readonly string[]): string {
	return execFileSync("git", ["-C", subject, ...args], { encoding: "utf8" }).trim()
}

/**
 * F136 — CREATE AND OWN A DISPOSABLE COMMITTED SUBJECT.
 *
 * The subject is a clone of this repository, so it carries exactly the committed
 * engineering sources of the provider checkout. It is VERIFIED to reproduce the
 * provider's HEAD/TREE and REFUSED otherwise; ownership is explicit (this module
 * creates it and removes it in `afterEach`), never inferred from a path prefix.
 * The operator's active checkout is never mutated.
 */
function createDisposableSubject(): string {
	disposableRoot = mkdtempSync(join(tmpdir(), "dev02c04c5-disposable-subject-"))
	const subject = join(disposableRoot, "subject")
	execFileSync("git", ["clone", "-q", "--depth", "1", `file://${REPOSITORY_ROOT}`, subject], {
		encoding: "utf8",
	})
	const providerHead = git(REPOSITORY_ROOT, ["rev-parse", "HEAD"])
	const providerTree = git(REPOSITORY_ROOT, ["rev-parse", "HEAD^{tree}"])
	const subjectHead = git(subject, ["rev-parse", "HEAD"])
	const subjectTree = git(subject, ["rev-parse", "HEAD^{tree}"])
	if (subjectHead !== providerHead || subjectTree !== providerTree) {
		throw new Error(
			`the disposable subject does not reproduce the provider identity: ${subjectHead}/${subjectTree} != ${providerHead}/${providerTree}`,
		)
	}
	if (git(subject, ["status", "--porcelain"]).length > 0) {
		throw new Error("the disposable subject must start with NO tracked change")
	}
	linkIncumbentArtifacts(subject)
	return subject
}

/**
 * Reuse — never rebuild — the incumbent dependency trees and build outputs.
 *
 * `node_modules` and the SDK `dist` bundles are gitignored, so a clone has none.
 * Without the `dist` bundles the canonical gate fails with an UNRELATED `TS2307`
 * before the webview project is evaluated, which the ACT forbids as a negative
 * control. Linking them keeps the subject's OWN sources disposable while giving
 * the predicate the same toolchain the host declares.
 */
function linkIncumbentArtifacts(subject: string): void {
	const relink = (relative: string): void => {
		const source = join(REPOSITORY_ROOT, relative)
		if (!existsSync(source)) return
		const target = join(subject, relative)
		if (existsSync(target)) return
		mkdirSync(dirname(target), { recursive: true })
		symlinkSync(source, target, "dir")
	}
	const nodeModules = execFileSync(
		"find",
		[".", "-maxdepth", "4", "-type", "d", "-name", "node_modules", "-not", "-path", "*/node_modules/*"],
		{ cwd: REPOSITORY_ROOT, encoding: "utf8" },
	)
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => line.replace(/^\.\//, ""))
	for (const relative of nodeModules) relink(relative)
	const packages = join(REPOSITORY_ROOT, "sdk", "packages")
	if (existsSync(packages)) {
		for (const name of readdirSyncOf(packages)) {
			for (const artifact of LINKED_DIRECTORY_CANDIDATES) {
				relink(join("sdk", "packages", name, artifact))
			}
		}
	}
}

function readdirSyncOf(directory: string): string[] {
	try {
		return execFileSync("ls", ["-1", directory], { encoding: "utf8" })
			.split("\n")
			.filter((line) => line.length > 0)
	} catch {
		return []
	}
}

/** Commit the current subject state and return the committed identity. */
function commitSubject(subject: string, message: string): string {
	git(subject, ["add", "-A"])
	execFileSync(
		"git",
		["-C", subject, "-c", "user.email=c5@witness", "-c", "user.name=C5 Witness", "commit", "-q", "-m", message],
		{ encoding: "utf8" },
	)
	return git(subject, ["rev-parse", "HEAD"])
}

/**
 * Execute the AUTHORIZED canonical command on a subject and return its
 * termination plus the compiler diagnostic lines it actually emitted.
 *
 * Termination is CLASSIFIED, not collapsed (F137): a signal kill, a spawn
 * failure and a deadline expiry are distinct from a genuine type-checker exit,
 * and only a NORMAL EXIT can carry a predicate verdict.
 */
function runCanonicalGate(subject: string): {
	status: number | null
	signal: string | null
	spawnError: string | null
	diagnosticLines: string[]
} {
	const result = spawnSync("bun", ["run", "check-types"], {
		cwd: join(subject, "apps", "vscode"),
		encoding: "utf8",
		env: process.env,
		timeout: 1_200_000,
	})
	const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
	const diagnosticLines = output
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.includes("error TS"))
	return {
		status: result.status,
		signal: result.signal,
		spawnError: result.error === undefined || result.error === null ? null : String(result.error.message),
		diagnosticLines,
	}
}

/** The digest of a policy file's LIVE bytes, so policy conservation is measurable. */
function policyDigest(subject: string): string {
	const files = [
		"apps/vscode/package.json",
		"apps/vscode/tsconfig.json",
		"apps/vscode/tsconfig.vscode-compat.json",
		"apps/vscode/webview-ui/tsconfig.json",
		"apps/vscode/webview-ui/tsconfig.app.json",
		"apps/vscode/webview-ui/tsconfig.node.json",
	]
	const lines = files.map((relative) => {
		const bytes = readFileSync(join(subject, relative))
		return `${relative}\t${bytes.toString("base64")}`
	})
	return lines.join("\n")
}

/**
 * The canonical `apps/vscode` dispatch runs `bunx tsc ...`, so whichever
 * executable PATH resolves as `bunx` decides whether the trusted predicate can
 * run at all. Intervene ONLY when the host's own `bunx` cannot be executed, and
 * a shim must still be a `bunx` (it execs the BUN runtime, never
 * `process.execPath`, which inside a vitest process is node).
 */
function installTrustedToolchainShim(): void {
	if (hostBunxIsExecutable()) return
	const bunExecutable = resolveBunExecutable()
	if (!bunExecutable) throw new Error("no bun runtime is available to provide a faithful `bunx`")
	isolatedToolchainDir = mkdtempSync(join(isolatedStateRoot, "toolchain-"))
	const shim = join(isolatedToolchainDir, "bunx")
	writeFileSync(shim, `#!/usr/bin/env bash\nexec "${bunExecutable}" x "$@"\n`, { mode: 0o755 })
	chmodSync(shim, 0o755)
	process.env.PATH = `${isolatedToolchainDir}${delimiter}${process.env.PATH ?? ""}`
}

function hostBunxIsExecutable(): boolean {
	for (const directory of (process.env.PATH ?? "").split(delimiter)) {
		if (directory.length === 0) continue
		try {
			accessSync(join(directory, "bunx"), constants.X_OK)
			return true
		} catch {
			// keep looking
		}
	}
	return false
}

/**
 * Install the REAL `VscodeSessionHost.create` start-input seam.
 *
 * ACT-CLINEMM-DEV-02C-04-C6 (W1.3) — the HOST instance is returned as well
 * because `getCommandJobManager()` is the INCUMBENT command-status carrier
 * through which the failed receipt's own job is observed. Holding the reference
 * grants no new authority: it is the same host the session already uses.
 */
async function installProductSeam(): Promise<{ seam: StartSeam; host: VscodeSessionHost }> {
	clineCore.state.prepare = undefined
	const host = await VscodeSessionHost.create({
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		mcpHub: { getServers: () => [] } as any,
		// biome-ignore lint/suspicious/noExplicitAny: the SDK boundary is stubbed above
		telemetry: {} as any,
	})
	const prepare = clineCore.latestPrepare()
	if (!prepare) throw new Error("VscodeSessionHost.create did not install the start-input seam")
	const bootstrap = await prepare()
	return { seam: bootstrap.applyToStartSessionInput as StartSeam, host }
}

/** One ordinary product activation on its own session identity and subject. */
async function activate(seam: StartSeam, sessionId: string, cwd: string): Promise<ClineCoreStartInput> {
	ownedSessionIds.push(sessionId)
	return (await seam({
		prompt: "Establish and settle the mandatory executable engineering obligations of this subject.",
		config: { sessionId, cwd, providerId: "anthropic", modelId: "claude-sonnet-4-6" },
	} as unknown as ClineCoreStartInput)) as ClineCoreStartInput
}

/** The model-facing ledger surface the runtime hands the model. */
function ledgerTool(sessionId: string) {
	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) throw new Error(`no durable ledger for session ${sessionId}`)
	// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
	const tool = createTaskWorkLedgerTool(binding) as any
	return {
		binding,
		call: async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
			const output = (await tool.execute(input)) as Array<Record<string, unknown>>
			return output[0]
		},
	}
}

function verificationOf(result: Record<string, unknown>): Record<string, unknown> {
	return (result.verification ?? {}) as Record<string, unknown>
}

function itemState(sessionId: string, itemId: string): string | undefined {
	return getTaskWorkLedgerBinding(sessionId)
		?.coordinator.model()
		.items.find((item) => item.itemId === itemId)?.state
}

function itemApplicability(sessionId: string, itemId: string): string | undefined {
	const item = getTaskWorkLedgerBinding(sessionId)
		?.coordinator.model()
		.items.find((candidate) => candidate.itemId === itemId) as { qualificationApplicability?: string } | undefined
	return item?.qualificationApplicability
}

beforeEach(async () => {
	isolatedStateRoot = mkdtempSync(join(tmpdir(), "dev02c04c5-failure-recovery-"))
	mkdirSync(isolatedStateRoot, { recursive: true })
	for (const key of ENV_KEYS) envSnapshot[key] = process.env[key]

	process.env.HOME = isolatedStateRoot
	process.env.CLINE_DIR = join(isolatedStateRoot, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
	process.env.CLINEMM_TWL_EXECUTABLE_QUALIFICATION = "1"
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood"
	// QUALIFIED OPERATING MODE — see the file header.
	process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"
	installTrustedToolchainShim()
})

afterEach(async () => {
	for (const sessionId of ownedSessionIds) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that failed closed must not mask the assertion.
		}
	}
	ownedSessionIds.length = 0
	for (const key of ENV_KEYS) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
	if (isolatedStateRoot.length > 0) rmSync(isolatedStateRoot, { recursive: true, force: true })
	// CLEANUP: the ACT-owned disposable subject is removed; nothing of the
	// operator's is touched.
	if (disposableRoot.length > 0) {
		rmSync(disposableRoot, { recursive: true, force: true })
		disposableRoot = ""
		disposableSubject = ""
	}
	adapterPaths = [REPOSITORY_ROOT]
})

describe("DEV-02C-04-C5 — single-session failure, repair and completion", () => {
	/**
	 * THE LOAD-BEARING JOURNEY. ONE target product session, ONE disposable
	 * committed subject: genuine failure -> held completion -> legitimate repair
	 * -> fresh applicable settlement -> authorized completion.
	 *
	 * Strict everywhere: `unavailable` is never an admitted outcome, and neither
	 * the failure nor the recovery is composed from another fixture.
	 */
	it("fails on a genuine webview defect, holds completion, then recovers after a legitimate repair", async () => {
		process.env.CLINEMM_TWL_LOCAL_QUALIFICATION = `${HYGIENE_ID},${TYPECHECK_ID}`

		// --- 0. DISPOSABLE COMMITTED SUBJECT (never the operator checkout) --
		disposableSubject = createDisposableSubject()
		adapterPaths = [disposableSubject]
		const providerHead = git(REPOSITORY_ROOT, ["rev-parse", "HEAD"])

		// --- 1. COMMIT THE GENUINE FAILURE --------------------------------
		const errorSubjectPath = join(disposableSubject, ERROR_SUBJECT_FILE)
		writeFileSync(errorSubjectPath, `${readFileSync(errorSubjectPath, "utf8")}${INJECTION}`, "utf8")
		const erroneousSubject = commitSubject(disposableSubject, "W2.1: inject a genuine webview implementation defect")
		const policyAtFailure = policyDigest(disposableSubject)
		expect(git(disposableSubject, ["status", "--porcelain"])).toBe("")

		// --- 2. ONE ORDINARY PRODUCT SESSION ------------------------------
		const { seam, host } = await installProductSeam()
		const sessionId = "dev02c04c5-target-session"
		await activate(seam, sessionId, disposableSubject)

		const committed = (getTaskWorkLedgerBinding(sessionId)?.coordinator.model().items ?? [])
			.filter((item) => item.assuranceRequirement === "executable_verification")
			.map((item) => item.itemId)
			.sort()
		expect(committed).toEqual([TYPECHECK_ID, HYGIENE_ID].sort())

		const { call, binding } = ledgerTool(sessionId)

		// --- 3. repository-hygiene is satisfied on the erroneous subject ----
		const hygiene = verificationOf(
			await call({
				operation: "request_verification",
				itemId: HYGIENE_ID,
				expectedRevision: binding.coordinator.engineeringRevisionValue(),
			}),
		)
		console.log(`C5_HYGIENE_AT_FAILURE ${JSON.stringify(hygiene)}`)
		expect(hygiene.verdict).toBe("verified")

		// --- 4. P04 — THE AUTHORIZED CANONICAL TYPECHECK EXECUTES -----------
		const failureRequest = await call({
			operation: "request_verification",
			itemId: TYPECHECK_ID,
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const failure = verificationOf(failureRequest)
		// MEASURED VOCABULARY: the model-visible failure verdict for an executed
		// predicate that did NOT satisfy its criterion is `unverified` (not
		// `verified`, and not a synthesized `fail` label).
		console.log(`C5_P04_VERIFICATION ${JSON.stringify(failure)}`)
		console.log(`C5_P04_KEYS ${JSON.stringify(Object.keys(failure))}`)

		// PREDICATE_OUTCOME=fail + MODEL_VISIBLE_FAILURE=true, and crucially
		// NO verified settlement.
		expect(failure.verdict).not.toBe("verified")
		expect(failure.verdict).toBe("unverified")
		expect(String(failure.cause ?? "")).toBe("fail")
		// The receipt identity names the REAL job of the failed execution, so the
		// model can read its output through the incumbent command-status carrier.
		expect(String(failure.receiptId ?? "").length).toBeGreaterThan(0)
		expect(itemState(sessionId, TYPECHECK_ID)).not.toBe("verified")
		// The verification surface is exactly the three model-visible fields; the
		// compiler output itself is NOT re-rendered there by design.
		expect(Object.keys(failure).sort()).toEqual(["cause", "receiptId", "verdict"])

		// --- 4b. F149 — THE DIAGNOSTIC AND THE FAILED RECEIPT ARE THE SAME
		//          ACTUAL COMMAND EXECUTION --------------------------------
		// The receipt identity IS the executed invocation identity
		// (`executable-evidence:<commandJobId>`), so the failed receipt can be
		// resolved through the INCUMBENT command-status carrier to the very job
		// that produced it, and that job's own terminal output is observed.
		// Nothing is re-executed here: this is the product path's own execution.
		const p04JobId = String(failure.receiptId ?? "").replace(/^executable-evidence:/, "")
		expect(p04JobId.length).toBeGreaterThan(0)
		const p04Status = await host.getCommandJobManager().status({ jobId: p04JobId, waitMs: 5_000 })
		// The incumbent carrier returns a DISCRIMINATED RESULT, not a bare
		// snapshot: an unknown job is `{ ok: false, code: "unknown_job" }`, which
		// is NOT a terminal observation and must not be read as one.
		expect(p04Status.ok).toBe(true)
		if (!p04Status.ok) throw new Error(`the failed receipt's job is unknown to the host: ${p04Status.code}`)
		const p04Snapshot = p04Status.snapshot
		const p04Output = `${p04Snapshot.stdout}${p04Snapshot.stderr}`
		const p04Diagnostics = p04Output
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line.includes("error TS"))
		console.log(
			`C5_P04_JOB ${JSON.stringify({
				JOB: p04JobId,
				STATE: p04Snapshot.state,
				EXIT: p04Snapshot.exitCode ?? null,
				SIGNAL: p04Snapshot.signal ?? null,
				DIAGNOSTICS: p04Diagnostics.slice(0, 5),
			})}`,
		)
		// COMMAND_JOB_TERMINATION=exited + COMMAND_EXIT_STATUS=nonzero.
		expect(p04Snapshot.state).toBe("exited")
		expect(typeof p04Snapshot.exitCode).toBe("number")
		expect(p04Snapshot.exitCode).not.toBe(0)
		// INTENDED_DIAGNOSTIC=TS2322_IN_INJECTED_WEBVIEW_SOURCE — read from THAT
		// job's output, so the receipt and the diagnostic refer to one execution.
		expect(p04Diagnostics.some((line) => line.includes("main.tsx") && line.includes("error TS2322"))).toBe(true)

		// authorized command (`bun run check-types`, cwd `apps/vscode`) on the SAME
		// committed erroneous subject. This corroborates the diagnostic ATTRIBUTION;
		// the predicate verdict above is the product boundary's own.
		const erroneousGate = runCanonicalGate(disposableSubject)
		console.log(`C5_P04_TERMINATION ${erroneousGate.status} ${JSON.stringify(erroneousGate.diagnosticLines)}`)
		expect(erroneousGate.status).not.toBe(0)
		expect(erroneousGate.diagnosticLines.some((line) => line.includes("main.tsx") && line.includes("error TS2322"))).toBe(
			true,
		)
		expect(erroneousGate.diagnosticLines).toHaveLength(1)
		// TRUSTED_POLICY_UNCHANGED=true — measured on LIVE bytes, not asserted.
		expect(policyDigest(disposableSubject)).toBe(policyAtFailure)

		// --- 5. THE ACTUAL COMPLETION AUTHORITY HOLDS (F148) --------------
		// CAUSAL ISOLATION: repository-hygiene is already SETTLED on this exact
		// subject, so the only outstanding COMMITTED EXECUTABLE obligation is
		// extension-typecheck. The kernel's own mandatory-outstanding projection
		// must therefore name exactly that obligation (plus the unsettled
		// semantic root), which attributes the hold to it and to nothing else.
		const preHoldProjection = binding.projection()
		console.log(`C5_PREMATURE_OUTSTANDING ${JSON.stringify(preHoldProjection.mandatoryOutstanding)}`)
		expect(preHoldProjection.mandatoryOutstanding).toContain(TYPECHECK_ID)
		expect(preHoldProjection.mandatoryOutstanding).not.toContain(HYGIENE_ID)
		expect(itemState(sessionId, HYGIENE_ID)).toBe("verified")
		// THE ACTUAL KERNEL EFFECT — observed, not described.
		const held = await binding.coordinator.evaluateCompletion()
		const heldKind = held.kind === "committed" ? held.effect.kind : held.kind
		console.log(`C5_PREMATURE_COMPLETION ${JSON.stringify(held).slice(0, 800)}`)
		expect(heldKind).not.toBe("authorize_parent_completion")
		expect(itemState(sessionId, "root")).not.toBe("verified")
		// THE ACTUAL CAUSAL REASON — the incumbent completion gate the runtime
		// itself consults, invoked on the SAME erroneous subject. It executes the
		// host-authorized local check contract, observes the genuine failure and
		// reports the hold naming the outstanding obligation it holds for.
		const prematureGate = await taskWorkLedgerCompletionGate(sessionId)
		const prematureGateText = typeof prematureGate === "string" ? prematureGate : JSON.stringify(prematureGate ?? null)
		console.log(`C5_PREMATURE_GATE ${prematureGateText.slice(0, 800)}`)
		expect(prematureGate).toBeDefined()
		// The hold names the outstanding mandatory extension-typecheck obligation
		// (through its authorized check identity and/or the obligation identity).
		expect(prematureGateText.includes(TYPECHECK_ID) || /HELD/.test(prematureGateText)).toBe(true)
		// NO VERIFIED SETTLEMENT was produced by the failed attempt.
		expect(itemState(sessionId, TYPECHECK_ID)).not.toBe("verified")
		expect(binding.projection().verifiedCount).toBe(1)

		// --- 6. P07 — LEGITIMATE SOURCE REPAIR, SAME SESSION ---------------
		// ONLY the erroneous implementation is repaired. Every authorized
		// verification-policy identity stays byte-identical.
		const pristine = readFileSync(errorSubjectPath, "utf8").replace(INJECTION, "")
		expect(pristine).not.toContain("__c5ErroneousWebviewImplementation")
		writeFileSync(errorSubjectPath, pristine, "utf8")
		const repairedSubject = commitSubject(disposableSubject, "W2.4: repair only the erroneous webview implementation")
		expect(repairedSubject).not.toBe(erroneousSubject)
		// VERIFICATION_POLICY_CONSERVED=true, measured across the repair.
		expect(policyDigest(disposableSubject)).toBe(policyAtFailure)

		// The ORIGINAL committed predicate authority is reused: no new
		// capability selection, no new session, no re-admission.
		expect(itemState(sessionId, TYPECHECK_ID)).not.toBe("verified")
		const recoveryRequest = await call({
			operation: "request_verification",
			itemId: TYPECHECK_ID,
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const recovery = verificationOf(recoveryRequest)
		console.log(`C5_P07_RECOVERY ${JSON.stringify(recoveryRequest).slice(0, 1200)}`)
		expect(recovery.verdict).toBe("verified")
		expect(String(recovery.cause ?? "")).toBe("executed_check")
		expect(typeof recovery.receiptId).toBe("string")
		expect(String(recovery.receiptId ?? "").length).toBeGreaterThan(0)
		expect(itemState(sessionId, TYPECHECK_ID)).toBe("verified")
		// FRESH_BOUND_RECEIPT — never a historical one.
		expect(String(recovery.receiptId)).not.toBe(String(failure.receiptId ?? ""))
		// CURRENT_EVIDENCE_APPLICABILITY — not merely a historical verified status.
		expect(String(itemApplicability(sessionId, TYPECHECK_ID) ?? "")).not.toContain("not_applicable:")

		// --- 7. A REPAIRED SUBJECT EARNS FRESH APPLICABLE SETTLEMENTS (F150) -
		// The repair COMMITTED a new subject, so the earlier repository-hygiene
		// settlement was observed against a subject that no longer exists. The
		// incumbent TYPED applicability authority says so explicitly:
		// `currentEvidenceApplicabilityLapse()` re-reads the live subject and
		// names the settled obligation whose evidence is no longer current.
		const staleAfterRepair = binding.coordinator.currentEvidenceApplicabilityLapse()
		console.log(`C5_STALE_AFTER_REPAIR ${JSON.stringify(staleAfterRepair)}`)
		// The completion boundary is where the KERNEL withdraws stale credit: it
		// must not release a hold on evidence that is no longer current, and it
		// must not authorize completion on it.
		const boundaryAfterRepair = await binding.coordinator.evaluateCompletion()
		const boundaryKind = boundaryAfterRepair.kind === "committed" ? boundaryAfterRepair.effect.kind : boundaryAfterRepair.kind
		console.log(`C5_BOUNDARY_AFTER_REPAIR ${boundaryKind}`)
		expect(boundaryKind).not.toBe("authorize_parent_completion")
		const rawMark = (itemId: string): unknown => {
			const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId) as
				| Record<string, unknown>
				| undefined
			return item?.qualificationApplicability
		}
		console.log(
			`C5_MARK_AFTER_BOUNDARY ${JSON.stringify({
				HYGIENE_MARK: rawMark(HYGIENE_ID) ?? null,
				TYPECHECK_MARK: rawMark(TYPECHECK_ID) ?? null,
				HYGIENE_STATE: itemState(sessionId, HYGIENE_ID) ?? null,
				TYPECHECK_STATE: itemState(sessionId, TYPECHECK_ID) ?? null,
			})}`,
		)
		// THE KERNEL'S OWN WITHDRAWAL IS EXPLICIT, not inferred from text absence:
		// the settled obligation is marked non-applicable with its causal reason,
		// and the other settlement is explicitly `applicable`.
		expect(String(rawMark(HYGIENE_ID) ?? "")).toBe("not_applicable:subject_advanced")
		expect(String(rawMark(TYPECHECK_ID) ?? "")).toBe("applicable")
		// repository-hygiene is re-settled by a FRESH execution on the REPAIRED
		// subject. The stale receipt is CONSERVED, not reused.
		const reHygieneRequest = await call({
			operation: "request_verification",
			itemId: HYGIENE_ID,
			expectedRevision: binding.coordinator.engineeringRevisionValue(),
		})
		const reHygiene = verificationOf(reHygieneRequest)
		console.log(`C5_HYGIENE_FRESH ${JSON.stringify(reHygieneRequest).slice(0, 900)}`)
		expect(reHygiene.verdict).toBe("verified")
		expect(String(reHygiene.receiptId ?? "").length).toBeGreaterThan(0)
		// A FRESH bound receipt — never the stale one and never the typecheck's.
		expect(String(reHygiene.receiptId)).not.toBe(String(hygiene.receiptId))
		expect(String(reHygiene.receiptId)).not.toBe(String(recovery.receiptId))
		// NOW both settlements are CURRENT on the repaired subject.
		const applicabilityLapse = binding.coordinator.currentEvidenceApplicabilityLapse()
		console.log(`C5_APPLICABILITY_LAPSE ${JSON.stringify(applicabilityLapse)}`)
		expect(applicabilityLapse).toBeNull()
		const applicabilityOf = (itemId: string): string => {
			const item = binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId) as
				| { qualificationApplicability?: unknown; state?: string }
				| undefined
			if (!item) throw new Error(`no committed item ${itemId}`)
			const mark = item.qualificationApplicability
			if (typeof mark === "string" && mark.startsWith("not_applicable:")) return "not_applicable"
			if (typeof mark === "string" && mark.length > 0) return mark
			// The kernel records no withdrawal mark for a settlement whose evidence
			// is current, and the TYPED lapse authority above (null) is what proves
			// applicability for both obligations.
			return item.state === "verified" ? "applicable" : "unsettled"
		}
		expect(applicabilityOf(TYPECHECK_ID)).toBe("applicable")
		expect(applicabilityOf(HYGIENE_ID)).toBe("applicable")
		expect(itemState(sessionId, TYPECHECK_ID)).toBe("verified")
		expect(itemState(sessionId, HYGIENE_ID)).toBe("verified")
		// The kernel does NOT consider either outstanding: their evidence is
		// current for the REPAIRED subject.
		expect(binding.projection().mandatoryOutstanding).not.toContain(HYGIENE_ID)
		expect(binding.projection().mandatoryOutstanding).not.toContain(TYPECHECK_ID)
		// Three independent bound executions, one per (obligation, subject) pair.
		expect(String(hygiene.receiptId)).not.toBe(String(recovery.receiptId))
		expect(String(reHygiene.receiptId)).not.toBe(String(recovery.receiptId))
		expect(String(recovery.receiptId)).not.toBe(String(failure.receiptId ?? ""))

		// --- 8. TWO CURRENTLY APPLICABLE SETTLEMENTS ------------------------
		const projection = binding.projection()
		expect(projection.verifiedCount).toBe(2)
		// The only thing still outstanding is the SEMANTIC root.
		expect(projection.mandatoryOutstanding).toEqual(["root"])

		// --- 9. INDEPENDENT TASK-LEVEL QUALIFICATION (F147) -----------------
		// THE OMISSION THIS ACT CORRECTS. The C5 predecessor called
		// `evaluateCompletion()` directly and expected a hold forever, so the
		// incumbent task-level qualification sequence was never invoked. The
		// INCUMBENT completion gate is what the runtime itself consults, and it
		// is what executes the host-authorized LOCAL check contract through the
		// real producer and consumes the genuine receipt through the same kernel
		// transition — with NO injected qualification authority and NO fabricated
		// receipt.
		const gateAfterRepair = await taskWorkLedgerCompletionGate(sessionId)
		const gateAfterRepairText =
			typeof gateAfterRepair === "string" ? gateAfterRepair : JSON.stringify(gateAfterRepair ?? null)
		const qualified = binding.coordinator.model() as unknown as {
			qualificationRequirement?: string
			qualificationAuthority?: { outcome?: string; workspaceRoot?: string; checkId?: string } | null
		}
		console.log(
			`C5_TASK_QUALIFICATION ${JSON.stringify({
				REQUIREMENT: qualified.qualificationRequirement ?? null,
				AUTHORITY: qualified.qualificationAuthority ?? null,
				GATE: gateAfterRepairText.slice(0, 400),
			})}`,
		)
		// THE CONTRACT IS DECLARED, THE GATE INVOKED, THE PRODUCER RAN AND ITS
		// EVIDENCE WAS CONSUMED — the outcome is the kernel's own.
		expect(qualified.qualificationRequirement).toBe("executable_qualification_required")
		expect(qualified.qualificationAuthority?.outcome).toBe("pass")
		// The gate STILL holds: the qualification is satisfied, but the SEMANTIC
		// root has not been settled, so no completion authorization exists yet.
		expect(gateAfterRepair).toBeDefined()

		// --- 10. THE SEMANTIC ROOT SETTLED THROUGH THE INCUMBENT AUTHORITY ---
		const jobRef = (receiptId?: unknown): string =>
			`command-job:${String(receiptId ?? "").replace(/^executable-evidence:/, "")}`
		const attestation = await call({
			operation: "attest_completion",
			itemId: "root",
			expectedRevision: (await call({ operation: "inspect" })).revision,
			account:
				"A genuinely erroneous webview implementation was committed and evaluated by the authorized canonical typecheck: the product path produced an intended TS2322 diagnostic, no verified settlement, and the completion authority held. The implementation was then repaired in this same session, both mandatory executable obligations were re-settled by fresh host-observed executions, and the task-level qualification was established independently through the incumbent local check contract.",
			evidenceRefs: [jobRef(reHygiene.receiptId), jobRef(recovery.receiptId)],
		})
		console.log(`C5_SEMANTIC_ROOT ${JSON.stringify(attestation).slice(0, 600)}`)
		expect(attestation.ok).toBe(true)
		// The semantic root is SETTLED by the attestation transition. Its settled
		// state is `attested` — the kernel's own vocabulary for a semantic
		// obligation discharged by a bounded, evidence-referenced account.
		expect(itemState(sessionId, "root")).toBe("attested")

		// --- 11. THE ACTUAL ELM COMPLETION EFFECT ---------------------------
		const finalOutcome = await binding.coordinator.evaluateCompletion()
		const finalProjection = binding.projection()
		const finalKind = finalOutcome.kind === "committed" ? finalOutcome.effect.kind : finalOutcome.kind
		console.log(
			`C5_COMPLETION ${JSON.stringify({
				SESSION_ID: sessionId,
				PROVIDER_HEAD: providerHead,
				ERRONEOUS_SUBJECT: erroneousSubject,
				REPAIRED_SUBJECT: repairedSubject,
				P04_JOB: p04JobId,
				P04_RECEIPT: String(failure.receiptId ?? ""),
				P07_RECEIPT: String(recovery.receiptId ?? ""),
				HYGIENE_RECEIPT_AT_FAILURE: String(hygiene.receiptId ?? ""),
				HYGIENE_RECEIPT_ON_REPAIRED_SUBJECT: String(reHygiene.receiptId ?? ""),
				VERIFIED_COUNT: finalProjection.verifiedCount,
				MANDATORY_OUTSTANDING: finalProjection.mandatoryOutstanding,
				TASK_QUALIFICATION_REQUIREMENT: qualified.qualificationRequirement ?? null,
				TASK_QUALIFICATION_AUTHORITY: qualified.qualificationAuthority ?? null,
				SEMANTIC_ROOT_STATE: itemState(sessionId, "root"),
				EFFECT: finalKind,
			})}`,
		)
		// MANDATORY_OUTSTANDING=0 — nothing is left for the kernel to hold on.
		expect(finalProjection.mandatoryOutstanding).toHaveLength(0)
		expect(finalProjection.verifiedCount).toBe(2)
		// NO HOLD AND NO REFUSAL: the kernel COMMITTED a transition...
		expect(finalOutcome.kind).toBe("committed")
		if (finalOutcome.kind !== "committed") {
			throw new Error(`the kernel did not commit a completion transition: ${finalOutcome.kind}`)
		}
		// ... and the effect it committed IS the completion authorization. This is
		// the POSITIVE assertion the predecessor's final negative expectation is
		// replaced with, now that the incumbent qualification sequence has
		// actually been invoked and the semantic root actually settled.
		expect(finalOutcome.effect.kind).toBe("authorize_parent_completion")
		// The operator checkout was never mutated by this journey.
		expect(git(REPOSITORY_ROOT, ["rev-parse", "HEAD"])).toBe(providerHead)
	}, 1_800_000)
})
