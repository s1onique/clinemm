/**
 * ACT-CLINEMM-R2-TWL-PRODUCTION-LIFECYCLE-CLOSURE-01 (W1.C) — the model-callable
 * work-ledger tool, split out of `session-host.ts` under the 500-line policy.
 *
 * This module is the MODEL SURFACE of the ledger and nothing else: input
 * validation, bounded inspection and proposal settlement. It owns no registry,
 * no attachment authority and no lifecycle state, so it cannot become a second
 * lifecycle owner. The caller supplies the currency predicate, which the
 * attachment seam in `session-host.ts` derives from the registered binding.
 *
 * The tool exposes PROPOSALS ONLY: it cannot verify an item, inject a verdict,
 * withdraw work, or authorize completion.
 */

import { type AgentTool, createTool } from "@cline/shared"
import { TWL_ACCEPTED_ANSWER_EVIDENCE_REFERENCE_FORMATS } from "./accepted-answer-occurrence"
import { probeTwlEligibleWork } from "./before-tool-admission"
import type { TWLOpOutcome } from "./contracts"
import type { TWLItemSpecInput } from "./coordinator"
import type { TWLProjectionJson, TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import {
	classifyVerificationCondition,
	TWL_MACHINE_CONDITION_SYNTAX,
	type TWLArtifactAdmissibility,
	type TWLInadmissibleCondition,
	type TWLMalformedCondition,
} from "./host-verification"
import { TWL_RUNTIME_EVIDENCE_REFERENCE_FORMATS } from "./runtime-evidence-reference"
import type { TaskWorkLedgerSessionBinding } from "./session-binding"
// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 — AMENDMENT A1 (A1.5): the
// HOST-RECORDED operator disposition authorization. The tool READS it; it can
// never write it, and it never accepts an authorization fact from the model's
// own arguments.
import { consumeOperatorDispositionAuthorization, readApplicableOperatorDispositionAuthorization } from "./session-host"

export const TASK_WORK_LEDGER_TOOL_NAME = "task_work_ledger"

export interface TaskWorkLedgerToolInput {
	operation:
		| "inspect"
		| "propose_breakdown"
		| "select"
		| "checkpoint"
		| "report_blocker"
		| "resolve_blocker"
		| "request_verification"
		| "attest_completion"
	parentItemId?: string
	itemId?: string
	items?: TWLItemSpecInput[]
	checkpointId?: string
	summary?: string
	attestationId?: string
	account?: string
	limitations?: string[]
	evidenceRefs?: string[]
	nextAction?: string | null
	blockers?: string[]
}

function readString(record: Record<string, unknown>, key: string): string {
	const value = record[key]
	if (typeof value !== "string" || value.trim().length === 0) {
		throw new Error(`${key} must be a non-empty string`)
	}
	return value
}

function readOptionalString(record: Record<string, unknown>, key: string): string | undefined {
	const value = record[key]
	if (value === undefined || value === null) return undefined
	if (typeof value !== "string") {
		throw new Error(`${key} must be a string when provided`)
	}
	return value
}

function readStringArray(record: Record<string, unknown>, key: string): string[] {
	const value = record[key]
	if (value === undefined) return []
	if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
		throw new Error(`${key} must be an array of strings`)
	}
	return value as string[]
}

/**
 * Read a model-requested assurance class.
 *
 * This is a REQUEST, not a classification. The HOST derives the effective
 * assurance class from the proposed CONDITION and the effective policy
 * (`deriveEffectiveAssurance`); this value can only ever STRENGTHEN the
 * requirement (ask for host verification of a semantic claim). An unknown class
 * is refused rather than coerced, so it can never silently become either a
 * host-verification requirement or an attestation.
 */
function readAssurance(record: Record<string, unknown>): "host_verification" | "semantic_attestation" | undefined {
	const value = record.assuranceRequirement
	if (value === undefined || value === null) return undefined
	if (value === "host_verification" || value === "semantic_attestation") return value
	throw new Error(`assuranceRequirement must be "host_verification" or "semantic_attestation"`)
}

function readItemSpecs(record: Record<string, unknown>): TWLItemSpecInput[] {
	const value = record.items
	if (!Array.isArray(value)) {
		throw new Error("items must be an array")
	}
	return value.map((entry) => {
		if (entry === null || typeof entry !== "object") {
			throw new Error("each item must be an object")
		}
		const spec = entry as Record<string, unknown>
		const assurance = readAssurance(spec)
		return {
			itemId: readString(spec, "itemId"),
			title: readString(spec, "title"),
			parentItemId: readOptionalString(spec, "parentItemId") ?? null,
			dependencies: readStringArray(spec, "dependencies"),
			verificationCondition: readOptionalString(spec, "verificationCondition") ?? null,
			nextAction: readOptionalString(spec, "nextAction") ?? null,
			...(assurance === undefined ? {} : { assuranceRequirement: assurance }),
		}
	})
}

function readOptionalRevision(record: Record<string, unknown>): number | undefined {
	const value = record.expectedRevision
	if (value === undefined || value === null) return undefined
	if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
		throw new Error("expectedRevision must be a positive integer when provided")
	}
	return value
}

/**
 * Read an optional boolean flag (currently `complete` on `inspect`).
 *
 * A non-boolean value is refused rather than coerced: a flag that silently
 * becomes `false` would hide the difference between "not requested" and "asked
 * for the authoritative text and silently did not get it".
 */
function readOptionalBoolean(record: Record<string, unknown>, key: string): boolean | undefined {
	const value = record[key]
	if (value === undefined || value === null) return undefined
	if (typeof value !== "boolean") throw new Error(`${key} must be a boolean when provided`)
	return value
}

/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W4) — the per-operation
 * argument contract.
 *
 * The frozen live session produced `expectedRevision is required for mutation
 * proposals (checkpoint)` for a checkpoint that omitted BOTH `checkpointId` and
 * `summary`: the refusal named only the revision, so the model had to infer the
 * rest of the contract from the schema. Every recoverable refusal now names the
 * missing argument, the operation's full required set, the token in force and
 * the next valid action.
 */
const TWL_OPERATION_ARGUMENTS: Record<string, readonly string[]> = {
	inspect: [],
	propose_breakdown: ["items"],
	select: ["itemId"],
	checkpoint: ["itemId", "checkpointId", "summary"],
	report_blocker: ["itemId", "blockers"],
	resolve_blocker: ["itemId", "resolved"],
	request_verification: ["itemId"],
	attest_completion: ["itemId", "account", "evidenceRefs"],
	// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 — AMENDMENT A1 (A1.4/A1.7):
	// the EXISTING legal withdrawal, now model-reachable. `reason` is the
	// operator-facing rationale; the AUTHORITY to withdraw is never an argument.
	withdraw: ["itemId", "reason"],
}

function isMissingArgument(record: Record<string, unknown>, key: string): boolean {
	const value = record[key]
	if (value === undefined || value === null) return true
	if (typeof value === "string") return value.trim().length === 0
	if (Array.isArray(value)) return value.length === 0
	return false
}

function argumentGuidance(operation: string, engineeringRevision: number): string {
	const required = TWL_OPERATION_ARGUMENTS[operation] ?? []
	return (
		`${operation} requires ${required.join(", ")} (plus expectedRevision). ` +
		`Resend ${operation} with every one of those arguments and expectedRevision: ${engineeringRevision}. ` +
		"No state was changed by this refusal."
	)
}

/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W2).
 *
 * MUTATION-AUTHORITY CRITICAL SECTION.
 *
 * `runLedgerProposal` reads the mutation token and only then awaits the
 * coordinator. The coordinator serializes the KERNEL application (`run`), but
 * that is too late for authority: two tool dispatches can both observe token N,
 * both pass `expectedRevision === N`, and both commit — the second one after the
 * first advanced the token, without any renewed authority. The composed
 * handoff made that worse, because the superseded intent could additionally
 * yield a quantum it never had the authority to move.
 *
 * The correction is at THIS existing boundary, and it is only ordering: the
 * same token check and the mutations it authorizes now execute inside one
 * per-binding section, so the token observed is the token in force when the
 * transition is applied. No transaction framework, no new authority, and no
 * claim of atomic persistence — a failed persistence is still reported as such.
 */
const mutationAuthoritySections = new WeakMap<TaskWorkLedgerSessionBinding, Promise<unknown>>()

function withMutationAuthority<T>(binding: TaskWorkLedgerSessionBinding, task: () => Promise<T>): Promise<T> {
	const previous = mutationAuthoritySections.get(binding) ?? Promise.resolve()
	const result = previous.then(task, task)
	mutationAuthoritySections.set(
		binding,
		result.then(
			() => undefined,
			() => undefined,
		),
	)
	return result
}

/**
 * Bounded, MODEL-FACING view of the committed projection
 * (ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01 W4).
 *
 * The durable/operator projection keeps the COMPLETE objective — that is the
 * authoritative record and its deliberate retrieval path is
 * `operatorProjection()` / the durable snapshot. What a routine tool result
 * carries must not repeat a multi-kilobyte objective on every call: the captured
 * live workload emitted 20 complete objective copies (202,280 objective bytes in
 * a 249,648-byte trace). Here the objective is bounded to an excerpt, with its
 * real length stated so nothing is silently misrepresented, while every
 * engineering fact the model needs (counts, outstanding obligations, policy,
 * suspension, terminal disposition) is preserved.
 */
const TWL_MODEL_OBJECTIVE_MAX_CHARS = 320
const TWL_MODEL_OUTSTANDING_LIMIT = 12

/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W4) — EVIDENCE INTENT.
 *
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W4).
 *
 * `evidenceLocations` is the set of roots the VERIFIER can OBSERVE. It is not a
 * grant to write, create or modify anything, it does not confine writes, and it
 * is not a task policy.
 *
 * HISTORICAL ATTRIBUTION, CORRECTED. The predecessor comment stated that dogfood
 * 08 "read such a grant as permission to CREATE an artifact ... which crossed a
 * read-only task boundary". That attribution is NOT established: the observation
 * grant is a plausible contribution to the model's decision, but no transcript,
 * ablation or controlled replay established deterministic causation, and the
 * grant is not the only wording present in that session. It is recorded here as
 * PLAUSIBLE, not as an established cause.
 *
 * The wording therefore states five things the model has to be able to tell apart:
 *
 *   1. observation authority is not mutation authority — never a write permission;
 *   2. the task's read-only/write constraints remain binding;
 *   3. observation roots do NOT enforce write confinement (they are not a
 *      mechanism; READ_ONLY_ENFORCEMENT_UNAVAILABLE is recorded separately — no
 *      task-wide read-only mode exists at the editor, command or external-tool
 *      seams, so no enforcement may be claimed or implied);
 *   4. NEW evidence belongs in a PERMITTED DESTINATION, and only where the task's
 *      actual mutation permission allows writing;
 *   5. existing evidence may suffice — artifacts are not mandatory.
 *
 * This is BOUNDED GUIDANCE, not enforcement. It deliberately does NOT tell the
 * model that the tools enforce the task's constraints: that would be an
 * unsupported claim about the execution surface, and a model that relied on it
 * could treat any unenforced path as permitted.
 */
export const TWL_EVIDENCE_LOCATION_NOTICE =
	"These are OBSERVATION roots: locations the host verifier can READ to decide a machine-checkable condition. " +
	"Observation authority is not mutation authority: it never grants permission to create or modify anything, and it does not " +
	"confine where you may write — observing a location says nothing about whether you are allowed to change it. " +
	"ACT-CLINEMM-AA-05-30: the session evidence store is HOST-MANAGED. The host verifier observes it; the model does not " +
	"administer it. Do not list or probe it as a routine evidence workflow, and do not create, modify, redirect output into, " +
	"rename into or out of, or remove anything in it — nor ask for alternate write access to it — through ordinary tools. A path " +
	"shown here is neither a request to inspect it nor permission to change it, and no approval, task scope, auto-approval, " +
	"workspace trust, observation root or generic resource grant can turn it into a writable destination. " +
	"Your task's own constraints (including any read-only or write restriction) remain binding, so check them yourself before " +
	"producing anything. Existing evidence inside these roots may be cited directly. " +
	"Prefer genuine retained terminal command references, host verification receipts, structured observations and legitimate " +
	"existing artifacts over manufacturing intermediaries; no artifact is required merely to cite an already established result. " +
	"If NEW evidence is genuinely required, produce it only in a destination the task independently authorizes (for example the " +
	"task's designated project evidence location) and only where the task's actual mutation permission allows writing. " +
	"Existing evidence may suffice: when legitimate existing observations already establish the obligation, cite them instead of " +
	"producing new artifacts. If no admissible evidence is available, report the exact missing prerequisite rather than " +
	"manufacturing a file."

function boundedProjection(projection: TWLProjectionJson): Record<string, unknown> {
	const objective = projection.activeObjective
	return {
		// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W1).
		//
		// NO revision identity is exposed inside the projection at all. The
		// durable counter used to be mirrored here (first as `revision`, then as
		// `ledgerRevision`), which put a SECOND numeric identity in every result
		// whose top-level `revision` is the mutation token. The captured live
		// session `1796056917701_ui0tc` sent `ledgerRevision` back three times
		// (81 for 77, 97 for 90, 104 for 100) and was refused as stale each time.
		// The durable counter remains authoritative in the operator projection
		// (`binding.projection().revision`) and in the durable sidecar; it is not
		// a model-facing value.
		activeObjective: objective === null ? null : truncateText(objective, TWL_MODEL_OBJECTIVE_MAX_CHARS),
		activeObjectiveChars: objective === null ? 0 : objective.length,
		activeObjectiveTruncated: objective !== null && objective.length > TWL_MODEL_OBJECTIVE_MAX_CHARS,
		verifiedCount: projection.verifiedCount,
		attestedCount: projection.attestedCount,
		outstandingCount: projection.outstandingCount,
		blockedCount: projection.blockedCount,
		completionPolicy: projection.completionPolicy,
		currentItem: projection.currentItem === null ? null : truncateText(projection.currentItem, 160),
		currentCheckpoint: projection.currentCheckpoint === null ? null : truncateText(projection.currentCheckpoint, 200),
		suspended: projection.suspended,
		terminal: projection.terminal,
		mandatoryOutstanding: projection.mandatoryOutstanding
			.slice(0, TWL_MODEL_OUTSTANDING_LIMIT)
			.map((item) => truncateText(item, 120)),
		mandatoryOutstandingCount: projection.mandatoryOutstanding.length,
	}
}

/**
 * ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W4) — the
 * INTENTIONAL retrieval path for everything routine results bound.
 *
 * Routine results stay bounded (the objective excerpt, item titles and next
 * actions are truncated), so a model that read a compacted conversation had no
 * way to recover an obligation or a completion condition past the cut. That
 * made the bound safe for byte cost but lossy for OBJECTIVE CONSERVATION:
 * authority that is not retrievable is not authority the model can honour.
 *
 * `inspect` with `complete: true` returns the UNTRUNCATED objective and, per
 * item, the untruncated title, the authorized verification condition and the
 * untruncated checkpoint/next action. It is opt-in and scoped to the bounded
 * item set, so no routine result is amplified.
 */
function completeProjection(projection: TWLProjectionJson): Record<string, unknown> {
	return {
		...boundedProjection(projection),
		activeObjective: projection.activeObjective,
		activeObjectiveTruncated: false,
		currentItem: projection.currentItem,
		currentCheckpoint: projection.currentCheckpoint,
		mandatoryOutstanding: [...projection.mandatoryOutstanding],
	}
}

/**
 * The ONE value a model must send back as `expectedRevision`.
 *
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W1): the result carries
 * exactly one revision identity. The durable counter (which also advances for
 * round charging and for runtime-owned scheduling) is NOT part of the
 * model-facing contract — it used to travel as `ledgerRevision` and the frozen
 * live session sent it back as the token three times (81/97/104 against
 * 77/90/100). It stays authoritative in the operator projection and in the
 * durable snapshot.
 *
 * `engineeringRevision` is a byte-identical alias of `revision`, retained for
 * existing consumers; it can never disagree with the token, so it introduces no
 * competing identity.
 */
function mutationToken(engineeringRevision: number): Record<string, unknown> {
	return {
		revision: engineeringRevision,
		engineeringRevision,
	}
}

/** Hard bound on how many items one inspection may return. */
const TWL_INSPECT_ITEM_LIMIT = 40

interface TWLInspectedItem {
	readonly itemId: string
	readonly title: string
	readonly state: string
	readonly parentItemId: string | null
	/** Prerequisites that are still not dispositioned. */
	readonly unresolvedPrerequisites: string[]
	readonly checkpoint: string | null
	readonly nextAction: string | null
	/** `host_verification` or `semantic_attestation`. */
	readonly assurance: string
	/** True when THIS item's disposition was a model attestation. */
	readonly attested: boolean
	/** True when the effective policy lets an attestation dispose of it. */
	readonly attestationAvailable: boolean
	/** The authorized completion condition, untruncated (complete inspection only). */
	readonly verificationCondition?: string | null
	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4): where THIS item's
	 * machine-checkable condition may legitimately put its artifact. Only the
	 * host knows the authority in force, so the model cannot discover it by
	 * guessing; it is stated here instead (complete inspection only).
	 */
	readonly admissibleArtifact?: TWLArtifactAdmissibility
}

/**
 * Bounded, TARGETED inspection.
 *
 * Enough to choose the next item — identity, title, state, unresolved
 * prerequisites, checkpoint and next action — without dumping the canonical
 * ledger or any internal coordinator state.
 *
 * The four assurance-relevant classes stay distinguishable: `verified` (host),
 * `attested` (model attestation), `withdrawn` (explicit scope withdrawal) and
 * everything still outstanding.
 */
function inspectItems(
	model: { items: TWLWorkItemJson[]; completionPolicy: string },
	itemId: string | undefined,
	complete = false,
	/** Host-side artifact authority; absent only when the caller has none. */
	classifyArtifact?: (artifactPath: string) => TWLArtifactAdmissibility,
): TWLInspectedItem[] {
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const isDispositioned = (id: string): boolean => {
		const item = byId.get(id)
		return item !== undefined && (item.state === "verified" || item.state === "attested" || item.state === "withdrawn")
	}
	// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4). The condition of a
	// committed host-verification obligation is immutable, so an item admitted
	// before this repair keeps its condition. Complete inspection therefore also
	// reports whether the host can actually observe that artifact — the one fact
	// the frozen live session was never told.
	const admissionFor = (item: TWLWorkItemJson): TWLArtifactAdmissibility | null => {
		if (classifyArtifact === undefined || item.verificationCondition === null) return null
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W2): use the ONE
		// authoritative classifier, so an obligation committed in malformed reserved
		// syntax is never reported as though it were a machine-checkable artifact.
		const classification = classifyVerificationCondition(item.verificationCondition)
		if (classification.kind !== "machine_checkable") return null
		const contract = classification.contract
		if (contract.kind !== "artifact_exists" && contract.kind !== "artifact_structure") return null
		return classifyArtifact(contract.path)
	}
	const project = (item: TWLWorkItemJson): TWLInspectedItem => {
		const admission = admissionFor(item)
		return {
			itemId: item.itemId,
			// Complete inspection returns the AUTHORITATIVE text: an obligation that
			// cannot be read in full cannot be honoured.
			title: complete ? item.title : truncateText(item.title, 160),
			state: item.state,
			parentItemId: item.parentItemId,
			unresolvedPrerequisites: [...item.dependencies, ...item.blockers].filter(
				(prerequisite) => prerequisite !== item.itemId && !isDispositioned(prerequisite),
			),
			checkpoint:
				item.checkpoint === null ? null : complete ? item.checkpoint.summary : truncateText(item.checkpoint.summary, 200),
			nextAction: item.nextAction === null ? null : complete ? item.nextAction : truncateText(item.nextAction, 200),
			assurance: item.assuranceRequirement,
			attested: item.state === "attested",
			attestationAvailable:
				item.assuranceRequirement === "semantic_attestation" &&
				model.completionPolicy === "semantic_attestation_authorized",
			...(complete
				? {
						verificationCondition: item.verificationCondition,
						...(admission === null ? {} : { admissibleArtifact: admission }),
					}
				: {}),
		}
	}

	if (itemId !== undefined) {
		const requested = byId.get(itemId)
		if (!requested) return []
		const children = model.items.filter((item) => item.parentItemId === itemId)
		return [project(requested), ...children.slice(0, TWL_INSPECT_ITEM_LIMIT - 1).map(project)]
	}
	return model.items
		.filter((item) => item.state !== "verified" && item.state !== "attested" && item.state !== "withdrawn")
		.slice(0, TWL_INSPECT_ITEM_LIMIT)
		.map(project)
}

function truncateText(value: string, limit: number): string {
	const normalized = value.replace(/\s+/g, " ").trim()
	return normalized.length <= limit ? normalized : `${normalized.slice(0, Math.max(0, limit - 3))}...`
}

/**
 * The one stable model-callable work-ledger tool.
 *
 * Deliberately NOT registered through the command-policy adapter: every
 * operation is a bounded proposal against durable engineering state, it cannot
 * mutate the workspace and it cannot publish a verdict. Anything that needs
 * approval (edits, commands) continues to go through its own authority.
 */
export function buildTaskWorkLedgerTool(
	binding: TaskWorkLedgerSessionBinding,
	/** True while `binding` is still the registered binding for its session. */
	isCurrent: () => boolean,
): AgentTool {
	return createTool({
		name: TASK_WORK_LEDGER_TOOL_NAME,
		description:
			"Propose work-ledger operations for this task. The ledger is the durable record of what the task still owes; " +
			"it is owned by the host, and this tool can only PROPOSE. Operations: " +
			'"inspect" reads the current outstanding work; ' +
			'"propose_breakdown" adds child items under a parent item (bounded, acyclic, additive); ' +
			'"select" makes one eligible item the active execution target; ' +
			'"checkpoint" records a real checkpoint summary plus the next action (never invent one); ' +
			'"report_blocker" records explicit prerequisites the item waits on; ' +
			'"resolve_blocker" clears the named prerequisites that HAVE RESOLVED (only those — every other recorded prerequisite survives and keeps the item blocked); ' +
			'"request_verification" asks the HOST to verify the item against its ORIGINAL, authorized condition; ' +
			'"attest_completion" states a bounded, evidence-backed completion account for an item whose authorized ' +
			"condition is SEMANTIC (only available when the host policy authorizes semantic attestation and the item " +
			"is declared semantic — a host-verification obligation can never be attested). " +
			// ACT-CLINEMM-AUTOMATIC-CONDITIONAL-OBLIGATION-SETTLEMENT-01-C1 (W0/W5):
			// THE LAZY-ACTIVATION CONTRACT, carried by the EXISTING tool-description
			// boundary — the same boundary the knowledge affordance already uses, and
			// the reason it is NOT restated in the bounded request injection.
			//
			// W0 established that the ledger needs NO conditional-obligation
			// mechanism: an obligation whose applicability is unknown must simply not
			// exist yet. What was missing was the STATEMENT of that lifecycle to the
			// model, which is exactly what this sentence is — no new operation, no
			// new argument, no new authority, and no attestation authority the
			// effective completion policy does not already grant.
			"Create obligations LAZILY: define an investigation obligation by its investigation deliverable (its " +
			"committed outcome is REPRODUCED, NOT_REPRODUCED or CAPTURE_INSUFFICIENT), and create repair obligations " +
			"only after positive reproduction has been established. A negative investigation is a truthful terminal " +
			"result, not a failed execution, and it closes without any manual disposition. Never pre-commit repair " +
			"work whose applicability is unknown: it becomes mandatory, selectable work before anyone knows whether " +
			"it applies. " +
			"ARGUMENTS ARE PER OPERATION — inspect: none (optional `itemId` to scope the subtree; optional " +
			"`complete: true` to retrieve the UNTRUNCATED objective, item titles and authorized completion " +
			"conditions); propose_breakdown: parentItemId, items; select: itemId; " +
			"checkpoint: itemId, checkpointId, summary (evidenceRefs and nextAction may ALSO be supplied where applicable); report_blocker: itemId, blockers; resolve_blocker: itemId, resolved; request_verification: itemId; " +
			"attest_completion: itemId, account, evidenceRefs; withdraw: itemId, reason (ONLY an obligation the HOST has already authorized for the `withdraw_inapplicable` disposition — the model can never supply that authority). Every operation EXCEPT inspect also requires " +
			"expectedRevision. Every argument listed as required for an operation is REQUIRED for it; the only defaulted argument " +
			"is propose_breakdown's parentItemId (the root item). " +
			"This tool cannot verify an item, cannot inject a verdict, cannot grant itself completion authority, and " +
			"cannot substitute evidence for a completion condition. A `withdraw` is SETTLEMENT of one obligation the " +
			"host has already authorized: it is never execution, never verification, never completion, and never a " +
			"blanket power to withdraw mandatory work. " +
			// ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01 (W1): the KNOWLEDGE-REUSE
			// GUIDANCE lives HERE, at the ONE existing tool-description boundary.
			// It is deliberately NOT restated in the active-objective instruction
			// (see `request-instruction.ts`), so the guidance is stated once and
			// cannot drift between two surfaces. It states WHEN a checkpoint is
			// useful and HOW a retained decision is retrieved; it never requires a
			// checkpoint at a quantum or item transition, and the host never
			// generates one.
			"Use checkpoints to retain established decisions, relevant evidence and concrete next actions when later work " +
			"may need them. To reuse a decision from another item, inspect that item by itemId with complete:true, " +
			"including completed items. " +
			// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01-CORRECTION-01 (RER-01 C1):
			// the ATTESTATION is a DIRECT invocation of this tool — it is NOT a
			// separate model request, and it does not cost one.
			//
			// The recorded incident counted an attestation as if it were an
			// extra model turn, which made the recovery sequence look far more
			// expensive than it was. The truth is that `attest_completion` is
			// ONE tool call in the CURRENT turn: the model calls this tool
			// directly, the host resolves the references, and the kernel
			// decides. No additional model request is issued to perform an
			// attestation, so an attestation adds ZERO model requests.
			//
			// The thing that DID cost model requests was the SEARCH for a
			// filesystem artifact to cite — and that search is now
			// unnecessary, because a runtime terminal observation is citable
			// directly.
			"An attestation is a DIRECT invocation of this tool in the CURRENT turn: it issues NO additional model " +
			"request. " +
			"Checkpoints are recorded knowledge, not verification. Revalidate assumptions when relevant source or " +
			"conditions have changed.",
		inputSchema: {
			type: "object",
			properties: {
				operation: {
					type: "string",
					enum: [
						"inspect",
						"propose_breakdown",
						"select",
						"checkpoint",
						"report_blocker",
						"resolve_blocker",
						"request_verification",
						"attest_completion",
					],
				},
				expectedRevision: {
					type: "number",
					description:
						"The mutation token: send back the `revision` value from your most recent `inspect` or mutation result. REQUIRED for every operation except inspect; a value that is not the current token is refused as a stale proposal and is never rebased. `revision` is the only revision identity a result carries; no durable ledger counter is exposed and none is accepted here.",
				},
				parentItemId: {
					type: "string",
					description:
						"Parent item for propose_breakdown. This is the ONLY defaulted argument: omit it to break down the root item.",
				},
				itemId: {
					type: "string",
					description:
						"Target item for select / checkpoint / report_blocker / resolve_blocker / request_verification / attest_completion. On inspect, scopes the returned items to this item and its children.",
				},
				complete: {
					type: "boolean",
					description:
						"inspect only: retrieve the UNTRUNCATED objective plus, per item, the untruncated title, the authorized verificationCondition and the untruncated checkpoint / next action. Routine results are bounded excerpts; use this when an obligation truncated past its first characters or the objective was lost to compaction.",
				},
				items: {
					type: "array",
					description: "Child item specs for propose_breakdown (REQUIRED for that operation).",
					items: {
						type: "object",
						properties: {
							itemId: { type: "string" },
							title: { type: "string" },
							parentItemId: { type: "string" },
							dependencies: { type: "array", items: { type: "string" } },
							verificationCondition: {
								type: "string",
								description:
									"MACHINE-CHECKABLE conditions (reserved syntax — the path/marker separator is a COLON and PIPES separate markers): " +
									"'exists:<path>' or 'structure:<path>:<marker>|<marker>' (e.g. 'structure:/authorized/path/evidence.txt:HEAD|expected-sha'). " +
									"The path may be workspace-relative. A machine-checkable condition is a HOST-VERIFICATION obligation and is ADMITTED ONLY IF the host can observe its artifact: the path must be inside one of the locations reported as `evidenceLocations` by `inspect` (an existing artifact and a not-yet-created one are both admissible). Those locations are OBSERVATION roots only — they never grant permission to create or modify files, and the task's read-only/write constraints still bind. " +
									"A path outside that authority is refused BEFORE anything is committed — put the artifact where the host can observe it, or state the obligation semantically if no suitable location is observable. " +
									"A condition that STARTS with 'exists:' or 'structure:' but does not satisfy the grammar is MALFORMED RESERVED SYNTAX and is refused before anything is committed; correct the syntax and keep the prefix rather than removing it. " +
									"Any text that does not open with 'exists:' or 'structure:' is SEMANTIC and cannot be machine-verified.",
							},
							assuranceRequirement: {
								type: "string",
								enum: ["host_verification", "semantic_attestation"],
								description:
									"OPTIONAL STRENGTHENING REQUEST only. The host derives the effective assurance class from the condition: a recognized machine-checkable condition is ALWAYS host-verified, and semantic attestation is granted only for an eligible semantic condition under an authorizing host policy. Setting this to semantic_attestation never weakens a machine-verifiable obligation.",
							},
							nextAction: { type: "string" },
						},
						required: ["itemId", "title"],
					},
				},
				checkpointId: {
					type: "string",
					description: "Stable checkpoint identity. REQUIRED for checkpoint; reusing one is refused.",
				},
				summary: { type: "string", description: "What was actually established. REQUIRED for checkpoint." },
				account: {
					type: "string",
					description:
						"Bounded completion account for attest_completion (REQUIRED): what was actually established for THIS item's authorized condition, and how.",
				},
				attestationId: {
					type: "string",
					description:
						"Stable attestation identity for attest_completion; reusing one is refused. Omit to let the host mint one.",
				},
				limitations: {
					type: "array",
					items: { type: "string" },
					description: "Material limitations of the attestation; omit only when there are none.",
				},
				evidenceRefs: {
					type: "array",
					items: { type: "string" },
					description:
						"Evidence references for checkpoint / attest_completion. Each entry NAMES one observation an ordinary read-only tool actually produced — it is a reference, not a description. Two kinds are accepted. " +
						"(1) A FILE the tool showed you: workspace-relative ('src/app.ts'), absolute inside the workspace, or anchored ('src/app.ts#L12-L20', where the anchor is an UNVERIFIED citation of the lines you looked at, not a claim the host checks). Paths may contain spaces. " +
						"(2) A RUNTIME TERMINAL OBSERVATION the host already holds for a command you ran: 'command-job:<jobId>' (the job id is shown in that command's tool result). Cite this when the fact you are attesting is a command's terminal result, so you do not have to write a file to prove it. A running command is not a terminal result, and a job id the host no longer holds does not resolve. " +
						"Prose, tool names and narrative summaries ('git rev-parse HEAD = …; status clean') are NOT references and the attestation is refused with the unusable references named. A reference that names two different artifacts (ambiguous) is refused too. Obtain evidence with ordinary read-only tools first, then cite what they showed.",
				},
				nextAction: { type: "string", description: "The real next action; omit when there is none." },
				blockers: {
					type: "array",
					items: { type: "string" },
					description: "Explicit prerequisites for report_blocker (REQUIRED for that operation).",
				},
				resolved: {
					type: "array",
					items: { type: "string" },
					description:
						"The prerequisites that HAVE RESOLVED for resolve_blocker (REQUIRED for that operation). " +
						"Each entry names a prerequisite EXACTLY as it was recorded by report_blocker; a prerequisite " +
						"that is still unresolved MUST NOT be named here. Only the named prerequisites are cleared — every " +
						"other recorded prerequisite survives and keeps the item blocked.",
				},
			},
			required: ["operation"],
		},
		timeoutMs: 10_000,
		retryable: false,
		maxRetries: 0,
		execute: async (input: unknown) => {
			if (input === null || typeof input !== "object") {
				return [{ ok: false, error: "task_work_ledger input must be an object" }]
			}
			const record = input as Record<string, unknown>
			try {
				// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W2):
				// the token check and the mutations it authorizes are one critical
				// section per binding, so a concurrent intent formed at the same
				// token cannot dispatch on authority the other intent just consumed.
				return [await withMutationAuthority(binding, () => runLedgerProposal(binding, isCurrent, record))]
			} catch (error) {
				return [{ ok: false, error: error instanceof Error ? error.message : String(error) }]
			}
		},
	})
}

const STALE_BINDING_REFUSAL =
	"[TASK WORK LEDGER] refused: this ledger binding is no longer the current binding for the session " +
	"(it was disposed or superseded). Re-inspect the current ledger before proposing again."

async function runLedgerProposal(
	binding: TaskWorkLedgerSessionBinding,
	isCurrent: () => boolean,
	record: Record<string, unknown>,
): Promise<unknown> {
	const operation = readString(record, "operation")
	if (!isCurrent()) {
		return { ok: false, operation, disposition: "stale_binding", reason: STALE_BINDING_REFUSAL }
	}
	const coordinator = binding.coordinator
	// Proposals are checked against the ENGINEERING revision: round charging and
	// host-owned continuation advance the durable revision but do not change
	// what the task owes, and the model cannot observe a host act that commits
	// between its own request preparation and dispatch.
	const engineeringRevision = coordinator.engineeringRevisionValue()
	const expectedRevision = readOptionalRevision(record)

	// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W4): the argument contract
	// is checked BEFORE anything is proposed, so a malformed call is one bounded
	// refusal that names the missing argument, the operation's required set, the
	// token in force and the next valid action — instead of a thrown message.
	const requiredArguments = TWL_OPERATION_ARGUMENTS[operation]
	if (requiredArguments !== undefined) {
		for (const argument of requiredArguments) {
			if (!isMissingArgument(record, argument)) continue
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: `missing_required_argument:${argument}`,
				missingArgument: argument,
				requiredArguments,
				...mutationToken(engineeringRevision),
				nextStep: argumentGuidance(operation, engineeringRevision),
			}
		}
	}

	// Every MUTATION proposal must carry the revision it was formed against.
	// A stale proposal is REFUSED, never silently rebased onto current state.
	if (operation !== "inspect") {
		if (expectedRevision === undefined) {
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: `expectedRevision is required for mutation proposals (${operation})`,
				missingArgument: "expectedRevision",
				requiredArguments: [...(requiredArguments ?? []), "expectedRevision"],
				...mutationToken(engineeringRevision),
				nextStep: argumentGuidance(operation, engineeringRevision),
			}
		}
		if (expectedRevision !== engineeringRevision) {
			return {
				ok: false,
				operation,
				disposition: "stale_proposal",
				reason: `proposal formed at revision ${expectedRevision}, the current mutation token is ${engineeringRevision}`,
				...mutationToken(engineeringRevision),
				// ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W3).
				//
				// A stale proposal means the ENGINEERING state moved: the mutation it
				// was formed against may no longer be the right mutation at all. Telling
				// the model to resend the same payload with a new token would replay a
				// decision made against superseded state — the model must look first.
				nextStep:
					'Inspect the current ledger state (`operation: "inspect"`), reconsider whether this mutation is still the right one for the work that is actually outstanding, and resubmit only if it still is. Do not resend the same proposal unchanged.',
			}
		}
	}

	const settle = (pending: Promise<TWLOpOutcome>) =>
		settlement(
			operation,
			pending,
			() => coordinator.engineeringRevisionValue(),
			() => coordinator.observationAuthority(),
		)

	switch (operation) {
		case "inspect":
			return {
				ok: true,
				operation,
				...mutationToken(engineeringRevision),
				activeItemId: coordinator.model().activeItemId,
				// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4).
				// The host's OWN observation authority, stated before the model
				// proposes any machine-checkable condition. A model cannot discover
				// this by guessing, and the frozen live session had no way to learn
				// that the workspace was the entire admissible evidence space.
				//
				// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W4). This is
				// OBSERVATION authority and NOTHING ELSE, so the accompanying
				// notice states the distinction explicitly rather than leaving
				// the model to infer a write permission that does not exist.
				//
				// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01
				// (W4): the predecessor comment asserted as fact that dogfood 08
				// "read such a grant as permission to CREATE an artifact and wrote
				// `docs/round-c/repo-identity.md` inside the audited repository".
				// The write is observable in that session; the CAUSAL claim is not.
				// The observation grant is a PLAUSIBLE CONTRIBUTION to that
				// behaviour, and deterministic causation is NOT established (no
				// transcript, ablation or controlled replay isolates it, and the
				// grant is not the only wording in that session). The guidance is
				// corrected because it was unsupported, NOT because causation was
				// proven.
				evidenceLocations: [...coordinator.observationAuthority()],
				evidenceLocationsNote: TWL_EVIDENCE_LOCATION_NOTICE,
				projection:
					readOptionalBoolean(record, "complete") === true
						? completeProjection(binding.projection())
						: boundedProjection(binding.projection()),
				items: inspectItems(
					coordinator.model(),
					readOptionalString(record, "itemId"),
					readOptionalBoolean(record, "complete") === true,
					(artifactPath) => coordinator.classifyArtifact(artifactPath),
				),
			}
		case "propose_breakdown": {
			const parentItemId = readOptionalString(record, "parentItemId") ?? "root"
			const items = readItemSpecs(record)
			const activeBefore = coordinator.model().activeItemId
			const outcome = await coordinator.proposeBreakdown(parentItemId, items)
			const settled = settlementOf(
				operation,
				outcome,
				() => coordinator.engineeringRevisionValue(),
				() => coordinator.observationAuthority(),
			)
			return outcome.kind === "committed"
				? breakdownHandoffGuidance(settled, outcome.projection, outcome.model, activeBefore, parentItemId)
				: settled
		}
		case "select": {
			const itemId = readString(record, "itemId")
			const first = await coordinator.selectItem(itemId)
			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W2). A select for a
			// DIFFERENT item while another owns the quantum is a HANDOFF, not a
			// conflict. The kernel refuses it only after every other eligibility
			// check passed, so the refusal itself proves the target is otherwise
			// eligible; the handoff is then expressed with the EXISTING transitions
			// (`yield_quantum` returns the current item to the parent as unfinished
			// work, then `select_item` takes the quantum). Nothing is withdrawn,
			// nothing is abandoned, and single active ownership is preserved
			// throughout — the model expresses one engineering intent instead of
			// managing ownership itself.
			if (first.kind === "refused" && first.violation.startsWith("duplicate_active_execution:")) {
				const active = first.violation.slice("duplicate_active_execution:".length)
				if (active !== itemId) {
					const yielded = await coordinator.yieldQuantum(active, "yield")
					if (yielded.kind === "committed" || yielded.kind === "not_persisted") {
						const selected = await coordinator.selectItem(itemId)
						return composedSettlement(
							operation,
							[
								{ operation: "yield_quantum", itemId: active, outcome: yielded },
								{ operation: "select", itemId, outcome: selected },
							],
							() => coordinator.engineeringRevisionValue(),
						)
					}
					// The yield itself did not take: report exactly that, and do not
					// pretend the selection happened.
					return composedSettlement(
						operation,
						[{ operation: "yield_quantum", itemId: active, outcome: yielded }],
						() => coordinator.engineeringRevisionValue(),
						{
							nextStep: `"${active}" could not be handed off, so "${itemId}" was not selected. Inspect the ledger and report a real blocker, or continue "${active}".`,
						},
					)
				}
			}
			return settlementOf(operation, first, () => coordinator.engineeringRevisionValue())
		}
		case "checkpoint": {
			const itemId = readString(record, "itemId")
			const checkpointId = readString(record, "checkpointId")
			const summary = readString(record, "summary")
			const evidenceRefs = readStringArray(record, "evidenceRefs")
			const nextAction = readOptionalString(record, "nextAction") ?? null
			return await settle(coordinator.checkpoint(itemId, checkpointId, summary, evidenceRefs, nextAction))
		}
		case "report_blocker": {
			const itemId = readString(record, "itemId")
			const blockers = readStringArray(record, "blockers")
			return await settle(coordinator.block(itemId, blockers))
		}
		case "resolve_blocker": {
			const itemId = readString(record, "itemId")
			const resolved = readStringArray(record, "resolved")
			return await settle(coordinator.unblock(itemId, resolved))
		}
		case "request_verification": {
			const itemId = readString(record, "itemId")
			const outcome = await binding.verifyItem(itemId)
			const settled = settlementOf(
				operation,
				outcome,
				() => coordinator.engineeringRevisionValue(),
				() => coordinator.observationAuthority(),
			)
			// ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W5).
			// The host's ACTUAL observation — verdict AND cause — so the model can
			// tell a missing artifact from a missing marker, an ambiguous reference,
			// an unreadable authorized artifact and a location outside the host's
			// authority. Reported alongside the settlement; it never changes it.
			const observation = coordinator.lastItemObservation(itemId)
			return observation === null ? settled : { ...settled, verification: observation }
		}
		case "attest_completion": {
			const itemId = readString(record, "itemId")
			const account = readString(record, "account")
			const limitations = readStringArray(record, "limitations")
			// The evidence references are RESOLVED by the host inside the
			// coordinator; this tool never decides that a reference is valid.
			const evidenceRefs = readStringArray(record, "evidenceRefs")
			const attestationId =
				readOptionalString(record, "attestationId") ??
				`model:${itemId}:${coordinator.model().revision}:${engineeringRevision}`
			const token = () => coordinator.engineeringRevisionValue()

			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W3). ONE engineering
			// intent: "this obligation is complete, and here is the evidence for it".
			// The kernel requires the item to be awaiting verification, so a model
			// that states completion first had to discover, issue and settle a
			// separate verification request before it could speak again. The host
			// adapter composes the EXISTING transitions — request_verification, the
			// existing host settlement, then the attestation — so the model expresses
			// completion once. No second verifier, reducer, scheduler or lifecycle
			// machine is introduced: every step is the same kernel transition the
			// explicit path uses, and the kernel still decides admissibility.
			const steps: ComposedStep[] = []
			const item = coordinator.model().items.find((entry) => entry.itemId === itemId)
			// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W2).
			//
			// AN ALREADY-COMMITTED MALFORMED RESERVED CONDITION IS NOT SETTLEABLE.
			//
			// The check runs BEFORE the parent-completion prerequisite and before
			// any verification request is composed: opening a request would leave
			// the item `awaiting_verification` even though no attestation of it can
			// ever be admissible, which is a half-applied completion intent. The
			// committed condition itself is conserved and stays binding; only a NEW
			// semantic discharge is refused. The coordinator enforces the same
			// boundary for direct callers.
			const settlementContract = item === undefined ? null : binding.verificationContractFor(itemId)
			if (settlementContract !== null && settlementContract.kind === "malformed_machine_condition") {
				return {
					ok: false,
					operation,
					disposition: "refused",
					reason: `malformed_machine_condition_not_attestable:${itemId}`,
					malformedConditions: [{ itemId, condition: settlementContract.condition, reservedPrefix: "structure:" }],
					currentItem: coordinator.model().activeItemId,
					...mutationToken(engineeringRevision),
					nextStep:
						`"${itemId}" declares machine-verification intent in a condition the host can never decide, so an attestation cannot ` +
						`discharge it and no state was changed. The condition is conserved exactly as committed and stays binding. ` +
						`Disposition it through the existing withdraw + replacement lifecycle: once the operator has authorized the ` +
						`\`withdraw_inapplicable\` disposition for this obligation, withdraw it, then propose the sanctioned child again ` +
						`with the condition written in the accepted form. ${TWL_MACHINE_CONDITION_SYNTAX}`,
				}
			}
			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W1).
			//
			// PARENT-COMPLETION PREREQUISITE, at the completion boundary.
			//
			// A parent-completion claim must consult the child-obligation contract
			// the kernel uses to hold a parent open, BEFORE any verification
			// request is composed or any attestation is proposed. Relying on the
			// terminal gate instead would let a premature parent attestation
			// commit and merely fail to complete the ledger — the ledger would
			// then carry a false statement that the parent is done.
			//
			// The check is not conditioned on the parent's lifecycle state: the
			// kernel sets a NON-root container to `decomposed` but leaves the ROOT
			// parent `in_progress` after a breakdown, and an open verification
			// request (`awaiting_verification`) must not launder the same defect.
			const unresolvedChildren = unresolvedMandatoryChildren(
				coordinator.model(),
				binding.projection().mandatoryOutstanding,
				itemId,
			)
			if (unresolvedChildren.length > 0) {
				return {
					ok: false,
					operation,
					disposition: "refused",
					reason: `unresolved_children:${itemId}`,
					blockedItem: itemId,
					blockedBy: unresolvedChildren,
					currentItem: coordinator.model().activeItemId,
					...mutationToken(engineeringRevision),
					nextStep: `"${itemId}" cannot be completed while ${unresolvedChildren.join(", ")} remain outstanding. Disposition those child obligations first; the parent's own condition becomes verifiable once they are.`,
				}
			}
			if (
				item !== undefined &&
				item.pendingRequestRevision === null &&
				(item.state === "pending" || item.state === "in_progress" || item.state === "decomposed")
			) {
				const requested = await binding.verifyItem(itemId)
				steps.push({ operation: "request_verification", itemId, outcome: requested })
				if (requested.kind !== "committed" && requested.kind !== "not_persisted") {
					return composedSettlement(operation, steps, token)
				}
				const settledItem = coordinator.model().items.find((entry) => entry.itemId === itemId)
				if (settledItem?.state === "verified") {
					// The host verified the authorized condition. An attestation is
					// neither needed nor admissible; say so instead of asserting one.
					return composedSettlement(operation, steps, token, {
						ok: true,
						disposition: "already_verified",
						nextStep:
							"The host verified this item's authorized condition, so nothing further is owed for it. Continue with the remaining outstanding work.",
					})
				}
				if (settledItem?.state !== "awaiting_verification") {
					// The composed verification settled without opening an
					// attestation window (typically: a machine-checkable condition
					// that did not hold). The attestation did NOT commit, and the
					// result must not present the internal verification commit as
					// the completion intent succeeding.
					return composedSettlement(operation, steps, token, {
						ok: false,
						disposition: "refused",
						reason: `attestation_not_admissible:${itemId}`,
						itemState: settledItem?.state ?? null,
						currentItem: coordinator.model().activeItemId,
						nextStep:
							`The verification request for "${itemId}" was opened and settled, but the item is now in state ` +
							`"${settledItem?.state ?? "unknown"}" and not awaiting verification, so no attestation is admissible. ` +
							`If its authorized condition is machine-checkable, keep working until it holds and request verification again; ` +
							"a model attestation can never disposition a machine-checkable obligation.",
					})
				}
			}
			const attested = await binding.attestSemanticCompletion({
				itemId,
				attestationId,
				account,
				evidenceRefs,
				limitations,
			})
			steps.push({ operation: "attest_completion", itemId, outcome: attested })
			return composedSettlement(operation, steps, token)
		}
		// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01 — AMENDMENT A1 (A1.2 case C,
		// A1.4, A1.5, A1.7). THE EXISTING LEGAL WITHDRAWAL, NOW REACHABLE.
		//
		// The kernel transition (`withdrawItem`) and the coordinator operation
		// (`coordinator.withdraw`) ALREADY existed. Only the MODEL-FACING exposure
		// was missing, so an operator-authorized withdrawal of INAPPLICABLE
		// conditional work was impossible and the root could never close — the run
		// terminated on `unresolved_children:root` after 15 unfruitful model
		// requests.
		//
		// It is gated on the HOST-RECORDED operator authorization for THIS exact
		// obligation and THIS disposition — never on a model-supplied flag. A
		// withdrawal is SETTLEMENT: it conserves prior work, receipts, checkpoints
		// and the original acceptance condition, and it is NEVER successful
		// engineering execution or completion.
		case "withdraw": {
			const itemId = readString(record, "itemId")
			// A1.5: the authority is keyed by the binding's OWN trusted task
			// identity (`binding.taskId`, which the attachment makes the SAME string
			// as the session id) — never by a model-supplied id and never by a field
			// the binding does not carry.
			//
			// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1): the read is the
			// APPLICABILITY read. An authorization the operator recorded covers the
			// COMMITTED CONDITION they decided about, so an obligation whose
			// condition changed (a replacement reusing the same id) does not inherit
			// it.
			const committedCondition =
				coordinator.model().items.find((candidate) => candidate.itemId === itemId)?.verificationCondition ?? null
			const authorization = readApplicableOperatorDispositionAuthorization(
				binding.taskId,
				itemId,
				"withdraw_inapplicable",
				committedCondition,
			)
			if (authorization === undefined) {
				// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1): the authority
				// that permitted a settlement is CONSUMED when the settlement
				// commits, so a duplicate request no longer has it. The truthful
				// answer for an already-disposed obligation is the KERNEL's own
				// duplicate outcome — never a claim that the operator refused.
				const currentState = coordinator.model().items.find((candidate) => candidate.itemId === itemId)?.state ?? null
				if (currentState === "verified" || currentState === "attested" || currentState === "withdrawn") {
					return {
						ok: false,
						operation,
						disposition: "refused",
						reason: `withdraw_already_disposed:${itemId}`,
						itemState: currentState,
						...mutationToken(engineeringRevision),
						nextStep:
							`"${itemId}" is already ${currentState}; the duplicate was refused and no second settlement was ` +
							"created. Re-inspect the ledger before proposing anything else against it.",
					}
				}
				return {
					ok: false,
					operation,
					disposition: "refused",
					reason: `withdrawal_not_operator_authorized:${itemId}`,
					...mutationToken(engineeringRevision),
					nextStep:
						`A withdrawal requires a HOST-recorded operator authorization naming "${itemId}" for the ` +
						"`withdraw_inapplicable` disposition; the model cannot supply that authorization itself, and no " +
						"blanket withdrawal of mandatory obligations exists. Nothing was changed. Report the situation and " +
						"wait for the operator to authorize the specific disposition.",
				}
			}
			const outcome = await coordinator.withdraw(itemId, authorization.reason)
			if (outcome.kind === "committed") {
				// ACT-CLINEMM-CONDITIONAL-TERMINAL-CLOSURE-01-C1 (W1): the
				// obligation is SETTLED, so the authority that permitted it has
				// ended its applicability. It is CONSUMED here, which is why a
				// duplicate request is answered by the KERNEL's own duplicate
				// refusal instead of by authority the operator no longer needs.
				consumeOperatorDispositionAuthorization(binding.taskId, itemId)
				return {
					ok: true,
					operation,
					disposition: "committed",
					itemId,
					itemState: "withdrawn",
					activeItemId: coordinator.model().activeItemId,
					...mutationToken(coordinator.engineeringRevisionValue()),
					nextStep:
						`"${itemId}" is WITHDRAWN_INAPPLICABLE: it is settled, NOT executed and NOT verified, and its prior ` +
						"checkpoints, receipts and scheduling history are conserved. Continue with the remaining obligations.",
				}
			}
			return {
				ok: false,
				operation,
				disposition: outcome.kind === "refused" ? "refused" : outcome.kind,
				reason: `withdraw_${outcome.kind}:${itemId}`,
				itemState: coordinator.model().items.find((candidate) => candidate.itemId === itemId)?.state ?? null,
				...mutationToken(engineeringRevision),
				nextStep:
					"The kernel did not commit the withdrawal; nothing was changed. If the obligation is already " +
					"disposed, the duplicate was refused without creating a second disposition; otherwise re-inspect " +
					"the current ledger before proposing again.",
			}
		}
		default:
			return {
				ok: false,
				disposition: "refused",
				reason: `unsupported operation: ${operation}`,
				...mutationToken(engineeringRevision),
				nextStep:
					`Supported operations: ${Object.keys(TWL_OPERATION_ARGUMENTS).join(", ")}. ` +
					"Resend one of those with its required arguments and the mutation token.",
			}
	}
}

/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01 (W4) — ACTIONABLE REFUSALS.
 *
 * A recoverable refusal must let the model act without inferring internal
 * lifecycle mechanics from an opaque violation name. Every branch below names
 * the CURRENT blocker / item and the next VALID engineering action. It never
 * supplies a verdict, never authorizes a mutation and never rebases anything:
 * the token in the result stays the one the model must send back.
 */
function refusalGuidance(
	violation: string,
	model: TWLSnapshotJsonLike,
	operation: string,
	mandatoryOutstanding: readonly string[],
	/**
	 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4): the host's own authority
	 * and the refused conditions, so the refusal can name the legitimate next
	 * engineering action instead of asking for another identical attempt.
	 */
	extra?: {
		readonly inadmissibleConditions?: readonly TWLInadmissibleCondition[]
		readonly malformedConditions?: readonly TWLMalformedCondition[]
		readonly evidenceLocations?: readonly string[]
	},
): Record<string, unknown> {
	const separator = violation.indexOf(":")
	const code = separator === -1 ? violation : violation.slice(0, separator)
	const subject = separator === -1 ? "" : violation.slice(separator + 1)
	const active = model.activeItemId
	const item = model.items.find((entry) => entry.itemId === subject)
	switch (code) {
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W3).
		//
		// The refusal names the offending item, quotes the malformed condition
		// verbatim, states the accepted syntax with concrete examples and says the
		// separator out loud. It deliberately does NOT suggest dropping the
		// machine-condition prefix: doing so would trade a host-verification
		// obligation for an attestable one, which is the defect this ACT repairs.
		case "stagnation_budget_exhausted": {
			// ACT-CLINEMM-TWL-PROGRESS-SENSITIVE-RENEWAL-01 (W3.6), CORRECTED
			// by CORRECTION-01 (C1): the ONE concise, actionable model-facing
			// intervention at the renewal-budget boundary.
			//
			// It states only OBSERVABLE FACTS: this item's same-item RENEWAL
			// ALLOWANCE is exhausted, and the obligation REMAINS OUTSTANDING
			// (nothing was withdrawn, completed or abandoned). It does NOT
			// assert that engineering progress stopped — the host cannot
			// observe that, and the absence of a verification receipt is not
			// sufficient to establish it. It never claims the work is
			// finished, and never impersonates the user.
			return {
				currentItem: active,
				nextStep:
					`The renewal allowance for "${subject}" is exhausted: this item may not be re-selected for another ` +
					`allocation under the current policy. ` +
					`The item was returned to the parent as UNFINISHED work and remains outstanding: ` +
					"expiry is not completion, not abandonment and not cancellation, and no scope was withdrawn. " +
					"Use the existing evidence to select the smallest unresolved " +
					"discriminator, execute one bounded experiment, or decompose the obligation into independently " +
					"verifiable work. If an external prerequisite prevents progress, report the actual blocker " +
					"instead of renewing the same investigation.",
			}
		}
		case "malformed_machine_verification_condition": {
			const malformed = extra?.malformedConditions ?? []
			const listed = malformed
				.map((entry) => `${entry.itemId} -> ${JSON.stringify(entry.condition)} (reserved prefix ${entry.reservedPrefix})`)
				.join("; ")
			return {
				malformedConditions: malformed.map((entry) => ({
					itemId: entry.itemId,
					condition: entry.condition,
					reservedPrefix: entry.reservedPrefix,
				})),
				currentItem: active,
				nextStep:
					"Nothing was committed — no item, no sibling, no ownership change and no revision advancement. " +
					`These conditions OPEN with reserved machine-verification syntax but do not satisfy its grammar: ${listed}. ` +
					`${TWL_MACHINE_CONDITION_SYNTAX} ` +
					"Resend the SAME child items with the condition written in the accepted form. A condition that starts with " +
					"'exists:' or 'structure:' is a HOST-VERIFICATION obligation: keep the prefix and fix the syntax rather than " +
					"removing it to obtain an attestable semantic condition.",
			}
		}
		case "inadmissible_verification_condition": {
			const refused = extra?.inadmissibleConditions ?? []
			const locations = extra?.evidenceLocations ?? []
			const where =
				locations.length === 0
					? "the host has NO observation authority for this session, so no machine-checkable condition can be verified at all — report the real state of the work instead of proposing one"
					: `an authorized evidence location is one of: ${locations.join(", ")}`
			const causes = refused.map((entry) => `${entry.itemId} -> ${entry.cause} (${entry.artifactPath})`).join("; ")
			return {
				refusedConditions: refused.map((entry) => ({
					itemId: entry.itemId,
					condition: entry.condition,
					cause: entry.cause,
				})),
				currentItem: active,
				nextStep:
					`Nothing was committed. These machine-checkable conditions name an artifact the HOST cannot observe, so they could never be ` +
					`verified: ${causes}. ${where}. Re-propose the same child items with the artifact produced at an authorized location ` +
					'(workspace-relative, e.g. "exists:reports/phase0.txt"), or describe the obligation semantically if the host cannot ' +
					"observe any suitable location. A machine-checkable condition is never converted into an attestable one.",
			}
		}
		// ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01-CORRECTION-01 (W2).
		//
		// An ALREADY-COMMITTED malformed reserved condition cannot be discharged by
		// attestation. The refusal quotes the conserved condition verbatim, states
		// that nothing was rewritten, and names the ONE sanctioned disposition: the
		// existing withdraw + additive replacement lifecycle. It does not offer
		// "retry the attestation", because no attestation of this obligation can
		// ever be admissible.
		case "malformed_machine_condition_not_attestable": {
			const conserved = item?.verificationCondition ?? null
			return {
				refusedItem: subject,
				conservedCondition: conserved,
				currentItem: active,
				nextStep:
					`"${subject}" was committed with a condition that OPENS with reserved machine-verification syntax and does not satisfy ` +
					`its grammar, so the host can never decide it and an attestation cannot discharge it: ${
						conserved === null ? "(no condition)" : JSON.stringify(conserved)
					}. Nothing was committed, nothing was rewritten and no revision advanced — the condition stays exactly as committed and ` +
					"remains binding. Once the operator has authorized the `withdraw_inapplicable` disposition for it, withdraw it through " +
					"the existing withdraw lifecycle, then propose the replacement obligation with the " +
					`condition written in the accepted form. ${TWL_MACHINE_CONDITION_SYNTAX}`,
			}
		}
		// ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01 (W3.2).
		//
		// A RESTORED obligation that was verified under a condition the
		// corrected grammar now REFUSES keeps its historical receipt, but it
		// cannot decide the completion of an ancestor. Nothing is rewritten and
		// no completed historical session is reopened; the refusal names the
		// offending obligation and the sanctioned disposition.
		case "invalidly_settled_condition_blocks_completion": {
			const offending = subject
				.split(",")
				.map((entry) => entry.trim())
				.filter((entry) => entry.length > 0)
			const conserved = offending
				.map((entry) => model.items.find((candidate) => candidate.itemId === entry)?.verificationCondition ?? null)
				.map((condition) => (condition === null ? "(no condition)" : JSON.stringify(condition)))
			return {
				refusedItem: subject,
				offendingItems: offending,
				conservedConditions: conserved,
				currentItem: active,
				nextStep:
					`These obligations were verified under a machine-verification condition the host can no longer decide, so they cannot ` +
					`decide this completion: ${offending.map((entry, index) => `${entry} -> ${conserved[index]}`).join("; ")}. ` +
					"Nothing was rewritten — the historical receipt stays exactly as committed and no completed historical session is reopened — " +
					"but no NEW completion may rely on those conditions. Disposition the affected obligations through the existing authorized " +
					`lifecycle and propose their replacement with the condition written in the accepted form. ${TWL_MACHINE_CONDITION_SYNTAX}`,
			}
		}
		case "unresolved_blockers": {
			const dispositioned = new Set(["verified", "attested", "withdrawn"])
			const blocking = [...(item?.dependencies ?? []), ...(item?.blockers ?? [])].filter((prerequisite) => {
				if (prerequisite === subject) return false
				const target = model.items.find((entry) => entry.itemId === prerequisite)
				return target === undefined || !dispositioned.has(target.state)
			})
			return {
				blockedItem: subject,
				blockedBy: blocking,
				currentItem: active,
				nextStep:
					blocking.length > 0
						? `"${subject}" is waiting on ${blocking.join(", ")}; it cannot become the active item until those are dispositioned. Continue the active item${
								active === null ? "" : ` "${active}"`
							} or disposition the prerequisite work first.`
						: `"${subject}" cannot take the quantum in its current state (${
								item?.state ?? "unknown"
							}). Inspect the ledger and choose an eligible item.`,
			}
		}
		case "duplicate_active_execution":
			return {
				currentItem: subject,
				nextStep: `"${subject}" already owns the execution quantum. Continue it, or select the item you actually want to work on next: selecting another item hands ownership over safely.`,
			}
		case "attestation_without_request":
			// ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W3).
			//
			// A BLOCKED item cannot be attested at all, so telling the model to
			// "resend attest_completion" would prescribe an identical inadmissible
			// retry. Name the actual blocker and the action that can clear it.
			if (item?.state === "blocked") {
				// The kernel's own outstanding set decides which named prerequisite
				// still blocks; this diagnostic does not re-derive eligibility.
				const outstanding = new Set(mandatoryOutstanding)
				const blocking = [...item.blockers, ...item.dependencies].filter((prerequisite) => {
					if (prerequisite === subject) return false
					const target = model.items.find((entry) => entry.itemId === prerequisite)
					return target === undefined || outstanding.has(prerequisite)
				})
				return {
					blockedItem: subject,
					blockedBy: blocking,
					currentItem: active,
					nextStep: `"${subject}" is blocked${
						blocking.length > 0 ? ` by ${blocking.join(", ")}` : ""
					}, and an attestation can never answer a blocked obligation — resending it would be refused identically. Clear the blocker first (unblock it with the prerequisites that actually resolved), then complete the work and attest.`,
				}
			}
			return {
				currentItem: active,
				nextStep: `"${subject}" has no open verification request, which the kernel requires before an attestation. Resend attest_completion for it: the host opens the request and its settlement, then applies your account and evidence.`,
			}
		case "host_verification_required":
			return {
				nextStep: `"${subject}" is a machine-checkable obligation: only host verification can disposition it. Use request_verification instead of attest_completion.`,
			}
		case "attestation_not_authorized":
			return {
				nextStep: `The effective completion policy does not authorize semantic attestation, so "${subject}" stays outstanding until the host verifies its condition. Report the real state of the work instead of attesting.`,
			}
		case "item_not_eligible": {
			// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 (PACL-01) — FINAL
			// AMENDMENT.
			//
			// The incumbent guidance told the model to "choose an eligible
			// outstanding item". When NO item is eligible that instruction names
			// a selection that cannot be made — the exact impossible transition
			// that amplified the HOTS-01 incident into a recovery loop.
			//
			// So the guidance BRANCHES on the committed ledger: with eligible work
			// the incumbent instruction stands verbatim; with NO eligible work the
			// refusal names no selection, no renewal and no reopening of a settled
			// obligation, and states the lawful disposition instead.
			//
			// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
			//
			// The predecessor answered ONE text for every ineligible ledger, which
			// told the model to "conclude the run through the existing completion
			// authority" even when obligations were still outstanding. That is a
			// FALSE completion instruction, so the guidance now distinguishes:
			//
			//   - ALL SETTLED            — conclude through the completion authority;
			//   - OUTSTANDING, NONE ELIGIBLE — report incomplete / blocked, do NOT
			//     claim completion;
			//   - SUSPENDED             — an explicit resume is required.
			//
			// The probe reads the SAME committed fields the kernel's eligibility
			// predicate reads, and the kernel still decides every transition.
			const eligibleWork = probeTwlEligibleWork({
				items: model.items.map((entry) => ({
					itemId: entry.itemId,
					state: entry.state,
					blockers: entry.blockers,
					dependencies: entry.dependencies,
					// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — PACL-01
					// CORRECTION 1: the committed child ids are the incumbent
					// committed state that distinguishes a DECOMPOSED coordinating
					// root from a STANDALONE work-bearing root. They are READ
					// here, never assumed: without them the equivalence to the
					// kernel cannot be established and the probe answers
					// "unknown".
					childItemIds: entry.childItemIds,
				})),
				// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL
				// AMENDMENT: the predecessor hardcoded `suspended: false` here,
				// which made a SUSPENDED ledger indistinguishable from an active
				// one. The fact IS available at this seam (the refusal is raised
				// from a committed outcome whose authoritative projection
				// carries `suspended`), so it is READ rather than assumed.
				//
				// When the fact is not established it is passed as `undefined`,
				// which the probe treats as UNKNOWN — never as "not suspended".
				suspended: model.suspended,
			})
			if (eligibleWork === "all_obligations_settled") {
				return {
					itemId: subject,
					currentItem: active,
					nextStep: `"${subject}" is not eligible for ${operation} in state "${item?.state ?? "unknown"}", and no other item is eligible either, so no allocation can be established. Every recorded obligation is settled: do not select, renew or reopen a settled obligation. Conclude the run through the existing completion authority (submit_and_exit) using the evidence already gathered.`,
				}
			}
			if (eligibleWork === "outstanding_but_none_eligible") {
				return {
					itemId: subject,
					currentItem: active,
					nextStep: `"${subject}" is not eligible for ${operation} in state "${item?.state ?? "unknown"}", and no other item is eligible either, so no allocation can be established. Outstanding obligations remain: the run is NOT complete. Record the real blocker (report_blocker) or the real checkpoint, then report the run as incomplete or blocked through submit_and_exit. Do not claim completion, and do not select, renew or reopen a settled obligation.`,
				}
			}
			return {
				itemId: subject,
				currentItem: active,
				nextStep: `"${subject}" is not eligible for ${operation} in state "${item?.state ?? "unknown"}". Inspect the ledger and choose an eligible outstanding item.`,
			}
		}
		case "unknown_item":
			return {
				nextStep: `No item "${subject}" exists in this ledger. Inspect the ledger to read the current item identities.`,
			}
		case "terminal_ledger_frozen":
			return { nextStep: "The ledger is terminal; no further engineering transition is admissible." }
		default:
			return {}
	}
}

interface TWLSnapshotJsonLike {
	readonly activeItemId: string | null
	/**
	 * ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL AMENDMENT.
	 *
	 * Whether the ledger is SUSPENDED.
	 *
	 * The predecessor hardcoded `suspended: false` at the refusal seam, which
	 * made a suspended ledger indistinguishable from an active one. The fact
	 * IS available here: the refusal is raised from a committed outcome whose
	 * authoritative projection carries `suspended`, so the seam reads it from
	 * there instead of assuming it.
	 *
	 * `undefined` means "NOT ESTABLISHED at this seam" and is treated as
	 * "unknown" by the probe, never as "not suspended".
	 */
	readonly suspended?: boolean
	readonly items: readonly {
		readonly itemId: string
		readonly state: string
		/** The IMMUTABLE committed condition, quoted verbatim in refusals. */
		readonly verificationCondition: string | null
		readonly dependencies: readonly string[]
		readonly blockers: readonly string[]
		readonly childItemIds: readonly string[]
	}[]
}

/**
 * ACT-CLINEMM-TWL-ENGINEERING-INTENT-PROTOCOL-01-CORRECTION-01 (W1).
 *
 * The kernel's child-obligation contract, read from the kernel.
 *
 * `Domain.childrenResolved` holds a parent open until every child in
 * `childItemIds` carries a terminal disposition (`verified` / `attested` /
 * `withdrawn`). Rather than re-derive that rule here (which is what let a
 * `state === "decomposed"` shortcut drift), this intersects the parent's
 * authoritative child set with the kernel's own `mandatoryOutstanding`
 * projection. A withdrawn child is therefore satisfied, a missing child is not,
 * and no second eligibility rule exists in the adapter.
 */
function unresolvedMandatoryChildren(
	model: TWLSnapshotJsonLike,
	mandatoryOutstanding: readonly string[],
	parentItemId: string,
): string[] {
	const parent = model.items.find((entry) => entry.itemId === parentItemId)
	if (parent === undefined) return []
	const present = new Set(model.items.map((entry) => entry.itemId))
	const outstanding = new Set(mandatoryOutstanding)
	return parent.childItemIds.filter((childId) => !present.has(childId) || outstanding.has(childId))
}

/** One transition settled inside a composed engineering intent. */
interface ComposedStep {
	readonly operation: string
	readonly itemId: string
	readonly outcome: TWLOpOutcome
}

/**
 * Report a composed intent TRUTHFULLY.
 *
 * Partial persistence is never presented as one successful commit: a handoff
 * whose yield committed while the following select refused reports BOTH steps
 * and the disposition of the one that actually decided the outcome.
 */
function composedSettlement(
	operation: string,
	steps: readonly ComposedStep[],
	engineeringRevision: () => number,
	override?: Record<string, unknown>,
): Record<string, unknown> {
	const last = steps[steps.length - 1]
	const base: Record<string, unknown> = last === undefined ? {} : settlementOf(operation, last.outcome, engineeringRevision)
	if (steps.length > 1 || (steps[0] !== undefined && steps[0].operation !== operation)) {
		base.steps = steps.map((step) => ({
			operation: step.operation,
			itemId: step.itemId,
			disposition:
				step.outcome.kind === "committed"
					? "committed"
					: step.outcome.kind === "not_persisted"
						? "no_effect"
						: step.outcome.kind === "refused"
							? "refused"
							: "commit_failed",
			...(step.outcome.kind === "refused" ? { reason: step.outcome.violation } : {}),
			...(step.outcome.kind === "commit_failed" ? { reason: step.outcome.cause } : {}),
		}))
	}
	return { ...base, ...(override ?? {}) }
}

/**
 * ACT-CLINEMM-TWL-DECOMPOSITION-HANDOFF-01 (W3) — state a committed handoff.
 *
 * A successful breakdown of the ACTIVE parent releases that parent's execution
 * ownership inside the Elm kernel (atomically, in the same transition). The
 * kernel remains the only authority that decides that; this function only makes
 * the committed result say so, so the model cannot read its own successful
 * decomposition as "the parent still owns the quantum, keep working it". In the
 * frozen dogfood 07 correlation the root was still being charged runtime turns
 * after its committed breakdown; the correlation does not establish how many
 * turns it absorbed afterwards, and nothing here rests on that count.
 *
 * OBLIGATIONS ARE NOT EXECUTION TARGETS (CORRECTION-01, W1). The items named
 * here come from the kernel's own committed projection (`mandatoryOutstanding`),
 * which says what the objective still OWES — not what may take the quantum right
 * now. Those are different sets: a child that waits on a sibling, or on an open
 * prerequisite, is outstanding and ineligible at the same time. Guidance
 * therefore names the obligations and never recommends one specific item,
 * because any specific item chosen from this projection can be exactly the item
 * `select_item` refuses. Eligibility is decided by the kernel at `select` time
 * and is deliberately not re-derived here — there is no second eligibility
 * authority, and this function does not become one.
 *
 * Nothing is added when the kernel did not release ownership, when the parent was
 * not the owner, or when no descendant obligation is named.
 *
 * The addition is a `nextStep` sentence — the key this tool already uses for
 * guidance — never a new persistent or protocol field.
 */
function breakdownHandoffGuidance(
	settled: Record<string, unknown>,
	projection: TWLProjectionJson,
	model: TWLSnapshotJson,
	activeBefore: string | null,
	parentItemId: string,
): Record<string, unknown> {
	// Ownership was released exactly when the parent owned it before the commit
	// and nothing owns it after it.
	if (activeBefore === null || activeBefore !== parentItemId) return settled
	if (model.activeItemId !== null) return settled
	const outstanding = new Set(projection.mandatoryOutstanding)
	const named = model.items
		.filter((item) => item.parentItemId === parentItemId && outstanding.has(item.itemId))
		.map((item) => item.itemId)
		.slice(0, 4)
	if (named.length === 0) return settled
	return {
		...settled,
		nextStep:
			`"${parentItemId}" released the execution quantum, so it no longer owns the runtime turns. It stays ` +
			`outstanding as the coordinating parent with its original completion condition, and the objective is now ` +
			`owed by the work it scoped: ${named.join(", ")}. Being owed is not the same as being able to run: the ` +
			`kernel alone decides which of them may take the quantum, and it refuses an item whose state, blockers or ` +
			`dependencies do not allow it, so name the item you intend to execute in \`select\` and act on the kernel's ` +
			`answer. If no item is selected, the host continues one that the kernel accepts. Rounds already charged to ` +
			`"${parentItemId}" stay charged to it, and any of these items stays verifiable only through its own condition.`,
	}
}

/**
 * Report the ACTUAL disposition of a proposal.
 *
 * A refused or failed commit is reported as such — never as an optimistic
 * success — and the authoritative committed revision is always included.
 */
async function settlement(
	operation: string,
	pending: Promise<TWLOpOutcome>,
	engineeringRevision: () => number,
	/** ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4): the authority in force. */
	authority?: () => readonly string[],
): Promise<unknown> {
	return settlementOf(operation, await pending, engineeringRevision, authority)
}

/**
 * Report the ACTUAL disposition of one settled outcome.
 *
 * A refused or failed commit is reported as such — never as an optimistic
 * success — and the mutation token in force after the attempt is always
 * included. The durable counter is deliberately NOT included: it is operator
 * metadata (see `mutationToken`).
 */
function settlementOf(
	operation: string,
	outcome: TWLOpOutcome,
	engineeringRevision: () => number,
	/** ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01 (W4): the authority in force. */
	authority?: () => readonly string[],
): Record<string, unknown> {
	// The model forms its NEXT proposal against this value.
	const token = mutationToken(engineeringRevision())
	switch (outcome.kind) {
		case "committed":
			return {
				ok: true,
				operation,
				disposition: "committed",
				...token,
				effect: outcome.effect,
				projection: boundedProjection(outcome.projection),
				// ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 —
				// FINAL CONSERVATION PROBE (ESSC-01).
				//
				// The SETTLEMENT STATE BEFORE the commit. The committed
				// `projection` carries the AFTER state, and the after state
				// alone cannot distinguish a settlement ADVANCEMENT from a
				// durable mutation that settled nothing — a ledger that
				// already held settled obligations reports a nonzero count
				// either way.
				//
				// The before/after PAIR is what lets the host's progress
				// classifier tell SEMANTIC ADVANCEMENT from PERSISTENCE,
				// SCHEDULING and incidental state mutation. Only the
				// settlement counters are carried; no prose and no identity.
				settlementBefore: boundedProjection(outcome.settlementBefore),
			}
		case "not_persisted":
			return {
				ok: true,
				operation,
				disposition: "no_effect",
				...token,
				effect: outcome.effect,
				projection: boundedProjection(outcome.projection),
			}
		case "refused": {
			const inadmissible = outcome.inadmissibleConditions
			const malformed = outcome.malformedConditions
			const evidenceLocations = authority?.() ?? []
			const guidance = refusalGuidance(
				outcome.violation,
				// ACT-CLINEMM-POST-ATTESTATION-COMPLETION-LIVENESS-01 — FINAL
				// AMENDMENT: the committed snapshot carries the ledger's
				// suspension state, so the refusal seam reads it instead of
				// assuming it. `TWLSnapshotJson.suspended` is a required
				// boolean, so this seam always establishes the fact.
				{ ...outcome.model, suspended: outcome.model.suspended },
				operation,
				outcome.projection.mandatoryOutstanding,
				{
					...(inadmissible === undefined ? {} : { inadmissibleConditions: inadmissible }),
					...(malformed === undefined ? {} : { malformedConditions: malformed }),
					evidenceLocations,
				},
			)
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: outcome.violation,
				...token,
				...guidance,
				...(inadmissible === undefined ? {} : { inadmissibleConditions: inadmissible }),
				...(malformed === undefined ? {} : { malformedConditions: malformed }),
				...(evidenceLocations.length === 0 ? {} : { evidenceLocations: [...evidenceLocations] }),
				...(outcome.unresolvedEvidenceRefs === undefined
					? {}
					: {
							unresolvedEvidenceRefs: outcome.unresolvedEvidenceRefs,
							evidenceRefFormats: [
								"workspace-relative path: src/app.ts",
								"absolute path inside the workspace: /ws/src/app.ts",
								"anchored path: src/app.ts#L12-L20",
								// ACT-CLINEMM-TWL-RUNTIME-EVIDENCE-REFERENCES-01 (RER-01):
								// a runtime terminal observation the host already holds
								// for a command the model ran. Advertising it here is
								// what lets the model cite an observed fact instead
								// of manufacturing an artifact to prove it.
								...TWL_RUNTIME_EVIDENCE_REFERENCE_FORMATS,
								// ACT-CLINEMM-TWL-TAC-01-C4 (R02): the accepted final
								// answer the host retains for THIS session — the third
								// carrier, resolving ONLY for the authorized
								// answer-delivery condition of the root item.
								...TWL_ACCEPTED_ANSWER_EVIDENCE_REFERENCE_FORMATS,
							],
							nextStep:
								"Cite what an ordinary read-only tool actually showed for THIS item — a file path, or the terminal result of a command you ran; prose descriptions are not evidence and cannot resolve.",
						}),
				projection: boundedProjection(outcome.projection),
			}
		}
		case "commit_failed":
			return {
				ok: false,
				operation,
				disposition: "commit_failed",
				reason: outcome.cause,
				...token,
			}
	}
}
