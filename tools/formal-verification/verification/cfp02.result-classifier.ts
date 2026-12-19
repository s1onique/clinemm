// ACT-CLINEMM-VTK-CFP-03 — CORRECTED CFP-02 VERIFICATION-RESULT CLASSIFIER.
//
// Verification-only helper. The CFP-02 runner classified an
// `Error: Verification of '...' timed out` diagnostic as a successful proof
// rejection, because it counted every `Error:` line. Historical `mutant-M07.txt`
// therefore reported a timeout as REJECTED_BY_VERIFIER, and M07's fault
// sensitivity was never established.
//
// This module is the ONE place that turns a raw Dafny observation into the
// CFP-03 verdict set. It does NOT re-implement diagnostic parsing: it REUSES
// the two incumbent fail-closed classifiers
//
//   * tools/formal-verification/gate/outcome.ts          (baseline/audit)
//   * tools/formal-verification/verification/vtk_rid.mutation-classifier.ts
//                                                          (mutants)
//
// and maps their already-fail-closed results onto the CFP-03 names. A timeout,
// resource exhaustion, inconclusive result, parse/type error, invalid mutation,
// signal or spawn failure is NEVER a successful intended-proof rejection.

import { classifyVerification, isProofObligation, type ToolResponse } from "../gate/outcome"
import {
	enclosingDeclaration,
	parseSummary,
	type DeclarationStart,
	type VerifierRun,
} from "./vtk_rid.mutation-classifier"

export type Cfp03Verdict =
	| "BASELINE_VERIFIED"
	| "EXPECTED_PROPERTY_REJECTED"
	| "SURVIVED"
	| "TIMEOUT_OR_RESOURCE_INCONCLUSIVE"
	| "INVALID_INPUT"
	| "INFRASTRUCTURE_ERROR"
	| "UNRELATED_FAILURE"

export interface Cfp03Classification {
	readonly verdict: Cfp03Verdict
	readonly reason: string
	/** The named theorem / declaration the property is expected under. */
	readonly expectedDeclaration: string | null
	/** Declarations that carried a genuine semantic proof-obligation failure. */
	readonly semanticDeclarations: readonly string[]
	/** Counts observed in the pinned verifier summary, when present. */
	readonly verified: number | null
	readonly errors: number | null
	readonly timeouts: number | null
	/** True when the intended semantic failure coexists with a timeout/resource. */
	readonly mixedWithTimeout: boolean
	/** True when the ONLY thing at the expected declaration is a timeout/resource. */
	readonly onlyTimeoutAtExpected: boolean
}

const TRANSPORT_TIMEOUT = /timed out|out of resource|out of memory|verification inconclusive/i

// Mutant-output diagnostic line (pinned Dafny 4.11.0): a primary `Error:` line
// or a `Related location:` context line. Duplicate IDENTICAL primary lines are
// LEGITIMATE — Dafny emits one primary per failing obligation and several can
// share a location — so a duplicate is NOT an inconsistency. (The vtk_rid
// adversarial classifier treats any duplicate identity as INCONCLUSIVE; that
// over-strict rule does not hold for real multi-obligation Dafny output.)
const MUTANT_DIAGNOSTIC = /^(.*?)\((\d+),(\d+)\):\s*(Error|Related location):\s*(.*)$/
type ParsedDiagKind = "semantic" | "timeout" | "resource" | "inconclusive" | "unrecognized"
interface ParsedDiag {
	readonly kind: ParsedDiagKind
	readonly line: number
	readonly declaration: string
	readonly message: string
}

/**
 * Classify an UNMUTATED (baseline) `dafny verify` response. BASELINE_VERIFIED
 * requires the incumbent classifier's `verified` outcome: exit 0, a recognized
 * summary with 0 errors, and at least one verified declaration. It never
 * reports success for a timeout, a proof failure, or an unparseable output.
 */
export function classifyBaselineRun(
	resp: ToolResponse,
	modelText: string | null,
): Cfp03Classification {
	const outcome = classifyVerification(resp, modelText)
	const base: Omit<Cfp03Classification, "verdict" | "reason"> = {
		expectedDeclaration: null,
		semanticDeclarations: [],
		verified: null,
		errors: null,
		timeouts: null,
		mixedWithTimeout: false,
		onlyTimeoutAtExpected: false,
	}
	switch (outcome.kind) {
		case "verified":
			return {
				...base,
				verdict: "BASELINE_VERIFIED",
				reason: `verified=${outcome.verified}`,
				verified: outcome.verified,
				errors: 0,
			}
		case "timeout":
			return { ...base, verdict: "TIMEOUT_OR_RESOURCE_INCONCLUSIVE", reason: outcome.detail }
		case "invalid_invocation":
		case "parse_failed":
		case "resolution_failed":
			return { ...base, verdict: "INVALID_INPUT", reason: outcome.detail }
		case "infrastructure_failed":
		case "compilation_failed":
			return { ...base, verdict: "INFRASTRUCTURE_ERROR", reason: outcome.detail }
		case "proof_failed":
			return {
				...base,
				verdict: "UNRELATED_FAILURE",
				reason: `unexpected baseline proof failure: ${outcome.diagnostics[0] ?? ""}`,
				errors: outcome.errors,
			}
		case "unrecognized_output":
		default:
			return { ...base, verdict: "UNRELATED_FAILURE", reason: outcome.detail }
	}
}

/**
 * Classify a MUTATED `dafny verify` response. EXPECTED_PROPERTY_REJECTED
 * requires a genuine semantic proof-obligation failure BOUND to the frozen
 * expected declaration. A timeout-only run — including the historical M07
 * timeout at the expected theorem — is TIMEOUT_OR_RESOURCE_INCONCLUSIVE, never
 * a rejection. A mixed run (intended semantic failure plus collateral timeout)
 * still credits ONLY the intended semantic failure.
 */
export function classifyMutantRun(
	run: VerifierRun,
	expectedDeclaration: string,
	decls: readonly DeclarationStart[],
): Cfp03Classification {
	const summary = parseSummary(run.out)
	const semantic: ParsedDiag[] = []
	const timeoutDiags: ParsedDiag[] = []
	const resourceDiags: ParsedDiag[] = []
	const inconclusiveDiags: ParsedDiag[] = []
	const unrecognized: ParsedDiag[] = []
	const strayErrors: string[] = []
	let foreignFile: string | null = null
	const baseName = (p: string): string => p.split(/[\\/]/).pop() ?? p
	const expectedBase = baseName(run.mutatedFile)
	for (const rawLine of run.out.split("\n")) {
		const line = rawLine.replace(/\r$/, "")
		const m = MUTANT_DIAGNOSTIC.exec(line)
		if (!m) {
			if (/\bError:/.test(line)) strayErrors.push(line.trim().slice(0, 160))
			continue
		}
		const file = m[1]!
		const lineNo = Number(m[2])
		const marker = m[4]!
		const message = m[5]!.trim()
		if (!Number.isFinite(lineNo) || lineNo <= 0) {
			strayErrors.push(`invalid line number: ${line.trim().slice(0, 160)}`)
			continue
		}
		if (baseName(file) !== expectedBase && foreignFile === null) foreignFile = file
		// `Related location` lines are context, never an independent obligation.
		if (marker === "Related location") continue
		let kind: ParsedDiagKind
		if (/timed out/i.test(message)) kind = "timeout"
		else if (/out of resource|out of memory/i.test(message)) kind = "resource"
		else if (/verification inconclusive/i.test(message)) kind = "inconclusive"
		else if (isProofObligation(message)) kind = "semantic"
		else kind = "unrecognized"
		let declaration = enclosingDeclaration(decls, lineNo)
		if (kind === "timeout" || kind === "resource" || kind === "inconclusive") {
			const named = /Verification of '([^']+)'/.exec(message)
			if (named) {
				if (named[1] !== declaration) {
					strayErrors.push(
						`structured declaration identity mismatch: named '${named[1]}' but line ${lineNo} maps to '${declaration}'`,
					)
				}
				declaration = named[1]!
			}
		}
		const diag: ParsedDiag = { kind, line: lineNo, declaration, message }
		if (kind === "semantic") semantic.push(diag)
		else if (kind === "timeout") timeoutDiags.push(diag)
		else if (kind === "resource") resourceDiags.push(diag)
		else if (kind === "inconclusive") inconclusiveDiags.push(diag)
		else unrecognized.push(diag)
	}
	const collateralCount = timeoutDiags.length + resourceDiags.length + inconclusiveDiags.length
	const primaryCount = semantic.length + resourceDiags.length + inconclusiveDiags.length
	const common: Omit<Cfp03Classification, "verdict" | "reason"> = {
		expectedDeclaration,
		semanticDeclarations: [...new Set(semantic.map((d) => d.declaration))],
		verified: summary ? summary.verified : null,
		errors: summary ? summary.errors : null,
		timeouts: summary ? summary.timeouts : null,
		mixedWithTimeout: false,
		onlyTimeoutAtExpected: false,
	}

	const fail = (
		verdict: Cfp03Verdict,
		reason: string,
		extra: Partial<Cfp03Classification> = {},
	): Cfp03Classification => ({ ...common, ...extra, verdict, reason })

	// Non-semantic run shapes take precedence: a signal/spawn/timeout of the
	// process is infrastructure, never a proof rejection.
	if (run.spawnFailed) return fail("INFRASTRUCTURE_ERROR", "verifier spawn failed")
	if (run.signal) return fail("INFRASTRUCTURE_ERROR", `verifier signalled (${run.signal})`)
	if (run.timedOut) return fail("INFRASTRUCTURE_ERROR", "verifier process timeout")
	if (/CLI:\s*Error:/.test(run.out)) return fail("INVALID_INPUT", "invalid invocation")
	if (/\bparse errors? detected\b/.test(run.out)) return fail("INVALID_INPUT", "parse error")
	if (/\bresolution\/type errors? detected\b/.test(run.out)) {
		return fail("INVALID_INPUT", "resolution/type error")
	}
	if (summary === null) {
		return TRANSPORT_TIMEOUT.test(run.out)
			? fail("TIMEOUT_OR_RESOURCE_INCONCLUSIVE", "no summary; verifier timed out")
			: fail("INFRASTRUCTURE_ERROR", "absent/truncated verifier summary")
	}
	if (foreignFile !== null) return fail("UNRELATED_FAILURE", `foreign file identity: ${foreignFile}`)
	if (unrecognized.length > 0) {
		return fail("UNRELATED_FAILURE", `unrecognized diagnostic kind: ${unrecognized[0]!.message}`)
	}
	if (strayErrors.length > 0) {
		return fail("UNRELATED_FAILURE", `stray or inconsistent error line: ${strayErrors[0]}`)
	}

	const status = run.status
	if (status === 0) {
		if (summary.errors !== 0 || summary.timeouts !== 0 || semantic.length + collateralCount !== 0) {
			return fail("UNRELATED_FAILURE", "inconsistent exit 0 with errors/timeouts/diagnostics")
		}
		return fail("SURVIVED", "exit 0, 0 errors, no diagnostics")
	}
	if (status !== 4) return fail("UNRELATED_FAILURE", `unrecognized/inconsistent exit status ${status}`)
	if (summary.errors === 0 && summary.timeouts === 0 && semantic.length + collateralCount === 0) {
		return fail("UNRELATED_FAILURE", "exit 4 with no errors, no timeouts and no diagnostics")
	}
	if (semantic.length > summary.errors) {
		return fail(
			"UNRELATED_FAILURE",
			`inconsistent summary: semantic ${semantic.length} exceed reported errors=${summary.errors}`,
		)
	}
	if (summary.errors > primaryCount) {
		return fail(
			"UNRELATED_FAILURE",
			`inconsistent summary: reported errors=${summary.errors} exceed parsed=${primaryCount}`,
		)
	}
	if (timeoutDiags.length !== summary.timeouts) {
		return fail(
			"UNRELATED_FAILURE",
			`inconsistent summary: timeouts ${timeoutDiags.length} != reported ${summary.timeouts}`,
		)
	}

	const expectedSemantic = semantic.filter((d) => d.declaration === expectedDeclaration)
	const expectedNonSemantic = [...timeoutDiags, ...resourceDiags, ...inconclusiveDiags].filter(
		(d) => d.declaration === expectedDeclaration,
	)
	const otherSemantic = semantic.filter((d) => d.declaration !== expectedDeclaration)
	if (expectedSemantic.length > 0) {
		return fail(
			"EXPECTED_PROPERTY_REJECTED",
			collateralCount > 0
				? `semantic failure at expected '${expectedDeclaration}' (with ${collateralCount} collateral timeout/resource/inconclusive diagnostic(s); not credited)`
				: `semantic failure at expected '${expectedDeclaration}'`,
			{ mixedWithTimeout: collateralCount > 0 },
		)
	}
	if (expectedNonSemantic.length > 0) {
		return fail(
			"TIMEOUT_OR_RESOURCE_INCONCLUSIVE",
			`only timeout/resource/inconclusive at expected '${expectedDeclaration}'`,
			{ onlyTimeoutAtExpected: true },
		)
	}
	if (otherSemantic.length > 0) {
		return fail(
			"UNRELATED_FAILURE",
			`semantic failure at '${otherSemantic[0]!.declaration}', not expected '${expectedDeclaration}'`,
		)
	}
	if (collateralCount > 0) {
		return fail(
			"TIMEOUT_OR_RESOURCE_INCONCLUSIVE",
			"only timeout/resource/inconclusive diagnostics; no semantic failure",
		)
	}
	return fail("UNRELATED_FAILURE", `missing expected diagnostic for '${expectedDeclaration}'`)
}

/** The verdicts that count as a genuine fault-sensitivity kill of a mutant. */
export function isExpectedPropertyRejection(c: Cfp03Classification): boolean {
	return c.verdict === "EXPECTED_PROPERTY_REJECTED"
}
