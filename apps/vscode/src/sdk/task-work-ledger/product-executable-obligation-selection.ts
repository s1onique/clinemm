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
import {
	declareAuthorizedLocalQualificationContractForCatalogEntry,
	findApplicableChecksInCatalog,
	findApplicableLocalQualificationCheck,
	findApplicableLocalQualificationChecks,
	readCapabilitySelectionInCatalog,
	readLocalQualificationCapabilitySelection,
	resolveBunExecutable,
	type TWLLocalQualificationContractSetting,
} from "./local-qualification-selection"
import {
	policyClosureConservedExactly,
	predicateDefinitionDigest,
	type TWLOperatorAuthorizedPredicateIdentity,
} from "./operator-authorized-verification-pack"
import type { TWLAdmittedProductExecutableObligation, TWLProductExecutableObligationSpec } from "./product-executable-obligation"
import { isEngineeringTaskApplicability, type TWLTaskApplicabilityDecision } from "./task-applicability"
import type { TWLTrustedVerificationCatalog, TWLTrustedVerificationCatalogEntry } from "./trusted-verification-catalog"

/**
 * ACT-CLINEMM-VP-02 (W1.2) — THE SHAPE BOTH CATALOGS ACTUALLY SHARE.
 *
 * The built-in entry and the generic trusted-catalog entry carry the SAME
 * executable-definition fields; they differ only in how narrowly `checkId` is
 * typed. The composition therefore reads them BY DATA SHAPE, which is why one
 * loop serves both catalogs instead of a second parallel composition.
 */
type TWLExecutableCatalogEntryShape = {
	readonly checkId: string
	readonly argv: readonly string[]
	readonly cwdRelative: string
	readonly executionDeadlineMs: number
	readonly relevantPaths: readonly string[]
	readonly oracleRelativePath: string
	readonly verificationPolicyFiles: readonly string[]
	readonly requiredAssurance: TWLProductExecutableObligationSpec["requiredAssurance"]
}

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
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TASK IS NOT POSITIVE ENGINEERING
	 * APPLICABILITY, so no engineering obligation is provisioned.
	 *
	 * A matching repository, an enabled ledger carrier, a profile default, a
	 * selected check identity, a skill invocation, model text or a mode toggle
	 * are NOT task authority.
	 */
	| "task_not_engineering"
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — AN EXPLICIT OR PROFILE-DEFAULT QUALIFICATION
	 * MANDATE MEETS A TASK SCOPE THAT PROHIBITS MACHINE WORK.
	 *
	 * The mandate is CONSERVED (task scope never waives it) and NO obligation is
	 * provisioned, so no prohibited verification is scheduled and the truthfully
	 * unqualified task is surfaced for operator resolution.
	 */
	| "task_scope_conflict"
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
	/**
	 * ACT-CLINEMM-VP-02 (W1.2) — THE HOST-INJECTED TRUSTED CATALOG.
	 *
	 * When OMITTED every incumbent caller gets the built-in ClineMM composition
	 * EXACTLY as before: the same closed identities, the same selection reader and
	 * the same applicability probe. Supplying it composes the obligation set over
	 * a DIFFERENT admitted catalog, which is what makes the composition
	 * project-independent.
	 *
	 * It carries no new authority: an entry still has to be selected by the
	 * operator, still has to be applicable to this workspace, still has to name a
	 * readable oracle and still goes through `admitProductExecutableObligation`.
	 */
	readonly catalog?: TWLTrustedVerificationCatalog | undefined
	/**
	 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE OPERATOR-APPROVED
	 * PREDICATE IDENTITIES OF THAT SAME AUTHORIZED PACK.
	 *
	 * THE DEFECT THIS CLOSES. The production caller resolved the operator's
	 * authorization into `{ catalog, predicateIdentities }` and then supplied
	 * ONLY the catalog, so the approved definition digests, oracle bytes and
	 * policy-closure bytes were discarded at the handoff. Admission then
	 * re-hashed the LIVE working copy, which meant an oracle edited AFTER the
	 * operator approved it was authorized under its own new digest.
	 *
	 * THIS IS THE SAME POPULATION, NOT A SECOND ONE: it is the resolver's own
	 * `predicateIdentities`, and each spec receives its member verbatim so the
	 * admission boundary compares current bytes against the APPROVED bytes.
	 *
	 * Omitting it preserves every incumbent caller exactly — including a
	 * host-injected catalog whose caller has no external authorization (VP-02),
	 * which keeps deriving identities from the working copy it admitted.
	 * Supplying it for an ALTERNATE pack is mandatory: the composition REFUSES
	 * a pack whose approval population is missing, partial, duplicated or
	 * inconsistent, so an alternate pack can never silently fall back to the
	 * legacy unpinned path.
	 */
	readonly approvedPredicateIdentities?: readonly TWLOperatorAuthorizedPredicateIdentity[] | undefined
	/**
	 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TRUSTED, HOST-BOUND TASK APPLICABILITY
	 * DECISION.
	 *
	 * THE DEFECT THIS CLOSES (R01). Neither the singular nor the plural
	 * composition consulted ANY task decision: mandatory authorization came from
	 * the operator's mandate or from the dogfood profile default alone, so a
	 * non-engineering task obtained `profile_default_catalog_check` /
	 * `profile_default_capability_set` and was provisioned mandatory engineering
	 * obligations it did not owe.
	 *
	 * This is the SAME decision the local singular composition consumes — one
	 * authority, both compositions. It is established by the host at the actual
	 * task start and is never a capability bit.
	 *
	 * OPTIONAL on purpose: an absent decision preserves every incumbent caller
	 * EXACTLY (no existing fixture changes meaning). The production attach caller
	 * ALWAYS supplies it, so the real session path can never bypass it.
	 */
	readonly taskApplicability?: TWLTaskApplicabilityDecision | undefined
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
	 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41) — THE SESSION THAT OWNS THIS
	 * RECORD, when the record carries one.
	 *
	 * The record NAME is `${scope}${suffix}`, and a session identity may itself be
	 * shaped like another session's obligation scope (`${base}.o<16 hex>`). A file
	 * at that path is then BOTH the base session's plural record and the second
	 * session's singular record. Without an owning identity the two sessions are
	 * indistinguishable from the filename alone, so one session's authority could be
	 * adopted (or overwritten) by the other.
	 *
	 * The field is OPTIONAL so every record written before this ACT — a genuine
	 * legacy record — stays readable and keeps the incumbent name-based ownership.
	 */
	readonly recordSessionId?: string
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
	| {
			readonly kind: "recorded"
			/**
			 * ACT-CLINEMM-DEV-02A-C4-C2 (W5.2/F42-F74) — THE SCOPE THE RECORD WAS READ
			 * AT. It is the record's file name minus the suffix, so the decision can
			 * distinguish an UNAMBIGUOUS bare legacy scope from an AMBIGUOUS
			 * per-obligation-shaped scope (`${base}.o<16 hex>`) that is ALSO a different
			 * session's bare singular record name. Optional only for callers that build
			 * a state by hand; the decision-grade reader always populates it.
			 */
			readonly scope?: string
			readonly authorization: TWLProductExecutableObligationAuthorization
	  }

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
	// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41): the OWNING session, when the
	// record carries one. Absent means a genuine pre-ACT record, which keeps the
	// incumbent name-based ownership.
	//
	// ACT-CLINEMM-DEV-02A-C4 (W3/F42): ABSENT and MALFORMED are NOT the same fact.
	// The predecessor read any non-string owner and every empty/whitespace owner as
	// "no owner", so `sessionId: ""`, `sessionId: "   "` and `sessionId: 12345` all
	// silently became GENUINE LEGACY ABSENCE and inherited name-based ownership the
	// value never earned. A present-but-unusable owner is now `invalid`, which can
	// only ever REFUSE.
	const ownerFieldPresent = Object.hasOwn(record, "sessionId")
	if (ownerFieldPresent) {
		const rawOwner = record.sessionId
		if (typeof rawOwner !== "string" || rawOwner.trim().length === 0) {
			return { kind: "invalid", detail: "the record's owning-session field is malformed" }
		}
	}
	const rawRecordSessionId = typeof record.sessionId === "string" ? record.sessionId.trim() : ""
	return {
		kind: "recorded",
		scope: sessionId,
		authorization: Object.freeze({
			itemId,
			oracleDigest,
			contractDigest,
			...(rawRecordSessionId.length === 0 ? {} : { recordSessionId: rawRecordSessionId }),
		}),
	}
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
	/**
	 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41): the session asking. A record
	 * that names a DIFFERENT owning session is foreign authority and is refused, even
	 * when its identity, oracle and predicate happen to match.
	 */
	readonly expectedSessionId?: string | undefined
}): string | null {
	if (input.state.kind === "invalid") {
		return `its durable authorization record is unusable (${input.state.detail})`
	}
	if (input.state.kind === "absent") {
		if (!input.restored) return null
		return "its durable authorization record is missing, so the oracle this session was authorized against cannot be established"
	}
	const recorded = input.state.authorization
	if (
		recorded.recordSessionId !== undefined &&
		input.expectedSessionId !== undefined &&
		recorded.recordSessionId !== input.expectedSessionId
	) {
		return `the durable authorization record at this exact scope belongs to a DIFFERENT session ("${recorded.recordSessionId}"), so it is not this session's authority`
	}
	// ACT-CLINEMM-DEV-02A-C4 (W3/F42) — AMBIGUOUS LEGACY OWNERSHIP.
	//
	// A GENUINE legacy record carries no owning session, so ownership falls back to
	// the incumbent NAME-based rule. That rule cannot decide a session whose OWN
	// identity is shaped like another session's per-obligation record scope
	// (`${base}.o<16 hex>`): `ownsExecutableObligationRecordScope` admits that exact
	// pathname as BOTH `${base}`'s plural record and this session's singular record.
	// Executed witness (dev02a-c4.legacy-ownerless-authorization): without this
	// refusal the SECOND session adopted the base session's record outright.
	//
	// Narrow on purpose: this refuses only an OWNERLESS record whose asking session
	// is itself scope-shaped. An ownerless record for an ordinary session still
	// restores (GENUINE_LEGACY_RECORD_RESTORATION), and a record that NAMES its owner
	// is decided by the exact-owner rule above.
	if (
		recorded.recordSessionId === undefined &&
		input.expectedSessionId !== undefined &&
		/\.o[0-9a-f]{16}$/.test(input.expectedSessionId)
	) {
		return `the durable authorization record at this scope carries no owning session, and this session's identity ("${input.expectedSessionId}") is shaped like another session's obligation record scope, so ambiguous legacy ownership cannot authorize it`
	}
	// ACT-CLINEMM-DEV-02A-C4-C2 (W5.2/F42-F74) — THE REVERSE AMBIGUITY.
	//
	// The guard above refuses an OWNERLESS record when the ASKING session is itself
	// scope-shaped. The reverse is equally ambiguous: an ownerless record whose
	// persisted SCOPE is THIS session's per-obligation shape
	// (`${expectedSessionId}.o<16 hex>`) is ALSO a legal bare singular record name
	// for a DIFFERENT session whose identity is exactly that scope. The base session
	// (the plural boundary) must therefore not adopt it merely because the pathname
	// matches its plural pattern — the pathname alone cannot establish ownership.
	// Refused unless the record NAMES its owner (recordSessionId), which the
	// exact-owner rule above already decides.
	if (
		recorded.recordSessionId === undefined &&
		input.expectedSessionId !== undefined &&
		input.state.scope !== undefined &&
		input.state.scope !== input.expectedSessionId &&
		input.state.scope.startsWith(`${input.expectedSessionId}.o`) &&
		/^[0-9a-f]{16}$/.test(input.state.scope.slice(`${input.expectedSessionId}.o`.length))
	) {
		return `the durable authorization record at this scope carries no owning session, and the record's scope ("${input.state.scope}") is shaped like this session's per-obligation record — equally the bare record of a different session — so ambiguous legacy ownership cannot authorize it`
	}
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
	// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41) — A RECORD OWNED BY ANOTHER
	// SESSION IS FOREIGN AUTHORITY. It is refused before identity comparison, so a
	// colliding pathname can never be converged on, adopted or overwritten.
	if (
		existing.recordSessionId !== undefined &&
		requested.recordSessionId !== undefined &&
		existing.recordSessionId !== requested.recordSessionId
	) {
		return `the durable authorization at this record scope belongs to a DIFFERENT session ("${existing.recordSessionId}")`
	}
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
		// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F41): the OWNING session is
		// recorded WITH the authorization, so a pathname that is simultaneously
		// another session's obligation scope can never be mistaken for this
		// session's authority (or adopted by the other session).
		...(authorization.recordSessionId === undefined ? {} : { sessionId: authorization.recordSessionId }),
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

/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W1/F37) — THE DURABLE COMPLETE-INTENT
 * DECLARATION: the smallest authority-PRESENCE/IDENTITY commitment that survives
 * the loss of the intent record itself.
 *
 * THE DEFECT THIS CLOSES. C3-C3 conserves the intended set while the complete
 * intent survives, but a MISSING intent file was still read as `absent`, and
 * `absent` was interpreted as GENUINE LEGACY ABSENCE. Two very different worlds
 * were therefore indistinguishable:
 *
 *   - a genuine pre-intent session the host never declared a complete set for;
 *   - a session whose complete set WAS declared, partially authorized, and whose
 *     intent record was then LOST.
 *
 * Deleting the intent after a partial admission left only O1's per-obligation
 * record, and the durable ledger only owes O1 (O2 was never committed). A
 * restoration of {O1} was therefore ADMITTED while the host's original O1+O2
 * contract had vanished (measured at ENTRY: `I01 O1-only restoration:
 * {"admitted":true}`).
 *
 * WHAT THIS RECORD IS. It says exactly one thing: "a complete authorization set
 * was DECLARED for THIS session, and its identity is THIS digest". The digest is
 * taken over the canonical obligation set (identity + pinned oracle + pinned
 * predicate contract), so it is an IDENTITY COMMITMENT, never a second copy of
 * the set and never a second authority:
 *
 *   - it cannot authorise an oracle or a predicate — the per-obligation records
 *     still own authorization;
 *   - it can only ever REFUSE, because a mismatch is a weakened or substituted
 *     contract;
 *   - it is written BEFORE the intent record and therefore long before any
 *     per-obligation record can become durable, which is exactly the ordering
 *     that makes the loss of the intent DETECTABLE.
 *
 * The declaration must itself be loss-detectable, so it is one small file in the
 * existing sessions directory (the incumbent persistence ownership), `fsync`ed
 * and published by rename exactly like the intent.
 */
const SET_INTENT_DECLARATION_SCHEME = "twl.product-executable-obligation-set-declaration.v1"

/** The durable complete-intent DECLARATION path for one session. */
function authorizationSetDeclarationPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}.executable-obligation-set.declared.json`)
}

/**
 * The identity commitment of one complete authorization set, in CANONICAL form
 * (sorted by obligation identity): an equivalent re-declaration never changes it.
 */
export function productExecutableObligationSetDigest(
	sessionId: string,
	obligations: readonly TWLProductExecutableObligationSetIntentEntry[],
): string {
	const canonical = [...obligations]
		.map((entry) => ({
			itemId: entry.itemId,
			oracleDigest: entry.oracleDigest,
			contractDigest: entry.contractDigest,
		}))
		.sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
	return createHash("sha256")
		.update(
			JSON.stringify({ scheme: "twl.product-executable-obligation-set-identity.v1", sessionId, obligations: canonical }),
		)
		.digest("hex")
}

/** What the durable complete-intent DECLARATION actually says. */
export type TWLProductExecutableObligationSetDeclarationState =
	| { readonly kind: "absent" }
	| { readonly kind: "invalid"; readonly detail: string }
	| { readonly kind: "declared"; readonly setDigest: string }

/**
 * The durable complete-intent declaration for one session, as one of three
 * distinct facts. A file that exists but cannot be decoded is `invalid` — it
 * proves a declaration existed, so it is NEVER read as an undeclared session.
 */
export function readProductExecutableObligationSetDeclarationState(
	sessionsDir: string,
	sessionId: string,
): TWLProductExecutableObligationSetDeclarationState {
	let raw: string
	try {
		raw = readFileSync(authorizationSetDeclarationPath(sessionsDir, sessionId), "utf8")
	} catch (error) {
		if (isMissingFile(error)) return { kind: "absent" }
		return { kind: "invalid", detail: `the set declaration cannot be read (${describe(error)})` }
	}
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { kind: "invalid", detail: "the set declaration is not valid JSON" }
	}
	if (parsed === null || typeof parsed !== "object") {
		return { kind: "invalid", detail: "the set declaration is not a JSON object" }
	}
	const record = parsed as Record<string, unknown>
	if (record.scheme !== SET_INTENT_DECLARATION_SCHEME) {
		return { kind: "invalid", detail: "the set declaration names an unknown scheme" }
	}
	const recordedSessionId = typeof record.sessionId === "string" ? record.sessionId.trim() : ""
	if (recordedSessionId.length === 0) return { kind: "invalid", detail: "the set declaration names no session" }
	if (recordedSessionId !== sessionId) {
		return { kind: "invalid", detail: "the set declaration is bound to a different session" }
	}
	const setDigest = typeof record.setDigest === "string" ? record.setDigest.trim() : ""
	if (!/^[0-9a-f]{64}$/.test(setDigest)) {
		return { kind: "invalid", detail: "the set declaration carries no identity commitment" }
	}
	return { kind: "declared", setDigest }
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W1/F37) — THE FOUR-WAY PROVENANCE
 * CLASSIFICATION. This is what distinguishes GENUINE pre-intent legacy absence
 * from a POST-INTENT session whose complete intent was LOST.
 *
 *   `genuine_pre_intent_legacy_session` — NO declaration and NO intent: the host
 *     never declared a complete set, so the surviving per-obligation records are
 *     the whole authority. This is the ONLY shape in which a missing intent may be
 *     read as legacy absence.
 *   `session_expecting_complete_intent` — a declaration exists and the durable
 *     intent reconstitutes exactly its identity (or a predecessor-era intent
 *     exists without a declaration, which the writer migrates). Established.
 *   `complete_intent_lost` — a declaration exists but the durable intent does NOT
 *     reconstitute it (record gone, or no longer the declared contract, or an
 *     extension was interrupted between the two writes). The declared identity
 *     proves a complete set WAS established, so a restoration may proceed only by
 *     reconstituting EXACTLY that identity.
 *   `authorization_state_unknown` — a declaration or intent exists but cannot be
 *     decoded. Fail closed: an unusable authority is not an absent one.
 */
export type TWLProductExecutableObligationSetIntentProvenance =
	| "genuine_pre_intent_legacy_session"
	| "session_expecting_complete_intent"
	| "complete_intent_lost"
	| "authorization_state_unknown"

export interface TWLProductExecutableObligationSetIntentProvenanceReport {
	readonly kind: TWLProductExecutableObligationSetIntentProvenance
	readonly detail: string
	readonly declaration: TWLProductExecutableObligationSetDeclarationState
	readonly intent: TWLProductExecutableObligationSetIntentState
}

export function classifyProductExecutableObligationSetIntentProvenance(
	sessionsDir: string,
	sessionId: string,
): TWLProductExecutableObligationSetIntentProvenanceReport {
	const declaration = readProductExecutableObligationSetDeclarationState(sessionsDir, sessionId)
	const intent = readProductExecutableObligationSetIntentState(sessionsDir, sessionId)
	if (declaration.kind === "invalid") {
		return { kind: "authorization_state_unknown", detail: declaration.detail, declaration, intent }
	}
	if (intent.kind === "invalid") {
		return { kind: "authorization_state_unknown", detail: intent.detail, declaration, intent }
	}
	if (declaration.kind === "declared") {
		if (intent.kind === "absent") {
			return {
				kind: "complete_intent_lost",
				detail: "a complete authorization set was declared for this session and its intent record is gone",
				declaration,
				intent,
			}
		}
		const digest = productExecutableObligationSetDigest(sessionId, intent.intent.obligations)
		if (digest !== declaration.setDigest) {
			return {
				kind: "complete_intent_lost",
				detail: "the durable complete intent no longer reconstitutes the contract that was declared",
				declaration,
				intent,
			}
		}
		return {
			kind: "session_expecting_complete_intent",
			detail: "the durable complete intent reconstitutes the declared identity",
			declaration,
			intent,
		}
	}
	if (intent.kind === "recorded") {
		// A predecessor-era intent exists without a declaration. The intent is the
		// authority of record, so this is established rather than unknown; the writer
		// migrates the declaration on the next recording.
		return {
			kind: "session_expecting_complete_intent",
			detail: "a predecessor-era complete intent exists and carries no declaration yet",
			declaration,
			intent,
		}
	}
	return {
		kind: "genuine_pre_intent_legacy_session",
		detail: "no complete authorization set was ever declared for this session",
		declaration,
		intent,
	}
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

/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W2/F38) — THE PLATFORM, NOT THE ERROR
 * CODE, DECIDES WHETHER A DIRECTORY HANDLE IS UNSUPPORTED.
 *
 * THE DEFECT THIS CLOSES. The predecessor suppressed `EISDIR`, `EPERM`, `EACCES`
 * and `EBADF` from the directory OPEN and returned as if the directory had been
 * synchronized. Every one of those codes is also the genuine POSIX answer to a
 * real failure — `EACCES`/`EPERM` from a permission boundary, `EBADF` from an
 * invalid descriptor, `EISDIR` from a mis-shaped open — so a genuine permission
 * failure (measured at the real boundary: `open('/tmp/…/inner','r')` under
 * `chmod 0300` returns `EACCES`) was reported as a SUCCESSFUL durable
 * publication. That is precisely what must never happen.
 *
 * The capability is a property of the PLATFORM, and it is established here from
 * `process.platform`, not inferred from whichever errno happened to arrive.
 * POSIX hosts (linux/darwin and the other POSIX variants) provide a directory
 * handle, so `fsync(dirfd)` is required and ANY open/fsync failure is a real
 * failure. Windows has no openable directory handle, so its rename durability is
 * the filesystem's own metadata journal — a stated, weaker contract, not an
 * equivalent crash-durability claim.
 */
function platformLacksDirectoryHandle(): boolean {
	return process.platform === "win32"
}

/** A platform that cannot open a DIRECTORY handle for synchronization. */
function isDirectoryHandleUnsupported(error: unknown): boolean {
	if (!platformLacksDirectoryHandle()) return false
	const code = typeof error === "object" && error !== null ? (error as { code?: unknown }).code : undefined
	// On a platform with no directory handle these are the shapes the open can
	// legitimately take. A platform WITHOUT directory handles can only ever skip,
	// so this branch cannot hide a POSIX permission failure.
	return code === "EISDIR" || code === "EPERM" || code === "EACCES" || code === "EBADF" || code === "ENOTSUP"
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W2/F38) — THE OBSERVABLE OUTCOME of a
 * directory synchronization, so a witness can discriminate the four real cases at
 * the actual boundary instead of inferring them from the caller's exception.
 *
 *   `synchronized`            the directory handle was opened and `fsync`ed;
 *   `unsupported_platform`    this platform has no directory handle, so the
 *                             rename durability is delegated (STATED LIMITATION);
 *   `open_failed`             the handle could not be obtained (permission, I/O);
 *   `synchronization_failed`  the handle was obtained but `fsync` failed.
 */
export type TWLSetIntentDirectorySynchronizationOutcome =
	| { readonly kind: "synchronized" }
	| { readonly kind: "unsupported_platform"; readonly detail: string }
	| { readonly kind: "open_failed"; readonly detail: string }
	| { readonly kind: "synchronization_failed"; readonly detail: string }

/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W2/F38) — THE DECLARED PLATFORM
 * CONTRACT, so the "unsupported platform" case is *stated* from the actual host
 * rather than inferred from whichever errno happened to arrive.
 */
export function setIntentDirectorySynchronizationPlatformContract(): {
	readonly platform: string
	readonly directoryHandleSupported: boolean
} {
	return Object.freeze({
		platform: process.platform,
		directoryHandleSupported: !platformLacksDirectoryHandle(),
	})
}

/**
 * `fsync` the DIRECTORY entry so the preceding RENAME is durable, and REPORT what
 * actually happened.
 *
 * A genuine permission failure or unexpected I/O error is returned as such and the
 * caller turns it into an explicit refusal; it is never reported as a successful
 * durable publication.
 */
export function synchronizeDirectoryDurably(directory: string): TWLSetIntentDirectorySynchronizationOutcome {
	let fd: number
	try {
		fd = openSync(directory, "r")
	} catch (error) {
		if (isDirectoryHandleUnsupported(error)) {
			return { kind: "unsupported_platform", detail: describe(error) }
		}
		return { kind: "open_failed", detail: describe(error) }
	}
	try {
		fsyncSync(fd)
	} catch (error) {
		return { kind: "synchronization_failed", detail: describe(error) }
	} finally {
		closeSync(fd)
	}
	return { kind: "synchronized" }
}

/**
 * The internal publication step: synchronize, and throw on any outcome that does
 * NOT establish durability. `unsupported_platform` keeps the declared non-POSIX
 * contract; every other failure is a refusal.
 */
function syncDirectoryDurably(directory: string): void {
	const outcome = synchronizeDirectoryDurably(directory)
	if (outcome.kind === "synchronized" || outcome.kind === "unsupported_platform") return
	throw new Error(`directory synchronization ${outcome.kind} (${outcome.detail})`)
}

/**
 * Publish the durable complete-intent DECLARATION atomically and durably.
 *
 * The same temp-sibling + `fsync` + `rename` + directory-`fsync` publication as
 * the intent record, so the declaration can never be observed half-written and
 * the RENAME itself is durable. It is written BEFORE the intent record, so the
 * moment the intent (and later any per-obligation record) can become durable the
 * declaration that makes its LOSS detectable is already durable.
 */
function writeSetDeclarationAtomically(sessionsDir: string, sessionId: string, setDigest: string): void {
	try {
		mkdirSync(sessionsDir, { recursive: true })
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the session data directory is not writable (${describe(error)})`,
		)
	}
	const target = authorizationSetDeclarationPath(sessionsDir, sessionId)
	const temporary = `${target}.tmp.${randomBytes(8).toString("hex")}`
	const payload = `${JSON.stringify({ scheme: SET_INTENT_DECLARATION_SCHEME, sessionId, setDigest })}\n`
	let fd: number
	try {
		fd = openSync(temporary, "wx", 0o600)
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization-set declaration could not be created (${describe(error)})`,
		)
	}
	try {
		const written = writeSync(fd, payload)
		if (written !== Buffer.byteLength(payload, "utf8")) {
			throw new Error(`short write: ${written}/${Buffer.byteLength(payload, "utf8")} bytes`)
		}
		fsyncSync(fd)
	} catch (error) {
		try {
			unlinkSync(temporary)
		} catch {
			// ignore: the temporary file is already gone
		}
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization-set declaration could not be written durably (${describe(error)})`,
		)
	} finally {
		closeSync(fd)
	}
	try {
		renameSync(temporary, target)
	} catch (error) {
		try {
			unlinkSync(temporary)
		} catch {
			// ignore
		}
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization-set declaration could not be published (${describe(error)})`,
		)
	}
	try {
		syncDirectoryDurably(sessionsDir)
	} catch (error) {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the executable authorization-set declaration was published but its durability could not be established (${describe(error)})`,
		)
	}
}

/**
 * ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F40) — CROSS-PROCESS EXCLUSION OF
 * THE COMPLETE-INTENT CRITICAL SECTION.
 *
 * THE DEFECT THIS CLOSES. The predecessor's I11 proved only that a SEQUENTIAL
 * same-process sequence of helper calls behaves correctly. The production path
 * (read existing intent -> validate -> merge the extension -> publish -> establish
 * durability -> acknowledge) had NO cross-process exclusion at all, so two
 * processes that both read {O1} could each publish {O1,O2} and {O1,O3}; whichever
 * renamed last silently destroyed the other's ACKNOWLEDGED authorization. The
 * incumbent `twlLockPath` claim covers the LEDGER SIDECAR, not this path, so it is
 * not the authority here.
 *
 * THE MECHANISM IS THE INCUMBENT ONE: an `O_EXCL` claim file in the SAME sessions
 * directory, under the SAME naming discipline, with the SAME conservative
 * semantics the sidecar lock already chose — an existing foreign claim is NEVER
 * unlinked, never inferred dead from a pid, and never reclaimed by a contender;
 * the contender waits a bounded time and then REFUSES explicitly. Releasing an
 * orphaned claim is an operator action, not a contender's inference.
 *
 * The critical section is a handful of synchronous filesystem operations, so the
 * wait is short; the bound exists so a genuinely stuck holder degrades into an
 * explicit refusal instead of an unbounded hang.
 */
const SET_INTENT_LOCK_SUFFIX = ".executable-obligation-set.lock"
const SET_INTENT_LOCK_ATTEMPTS = 200
const SET_INTENT_LOCK_SPIN_MS = 10

function setIntentLockPath(sessionsDir: string, sessionId: string): string {
	return path.join(sessionsDir, `${sessionId}${SET_INTENT_LOCK_SUFFIX}`)
}

/** A contended critical section is a REFUSAL, never an unbounded wait. */
class TWLSetIntentLockError extends TWLProductExecutableObligationAuthorizationError {}

function spinWait(milliseconds: number): void {
	const deadline = Date.now() + milliseconds
	while (Date.now() < deadline) {
		// A deliberately bounded spin: the lock holder performs only synchronous
		// filesystem operations, so contention windows are microseconds.
	}
}

/**
 * Acquire the single-writer claim for one session's complete-intent record.
 * Returns the release function, which unlinks ONLY this acquisition's own claim.
 */
function acquireSetIntentLock(sessionsDir: string, sessionId: string): () => void {
	try {
		mkdirSync(sessionsDir, { recursive: true })
	} catch (error) {
		throw new TWLSetIntentLockError(`the session data directory is not writable (${describe(error)})`)
	}
	const lockPath = setIntentLockPath(sessionsDir, sessionId)
	const writerId = `intent-${process.pid}-${randomBytes(8).toString("hex")}`
	const payload = `${JSON.stringify({ writerId, pid: process.pid, createdAt: Date.now() })}\n`
	for (let attempt = 0; attempt < SET_INTENT_LOCK_ATTEMPTS; attempt += 1) {
		let fd: number
		try {
			fd = openSync(lockPath, "wx", 0o600)
		} catch (error) {
			if (!isAlreadyExists(error)) {
				throw new TWLSetIntentLockError(
					`the complete-intent claim for session ${sessionId} could not be created (${describe(error)})`,
				)
			}
			// A foreign claim exists. It is NEVER removed here: an incomplete payload
			// is a live acquisition in progress, and a complete one may belong to
			// another process (or another host on a shared filesystem).
			spinWait(SET_INTENT_LOCK_SPIN_MS)
			continue
		}
		try {
			const written = writeSync(fd, payload)
			if (written !== Buffer.byteLength(payload, "utf8")) {
				throw new Error(`short write: ${written}/${Buffer.byteLength(payload, "utf8")} bytes`)
			}
			fsyncSync(fd)
		} catch (error) {
			try {
				unlinkSync(lockPath)
			} catch {
				// ignore: this acquisition's own claim could not be completed
			}
			throw new TWLSetIntentLockError(
				`the complete-intent claim for session ${sessionId} could not be written durably (${describe(error)})`,
			)
		} finally {
			closeSync(fd)
		}
		return () => {
			// Release ONLY a claim this acquisition still owns.
			try {
				const raw = readFileSync(lockPath, "utf8")
				const parsed = JSON.parse(raw) as { writerId?: unknown }
				if (parsed.writerId !== writerId) return
			} catch {
				return
			}
			try {
				unlinkSync(lockPath)
			} catch {
				// the claim is already gone
			}
		}
	}
	throw new TWLSetIntentLockError(
		`another process holds the complete-intent claim for session ${sessionId}; the authorization was NOT acknowledged because the read-validate-merge-publish sequence could not be serialized`,
	)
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
	// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W3/F40) — THE WHOLE
	// READ-VALIDATE-MERGE-PUBLISH-DURABLE-ACKNOWLEDGE PATH IS SERIALIZED.
	//
	// A claim file is taken BEFORE the existing intent is read and released only
	// after the durability barrier has been established (or the operation has
	// refused), so two processes can never both merge from the same stale read and
	// have the later rename destroy an acknowledged authorization.
	const release = acquireSetIntentLock(sessionsDir, sessionId)
	try {
		return recordProductExecutableObligationSetIntentSerialized(sessionsDir, sessionId, intent, publicationFault)
	} finally {
		release()
	}
}

/** The serialized body: read, validate, merge, publish, establish durability. */
function recordProductExecutableObligationSetIntentSerialized(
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
	const declaration = readProductExecutableObligationSetDeclarationState(sessionsDir, sessionId)
	if (declaration.kind === "invalid") {
		throw new TWLProductExecutableObligationAuthorizationError(
			`the existing set declaration for session ${sessionId} is unusable (${declaration.detail}) and is never replaced`,
		)
	}
	// THE CONTRACT THIS CALL ESTABLISHES: the whole recorded set plus the request
	// (an identical request or a lawful extension). A contraction or substitution
	// is refused before anything durable is touched.
	let target: readonly TWLProductExecutableObligationSetIntentEntry[]
	if (existing.kind === "recorded") {
		const conflict = describeSetIntentConflict(existing.intent.obligations, request.obligations)
		if (conflict !== null) {
			throw new TWLProductExecutableObligationAuthorizationError(
				`a WEAKER or DIFFERENT executable authorization set was requested for session ${sessionId}: ${conflict}`,
			)
		}
		const union = new Map(existing.intent.obligations.map((entry) => [entry.itemId, entry]))
		for (const entry of request.obligations) union.set(entry.itemId, entry)
		target = [...union.values()].sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
	} else {
		target = request.obligations
	}
	const targetDigest = productExecutableObligationSetDigest(sessionId, target)
	// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W1/F37) — THE DECLARATION IS THE
	// IDENTITY OF THE CONTRACT, AND IT IS PUBLISHED BEFORE THE INTENT.
	//
	// A durable declaration is rewritten in exactly ONE direction: when it still
	// matches the recorded intent EXACTLY (so it is consistent, not the surviving
	// evidence of a lost or weakened contract) and this call is a lawful EXTENSION
	// of that recorded set (the union above, with every recorded contract kept). The
	// declaration then pins the STRONGER identity — it can only ever demand more.
	//
	// Every other disagreement is refused rather than overwritten: a contraction, a
	// substituted oracle/predicate, a conflicting concurrent extension, or an
	// interrupted earlier extension that was never acknowledged. Overwriting in any
	// of those worlds would destroy the only evidence that the original complete
	// contract ever existed — the exact defect this record removes.
	const recordedDigest =
		existing.kind === "recorded" ? productExecutableObligationSetDigest(sessionId, existing.intent.obligations) : undefined
	if (declaration.kind === "declared" && declaration.setDigest !== targetDigest) {
		const consistentExtension = recordedDigest !== undefined && declaration.setDigest === recordedDigest
		if (!consistentExtension) {
			throw new TWLProductExecutableObligationAuthorizationError(
				`the durable complete authorization-set declaration for session ${sessionId} pins a DIFFERENT contract identity; a contraction, a substitution or an unacknowledged extension cannot replace it`,
			)
		}
		writeSetDeclarationAtomically(sessionsDir, sessionId, targetDigest)
	}
	// ORDERING (load-bearing): declaration first, intent second. Whatever failure
	// follows, the declaration is never WEAKER than the intent, so a lost intent is
	// always DETECTABLE and the surviving declaration can only ever require the
	// whole contract back.
	if (declaration.kind === "absent") {
		writeSetDeclarationAtomically(sessionsDir, sessionId, targetDigest)
	}
	// ACT-CLINEMM-DEV-02A-C3-C3-C1 (C3-C3-C1, W2/F39) — EVERY RECORDING
	// RE-ESTABLISHES THE DURABILITY BARRIER.
	//
	// The predecessor returned the recorded intent unchanged when the requested set
	// was identical, which is the path a RETRY takes after an uncertain publication
	// (the target was renamed but the directory synchronization failed). That fast
	// path acknowledged the retry without ever establishing the barrier that had
	// failed, so the caller was told "durable" while durability was still unproven.
	// The intent is now always (re)published through the full atomic+durable
	// sequence, so a retry either re-establishes the guarantee or fails again — it
	// never returns an unproven acknowledgement. The bytes are deterministic, so
	// re-publishing an unchanged set is idempotent.
	writeSetIntentAtomically(sessionsDir, sessionId, target, publicationFault)
	return Object.freeze({ sessionId, obligations: Object.freeze(target) })
}

/**
 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TASK-SCOPE REFUSAL (SINGULAR).
 *
 * A task that is not positive engineering applicability receives NO engineering
 * obligation. An explicit or profile-default mandate is CONSERVED, never waived:
 * it is disclosed as `task_scope_conflict`, so no prohibited verification is
 * scheduled and the truthfully unqualified task reaches the incumbent completion
 * gate instead of a fake success.
 */
function refuseExecutableObligationForTaskScope(
	decision: TWLTaskApplicabilityDecision,
	mandate: { readonly mandated: boolean; readonly authority: string },
): TWLProductExecutableObligationDecision {
	// ONLY THE OPERATOR'S OWN EXPLICIT MANDATE IS UNWAIVABLE. A contextual
	// dogfood profile default is NOT an explicit mandate (C01), so a
	// non-engineering task under that default is simply not provisioned — it is
	// not reported as a conflict.
	if (mandate.mandated && mandate.authority === "EXPLICIT_ENVIRONMENT_OVERRIDE") {
		return {
			source: "task_scope_conflict",
			detail: `the operator mandated executable qualification, but the task scope ${decision.kind} does not authorize engineering work: the mandate is conserved and no obligation is provisioned, so no prohibited verification is scheduled and completion is withheld for operator resolution`,
		}
	}
	return {
		source: "task_not_engineering",
		detail: `the task scope ${decision.kind} is not positive engineering applicability, so no executable obligation is provisioned`,
	}
}

/**
 * ACT-CLINEMM-TWL-TAC-01-C1 (C01) — THE TASK-SCOPE REFUSAL (PLURAL).
 *
 * The same decision and the same two disclosures as the singular refusal; the
 * plural composition is not a second authority.
 */
function refuseExecutableObligationsForTaskScope(
	decision: TWLTaskApplicabilityDecision,
	mandate: { readonly mandated: boolean; readonly authority: string },
): TWLProductExecutableObligationsDecision {
	if (mandate.mandated && mandate.authority === "EXPLICIT_ENVIRONMENT_OVERRIDE") {
		return {
			specs: [],
			source: "task_scope_conflict",
			detail: `the operator mandated executable qualification, but the task scope ${decision.kind} does not authorize engineering work: the mandate is conserved and no obligation is provisioned, so no prohibited verification is scheduled and completion is withheld for operator resolution`,
		}
	}
	return {
		specs: [],
		source: "task_not_engineering",
		detail: `the task scope ${decision.kind} is not positive engineering applicability, so no executable obligation is provisioned`,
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
	// ACT-CLINEMM-TWL-TAC-01-C1 (C01) — A CAPABILITY, A MANDATE AND A PROFILE
	// DEFAULT ARE NOT TASK AUTHORITY.
	//
	// Measured before this repair: a task the host had declared NOT engineering
	// still obtained `profile_default_catalog_check` and a mandatory
	// `repository-hygiene` obligation, because this composition consulted only
	// the mandate and never any task decision. When the host supplies the task
	// applicability decision and it is not positive engineering applicability,
	// NO engineering obligation is provisioned.
	if (input.taskApplicability !== undefined && !isEngineeringTaskApplicability(input.taskApplicability)) {
		return refuseExecutableObligationForTaskScope(input.taskApplicability, resolveExecutableQualificationMandate(env))
	}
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
			// ACT-CLINEMM-DEV-02C-02 (F94, W2.3): the catalog's POLICY CLOSURE
			// travels WITH the obligation. Production therefore binds what the
			// invocation EVALUATES, not merely what it MEANS — otherwise a committed
			// change to the compiler project would settle under the old authority.
			verificationPolicyFiles: [...entry.verificationPolicyFiles],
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
 * ACT-CLINEMM-DEV-02B-02 (W3.2/W4) — THE AUTHORIZED CAPABILITY-SET COMPOSITION.
 *
 * `resolveProductExecutableObligationActivation` (above, CONSERVED VERBATIM) is
 * the SINGULAR composition: one mandate, ONE applicable catalog entry, one spec.
 * It cannot express a trusted SET, because `findApplicableLocalQualificationCheck`
 * stops at the first applicable entry — so expanding the catalog alone would
 * leave the second capability unreachable from the real product caller. This is
 * the plural composition, and it reuses the incumbent admission rather than
 * adding a second one: every spec it produces goes through
 * `admitProductExecutableObligation` and the plural attach ingress.
 *
 * IT DOES NOT WIDEN ANYTHING. Four states are kept strictly apart (W3.2):
 *
 *   AVAILABLE_IN_CATALOG   — `TWL_LOCAL_QUALIFICATION_CATALOG` (host data);
 *   APPLICABLE_TO_TASK     — `findApplicableLocalQualificationChecks(root)`;
 *   AUTHORIZED_BY_POLICY   — the mandate PLUS the operator's explicit selection;
 *   COMMITTED_AS_MANDATORY — the ledger commitment the attach seam performs.
 *
 * A catalog entry's mere existence therefore imposes nothing: with NO explicit
 * selection this function delegates to the SINGULAR composition, so an ordinary
 * dogfood launch keeps provisioning exactly the incumbent single obligation and
 * the new capability stays OPT-IN (`SDK_DEFAULT=NO_NEW_MANDATORY_CAPABILITY`).
 *
 * REFUSALS (never a silent contraction):
 *   - a MALFORMED selection (empty member, unknown identity, duplicate) -> refuse;
 *   - a selected capability this workspace does not carry               -> refuse;
 *   - a selected capability whose oracle is unreadable                  -> refuse;
 *   - no executable runtime for a selected capability                   -> refuse.
 * Refusing is the required direction: `attachTaskWorkLedgerForStartedSession`
 * already refuses a plural set in which any member cannot be admitted, so a
 * partial set must never be proposed in the first place.
 */
export type TWLProductExecutableObligationsSource =
	| TWLProductExecutableObligationSource
	/** The operator's explicit mandate authorized the selected capability SET. */
	| "operator_mandated_capability_set"
	/** The operator-authorized dogfood profile default authorized the SET. */
	| "profile_default_capability_set"
	/** The operator explicitly opted out of a local selection. */
	| "explicit_operator_opt_out"
	/** The selection cannot be conserved (unknown / duplicate / empty member). */
	| "selection_malformed"
	/** A selected capability is not carried by this workspace. */
	| "capability_not_applicable"
	/**
	 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE OPERATOR-APPROVED
	 * IDENTITY POPULATION CANNOT BE CONSERVED (duplicated identity, or a
	 * population supplied without the pack it describes). Refused, never
	 * reduced.
	 */
	| "approval_identity_unusable"
	/**
	 * Q3 — A SELECTED PREDICATE CARRIES NO APPROVED IDENTITY.
	 *
	 * The operator authorized a pack, the pack declares this predicate, and no
	 * approved identity of that predicate reached the handoff. Admitting it
	 * would authorize the LIVE bytes independently of the approval, which is
	 * the defect itself — so the whole selection refuses.
	 */
	| "approval_identity_missing"
	/**
	 * Q3 — AN APPROVED IDENTITY DISAGREES WITH THE AUTHORIZED DEFINITION
	 * (definition digest, oracle path or policy closure). The approval and the
	 * pack describe different predicates, so neither can bind the other.
	 */
	| "approval_identity_mismatch"
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W3) — THE OPERATOR AUTHORIZED THIS
	 * PACK, BUT THIS WORKSPACE IS NOT TRUSTED.
	 *
	 * A LAWFUL ABSENCE FOR EXECUTION, NOT FOR THE REQUIREMENT. No executable
	 * obligation may be admitted (admission is what makes verification run in a
	 * Restricted window), and no task-level contract may be declared. The
	 * operator's REQUIREMENT stays in force, so completion is withheld rather
	 * than being authorised by a weaker contract.
	 */
	| "workspace_trust_unavailable"

/** The composed plural decision: the SPEC SET and its provenance travel together. */
export interface TWLProductExecutableObligationsDecision {
	readonly specs: readonly TWLProductExecutableObligationSpec[]
	readonly source: TWLProductExecutableObligationsSource
	readonly detail: string
	/**
	 * ACT-CLINEMM-VP-02-C1 (W3) — THE TASK-LEVEL CONTRACT OF THE SAME SELECTION.
	 *
	 * The obligation set makes each predicate MANDATORY; the TASK-LEVEL contract
	 * is what the completion gate executes to QUALIFY the task, and the two are
	 * declared from the SAME selected catalog entry. It is produced ONLY when the
	 * host injected a catalog, so every incumbent caller is byte-identical, and
	 * it is the incumbent `TWLLocalQualificationContractSetting` shape — declared
	 * by the incumbent `declareContract`, executed by the incumbent producer and
	 * consumed by the incumbent consumer. Absent means the workspace cannot carry
	 * the entry, or the runtime/expectation cannot be read: nothing is declared.
	 */
	readonly localQualificationContract?: TWLLocalQualificationContractSetting | undefined
}

/**
 * Compose the authorized executable-obligation SET for one activation.
 *
 * Pure apart from read-only filesystem probes and the read-only Bun lookup.
 */
export function resolveProductExecutableObligationsActivation(
	input: TWLProductExecutableObligationInput = {},
): TWLProductExecutableObligationsDecision {
	const env = input.env ?? process.env
	// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE APPROVED POPULATION IS READ
	// ONCE, BEFORE ANY SELECTION, so a broken population refuses regardless of
	// which branch the selection would have taken.
	const approvedIdentityPopulation = readApprovedIdentityPopulation(input)
	if (approvedIdentityPopulation.kind === "refused") {
		return { specs: [], source: approvedIdentityPopulation.source, detail: approvedIdentityPopulation.detail }
	}
	// ACT-CLINEMM-VP-02 (W1.2) — THE SELECTION IS READ OVER THE ADMITTED CATALOG.
	//
	// With no injected catalog this is EXACTLY the incumbent reader over the
	// built-in identities. With one, the SAME product selection path addresses the
	// admitted identities — there is no second selection mechanism and no
	// fixture-only route into it.
	const selection =
		input.catalog === undefined
			? readLocalQualificationCapabilitySelection(env)
			: readCapabilitySelectionInCatalog(input.catalog, env)

	// 1. An explicit operator opt-out is an operator act: nothing is imposed.
	if (selection.kind === "explicit_opt_out") {
		return { specs: [], source: "explicit_operator_opt_out", detail: selection.detail }
	}
	// 2. A malformed selection is a REFUSAL, never a reduction of the set.
	if (selection.kind === "malformed") {
		return { specs: [], source: "selection_malformed", detail: selection.detail }
	}
	// ACT-CLINEMM-TWL-TAC-01-C1 (C01) — A SELECTION, A CARRIER AND A PROFILE
	// DEFAULT ARE NOT TASK AUTHORITY.
	//
	// THE MEASURED DEFECT: with the dogfood profile default and an explicit
	// `repository-hygiene,extension-typecheck` selection, THIS composition
	// returned `profile_default_capability_set` with BOTH specs for a task the
	// host itself had declared ineligible — while the local singular composition
	// returned `task_not_eligible`. The two paths disagreed because only one of
	// them consulted a task decision at all. They now consume the SAME bound
	// decision.
	if (input.taskApplicability !== undefined && !isEngineeringTaskApplicability(input.taskApplicability)) {
		return refuseExecutableObligationsForTaskScope(input.taskApplicability, resolveExecutableQualificationMandate(env))
	}
	// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — AN ALTERNATE AUTHORIZED PACK
	// CANNOT REACH THE UNPINNED SINGULAR PATH.
	//
	// Branch 3 below preserves the incumbent singular composition, which derives
	// the predicate from the catalog and the oracle from the LIVE working copy.
	// For a caller that supplied an operator approval that is exactly the
	// unpinned fallback the defect consisted of: the pack would be admitted
	// under whatever bytes happened to be on disk. Refused, not silently
	// narrowed.
	if (approvedIdentityPopulation.kind === "supplied" && selection.kind === "absent") {
		return {
			specs: [],
			source: "approval_identity_missing",
			detail: "the operator authorized this pack with an approved identity population, but no capability selection names the predicates it approves, so the unpinned singular composition cannot admit it",
		}
	}
	// 3. NO explicit selection: the incumbent SINGULAR composition, verbatim.
	//
	// This is the branch that preserves the established product behaviour
	// exactly, including VEDD-01's dogfood profile default and the
	// `requirement_not_explicit` / `repository_not_applicable` absences.
	if (selection.kind === "absent") {
		const incumbent = resolveProductExecutableObligationActivation({ ...input, env })
		return {
			specs: incumbent.spec === undefined ? [] : [incumbent.spec],
			source: incumbent.source,
			detail: incumbent.detail,
		}
	}
	// 4. A SELECTION IS NOT A MANDATE. Mandatory authorization still comes from
	//    the operator's own mandate or the operator-authorized dogfood default.
	const mandate = resolveExecutableQualificationMandate(env)
	if (!mandate.mandated) {
		return {
			specs: [],
			source: "requirement_not_explicit",
			detail: `${mandate.detail}, so the selected capability set imposes no obligation`,
		}
	}
	const roots = input.workspaceRoots
	const oracleRoot = (roots ?? [])[0]
	// THE APPLICABILITY PROBE IS THE SAME READ OVER THE SAME CATALOG.
	const applicableEntries: readonly TWLExecutableCatalogEntryShape[] =
		input.catalog === undefined
			? findApplicableLocalQualificationChecks(roots)
			: findApplicableChecksInCatalog(input.catalog, roots)
	const specs: TWLProductExecutableObligationSpec[] = []
	for (const checkId of selection.checkIds) {
		const entry = applicableEntries.find((candidate) => candidate.checkId === checkId)
		if (entry === undefined || oracleRoot === undefined) {
			return {
				specs: [],
				source: "capability_not_applicable",
				detail: `the operator selected the host capability "${checkId}", which this workspace does not carry, so the trusted mandatory set cannot be conserved`,
			}
		}
		// THE APPROVED IDENTITY TRAVELS WITH THIS SPEC. Supplying it flips the
		// admission question from "what do the current bytes hash to?" to "are
		// the current bytes the APPROVED bytes?", which is the whole repair.
		let approvedIdentity: TWLOperatorAuthorizedPredicateIdentity | undefined
		if (approvedIdentityPopulation.kind === "supplied") {
			const binding = bindApprovedIdentity(
				approvedIdentityPopulation.byPredicate.get(checkId),
				checkId,
				entry,
				input.catalog?.entryFor(checkId),
			)
			if (binding.kind === "refused") {
				return { specs: [], source: binding.source, detail: binding.detail }
			}
			approvedIdentity = binding.identity
		}
		if (!existsSync(path.join(oracleRoot, entry.oracleRelativePath))) {
			return {
				specs: [],
				source: "oracle_not_declarable",
				detail: `the selected host capability "${checkId}" names no readable oracle in this working copy, so no expectation exists`,
			}
		}
		const executable = resolveBunExecutable()
		if (executable === null) {
			return {
				specs: [],
				source: "no_executable_route",
				detail: "no Bun runtime is available, so the selected host capabilities cannot be executed and no obligation is imposed",
			}
		}
		specs.push(
			Object.freeze({
				// ACT-CLINEMM-VP-02 (W1.2) — THE IDENTITY IS THE ADMITTED CATALOG'S
				// OWN. For the built-in catalog this is byte-identical to the
				// incumbent closed identity, so every committed obligation, receipt
				// and durable authorization record is unchanged.
				itemId: entry.checkId,
				title: `The authorized ${entry.checkId} check passes on the committed subject`,
				verificationCondition: `the host-authorized ${entry.checkId} check exits zero on the committed working copy`,
				executable,
				argv: [...entry.argv],
				cwdRelative: entry.cwdRelative,
				executionDeadlineMs: entry.executionDeadlineMs,
				relevantPaths: [...entry.relevantPaths],
				oracleRelativePath: entry.oracleRelativePath,
				// ACT-CLINEMM-DEV-02C-02 (F94, W2.3): the POLICY CLOSURE is part of
				// the obligation the operator's selection commits.
				verificationPolicyFiles: [...entry.verificationPolicyFiles],
				requiredAssurance: entry.requiredAssurance as TWLProductExecutableObligationSpec["requiredAssurance"],
				// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3): the operator's own
				// approved identity, verbatim. Present ONLY when an approval
				// population reached this composition, so every incumbent caller
				// (built-in catalog, VP-02 host-injected catalog without external
				// authorization) keeps its incumbent digest identities exactly.
				...(approvedIdentity === undefined ? {} : { approvedIdentity }),
			}),
		)
	}
	// ACT-CLINEMM-VP-02-C1 (W3) — THE TASK-LEVEL CONTRACT OF THIS SAME SELECTION.
	//
	// THE MEASURED DEFECT: with a host-injected independent catalog the two
	// obligations were admitted and executed, but no composition could declare
	// the task-level contract for one of their identities, so the completion gate
	// had nothing to execute and `TASK_QUALIFICATION` could never be satisfied.
	// The contract is therefore declared HERE, for the FIRST selected entry the
	// ACTUAL workspace carries, through the incumbent declaration (same oracle
	// identity, same policy closure, same refusal directions).
	//
	// PRODUCED ONLY FOR AN INJECTED CATALOG: the built-in composition keeps its
	// own already-qualified declaration (`resolveLocalQualificationActivation`),
	// so no incumbent caller's behaviour changes at all.
	let localQualificationContract: TWLLocalQualificationContractSetting | undefined
	if (input.catalog !== undefined) {
		for (const entry of input.catalog.entries) {
			if (!selection.checkIds.includes(entry.checkId)) continue
			// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE TASK-LEVEL CONTRACT
			// OF THE SAME APPROVAL. The singular declaration hashes the working
			// copy it is handed, so an approval population must reach it too;
			// otherwise the obligation set would refuse substituted bytes while
			// the task-level qualification still authorized them.
			const approvedIdentity =
				approvedIdentityPopulation.kind === "supplied"
					? approvedIdentityPopulation.byPredicate.get(entry.checkId)
					: undefined
			localQualificationContract =
				approvedIdentity === undefined
					? declareAuthorizedLocalQualificationContractForCatalogEntry(entry, roots)
					: declareAuthorizedLocalQualificationContractForCatalogEntry(entry, roots, approvedIdentity)
			if (localQualificationContract !== undefined) break
		}
	}
	return {
		specs: Object.freeze(specs),
		source:
			mandate.authority === "DOGFOOD_PROFILE_DEFAULT"
				? "profile_default_capability_set"
				: "operator_mandated_capability_set",
		detail: `${mandate.detail}, which promoted ${specs.length} explicitly selected host capability(ies) to ledger obligations`,
		...(localQualificationContract === undefined ? {} : { localQualificationContract }),
	}
}

/**
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE APPROVED POPULATION OF THIS
 * COMPOSITION, OR A NAMED REFUSAL.
 *
 * ONE POPULATION, READ ONCE. It is the resolver's own `predicateIdentities`,
 * keyed by predicate identity, and it is the ONLY trusted approval source the
 * handoff consults. It is not a second catalog and not a second registry: it
 * carries no definition, only the identities the operator approved.
 *
 * A population supplied WITHOUT the pack it describes is a broken handoff, and a
 * duplicated identity makes one predicate's approval ambiguous. Both refuse.
 */
function readApprovedIdentityPopulation(
	input: TWLProductExecutableObligationInput,
):
	| { readonly kind: "absent" }
	| { readonly kind: "refused"; readonly source: TWLProductExecutableObligationsSource; readonly detail: string }
	| { readonly kind: "supplied"; readonly byPredicate: ReadonlyMap<string, TWLOperatorAuthorizedPredicateIdentity> } {
	const declared = input.approvedPredicateIdentities
	if (declared === undefined) return { kind: "absent" }
	if (input.catalog === undefined) {
		return {
			kind: "refused",
			source: "approval_identity_unusable",
			detail: "the operator-approved predicate identities were supplied without the authorized pack they describe, so no approval can bind this composition",
		}
	}
	const byPredicate = new Map<string, TWLOperatorAuthorizedPredicateIdentity>()
	for (const identity of declared) {
		const key = identity.predicateId.trim()
		if (key.length === 0) {
			return {
				kind: "refused",
				source: "approval_identity_unusable",
				detail: "an operator-approved predicate identity names no predicate",
			}
		}
		if (byPredicate.has(key)) {
			return {
				kind: "refused",
				source: "approval_identity_unusable",
				detail: `the operator-approved predicate identities name "${key}" more than once, so that predicate's approval is ambiguous`,
			}
		}
		byPredicate.set(key, identity)
	}
	// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W1.1) — THE POPULATION MUST DESCRIBE
	// EXACTLY THE AUTHORIZED CATALOG POPULATION.
	//
	// A population that is merely SUFFICIENT for the members the selection
	// happened to name is not an approval of the pack: an UNKNOWN identity would
	// travel beside the authorized ones, and a catalog identity with no approved
	// entry would be admitted through the unpinned live-derivation path the moment
	// the selection named it. Both are handoff defects, not legitimate subsets —
	// the SELECTION may choose a subset, the APPROVAL may not.
	//
	// This is not a second approval registry: it is the same population compared
	// with the same authorized catalog the selection is read over. Three facts are
	// required, in the fail-closed order:
	//   1. every approved identity is carried by the authorized catalog;
	//   2. every authorized catalog identity carries an approved identity;
	//   3. each approved identity agrees with the authorized definition it names.
	const authorizedIdentities = input.catalog.identities
	for (const key of byPredicate.keys()) {
		if (authorizedIdentities.includes(key)) continue
		return {
			kind: "refused",
			source: "approval_identity_unusable",
			detail: `the operator-approved predicate identities name "${key}", which the authorized catalog does not declare, so the approval population describes a different pack`,
		}
	}
	for (const checkId of authorizedIdentities) {
		if (byPredicate.has(checkId)) continue
		return {
			kind: "refused",
			source: "approval_identity_missing",
			detail: `the operator-approved predicate identities carry no entry for the authorized predicate "${checkId}", so the approval population does not describe the authorized pack completely`,
		}
	}
	for (const [checkId, identity] of byPredicate) {
		const catalogEntry = input.catalog.entryFor(checkId)
		if (catalogEntry === undefined) {
			return {
				kind: "refused",
				source: "approval_identity_mismatch",
				detail: `the approved predicate "${checkId}" has no authorized definition in this catalog, so there is nothing for the approval to bind`,
			}
		}
		const binding = bindApprovedIdentity(identity, checkId, catalogEntry, catalogEntry)
		if (binding.kind === "refused") {
			return { kind: "refused", source: binding.source, detail: binding.detail }
		}
	}
	return { kind: "supplied", byPredicate }
}

/**
 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — BIND ONE APPROVED IDENTITY TO THE
 * AUTHORIZED DEFINITION IT DESCRIBES.
 *
 * The approval and the catalog entry are two descriptions of ONE predicate, so
 * they must agree on all three facts the approval pins: the definition digest,
 * the oracle identity and the complete policy closure. A disagreement means the
 * approval does not describe the predicate the host would execute, so the
 * selection refuses rather than admitting a look-alike under an approval that
 * never covered it.
 */
function bindApprovedIdentity(
	approved: TWLOperatorAuthorizedPredicateIdentity | undefined,
	checkId: string,
	entry: TWLExecutableCatalogEntryShape,
	catalogEntry: TWLTrustedVerificationCatalogEntry | undefined,
):
	| { readonly kind: "refused"; readonly source: TWLProductExecutableObligationsSource; readonly detail: string }
	| { readonly kind: "bound"; readonly identity: TWLOperatorAuthorizedPredicateIdentity } {
	if (approved === undefined) {
		return {
			kind: "refused",
			source: "approval_identity_missing",
			detail: `the operator authorized this pack but the selected predicate "${checkId}" carries no approved identity, so admitting it would authorize independently derived live bytes`,
		}
	}
	if (catalogEntry === undefined) {
		return {
			kind: "refused",
			source: "approval_identity_mismatch",
			detail: `the approved predicate "${checkId}" has no authorized definition in this catalog, so there is nothing for the approval to bind`,
		}
	}
	const recomputed = predicateDefinitionDigest(catalogEntry)
	if (recomputed !== approved.definitionDigest) {
		return {
			kind: "refused",
			source: "approval_identity_mismatch",
			detail: `the approved definition digest of "${checkId}" (${approved.definitionDigest}) is not the authorized definition (${recomputed}), so the pack changed after it was approved`,
		}
	}
	const approvedOracle = approved.oracle.relativePath.replace(/\\/g, "/")
	const authorizedOracle = entry.oracleRelativePath.replace(/\\/g, "/")
	if (approvedOracle !== authorizedOracle) {
		return {
			kind: "refused",
			source: "approval_identity_mismatch",
			detail: `the approved oracle of "${checkId}" is "${approvedOracle}" but the authorized definition dispatches "${authorizedOracle}", so the approved bytes are not the executed oracle`,
		}
	}
	const approvedClosure = approved.verificationPolicyFiles.map((file) => file.relativePath.replace(/\\/g, "/"))
	const authorizedClosure = entry.verificationPolicyFiles.map((file) => file.replace(/\\/g, "/"))
	// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W1.2) — THE SAME CONSERVATION RULE THE
	// RESOLVER USES. Capacity and membership alone let a closure that lost a
	// required member and gained a duplicate pass, so the duplicate is decided too.
	if (!policyClosureConservedExactly(approved.verificationPolicyFiles, entry.verificationPolicyFiles)) {
		return {
			kind: "refused",
			source: "approval_identity_mismatch",
			detail: `the approved policy closure of "${checkId}" is [${approvedClosure.join(", ")}] but the authorized definition declares [${authorizedClosure.join(", ")}]`,
		}
	}
	return { kind: "bound", identity: approved }
}

/**
 * ACT-CLINEMM-DEV-02B-02 (W4/W3.3) — A MANDATED, APPLICABLE CAPABILITY SET THAT
 * COULD NOT BE PROVISIONED IS A REFUSAL, NOT AN ABSENCE.
 *
 * The predecessor distinction is conserved verbatim: a lawful absence (no
 * mandate in force, an unrelated repository, an explicit opt-out) is silent,
 * while failed provisioning of mandatory work refuses activation. The
 * selection-specific failures are added to the refusal set, because in every one
 * of them the operator DID authorize mandatory work this activation cannot
 * deliver — attaching without it would silently contract the mandatory set.
 */
export function assertProductExecutableObligationsProvisioning(decision: TWLProductExecutableObligationsDecision): void {
	switch (decision.source) {
		case "oracle_not_declarable":
		case "no_executable_route":
		case "selection_malformed":
		case "capability_not_applicable":
		// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — A BROKEN APPROVAL HANDOFF IS
		// A REFUSAL, NOT AN ABSENCE. In every one of these the operator DID
		// authorize mandatory work, and admitting without it would either contract
		// the mandatory set or authorize independently derived bytes.
		case "approval_identity_unusable":
		case "approval_identity_missing":
		case "approval_identity_mismatch":
			break
		default:
			return
	}
	throw new TWLProductExecutableObligationProvisioningError(
		`the operator authorized executable qualification and this activation cannot provision it: ${decision.detail}`,
	)
}

/**
 *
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
