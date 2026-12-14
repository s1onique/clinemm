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
 * WHY A MANDATE IS REQUIRED
 * -------------------------
 * Promoting a local check to a ledger OBLIGATION makes it MANDATORY work: the
 * dependent cannot be released until it passes. So only an AUTHORIZED mandate
 * may produce a spec, and an ABSENT or DISABLED one produces none, preserving
 * the incumbent behaviour exactly.
 *
 * ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): EXACTLY TWO
 * SOURCES ARE AUTHORIZED, and they are resolved by ONE function
 * (`resolveExecutableQualificationMandate`) rather than read from the
 * environment here:
 *
 *   - the operator's EXPLICIT mandate (`=1`);
 *   - the operator-authorized DOGFOOD PROFILE DEFAULT, so an ordinary dogfood
 *     launch provisions the same obligation with NO environment variable set.
 *
 * An explicit `=0` still wins over the profile default, and the stable/SDK
 * default still imposes nothing. The dogfood profile keeps activating the local
 * qualification CHECK (LQRA-01-C1/A1) as well, which is a different,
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

import { createHash } from "node:crypto"
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, writeSync } from "node:fs"
import path from "node:path"

import { resolveExecutableQualificationMandate } from "./activation-policy"
import { findApplicableLocalQualificationCheck, resolveBunExecutable } from "./local-qualification-selection"
import type { TWLAdmittedProductExecutableObligation, TWLProductExecutableObligationSpec } from "./product-executable-obligation"

/** Why the composition produced (or did not produce) an obligation spec. */
export type TWLProductExecutableObligationSource =
	/** The operator's explicit mandate selected the catalog check. */
	| "operator_mandated_catalog_check"
	/**
	 * ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): the
	 * DOGFOOD PROFILE DEFAULT selected the catalog check.
	 *
	 * Reported separately from `operator_mandated_catalog_check` on purpose:
	 * the provisioned obligation is identical and receives the SAME
	 * fail-closed protection, but the AUTHORITY that imposed it is contextual,
	 * not the operator's own session-wide mandate.
	 */
	| "profile_default_catalog_check"
	/** No executable-qualification mandate is in force: the obligation is never imposed. */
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
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A2 (DEV-04-C1-A2,
	 * W1, F3) — the digest of the WHOLE authorized contract, not just the
	 * obligation identity.
	 *
	 * Comparing `itemId` alone accepts a session whose obligation name survived
	 * but whose PREDICATE was replaced (different argv, executable, working
	 * directory or subject paths). The contract digest binds the record to the
	 * predicate the host actually declared, so a substituted predicate is a
	 * different authorization.
	 */
	readonly contractDigest: string
}

/**
 * ACT-...-A2 (W1, F1) — WHAT THE DURABLE RECORD ACTUALLY SAYS.
 *
 * The predecessor collapsed four different facts into `null`, and the caller
 * read `null` as permission to authorize afresh. They are not interchangeable:
 *
 *   - `absent`   — no record exists. Only a session that has NEVER carried an
 *                  executable obligation may treat this as a first admission;
 *   - `recorded` — a COMPLETE, readable record;
 *   - `invalid`  — a record exists but cannot be read, parsed, or is missing
 *                  required fields. It proves a prior authorization existed and
 *                  is now unusable, so it may NEVER be replaced.
 */
export type TWLProductExecutableObligationAuthorizationState =
	| { readonly kind: "absent" }
	| { readonly kind: "invalid"; readonly detail: string }
	| { readonly kind: "recorded"; readonly authorization: TWLProductExecutableObligationAuthorization }

/** The durable record path for one session, inside the existing sessions dir. */
function authorizationPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}.executable-obligation-authorization.json`)
}

function describe(error: unknown): string {
	if (typeof error === "object" && error !== null) {
		const code = (error as { code?: unknown }).code
		if (typeof code === "string") return code
	}
	return error instanceof Error ? error.message : String(error)
}

function isMissingFile(error: unknown): boolean {
	return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "ENOENT"
}

function isAlreadyExists(error: unknown): boolean {
	return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "EEXIST"
}

/**
 * The durable authorization for one session, as one of the three distinct
 * states above. Absence is reported as absence; every other failure is
 * reported as `invalid`, never as absence.
 */
export function readProductExecutableObligationAuthorizationState(
	sessionsDir: string,
	sessionId: string,
): TWLProductExecutableObligationAuthorizationState {
	let raw: string
	try {
		raw = readFileSync(authorizationPath(sessionsDir, sessionId), "utf8")
	} catch (error) {
		if (isMissingFile(error)) return { kind: "absent" }
		return { kind: "invalid", detail: `the record cannot be read (${describe(error)})` }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { kind: "invalid", detail: "the record is not valid JSON" }
	}
	if (parsed === null || typeof parsed !== "object") {
		return { kind: "invalid", detail: "the record is not a JSON object" }
	}
	const record = parsed as Record<string, unknown>
	const itemId = typeof record.itemId === "string" ? record.itemId.trim() : ""
	const oracleDigest = typeof record.oracleDigest === "string" ? record.oracleDigest.trim() : ""
	const contractDigest = typeof record.contractDigest === "string" ? record.contractDigest.trim() : ""
	if (itemId.length === 0 || oracleDigest.length === 0 || contractDigest.length === 0) {
		return { kind: "invalid", detail: "the record lacks its required fields" }
	}
	return { kind: "recorded", authorization: Object.freeze({ itemId, oracleDigest, contractDigest }) }
}

/**
 * The recorded authorization, or `null`.
 *
 * NARROW, IDENTITY-ONLY VIEW: `null` conflates "absent" with "unusable", so it
 * must NEVER be used to decide whether a session may be authorized.
 * `readProductExecutableObligationAuthorizationState` is the decision-grade
 * reader, and the admission seam uses that one.
 */
export function readProductExecutableObligationAuthorization(
	sessionsDir: string,
	sessionId: string,
): TWLProductExecutableObligationAuthorization | null {
	const state = readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)
	return state.kind === "recorded" ? state.authorization : null
}

/**
 * The durable record could not be established or read as an authorization.
 *
 * ACT-...-A2 (W1): a persistence failure is an ACTIVATION REFUSAL, never a
 * suppressed detail. The predecessor swallowed it, which is what let "the
 * record could not be written" degrade into "the next admission authorizes
 * afresh" — the exact opposite of the comment that stood there.
 */
export class TWLProductExecutableObligationAuthorizationError extends Error {
	constructor(message: string) {
		super(`[twl-executable-obligation-authorization] ${message}`)
		this.name = "TWLProductExecutableObligationAuthorizationError"
	}
}

/**
 * The digest of the WHOLE authorized contract for one admitted obligation.
 *
 * It reuses the producer's OWN definition identity (`check.definitionDigest`,
 * which already digests the declared executable, argv, working directory,
 * deadline, success criterion, subject paths and the authorized oracle) and adds
 * the obligation identity and the verification condition the host commits. A
 * record bound to this digest cannot be satisfied by a session that merely kept
 * the obligation's NAME.
 */
export function productExecutableObligationContractDigest(
	obligation: Pick<TWLAdmittedProductExecutableObligation, "itemId" | "verificationCondition" | "check">,
): string {
	const material = JSON.stringify({
		scheme: "twl.product-executable-obligation-authorization.v1",
		itemId: obligation.itemId,
		verificationCondition: obligation.verificationCondition,
		definitionDigest: obligation.check.definitionDigest,
	})
	return createHash("sha256").update(material).digest("hex")
}

/**
 * Why a durable authorization does not cover this admission, or `null` when it
 * does.
 *
 * ACT-...-A2 (W1, F1/F3) — THE DECISION, AND NOTHING ELSE.
 *
 *   - `invalid`               -> refuse, ALWAYS: a record that existed and is
 *                                now unusable proves a prior authorization and
 *                                may never be replaced;
 *   - `absent` + RESTORED     -> refuse: the session already carried an
 *                                executable obligation, so a missing record is
 *                                a LOST authorization;
 *   - `absent` + NOT restored -> the only lawful first admission;
 *   - `recorded`              -> must match identity, oracle AND the whole
 *                                predicate contract.
 */
export function decideProductExecutableObligationRestoration(input: {
	readonly state: TWLProductExecutableObligationAuthorizationState
	readonly admitted: TWLAdmittedProductExecutableObligation
	/** Whether this session's OWN durable ledger already required qualification. */
	readonly restored: boolean
}): string | null {
	if (input.state.kind === "invalid") {
		return `its durable authorization record is unusable (${input.state.detail})`
	}
	if (input.state.kind === "absent") {
		if (!input.restored) return null
		return "its durable authorization record is missing, so the oracle this session was authorized against cannot be established"
	}
	const recorded = input.state.authorization
	if (recorded.itemId !== input.admitted.itemId) {
		return `the authorized obligation changed from "${recorded.itemId}" to "${input.admitted.itemId}"`
	}
	if (recorded.oracleDigest !== input.admitted.oracleDigest) {
		return "the authorized oracle changed since this session was authorized"
	}
	if (recorded.contractDigest !== productExecutableObligationContractDigest(input.admitted)) {
		return "the authorized executable predicate changed since this session was authorized"
	}
	return null
}
/**
 * Record the authorization ONCE, or THROW.
 *
 * ACT-...-A2 (W1) — CREATE-ONCE, DURABLE, AND LOUD.
 *
 *   - `absent`   -> create the record exclusively (`wx`) and `fsync` it, so an
 *                   existing path is never replaced and a later admission can
 *                   never rewrite the authorization it was measured against;
 *   - `recorded` -> converge on the durable authorization (the decision above
 *                   has already refused any disagreement);
 *   - `invalid`  -> throw: an unusable record is never silently replaced.
 *
 * A failed or partial write leaves either NO record (a state the admission
 * decision refuses for a restored session) or a truncated record that reads back
 * as `invalid` (also refused). Both directions fail CLOSED, which is why every
 * failure here MUST reach the caller instead of being swallowed.
 */
/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04 FINAL, F2A) — WHY
 * A DURABLE AUTHORIZATION IS NOT THE ONE THE CALLER REQUESTED, or `null` when it
 * IS.
 *
 * CREATE-ONCE serialization has exactly two lawful outcomes: ESTABLISH the
 * authorization, or CONVERGE on the authorization already durable. Convergence
 * is lawful only when the durable record IS the requested authorization. The
 * predecessor returned the durable record unconditionally, so a caller asking to
 * record obligation A / oracle A / predicate A received back B — a value that
 * contradicted the request while looking like a successful record.
 *
 * The return value of `recordProductExecutableObligationAuthorization` is now
 * the REQUESTED authorization or a refusal. It is never a different one.
 */
function convergeOnRequestedAuthorization(
	sessionId: string,
	existing: TWLProductExecutableObligationAuthorization,
	requested: TWLProductExecutableObligationAuthorization,
): TWLProductExecutableObligationAuthorization {
	const conflict = describeAuthorizationConflict(existing, requested)
	if (conflict === null) return existing
	throw new TWLProductExecutableObligationAuthorizationError(
		`a DIFFERENT authorization is already durable for session ${sessionId}: ${conflict}`,
	)
}

/** The three identity facts an authorization is bound to, compared in order. */
function describeAuthorizationConflict(
	existing: TWLProductExecutableObligationAuthorization,
	requested: TWLProductExecutableObligationAuthorization,
): string | null {
	if (existing.itemId !== requested.itemId) {
		return `the durable authorization covers obligation "${existing.itemId}", not the requested "${requested.itemId}"`
	}
	if (existing.oracleDigest !== requested.oracleDigest) {
		return "the durable authorization covers a different authorized oracle"
	}
	if (existing.contractDigest !== requested.contractDigest) {
		return "the durable authorization covers a different authorized executable predicate"
	}
	return null
}

export function recordProductExecutableObligationAuthorization(
	sessionsDir: string,
	sessionId: string,
	authorization: TWLProductExecutableObligationAuthorization,
): TWLProductExecutableObligationAuthorization {
	const existing = readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)
	if (existing.kind === "recorded") {
		return convergeOnRequestedAuthorization(sessionId, existing.authorization, authorization)
	}
	if (existing.kind === "invalid") {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the existing record for session ${sessionId} is unusable (${existing.detail}) and is never replaced`,
		)
	}
	const payload = `${JSON.stringify({
		itemId: authorization.itemId,
		oracleDigest: authorization.oracleDigest,
		contractDigest: authorization.contractDigest,
	})}\n`
	try {
		mkdirSync(sessionsDir, { recursive: true })
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the session data directory is not writable (${describe(error)})`,
		)
	}
	let fd: number
	try {
		fd = openSync(authorizationPath(sessionsDir, sessionId), "wx", 0o600)
	} catch (error) {
		if (isAlreadyExists(error)) {
			// A CONCURRENT WRITER may have won the create-once race. Converge on
			// what is durable; a path that exists but is not a usable record is a
			// persistence failure, never a fresh authorization.
			const converged = readProductExecutableObligationAuthorizationState(sessionsDir, sessionId)
			if (converged.kind === "recorded") {
				return convergeOnRequestedAuthorization(sessionId, converged.authorization, authorization)
			}
			throw new TWLProductExecutableObligationAuthorizationError(
				`a record for session ${sessionId} already exists but is not an authorization (${describe(error)})`,
			)
		}
		throw new TWLProductExecutableObligationAuthorizationError(`the authorization could not be created (${describe(error)})`)
	}
	try {
		const written = writeSync(fd, payload)
		if (written !== Buffer.byteLength(payload, "utf8")) {
			throw new Error(`short write: ${written}/${Buffer.byteLength(payload, "utf8")} bytes`)
		}
		fsyncSync(fd)
	} catch (error) {
		// A PARTIAL record is not an authorization: it reads back as `invalid`, so
		// every later admission is refused rather than re-authorized.
		throw new TWLProductExecutableObligationAuthorizationError(
			`the authorization could not be written durably (${describe(error)})`,
		)
	} finally {
		closeSync(fd)
	}
	return authorization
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
	// 1. A MANDATE IS REQUIRED — and it may come from EITHER authorized source.
	//
	// ACT-CLINEMM-VERIFIED-EXECUTION-DOGFOOD-DEFAULTS-01 (VEDD-01): the
	// dogfood profile is an operator-authorized activation source in its own
	// right, so a profile-derived mandate must reach THIS boundary with the
	// same force as the operator's own explicit mandate. Reading only the
	// environment here would have made the registry change inert: the profile
	// would have activated the capability while no executable obligation was
	// ever provisioned.
	//
	// The refusal is unchanged for the case it was written for: with NO
	// mandate in force (an explicit disable, or the stable/SDK default) no
	// requirement arrived at all, so no obligation may be imposed.
	const mandate = resolveExecutableQualificationMandate(env)
	if (!mandate.mandated) {
		return {
			source: "requirement_not_explicit",
			detail: `${mandate.detail}, so no obligation is imposed`,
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
		// VEDD-01: IDENTICAL obligation, HONEST provenance. Both authorized
		// sources provision the same mandatory work and meet the same
		// fail-closed protection; only the authority that imposed it differs.
		source:
			mandate.authority === "DOGFOOD_PROFILE_DEFAULT" ? "profile_default_catalog_check" : "operator_mandated_catalog_check",
		detail: `${mandate.detail}, which promoted the host-authorized catalog check to one ledger obligation`,
	}
}

/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04 (DEV-04 FINAL, F2) — A
 * MANDATED, APPLICABLE OBLIGATION WHOSE PROVISIONING FAILED IS A REFUSAL, NOT AN
 * ABSENCE.
 *
 * `spec === undefined` answers two very different questions, and a caller cannot
 * tell them apart from the spec alone:
 *
 *   - NO OBLIGATION IS REQUIRED — `requirement_not_explicit` (the operator never
 *     mandated it) and `repository_not_applicable` (this workspace is not the
 *     repository the check belongs to). Attaching without an obligation is
 *     correct and this assertion is silent.
 *   - A MANDATORY OBLIGATION COULD NOT BE PROVISIONED — `oracle_not_declarable`
 *     and `no_executable_route`. The mandate IS explicit and the repository IS
 *     applicable, but a provisioning premise is missing. Attaching without an
 *     obligation silently downgrades MANDATORY work into no work at all, which is
 *     exactly the disappearance this refusal prevents.
 *
 * The distinction is the whole point: an inapplicable repository is a lawful
 * absence, failed mandatory provisioning is not.
 */
export class TWLProductExecutableObligationProvisioningError extends Error {
	constructor(message: string) {
		super(`[twl-executable-obligation-provisioning] ${message}`)
		this.name = "TWLProductExecutableObligationProvisioningError"
	}
}

/**
 * Refuse when an explicitly mandated, APPLICABLE executable obligation could not
 * be provisioned; stay silent for every lawful absence.
 */
export function assertProductExecutableObligationProvisioning(decision: TWLProductExecutableObligationDecision): void {
	if (decision.source !== "oracle_not_declarable" && decision.source !== "no_executable_route") return
	throw new TWLProductExecutableObligationProvisioningError(
		`the operator mandated executable qualification and this workspace is applicable, but ${decision.detail}`,
	)
}
