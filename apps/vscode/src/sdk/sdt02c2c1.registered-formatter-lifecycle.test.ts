/**
 * ACT-CLINEMM-SDT-02-C2-C1-REGISTERED-AUTHORITY-AND-FORMATTER-LIFECYCLE-CLOSURE-01
 *
 * Focused executable witnesses for the bounded source repairs (F1-F6) through
 * the REAL production seams: the pure formatter relation + the bounded
 * invocation lifecycle, the format_document tool's trusted-identity binding,
 * and the host adapter's strict ingress / effective options validators.
 *
 * Evidence class: SYNTHETIC_REAL — controlled transport/clock fixtures driving
 * the real production code, no native extension host, no GUI.
 */

import { describe, expect, it } from "vitest"
import { createFormatDocumentTool, type FormatDocumentInvocation } from "./format-document-tool"
import {
	executeNativeFormatter,
	type NativeFormatterHostDeps,
	NativeFormatterInvocationRegistry,
	type NativeFormatterProviderObservation,
} from "./native-document-formatter"
import { resolveEffectiveFormattingOptions, strictTextFieldEdits } from "./native-document-formatter-vscode-host"
import {
	applyRevisionConditionalEdit,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	RevisionConditionalOperationRegistry,
} from "./revision-conditional-editor-mutation"

const URI = "file:///w/a.ts"
const INC = "inc-1"
const EDITS: RevisionConditionalEdit[] = [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }]

interface Buf {
	version: number
	lines: string[]
	dispatch: number
	snapshot(): RevisionConditionalDocumentSnapshot
	host(): RevisionConditionalEditorHost
}

function makeBuf(lines: string[]): Buf {
	const buf: Buf = {
		version: 1,
		lines: [...lines],
		dispatch: 0,
		snapshot(): RevisionConditionalDocumentSnapshot {
			return {
				documentUri: URI,
				documentIncarnation: INC,
				version: buf.version,
				lineLengths: buf.lines.map((l) => l.length),
				text: buf.lines.join("\n"),
				eol: "lf",
			}
		},
		host(): RevisionConditionalEditorHost {
			return {
				get subjectAvailable() {
					return true
				},
				snapshot: () => buf.snapshot(),
				applyEdits: async (baseline, edits) => {
					buf.dispatch += 1
					if (buf.version !== baseline.version) {
						return { acknowledgement: "rejected", nativeInvoked: true }
					}
					const sorted = [...edits].sort((a, b) => b.startLine - a.startLine)
					for (const e of sorted) {
						const merged =
							buf.lines[e.startLine].slice(0, e.startCharacter) +
							e.newText +
							buf.lines[e.startLine].slice(e.endCharacter)
						buf.lines.splice(e.startLine, 1, merged)
					}
					buf.version += 1
					return { acknowledgement: "accepted", nativeInvoked: true }
				},
				isCancelled: () => false,
			}
		},
	}
	return buf
}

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
		...(over.now !== undefined ? { now: over.now } : {}),
		...(over.isSubjectCurrent !== undefined ? { isSubjectCurrent: over.isSubjectCurrent } : {}),
		...(over.bindingIdentity !== undefined ? { bindingIdentity: over.bindingIdentity } : {}),
		...(over.providerWaitMs !== undefined ? { providerWaitMs: over.providerWaitMs } : {}),
		...(over.invocationRegistry !== undefined ? { invocationRegistry: over.invocationRegistry } : {}),
	}
}

/** A deferred promise with explicit release handles. */
function deferred<T>() {
	let resolve!: (value: T) => void
	let reject!: (error: unknown) => void
	const promise = new Promise<T>((res, rej) => {
		resolve = res
		reject = rej
	})
	return { promise, resolve, reject }
}

describe("SDT-02-C2-C1 F2 — provider/mutation cardinality (reserve before provider)", () => {
	it("pending duplicate shares one provider dispatch and one mutation dispatch", async () => {
		const buf = makeBuf(["hello", "world"])
		const gate = deferred<NativeFormatterProviderObservation>()
		let providerCalls = 0
		const shared = new NativeFormatterInvocationRegistry()
		const base = deps(buf, {
			invocationRegistry: shared,
			requestProposal: async () => {
				providerCalls += 1
				return await gate.promise
			},
		})
		const first = executeNativeFormatter(base, { operationId: "op-dup", request: { path: "a.ts" } })
		const duplicate = executeNativeFormatter(base, { operationId: "op-dup", request: { path: "a.ts" } })
		gate.resolve({ kind: "edits", edits: EDITS })
		const [r1, r2] = await Promise.all([first, duplicate])
		expect(providerCalls).toBe(1)
		expect(buf.dispatch).toBe(1)
		expect(r2.outcome).toBe("duplicate_pending")
		expect(r1.outcome).toBe("committed")
	})

	it("terminal replay does not re-dispatch the provider", async () => {
		const buf = makeBuf(["hello", "world"])
		let providerCalls = 0
		const shared = new NativeFormatterInvocationRegistry()
		const frozenV1: RevisionConditionalDocumentSnapshot = {
			documentUri: URI,
			documentIncarnation: INC,
			version: 1,
			lineLengths: [5, 5],
			text: "hello\nworld",
			eol: "lf",
		}
		const base = deps(buf, {
			invocationRegistry: shared,
			captureBaseline: () => frozenV1,
			requestProposal: async () => {
				providerCalls += 1
				return { kind: "edits", edits: EDITS }
			},
		})
		const first = await executeNativeFormatter(base, { operationId: "op-replay", request: { path: "a.ts" } })
		expect(first.outcome).toBe("committed")
		const second = await executeNativeFormatter(base, { operationId: "op-replay", request: { path: "a.ts" } })
		expect(providerCalls).toBe(1)
		expect(buf.dispatch).toBe(1)
		expect(second.outcome).toBe("committed")
	})

	it("same id with a different binding is an operation_conflict, never a new dispatch", async () => {
		const buf = makeBuf(["hello"])
		let providerCalls = 0
		const shared = new NativeFormatterInvocationRegistry()
		const base = deps(buf, {
			invocationRegistry: shared,
			requestProposal: async () => {
				providerCalls += 1
				return { kind: "edits", edits: EDITS }
			},
		})
		const first = await executeNativeFormatter(base, { operationId: "op-conflict", request: { path: "a.ts" } })
		expect(first.outcome).toBe("committed")
		const conflict = await executeNativeFormatter(base, { operationId: "op-conflict", request: { path: "b.ts" } })
		expect(conflict.outcome).toBe("operation_conflict")
		expect(providerCalls).toBe(1)
	})

	it("distinct authorized ids progress independently within capacity", async () => {
		const shared = new NativeFormatterInvocationRegistry()
		const a = deps(makeBuf(["hello", "world"]), { invocationRegistry: shared })
		const b = deps(makeBuf(["hello", "world"]), { invocationRegistry: shared })
		const r1 = await executeNativeFormatter(a, { operationId: "op-A", request: { path: "a.ts" } })
		const r2 = await executeNativeFormatter(b, { operationId: "op-B", request: { path: "b.ts" } })
		expect(r1.outcome).toBe("committed")
		expect(r2.outcome).toBe("committed")
	})

	it("capacity is bounded and fails closed without evicting live ids", async () => {
		const shared = new NativeFormatterInvocationRegistry(2)
		const op1 = deps(makeBuf(["hello"]), { invocationRegistry: shared })
		const op2 = deps(makeBuf(["hello"]), { invocationRegistry: shared })
		const op3 = deps(makeBuf(["hello"]), { invocationRegistry: shared })
		expect((await executeNativeFormatter(op1, { operationId: "op-1", request: { path: "a.ts" } })).outcome).toBe("committed")
		expect((await executeNativeFormatter(op2, { operationId: "op-2", request: { path: "a.ts" } })).outcome).toBe("committed")
		expect((await executeNativeFormatter(op3, { operationId: "op-3", request: { path: "a.ts" } })).outcome).toBe(
			"capacity_reached",
		)
		expect(shared.size()).toBe(2)
	})
})

describe("SDT-02-C2-C1 F3 — post-await real revalidation (no pre-await literals)", () => {
	it("activation revoked while the provider is pending -> zero mutation", async () => {
		const buf = makeBuf(["hello"])
		let activation = true
		const gate = deferred<NativeFormatterProviderObservation>()
		const d = deps(buf, { activationEnabled: () => activation, requestProposal: async () => await gate.promise })
		const pending = executeNativeFormatter(d, { operationId: "op-rev-act", request: { path: "a.ts" } })
		activation = false
		gate.resolve({ kind: "edits", edits: EDITS })
		const result = await pending
		expect(result.outcome).toBe("activation_disabled")
		expect(buf.dispatch).toBe(0)
	})

	it("workspace trust revoked while the provider is pending -> zero mutation", async () => {
		const buf = makeBuf(["hello"])
		let trusted = true
		const gate = deferred<NativeFormatterProviderObservation>()
		const d = deps(buf, { workspaceTrusted: () => trusted, requestProposal: async () => await gate.promise })
		const pending = executeNativeFormatter(d, { operationId: "op-rev-trust", request: { path: "a.ts" } })
		trusted = false
		gate.resolve({ kind: "edits", edits: EDITS })
		const result = await pending
		expect(result.outcome).toBe("workspace_untrusted")
		expect(buf.dispatch).toBe(0)
	})

	it("independent authorized control still commits when nothing is revoked", async () => {
		const buf = makeBuf(["hello"])
		const gate = deferred<NativeFormatterProviderObservation>()
		const d = deps(buf, { requestProposal: async () => await gate.promise })
		const pending = executeNativeFormatter(d, { operationId: "op-control", request: { path: "a.ts" } })
		gate.resolve({ kind: "edits", edits: EDITS })
		const result = await pending
		expect(result.outcome).toBe("committed")
		expect(buf.dispatch).toBe(1)
	})
})

describe("SDT-02-C2-C1 F4 — bounded provider wait + late result absorption", () => {
	it("expires while the provider is unresolved: typed provider_timeout, no edit", async () => {
		const buf = makeBuf(["hello"])
		const gate = deferred<NativeFormatterProviderObservation>()
		const d = deps(buf, { providerWaitMs: 20, requestProposal: async () => await gate.promise })
		const result = await executeNativeFormatter(d, { operationId: "op-timeout", request: { path: "a.ts" } })
		expect(result.outcome).toBe("provider_timeout")
		expect(buf.dispatch).toBe(0)
		gate.resolve({ kind: "edits", edits: EDITS })
		await new Promise((r) => setTimeout(r, 10))
		expect(buf.dispatch).toBe(0)
	})

	it("absorbs a late rejection after timeout (no unhandled rejection)", async () => {
		const buf = makeBuf(["hello"])
		const gate = deferred<NativeFormatterProviderObservation>()
		const d = deps(buf, { providerWaitMs: 15, requestProposal: async () => await gate.promise })
		const result = await executeNativeFormatter(d, { operationId: "op-late-reject", request: { path: "a.ts" } })
		expect(result.outcome).toBe("provider_timeout")
		gate.reject(new Error("late failure"))
		await new Promise((r) => setTimeout(r, 10))
		expect(buf.dispatch).toBe(0)
	})

	it("pre-cancellation prevents the provider call and the mutation", async () => {
		const buf = makeBuf(["hello"])
		let providerCalls = 0
		const d = deps(buf, {
			isCancelled: () => true,
			requestProposal: async () => {
				providerCalls += 1
				return { kind: "edits", edits: EDITS }
			},
		})
		const result = await executeNativeFormatter(d, { operationId: "op-cancel", request: { path: "a.ts" } })
		expect(result.outcome).toBe("cancelled")
		expect(buf.dispatch).toBe(0)
	})
})

describe("SDT-02-C2-C1 F5 — strict native TextEdit ingress", () => {
	it("accepts valid nested UTF-16 coordinates", () => {
		const r = strictTextFieldEdits([
			{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } }, newText: "X" },
		])
		expect(r.kind).toBe("ok")
		if (r.kind === "ok") {
			expect(r.value).toEqual([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }])
		}
	})

	it("rejects numeric strings, null, booleans, NaN, non-integers, unsafe and negative coordinates", () => {
		const malformed: unknown[] = ["1", null, true, Number.NaN, 1.5, Number.MAX_SAFE_INTEGER + 1, -1, undefined]
		for (const bad of malformed) {
			const r = strictTextFieldEdits([
				{ range: { start: { line: bad, character: 0 }, end: { line: 0, character: 5 } }, newText: "X" },
			])
			expect(r).toEqual({ kind: "failed", reason: "malformed_provider_edit" })
		}
	})

	it("rejects nested malformed shape and flat test-shape", () => {
		expect(strictTextFieldEdits([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "X" }])).toEqual({
			kind: "failed",
			reason: "malformed_provider_edit",
		})
		expect(strictTextFieldEdits([{ range: { start: { line: 0, character: 0 } }, newText: "X" }])).toEqual({
			kind: "failed",
			reason: "malformed_provider_edit",
		})
	})

	it("caps the edit count before traversal and refuses an oversized array", () => {
		const many = Array.from({ length: 300 }, () => ({
			range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
			newText: "x",
		}))
		expect(strictTextFieldEdits(many)).toEqual({ kind: "failed", reason: "too_many_provider_edits" })
	})

	it("refuses an oversized replacement text", () => {
		const huge = "x".repeat(1_000_001)
		const r = strictTextFieldEdits([
			{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } }, newText: huge },
		])
		expect(r).toEqual({ kind: "failed", reason: "edit_text_too_large" })
	})
})

describe("SDT-02-C2-C1 F6 — effective editor options", () => {
	it("accepts a valid non-default tabSize/spaces", () => {
		expect(resolveEffectiveFormattingOptions({ tabSize: 4, insertSpaces: false })).toEqual({
			tabSize: 4,
			insertSpaces: false,
		})
	})

	it('rejects "auto" / numeric strings / out-of-range / non-boolean insertSpaces (fail closed)', () => {
		expect(resolveEffectiveFormattingOptions({ tabSize: "auto", insertSpaces: true })).toBeUndefined()
		expect(resolveEffectiveFormattingOptions({ tabSize: "4", insertSpaces: true })).toBeUndefined()
		expect(resolveEffectiveFormattingOptions({ tabSize: 0, insertSpaces: true })).toBeUndefined()
		expect(resolveEffectiveFormattingOptions({ tabSize: 65, insertSpaces: true })).toBeUndefined()
		expect(resolveEffectiveFormattingOptions({ tabSize: 4, insertSpaces: "auto" })).toBeUndefined()
		expect(resolveEffectiveFormattingOptions(undefined)).toBeUndefined()
	})
})

describe("SDT-02-C2-C1 F1 — trusted runtime operation identity binding", () => {
	it("binds the runtime toolCallId as the operation id and context.signal as cancellation", async () => {
		let seenOperationId = ""
		let seenInvocation: FormatDocumentInvocation | undefined
		const tool = createFormatDocumentTool({
			run: async (_request, operationId, invocation) => {
				seenOperationId = operationId
				seenInvocation = invocation
				return { operationId, outcome: "no_op", expectedVersion: 1 }
			},
		})
		const controller = new AbortController()
		await tool.execute({ path: "a.ts" }, {
			agentId: "agent-1",
			iteration: 1,
			toolCallId: "runtime-call-7",
			signal: controller.signal,
		} as never)
		expect(seenOperationId).toBe("runtime-call-7")
		expect(seenInvocation?.isCancelled?.()).toBe(false)
		controller.abort()
		expect(seenInvocation?.isCancelled?.()).toBe(true)
	})

	it("never accepts a model-supplied provider/options/approval (strict input contract)", () => {
		const tool = createFormatDocumentTool({
			run: async (_request, operationId) => ({ operationId, outcome: "no_op", expectedVersion: 1 }),
		})
		expect(tool.validateInput?.({ path: "a.ts", provider: "evil" })).toBeDefined()
		expect(tool.validateInput?.({ path: "a.ts", approval: true })).toBeDefined()
		expect(tool.validateInput?.({ path: "a.ts" })).toBeUndefined()
	})
})
