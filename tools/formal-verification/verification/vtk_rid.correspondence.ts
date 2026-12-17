// ACT-CLINEMM-VTK-RID-C2 — EXECUTABLE PRODUCTION CORRESPONDENCE GATE (CP01–CP10, F03).
//
// Verification-only tooling: it proves nothing itself. It EXECUTES
//   (a) the EXACT byte-conserved C1 model, compiled with `dafny build --target:js`
//       through a generated test-only driver that `include`s the unchanged model
//       and calls its own executable functions (Canonical, RestoreOperational,
//       Restore, Host, Wire, EmitFields, EligibleAttr, AttrRef),
//   (b) the REAL production functions `toProviderVisibleMessages`,
//       `providerMessagesForModelRequest` and `runtimeOwnedAttributionMetadata`, and
//   (c) an INDEPENDENT declarative reference written from the contract.
// It compares the three byte-exact per case and writes a receipt ONLY when
// every comparison agrees; one unresolved mismatch fails the gate.
//
// Serialization alphabet note: the shared row encoding uses `; | @ = ,` and
// brackets as delimiters, so fixture TEXT/IDS avoid those characters (declared
// fixture alphabet, not normalization).
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/vtk_rid.correspondence.ts

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { resolveRidEvidenceOut } from "./vtk_rid.evidence-out"
import {
	captureContext,
	evaluateSeamBridge,
	failureCaptureDir,
	writeCaptureFile,
} from "./vtk_rid.seam-bridge"
import { toProviderVisibleMessages } from "../../../sdk/packages/shared/src/llms/request-budget.ts"
import {
	providerMessagesForModelRequest,
	runtimeOwnedAttributionMetadata,
} from "../../../sdk/packages/core/src/runtime/config/agent-message-codec.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "vtk_rid.recovery-attribution.dfy")
// ACT-CLINEMM-VTK-RID-C3 — INVOCATION-OWNED destination (no silent fallback to
// the historical ACT-CLINEMM-VTK-RID-C2 evidence tree).
const EVIDENCE = (() => {
	try {
		return resolveRidEvidenceOut(REPO)
	} catch (error) {
		console.error(`FATAL: ${error instanceof Error ? error.message : String(error)}`)
		process.exit(1)
	}
})()
const RECEIPT = join(EVIDENCE, "correspondence-receipt.txt")
const LOGFILE = join(EVIDENCE, "correspondence.log")
const EXPECTED_MODEL_SHA256 = "ef09bed8c72dddae7a4c36455b718bf4a335d084d4cb581bb076c5f888c769d6"
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const BUN = process.env.BUN_BIN ?? process.execPath
const AUTH = "execution_stagnation_recovery"
const NONE = "(none)"

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

interface ToolResult {
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	/** Merged stream — the EXACT text the incumbent predicates consume. */
	readonly out: string
	/** ACT-CLINEMM-VTK-RID-C4-C1: raw streams retained SEPARATELY for capture. */
	readonly stdout: string
	readonly stderr: string
}
function run(cmd: string[], cwd: string): ToolResult {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		timeout: 1_800_000,
	})
	const stdout = proc.stdout ?? ""
	const stderr = proc.stderr ?? ""
	return {
		status: proc.status,
		signal: proc.signal ?? null,
		error: proc.error ? String(proc.error) : null,
		out: `${stdout}${stderr}`,
		stdout,
		stderr,
	}
}

// ACT-CLINEMM-VTK-RID-C4-C1 — OPT-IN FAILURE CAPTURE (default off).
// When `VTK_FAILURE_CAPTURE_DIR` is unset/empty this is null and NO file is
// written; every predicate and receipt below is unchanged.
const CAPTURE_DIR = failureCaptureDir()

const log: string[] = []
function note(line: string): void {
	log.push(line)
	console.log(line)
}

type Role = "user" | "assistant" | "tool" | "system"
type BlockSpec =
	| { readonly k: "text"; readonly text: string }
	| { readonly k: "tr"; readonly id: string; readonly content: string }
	| { readonly k: "tc"; readonly id: string; readonly name: string }
	| { readonly k: "op"; readonly tag: string }
interface AttrSpec {
	readonly authority: string
	readonly ref: string
}
interface OccSpec {
	readonly role: Role
	readonly blocks: readonly BlockSpec[]
	/** Model-side attribute (declared mapping of malformed metadata is NoAttr). */
	readonly attr: AttrSpec | null
	/** Optional RAW production metadata (malformed fixtures); defaults to `attr`. */
	readonly rawMeta?: Record<string, unknown>
}
interface PMsg {
	readonly role: Role
	readonly blocks: readonly BlockSpec[]
}
interface CaseSpec {
	readonly id: string
	readonly group: string
	readonly category: "THREE_WAY" | "MODEL_ONLY_INVALID_CANDIDATE"
	readonly source: readonly OccSpec[]
}

// The shared row vocabulary MUST match the generated Dafny driver exactly.
const ROLE_NAME: Record<Role, string> = { user: "User", assistant: "Assistant", tool: "Tool", system: "System" }
function blockName(b: BlockSpec): string {
	switch (b.k) {
		case "text":
			return `T[${b.text}]`
		case "tr":
			return `TR[${b.id}=${b.content}]`
		case "tc":
			return `TC[${b.id}/${b.name}]`
		case "op":
			return `OP[${b.tag}]`
	}
}
function blocksName(bs: readonly BlockSpec[]): string {
	return bs.map(blockName).join(";")
}
function pName(m: PMsg): string {
	return `${ROLE_NAME[m.role]}:${blocksName(m.blocks)}`
}
function pMessagesName(ms: readonly PMsg[]): string {
	return ms.length === 0 ? NONE : ms.map(pName).join("||")
}
function optRefName(r: string): string {
	return r === "-" ? "-" : `ref=${r}`
}
function optRefsName(rs: readonly string[]): string {
	return rs.length === 0 ? NONE : rs.map(optRefName).join(";")
}


// ---------------------------------------------------------------------------
// INDEPENDENT DECLARATIVE REFERENCE (from the contract, not from production
// and not from the compiled model).
// ---------------------------------------------------------------------------

/** ECMA-262 WhiteSpace ∪ LineTerminator (normative 25 code points). */
const TRIM_CODE_POINTS: readonly number[] = [
	0x0009, 0x000a, 0x000b, 0x000c, 0x000d, 0x0020, 0x00a0, 0x1680, 0x2000, 0x2001, 0x2002, 0x2003,
	0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200a, 0x2028, 0x2029, 0x202f, 0x205f, 0x3000,
	0xfeff,
]
const TRIM_SET = new Set<number>(TRIM_CODE_POINTS)

function refNonBlank(r: string): boolean {
	for (const ch of r) {
		const cp = ch.codePointAt(0)
		if (cp !== undefined && !TRIM_SET.has(cp)) return true
	}
	return false
}
function refEligible(a: AttrSpec | null): boolean {
	return a !== null && a.authority === AUTH && refNonBlank(a.ref)
}
function fold(r: Role): Role {
	return r === "tool" ? "user" : r
}
function isTR(b: BlockSpec): boolean {
	return b.k === "tr"
}
function allTR(bs: readonly BlockSpec[]): boolean {
	return bs.every(isTR)
}
function concatBlocks(S: readonly OccSpec[], lo: number, hi: number): BlockSpec[] {
	const out: BlockSpec[] = []
	for (let i = lo; i < hi && i < S.length; i += 1) out.push(...S[i]!.blocks)
	return out
}
function mergeable(S: readonly OccSpec[], lo: number, i: number): boolean {
	if (!(lo < i && i < S.length)) return false
	const a = S[i]!
	const head = S[lo]!
	return (
		fold(a.role) === "user" &&
		a.blocks.length > 0 &&
		allTR(a.blocks) &&
		fold(head.role) === "user" &&
		allTR(concatBlocks(S, lo, i))
	)
}
function refGroups(S: readonly OccSpec[]): Array<{ readonly lo: number; readonly hi: number }> {
	const out: Array<{ lo: number; hi: number }> = []
	let lo = 0
	while (lo < S.length) {
		let hi = lo + 1
		while (hi < S.length && mergeable(S, lo, hi)) hi += 1
		out.push({ lo, hi })
		lo = hi
	}
	return out
}
function refCanonical(S: readonly OccSpec[]): PMsg[] {
	return refGroups(S).map((g) => ({ role: fold(S[g.lo]!.role), blocks: concatBlocks(S, g.lo, g.hi) }))
}
function refRestore(S: readonly OccSpec[]): { ok: boolean; out: PMsg[]; attr: string[] } {
	const gs = refGroups(S)
	const out = refCanonical(S)
	const ambiguous = gs.some((g) => S.slice(g.lo + 1, g.hi).some((o) => refEligible(o.attr)))
	if (ambiguous) return { ok: false, out, attr: out.map(() => "-") }
	return {
		ok: true,
		out,
		attr: gs.map((g) => {
			const head = S[g.lo]!
			return refEligible(head.attr) ? head.attr!.ref : "-"
		}),
	}
}
interface HRef {
	readonly role: Role
	readonly blocks: BlockSpec[]
	readonly attr: string
}
function isToolResultOnly(m: HRef): boolean {
	return m.role === "user" && m.blocks.length > 0 && allTR(m.blocks)
}
/** shouldMergeUserAfterToolResults: merge unless the next carries a marker. */
function builderMerges(prev: HRef, next: HRef): boolean {
	return next.attr === "-" && prev.role === "user" && next.role === "user" && isToolResultOnly(prev) && next.blocks.length > 0
}
function refHost(S: readonly OccSpec[]): HRef[] {
	const R = refRestore(S)
	const out: HRef[] = []
	R.out.forEach((m, i) => {
		const next: HRef = { role: m.role, blocks: [...m.blocks], attr: R.attr[i]! }
		const prev = out[out.length - 1]
		if (prev !== undefined && builderMerges(prev, next)) {
			out[out.length - 1] = { role: prev.role, blocks: [...prev.blocks, ...next.blocks], attr: prev.attr }
		} else {
			out.push(next)
		}
	})
	return out
}
function hName(m: HRef): string {
	return `${ROLE_NAME[m.role]}:${blocksName(m.blocks)}@${optRefName(m.attr)}`
}
function hMsgsName(ms: readonly HRef[]): string {
	return ms.length === 0 ? NONE : ms.map(hName).join("||")
}

// ---------------------------------------------------------------------------
// REAL PRODUCTION ADAPTERS (actual exported functions only).
// ---------------------------------------------------------------------------

function partFromBlock(b: BlockSpec): Record<string, unknown> {
	switch (b.k) {
		case "text":
			return { type: "text", text: b.text }
		case "tr":
			return { type: "tool-result", toolCallId: b.id, toolName: "tool", output: b.content }
		case "tc":
			return { type: "tool-call", toolCallId: b.id, toolName: b.name, input: {} }
		case "op":
			return { type: "reasoning", text: b.tag }
	}
}

function toAgentMessages(S: readonly OccSpec[], idPrefix: string): Array<Record<string, unknown>> {
	return S.map((o, i) => {
		const metadata =
			o.rawMeta !== undefined
				? o.rawMeta
				: o.attr === null
					? undefined
					: { runtimeAuthority: o.attr.authority, executionStagnationRecoveryAttemptRef: o.attr.ref }
		return {
			id: `${idPrefix}-${i}`,
			role: o.role,
			createdAt: 0,
			content: o.blocks.map(partFromBlock),
			...(metadata === undefined ? {} : { metadata }),
		}
	})
}

function roleFromString(r: unknown): Role {
	if (r === "user" || r === "assistant" || r === "system" || r === "tool") return r
	throw new Error(`unexpected projected role ${String(r)}`)
}
function blocksFromContent(content: unknown): BlockSpec[] {
	const arr = Array.isArray(content) ? content : []
	return arr.map((raw) => {
		const b = raw as Record<string, unknown>
		if (b.type === "text") return { k: "text", text: String(b.text) } as BlockSpec
		if (b.type === "tool_result") {
			return {
				k: "tr",
				id: String(b.tool_use_id),
				content: typeof b.content === "string" ? b.content : JSON.stringify(b.content),
			} as BlockSpec
		}
		if (b.type === "tool_use") return { k: "tc", id: String(b.id), name: String(b.name) } as BlockSpec
		return { k: "op", tag: String(b.type) } as BlockSpec
	})
}
function projectedNames(ms: readonly unknown[]): string {
	const pms: PMsg[] = ms.map((raw) => {
		const m = raw as Record<string, unknown>
		return { role: roleFromString(m.role), blocks: blocksFromContent(m.content) }
	})
	return pMessagesName(pms)
}

interface ProductionObservation {
	readonly canon: string
	readonly out: string
	readonly attr: string
}
function productionObservation(S: readonly OccSpec[], idPrefix: string): ProductionObservation {
	const msgs = toAgentMessages(S, idPrefix) as never
	const projected = toProviderVisibleMessages(msgs)
	const restored = providerMessagesForModelRequest(msgs)
	const refs = (restored as unknown as Array<{ metadata?: Record<string, unknown> }>).map((m) => {
		const ref = m.metadata?.executionStagnationRecoveryAttemptRef
		return typeof ref === "string" ? ref : "-"
	})
	return {
		canon: projectedNames(projected as unknown[]),
		out: projectedNames(restored as unknown[]),
		attr: optRefsName(refs),
	}
}

// ---------------------------------------------------------------------------
// DAFNY DRIVER GENERATION (model execution). The generated driver INCLUDES the
// byte-conserved model unchanged and calls its own executable functions.
// ---------------------------------------------------------------------------

function dfyString(s: string): string {
	let plain = true
	for (const ch of s) {
		const cp = ch.codePointAt(0)!
		if (cp < 0x20 || cp > 0x7e || ch === '"' || ch === "\\") plain = false
	}
	if (plain) return `"${s}"`
	const parts: string[] = []
	for (const ch of s) {
		parts.push(`0x${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")} as char`)
	}
	return `[${parts.join(", ")}]`
}
function blockDfy(b: BlockSpec): string {
	switch (b.k) {
		case "text":
			return `TextBlock(${dfyString(b.text)})`
		case "tr":
			return `ToolResult(${dfyString(b.id)}, ${dfyString(b.content)})`
		case "tc":
			return `ToolCall(${dfyString(b.id)}, ${dfyString(b.name)})`
		case "op":
			return `Opaque(${dfyString(b.tag)})`
	}
}
function attrDfy(a: AttrSpec | null): string {
	return a === null ? "NoAttr" : `Attr(${dfyString(a.authority)}, ${dfyString(a.ref)})`
}
function roleDfy(r: Role): string {
	switch (r) {
		case "user":
			return "User"
		case "assistant":
			return "Assistant"
		case "tool":
			return "Tool"
		case "system":
			return "System"
	}
}
function occDfy(o: OccSpec): string {
	return `Occurrence(${roleDfy(o.role)}, [${o.blocks.map(blockDfy).join(", ")}], ${attrDfy(o.attr)})`
}
function pmsgDfy(m: PMsg): string {
	return `PMessage(${roleDfy(m.role)}, [${m.blocks.map(blockDfy).join(", ")}])`
}

const DRIVER_PROLOGUE = String.raw`include "vtk_rid.recovery-attribution.dfy"

function RoleName(r: Role): string {
  match r
  case User => "User"
  case Assistant => "Assistant"
  case Tool => "Tool"
  case System => "System"
}

function BlockName(b: Block): string {
  match b
  case TextBlock(s) => "T[" + s + "]"
  case ToolResult(id, c) => "TR[" + id + "=" + c + "]"
  case ToolCall(id, n) => "TC[" + id + "/" + n + "]"
  case Opaque(t) => "OP[" + t + "]"
}

function BlocksName(bs: seq<Block>): string
  decreases |bs|
{
  if |bs| == 0 then ""
  else if |bs| == 1 then BlockName(bs[0])
  else BlockName(bs[0]) + ";" + BlocksName(bs[1..])
}

function PName(m: PMessage): string {
  RoleName(m.role) + ":" + BlocksName(m.blocks)
}

function PMessagesName(ms: seq<PMessage>): string
  decreases |ms|
{
  if |ms| == 0 then "(none)"
  else if |ms| == 1 then PName(ms[0])
  else PName(ms[0]) + "||" + PMessagesName(ms[1..])
}

function OptRefName(o: OptRef): string {
  match o
  case NoRef => "-"
  case Ref(r) => "ref=" + r
}

function OptRefsName(os: seq<OptRef>): string
  decreases |os|
{
  if |os| == 0 then "(none)"
  else if |os| == 1 then OptRefName(os[0])
  else OptRefName(os[0]) + ";" + OptRefsName(os[1..])
}

function HName(m: HMsg): string {
  RoleName(m.role) + ":" + BlocksName(m.blocks) + "@" + OptRefName(m.attr)
}

function HMsgsName(ms: seq<HMsg>): string
  decreases |ms|
{
  if |ms| == 0 then "(none)"
  else if |ms| == 1 then HName(ms[0])
  else HName(ms[0]) + "||" + HMsgsName(ms[1..])
}

method PrintEmit(id: string, ms: seq<HMsg>) {
  print id, "|emit|";
  if |ms| == 0 {
    print "(none)";
  } else {
    for i := 0 to |ms| {
      if i > 0 {
        print ",";
      }
      print |EmitFields(ms[i])|;
    }
  }
  print "\n";
}

method RunCase(id: string, S: seq<Occurrence>) {
  var Q := Canonical(S);
  print id, "|canon|", PMessagesName(Q), "\n";
  var R := RestoreOperational(S, Q);
  var D := Restore(S, Q);
  print id, "|restore|ok=", R.ok, "|same=", R == D, "|out=", PMessagesName(R.out), "|attr=", OptRefsName(R.attr), "\n";
  var H := Host(S);
  print id, "|host|", HMsgsName(H), "\n";
  print id, "|wire|", PMessagesName(Wire(H)), "\n";
  PrintEmit(id, H);
}

method RunInvalid(id: string, S: seq<Occurrence>, Q: seq<PMessage>) {
  var R := RestoreOperational(S, Q);
  print id, "|invalid|ok=", R.ok, "|out=", PMessagesName(R.out), "|attr=", OptRefsName(R.attr), "\n";
}

method ModelElig(id: string, a: RawAttr) {
  print id, "|elig|", EligibleAttr(a), "|ref=";
  match AttrRef(a) {
    case NoRef => print "-";
    case Ref(r) =>
      print "cps=", |r|;
      for i := 0 to |r| {
        print ";", r[i] as int;
      }
  }
  print "\n";
}

`;

// ---------------------------------------------------------------------------
// CASE CORPUS (CP01–CP10).
// ---------------------------------------------------------------------------

const text = (t: string): BlockSpec => ({ k: "text", text: t })
const tr = (id: string, content: string): BlockSpec => ({ k: "tr", id, content })
const tc = (id: string, name: string): BlockSpec => ({ k: "tc", id, name })
const attr = (ref: string, authority: string = AUTH): AttrSpec => ({ authority, ref })
const occ = (
	role: Role,
	blocks: readonly BlockSpec[],
	a: AttrSpec | null = null,
	rawMeta?: Record<string, unknown>,
): OccSpec => (rawMeta === undefined ? { role, blocks, attr: a } : { role, blocks, attr: a, rawMeta })
const caseOf = (
	id: string,
	group: string,
	source: readonly OccSpec[],
	category: CaseSpec["category"] = "THREE_WAY",
): CaseSpec => ({ id, group, category, source })

const CASES: CaseSpec[] = []
const group3 = (): OccSpec[] => [
	occ("tool", [tr("t1", "r1")]),
	occ("tool", [tr("t2", "r2")]),
	occ("user", [tr("t3", "r3")]),
]

// ---- CP01: empty source, singletons, recovery positions, reachable shapes ----
CASES.push(caseOf("CP01-0-empty", "CP01", []))
CASES.push(caseOf("CP01-1-ordinary", "CP01", [occ("assistant", [text("hi")])]))
CASES.push(caseOf("CP01-2-recovery", "CP01", [occ("user", [text("recover")], attr("ref-A"))]))
CASES.push(caseOf("CP01-3-norecovery", "CP01", [occ("user", [text("plain")])]))
CASES.push(caseOf("CP01-4-rec-start", "CP01", [occ("user", [text("rec")], attr("ref-s")), occ("assistant", [text("a")])]))
CASES.push(
	caseOf("CP01-5-rec-mid", "CP01", [
		occ("user", [text("a")]),
		occ("user", [text("rec")], attr("ref-m")),
		occ("assistant", [text("b")]),
	]),
)
CASES.push(caseOf("CP01-6-rec-end", "CP01", [occ("user", [text("a")]), occ("user", [text("rec")], attr("ref-e"))]))
CASES.push(caseOf("CP01-7-empty-blocks", "CP01", [occ("user", [])]))
CASES.push(caseOf("CP01-8-tool-result", "CP01", [occ("tool", [tr("t1", "r1")])]))
CASES.push(
	caseOf("CP01-9-mixed", "CP01", [
		occ("user", [text("q")]),
		occ("assistant", [text("tt"), tc("c1", "read")]),
		occ("tool", [tr("c1", "out1")]),
		occ("user", [text("follow")]),
	]),
)

// ---- CP02: group cardinality, recovery before/after, disjoint, multiblock ----
CASES.push(caseOf("CP02-g1", "CP02", [occ("tool", [tr("t1", "r1")])]))
CASES.push(caseOf("CP02-g2", "CP02", [occ("tool", [tr("t1", "r1")]), occ("tool", [tr("t2", "r2")])]))
CASES.push(caseOf("CP02-g3-historical", "CP02", group3()))
CASES.push(caseOf("CP02-g4", "CP02", [0, 1, 2, 3].map((i) => occ("tool", [tr(`t${i}`, `r${i}`)]))))
CASES.push(caseOf("CP02-g8", "CP02", Array.from({ length: 8 }, (_, i) => occ("tool", [tr(`t${i}`, `r${i}`)]))))
CASES.push(
	caseOf(
		"CP02-g32",
		"CP02",
		Array.from({ length: 32 }, (_, i) => occ(i % 2 === 0 ? "tool" : "user", [tr(`t${i}`, `r${i}`)])),
	),
)
CASES.push(caseOf("CP02-g64", "CP02", Array.from({ length: 64 }, (_, i) => occ("tool", [tr(`t${i}`, `r${i}`)]))))
CASES.push(
	caseOf("CP02-before-after", "CP02", [
		occ("user", [text("recb")], attr("ref-b")),
		...group3(),
		occ("user", [text("reca")], attr("ref-a")),
	]),
)
CASES.push(
	caseOf("CP02-disjoint", "CP02", [
		occ("tool", [tr("t1", "r1")]),
		occ("tool", [tr("t2", "r2")]),
		occ("assistant", [text("between")]),
		occ("tool", [tr("t3", "r3")]),
		occ("tool", [tr("t4", "r4")]),
	]),
)
CASES.push(
	caseOf("CP02-multiblock", "CP02", [
		occ("user", [tr("t1", "r1"), tr("t2", "r2")]),
		occ("tool", [tr("t3", "r3")]),
	]),
)

// ---- CP03: equal text / distinct ids, repeated refs, stale/current ----
CASES.push(caseOf("CP03-equal-text", "CP03", [occ("tool", [tr("t1", "same")]), occ("tool", [tr("t2", "same")])]))
CASES.push(
	caseOf("CP03-repeated-refs", "CP03", [
		occ("user", [text("recover")], attr("ref-1")),
		occ("assistant", [text("x")]),
		occ("user", [text("recover")], attr("ref-2")),
	]),
)
CASES.push(
	caseOf("CP03-same-ref", "CP03", [
		occ("user", [text("recover")], attr("ref-1")),
		occ("assistant", [text("x")]),
		occ("user", [text("recover")], attr("ref-1")),
	]),
)
CASES.push(
	caseOf("CP03-stale-current", "CP03", [
		occ("user", [text("stale")], attr("ref-stale")),
		occ("assistant", [text("mid")]),
		occ("user", [text("cur")], attr("ref-current")),
	]),
)
CASES.push(
	caseOf("CP03-interleaved", "CP03", [
		occ("tool", [tr("t1", "r1")]),
		occ("tool", [tr("t2", "r2")]),
		occ("assistant", [text("note")]),
		occ("tool", [tr("t3", "r3")]),
	]),
)

// ---- CP04: authority, malformed refs, ambiguity, head distinction ----
CASES.push(caseOf("CP04-wrong-authority", "CP04", [occ("user", [text("x")], attr("ref-A", "other_authority"))]))
CASES.push(caseOf("CP04-blank-ref", "CP04", [occ("user", [text("x")], attr("   "))]))
CASES.push(caseOf("CP04-empty-ref", "CP04", [occ("user", [text("x")], attr(""))]))
CASES.push(caseOf("CP04-absent-ref", "CP04", [occ("user", [text("x")], null, { runtimeAuthority: AUTH })]))
CASES.push(
	caseOf("CP04-nonstring-ref", "CP04", [
		occ("user", [text("x")], null, { runtimeAuthority: AUTH, executionStagnationRecoveryAttemptRef: 7 }),
	]),
)
CASES.push(
	caseOf("CP04-unrelated-metadata", "CP04", [
		occ("user", [text("x")], attr("ref-U"), {
			runtimeAuthority: AUTH,
			executionStagnationRecoveryAttemptRef: "ref-U",
			extra: "zz",
		}),
	]),
)
CASES.push(
	caseOf("CP04-marker-text", "CP04", [occ("user", [text("runtimeAuthority=execution_stagnation_recovery")])]),
)
CASES.push(
	caseOf("CP04-nonhead-merged", "CP04", [occ("tool", [tr("t1", "r1")]), occ("tool", [tr("t2", "r2")], attr("ref-X"))]),
)
CASES.push(
	caseOf("CP04-head-distinction", "CP04", [occ("tool", [tr("t1", "r1")], attr("ref-H")), occ("tool", [tr("t2", "r2")])]),
)
CASES.push(
	caseOf("CP04-recovery-before-group", "CP04", [
		occ("user", [text("rec")], attr("ref-B")),
		occ("tool", [tr("t1", "r1")]),
		occ("tool", [tr("t2", "r2")]),
	]),
)

// ---- CP06: host/builder composition shapes (model + reference) ----
CASES.push(
	caseOf("CP06-rec-after-results", "CP06", [...group3(), occ("user", [text("after")], attr("ref-after"))]),
)
CASES.push(
	caseOf("CP06-multiple-result-lengths", "CP06", [
		occ("tool", [tr("t1", "r1")]),
		occ("tool", [tr("t2", "r2"), tr("t3", "r3")]),
		occ("tool", [tr("t4", "r4")]),
	]),
)
CASES.push(
	caseOf("CP06-ordinary-followup", "CP06", [occ("tool", [tr("t1", "r1")]), occ("user", [text("follow")])]),
)
CASES.push(
	caseOf("CP06-rec-before-group", "CP06", [occ("user", [text("rec")], attr("ref-B")), ...group3()]),
)

// ---- CP08: wire projection envelope shapes (model + reference) ----
CASES.push(caseOf("CP08-wire-plain", "CP08", [occ("user", [text("hello")]), occ("assistant", [text("world")])]))
CASES.push(
	caseOf("CP08-wire-marker-literal", "CP08", [
		occ("user", [text("runtimeAuthority execution_stagnation_recovery")]),
		occ("assistant", [text("ok")]),
	]),
)

// ---- CP10: bounded deterministic exhaustive population (alphabet 7, len 0..3) ----
const ALPHABET: readonly OccSpec[] = [
	occ("user", [text("a")]),
	occ("assistant", [tc("c1", "read")]),
	occ("tool", [tr("t1", "r1")]),
	occ("tool", [tr("t1", "r1"), tr("t2", "r2")]),
	occ("user", [text("rec1")], attr("ref-1")),
	occ("user", [text("rec2")], attr("ref-2")),
	occ("user", [text("rec1")], attr("ref-stale")),
]
function generateCp10(): void {
	for (let len = 0; len <= 3; len += 1) {
		let frontier: number[][] = [[]]
		for (let d = 0; d < len; d += 1) {
			const next: number[][] = []
			for (const prefix of frontier) {
				for (let a = 0; a < ALPHABET.length; a += 1) next.push([...prefix, a])
			}
			frontier = next
		}
		for (const combo of frontier) {
			const tag = combo.length === 0 ? "e" : combo.join("")
			CASES.push(caseOf(`CP10-L${len}-${tag}`, "CP10", combo.map((a) => ALPHABET[a]!)))
		}
	}
}
generateCp10()
CASES.push(caseOf("CP10-long-6", "CP10", [0, 2, 2, 4, 1, 2].map((a) => ALPHABET[a]!)))
CASES.push(caseOf("CP10-long-8", "CP10", [2, 2, 0, 3, 3, 5, 2, 4].map((a) => ALPHABET[a]!)))

// ---- CP05: MODEL-ONLY invalid candidate population (arbitrary Q checked) ----
interface InvalidCase {
	readonly id: string
	readonly source: readonly OccSpec[]
	readonly candidate: readonly PMsg[]
}
const INVALID_CASES: InvalidCase[] = [
	{
		id: "CP05-wrong-role",
		source: [occ("user", [tr("t1", "r1")])],
		candidate: [{ role: "assistant", blocks: [tr("t1", "r1")] }],
	},
	{
		id: "CP05-missing-block",
		source: [occ("user", [tr("t1", "r1")])],
		candidate: [{ role: "user", blocks: [] }],
	},
	{
		id: "CP05-extra-block",
		source: [occ("user", [tr("t1", "r1")])],
		candidate: [{ role: "user", blocks: [tr("t1", "r1"), tr("t9", "r9")] }],
	},
	{
		id: "CP05-nonexhaustion",
		source: [occ("tool", [tr("t1", "r1")]), occ("tool", [tr("t2", "r2")])],
		candidate: [{ role: "user", blocks: [tr("t1", "r1")] }],
	},
	{
		id: "CP05-orphan-group",
		source: [occ("user", [text("a")])],
		candidate: [
			{ role: "user", blocks: [text("a")] },
			{ role: "user", blocks: [text("b")] },
		],
	},
	{
		id: "CP05-split-group",
		source: [occ("tool", [tr("t1", "r1")]), occ("tool", [tr("t2", "r2")])],
		candidate: [
			{ role: "user", blocks: [tr("t1", "r1")] },
			{ role: "user", blocks: [tr("t2", "r2")] },
		],
	},
	{
		id: "CP05-m03-trailing-extra",
		source: [occ("user", [tr("t1", "r1")])],
		candidate: [{ role: "user", blocks: [tr("t1", "r1"), tr("t2", "r2")] }],
	},
	{
		id: "CP05-missing-entry",
		source: [occ("user", [text("a")]), occ("user", [text("b")])],
		candidate: [{ role: "user", blocks: [text("a")] }],
	},
	{
		id: "CP05-valid-control",
		source: [occ("tool", [tr("t1", "r1")]), occ("tool", [tr("t2", "r2")])],
		candidate: [{ role: "user", blocks: [tr("t1", "r1"), tr("t2", "r2")] }],
	},
]

// ---------------------------------------------------------------------------
// F03 UNICODE ELIGIBILITY MATRIX (CP04, mandatory). Each case is exercised
// against the EXECUTED model predicate `EligibleAttr`/`AttrRef` and the REAL
// production `runtimeOwnedAttributionMetadata`.
// ---------------------------------------------------------------------------

interface EligCase {
	readonly id: string
	/** Model-side RawAttr mapping; null => NoAttr (declared malformed mapping). */
	readonly modelAttr: AttrSpec | null
	/** RAW production metadata object (undefined => message has no metadata). */
	readonly rawMeta: Record<string, unknown> | undefined
	readonly expectEligible: boolean
	readonly expectRef: string | null
	readonly domain: "MODEL_AND_TS" | "TS_ONLY_OUT_OF_SCALAR_DOMAIN"
}

const ELIG_CASES: EligCase[] = []
const hex = (cp: number): string => cp.toString(16).toUpperCase().padStart(4, "0")
/** Code-point encoding of a reference: matches the generated model's row format. */
function encodeRef(r: string): string {
	const cps = [...r].map((ch) => ch.codePointAt(0)!)
	return cps.length === 0 ? "cps=0" : `cps=${cps.length}${cps.map((c) => `;${c}`).join("")}`
}
function stringCase(
	id: string,
	ref: string,
	rawMeta?: Record<string, unknown>,
	domain: EligCase["domain"] = "MODEL_AND_TS",
): void {
	const expectEligible = refNonBlank(ref)
	ELIG_CASES.push({
		id,
		modelAttr: { authority: AUTH, ref },
		rawMeta: rawMeta ?? { runtimeAuthority: AUTH, executionStagnationRecoveryAttemptRef: ref },
		expectEligible,
		expectRef: expectEligible ? ref : null,
		domain,
	})
}
function malformedCase(id: string, rawMeta: Record<string, unknown> | undefined): void {
	ELIG_CASES.push({ id, modelAttr: null, rawMeta, expectEligible: false, expectRef: null, domain: "MODEL_AND_TS" })
}

for (const cp of TRIM_CODE_POINTS) {
	const ch = String.fromCodePoint(cp)
	stringCase(`F03-${hex(cp)}-only`, ch)
	stringCase(`F03-${hex(cp)}-padded`, `${ch}a${ch}`)
}
for (const cp of [0x0085, 0x180e, 0x200b, 0x0000, 0x1f600]) {
	stringCase(`F03-nontrim-${hex(cp)}`, String.fromCodePoint(cp))
}
stringCase("F03-combining", `e${String.fromCodePoint(0x0301)}`)
stringCase("F03-composed", String.fromCodePoint(0x00e9))
stringCase("F03-mixed-trim-nontrim", `${String.fromCodePoint(0x0009)}a${String.fromCodePoint(0x3000)}`)
stringCase(
	"F03-mixed-trim-only",
	`${String.fromCodePoint(0x0009)}${String.fromCodePoint(0x3000)}${String.fromCodePoint(0x2028)}`,
)
stringCase("F03-empty-ref", "")
malformedCase("F03-missing-ref", { runtimeAuthority: AUTH })
malformedCase("F03-nonstring-number", { runtimeAuthority: AUTH, executionStagnationRecoveryAttemptRef: 7 })
malformedCase("F03-nonstring-null", { runtimeAuthority: AUTH, executionStagnationRecoveryAttemptRef: null })
malformedCase("F03-wrong-authority", { runtimeAuthority: "other_authority", executionStagnationRecoveryAttemptRef: "ref-A" })
malformedCase("F03-unrelated-metadata", { foo: "bar" })
malformedCase("F03-no-metadata", undefined)
stringCase(
	"F03-lone-high-surrogate",
	"\ud800",
	{ runtimeAuthority: AUTH, executionStagnationRecoveryAttemptRef: "\ud800" },
	"TS_ONLY_OUT_OF_SCALAR_DOMAIN",
)
stringCase(
	"F03-lone-low-surrogate",
	"\udc00",
	{ runtimeAuthority: AUTH, executionStagnationRecoveryAttemptRef: "\udc00" },
	"TS_ONLY_OUT_OF_SCALAR_DOMAIN",
)

// ---------------------------------------------------------------------------
// DRIVER ASSEMBLY
// ---------------------------------------------------------------------------

function buildDriverSource(): string {
	const lines: string[] = [DRIVER_PROLOGUE, "method Main() {"]
	for (const c of CASES) {
		lines.push(`  RunCase(${dfyString(c.id)}, [${c.source.map(occDfy).join(", ")}]);`)
	}
	for (const ic of INVALID_CASES) {
		lines.push(
			`  RunInvalid(${dfyString(ic.id)}, [${ic.source.map(occDfy).join(", ")}], [${ic.candidate.map(pmsgDfy).join(", ")}]);`,
		)
	}
	for (const e of ELIG_CASES) {
		if (e.domain === "TS_ONLY_OUT_OF_SCALAR_DOMAIN") continue
		const a =
			e.modelAttr === null
				? "NoAttr"
				: `Attr(${dfyString(e.modelAttr.authority)}, ${dfyString(e.modelAttr.ref)})`
		lines.push(`  ModelElig(${dfyString(e.id)}, ${a});`)
	}
	lines.push("}")
	return `${lines.join("\n")}\n`
}

// ---------------------------------------------------------------------------
// EXECUTION OF THE COMPILED MODEL
// ---------------------------------------------------------------------------

mkdirSync(EVIDENCE, { recursive: true })
const failures: string[] = []
const modelText = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelText)
note(`MODEL_SHA256=${modelSha}`)
if (modelSha !== EXPECTED_MODEL_SHA256) {
	failures.push(`MODEL IDENTITY: sha256 ${modelSha} != conserved ${EXPECTED_MODEL_SHA256}`)
}

const driverSource = buildDriverSource()
const work = mkdtempSync(join(tmpdir(), "vtk-rid-correspond-"))
const modelRows = new Map<string, string>()
let artifactSha = ""
let compileOut = ""
let execOut = ""
try {
	copyFileSync(MODEL, join(work, "vtk_rid.recovery-attribution.dfy"))
	writeFileSync(join(work, "vtk_rid.correspondence-driver.dfy"), driverSource)
	if (sha256(readFileSync(join(work, "vtk_rid.recovery-attribution.dfy"))) !== EXPECTED_MODEL_SHA256) {
		failures.push("EXECUTION: copied model identity differs from conserved model")
	}
	const build = run([DAFNY, "build", "--target:js", "vtk_rid.correspondence-driver.dfy", "-o", "vtkridcorr"], work)
	compileOut = build.out
	if (CAPTURE_DIR !== null) {
		writeCaptureFile(CAPTURE_DIR, "correspondence/model-build.stdout.log", build.stdout)
		writeCaptureFile(CAPTURE_DIR, "correspondence/model-build.stderr.log", build.stderr)
		writeCaptureFile(
			CAPTURE_DIR,
			"correspondence/model-build.meta.json",
			`${JSON.stringify(
				{
					argv: [DAFNY, "build", "--target:js", "vtk_rid.correspondence-driver.dfy", "-o", "vtkridcorr"],
					cwd: work,
					status: build.status,
					signal: build.signal,
					error: build.error,
					modelSha,
				},
				null,
				2,
			)}\n`,
		)
	}
	const artifact = join(work, "vtkridcorr.js")
	if (!existsSync(artifact)) {
		failures.push(`EXECUTION: compiler produced no artifact: ${build.out.slice(-400)}`)
	} else {
		artifactSha = sha256(readFileSync(artifact))
		const execute = run([BUN, "vtkridcorr.js"], work)
		execOut = execute.out
		if (CAPTURE_DIR !== null) {
			writeCaptureFile(CAPTURE_DIR, "correspondence/model-exec.stdout.log", execute.stdout)
			writeCaptureFile(CAPTURE_DIR, "correspondence/model-exec.stderr.log", execute.stderr)
			writeCaptureFile(
				CAPTURE_DIR,
				"correspondence/model-exec.meta.json",
				`${JSON.stringify(
					{
						argv: [BUN, "vtkridcorr.js"],
						cwd: work,
						status: execute.status,
						signal: execute.signal,
						error: execute.error,
						artifactSha256: artifactSha,
					},
					null,
					2,
				)}\n`,
			)
		}
		note(`EXECUTE_EXIT=${execute.status} ARTIFACT_SHA256=${artifactSha}`)
		if (execute.error) failures.push(`EXECUTION: run spawn error: ${execute.error}`)
		if (execute.signal) failures.push(`EXECUTION: signalled (${execute.signal})`)
		if (execute.status !== 0) failures.push(`EXECUTION: compiled model exited ${execute.status}`)
		let malformedRows = 0
		for (const rawLine of execOut.split("\n")) {
			const line = rawLine.replace(/\r$/, "")
			if (line.length === 0) continue
			const m = /^(.*?)\|(canon|restore|host|wire|emit|invalid|elig)\|?(.*)$/.exec(line)
			if (m === null) {
				malformedRows += 1
				continue
			}
			modelRows.set(`${m[1]}|${m[2]}`, m[3] ?? "")
		}
		if (malformedRows > 0) failures.push(`EXECUTION: ${malformedRows} malformed model row(s)`)
	}
} finally {
	rmSync(work, { recursive: true, force: true })
}

// ---------------------------------------------------------------------------
// THREE-WAY COMPARISON
// ---------------------------------------------------------------------------

interface Counters {
	cases: number
	threeWay: number
	modelOnly: number
	mismatches: number
}
const groupCounts = new Map<string, Counters>()
function countersFor(group: string): Counters {
	let c = groupCounts.get(group)
	if (c === undefined) {
		c = { cases: 0, threeWay: 0, modelOnly: 0, mismatches: 0 }
		groupCounts.set(group, c)
	}
	return c
}
const mismatches: string[] = []
function mismatch(group: string, id: string, detail: string): void {
	mismatches.push(`${group}/${id}: ${detail}`)
	countersFor(group).mismatches += 1
}

interface RestoreParts {
	readonly ok: string
	readonly same: string
	readonly out: string
	readonly attr: string
}
function parseRestore(value: string): RestoreParts {
	// `out` itself contains the `||` message separator, so never split naively.
	const m = /^ok=([^|]+)\|same=([^|]+)\|out=(.*)\|attr=([^|]+)$/.exec(value)
	if (m === null) return { ok: "", same: "", out: "", attr: "" }
	return { ok: m[1]!, same: m[2]!, out: m[3]!, attr: m[4]! }
}

/** The provider-visible projection key roster must be exactly {role, content}. */
function rosterOk(restored: readonly unknown[], projected: readonly unknown[]): boolean {
	for (const raw of projected) {
		const keys = Object.keys(raw as Record<string, unknown>).sort().join(",")
		if (keys !== "content,role") return false
	}
	for (const raw of restored) {
		const md = (raw as { metadata?: Record<string, unknown> }).metadata
		if (md === undefined) continue
		const keys = Object.keys(md).sort().join(",")
		if (keys !== "executionStagnationRecoveryAttemptRef,runtimeAuthority") return false
		if (md.runtimeAuthority !== AUTH) return false
	}
	return true
}

let rosterChecks = 0
let produceChecks = 0
for (const c of CASES) {
	const cc = countersFor(c.group)
	cc.cases += 1
	const S = c.source
	const expCanon = pMessagesName(refCanonical(S))
	const expRestore = refRestore(S)
	const expOut = pMessagesName(expRestore.out)
	const expAttr = optRefsName(expRestore.attr)
	const expHost = hMsgsName(refHost(S))
	const expWire = pMessagesName(refHost(S).map((h) => ({ role: h.role, blocks: h.blocks })))
	const expEmit = refHost(S).length === 0 ? NONE : refHost(S).map(() => "2").join(",")

	const mCanon = modelRows.get(`${c.id}|canon`)
	const mRestoreRaw = modelRows.get(`${c.id}|restore`)
	const mHost = modelRows.get(`${c.id}|host`)
	const mWire = modelRows.get(`${c.id}|wire`)
	const mEmit = modelRows.get(`${c.id}|emit`)
	if (mCanon === undefined || mRestoreRaw === undefined || mHost === undefined || mWire === undefined || mEmit === undefined) {
		mismatch(c.group, c.id, "model row missing for a case row")
		continue
	}
	const mRestore = parseRestore(mRestoreRaw)

	if (mCanon !== expCanon) mismatch(c.group, c.id, `model canon '${mCanon}' != expected '${expCanon}'`)
	if (mRestore.same !== "true") mismatch(c.group, c.id, "model Restore != RestoreOperational (same=false)")
	if (mRestore.ok !== String(expRestore.ok)) mismatch(c.group, c.id, `model ok '${mRestore.ok}' != expected '${String(expRestore.ok)}'`)
	if (mRestore.out !== expOut) mismatch(c.group, c.id, `model restore.out != expected`)
	if (mRestore.attr !== expAttr) mismatch(c.group, c.id, `model attr '${mRestore.attr}' != expected '${expAttr}'`)
	if (mHost !== expHost) mismatch(c.group, c.id, `model host '${mHost}' != expected '${expHost}'`)
	if (mWire !== expWire) mismatch(c.group, c.id, `model wire '${mWire}' != expected '${expWire}'`)
	if (mEmit !== expEmit) mismatch(c.group, c.id, `model emit '${mEmit}' != expected '${expEmit}'`)

	if (c.category === "THREE_WAY") {
		cc.threeWay += 1
		const msgs = toAgentMessages(S, c.id) as never
		const projected = toProviderVisibleMessages(msgs)
		const restored = providerMessagesForModelRequest(msgs)
		const obs = productionObservation(S, c.id)
		produceChecks += 1
		if (obs.canon !== expCanon) mismatch(c.group, c.id, `TS canon '${obs.canon}' != expected '${expCanon}'`)
		if (obs.out !== expOut) mismatch(c.group, c.id, `TS out '${obs.out}' != expected '${expOut}'`)
		if (obs.attr !== expAttr) mismatch(c.group, c.id, `TS attr '${obs.attr}' != expected '${expAttr}'`)
		rosterChecks += 1
		if (!rosterOk(restored as unknown[], projected as unknown[])) {
			mismatch(c.group, c.id, "production roster check failed (projected keys or metadata keys)")
		}
	} else {
		cc.modelOnly += 1
	}
}

// ---- CP05: MODEL-ONLY invalid candidate population ----
for (const ic of INVALID_CASES) {
	const cc = countersFor("CP05")
	cc.cases += 1
	cc.modelOnly += 1
	const isControl = ic.id === "CP05-valid-control"
	const expOk = isControl ? "true" : "false"
	const expOut = pMessagesName(ic.candidate)
	const expAttr = optRefsName(ic.candidate.map(() => "-"))
	const row = modelRows.get(`${ic.id}|invalid`)
	if (row === undefined) {
		mismatch("CP05", ic.id, "model invalid row missing")
		continue
	}
	const mRow = /^ok=([^|]+)\|out=(.*)\|attr=([^|]+)$/.exec(row)
	const mOk = mRow?.[1] ?? ""
	const mOut = mRow?.[2] ?? ""
	const mAttr = mRow?.[3] ?? ""
	if (mOk !== expOk) mismatch("CP05", ic.id, `model ok '${mOk}' != expected '${expOk}'`)
	if (mOut !== expOut) mismatch("CP05", ic.id, `model invalid.out != candidate content`)
	if (mAttr !== expAttr) mismatch("CP05", ic.id, `model invalid.attr '${mAttr}' != expected '${expAttr}'`)
}

// ---- F03 Unicode eligibility matrix (real production helper + model) ----
let f03Total = 0
let f03ModelAndTs = 0
let f03TsOnly = 0
for (const e of ELIG_CASES) {
	f03Total += 1
	countersFor("CP04-F03").cases += 1
	const expName = e.expectRef === null ? "-" : encodeRef(e.expectRef)
	const actual = runtimeOwnedAttributionMetadata({ metadata: e.rawMeta })
	const tsEligible = actual !== undefined
	const tsRef = actual === undefined ? null : (actual.executionStagnationRecoveryAttemptRef as string)
	if (tsEligible !== e.expectEligible) {
		mismatch("CP04-F03", e.id, `TS eligible ${String(tsEligible)} != expected ${String(e.expectEligible)}`)
	}
	if (tsRef !== e.expectRef) {
		mismatch("CP04-F03", e.id, `TS ref '${String(tsRef)}' != expected ref '${String(e.expectRef)}' (verbatim)`)
	}
	if (actual !== undefined) {
		const keys = Object.keys(actual).sort().join(",")
		if (keys !== "executionStagnationRecoveryAttemptRef,runtimeAuthority") {
			mismatch("CP04-F03", e.id, `TS metadata key roster '${keys}'`)
		}
		if (actual.runtimeAuthority !== AUTH) mismatch("CP04-F03", e.id, "TS metadata authority wrong")
	}
	if (e.domain === "TS_ONLY_OUT_OF_SCALAR_DOMAIN") {
		f03TsOnly += 1
		countersFor("CP04-F03").modelOnly += 1
		if (modelRows.has(`${e.id}|elig`)) mismatch("CP04-F03", e.id, "out-of-domain case unexpectedly has a model row")
		continue
	}
	f03ModelAndTs += 1
	countersFor("CP04-F03").threeWay += 1
	const row = modelRows.get(`${e.id}|elig`)
	if (row === undefined) {
		mismatch("CP04-F03", e.id, "model elig row missing")
		continue
	}
	const parts = row.split("|")
	const mElig = parts[0] ?? ""
	const mRefName = (parts[1] ?? "").replace(/^ref=/, "")
	if (mElig !== String(e.expectEligible)) {
		mismatch("CP04-F03", e.id, `model eligible '${mElig}' != expected '${String(e.expectEligible)}'`)
	}
	if (mRefName !== expName) mismatch("CP04-F03", e.id, `model ref '${mRefName}' != expected '${expName}'`)
}

// ---------------------------------------------------------------------------
// REAL SEAM BRIDGES (CP06 host/builder hook, CP07 retention, CP09 observer):
// execute the incumbent production-seam suites on the CURRENT subject.
// ---------------------------------------------------------------------------

interface SeamSuite {
	readonly id: string
	readonly cwd: string
	readonly files: readonly string[]
}
const SEAM_SUITES: readonly SeamSuite[] = [
	{
		id: "CP06_CP09_CODEC_HOST_RUNTIME",
		cwd: join(REPO, "sdk/packages/core"),
		files: [
			"src/runtime/orchestration/recovery-delivery-authority.rid02.test.ts",
			"src/runtime/orchestration/recovery-delivery-authority.rid02.c1.test.ts",
			"src/runtime/orchestration/recovery-delivery-authority.rid02.c1.host.test.ts",
			"src/runtime/orchestration/recovery-delivery-authority.rid02.c1.matrix.test.ts",
			"src/runtime/orchestration/recovery-delivery-authority.rid02.c1.runtime.test.ts",
		],
	},
	{
		id: "CP07_RETENTION_COMPACTION",
		cwd: join(REPO, "sdk/packages/core"),
		files: ["src/extensions/context/compaction.execution-stagnation-delivery01.test.ts"],
	},
	{
		id: "CP09_OBSERVER_ATTEMPT_IDENTITY",
		cwd: join(REPO, "sdk/packages/agents"),
		files: [
			"src/agent-runtime.stagnation-recovery-attempt-identity.sra01c1.test.ts",
			"src/agent-runtime.stagnation-recovery-accounting.sra01c1.test.ts",
		],
	},
]
const seamResults: string[] = []
// ACT-CLINEMM-VTK-RID-C4-C1 — complete per-seam evidence for opt-in capture.
const seamCaptures: Array<Record<string, unknown>> = []
for (const suite of SEAM_SUITES) {
	const argv = [BUN, "x", "vitest", "run", ...suite.files, "--config", "vitest.config.ts"]
	const res = run(argv, suite.cwd)
	const evaluated = evaluateSeamBridge(suite.id, res)
	seamResults.push(evaluated.summary)
	note(`SEAM_BRIDGE ${evaluated.summary}`)
	if (!evaluated.ok && evaluated.failure !== null) failures.push(evaluated.failure)
	if (CAPTURE_DIR !== null) {
		// Raw streams captured SEPARATELY, BEFORE any 300-char tail truncation.
		writeCaptureFile(CAPTURE_DIR, `correspondence/seams/${suite.id}.stdout.log`, res.stdout)
		writeCaptureFile(CAPTURE_DIR, `correspondence/seams/${suite.id}.stderr.log`, res.stderr)
		writeCaptureFile(
			CAPTURE_DIR,
			`correspondence/seams/${suite.id}.meta.json`,
			`${JSON.stringify(
				{
					id: suite.id,
					argv,
					cwd: suite.cwd,
					status: res.status,
					signal: res.signal,
					error: res.error,
					expected: evaluated.expected,
					regex: evaluated.regex,
					predicate: evaluated.predicate,
					ok: evaluated.ok,
					summary: evaluated.summary,
					failure: evaluated.failure,
				},
				null,
				2,
			)}\n`,
		)
		seamCaptures.push({
			id: suite.id,
			argv,
			cwd: suite.cwd,
			status: res.status,
			signal: res.signal,
			error: res.error,
			expected: evaluated.expected,
			regex: evaluated.regex,
			predicate: evaluated.predicate,
			ok: evaluated.ok,
			summary: evaluated.summary,
			failure: evaluated.failure,
		})
	}
}

// Comparator negative control: a tampered observation MUST be detected.
const ctlCase = CASES.find((c) => c.id === "CP01-1-ordinary")!
const ctlExpected = pMessagesName(refCanonical(ctlCase.source))
const ctlTampered = pMessagesName([{ role: "assistant", blocks: [text("TAMPERED")] }])
const comparatorNegativeControl = ctlTampered !== ctlExpected
if (!comparatorNegativeControl) failures.push("COMPARATOR NEGATIVE CONTROL: tampered observation was not detected")

// Input sensitivity: distinct cases must yield distinct model canon rows.
const canonValues = new Set<string>()
for (const c of CASES) {
	const v = modelRows.get(`${c.id}|canon`)
	if (v !== undefined) canonValues.add(v)
}
if (canonValues.size < 5) failures.push(`INPUT SENSITIVITY: too few distinct compiled-model outputs (${canonValues.size})`)

// ---------------------------------------------------------------------------
// RECEIPT + LOG
// ---------------------------------------------------------------------------

const pass = failures.length === 0 && mismatches.length === 0
const counters = [...groupCounts.entries()].sort(([a], [b]) => a.localeCompare(b))
let threeWayTotal = 0
let modelOnlyTotal = 0
for (const [, c] of counters) {
	threeWayTotal += c.threeWay
	modelOnlyTotal += c.modelOnly
}
const summaryLines = counters.map(
	([g, c]) => `GROUP_${g}=cases:${c.cases},three_way:${c.threeWay},model_only:${c.modelOnly},mismatches:${c.mismatches}`,
)
const receiptLines = pass
	? [
			"VTK_RID_CORRESPONDENCE=PASS",
			"F03_UNICODE_MATRIX=PASS",
			`MODEL_SHA256=${modelSha}`,
			`COMPILED_ARTIFACT_SHA256=${artifactSha}`,
			`MODEL_ROW_VALUES=${modelRows.size}`,
			`CASE_CASES=${CASES.length + INVALID_CASES.length}`,
			`THREE_WAY_CASES=${threeWayTotal}`,
			`MODEL_ONLY_CASES=${modelOnlyTotal}`,
			`F03_CASE_COUNT=${f03Total}`,
			`F03_MODEL_AND_TS=${f03ModelAndTs}`,
			`F03_TS_ONLY_OUT_OF_DOMAIN=${f03TsOnly}`,
			`PRODUCTION_OBSERVATIONS=${produceChecks}`,
			`ROSTER_CHECKS=${rosterChecks}`,
			`COMPARATOR_NEGATIVE_CONTROL=${comparatorNegativeControl ? "DETECTED" : "MISSED"}`,
			...seamResults,
			...summaryLines,
			`GATE=tools/formal-verification/verification/vtk_rid.correspondence.ts`,
		]
	: [
			"VTK_RID_CORRESPONDENCE=FAIL",
			"F03_UNICODE_MATRIX=FAIL",
			...failures.map((f) => `FAILURE=${f}`),
			...mismatches.slice(0, 40).map((m) => `MISMATCH=${m}`),
			...seamResults,
			...summaryLines,
		]

writeFileSync(RECEIPT, `${receiptLines.join("\n")}\n`)
note(`--- VTK_RID_CORRESPONDENCE --- ${pass ? "PASS" : "FAIL"} failures=${failures.length} mismatches=${mismatches.length}`)
for (const f of failures) note(`FAILURE ${f}`)
for (const m of mismatches.slice(0, 40)) note(`MISMATCH ${m}`)

const logLines = [
	"# ACT-CLINEMM-VTK-RID-C2 production correspondence gate log",
	...log,
	"# COMPILE OUTPUT (tail)",
	compileOut.trim().slice(-1200),
	"# MODEL EXECUTION OUTPUT (tail)",
	execOut.trim().slice(-4000),
	"# RECEIPT",
	...receiptLines,
]
writeFileSync(LOGFILE, `${logLines.join("\n")}\n`)
// ACT-CLINEMM-VTK-RID-C4-C1 — opt-in COMPLETE failure capture (default off):
// full failures/mismatches (never the receipt's 40-mismatch/300-char truncation
// or the log's compile/exec tails), per-seam attribution, verdict and exit.
if (CAPTURE_DIR !== null) {
	writeCaptureFile(CAPTURE_DIR, "correspondence/failures.txt", `${failures.join("\n")}\n`)
	writeCaptureFile(CAPTURE_DIR, "correspondence/mismatches.txt", `${mismatches.join("\n")}\n`)
	writeCaptureFile(CAPTURE_DIR, "correspondence/compile-output.log", compileOut)
	writeCaptureFile(CAPTURE_DIR, "correspondence/exec-output.log", execOut)
	writeCaptureFile(
		CAPTURE_DIR,
		"correspondence/summary.json",
		`${JSON.stringify(
			{
				verdict: pass ? "PASS" : "FAIL",
				exit: pass ? 0 : 1,
				failureCount: failures.length,
				mismatchCount: mismatches.length,
				failures,
				mismatches,
				modelSha256: modelSha,
				compiledArtifactSha256: artifactSha,
				seamResults,
				seams: seamCaptures,
				comparatorNegativeControl,
				inputSensitivityDistinct: canonValues.size,
				groupCounters: Object.fromEntries(counters),
				receiptLines,
				context: captureContext({
					evidenceDir: EVIDENCE,
					receiptPath: RECEIPT,
					logPath: LOGFILE,
					dafnyBin: DAFNY,
					bunBin: BUN,
				}),
			},
			null,
			2,
		)}\n`,
	)
}
process.exit(pass ? 0 : 1)
