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
import { TASK_WORK_LEDGER_TOOL_NAME } from "./ledger-tool"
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
	const override = readWorkPlaneAdmissionEnvironmentOverride()
	return { enabled: override === true }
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
 */
const TWL_OPEN_ITEM_STATES: ReadonlySet<string> = new Set(["pending", "in_progress", "blocked", "awaiting_verification"])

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
export type TWLEligibleWorkProbe = "eligible_work_exists" | "no_eligible_work" | "unknown"

/**
 * Probe the COMMITTED ledger for work that could lawfully take the quantum.
 *
 * Never throws: an unreadable committed model answers `unknown`, which is
 * deliberately NOT `no_eligible_work`.
 */
export function probeTwlEligibleWork(snapshot: {
	readonly items: readonly {
		readonly itemId: string
		readonly state: string
		readonly blockers: readonly string[]
		readonly dependencies: readonly string[]
	}[]
	readonly suspended: boolean
}): TWLEligibleWorkProbe {
	try {
		if (snapshot.suspended) return "no_eligible_work"
		// A DEPENDENCY on an item that is itself DISPOSED is resolved; the
		// kernel resolves it the same way (`unresolvedDependencies` in the Elm
		// kernel). A dependency on anything else is unresolved.
		const disposed = new Set(
			snapshot.items.filter((item) => !TWL_OPEN_ITEM_STATES.has(item.state)).map((item) => item.itemId),
		)
		for (const item of snapshot.items) {
			if (!TWL_OPEN_ITEM_STATES.has(item.state)) continue
			if ((item.blockers ?? []).length > 0) continue
			const unresolvedDependencies = (item.dependencies ?? []).filter(
				(dependency) => dependency !== item.itemId && !disposed.has(dependency),
			)
			if (unresolvedDependencies.length > 0) continue
			return "eligible_work_exists"
		}
		return "no_eligible_work"
	} catch {
		return "unknown"
	}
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
	try {
		const committed = binding.coordinator.model()
		owner = committed.activeItemId
		eligibleWork = probeTwlEligibleWork(committed)
	} catch (error) {
		Logger.warn("[TWL] work-plane admission could not read committed ownership:", error)
		return { admit: true, reason: "ownership_unreadable" }
	}
	if (owner !== null && owner !== undefined) return { admit: true, reason: "allocation_present" }

	// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 (PACL-01).
	//
	// NO ELIGIBLE WORK EXISTS: every committed item is settled, blocked or
	// dependency-bound, so NO lawful allocation can be established. The denial
	// is PRESERVED for this ordinary work-plane call, but its text names NO
	// selection, no renewal and no reopening of a settled obligation — because
	// there is none to name. It states the lawful disposition instead: the
	// obligation set is settled, so the run must be concluded through the
	// existing COMPLETION authority, or the outstanding host-owned observation
	// must be reconciled without more model polling.
	//
	// This creates NO new authority: `submit_and_exit` / `attempt_completion`
	// remain admitted by the incumbent `independent_authority` classification
	// above, and no completion is AUTHORIZED here — the completion-control
	// authority is unchanged and still decides.
	if (eligibleWork === "no_eligible_work") {
		return {
			admit: false,
			reason: `${TWL_WORK_PLANE_ADMISSION_DENIAL_PREFIX} no item owns the execution quantum and no item is eligible to take it, so "${input.toolName}" was not admitted. Every recorded obligation is settled or otherwise ineligible, so no allocation can be established. Conclude the run through the existing completion authority (submit_and_exit) using the evidence already gathered; do not select, renew or reopen a settled obligation.`,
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
