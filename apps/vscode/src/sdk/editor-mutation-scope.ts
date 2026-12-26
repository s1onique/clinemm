/**
 * ACT-CLINEMM-EDITOR-WRITE-SCOPE-AUTHORITY-01
 *
 * Host-owned REPOSITORY MUTATION SCOPE authority for model-driven editor
 * mutations (`editor`, `apply_patch`, and the legacy edit tool names on the
 * same path).
 *
 * Contract (operator decision, 2026-12-23):
 *
 *   may_mutate = valid_task_authority
 *             && every_effective_mutation_target_is_authorized
 *             && operation_approval_is_satisfied
 *             && existing_execution_constraints_are_satisfied
 *
 * Auto-approval is NOT repository authority. This module decides ONLY the
 * task-repository scope dimension: whether EVERY effective destination named by
 * a tool call is inside the authorized task repository (the selected working
 * tree). Missing, stale or indeterminate scope is NOT permission — it refuses.
 *
 * The decision is a REFUSAL, distinct from an approval "ask": the approval
 * lattice (friction) is consulted only AFTER scope admission, and may not
 * override a refusal. A scope refusal therefore never opens an approval card
 * that Allow all could satisfy.
 *
 * Reuse: this module composes the EXISTING `extractEditTargets` textual target
 * enumeration and `resolveCanonicalEditTarget` canonicalization (the same
 * realpath + nearest-existing-ancestor + containment logic the classifier and
 * `evaluateEditAutoApprovalForRequest` use). It does NOT re-implement path
 * policy. Component-aware containment + independent repository boundary checks
 * are layered on top of that canonical resolution.
 *
 * LIMITATIONS (not claimed):
 *   - This is canonical-path classification, NOT descriptor-level race
 *     protection. A concurrent filesystem change between admission and write
 *     (TOCTOU) is not defended here; the independent OS confinement layers stay
 *     in force.
 *   - Single-repository scope only. Multi-repository grants are deferred.
 *   - External READ semantics are unchanged.
 */

import * as fs from "node:fs"
import * as path from "node:path"
import { resolveSessionDataDir } from "@cline/shared/storage"
import type { EditTargetClassification } from "./editor-auto-approval-policy"
import {
	aggregateClassifications,
	classifyEditTarget,
	extractEditTargets,
	resolveCanonicalEditTarget,
} from "./editor-path-authority"
import { isHostManagedSessionEvidenceTarget } from "./task-work-ledger/evidence-location"

/**
 * ACT-CLINEMM-AA-05-30-C2 — the host-managed session evidence store is RESERVED.
 *
 * A target inside the host session-data namespace is refused at this SAME
 * central scope boundary, before any approval card and before any dispatch. The
 * reservation is a property of the host-owned NAMESPACE, not of a filename: an
 * ordinary project file that merely looks like the store stays admitted.
 */
export const EDIT_SCOPE_HOST_RESERVED_REASON =
	"Edit refused: the destination is inside the host-managed session evidence store. That location is reserved for host-managed session evidence; write the artifact to the task's designated project evidence location instead."

/**
 * Actionable model-facing refusal text. Uses the existing tool failure path
 * (the coordinator returns `{ approved: false, reason }` with no approval UI).
 */
export const EDIT_SCOPE_REFUSAL_REASON =
	"Edit refused: target is outside the task repository. Open or explicitly authorize that repository in a separate task."

export const EDIT_SCOPE_TARGET_UNAVAILABLE_REASON =
	"Edit refused: the task repository or the edit destination could not be established. No edit was performed."

export const EDIT_SCOPE_TASK_ROOT_UNAVAILABLE_REASON =
	"Edit refused: the task repository root is unavailable, so the edit could not be authorized. No edit was performed."

export interface EditMutationScopeTarget {
	readonly path: string
	readonly classification: EditTargetClassification
	/** Set when a canonical in-root target crosses an independent repository boundary. */
	readonly independentRepositoryBoundary?: boolean
}

export interface EditMutationScopeDecision {
	readonly admitted: boolean
	readonly classification: EditTargetClassification
	readonly targets: EditMutationScopeTarget[]
	readonly reason?: string
}

/**
 * True when `canonicalTarget` lies strictly below `canonicalRoot` and an
 * ancestor directory between them (excluding the root itself) carries a `.git`
 * marker — i.e. an independent repository or submodule nested inside the
 * authorized working tree. Such a nested repository is NOT implicitly
 * authorized by path containment.
 */
function crossesIndependentRepositoryBoundary(canonicalRoot: string, canonicalTarget: string): boolean {
	if (canonicalTarget === canonicalRoot) {
		return false
	}
	let current = path.dirname(canonicalTarget)
	while (current !== canonicalRoot) {
		if (current === path.dirname(current)) {
			// reached filesystem root without meeting canonicalRoot — the caller
			// only invokes this for an in-root target, but fail closed.
			return true
		}
		// A submodule's `.git` is a file; an ordinary nested repository has a
		// `.git` directory. Either marker is a boundary.
		try {
			fs.lstatSync(path.join(current, ".git"))
			return true
		} catch {
			// no marker at this level; keep walking up
		}
		current = path.dirname(current)
	}
	return false
}

/**
 * Evaluate repository scope admission for a model-driven edit tool call.
 *
 * Returns `{ admitted: true }` ONLY when:
 *   - the task repository root is a valid, canonicalizable path; AND
 *   - at least one effective mutation target is parsed from the call; AND
 *   - EVERY effective mutation target's canonical destination is INSIDE the
 *     task root (component-aware, symlink-resolved, creation-safe) and does
 *     NOT cross a nested independent repository boundary.
 *
 * Any outside / unavailable / unparsable target refuses the WHOLE call before
 * any mutation (multi-target calls are validated as a set).
 */
export async function evaluateEditMutationScope(
	toolName: string,
	input: unknown,
	taskRoot: string | undefined,
): Promise<EditMutationScopeDecision> {
	if (typeof taskRoot !== "string" || taskRoot.trim().length === 0) {
		return {
			admitted: false,
			classification: "unavailable",
			targets: [],
			reason: EDIT_SCOPE_TASK_ROOT_UNAVAILABLE_REASON,
		}
	}

	const targets = extractEditTargets(toolName, input)
	if (targets.length === 0) {
		return {
			admitted: false,
			classification: "unavailable",
			targets: [],
			reason: EDIT_SCOPE_TARGET_UNAVAILABLE_REASON,
		}
	}

	const perTarget: EditMutationScopeTarget[] = []
	const classifications: EditTargetClassification[] = []
	let crossesBoundary = false
	// ACT-CLINEMM-AA-05-30-C2: the host session-data namespace is resolved ONCE
	// from the incumbent resolver the host identity boundary itself uses.
	const hostSessionDataDir = resolveSessionDataDir()
	let reservedHostStore = false

	for (const target of targets) {
		const classification = await classifyEditTarget(target, taskRoot)
		let independentRepositoryBoundary: boolean | undefined
		if (classification === "inside") {
			const resolved = resolveCanonicalEditTarget(target, taskRoot)
			if (resolved === undefined) {
				// Could not establish the canonical destination — treat as
				// indeterminate rather than inside.
				perTarget.push({ path: target, classification: "unavailable" })
				classifications.push("unavailable")
				continue
			}
			independentRepositoryBoundary = crossesIndependentRepositoryBoundary(resolved.canonicalRoot, resolved.canonicalTarget)
			if (independentRepositoryBoundary) {
				crossesBoundary = true
			}
			// RESERVED HOST NAMESPACE: an authentic or potential host-managed
			// evidence destination is never an ordinary model-mediated mutation
			// target, however lawfully the encompassing task root was authorised.
			if (isHostManagedSessionEvidenceTarget(resolved.canonicalTarget, hostSessionDataDir)) {
				reservedHostStore = true
			}
		}
		perTarget.push({
			path: target,
			classification,
			...(independentRepositoryBoundary !== undefined ? { independentRepositoryBoundary } : {}),
		})
		classifications.push(classification)
	}

	const aggregate = aggregateClassifications(classifications)

	if (aggregate === "unavailable") {
		return {
			admitted: false,
			classification: "unavailable",
			targets: perTarget,
			reason: EDIT_SCOPE_TARGET_UNAVAILABLE_REASON,
		}
	}
	if (reservedHostStore) {
		// ACT-CLINEMM-AA-05-30-C2: the RESERVED host namespace refuses the WHOLE
		// request, at this same owning boundary, before any approval or dispatch.
		// A lawful encompassing task root cannot widen it, and a mixed request
		// containing one reserved member has no partial effect.
		return {
			admitted: false,
			classification: aggregate,
			targets: perTarget,
			reason: EDIT_SCOPE_HOST_RESERVED_REASON,
		}
	}
	if (aggregate === "outside" || crossesBoundary) {
		return {
			admitted: false,
			classification: aggregate,
			targets: perTarget,
			reason: EDIT_SCOPE_REFUSAL_REASON,
		}
	}

	return { admitted: true, classification: aggregate, targets: perTarget }
}
