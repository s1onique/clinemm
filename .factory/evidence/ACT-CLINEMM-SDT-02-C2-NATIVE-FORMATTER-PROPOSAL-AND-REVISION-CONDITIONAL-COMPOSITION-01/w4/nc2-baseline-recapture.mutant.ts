// ACT-CLINEMM-SDT-02-C2 — ISOLATED NEGATIVE CONTROL 2 (F3 baseline conservation).
//
// Demonstrates that REPLACING the frozen pre-provider baseline with a
// post-provider LIVE revision admits a stale plan (the defect). The REAL code
// path (frozen baseline, original expected revision) refuses `rejected_stale`
// and preserves the newer text; the DISPOSABLE MUTANT recaptures the live
// version after the provider await and overwrites the newer revision.
//
// Isolated: mutates a copy of the composition, never live authorization. MUST
// exit non-zero when the defect is demonstrated.

import {
	applyRevisionConditionalEdit,
	planChangeFact,
	RevisionConditionalOperationRegistry,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation"

const BASE_URI = "file:///w/a.ts"
const INC = "inc-1"

function makeHost(live: { version: number; lines: string[]; dispatch: number }): RevisionConditionalEditorHost {
	const snapshot = (): RevisionConditionalDocumentSnapshot => ({
		documentUri: BASE_URI,
		documentIncarnation: INC,
		version: live.version,
		lineLengths: live.lines.map((l) => l.length),
		text: live.lines.join("\n"),
		eol: "lf",
	})
	return {
		get subjectAvailable() {
			return true
		},
		snapshot,
		async applyEdits(baseline, edits) {
			live.dispatch += 1
			// The installed receiving-side guard: reject WITHOUT applying when the
			// live version moved past the captured baseline.
			if (live.version !== baseline.version) {
				return { acknowledgement: "rejected", nativeInvoked: true }
			}
			live.lines = ["X", "newer-operator-text"]
			live.version += 1
			void edits
			void planChangeFact
			return { acknowledgement: "accepted", nativeInvoked: true }
		},
		isCancelled: () => false,
	}
}

const edits: RevisionConditionalEdit[] = [
	{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" },
]

// --- REAL path: frozen baseline v1 captured before provider; provider moves live
// to v2; apply with ORIGINAL expectedVersion=v1 => refused stale, no mutation.
const live1 = { version: 1, lines: ["hello", "newer-operator-text"], dispatch: 0 }
const host1 = makeHost(live1)
const realRegistry = new RevisionConditionalOperationRegistry()
// simulate provider await moving the live revision
live1.version = 2
const realResult = await applyRevisionConditionalEdit(
	realRegistry,
	host1,
	{ operationId: "op-real", documentUri: BASE_URI, documentIncarnation: INC, expectedVersion: 1, edits },
	{ admitted: true },
)
console.log(`REAL|outcome=${realResult.outcome}|dispatch=${live1.dispatch}`)

// --- MUTANT path: recapture the live revision AFTER the provider await.
const live2 = { version: 1, lines: ["hello", "newer-operator-text"], dispatch: 0 }
const host2 = makeHost(live2)
const mutantRegistry = new RevisionConditionalOperationRegistry()
live2.version = 2 // provider await moved the live revision
const recaptured = host2.snapshot()!
const mutantResult = await applyRevisionConditionalEdit(
	mutantRegistry,
	host2,
	{ operationId: "op-mutant", documentUri: BASE_URI, documentIncarnation: INC, expectedVersion: recaptured.version, edits },
	{ admitted: true },
)
console.log(`MUTANT|outcome=${mutantResult.outcome}|dispatch=${live2.dispatch}`)

const defect = realResult.outcome === "rejected_stale" && live1.dispatch === 0 && mutantResult.outcome === "committed" && live2.dispatch === 1
if (defect) {
	console.log("NC2_DEFECT_REPRODUCED: recapturing the live revision overwrites the newer operator text (mutant committed; real refused stale)")
	console.error("NEGATIVE_CONTROL_2_FAILED_AS_EXPECTED (mutation detected)")
	process.exit(1)
}
console.log("NC2_UNEXPECTED: defect not reproduced")
process.exit(0)
