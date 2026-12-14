/**
 * ACT-CLINEMM-TWL-EXECUTION-ADMISSION-01 — WORK-PLANE ADMISSION.
 *
 * The single authority that composes the task-work ledger's EXECUTION
 * ADMISSION decision onto a production hook bag's `beforeTool`.
 *
 * THE CONTRACT
 * ------------
 *   An ordinary work-plane tool must not receive NEW execution admission while
 *   NO valid TWL allocation — and no independently established applicable
 *   execution authority — exists.
 *
 * WHY `beforeTool` AND NOTHING ELSE
 * ---------------------------------
 *   `AgentRuntime.executeToolCalls` prepares EVERY call in a response (running
 *   the `beforeTool` admission hooks) BEFORE dispatching any of them, so the
 *   admission boundary is the only production point that observes the owner as
 *   it stood when the operation was PROPOSED, and the decision is taken once, so
 *   a refusal prevents dispatch entirely. Dispatch-time attribution is NOT
 *   claimed: a mixed response can still dispatch under a different owner.
 *
 * THE DENIAL IS THE EXISTING NONTERMINAL TOOL DENIAL
 * ---------------------------------------------------
 *   `AgentBeforeToolResult.skip` + `reason` is the mechanism the runtime
 *   already implements (`agent-runtime.ts`): it sets this call's `skipReason`,
 *   never dispatches the executor, and does NOT stop the runtime. `stop` /
 *   `applyStopControl` is deliberately NOT used — this repair denies ONE tool
 *   call, never terminates a run and never authorizes an automatic resume.
 *
 * WHAT IS EXEMPT, AND WHY
 * -----------------------
 *   Not every non-ledger tool is ordinary work. A tool that carries its OWN
 *   lifecycle or settlement authority is admitted even while the quantum is
 *   ownerless, because denying it would revoke authority this repair does not
 *   own. The classification is DATA (an explicit registry), never a
 *   per-provider string match:
 *
 *     - `task_work_ledger` — the ledger CONTROL PLANE itself; ordinary
 *       `inspect` / `select` with no active allocation must keep working, or
 *       the model could never re-establish ownership;
 *     - `command_status` — AUTHORITATIVELY IDENTIFIED BACKGROUND-RESULT
 *       CONSUMPTION: it observes a job that was ALREADY ADMITTED;
 *     - `cancel_command` — CANCELLATION of an admitted job;
 *     - `submit_and_exit` / `attempt_completion` — the existing COMPLETION
 *       (settlement) authority;
 *     - `ask_question` / `ask_followup_question` — the host interaction
 *       authority; they execute no work-plane operation.
 *
 *   Everything else — `read_files`, `search_codebase`, `run_commands`,
 *   `editor`, `apply_patch`, `fetch_web_content`, `skills`, `tasks`, MCP tools
 *   and any other registered tool — is ORDINARY WORK and is denied while the
 *   quantum is ownerless.
 *
 * WHAT IS PRESERVED BY CONSTRUCTION
 * ---------------------------------
 *   - default OFF: with the policy disabled this module is a pass-through;
 *   - NO binding for the session (never attached, or already DISPOSED) means no
 *     ledger owns this call, so nothing is denied — cancellation and disposal
 *     keep working;
 *   - an allocation owner (`activeItemId !== null`) admits ordinary work;
 *   - admission is per call and happens once, so PREVIOUSLY ADMITTED operations
 *     are never retroactively revoked;
 *   - the canonical round feed stays fire-and-forget: this module reads
 *     COMMITTED ownership, never awaits the feed and never blocks it.
 *
 * EXPLICIT LIMITATIONS
 * --------------------
 *   - control-plane expenditure is NOT bounded by this repair;
 *   - dispatch-time allocation identity is NOT qualified here;
 *   - a mixed response containing `select(...)` plus ordinary work will have its
 *     ordinary work DENIED under the pre-change owner; the model must propose
 *     that work again once ownership is established. That is the qualified
 *     outcome, not a bypass.
 */

import type { AgentBeforeToolContext, AgentBeforeToolResult, AgentRuntimeHooks } from "@cline/shared"
import { Logger } from "@shared/services/Logger"
import { resolveTwlCapabilityEnabledFromProfile, TWL_WORK_PLANE_ADMISSION_FEATURE_ID } from "@/sdk/dogfood-feature-activation"
import { TASK_WORK_LEDGER_TOOL_NAME } from "./ledger-tool"
import { TWL_RESERVED_MACHINE_CONDITION_PREFIX } from "./machine-condition-grammar"
import { isQualificationRepairOwed } from "./session-binding"
import { getTaskWorkLedgerBinding } from "./session-host"

/** The classification of one tool name at the admission boundary. */
export type TwlToolAdmissionClass = "control_plane" | "independent_authority" | "ordinary_work"

/**
 * Tools that carry an INDEPENDENT lifecycle or settlement authority, keyed by
 * tool name with the authority that name carries.
 */
const INDEPENDENT_AUTHORITY_TOOLS: Readonly<Record<string, string>> = {
	command_status: "background_result_consumption",
	cancel_command: "cancellation",
	submit_and_exit: "completion_settlement",
	attempt_completion: "completion_settlement",
	ask_question: "host_interaction",
	ask_followup_question: "host_interaction",
}

/** Classify one tool name at the admission boundary. */
export function classifyToolAdmissionAuthority(toolName: string): TwlToolAdmissionClass {
	const name = typeof toolName === "string" ? toolName.trim() : ""
	if (name.length === 0) return "ordinary_work"
	if (name === TASK_WORK_LEDGER_TOOL_NAME) return "control_plane"
	if (Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)) return "independent_authority"
	return "ordinary_work"
}

/** The authority an exempt tool name carries, or `undefined` for ordinary work. */
export function independentAuthorityForTool(toolName: string): string | undefined {
	const name = typeof toolName === "string" ? toolName.trim() : ""
	if (!Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)) return undefined
	return INDEPENDENT_AUTHORITY_TOOLS[name]
}

/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01-C1 (LQRA-01-C1,
 * W2) — THE BOUNDED TOOL FAMILY A QUALIFICATION-REPAIR ADMISSION COVERS.
 *
 * THE DEFECT THIS BOUNDS
 * ----------------------
 * The predecessor admitted the repair with `admit: true` for ANY ordinary-work
 * tool once the session-scoped repair signal was set. The signal therefore
 * lifted work-plane admission for the whole ordinary-work surface — including
 * tools that cannot change the subject the authorized check evaluates — with no
 * work item and no tool-family bound.
 *
 * WHAT THIS IS
 * ------------
 * An explicit ALLOWLIST of ordinary-work tools whose use can actually discharge
 * a qualification repair: the tools that OBSERVE the subject, CHANGE it, and
 * RUN the build/commit step that settles a dirty tracked tree. Everything
 * outside this set stays denied under the incumbent settled-ledger decision, so
 * the exception cannot become a general widening.
 *
 * WHAT IT DOES NOT CHANGE: `control_plane`, `independent_authority` and every
 * policy/binding/ownership check above and below in `decideWorkPlaneAdmission`
 * are untouched. The exception still requires `all_obligations_settled`, a LIVE
 * binding for THIS session, and a HOST-CLASSIFIED repairable outcome; it still
 * grants no completion credit, and every other incumbent control (command
 * execution, resource grants, review) still applies unchanged.
 */
const QUALIFICATION_REPAIR_TOOLS: ReadonlySet<string> = new Set([
	// Observation: locate the defect the authorized check reports.
	"read_files",
	"search_files",
	"list_files",
	// Subject mutation: change the implementation the check evaluates.
	"editor",
	"apply_patch",
	"write_to_file",
	// Settlement: rerun the check locally and commit the authorized correction.
	"run_commands",
])

/** Whether this tool is inside the bounded qualification-repair tool family. */
export function isQualificationRepairTool(toolName: string): boolean {
	const name = typeof toolName === "string" ? toolName.trim() : ""
	return name.length > 0 && QUALIFICATION_REPAIR_TOOLS.has(name)
}

/**
 * The EXPLICIT environment override.
 *
 * `CLINEMM_TWL_WORK_PLANE_ADMISSION` — `1`/`true` enables the enforcement,
 * every other non-blank value disables it, and an ABSENT or blank value falls
 * through to the disabled default. This mirrors the existing TWL switches
 * exactly (`CLINEMM_TASK_WORK_LEDGER`, `CLINEMM_TWL_SEMANTIC_ATTESTATION`,
 * `CLINEMM_TWL_PROGRESS_SENSITIVE_RENEWAL`), so an isolated enforcement
 * experiment needs no user-settings surface and no new configuration system.
 */
export function readWorkPlaneAdmissionEnvironmentOverride(): boolean | undefined {
	const raw = process.env.CLINEMM_TWL_WORK_PLANE_ADMISSION
	if (typeof raw !== "string") return undefined
	const value = raw.trim().toLowerCase()
	if (value.length === 0) return undefined
	if (value === "1" || value === "true") return true
	return false
}

/** The EFFECTIVE policy. The DEFAULT is DISABLED. */
export function resolveWorkPlaneAdmissionPolicy(): { readonly enabled: boolean } {
	// ACT-CLINEMM-DOGFOOD-ALL-FEATURES-01: the resolved dogfood profile is
	// the capability's activation authority. The EXPLICIT operator override
	// still wins (it is read FIRST), so an operator can always disable the
	// enforcement, and the profile only fills in the ABSENT case.
	//
	// When the profile has NOT spoken (`undefined`), the incumbent
	// env-var-only behaviour is preserved verbatim.
	//
	// Enabling the capability here does NOT widen the enforcement itself: the
	// admission decision below is still a pure function of the COMMITTED
	// ledger ownership, and the exempt-tool registry is unchanged.
	const override = readWorkPlaneAdmissionEnvironmentOverride()
	if (override !== undefined) return { enabled: override }
	const fromProfile = resolveTwlCapabilityEnabledFromProfile(TWL_WORK_PLANE_ADMISSION_FEATURE_ID)
	if (fromProfile !== undefined) return { enabled: fromProfile }
	return { enabled: false }
}

/** The stable prefix of every denial reason this module produces. */
export const TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX = "twl_work_plane_admission_denied:"

/** The ADMISSION decision for one tool call. */
export type TwlWorkPlaneAdmissionDecision =
	| { readonly admit: true; readonly reason: string }
	| { readonly admit: false; readonly reason: string }

/**
 * The committed item states the kernel's eligibility predicate treats as OPEN.
 *
 * These are the WIRE names the Elm kernel emits (`workStateName` in
 * `Domain.elm`): `pending`, `in_progress`, `blocked`, `awaiting_verification`.
 * A DISPOSED item (`verified`, `attested`, `decomposed`, `withdrawn`) is settled
 * and can never take the quantum again.
 *
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
 *
 * The WIRE names, not the kernel's PascalCase constructors: the snapshot the
 * probe reads carries the encoded names, and an eligibility proxy that matched
 * the constructors would read every wire item as DISPOSED.
 */
const TWL_OPEN_ITEM_STATES: ReadonlySet<string> = new Set(["pending", "in_progress", "blocked", "awaiting_verification"])

/**
 * The committed item states the kernel treats as DISPOSED (settled or withdrawn).
 *
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01 CORRECTION.
 *
 * This is an EXPLICIT ALLOWLIST, not the complement of the open set.
 *
 * The predecessor derived "disposed" as "the state is not one of the OPEN
 * names", so ANY unrecognized state string — a state the kernel has never
 * emitted, a future kernel state, a corrupted or truncated wire name — was
 * silently classified as DISPOSED. Because the probe's final answer for a
 * snapshot with no outstanding work is `all_obligations_settled`, that
 * misreading is a FALSE COMPLETION instruction: a ledger whose items carry an
 * unknown state was reported as fully settled and the denial told the model to
 * conclude through the completion authority.
 *
 * The kernel emits exactly eight state names (`workStateName` in
 * `Domain.elm`): the four OPEN names above and the four DISPOSED names below.
 * A state outside that closed set is NOT ESTABLISHED as disposed, so the
 * probe answers "unknown" for it — never `all_obligations_settled`.
 */
const TWL_DISPOSED_ITEM_STATES: ReadonlySet<string> = new Set(["verified", "attested", "decomposed", "withdrawn"])

/**
 * The ledger's ROOT item is a CONTAINER — but only ONCE IT HAS BEEN
 * DECOMPOSED.
 *
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01 CORRECTION.
 *
 * The predecessor UNCONDITIONALLY excluded the root from eligibility, on the
 * ground that the root is "the parent container, never independently
 * selectable work". That premise is true only for a DECOMPOSED coordinating
 * parent: the kernel's `breakdown` gives a NON-ROOT parent the `Decomposed`
 * state, while it leaves the ROOT at `InProgress` (`Transition.elm`,
 * `parentState = if parentItemId == "root" then InProgress else Decomposed`).
 * A root that has been decomposed stays a COORDINATING container: its scoped
 * children carry the work, and the root must not mask an
 * outstanding-but-ineligible ledger by always looking eligible.
 *
 * But a STANDALONE root is NOT a container: when the root is the ONLY item, it
 * is the work-bearing obligation itself. The kernel's own root-only
 * allocation behaviour is real — `selectItem` consults `eligibilityRefusal`
 * uniformly, with no root exemption, so a standalone root with an open state
 * and no blockers or dependencies IS eligible and CAN take the quantum.
 * Excluding it unconditionally reported such a ledger as
 * `all_obligations_settled`, which is a FALSE COMPLETION instruction: work
 * was outstanding and the run was not finished.
 *
 * So the root is distinguished by the committed state of its CHILDREN:
 *
 *   - the root HAS children  -> a decomposed COORDINATING parent: it is not
 *     independently selectable work, and it must not mask an
 *     outstanding-but-ineligible ledger;
 *   - the root has NO children -> a STANDALONE work-bearing root: it is
 *     ordinary work and is judged by the same predicate as any other item.
 *
 * The child count is read from the committed `childItemIds` the kernel encodes
 * (`Codec.elm`). When that fact is NOT ESTABLISHED at the calling seam, the
 * probe answers "unknown" rather than guessing — the equivalence to the
 * kernel cannot be established cheaply, so the probe must not report an
 * obligation as settled.
 *
 * The kernel still decides every transition: this only narrows which item
 * the probe reads, it does not restate the eligibility predicate.
 */
const TWL_ROOT_ITEM_ID = "root"

/**
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 (PACL-01) — the
 * ELIGIBLE-WORK PROBE at the admission boundary.
 *
 * THIS IS A PROXY, NOT A SECOND ELIGIBILITY AUTHORITY.
 *
 * The kernel's own `eligibilityRefusal` (Transition.elm) refuses an item when
 * the ledger is SUSPENDED, when the item's state is not OPEN, when the item is
 * BLOCKED with outstanding blockers, or when it has an unresolved dependency.
 * This probe reads the SAME COMMITTED fields and mirrors that predicate, so a
 * "no eligible work" answer is a faithful reading of committed state — but the
 * kernel still decides whether any `select_item` is actually committed.
 *
 * WHY IT EXISTS
 * -------------
 * The predecessor's denial text UNCONDITIONALLY instructed the model to
 * "Establish an allocation through task_work_ledger(select)". After the HOTS-01
 * correction every obligation was settled — zero outstanding — and NO item was
 * eligible, so that instruction named a transition that could not be made. The
 * instruction then amplified the impossible transition into a stagnation
 * recovery loop.
 *
 * The distinction this probe establishes is the one the incident conflated:
 *
 *   - MISSING ALLOCATION WITH ELIGIBLE WORK  — the incumbent behaviour stands:
 *     tell the model to establish an allocation, because one is lawful.
 *   - MISSING ALLOCATION WITH NO ELIGIBLE WORK — there is nothing to select;
 *     the denial must NOT instruct a selection, a renewal or a reopening of a
 *     settled obligation.
 *
 * A UNREADABLE ledger is NOT "no eligible work": it answers "unknown", which
 * keeps the incumbent instruction (least of all may this repair be able to
 * break a session whose binding was disposed mid-run).
 */
export type TWLEligibleWorkProbe =
	/** Work exists that could lawfully take the quantum. */
	| "eligible_work_exists"
	/**
	 * Every obligation is SETTLED: nothing is outstanding at all.
	 *
	 * This is the ONLY state in which "conclude the run through the existing
	 * completion authority" is unconditionally the right guidance.
	 */
	| "all_obligations_settled"
	/**
	 * Obligations REMAIN OUTSTANDING, but none of them is eligible to take the
	 * quantum (every outstanding item is blocked or dependency-bound).
	 *
	 * This is NOT a settled ledger: the task still owes work, so the truthful
	 * disposition is an INCOMPLETE / BLOCKED report, not a completion.
	 */
	| "outstanding_but_none_eligible"
	/**
	 * The ledger is SUSPENDED: an explicit resume is required before any
	 * allocation is lawful.
	 *
	 * Suspension is respected, not worked around, and it is never reported as
	 * "disposed".
	 */
	| "ledger_suspended"
	/**
	 * The committed state could not be read (or is not shaped as expected).
	 *
	 * UNKNOWN is NEVER classified as disposed: it keeps the incumbent
	 * behaviour, so this repair can never break a session.
	 */
	| "unknown"

/**
 * Probe the COMMITTED ledger for work that could lawfully take the quantum.
 *
 * Never throws: an unreadable committed model answers `unknown`, which is
 * deliberately NOT `all_obligations_settled`.
 *
 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
 *
 * The predecessor collapsed four distinct ledger states into two answers, and
 * the collapse was UNSOUND in the dangerous direction: "outstanding but none
 * eligible" and "ledger suspended" both answered `no_eligible_work`, so the
 * denial told the model to "conclude the run through the existing completion
 * authority" while work was still outstanding. That is an INCORRECT
 * completion instruction for a ledger that still owes work.
 *
 * The probe now distinguishes all four, because only ONE of them (every
 * obligation settled) justifies an unconditional completion recommendation.
 */
export function probeTwlEligibleWork(snapshot: {
	readonly items: readonly {
		readonly itemId: string
		readonly state: string
		readonly blockers: readonly string[]
		readonly dependencies: readonly string[]
		/**
		 * The item's committed CHILD item ids.
		 *
		 * `undefined` means the fact was NOT ESTABLISHED at the calling seam. It
		 * is used ONLY to decide whether the ROOT is a decomposed coordinating
		 * parent or a standalone work-bearing obligation: without it the
		 * equivalence to the kernel cannot be established cheaply, so the probe
		 * answers `unknown` rather than reporting an obligation as settled.
		 *
		 * For a NON-root item the fact is irrelevant and is not required.
		 */
		readonly childItemIds?: readonly string[]
	}[]
	/**
	 * Whether the ledger is SUSPENDED.
	 *
	 * `undefined` means the fact was NOT ESTABLISHED at the calling seam. It is
	 * deliberately NOT read as "not suspended": an unknown suspension state
	 * answers `unknown`, so it can never be classified as disposed.
	 */
	readonly suspended: boolean | undefined
}): TWLEligibleWorkProbe {
	try {
		// The suspension state must be ESTABLISHED before anything else can be
		// classified. An unestablished fact is UNKNOWN, never "not suspended".
		if (snapshot.suspended === undefined) return "unknown"
		if (snapshot.suspended) return "ledger_suspended"
		// A DEPENDENCY on an item that is itself DISPOSED is resolved; the
		// kernel resolves it the same way (`unresolvedDependencies` in the Elm
		// kernel). A dependency on anything else is unresolved.
		//
		// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
		//
		// WHY THIS PREDICATE IS READ HERE AND NOT DELEGATED.
		//
		// The Elm kernel is the only eligibility authority, but it publishes NO
		// eligibility projection on the wire: `encodeProjection` (Codec.elm)
		// exposes the counts, `mandatoryOutstanding`, `suspended` and `terminal`,
		// but the kernel's own `eligibilityRefusal` predicate
		// (Transition.elm) never crosses the wire. So there is no incumbent
		// authoritative ELIGIBILITY projection to reuse, and a host-side reading
		// of the committed fields is structurally required.
		//
		// The incumbent host-side eligibility proxy in `allocation-advisory.ts`
		// CANNOT be reused as-is: its `isOpenTwlState` matches the PascalCase
		// kernel constructors ("Pending", "InProgress"), while the wire state
		// names the snapshot actually carries are snake_case ("pending",
		// "in_progress") — see `workStateName` in Domain.elm and `encodeState`
		// in Codec.elm. Delegating to it therefore classified EVERY wire item
		// as DISPOSED, which collapsed every ledger state into
		// "all_obligations_settled" — precisely the false completion
		// instruction this amendment exists to remove.
		//
		// So this predicate reads the WIRE state names directly, and it mirrors
		// the kernel's `eligibilityRefusal` — open state, no outstanding
		// blockers, no unresolved dependency, ledger not suspended. The kernel
		// still decides every transition; this is a PROXY, not a second
		// authority, and no new bridge is built for it.
		//
		// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01
		// CORRECTION 2: an EXPLICIT ALLOWLIST of disposed states.
		//
		// Every item's state must be a state the kernel actually emits. An
		// UNRECOGNIZED state is NOT established as disposed, so the whole
		// snapshot answers `unknown` — it must never be reported as
		// `all_obligations_settled`, which is a false completion instruction.
		for (const item of snapshot.items) {
			if (!TWL_OPEN_ITEM_STATES.has(item.state) && !TWL_DISPOSED_ITEM_STATES.has(item.state)) return "unknown"
		}
		const disposed = new Set(
			snapshot.items.filter((item) => TWL_DISPOSED_ITEM_STATES.has(item.state)).map((item) => item.itemId),
		)
		let outstanding = 0
		for (const item of snapshot.items) {
			// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01
			// CORRECTION 1: the ROOT is not unconditionally excluded.
			//
			// The root is a decomposed COORDINATING parent when it HAS committed
			// children; it is then not independently selectable work and must not
			// mask an outstanding-but-ineligible ledger. A root with NO children
			// is a STANDALONE work-bearing obligation: the kernel's
			// `eligibilityRefusal` applies to it uniformly (there is no root
			// exemption in `selectItem`), so it can lawfully take the quantum and
			// it is outstanding work that must be counted.
			//
			// When the child fact is NOT ESTABLISHED the equivalence to the
			// kernel cannot be established cheaply, so the probe answers
			// `unknown` instead of guessing.
			if (item.itemId === TWL_ROOT_ITEM_ID) {
				if (item.childItemIds === undefined) return "unknown"
				if (item.childItemIds.length > 0) continue
			}
			if (!TWL_OPEN_ITEM_STATES.has(item.state)) continue
			outstanding += 1
			if ((item.blockers ?? []).length > 0) continue
			const unresolvedDependencies = (item.dependencies ?? []).filter(
				(dependency) => dependency !== item.itemId && !disposed.has(dependency),
			)
			if (unresolvedDependencies.length > 0) continue
			return "eligible_work_exists"
		}
		// Nothing is eligible. The remaining distinction is whether ANY
		// obligation is still OUTSTANDING: an outstanding-but-ineligible ledger
		// still owes work, and must not be reported as disposed.
		return outstanding > 0 ? "outstanding_but_none_eligible" : "all_obligations_settled"
	} catch {
		return "unknown"
	}
}

/**
 * ACT-CLINEMM-FINALIZATION-OBLIGATION-CONSERVATION-01 (FCA-02) — THE OPEN
 * MACHINE-CHECKABLE REQUIREMENT A COORDINATING ROOT STILL OWES.
 *
 * `probeTwlEligibleWork` deliberately SKIPS a root that has committed children,
 * because such a root is a non-selectable coordinating parent. That is correct
 * for ELIGIBILITY. It also means the probe can answer `all_obligations_settled`
 * while the ROOT itself is still OPEN and still carries an UNSATISFIED
 * host-observable condition — the kernel holds completion on exactly that
 * (`hold_parent_completion`).
 *
 * WHAT THIS ESTABLISHES, AND WHAT IT DOES NOT
 * --------------------------------------------
 * The only fact this reads is the SHAPE of a committed condition: the item is
 * OPEN and its condition declares MACHINE intent (the reserved `exists:` /
 * `structure:` prefix). That is enough to say the ledger still owes a
 * requirement only the HOST can observe.
 *
 * It is NOT evidence that the OPERATOR authorized that requirement. A
 * machine-condition prefix is model-AUTHORABLE (a proposed item can carry
 * `exists:`), so this function must never claim the requirement is "trusted" or
 * operator-authored. No committed provenance field distinguishes an
 * operator-declared condition from a model-declared one, and this module
 * deliberately introduces none. The rendered denial therefore describes an OPEN
 * MACHINE-CHECKABLE requirement — which is exactly what is established — and
 * makes no stronger provenance claim.
 *
 * Denying ordinary work in that state is CORRECT: nothing owns the quantum.
 * What is NOT correct is telling the model that "every recorded obligation is
 * settled, so no allocation can be established" and directing it to conclude.
 * The ledger still owes a real finalization fact, and the model can still reach
 * it: the control plane stays admitted, so the remaining finalization can be
 * declared as work and then selected. FCA-02 executed that recovery
 * (propose_breakdown -> committed, select -> committed, admission ->
 * `allocation_present`) against the real kernel.
 *
 * The detection is deliberately NARROW, so the incumbent wording is preserved
 * for every other task:
 *   - the item is OPEN (never verified / attested / withdrawn / decomposed);
 *   - it carries a RESERVED MACHINE condition (`exists:` / `structure:`), which
 *     is precisely a HOST-OBSERVABLE requirement.
 * A task whose condition is semantic (model-authored prose) keeps the incumbent
 * text exactly, so legacy behaviour is unchanged.
 *
 * This reads the kernel's already-committed contract. It establishes no
 * authority, admits nothing, and can never authorize a completion.
 */
function findOpenMachineCheckableRequirement(snapshot: {
	readonly items: readonly {
		readonly itemId: string
		readonly state: string
		readonly verificationCondition?: string | null
	}[]
}): { readonly itemId: string; readonly condition: string } | null {
	for (const item of snapshot.items) {
		if (!TWL_OPEN_ITEM_STATES.has(item.state)) continue
		const condition = typeof item.verificationCondition === "string" ? item.verificationCondition.trim() : ""
		if (condition.length === 0) continue
		if (!TWL_RESERVED_MACHINE_CONDITION_PREFIX.test(condition)) continue
		return { itemId: item.itemId, condition }
	}
	return null
}

/**
 * Decide whether ONE tool call may receive new execution admission.
 *
 * A denial is produced ONLY when every one of these is positively established:
 *   1. the policy is enabled (default off);
 *   2. a ledger binding is attached to this session;
 *   3. the committed model has NO active allocation owner;
 *   4. the tool is ORDINARY WORK (not control plane, no independent authority).
 *
 * An unreadable ledger is NOT an established ownerless state: it admits, with a
 * warning, because this repair must never be able to break a session — least of
 * all one whose binding was disposed mid-run.
 */
/**
 * ACT-CLINEMM-DETERMINISTIC-EXECUTION-VERIFICATION-04-C1 (DEV-04-C1, W3) — THE
 * ACTIVE ITEM'S STALE PREREQUISITE, or `null` when none is stale.
 *
 * A CURRENT ALLOCATION IS NOT A CURRENT PREREQUISITE. The predecessor admitted
 * any tool whenever SOME item owned the quantum (`allocation_present`), so an
 * ACTIVE dependent kept its ordinary-work access even after the executable
 * obligation it rests on had settled on evidence for a subject that no longer
 * exists. Reconcile-at-progression only repairs the kernel on the NEXT
 * progression boundary; the work performed in between was already admitted.
 *
 * This computes the owner's dependency closure from the COMMITTED model and
 * reports the first prerequisite the host currently observes as stale. It only
 * ever REMOVES admission, and it never withdraws, reopens or rewrites anything:
 * the kernel remains the sole authority for eligibility and completion.
 */
function stalePrerequisiteOf(
	snapshot: { readonly items: readonly { readonly itemId: string; readonly dependencies: readonly string[] }[] },
	owner: string,
	lapse: { readonly itemId: string; readonly reason: string } | null,
): { readonly itemId: string; readonly reason: string } | null {
	if (lapse === null) return null
	const byId = new Map(snapshot.items.map((item) => [item.itemId, item]))
	const seen = new Set<string>()
	const stack: string[] = [...(byId.get(owner)?.dependencies ?? [])]
	while (stack.length > 0) {
		const id = stack.pop() as string
		if (seen.has(id)) continue
		seen.add(id)
		if (lapse.itemId === id) return lapse
		const dependency = byId.get(id)
		if (dependency !== undefined) stack.push(...dependency.dependencies)
	}
	return null
}

export function decideWorkPlaneAdmission(input: {
	readonly sessionId: string | undefined
	readonly toolName: string
}): TwlWorkPlaneAdmissionDecision {
	if (!resolveWorkPlaneAdmissionPolicy().enabled) return { admit: true, reason: "policy_disabled" }

	const classification = classifyToolAdmissionAuthority(input.toolName)
	if (classification === "control_plane") return { admit: true, reason: "control_plane" }
	if (classification === "independent_authority") {
		return { admit: true, reason: `independent_authority:${independentAuthorityForTool(input.toolName)}` }
	}

	const sessionId = typeof input.sessionId === "string" ? input.sessionId.trim() : ""
	if (sessionId.length === 0) return { admit: true, reason: "no_session_identity" }

	const binding = getTaskWorkLedgerBinding(sessionId)
	if (!binding) return { admit: true, reason: "no_binding" }

	let owner: string | null
	let eligibleWork: TWLEligibleWorkProbe = "unknown"
	// FCA-02: a settled LEDGER is not a settled REQUIREMENT. A coordinating root
	// is skipped by the eligibility probe, so the owed machine-checkable
	// requirement must be read from the committed model in the same pass.
	let owedRequirement: { readonly itemId: string; readonly condition: string } | null = null
	// DEV-04-C1 (W3): the SAME committed read serves the prerequisite check, so
	// ownership and prerequisite staleness are judged against ONE snapshot.
	let committedSnapshot: {
		readonly items: readonly { readonly itemId: string; readonly dependencies: readonly string[] }[]
	} | null = null
	try {
		const committed = binding.coordinator.model()
		committedSnapshot = committed
		owner = committed.activeItemId
		eligibleWork = probeTwlEligibleWork(committed)
		owedRequirement = findOpenMachineCheckableRequirement(committed)
	} catch (error) {
		Logger.warn("[TWL] work-plane admission could not read committed ownership:", error)
		return { admit: true, reason: "ownership_unreadable" }
	}
	if (owner !== null && owner !== undefined) {
		// A CURRENT ALLOCATION IS NOT A CURRENT PREREQUISITE.
		if (committedSnapshot !== null) {
			const stale = stalePrerequisiteOf(committedSnapshot, owner, binding.coordinator.currentEvidenceApplicabilityLapse())
			if (stale !== null) {
				// THE BOUNDED REPAIR FAMILY STAYS ADMITTED.
				//
				// Refusing the tools that can actually fix the subject would make
				// the stale prerequisite unrecoverable: the model could requalify
				// but never repair. This is the SAME bounded family the incumbent
				// qualification-repair exception uses, so the exception cannot
				// become a general widening of ordinary work.
				if (isQualificationRepairTool(input.toolName)) {
					return { admit: true, reason: `stale_prerequisite_repair:${stale.itemId}` }
				}
				return {
					admit: false,
					reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} "${owner}" owns the execution quantum, but its prerequisite "${stale.itemId}" settled on evidence that no longer applies to the current subject (${stale.reason}). "${input.toolName}" was not admitted as ordinary work. Repair the implementation, commit it, and re-establish that prerequisite through task_work_ledger(request_verification); only then is the dependent work admitted again. No credit is granted and nothing was changed by this refusal.`,
				}
			}
		}
		return { admit: true, reason: "allocation_present" }
	}

	// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 (PACL-01) — FINAL
	// AMENDMENT.
	//
	// The denial text is now STATE-SPECIFIC. The predecessor answered the same
	// text for "every obligation is settled" and for "obligations are still
	// outstanding but none is eligible", and both told the model to conclude
	// through the completion authority — which is a FALSE completion
	// instruction whenever work is still owed.
	//
	// EACH CASE NAMES ITS OWN LAWFUL DISPOSITION:
	//
	//   - ALL OBLIGATIONS SETTLED — the only case that unconditionally
	//     recommends concluding through the existing completion authority.
	//   - OUTSTANDING BUT NONE ELIGIBLE — work is still owed; the truthful
	//     disposition is an INCOMPLETE / BLOCKED report through the incumbent
	//     control mechanisms, NOT a completion.
	//   - LEDGER SUSPENDED — suspension is respected: an explicit resume is
	//     required, and no allocation may be established around it.
	//   - UNKNOWN — never classified as disposed; the incumbent behaviour
	//     stands so a session can never be broken by this repair.
	//
	// None of these creates NEW authority: `submit_and_exit` /
	// `attempt_completion` remain admitted by the incumbent
	// `independent_authority` classification above, and no completion is
	// AUTHORIZED here — the completion-control authority is unchanged and still
	// decides.
	// ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W3) —
	// A FAILED MANDATORY QUALIFICATION IS OUTSTANDING WORK THE HOST ITSELF OWES.
	//
	// The W2 witness proved the contradiction: every obligation is settled, the
	// authorized check FAILS, and this decision denies every work-performing tool
	// with the false instruction to "conclude the run", while the repair route it
	// names (`propose_breakdown` under the settled parent) is refused by the
	// kernel with `implicit_scope_expansion`. Recording the qualification failure
	// is what lets this decision admit the REPAIR instead of ending the run.
	//
	// THE BOUND IS THE HOST'S OWN OBSERVATION, and since LQRA-01-C1 it is TWO
	// bounds rather than one:
	//
	//   1. OUTCOME CLASSIFICATION (W1). The signal is recorded only when the
	//      host CLASSIFIES this unsuccessful consumption as repairable — an
	//      authorized check that actually RAN to a terminal non-pass, or a dirty
	//      tracked subject an authorized commit settles. An unavailable
	//      executable, an assurance downgrade refusal, a foreign-session
	//      receipt, a kernel refusal or a non-defect outcome records NO signal.
	//   2. TOOL FAMILY (W2). Even when a repairable outcome IS recorded, only
	//      the bounded repair family (`isQualificationRepairTool`) is admitted.
	//      Every other ordinary-work tool keeps the incumbent settled-ledger
	//      denial, so this exception is never a general widening.
	//
	// It is still cleared by a fresh ACCEPTED qualification and by binding
	// disposal, and it grants NO completion credit — the kernel still decides
	// completion and the gate re-executes the check. No obligation is reopened,
	// renewed or re-selected, and no item is created.
	if (
		eligibleWork === "all_obligations_settled" &&
		isQualificationRepairOwed(sessionId) &&
		isQualificationRepairTool(input.toolName)
	) {
		return { admit: true, reason: "qualification_repair_owed" }
	}

	if (eligibleWork === "all_obligations_settled") {
		// ACT-CLINEMM-FINALIZATION-OBLIGATION-CONSERVATION-01 (FCA-02).
		//
		// A settled LEDGER is not a satisfied REQUIREMENT. When the coordinating
		// root is still OPEN and still owes a host-observable condition, the
		// incumbent text was factually wrong twice over: "every recorded
		// obligation is settled" (the root is not) and "no allocation can be
		// established" (the control plane stays admitted, and declaring the
		// remaining finalization as work restores `allocation_present`).
		//
		// Directing the model to conclude there is precisely the premature
		// finalization this ACT repairs. The denial is UNCHANGED (nothing owns the
		// quantum, so the call is still refused); only the LAWFUL DISPOSITION is
		// now stated truthfully, and it names the incumbent recovery that was
		// executed end to end.
		if (owedRequirement !== null) {
			return {
				admit: false,
				reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} no item owns the execution quantum and no item is eligible to take it, so "${input.toolName}" was not admitted. Every other recorded obligation is settled, but this task still OWES an open machine-checkable requirement "${owedRequirement.itemId}" (${owedRequirement.condition}), which only the HOST can observe. The required finalization is therefore still reachable and the run is NOT complete: the ledger control plane is admitted, so declare the remaining finalization (commit, canonical gate, evidence observation) as work through task_work_ledger(propose_breakdown) and then take the quantum with task_work_ledger(select). Do not claim completion, and do not select, renew or reopen a settled obligation.`,
			}
		}
		return {
			admit: false,
			reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} no item owns the execution quantum and no item is eligible to take it, so "${input.toolName}" was not admitted. Every recorded obligation is settled, so no allocation can be established. Conclude the run through the existing completion authority (submit_and_exit) using the evidence already gathered; do not select, renew or reopen a settled obligation.`,
		}
	}

	if (eligibleWork === "outstanding_but_none_eligible") {
		return {
			admit: false,
			reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} no item owns the execution quantum and no item is eligible to take it, so "${input.toolName}" was not admitted. Outstanding obligations remain, but each is blocked or waiting on an unresolved dependency, so no allocation can be established. The run is NOT complete: report it as incomplete or blocked through the existing control mechanisms (task_work_ledger report_blocker / checkpoint, then submit_and_exit with that account). Do not claim completion, and do not select, renew or reopen a settled obligation.`,
		}
	}

	if (eligibleWork === "ledger_suspended") {
		return {
			admit: false,
			reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} no item owns the execution quantum and the ledger is suspended, so "${input.toolName}" was not admitted. Suspension requires an explicit resume before any allocation is lawful; it is not a settled ledger and it is not a completed run. Resume the ledger through the existing control mechanisms, or report the run as suspended and incomplete. Do not select, renew or reopen a settled obligation.`,
		}
	}

	return {
		admit: false,
		reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} no item owns the execution quantum, so "${input.toolName}" was not admitted. Establish an allocation through task_work_ledger(select) and propose this work again.`,
	}
}

type ComposableHookBag = AgentRuntimeHooks & {
	/** Marks a bag this module has already composed, making composition idempotent. */
	readonly taskWorkLedgerBeforeToolComposed?: true
}

/**
 * Compose the work-plane admission decision onto `hooks.beforeTool`.
 *
 * Returns `hooks` unchanged when it is falsy or already composed. The incumbent
 * `beforeTool` runs FIRST and its result is the BASE, so an incumbent rewrite,
 * policy override, appended context or skip is preserved; this module only ADDS
 * a denial when the incumbent did not already skip the call.
 */
export function composeTaskWorkLedgerBeforeTool<T extends AgentRuntimeHooks | undefined>(hooks: T): T {
	if (!hooks) return hooks
	if ((hooks as ComposableHookBag).taskWorkLedgerBeforeToolComposed === true) return hooks

	const baseBeforeTool = hooks.beforeTool
	const composed: ComposableHookBag = {
		...hooks,
		beforeTool: async (context: AgentBeforeToolContext): Promise<AgentBeforeToolResult | undefined> => {
			const control = await baseBeforeTool?.(context)
			// The incumbent already decided this call; this module never overrides an
			// incumbent skip and never reopens it.
			if (control?.skip === true) return control
			try {
				const decision = decideWorkPlaneAdmission({
					sessionId: context.snapshot?.sessionId,
					toolName: context.toolCall?.toolName ?? "",
				})
				if (decision.admit) return control
				// NONTERMINAL per-tool denial. `stop` is deliberately NOT set: this
				// denies ONE call and never terminates the run.
				return { ...control, skip: true, reason: decision.reason }
			} catch (error) {
				// Never throw from an admission hook: a failure must not break a run.
				Logger.warn("[TWL] work-plane admission composition failed:", error)
				return control
			}
		},
		taskWorkLedgerBeforeToolComposed: true,
	}
	return composed as T
}
