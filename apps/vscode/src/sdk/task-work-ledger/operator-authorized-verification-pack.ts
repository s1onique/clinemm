/**
 * ACT-CLINEMM-VP-03 (W2) — THE OPERATOR-OWNED AUTHORIZATION OF AN ALTERNATE
 * VERIFICATION PACK.
 *
 * WHY THIS MODULE EXISTS. VP-01 made the DEFINITIONS declarative and VP-02 made
 * the composition generic, but TRUST still came from exactly one place: the
 * shipped `clinemm.verification-pack.json`, which is part of the trusted host
 * build. A pack that is merely PRESENT in a repository could therefore never be
 * admitted — and it also must never be: a workspace file is model-writable, so
 * file discovery is not an authorization act.
 *
 * WHAT THIS MODULE IS. The ONE production mechanism by which an operator states
 * "this exact pack, in this exact workspace, with these exact oracle bytes, is
 * trusted". It reads that statement from an OPERATOR-OWNED store, validates the
 * embedded pack with the STRICT incumbent schema, re-verifies the pinned oracle
 * and policy bytes against the ACTUAL working copy, and composes the incumbent
 * trusted catalog. It executes nothing, admits no obligation and creates no
 * receipt: the incumbent selection, admission, execution, settlement and
 * completion machinery consume its output unchanged.
 *
 * FOUR SEPARATE FACTS, DELIBERATELY NOT COLLAPSED (VP-03 W2):
 *
 *   AUTHORIZED_PACK               — the operator's store entry below. Nothing
 *                                   else confers it.
 *   SELECTED_PREDICATES           — the incumbent operator selection
 *                                   (`CLINEMM_TWL_LOCAL_QUALIFICATION`), read
 *                                   over the authorized catalog.
 *   APPLICABLE_PREDICATES         — the incumbent host applicability read over
 *                                   the ACTUAL workspace artifacts.
 *   ADMITTED_MANDATORY_OBLIGATIONS— what the incumbent attach seam COMMITS.
 *
 * Selection can therefore never introduce a definition the host did not
 * authorize: the selection reader only accepts identities the authorized catalog
 * carries, so an unlisted identity is `malformed` (a refusal), never invented.
 *
 * WHAT IT CANNOT DO — and this is the honest trust boundary:
 *   - it does NOT read a pack from the workspace, a URL, a plugin, a lockfile or
 *     a process-global registry. Candidate pack data is DECLARATIVE and lives in
 *     the operator store, so a workspace pack file is never even parsed;
 *   - it does NOT resolve dependencies, run a shell string, load a module or
 *     discover an oracle. `execution.argv` stays a structured vector and the
 *     runtime stays a HOST-RESOLVED identity (the incumbent pack validator);
 *   - it does NOT sign anything. An adversary who can MODIFY THE OPERATOR STORE
 *     or the operator's boot configuration can therefore authorize a pack. This
 *     mechanism does not claim isolation from such an adversary and must not be
 *     described as if it did.
 *
 * WORKSPACE SETTINGS ARE NOT TRUST. The authorization store must resolve OUTSIDE
 * every workspace root; a store path that lands inside a workspace is refused
 * before it is read, which is what stops a model-authored file, a committed
 * `.vscode/settings.json` entry or any other repository content from granting
 * trust. This is a structural refusal, not a convention.
 */

import { createHash } from "node:crypto"
import { existsSync, readFileSync, realpathSync } from "node:fs"
import path from "node:path"

import {
	composeTrustedVerificationCatalog,
	type TWLTrustedVerificationCatalog,
	type TWLTrustedVerificationCatalogEntry,
} from "./trusted-verification-catalog"
import { type TWLVerificationPack, validateVerificationPack, verificationPackIdentity } from "./verification-pack"

/** The one operator-store schema version this host understands. */
export const TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION = 1

/**
 * The operator-level configuration channel that NAMES the authorization store.
 *
 * It names a LOCATION, never a trust decision: the bytes found there must still
 * be a complete authorization that pins the pack, its per-predicate definition
 * digests and its oracle/policy bytes, and it must not live inside a workspace.
 * An unset value is the ordinary case and means "the host-default store".
 */
export const TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV = "CLINEMM_TWL_PACK_AUTHORIZATION_FILE"

/**
 * The HOST-DEFAULT location of the operator store.
 *
 * It is deliberately anchored to the operator's home directory rather than to
 * the workspace, the extension's session data or any repository-relative path:
 * an ordinary launch must never read a trust decision out of the project it is
 * working on. The caller may name a different absolute location (a second
 * operator profile, or a witness harness), and the workspace-containment refusal
 * below still applies.
 */
export function defaultOperatorPackAuthorizationStorePath(env: NodeJS.ProcessEnv = process.env): string {
	const configured = env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]
	if (typeof configured === "string" && configured.trim().length > 0) return path.resolve(configured.trim())
	const home = env.HOME ?? env.USERPROFILE
	const base = typeof home === "string" && home.trim().length > 0 ? home.trim() : "."
	return path.join(base, ".cline", "verification-packs", "authorizations.json")
}

/** Why an operator authorization could not produce an authorized catalog. */
export type TWLOperatorPackRefusalReason =
	/** The named store path resolves inside a supplied workspace root. */
	| "store_inside_workspace"
	/** The store exists but cannot be read as text. */
	| "store_unreadable"
	/** The store is not JSON, is not an object, or carries an unknown field. */
	| "store_malformed"
	/** The store declares a schema version this host does not understand. */
	| "unsupported_schema_version"
	/** The store declares an authorization no workspace of this activation matches. */
	| "workspace_scope_unmatched"
	/** More than one entry claims the SAME workspace: ambiguity is refused. */
	| "ambiguous_workspace_scope"
	/** The embedded candidate pack failed the STRICT incumbent validation. */
	| "pack_refused"
	/** The recomputed definition digest disagrees with the authorized one. */
	| "definition_digest_mismatch"
	/** The ACTUAL workspace oracle bytes are not the authorized oracle bytes. */
	| "oracle_digest_mismatch"
	/** The ACTUAL workspace policy-closure bytes are not the authorized bytes. */
	| "policy_digest_mismatch"
	/** The authorized entry pins a different predicate set than the pack carries. */
	| "authorized_predicate_set_mismatch"
	/** The authorized pack could not be composed into a trusted catalog. */
	| "catalog_refused"
	/**
	 * ACT-CLINEMM-VP-03-C1 (W2): the CONFIGURED store path is relative, so it
	 * would be resolved against the process working directory rather than a
	 * canonical operator-owned location.
	 */
	| "relative_store_path"
	/**
	 * ACT-CLINEMM-VP-03-C1 (W1): the pinned oracle path is not the authorized
	 * catalog entry's own oracle path.
	 */
	| "oracle_identity_mismatch"
	/**
	 * ACT-CLINEMM-VP-03-C1 (W1): the pinned policy closure is not exactly the
	 * authorized catalog entry's own policy closure.
	 */
	| "policy_closure_mismatch"
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C1 (W1): the COMPLETE workspace-root
	 * population could not be established, so containment of the authorization
	 * store cannot be decided. An external pack is never authorized on incomplete
	 * containment evidence.
	 */
	| "security_root_population_unestablished"

/** One authorized oracle or policy-closure file identity. */
export interface TWLOperatorAuthorizedFileIdentity {
	readonly relativePath: string
	readonly digest: string
}

/** The authorized definition identity of ONE predicate. */
export interface TWLOperatorAuthorizedPredicateIdentity {
	readonly predicateId: string
	/** The canonical digest of the authorized material definition. */
	readonly definitionDigest: string
	/** The authorized oracle bytes. */
	readonly oracle: TWLOperatorAuthorizedFileIdentity
	/** The authorized policy-closure bytes, in declared order. */
	readonly verificationPolicyFiles: readonly TWLOperatorAuthorizedFileIdentity[]
}

/** The result of resolving the operator-owned authorization. */
export type TWLOperatorAuthorizedPackResolution =
	/** No store, or no authorization for this workspace: incumbent behaviour. */
	| { readonly kind: "absent"; readonly detail: string }
	| {
			readonly kind: "refused"
			readonly reason: TWLOperatorPackRefusalReason
			readonly detail: string
	  }
	| {
			readonly kind: "authorized"
			/** The exact pack the operator authorized, as validated host data. */
			readonly pack: TWLVerificationPack
			/** The stable content identity of that pack (host-side provenance). */
			readonly packIdentity: string
			/** The workspace root the authorization is scoped to. */
			readonly workspaceScope: string
			/** The store path the authorization was read from. */
			readonly authorizationStorePath: string
			/** The authorized per-predicate definition identities. */
			readonly predicateIdentities: readonly TWLOperatorAuthorizedPredicateIdentity[]
			/** The composed catalog the incumbent product seams consume. */
			readonly catalog: TWLTrustedVerificationCatalog
	  }

/** A refusal, with its named reason. Never a silently reduced catalog. */
function refusedResolution(reason: TWLOperatorPackRefusalReason, detail: string): TWLOperatorAuthorizedPackResolution {
	return { kind: "refused", reason, detail }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** The first field of `value` that the closed field set does not declare. */
function unknownField(value: Record<string, unknown>, allowed: ReadonlySet<string>): string | undefined {
	for (const key of Object.keys(value)) {
		if (!allowed.has(key)) return key
	}
	return undefined
}

/** The ACTUAL workspace roots, resolved, with blanks dropped. */
function normalizedRoots(workspaceRoots: readonly string[] | undefined): string[] {
	const roots: string[] = []
	for (const root of workspaceRoots ?? []) {
		const trimmed = root.trim()
		if (trimmed.length === 0) continue
		roots.push(path.resolve(trimmed))
	}
	return roots
}

/**
 * ACT-CLINEMM-VP-03-C1 (W2) — THE CANONICAL FILESYSTEM IDENTITY OF A PATH.
 *
 * A lexical path is not an identity: a symbolically linked component can make two
 * different strings name the same directory, and a link can make one string name
 * a directory its own text does not suggest. Containment therefore has to be
 * decided on the REAL target.
 *
 * A path that does not exist yet is canonicalized through its nearest existing
 * ancestor: the ancestor is resolved to its real identity and the (not yet
 * existing) remainder is re-appended verbatim. An unresolvable path falls back to
 * its lexical resolution, which is the conservative direction — the lexical
 * containment test below still applies to it.
 */
function canonicalPath(candidate: string): string {
	const resolved = path.resolve(candidate)
	try {
		return realpathSync(resolved)
	} catch {
		// Fall through: canonicalize through the nearest existing ancestor.
	}
	let ancestor = resolved
	const remainder: string[] = []
	for (;;) {
		const parent = path.dirname(ancestor)
		if (parent === ancestor) return resolved
		const name = path.basename(ancestor)
		ancestor = parent
		if (name.length > 0) remainder.unshift(name)
		try {
			return path.join(realpathSync(ancestor), ...remainder)
		} catch {
			// Keep walking up.
		}
	}
}

/**
 * ACT-CLINEMM-VP-03-C1 (W2) — COMPONENT-AWARE CONTAINMENT.
 *
 * The predecessor compared the RELATIVE string's prefix, so an ordinary
 * workspace directory whose name begins with two dots (`..scratch/`) was
 * classified as "outside", and a symbolic link was not seen at all. Containment
 * is decided here by PATH COMPONENTS: a candidate is inside a root only when the
 * relative path is not absolute and its FIRST component is not the parent
 * reference `..`.
 */
function isContainedIn(candidate: string, root: string): boolean {
	const relative = path.relative(root, candidate)
	if (relative.length === 0) return true
	if (path.isAbsolute(relative)) return false
	const components = relative.split(path.sep)
	return components[0] !== ".."
}

/** Whether `candidate` is inside (or identical to) one of the resolved roots. */
function isInsideAnyRoot(candidate: string, roots: readonly string[]): boolean {
	for (const root of roots) {
		// LEXICAL identity (the caller's own spelling) and CANONICAL identity (the
		// real target on this filesystem) are BOTH decided: a store is refused when
		// EITHER says it lives inside a workspace.
		if (isContainedIn(path.resolve(candidate), path.resolve(root))) return true
		if (isContainedIn(canonicalPath(candidate), canonicalPath(root))) return true
	}
	return false
}

/**
 * The canonical definition digest of ONE validated predicate.
 *
 * It covers every material field — the structured invocation, the working
 * directory, the deadline, the subject scope, the oracle identity AND the policy
 * closure — so a "same identity, different meaning" substitution can never
 * inherit an earlier authorization. The oracle and policy BYTES are pinned
 * separately (`predicateIdentities`), because a definition digest cannot see a
 * file that is edited after the authorization was written.
 */
export function predicateDefinitionDigest(entry: TWLTrustedVerificationCatalogEntry): string {
	const canonical = JSON.stringify({
		id: entry.checkId,
		description: entry.description,
		requiredAssurance: entry.requiredAssurance,
		applicableArtifacts: [...entry.applicableArtifacts],
		runtime: entry.runtime,
		argv: [...entry.argv],
		cwdRelative: entry.cwdRelative,
		executionDeadlineMs: entry.executionDeadlineMs,
		successCriterion: entry.successCriterion,
		oracleRelativePath: entry.oracleRelativePath,
		verificationPolicyFiles: [...entry.verificationPolicyFiles],
		relevantPaths: [...entry.relevantPaths],
	})
	return createHash("sha256").update(canonical).digest("hex")
}

/**
 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W1.2) — THE ONE POLICY-CLOSURE
 * CONSERVATION RULE.
 *
 * THE DEFECT THIS CLOSES. Three boundaries compare an approved policy closure
 * with the authorized one — this resolver, the plural obligation composition and
 * the singular task-level declaration. The resolver has always rejected a
 * duplicated member, but the two DOWNSTREAM boundaries compared only LENGTH and
 * MEMBERSHIP, so an approval pinning `[a, a]` satisfied a definition declaring
 * `[a, b]`: the same length, and every pinned member is a member of the
 * authorized set. A closure that has lost a required member and gained a
 * duplicate is not that closure, so it must never be conserved.
 *
 * ONE RULE, THREE CALLERS. Exact multiset equality, decided component-wise:
 * equal cardinality, no duplicated member on EITHER side, and every pinned
 * member present in the authorized set. Reusing the single rule is what stops
 * the boundaries from drifting apart again.
 */
export function policyClosureConservedExactly(
	approved: readonly { readonly relativePath: string }[],
	authorized: readonly string[],
): boolean {
	const approvedPaths = approved.map((file) => file.relativePath.replace(/\\/g, "/"))
	const authorizedPaths = authorized.map((file) => file.replace(/\\/g, "/"))
	if (approvedPaths.length !== authorizedPaths.length) return false
	// A duplicate makes the closure identity ambiguous on EITHER side: two
	// different closures would then satisfy the same expectation.
	if (new Set(approvedPaths).size !== approvedPaths.length) return false
	if (new Set(authorizedPaths).size !== authorizedPaths.length) return false
	return approvedPaths.every((file) => authorizedPaths.includes(file))
}

/**
 * The live identity of one authorized file, read from the ACTUAL working copy.
 *
 * `null` is a refusal, never an empty identity: an inaccessible file is not an
 * authorization. The digest is BARE HEX — the incumbent producer's own format —
 * so it compares with a committed receipt identity without translation.
 */
function liveFileDigest(workspaceRoot: string, relativePath: string): string | null {
	const normalized = relativePath.replace(/\\/g, "/")
	if (normalized.length === 0 || path.isAbsolute(normalized)) return null
	const root = path.resolve(workspaceRoot)
	const candidate = path.resolve(root, normalized)
	const relative = path.relative(root, candidate)
	if (relative.startsWith("..") || path.isAbsolute(relative)) return null
	try {
		return createHash("sha256").update(readFileSync(candidate)).digest("hex")
	} catch {
		return null
	}
}

/** The trusted host inputs of one authorization resolution. */
export interface TWLOperatorAuthorizedPackInput {
	/**
	 * The VERIFICATION SUBJECT roots of this activation — the engineering subject
	 * whose predicates are authorized and executed.
	 *
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W2.1): this is the population the
	 * authorization SCOPE is matched against and the root the oracle and policy
	 * bytes are hashed beneath. It is deliberately NOT the whole workspace
	 * population: applicability, hashing and execution must all name the SAME
	 * repository, so a second workspace folder can never become the subject of an
	 * authorization that was written for the first.
	 */
	readonly workspaceRoots?: readonly string[] | undefined
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W2.1) — THE COMPLETE WORKSPACE
	 * SECURITY-ROOT POPULATION OF THIS ACTIVATION.
	 *
	 * Containment of the operator store is a different question from subject
	 * identity. A store inside ANY open workspace folder is repository content,
	 * so it cannot confer trust — even when that folder is not the folder being
	 * verified. When supplied, this population (and only this population) decides
	 * containment; when omitted, `workspaceRoots` is used, which is exactly the
	 * predecessor behaviour for every caller that has one population.
	 */
	readonly securityRoots?: readonly string[] | undefined
	/**
	 * ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C1 (W1) — WHETHER THE COMPLETE
	 * WORKSPACE-ROOT POPULATION WAS ESTABLISHED.
	 *
	 * `undefined`/`true` is the incumbent contract: the caller supplied a real
	 * population, so `securityRoots` (or `workspaceRoots`) decides containment.
	 * `false` means the population could NOT be established — unavailable,
	 * uninitialized or failed discovery — which is ABSENCE OF EVIDENCE rather than
	 * evidence that nothing is open. An authorization store that exists under those
	 * conditions is then refused, because containment cannot be decided for it.
	 *
	 * A store that does not exist carries no authority, so the ordinary `absent`
	 * case — and with it every legacy no-pack activation — is preserved exactly.
	 */
	readonly securityRootPopulationEstablished?: boolean | undefined
	/** The environment to read; `process.env` when omitted. */
	readonly env?: NodeJS.ProcessEnv | undefined
}

const STORE_FIELDS: ReadonlySet<string> = new Set(["schemaVersion", "authorizations"])
const AUTHORIZATION_FIELDS: ReadonlySet<string> = new Set(["workspaceScope", "pack", "predicates"])
const AUTHORIZED_PREDICATE_FIELDS: ReadonlySet<string> = new Set(["id", "definitionDigest", "oracle", "verificationPolicyFiles"])
const AUTHORIZED_FILE_FIELDS: ReadonlySet<string> = new Set(["relativePath", "digest"])

/** One authorized file identity, read strictly from the operator store. */
function readAuthorizedFile(value: unknown, field: string): TWLOperatorAuthorizedFileIdentity | string {
	if (!isPlainObject(value)) return `"${field}" must be an object naming one authorized file`
	const unknown = unknownField(value, AUTHORIZED_FILE_FIELDS)
	if (unknown !== undefined) return `"${field}" carries the unknown field "${unknown}"`
	const relativePath = value.relativePath
	const digest = value.digest
	if (typeof relativePath !== "string" || relativePath.trim().length === 0) {
		return `"${field}.relativePath" must name one workspace-relative file`
	}
	if (typeof digest !== "string" || !/^[0-9a-f]{64}$/.test(digest)) {
		return `"${field}.digest" must be the bare hex sha256 of the authorized file`
	}
	return { relativePath, digest }
}

/**
 * Read one authorized predicate identity, strictly.
 *
 * A missing digest is refused rather than derived: deriving it from the CURRENT
 * workspace bytes would make the authorization follow the file instead of
 * pinning it, which is exactly the substitution this record exists to prevent.
 */
function readAuthorizedPredicate(value: unknown, index: number): TWLOperatorAuthorizedPredicateIdentity | string {
	if (!isPlainObject(value)) return `predicates[${index}] must be an object`
	const unknown = unknownField(value, AUTHORIZED_PREDICATE_FIELDS)
	if (unknown !== undefined) return `predicates[${index}] carries the unknown field "${unknown}"`
	const id = value.id
	if (typeof id !== "string" || id.trim().length === 0 || id !== id.trim()) {
		return `predicates[${index}].id must be one predicate identity of the authorized pack`
	}
	const definitionDigest = value.definitionDigest
	if (typeof definitionDigest !== "string" || !/^[0-9a-f]{64}$/.test(definitionDigest)) {
		return `predicates[${index}].definitionDigest must be the bare hex sha256 of the authorized definition`
	}
	const oracle = readAuthorizedFile(value.oracle, `predicates[${index}].oracle`)
	if (typeof oracle === "string") return oracle
	const declaredPolicy = value.verificationPolicyFiles
	if (!Array.isArray(declaredPolicy) || declaredPolicy.length === 0) {
		return `predicates[${index}].verificationPolicyFiles must declare at least one authorized file`
	}
	const policy: TWLOperatorAuthorizedFileIdentity[] = []
	for (let position = 0; position < declaredPolicy.length; position += 1) {
		const identity = readAuthorizedFile(declaredPolicy[position], `predicates[${index}].verificationPolicyFiles[${position}]`)
		if (typeof identity === "string") return identity
		policy.push(identity)
	}
	return {
		predicateId: id,
		definitionDigest,
		oracle,
		verificationPolicyFiles: Object.freeze(policy),
	}
}

/**
 * Resolve the operator-owned authorization into the incumbent trusted catalog.
 *
 * ORDER IS AUTHORITY. The store location is containment-checked BEFORE it is
 * read, so no repository content can ever be parsed as a trust decision; a
 * missing store or an unmatched workspace is `absent` (incumbent behaviour
 * exactly); everything else that cannot be established is a NAMED refusal, never
 * a partially admitted catalog.
 */
export function resolveOperatorAuthorizedVerificationPack(
	input: TWLOperatorAuthorizedPackInput = {},
): TWLOperatorAuthorizedPackResolution {
	const env = input.env ?? process.env
	const roots = normalizedRoots(input.workspaceRoots)
	// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W2.1) — CONTAINMENT IS DECIDED OVER THE
	// COMPLETE WORKSPACE POPULATION, subject identity over the SUBJECT roots.
	//
	// A store inside ANY open workspace folder is repository content: an editor
	// window with two folders makes a `.cline/` directory in the SECOND folder just
	// as model-writable as one in the first. Deciding containment over the subject
	// alone therefore authorized a workspace-contained store whenever it happened
	// to live beside — rather than inside — the folder being verified.
	const containmentRoots =
		input.securityRoots === undefined ? roots : [...new Set([...roots, ...normalizedRoots(input.securityRoots)])]
	// ACT-CLINEMM-VP-03-C1 (W2) — A RELATIVE CONFIGURED STORE IS REFUSED.
	//
	// `path.resolve` would silently anchor a relative value to the process working
	// directory, which is exactly the repository the activation is working on. The
	// operator-owned store is an ABSOLUTE operator statement or it is nothing.
	const configured = env[TWL_OPERATOR_PACK_AUTHORIZATION_STORE_ENV]
	if (typeof configured === "string" && configured.trim().length > 0 && !path.isAbsolute(configured.trim())) {
		return refusedResolution(
			"relative_store_path",
			`the configured operator authorization store "${configured.trim()}" is not an absolute path, so it does not name a canonical operator-owned location`,
		)
	}
	const storePath = defaultOperatorPackAuthorizationStorePath(env)

	// ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C1 (W1) — NO CONTAINMENT EVIDENCE, NO
	// EXTERNAL AUTHORIZATION.
	//
	// `COMPLETE_SECURITY_ROOT_POPULATION_UNESTABLISHED
	//    -> EXTERNAL_PACK_AUTHORIZATION_WITHHELD`
	//
	// The containment check below is only meaningful against the COMPLETE set of
	// open workspace folders. When that population could not be established, the
	// subject-derived fallback would declare a store committed in ANOTHER open
	// folder to be outside every workspace, and it would then be read as
	// operator-owned trust. A store that exists in that state is therefore refused
	// BEFORE it is read.
	//
	// The refusal is scoped to the EXTERNAL authority this resolver introduces: a
	// store that does not exist is still `absent`, so no legacy no-pack activation
	// changes behaviour.
	if (input.securityRootPopulationEstablished === false) {
		if (!existsSync(storePath)) {
			return {
				kind: "absent",
				detail: `no operator verification-pack authorization store exists at "${storePath}"`,
			}
		}
		return refusedResolution(
			"security_root_population_unestablished",
			`the complete workspace-root population of this activation could not be established, so the authorization store "${storePath}" cannot be shown to lie outside every workspace root`,
		)
	}

	// 1. A trust decision that lives INSIDE the workspace is not a trust decision.
	// A workspace-relative setting, a committed `.vscode/` entry or a model-written
	// file therefore cannot grant anything: it is refused before it is read.
	if (isInsideAnyRoot(storePath, containmentRoots)) {
		return refusedResolution(
			"store_inside_workspace",
			`the operator authorization store "${storePath}" resolves inside a workspace root, so it cannot confer trust`,
		)
	}
	// 2. No store is the ORDINARY case: every incumbent caller is unaffected.
	if (!existsSync(storePath)) {
		return {
			kind: "absent",
			detail: `no operator verification-pack authorization store exists at "${storePath}"`,
		}
	}

	let text: string
	try {
		text = readFileSync(storePath, "utf8")
	} catch {
		return refusedResolution("store_unreadable", `the operator authorization store "${storePath}" cannot be read`)
	}

	let parsed: unknown
	try {
		parsed = JSON.parse(text)
	} catch {
		return refusedResolution("store_malformed", `the operator authorization store "${storePath}" is not JSON`)
	}
	if (!isPlainObject(parsed)) {
		return refusedResolution("store_malformed", "the operator authorization store must be a JSON object")
	}
	const unknownStoreField = unknownField(parsed, STORE_FIELDS)
	if (unknownStoreField !== undefined) {
		return refusedResolution(
			"store_malformed",
			`the operator authorization store carries the unknown field "${unknownStoreField}"`,
		)
	}
	if (parsed.schemaVersion !== TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION) {
		return refusedResolution(
			"unsupported_schema_version",
			`schemaVersion ${JSON.stringify(parsed.schemaVersion)} is not the supported version ${TWL_OPERATOR_PACK_AUTHORIZATION_SCHEMA_VERSION}`,
		)
	}
	const declared = parsed.authorizations
	if (!Array.isArray(declared)) {
		return refusedResolution("store_malformed", `"authorizations" must be an array of operator authorizations`)
	}

	// 3. SCOPE IS PART OF THE AUTHORIZATION. The same pack authorized for another
	// repository confers nothing here, so an unmatched activation is `absent`.
	const scopes: { entry: Record<string, unknown>; scope: string }[] = []
	for (const entry of declared) {
		if (!isPlainObject(entry)) {
			return refusedResolution("store_malformed", "every authorization must be an object")
		}
		const unknownEntryField = unknownField(entry, AUTHORIZATION_FIELDS)
		if (unknownEntryField !== undefined) {
			return refusedResolution("store_malformed", `an authorization carries the unknown field "${unknownEntryField}"`)
		}
		const scope = entry.workspaceScope
		if (typeof scope !== "string" || scope.trim().length === 0 || !path.isAbsolute(scope.trim())) {
			return refusedResolution(
				"store_malformed",
				`"workspaceScope" must be the ABSOLUTE path of the workspace this authorization applies to`,
			)
		}
		scopes.push({ entry, scope: path.resolve(scope.trim()) })
	}
	const matching = scopes.filter((candidate) => roots.includes(candidate.scope))
	if (matching.length === 0) {
		return {
			kind: "absent",
			detail: `the operator authorization store carries no authorization for this workspace`,
		}
	}
	if (matching.length > 1) {
		return refusedResolution(
			"ambiguous_workspace_scope",
			`the operator authorization store declares ${matching.length} authorizations for the same workspace, so the authorized pack is ambiguous`,
		)
	}

	return resolveAuthorizedEntry(matching[0].entry, matching[0].scope, storePath)
}

/**
 * Admit ONE workspace-scoped authorization, or refuse it by name.
 *
 * THREE INDEPENDENT CHECKS, each of which alone defeats a substitution:
 *
 *   1. the embedded pack is validated by the STRICT incumbent schema — an
 *      invalid pack admits nothing, so no partial catalog exists;
 *   2. the pin must describe EXACTLY the pack's predicate set, and each pinned
 *      DEFINITION digest must equal the digest recomputed from the validated
 *      definition, so "same identity, different meaning" is refused;
 *   3. the pinned ORACLE and POLICY bytes must equal the bytes that are actually
 *      in the workspace NOW, so approving a definition can never silently
 *      authorize arbitrary oracle bytes discovered later.
 */
function resolveAuthorizedEntry(
	entry: Record<string, unknown>,
	workspaceScope: string,
	storePath: string,
): TWLOperatorAuthorizedPackResolution {
	const packResolution = validateVerificationPack(entry.pack)
	if (packResolution.kind === "refused") {
		return refusedResolution(
			"pack_refused",
			`the authorized candidate pack was refused by the strict verification-pack schema: ${packResolution.reason}: ${packResolution.detail}`,
		)
	}
	const pack = packResolution.pack

	const declared = entry.predicates
	if (!Array.isArray(declared)) {
		return refusedResolution(
			"store_malformed",
			`the authorization for "${workspaceScope}" must pin its predicates in "predicates"`,
		)
	}
	const pinned: TWLOperatorAuthorizedPredicateIdentity[] = []
	for (let index = 0; index < declared.length; index += 1) {
		const identity = readAuthorizedPredicate(declared[index], index)
		if (typeof identity === "string") {
			return refusedResolution("store_malformed", `the authorization for "${workspaceScope}" is unusable: ${identity}`)
		}
		if (pinned.some((candidate) => candidate.predicateId === identity.predicateId)) {
			return refusedResolution(
				"authorized_predicate_set_mismatch",
				`the authorization for "${workspaceScope}" pins the predicate identity "${identity.predicateId}" more than once`,
			)
		}
		pinned.push(identity)
	}

	// THE COMPOSED CATALOG IS THE INCUMBENT ONE, from the incumbent composer.
	// No admitted/required identity is declared: an independent pack is never
	// required to carry a ClineMM identity, and its own identities are its own.
	//
	// THE DECLARED VALUE IS COMPOSED, NOT THE NORMALIZED ONE. `validateVerificationPack`
	// returns a NORMALIZED pack (its predicates carry `applicableArtifacts`), and the
	// strict composer rejects that shape by design — so re-composing the validated
	// value would refuse every valid authorization. The declared `entry.pack` is the
	// operator's own bytes, and it is validated by the composer itself.
	const composition = composeTrustedVerificationCatalog({ packs: [entry.pack] })
	if (composition.kind !== "composed") {
		return refusedResolution(
			"catalog_refused",
			`the authorized pack could not be composed into a trusted catalog: ${composition.reason}: ${composition.detail}`,
		)
	}
	const catalog = composition.catalog

	// THE MANDATORY SET IS CONSERVED, OR NOTHING IS AUTHORIZED.
	const packIdentities = catalog.identities
	const pinnedIdentities = pinned.map((candidate) => candidate.predicateId)
	if (packIdentities.length !== pinnedIdentities.length) {
		return refusedResolution(
			"authorized_predicate_set_mismatch",
			`the authorization pins ${pinnedIdentities.length} predicate(s) but the authorized pack declares ${packIdentities.length}`,
		)
	}
	const verified: TWLOperatorAuthorizedPredicateIdentity[] = []
	for (const identity of pinned) {
		const catalogEntry = catalog.entryFor(identity.predicateId)
		// Unreachable after the set conservation above; kept as a total answer.
		if (catalogEntry === undefined) {
			return refusedResolution(
				"authorized_predicate_set_mismatch",
				`the authorization pins "${identity.predicateId}", which the authorized catalog does not admit`,
			)
		}
		const recomputed = predicateDefinitionDigest(catalogEntry)
		if (recomputed !== identity.definitionDigest) {
			return refusedResolution(
				"definition_digest_mismatch",
				`the pinned definition digest of "${identity.predicateId}" does not match the authorized definition (authorized ${identity.definitionDigest}, recomputed ${recomputed}), so the pack changed after it was authorized`,
			)
		}
		// ACT-CLINEMM-VP-03-C1 (W1) — THE PINNED ORACLE IDENTITY IS THE CATALOG
		// ENTRY'S ORACLE, OR NOTHING IS AUTHORIZED.
		//
		// A pin that names a DIFFERENT file whose bytes happen to match its own
		// digest would authorize bytes the invocation never executes: the catalog
		// entry still dispatches `catalogEntry.oracleRelativePath`. The identity is
		// therefore bound by PATH as well as by digest.
		if (identity.oracle.relativePath !== catalogEntry.oracleRelativePath) {
			return refusedResolution(
				"oracle_identity_mismatch",
				`the authorized oracle of "${identity.predicateId}" is "${catalogEntry.oracleRelativePath}" but the authorization pins "${identity.oracle.relativePath}", so the approved bytes are not the executed oracle`,
			)
		}
		// ACT-CLINEMM-VP-03-C1 (W1) — THE POLICY CLOSURE IS CONSERVED EXACTLY.
		//
		// A pin that OMITS a required closure member would shrink the inputs the
		// invocation is authorized to evaluate, and a pin that ADDS an unrelated
		// file would widen it. Both are refused, and so is a duplicated member,
		// because a duplicate makes the closure identity ambiguous.
		const authorizedClosure = [...catalogEntry.verificationPolicyFiles]
		const pinnedClosure = identity.verificationPolicyFiles.map((file) => file.relativePath)
		// ACT-CLINEMM-VP-03-C1-CONTINUATION-03 (W1.2) — THE SAME RULE THE
		// DOWNSTREAM BOUNDARIES NOW USE. Capacity, duplication on either side and
		// exact membership are one decision, so a closure cannot satisfy the
		// expectation because its length and membership happened to agree.
		if (!policyClosureConservedExactly(identity.verificationPolicyFiles, authorizedClosure)) {
			if (new Set(pinnedClosure).size !== pinnedClosure.length) {
				return refusedResolution(
					"policy_closure_mismatch",
					`the authorization for "${identity.predicateId}" pins the same policy-closure file more than once`,
				)
			}
			return refusedResolution(
				"policy_closure_mismatch",
				`the authorization for "${identity.predicateId}" pins the policy closure [${pinnedClosure.join(", ")}] but the authorized definition declares [${authorizedClosure.join(", ")}]`,
			)
		}
		const liveOracle = liveFileDigest(workspaceScope, identity.oracle.relativePath)
		if (liveOracle === null) {
			return refusedResolution(
				"oracle_digest_mismatch",
				`the authorized oracle "${identity.oracle.relativePath}" of "${identity.predicateId}" cannot be read inside "${workspaceScope}", so there is no expectation to execute`,
			)
		}
		if (liveOracle !== identity.oracle.digest) {
			return refusedResolution(
				"oracle_digest_mismatch",
				`the oracle "${identity.oracle.relativePath}" of "${identity.predicateId}" is not the authorized oracle bytes (authorized ${identity.oracle.digest}, found ${liveOracle}), so a pack approval cannot authorize newly discovered oracle content`,
			)
		}
		for (const policyFile of identity.verificationPolicyFiles) {
			const livePolicy = liveFileDigest(workspaceScope, policyFile.relativePath)
			if (livePolicy === null) {
				return refusedResolution(
					"policy_digest_mismatch",
					`the authorized policy-closure file "${policyFile.relativePath}" of "${identity.predicateId}" cannot be read inside "${workspaceScope}"`,
				)
			}
			if (livePolicy !== policyFile.digest) {
				return refusedResolution(
					"policy_digest_mismatch",
					`the policy-closure file "${policyFile.relativePath}" of "${identity.predicateId}" is not the authorized bytes (authorized ${policyFile.digest}, found ${livePolicy})`,
				)
			}
		}
		verified.push({
			predicateId: identity.predicateId,
			definitionDigest: identity.definitionDigest,
			oracle: identity.oracle,
			verificationPolicyFiles: identity.verificationPolicyFiles,
		})
	}

	return {
		kind: "authorized",
		pack,
		packIdentity: verificationPackIdentity(pack),
		workspaceScope,
		authorizationStorePath: storePath,
		predicateIdentities: Object.freeze(verified),
		catalog,
	}
}

/**
 * ACT-CLINEMM-VP-03 (W4) — A REFUSED AUTHORIZATION IS AN EXPLICIT NON-SUCCESS.
 *
 * Mirrors the incumbent provisioning assertion: a LAWFUL ABSENCE (no store, or an
 * authorization scoped to another workspace) is silent and preserves every
 * incumbent behaviour, while a store this activation MATCHED but that cannot be
 * admitted is a REFUSAL. Attaching anyway would silently fall back to the
 * built-in catalog, i.e. treat a rejected authorization as if the operator had
 * never acted — which is exactly the false success this ACT forbids.
 */
export function assertOperatorAuthorizedPackProvisioning(resolution: TWLOperatorAuthorizedPackResolution): void {
	if (resolution.kind !== "refused") return
	throw new TWLOperatorPackProvisioningError(
		`the operator-authorized verification pack cannot be provisioned for this activation: ${resolution.reason}: ${resolution.detail}`,
	)
}

/** The named refusal a caller cannot mistake for "nothing was authorized". */
export class TWLOperatorPackProvisioningError extends Error {
	constructor(message: string) {
		super(`[twl-operator-pack-provisioning] ${message}`)
		this.name = "TWLOperatorPackProvisioningError"
	}
}
