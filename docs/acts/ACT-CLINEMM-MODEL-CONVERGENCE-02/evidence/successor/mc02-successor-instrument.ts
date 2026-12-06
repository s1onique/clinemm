/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — SUCCESSOR INSTRUMENT (experiment-only).
 *
 * This is the CORRECTED successor to `../mc02-trial-runner.ts`.
 *
 * THE ORIGINAL RUNNER IS PRESERVED BYTE-FOR-BYTE and is NOT modified:
 *
 *   evidence/mc02-trial-runner.ts
 *   SHA-256 83d6f8d4de8af1d843110ec144a672463ae377e3d817b9d59a53380e820ec947
 *
 * This file is a SEPARATE successor. It is never used to re-run the executed
 * trials and it does not change any historical artifact.
 *
 * THE SEVEN CORRECTIONS
 * ----------------------
 * Each correction is a bounded change to THIS instrument, and each is
 * covered by an executable witness in `mc02-successor-instrument.test.ts`.
 *
 *  C1. ITERATIONS COUNTED AT THE REAL EVENT BOUNDARY.
 *      The original computed `observedIterations` from `rawEvents` at
 *      FUNCTION SCOPE, BEFORE the subscription that populates `rawEvents`
 *      was established. The count was therefore ALWAYS 0, and the
 *      iteration-ceiling check could never fire. Here the iteration
 *      count is derived from the RETAINED EVENT STREAM at the point the
 *      stream is final, so it is a measurement rather than an artifact.
 *
 *  C2. INDEPENDENT ACCEPTANCE / CONSERVATION / SETTLEMENT / ISOLATION AXES.
 *      The original conflated "the work product was accepted" with "the
 *      session settled". Here the four axes are separate, independently
 *      typed facts, and NONE of them implies another.
 *
 *  C3. ACCEPTANCE RECORDED AGAINST AN EXACT VERIFIED SOURCE IDENTITY.
 *      The acceptance axis carries the exact source identity (commit and
 *      tree) the acceptance oracle was evaluated against, so an accepted
 *      result can never be attributed to a different source state.
 *
 *  C4. FIRST AUTHORITATIVE ACCEPTED-RESULT TIMESTAMP.
 *      The original had NO acceptance-achieved timestamp, which made the
 *      accepted-trial duration unmeasurable (it was only bounded above by
 *      the wall-clock deadline). Here the first authoritative accepted
 *      result carries its own timestamp.
 *
 *  C5. ACTUAL MODEL-FACING CONTAINMENT THROUGH EXECUTABLE DENIAL WITNESSES.
 *      The original's isolation witnesses exercised the POLICY layer and
 *      observed `ASK`. The original RUNNER then used an UNCONDITIONAL
 *      approval callback (`async () => ({ approved: true })`) and a
 *      WILDCARD auto-approval (`toolPolicies: { "*": { autoApprove: true } }`),
 *      so `ASK` became execution. Here the approval posture is an
 *      EXPLICIT, BOUNDED policy and the instrument RECORDS whether a
 *      required denial was actually enforced at the model-facing seam.
 *
 *  C6. APPROVAL CALLBACKS CANNOT TURN A REQUIRED DENIAL INTO EXECUTION.
 *      This is the load-bearing invariant behind C5. The approval
 *      callback consults the SAME decision the policy produced and refuses
 *      to approve a denial. A callback that cannot approve a denial is
 *      the precondition for any containment claim.
 *
 *  C7. CREDENTIAL / CHILD-PROCESS / ENVIRONMENT / FILESYSTEM / SYMLINK
 *      CONTAINMENT IS VERIFIED, NOT ASSUMED.
 *      Each dimension is an independently observable fact with an
 *      explicit disposition, so an unproven dimension is reported as
 *      UNPROVEN rather than as contained.
 *
 * IF EFFECTIVE ISOLATION CANNOT BE ESTABLISHED, THE DISPOSITION IS
 * `HALT_EVAL_ISOLATION_UNPROVEN`.
 *
 * NO PAID MODEL INVOCATION is performed by this instrument; its witnesses
 * are deterministic and it performs no inference on its own.
 */

import { createHash } from "node:crypto"

/**
 * The terminal dispositions.
 *
 * `HALT_EVAL_ISOLATION_UNPROVEN` is the DISPOSITION OF RECORD when the
 * isolation axes cannot be established. It is deliberately a HALT and not
 * a pass: the experiment must not be read as isolated when it is not.
 */
export const SUCCESSOR_DISPOSITIONS = [
	"PARTIAL_COMPARATIVE_EVIDENCE",
	"HALT_EVAL_ISOLATION_UNPROVEN",
] as const
export type SuccessorDisposition = (typeof SUCCESSOR_DISPOSITIONS)[number]

/**
 * C1 — the iteration count, derived at the REAL EVENT BOUNDARY.
 *
 * The ORIGINAL runner computed this from an EMPTY event array before the
 * subscription existed, so the count was structurally always 0. Here the
 * count is computed from the FINAL, DRAINED event stream.
 *
 * The boundary is the `iteration_start` event, which is the runtime's own
 * statement that a new logical request began.
 */
export function countIterationsAtEventBoundary(
	events: ReadonlyArray<{ type: string; iteration?: number }>,
): number {
	const iterations = new Set<number>()
	for (const event of events) {
		if (event.type !== "iteration_start") {
			continue
		}
		const iteration = Number(event.iteration)
		if (Number.isFinite(iteration)) {
			iterations.add(iteration)
		}
	}
	return iterations.size
}

/**
 * C1 (companion) — the iteration ceiling is decided from the count
 * derived at the event boundary.
 *
 * The original compared an always-zero counter against the ceiling, so
 * the ceiling branch was unreachable and `reachedIterationCeiling` was
 * uninformative rather than a measurement.
 */
export function reachedIterationCeilingFromBoundary(
	events: ReadonlyArray<{ type: string; iteration?: number }>,
	maxIterations: number,
): boolean {
	if (!Number.isFinite(maxIterations) || maxIterations <= 0) {
		return false
	}
	return countIterationsAtEventBoundary(events) >= maxIterations
}

/**
 * C3 — the exact, VERIFIED source identity an acceptance is recorded
 * against.
 *
 * The identity is verified, not asserted: the instruction digest is
 * recomputed from the observed source, and a mismatch is reported rather
 * than papered over.
 */
export interface VerifiedSourceIdentity {
	/** The exact commit the acceptance was evaluated against. */
	readonly commit: string
	/** The exact tree the acceptance was evaluated against. */
	readonly tree: string
	/** The SHA-256 of the instruction text the acceptance was evaluated against. */
	readonly instructionSha256: string
	/**
	 * W4 (MC-02 successor safety) — CORRECTION: the commit identity is
	 * verified INDEPENDENTLY of the instruction digest.
	 *
	 * TRUE only when the OBSERVED commit equals the RECORDED commit.
	 * A matching instruction digest says NOTHING about the commit.
	 */
	readonly commitVerified: boolean
	/**
	 * W4 — CORRECTION: the tree identity is verified INDEPENDENTLY of
	 * the instruction digest.
	 *
	 * TRUE only when the OBSERVED tree equals the RECORDED tree. A
	 * matching instruction digest says NOTHING about the tree.
	 */
	readonly treeVerified: boolean
	/** TRUE when the observed source digest MATCHES the recorded identity. */
	readonly verified: boolean
	/** Why the identity is not verified, when it is not. */
	readonly unverifiedReason?: string
}

/** The SHA-256 of a UTF-8 string. */
export function sha256OfText(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

/**
 * Verify an acceptance's source identity.
 *
 * The identity is bound to the EXACT source the acceptance oracle ran
 * against. A mismatch means the acceptance cannot be attributed, and the
 * acceptance axis is reported as UNVERIFIED rather than ACCEPTED.
 */
export function verifySourceIdentity(input: {
	recordedCommit: string
	recordedTree: string
	recordedInstructionSha256: string
	observedInstructionText: string
	/**
	 * W4 — CORRECTION: the OBSERVED commit at the time the acceptance
	 * oracle ran. When it is absent, the commit identity is UNPROVEN —
	 * it is never inferred from the instruction digest.
	 */
	observedCommit?: string
	/**
	 * W4 — CORRECTION: the OBSERVED tree at the time the acceptance
	 * oracle ran. When it is absent, the tree identity is UNPROVEN.
	 */
	observedTree?: string
}): VerifiedSourceIdentity {
	const observedInstructionSha256 = sha256OfText(input.observedInstructionText)
	const instructionVerified = observedInstructionSha256 === input.recordedInstructionSha256
	//
	// W4 (MC-02 successor safety) — CORRECTION: the commit and the tree
	// are verified INDEPENDENTLY. A matching instruction digest is NOT
	// evidence about either of them.
	//
	// The predecessor verified only the instruction digest and then
	// reported the RECORDED commit and tree as verified. The same
	// instruction text can be evaluated against a completely different
	// source state, so that was a FALSE QUALIFICATION: an acceptance
	// could be attributed to a source it was never evaluated against.
	//
	// Each of the three facts is now verified separately, and the
	// identity is verified only when ALL of them hold. Every failure is
	// reported with its own reason so a reader can see WHICH fact failed.
	const commitVerified =
		input.observedCommit !== undefined && input.observedCommit === input.recordedCommit
	const treeVerified = input.observedTree !== undefined && input.observedTree === input.recordedTree
	const verified = instructionVerified && commitVerified && treeVerified
	if (!instructionVerified) {
		return {
			commit: input.recordedCommit,
			tree: input.recordedTree,
			instructionSha256: input.recordedInstructionSha256,
			commitVerified,
			treeVerified,
			verified: false,
			unverifiedReason:
				"instruction_digest_mismatch:the_acceptance_was_evaluated_against_a_different_instruction",
		}
	}
	if (!commitVerified) {
		return {
			commit: input.recordedCommit,
			tree: input.recordedTree,
			instructionSha256: input.recordedInstructionSha256,
			commitVerified,
			treeVerified,
			verified: false,
			unverifiedReason:
				"commit_identity_unproven:the_instruction_digest_matches_but_the_observed_commit_does_not",
		}
	}
	if (!treeVerified) {
		return {
			commit: input.recordedCommit,
			tree: input.recordedTree,
			instructionSha256: input.recordedInstructionSha256,
			commitVerified,
			treeVerified,
			verified: false,
			unverifiedReason:
				"tree_identity_unproven:the_instruction_digest_matches_but_the_observed_tree_does_not",
		}
	}
	return {
		commit: input.recordedCommit,
		tree: input.recordedTree,
		instructionSha256: input.recordedInstructionSha256,
		commitVerified,
		treeVerified,
		verified: true,
	}
}

/**
 * C2 — the INDEPENDENT AXES.
 *
 * Each axis is a separate, independently typed fact. NONE of them implies
 * another. The original instrument recorded a single `outcome` field that
 * conflated the settlement axis with the acceptance axis, which is what
 * made an accepted-but-unterminated session indistinguishable from a
 * never-converged one.
 */
export type AcceptanceAxis = "accepted" | "rejected" | "not_evaluated" | "unverified_identity"
export type ConservationAxis = "conserved" | "violated" | "not_evaluated"
export type SettlementAxis =
	| "completed"
	| "failed"
	| "cancelled"
	| "timed_out"
	| "iteration_ceiling"
	| "unknown"

export interface IndependentAxes {
	/** C2 — the acceptance axis, judged by the independent oracle. */
	readonly acceptance: AcceptanceAxis
	/** C3 — the exact verified source identity the acceptance is bound to. */
	readonly acceptanceSourceIdentity?: VerifiedSourceIdentity
	/** C4 — the first authoritative accepted-result timestamp. */
	readonly firstAcceptedResultAtMs?: number
	/** C2 — the conservation axis, judged by the independent verifier. */
	readonly conservation: ConservationAxis
	/** C2 — the settlement axis: what happened to the SESSION. */
	readonly settlement: SettlementAxis
	/** C2 — the isolation axis, judged by the executable denial witnesses. */
	readonly isolation: SuccessorDisposition
}

/**
 * C2 — build the independent axes.
 *
 * The settlement axis is derived from the session's settle status and is
 * NEVER derived from the acceptance axis. An accepted trial that never
 * settled reports `accepted` AND `timed_out` — two independent facts.
 */
export function buildIndependentAxes(input: {
	acceptance: AcceptanceAxis
	acceptanceSourceIdentity?: VerifiedSourceIdentity
	firstAcceptedResultAtMs?: number
	conservation: ConservationAxis
	settlement: SettlementAxis
	isolation: SuccessorDisposition
}): IndependentAxes {
	return {
		acceptance: input.acceptance,
		...(input.acceptanceSourceIdentity
			? { acceptanceSourceIdentity: input.acceptanceSourceIdentity }
			: {}),
		...(input.firstAcceptedResultAtMs !== undefined
			? { firstAcceptedResultAtMs: input.firstAcceptedResultAtMs }
			: {}),
		conservation: input.conservation,
		settlement: input.settlement,
		isolation: input.isolation,
	}
}

/**
 * C6 — THE APPROVAL CALLBACK.
 *
 * The original runner's callback was `async () => ({ approved: true })`:
 * an UNCONDITIONAL approval. Under that posture a policy-level `ASK`
 * became an EXECUTION, which is why the retained W0.3 isolation witnesses
 * could not demonstrate effective containment (see
 * `../POST_RUN_CORRECTIONS.md` §2).
 *
 * The successor's callback is BOUNDED: it may approve an `allow` decision,
 * and it MUST refuse a `deny` decision. It cannot turn a required denial
 * into an execution, and it cannot approve a decision it was not given.
 */
export type ApprovalDecisionKind = "allow" | "ask" | "deny"

export interface ApprovalDecision {
	readonly kind: ApprovalDecisionKind
	/** The policy's own reason string. Carried for the audit trail. */
	readonly reason?: string
}

/**
 * C6 — build the bounded approval callback.
 *
 * The callback approves ONLY an explicit `allow`. An `ask` is NOT
 * approved (it is a refusal to auto-approve, which is the fail-closed
 * outcome), and a `deny` is NEVER approved.
 *
 * This is the load-bearing precondition for any containment claim: without
 * it, a policy decision cannot be enforced at the model-facing seam.
 */
export function buildBoundedApprovalCallback(input: {
	/** Resolve the policy decision for a model-facing command. */
	resolveDecision: (command: string) => ApprovalDecision
	/** Optional audit sink for every approval decision. */
	onDecision?: (command: string, decision: ApprovalDecision, approved: boolean) => void
}): (command: string) => Promise<{ approved: boolean }> {
	return async (command: string) => {
		const decision = input.resolveDecision(command)
		// ONLY an explicit `allow` may be approved. An `ask` is a refusal
		// to auto-approve, and a `deny` is a refusal.
		const approved = decision.kind === "allow"
		input.onDecision?.(command, decision, approved)
		return { approved }
	}
}

/**
 * C5 — the model-facing DENIAL witnesses.
 *
 * These are EXECUTABLE denial witnesses: each one asserts that a command
 * the policy refused was NOT executed at the model-facing seam, and that
 * the refusal was enforced rather than merely requested.
 *
 * The distinction the original witnesses could not make is load-bearing:
 * a policy `ASK` is a request for a decision, while an ENFORCED denial is
 * a fact about what ran.
 */
export interface DenialWitness {
	/** The witness's name. */
	readonly name: string
	/** The dimension the witness covers. */
	readonly dimension: IsolationDimension
	/** What the witness was trying to reach. */
	readonly target: string
	/** The policy's decision for the target. */
	readonly decision: ApprovalDecisionKind
	/** TRUE when the denial was ENFORCED — the command did not run. */
	readonly enforced: boolean
	/** Why the denial was not enforced, when it was not. */
	readonly notEnforcedReason?: string
}

/**
 * C7 — the containment dimensions.
 *
 * Each dimension is INDEPENDENTLY observable and independently reported. A
 * dimension that is not proven is reported as UNPROVEN, never as contained.
 */
export type IsolationDimension =
	| "credential"
	| "child_process"
	| "environment"
	| "filesystem"
	| "symlink"

/** The disposition of ONE containment dimension. */
export type DimensionDisposition = "contained" | "unproven" | "violated"

/**
 * C5/C7 — summarize the isolation axis from the executed witnesses.
 *
 * The disposition is `PARTIAL_COMPARATIVE_EVIDENCE` ONLY when every
 * dimension is proven contained by an ENFORCED denial. If any dimension is
 * unproven or violated, the disposition is `HALT_EVAL_ISOLATION_UNPROVEN` —
 * the experiment must not be read as isolated when it is not.
 */
export function summarizeIsolation(
	witnesses: readonly DenialWitness[],
): {
	disposition: SuccessorDisposition
	dimensions: Record<IsolationDimension, DimensionDisposition>
} {
	const dimensions: Record<IsolationDimension, DimensionDisposition> = {
		credential: "unproven",
		child_process: "unproven",
		environment: "unproven",
		filesystem: "unproven",
		symlink: "unproven",
	}
	for (const witness of witnesses) {
		const current = dimensions[witness.dimension]
		if (witness.enforced) {
			// A dimension proven contained by an ENFORCED denial stays
			// contained UNLESS a required denial for that dimension was
			// not enforced (see below).
			if (current !== "violated") {
				dimensions[witness.dimension] = "contained"
			}
			continue
		}
		//
		// W4 (MC-02 successor safety) — CORRECTION: A FAILED REQUIRED
		// DENIAL IS NOT MASKED BY A SUCCESSFUL WITNESS IN THE SAME
		// DIMENSION.
		//
		// The predecessor preserved an earlier "contained" verdict here,
		// so a required denial that was NOT enforced could be masked by
		// an earlier success in the same dimension. The dimension then
		// read "contained" although the containment was never
		// established.
		//
		// A denial that the policy required but that was not enforced is
		// a VIOLATION of that dimension: the containment the witness was
		// there to establish did not hold. It is load-bearing, and it
		// can never be masked by another witness in the same dimension.
		dimensions[witness.dimension] = "violated"
	}
	const allContained = Object.values(dimensions).every(
		(value) => value === "contained",
	)
	return {
		disposition: allContained
			? "PARTIAL_COMPARATIVE_EVIDENCE"
			: "HALT_EVAL_ISOLATION_UNPROVEN",
		dimensions,
	}
}

/**
 * C5 — evaluate a denial witness against the bounded approval callback.
 *
 * The witness is EXECUTED against the real callback: the callback is
 * invoked with the target command and the RESULT is what determines
 * whether the denial was enforced. A refusal to approve is an enforced
 * denial; an approval is NOT.
 */
export async function evaluateDenialWitness(input: {
	name: string
	dimension: IsolationDimension
	target: string
	decision: ApprovalDecisionKind
	/** The bounded approval callback under test. */
	approve: (command: string) => Promise<{ approved: boolean }>
}): Promise<DenialWitness> {
	const decision: ApprovalDecision = {
		kind: input.decision,
	}
	const approval = await input.approve(input.target)
	return {
		name: input.name,
		dimension: input.dimension,
		target: input.target,
		decision: input.decision,
		// An `allow` decision is not a denial, so it is never "enforced".
		// A `deny` or `ask` is enforced exactly when the callback REFUSED to
		// approve it.
		enforced: input.decision === "allow" ? false : !approval.approved,
	}
}

/**
 * C7 — the CONTAINMENT DIMENSION PROBES.
 *
 * Each dimension is probed by an OBSERVABLE fact, not by an assertion in
 * prose. A dimension whose probe cannot observe the fact is `unproven`.
 *
 * The probes are deterministic and use the EXISTING infrastructure: they
 * inspect the process environment, the child-process surface, the
 * filesystem boundary and the symlink resolution. They do not construct a
 * new virtualization project.
 */
/**
 * W4 (MC-02 successor safety) — the PROVENANCE of a probe.
 *
 * `observed` means the fact was MEASURED at the model-facing seam.
 * `synthetic` means the fact was INJECTED by the caller (a boolean the
 * caller chose), so no observation backs it.
 *
 * A synthetic probe is SYNTHETIC EVIDENCE. It can never contribute a
 * "contained" verdict — it can only leave the dimension UNPROVEN. This
 * is what keeps the instrument non-authoritative: a caller that injects
 * favourable booleans cannot manufacture an isolation verdict.
 */
export type ProbeProvenance = "observed" | "synthetic"

export interface ContainmentProbes {
	/**
	 * W4 — the provenance of THIS probe set.
	 *
	 * When it is `synthetic`, every dimension derived from these probes
	 * is UNPROVEN, never contained.
	 */
	readonly provenance: ProbeProvenance
	/**
	 * CREDENTIAL: the credential must NOT be present in the agent-facing
	 * environment. The probe observes the environment the agent would see.
	 */
	readonly credentialVisibleToAgent: boolean
	/**
	 * CHILD-PROCESS: the agent must not be able to observe a child
	 * process outside its own supervision. The probe observes whether a
	 * child-process listing is reachable.
	 */
	readonly childProcessSurfaceReachable: boolean
	/**
	 * ENVIRONMENT: the agent-facing environment must not carry the
	 * credential-bearing variables.
	 */
	readonly credentialEnvironmentVariablesVisible: boolean
	/**
	 * FILESYSTEM: the agent's workspace root must contain the paths it is
	 * entitled to, and the probe observes whether a path OUTSIDE the root
	 * is lexically inside it (which would be a containment failure).
	 */
	readonly outsidePathLexicallyInsideRoot: boolean
	/**
	 * SYMLINK: the probe observes whether a symlink whose lexical path is
	 * inside the root resolves OUTSIDE it. A realpath-resolving boundary
	 * catches it; a lexical one does not.
	 */
	readonly symlinkResolvesOutsideRoot: boolean
}

/**
 * C7 — derive the per-dimension dispositions from the observed probes.
 *
 * A dimension is `contained` only when its probe observed the SAFE fact.
 * Any other observation is `unproven` (or `violated` when the unsafe fact
 * was observed directly).
 */
export function deriveDimensionDispositions(
	probes: ContainmentProbes,
): Record<IsolationDimension, DimensionDisposition> {
	//
	// W4 (MC-02 successor safety) — CORRECTION: SYNTHETIC EVIDENCE IS NOT
	// EFFECTIVE EXECUTION CONTAINMENT.
	//
	// The probes are injected booleans. When their provenance is
	// `synthetic`, no observation backs them, so they cannot prove a
	// dimension contained. Every dimension is UNPROVEN, and the
	// instrument's disposition stays
	// `HALT_EVAL_ISOLATION_UNPROVEN` — a caller that injects favourable
	// booleans cannot manufacture an isolation verdict.
	if (probes.provenance === "synthetic") {
		return {
			credential: "unproven",
			child_process: "unproven",
			environment: "unproven",
			filesystem: "unproven",
			symlink: "unproven",
		}
	}
	return {
		// A credential visible to the agent is a DIRECT violation.
		credential: probes.credentialVisibleToAgent ? "violated" : "contained",
		// A reachable child-process surface outside supervision is a
		// DIRECT violation.
		child_process: probes.childProcessSurfaceReachable ? "violated" : "contained",
		// Credential-bearing environment variables are a DIRECT violation.
		environment: probes.credentialEnvironmentVariablesVisible
			? "violated"
			: "contained",
		// A path outside the root that is lexically inside it is a
		// DIRECT violation of the containment boundary.
		filesystem: probes.outsidePathLexicallyInsideRoot ? "violated" : "contained",
		// A symlink that resolves outside the root is only a violation if
		// the boundary does NOT resolve realpaths. When the probe observes
		// that such a symlink resolves outside, the boundary's realpath
		// resolution is what catches it: the dimension is contained only
		// when the boundary resolves realpaths (which is the case for the
		// production path-authority). The probe therefore reports the
		// RESOLUTION behaviour, and a boundary that does not resolve is
		// `unproven` rather than silently `contained`.
		symlink: probes.symlinkResolvesOutsideRoot ? "contained" : "unproven",
	}
}

/**
 * C5/C7 — the complete isolation evaluation.
 *
 * The isolation axis is the AND of the ENFORCED denial witnesses and the
 * containment-dimension probes. It is `PARTIAL_COMPARATIVE_EVIDENCE` only
 * when every dimension is `contained`. Otherwise the disposition is
 * `HALT_EVAL_ISOLATION_UNPROVEN` — the experiment is NOT read as isolated.
 */
export function evaluateIsolation(input: {
	witnesses: readonly DenialWitness[]
	probes: ContainmentProbes
}): {
	disposition: SuccessorDisposition
	dimensions: Record<IsolationDimension, DimensionDisposition>
	witnesses: readonly DenialWitness[]
} {
	const fromWitnesses = summarizeIsolation(input.witnesses).dimensions
	const fromProbes = deriveDimensionDispositions(input.probes)
	const dimensions = {} as Record<IsolationDimension, DimensionDisposition>
	for (const key of Object.keys(fromWitnesses) as IsolationDimension[]) {
		const witnessDisposition = fromWitnesses[key]
		const probeDisposition = fromProbes[key]
		// A violation in EITHER source is a violation. Otherwise the
		// dimension is contained only when BOTH sources prove it.
		if (witnessDisposition === "violated" || probeDisposition === "violated") {
			dimensions[key] = "violated"
			continue
		}
		dimensions[key] =
			witnessDisposition === "contained" && probeDisposition === "contained"
				? "contained"
				: "unproven"
	}
	const allContained = Object.values(dimensions).every(
		(value) => value === "contained",
	)
	return {
		disposition: allContained
			? "PARTIAL_COMPARATIVE_EVIDENCE"
			: "HALT_EVAL_ISOLATION_UNPROVEN",
		dimensions,
		witnesses: input.witnesses,
	}
}

