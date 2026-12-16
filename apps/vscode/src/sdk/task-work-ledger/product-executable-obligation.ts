/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W1/W2) —
 * HOST-OWNED ADMISSION OF ONE EXECUTABLE OBLIGATION AND ITS PREDICATE.
 *
 * THE DEFECT THIS REPAIRS (R1/R2/R3, measured in W0)
 * -------------------------------------------------
 * DEV-04 provisioned a task-level executable authority whose
 * `resolveProductAuthorizedCheck` answered with the SAME check for EVERY
 * committed `executable_verification` obligation, and its product profile
 * declared no `authorizedOracle`. Two consequences were established by
 * execution:
 *
 *   - obligation identity was not predicate authorization: an obligation the
 *     host never authorized inherited the task-level predicate and could
 *     settle from it;
 *   - a committed oracle substitution settled the obligation, because the
 *     check's trusted expectation was never part of the authorized definition.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * The HOST's own admission step for the ONE supported executable obligation. It
 * derives the authorized predicate from host facts and from the TRUSTED oracle
 * bytes read AT THE IDENTITY BOUNDARY — before the model runs:
 *
 *   spec (host data) + authorized working copy
 *     -> trusted oracle bytes (workspace-relative, containment checked)
 *        -> `declareAuthorizedLocalCheck({ ..., authorizedOracle })`
 *           -> one admitted obligation: itemId + its own predicate
 *
 * The obligation identity and the predicate are therefore related by the HOST,
 * not by a task-level default. `provisionProductExecutableVerification` answers
 * with a check ONLY for an obligation named here.
 *
 * WHAT IT REFUSES
 * ---------------
 * Every missing premise yields `null` — no authority at all, which preserves the
 * incumbent fail-closed behaviour:
 *
 *   - an empty obligation identity, title or verification condition;
 *   - no authorized working copy, or an oracle path outside it;
 *   - unreadable oracle bytes (an unavailable expectation is not an
 *     authorization);
 *   - a stronger assurance class than the local engineering check can
 *     establish. A weaker local observation must never silently satisfy a
 *     stronger requirement.
 *
 * The model has no channel to this module: it is called from the production
 * attach seam with host data, and nothing here is reachable through the
 * model-facing ledger tool.
 */

import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import path from "node:path"

import {
	declareAuthorizedLocalCheck,
	type TWLAuthorizedLocalCheck,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"
import {
	policyClosureConservedExactly,
	type TWLOperatorAuthorizedPredicateIdentity,
} from "./operator-authorized-verification-pack"

/** The only assurance class the local engineering check can establish. */
const SUPPORTED_ASSURANCE: TWLLocalAssuranceRequirement = "LOCAL_ENGINEERING_CHECK"

/**
 * The HOST's specification of the one executable obligation it authorizes.
 *
 * Every field is host data. `oracleRelativePath` is the file whose bytes are the
 * trusted expectation: it is digested HERE, from the working copy the host
 * already admitted, and it is automatically part of `relevantPaths` so the
 * producer observes and re-verifies exactly those bytes.
 */
export interface TWLProductExecutableObligationSpec {
	readonly itemId: string
	readonly title: string
	readonly verificationCondition: string
	readonly executable: string
	readonly argv: readonly string[]
	readonly cwdRelative?: string
	readonly executionDeadlineMs: number
	readonly relevantPaths: readonly string[]
	/** Workspace-relative path of the file whose bytes are the trusted oracle. */
	readonly oracleRelativePath: string
	/**
	 * ACT-CLINEMM-DEV-02C-02 (F94, W2.3) — THE HOST-DECLARED VERIFICATION-POLICY
	 * CLOSURE of this predicate.
	 *
	 * The oracle pins the DISPATCH. These are the remaining inputs that decide
	 * what the dispatch EVALUATES (for the canonical typecheck contract: the
	 * compiler projects it composes). They are digested HERE, at the identity
	 * boundary, from the working copy the host already admitted, and they are
	 * re-hashed by the producer immediately before every invocation.
	 *
	 * Omitting this field keeps the incumbent single-file behaviour exactly.
	 */
	readonly verificationPolicyFiles?: readonly string[]
	/**
	 * The assurance the host DEMANDS for this obligation. Omitted means the
	 * class this profile can establish (`LOCAL_ENGINEERING_CHECK`).
	 */
	readonly requiredAssurance?: TWLLocalAssuranceRequirement
	/**
	 * ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — THE OPERATOR-APPROVED
	 * IDENTITY OF THIS PREDICATE, THREADED THROUGH THE HANDOFF.
	 *
	 * THE DEFECT THIS CLOSES. `oracleDigest` used to be derived from the LIVE
	 * working copy at admission, so an oracle edited AFTER the operator
	 * authorized it was admitted under its NEW digest: the approval was
	 * authoritative only up to the resolver, and the modifier's bytes were
	 * independently authorized by hashing them.
	 *
	 * When this field is present, admission ASKS THE QUESTION THE APPROVAL
	 * ANSWERS — "are the current bytes the approved bytes?" — instead of
	 * "what are the current bytes?". The approved digest is the only value
	 * that can be declared, so a mismatch REFUSES rather than reauthorizes.
	 *
	 * Omitted means the incumbent behaviour EXACTLY: a built-in caller without
	 * an external authorization keeps deriving its identity from the working
	 * copy it already admitted, and its recorded digest identities are
	 * unchanged. It is populated only by the operator-authorized pack handoff.
	 */
	readonly approvedIdentity?: TWLOperatorAuthorizedPredicateIdentity | undefined
}

/** One admitted obligation and ITS OWN authorized predicate. */
export interface TWLAdmittedProductExecutableObligation {
	readonly itemId: string
	readonly title: string
	readonly verificationCondition: string
	readonly check: TWLAuthorizedLocalCheck
	/**
	 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1-A1 (DEV-04-C1-A1,
	 * W2) — THE TRUSTED ORACLE IDENTITY THIS ADMISSION ACTUALLY DECLARED.
	 *
	 * Exposed so the identity boundary can RECORD what it authorized and compare a
	 * later admission against that record. Without it, every re-attachment would
	 * silently re-derive the expectation from whatever the oracle file happens to
	 * contain NOW, which would reauthorize a modified oracle merely by hashing its
	 * current bytes.
	 */
	readonly oracleDigest: string
}

/** Lexical containment: the oracle must be inside the authorized working copy. */
function oraclePathInsideWorkspace(workspaceRoot: string, relativePath: string): string | null {
	const normalized = relativePath.replace(/\\/g, "/")
	if (normalized.length === 0) return null
	if (path.isAbsolute(normalized)) return null
	const root = path.resolve(workspaceRoot)
	const candidate = path.resolve(root, normalized)
	const relative = path.relative(root, candidate)
	if (relative.startsWith("..") || path.isAbsolute(relative)) return null
	return candidate
}

/**
 * Admit the host's ONE executable obligation, or return `null`.
 *
 * `null` is a genuine answer: this session has no authorized executable route
 * for this obligation, and the incumbent fail-closed behaviour is preserved.
 */
export function admitProductExecutableObligation(input: {
	readonly spec: TWLProductExecutableObligationSpec
	readonly workspaceRoot: string | undefined
}): TWLAdmittedProductExecutableObligation | null {
	const itemId = input.spec.itemId.trim()
	const title = input.spec.title.trim()
	const verificationCondition = input.spec.verificationCondition.trim()
	if (itemId.length === 0 || title.length === 0 || verificationCondition.length === 0) return null

	// A STRONGER ASSURANCE CANNOT BE SILENTLY SATISFIED BY A WEAKER LOCAL CHECK.
	const required = input.spec.requiredAssurance ?? SUPPORTED_ASSURANCE
	if (required !== SUPPORTED_ASSURANCE) return null

	const workspaceRoot = (input.workspaceRoot ?? "").trim()
	if (workspaceRoot.length === 0) return null

	const oracleRelativePath = input.spec.oracleRelativePath.replace(/\\/g, "/")
	const approved = input.spec.approvedIdentity
	// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — AN APPROVED IDENTITY BINDS THE
	// ADMISSION TO THE OPERATOR'S OWN PREDICATE, OR NOTHING IS ADMITTED.
	//
	// Three independent facts are required before the approved bytes can be
	// DECLARED, and each one alone defeats a substitution:
	//
	//   1. the identity must name THIS obligation, so one predicate's approval
	//      cannot stand in for another's;
	//   2. the approved oracle must be the oracle this specification dispatches,
	//      so approving a definition can never authorize a different file;
	//   3. the approved bytes must BE the current bytes. This is the inversion the
	//      defect turned on: the question is no longer "what do the current bytes
	//      hash to?" (which reauthorizes a modified oracle) but "are the current
	//      bytes the approved bytes?".
	if (approved !== undefined && approved.predicateId.trim() !== itemId) return null

	const oraclePath = oraclePathInsideWorkspace(workspaceRoot, oracleRelativePath)
	if (oraclePath === null) return null
	let liveOracleDigest: string
	try {
		// THE PRODUCER'S OWN IDENTITY FORMAT: the local engineering check
		// re-hashes the LIVE oracle bytes with `digestWorkspaceFile`, which
		// emits BARE HEX. Declaring a prefixed digest would never match, and
		// every execution would be refused as `oracle_not_authorized`.
		liveOracleDigest = createHash("sha256").update(readFileSync(oraclePath)).digest("hex")
	} catch {
		// An expectation the host cannot read is not an authorization.
		return null
	}
	// THE DECLARED IDENTITY IS THE APPROVED ONE WHEN AN APPROVAL EXISTS.
	const oracleDigest = approved === undefined ? liveOracleDigest : approved.oracle.digest
	if (approved !== undefined) {
		if (approved.oracle.relativePath.replace(/\\/g, "/") !== oracleRelativePath) return null
		// A MISMATCH REFUSES. The modifier's bytes are never reauthorized by
		// hashing them into their own expectation.
		if (liveOracleDigest !== approved.oracle.digest) return null
	}

	const relevantPaths = input.spec.relevantPaths.includes(oracleRelativePath)
		? [...input.spec.relevantPaths]
		: [...input.spec.relevantPaths, oracleRelativePath]

	// ACT-CLINEMM-DEV-02C-02 (F94, W2.3) — THE POLICY CLOSURE IS DIGESTED BY THE
	// HOST, AT THE IDENTITY BOUNDARY, exactly like the oracle.
	//
	// An expectation the host cannot read (absent, unreadable, or outside the
	// authorized working copy) is NOT an authorization: the whole admission is
	// refused rather than silently declaring a narrower policy, because a
	// narrower policy is a weaker proposition carrying this one's name.
	//
	// ACT-CLINEMM-VP-03-C1 CONTINUATION-02 (Q3) — WITH AN APPROVED IDENTITY THE
	// CLOSURE IS CONSERVED EXACTLY, IN BOTH DIRECTIONS. A closure that OMITS an
	// approved member would shrink the inputs the invocation is authorized to
	// evaluate; one that ADDS an unapproved member would widen it; a DUPLICATE
	// makes the identity ambiguous. All three refuse, and so does a member whose
	// current bytes are not the approved bytes.
	const declaredPolicyFiles = input.spec.verificationPolicyFiles ?? []
	if (approved !== undefined) {
		// ACT-CLINEMM-VP-03-C1-CONTINUATION-03-C1 (W5/F5) — THE ONE SHARED RULE.
		//
		// This boundary used to compare LENGTH and MEMBERSHIP independently of the
		// resolver and the plural composition, so an approval pinning `[a, a]`
		// satisfied a definition declaring `[a, b]`. The exact multiset comparison is
		// now the incumbent `policyClosureConservedExactly` helper, not a fourth
		// validation mechanism: equal cardinality, no duplicate on either side and
		// every pinned member present in the authorized closure.
		if (!policyClosureConservedExactly(approved.verificationPolicyFiles, declaredPolicyFiles)) return null
	}
	const approvedPolicyDigests = new Map<string, string>()
	for (const file of approved?.verificationPolicyFiles ?? []) {
		approvedPolicyDigests.set(file.relativePath.replace(/\\/g, "/"), file.digest)
	}
	const authorizedPolicyFiles: { relativePath: string; digest: string }[] = []
	for (const declared of declaredPolicyFiles) {
		const policyRelativePath = declared.replace(/\\/g, "/")
		const policyPath = oraclePathInsideWorkspace(workspaceRoot, policyRelativePath)
		if (policyPath === null) return null
		let livePolicyDigest: string
		try {
			livePolicyDigest = createHash("sha256").update(readFileSync(policyPath)).digest("hex")
		} catch {
			return null
		}
		const approvedPolicyDigest = approvedPolicyDigests.get(policyRelativePath)
		if (approved !== undefined) {
			// Every declared member must carry an approved identity, and the
			// current bytes must be exactly those bytes.
			if (approvedPolicyDigest === undefined) return null
			if (livePolicyDigest !== approvedPolicyDigest) return null
		}
		authorizedPolicyFiles.push({
			relativePath: policyRelativePath,
			digest: approvedPolicyDigest ?? livePolicyDigest,
		})
		if (!relevantPaths.includes(policyRelativePath)) relevantPaths.push(policyRelativePath)
	}

	const check = declareAuthorizedLocalCheck({
		checkId: `product-executable-obligation:${itemId}`,
		executable: input.spec.executable,
		argv: [...input.spec.argv],
		cwdRelative: input.spec.cwdRelative ?? "",
		executionDeadlineMs: input.spec.executionDeadlineMs,
		successCriterion: "exit_status_zero",
		relevantPaths,
		authorizedOracle: { relativePath: oracleRelativePath, digest: oracleDigest },
		...(authorizedPolicyFiles.length === 0 ? {} : { authorizedPolicyFiles }),
	})

	return Object.freeze({ itemId, title, verificationCondition, check, oracleDigest })
}
