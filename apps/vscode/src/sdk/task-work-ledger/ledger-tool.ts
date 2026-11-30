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
import type { TWLOpOutcome } from "./contracts"
import type { TWLItemSpecInput } from "./coordinator"
import type { TWLProjectionJson, TWLWorkItemJson } from "./elm-bridge"
import type { TaskWorkLedgerSessionBinding } from "./session-binding"

export const TASK_WORK_LEDGER_TOOL_NAME = "task_work_ledger"

export interface TaskWorkLedgerToolInput {
	operation:
		| "inspect"
		| "propose_breakdown"
		| "select"
		| "checkpoint"
		| "report_blocker"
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

function boundedProjection(projection: TWLProjectionJson): Record<string, unknown> {
	const objective = projection.activeObjective
	return {
		// ACT-CLINEMM-TWL-LIVE-PROTOCOL-EFFECTIVENESS-01-AMENDMENT-01 (W3).
		//
		// This nested field used to be called `revision`, which made a SECOND
		// revision identity visible inside a result whose top-level `revision` is
		// the mutation token. The durable counter is now named for what it is
		// (`ledgerRevision`) at every level, so exactly one value can look like the
		// token a model must send back.
		ledgerRevision: projection.revision,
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
 * The durable `revision` advances for round charging (an accounting
 * observation), so exposing it as the mutation token made every honest proposal
 * stale by construction — the captured live trace shows `revision 5..8`
 * submitted against engineering revision `2`, four consecutive refusals. The
 * token is therefore the ENGINEERING revision, and the durable counter is
 * reported separately as informational only.
 */
function mutationToken(engineeringRevision: number, ledgerRevision: number): Record<string, unknown> {
	return {
		revision: engineeringRevision,
		// CONSERVED ALIAS: existing witnesses and the scheduling notice mirror the
		// token under this name. It is the SAME value as `revision` and can never
		// disagree with it, so it introduces no competing identity.
		engineeringRevision,
		ledgerRevision,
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
	/** The AUTHORIZED completion condition, untruncated (complete inspection only). */
	readonly verificationCondition?: string | null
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
): TWLInspectedItem[] {
	const byId = new Map(model.items.map((item) => [item.itemId, item]))
	const isDispositioned = (id: string): boolean => {
		const item = byId.get(id)
		return item !== undefined && (item.state === "verified" || item.state === "attested" || item.state === "withdrawn")
	}
	const project = (item: TWLWorkItemJson): TWLInspectedItem => ({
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
			item.assuranceRequirement === "semantic_attestation" && model.completionPolicy === "semantic_attestation_authorized",
		...(complete ? { verificationCondition: item.verificationCondition } : {}),
	})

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
			'"request_verification" asks the HOST to verify the item against its ORIGINAL, authorized condition; ' +
			'"attest_completion" states a bounded, evidence-backed completion account for an item whose authorized ' +
			"condition is SEMANTIC (only available when the host policy authorizes semantic attestation and the item " +
			"is declared semantic — a host-verification obligation can never be attested). " +
			"ARGUMENTS ARE PER OPERATION — inspect: none (optional `itemId` to scope the subtree; optional " +
			"`complete: true` to retrieve the UNTRUNCATED objective, item titles and authorized completion " +
			"conditions); propose_breakdown: parentItemId, items; select: itemId; " +
			"checkpoint: itemId, checkpointId, summary; report_blocker: itemId, blockers; request_verification: itemId; " +
			"attest_completion: itemId, account, evidenceRefs. Every operation EXCEPT inspect also requires " +
			"expectedRevision. An argument listed for an operation is REQUIRED for it; the only defaulted argument " +
			"is propose_breakdown's parentItemId (the root item). " +
			"This tool cannot verify an item, cannot inject a verdict, cannot withdraw or cancel work, cannot grant " +
			"itself completion authority, and cannot substitute evidence for a completion condition.",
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
						"request_verification",
						"attest_completion",
					],
				},
				expectedRevision: {
					type: "number",
					description:
						"The mutation token: send back the `revision` value from your most recent `inspect` or mutation result. REQUIRED for every operation except inspect; a value that is not the current token is refused as a stale proposal and is never rebased. `ledgerRevision` in results is the informational durable counter (it also advances for round accounting) and must NOT be sent here.",
				},
				parentItemId: {
					type: "string",
					description:
						"Parent item for propose_breakdown. This is the ONLY defaulted argument: omit it to break down the root item.",
				},
				itemId: {
					type: "string",
					description:
						"Target item for select / checkpoint / report_blocker / request_verification / attest_completion. On inspect, scopes the returned items to this item and its children.",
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
									"Machine-checkable conditions: 'exists:<path>' or 'structure:<path>:<marker>|<marker>'. The path may be workspace-relative. Any other text is treated as semantic and cannot be machine-verified.",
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
						"Evidence references for checkpoint / attest_completion. Each entry NAMES one artifact a read-only tool actually produced — it is a path, not a description: workspace-relative ('src/app.ts'), absolute inside the workspace, or anchored ('src/app.ts#L12-L20', where the anchor is an UNVERIFIED citation of the lines you looked at, not a claim the host checks). Paths may contain spaces. Prose, tool names and narrative summaries ('git rev-parse HEAD = …; status clean') are NOT paths and the attestation is refused with the unusable references named. A reference that names two different artifacts (ambiguous) is refused too. Obtain evidence with ordinary read-only tools first, then cite the paths they showed.",
				},
				nextAction: { type: "string", description: "The real next action; omit when there is none." },
				blockers: {
					type: "array",
					items: { type: "string" },
					description: "Explicit prerequisites for report_blocker (REQUIRED for that operation).",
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
				return [await runLedgerProposal(binding, isCurrent, record)]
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
	const committedRevision = coordinator.committedRevision()
	// Proposals are checked against the ENGINEERING revision: round charging is an
	// accounting observation that advances the durable revision but does not
	// change what the task owes, and the model cannot observe a charge that
	// commits in the same turn before its tool call runs.
	const engineeringRevision = coordinator.engineeringRevisionValue()
	const expectedRevision = readOptionalRevision(record)

	// Every MUTATION proposal must carry the revision it was formed against.
	// A stale proposal is REFUSED, never silently rebased onto current state.
	if (operation !== "inspect") {
		if (expectedRevision === undefined) {
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: `expectedRevision is required for mutation proposals (${operation})`,
				...mutationToken(engineeringRevision, committedRevision),
			}
		}
		if (expectedRevision !== engineeringRevision) {
			return {
				ok: false,
				operation,
				disposition: "stale_proposal",
				reason: `proposal formed at revision ${expectedRevision}, the current mutation token is ${engineeringRevision}`,
				...mutationToken(engineeringRevision, committedRevision),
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
		settlement(operation, pending, () => coordinator.engineeringRevisionValue())

	switch (operation) {
		case "inspect":
			return {
				ok: true,
				operation,
				...mutationToken(engineeringRevision, committedRevision),
				activeItemId: coordinator.model().activeItemId,
				projection:
					readOptionalBoolean(record, "complete") === true
						? completeProjection(binding.projection())
						: boundedProjection(binding.projection()),
				items: inspectItems(
					coordinator.model(),
					readOptionalString(record, "itemId"),
					readOptionalBoolean(record, "complete") === true,
				),
			}
		case "propose_breakdown": {
			const parentItemId = readOptionalString(record, "parentItemId") ?? "root"
			const items = readItemSpecs(record)
			return await settle(coordinator.proposeBreakdown(parentItemId, items))
		}
		case "select": {
			const itemId = readString(record, "itemId")
			return await settle(coordinator.selectItem(itemId))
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
		case "request_verification": {
			const itemId = readString(record, "itemId")
			return await settle(binding.verifyItem(itemId))
		}
		case "attest_completion": {
			const itemId = readString(record, "itemId")
			const account = readString(record, "account")
			const attestationId =
				readOptionalString(record, "attestationId") ??
				`model:${itemId}:${coordinator.model().revision}:${engineeringRevision}`
			const limitations = readStringArray(record, "limitations")
			// The evidence references are RESOLVED by the host inside the
			// coordinator; this tool never decides that a reference is valid.
			const evidenceRefs = readStringArray(record, "evidenceRefs")
			return await settle(binding.attestSemanticCompletion({ itemId, attestationId, account, evidenceRefs, limitations }))
		}
		default:
			return {
				ok: false,
				disposition: "refused",
				reason: `unsupported operation: ${operation}`,
				// The mutation token and the durable counter are reported the same way
				// everywhere, so an unsupported operation cannot leak the durable
				// counter as if it were the token.
				...mutationToken(engineeringRevision, committedRevision),
			}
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
): Promise<unknown> {
	const outcome = await pending
	const revision = outcome.kind === "commit_failed" ? outcome.committedRevision : outcome.model.revision
	// The model forms its NEXT proposal against this value.
	const engineeringRevisionAfter = engineeringRevision()
	// `revision` is the mutation token the model must send back; `ledgerRevision`
	// is the durable counter (it also advances for round accounting).
	const token = mutationToken(engineeringRevisionAfter, revision)
	switch (outcome.kind) {
		case "committed":
			return {
				ok: true,
				operation,
				disposition: "committed",
				...token,
				effect: outcome.effect,
				projection: boundedProjection(outcome.projection),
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
		case "refused":
			return {
				ok: false,
				operation,
				disposition: "refused",
				reason: outcome.violation,
				...token,
				...(outcome.unresolvedEvidenceRefs === undefined
					? {}
					: {
							unresolvedEvidenceRefs: outcome.unresolvedEvidenceRefs,
							evidenceRefFormats: [
								"workspace-relative path: src/app.ts",
								"absolute path inside the workspace: /ws/src/app.ts",
								"anchored path: src/app.ts#L12-L20",
							],
							nextStep:
								"Cite paths an ordinary read-only tool actually showed for THIS item; prose descriptions are not evidence and cannot resolve.",
						}),
				projection: boundedProjection(outcome.projection),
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
