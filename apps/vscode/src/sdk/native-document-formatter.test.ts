/**
 * ACT-CLINEMM-SDT-02-C2-NATIVE-FORMATTER-PROPOSAL-AND-REVISION-CONDITIONAL-COMPOSITION-01
 *
 * Focused executable witnesses for the native single-document formatter.
 *
 * Evidence class: SYNTHETIC_REAL — the REAL production pure formatter relation,
 * the REAL guarded revision-conditional adapter and the REAL operation registry,
 * driven against controlled in-memory fixtures (a document buffer + a provider
 * stub). The native extension-host witness is NOT claimed here.
 */

import { describe, expect, it } from "vitest"
import { createFormatDocumentTool } from "./format-document-tool"
import {
	composeNativeFormatterRefusalOutcome,
	decideNativeFormatterAdmission,
	executeNativeFormatter,
	FORMAT_DOCUMENT_TOOL_NAME,
	type NativeFormatterHostDeps,
	type NativeFormatterProviderObservation,
	normalizeProviderResult,
} from "./native-document-formatter"
import {
	applyRevisionConditionalEdit,
	planIdentityKey,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	RevisionConditionalOperationRegistry,
} from "./revision-conditional-editor-mutation"

const URI = "file:///w/a.ts"
const INC = "inc-1"

/** A controlled in-memory buffer modelling the installed receiving-side guard. */
class Buf {
	version: number
	lines: string[]
	dispatch = 0
	constructor(lines: string[]) {
		this.lines = [...lines]
		this.version = 1
	}
	snapshot(): RevisionConditionalDocumentSnapshot {
		return {
			documentUri: URI,
			documentIncarnation: INC,
			version: this.version,
			lineLengths: this.lines.map((l) => l.length),
			text: this.lines.join("\n"),
			eol: "lf",
		}
	}
	host(): RevisionConditionalEditorHost {
		return {
			get subjectAvailable() {
				return true
			},
			snapshot: () => this.snapshot(),
			applyEdits: async (baseline, edits) => {
				this.dispatch += 1
				if (this.version !== baseline.version) {
					return { acknowledgement: "rejected", nativeInvoked: true }
				}
				const sorted = [...edits].sort((a, b) => b.startLine - a.startLine)
				for (const e of sorted) {
					const merged =
						this.lines[e.startLine].slice(0, e.startCharacter) +
						e.newText +
						this.lines[e.startLine].slice(e.endCharacter)
					this.lines.splice(e.startLine, 1, merged)
				}
				this.version += 1
				return { acknowledgement: "accepted", nativeInvoked: true }
			},
			isCancelled: () => false,
		}
	}
}

const EDITS: RevisionConditionalEdit[] = [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }]

function deps(
	buf: Buf,
	over: Partial<NativeFormatterHostDeps> & { providerObservation?: NativeFormatterProviderObservation } = {},
): NativeFormatterHostDeps {
	const registry = new RevisionConditionalOperationRegistry()
	const observation = over.providerObservation ?? { kind: "edits", edits: EDITS }
	const host = buf.host()
	return {
		activationEnabled: over.activationEnabled ?? (() => true),
		workspaceTrusted: over.workspaceTrusted ?? (() => true),
		isCancelled: over.isCancelled ?? (() => false),
		resolveTarget: over.resolveTarget ?? (() => ({ documentUri: URI })),
		captureBaseline: over.captureBaseline ?? (() => buf.snapshot()),
		requestProposal: over.requestProposal ?? (async () => observation),
		applyPlan:
			over.applyPlan ??
			(async (operationId, baseline, edits) =>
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
				)),
	}
}
describe("ACT-CLINEMM-SDT-02-C2 W1 identity encoding", () => {
	it("distinguishes distinct unpaired surrogates (was a UTF-8 collision)", () => {
		const a = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "\uD800" }])
		const b = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "\uD801" }])
		expect(a.key).not.toBe(b.key)
		expect(a.bounded).toBe(true)
	})
	it("preserves same-plan-same-key and astral pair distinctness", () => {
		const a = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "\uD83D\uDE00" }])
		const b = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "\uD83D\uDE00" }])
		expect(a.key).toBe(b.key)
		const c = planIdentityKey([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "x" }])
		expect(a.key).not.toBe(c.key)
	})
})

describe("ACT-CLINEMM-SDT-02-C2 W2 admission + normalization", () => {
	const baseSnapshot: RevisionConditionalDocumentSnapshot = {
		documentUri: URI,
		documentIncarnation: INC,
		version: 1,
		lineLengths: [5],
		text: "hello",
		eol: "lf",
	}
	const baseObs = { activationEnabled: true, workspaceTrusted: true, subjectAvailable: true, cancelledBeforeEffect: false }
	it("admits a valid edits observation", () => {
		const d = decideNativeFormatterAdmission({
			...baseObs,
			observation: { kind: "edits", edits: EDITS },
			baseline: baseSnapshot,
		})
		expect(d.admitted).toBe(true)
	})
	it("refuses each gate and provider-absence class (frozen precedence)", () => {
		const cases: [Partial<typeof baseObs> & { observation?: NativeFormatterProviderObservation }, string][] = [
			[{ activationEnabled: false }, "activation_disabled"],
			[{ workspaceTrusted: false }, "workspace_untrusted"],
			[{ subjectAvailable: false }, "subject_unavailable"],
			[{ cancelledBeforeEffect: true }, "cancelled"],
			[{ observation: { kind: "no_result" } }, "provider_unavailable"],
			[{ observation: { kind: "failed", reason: "x" } }, "provider_unavailable"],
			[{ observation: { kind: "cancelled" } }, "cancelled"],
			[{ observation: { kind: "no_edits" } }, "no_edits_offered"],
		]
		for (const [over, refusal] of cases) {
			const d = decideNativeFormatterAdmission({
				...baseObs,
				observation: over.observation ?? { kind: "edits", edits: EDITS },
				baseline: baseSnapshot,
				...over,
			})
			expect(d).toEqual({ admitted: false, refusal })
		}
	})
	it("refuses an invalid (out-of-bounds) proposal as proposal_invalid", () => {
		const bad: RevisionConditionalEdit[] = [{ startLine: 0, startCharacter: 6, endLine: 0, endCharacter: 6, newText: "X" }]
		const d = decideNativeFormatterAdmission({
			...baseObs,
			observation: { kind: "edits", edits: bad },
			baseline: baseSnapshot,
		})
		expect(d).toEqual({ admitted: false, refusal: "proposal_invalid" })
	})
	it("refuses a CR-bearing (EOL-changing) proposal without broadening the domain", () => {
		const bad: RevisionConditionalEdit[] = [
			{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "a\r\nb" },
		]
		const d = decideNativeFormatterAdmission({
			...baseObs,
			observation: { kind: "edits", edits: bad },
			baseline: baseSnapshot,
		})
		expect(d).toEqual({ admitted: false, refusal: "proposal_invalid" })
	})
	it("normalizes provider results distinctly", () => {
		expect(normalizeProviderResult(undefined)).toEqual({ kind: "no_result" })
		expect(normalizeProviderResult(null)).toEqual({ kind: "no_result" })
		expect(normalizeProviderResult([])).toEqual({ kind: "no_edits" })
		expect(normalizeProviderResult("nope")).toMatchObject({ kind: "failed" })
		expect(
			normalizeProviderResult([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "X" }]),
		).toMatchObject({ kind: "edits" })
		expect(
			normalizeProviderResult([{ startLine: 0.5, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "X" }]),
		).toMatchObject({ kind: "failed" })
	})
	it("maps refusals to outcomes that are never a formatted effect", () => {
		expect(composeNativeFormatterRefusalOutcome("provider_unavailable")).toBe("provider_no_result")
		expect(composeNativeFormatterRefusalOutcome("no_edits_offered")).toBe("no_edits_offered")
	})
	it("exposes the registered tool name and rejects a model-supplied provider", () => {
		expect(FORMAT_DOCUMENT_TOOL_NAME).toBe("format_document")
		const tool = createFormatDocumentTool({ run: async () => ({ operationId: "x", outcome: "no_op", expectedVersion: 1 }) })
		expect(tool.name).toBe("format_document")
		expect(tool.validateInput?.({ path: "a.ts", provider: "evil" })).toBeDefined()
		expect(tool.validateInput?.({ path: "a.ts" })).toBeUndefined()
	})
})

describe("ACT-CLINEMM-SDT-02-C2 W5 execution witnesses (SYNTHETIC_REAL)", () => {
	it("positive: composed route admits, applies once, commits; no disk save", async () => {
		const buf = new Buf(["hello", "world"])
		const result = await executeNativeFormatter(deps(buf), { operationId: "op-1", request: { path: "a.ts" } })
		expect(result.outcome).toBe("committed")
		expect(buf.dispatch).toBe(1)
		expect(buf.lines[0]).toBe("X")
		expect(buf.version).toBe(2)
	})

	it("provider no_result is not a formatted effect and dispatches nothing", async () => {
		const buf = new Buf(["hello"])
		let dispatched = 0
		const result = await executeNativeFormatter(
			deps(buf, {
				providerObservation: { kind: "no_result" },
				applyPlan: async () => {
					dispatched += 1
					throw new Error("must not dispatch")
				},
			}),
			{ operationId: "op-2", request: { path: "a.ts" } },
		)
		expect(result.outcome).toBe("provider_no_result")
		expect(dispatched).toBe(0)
		expect(buf.dispatch).toBe(0)
	})

	it("provider no_edits is distinct from no_result and dispatches nothing", async () => {
		const buf = new Buf(["hello"])
		const result = await executeNativeFormatter(deps(buf, { providerObservation: { kind: "no_edits" } }), {
			operationId: "op-3",
			request: { path: "a.ts" },
		})
		expect(result.outcome).toBe("no_edits_offered")
		expect(buf.dispatch).toBe(0)
	})

	it("stale baseline: a version that moved during the provider await is refused, newer text preserved", async () => {
		const buf = new Buf(["hello", "operator-newer"])
		const result = await executeNativeFormatter(
			deps(buf, {
				requestProposal: async () => {
					buf.version = 2 // independent operator edit during provider await
					return { kind: "edits", edits: EDITS }
				},
			}),
			{ operationId: "op-4", request: { path: "a.ts" } },
		)
		expect(result.outcome).toBe("rejected_stale")
		expect(buf.version).toBe(2)
		expect(buf.lines).toEqual(["hello", "operator-newer"])
	})

	it("activation off / untrusted / subject unavailable gate before any provider call", async () => {
		let providerCalls = 0
		const counting = (over: Partial<NativeFormatterHostDeps>) =>
			deps(new Buf(["hello"]), {
				...over,
				requestProposal: async () => {
					providerCalls += 1
					return { kind: "edits", edits: EDITS }
				},
			})
		expect(
			(
				await executeNativeFormatter(counting({ activationEnabled: () => false }), {
					operationId: "o-a",
					request: { path: "a.ts" },
				})
			).outcome,
		).toBe("activation_disabled")
		expect(
			(
				await executeNativeFormatter(counting({ workspaceTrusted: () => false }), {
					operationId: "o-b",
					request: { path: "a.ts" },
				})
			).outcome,
		).toBe("workspace_untrusted")
		expect(
			(
				await executeNativeFormatter(counting({ resolveTarget: () => undefined }), {
					operationId: "o-c",
					request: { path: "a.ts" },
				})
			).outcome,
		).toBe("subject_unavailable")
		expect(providerCalls).toBe(0)
	})

	it("cancellation before effect yields cancelled with no dispatch", async () => {
		const buf = new Buf(["hello"])
		const result = await executeNativeFormatter(deps(buf, { isCancelled: () => true }), {
			operationId: "op-5",
			request: { path: "a.ts" },
		})
		expect(result.outcome).toBe("cancelled")
		expect(buf.dispatch).toBe(0)
	})

	it("duplicate operation id replays the terminal result without a second dispatch", async () => {
		const buf = new Buf(["hello"])
		const registry = new RevisionConditionalOperationRegistry()
		const host = buf.host()
		const shared = deps(buf, {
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
		})
		// Both runs present the SAME frozen v1 baseline (as the delayed duplicate
		// would). The admission validates against that baseline and passes; the
		// registry absorbs the second submission by id + plan WITHOUT a new dispatch.
		const frozenV1 = {
			documentUri: URI,
			documentIncarnation: INC,
			version: 1,
			lineLengths: [5, 5],
			text: "hello\nworld",
			eol: "lf" as const,
		}
		const withFrozen = { ...shared, captureBaseline: () => frozenV1 }
		const first = await executeNativeFormatter(withFrozen, { operationId: "dup", request: { path: "a.ts" } })
		expect(first.outcome).toBe("committed")
		const second = await executeNativeFormatter(withFrozen, { operationId: "dup", request: { path: "a.ts" } })
		expect(second.outcome).toBe("committed")
		expect(buf.dispatch).toBe(1)
	})
})
