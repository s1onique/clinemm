/**
 * ACT-CLINEMM-TWL-TAC-01-C2 (R01a/R01b) — THE TRUSTED TASK-APPLICABILITY INGRESS
 * AND DURABLE OCCURRENCE BINDING.
 *
 * THE DEFECT THIS CLOSES (C1 review R01a/R01b, P0)
 * ------------------------------------------------
 * C1 introduced the small typed `TWLTaskApplicabilityDecision` and the shared
 * resolver, but NO REAL PRODUCER ever supplied its two host inputs:
 *
 *   - `operatorTaskScope`            — the operator's own per-task choice;
 *   - `hostEngineeringAuthorization` — the host's own positive authorization.
 *
 * The one production attach caller called `resolveTaskApplicability()` with NO
 * input, so the ONLY positive engineering ingress was the process-global
 * environment variable `CLINEMM_TWL_TASK_SCOPE`. An ordinary engineering task
 * could therefore never reach the positive lane without editing the launch
 * environment for EVERY task.
 *
 * And the binding itself (`boundTaskApplicability`) was an in-memory map keyed
 * by session id with NO production caller of `clearTaskApplicability` and NO
 * durable record: a resume/restore in a new process lost the committed decision.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * One host-owned, operator-armed, ONE-SHOT per-task intent store — the SAME
 * discipline the incumbent `SessionAutoApprovalStore` and
 * `AdjudicationTaskContractStore` already use: an explicit operator act ARMS an
 * intent for the NEXT task, the intent is PEEKED before identity allocation and
 * CONSUMED EXACTLY ONCE at the moment the authoritative session id is allocated.
 *
 * The resolved decision is then BOUND to the session id (first binding wins, so
 * a re-attach/restore of the SAME occurrence conserves it) and PERSISTED beside
 * the session's own durable data (a small additive typed record) so a restore
 * after process-local cache loss recovers the COMMITTED decision instead of
 * re-resolving a drifted environment.
 *
 * It grants NOTHING by itself: capability, repository applicability, check
 * selection, ledger carrier enablement and permissions remain independent
 * channels. A malformed/unreadable durable record restores NOTHING (no positive
 * engineering grant is ever fabricated).
 */

import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { resolveSessionDataDir } from "@cline/shared/storage"

import {
	bindTaskApplicability,
	peekTaskApplicability,
	peekTaskApplicabilityOwnership,
	releaseTaskApplicabilityOwned,
	resolveTaskApplicability,
	type TWLTaskApplicabilityDecision,
	type TWLTaskApplicabilityInput,
	type TWLTaskApplicabilityKind,
	type TWLTaskApplicabilityOwnership,
	type TWLTaskApplicabilitySource,
} from "./task-applicability"

/**
 * THE PER-REQUEST TRUSTED SCOPE for ONE task start.
 *
 * ACT-CLINEMM-TWL-TAC-01-C3 (R01a, P0) — THE DEFECT THIS REPLACES.
 *
 * C2 built `resolveAndBindTaskApplicability` to consume a module-global
 * "next task" latch (`armedIntent`) that was armed by
 * `armOperatorTaskScopeForNextTask` / `armHostEngineeringAuthorizationForNextTask`.
 * Those helpers had DEFINITIONS AND TEST CALLERS ONLY: no production surface
 * ever armed the latch, so the real ingress
 * (`SdkTaskStartCoordinator.initTask` -> `resolveAndBindTaskApplicability`)
 * always saw an empty latch and every task resolved to `UNESTABLISHED`. The
 * positive engineering lane was therefore reachable only by editing the launch
 * environment for every task, and a test that armed the latch itself was
 * substituting for a producer that did not exist.
 *
 * An UNCORRELATED latch is also the wrong shape: it is not bound to the exact
 * accepted start request, so a cancelled start, a competing initiation or a
 * delayed/reordered start could consume another task's grant, and a restore
 * could consume a fresh intent that belongs to a different request.
 *
 * The scope therefore TRAVELS WITH THE REQUEST. This interface is the only
 * positive ingress: the trusted task-init surface (`Controller.initTask` ->
 * `SdkTaskStartCoordinator.initTask`) receives the operator's own per-task
 * choice (or an explicitly authorized host engineering/ACT initiation) and
 * hands it to the shared resolver at the authoritative session-id allocation
 * point, for THIS occurrence only. Nothing is stored between requests, so
 * replay, transfer and delayed consumption are impossible by construction.
 */
export type TWLTaskApplicabilityRequest = TWLTaskApplicabilityInput

const TWL_TASK_APPLICABILITY_FILE_SUFFIX = ".task-applicability.json"

/** The durable record shape. Identity travels with the decision. */
interface TWLTaskApplicabilityRecord {
	readonly sessionId: string
	readonly kind: TWLTaskApplicabilityKind
	readonly source: TWLTaskApplicabilitySource
	readonly detail: string
}

const VALID_KINDS: readonly TWLTaskApplicabilityKind[] = ["ANSWER_ONLY", "READ_ONLY", "ENGINEERING", "UNESTABLISHED"]
const VALID_SOURCES: readonly TWLTaskApplicabilitySource[] = [
	"operator_task_scope",
	"host_task_authorization",
	"unestablished_default",
]

/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2) — THE LEGAL kind <=> source RELATION.
 *
 * The real resolver cannot produce every (kind, source) combination. A record
 * that pairs a kind with a source that can never yield it is INCONSISTENT and
 * must be rejected on restore rather than restored verbatim:
 *
 *   - `unestablished_default` can ONLY yield `UNESTABLISHED` — it is the "nothing
 *     established the kind" default, so pairing it with `ENGINEERING` is exactly
 *     the fabricated-grant shape a corrupt/forged record would carry;
 *   - `host_task_authorization` can ONLY yield `ENGINEERING`;
 *   - `operator_task_scope` may yield any kind (a per-task scope choice, including
 *     an explicit ANSWER_ONLY / READ_ONLY / ENGINEERING, or an uninterpretable
 *     token which resolves to UNESTABLISHED).
 */
function isLegalKindSourceRelation(kind: TWLTaskApplicabilityKind, source: TWLTaskApplicabilitySource): boolean {
	switch (source) {
		case "unestablished_default":
			return kind === "UNESTABLISHED"
		case "host_task_authorization":
			return kind === "ENGINEERING"
		case "operator_task_scope":
			return true
	}
}

/**
 * Normalise the per-request trusted scope actually supplied for ONE start.
 *
 * A malformed or partial request contributes NOTHING positive: it is projected
 * onto the closed `TWLTaskApplicabilityInput` shape by DATA (the two typed
 * fields), never by trusting a caller-supplied vocabulary. An absent request (no
 * operator choice, no host authorization) yields `{}` and therefore resolves to
 * `UNESTABLISHED` — no engineering grant.
 */
function requestToInput(request: TWLTaskApplicabilityRequest | undefined): TWLTaskApplicabilityInput {
	if (request === undefined) return {}
	return {
		...(request.operatorTaskScope === undefined ? {} : { operatorTaskScope: request.operatorTaskScope }),
		...(request.hostEngineeringAuthorization === undefined
			? {}
			: { hostEngineeringAuthorization: request.hostEngineeringAuthorization }),
	}
}

function recordPath(sessionId: string): string | undefined {
	try {
		const dir = resolveSessionDataDir()
		if (typeof dir !== "string" || dir.trim().length === 0) return undefined
		return join(dir, `${sessionId.trim()}${TWL_TASK_APPLICABILITY_FILE_SUFFIX}`)
	} catch {
		return undefined
	}
}

function persistTaskApplicabilityBinding(sessionId: string, decision: TWLTaskApplicabilityDecision): void {
	const id = sessionId.trim()
	if (id.length === 0) return
	const path = recordPath(id)
	if (path === undefined) return
	const record: TWLTaskApplicabilityRecord = {
		sessionId: id,
		kind: decision.kind,
		source: decision.source,
		detail: decision.detail,
	}
	try {
		mkdirSync(join(path, ".."), { recursive: true })
		const temporary = `${path}.tmp-${process.pid}`
		writeFileSync(temporary, `${JSON.stringify(record)}\n`, "utf8")
		renameSync(temporary, path)
	} catch {
		// A durable record that cannot be written does not change the in-memory
		// binding in force for THIS activation; a later restore simply has no
		// committed scope and fails closed to no engineering grant.
	}
}

/**
 * Restore a COMMITTED applicability decision for a session id.
 *
 * Fails closed: a missing, unreadable, malformed or identity-mismatched record
 * restores NOTHING (no positive engineering grant is ever fabricated).
 */
export function restoreTaskApplicabilityBinding(sessionId: string): TWLTaskApplicabilityDecision | undefined {
	const id = sessionId.trim()
	if (id.length === 0) return undefined
	const path = recordPath(id)
	if (path === undefined || !existsSync(path)) return undefined
	let parsed: unknown
	try {
		parsed = JSON.parse(readFileSync(path, "utf8"))
	} catch {
		return undefined
	}
	if (parsed === null || typeof parsed !== "object") return undefined
	const record = parsed as Partial<TWLTaskApplicabilityRecord>
	if (record.sessionId !== id) return undefined
	if (typeof record.kind !== "string" || !VALID_KINDS.includes(record.kind)) return undefined
	if (typeof record.source !== "string" || !VALID_SOURCES.includes(record.source)) return undefined
	if (typeof record.detail !== "string") return undefined
	// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2): a record whose kind and source can never
	// co-occur is INCONSISTENT with the real resolver and restores NOTHING.
	if (!isLegalKindSourceRelation(record.kind, record.source)) return undefined
	return { kind: record.kind, source: record.source, detail: record.detail }
}

/** Delete the durable record for a session id (terminal ownership release). */
export function forgetTaskApplicabilityBinding(sessionId: string): void {
	const id = sessionId.trim()
	if (id.length === 0) return
	const path = recordPath(id)
	if (path === undefined) return
	try {
		if (existsSync(path)) unlinkSync(path)
	} catch {
		// best effort
	}
}

/**
 * THE REAL TASK-START INGRESS: resolve and bind this task occurrence's
 * applicability decision at the authoritative session-id allocation point.
 *
 * `request` is the trusted per-request scope that travelled WITH this start — the
 * operator's own per-task choice or an explicitly authorized host
 * engineering/ACT initiation. It is used for THIS occurrence only and is never
 * stored between requests, so nothing can be replayed, transferred to a
 * cancelled/competing/delayed start, or consumed by a restore.
 *
 * Precedence:
 *   1. an already-bound decision for THIS session id is CONSERVED — a
 *      re-attach/continuation never re-decides it, even after an environment
 *      change;
 *   2. otherwise a COMMITTED durable record for this occurrence is CONSERVED
 *      (restored), and a missing/unreadable/malformed record restores NOTHING;
 *   3. otherwise the shared resolver decides from THIS request's scope
 *      (explicit operator environment override, else UNESTABLISHED — which is
 *      NOT an engineering grant).
 */
/**
 * ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2) — PROVEN FRESH INITIATION vs RESTORE.
 *
 * `resolveAndBindTaskApplicability` could not tell the two apart: when the
 * durable record was missing/invalid it fell through to a FRESH resolution that
 * re-read the CURRENT environment, so a restore/reattach of an existing task
 * silently reinterpreted a drifted environment as that task's scope.
 *
 * The caller that KNOWS which one it is now says so. A proven fresh initiation
 * may choose its own scope; an established restore/reattach may only RECOVER the
 * committed one.
 */
export type TWLTaskStartMode = "fresh_initiation" | "restore_or_reattach"

export function resolveAndBindTaskApplicabilityForStart(
	sessionId: string,
	mode: TWLTaskStartMode,
	request?: TWLTaskApplicabilityRequest,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	const id = sessionId.trim()
	if (id.length === 0) return resolveTaskApplicability(requestToInput(request), env)
	const existing = peekTaskApplicability(id)
	if (existing !== undefined) return existing
	const restored = restoreTaskApplicabilityBinding(id)
	if (restored !== undefined) return bindTaskApplicability(id, restored)
	if (mode === "restore_or_reattach") {
		// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-2): an established restore whose
		// committed scope CANNOT be recovered is an explicit, fail-closed UNKNOWN.
		// It must NOT reinterpret the current environment, the fresh request
		// metadata or another task's intent — and it mints no engineering grant.
		//
		// The prior committed engineering obligations live in the ledger binding
		// and are NOT erased here; losing the scope proof never waives a mandatory
		// check and never fabricates a scope.
		return {
			kind: "UNESTABLISHED",
			source: "unestablished_default",
			detail: "the committed per-task scope for this restored occurrence could not be recovered; the current environment is not reinterpreted and no engineering applicability is granted",
		}
	}
	const decision = resolveTaskApplicability(requestToInput(request), env)
	const bound = bindTaskApplicability(id, decision)
	persistTaskApplicabilityBinding(id, bound)
	return bound
}

/**
 * The FRESH-initiation ingress (an explicitly new task occurrence).
 *
 * Delegates to the mode-aware resolver so the single decision path is shared.
 */
export function resolveAndBindTaskApplicability(
	sessionId: string,
	request?: TWLTaskApplicabilityRequest,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	return resolveAndBindTaskApplicabilityForStart(sessionId, "fresh_initiation", request, env)
}

/**
 * Release the live binding for a session at a proven terminal/disposal boundary.
 *
 * FENCED against a late cleanup of a superseded occurrence: when the caller
 * knows which decision it owned, the release only happens if the live binding is
 * still that decision, so a late cleanup can never clear a NEW occurrence's
 * binding on a reused id.
 */
export function releaseTaskApplicabilityBinding(sessionId: string, owned?: TWLTaskApplicabilityOwnership): void {
	// ACT-CLINEMM-TWL-TAC-01-C4 (R01b-1): the release is governed by the CAPTURED
	// OWNERSHIP, never by the VALUE of the decision. An equal-valued decision from
	// a DIFFERENT occurrence is a different owner, so it cannot clear this binding;
	// an ownerless release clears nothing at all.
	releaseTaskApplicabilityOwned(sessionId, owned)
}

/**
 * Capture the ownership of the CURRENT binding at a proven occurrence boundary.
 *
 * The caller must be the code that is adopting THIS occurrence (for example the
 * attach of the just-allocated session), and it must carry the handle to its own
 * disposal boundary. It is never a licence to clear "whatever is live" later: a
 * NEW occurrence mints a NEW token, so a handle captured for an earlier
 * occurrence no longer matches and its late release is a no-op.
 */
export function captureTaskApplicabilityOwnership(sessionId: string): TWLTaskApplicabilityOwnership | undefined {
	return peekTaskApplicabilityOwnership(sessionId)
}
