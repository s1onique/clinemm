/**
 * ACT-CLINEMM-AA-05-08-HOST-OWNED-TOOLCHAIN-READINESS-DIAGNOSTICS-01
 * (THE-01).
 *
 * Host-owned, additive toolchain-readiness/failure diagnostic projected onto
 * an ALREADY-OBSERVED command terminal result.
 *
 * WHY IT EXISTS
 * -------------
 * AA-05-06 recovered the DHP-02 I04 incident: a `bun -e` invocation was
 * ADMITTED, executed, and returned exit 127 with the shell reporting
 * "command not found: bun". That is an EXECUTION OUTCOME. The later, SEPARATE
 * discovery request (`which/ls ~/.bun ...`) was an AUTHORIZATION decision
 * (ASK). AA-05-07 established that no host-owned toolchain-readiness seam
 * existed. This module supplies the minimal truthful classification so the
 * user and agent can distinguish a reported missing tool, a failed process
 * start, a blocked admission, an unavailable containment backend, and an
 * ordinary command failure.
 *
 * WHAT IT IS NOT
 * --------------
 * This is a DIAGNOSTIC, never authority. It carries no permission-bearing
 * field and changes no execution authorization, environment, shell parser,
 * process launch, approval publication or containment semantics. It performs
 * no subprocess, no filesystem traversal, no network request and no probe: it
 * only classifies facts the host already holds about the attempt.
 *
 * Command OUTPUT IS UNTRUSTED DATA. Exit 127 or text alone never establishes
 * that a tool is absent or that another executable should be selected, and it
 * never establishes readiness. Readiness is KNOWN_AVAILABLE / KNOWN_UNAVAILABLE
 * ONLY when an already-authoritative, context-matched host fact supplies it;
 * with no such fact (the incumbent production case per AA-05-07) readiness is
 * explicitly UNKNOWN. A known-available reading never guarantees the next
 * launch.
 */

/**
 * Readiness evidence, kept deliberately separate from the observed attempt
 * outcome. `KNOWN_AVAILABLE` / `KNOWN_UNAVAILABLE` are reachable only with
 * context-matched incumbent evidence; the production path supplies none and
 * therefore (truthfully) reports `UNKNOWN`.
 */
export type ToolchainReadinessEvidence = "KNOWN_AVAILABLE" | "KNOWN_UNAVAILABLE" | "UNKNOWN"

/**
 * The terminal classification of the attempt, mirroring the incumbent
 * `CommandJobState`/foreground-completion discriminants without reinterpreting
 * them.
 */
export type ToolchainAttemptOutcome =
	| "NOT_ADMITTED"
	| "CONTAINMENT_UNAVAILABLE"
	| "START_FAILED"
	| "EXITED"
	| "CANCELLED"
	| "DEADLINE_EXCEEDED"
	| "UNKNOWN"

/**
 * What the command's own (untrusted) output REPORTED about a failure. This is a
 * report classification only — it is never a trusted readiness assertion and
 * never a grant.
 */
export type ToolchainReportedFailureCategory = "REPORTED_COMMAND_NOT_FOUND" | "OTHER_COMMAND_FAILURE" | "UNSUPPORTED" | "NONE"

/** The minimal facts the host already holds about one command occurrence. */
export interface ToolchainDiagnosticFacts {
	/**
	 * The incumbent terminal classification. `not_admitted` is used by the
	 * fail-closed/pre-admission paths; `unknown` when no reliable classification
	 * is available. Kept as a string union so callers project their existing
	 * discriminant verbatim.
	 */
	terminalState:
		| "exited"
		| "cancelled"
		| "deadline_exceeded"
		| "spawn_failed"
		| "containment_failed"
		| "not_admitted"
		| "unknown"
	/** The observed exit code, when the terminal produced one. */
	exitCode?: number
	/**
	 * The command's raw output text — UNTRUSTED. Used ONLY to classify what the
	 * output REPORTED (e.g. a shell "command not found" line); it never
	 * establishes availability.
	 */
	output?: string
	/**
	 * The exact owning command occurrence identity (e.g. a job id), when the
	 * host allocated one. Facts are associated with this occurrence only; a
	 * stale/foreign observation is never attached as a current trusted fact.
	 */
	occurrenceId?: string
	/**
	 * Optional, already-authoritative, context-matched readiness evidence. The
	 * production path supplies NONE (AA-05-07: no host-owned readiness producer
	 * exists), so callers omit this and readiness is UNKNOWN.
	 */
	readiness?: ToolchainReadinessEvidence
}

/** The additive, sanitized diagnostic projected onto the terminal result. */
export interface ToolchainFailureDiagnostic {
	readonly readiness: ToolchainReadinessEvidence
	readonly attemptOutcome: ToolchainAttemptOutcome
	readonly reportedFailure: ToolchainReportedFailureCategory
	readonly occurrenceId?: string
	/** Concise operator-facing explanation. Static text only — no raw output. */
	readonly explanation: string
}

/**
 * Shell-reported command-not-found patterns. These match what a shell WRITES
 * when it cannot resolve a command; they are a REPORTED signal, never proof
 * that the executable is absent from the environment.
 */
const REPORTED_COMMAND_NOT_FOUND_PATTERN = /command not found|: not found\b/i

function mapAttemptOutcome(terminalState: ToolchainDiagnosticFacts["terminalState"]): ToolchainAttemptOutcome {
	switch (terminalState) {
		case "spawn_failed":
			return "START_FAILED"
		case "containment_failed":
			return "CONTAINMENT_UNAVAILABLE"
		case "cancelled":
			return "CANCELLED"
		case "deadline_exceeded":
			return "DEADLINE_EXCEEDED"
		case "not_admitted":
			return "NOT_ADMITTED"
		case "exited":
			return "EXITED"
		default:
			return "UNKNOWN"
	}
}

/**
 * Classify what the (untrusted) output REPORTED. A reported command-not-found
 * requires BOTH the shell's exit 127 convention AND a matching shell-written
 * line; exit 127 alone (N1) is NOT attributed to a missing tool, and matching
 * text alone (N2) cannot establish readiness.
 */
function classifyReportedFailure(facts: ToolchainDiagnosticFacts): ToolchainReportedFailureCategory {
	if (facts.terminalState === "exited" && facts.exitCode === 0) {
		return "NONE"
	}
	const text = facts.output ?? ""
	if (facts.exitCode === 127 && REPORTED_COMMAND_NOT_FOUND_PATTERN.test(text)) {
		return "REPORTED_COMMAND_NOT_FOUND"
	}
	if (
		facts.terminalState === "exited" ||
		facts.terminalState === "spawn_failed" ||
		facts.terminalState === "containment_failed" ||
		facts.terminalState === "cancelled" ||
		facts.terminalState === "deadline_exceeded"
	) {
		return "OTHER_COMMAND_FAILURE"
	}
	return "UNSUPPORTED"
}

/**
 * Effective readiness. An explicit, context-matched evidence value is honored;
 * otherwise readiness is UNKNOWN — never invented as READY or MISSING.
 */
function resolveReadiness(facts: ToolchainDiagnosticFacts): ToolchainReadinessEvidence {
	return facts.readiness ?? "UNKNOWN"
}

function buildExplanation(
	readiness: ToolchainReadinessEvidence,
	attemptOutcome: ToolchainAttemptOutcome,
	reportedFailure: ToolchainReportedFailureCategory,
): string {
	const parts: string[] = []

	if (reportedFailure === "REPORTED_COMMAND_NOT_FOUND") {
		parts.push(
			"The command reported that a tool was not found in this attempt. This is the command's own report, not a verified fact: the tool's actual availability in the execution environment may remain unknown.",
		)
		parts.push(
			"Review your approved environment/toolchain configuration if the tool is expected to be available. Availability is never established by a command outcome, and no discovery or alternate execution is performed automatically.",
		)
	} else if (attemptOutcome === "CONTAINMENT_UNAVAILABLE") {
		parts.push(
			"The containment backend was unavailable or preparation was refused; the command did not run as an ordinary failure and must not be treated as a missing tool.",
		)
	} else if (attemptOutcome === "START_FAILED") {
		parts.push("The command process failed to start; no exit code was observed and no availability is implied.")
	} else if (attemptOutcome === "NOT_ADMITTED") {
		parts.push("The command was not admitted for execution; this is an admission decision, not a toolchain outcome.")
	} else if (attemptOutcome === "CANCELLED") {
		parts.push("The command was cancelled; the outcome reflects host cancellation, not toolchain availability.")
	} else if (attemptOutcome === "DEADLINE_EXCEEDED") {
		parts.push("The command exceeded the host execution deadline; no toolchain availability is implied.")
	} else if (reportedFailure === "OTHER_COMMAND_FAILURE") {
		parts.push(
			"The command failed. This is an ordinary command outcome and does not establish toolchain availability, which remains unknown unless separately evidenced.",
		)
	} else if (reportedFailure === "NONE") {
		parts.push("The command completed successfully.")
	} else {
		parts.push("The command outcome could not be classified reliably.")
	}

	if (readiness === "UNKNOWN" && reportedFailure !== "NONE") {
		parts.push("Toolchain readiness for this attempt is UNKNOWN.")
	}

	return parts.join(" ")
}

/**
 * Derive the additive diagnostic from facts the host already holds about a
 * command occurrence. PURE: no I/O, no subprocess, no environment read, no
 * authorization effect.
 */
export function deriveToolchainFailureDiagnostic(facts: ToolchainDiagnosticFacts): ToolchainFailureDiagnostic {
	const attemptOutcome = mapAttemptOutcome(facts.terminalState)
	const reportedFailure = classifyReportedFailure(facts)
	const readiness = resolveReadiness(facts)
	const explanation = buildExplanation(readiness, attemptOutcome, reportedFailure)

	return {
		readiness,
		attemptOutcome,
		reportedFailure,
		...(facts.occurrenceId !== undefined ? { occurrenceId: facts.occurrenceId } : {}),
		explanation,
	}
}

/**
 * Render the diagnostic as ONE bounded, sanitized status line. Contains only
 * category tokens and static explanation text — never environment variables,
 * PATH, credentials, protected filesystem paths or raw command/output text.
 */
export function formatToolchainFailureDiagnosticLine(diagnostic: ToolchainFailureDiagnostic): string {
	const identity = diagnostic.occurrenceId !== undefined ? ` occurrence=${diagnostic.occurrenceId}` : ""
	return `[toolchain-diagnostic] outcome=${diagnostic.attemptOutcome} reported=${diagnostic.reportedFailure} readiness=${diagnostic.readiness}${identity} — ${diagnostic.explanation}`
}

/**
 * Convenience: derive and render the additive diagnostic line for a terminal
 * result. Returns `undefined` for a clean success so no false failure
 * diagnostic is emitted (P2).
 */
export function appendToolchainDiagnosticLine(facts: ToolchainDiagnosticFacts): string | undefined {
	const diagnostic = deriveToolchainFailureDiagnostic(facts)
	if (diagnostic.reportedFailure === "NONE" && diagnostic.attemptOutcome === "EXITED") {
		return undefined
	}
	return formatToolchainFailureDiagnosticLine(diagnostic)
}
