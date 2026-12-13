/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-SIMPLIFICATION-01 (LQS-01) —
 * THE LOCAL WORKING-COPY QUALIFICATION RECEIPT.
 *
 * WHAT IT IS
 * ----------
 * The routine qualification seam. It runs ONE host-authorized engineering
 * check inside the INCUMBENT working copy, through the INCUMBENT
 * `CommandJobManager`, and composes a receipt out of facts the host itself
 * observed:
 *
 *   authorized check (host-owned definition)
 *     -> `CommandJobManager.start` (a REAL child process)
 *        -> the manager's own terminal snapshot (state / exit code)
 *           -> post-execution source conservation
 *              -> a run-scoped receipt
 *
 * It replaces mandatory isolated committed-subject materialisation on the
 * routine path. It does NOT replace the isolated producer
 * (`committed-subject-qualification.ts`, CSQ-02A/C1), which stays an
 * explicitly experimental stronger-assurance implementation.
 *
 * WHY A NEW MODULE IS JUSTIFIED
 * -----------------------------
 * The incumbent consumer (`executable-qualification-consumer.ts`) is bound to
 * the isolated predicate: one fixed predicate id, fixed oracle/harness
 * fixtures, and a staged dependency snapshot under `node_modules`. The missing
 * thing on the routine path is not execution — that authority already exists
 * — it is the MINIMUM MISSING IDENTITY: which check, whose task/workspace,
 * and which source subject. This module composes exactly that, and reuses
 * `CommandJobManager` for execution and the incumbent producer-capability
 * technique for authenticity.
 *
 * ASSURANCE SCOPE (FROZEN, AND NARROWER THAN THE ISOLATED PRODUCER)
 * -----------------------------------------------------------------
 * `LOCAL_ENGINEERING_CHECK`. The result is host-observed and bound to the
 * source state observed at BOTH endpoints. It is NOT isolated
 * committed-subject execution, and it does NOT claim continuous source
 * immutability, dependency hermeticity or adversarial-workload assurance.
 *
 * THE MODEL CANNOT REACH THIS
 * ---------------------------
 * A check definition is host-owned: it is admitted through
 * `declareAuthorizedLocalCheck`, which mints an in-process capability. The
 * model never supplies an executable, an argv or a working directory. Nothing
 * here is exposed through the model-facing ledger tool.
 */

import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"

import { Logger } from "@/shared/services/Logger"
import type { CommandJobManager } from "../command-job-manager"

/**
 * The receipt scheme. Bumping it invalidates every earlier receipt: a
 * consumer compares it as part of the definition identity.
 */
export const TWL_LOCAL_QUALIFICATION_SCHEME = "lqs01.local-working-copy.v1"

/** The producer identity carried on every receipt this module mints. */
export const TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY = "clinemm.task-work-ledger.local-working-copy.v1"

/**
 * The frozen assurance classification of a local receipt.
 *
 * These are EVIDENCE CLASSIFICATIONS, not public protocol fields: they are
 * carried on the in-process receipt only.
 */
export const TWL_LOCAL_QUALIFICATION_ASSURANCE = Object.freeze({
	scope: "LOCAL_ENGINEERING_CHECK" as const,
	executionWorkspace: "INCUMBENT_WORKING_COPY" as const,
	executionResult: "HOST_OBSERVED" as const,
	sourceBinding: "PRE_POST_ENDPOINT_COMPARISON" as const,
	continuousSourceImmutability: "NOT_CLAIMED" as const,
	dependencyHermeticity: "NOT_CLAIMED" as const,
	adversarialWorkloadAssurance: "NOT_CLAIMED" as const,
})

/** The qualification scope a consumer demands. */
export type TWLLocalAssuranceRequirement = "LOCAL_ENGINEERING_CHECK" | "ISOLATED_COMMITTED_SUBJECT"

/**
 * A host-authorized engineering check.
 *
 * Every field is host data. `relevantPaths` bounds the untracked inputs that
 * can affect the check: an untracked file outside them (a build cache, an
 * unrelated artefact) does not enter the source identity, so cache reuse is
 * not treated as source mutation.
 */
export interface TWLAuthorizedLocalCheck {
	readonly checkId: string
	readonly executable: string
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly successCriterion: "exit_status_zero"
	readonly relevantPaths: readonly string[]
	readonly definitionDigest: string
}

/** The unchecked shape a host supplies to `declareAuthorizedLocalCheck`. */
export type TWLAuthorizedLocalCheckSpec = Omit<TWLAuthorizedLocalCheck, "definitionDigest">

/**
 * In-process host authority over check definitions.
 *
 * This mirrors the incumbent producer's capability technique: the capability
 * is a fact about OBJECT IDENTITY, so a look-alike literal cannot forge it and
 * it is never serialised. The admission seam is in-process host code — it is
 * never reachable from the model-facing ledger tool.
 */
const AUTHORIZED_CHECKS = new WeakSet<object>()

/** Whether this exact object carries host check authority. */
export function hasAuthorizedLocalCheckCapability(check: object): boolean {
	return AUTHORIZED_CHECKS.has(check)
}

/** Digest over the check's own definition bytes. */
function computeCheckDefinitionDigest(spec: TWLAuthorizedLocalCheckSpec): string {
	const material = JSON.stringify({
		scheme: TWL_LOCAL_QUALIFICATION_SCHEME,
		checkId: spec.checkId,
		executable: spec.executable,
		argv: [...spec.argv],
		cwdRelative: spec.cwdRelative,
		executionDeadlineMs: spec.executionDeadlineMs,
		successCriterion: spec.successCriterion,
		relevantPaths: [...spec.relevantPaths],
	})
	return `sha256:${createHash("sha256").update(material).digest("hex")}`
}

/**
 * Admit a check definition and mint its host capability.
 *
 * Host-side only. Callers are host modules (and their tests) that own the
 * trusted definition; the model never supplies one.
 */
export function declareAuthorizedLocalCheck(spec: TWLAuthorizedLocalCheckSpec): TWLAuthorizedLocalCheck {
	const check: TWLAuthorizedLocalCheck = Object.freeze({
		checkId: spec.checkId,
		executable: spec.executable,
		argv: Object.freeze([...spec.argv]),
		cwdRelative: spec.cwdRelative,
		executionDeadlineMs: spec.executionDeadlineMs,
		successCriterion: spec.successCriterion,
		relevantPaths: Object.freeze([...spec.relevantPaths]),
		definitionDigest: computeCheckDefinitionDigest(spec),
	})
	AUTHORIZED_CHECKS.add(check)
	return check
}

/** The source subject observed at one endpoint. */
export interface TWLLocalSourceSubject {
	readonly repositoryRoot: string
	readonly head: string
	readonly headTree: string
	readonly trackedDirtyPaths: readonly string[]
	readonly relevantUntrackedPaths: readonly string[]
	readonly subjectDigest: string
}

/** A qualification outcome. `invalidated` is never a pass. */
export type TWLLocalQualificationOutcome = "pass" | "fail" | "timeout" | "cancelled" | "unavailable" | "invalidated"

/** Why a qualification produced no pass. */
export type TWLLocalRefusalReason =
	| "check_not_authorized"
	| "source_unavailable"
	| "tracked_source_dirty"
	| "invocation_start_failed"
	| "terminal_observation_unavailable"
	| "invocation_still_running"
	| "execution_substrate_failed"
	| "source_changed_during_execution"
	| "receipt_unverified"
	| "assurance_downgrade_refused"
	| "task_mismatch"
	| "session_mismatch"
	| "workspace_mismatch"
	| "check_mismatch"
	| "definition_mismatch"
	| "outcome_not_pass"
	| "stale_source"

/** One run-scoped receipt. */
export interface TWLLocalQualificationReceipt {
	readonly scheme: string
	readonly producerIdentity: string
	readonly taskId: string
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly checkId: string
	readonly checkDefinitionDigest: string
	readonly commandJobId: string | null
	readonly terminalState: string | null
	readonly exitCode: number | null
	readonly outcome: TWLLocalQualificationOutcome
	readonly refusalReason?: TWLLocalRefusalReason
	readonly source: TWLLocalSourceSubject | null
	readonly postSource: TWLLocalSourceSubject | null
	readonly assurance: typeof TWL_LOCAL_QUALIFICATION_ASSURANCE
}

const RECEIPTS = new WeakSet<object>()

/** Whether this exact object was produced by this module's producer. */
export function hasLocalQualificationCapability(receipt: object): boolean {
	return RECEIPTS.has(receipt)
}

/** Run git and trim its stdout; `null` on any failure. */
function git(root: string, args: readonly string[]): string | null {
	try {
		return execFileSync("git", [...args], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 16 * 1024 * 1024,
		}).trim()
	} catch {
		return null
	}
}

/** Digest the bytes at an absolute path, or record its absence. */
function digestFileBytes(absolutePath: string): string {
	try {
		return `sha256:${createHash("sha256").update(readFileSync(absolutePath)).digest("hex")}`
	} catch {
		return "absent"
	}
}

/** Whether a repository-relative path is inside the check's relevant set. */
function isRelevantPath(relativePath: string, relevantPaths: readonly string[]): boolean {
	return relevantPaths.some((entry) => {
		const normalized = entry.replace(/\/+$/, "")
		return relativePath === normalized || relativePath.startsWith(`${normalized}/`)
	})
}

/**
 * Observe the source subject at ONE endpoint.
 *
 * The identity is a digest over the commit, its tree, the EXACT bytes of every
 * dirty tracked file and the relevant untracked inputs. It deliberately is NOT
 * a digest of `git status` text: two different modifications to one file
 * produce the same porcelain status, so text alone cannot bind content.
 *
 * `null` means the subject is unreadable (not a git repository, no HEAD), which
 * is a refusal rather than an empty identity.
 */
export function observeLocalSourceSubject(
	workspaceRoot: string,
	relevantPaths: readonly string[] = [],
): TWLLocalSourceSubject | null {
	const head = git(workspaceRoot, ["rev-parse", "HEAD"])
	if (head === null || head.length === 0) return null
	const headTree = git(workspaceRoot, ["rev-parse", "HEAD^{tree}"])
	if (headTree === null || headTree.length === 0) return null

	let porcelain: string
	try {
		porcelain = execFileSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], {
			cwd: workspaceRoot,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "ignore"],
			maxBuffer: 16 * 1024 * 1024,
		})
	} catch {
		return null
	}

	const trackedDirtyPaths: string[] = []
	const relevantUntrackedPaths: string[] = []
	const contentDigests: Record<string, string> = {}

	for (const entry of porcelain.split("\u0000")) {
		if (entry.length < 4) continue
		const status = entry.slice(0, 2)
		const relativePath = entry.slice(3)
		if (status === "??") {
			if (isRelevantPath(relativePath, relevantPaths)) {
				relevantUntrackedPaths.push(relativePath)
				contentDigests[relativePath] = digestFileBytes(`${workspaceRoot}/${relativePath}`)
			}
			continue
		}
		trackedDirtyPaths.push(relativePath)
		contentDigests[relativePath] = digestFileBytes(`${workspaceRoot}/${relativePath}`)
	}

	trackedDirtyPaths.sort()
	relevantUntrackedPaths.sort()

	const subjectDigest = `sha256:${createHash("sha256")
		.update(
			JSON.stringify({
				scheme: TWL_LOCAL_QUALIFICATION_SCHEME,
				head,
				headTree,
				trackedDirtyPaths,
				relevantUntrackedPaths,
				contentDigests,
			}),
		)
		.digest("hex")}`

	return Object.freeze({
		repositoryRoot: workspaceRoot,
		head,
		headTree,
		trackedDirtyPaths: Object.freeze(trackedDirtyPaths),
		relevantUntrackedPaths: Object.freeze(relevantUntrackedPaths),
		subjectDigest,
	})
}

/** The inputs the producer needs. */
export interface TWLLocalQualificationProducerInput {
	/** The incumbent command execution facility. */
	readonly manager: CommandJobManager
	readonly taskId: string
	readonly sessionId: string
	/** The incumbent working copy. NO copy, clone, archive or worktree is made. */
	readonly workspaceRoot: string
	readonly check: TWLAuthorizedLocalCheck
	/** How long to wait for the terminal result before cancelling. */
	readonly waitBudgetMs?: number
}

const DEFAULT_WAIT_BUDGET_MS = 120_000
const POLL_INTERVAL_MS = 250
const STATUS_WAIT_MS = 5_000

/**
 * Map an observed terminal class + exit code onto an outcome.
 *
 * The mapping is faithful to the incumbent manager's own terminal classes, so
 * a non-verdict (spawn failure, unproven containment) can never read as a FAIL
 * of the subject, and a FAIL can never read as a substrate problem.
 */
export function classifyLocalTerminalResult(
	state: string,
	exitCode: number | null,
): { outcome: TWLLocalQualificationOutcome; refusalReason?: TWLLocalRefusalReason } {
	switch (state) {
		case "exited":
			if (exitCode === 0) return { outcome: "pass" }
			return { outcome: "fail" }
		case "deadline_exceeded":
			return { outcome: "timeout" }
		case "cancelled":
			return { outcome: "cancelled" }
		case "spawn_failed":
		case "containment_failed":
			return { outcome: "unavailable", refusalReason: "execution_substrate_failed" }
		default:
			return { outcome: "unavailable", refusalReason: "terminal_observation_unavailable" }
	}
}

/** The observed terminal outcome of one owned job. */
type TWLObservedTerminal =
	| { readonly kind: "terminal"; readonly terminalState: string; readonly exitCode: number | null }
	| { readonly kind: "still_running" }
	| { readonly kind: "unobservable" }

/**
 * Observe a job's terminal result through the manager's OWN status seam.
 *
 * Bounded: the wait never exceeds the authorized deadline plus one status
 * budget, so an unresponsive check cannot hang the qualification.
 */
async function observeTerminalOutcome(input: TWLLocalQualificationProducerInput, jobId: string): Promise<TWLObservedTerminal> {
	const cutoffMs = Date.now() + input.check.executionDeadlineMs + STATUS_WAIT_MS
	let state = "running"
	let exitCode: number | null = null
	try {
		while (state === "running" && Date.now() < cutoffMs) {
			const status = await input.manager.status({ jobId, waitMs: STATUS_WAIT_MS })
			if (!status.ok) return { kind: "unobservable" }
			state = status.snapshot.state
			if (typeof status.snapshot.exitCode === "number") exitCode = status.snapshot.exitCode
			if (state === "running") await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS))
		}
	} catch {
		return { kind: "unobservable" }
	}
	if (state === "running") return { kind: "still_running" }
	return { kind: "terminal", terminalState: state, exitCode }
}

/**
 * Run one authorized check in the incumbent working copy.
 *
 * Nothing is inferred from stdout: the verdict comes from the manager's own
 * terminal snapshot, and a pass is void if the relevant source changed between
 * the two endpoint observations.
 */
export async function runLocalWorkingCopyQualification(
	input: TWLLocalQualificationProducerInput,
): Promise<TWLLocalQualificationReceipt> {
	const mint = (fields: Omit<TWLLocalQualificationReceipt, "scheme" | "producerIdentity" | "assurance">) => {
		const receipt: TWLLocalQualificationReceipt = Object.freeze({
			scheme: TWL_LOCAL_QUALIFICATION_SCHEME,
			producerIdentity: TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY,
			assurance: TWL_LOCAL_QUALIFICATION_ASSURANCE,
			...fields,
		})
		RECEIPTS.add(receipt)
		return receipt
	}

	const base = {
		taskId: input.taskId,
		sessionId: input.sessionId,
		workspaceRoot: input.workspaceRoot,
		checkId: input.check.checkId,
		checkDefinitionDigest: input.check.definitionDigest,
	} as const

	// THE CHECK MUST CARRY HOST AUTHORITY. A model-authored definition has no
	// capability, so it can never become a qualification, whatever it claims.
	if (!hasAuthorizedLocalCheckCapability(input.check)) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "check_not_authorized",
			source: null,
			postSource: null,
		})
	}

	const preSource = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	if (preSource === null) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "source_unavailable",
			source: null,
			postSource: null,
		})
	}

	// UNEXPLAINED TRACKED DIRT IS REFUSED, NEVER DISCARDED. A dirty working
	// copy cannot support a committed-source claim, and the producer must not
	// silently normalise the operator's changes away.
	if (preSource.trackedDirtyPaths.length > 0) {
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "tracked_source_dirty",
			source: preSource,
			postSource: null,
		})
	}

	const cwd = input.check.cwdRelative.length === 0 ? input.workspaceRoot : `${input.workspaceRoot}/${input.check.cwdRelative}`

	let jobId: string
	try {
		const started = await input.manager.start(
			{
				// A STRUCTURED command: executable and argv are passed directly, so
				// no shell parsing or expansion can reinterpret the check.
				command: { command: input.check.executable, args: [...input.check.argv] },
				cwd,
				waitBudgetMs: input.waitBudgetMs ?? DEFAULT_WAIT_BUDGET_MS,
				executionDeadlineMs: input.check.executionDeadlineMs,
			},
			{ sessionId: input.sessionId } as never,
		)
		jobId = started.jobId
	} catch (error) {
		Logger.warn(`[TWL] the authorized local check could not start: ${error instanceof Error ? error.message : String(error)}`)
		return mint({
			...base,
			commandJobId: null,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "invocation_start_failed",
			source: preSource,
			postSource: null,
		})
	}

	const observation = await observeTerminalOutcome(input, jobId)

	if (observation.kind === "unobservable") {
		return mint({
			...base,
			commandJobId: jobId,
			terminalState: null,
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "terminal_observation_unavailable",
			source: preSource,
			postSource: observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths),
		})
	}

	if (observation.kind === "still_running") {
		// A STILL-RUNNING CHECK IS NOT A VERDICT, AND IT MUST NOT BE LEFT
		// ORPHANED: the owned job is cancelled through the manager's own
		// cancellation authority before the receipt is minted.
		try {
			await input.manager.cancel({ jobId, origin: "other:lqs01-local-qualification" })
		} catch {
			Logger.warn("[TWL] the local qualification job could not be cancelled")
		}
		return mint({
			...base,
			commandJobId: jobId,
			terminalState: "running",
			exitCode: null,
			outcome: "unavailable",
			refusalReason: "invocation_still_running",
			source: preSource,
			postSource: observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths),
		})
	}

	const { terminalState, exitCode } = observation
	const classified = classifyLocalTerminalResult(terminalState, exitCode)

	// SOURCE CONSERVATION AT THE CLOSING ENDPOINT. A relevant change spanning
	// the execution interval invalidates whatever the check said — including a
	// PASS.
	const postSource = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	if (postSource === null) {
		return mint({
			...base,
			commandJobId: jobId,
			terminalState,
			exitCode,
			outcome: "unavailable",
			refusalReason: "source_unavailable",
			source: preSource,
			postSource: null,
		})
	}
	if (postSource.subjectDigest !== preSource.subjectDigest) {
		return mint({
			...base,
			commandJobId: jobId,
			terminalState,
			exitCode,
			outcome: "invalidated",
			refusalReason: "source_changed_during_execution",
			source: preSource,
			postSource,
		})
	}

	return mint({
		...base,
		commandJobId: jobId,
		terminalState,
		exitCode,
		outcome: classified.outcome,
		...(classified.refusalReason === undefined ? {} : { refusalReason: classified.refusalReason }),
		source: preSource,
		postSource,
	})
}

/** The inputs the consumer needs. */
export interface TWLLocalQualificationConsumptionInput {
	readonly receipt: TWLLocalQualificationReceipt
	readonly taskId: string
	readonly sessionId: string
	readonly workspaceRoot: string
	readonly check: TWLAuthorizedLocalCheck
	/**
	 * The assurance the consuming contract demands. Defaults to the local
	 * scope; a contract that demands isolated committed-subject execution is
	 * REFUSED rather than silently downgraded.
	 */
	readonly requiredAssurance?: TWLLocalAssuranceRequirement
}

/** The outcome of consuming one receipt. */
export type TWLLocalQualificationConsumption =
	| { readonly accepted: true; readonly scope: "LOCAL_ENGINEERING_CHECK"; readonly qualificationStatus: "satisfied" }
	| { readonly accepted: false; readonly reason: TWLLocalRefusalReason; readonly detail?: string }

/**
 * Consume one local receipt.
 *
 * Every check can only REMOVE authority. The order is load bearing: the
 * assurance ceiling first (no downgrade), then authenticity, then identity,
 * then outcome, then freshness against the LIVE source.
 *
 * The accepted result is deliberately RUN-SCOPED. It does not write the Elm
 * kernel's qualification requirement, and it grants no authoritative credit:
 * the bounded handoff to the incumbent qualification authority is a separate,
 * explicitly authorized integration (successor work). A local receipt can
 * therefore never weaken a mandatory qualification obligation.
 */
export function consumeLocalWorkingCopyQualification(
	input: TWLLocalQualificationConsumptionInput,
): TWLLocalQualificationConsumption {
	const required = input.requiredAssurance ?? "LOCAL_ENGINEERING_CHECK"

	// NO ASSURANCE DOWNGRADE. A contract that requires isolated
	// committed-subject execution cannot be satisfied by local evidence, and
	// this refusal is what keeps the two assurance classes distinguishable.
	if (required !== "LOCAL_ENGINEERING_CHECK") {
		return { accepted: false, reason: "assurance_downgrade_refused", detail: required }
	}

	const receipt = input.receipt

	// AUTHENTICITY: object identity, not receipt shape. A fabricated,
	// hand-built or restored look-alike carries no capability.
	if (!hasLocalQualificationCapability(receipt)) {
		return { accepted: false, reason: "receipt_unverified" }
	}
	if (receipt.scheme !== TWL_LOCAL_QUALIFICATION_SCHEME) {
		return { accepted: false, reason: "receipt_unverified", detail: receipt.scheme }
	}
	if (receipt.producerIdentity !== TWL_LOCAL_QUALIFICATION_PRODUCER_IDENTITY) {
		return { accepted: false, reason: "receipt_unverified", detail: receipt.producerIdentity }
	}

	if (receipt.taskId !== input.taskId) {
		return { accepted: false, reason: "task_mismatch", detail: receipt.taskId }
	}
	if (receipt.sessionId !== input.sessionId) {
		return { accepted: false, reason: "session_mismatch", detail: receipt.sessionId }
	}
	if (receipt.workspaceRoot !== input.workspaceRoot) {
		return { accepted: false, reason: "workspace_mismatch", detail: receipt.workspaceRoot }
	}
	if (receipt.checkId !== input.check.checkId) {
		return { accepted: false, reason: "check_mismatch", detail: receipt.checkId }
	}
	// THE AUTHORIZED DEFINITION must be the one that actually ran. A check that
	// merely shares an id is a different check once its argv or deadline moves.
	if (receipt.checkDefinitionDigest !== input.check.definitionDigest || !hasAuthorizedLocalCheckCapability(input.check)) {
		return { accepted: false, reason: "definition_mismatch" }
	}

	if (receipt.outcome !== "pass") {
		return {
			accepted: false,
			reason: receipt.refusalReason ?? "outcome_not_pass",
			detail: receipt.outcome,
		}
	}
	if (receipt.source === null || receipt.postSource === null) {
		return { accepted: false, reason: "stale_source" }
	}

	// FRESHNESS: the subject under qualification NOW must be the subject the
	// pass applied to. A later edit or commit invalidates the evidence.
	const current = observeLocalSourceSubject(input.workspaceRoot, input.check.relevantPaths)
	if (current === null) {
		return { accepted: false, reason: "source_unavailable" }
	}
	if (current.subjectDigest !== receipt.postSource.subjectDigest) {
		return { accepted: false, reason: "stale_source", detail: current.head }
	}

	return { accepted: true, scope: "LOCAL_ENGINEERING_CHECK", qualificationStatus: "satisfied" }
}
