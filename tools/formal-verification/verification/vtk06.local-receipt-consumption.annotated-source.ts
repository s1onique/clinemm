/**
 * VTK-06 C2 — ANNOTATION-ONLY overlay of the VERIFIED LOCAL RECEIPT CONSUMPTION
 * DECISION CORE, contract `vtk06.local-receipt-consumption.v1`.
 *
 * AUTHORITY. This file is an ANNOTATION-ONLY overlay of
 * `apps/vscode/src/sdk/task-work-ledger/local-working-copy-qualification.ts`.
 * The executable bodies of `classifyLocalReceiptGate` and
 * `classifyObservedLocalSubject` below are reproduced byte-for-byte from that
 * production source; the ONLY delta is the `//@` annotation block.
 * `qualify.sh` proves that conservation before it verifies anything.
 */

export interface TWLLocalReceiptGateFacts {
	readonly requiredAssurance: string
	readonly receiptCapable: boolean
	readonly receiptScheme: string
	readonly expectedScheme: string
	readonly receiptProducerIdentity: string
	readonly expectedProducerIdentity: string
	readonly receiptTaskId: string
	readonly taskId: string
	readonly receiptSessionId: string
	readonly sessionId: string
	readonly receiptWorkspaceRoot: string
	readonly workspaceRoot: string
	readonly receiptCheckId: string
	readonly checkId: string
	readonly receiptCheckDefinitionDigest: string
	readonly checkDefinitionDigest: string
	readonly checkCapable: boolean
	readonly receiptOutcome: string
	readonly receiptRefusalReason: string
	readonly receiptSourcePresent: boolean
	readonly receiptPostSourcePresent: boolean
}

export type TWLLocalReceiptGateDecision =
	| { readonly kind: "assurance_downgrade_refused"; readonly detail: string }
	| { readonly kind: "receipt_capability_unverified" }
	| { readonly kind: "receipt_scheme_unverified"; readonly detail: string }
	| { readonly kind: "receipt_producer_unverified"; readonly detail: string }
	| { readonly kind: "task_mismatch"; readonly detail: string }
	| { readonly kind: "session_mismatch"; readonly detail: string }
	| { readonly kind: "workspace_mismatch"; readonly detail: string }
	| { readonly kind: "check_mismatch"; readonly detail: string }
	| { readonly kind: "definition_mismatch" }
	| { readonly kind: "outcome_not_pass"; readonly reason: string; readonly detail: string }
	| { readonly kind: "stale_source" }
	| { readonly kind: "observe" }

export function classifyLocalReceiptGate(facts: TWLLocalReceiptGateFacts): TWLLocalReceiptGateDecision {
	//@ verify
	//@ ensures ((\result.kind === "assurance_downgrade_refused" && \result.detail === facts.requiredAssurance) === (facts.requiredAssurance !== "LOCAL_ENGINEERING_CHECK"))
	//@ ensures ((\result.kind === "receipt_capability_unverified") === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && !facts.receiptCapable))
	//@ ensures ((\result.kind === "receipt_scheme_unverified" && \result.detail === facts.receiptScheme) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme !== facts.expectedScheme))
	//@ ensures ((\result.kind === "receipt_producer_unverified" && \result.detail === facts.receiptProducerIdentity) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity !== facts.expectedProducerIdentity))
	//@ ensures ((\result.kind === "task_mismatch" && \result.detail === facts.receiptTaskId) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId !== facts.taskId))
	//@ ensures ((\result.kind === "session_mismatch" && \result.detail === facts.receiptSessionId) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId !== facts.sessionId))

	//@ ensures ((\result.kind === "workspace_mismatch" && \result.detail === facts.receiptWorkspaceRoot) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId === facts.sessionId && facts.receiptWorkspaceRoot !== facts.workspaceRoot))
	//@ ensures ((\result.kind === "check_mismatch" && \result.detail === facts.receiptCheckId) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId === facts.sessionId && facts.receiptWorkspaceRoot === facts.workspaceRoot && facts.receiptCheckId !== facts.checkId))
	//@ ensures ((\result.kind === "definition_mismatch") === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId === facts.sessionId && facts.receiptWorkspaceRoot === facts.workspaceRoot && facts.receiptCheckId === facts.checkId && (facts.receiptCheckDefinitionDigest !== facts.checkDefinitionDigest || !facts.checkCapable)))
	//@ ensures ((\result.kind === "outcome_not_pass" && \result.reason === facts.receiptRefusalReason && \result.detail === facts.receiptOutcome) === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId === facts.sessionId && facts.receiptWorkspaceRoot === facts.workspaceRoot && facts.receiptCheckId === facts.checkId && facts.receiptCheckDefinitionDigest === facts.checkDefinitionDigest && facts.checkCapable && facts.receiptOutcome !== "pass"))
	//@ ensures ((\result.kind === "stale_source") === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId === facts.sessionId && facts.receiptWorkspaceRoot === facts.workspaceRoot && facts.receiptCheckId === facts.checkId && facts.receiptCheckDefinitionDigest === facts.checkDefinitionDigest && facts.checkCapable && facts.receiptOutcome === "pass" && (!facts.receiptSourcePresent || !facts.receiptPostSourcePresent)))
	//@ ensures ((\result.kind === "observe") === (facts.requiredAssurance === "LOCAL_ENGINEERING_CHECK" && facts.receiptCapable && facts.receiptScheme === facts.expectedScheme && facts.receiptProducerIdentity === facts.expectedProducerIdentity && facts.receiptTaskId === facts.taskId && facts.receiptSessionId === facts.sessionId && facts.receiptWorkspaceRoot === facts.workspaceRoot && facts.receiptCheckId === facts.checkId && facts.receiptCheckDefinitionDigest === facts.checkDefinitionDigest && facts.checkCapable && facts.receiptOutcome === "pass" && facts.receiptSourcePresent && facts.receiptPostSourcePresent))
	if (facts.requiredAssurance !== "LOCAL_ENGINEERING_CHECK") {
		return { kind: "assurance_downgrade_refused", detail: facts.requiredAssurance }
	}
	if (!facts.receiptCapable) {
		return { kind: "receipt_capability_unverified" }
	}
	if (facts.receiptScheme !== facts.expectedScheme) {
		return { kind: "receipt_scheme_unverified", detail: facts.receiptScheme }
	}
	if (facts.receiptProducerIdentity !== facts.expectedProducerIdentity) {
		return { kind: "receipt_producer_unverified", detail: facts.receiptProducerIdentity }
	}
	if (facts.receiptTaskId !== facts.taskId) {
		return { kind: "task_mismatch", detail: facts.receiptTaskId }
	}
	if (facts.receiptSessionId !== facts.sessionId) {
		return { kind: "session_mismatch", detail: facts.receiptSessionId }
	}
	if (facts.receiptWorkspaceRoot !== facts.workspaceRoot) {
		return { kind: "workspace_mismatch", detail: facts.receiptWorkspaceRoot }
	}
	if (facts.receiptCheckId !== facts.checkId) {
		return { kind: "check_mismatch", detail: facts.receiptCheckId }
	}
	if (facts.receiptCheckDefinitionDigest !== facts.checkDefinitionDigest || !facts.checkCapable) {
		return { kind: "definition_mismatch" }
	}
	if (facts.receiptOutcome !== "pass") {
		return { kind: "outcome_not_pass", reason: facts.receiptRefusalReason, detail: facts.receiptOutcome }
	}
	if (!facts.receiptSourcePresent || !facts.receiptPostSourcePresent) {
		return { kind: "stale_source" }
	}
	return { kind: "observe" }
}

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
	if (facts.currentSubjectDigest !== facts.postSourceSubjectDigest) {
		return { kind: "stale_source", detail: facts.currentHead }
	}
	return { kind: "accepted" }
}
