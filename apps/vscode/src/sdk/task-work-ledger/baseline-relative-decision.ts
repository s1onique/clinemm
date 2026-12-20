/**
 * ACT-CLINEMM-VE-BRQ-04-A — BASELINE-RELATIVE QUALIFICATION: PURE PRODUCTION
 * DECISION RELATION.
 *
 * WHAT THIS IS
 * ------------
 * The production-source counterpart of the already-qualified pure Dafny model
 * (`tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy`,
 * SHA-256 7ae0539e…a98a1c8). It implements, as PURE, TOTAL, DETERMINISTIC functions
 * over closed typed input domains:
 *
 *   R1  classifyBroPair      — what two normalized observations can legitimately
 *                              establish (PASS / BASELINE_PRESERVED / REGRESSION /
 *                              INDETERMINATE);
 *   R3  stepBroBaselineState — whether an authorized lifecycle operation establishes,
 *                              replaces or authorizes a baseline epoch;
 *   R2  admitBroCredit       — whether a paired comparison can satisfy a specifically
 *                              authorized obligation (absolute vs committed
 *                              non-regression), with ordered typed refusal causes.
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a verdict, NOT a host-issued capability, NOT an authenticated receipt and
 *     NOT permission to settle anything. A result corresponding to
 *     `non_regression_credit` or `absolute_pass` denotes CONDITIONAL SEMANTIC
 *     ELIGIBILITY GIVEN ALL MODELED PREMISES. It is ordinary data, not proof that
 *     the premises hold in the host.
 *   - NOT a host-authoritative runtime fact source. Host-owned facts (observation
 *     identity, current authorization, obligation binding, assurance, current
 *     epoch) are EXPLICIT PURE INPUT VALUES. This module never infers, synthesizes
 *     or authenticates them.
 *   - NOT the incumbent absolute route. `admitBroAbsolute` corresponds ONLY to the
 *     model's abstract independent absolute evidence relation. The real incumbent
 *     absolute validator (`committed-subject-qualification.ts` /
 *     `obligation-verification-settlement.ts`) is untouched and remains the ONLY
 *     production absolute authority.
 *   - NOT I/O, ambient mutable authority, callbacks with effects, external commands
 *     or ledger writes. No imports, no global state, no time, no randomness.
 *   - NOT an Elm/TWL kernel or codec change. No persisted schema, no bridge, no
 *     settlement transition and no credit issuance live here (BRQ-04-B/C).
 *
 * DOMAIN FIDELITY
 * ---------------
 * Identities (repo, subject, definition, runner, observation, invocation, binding)
 * are OPAQUE VALUES: equality is value equality, not cryptographic authenticity.
 * Observation facts (completeness, terminal state, compatibility, stability,
 * anchor, validation, authorization, assurance) are model INPUTS. The relation is
 * TOTAL: invalid, incomplete, incomparable or duplicate observations are all
 * representable and classified fail-closed.
 */

// ---------------------------------------------------------------- identities

/** Opaque model role in one ordered pair. */
export type BroDecisionRole = "baseline" | "subject"

/** Opaque repository identity. */
export type BroDecisionRepoId = string

/** Opaque source identity of a committed subject revision. */
export interface BroDecisionSubjectId {
	readonly commitOid: string
	readonly treeOid: string
	readonly contentDigest: string
}

/** Opaque check-definition identity. */
export interface BroDecisionDefinitionId {
	readonly family: string
	readonly checkId: string
	readonly definitionDigest: string
}

/** Opaque runner identity (executable digest + runtime version). */
export interface BroDecisionRunnerId {
	readonly executableDigest: string
	readonly runtimeVersion: string
}

/** Opaque evidence identity of ONE specific observation (never source-revision equality). */
export type BroDecisionObservationId = string

// ------------------------------------------------------------------- facts

/** Observation completeness. */
export type BroDecisionCompleteness = { readonly kind: "complete" } | { readonly kind: "incomplete"; readonly reason: string }

/**
 * Observation terminal state. Only a bounded Bun family `exit` code is
 * admittable; every other terminal state fails closed in `broTerminalConsistent`.
 */
export type BroDecisionTerminalState =
	| { readonly kind: "exit"; readonly code: number }
	| { readonly kind: "timeout" }
	| { readonly kind: "cancelled" }
	| { readonly kind: "runner_error" }
	| { readonly kind: "unavailable" }
	| { readonly kind: "contradictory" }

/** Policy compatibility. */
export type BroDecisionCompatibility = "compatible" | "incompatible" | "unknown"

/** Stability observation. A single observation is NEVER proof of stability. */
export type BroDecisionStability = "stable" | "unstable" | "unknown"

/** Host anchoring state (model input, not a cryptographic claim). */
export type BroDecisionAnchor = "host_anchored" | "unanchored" | "unknown"

/** Observation validation state (model input). */
export type BroDecisionValidation = "validated" | "unvalidated" | "unknown"

/**
 * A bounded, independently chosen failure signature. Unknown equivalence is NOT
 * inequality: it is an explicit `unknown`, never a distinct text.
 */
export type BroDecisionSignature = { readonly kind: "known"; readonly text: string } | { readonly kind: "unknown" }

/** Per-case outcome. `skip` and `error` are representable and never admitted. */
export type BroDecisionOutcome =
	| { readonly kind: "pass" }
	| { readonly kind: "fail"; readonly signature: BroDecisionSignature }
	| { readonly kind: "skip" }
	| { readonly kind: "error" }

/** One normalized case entry. Raw sequence so duplicate keys stay representable. */
export interface BroDecisionCaseEntry {
	readonly caseId: string
	readonly outcome: BroDecisionOutcome
}

/** One normalized observation of one structured test family. */
export interface BroDecisionObservation {
	readonly role: BroDecisionRole
	readonly repoId: BroDecisionRepoId
	readonly subjectId: BroDecisionSubjectId
	readonly defId: BroDecisionDefinitionId
	readonly runner: BroDecisionRunnerId
	readonly policyRev: string
	readonly oracleEnv: string
	readonly obsId: BroDecisionObservationId
	readonly invocationId: string
	readonly taskId: string
	readonly sessionId: string
	readonly obligationId: string
	readonly requestRevision: number
	readonly baselineEpoch: number
	readonly completeness: BroDecisionCompleteness
	readonly terminal: BroDecisionTerminalState
	readonly compat: BroDecisionCompatibility
	readonly stability: BroDecisionStability
	readonly anchor: BroDecisionAnchor
	readonly validation: BroDecisionValidation
	readonly cases: readonly BroDecisionCaseEntry[]
}

/**
 * Host-authorized comparison scope: the ordered identities and the independent
 * invocation binding of the two roles. A DIFFERENT baseline and subject source is
 * expected; matching source identity between roles is NOT a premise.
 */
export interface BroDecisionScopeAuth {
	readonly repoId: BroDecisionRepoId
	readonly baselineSubject: BroDecisionSubjectId
	readonly currentSubject: BroDecisionSubjectId
	readonly defId: BroDecisionDefinitionId
	readonly runner: BroDecisionRunnerId
	readonly policyRev: string
	readonly oracleEnv: string
	readonly baselineEpoch: number
	readonly baselineInvocation: string
	readonly subjectInvocation: string
}

/** The classified comparison result. */
export type BroDecisionResult = "PASS" | "BASELINE_PRESERVED" | "REGRESSION" | "INDETERMINATE"

// ----------------------------------------------------------- equality helpers

function sameSubjectId(a: BroDecisionSubjectId, b: BroDecisionSubjectId): boolean {
	return a.commitOid === b.commitOid && a.treeOid === b.treeOid && a.contentDigest === b.contentDigest
}

function sameDefinitionId(a: BroDecisionDefinitionId, b: BroDecisionDefinitionId): boolean {
	return a.family === b.family && a.checkId === b.checkId && a.definitionDigest === b.definitionDigest
}

function sameRunnerId(a: BroDecisionRunnerId, b: BroDecisionRunnerId): boolean {
	return a.executableDigest === b.executableDigest && a.runtimeVersion === b.runtimeVersion
}

function sameStringSequence(a: readonly string[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false
	return true
}

// -------------------------------------------------------------- R1 predicates

function uniqueIds(es: readonly BroDecisionCaseEntry[]): boolean {
	for (let i = 0; i < es.length; i += 1) {
		for (let j = i + 1; j < es.length; j += 1) {
			if (es[i]!.caseId === es[j]!.caseId) return false
		}
	}
	return true
}

function seenId(es: readonly BroDecisionCaseEntry[], caseId: string): boolean {
	for (const entry of es) if (entry.caseId === caseId) return true
	return false
}

function executedEntry(entry: BroDecisionCaseEntry): boolean {
	return entry.outcome.kind === "pass" || entry.outcome.kind === "fail"
}

function executedId(es: readonly BroDecisionCaseEntry[], caseId: string): boolean {
	for (const entry of es) {
		if (entry.caseId === caseId && executedEntry(entry)) return true
	}
	return false
}

function allExecuted(es: readonly BroDecisionCaseEntry[]): boolean {
	for (const entry of es) if (!executedEntry(entry)) return false
	return true
}

function requiredUnique(required: readonly string[]): boolean {
	for (let i = 0; i < required.length; i += 1) {
		for (let j = i + 1; j < required.length; j += 1) {
			if (required[i] === required[j]) return false
		}
	}
	return true
}

function inRequired(required: readonly string[], caseId: string): boolean {
	for (const id of required) if (id === caseId) return true
	return false
}

/** Structural relation: at least one executed failing case. */
export function broHasExecutedFailure(es: readonly BroDecisionCaseEntry[]): boolean {
	for (const entry of es) if (entry.outcome.kind === "fail") return true
	return false
}

/**
 * Bounded v1 terminal/result consistency over the narrowly observed Bun runner
 * family (NOT a universal runner law): exit 0 iff no executed failure, exit 1 iff
 * at least one executed failure; every other code and every non-exit terminal
 * fails closed.
 */
export function broTerminalConsistent(terminal: BroDecisionTerminalState, cases: readonly BroDecisionCaseEntry[]): boolean {
	if (terminal.kind !== "exit") return false
	return broHasExecutedFailure(cases) ? terminal.code === 1 : terminal.code === 0
}

/** Two observations describe the same admitted check under the same contract. */
export function broComparable(b: BroDecisionObservation, s: BroDecisionObservation): boolean {
	return (
		b.role === "baseline" &&
		s.role === "subject" &&
		b.repoId === s.repoId &&
		sameDefinitionId(b.defId, s.defId) &&
		sameRunnerId(b.runner, s.runner) &&
		b.policyRev === s.policyRev &&
		b.oracleEnv === s.oracleEnv &&
		b.completeness.kind === "complete" &&
		s.completeness.kind === "complete" &&
		broTerminalConsistent(b.terminal, b.cases) &&
		broTerminalConsistent(s.terminal, s.cases) &&
		b.compat === "compatible" &&
		s.compat === "compatible" &&
		b.stability === "stable" &&
		s.stability === "stable" &&
		b.anchor === "host_anchored" &&
		s.anchor === "host_anchored" &&
		b.validation === "validated" &&
		s.validation === "validated" &&
		uniqueIds(b.cases) &&
		uniqueIds(s.cases)
	)
}

/** Both observations match their RESPECTIVE authorized identities. */
export function broMatchesScopeAuth(b: BroDecisionObservation, s: BroDecisionObservation, a: BroDecisionScopeAuth): boolean {
	return (
		b.repoId === a.repoId &&
		s.repoId === a.repoId &&
		sameDefinitionId(b.defId, a.defId) &&
		sameDefinitionId(s.defId, a.defId) &&
		sameRunnerId(b.runner, a.runner) &&
		sameRunnerId(s.runner, a.runner) &&
		b.policyRev === a.policyRev &&
		s.policyRev === a.policyRev &&
		b.oracleEnv === a.oracleEnv &&
		s.oracleEnv === a.oracleEnv &&
		sameSubjectId(b.subjectId, a.baselineSubject) &&
		sameSubjectId(s.subjectId, a.currentSubject) &&
		b.baselineEpoch === a.baselineEpoch &&
		s.baselineEpoch === a.baselineEpoch &&
		b.invocationId === a.baselineInvocation &&
		s.invocationId === a.subjectInvocation &&
		a.baselineInvocation !== a.subjectInvocation
	)
}

/**
 * Required-case inventory conservation against the AUTHORITATIVE baseline
 * inventory. `required` equals the complete validated baseline case universe;
 * `admitsNewCases` distinguishes closed inventory from an authorized additive
 * extension (additive only — never removes a required case).
 */
export function broInventoryConserved(
	b: BroDecisionObservation,
	s: BroDecisionObservation,
	required: readonly string[],
	admitsNewCases: boolean,
): boolean {
	if (required.length === 0) return false
	if (!requiredUnique(required)) return false
	// no unexplained extra baseline case
	for (const entry of b.cases) if (!inRequired(required, entry.caseId)) return false
	// every required case exists and is executed in the baseline
	for (const id of required) if (!executedId(b.cases, id)) return false
	if (!allExecuted(b.cases)) return false
	// every required case is executed in the candidate
	for (const id of required) if (!executedId(s.cases, id)) return false
	if (!allExecuted(s.cases)) return false
	// closed inventory admits no unapproved candidate case; expansion is additive
	if (!admitsNewCases) {
		for (const entry of s.cases) if (!inRequired(required, entry.caseId)) return false
	}
	return true
}

/** Full R1 admissibility predicate. Any unknown/unsupported premise leaves it false. */
export function broAdmissible(
	b: BroDecisionObservation,
	s: BroDecisionObservation,
	a: BroDecisionScopeAuth,
	required: readonly string[],
	admitsNewCases: boolean,
): boolean {
	return broComparable(b, s) && broMatchesScopeAuth(b, s, a) && broInventoryConserved(b, s, required, admitsNewCases)
}

// ------------------------------------------------------ failure equivalence

function sigOf(outcome: BroDecisionOutcome): BroDecisionSignature {
	return outcome.kind === "fail" ? outcome.signature : { kind: "unknown" }
}

/** Same case identity AND known canonical signature equality; unknown is neither. */
function eqOutcome(bo: BroDecisionOutcome, sig: BroDecisionSignature): boolean {
	if (sig.kind !== "known") return false
	if (bo.kind !== "fail") return false
	if (bo.signature.kind !== "known") return false
	return sig.text === bo.signature.text
}

/** Demonstrably non-equivalent for a baseline entry. */
function novelOutcome(bo: BroDecisionOutcome, sig: BroDecisionSignature): boolean {
	if (bo.kind !== "fail") return true
	if (bo.signature.kind !== "known") return false
	if (sig.kind !== "known") return false
	return sig.text !== bo.signature.text
}

function eqRel(b: readonly BroDecisionCaseEntry[], caseId: string, sig: BroDecisionSignature): boolean {
	for (const entry of b) {
		if (entry.caseId === caseId && eqOutcome(entry.outcome, sig)) return true
	}
	return false
}

function novelRel(b: readonly BroDecisionCaseEntry[], caseId: string, sig: BroDecisionSignature): boolean {
	if (!seenId(b, caseId)) return true
	for (const entry of b) {
		if (entry.caseId === caseId && novelOutcome(entry.outcome, sig)) return true
	}
	return false
}

function unknownRel(b: readonly BroDecisionCaseEntry[], caseId: string, sig: BroDecisionSignature): boolean {
	return seenId(b, caseId) && !eqRel(b, caseId, sig) && !novelRel(b, caseId, sig)
}

function subjectFails(s: BroDecisionObservation): boolean {
	return broHasExecutedFailure(s.cases)
}

function subjectHasUnknownEquivalence(b: BroDecisionObservation, s: BroDecisionObservation): boolean {
	for (const entry of s.cases) {
		if (entry.outcome.kind === "fail" && unknownRel(b.cases, entry.caseId, sigOf(entry.outcome))) return true
	}
	return false
}

function subjectHasNovelFailure(b: BroDecisionObservation, s: BroDecisionObservation): boolean {
	for (const entry of s.cases) {
		if (entry.outcome.kind === "fail" && novelRel(b.cases, entry.caseId, sigOf(entry.outcome))) return true
	}
	return false
}

/**
 * R1 — the EXECUTABLE classification decision, in the frozen contract's ordered
 * specification:
 *   1. admissibility/comparability first (fail closed);
 *   2. clean subject -> PASS;
 *   3. any unresolved necessary equivalence -> INDETERMINATE (conservative v1);
 *   4. any demonstrably novel/non-equivalent failure -> REGRESSION;
 *   5. otherwise a nonempty set of equivalent historical failures ->
 *      BASELINE_PRESERVED.
 * Compares case identities and failure signatures, never aggregate failure count.
 */
export function classifyBroPair(
	b: BroDecisionObservation,
	s: BroDecisionObservation,
	a: BroDecisionScopeAuth,
	required: readonly string[],
	admitsNewCases: boolean,
): BroDecisionResult {
	if (!broAdmissible(b, s, a, required, admitsNewCases)) return "INDETERMINATE"
	if (!subjectFails(s)) return "PASS"
	if (subjectHasUnknownEquivalence(b, s)) return "INDETERMINATE"
	if (subjectHasNovelFailure(b, s)) return "REGRESSION"
	return "BASELINE_PRESERVED"
}

// ============================================================ R3 LIFECYCLE

/** A monotonic assurance level (model `AssuranceLevel(n: nat)`). */
export interface BroDecisionAssuranceLevel {
	readonly n: number
}

/** Host-owned obligation binding. */
export interface BroDecisionObligationBinding {
	readonly taskId: string
	readonly sessionId: string
	readonly obligationId: string
	readonly requestRevision: number
}

/** Obligation kind. Absolute takes ONLY the incumbent absolute branch. */
export type BroDecisionObligationKind = "absolute" | "non_regression"

/** An obligation with its required assurance and binding. */
export interface BroDecisionObligation {
	readonly kind: BroDecisionObligationKind
	readonly requiredAssurance: BroDecisionAssuranceLevel
	readonly binding: BroDecisionObligationBinding
}

/** Immutable established baseline record. */
export interface BroDecisionBaselineContent {
	readonly role: BroDecisionRole
	readonly repoId: BroDecisionRepoId
	readonly subjectId: BroDecisionSubjectId
	readonly defId: BroDecisionDefinitionId
	readonly policyRev: string
	readonly obsId: BroDecisionObservationId
	readonly required: readonly string[]
	readonly authorizedObservation: boolean
	readonly compatiblePolicy: boolean
}

/** The ONE current authorized comparison. `revision` is a monotonic authorization revision. */
export interface BroDecisionComparisonAuth {
	readonly revision: number
	readonly scope: BroDecisionScopeAuth
	readonly baselineObsId: BroDecisionObservationId
	readonly required: readonly string[]
	readonly admitsNewCases: boolean
	readonly requiredAssurance: BroDecisionAssuranceLevel
	readonly binding: BroDecisionObligationBinding
}

/** Whether a comparison authorization exists in the current baseline state. */
export type BroDecisionComparisonBinding =
	| { readonly kind: "none" }
	| { readonly kind: "authorized"; readonly auth: BroDecisionComparisonAuth }

/** The baseline lifecycle state. */
export type BroDecisionBaselineState =
	| { readonly kind: "no_baseline" }
	| {
			readonly kind: "admitted"
			readonly epoch: number
			readonly baseline: BroDecisionBaselineContent
			readonly comparison: BroDecisionComparisonBinding
	  }

/** A pure lifecycle operation. Candidate evaluation NEVER changes state. */
export type BroDecisionLifecycleOp =
	| {
			readonly kind: "establish"
			readonly content: BroDecisionBaselineContent
			readonly authorized: boolean
			readonly hostOperator: boolean
	  }
	| {
			readonly kind: "replace"
			readonly content: BroDecisionBaselineContent
			readonly authorized: boolean
			readonly hostOperator: boolean
	  }
	| {
			readonly kind: "authorize_comparison"
			readonly auth: BroDecisionComparisonAuth
			readonly authorized: boolean
			readonly hostOperator: boolean
	  }
	| {
			readonly kind: "supersede_comparison"
			readonly auth: BroDecisionComparisonAuth
			readonly authorized: boolean
			readonly hostOperator: boolean
	  }
	| { readonly kind: "candidate_evaluation"; readonly verdict: BroDecisionResult }
	| { readonly kind: "unauthorized" }

/** A baseline content record is well formed for admission. */
export function broBaselineWellFormed(c: BroDecisionBaselineContent): boolean {
	return (
		c.role === "baseline" &&
		c.authorizedObservation &&
		c.compatiblePolicy &&
		c.required.length > 0 &&
		requiredUnique(c.required)
	)
}

/** A comparison authorization is well formed for an admitted baseline epoch. */
export function broComparisonAuthWellFormed(
	content: BroDecisionBaselineContent,
	epoch: number,
	auth: BroDecisionComparisonAuth,
): boolean {
	return (
		auth.scope.baselineEpoch === epoch &&
		auth.scope.repoId === content.repoId &&
		sameDefinitionId(auth.scope.defId, content.defId) &&
		auth.scope.policyRev === content.policyRev &&
		sameSubjectId(auth.scope.baselineSubject, content.subjectId) &&
		auth.baselineObsId === content.obsId &&
		sameStringSequence(auth.required, content.required) &&
		auth.required.length > 0 &&
		requiredUnique(auth.required) &&
		auth.scope.baselineInvocation !== auth.scope.subjectInvocation
	)
}

/** Monotonic supersession is permitted only over an existing binding, strictly greater revision. */
export function broCanSupersede(cmp: BroDecisionComparisonBinding, auth: BroDecisionComparisonAuth): boolean {
	return cmp.kind === "authorized" && auth.revision > cmp.auth.revision
}

/**
 * R3 — the pure baseline transition relation.
 *   * establish/replace: ONLY an authorized host/operator transition with a well-formed
 *     baseline content; replace mints epoch+1 and CLEARS the comparison;
 *   * authorize comparison: only in an admitted epoch with NO existing binding, bound
 *     to the exact baseline, with a (possibly DISTINCT) candidate identity;
 *   * supersede comparison: only an authorized monotonic successor over an existing
 *     binding;
 *   * candidate evaluation / unauthorized: NEVER change state.
 */
export function stepBroBaselineState(state: BroDecisionBaselineState, op: BroDecisionLifecycleOp): BroDecisionBaselineState {
	if (state.kind === "no_baseline") {
		if (op.kind === "establish" && op.authorized && op.hostOperator && broBaselineWellFormed(op.content)) {
			return { kind: "admitted", epoch: 0, baseline: op.content, comparison: { kind: "none" } }
		}
		return state
	}
	switch (op.kind) {
		case "replace":
			if (op.authorized && op.hostOperator && broBaselineWellFormed(op.content)) {
				return { kind: "admitted", epoch: state.epoch + 1, baseline: op.content, comparison: { kind: "none" } }
			}
			return state
		case "authorize_comparison":
			if (
				op.authorized &&
				op.hostOperator &&
				state.comparison.kind === "none" &&
				broComparisonAuthWellFormed(state.baseline, state.epoch, op.auth)
			) {
				return {
					kind: "admitted",
					epoch: state.epoch,
					baseline: state.baseline,
					comparison: { kind: "authorized", auth: op.auth },
				}
			}
			return state
		case "supersede_comparison":
			if (
				op.authorized &&
				op.hostOperator &&
				broComparisonAuthWellFormed(state.baseline, state.epoch, op.auth) &&
				broCanSupersede(state.comparison, op.auth)
			) {
				return {
					kind: "admitted",
					epoch: state.epoch,
					baseline: state.baseline,
					comparison: { kind: "authorized", auth: op.auth },
				}
			}
			return state
		default:
			return state
	}
}

// ========================================================= R2 CREDIT ADMISSION

/** Abstract incumbent absolute evidence relation (model INPUTS; not established here). */
export interface BroDecisionAbsoluteEvidence {
	readonly relationHolds: boolean
	readonly authorized: boolean
	readonly current: boolean
	readonly bound: boolean
}

/** A caller-supplied comparison outcome, never trusted on its own. */
export interface BroDecisionComparisonClaim {
	readonly result: BroDecisionResult
}

/** A host-minted, explicitly committed non-regression authorization with FULL identity. */
export interface BroDecisionRelativeAuthorization {
	readonly present: boolean
	readonly committed: boolean
	readonly auth: BroDecisionComparisonAuth
	readonly providedAssurance: BroDecisionAssuranceLevel
}

/** Ordered typed refusal causes (first failing premise names the refusal). */
export type BroDecisionRefusalCause =
	| "missing_authorization"
	| "derived_result_mismatch"
	| "binding_mismatch"
	| "stale_epoch"
	| "assurance_mismatch"
	| "result_not_eligible"
	| "absolute_evidence_not_valid"

/**
 * The credit decision. `absolute_pass` / `non_regression_credit` denote CONDITIONAL
 * SEMANTIC ELIGIBILITY given all modeled pure premises — NOT a host-issued
 * capability, authenticated receipt or permission to settle anything.
 */
export type BroDecisionCredit =
	| { readonly kind: "absolute_pass" }
	| { readonly kind: "non_regression_credit" }
	| { readonly kind: "refused"; readonly cause: BroDecisionRefusalCause }

/** The relative credit context. No caller-visible required/expansion set — derived from authority. */
export interface BroDecisionCreditContext {
	readonly obligation: BroDecisionObligation
	readonly baseline: BroDecisionObservation
	readonly subject: BroDecisionObservation
	readonly claim: BroDecisionComparisonClaim
	readonly authorization: BroDecisionRelativeAuthorization
	readonly absolute: BroDecisionAbsoluteEvidence
	readonly state: BroDecisionBaselineState
}

function sameBinding(a: BroDecisionObligationBinding, b: BroDecisionObligationBinding): boolean {
	return (
		a.taskId === b.taskId &&
		a.sessionId === b.sessionId &&
		a.obligationId === b.obligationId &&
		a.requestRevision === b.requestRevision
	)
}

function sameScopeAuth(a: BroDecisionScopeAuth, b: BroDecisionScopeAuth): boolean {
	return (
		a.repoId === b.repoId &&
		sameSubjectId(a.baselineSubject, b.baselineSubject) &&
		sameSubjectId(a.currentSubject, b.currentSubject) &&
		sameDefinitionId(a.defId, b.defId) &&
		sameRunnerId(a.runner, b.runner) &&
		a.policyRev === b.policyRev &&
		a.oracleEnv === b.oracleEnv &&
		a.baselineEpoch === b.baselineEpoch &&
		a.baselineInvocation === b.baselineInvocation &&
		a.subjectInvocation === b.subjectInvocation
	)
}

function sameComparisonAuth(a: BroDecisionComparisonAuth, b: BroDecisionComparisonAuth): boolean {
	return (
		a.revision === b.revision &&
		sameScopeAuth(a.scope, b.scope) &&
		a.baselineObsId === b.baselineObsId &&
		sameStringSequence(a.required, b.required) &&
		a.admitsNewCases === b.admitsNewCases &&
		a.requiredAssurance.n === b.requiredAssurance.n &&
		sameBinding(a.binding, b.binding)
	)
}

// -------------------------------------------- R2 authority-owned derivation

/** The ONE current stored comparison authorization (authority-owned). */
export function broAuthAuthority(ctx: BroDecisionCreditContext): BroDecisionComparisonAuth {
	if (ctx.state.kind === "admitted" && ctx.state.comparison.kind === "authorized") {
		return ctx.state.comparison.auth
	}
	return ctx.authorization.auth
}

/** The pair-derived result, computed from exact paired inputs under authority-owned scope/inventory. */
export function broDerivedResult(ctx: BroDecisionCreditContext): BroDecisionResult {
	const authority = broAuthAuthority(ctx)
	return classifyBroPair(ctx.baseline, ctx.subject, authority.scope, authority.required, authority.admitsNewCases)
}

/** The supplied claim equals the authority-derived result. */
export function broDerived(ctx: BroDecisionCreditContext): boolean {
	return ctx.claim.result === broDerivedResult(ctx)
}

/** Provided assurance satisfies the required level (monotonic). */
export function broAssuranceSatisfied(req: BroDecisionAssuranceLevel, provided: BroDecisionAssuranceLevel): boolean {
	return provided.n >= req.n
}

/** The current STORED comparison exists and the supplied authorization corresponds exactly. */
export function broCurrentComparisonMatches(ctx: BroDecisionCreditContext): boolean {
	return (
		ctx.state.kind === "admitted" &&
		ctx.state.comparison.kind === "authorized" &&
		sameComparisonAuth(ctx.authorization.auth, ctx.state.comparison.auth)
	)
}

/** The established baseline and current epoch are consistent with the supplied authorization. */
export function broEpochAndBaselineCurrent(ctx: BroDecisionCreditContext): boolean {
	return (
		ctx.state.kind === "admitted" &&
		ctx.state.epoch === ctx.authorization.auth.scope.baselineEpoch &&
		broComparisonAuthWellFormed(ctx.state.baseline, ctx.state.epoch, ctx.authorization.auth)
	)
}

/** A current stored comparison bound to the current epoch/baseline. */
export function broEpochCurrent(ctx: BroDecisionCreditContext): boolean {
	return broCurrentComparisonMatches(ctx) && broEpochAndBaselineCurrent(ctx)
}

/** The baseline observation is the EXACT established baseline observation (opaque identity). */
export function broBaselineObservationMatches(ctx: BroDecisionCreditContext): boolean {
	return ctx.baseline.obsId === ctx.authorization.auth.baselineObsId
}

/** Exact obligation binding on authorization and BOTH observations. */
export function broBindingMatches(ctx: BroDecisionCreditContext): boolean {
	const binding = ctx.authorization.auth.binding
	return (
		sameBinding(binding, ctx.obligation.binding) &&
		ctx.baseline.taskId === binding.taskId &&
		ctx.baseline.sessionId === binding.sessionId &&
		ctx.baseline.obligationId === binding.obligationId &&
		ctx.baseline.requestRevision === binding.requestRevision &&
		ctx.subject.taskId === binding.taskId &&
		ctx.subject.sessionId === binding.sessionId &&
		ctx.subject.obligationId === binding.obligationId &&
		ctx.subject.requestRevision === binding.requestRevision
	)
}

/** Only PASS or BASELINE_PRESERVED qualify for non-regression credit. */
export function broEligibleResult(result: BroDecisionResult): boolean {
	return result === "PASS" || result === "BASELINE_PRESERVED"
}

/** The relative credit guard: every premise necessary and (with exact facts) sufficient. */
export function broRelativeCreditGuard(ctx: BroDecisionCreditContext): boolean {
	const auth = ctx.authorization
	return (
		auth.present &&
		auth.committed &&
		broDerived(ctx) &&
		broEpochCurrent(ctx) &&
		broBaselineObservationMatches(ctx) &&
		broMatchesScopeAuth(ctx.baseline, ctx.subject, auth.auth.scope) &&
		broBindingMatches(ctx) &&
		broAssuranceSatisfied(ctx.obligation.requiredAssurance, auth.providedAssurance) &&
		broAssuranceSatisfied(auth.auth.requiredAssurance, auth.providedAssurance) &&
		broEligibleResult(ctx.claim.result)
	)
}

/** Ordered refusal cause; first failing premise names the refusal (matches guard order). */
export function broRelativeRefusalCause(ctx: BroDecisionCreditContext): BroDecisionRefusalCause {
	const auth = ctx.authorization
	if (!(auth.present && auth.committed)) return "missing_authorization"
	if (!broDerived(ctx)) return "derived_result_mismatch"
	if (!broEpochCurrent(ctx)) return "stale_epoch"
	if (!broBaselineObservationMatches(ctx)) return "binding_mismatch"
	if (!broMatchesScopeAuth(ctx.baseline, ctx.subject, auth.auth.scope)) return "binding_mismatch"
	if (!broBindingMatches(ctx)) return "binding_mismatch"
	if (!broAssuranceSatisfied(ctx.obligation.requiredAssurance, auth.providedAssurance)) return "assurance_mismatch"
	if (!broAssuranceSatisfied(auth.auth.requiredAssurance, auth.providedAssurance)) return "assurance_mismatch"
	if (!broEligibleResult(ctx.claim.result)) return "result_not_eligible"
	return "absolute_evidence_not_valid"
}

/** Abstract independent absolute branch — corresponds ONLY to the model's absolute relation. */
export function admitBroAbsolute(ctx: BroDecisionCreditContext): BroDecisionCredit {
	if (ctx.absolute.relationHolds && ctx.absolute.authorized && ctx.absolute.current && ctx.absolute.bound) {
		return { kind: "absolute_pass" }
	}
	return { kind: "refused", cause: "absolute_evidence_not_valid" }
}

/** Conditional non-regression credit branch. */
export function admitBroRelative(ctx: BroDecisionCreditContext): BroDecisionCredit {
	if (broRelativeCreditGuard(ctx)) return { kind: "non_regression_credit" }
	return { kind: "refused", cause: broRelativeRefusalCause(ctx) }
}

/**
 * R2 — credit admission. The obligation kind is NOT reinterpreted at consumption:
 * an absolute obligation takes ONLY the incumbent absolute branch.
 */
export function admitBroCredit(ctx: BroDecisionCreditContext): BroDecisionCredit {
	return ctx.obligation.kind === "absolute" ? admitBroAbsolute(ctx) : admitBroRelative(ctx)
}

// -------------------------------------------------------- classification names

/** Machine-readable result name (matches the frozen harness `ResultName`). */
export function broDecisionResultName(result: BroDecisionResult): string {
	return result
}

/** Machine-readable refusal cause name (matches the frozen harness `CauseName`). */
export function broDecisionRefusalCauseName(cause: BroDecisionRefusalCause): string {
	return cause
}

/** Machine-readable credit name (matches the frozen harness `CreditName`). */
export function broDecisionCreditName(credit: BroDecisionCredit): string {
	if (credit.kind === "absolute_pass") return "ABSOLUTE_PASS"
	if (credit.kind === "non_regression_credit") return "NON_REGRESSION_CREDIT"
	return `REFUSED:${credit.cause}`
}

/** Machine-readable baseline-state name (matches the frozen harness `StateName`). */
export function broDecisionStateName(state: BroDecisionBaselineState): string {
	if (state.kind === "no_baseline") return "NO_BASELINE"
	const epoch = state.epoch === 0 ? "0" : state.epoch === 1 ? "1" : "N"
	const auth = state.comparison.kind === "authorized" ? "bound" : "noauth"
	return `ADMITTED(e${epoch},${auth})`
}

// ----------------------------------------------------- observation adapter

/**
 * Map the incumbent producer's bounded failure signature to the decision domain's
 * signature. A `known` signature uses its canonical digest as the opaque text
 * (matching `broFailureEquivalence`'s digest-equality semantics); an `unknown`
 * signature stays explicitly `unknown` (never forced equal or unequal).
 */
export function broDecisionSignatureFromBroFailure(
	failure:
		| { readonly kind: "known"; readonly type: string; readonly digest: string }
		| { readonly kind: "unknown"; readonly reason: string }
		| null,
): BroDecisionSignature {
	if (failure === null) return { kind: "unknown" }
	if (failure.kind === "known") return { kind: "known", text: failure.digest }
	return { kind: "unknown" }
}
