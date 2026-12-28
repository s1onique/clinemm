/**
 * ACT-CLINEMM-RCT-01-C2-C1 — AUTHORITATIVE affected-item reference extraction.
 *
 * PURE. This module reads two COMMITTED endpoints of a certified advancing
 * transition and derives the unique set of item identities whose bounded
 * graph-bearing state changed between them. It never looks at a request
 * payload, an active-item guess, an operation family, a global revision stamp,
 * a candidate preview or a chronological association: the endpoints ARE the
 * authority.
 *
 * The default graph-bearing facts define the scope. This is deliberately NOT a
 * full text/evidence/content change detector: titles, summaries, model prose,
 * receipt/attestation contents, optional text capture and raw identifiers are
 * never emitted, and no claim is made about changes outside the field/relation
 * table implemented here.
 *
 * The raw item identities returned here live ONLY in the recorder's private
 * capture-local scope: the timeline presents them as `rf-<n>` aliases.
 */
import type { TWLSnapshotJson, TWLWorkItemJson } from "./elm-bridge"
import type { TwlAffectedEvidenceStatus } from "./evolution-timeline"

/** Which certified publication boundary is asking. */
export type TwlAffectedExtractionKind = "acknowledged" | "reconciled" | "not_applicable"

export interface TwlAffectedExtraction {
	/** `known` = a certified set; `unavailable` = unknown; `not_applicable` = no commit. */
	readonly status: TwlAffectedEvidenceStatus
	/** Distinct identities in deterministic (code-unit) order. Empty unless `known`. */
	readonly identities: readonly string[]
	/** Why the status is what it is (never a refusal taxonomy code). */
	readonly basis: string
}

const unavailable = (basis: string): TwlAffectedExtraction => ({
	status: "unavailable",
	identities: [],
	basis,
})

/**
 * R3 — PRESENCE of an authorized verification condition, using the incumbent
 * graph-presence semantics (a null/undefined/blank condition is ABSENT). The
 * condition's PROSE TEXT is deliberately never compared: the per-item class is
 * not a text-change detector.
 */
function hasVerificationCondition(item: TWLWorkItemJson): boolean {
	const condition = item.verificationCondition
	return typeof condition === "string" && condition.trim().length > 0
}

/**
 * A per-item fact signature. Every field listed in the per-item class is
 * compared SEMANTICALLY: values, not JSON property order, aliases or array
 * order. `receipts` are reduced to counts by verdict, relations are compared
 * separately, and the optional allocation counters preserve the legacy
 * unknown-vs-zero distinction (a missing counter is the UNKNOWN marker, never a
 * fabricated zero).
 */
function itemFactSignature(item: TWLWorkItemJson): string {
	const verdictCounts = new Map<string, number>()
	for (const receipt of Array.isArray(item.receipts) ? item.receipts : []) {
		const verdict = typeof receipt?.verdict === "string" ? receipt.verdict : ""
		verdictCounts.set(verdict, (verdictCounts.get(verdict) ?? 0) + 1)
	}
	const sortedVerdicts = [...verdictCounts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
	const counter = (value: number | undefined): string =>
		typeof value === "number" && Number.isFinite(value) ? String(value) : "unknown"
	return JSON.stringify([
		// per-item facts (authoritative values only)
		item.state ?? null,
		item.assuranceRequirement ?? null,
		item.conditionId ?? null,
		item.criterion ?? null,
		item.pendingRequestRevision ?? null,
		item.checkpoint === null || item.checkpoint === undefined
			? null
			: [item.checkpoint.checkpointId ?? null, item.checkpoint.revision ?? null],
		sortedVerdicts,
		Array.isArray(item.attestations) ? item.attestations.length : 0,
		Array.isArray(item.chargedRoundIds) ? item.chargedRoundIds.length : 0,
		item.createdRevision ?? null,
		item.updatedRevision ?? null,
		Array.isArray(item.blockers) ? item.blockers.length : 0,
		item.withdrawalReason === null || item.withdrawalReason === undefined ? false : true,
		// R2: the AUTHORITATIVE yield counter is a graph-bearing per-item fact
		counter(item.yieldCount),
		// R3: PRESENCE of an authorized verification condition (never its prose)
		hasVerificationCondition(item),
		// allocation telemetry: legacy unknown is DISTINCT from a committed zero
		counter(item.expiryCount),
		counter(item.renewalCount),
		item.renewalPending === true ? "true" : item.renewalPending === false ? "false" : "unknown",
	])
}

/**
 * R1/R1b — a LOSSLESS typed relation identity.
 *
 * The relation is a typed triple `[kind, from, to]`. Its identity is encoded
 * STRUCTURALLY (JSON of the three strings), never by concatenating with a
 * delimiter and never by splitting one: JSON string encoding is injective over
 * string triples, so distinct triples can never collide and an endpoint can be
 * recovered exactly. The relation KIND always distinguishes identities, and an
 * identity may contain ANY character (including `|`, Unicode, escapes).
 */
type TwlRelationKind = "parent" | "child" | "depends"
type TwlRelationTuple = readonly [kind: TwlRelationKind, from: string, to: string]

/** Injective structured encoding of one relation triple. */
function relationIdentity(tuple: TwlRelationTuple): string {
	return JSON.stringify([tuple[0], tuple[1], tuple[2]])
}

/** The bounded graph-bearing relation tuples of one committed endpoint. */
function relationTuples(items: readonly TWLWorkItemJson[]): Map<string, TwlRelationTuple> {
	const tuples = new Map<string, TwlRelationTuple>()
	const add = (kind: TwlRelationKind, from: string, to: string): void => {
		const tuple: TwlRelationTuple = [kind, from, to]
		tuples.set(relationIdentity(tuple), tuple)
	}
	for (const item of items) {
		const id = item.itemId
		if (typeof item.parentItemId === "string" && item.parentItemId.length > 0) {
			add("parent", id, item.parentItemId)
		}
		for (const child of Array.isArray(item.childItemIds) ? item.childItemIds : []) {
			if (typeof child === "string" && child.length > 0) add("child", id, child)
		}
		for (const dep of Array.isArray(item.dependencies) ? item.dependencies : []) {
			if (typeof dep === "string" && dep.length > 0) add("depends", id, dep)
		}
	}
	return tuples
}

/** Validate one endpoint's item collection and index it by identity. */
function indexItems(
	items: readonly TWLWorkItemJson[] | undefined,
	label: string,
): { readonly ok: true; readonly byId: Map<string, TWLWorkItemJson> } | { readonly ok: false; readonly basis: string } {
	if (!Array.isArray(items)) return { ok: false, basis: `${label}_items_missing` }
	const byId = new Map<string, TWLWorkItemJson>()
	for (const item of items) {
		const id = item?.itemId
		if (typeof id !== "string" || id.length === 0) return { ok: false, basis: `${label}_identity_invalid` }
		if (byId.has(id)) return { ok: false, basis: `${label}_identity_duplicate` }
		byId.set(id, item)
	}
	return { ok: true, byId }
}

/**
 * Derive the authoritative affected identity set for ONE certified advancing
 * committed transition.
 *
 *   kind = "not_applicable"  a baseline/initialize observation: the coordinator
 *                            already holds the initialized model, so NO real
 *                            before endpoint exists. Explicitly NOT a fabricated
 *                            known-empty set and NOT a root-creation delta.
 *   kind = "acknowledged"    a matched acknowledged publication of the exact
 *   kind = "reconciled"      candidate, or a proven exact previous->durable
 *                            adoption.
 *
 * Anything else — a missing endpoint, a scope mismatch, a non-advancing
 * revision pair, an invalid or duplicate identity, an unestablished necessary
 * allocation fact — FAILS CLOSED to `unavailable`. A certified empty set is
 * returned ONLY when two valid, same-scope, advancing endpoints genuinely
 * differ nowhere in the bounded graph-bearing field/relation table.
 */
export function extractAffectedItemIdentities(input: {
	readonly kind: TwlAffectedExtractionKind
	readonly before: TWLSnapshotJson | null | undefined
	readonly after: TWLSnapshotJson | null | undefined
}): TwlAffectedExtraction {
	if (input.kind === "not_applicable") {
		return { status: "not_applicable", identities: [], basis: "no_committed_predecessor_endpoint" }
	}
	const before = input.before
	const after = input.after
	if (before === null || before === undefined || after === null || after === undefined) {
		return unavailable("endpoint_missing")
	}
	if (before.sessionId !== after.sessionId || before.taskId !== after.taskId) {
		return unavailable("scope_mismatch")
	}
	if (
		typeof before.revision !== "number" ||
		typeof after.revision !== "number" ||
		!Number.isFinite(before.revision) ||
		!Number.isFinite(after.revision)
	) {
		return unavailable("revision_unestablished")
	}
	// Only a strictly advancing +1 successor is a certified committed delta.
	if (after.revision !== before.revision + 1) return unavailable("revision_not_advancing")

	const b = indexItems(before.items, "before")
	if (!b.ok) return unavailable(b.basis)
	const a = indexItems(after.items, "after")
	if (!a.ok) return unavailable(a.basis)
	// R4 — When an endpoint's authority says it MAINTAINS the allocation
	// counters, a missing per-item counter at THAT endpoint is an UNESTABLISHED
	// NECESSARY FACT — never a silent zero. Each endpoint is validated
	// INDEPENDENTLY against its OWN `allocationTracking` claim: a maintained
	// BEFORE endpoint and a maintained AFTER endpoint are each sufficient to
	// make the comparison unavailable.
	const counterMissing = (snapshot: TWLSnapshotJson): boolean => {
		if (snapshot.allocationTracking !== true) return false
		for (const item of snapshot.items ?? []) {
			if (item.expiryCount === undefined || item.renewalCount === undefined || item.renewalPending === undefined) {
				return true
			}
		}
		return false
	}
	if (counterMissing(before) || counterMissing(after)) return unavailable("allocation_counter_missing")
	return affectedSetOf(b.byId, a.byId, before.activeItemId ?? null, after.activeItemId ?? null)
}

/** The bounded graph-bearing comparison of two validated same-scope endpoints. */
function affectedSetOf(
	b: Map<string, TWLWorkItemJson>,
	a: Map<string, TWLWorkItemJson>,
	beforeOwner: string | null,
	afterOwner: string | null,
): TwlAffectedExtraction {
	const affected = new Set<string>()
	const union = new Set<string>([...b.keys(), ...a.keys()])

	// 1. Item existence: an identity added or removed is affected.
	for (const id of a.keys()) if (!b.has(id)) affected.add(id)
	for (const id of b.keys()) if (!a.has(id)) affected.add(id)

	// 2. Per-item facts, compared on the surviving identities only.
	for (const id of union) {
		const beforeItem = b.get(id)
		const afterItem = a.get(id)
		if (beforeItem === undefined || afterItem === undefined) continue
		if (itemFactSignature(beforeItem) !== itemFactSignature(afterItem)) affected.add(id)
	}

	// 3. Parent/child/dependency relations: symmetric difference of the
	//    normalized identity relations; both endpoints that OCCUR in the union
	//    of committed identities are affected (no invented nodes), so a rewire
	//    and a removal are covered, not merely an edge count.
	const beforeRelations = relationTuples([...b.values()])
	const afterRelations = relationTuples([...a.values()])
	for (const [identity, tuple] of beforeRelations) {
		if (afterRelations.has(identity)) continue
		// Exact endpoint recovery from the typed tuple — both endpoints that
		// OCCUR in the committed identity union are affected (no invented nodes).
		for (const endpoint of [tuple[1], tuple[2]]) if (union.has(endpoint)) affected.add(endpoint)
	}
	for (const [identity, tuple] of afterRelations) {
		if (beforeRelations.has(identity)) continue
		for (const endpoint of [tuple[1], tuple[2]]) if (union.has(endpoint)) affected.add(endpoint)
	}

	// 4. Active owner: only an ACTUAL committed owner change implicates the
	//    old/new existing owner identities; a global quantum/revision change
	//    alone does not implicate every item.
	if (beforeOwner !== afterOwner) {
		if (beforeOwner !== null && union.has(beforeOwner)) affected.add(beforeOwner)
		if (afterOwner !== null && union.has(afterOwner)) affected.add(afterOwner)
	}

	return { status: "known", identities: [...affected].sort(), basis: "certified_advancing_endpoints" }
}
