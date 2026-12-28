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
	clearTaskApplicability,
	peekTaskApplicability,
	resolveTaskApplicability,
	type TWLTaskApplicabilityDecision,
	type TWLTaskApplicabilityInput,
	type TWLTaskApplicabilityKind,
	type TWLTaskApplicabilitySource,
} from "./task-applicability"

/** One armed per-task intent, with the host provenance that armed it. */
export interface TWLTaskApplicabilityIntent {
	readonly operatorTaskScope?: TWLTaskApplicabilityKind
	readonly hostEngineeringAuthorization?: boolean
	readonly detail: string
}

/**
 * The SINGLE armed intent for the next task. The extension host owns one task at
 * a time, so "the scope authorized for the next task" is exactly one value. No
 * unbounded map, no history.
 */
let armedIntent: TWLTaskApplicabilityIntent | undefined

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
 * ARM the operator's own per-task scope choice for the NEXT task. This is the
 * operator-owned per-task option: an explicit act at task start. It is never
 * reachable from a model turn — no tool, prompt text or repository content calls
 * it.
 */
export function armOperatorTaskScopeForNextTask(kind: TWLTaskApplicabilityKind): void {
	armedIntent = { operatorTaskScope: kind, detail: `the operator armed the per-task scope ${kind} for the next task` }
}

/**
 * ARM the host's own positive engineering task authorization for the NEXT task.
 * This is the trusted host lane (e.g. an allocated engineering task); it is a
 * HOST decision, never a capability, repository, selection or model value.
 */
export function armHostEngineeringAuthorizationForNextTask(detail: string): void {
	armedIntent = { hostEngineeringAuthorization: true, detail }
}

/** PEEK the armed intent without consuming it. */
export function peekTaskApplicabilityIntent(): TWLTaskApplicabilityIntent | undefined {
	return armedIntent
}

/** Drop any armed intent (operator withdrew it / task was abandoned). */
export function clearTaskApplicabilityIntent(): void {
	armedIntent = undefined
}

function intentToInput(intent: TWLTaskApplicabilityIntent | undefined): TWLTaskApplicabilityInput {
	if (intent === undefined) return {}
	return {
		...(intent.operatorTaskScope === undefined ? {} : { operatorTaskScope: intent.operatorTaskScope }),
		...(intent.hostEngineeringAuthorization === undefined
			? {}
			: { hostEngineeringAuthorization: intent.hostEngineeringAuthorization }),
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
 * Precedence:
 *   1. an already-bound (or durably restored) decision for THIS session id is
 *      CONSERVED — a re-attach/restore/continuation never re-decides it, even
 *      after an environment change;
 *   2. otherwise the armed one-shot per-task intent (operator choice or trusted
 *      host engineering authorization) is CONSUMED exactly once;
 *   3. otherwise the shared resolver decides (explicit operator environment
 *      override, else UNESTABLISHED — which is NOT an engineering grant).
 */
export function resolveAndBindTaskApplicability(
	sessionId: string,
	env: NodeJS.ProcessEnv = process.env,
): TWLTaskApplicabilityDecision {
	const id = sessionId.trim()
	if (id.length === 0) return resolveTaskApplicability({}, env)
	const existing = peekTaskApplicability(id)
	if (existing !== undefined) return existing
	const restored = restoreTaskApplicabilityBinding(id)
	if (restored !== undefined) return bindTaskApplicability(id, restored)
	const intent = armedIntent
	armedIntent = undefined
	const decision = resolveTaskApplicability(intentToInput(intent), env)
	const bound = bindTaskApplicability(id, decision)
	persistTaskApplicabilityBinding(id, bound)
	return bound
}

/**
 * Release the live binding for a session at a proven terminal/disposal boundary.
 *
 * FENCED against a late cleanup of a superseded occurrence: when the caller
 * knows which decision it owned, the release only happens if the live binding is
 * still that decision, so a late cleanup can never clear a NEW occurrence's
 * binding on a reused id.
 */
export function releaseTaskApplicabilityBinding(sessionId: string, owned?: TWLTaskApplicabilityDecision): void {
	const id = sessionId.trim()
	if (id.length === 0) return
	const bound = peekTaskApplicability(id)
	if (bound === undefined) return
	if (owned !== undefined && (bound.kind !== owned.kind || bound.source !== owned.source || bound.detail !== owned.detail)) {
		return
	}
	clearTaskApplicability(id)
}

