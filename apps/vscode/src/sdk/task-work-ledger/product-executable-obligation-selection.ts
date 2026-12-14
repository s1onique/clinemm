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

import { createHash, randomBytes } from "node:crypto"
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeSync } from "node:fs"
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
 * ACT-CLINEMM-DEV-02A-C3-C2 (C3-C2, W2/F19/F22) — THE DURABLE COMPLETE-INTENT
 * RECORD OF A MANDATORY EXECUTABLE AUTHORIZATION SET.
 *
 * THE DEFECT THIS CLOSES. The per-obligation authorization record is written ONE
 * OBLIGATION AT A TIME. Nothing durable ever said "the host demanded THIS WHOLE
 * SET", so two very different worlds were indistinguishable:
 *
 *   - an interruption after O1's record but before O2's leaves durable evidence
 *     describing {O1} only; and
 *   - a session the host genuinely authorized for {O1} only.
 *
 * A restoration enumerated {O1} in both worlds and activated — the interrupted
 * mandatory O2 silently disappeared (F19). The same conflation made a DELETED
 * per-obligation record (F22) look like "that obligation was never authorized",
 * because the deleted file was the only durable trace.
 *
 * THE FIX IS A DURABLE INTENT, NOT A SECOND AUTHORITY. This record says one
 * thing: the COMPLETE set the trusted host demanded, with each obligation's
 * pinned oracle and predicate contract. It is written ONCE, BEFORE any
 * per-obligation record and before any ledger commitment, so the moment ANY
 * partial authority becomes durable the whole contract is already durable. It
 * can only REQUIRE more, never authorize a predicate: the per-obligation record
 * still owns oracle/predicate authorization, and this record's contract digests
 * are compared against the admitted contract so a bare list of NAMES cannot
 * re-authorize a replacement predicate or oracle.
 *
 * Storage is the incumbent one — one small file in the existing sessions
 * directory, create-once, `fsync`ed. Its name (`.executable-obligation-set.json`)
 * is distinct from the per-obligation suffix so the incumbent enumeration never
 * reads it as one obligation's authorization.
 */
export interface TWLProductExecutableObligationSetIntentEntry {
	readonly itemId: string
	readonly oracleDigest: string
	readonly contractDigest: string
}

export interface TWLProductExecutableObligationSetIntent {
	/** The COMPLETE set the trusted host demanded, sorted by obligation identity. */
	readonly obligations: readonly TWLProductExecutableObligationSetIntentEntry[]
	/**
	 * The session/task identity this contract is bound to. A record that names a
	 * DIFFERENT session is not this session's authority.
	 */
	readonly sessionId: string
}

/**
 * What the durable complete-intent record actually says.
 *
 * `absent` is a legitimate FIRST-admission fact ONLY when no per-obligation
 * record exists either; `invalid` proves a prior intent existed and is now
 * unusable, so it may never be read as "no intent".
 */
export type TWLProductExecutableObligationSetIntentState =
	| { readonly kind: "absent" }
	| { readonly kind: "invalid"; readonly detail: string }
	| { readonly kind: "recorded"; readonly intent: TWLProductExecutableObligationSetIntent }

/** The durable complete-intent path for one session, inside the sessions dir. */
function authorizationSetPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}.executable-obligation-set.json`)
}

/** The durable complete set intent for one session, as one of three distinct facts. */
export function readProductExecutableObligationSetIntentState(
	sessionsDir: string,
	sessionId: string,
): TWLProductExecutableObligationSetIntentState {
	let raw: string
	try {
		raw = readFileSync(authorizationSetPath(sessionsDir, sessionId), "utf8")
	} catch (error) {
		if (isMissingFile(error)) return { kind: "absent" }
		return { kind: "invalid", detail: `the set intent cannot be read (${describe(error)})` }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { kind: "invalid", detail: "the set intent is not valid JSON" }
	}
	if (parsed === null || typeof parsed !== "object") {
		return { kind: "invalid", detail: "the set intent is not a JSON object" }
	}
	const record = parsed as Record<string, unknown>
	const recordedSessionId = typeof record.sessionId === "string" ? record.sessionId.trim() : ""
	if (recordedSessionId.length === 0) {
		return { kind: "invalid", detail: "the set intent names no session" }
	}
	if (recordedSessionId !== sessionId) {
		// A file present at this path but describing ANOTHER session is either a
		// namespace collision or corruption. Adopting it would mix two sessions'
		// authority, so it is refused rather than read.
		return { kind: "invalid", detail: "the set intent is bound to a different session" }
	}
	if (!Array.isArray(record.obligations)) {
		return { kind: "invalid", detail: "the set intent carries no obligation collection" }
	}
	const obligations: TWLProductExecutableObligationSetIntentEntry[] = []
	const seen = new Set<string>()
	for (const candidate of record.obligations as unknown[]) {
		if (candidate === null || typeof candidate !== "object") {
			return { kind: "invalid", detail: "the set intent carries a malformed obligation" }
		}
		const entry = candidate as Record<string, unknown>
		const itemId = typeof entry.itemId === "string" ? entry.itemId.trim() : ""
		const oracleDigest = typeof entry.oracleDigest === "string" ? entry.oracleDigest.trim() : ""
		const contractDigest = typeof entry.contractDigest === "string" ? entry.contractDigest.trim() : ""
		if (itemId.length === 0 || oracleDigest.length === 0 || contractDigest.length === 0) {
			return { kind: "invalid", detail: "the set intent carries an incomplete obligation" }
		}
		if (seen.has(itemId)) {
			return { kind: "invalid", detail: `the set intent names obligation "${itemId}" twice` }
		}
		seen.add(itemId)
		obligations.push(Object.freeze({ itemId, oracleDigest, contractDigest }))
	}
	return { kind: "recorded", intent: Object.freeze({ sessionId, obligations: Object.freeze(obligations) }) }
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C2 (C3-C2, W2/PC05) — WHY a durable intent does NOT
 * already conserve the requested contract, or `null` when it does.
 *
 * The contract is CREATE-ONCE for the set the host FIRST demanded, but the
 * mandatory set may legitimately GROW: the incumbent extension control admits an
 * activation that covers the whole recorded set plus O3. So a request is lawful
 * in exactly two directions and refused in the two others:
 *
 *   - SUPERSET (extension) — every recorded obligation is present with the
 *     SAME oracle and predicate contract, and the request merely ADDS
 *     obligations. Lawful: the durable intent grows to the union.
 *   - IDENTICAL (idempotent restoration) — lawful, nothing to write.
 *   - CONTRACTION — a recorded obligation is MISSING from the request. Refused:
 *     that is a silently weaker contract.
 *   - SUBSTITUTION — a shared obligation's oracle or predicate contract differs.
 *     Refused: a bare name list may never re-authorise a replaced predicate.
 */
function describeSetIntentConflict(
	existing: readonly TWLProductExecutableObligationSetIntentEntry[],
	requested: readonly TWLProductExecutableObligationSetIntentEntry[],
): string | null {
	const requestedById = new Map(requested.map((entry) => [entry.itemId, entry]))
	for (const entry of existing) {
		const match = requestedById.get(entry.itemId)
		// A recorded obligation the request does NOT cover is a CONTRACTION.
		if (match === undefined) return `the request omits the durable obligation "${entry.itemId}"`
		if (match.oracleDigest !== entry.oracleDigest) {
			return `the request pins a different authorized oracle for obligation "${entry.itemId}"`
		}
		if (match.contractDigest !== entry.contractDigest) {
			return `the request pins a different authorized executable predicate for obligation "${entry.itemId}"`
		}
	}
	// Every recorded obligation survived with its contract: an identical request
	// or a legitimate SUPERSET/extension. Both are lawful.
	return null
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W2/F30) — THE INJECTABLE PUBLICATION BOUNDARY.
 *
 * Each stage is a REAL filesystem boundary of the atomic publication, so a witness
 * can fail exactly ONE of them and observe the authoritative target record before
 * and after. This is a TEST SEAM in the incumbent `beforeObligationRecord` style:
 * it grants NO authority, it can only make a publication FAIL, and production
 * never supplies it.
 */
export type TWLProductExecutableObligationSetIntentPublicationStage =
	| "temporary_file_creation"
	| "payload_write"
	| "file_synchronization"
	| "publication_rename"
	| "directory_synchronization"

/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W2/F30) — THE ESTABLISHED DURABILITY
 * CONTRACT OF THE COMPLETE-INTENT PUBLICATION, stated explicitly.
 *
 *   ATOMIC_VISIBILITY      the target path is only ever observed as the PREVIOUS
 *                          complete intent or the NEW complete intent: the payload
 *                          is written to a sibling and RENAMED over the target, so
 *                          no reader and no reader-in-another-process can observe a
 *                          partial set.
 *   PROCESS_CRASH_RECOVERY a crash before the rename leaves the PREVIOUS intent
 *                          authoritative and at most ONE orphaned temporary file;
 *                          the orphan is never authority and never blocks recovery.
 *   HOST_CRASH_DURABILITY  the payload is `fsync`ed BEFORE the rename and the
 *                          CONTAINING DIRECTORY is `fsync`ed AFTER it, so the new
 *                          NAME is durable and not merely its bytes.
 *   POWER_LOSS_DURABILITY  the two synchronizations above are exactly the POSIX
 *                          requirement. A physical power-loss qualification is
 *                          OUTSIDE this environment and is NOT claimed.
 *
 * The directory synchronization is required on POSIX: `fsync(file)` makes the
 * BYTES durable, and without it a host crash may lose the RENAME, silently
 * restoring the previous (weaker) intent. On a platform with no directory handle
 * (Windows) the incumbent rename is already durable through the filesystem's own
 * metadata journal, so the step is skipped and reported instead of failing.
 */
export const TWL_SET_INTENT_DURABILITY_CONTRACT = Object.freeze({
	atomicVisibility: "temp-sibling+rename",
	fileSynchronization: "fsync(file) before rename",
	directorySynchronization: "fsync(directory) after rename (POSIX)",
	nonPosixBehaviour: "no directory handle: rename durability delegated to the filesystem journal",
	powerLossQualification: "not claimed in this environment",
} as const)

/** A platform that cannot open a DIRECTORY handle for synchronization. */
function isDirectoryHandleUnsupported(error: unknown): boolean {
	const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined
	return code === "EISDIR" || code === "EPERM" || code === "EACCES" || code === "EBADF"
}

/**
 * `fsync` the DIRECTORY entry so the preceding RENAME is durable.
 *
 * This is the step the predecessor omitted, which left HOST_CRASH_DURABILITY
 * unestablished: a synchronised payload in a rename that a crash can lose is not a
 * durable record. A platform without a directory handle keeps its own established
 * persistence contract (see `TWL_SET_INTENT_DURABILITY_CONTRACT`).
 */
function syncDirectoryDurably(directory: string): void {
	let fd: number
	try {
		fd = openSync(directory, "r")
	} catch (error) {
		if (isDirectoryHandleUnsupported(error)) return
		throw error
	}
	try {
		fsyncSync(fd)
	} finally {
		closeSync(fd)
	}
}

/** Write one intent payload ATOMICALLY and DURABLY: temp sibling, fsync, rename, dir fsync. */
function writeSetIntentAtomically(
	sessionsDir: string,
	sessionId: string,
	obligations: readonly TWLProductExecutableObligationSetIntentEntry[],
	fault?: (stage: TWLProductExecutableObligationSetIntentPublicationStage) => void,
): void {
	try {
		mkdirSync(sessionsDir, { recursive: true })
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the session data directory is not writable (${describe(error)})`,
		)
	}
	const target = authorizationSetPath(sessionsDir, sessionId)
	// C3-C3 (I15): the temporary name is UNIQUE PER ATTEMPT, not per process. A
	// process-global `pid` suffix collides with the orphan of an earlier attempt
	// (or of a recycled pid), and an exclusive `wx` create then fails for ever
	// against a file this writer does not own — a permanent refusal to recover. An
	// exclusive create still guarantees no other ACTIVE writer's temporary file is
	// ever opened, truncated or unlinked.
	const temporary = `${target}.tmp.${randomBytes(8).toString("hex")}`
	const payload = `${JSON.stringify({ sessionId, obligations })}\n`
	let fd: number
	try {
		fault?.("temporary_file_creation")
		fd = openSync(temporary, "wx", 0o600)
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization set could not be created (${describe(error)})`,
		)
	}
	try {
		fault?.("payload_write")
		const written = writeSync(fd, payload)
		if (written !== Buffer.byteLength(payload, "utf8")) {
			throw new Error(`short write: ${written}/${Buffer.byteLength(payload, "utf8")} bytes`)
		}
		fault?.("file_synchronization")
		fsyncSync(fd)
	} catch (error) {
		try {
			unlinkSync(temporary)
		} catch {
			// the temp file is already gone; the original intent is untouched
		}
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization set could not be written durably (${describe(error)})`,
		)
	} finally {
		closeSync(fd)
	}
	// Atomic publish: a crash before this rename leaves the PREVIOUS intent fully
	// intact and the temp file orphaned, so no partial set ever becomes authority.
	try {
		fault?.("publication_rename")
		renameSync(temporary, target)
	} catch (error) {
		try {
			unlinkSync(temporary)
		} catch {
			// ignore
		}
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization set could not be published (${describe(error)})`,
		)
	}
	// C3-C3 (I10) — THE RENAME ITSELF MUST BE DURABLE.
	//
	// `fsync(file)` made the BYTES durable; without a directory synchronization the
	// new NAME may still be lost by a host crash, which would silently restore the
	// PREVIOUS (weaker) intent after a failure that looked successful. A failure
	// here is REPORTED, never suppressed: the new intent is visible but its
	// durability is UNPROVEN, so the caller must not acknowledge it as durable. The
	// published record is the new COMPLETE set, so even this failure cannot
	// authorize a weaker contract — an uncertain publication is handled explicitly
	// as a refusal, not as success.
	try {
		fault?.("directory_synchronization")
		syncDirectoryDurably(sessionsDir)
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization set was published but its durability could not be established (${describe(error)})`,
		)
	}
}

/**
 * Establish the COMPLETE durable intent for one session's mandatory executable
 * authorization set, BEFORE any per-obligation record is written.
 *
 * `absent` -> create the set; `recorded` -> converge on an identical contract or
 * lawfully GROW on a superset (every recorded obligation kept with its SAME
 * contract), and refuse a contraction or a substitution; `invalid` -> throw,
 * because an unusable intent may never be replaced. Every write is atomic
 * (temp + `fsync` + `rename`), so a crash leaves either the previous complete
 * intent or the new complete intent — never a partial set. Every failure reaches
 * the caller so the activation is refused rather than proceeding against a
 * partial contract.
 */
/**
 * ACT-CLINEMM-DEV-02A-C3-C3 (C3-C3, W4/I16) — THE CANONICAL FORM OF A REQUESTED
 * COMPLETE INTENT, or a refusal.
 *
 * THE DEFECT THIS CLOSES. The READER treats a stored intent that names one
 * obligation twice as `invalid`, and `invalid` is never replaced. The WRITER did not
 * apply the same rule: a request carrying a duplicate identity was sorted and
 * written verbatim, so the writer could SUCCEED in creating an authority its own
 * reader then rejected for ever — reproduced by I16 for both the equivalent and the
 * conflicting duplicate (published, then read back as
 * `invalid: ... names obligation "..." twice`).
 *
 * The reader's policy is preserved exactly; only the writer now honours it:
 *
 *   - EQUIVALENT duplicate (same identity, same oracle AND same predicate
 *     contract) denotes ONE contract stated twice, so it is CANONICALISED to one
 *     entry rather than refused — refusing would reject a request that means
 *     exactly what the caller asked for;
 *   - CONFLICTING duplicate (same identity, different oracle or predicate) cannot
 *     be represented by the reader at all, so it is REFUSED before anything is
 *     written, because storing it would make the durable intent permanently
 *     unreadable.
 *
 * The output is sorted by obligation identity, so the stored bytes are
 * deterministic and an equivalent request never rewrites the record.
 */
function canonicalizeSetIntentRequest(
	sessionId: string,
	obligations: readonly TWLProductExecutableObligationSetIntentEntry[],
): TWLProductExecutableObligationSetIntent {
	const byItemId = new Map<string, TWLProductExecutableObligationSetIntentEntry>()
	for (const entry of obligations) {
		const existing = byItemId.get(entry.itemId)
		if (existing === undefined) {
			byItemId.set(entry.itemId, entry)
			continue
		}
		if (existing.oracleDigest === entry.oracleDigest && existing.contractDigest === entry.contractDigest) continue
		throw new TWLProductExecutableObligationAuthorizationError(
			`the requested executable authorization set for session ${sessionId} names obligation "${entry.itemId}" twice with DIFFERENT oracle or predicate contracts; a conflicting duplicate cannot be stored because the durable intent would then be unreadable`,
		)
	}
	const sorted = [...byItemId.values()].sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
	return Object.freeze({ sessionId, obligations: Object.freeze(sorted) })
}

export function recordProductExecutableObligationSetIntent(
	sessionsDir: string,
	sessionId: string,
	intent: TWLProductExecutableObligationSetIntent,
	publicationFault?: (stage: TWLProductExecutableObligationSetIntentPublicationStage) => void,
): TWLProductExecutableObligationSetIntent {
	const request = canonicalizeSetIntentRequest(sessionId, intent.obligations)
	const existing = readProductExecutableObligationSetIntentState(sessionsDir, sessionId)
	if (existing.kind === "invalid") {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the existing set intent for session ${sessionId} is unusable (${existing.detail}) and is never replaced`,
		)
	}
	if (existing.kind === "recorded") {
		const conflict = describeSetIntentConflict(existing.intent.obligations, request.obligations)
		if (conflict !== null) {
			throw new TWLProductExecutableObligationAuthorizationError(
				`a WEAKER or DIFFERENT executable authorization set was requested for session ${sessionId}: ${conflict}`,
			)
		}
		// Lawful: identical (nothing to write) or a superset (grow the union). The
		// union is sorted, so the write is deterministic and idempotent.
		const union = new Map(existing.intent.obligations.map((entry) => [entry.itemId, entry]))
		for (const entry of request.obligations) union.set(entry.itemId, entry)
		const merged = [...union.values()].sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
		if (merged.length === existing.intent.obligations.length) return existing.intent
		writeSetIntentAtomically(sessionsDir, sessionId, merged, publicationFault)
		return Object.freeze({ sessionId, obligations: Object.freeze(merged) })
	}
	writeSetIntentAtomically(sessionsDir, sessionId, request.obligations, publicationFault)
	return request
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
