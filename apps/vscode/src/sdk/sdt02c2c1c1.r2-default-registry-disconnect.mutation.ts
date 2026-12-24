/**
 * ACT-CLINEMM-SDT-02-C2-C1-C1 — ISOLATED NEGATIVE CONTROL 1 (R2: default
 * invocation-lifecycle owner disconnected).
 *
 * NOT part of the default GREEN suite (`*.mutation.ts` is excluded from the
 * vitest include). Executed explicitly. EXPECTED TO FAIL (exit non-zero).
 *
 * It reproduces the PRE-REPAIR defect exactly: `executeNativeFormatter` runs
 * with NO invocation registry (the host allocated one into a stale options copy
 * that the consumer never read), so two identical trusted calls for the same
 * still-pending operation each dispatch the provider. The comparator oracle row
 * requires provider=1; the mutant observes provider=2 → FAIL, proving the
 * comparator discriminates the default-wiring relation.
 */
import {
	executeNativeFormatter,
	type NativeFormatterHostDeps,
	type NativeFormatterProviderObservation,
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

// Oracle row: a pending duplicate shares ONE provider dispatch and ONE mutation.
const ORACLE_ROW = "SDT02C2C1C1_DUP|provider=1|mutation=1"

async function main(): Promise<void> {
	let providerCalls = 0
	let mutationCalls = 0
	let version = 1
	let resolveGate!: (v: NativeFormatterProviderObservation) => void
	const gate = new Promise<NativeFormatterProviderObservation>((res) => {
		resolveGate = res
	})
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
			return await gate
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
		// MUTANT: NO invocation registry (the disconnected default owner defect).
	}
	const a = executeNativeFormatter(deps, { operationId: "op-1", request: { path: "a.ts" } })
	const b = executeNativeFormatter(deps, { operationId: "op-1", request: { path: "a.ts" } })
	resolveGate({ kind: "edits", edits: EDITS })
	await Promise.all([a, b])
	const mutantRow = `SDT02C2C1C1_DUP|provider=${providerCalls}|mutation=${mutationCalls}`
	if (mutantRow === ORACLE_ROW) {
		process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
		process.exit(0)
	}
	process.stderr.write(`DEFAULT_REGISTRY_DISCONNECT_MISMATCH_DETECTED oracle=${ORACLE_ROW} mutant=${mutantRow}\n`)
	process.exit(1)
}

await main()
