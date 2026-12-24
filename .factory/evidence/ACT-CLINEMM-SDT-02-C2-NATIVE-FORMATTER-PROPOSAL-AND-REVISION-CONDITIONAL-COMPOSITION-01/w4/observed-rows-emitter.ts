// ACT-CLINEMM-SDT-02-C2 — PRODUCTION OBSERVED-ROWS EMITTER (successor delta).
//
// Emits rows from the REAL production modules
//   apps/vscode/src/sdk/native-document-formatter.ts
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
// (decideNativeFormatterAdmission, composeNativeFormatterRefusalOutcome,
//  planIdentityKey). NOT a test-only parallel copy.
// Paired with the compiled Dafny oracle `oracle-rows-c2.txt`.
// Run: bun observed-rows-emitter.ts

import { planIdentityKey, type RevisionConditionalEdit } from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation"
import {
	composeNativeFormatterRefusalOutcome,
	decideNativeFormatterAdmission,
	type NativeFormatterAdmissionObservation,
	type NativeFormatterProviderObservation,
	type NativeFormatterRefusal,
} from "../../../../apps/vscode/src/sdk/native-document-formatter"

const base: RevisionConditionalEdit = { startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "" }
const validEdits: RevisionConditionalEdit[] = [{ ...base, newText: "X" }]
const invalidEdits: RevisionConditionalEdit[] = [{ ...base, startCharacter: 6, endCharacter: 6, newText: "X" }]

const baseline = {
	documentUri: "file:///w/a.ts",
	documentIncarnation: "inc-1",
	version: 1,
	lineLengths: [5],
	text: "hello",
	eol: "lf" as const,
}

const obs = {
	edits: (edits: readonly RevisionConditionalEdit[]): NativeFormatterProviderObservation => ({ kind: "edits", edits }),
	no_edits: { kind: "no_edits" } as const,
	no_result: { kind: "no_result" } as const,
	cancelled: { kind: "cancelled" } as const,
	failed: { kind: "failed", reason: "x" } as const,
}

function emitEnc(id: string, a: readonly RevisionConditionalEdit[], b: readonly RevisionConditionalEdit[]): void {
	const eq = planIdentityKey(a).key === planIdentityKey(b).key
	console.log(`SDT02C2_ENC|${id}|equal=${eq ? "true" : "false"}`)
}

function emitAdm(id: string, o: NativeFormatterAdmissionObservation): void {
	const d = decideNativeFormatterAdmission(o)
	if (d.admitted) {
		console.log(`SDT02C2_ADM|${id}|admitted=true`)
	} else {
		console.log(`SDT02C2_ADM|${id}|admitted=false|refusal=${d.refusal}`)
	}
}

function emitRmo(refusal: NativeFormatterRefusal): void {
	console.log(`SDT02C2_RMO|${refusal}|outcome=${composeNativeFormatterRefusalOutcome(refusal)}`)
}

// --- ENC: F1 plan identity encoding (4 rows) ---
emitEnc("same", [{ ...base, newText: "abc" }], [{ ...base, newText: "abc" }])
emitEnc("surrogate-800-801", [{ ...base, newText: "\uD800" }], [{ ...base, newText: "\uD801" }])
emitEnc("astral-self", [{ ...base, newText: "\uD83D\uDE00" }], [{ ...base, newText: "\uD83D\uDE00" }])
emitEnc("text-differs", [{ ...base, newText: "a" }], [{ ...base, newText: "b" }])

// --- ADM: F2 admission (11 rows) ---
const A = (o: Partial<NativeFormatterAdmissionObservation>): NativeFormatterAdmissionObservation => ({
	activationEnabled: true,
	workspaceTrusted: true,
	subjectAvailable: true,
	cancelledBeforeEffect: false,
	observation: obs.edits(validEdits),
	baseline,
	...o,
})
emitAdm("admitted-all", A({}))
emitAdm("activation-off", A({ activationEnabled: false }))
emitAdm("untrusted", A({ workspaceTrusted: false }))
emitAdm("subject-absent", A({ subjectAvailable: false }))
emitAdm("cancelled", A({ cancelledBeforeEffect: true }))
emitAdm("no-result", A({ observation: obs.no_result }))
emitAdm("failed", A({ observation: obs.failed }))
emitAdm("obs-cancelled", A({ observation: obs.cancelled }))
emitAdm("no-edits", A({ observation: obs.no_edits }))
emitAdm("proposal-invalid", A({ observation: obs.edits(invalidEdits) }))
emitAdm("precedence-act-untrusted", A({ activationEnabled: false, workspaceTrusted: false, subjectAvailable: false, observation: obs.no_result }))

// --- RMO: F5 refusal -> outcome mapping (7 rows) ---
for (const r of [
	"activation_disabled",
	"workspace_untrusted",
	"subject_unavailable",
	"cancelled",
	"provider_unavailable",
	"no_edits_offered",
	"proposal_invalid",
] as const) {
	emitRmo(r)
}
