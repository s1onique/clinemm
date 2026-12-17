/**
 * VTK-06 C2 semantic mutant M01: the observed-subject gate IGNORES the subject digest mismatch.
 * Contract: EXACT frozen contract of classifyObservedLocalSubject.
 */

export interface TWLLocalObservedSubjectFacts {
	readonly sourceAvailable: boolean
	readonly unsupportedIndexStatePresent: boolean
	readonly unsupportedIndexState: string
	readonly unreadableRelevantPathsPresent: boolean
	readonly unsupportedRelevantPathsPresent: boolean
	readonly currentSubjectDigest: string
	readonly postSourceSubjectDigest: string
	readonly currentHead: string
}

export type TWLLocalObservedSubjectDecision =
	| { readonly kind: "source_unavailable" }
	| { readonly kind: "unsupported_index_state"; readonly detail: string }
	| { readonly kind: "relevant_source_unreadable" }
	| { readonly kind: "relevant_source_unsupported" }
	| { readonly kind: "stale_source"; readonly detail: string }
	| { readonly kind: "accepted" }

export function classifyObservedLocalSubject(facts: TWLLocalObservedSubjectFacts): TWLLocalObservedSubjectDecision {
	//@ verify
	//@ ensures ((\result.kind === "source_unavailable") === !facts.sourceAvailable)
	//@ ensures ((\result.kind === "unsupported_index_state" && \result.detail === facts.unsupportedIndexState) === (facts.sourceAvailable && facts.unsupportedIndexStatePresent))
	//@ ensures ((\result.kind === "relevant_source_unreadable") === (facts.sourceAvailable && !facts.unsupportedIndexStatePresent && facts.unreadableRelevantPathsPresent))
	//@ ensures ((\result.kind === "relevant_source_unsupported") === (facts.sourceAvailable && !facts.unsupportedIndexStatePresent && !facts.unreadableRelevantPathsPresent && facts.unsupportedRelevantPathsPresent))
	//@ ensures ((\result.kind === "stale_source" && \result.detail === facts.currentHead) === (facts.sourceAvailable && !facts.unsupportedIndexStatePresent && !facts.unreadableRelevantPathsPresent && !facts.unsupportedRelevantPathsPresent && facts.currentSubjectDigest !== facts.postSourceSubjectDigest))
	//@ ensures ((\result.kind === "accepted") === (facts.sourceAvailable && !facts.unsupportedIndexStatePresent && !facts.unreadableRelevantPathsPresent && !facts.unsupportedRelevantPathsPresent && facts.currentSubjectDigest === facts.postSourceSubjectDigest))
	if (!facts.sourceAvailable) {
		return { kind: "source_unavailable" }
	}
	if (facts.unsupportedIndexStatePresent) {
		return { kind: "unsupported_index_state", detail: facts.unsupportedIndexState }
	}
	if (facts.unreadableRelevantPathsPresent) {
		return { kind: "relevant_source_unreadable" }
	}
	if (facts.unsupportedRelevantPathsPresent) {
		return { kind: "relevant_source_unsupported" }
	}
	return { kind: "accepted" }
}
