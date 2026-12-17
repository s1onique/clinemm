/**
 * ACT-CLINEMM-VTK-03-C1 — the SMALL EXPLICIT OUTCOME ALGEBRA.
 *
 * The VTK-03 gate decided "the mutant was rejected" from a NON-ZERO exit status,
 * so a Dafny PARSE failure (exit 2) and a RESOLUTION failure (also exit 2) both
 * authorized a semantic rejection. It also decided "the audit is clean" without
 * ever reading the auditor's exit status, and Dafny 4.11 exits ZERO even when it
 * reports findings.
 *
 * This module is the ONE place that turns a subprocess response into a
 * classified outcome. EVERY acceptance predicate consumes it, so the ordinary
 * run and every integrity challenge are decided by the SAME code.
 *
 * MEASURED against the PINNED Dafny 4.11.0 (not assumed):
 *
 *   valid proved lemma      exit 0  "finished with 1 verified, 0 errors"
 *   false postcondition     exit 4  "Error: a postcondition could not be proved"
 *   syntactic error         exit 2  "1 parse errors detected in x.dfy"
 *   unresolved identifier   exit 2  "1 resolution/type errors detected in x.dfy"
 *   invalid CLI argument    exit 1  "CLI: Error: command-line argument ..."
 *   clean audit             exit 0  "Dafny auditor completed with 0 findings"
 *   audit with findings     exit 0  "Dafny auditor completed with 1 findings"
 *   failed audit invocation exit 1  (no completion line)
 *
 * Two consequences the gate MUST honour:
 *   1. exit 2 is SHARED by parse and resolution failures, so the exit status
 *      alone cannot classify a frontend failure; the diagnostic text decides.
 *   2. a positive audit finding exits ZERO, so audit cleanliness is decided by
 *      the completion line's FINDING COUNT, never by the exit status alone.
 */

/** A raw subprocess observation, exactly as the runner saw it. */
export interface ToolResponse {
	readonly status: number
	/** Signalled termination, when the process was killed rather than exiting. */
	readonly signal: string | null
	/** True when the process could not be started at all. */
	readonly spawnFailed: boolean
	/** Merged stream (stdout + stderr), unchanged incumbent predicate input. */
	readonly out: string
	/**
	 * ACT-CLINEMM-VTK-RID-C4-C1 — raw streams captured SEPARATELY for opt-in
	 * failure evidence. Additive only: `out` remains the merged text every
	 * existing predicate consumes.
	 */
	readonly stdout?: string
	readonly stderr?: string
}

/** The classified meaning of a `dafny verify` invocation. */
export type VerificationOutcome =
	| { readonly kind: "verified"; readonly verified: number }
	| { readonly kind: "proof_failed"; readonly errors: number; readonly diagnostics: readonly string[] }
	| { readonly kind: "parse_failed"; readonly errors: number }
	| { readonly kind: "resolution_failed"; readonly errors: number }
	| { readonly kind: "invalid_invocation"; readonly detail: string }
	| { readonly kind: "compilation_failed"; readonly detail: string }
	| { readonly kind: "timeout"; readonly detail: string }
	| { readonly kind: "infrastructure_failed"; readonly detail: string }
	| { readonly kind: "unrecognized_output"; readonly detail: string }

/** The classified meaning of a `dafny audit` invocation. */
export type AuditOutcome =
	| { readonly kind: "audit_clean" }
	| { readonly kind: "audit_findings"; readonly findings: number; readonly detail: string }
	| { readonly kind: "audit_failed"; readonly detail: string }

/** A diagnosed Dafny proof obligation that actually failed. */
export interface ProofFailure {
	/** `file(line,col)` as Dafny printed it. */
	readonly location: string
	/** 1-based source line inside the model the verifier was given. */
	readonly line: number
	/** The verifier's own diagnostic text for that location. */
	readonly message: string
	/** The generated declaration the failing location falls inside, when known. */
	readonly declaration: string | null
}

/**
 * Recognized proof-obligation diagnostics. These are the messages Dafny 4.11
 * prints when it REACHED a proof obligation and could not discharge it. A
 * diagnostic outside this set is not evidence of a relevant counterexample.
 */
const PROOF_OBLIGATION_PATTERNS: readonly RegExp[] = [
	/a postcondition could not be proved/i,
	/a precondition could not be proved/i,
	/a postcondition might not hold/i,
	/a precondition might not hold/i,
	/assertion might not hold/i,
	/this is the postcondition that could not be proved/i,
	/this is the precondition that might not hold/i,
	/this assertion might not hold/i,
	/could not be proved/i,
	/might not hold/i,
]

/** Resource exhaustion / inconclusive markers (NOT a counterexample). */
const TIMEOUT_PATTERNS: readonly RegExp[] = [
	/timed out/i,
	/out of resource/i,
	/verification inconclusive/i,
	/out of memory/i,
]

function lines(out: string): string[] {
	return out.split("\n")
}

function firstNonEmpty(out: string): string {
	return (
		lines(out)
			.map((l) => l.trim())
			.filter((l) => l.length > 0)[0] ?? ""
	)
}

/** Every `file(line,col): ...` location Dafny reported, in source order. */
function diagnose(out: string): Array<{ location: string; line: number; message: string }> {
	const found: Array<{ location: string; line: number; message: string }> = []
	for (const raw of lines(out)) {
		const m = raw.match(/^(\S+?)\((\d+),(\d+)\):\s*(.*)$/)
		if (!m) continue
		const lineno = Number(m[2])
		if (!Number.isFinite(lineno)) continue
		found.push({ location: `${m[1]}(${m[2]},${m[3]})`, line: lineno, message: m[4]!.trim() })
	}
	return found
}

/**
 * Map a 1-based source line of the verified model onto the enclosing generated
 * declaration. The generated model declares functions as `function <sym>(` and
 * proof obligations as `lemma <sym>_ensures(` — both at column 0 — so the
 * governing declaration is the LAST top-level declaration opened at or before
 * the reported line. This is a real verifier-supported mapping (Dafny reports
 * the location of the obligation it failed), not a name heuristic.
 */
export function declarationAtLine(modelText: string, line: number): string | null {
	const decl = /^(?:function|lemma|method|datatype|predicate|ghost function)\s+([A-Za-z_][\w']*)/
	let current: string | null = null
	let seen = 0
	for (const raw of modelText.split("\n")) {
		seen += 1
		const m = decl.exec(raw)
		if (m) current = m[1]!
		if (seen >= line) break
	}
	return current
}

/** True when a diagnostic is a recognized proof obligation that failed. */
export function isProofObligation(message: string): boolean {
	return PROOF_OBLIGATION_PATTERNS.some((p) => p.test(message))
}

/** Every recognized proof failure in a verifier response, with its declaration. */
export function proofFailures(resp: ToolResponse, modelText: string | null): ProofFailure[] {
	const out: ProofFailure[] = []
	for (const d of diagnose(resp.out)) {
		if (!isProofObligation(d.message)) continue
		out.push({
			location: d.location,
			line: d.line,
			message: d.message,
			declaration: modelText === null ? null : declarationAtLine(modelText, d.line),
		})
	}
	return out
}

function summaryVerified(out: string): number | null {
	const m = out.match(/with (\d+) verified/)
	return m ? Number(m[1]) : null
}

function summaryErrors(out: string): number | null {
	const m = out.match(/(\d+) error/)
	return m ? Number(m[1]) : null
}

/**
 * Classify a `dafny verify` invocation. FAIL CLOSED: anything not positively
 * recognized is `unrecognized_output`, and a missing summary is NEVER read as
 * "zero errors" or as "verified".
 */
export function classifyVerification(resp: ToolResponse, modelText: string | null = null): VerificationOutcome {
	if (resp.spawnFailed) {
		return { kind: "infrastructure_failed", detail: "verifier process could not be started" }
	}
	if (resp.signal !== null) {
		return { kind: "infrastructure_failed", detail: `verifier terminated by signal ${resp.signal}` }
	}
	const out = resp.out
	if (TIMEOUT_PATTERNS.some((p) => p.test(out))) {
		return { kind: "timeout", detail: firstNonEmpty(out) || "verification did not conclude" }
	}
	const verified = summaryVerified(out)
	const errors = summaryErrors(out)
	if (resp.status === 1) {
		return { kind: "invalid_invocation", detail: firstNonEmpty(out) || "invalid command line" }
	}
	if (resp.status === 3) {
		return { kind: "compilation_failed", detail: firstNonEmpty(out) || "compilation failed" }
	}
	if (resp.status === 2) {
		// The SHARED frontend exit status: only the diagnostic text separates the
		// two — neither may ever authorize a semantic rejection.
		if (/parse errors? detected/i.test(out)) return { kind: "parse_failed", errors: errors ?? 1 }
		if (/resolution\/(type )?errors? detected|resolution errors? detected/i.test(out)) {
			return { kind: "resolution_failed", errors: errors ?? 1 }
		}
		return {
			kind: "unrecognized_output",
			detail: `exit 2 without a recognized frontend diagnostic: ${firstNonEmpty(out) || "(no output)"}`,
		}
	}
	if (resp.status === 4) {
		const failures = proofFailures(resp, modelText)
		if (failures.length === 0) {
			return {
				kind: "unrecognized_output",
				detail: `exit 4 without a recognized proof-obligation diagnostic: ${firstNonEmpty(out) || "(no output)"}`,
			}
		}
		return {
			kind: "proof_failed",
			errors: errors ?? failures.length,
			diagnostics: failures.map((f) => `${f.location} ${f.message}`),
		}
	}
	if (resp.status === 0) {
		if (verified === null || errors === null) {
			return {
				kind: "unrecognized_output",
				detail: `exit 0 without a recognized verification summary: ${firstNonEmpty(out) || "(no output)"}`,
			}
		}
		if (errors !== 0) {
			return {
				kind: "unrecognized_output",
				detail: `exit 0 but the summary reports ${errors} error(s) — refusing to treat an inconsistent summary as success`,
			}
		}
		if (verified < 1) {
			// ZERO_VERIFIED != VERIFIED.
			return {
				kind: "unrecognized_output",
				detail: "exit 0 with 0 verified declarations — a zero-verification response is not evidence",
			}
		}
		return { kind: "verified", verified }
	}
	return { kind: "unrecognized_output", detail: `unrecognized exit status ${resp.status}: ${firstNonEmpty(out)}` }
}

/**
 * Classify a `dafny audit` invocation. A positive finding exits ZERO, so the
 * FINDING COUNT in the completion line is the discriminator; a missing
 * completion line means the auditor did not complete and MUST fail closed.
 */
export function classifyAudit(resp: ToolResponse): AuditOutcome {
	if (resp.spawnFailed) {
		return { kind: "audit_failed", detail: "auditor process could not be started" }
	}
	if (resp.signal !== null) {
		return { kind: "audit_failed", detail: `auditor terminated by signal ${resp.signal}` }
	}
	if (resp.status !== 0) {
		return { kind: "audit_failed", detail: `auditor exited ${resp.status}: ${firstNonEmpty(resp.out) || "(no output)"}` }
	}
	const completion = resp.out.match(/Dafny auditor completed with (\d+) findings?/i)
	if (!completion) {
		return {
			kind: "audit_failed",
			detail: `auditor produced no recognized completion summary: ${firstNonEmpty(resp.out) || "(empty output)"}`,
		}
	}
	const findings = Number(completion[1])
	if (!Number.isFinite(findings)) {
		return { kind: "audit_failed", detail: "auditor completion summary carried an unreadable finding count" }
	}
	if (findings > 0) {
		const detail =
			lines(resp.out)
				.map((l) => l.trim())
				.filter((l) => /^Warning:|^Error:/i.test(l))
				.slice(0, 5)
				.join(" | ") || `${findings} finding(s)`
		return { kind: "audit_findings", findings, detail }
	}
	return { kind: "audit_clean" }
}

/** A recognized successful subprocess (used for translator / compiler). */
export function processSucceeded(resp: ToolResponse): boolean {
	return !resp.spawnFailed && resp.signal === null && resp.status === 0
}
