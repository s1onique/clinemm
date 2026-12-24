// ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01
// W0 EXECUTABLE RED PROBE against the REAL pre-repair production modules:
//   apps/vscode/src/sdk/revision-conditional-editor-mutation.ts
//   apps/vscode/src/sdk/revision-conditional-editor-mutation-vscode-host.ts
// Read-only diagnostics: benign in-memory fixtures only, no file mutation,
// no host launch, no install. NOT a reference implementation.
//
// Findings under observation:
//   R1 (P0) registry.reserve binds the operation id to a concatenated
//           URI|incarnation|version key, not to the validated edit plan.
//   R2 (P1) the concrete binding reports receivingGuardRejected:true for ITS OWN
//           pre-native-call version mismatch.
//   R3 (P1) isPlanNoOp/computePlannedResultLines assume LF-only splitting and
//           the adapter collapses `undefined` to `false`.
//
// Run: bun red-probe.ts

import { mock } from "bun:test"

import {
	applyRevisionConditionalEdit,
	classifyRevisionConditionalOutcome,
	computePlannedResultLines,
	isPlanNoOp,
	RevisionConditionalOperationRegistry,
	validateRevisionConditionalProposal,
	type RevisionConditionalBaseline,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalHostDispatchResult,
	type RevisionConditionalProposal,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"

const log = (s: string) => {
	process.stdout.write(s + "\n")
}

/** Faithful in-memory single-buffer fixture (LF text; test seam only). */
class Fixture {
	uri = "file:///w/a.ts"
	incarnation = "inc-1"
	version = 1
	lines: string[]
	dispatchCount = 0
	gate: Promise<void> | undefined
	constructor(text: string) {
		this.lines = text.split("\n")
	}
	lineLengths(): number[] {
		return this.lines.map((l) => l.length)
	}
	text(): string {
		return this.lines.join("\n")
	}
	snapshot(): RevisionConditionalDocumentSnapshot {
		return {
			documentUri: this.uri,
			documentIncarnation: this.incarnation,
			version: this.version,
			lineLengths: this.lineLengths(),
			text: this.text(),
		}
	}
	host(): RevisionConditionalEditorHost {
		return {
			subjectAvailable: true,
			snapshot: () => this.snapshot(),
			isCancelled: () => false,
			applyEdits: async (
				baseline: RevisionConditionalBaseline,
				edits: readonly RevisionConditionalEdit[],
			): Promise<RevisionConditionalHostDispatchResult> => {
				this.dispatchCount += 1
				const captured = this.version
				if (this.gate) await this.gate
				if (this.version !== captured || this.version !== baseline.version) {
					return { acknowledgement: "rejected", receivingGuardRejected: true }
				}
				for (const edit of edits) applyEdit(this.lines, edit)
				this.version += 1
				return { acknowledgement: "accepted" }
			},
		}
	}
}

function applyEdit(ls: string[], edit: RevisionConditionalEdit): void {
	const s = ls[edit.startLine] ?? ""
	const e = ls[edit.endLine] ?? ""
	const replaced = s.slice(0, edit.startCharacter) + edit.newText + e.slice(edit.endCharacter)
	ls.splice(edit.startLine, edit.endLine - edit.startLine + 1, ...replaced.split("\n"))
}

const AUTHORIZED = { admitted: true } as const

function prop(doc: Fixture, edits: readonly RevisionConditionalEdit[], operationId = "op-1"): RevisionConditionalProposal {
	return {
		operationId,
		documentUri: doc.uri,
		documentIncarnation: doc.incarnation,
		expectedVersion: doc.version,
		edits,
	}
}

async function r1(): Promise<void> {
	log("=== R1.a: same ID + same baseline + DIFFERENT plan, AFTER terminal outcome ===")
	const doc = new Fixture("alpha\nbeta")
	const registry = new RevisionConditionalOperationRegistry()
	const first = await applyRevisionConditionalEdit(registry, doc.host(), prop(doc, PLAN_A), AUTHORIZED)
	log(`first: outcome=${first.outcome} committed=${first.committed} dispatches=${doc.dispatchCount}`)
	log(`buffer_after_first=${JSON.stringify(doc.text())} version_now=${doc.version}`)

	// Same operationId, SAME frozen baseline (the expectedVersion the first plan
	// named), DIFFERENT edit plan.
	const rebased: RevisionConditionalProposal = { ...prop(doc, PLAN_B), expectedVersion: first.expectedVersion }
	const second = await applyRevisionConditionalEdit(registry, doc.host(), rebased, AUTHORIZED)
	log(`second(DIFFERENT PLAN, same id+baseline): outcome=${second.outcome} duplicateObservation=${second.duplicateObservation} dispatches=${doc.dispatchCount}`)
	log("EXPECTED: identity_conflict / rejected_refused (a different plan must never inherit the prior receipt)")

	log("=== R1.b: same ID + same plan replay (POSITIVE CONTROL) ===")
	const doc2 = new Fixture("alpha\nbeta")
	const registry2 = new RevisionConditionalOperationRegistry()
	const p1 = await applyRevisionConditionalEdit(registry2, doc2.host(), prop(doc2, PLAN_A), AUTHORIZED)
	// A replay presents the SAME frozen baseline and the SAME bounded plan.
	const replayOfSamePlan: RevisionConditionalProposal = {
		...prop(doc2, PLAN_A),
		expectedVersion: p1.expectedVersion,
	}
	const p2 = await applyRevisionConditionalEdit(registry2, doc2.host(), replayOfSamePlan, AUTHORIZED)
	log(`first=${p1.outcome} replay=${p2.outcome} duplicateObservation=${p2.duplicateObservation} dispatches=${doc2.dispatchCount}`)
	log("EXPECTED: replay of the SAME plan returns its own correlated result (duplicateObservation=true), 1 dispatch")

	log("=== R1.c: same ID + same baseline + DIFFERENT plan, while PENDING ===")
	const doc3 = new Fixture("alpha\nbeta")
	let openGate: () => void = () => {}
	doc3.gate = new Promise<void>((resolve) => {
		openGate = resolve
	})
	const registry3 = new RevisionConditionalOperationRegistry()
	const pending = applyRevisionConditionalEdit(registry3, doc3.host(), prop(doc3, PLAN_A), AUTHORIZED)
	// NOT awaited before the gate opens: the second submission is a different plan.
	const whilePendingPromise = applyRevisionConditionalEdit(registry3, doc3.host(), prop(doc3, PLAN_B), AUTHORIZED)
	openGate()
	const whilePending = await whilePendingPromise
	log(`while_pending(DIFFERENT PLAN) outcome=${whilePending.outcome} duplicateObservation=${whilePending.duplicateObservation} dispatches=${doc3.dispatchCount}`)
	log("EXPECTED: identity_conflict while the first plan is still in flight")
	const settled = await pending
	log(`pending_plan_settled outcome=${settled.outcome} dispatches=${doc3.dispatchCount}`)

	log("=== R1.d: independent operation identity remains independent (POSITIVE CONTROL) ===")
	const doc4 = new Fixture("alpha\nbeta")
	const registry4 = new RevisionConditionalOperationRegistry()
	const a = await applyRevisionConditionalEdit(registry4, doc4.host(), prop(doc4, PLAN_A, "op-A"), AUTHORIZED)
	const b = await applyRevisionConditionalEdit(registry4, doc4.host(), prop(doc4, PLAN_A, "op-B"), AUTHORIZED)
	log(`op-A=${a.outcome} op-B=${b.outcome} dispatches=${doc4.dispatchCount}`)

	log("=== R1.e: registry reservation shape (source-observable) ===")
	const probeRegistry = new RevisionConditionalOperationRegistry()
	const r = probeRegistry.reserve("k1", { documentUri: "u", documentIncarnation: "i", version: 1 })
	log(`reserve(uri=u, inc=i, v=1) => ${JSON.stringify(r)} (reserve has no plan parameter at all)`)
}

const PLAN_A: readonly RevisionConditionalEdit[] = [
	{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" },
]
const PLAN_B: readonly RevisionConditionalEdit[] = [
	{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "BRAVO" },
]


async function r2(): Promise<void> {
	log("=== R2: concrete VS Code binding — local pre-native version check ===")
	// A vscode stub: the ONLY surface the concrete binding touches.
	const state = { version: 1, lines: ["alpha", "beta"], nativeEditCalls: 0, lastEditAccepted: true }
	const stubDoc = {
		uri: { scheme: "file", fsPath: "/w/a.ts", toString: () => "file:///w/a.ts" },
		isClosed: false,
		get version() {
			return state.version
		},
		get lineCount() {
			return state.lines.length
		},
		lineAt(i: number) {
			return { text: state.lines[i] }
		},
		getText() {
			return state.lines.join("\n")
		},
		eol: 1,
	}
	class Position {
		constructor(
			public line: number,
			public character: number,
		) {}
	}
	class Range {
		constructor(
			public start: Position,
			public end: Position,
		) {}
	}
	const stubEditor = {
		document: stubDoc,
		async edit(cb: (builder: { replace: (r: unknown, t: string) => void }) => void): Promise<boolean> {
			state.nativeEditCalls += 1
			cb({ replace: () => {} })
			return state.lastEditAccepted
		},
	}
	mock.module("vscode", () => ({ Position, Range, Uri: { file: (p: string) => ({ fsPath: p, toString: () => p }) } }))

	const hostModule = await import("../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation-vscode-host.ts")
	const host = hostModule.createVscodeRevisionConditionalEditorHost({ editor: stubEditor as never })
	const snap = host.snapshot()!
	const baseline: RevisionConditionalBaseline = {
		documentUri: snap.documentUri,
		documentIncarnation: snap.documentIncarnation,
		version: snap.version,
	}
	// Any other writer advances the buffer version BEFORE the native call.
	state.version = 2
	const result = await host.applyEdits(baseline, PLAN_A)
	log(`baseline_version=${baseline.version} live_version=${state.version}`)
	log(`applyEdits result=${JSON.stringify(result)} native_edit_invocations=${state.nativeEditCalls}`)
	log("EXPECTED: a LOCAL pre-dispatch refusal is NOT a receiving-side guard observation")
	log(`OBSERVED: native_edit_invocations===0 yet receivingGuardRejected===true`)

	log("--- R2.b: bare false acknowledgement control (no cause established) ---")
	const fresh = hostModule.createVscodeRevisionConditionalEditorHost({ editor: stubEditor as never })
	const snap2 = fresh.snapshot()!
	state.lastEditAccepted = false
	const bare = await fresh.applyEdits(
		{ documentUri: snap2.documentUri, documentIncarnation: snap2.documentIncarnation, version: state.version },
		PLAN_A,
	)
	log(`native_called_then_false result=${JSON.stringify(bare)} native_edit_invocations=${state.nativeEditCalls}`)
	log("EXPECTED: bare false => rejected_unknown (cause not established)")

	log("--- R2.c: classifier projection of the two ---")
	const guardFlagged = classifyRevisionConditionalOutcome({
		admitted: true,
		cancelledBeforeEffect: false,
		dispatched: true,
		acknowledgement: "rejected",
		receivingGuardRejected: true,
		planIsNoOp: false,
	})
	const bareFalse = classifyRevisionConditionalOutcome({
		admitted: true,
		cancelledBeforeEffect: false,
		dispatched: true,
		acknowledgement: "rejected",
		receivingGuardRejected: false,
		planIsNoOp: false,
	})
	log(`guardFlagged=${guardFlagged} bareFalse=${bareFalse}`)
}

function r3(): void {
	log("=== R3.a: CRLF baseline, identity replacement via a normalized newline ===")
	const crlfText = "alpha\r\nbeta"
	const crlfLineLengths = [5, 4] // host lineAt().text excludes EOL bytes
	const identityViaNewline: readonly RevisionConditionalEdit[] = [
		{ startLine: 0, startCharacter: 0, endLine: 1, endCharacter: 4, newText: "alpha\nbeta" },
	]
	log(
		`validate(crlf, identityViaNewline)=${JSON.stringify(
			validateRevisionConditionalProposal(
				{ operationId: "x", documentUri: "u", documentIncarnation: "i", expectedVersion: 1, edits: identityViaNewline },
				crlfLineLengths,
			),
		)}`,
	)
	log(`isPlanNoOp(crlfText, identityViaNewline)=${String(isPlanNoOp(crlfText, identityViaNewline))}`)
	log(`baselineLines_seen_by_LF_split=${JSON.stringify(crlfText.split("\n"))}`)
	log(`resultLines_seen_by_LF_split=${JSON.stringify(computePlannedResultLines(crlfText.split("\n"), identityViaNewline))}`)
	log("host_normalized_reference: a host that normalizes inserted line endings to the document EOL leaves the text unchanged (NO-OP)")
	log("EXPECTED: the plan is a proven NO-OP under the host's normalized replacement semantics")

	log("=== R3.b: CRLF baseline, genuine change (POSITIVE CONTROL) ===")
	const crlfChange: readonly RevisionConditionalEdit[] = [
		{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHX" },
	]
	log(`isPlanNoOp(crlfText, crlfChange)=${String(isPlanNoOp(crlfText, crlfChange))} EXPECTED false`)

	log("=== R3.c: LF baseline identity + change (POSITIVE CONTROLS) ===")
	const lfText = "alpha\nbeta"
	log(
		`isPlanNoOp(lf, identity)=${String(
			isPlanNoOp(lfText, [{ startLine: 0, startCharacter: 0, endLine: 1, endCharacter: 4, newText: "alpha\nbeta" }]),
		)} EXPECTED true`,
	)
	log(`isPlanNoOp(lf, change)=${String(isPlanNoOp(lfText, PLAN_A))} EXPECTED false`)

	log("=== R3.d: unestablished plan fact collapses to a known-changing effect ===")
	const broken: readonly RevisionConditionalEdit[] = [
		{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 99, newText: "X" },
	]
	log(`isPlanNoOp(lf, out_of_range)=${String(isPlanNoOp(lfText, broken))}`)
	const projected = classifyRevisionConditionalOutcome({
		admitted: true,
		cancelledBeforeEffect: false,
		dispatched: true,
		acknowledgement: "accepted",
		receivingGuardRejected: false,
		planIsNoOp: false, // <- the adapter's boolean projection of `undefined`
	})
	log(`classifier(accepted, planIsNoOp=false) => ${projected}  (an UNKNOWN plan fact is reported as a known changing effect)`)

	log("=== R3.e: CRLF line-length witness excludes EOL bytes ===")
	log(
		`crlf lineLengths=${JSON.stringify(crlfLineLengths)} while LF-split line[0]=${JSON.stringify(
			crlfText.split("\n")[0],
		)} (length ${crlfText.split("\n")[0]!.length})`,
	)
}

async function main(): Promise<void> {
	await r1()
	await r2()
	r3()
	process.stdout.write("\n")
}

await main()
