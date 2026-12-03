/**
 * ACT-CLINEMM-HEP-FOUNDATION-01 — W2 common semantic contract.
 *
 * LANGUAGE-NEUTRAL fixture set: typed contract, shared fixtures and
 * INDEPENDENTLY AUTHORED expected results used for every candidate.
 *
 * Rules honoured here:
 *  - No language-specific construct appears in this file.
 *  - Expected outcomes are literal constants, never computed by re-running a
 *    policy (the verifier must not derive its oracle from the candidate).
 *  - Inputs use only primitives every candidate can express: boolean, string,
 *    list-of-record. Dhall's standard Prelude offers no ordering or equality
 *    for Natural/Text, so the contract avoids numeric/string comparison.
 */

export type CompactionAction = "COMPACT" | "DEFER" | "USE_DEFAULT"

export interface CompactionInput {
	readonly measurementAvailable: boolean
	readonly pressureHigh: boolean
	readonly experimentActive: boolean
	readonly atWorkBoundary: boolean
}

export interface KnowledgeRecord {
	readonly id: string
	readonly relevant: boolean
	readonly verified: boolean
	readonly applicable: boolean
	/** Optional metadata; absent metadata is represented by an empty list. */
	readonly notes: readonly string[]
}

export interface KnowledgeInput {
	readonly records: readonly KnowledgeRecord[]
}

export interface WorkItem {
	readonly id: string
	readonly completed: boolean
	readonly blocked: boolean
	readonly prerequisitesMet: boolean
}

export interface SchedulingInput {
	readonly items: readonly WorkItem[]
}

export interface SchedulingDecision {
	readonly status: "RECOMMEND" | "ABSTAIN"
	readonly id: string | null
}

export type WorkloadId = "A.compaction" | "B.knowledge" | "C.scheduling"

export interface Fixture {
	readonly id: string
	readonly workload: WorkloadId
	readonly input: unknown
	/** Literal expected decision, authored independently of any policy. */
	readonly expected: unknown
}

/** A record qualifies when relevant AND verified AND applicable. */
export const QUALIFYING = (r: KnowledgeRecord): boolean => r.relevant && r.verified && r.applicable

/** An item is eligible when not completed, not blocked, prerequisites met. */
export const ELIGIBLE = (w: WorkItem): boolean => !w.completed && !w.blocked && w.prerequisitesMet

/** Independent reference expectation for workload A (cross-check only). */
export const referenceCompaction = (i: CompactionInput): CompactionAction => {
	if (!i.measurementAvailable) return "USE_DEFAULT"
	if (!i.pressureHigh) return "USE_DEFAULT"
	if (!i.experimentActive) return "COMPACT"
	return i.atWorkBoundary ? "COMPACT" : "DEFER"
}

export const COMPACTION_FIXTURES: readonly Fixture[] = [
	{
		id: "A1.no-measurement",
		workload: "A.compaction",
		input: { measurementAvailable: false, pressureHigh: true, experimentActive: false, atWorkBoundary: true },
		expected: "USE_DEFAULT",
	},
	{
		id: "A2.high-pressure-idle",
		workload: "A.compaction",
		input: { measurementAvailable: true, pressureHigh: true, experimentActive: false, atWorkBoundary: true },
		expected: "COMPACT",
	},
	{
		id: "A3.high-pressure-experiment-at-boundary",
		workload: "A.compaction",
		input: { measurementAvailable: true, pressureHigh: true, experimentActive: true, atWorkBoundary: true },
		expected: "COMPACT",
	},
	{
		id: "A4.high-pressure-experiment-mid-boundary",
		workload: "A.compaction",
		input: { measurementAvailable: true, pressureHigh: true, experimentActive: true, atWorkBoundary: false },
		expected: "DEFER",
	},
	{
		id: "A5.low-pressure",
		workload: "A.compaction",
		input: { measurementAvailable: true, pressureHigh: false, experimentActive: false, atWorkBoundary: true },
		expected: "USE_DEFAULT",
	},
	{
		id: "A6.low-pressure-experiment",
		workload: "A.compaction",
		input: { measurementAvailable: true, pressureHigh: false, experimentActive: true, atWorkBoundary: true },
		expected: "USE_DEFAULT",
	},
	{
		id: "A7.high-pressure-idle-off-boundary",
		workload: "A.compaction",
		input: { measurementAvailable: true, pressureHigh: true, experimentActive: false, atWorkBoundary: false },
		expected: "COMPACT",
	},
]

export const KNOWLEDGE_FIXTURES: readonly Fixture[] = [
	{ id: "B1.empty", workload: "B.knowledge", input: { records: [] }, expected: { identities: [] } },
	{
		id: "B2.single-qualifying",
		workload: "B.knowledge",
		input: { records: [{ id: "k1", relevant: true, verified: true, applicable: true, notes: [] }] },
		expected: { identities: ["k1"] },
	},
	{
		id: "B3.inapplicable-only",
		workload: "B.knowledge",
		input: { records: [{ id: "k1", relevant: true, verified: true, applicable: false, notes: [] }] },
		expected: { identities: [] },
	},
	{
		id: "B4.unverified-only",
		workload: "B.knowledge",
		input: { records: [{ id: "k1", relevant: true, verified: false, applicable: true, notes: [] }] },
		expected: { identities: [] },
	},
	{
		id: "B5.irrelevant-only",
		workload: "B.knowledge",
		input: { records: [{ id: "k1", relevant: false, verified: true, applicable: true, notes: [] }] },
		expected: { identities: [] },
	},
	{
		id: "B6.mixed-stable-order",
		workload: "B.knowledge",
		input: {
			records: [
				{ id: "k1", relevant: true, verified: true, applicable: true, notes: [] },
				{ id: "k2", relevant: true, verified: false, applicable: true, notes: [] },
				{ id: "k3", relevant: true, verified: true, applicable: true, notes: ["note"] },
			],
		},
		expected: { identities: ["k1", "k3"] },
	},
	{
		id: "B7.duplicate-identities",
		workload: "B.knowledge",
		input: {
			records: [
				{ id: "k1", relevant: true, verified: true, applicable: true, notes: [] },
				{ id: "k1", relevant: true, verified: true, applicable: true, notes: [] },
			],
		},
		expected: { identities: ["k1", "k1"] },
	},
	{
		id: "B8.missing-optional-metadata",
		workload: "B.knowledge",
		input: {
			records: [
				{ id: "k1", relevant: true, verified: true, applicable: true, notes: [] },
				{ id: "k2", relevant: true, verified: true, applicable: true, notes: ["x", "y"] },
			],
		},
		expected: { identities: ["k1", "k2"] },
	},
]

export const SCHEDULING_FIXTURES: readonly Fixture[] = [
	{ id: "C1.no-items", workload: "C.scheduling", input: { items: [] }, expected: { status: "ABSTAIN", id: null } },
	{
		id: "C2.single-eligible",
		workload: "C.scheduling",
		input: { items: [{ id: "w1", completed: false, blocked: false, prerequisitesMet: true }] },
		expected: { status: "RECOMMEND", id: "w1" },
	},
	{
		id: "C3.completed-only",
		workload: "C.scheduling",
		input: { items: [{ id: "w1", completed: true, blocked: false, prerequisitesMet: true }] },
		expected: { status: "ABSTAIN", id: null },
	},
	{
		id: "C4.blocked-only",
		workload: "C.scheduling",
		input: { items: [{ id: "w1", completed: false, blocked: true, prerequisitesMet: true }] },
		expected: { status: "ABSTAIN", id: null },
	},
	{
		id: "C5.missing-prerequisites",
		workload: "C.scheduling",
		input: { items: [{ id: "w1", completed: false, blocked: false, prerequisitesMet: false }] },
		expected: { status: "ABSTAIN", id: null },
	},
	{
		id: "C6.first-eligible-wins",
		workload: "C.scheduling",
		input: {
			items: [
				{ id: "w1", completed: true, blocked: false, prerequisitesMet: true },
				{ id: "w2", completed: false, blocked: false, prerequisitesMet: true },
				{ id: "w3", completed: false, blocked: false, prerequisitesMet: true },
			],
		},
		expected: { status: "RECOMMEND", id: "w2" },
	},
	{
		id: "C7.all-ineligible",
		workload: "C.scheduling",
		input: {
			items: [
				{ id: "w1", completed: true, blocked: false, prerequisitesMet: true },
				{ id: "w2", completed: false, blocked: true, prerequisitesMet: true },
				{ id: "w3", completed: false, blocked: false, prerequisitesMet: false },
			],
		},
		expected: { status: "ABSTAIN", id: null },
	},
]

export const ALL_FIXTURES: readonly Fixture[] = [
	...COMPACTION_FIXTURES,
	...KNOWLEDGE_FIXTURES,
	...SCHEDULING_FIXTURES,
]
