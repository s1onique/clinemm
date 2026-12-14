/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1, W2) —
 * THE ONE OPERATOR-AUTHORIZED PRODUCER OF THE HOST'S EXECUTABLE OBLIGATION.
 *
 * THE GAP THIS CLOSES (F2)
 * ------------------------
 * DEV-04-C1 delivered a QUALIFIED host-owned attachment API
 * (`executableObligation` on `attachTaskWorkLedgerForStartedSession`) but the
 * real product caller — `VscodeSessionHost.create()` — never supplied it, so the
 * only callers were test harnesses. A test-supplied predicate is not a production
 * ingress: the normal product session had no way to authorize the obligation at
 * all.
 *
 * WHAT THIS IS
 * ------------
 * The NARROW, explicit composition that turns ONE operator act plus the closed
 * host check catalog into the obligation SPEC the attach seam already accepts. It
 * adds NO new attachment API, NO second admission policy and NO generalized
 * catalog:
 *
 *   CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1   (the operator's explicit mandate)
 *     + the workspace carries the host-owned catalog artifact
 *        -> ONE obligation: the catalog check, with the catalog's OWN file as
 *           the trusted oracle
 *
 * WHY THE OPERATOR MANDATE IS REQUIRED
 * ------------------------------------
 * Promoting a local check to a ledger OBLIGATION makes it MANDATORY work: the
 * dependent cannot be released until it passes. A profile default must never
 * impose that on its own, so an ABSENT or DISABLED mandate produces no spec and
 * the incumbent behaviour is preserved exactly. The dogfood profile keeps
 * activating the local qualification CHECK (LQRA-01-C1/A1), which is a different,
 * already-qualified mechanism; this module never widens it.
 *
 * WHAT IT REFUSES (fail closed, never a substitution)
 * ---------------------------------------------------
 *   - no operator mandate                       -> `requirement_not_explicit`
 *   - no applicable catalog artifact            -> `repository_not_applicable`
 *   - no executable runtime for the check       -> `no_executable_route`
 *   - a catalog entry without an oracle file    -> `oracle_not_declarable`
 *
 * Every refusal returns NO spec, which leaves the obligation unprovisioned — the
 * truthful state — rather than authorizing a look-alike command.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { readExecutableQualificationEnvironmentOverride } from "./activation-policy"
import { findApplicableLocalQualificationCheck, resolveBunExecutable } from "./local-qualification-selection"
import type { TWLProductExecutableObligationSpec } from "./product-executable-obligation"

/** Why the composition produced (or did not produce) an obligation spec. */
export type TWLProductExecutableObligationSource =
	/** The operator's explicit mandate selected the catalog check. */
	| "operator_mandated_catalog_check"
	/** No explicit operator mandate: the obligation is never imposed. */
	| "requirement_not_explicit"
	/** The operator mandated it, but this workspace carries no catalog artifact. */
	| "repository_not_applicable"
	/** The catalog check has no executable runtime on this host. */
	| "no_executable_route"
	/** The catalog entry names no readable oracle, so no expectation exists. */
	| "oracle_not_declarable"

/** The composed decision: the SPEC and its provenance travel together. */
export interface TWLProductExecutableObligationDecision {
	readonly spec?: TWLProductExecutableObligationSpec
	readonly source: TWLProductExecutableObligationSource
	readonly detail: string
}

/** The trusted host inputs for the composition. */
export interface TWLProductExecutableObligationInput {
	/** The ACTUAL workspace roots of this activation. */
	readonly workspaceRoots?: readonly string[] | undefined
	/** The environment to read; `process.env` when omitted. */
	readonly env?: NodeJS.ProcessEnv | undefined
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1, W2) —
 * THE DURABLE RECORD OF WHICH ORACLE THIS SESSION'S OBLIGATION WAS AUTHORIZED
 * AGAINST (F5, F7).
 *
 * WHY HASHING THE CURRENT BYTES IS NOT AUTHORIZATION. The admission step reads
 * the oracle FROM THE WORKING COPY, so re-deriving it on every attachment would
 * make the expectation follow the file: a modified oracle would simply be
 * reauthorized with its new digest, and the qualification would then pass against
 * the substitution. The authorization must therefore be RECORDED at the first
 * admission and COMPARED on every later one — including in a separate process,
 * which is why the record is durable rather than process-local.
 *
 * This is not a new store, schema or authority: it is one small file in the
 * EXISTING session data directory, next to the ledger sidecar that already lives
 * there, and it can only ever REFUSE an admission.
 */
export interface TWLProductExecutableObligationAuthorization {
	readonly itemId: string
	readonly oracleDigest: string
}

/** The durable record path for one session, inside the existing sessions dir. */
function authorizationPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}.executable-obligation-authorization.json`)
}

/**
 * The oracle identity this session was FIRST authorized against, or `null`.
 *
 * An unreadable or malformed record is `null`: it establishes nothing, so the
 * caller treats the session as unauthorized rather than trusting a broken file.
 */
export function readProductExecutableObligationAuthorization(
	sessionsDir: string,
	sessionId: string,
): TWLProductExecutableObligationAuthorization | null {
	try {
		const raw = readFileSync(authorizationPath(sessionsDir, sessionId), "utf8")
		const parsed = JSON.parse(raw) as Record<string, unknown> | null
		if (parsed === null || typeof parsed !== "object") return null
		const itemId = typeof parsed.itemId === "string" ? parsed.itemId.trim() : ""
		const oracleDigest = typeof parsed.oracleDigest === "string" ? parsed.oracleDigest.trim() : ""
		if (itemId.length === 0 || oracleDigest.length === 0) return null
		return Object.freeze({ itemId, oracleDigest })
	} catch {
		return null
	}
}

/**
 * Record the authorization ONCE. An existing record is never overwritten: the
 * first admission is the session's authorization, and a later admission that
 * disagrees must be refused rather than allowed to rewrite history.
 */
export function recordProductExecutableObligationAuthorization(
	sessionsDir: string,
	sessionId: string,
	authorization: TWLProductExecutableObligationAuthorization,
): void {
	if (readProductExecutableObligationAuthorization(sessionsDir, sessionId) !== null) return
	try {
		mkdirSync(sessionsDir, { recursive: true })
		writeFileSync(
			authorizationPath(sessionsDir, sessionId),
			`${JSON.stringify({ itemId: authorization.itemId, oracleDigest: authorization.oracleDigest })}\n`,
			{ encoding: "utf8", mode: 0o600 },
		)
	} catch {
		// A record that cannot be written leaves the session unauthorized on the
		// NEXT admission, which is the fail-closed direction.
	}
}
/**
 * Compose the ONE authorized executable obligation, or disclose why none exists.
 *
 * Pure apart from read-only filesystem probes and the read-only Bun lookup.
 */
export function resolveProductExecutableObligationActivation(
	input: TWLProductExecutableObligationInput = {},
): TWLProductExecutableObligationDecision {
	const env = input.env ?? process.env
	// 1. AN EXPLICIT OPERATOR MANDATE IS THE ONLY ENABLEMENT. A requirement that
	//    arrived automatically must never become mandatory ledger work here.
	if (readExecutableQualificationEnvironmentOverride(env) !== true) {
		return {
			source: "requirement_not_explicit",
			detail: "the operator did not explicitly mandate executable qualification, so no obligation is imposed",
		}
	}
	// 2. Applicability is the closed host catalog, exactly as the check itself
	//    decides it: an unrelated repository receives no ClineMM-specific work.
	const entry = findApplicableLocalQualificationCheck(input.workspaceRoots)
	if (entry === undefined) {
		return {
			source: "repository_not_applicable",
			detail: "the workspace carries no host-authorized applicable check, so no obligation is imposed",
		}
	}
	// 3. The oracle must be READABLE HOST DATA. An expectation the host cannot
	//    observe is not an authorization.
	const oracleRoot = (input.workspaceRoots ?? [])[0]
	if (oracleRoot === undefined || !existsSync(path.join(oracleRoot, entry.oracleRelativePath))) {
		return {
			source: "oracle_not_declarable",
			detail: "the catalog check names no readable oracle in this working copy, so no expectation exists",
		}
	}
	// 4. No runtime means no executed expectation; never substitute a command.
	const executable = resolveBunExecutable()
	if (executable === null) {
		return {
			source: "no_executable_route",
			detail: "no Bun runtime is available, so the authorized check cannot be executed and no obligation is imposed",
		}
	}
	return {
		spec: Object.freeze({
			itemId: entry.checkId,
			title: `The authorized ${entry.checkId} check passes on the committed subject`,
			verificationCondition: `the host-authorized ${entry.checkId} check exits zero on the committed working copy`,
			executable,
			argv: [...entry.argv],
			cwdRelative: entry.cwdRelative,
			executionDeadlineMs: entry.executionDeadlineMs,
			relevantPaths: [...entry.relevantPaths],
			oracleRelativePath: entry.oracleRelativePath,
			requiredAssurance: entry.requiredAssurance,
		}),
		source: "operator_mandated_catalog_check",
		detail: "the operator's explicit mandate promoted the host-authorized catalog check to one ledger obligation",
	}
}
