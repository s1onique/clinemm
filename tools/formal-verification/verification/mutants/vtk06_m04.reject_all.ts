/**
 * VTK-06 C2 semantic mutant M04: the receipt gate REJECTS EVERY INPUT (vacuity control).
 * Contract: EXACT frozen contract of classifyLocalReceiptGate.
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
	return { kind: "stale_source" }
}
