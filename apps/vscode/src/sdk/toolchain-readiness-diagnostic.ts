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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-AA-05-24-CONTEXT-BOUND-TOOLCHAIN-READINESS-01
//
// CONTEXT-BOUND READINESS STATUS.
//
// The AA-05-08 diagnostic above answers "what happened to this attempt". It
// deliberately cannot answer the recurring operator question "is the tool I
// need READY in the environment my commands actually run in": the single
// `readiness` scalar it carries has no tool identity, no execution context, no
// configuration binding and no freshness. So (a) the production path supplies
// nothing and reports UNKNOWN forever while a developer repeats exploratory
// `which` / directory-listing commands, and (b) a bare context-free value is
// indistinguishable from a stale or foreign one.
//
// This facility is the bounded readiness contract:
//   - per-tool status using the INCUMBENT vocabulary
//     (KNOWN_AVAILABLE / KNOWN_UNAVAILABLE / UNKNOWN — no parallel vocabulary);
//   - only a FRESH, CONTEXT-MATCHED, TOOL-MATCHED observation from an
//     authorized trusted host source establishes readiness;
//   - a missing observation is UNKNOWN, never "not installed";
//   - a stale observation, a wrong environment, a wrong package/workdir, a
//     wrong tool or an obsolete configuration CANNOT support a positive
//     classification;
//   - every non-ready status carries ONE actionable operator-owned next step;
//   - no permission-bearing field, no path, no environment dump.
//
// It is a STATUS facility: no probe, no subprocess, no PATH change, no
// filesystem read, no command admission and no execution authority.
// ---------------------------------------------------------------------------

/**
 * Minimal, non-sensitive identity of the context a readiness observation is
 * bound to. All three members are HOST-owned labels; the formatter sanitizes
 * them so a path-shaped value can never be disclosed.
 */
export interface ToolchainExecutionContext {
	/** Execution environment identity, e.g. `vscodeTerminal` / `backgroundExec`. */
	readonly environment: string
	/** Selected package / working-directory identity (a label, never a path). */
	readonly packageIdentity: string
	/** Trusted toolchain configuration revision; a change invalidates evidence. */
	readonly configurationRevision: string
	/**
	 * ACT-CLINEMM-AA-05-32-C3: the opaque host-owned identity of the EFFECTIVE
	 * execution environment the observation/route was bound to (see
	 * `execution-context-binding`). Labels alone do not discriminate two
	 * effective environments, so this binding is compared EXACTLY. The value is
	 * an opaque host token (`ee:<n>`) — never an environment value, a path or a
	 * digest of secret-bearing data. Absent on a legacy label-only context.
	 */
	readonly effectiveBinding?: string
	/**
	 * ACT-CLINEMM-AA-05-32-C3-C2: the host DECLARES that the EFFECTIVE execution
	 * context of this command's ACTUAL launch is NOT established.
	 *
	 * A launch whose receiving boundary decides its own environment (a VS Code
	 * terminal's environment is chosen by the IDE — shell startup, profile,
	 * settings, extensions — not by this extension) gives the host no captured
	 * material to bind. Such a context can never be promoted: no observation,
	 * bound or label-only, establishes what THAT launch consumed, so readiness
	 * is withheld as UNKNOWN. Absent = incumbent behaviour.
	 */
	readonly effectiveContextUnestablished?: boolean
}

/** How a trusted host source OBSERVED one tool in one context. */
export interface TrustedToolchainObservation {
	readonly tool: string
	readonly observed: "AVAILABLE" | "UNAVAILABLE"
	readonly context: ToolchainExecutionContext
	/** Host observation instant (epoch ms) — used only for FRESHNESS. */
	readonly observedAt: number
	/**
	 * The only accepted origin. Anything else (a command's output, a directory
	 * entry, a PATH string, a version string, a model claim) is NOT a trusted
	 * observation and is rejected by `deriveContextBoundToolchainReadiness`.
	 */
	readonly source: "TRUSTED_HOST_OBSERVATION"
}

/** Why a tool got its status. Bounded, non-sensitive tokens. */
export type ToolchainReadinessReason =
	| "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE"
	| "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE"
	| "NO_TRUSTED_OBSERVATION"
	| "UNTRUSTED_OBSERVATION_REJECTED"
	| "WRONG_TOOL"
	| "WRONG_ENVIRONMENT"
	| "WRONG_PACKAGE"
	| "CONFIGURATION_CHANGED"
	| "WRONG_EFFECTIVE_CONTEXT"
	| "EFFECTIVE_CONTEXT_UNESTABLISHED"
	| "STALE_OBSERVATION"
	| "MISSING_EXECUTION_CONTEXT"

/** One per-tool readiness entry. Carries no permission-bearing field. */
export interface ToolchainReadinessEntry {
	readonly tool: string
	readonly readiness: ToolchainReadinessEvidence
	readonly reason: ToolchainReadinessReason
	/** ONE operator-owned next step. Static text only. */
	readonly nextStep: string
}

/** The context-bound readiness status for a set of required tools. */
export interface ToolchainReadinessStatus {
	readonly context: ToolchainExecutionContext | undefined
	readonly entries: readonly ToolchainReadinessEntry[]
}

/** The host-supplied readiness request. */
export interface ToolchainReadinessRequest {
	/** The tools the workload requires (e.g. `bun`, `node`, `bunx`, `npx`). */
	readonly tools: readonly string[]
	/** The context the command will actually run in, when the host knows it. */
	readonly context?: ToolchainExecutionContext | undefined
	/** Observations the host already holds. Untrusted shapes are rejected. */
	readonly observations?: readonly unknown[] | undefined
	/** Current host instant (epoch ms). */
	readonly now: number
	/** Maximum accepted observation age. */
	readonly maxObservationAgeMs: number
}

/** Default freshness budget: 10 minutes. */
export const TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS = 600_000

const NEXT_STEP_NO_OBSERVATION =
	"Configure the toolchain in the host's approved execution environment (or have the host record a trusted observation for this context); no automatic discovery or execution is performed."
const NEXT_STEP_UNTRUSTED =
	"This value did not come from a trusted host observation. Configure the toolchain in the host's approved environment; command output and directory listings never establish readiness."
const NEXT_STEP_ENVIRONMENT =
	"The recorded observation belongs to a different execution environment. Re-observe the toolchain in the environment this command actually runs in, or run the command where the observation was taken."
const NEXT_STEP_PACKAGE =
	"The recorded observation belongs to a different package/working directory. Re-observe the toolchain for this package, or select the package the observation describes."
const NEXT_STEP_CONFIGURATION =
	"The trusted toolchain configuration changed after this observation. Re-observe the toolchain under the current configuration revision."
const NEXT_STEP_STALE = "The recorded observation is too old to act on. Refresh the host observation for this context."
const NEXT_STEP_EFFECTIVE_CONTEXT =
	"The recorded observation belongs to a different EFFECTIVE execution environment, even if its labels match. Re-observe the toolchain in the environment this command actually runs in."
const NEXT_STEP_NO_CONTEXT =
	"The host did not supply the execution context for this command, so readiness cannot be bound. Report the context from the host and re-check."
const NEXT_STEP_EFFECTIVE_CONTEXT_UNESTABLISHED =
	"This command's launch hands the command to a boundary that decides its own environment, so the host cannot bind what that launch consumed. Readiness is withheld; run the fixed check in a route the host controls, or rely on the recorded host observation itself."

/**
 * A diagnostic token is DISCLOSED only when it can carry no filesystem path or
 * personal directory. A path-shaped value is replaced wholesale, never
 * partially masked.
 */
function sanitizeContextToken(value: unknown): string {
	if (typeof value !== "string") return "UNSPECIFIED"
	const trimmed = value.trim()
	if (trimmed.length === 0) return "UNSPECIFIED"
	if (trimmed.includes("/") || trimmed.includes("\\") || trimmed.startsWith("~")) return "REDACTED"
	const bounded = trimmed.slice(0, 64)
	return /^[A-Za-z0-9._:-]+$/.test(bounded) ? bounded : "REDACTED"
}

function sanitizeContext(context: ToolchainExecutionContext): ToolchainExecutionContext {
	const binding = typeof context.effectiveBinding === "string" ? context.effectiveBinding.trim() : ""
	return {
		environment: sanitizeContextToken(context.environment),
		packageIdentity: sanitizeContextToken(context.packageIdentity),
		configurationRevision: sanitizeContextToken(context.configurationRevision),
		...(binding.length > 0 ? { effectiveBinding: sanitizeContextToken(binding) } : {}),
		...(context.effectiveContextUnestablished === true ? { effectiveContextUnestablished: true } : {}),
	}
}

function isTrustedObservation(value: unknown): value is TrustedToolchainObservation {
	if (typeof value !== "object" || value === null) return false
	const candidate = value as Record<string, unknown>
	if (candidate.source !== "TRUSTED_HOST_OBSERVATION") return false
	if (typeof candidate.tool !== "string" || candidate.tool.length === 0) return false
	if (candidate.observed !== "AVAILABLE" && candidate.observed !== "UNAVAILABLE") return false
	if (typeof candidate.observedAt !== "number" || !Number.isFinite(candidate.observedAt)) return false
	const context = candidate.context
	if (typeof context !== "object" || context === null) return false
	const ctx = context as Record<string, unknown>
	return (
		typeof ctx.environment === "string" &&
		typeof ctx.packageIdentity === "string" &&
		typeof ctx.configurationRevision === "string"
	)
}

type ReadinessClassification =
	| { kind: "UNKNOWN"; reason: ToolchainReadinessReason; nextStep: string }
	| { kind: "KNOWN_AVAILABLE" | "KNOWN_UNAVAILABLE"; reason: ToolchainReadinessReason }

function classifyToolReadiness(
	tool: string,
	context: ToolchainExecutionContext,
	observations: readonly unknown[],
	now: number,
	maxObservationAgeMs: number,
): ReadinessClassification {
	if (observations.length === 0) {
		return { kind: "UNKNOWN", reason: "NO_TRUSTED_OBSERVATION", nextStep: NEXT_STEP_NO_OBSERVATION }
	}
	// ACT-CLINEMM-AA-05-32-C3-C2: when the host DECLARES that the effective
	// context of this command's ACTUAL launch is not established, NO observation
	// can promote it — bound or label-only. Withholding here (rather than
	// comparing a fabricated binding) is the truthful result: what that launch
	// consumed is not known, so readiness is UNKNOWN.
	if (context.effectiveContextUnestablished === true) {
		return {
			kind: "UNKNOWN",
			reason: "EFFECTIVE_CONTEXT_UNESTABLISHED",
			nextStep: NEXT_STEP_EFFECTIVE_CONTEXT_UNESTABLISHED,
		}
	}
	let sawTrustedShape = false
	let rejection: ReadinessClassification = {
		kind: "UNKNOWN",
		reason: "UNTRUSTED_OBSERVATION_REJECTED",
		nextStep: NEXT_STEP_UNTRUSTED,
	}
	for (const candidate of observations) {
		// NOT a trusted host observation: its shape cannot mint readiness.
		if (!isTrustedObservation(candidate)) continue
		sawTrustedShape = true
		// Wrong tool: an observation of `node` says nothing about `bun`.
		if (candidate.tool !== tool) {
			rejection = { kind: "UNKNOWN", reason: "WRONG_TOOL", nextStep: NEXT_STEP_NO_OBSERVATION }
			continue
		}
		// Execution environment must match exactly.
		if (candidate.context.environment !== context.environment) {
			rejection = { kind: "UNKNOWN", reason: "WRONG_ENVIRONMENT", nextStep: NEXT_STEP_ENVIRONMENT }
			continue
		}
		// Selected package / working directory must match exactly.
		if (candidate.context.packageIdentity !== context.packageIdentity) {
			rejection = { kind: "UNKNOWN", reason: "WRONG_PACKAGE", nextStep: NEXT_STEP_PACKAGE }
			continue
		}
		// Trusted configuration revision must match exactly.
		if (candidate.context.configurationRevision !== context.configurationRevision) {
			rejection = { kind: "UNKNOWN", reason: "CONFIGURATION_CHANGED", nextStep: NEXT_STEP_CONFIGURATION }
			continue
		}
		// ACT-CLINEMM-AA-05-32-C3: the EFFECTIVE execution-context binding must
		// match exactly. Two label-identical environments are NOT the same
		// execution context, so a receipt taken in one must never promote the
		// other. A bound observation against a label-only (unbound) context is
		// likewise not a match.
		const observationBinding = candidate.context.effectiveBinding ?? ""
		const contextBinding = context.effectiveBinding ?? ""
		if (observationBinding !== contextBinding) {
			rejection = {
				kind: "UNKNOWN",
				reason: "WRONG_EFFECTIVE_CONTEXT",
				nextStep: NEXT_STEP_EFFECTIVE_CONTEXT,
			}
			continue
		}
		// Freshness: a future observation is not fresh, an old one is stale.
		const age = now - candidate.observedAt
		if (!Number.isFinite(age) || age < 0 || age > maxObservationAgeMs) {
			rejection = { kind: "UNKNOWN", reason: "STALE_OBSERVATION", nextStep: NEXT_STEP_STALE }
			continue
		}
		return candidate.observed === "AVAILABLE"
			? { kind: "KNOWN_AVAILABLE", reason: "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE" }
			: { kind: "KNOWN_UNAVAILABLE", reason: "TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE" }
	}
	return sawTrustedShape
		? rejection
		: { kind: "UNKNOWN", reason: "UNTRUSTED_OBSERVATION_REJECTED", nextStep: NEXT_STEP_UNTRUSTED }
}

/**
 * Derive the context-bound readiness status for the requested tools. PURE: no
 * probe, no subprocess, no I/O, no environment read, no authorization effect.
 * A tool's status is `UNKNOWN` unless a fresh, context-matched, tool-matched
 * observation from the trusted host source exists.
 */
export function deriveContextBoundToolchainReadiness(request: ToolchainReadinessRequest): ToolchainReadinessStatus {
	const observations = Array.isArray(request.observations) ? request.observations : []
	const rawContext = request.context
	if (rawContext === undefined || rawContext === null) {
		return {
			context: undefined,
			entries: request.tools.map((tool) => ({
				tool,
				readiness: "UNKNOWN" as ToolchainReadinessEvidence,
				reason: "MISSING_EXECUTION_CONTEXT" as ToolchainReadinessReason,
				nextStep: NEXT_STEP_NO_CONTEXT,
			})),
		}
	}
	const context = sanitizeContext(rawContext)
	const entries: ToolchainReadinessEntry[] = request.tools.map((tool) => {
		const classification = classifyToolReadiness(tool, context, observations, request.now, request.maxObservationAgeMs)
		if (classification.kind === "UNKNOWN") {
			return { tool, readiness: "UNKNOWN", reason: classification.reason, nextStep: classification.nextStep }
		}
		return {
			tool,
			readiness: classification.kind,
			reason: classification.reason,
			nextStep:
				classification.kind === "KNOWN_AVAILABLE"
					? "None required. A ready tool does not establish that a package runner, test target or dependency is present, nor that a command will succeed."
					: "Install or configure this tool in the host's approved execution environment, then have the host re-observe it.",
		}
	})
	return { context, entries }
}

/**
 * Render the readiness status as bounded, sanitized status lines. Contains only
 * tool names from the caller's own request, category tokens, sanitized context
 * labels and static text — never raw output, PATH, environment variables,
 * credentials or filesystem paths.
 */
export function formatToolchainReadinessStatusLines(status: ToolchainReadinessStatus): string {
	const context = status.context
	const header =
		context === undefined
			? "[toolchain-readiness] context=unspecified"
			: `[toolchain-readiness] context environment=${context.environment} package=${context.packageIdentity} config=${context.configurationRevision}`
	const lines = status.entries.map(
		(entry) =>
			`[toolchain-readiness] tool=${entry.tool} readiness=${entry.readiness} reason=${entry.reason} next=${entry.nextStep}`,
	)
	return [header, ...lines].join("\n")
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
