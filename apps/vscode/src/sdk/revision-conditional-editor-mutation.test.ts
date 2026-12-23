/**
 * ACT-CLINEMM-SDT-02-C1-REVISION-CONDITIONAL-EDITOR-MUTATION-AUTHORITY-01
 *
 * W4 executable witnesses for the revision-conditional single-document
 * editor-buffer mutation seam (SYNTHETIC_REAL: the real adapter + pure decision
 * relation driven against a disposable fixture that faithfully models the
 * installed-host guard — MainThreadTextEditor.applyEdits rejects without
 * applying when the model version moved from the version captured at dispatch).
 *
 * Evidence class: this qualifies the RELATION COMPOSITION and the adapter. The
 * native receiving-side effect is established separately by the installed-host
 * source proof (VSCodium 1.143.17232 bundle); a native extension-host testbed
 * was NOT executed here.
 */

import { describe, expect, it } from "vitest"
import {
	applyRevisionConditionalEdit,
	classifyRevisionConditionalOutcome,
	decideRevisionConditionalAdmission,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalProposal,
	validateRevisionConditionalProposal,
} from "./revision-conditional-editor-mutation"

/** Faithful model of one open VS Code buffer + the installed-host guard. */
class FixtureDocument {
	uri: string
	incarnation: string
	version: number
	lines: string[]
	private concurrentEditBeforeApply: (() => void) | undefined
	editCalls = 0
	diskWrites = 0

	constructor(uri: string, incarnation: string, text: string, version = 1) {
		this.uri = uri
		this.incarnation = incarnation
		this.version = version
		this.lines = text.split("\n")
	}

	lineCount(): number {
		return this.lines.length
	}

	text(): string {
		return this.lines.join("\n")
	}

	injectConcurrentEdit(fn: () => void): void {
		this.concurrentEditBeforeApply = fn
	}

	operatorEdit(lineIndex: number, replacement: string): void {
		this.lines[lineIndex] = replacement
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
				return self.lineCount()
			},
			contentDigest: () => self.text(),
			isCancelled: () => false,
			applyEdits: async (edits: readonly RevisionConditionalEdit[]) => {
				self.editCalls += 1
				// Extension host captures document.version synchronously at dispatch.
				const capturedVersion = self.version
				// A concurrent operator edit may land before the main-thread guard.
				if (self.concurrentEditBeforeApply) {
					const fn = self.concurrentEditBeforeApply
					self.concurrentEditBeforeApply = undefined
					fn()
				}
				// Receiving-side guard (MainThreadTextEditor.applyEdits):
				// reject WITHOUT applying when the model version moved.
				if (self.version !== capturedVersion) {
					return false
				}
				for (const edit of edits) {
					applyEditToLines(self.lines, edit)
				}
				self.version += 1
				return true
			},
		}
	}
}

function applyEditToLines(lines: string[], edit: RevisionConditionalEdit): void {
	const startLine = lines[edit.startLine] ?? ""
	const endLine = lines[edit.endLine] ?? ""
	const before = startLine.slice(0, edit.startCharacter)
	const after = endLine.slice(edit.endCharacter)
	const replaced = before + edit.newText + after
	lines.splice(edit.startLine, edit.endLine - edit.startLine + 1, ...replaced.split("\n"))
}

function proposal(
	doc: FixtureDocument,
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

const AUTHORIZED = { admitted: true } as const

describe("SDT-02-C1 revision-conditional editor mutation", () => {
	it("current revision, authorized: commits exactly once on the named subject", async () => {
		const doc = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha\nbeta")
		const result = await applyRevisionConditionalEdit(
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }]),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("committed")
		expect(result.committed).toBe(true)
		expect(doc.text()).toBe("ALPHA\nbeta")
		expect(doc.editCalls).toBe(1)
		expect(doc.diskWrites).toBe(0)
	})

	it("delayed stale proposal: independent newer edit before submission prevents application", async () => {
		const doc = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha\nbeta")
		const open = proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "STALE" }])
		doc.operatorEdit(1, "beta-newer")
		const result = await applyRevisionConditionalEdit(doc.host(), open, AUTHORIZED)
		expect(result.outcome).toBe("rejected_stale")
		expect(result.committed).toBe(false)
		expect(doc.text()).toBe("alpha\nbeta-newer")
		expect(doc.editCalls).toBe(0)
	})

	it("last guarded effect boundary: version moves after capture, host rejects, newer text conserved", async () => {
		const doc = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha\nbeta")
		doc.injectConcurrentEdit(() => doc.operatorEdit(1, "beta-newer"))
		const result = await applyRevisionConditionalEdit(
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "STALE" }]),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("rejected_stale")
		expect(result.committed).toBe(false)
		expect(doc.text()).toBe("alpha\nbeta-newer")
	})

	it("reopened or replaced document: same URI and reused version cannot stand in for the prior incarnation", async () => {
		const first = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha")
		const open = proposal(first, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "STALE" }])
		const reopened = new FixtureDocument("file:///w/a.ts", "doc-2", "alpha", 1)
		const result = await applyRevisionConditionalEdit(reopened.host(), open, AUTHORIZED)
		expect(result.outcome).toBe("rejected_refused")
		expect(result.refusal).toBe("subject_mismatch")
		expect(reopened.text()).toBe("alpha")
		expect(reopened.editCalls).toBe(0)
	})

	it("scope denial and invalid edit do not reach mutation", async () => {
		const denied = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha")
		const deniedResult = await applyRevisionConditionalEdit(
			denied.host(),
			proposal(denied, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }]),
			{ admitted: false },
		)
		expect(deniedResult.outcome).toBe("rejected_refused")
		expect(deniedResult.refusal).toBe("authority_refused")
		expect(denied.editCalls).toBe(0)

		const outOfRange = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha")
		const bad = await applyRevisionConditionalEdit(
			outOfRange.host(),
			proposal(outOfRange, [{ startLine: 5, startCharacter: 0, endLine: 5, endCharacter: 1, newText: "X" }]),
			AUTHORIZED,
		)
		expect(bad.outcome).toBe("rejected_refused")
		expect(bad.refusal).toBe("proposal_invalid")
		expect(outOfRange.editCalls).toBe(0)
	})

	it("no-op valid identity edit does not manufacture a committed receipt", async () => {
		const doc = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha")
		const result = await applyRevisionConditionalEdit(
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "alpha" }]),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("no_op")
		expect(result.committed).toBe(false)
	})

	it("cancellation before dispatch does not mutate", async () => {
		const doc = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha")
		const host = { ...doc.host(), isCancelled: () => true }
		const result = await applyRevisionConditionalEdit(
			host,
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }]),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("cancelled")
		expect(doc.editCalls).toBe(0)
	})

	it("ambiguous acknowledgement is indeterminate, not success and not stale", () => {
		const outcome = classifyRevisionConditionalOutcome({
			admitted: true,
			cancelledBeforeEffect: false,
			effectDispatched: true,
			hostAccepted: false,
			contentChanged: false,
			acknowledgementAmbiguous: true,
			versionMovedAtEffect: true,
		})
		expect(outcome).toBe("indeterminate")
	})

	it("boolean failure with no version movement is not automatically labelled stale", () => {
		const outcome = classifyRevisionConditionalOutcome({
			admitted: true,
			cancelledBeforeEffect: false,
			effectDispatched: true,
			hostAccepted: false,
			contentChanged: false,
			acknowledgementAmbiguous: false,
			versionMovedAtEffect: false,
		})
		expect(outcome).toBe("rejected_unknown")
	})

	it("duplicate submission: no second automatic effect after admission refusal", async () => {
		const doc = new FixtureDocument("file:///w/a.ts", "doc-1", "alpha")
		const p = proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }])
		const first = await applyRevisionConditionalEdit(doc.host(), p, AUTHORIZED)
		expect(first.outcome).toBe("committed")
		const callsAfterFirst = doc.editCalls
		const second = await applyRevisionConditionalEdit(doc.host(), p, AUTHORIZED)
		expect(second.outcome).toBe("rejected_stale")
		expect(doc.editCalls).toBe(callsAfterFirst)
	})

	it("admission precedence is frozen", () => {
		expect(
			decideRevisionConditionalAdmission(3, {
				subjectAvailable: false,
				subjectMatches: false,
				authorityAdmitted: false,
				proposalValid: false,
				versionAtEffect: 4,
			}),
		).toEqual({ admitted: false, refusal: "subject_unavailable" })
		expect(
			decideRevisionConditionalAdmission(3, {
				subjectAvailable: true,
				subjectMatches: true,
				authorityAdmitted: true,
				proposalValid: true,
				versionAtEffect: 4,
			}),
		).toEqual({ admitted: false, refusal: "stale_revision" })
	})

	it("bounding: overlapping and oversized proposals are rejected", () => {
		const base = new FixtureDocument("file:///w/a.ts", "doc-1", "abc")
		expect(
			validateRevisionConditionalProposal(
				proposal(base, [
					{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 2, newText: "x" },
					{ startLine: 0, startCharacter: 1, endLine: 0, endCharacter: 3, newText: "y" },
				]),
				base.lineCount(),
			),
		).toEqual({ ok: false, reason: "overlapping_edits" })
		const many: RevisionConditionalEdit[] = Array.from({ length: 300 }, () => ({
			startLine: 0,
			startCharacter: 0,
			endLine: 0,
			endCharacter: 0,
			newText: "z",
		}))
		expect(validateRevisionConditionalProposal(proposal(base, many), base.lineCount())).toEqual({
			ok: false,
			reason: "too_many_edits",
		})
	})
})
