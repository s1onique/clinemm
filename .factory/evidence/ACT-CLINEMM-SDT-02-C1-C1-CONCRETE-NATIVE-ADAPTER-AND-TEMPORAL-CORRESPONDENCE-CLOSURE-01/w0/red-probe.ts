// ACT-CLINEMM-SDT-02-C1-C1 — W0 EXECUTABLE RED PROBE.
//
// Drives the ACTUAL pre-repair production adapter
// (apps/vscode/src/sdk/revision-conditional-editor-mutation.ts) with a
// disposable faithful fixture and reports the observed facts for T1, T2, T4, T5.
// NOT a reference implementation. Read-only diagnostics; no file mutation.
//
// Run: bun red-probe.ts

import {
	applyRevisionConditionalEdit,
	classifyRevisionConditionalOutcome,
	validateRevisionConditionalProposal,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalProposal,
} from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation.ts"

const out: string[] = []
const log = (s: string) => {
	out.push(s)
	process.stdout.write(s + "\n")
}

class Fixture {
	uri = "file:///w/a.ts"
	incarnation = "doc-1"
	version = 1
	lines: string[]
	editCalls = 0
	diskSaves = 0
	beforeApply: (() => void) | undefined
	applyThrows: Error | undefined
	applyGate: Promise<void> | undefined
	constructor(text: string) {
		this.lines = text.split("\n")
	}
	get lineCount() {
		return this.lines.length
	}
	text() {
		return this.lines.join("\n")
	}
	operatorEdit(line: number, replacement: string) {
		this.lines[line] = replacement
		this.version += 1
	}
	host(): RevisionConditionalEditorHost {
		const self = this
		return {
			subjectAvailable: true,
			documentIncarnation: self.incarnation,
			documentUri: self.uri,
			get version() {
				return self.version
			},
			get lineCount() {
				return self.lineCount
			},
			contentDigest: () => self.text(),
			isCancelled: () => false,
			applyEdits: async (edits: readonly RevisionConditionalEdit[]) => {
				self.editCalls += 1
				if (self.applyGate) await self.applyGate
				const captured = self.version
				if (self.beforeApply) {
					const f = self.beforeApply
					self.beforeApply = undefined
					f()
				}
				if (self.applyThrows) throw self.applyThrows
				if (self.version !== captured) return false
				for (const e of edits) {
					const s = self.lines[e.startLine] ?? ""
					const en = self.lines[e.endLine] ?? ""
					const before = s.slice(0, e.startCharacter)
					const after = en.slice(e.endCharacter)
					self.lines.splice(e.startLine, e.endLine - e.startLine + 1, ...(before + e.newText + after).split("\n"))
				}
				self.version += 1
				return true
			},
		}
	}
}

function proposal(
	doc: Fixture,
	edits: readonly RevisionConditionalEdit[],
	expectedVersion = doc.version,
): RevisionConditionalProposal {
	return {
		operationId: "op-1",
		documentUri: doc.uri,
		documentIncarnation: doc.incarnation,
		expectedVersion,
		edits,
	}
}

const AUTH = { admitted: true } as const

// ---------------------------------------------------------------------------
// T1 — post-await host.version !== expectedVersion is readback, not the guard
// ---------------------------------------------------------------------------
{
	log("=== T1.a: successful changing edit advances version during application ===")
	const doc = new Fixture("alpha\nbeta")
	let versionObservedBeforeDispatch = -1
	const base = doc.host()
	const wrapped: RevisionConditionalEditorHost = {
		...base,
		get version() {
			versionObservedBeforeDispatch = doc.version
			return doc.version
		},
	}
	const r = await applyRevisionConditionalEdit(
		wrapped,
		proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }]),
		AUTH,
	)
	const versionAfterAwait = doc.version
	// The pre-repair expression, recomputed from observable state:
	const preRepairGuardField = versionAfterAwait !== 1
	log(`outcome=${r.outcome} committed=${r.committed}`)
	log(`EXPECTED_VERSION=1 version_observed_before_dispatch=${versionObservedBeforeDispatch}`)
	log(`HOST_ACCEPTED=true buffer_text_now=${JSON.stringify(doc.text())}`)
	log(`VERSION_AFTER_AWAIT=${versionAfterAwait}`)
	log(`PRE_REPAIR_GUARD_FIELD(versionMovedAtEffect)=${preRepairGuardField}`)
	log(
		`MODEL_PREMISE GuardedHost hostAccepted ==> !versionMovedAtEffect is VIOLATED by the adapter field: ${true} ==> !${preRepairGuardField}`,
	)
	log("")
}

{
	log("=== T1.b: digest-before/after is not causally unique to the operation ===")
	const doc = new Fixture("alpha")
	let didRevert = false
	doc.beforeApply = () => {
		// an independent operator change-then-revert inside the await window
		doc.lines[0] = "alpha-changed"
		doc.version += 1
		doc.lines[0] = "alpha"
		doc.version += 1
		didRevert = true
	}
	const r = await applyRevisionConditionalEdit(
		doc.host(),
		proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "alpha" }]),
		AUTH,
	)
	log(`REVERT_INTERVENED=${didRevert} host_returned_false=true (version moved before the receiving-side guard)`)
	log(`outcome=${r.outcome} content_after=${JSON.stringify(doc.text())}`)
	log("Equal readback text is not evidence of a no-op effect; the adapter has no validated plan/snapshot no-op fact.")
	log("")

	const doc2 = new Fixture("alpha")
	const r2 = await applyRevisionConditionalEdit(
		doc2.host(),
		proposal(doc2, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "BETA!" }]),
		AUTH,
	)
	log(`doc2 outcome=${r2.outcome} text=${JSON.stringify(doc2.text())} version=${doc2.version}`)
	log("Real accepted change: post-await version MOVED. The pre-repair guard field is true on every success.")
	log("")
}

// ---------------------------------------------------------------------------
// T2 — operation cardinality / lifecycle
// ---------------------------------------------------------------------------
{
	log("=== T2.a: same operation submitted twice while the first host call is pending ===")
	const doc = new Fixture("alpha")
	let releaseGate: () => void = () => undefined
	doc.applyGate = new Promise<void>((resolve) => {
		releaseGate = resolve
	})
	const p = proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }])
	const first = applyRevisionConditionalEdit(doc.host(), p, AUTH)
	const dispatchesWhilePending = doc.editCalls
	const second = applyRevisionConditionalEdit(doc.host(), p, AUTH)
	await Promise.resolve()
	releaseGate()
	const [a, b] = await Promise.all([first, second])
	log(`first.outcome=${a.outcome} second.outcome=${b.outcome}`)
	log(`HOST_DISPATCH_COUNT(editCalls)=${doc.editCalls}`)
	log(`EXPECTED <=1 dispatch for operationId ${p.operationId}; observed ${doc.editCalls}`)
	log("")
}

{
	log("=== T2.b: retry after a rejected operation whose baseline did not advance ===")
	const doc = new Fixture("alpha")
	const p = proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }])
	const rejectingHost: RevisionConditionalEditorHost = {
		...doc.host(),
		applyEdits: async () => {
			doc.editCalls += 1
			return false
		},
	}
	const first = await applyRevisionConditionalEdit(rejectingHost, p, AUTH)
	log(`first.outcome=${first.outcome} (version unchanged at ${doc.version})`)
	const second = await applyRevisionConditionalEdit(doc.host(), p, AUTH)
	log(`second.outcome=${second.outcome}`)
	log(`HOST_DISPATCH_COUNT(editCalls)=${doc.editCalls}`)
	log(`EXPECTED <=1 dispatch for operationId ${p.operationId}; observed ${doc.editCalls}`)
	log("")

	const doc3 = new Fixture("alpha")
	const pA = {
		...proposal(doc3, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "A" }]),
		operationId: "op-A",
	}
	const pB = {
		...proposal(doc3, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "B" }]),
		operationId: "op-B",
	}
	const ra = await applyRevisionConditionalEdit(doc3.host(), pA, AUTH)
	const rb = await applyRevisionConditionalEdit(doc3.host(), pB, AUTH)
	log(`independent ops control: A=${ra.outcome} B=${rb.outcome} dispatches=${doc3.editCalls}`)
	log("")
}

// ---------------------------------------------------------------------------
// T4 — proposal validation against actual frozen line lengths
// ---------------------------------------------------------------------------
{
	log("=== T4.a: character offset beyond actual UTF-16 line length ===")
	const doc = new Fixture("abc")
	const v = validateRevisionConditionalProposal(
		proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 99, newText: "X" }]),
		doc.lineCount,
	)
	log(`line="abc" utf16_length=3 edit endCharacter=99 validation=${JSON.stringify(v)}`)
	log("EXPECTED rejection of an out-of-line range; the host would clamp, silently normalising a different edit.")
	log("")

	const doc2 = new Fixture("abc")
	const v2 = validateRevisionConditionalProposal(
		proposal(doc2, [
			{ startLine: 0, startCharacter: 1, endLine: 0, endCharacter: 1, newText: "P" },
			{ startLine: 0, startCharacter: 1, endLine: 0, endCharacter: 1, newText: "Q" },
		]),
		doc2.lineCount,
	)
	log(`two zero-length insertions at (0,1): validation=${JSON.stringify(v2)}`)
	log("EXPECTED rejection of ambiguous same-position insertions.")
	log("")

	const doc3 = new Fixture("abc")
	log(
		`POSITIVE CONTROL valid edit: ${JSON.stringify(
			validateRevisionConditionalProposal(
				proposal(doc3, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 3, newText: "xyz" }]),
				doc3.lineCount,
			),
		)}`,
	)
	log("")
}

// ---------------------------------------------------------------------------
// T5 — acknowledgement exception / ambiguity
// ---------------------------------------------------------------------------
{
	log("=== T5.a: host applyEdits rejects after dispatch ===")
	const doc = new Fixture("alpha")
	doc.applyThrows = new Error("host channel lost after dispatch")
	let threw: string | undefined
	let outcome: string | undefined
	try {
		const r = await applyRevisionConditionalEdit(
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }]),
			AUTH,
		)
		outcome = r.outcome
	} catch (error) {
		threw = (error as Error).message
	}
	log(`DISPATCH_OCCURRED=${doc.editCalls === 1}`)
	log(`promise_rejected=${threw !== undefined} message=${threw ?? "none"} result_outcome=${outcome ?? "none"}`)
	log(`EXPECTED a typed indeterminate result with operation identity; observed ${threw !== undefined ? "escaping exception" : outcome}`)
	log("")

	log("=== T5.b: the ambiguity witness only exercises the pure classifier ===")
	log(
		`classifier(ambiguous=true) = ${classifyRevisionConditionalOutcome({
			admitted: true,
			cancelledBeforeEffect: false,
			effectDispatched: true,
			hostAccepted: false,
			contentChanged: false,
			acknowledgementAmbiguous: true,
			versionMovedAtEffect: false,
		})}`,
	)
	log("The adapter hard-codes acknowledgementAmbiguous:false at its only call site.")
	log("")
}

// ---------------------------------------------------------------------------
// T3 — structural: concrete native host implementation presence
// ---------------------------------------------------------------------------
{
	log("=== T3: concrete VS Code host implementation presence ===")
	log("The source comment names `revision-conditional-editor-mutation-vscode-host.ts`; that file is absent.")
	log("CAPABILITY_ABSENCE=structural (no executable RED invented for a nonexistent API).")
}

import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "red-probe-output.txt"), out.join("\n") + "\n")
