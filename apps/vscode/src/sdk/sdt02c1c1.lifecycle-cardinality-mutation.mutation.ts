/**
 * ACT-CLINEMM-SDT-02-C1-C1 — ISOLATED NEGATIVE CONTROL 2 (LIFECYCLE / CARDINALITY).
 *
 * NOT part of the default GREEN suite: named `*.mutation.ts`, so vitest's
 * `src/**\/*.test.ts` include does NOT run it. Executed explicitly to show the
 * correspondence gate DISCRIMINATES against an operation lifecycle that can
 * reopen or duplicate-dispatch a consumed operation identity.
 *
 * EXPECTED TO FAIL (exit non-zero). The mutation is a disposable duck-typed
 * registry handed to the REAL `applyRevisionConditionalEdit`; no production
 * authority or default suite behaviour is weakened.
 */
import {
	applyRevisionConditionalEdit,
	type RevisionConditionalBaseline,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalHostDispatchResult,
	type RevisionConditionalOperationRegistry,
	type RevisionConditionalProposal,
	type RevisionConditionalReservation,
} from "./revision-conditional-editor-mutation"

/** Verified-model oracle row: duplicate submission dispatches exactly once. */
const ORACLE_ROW = "SDT02C1C1_LIFE|duplicate-terminal|outcome=committed|dispatches=01|committed=true"

const SNAPSHOT: RevisionConditionalDocumentSnapshot = {
	documentUri: "file:///w/a.ts",
	documentIncarnation: "inc-1",
	version: 3,
	lineLengths: [5, 4],
	text: "alpha\nbeta",
	eol: "lf",
}

const PROPOSAL: RevisionConditionalProposal = {
	operationId: "op-1",
	documentUri: SNAPSHOT.documentUri,
	documentIncarnation: SNAPSHOT.documentIncarnation,
	expectedVersion: 3,
	edits: [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }],
}

/** MUTANT registry: never refuses a duplicate and never consumes the slot. */
function mutantRegistry(): RevisionConditionalOperationRegistry {
	const mutated = {
		reserve: (_id: string, _baseline: RevisionConditionalBaseline): RevisionConditionalReservation => ({
			kind: "new",
		}),
		trackInflight: () => undefined,
		consumeDispatch: () => true,
		complete: () => undefined,
		stateOf: () => "open" as const,
		dispatchCountOf: () => 0,
		size: () => 1,
	}
	return mutated as unknown as RevisionConditionalOperationRegistry
}

async function main(): Promise<void> {
	let dispatches = 0
	const host: RevisionConditionalEditorHost = {
		subjectAvailable: true,
		snapshot: () => SNAPSHOT,
		isCancelled: () => false,
		applyEdits: async (
			_baseline: RevisionConditionalBaseline,
			_edits: readonly RevisionConditionalEdit[],
		): Promise<RevisionConditionalHostDispatchResult> => {
			dispatches += 1
			return { acknowledgement: "accepted" }
		},
	}
	const registry = mutantRegistry()
	await applyRevisionConditionalEdit(registry, host, PROPOSAL, { admitted: true })
	const second = await applyRevisionConditionalEdit(registry, host, PROPOSAL, { admitted: true })
	const mutantRow =
		`SDT02C1C1_LIFE|duplicate-terminal|outcome=${second.outcome}|` +
		`dispatches=${String(dispatches).padStart(2, "0")}|committed=${second.committed}`
	if (mutantRow === ORACLE_ROW) {
		process.stdout.write("NEGATIVE_CONTROL_NOT_DISCRIMINATING\n")
		process.exit(0)
	}
	process.stderr.write(`LIFECYCLE_CARDINALITY_MISMATCH_DETECTED oracle=${ORACLE_ROW} mutant=${mutantRow}\n`)
	process.exit(1)
}

await main()
