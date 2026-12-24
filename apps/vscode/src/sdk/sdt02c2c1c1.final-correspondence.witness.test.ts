/**
 * ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01 (Q2)
 *
 * COMPLETE 32/32 EXECUTABLE CORRESPONDENCE.
 *
 * ORACLE is consumed from the FRESHLY EXECUTED model harness output file
 * (`dafny run --target:py sdt02c2c1.correspondence-harness.dfy`), NOT from a
 * copied static array. OBSERVED rows come from the REAL production seams.
 * Evidence class: SYNTHETIC_REAL (controlled editor transport / clock).
 */
import * as fs from "node:fs"
import * as path from "node:path"
import { describe, expect, it } from "vitest"
import {
	executeNativeFormatter,
	type NativeFormatterHostDeps,
	NativeFormatterInvocationRegistry,
	type NativeFormatterProviderObservation,
} from "./native-document-formatter"
import {
	createVscodeNativeFormatterHost,
	resolveEffectiveFormattingOptions,
	strictTextFieldEdits,
} from "./native-document-formatter-vscode-host"
import { NativeFormatterApprovalGrantStore } from "./native-formatter-approval-grants"
import {
	applyRevisionConditionalEdit,
	type RevisionConditionalDocumentSnapshot,
	type RevisionConditionalEdit,
	type RevisionConditionalEditorHost,
	RevisionConditionalOperationRegistry,
} from "./revision-conditional-editor-mutation"

const ROOT = path.resolve(__dirname, "../../../..")
const REL = "apps/vscode/package.json"
const ABS = path.resolve(ROOT, REL)

const ORACLE_FILE =
	process.env.SDT02C2C1_ORACLE_FILE ??
	path.resolve(
		ROOT,
		".factory/evidence/ACT-CLINEMM-SDT-02-FINAL-BOUNDED-QUALIFICATION-CLOSURE-01/raw/q3-dafny-harness-oracle.log",
	)

const EDIT_RESULT = [{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 5 } }, newText: "FORMATTED" }]

interface FakeDoc {
	uri: { fsPath: string; scheme: string; toString(): string }
	version: number
	lineCount: number
	eol: number
	isClosed: boolean
	lineAt(line: number): { text: string }
	getText(): string
	lines: string[]
}

function makeDoc(lines: string[], fsPath = ABS): FakeDoc {
	const doc: FakeDoc = {
		uri: { fsPath, scheme: "file", toString: () => `file://${fsPath}` },
		version: 1,
		lineCount: lines.length,
		eol: 1,
		isClosed: false,
		lines: [...lines],
		lineAt(line: number) {
			return { text: doc.lines[line] ?? "" }
		},
		getText() {
			return doc.lines.join("\n")
		},
	}
	return doc
}

function makeEditor(doc: FakeDoc, options = { tabSize: 4, insertSpaces: false }) {
	let applied = 0
	const editor = {
		document: doc,
		options,
		appliedCount: () => applied,
		async edit(cb: (builder: { replace(range: unknown, text: string): void }) => void): Promise<boolean> {
			applied += 1
			const edits: Array<{
				range: { start: { line: number; character: number }; end: { line: number; character: number } }
				text: string
			}> = []
			cb({ replace: (range, text) => edits.push({ range: range as never, text }) })
			const sorted = [...edits].sort((a, b) => b.range.start.line - a.range.start.line)
			for (const e of sorted) {
				const line = doc.lines[e.range.start.line] ?? ""
				const merged = line.slice(0, e.range.start.character) + e.text + line.slice(e.range.end.character)
				doc.lines.splice(e.range.start.line, 1, merged)
			}
			doc.version += 1
			doc.lineCount = doc.lines.length
			return true
		},
	}
	return editor
}

function makeModule(editor: unknown, providerImpl?: () => Promise<unknown>, visible = true) {
	const calls: Array<{ command: string; uri: string; options: unknown }> = []
	const module = {
		Uri: { file: (fsPath: string) => ({ fsPath, scheme: "file", toString: () => `file://${fsPath}` }) },
		window: { visibleTextEditors: visible ? [editor] : [] },
		commands: {
			executeCommand: async (command: string, ...args: unknown[]) => {
				const uri = args[0] as { toString(): string }
				calls.push({ command, uri: uri.toString(), options: args[1] })
				if (providerImpl !== undefined) return await providerImpl()
				return EDIT_RESULT
			},
		},
	}
	return { providerCalls: calls, module }
}

function readOracleRows(): string[] {
	const raw = fs.readFileSync(ORACLE_FILE, "utf8")
	const rows = raw
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.startsWith("SDT02C2C1_"))
	if (rows.length === 0) throw new Error(`no oracle rows found in ${ORACLE_FILE}`)
	return rows
}

function rowKey(row: string): string {
	const parts = row.split("|")
	return `${parts[0]}|${parts[1]}`
}

interface Comparison {
	missing: string[]
	extra: string[]
	duplicate: string[]
	mismatch: Array<{ key: string; oracle: string; observed: string }>
	denominator: number
}

function compareRows(oracle: string[], observed: string[]): Comparison {
	const oracleMap = new Map<string, string>()
	for (const r of oracle) oracleMap.set(rowKey(r), r)
	const observedMap = new Map<string, string>()
	const duplicate: string[] = []
	for (const r of observed) {
		const k = rowKey(r)
		if (observedMap.has(k)) duplicate.push(k)
		observedMap.set(k, r)
	}
	const missing: string[] = []
	const mismatch: Array<{ key: string; oracle: string; observed: string }> = []
	for (const [k, o] of oracleMap) {
		const obs = observedMap.get(k)
		if (obs === undefined) missing.push(k)
		else if (obs !== o) mismatch.push({ key: k, oracle: o, observed: obs })
	}
	const extra: string[] = []
	for (const k of observedMap.keys()) if (!oracleMap.has(k)) extra.push(k)
	return { missing, extra, duplicate, mismatch, denominator: oracleMap.size }
}

const ADM_IDS = ["all-ok", "no-trusted-id", "not-approved", "activation-off", "untrusted", "subject-absent", "cancelled"] as const

/** ADM = actual pre-provider admission (provider dispatched) per gate. */
async function observeAdm(id: (typeof ADM_IDS)[number]): Promise<string> {
	const doc = makeDoc(["hello", "world"])
	const editor = makeEditor(doc)
	const grants = new NativeFormatterApprovalGrantStore()
	const visible = id !== "subject-absent"
	const { module, providerCalls } = makeModule(editor, undefined, visible)
	const activation = id !== "activation-off"
	const trust = id !== "untrusted"
	if (id !== "not-approved") grants.grant("call-1", REL)
	const trustedCallId = id === "no-trusted-id" ? undefined : "call-1"
	const host = createVscodeNativeFormatterHost({
		workspaceRoot: ROOT,
		resolveWorkspaceTrust: () => trust,
		resolveActivationEnabled: () => activation,
		isOperationApproved: (callId: string, p: string) => grants.isApproved(callId, p),
		isCancelled: () => id === "cancelled",
		registry: new RevisionConditionalOperationRegistry(),
		loadVscodeModule: () => module as never,
	})
	await host({ path: REL }, "call-1", {
		...(trustedCallId !== undefined ? { trustedCallId } : {}),
		isCancelled: () => id === "cancelled",
	})
	const admitted = providerCalls.length > 0
	return `SDT02C2C1_ADM|${id}|admitted=${admitted}`
}

const EFF_IDS = [
	"unchanged-ok",
	"version-moved",
	"activation-revoked",
	"trust-revoked",
	"cancelled",
	"deadline-exceeded",
] as const

/** EFF = actual guarded effect admission (confirmed buffer change). */
async function observeEff(id: (typeof EFF_IDS)[number]): Promise<string> {
	const doc = makeDoc(["hello", "world"])
	const editor = makeEditor(doc)
	let release!: (v: unknown) => void
	const gate = new Promise<unknown>((res) => {
		release = res
	})
	let providerEntered!: () => void
	const entered = new Promise<void>((res) => {
		providerEntered = res
	})
	const { module } = makeModule(editor, async () => {
		providerEntered()
		return await gate
	})
	const grants = new NativeFormatterApprovalGrantStore()
	grants.grant("call-1", REL)
	let activation = true
	let trust = true
	let cancelled = false
	// Deterministic monotonic clock for the deadline row only.
	let clock = 0
	const host = createVscodeNativeFormatterHost({
		workspaceRoot: ROOT,
		resolveWorkspaceTrust: () => trust,
		resolveActivationEnabled: () => activation,
		isOperationApproved: (callId: string, p: string) => grants.isApproved(callId, p),
		isCancelled: () => cancelled,
		registry: new RevisionConditionalOperationRegistry(),
		loadVscodeModule: () => module as never,
		...(id === "deadline-exceeded" ? { providerWaitMs: 1000, now: () => clock } : {}),
	})
	const pending = host({ path: REL }, "call-1", { trustedCallId: "call-1", isCancelled: () => cancelled })
	await entered
	if (id === "version-moved") doc.version += 1
	if (id === "activation-revoked") activation = false
	if (id === "trust-revoked") trust = false
	if (id === "cancelled") cancelled = true
	if (id === "deadline-exceeded") clock = 5000
	release(EDIT_RESULT)
	const result = await pending
	const effect = result.outcome === "committed" && editor.appliedCount() > 0
	return `SDT02C2C1_EFF|${id}|effect=${effect}`
}

const LURI = "file:///w/a.ts"
const LINC = "inc-1"
const LEDITS: RevisionConditionalEdit[] = [{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 5, newText: "X" }]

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
				documentUri: LURI,
				documentIncarnation: LINC,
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

const LIFE_IDS = [
	"start",
	"reserve",
	"provider",
	"provider-dup",
	"mutation",
	"mutation-dup",
	"terminal-then-provider",
	"stopped-then-provider",
] as const

async function observeLife(id: (typeof LIFE_IDS)[number]): Promise<string> {
	let provider = 0
	let mutation = 0
	let stopped = false
	const registry = new NativeFormatterInvocationRegistry()
	const buf = makeBuf(["hello", "world"])
	const guarded = new RevisionConditionalOperationRegistry()
	const host = buf.host()
	const guardedApply = async (
		operationId: string,
		baseline: RevisionConditionalDocumentSnapshot,
		edits: readonly RevisionConditionalEdit[],
	) =>
		await applyRevisionConditionalEdit(
			guarded,
			host,
			{
				operationId,
				documentUri: baseline.documentUri,
				documentIncarnation: baseline.documentIncarnation,
				expectedVersion: baseline.version,
				edits,
			},
			{ admitted: true },
		)
	const row = (terminal: boolean) =>
		`SDT02C2C1_LIFE|${id}|provider=${provider}|mutation=${mutation}|terminal=${terminal}|stopped=${stopped}`
	const baseDeps = (over: Partial<NativeFormatterHostDeps>): NativeFormatterHostDeps => ({
		activationEnabled: () => true,
		workspaceTrusted: () => true,
		isCancelled: () => false,
		resolveTarget: () => ({ documentUri: LURI }),
		captureBaseline: () => buf.snapshot(),
		requestProposal: async () => ({ kind: "edits", edits: LEDITS }),
		applyPlan: guardedApply,
		invocationRegistry: registry,
		...over,
	})

	if (id === "start") return row(registry.observeState("op-start") === "terminal")

	if (id === "reserve") {
		const r = registry.reserve("op-reserve", "key")
		if (r.kind !== "new") throw new Error(`reserve expected new, got ${r.kind}`)
		return row(registry.observeState("op-reserve") === "terminal")
	}

	if (id === "provider" || id === "provider-dup") {
		let release!: (v: NativeFormatterProviderObservation) => void
		const gate = new Promise<NativeFormatterProviderObservation>((res) => {
			release = res
		})
		let entered!: () => void
		const enteredP = new Promise<void>((res) => {
			entered = res
		})
		const deps = baseDeps({
			requestProposal: async () => {
				provider += 1
				entered()
				return await gate
			},
		})
		const first = executeNativeFormatter(deps, { operationId: "op-p", request: { path: "a.ts" } })
		await enteredP
		if (id === "provider-dup") {
			const dup = await executeNativeFormatter(deps, { operationId: "op-p", request: { path: "a.ts" } })
			if (dup.outcome !== "duplicate_pending") throw new Error(`expected duplicate_pending, got ${dup.outcome}`)
		}
		const terminal = registry.observeState("op-p") === "terminal"
		release({ kind: "edits", edits: LEDITS })
		await first
		return row(terminal)
	}
	if (id === "mutation" || id === "mutation-dup") {
		let releasePlan!: () => void
		const planGate = new Promise<void>((res) => {
			releasePlan = res
		})
		let planEntered!: () => void
		const planEnteredP = new Promise<void>((res) => {
			planEntered = res
		})
		const deps = baseDeps({
			requestProposal: async () => {
				provider += 1
				return { kind: "edits", edits: LEDITS }
			},
			applyPlan: async (operationId, baseline, edits) => {
				const r = await guardedApply(operationId, baseline, edits)
				mutation = buf.dispatch
				planEntered()
				if (id === "mutation-dup") await planGate
				return r
			},
		})
		const first = executeNativeFormatter(deps, { operationId: "op-m", request: { path: "a.ts" } })
		await planEnteredP
		if (id === "mutation-dup") {
			const dup = await executeNativeFormatter(deps, { operationId: "op-m", request: { path: "a.ts" } })
			if (dup.outcome !== "duplicate_pending") throw new Error(`expected duplicate_pending, got ${dup.outcome}`)
		}
		const terminal = registry.observeState("op-m") === "terminal"
		releasePlan()
		await first
		return row(terminal)
	}

	if (id === "terminal-then-provider") {
		const deps = baseDeps({
			captureBaseline: () => undefined,
			requestProposal: async () => {
				provider += 1
				return { kind: "edits", edits: LEDITS }
			},
		})
		await executeNativeFormatter(deps, { operationId: "op-t", request: { path: "a.ts" } })
		await executeNativeFormatter(deps, { operationId: "op-t", request: { path: "a.ts" } })
		return row(registry.observeState("op-t") === "terminal")
	}

	// stopped-then-provider
	let terminalAtStop = false
	const deps = baseDeps({
		isCancelled: () => {
			stopped = true
			terminalAtStop = registry.observeState("op-s") === "terminal"
			return true
		},
		requestProposal: async () => {
			provider += 1
			return { kind: "edits", edits: LEDITS }
		},
	})
	await executeNativeFormatter(deps, { operationId: "op-s", request: { path: "a.ts" } })
	return row(terminalAtStop)
}

function gnt(id: string, store: NativeFormatterApprovalGrantStore, call: string, p: string): string {
	return `SDT02C2C1_GNT|${id}|approved=${store.isApproved(call, p)}`
}

async function observeAll(): Promise<string[]> {
	const rows: string[] = []
	// GNT
	const store = new NativeFormatterApprovalGrantStore()
	store.grant("call-1", "a.ts")
	rows.push(gnt("exact", store, "call-1", "a.ts"))
	rows.push(gnt("no-grant", new NativeFormatterApprovalGrantStore(), "call-1", "a.ts"))
	const s2 = new NativeFormatterApprovalGrantStore()
	s2.grant("call-2", "a.ts")
	rows.push(gnt("wrong-call", s2, "call-1", "a.ts"))
	const s3 = new NativeFormatterApprovalGrantStore()
	s3.grant("call-1", "b.ts")
	rows.push(gnt("wrong-path", s3, "call-1", "a.ts"))
	rows.push(gnt("empty-call", store, "", "a.ts"))
	rows.push(gnt("empty-path", store, "call-1", ""))
	// ADM
	for (const id of ADM_IDS) rows.push(await observeAdm(id))
	// EFF
	for (const id of EFF_IDS) rows.push(await observeEff(id))
	// LIFE
	for (const id of LIFE_IDS) rows.push(await observeLife(id))
	// ING
	const ok = strictTextFieldEdits([
		{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } }, newText: "x" },
	])
	const bad = strictTextFieldEdits([{ startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "x" }])
	const huge = strictTextFieldEdits(
		Array.from({ length: 400 }, () => ({
			range: { start: { line: 0, character: 0 }, end: { line: 0, character: 0 } },
			newText: "x",
		})),
	)
	rows.push(`SDT02C2C1_ING|valid|admitted=${ok.kind === "ok"}`)
	rows.push(`SDT02C2C1_ING|malformed|admitted=${bad.kind === "ok"}`)
	rows.push(`SDT02C2C1_ING|oversized|admitted=${huge.kind === "ok"}`)
	// OPT
	const r1 = resolveEffectiveFormattingOptions({ tabSize: 4, insertSpaces: false })
	const r2 = resolveEffectiveFormattingOptions({ tabSize: 2, insertSpaces: true })
	rows.push(`SDT02C2C1_OPT|tab4-notspaces|preserved=${r1?.tabSize === 4 && r1.insertSpaces === false}`)
	rows.push(`SDT02C2C1_OPT|tab2-spaces|preserved=${r2?.tabSize === 2 && r2.insertSpaces === true}`)
	return rows
}

describe("SDT-02-C2-C1-C1 Q2 — 32/32 canonical correspondence (fresh harness oracle)", () => {
	it("observed production rows equal the freshly executed model oracle for all 32 IDs", async () => {
		const oracle = readOracleRows()
		expect(oracle.length).toBe(32)
		const observed = await observeAll()
		const cmp = compareRows(oracle, observed)
		expect(cmp.denominator).toBe(32)
		expect(cmp.missing, `missing ${JSON.stringify(cmp.missing)}`).toEqual([])
		expect(cmp.extra, `extra ${JSON.stringify(cmp.extra)}`).toEqual([])
		expect(cmp.duplicate, `duplicate ${JSON.stringify(cmp.duplicate)}`).toEqual([])
		expect(cmp.mismatch, `mismatch ${JSON.stringify(cmp.mismatch)}`).toEqual([])
	})

	it("comparator discriminates missing / duplicate / mismatch / extra rows", () => {
		const oracle = readOracleRows()
		// missing: drop one row
		const missingCmp = compareRows(oracle, oracle.slice(1))
		expect(missingCmp.missing.length).toBe(1)
		// duplicate: repeat one row
		const dupCmp = compareRows(oracle, [...oracle, oracle[0]])
		expect(dupCmp.duplicate.length).toBe(1)
		// mismatch: flip an ADM value
		const mutated = oracle.map((r) =>
			r === "SDT02C2C1_ADM|all-ok|admitted=true" ? "SDT02C2C1_ADM|all-ok|admitted=false" : r,
		)
		const mmCmp = compareRows(oracle, mutated)
		expect(mmCmp.mismatch.length).toBe(1)
		expect(mmCmp.mismatch[0].key).toBe("SDT02C2C1_ADM|all-ok")
		// extra: add an unknown row
		const extraCmp = compareRows(oracle, [...oracle, "SDT02C2C1_ADM|bogus|admitted=true"])
		expect(extraCmp.extra.length).toBe(1)
	})
})
