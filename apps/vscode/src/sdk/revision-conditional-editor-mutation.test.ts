/**
 * ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01
 *
 * Executable witnesses for the corrected revision-conditional single-document
 * editor-buffer mutation seam.
 *
 * Evidence class: SYNTHETIC_REAL — the REAL production adapter, the REAL
 * production operation-lifecycle registry and the REAL production decision
 * relation, driven against a disposable fixture that models the installed-host
 * receiving-side guard (`MainThreadTextEditor.applyEdits` rejects WITHOUT
 * applying when the model version moved from the version captured at dispatch).
 * The native extension-host witness is a SEPARATE qualification (see the ACT
 * evidence root); this suite does not claim native execution.
 */

import { describe, expect, it } from "vitest"
import {
	applyRevisionConditionalEdit,
	classifyRevisionConditionalOutcome,
	decideRevisionConditionalAdmission,
	freezeRevisionConditionalPlan,
	isPlanNoOp,
	planChangeFact,
	planIdentityKey,
	REVISION_CONDITIONAL_LIMITS,
	type RevisionConditionalBaseline,
	type RevisionConditionalDocumentEol,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	type RevisionConditionalHostDispatchResult,
	RevisionConditionalOperationRegistry,
	type RevisionConditionalProposal,
	validateRevisionConditionalProposal,
} from "./revision-conditional-editor-mutation"

/** Faithful model of one open buffer + the installed receiving-side guard. */
class Fixture {
	uri = "file:///w/a.ts"
	incarnation = "inc-1"
	version = 1
	lines: string[]
	dispatchCount = 0
	diskSaves = 0
	/** A concurrent operator edit landing between capture and the guard. */
	beforeApply: (() => void) | undefined
	/** An independent later edit landing after the acknowledgement. */
	afterAck: (() => void) | undefined
	applyThrows: Error | undefined
	applyGate: Promise<void> | undefined
	/** The fixture models the installed guard, so a rejection cause IS known. */
	exposeGuardCause = true
	/** The host-observed EOL of the fixture buffer (declared, not inferred). */
	eol: RevisionConditionalDocumentEol = "lf"

	constructor(text: string) {
		this.lines = text.split("\n")
	}

	lineLengths(): number[] {
		return this.lines.map((line) => line.length)
	}

	text(): string {
		return this.lines.join("\n")
	}

	operatorEdit(line: number, replacement: string): void {
		this.lines[line] = replacement
		this.version += 1
	}

	snapshot(): RevisionConditionalDocumentSnapshot {
		return {
			documentUri: this.uri,
			documentIncarnation: this.incarnation,
			version: this.version,
			lineLengths: this.lineLengths(),
			text: this.text(),
			eol: this.eol,
		}
	}

	host(overrides: Partial<RevisionConditionalEditorHost> = {}): RevisionConditionalEditorHost {
		return {
			subjectAvailable: true,
			snapshot: () => this.snapshot(),
			isCancelled: () => false,
			applyEdits: async (
				baseline: RevisionConditionalBaseline,
				edits: readonly RevisionConditionalEdit[],
			): Promise<RevisionConditionalHostDispatchResult> => {
				this.dispatchCount += 1
				// Extension host captures document.version synchronously at dispatch.
				const capturedVersion = this.version
				if (this.applyGate) await this.applyGate
				if (this.beforeApply) {
					const fn = this.beforeApply
					this.beforeApply = undefined
					fn()
				}
				if (this.applyThrows) throw this.applyThrows
				// Receiving-side guard: the model version must still be the captured
				// one, and the baseline must still be the frozen one.
				if (this.version !== capturedVersion || this.version !== baseline.version) {
					return this.exposeGuardCause
						? { acknowledgement: "rejected", receivingGuardRejected: true, nativeInvoked: true }
						: { acknowledgement: "rejected", nativeInvoked: true }
				}
				for (const edit of edits) {
					applyEditToLines(this.lines, edit)
				}
				this.version += 1
				if (this.afterAck) {
					const fn = this.afterAck
					this.afterAck = undefined
					fn()
				}
				return { acknowledgement: "accepted", nativeInvoked: true }
			},
			...overrides,
		}
	}
}

function applyEditToLines(lines: string[], edit: RevisionConditionalEdit): void {
	const startLine = lines[edit.startLine] ?? ""
	const endLine = lines[edit.endLine] ?? ""
	const replaced = startLine.slice(0, edit.startCharacter) + edit.newText + endLine.slice(edit.endCharacter)
	lines.splice(edit.startLine, edit.endLine - edit.startLine + 1, ...replaced.split("\n"))
}

function proposal(
	doc: Fixture,
	edits: readonly RevisionConditionalEdit[],
	expectedVersion = doc.version,
	operationId = "op-1",
): RevisionConditionalProposal {
	return {
		operationId,
		documentUri: doc.uri,
		documentIncarnation: doc.incarnation,
		expectedVersion,
		edits,
	}
}

const AUTHORIZED = { admitted: true } as const
const MUTATE_ALPHA: readonly RevisionConditionalEdit[] = [
	{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" },
]

function newRegistry(): RevisionConditionalOperationRegistry {
	return new RevisionConditionalOperationRegistry()
}

describe("SDT-02-C1-C1 — W1 temporal contract (capture / guard / acknowledgement / readback)", () => {
	it("current revision, authorized: commits exactly once on the named subject", async () => {
		const doc = new Fixture("alpha\nbeta")
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("committed")
		expect(result.committed).toBe(true)
		expect(result.dispatched).toBe(true)
		expect(result.acknowledgement).toBe("accepted")
		expect(result.versionAtDispatch).toBe(1)
		expect(doc.text()).toBe("ALPHA\nbeta")
		expect(doc.dispatchCount).toBe(1)
		expect(doc.diskSaves).toBe(0)
	})

	it("successful effect advances the version: post-version is READBACK, never the guard", async () => {
		const doc = new Fixture("alpha\nbeta")
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(doc.version).toBe(2)
		expect(result.outcome).toBe("committed")
		expect(result.laterReadback?.boundary).toBe("later_readback")
		expect(result.laterReadback?.version).toBe(2)
		expect(result.laterReadback?.textEqualsBaseline).toBe(false)
		expect(result.receivingGuardRejected).toBe(false)
	})

	it("delayed stale proposal: independent newer edit before submission prevents dispatch", async () => {
		const doc = new Fixture("alpha\nbeta")
		const open = proposal(doc, MUTATE_ALPHA)
		doc.operatorEdit(1, "beta-newer")
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), open, AUTHORIZED)
		expect(result.outcome).toBe("rejected_stale")
		expect(result.refusal).toBe("stale_revision")
		expect(result.dispatched).toBe(false)
		expect(result.committed).toBe(false)
		expect(doc.text()).toBe("alpha\nbeta-newer")
		expect(doc.dispatchCount).toBe(0)
	})

	it("last guarded effect boundary: version moves after capture, host rejects, newer text conserved", async () => {
		const doc = new Fixture("alpha\nbeta")
		doc.beforeApply = () => doc.operatorEdit(1, "beta-newer")
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("rejected_stale")
		expect(result.receivingGuardRejected).toBe(true)
		expect(result.committed).toBe(false)
		expect(doc.text()).toBe("alpha\nbeta-newer")
		expect(doc.dispatchCount).toBe(1)
	})

	it("a bare false acknowledgement is rejected_unknown, never relabelled stale by readback", async () => {
		const doc = new Fixture("alpha\nbeta")
		doc.exposeGuardCause = false
		doc.beforeApply = () => doc.operatorEdit(1, "beta-newer")
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.acknowledgement).toBe("rejected")
		expect(result.receivingGuardRejected).toBe(false)
		expect(result.outcome).toBe("rejected_unknown")
		expect(result.laterReadback?.version).toBe(2)
	})

	it("acknowledgement exception after dispatch is typed indeterminate with operation identity", async () => {
		const doc = new Fixture("alpha\nbeta")
		doc.applyThrows = new Error("host channel lost after dispatch")
		const registry = newRegistry()
		const result = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			proposal(doc, MUTATE_ALPHA, 1, "op-lost"),
			AUTHORIZED,
		)
		expect(doc.dispatchCount).toBe(1)
		expect(result.operationId).toBe("op-lost")
		expect(result.acknowledgement).toBe("ambiguous")
		expect(result.outcome).toBe("indeterminate")
		expect(result.committed).toBe(false)
		expect(registry.stateOf("op-lost")).toBe("terminal")
	})

	it("independent later readback change or reversion cannot relabel a confirmed acceptance", async () => {
		const doc = new Fixture("alpha\nbeta")
		doc.afterAck = () => {
			doc.lines[0] = "alpha"
			doc.lines[1] = "beta"
			doc.version += 1
		}
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("committed")
		expect(result.laterReadback?.textEqualsBaseline).toBe(true)
		expect(result.laterReadback?.version).toBe(3)
	})

	it("unavailable later readback cannot downgrade a confirmed acceptance", async () => {
		const doc = new Fixture("alpha\nbeta")
		const host = doc.host()
		let reads = 0
		const oneShot: RevisionConditionalEditorHost = {
			...host,
			snapshot: () => {
				reads += 1
				return reads === 1 ? doc.snapshot() : undefined
			},
		}
		const result = await applyRevisionConditionalEdit(newRegistry(), oneShot, proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("committed")
		expect(result.laterReadback).toBeUndefined()
	})

	it("a valid no-op is grounded in the validated plan/snapshot fact, not readback text", async () => {
		const doc = new Fixture("alpha")
		expect(isPlanNoOp("alpha", [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "alpha" }])).toBe(
			true,
		)
		const result = await applyRevisionConditionalEdit(
			newRegistry(),
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "alpha" }]),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("no_op")
		expect(result.committed).toBe(false)
	})

	it("cancellation before dispatch does not dispatch or mutate", async () => {
		const doc = new Fixture("alpha")
		const host = doc.host({ isCancelled: () => true })
		const result = await applyRevisionConditionalEdit(newRegistry(), host, proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("cancelled")
		expect(result.dispatched).toBe(false)
		expect(doc.dispatchCount).toBe(0)
	})

	it("pure admission precedence is frozen", () => {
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
				subjectMatches: false,
				authorityAdmitted: true,
				proposalValid: true,
				versionAtEffect: 3,
			}),
		).toEqual({ admitted: false, refusal: "subject_mismatch" })
		expect(
			decideRevisionConditionalAdmission(3, {
				subjectAvailable: true,
				subjectMatches: true,
				authorityAdmitted: false,
				proposalValid: true,
				versionAtEffect: 3,
			}),
		).toEqual({ admitted: false, refusal: "authority_refused" })
		expect(
			decideRevisionConditionalAdmission(3, {
				subjectAvailable: true,
				subjectMatches: true,
				authorityAdmitted: true,
				proposalValid: false,
				versionAtEffect: 3,
			}),
		).toEqual({ admitted: false, refusal: "proposal_invalid" })
		expect(
			decideRevisionConditionalAdmission(3, {
				subjectAvailable: true,
				subjectMatches: true,
				authorityAdmitted: true,
				proposalValid: true,
				versionAtEffect: 4,
			}),
		).toEqual({ admitted: false, refusal: "stale_revision" })
		expect(
			decideRevisionConditionalAdmission(3, {
				subjectAvailable: true,
				subjectMatches: true,
				authorityAdmitted: true,
				proposalValid: true,
				versionAtEffect: 3,
			}),
		).toEqual({ admitted: true })
	})

	it("pure classifier keeps acknowledgement, guard and no-op dimensions distinct", () => {
		expect(
			classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: false,
				dispatched: true,
				acknowledgement: "accepted",
				receivingGuardRejected: false,
				localRefusal: "none",
				planChange: "proven_change",
			}),
		).toBe("committed")
		expect(
			classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: false,
				dispatched: true,
				acknowledgement: "accepted",
				receivingGuardRejected: false,
				localRefusal: "none",
				planChange: "proven_no_change",
			}),
		).toBe("no_op")
		expect(
			classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: false,
				dispatched: true,
				acknowledgement: "rejected",
				receivingGuardRejected: true,
				localRefusal: "none",
				planChange: "proven_change",
			}),
		).toBe("rejected_stale")
		expect(
			classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: false,
				dispatched: true,
				acknowledgement: "rejected",
				receivingGuardRejected: false,
				localRefusal: "none",
				planChange: "proven_change",
			}),
		).toBe("rejected_unknown")
		expect(
			classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: false,
				dispatched: true,
				acknowledgement: "ambiguous",
				receivingGuardRejected: false,
				localRefusal: "none",
				planChange: "proven_change",
			}),
		).toBe("indeterminate")
		expect(
			classifyRevisionConditionalOutcome({
				admitted: true,
				cancelledBeforeEffect: false,
				dispatched: false,
				acknowledgement: "none",
				receivingGuardRejected: false,
				localRefusal: "none",
				planChange: "proven_change",
			}),
		).toBe("unavailable")
	})
})

describe("SDT-02-C1-C1 — W2-B operation lifecycle and dispatch cardinality", () => {
	it("duplicate submit while the first host call is pending: ONE dispatch", async () => {
		const doc = new Fixture("alpha")
		let release: () => void = () => undefined
		doc.applyGate = new Promise<void>((resolve) => {
			release = resolve
		})
		const registry = newRegistry()
		const p = proposal(doc, MUTATE_ALPHA)
		const first = applyRevisionConditionalEdit(registry, doc.host(), p, AUTHORIZED)
		expect(doc.dispatchCount).toBe(1)
		const second = applyRevisionConditionalEdit(registry, doc.host(), p, AUTHORIZED)
		release()
		const [a, b] = await Promise.all([first, second])
		expect(doc.dispatchCount).toBe(1)
		expect(registry.dispatchCountOf("op-1")).toBe(1)
		expect(a.outcome).toBe("committed")
		expect(b.outcome).toBe("committed")
		expect(b.duplicateObservation).toBe(true)
	})

	it("retry after an unacknowledged rejection with unchanged baseline cannot redispatch", async () => {
		const doc = new Fixture("alpha")
		const registry = newRegistry()
		const p = proposal(doc, MUTATE_ALPHA)
		const rejecting: RevisionConditionalEditorHost = {
			...doc.host(),
			applyEdits: async () => {
				doc.dispatchCount += 1
				return { acknowledgement: "rejected" }
			},
		}
		const first = await applyRevisionConditionalEdit(registry, rejecting, p, AUTHORIZED)
		expect(first.outcome).toBe("rejected_unknown")
		expect(doc.version).toBe(1)
		const second = await applyRevisionConditionalEdit(registry, doc.host(), p, AUTHORIZED)
		expect(doc.dispatchCount).toBe(1)
		expect(registry.dispatchCountOf("op-1")).toBe(1)
		expect(second.duplicateObservation).toBe(true)
		expect(second.outcome).toBe("rejected_unknown")
		expect(doc.text()).toBe("alpha")
	})

	it("an obsolete/reused identifier cannot reopen a retired operation", async () => {
		const doc = new Fixture("alpha")
		const registry = newRegistry()
		const first = await applyRevisionConditionalEdit(registry, doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(first.outcome).toBe("committed")
		// Same operation id, DIFFERENT baseline (version moved).
		const reused = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			proposal(doc, MUTATE_ALPHA, doc.version, "op-1"),
			AUTHORIZED,
		)
		expect(reused.outcome).toBe("rejected_refused")
		expect(reused.refusal).toBe("operation_identity_reused")
		expect(doc.dispatchCount).toBe(1)
	})

	it("independent operations remain independent", async () => {
		const doc = new Fixture("alpha")
		const registry = newRegistry()
		const a = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "A" }], 1, "op-A"),
			AUTHORIZED,
		)
		const b = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 1, newText: "B" }], 2, "op-B"),
			AUTHORIZED,
		)
		expect(a.outcome).toBe("committed")
		expect(b.outcome).toBe("committed")
		expect(doc.dispatchCount).toBe(2)
		expect(registry.dispatchCountOf("op-A")).toBe(1)
		expect(registry.dispatchCountOf("op-B")).toBe(1)
	})

	it("the registry is bounded and fails closed at capacity", async () => {
		const registry = new RevisionConditionalOperationRegistry(1)
		const doc = new Fixture("alpha")
		const first = await applyRevisionConditionalEdit(registry, doc.host(), proposal(doc, MUTATE_ALPHA, 1, "op-1"), AUTHORIZED)
		expect(first.outcome).toBe("committed")
		const second = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "B" }], 2, "op-2"),
			AUTHORIZED,
		)
		expect(second.outcome).toBe("rejected_refused")
		expect(second.refusal).toBe("operation_limit_reached")
		expect(doc.dispatchCount).toBe(1)
		expect(registry.size()).toBe(1)
	})
})

describe("SDT-02-C1-C1 — W2-C exact proposal validation against frozen line lengths", () => {
	const LENGTHS = [5, 4] // "alpha" / "beta"

	it("POSITIVE CONTROL: a plan inside the frozen line lengths is valid", () => {
		const doc = new Fixture("alpha\nbeta")
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "ALPHA" }]),
				LENGTHS,
			),
		).toEqual({ ok: true })
	})

	it("rejects a character offset beyond the actual UTF-16 line length", () => {
		const doc = new Fixture("alpha\nbeta")
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 99, newText: "X" }]),
				LENGTHS,
			),
		).toEqual({ ok: false, reason: "range_out_of_bounds" })
	})

	it("counts UTF-16 units: an astral character occupies two units", () => {
		const doc = new Fixture("alpha\nbeta")
		const lineLengths = ["a\u{1F600}b".length, 4] // 4 UTF-16 units
		expect(lineLengths[0]).toBe(4)
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 4, newText: "z" }]),
				lineLengths,
			),
		).toEqual({ ok: true })
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "z" }]),
				lineLengths,
			),
		).toEqual({ ok: false, reason: "range_out_of_bounds" })
	})

	it("rejects ambiguous equal-position insertions", () => {
		const doc = new Fixture("alpha\nbeta")
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [
					{ startLine: 1, startCharacter: 2, endLine: 1, endCharacter: 2, newText: "P" },
					{ startLine: 1, startCharacter: 2, endLine: 1, endCharacter: 2, newText: "Q" },
				]),
				LENGTHS,
			),
		).toEqual({ ok: false, reason: "ambiguous_insertion" })
	})

	it("rejects overlapping ranges", () => {
		const doc = new Fixture("alpha\nbeta")
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [
					{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 3, newText: "x" },
					{ startLine: 0, startCharacter: 2, endLine: 0, endCharacter: 5, newText: "y" },
				]),
				LENGTHS,
			),
		).toEqual({ ok: false, reason: "overlapping_edits" })
	})

	it("rejects an EOL-changing CR the host would silently normalize", () => {
		const doc = new Fixture("alpha\nbeta")
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "a\r\nb" }]),
				LENGTHS,
			),
		).toEqual({ ok: false, reason: "unsupported_eol" })
	})

	it("rejects a line index beyond the frozen document", () => {
		const doc = new Fixture("alpha\nbeta")
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 5, startCharacter: 0, endLine: 5, endCharacter: 0, newText: "X" }]),
				LENGTHS,
			),
		).toEqual({ ok: false, reason: "range_out_of_bounds" })
	})

	it("enforces the host-owned caps (preserved from C1 plus the document bound)", () => {
		const doc = new Fixture("alpha")
		const many: RevisionConditionalEdit[] = Array.from({ length: 300 }, () => ({
			startLine: 0,
			startCharacter: 0,
			endLine: 0,
			endCharacter: 0,
			newText: "z",
		}))
		expect(validateRevisionConditionalProposal(proposal(doc, many), LENGTHS)).toEqual({
			ok: false,
			reason: "too_many_edits",
		})
		expect(REVISION_CONDITIONAL_LIMITS.maxEdits).toBe(256)
		expect(REVISION_CONDITIONAL_LIMITS.maxNewTextCharsPerEdit).toBe(1_000_000)
		expect(REVISION_CONDITIONAL_LIMITS.maxTotalNewTextChars).toBe(2_000_000)
		expect(
			validateRevisionConditionalProposal(
				proposal(doc, [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 1, newText: "x".repeat(1_000_001) }]),
				LENGTHS,
			),
		).toEqual({ ok: false, reason: "edit_text_too_large" })
	})

	it("multi-edit ordering: two non-overlapping edits apply exactly once each", async () => {
		const doc = new Fixture("alpha\nbeta")
		const result = await applyRevisionConditionalEdit(
			newRegistry(),
			doc.host(),
			proposal(doc, [
				{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "A" },
				{ startLine: 1, startCharacter: 0, endLine: 1, endCharacter: 4, newText: "B" },
			]),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("committed")
		expect(doc.text()).toBe("A\nB")
		expect(doc.dispatchCount).toBe(1)
	})
})

describe("SDT-02-C1-C2 — W1 immutable plan identity bound to the operation", () => {
	it("same id + same baseline + DIFFERENT plan after a terminal outcome is an identity conflict", async () => {
		const doc = new Fixture("alpha\nbeta")
		const registry = newRegistry()
		const first = await applyRevisionConditionalEdit(registry, doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(first.outcome).toBe("committed")
		expect(doc.dispatchCount).toBe(1)

		// Same operation id, SAME frozen baseline, DIFFERENT plan.
		const second = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			{ ...proposal(doc, [{ ...MUTATE_ALPHA[0]!, newText: "BRAVO" }]), expectedVersion: first.expectedVersion },
			AUTHORIZED,
		)
		expect(second.outcome).toBe("rejected_refused")
		expect(second.refusal).toBe("operation_identity_reused")
		expect(second.duplicateObservation).toBe(false)
		expect(second.receipt).toBeUndefined()
		expect(doc.dispatchCount).toBe(1)
	})

	it("same id + same plan replay returns its own correlated result with ONE dispatch", async () => {
		const doc = new Fixture("alpha\nbeta")
		const registry = newRegistry()
		const first = await applyRevisionConditionalEdit(registry, doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		const replay = await applyRevisionConditionalEdit(
			registry,
			doc.host(),
			{ ...proposal(doc, MUTATE_ALPHA), expectedVersion: first.expectedVersion },
			AUTHORIZED,
		)
		expect(replay.outcome).toBe(first.outcome)
		expect(replay.duplicateObservation).toBe(true)
		expect(doc.dispatchCount).toBe(1)
	})

	it("same id + DIFFERENT plan while the first plan is still pending is an identity conflict", async () => {
		const doc = new Fixture("alpha\nbeta")
		let open: () => void = () => {}
		doc.applyGate = new Promise<void>((resolve) => {
			open = resolve
		})
		const registry = newRegistry()
		const pending = applyRevisionConditionalEdit(registry, doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		const conflict = applyRevisionConditionalEdit(
			registry,
			doc.host(),
			proposal(doc, [{ ...MUTATE_ALPHA[0]!, newText: "BRAVO" }]),
			AUTHORIZED,
		)
		open()
		const [settled, conflicted] = await Promise.all([pending, conflict])
		expect(settled.outcome).toBe("committed")
		expect(conflicted.outcome).toBe("rejected_refused")
		expect(conflicted.refusal).toBe("operation_identity_reused")
		expect(doc.dispatchCount).toBe(1)
	})

	it("a caller that mutates its own plan across the await cannot change the bound operation", async () => {
		const doc = new Fixture("alpha\nbeta")
		let open: () => void = () => {}
		doc.applyGate = new Promise<void>((resolve) => {
			open = resolve
		})
		const registry = newRegistry()
		const borrowed = [{ ...MUTATE_ALPHA[0]! }]
		const pending = applyRevisionConditionalEdit(registry, doc.host(), proposal(doc, borrowed), AUTHORIZED)
		// The caller rewrites its own array and edit object while the operation runs.
		borrowed[0]!.newText = "ZZZZZ"
		borrowed.push({ startLine: 1, startCharacter: 0, endLine: 1, endCharacter: 4, newText: "XXXX" })
		open()
		const settled = await pending
		expect(settled.outcome).toBe("committed")
		expect(doc.text()).toBe("ALPHA\nbeta")
		expect(doc.dispatchCount).toBe(1)
	})

	it("frozen plan identity is canonical and independent of the borrowed object", () => {
		const frozen = freezeRevisionConditionalPlan(MUTATE_ALPHA)
		expect(planIdentityKey(frozen)).toEqual(planIdentityKey([{ ...MUTATE_ALPHA[0]! }]))
		const different: readonly RevisionConditionalEdit[] = [{ ...MUTATE_ALPHA[0]!, newText: "ALPHX" }]
		expect(planIdentityKey(different).key).not.toBe(planIdentityKey(frozen).key)
		expect(planIdentityKey(frozen).bounded).toBe(true)
	})
})


describe("SDT-02-C1-C2 — W2-A local pre-native refusal is not a receiving-side guard observation", () => {
	it("a host local refusal surfaces its own typed cause with NO native invocation", async () => {
		const doc = new Fixture("alpha\nbeta")
		const registry = newRegistry()
		const localRefusingHost: RevisionConditionalEditorHost = {
			subjectAvailable: true,
			snapshot: () => doc.snapshot(),
			isCancelled: () => false,
			applyEdits: async () => ({
				acknowledgement: "rejected",
				localRefusal: "stale_before_native",
				nativeInvoked: false,
			}),
		}
		const result = await applyRevisionConditionalEdit(
			registry,
			localRefusingHost,
			proposal(doc, MUTATE_ALPHA),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("rejected_stale")
		expect(result.receivingGuardRejected).toBe(false)
		expect(result.localRefusal).toBe("stale_before_native")
		expect(result.nativeInvoked).toBe("not_invoked")
		expect(result.dispatched).toBe(true)
		expect(doc.dispatchCount).toBe(0)
	})

	it("a host that cannot observe the native invocation reports unknown, never invoked", async () => {
		const doc = new Fixture("alpha\nbeta")
		const registry = newRegistry()
		const unobservableHost: RevisionConditionalEditorHost = {
			subjectAvailable: true,
			snapshot: () => doc.snapshot(),
			isCancelled: () => false,
			applyEdits: async () => ({ acknowledgement: "accepted" }),
		}
		const result = await applyRevisionConditionalEdit(
			registry,
			unobservableHost,
			proposal(doc, MUTATE_ALPHA),
			AUTHORIZED,
		)
		expect(result.outcome).toBe("committed")
		expect(result.nativeInvoked).toBe("unknown")
	})

	it("the bare false acknowledgement stays rejected_unknown and late readback cannot supply the cause", async () => {
		const doc = new Fixture("alpha\nbeta")
		doc.exposeGuardCause = false
		doc.beforeApply = () => doc.operatorEdit(1, "beta-newer")
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("rejected_unknown")
		expect(result.receivingGuardRejected).toBe(false)
		expect(result.localRefusal).toBe("none")
		expect(result.nativeInvoked).toBe("invoked")
		// The later readback observes the CONCURRENT operator version (2); the
		// guarded rejection itself does not advance it. The readback supplies no
		// cause: the outcome stayed rejected_unknown.
		expect(result.laterReadback?.version).toBe(2)
	})

	it("pure classifier keeps the local refusal and the receiving guard distinct", () => {
		const base = {
			admitted: true,
			cancelledBeforeEffect: false,
			dispatched: true,
			acknowledgement: "rejected" as const,
			planChange: "proven_change" as const,
		}
		expect(
			classifyRevisionConditionalOutcome({ ...base, receivingGuardRejected: false, localRefusal: "stale_before_native" }),
		).toBe("rejected_stale")
		expect(
			classifyRevisionConditionalOutcome({ ...base, receivingGuardRejected: false, localRefusal: "subject_changed" }),
		).toBe("rejected_refused")
		expect(classifyRevisionConditionalOutcome({ ...base, receivingGuardRejected: true, localRefusal: "none" })).toBe(
			"rejected_stale",
		)
		expect(classifyRevisionConditionalOutcome({ ...base, receivingGuardRejected: false, localRefusal: "none" })).toBe(
			"rejected_unknown",
		)
	})
})


describe("SDT-02-C1-C2 — W2-B exact LF/CRLF plan change facts (proven / unknown)", () => {
	const identityOverNewline: readonly RevisionConditionalEdit[] = [
		{ startLine: 0, startCharacter: 0, endLine: 1, endCharacter: 4, newText: "alpha\nbeta" },
	]

	it("LF: identity plan is proven_no_change, changing plan is proven_change", () => {
		expect(planChangeFact("alpha\nbeta", "lf", identityOverNewline)).toBe("proven_no_change")
		expect(planChangeFact("alpha\nbeta", "lf", MUTATE_ALPHA)).toBe("proven_change")
		expect(isPlanNoOp("alpha\nbeta", identityOverNewline, "lf")).toBe(true)
		expect(isPlanNoOp("alpha\nbeta", MUTATE_ALPHA, "lf")).toBe(false)
	})

	it("CRLF: the host-normalized identity plan is proven_no_change (the LF-split fact was false)", () => {
		// The frozen text really uses CRLF; the host line model excludes the EOL.
		expect(planChangeFact("alpha\r\nbeta", "crlf", identityOverNewline)).toBe("proven_no_change")
		expect(planChangeFact("alpha\r\nbeta", "crlf", MUTATE_ALPHA)).toBe("proven_change")
		// The same text under the WRONG line model is what the predecessor produced.
		expect("alpha\r\nbeta".split("\n")[0]).toBe("alpha\r")
	})

	it("an unestablished EOL or a mixed document yields an explicit unknown fact", () => {
		expect(planChangeFact("alpha\nbeta", "unsupported", MUTATE_ALPHA)).toBe("unknown")
		expect(planChangeFact("alpha\r\nbeta", "lf", MUTATE_ALPHA)).toBe("unknown")
		expect(planChangeFact("alpha\r\nbeta", "crlf", identityOverNewline)).toBe("proven_no_change")
	})

	it("an unestablished plan fact is never projected to a known changing effect", async () => {
		const doc = new Fixture("alpha\nbeta")
		doc.eol = "unsupported"
		const result = await applyRevisionConditionalEdit(newRegistry(), doc.host(), proposal(doc, MUTATE_ALPHA), AUTHORIZED)
		expect(result.outcome).toBe("accepted_change_unknown")
		expect(result.committed).toBe(false)
		expect(result.acknowledgement).toBe("accepted")
	})

	it("pure classifier separates accepted+unknown from accepted+proven change", () => {
		const accepted = {
			admitted: true,
			cancelledBeforeEffect: false,
			dispatched: true,
			acknowledgement: "accepted" as const,
			receivingGuardRejected: false,
			localRefusal: "none" as const,
		}
		expect(classifyRevisionConditionalOutcome({ ...accepted, planChange: "unknown" })).toBe("accepted_change_unknown")
		expect(classifyRevisionConditionalOutcome({ ...accepted, planChange: "proven_change" })).toBe("committed")
		expect(classifyRevisionConditionalOutcome({ ...accepted, planChange: "proven_no_change" })).toBe("no_op")
	})

	it("a CRLF buffer with an identity plan resolves as no_op through the real adapter", async () => {
		const crlfDoc = {
			version: 1,
			text: "alpha\r\nbeta",
			lineLengths: [5, 4],
			dispatchCount: 0,
		}
		const host: RevisionConditionalEditorHost = {
			subjectAvailable: true,
			isCancelled: () => false,
			snapshot: () => ({
				documentUri: "file:///w/a.ts",
				documentIncarnation: "inc-1",
				version: crlfDoc.version,
				lineLengths: crlfDoc.lineLengths,
				text: crlfDoc.text,
				eol: "crlf",
			}),
			applyEdits: async () => {
				crlfDoc.dispatchCount += 1
				crlfDoc.version += 1
				return { acknowledgement: "accepted", nativeInvoked: true }
			},
		}
		const result = await applyRevisionConditionalEdit(
			newRegistry(),
			host,
			{
				operationId: "op-crlf",
				documentUri: "file:///w/a.ts",
				documentIncarnation: "inc-1",
				expectedVersion: 1,
				edits: identityOverNewline,
			},
			AUTHORIZED,
		)
		expect(result.outcome).toBe("no_op")
		expect(result.committed).toBe(false)
		expect(crlfDoc.dispatchCount).toBe(1)
	})
})

