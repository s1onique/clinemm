// ACT-CLINEMM-SDT-02-C1-C2 — ISOLATED NEGATIVE CONTROL 1 (C2-F1 plan identity).
// Disposable copy of the binding rule with the plan identity OMITTED (the
// predecessor `uri|incarnation|version` key). EXPECTED TO FAIL (exit non-zero).
// No production authority is weakened and no live path is mutated.
import {
	planIdentityKey,
	RevisionConditionalOperationRegistry,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"

const base = { documentUri: "file:///w/a.ts", documentIncarnation: "inc-1", version: 1 }
const planA = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }])
const planB = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "BRAVO" }])

// --- mutated disposable binding rule: baseline only, NO plan identity ---
type MRec = { key: string; terminal: boolean }
const mutated = new Map<string, MRec>()
function mutantReserve(id: string, baseline: typeof base): string {
	const key = `${baseline.documentUri}|${baseline.documentIncarnation}|${baseline.version}`
	const existing = mutated.get(id)
	if (existing !== undefined) {
		if (existing.key !== key) return "identity_conflict"
		return existing.terminal ? "duplicate_terminal" : "duplicate_pending"
	}
	mutated.set(id, { key, terminal: true })
	return "new"
}

mutantReserve("op-1", base)
const mutantDecision = mutantReserve("op-1", base)
console.log(`MUTANT decision for a DIFFERENT plan under the same id+baseline = ${mutantDecision}`)
console.log("REQUIRED (C2-F1): identity_conflict — a different plan may not inherit the original receipt")
if (mutantDecision !== "identity_conflict") {
	console.log("NEGATIVE_CONTROL_DISCRIMINATED: mutant fails the C2-F1 property")
	process.exit(1)
}

// --- the real production registry on the same scenario ---
const real = new RevisionConditionalOperationRegistry()
const first = real.reserve("op-1", base, planA)
real.complete("op-1", {
	operationId: "op-1",
	outcome: "committed",
	committed: true,
	expectedVersion: 1,
	versionAtDispatch: 1,
	dispatched: true,
	acknowledgement: "accepted",
	receivingGuardRejected: false,
	localRefusal: "none",
	nativeInvoked: "invoked",
	duplicateObservation: false,
})
const realDecision = real.reserve("op-1", base, planB).kind
console.log(`PRODUCTION first=${first.kind} different_plan=${realDecision}`)
console.log("the corrected production relation REJECTS the mutated rule")
process.exit(0)
