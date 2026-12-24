/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1 — ISOLATED NEGATIVE CONTROL 2 (R1: misbound /
 * absent incumbent approval).
 *
 * NOT part of the default GREEN suite. EXPECTED TO FAIL (exit non-zero).
 *
 * It drives the REAL `executeNativeFormatter` with a MUTANT `approvalBound`
 * that always returns true (simulating an authority predicate that ignores the
 * grant), and a provider returning edits. The oracle requires zero provider
 * calls and zero effect for an ungranted call; the mutant dispatches the
 * provider and commits → FAIL, proving the comparator discriminates the
 * exact authority binding.
 */
import {
	executeNativeFormatter,
	type NativeFormatterHostDeps,
} from "./native-document-formatter"
import {
	applyRevisionConditionalEdit,
	RevisionConditionalOperationRegistry,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEditorHost,
} from "./revision-conditional-editor-mutation"

const URI = "file:///w/a.ts"
const INC = "inc-1"
const EDITS = [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }]

// Oracle row: an ungranted call dispatches ZERO providers and ZERO effects.
const ORACLE_ROW = "SDT02C2C1C1_AUTH|provider=0|mutation=0|outcome=authority_unavailable"

async function main(): Promise<void> {
	let providerCalls = 0
	let mutationCalls = 0
	let version = 1
	const snap = (): RevisionConditionalDocumentSnapshot => ({
		documentUri: URI,
		documentIncarnation: INC,
		version,
		lineLengths: [5],
		text: "hello",
		eol: "lf",
	})
	const host: RevisionConditionalEditorHost = {
		subjectAvailable: true,
		snapshot: snap,
		isCancelled: () => false,
		applyEdits: async () => {
			mutationCalls += 1
			version += 1
			return { acknowledgement: "accepted", nativeInvoked: true }
		},
	}
	const registry = new RevisionConditionalOperationRegistry()
	const deps: NativeFormatterHostDeps = {
		activationEnabled: () => true,
		workspaceTrusted: () => true,
		isCancelled: () => false,
		resolveTarget: () => ({ documentUri: URI }),
		captureBaseline: () => snap(),
		requestProposal: async () => {
			providerCalls += 1
			return { kind: "edits", edits: EDITS }
		},
		applyPlan: async (operationId, baseline, edits) =>
			await applyRevisionConditionalEdit(
				registry,
				host,
				{
					operationId,
					documentUri: baseline.documentUri,
					documentIncarnation: baseline.documentIncarnation,
					expectedVersion: baseline.version,
					edits,
				},
				{ admitted: true },
			),
		// MUTANT: an authority predicate that ignores the real approval grant.
		approvalBound: () => true,
	}
	const r = await executeNativeFormatter(deps, { operationId: "op-auth", request: { path: "a.ts" } })
	const mutantRow = `SDT02C2C1C1_AUTH|provider=${providerCalls}|mutation=${mutationCalls}|outcome=${r.outcome}`
	if (mutantRow === ORACLE_ROW) {
		process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
		process.exit(0)
	}
	process.stderr.write(`AUTHORITY_BINDING_MISMATCH_DETECTED oracle=${ORACLE_ROW} mutant=${mutantRow}\n`)
	process.exit(1)
}

await main()
