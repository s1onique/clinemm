// ACT-CLINEMM-VTK-08-C7 W2 / ACT-CLINEMM-VTK-08-C8 W1 — PRODUCTION-MUTATION
// PRODUCER for the registered composite `vtk-08-completion-admission` target.
//
// The eight mutation FAMILIES (M01-M08) have individual historical kills in the
// C6/C7 evidence roots, but no committed gate-invocable runner ever re-executed
// them. This producer closes that gap: every REGISTERED variant is reconstructed
// as anchored surgical edits applied to an ISOLATED SCRATCH SIBLING COPY of the
// real production module (so relative imports still resolve), a copy of the REAL
// witness suite imports that scratch module, and the REAL designated case must
// FAIL with its own assertion. A kill is NEVER inferred from a non-zero exit.
//
// Per-variant classification (never a kill unless the designated case failed):
//   KILLED            designated case failed, its assertion reason recorded
//   SURVIVED          designated case passed under the mutation
//   INVALID_MUTANT    anchor not unique, digest unchanged, or the mutated module
//                     was not actually imported by the executed witness copy
//   INFRA_ERROR       spawn failure / signal / timeout / unreadable report
//   UNEXPECTED_FAILURE any other outcome (wrong/missing/multiple case, etc.)
//   NOT_EXECUTED      variant never ran
//
// The tracked worktree is never mutated: every scratch file is removed in a
// `finally`, and the producer asserts the tracked/untracked baseline is
// conserved at the end.
//
// Usage: VTK08_EVIDENCE_OUT=<fresh dir> bun tools/formal-verification/verification/vtk08c7.production-mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { VTK08_MODEL, VTK08_MODEL_SHA, VTK08_PRODUCTION_MUTANT_IDS, VTK08_WITNESS_SUITES } from "../gate/kernels"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const APPS = join(REPO, "apps/vscode")
const GATE = "tools/formal-verification/verification/vtk08c7.production-mutants.ts"
const COORDINATOR = "apps/vscode/src/sdk/sdk-session-event-coordinator.ts"
const NOTIFY = "apps/vscode/src/sdk/background-notify-coordinator.ts"
const SESSION_HOST = "apps/vscode/src/sdk/task-work-ledger/session-host.ts"
const TWL_COORDINATOR = "apps/vscode/src/sdk/task-work-ledger/coordinator.ts"
const SESSION_BINDING = "apps/vscode/src/sdk/task-work-ledger/session-binding.ts"
const WITNESS = "apps/vscode/src/sdk/__tests__/vtk08c6.adversarial-correspondence.witness.test.ts"

const sha256 = (value: string | Buffer): string => createHash("sha256").update(value).digest("hex")

interface Edit {
	/** EXACT production text to replace; must occur exactly once. */
	readonly from: string
	/** Replacement text (the surgical mutation). */
	readonly to: string
}

interface VariantSpec {
	readonly id: string
	readonly family: string
	readonly defect: string
	/** Repo-relative production module mutated in an isolated scratch copy. */
	readonly module: string
	/** The ONE logical mutation (1..n anchored edits of the same defect). */
	readonly edits: readonly Edit[]
	/**
	 * Modules ABOVE the mutated module, ordered from it upward to the module the
	 * witness imports. Each is shadowed with a scratch copy that imports the
	 * scratch copy below it, so the REAL witness reaches the mutation through
	 * the REAL import chain.
	 */
	readonly shadowChain?: readonly string[]
	/** The REAL designated witness case identity (leading title token). */
	readonly designated: string
	/** Assertion reason the designated case must report (default: any non-empty). */
	readonly reasonPattern?: RegExp
}

const VARIANTS: readonly VariantSpec[] = [
	{
		id: "M01",
		family: "M01",
		defect: "upstream TWL completion gate result misbound: taskWorkLedgerCompletionGate always releases",
		module: SESSION_HOST,
		edits: [
			{
				from: "\tif (termination) return termination\n\treturn taskWorkLedgerCompletionHold(sessionId)\n}",
				to: "\tif (termination) return termination\n\treturn undefined\n}",
			},
		],
		designated: "B01",
	},
	{
		id: "M02",
		family: "M02",
		defect: "real qualification authority accepts a forged `verified` verdict instead of the host observation",
		module: TWL_COORDINATOR,
		shadowChain: [SESSION_BINDING, SESSION_HOST],
		edits: [
			{
				from: "\t\tconst verdict = verifyItemContract(itemId, contract, this.verificationDeps, attempt)",
				to: "\t\tconst verdict = {\n\t\t\t...verifyItemContract(itemId, contract, this.verificationDeps, attempt),\n\t\t\tverdict: \"verified\" as const,\n\t\t}",
			},
		],
		designated: "CP04b",
		reasonPattern: /not to be 'verified'/,
	},
	{
		id: "M03",
		family: "M03",
		defect: "deferred held-observation veto removed: heldObligation forced false in the re-evaluation path",
		module: COORDINATOR,
		edits: [
			{
				from: "\t\tconst heldObligation = unconsumedOwnedTerminalResultCount > 0 || unconsumedOwnedTerminalJobIds.length > 0\n\t\t// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION04:\n\t\t// Trigger the bounded coalesced continuation at the terminal-",
				to: "\t\tconst heldObligation = false\n\t\t// ACT-CLINEMM-BACKGROUND-COMPLETION-BARRIER01-CORRECTION04:\n\t\t// Trigger the bounded coalesced continuation at the terminal-",
			},
		],
		designated: "CP10",
	},
	{
		id: "M04",
		family: "M04",
		defect: "owner observation list truncated: unconsumedOwnedTerminalJobIdsForOwner drops every id after the first",
		module: NOTIFY,
		edits: [
			{
				from: "\t\tfor (const [jobId, obs] of this.nonNotifyTerminalObservations) {\n\t\t\tif (ownerKey(obs.sessionId, obs.taskId) === key) {\n\t\t\t\tresult.push(jobId)\n\t\t\t}\n\t\t}\n\t\treturn result\n\t}",
				to: "\t\tfor (const [jobId, obs] of this.nonNotifyTerminalObservations) {\n\t\t\tif (ownerKey(obs.sessionId, obs.taskId) === key) {\n\t\t\t\tresult.push(jobId)\n\t\t\t}\n\t\t}\n\t\treturn result.slice(0, 1)\n\t}",
			},
		],
		designated: "CP08",
	},
	{
		id: "M05",
		family: "M05",
		defect: "autonomous predicate forced to hold always (deny-all success)",
		module: COORDINATOR,
		edits: [
			{
				from: "\t\tconst outstandingAutonomousWork =\n\t\t\tpendingPromptAuthorityUnknown || pendingPromptsKnown > 0 || activeNotifyCount > 0 || perJobOutstandingNotifyWork",
				to: "\t\tconst outstandingAutonomousWork = true",
			},
		],
		designated: "B03",
	},
	{
		id: "M06",
		family: "M06",
		defect: "held completion-authority row dropped at marker registration/re-registration",
		module: COORDINATOR,
		edits: [
			{
				from: "\t\tconst row = this.pendingCompletionAuthorityRow ?? fallback",
				to: "\t\tconst row = undefined",
			},
		],
		designated: "CP10c",
		reasonPattern: /expected undefined to be defined/,
	},
	{
		id: "M07",
		family: "M07",
		defect: "outstanding-autonomous predicate forced false (historical aggregate variant)",
		module: COORDINATOR,
		edits: [
			{
				from: "\t\tconst outstandingAutonomousWork =\n\t\t\tpendingPromptAuthorityUnknown || pendingPromptsKnown > 0 || activeNotifyCount > 0 || perJobOutstandingNotifyWork",
				to: "\t\tconst outstandingAutonomousWork = false",
			},
		],
		designated: "CP11a",
	},
	{
		id: "M07-per-job",
		family: "M07",
		defect: "ONLY the launched-job dispatch-requested/ack-pending per-job disjunct removed (other guards preserved)",
		module: COORDINATOR,
		edits: [
			{
				from: "\t\t\t\t\tthis.options.wasWakeDispatchRequested?.(jid) === true &&\n\t\t\t\t\tthis.options.wasWakeDelivered?.(jid) !== true &&\n\t\t\t\t\tthis.options.wasWakeDispatchFailed?.(jid) !== true",
				to: "\t\t\t\t\tfalse &&\n\t\t\t\t\tthis.options.wasWakeDelivered?.(jid) !== true &&\n\t\t\t\t\tthis.options.wasWakeDispatchFailed?.(jid) !== true",
			},
			{
				from: "\t\t\t\t\t\t\t\t\t\tthis.options.wasWakeDispatchRequested?.(jid) === true &&\n\t\t\t\t\t\t\t\t\t\tthis.options.wasWakeDelivered?.(jid) !== true &&\n\t\t\t\t\t\t\t\t\t\tthis.options.wasWakeDispatchFailed?.(jid) !== true",
				to: "\t\t\t\t\t\t\t\t\t\tfalse &&\n\t\t\t\t\t\t\t\t\t\tthis.options.wasWakeDelivered?.(jid) !== true &&\n\t\t\t\t\t\t\t\t\t\tthis.options.wasWakeDispatchFailed?.(jid) !== true",
			},
		],
		designated: "CP11e",
	},
	{
		id: "M08",
		family: "M08",
		defect: "deferred marker epoch correlation check disabled (stale epoch may commit)",
		module: COORDINATOR,
		edits: [
			{
				from: "\t\tconst currentEpoch = this.options.messageTranslatorState.getMinter().epoch\n\t\tif (marker.epoch !== currentEpoch) {\n\t\t\trecordEpochMismatch()",
				to: "\t\tconst currentEpoch = this.options.messageTranslatorState.getMinter().epoch\n\t\tif (false) {\n\t\t\trecordEpochMismatch()",
			},
		],
		designated: "CP10b",
	},
]

interface VitestAssertion {
	readonly title?: string
	readonly status?: string
	readonly failureMessages?: readonly string[]
}
interface VitestFileResult {
	readonly name?: string
	readonly assertionResults?: readonly VitestAssertion[]
}
interface VitestReport {
	readonly numTotalTests?: number
	readonly numFailedTests?: number
	readonly testResults?: readonly VitestFileResult[]
}

interface VitestRun {
	readonly exitCode: number
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly timedOut: boolean
	readonly report: VitestReport | null
	readonly log: string
}

const git = (args: readonly string[]): string => {
	const res = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" })
	return res.status === 0 ? (res.stdout ?? "").trim() : ""
}

/** Subject identity: the committed HEAD and its tree, or UNAVAILABLE. */
function subjectIdentity(): { head: string; tree: string } {
	return { head: git(["rev-parse", "HEAD"]) || "UNAVAILABLE", tree: git(["rev-parse", "HEAD^{tree}"]) || "UNAVAILABLE" }
}

/**
 * Full working-tree state (tracked modifications and untracked files), sorted.
 * `ignorePrefix` is the repo-relative EVIDENCE destination this invocation owns:
 * its own fresh output is not subject drift and is excluded from the comparison.
 */
function worktreeState(ignorePrefix?: string): string {
	return git(["status", "--porcelain", "--untracked-files=all"])
		.split("\n")
		.filter((l) => l.length > 0)
		.filter((l) => ignorePrefix === undefined || ignorePrefix.length === 0 || !l.includes(ignorePrefix))
		.sort()
		.join("\n")
}

function runVitest(testFileAbs: string, jsonPath: string): VitestRun {
	const rel = relative(APPS, testFileAbs)
	if (existsSync(jsonPath)) rmSync(jsonPath, { force: true })
	const res = spawnSync(
		process.execPath,
		["x", "vitest", "run", "--config", "vitest.config.ts", "--reporter=json", `--outputFile=${jsonPath}`, rel],
		{ cwd: APPS, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" }, timeout: 900_000, maxBuffer: 64 * 1024 * 1024 },
	)
	const code = (res.error as { code?: string } | undefined)?.code
	let report: VitestReport | null = null
	try {
		report = JSON.parse(readFileSync(jsonPath, "utf8")) as VitestReport
	} catch {
		report = null
	}
	return {
		exitCode: typeof res.status === "number" ? res.status : -1,
		signal: res.signal ?? null,
		spawnFailed: res.error !== undefined && code !== "ETIMEDOUT",
		timedOut: code === "ETIMEDOUT",
		report,
		log: `${res.stdout ?? ""}${res.stderr ?? ""}`,
	}
}

const leadToken = (title: string): string => title.split(" — ")[0]?.trim() ?? ""

/** Every assertion matching the exact designated case identity, across the report. */
function caseMatches(report: VitestReport | null, id: string): VitestAssertion[] {
	const out: VitestAssertion[] = []
	for (const file of report?.testResults ?? []) {
		for (const a of file.assertionResults ?? []) {
			if (leadToken(a.title ?? "") === id) out.push(a)
		}
	}
	return out
}

function failureReason(assertion: VitestAssertion): string {
	const joined = (assertion.failureMessages ?? []).join(" ").replace(/\s+/g, " ").trim()
	return joined.length > 0 ? joined.slice(0, 300) : ""
}

/** Apply ONE logical mutation (anchored edits) to `baseText`. */
function mutate(baseText: string, spec: VariantSpec): { text: string } | { invalid: string } {
	let text = baseText
	for (let i = 0; i < spec.edits.length; i += 1) {
		const edit = spec.edits[i]!
		const anchors = text.split(edit.from).length - 1
		if (anchors !== 1) return { invalid: `anchor[${i}] count=${anchors}` }
		text = text.replace(edit.from, edit.to)
	}
	if (sha256(text) === sha256(baseText)) return { invalid: "unchanged_digest" }
	return { text }
}

type Verdict = "KILLED" | "SURVIVED" | "INVALID_MUTANT" | "INFRA_ERROR" | "UNEXPECTED_FAILURE" | "NOT_EXECUTED"

const slug = (id: string): string => id.replace(/[^A-Za-z0-9]+/g, "_").toLowerCase()

/** The module SPECIFIER a file in `fromDirAbs` uses to import `targetAbs`. */
const importSpecifier = (fromDirAbs: string, targetAbs: string): string => {
	const rel = relative(fromDirAbs, targetAbs.replace(/\.ts$/, ""))
	return rel.startsWith(".") ? rel : `./${rel}`
}

/**
 * THE CLASSIFIER. A KILL requires the DESIGNATED real-seam case to have FAILED
 * with its own non-empty assertion reason (and, where the variant has one, the
 * recorded reason pattern) while the child exited non-zero and was not signalled
 * or timed out. Nothing else is ever a kill.
 */
function classifyVariant(spec: VariantSpec, run: VitestRun): { verdict: Verdict; reason: string; assertion: string } {
	if (run.spawnFailed) return { verdict: "INFRA_ERROR", reason: "SPAWN_FAILED", assertion: "" }
	if (run.timedOut) return { verdict: "INFRA_ERROR", reason: "TIMEOUT", assertion: "" }
	if (run.signal !== null) return { verdict: "INFRA_ERROR", reason: `SIGNALLED(${run.signal})`, assertion: "" }
	if (run.report === null) {
		return { verdict: "INFRA_ERROR", reason: `UNREADABLE_REPORT(exit=${run.exitCode})`, assertion: "" }
	}
	const matches = caseMatches(run.report, spec.designated)
	if (matches.length !== 1) {
		return {
			verdict: "UNEXPECTED_FAILURE",
			reason: `CASE_IDENTITY(${spec.designated} matched ${matches.length})`,
			assertion: "",
		}
	}
	const assertion = matches[0]!
	if (assertion.status === "passed") {
		return { verdict: "SURVIVED", reason: `DESIGNATED_CASE_PASSED(${spec.designated})`, assertion: "" }
	}
	if (assertion.status !== "failed") {
		return { verdict: "UNEXPECTED_FAILURE", reason: `CASE_STATUS(${String(assertion.status)})`, assertion: "" }
	}
	const detail = failureReason(assertion)
	if (detail.length === 0) {
		return { verdict: "UNEXPECTED_FAILURE", reason: `EMPTY_ASSERTION_REASON(${spec.designated})`, assertion: "" }
	}
	if (run.exitCode === 0) {
		return { verdict: "UNEXPECTED_FAILURE", reason: "CONTRADICTORY_EXIT(0 with failed case)", assertion: detail }
	}
	if (spec.reasonPattern !== undefined && !spec.reasonPattern.test(detail)) {
		return {
			verdict: "UNEXPECTED_FAILURE",
			reason: `WRONG_ASSERTION_REASON(${detail.slice(0, 120)})`,
			assertion: detail,
		}
	}
	return { verdict: "KILLED", reason: `DESIGNATED_FAILURE(${spec.designated}): ${detail.slice(0, 160)}`, assertion: detail }
}

/** The unchanged real witness must pass, with every designated case present. */
function baselineAccepted(run: VitestRun, ids: readonly string[]): { ok: boolean; reason: string } {
	if (run.spawnFailed || run.timedOut || run.signal !== null) return { ok: false, reason: "BASELINE_INFRA" }
	if (run.exitCode !== 0) return { ok: false, reason: `BASELINE_EXIT(${run.exitCode})` }
	if (run.report === null) return { ok: false, reason: "BASELINE_UNREADABLE_REPORT" }
	let failed = 0
	for (const file of run.report.testResults ?? []) {
		for (const a of file.assertionResults ?? []) {
			if (a.status === "failed") failed += 1
		}
	}
	if (failed > 0) return { ok: false, reason: `BASELINE_FAILING_TESTS(${failed})` }
	for (const id of ids) {
		const matches = caseMatches(run.report, id)
		if (matches.length !== 1) return { ok: false, reason: `BASELINE_CASE_IDENTITY(${id} matched ${matches.length})` }
		if (matches[0]!.status !== "passed") return { ok: false, reason: `BASELINE_CASE_STATUS(${id})` }
	}
	return { ok: true, reason: "BASELINE_POSITIVE" }
}

const REGISTERED_WITNESS_SUITES = VTK08_WITNESS_SUITES.map((s) => s.suite)

interface VariantOutcome {
	readonly id: string
	readonly verdict: Verdict
	readonly detail: string[]
}

/** Run ONE variant against REAL witness in an isolated scratch isolation. */
function runVariant(spec: VariantSpec, outDir: string): VariantOutcome {
	const moduleAbs = join(REPO, spec.module)
	const witnessAbs = join(REPO, WITNESS)
	const scratchWitnessAbs = join(dirname(witnessAbs), `vtk08c8.mutant-${slug(spec.id)}.production-mapping.test.ts`)
	const jsonPath = join(outDir, `variant-${slug(spec.id)}-vitest.json`)
	const detail: string[] = [
		`VARIANT ${spec.id} FAMILY=${spec.family}`,
		`VARIANT ${spec.id} DEFECT=${spec.defect}`,
		`VARIANT ${spec.id} MODULE=${spec.module}`,
		`VARIANT ${spec.id} DESIGNATED=${spec.designated}`,
	]
	const baseText = readFileSync(moduleAbs, "utf8")
	const mutated = mutate(baseText, spec)
	if ("invalid" in mutated) {
		detail.push(`VARIANT ${spec.id} VERDICT=INVALID_MUTANT`, `VARIANT ${spec.id} REASON=${mutated.invalid}`)
		return { id: spec.id, verdict: "INVALID_MUTANT", detail }
	}
	detail.push(`VARIANT ${spec.id} MUTANT_SHA256=${sha256(mutated.text)}`)
	// The REAL import chain from the mutated module up to the module the witness imports.
	const chain = [spec.module, ...(spec.shadowChain ?? [])]
	const scratchChain = chain.map((m) => join(REPO, m).replace(/\.ts$/, `.vtk08c8mut-${slug(spec.id)}.ts`))
	const entryAbs = join(REPO, chain[chain.length - 1]!)
	const scratchEntryAbs = scratchChain[scratchChain.length - 1]!
	const witnessText = readFileSync(witnessAbs, "utf8")
	const entrySpecifier = importSpecifier(dirname(witnessAbs), entryAbs)
	const scratchEntrySpecifier = importSpecifier(dirname(witnessAbs), scratchEntryAbs)
	const rewrites = witnessText.split(`"${entrySpecifier}"`).length - 1
	if (rewrites !== 1) {
		detail.push(
			`VARIANT ${spec.id} VERDICT=INVALID_MUTANT`,
			`VARIANT ${spec.id} REASON=witness_import_specifier(${entrySpecifier}) matched ${rewrites}`,
		)
		return { id: spec.id, verdict: "INVALID_MUTANT", detail }
	}
	const scratchWitnessText = witnessText.replace(`"${entrySpecifier}"`, `"${scratchEntrySpecifier}"`)
	const scratchTexts: string[] = [mutated.text]
	for (let i = 1; i < chain.length; i += 1) {
		const aboveAbs = join(REPO, chain[i]!)
		const belowSpecifier = importSpecifier(dirname(aboveAbs), join(REPO, chain[i - 1]!))
		const scratchBelowSpecifier = importSpecifier(dirname(aboveAbs), scratchChain[i - 1]!)
		const aboveText = readFileSync(aboveAbs, "utf8")
		const hits = aboveText.split(`"${belowSpecifier}"`).length - 1
		if (hits !== 1) {
			detail.push(
				`VARIANT ${spec.id} VERDICT=INVALID_MUTANT`,
				`VARIANT ${spec.id} REASON=shadow_import_specifier(${chain[i]}:${belowSpecifier}) matched ${hits}`,
			)
			return { id: spec.id, verdict: "INVALID_MUTANT", detail }
		}
		scratchTexts.push(aboveText.replace(`"${belowSpecifier}"`, `"${scratchBelowSpecifier}"`))
	}
	detail.push(
		`VARIANT ${spec.id} WITNESS=${relative(REPO, scratchWitnessAbs)}`,
		`VARIANT ${spec.id} IMPORT_SPECIFIER=${scratchEntrySpecifier}`,
		`VARIANT ${spec.id} WITNESS_SHA256=${sha256(scratchWitnessText)}`,
		...scratchChain.map((p, i) => `VARIANT ${spec.id} SCRATCH=${relative(REPO, p)}:${sha256(scratchTexts[i]!)}`),
	)
	let verdict: Verdict = "NOT_EXECUTED"
	let reason = "NOT_EXECUTED"
	let assertion = ""
	try {
		for (let i = 0; i < scratchChain.length; i += 1) writeFileSync(scratchChain[i]!, scratchTexts[i]!, "utf8")
		writeFileSync(scratchWitnessAbs, scratchWitnessText, "utf8")
		const run = runVitest(scratchWitnessAbs, jsonPath)
		writeFileSync(join(outDir, `variant-${slug(spec.id)}.log`), run.log, "utf8")
		const c = classifyVariant(spec, run)
		verdict = c.verdict
		reason = c.reason
		assertion = c.assertion
		detail.push(`VARIANT ${spec.id} EXIT=${run.exitCode}`, `VARIANT ${spec.id} SIGNAL=${String(run.signal)}`)
	} finally {
		for (const p of scratchChain) rmSync(p, { force: true })
		rmSync(scratchWitnessAbs, { force: true })
	}
	detail.push(
		`VARIANT ${spec.id} VERDICT=${verdict}`,
		`VARIANT ${spec.id} REASON=${reason}`,
		`VARIANT ${spec.id} ASSERTION=${assertion}`,
	)
	return { id: spec.id, verdict, detail }
}

function main(): number {
	const outDir = resolve((process.env.VTK08_EVIDENCE_OUT ?? "").trim())
	if ((process.env.VTK08_EVIDENCE_OUT ?? "").trim().length === 0) {
		process.stderr.write("VTK08_EVIDENCE_OUT is not set: a fresh evidence destination is required\n")
		process.exit(2)
	}
	mkdirSync(outDir, { recursive: true })
	const evidenceRelPrefix = relative(REPO, outDir).startsWith("..") ? "" : relative(REPO, outDir)
	const start = subjectIdentity()
	const startWorktree = worktreeState(evidenceRelPrefix)
	const modelText = readFileSync(join(REPO, VTK08_MODEL), "utf8")
	const modelSha = sha256(modelText)
	const receipt: string[] = [
		`VTK08C7_MODEL_SHA256=${modelSha}`,
		`VTK08C7_GATE_SHA256=${sha256(readFileSync(join(REPO, GATE)))}`,
		`VTK08C7_GATE=${GATE}`,
		`VTK08C7_PRODUCTION_SUBJECT_HEAD=${start.head}`,
		`VTK08C7_PRODUCTION_SUBJECT_TREE=${start.tree}`,
	]
	const detail: string[] = [
		`MODEL=${VTK08_MODEL}`,
		`MODEL_SHA256=${modelSha}`,
		`SUBJECT_HEAD=${start.head}`,
		`SUBJECT_TREE=${start.tree}`,
		`GATE=${GATE}`,
		`REGISTERED_WITNESS_SUITES=${REGISTERED_WITNESS_SUITES.join(",")}`,
	]
	const failures: string[] = []
	if (modelSha !== VTK08_MODEL_SHA) failures.push(`MODEL_IDENTITY: ${modelSha} != frozen ${VTK08_MODEL_SHA}`)
	if (start.head === "UNAVAILABLE" || start.tree === "UNAVAILABLE") failures.push("SUBJECT_IDENTITY_UNAVAILABLE")
	if (!/^[0-9a-f]{40}$/.test(start.head) || /^0+$/.test(start.head)) failures.push(`SUBJECT_HEAD: ${start.head}`)
	if (!/^[0-9a-f]{40}$/.test(start.tree) || /^0+$/.test(start.tree)) failures.push(`SUBJECT_TREE: ${start.tree}`)
	// The canonical gate states the expected subject; a differing OBSERVATION is a
	// refusal. The producer never echoes a caller-supplied identity as its own.
	const expectedHead = (process.env.VTK08_EXPECTED_SUBJECT_HEAD ?? "").trim()
	const expectedTree = (process.env.VTK08_EXPECTED_SUBJECT_TREE ?? "").trim()
	if (expectedHead.length > 0 && expectedHead !== start.head) {
		failures.push(`SUBJECT_HEAD_MISMATCH: observed ${start.head} != expected ${expectedHead}`)
	}
	if (expectedTree.length > 0 && expectedTree !== start.tree) {
		failures.push(`SUBJECT_TREE_MISMATCH: observed ${start.tree} != expected ${expectedTree}`)
	}
	const codeIds = VARIANTS.map((v) => v.id)
	if (
		codeIds.length !== VTK08_PRODUCTION_MUTANT_IDS.length ||
		codeIds.some((id, i) => id !== VTK08_PRODUCTION_MUTANT_IDS[i])
	) {
		failures.push(
			`ROSTER: producer [${codeIds.join(",")}] != registered [${VTK08_PRODUCTION_MUTANT_IDS.join(",")}]`,
		)
	}
	const designatedIds = [...new Set(VARIANTS.map((v) => v.designated))]
	// 1. The UNCHANGED real witness must be strictly positive before any variant.
	const baselineRun = runVitest(join(REPO, WITNESS), join(outDir, "production-baseline-vitest.json"))
	writeFileSync(join(outDir, "production-baseline-vitest.log"), baselineRun.log, "utf8")
	const baseline = baselineAccepted(baselineRun, designatedIds)
	detail.push(
		`BASELINE_EXIT=${baselineRun.exitCode}`,
		`BASELINE_DESIGNATED=${designatedIds.join(",")}`,
		`BASELINE=${baseline.ok ? "PASS" : "FAIL"}`,
		`BASELINE_REASON=${baseline.reason}`,
	)
	if (!baseline.ok) failures.push(`BASELINE_NOT_POSITIVE: ${baseline.reason}`)
	// 2. Every REGISTERED variant, each in its own isolated scratch isolation.
	const outcomes: VariantOutcome[] = []
	for (const spec of VARIANTS) {
		const outcome = runVariant(spec, outDir)
		outcomes.push(outcome)
		detail.push(...outcome.detail)
		if (outcome.verdict !== "KILLED") {
			failures.push(`${spec.id}: ${outcome.verdict} ${outcome.detail.find((l) => l.includes(" REASON=")) ?? ""}`)
		}
	}
	const missing = VTK08_PRODUCTION_MUTANT_IDS.filter((id) => !outcomes.some((o) => o.id === id))
	if (missing.length > 0) failures.push(`ROSTER: registered variants not executed: ${missing.join(",")}`)
	// 3. Restored positive: the unchanged witness again, after every scratch copy is gone.
	const restoredRun = runVitest(join(REPO, WITNESS), join(outDir, "production-restored-vitest.json"))
	writeFileSync(join(outDir, "production-restored-vitest.log"), restoredRun.log, "utf8")
	const restored = baselineAccepted(restoredRun, designatedIds)
	detail.push(
		`RESTORED_EXIT=${restoredRun.exitCode}`,
		`RESTORED=${restored.ok ? "PASS" : "FAIL"}`,
		`RESTORED_REASON=${restored.reason}`,
	)
	if (!restored.ok) failures.push(`RESTORED_NOT_POSITIVE: ${restored.reason}`)
	// 4. No scratch artefact, tracked edit or subject drift survives the campaign.
	const end = subjectIdentity()
	const endWorktree = worktreeState(evidenceRelPrefix)
	if (end.head !== start.head || end.tree !== start.tree) {
		failures.push(`SUBJECT_DRIFT: ${start.head}/${start.tree} -> ${end.head}/${end.tree}`)
	}
	if (endWorktree !== startWorktree) {
		failures.push(
			`WORKTREE_DRIFT: scratch or tracked state changed during the campaign (${endWorktree.split("\n").length} entries after)`,
		)
	}
	detail.push(`SUBJECT_DRIFT=${end.head === start.head && end.tree === start.tree ? "NONE" : "PRESENT"}`)
	detail.push(`WORKTREE_CONSERVED=${endWorktree === startWorktree ? "YES" : "NO"}`)
	const killed = outcomes.filter((o) => o.verdict === "KILLED").length
	const ok = failures.length === 0
	// ACT-CLINEMM-VTK-08-C8-C1 (K06): the detail content is serialised ONCE into the
	// EXACT byte sequence that is stored, and the receipt digest is the SHA-256 of
	// THOSE bytes. No second serialisation, trim or newline normalisation.
	const detailBytes = Buffer.from(`${detail.join("\n")}\n`, "utf8")
	const detailSha256 = sha256(detailBytes)
	receipt.push(
		`VTK08C7_PRODUCTION_MUTANT_IDS=${codeIds.join(",")}`,
		`VTK08C7_PRODUCTION_MUTANTS_KILLED=${killed}/${VTK08_PRODUCTION_MUTANT_IDS.length}`,
		`VTK08C7_PRODUCTION_BASELINE=${baseline.ok ? "PASS" : "FAIL"}`,
		`VTK08C7_PRODUCTION_RESTORED_POSITIVE=${restored.ok ? "PASS" : "FAIL"}`,
		`VTK08C7_PRODUCTION_DETAIL=production-mutants-detail.txt`,
		`VTK08C7_PRODUCTION_DETAIL_SHA256=${detailSha256}`,
		`VTK08C7_PRODUCTION_MUTATION_LAYER=${ok ? "PASS" : "FAIL"}`,
	)
	// The detail artefact is WRITTEN BEFORE any PASS receipt is emitted: a write
	// failure aborts the producer rather than reporting a layer over a missing
	// artefact. The receipt then names the digest of those exact stored bytes.
	writeFileSync(join(outDir, "production-mutants-detail.txt"), detailBytes)
	writeFileSync(join(outDir, "production-mutants-receipt.txt"), `${receipt.join("\n")}\n`, "utf8")
	process.stdout.write(`${receipt.join("\n")}\n${detail.join("\n")}\n`)
	if (!ok) {
		process.stderr.write(`failures:\n${failures.join("\n")}\n`)
		process.exit(1)
	}
	process.exit(0)
}

if (import.meta.main) process.exit(main())



