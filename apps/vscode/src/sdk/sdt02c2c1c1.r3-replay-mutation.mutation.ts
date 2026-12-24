/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1 — ISOLATED NEGATIVE CONTROL 3 (R3: replay recapture
 * of a fresh baseline after the original effect).
 *
 * NOT part of the default GREEN suite. EXPECTED TO FAIL (exit non-zero).
 *
 * Reproduces the PRE-REPAIR ordering defect: the binding key includes the
 * mutable document version and the baseline is captured BEFORE the replay
 * lookup, so a replay after the ORIGINAL committed effect (version v1 -> v2)
 * becomes a DIFFERENT-version conflict instead of observing the original
 * terminal result. The comparator oracle row requires the original outcome
 * (committed, provider=1, mutation=1); the mutant observes an
 * operation_conflict / second dispatch → FAIL.
 */
import {
	executeNativeFormatter,
	type NativeFormatterHostDeps,
	NativeFormatterInvocationRegistry,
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

// Oracle row: the terminal replay observes the ORIGINAL committed result.
const ORACLE_ROW = "SDT02C2C1C1_REPLAY|outcome=committed|provider=1|mutation=1"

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
	// MUTANT: a registry whose reserve recomputes the binding including the
	// CURRENT (mutable) version, so a post-effect replay is a conflict.
	const mutantRegistry = new NativeFormatterInvocationRegistry()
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
		// Include the mutable version in the binding identity (the defect).
		bindingIdentity: () => `v:${version}`,
		invocationRegistry: mutantRegistry,
	}
	await executeNativeFormatter(deps, { operationId: "op-replay", request: { path: "a.ts" } })
	const second = await executeNativeFormatter(deps, { operationId: "op-replay", request: { path: "a.ts" } })
	const mutantRow = `SDT02C2C1C1_REPLAY|outcome=${second.outcome}|provider=${providerCalls}|mutation=${mutationCalls}`
	if (mutantRow === ORACLE_ROW) {
		process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
		process.exit(0)
	}
	process.stderr.write(`REPLAY_RECAPTURE_MISMATCH_DETECTED oracle=${ORACLE_ROW} mutant=${mutantRow}\n`)
	process.exit(1)
}

await main()
