// ACT-CLINEMM-IWAD-01-C10 — C9 P1b/W1 RUNTIME-ROW ORACLE HARNESS GENERATOR.
//
// Decodes the MEASURED runtime rows (captured by the C8 real-seam F4 witness at
// apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c8-runtime-correspondence.test.ts)
// into Dafny datatype literals and emits the executable harness that feeds them
// through the UNCHANGED verified C7 `EnsureInitialC7`.
//
// The before-state is the REAL complete committed coordinator model captured by
// the witness (`beforeStateProjection`) — never a constructed GenuineSnap and
// never a classifier Boolean. The expected binding is the witness's INDEPENDENT
// observation (real attach identity + the runtime's own canonical `turn-started`
// run/round). The receipt is the witness's ACTUAL receiving observation (the
// returned outcome + the independent pre-charge readback), or — for a row where
// the host made NO allocation attempt — an honestly synthetic refused receipt
// with no owner, which is exactly the modelled disposition for "no committed
// receipt observed".
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. Reads no classifier/selector OUTPUT:
// the model functions compute the outcome.
import { readFileSync, writeFileSync } from "node:fs"

const DECLARED_ROSTER = ["R-F4A-P1", "R-F4A-P2", "R-F4C-bind", "R-F4D-owned", "R-N1", "R-N2"] as const

interface ItemProj {
	itemId: string
	parentItemId: string | null
	state: string
	charged: number
	yieldCount: number
	expiryCount: number | null
	renewalCount: number | null
	pendingRequestRevision: number | null
	dependencies: readonly string[]
	blockers: readonly string[]
}
interface SnapProj {
	sessionId: string
	revision: number
	statusKind: string
	suspended: boolean
	activeItemId: string | null
	roundsUsed: number
	lastTransitionId: string | null
	items: readonly ItemProj[]
}
interface Binding {
	sessionId: string
	taskId: string | null
	activation: number | null
	runId: string | null
	round: number | null
}
interface ReturnedOutcome {
	requestedItemId: string
	returnedKind: string
	returnedOwner: string | null
	returnedRevision: number | null
	returnedTransitionId: string | null
}
interface IndependentReadback {
	owner: string | null
	revision: number | null
}
interface RuntimeRow {
	rowId: string
	effectiveIwad: boolean
	selectedCandidate: string | null
	beforeStateProjection: SnapProj | null
	expectedBinding: Binding | null
	receivingBinding: Binding | null
	returnedOutcome: ReturnedOutcome | null
	independentReadback: IndependentReadback | null
	hostAllocationCommitsAtFirstDispatch: number
	committedActiveItemId: string | null
	admissions: Array<{ toolName: string; skipped: boolean; ownerAtAdmission: string | null }>
}

function lit(s: string): string {
	return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`
}
function maybeStr(v: string | null): string {
	return v === null ? "M.Nothing" : `M.Just(${lit(v)})`
}
function maybeNat(v: number | null): string {
	if (v === null) return "M.Nothing"
	if (!Number.isInteger(v) || v < 0) throw new Error(`non-nat ${v}`)
	return `M.Just(${v})`
}
function workState(s: string): string {
	const map: Record<string, string> = {
		pending: "M.Pending",
		in_progress: "M.InProgress",
		blocked: "M.Blocked",
		awaiting_verification: "M.AwaitingVerification",
		verified: "M.Verified",
		attested: "M.Attested",
		decomposed: "M.Decomposed",
		withdrawn: "M.Withdrawn",
	}
	const out = map[s]
	if (!out) throw new Error(`unknown work state ${JSON.stringify(s)}`)
	return out
}
function status(s: string): string {
	if (s === "initialized") return "M.Initialized"
	if (s === "terminal") return "M.Terminal"
	if (s === "uninitialized") return "M.Uninitialized"
	throw new Error(`unknown statusKind ${JSON.stringify(s)}`)
}
function transId(lt: string | null): string {
	if (lt === null) return "M.Nothing"
	const parts = lt.split(":")
	if (parts.length !== 3) return "M.Nothing"
	const [sess, revStr, op] = parts as [string, string, string]
	if (!/^\d+$/.test(revStr)) return "M.Nothing"
	const rev = Number(revStr)
	if (!Number.isInteger(rev) || rev < 0) return "M.Nothing"
	if (`${sess}:${rev}:${op}` !== lt) return "M.Nothing"
	return `M.Just(M.TransId(${lit(sess)}, ${rev}, ${lit(op)}))`
}
function item(it: ItemProj): string {
	const deps = `[${it.dependencies.map(lit).join(", ")}]`
	const blockers = `[${it.blockers.map(lit).join(", ")}]`
	return (
		`M.Item(${lit(it.itemId)}, ${maybeStr(it.parentItemId)}, ${workState(it.state)}, ` +
		`${it.charged}, ${it.yieldCount}, ${maybeNat(it.expiryCount)}, ${maybeNat(it.renewalCount)}, ` +
		`${maybeNat(it.pendingRequestRevision)}, ${deps}, ${blockers})`
	)
}
function snapshot(s: SnapProj): string {
	const items = `[${s.items.map(item).join(", ")}]`
	return (
		`M.Snapshot(${lit(s.sessionId)}, ${s.revision}, ${status(s.statusKind)}, ` +
		`${s.suspended ? "true" : "false"}, ${maybeStr(s.activeItemId)}, ${s.roundsUsed}, ` +
		`${transId(s.lastTransitionId)}, ${items})`
	)
}
const nat = (v: number | null): number => (v === null || !Number.isInteger(v) || v < 0 ? 0 : v)
function bind(b: Binding | null, fallbackSession: string): string {
	const sessionId = b?.sessionId ?? fallbackSession
	const taskId = b?.taskId ?? ""
	const activation = nat(b?.activation)
	const runId = b?.runId ?? ""
	const round = nat(b?.round)
	return `C.BindId(${lit(sessionId)}, ${lit(taskId)}, ${activation}, ${lit(runId)}, ${round})`
}

const [, , outPath, corpusPath] = process.argv
if (!outPath || !corpusPath) throw new Error("usage: <out.dfy> <runtime-corpus.json>")

const doc = JSON.parse(readFileSync(corpusPath, "utf8")) as { schema?: string; rows?: RuntimeRow[] }
if (doc.schema !== "iwad01c9.runtime.corpus.v1") throw new Error(`unexpected corpus schema ${String(doc.schema)}`)
const rows = doc.rows ?? []
const ids = rows.map((r) => r.rowId)
if (JSON.stringify(ids) !== JSON.stringify(DECLARED_ROSTER)) {
	throw new Error(`runtime roster mismatch: got ${JSON.stringify(ids)}`)
}

const mangle = (id: string): string => `s_${id.replace(/[^A-Za-z0-9]/g, "_")}`

const lines: string[] = []
lines.push(
	"// ACT-CLINEMM-IWAD-01-C10 (C9 P1b/W1) — RUNTIME-ROW ORACLE HARNESS (GENERATED).",
	"//",
	"// Generated by `iwad01c10.runtime-oracle-harness-generator.ts` from the MEASURED",
	"// runtime rows of the C8 real-seam witness. The before-state is the REAL",
	"// complete committed coordinator model; the model functions compute the outcome.",
	"//",
	"// Compile: dafny build --target:js iwad01c10.runtime-correspondence.harness.dfy",
	"// Run:     node iwad01c10.runtime-correspondence.harness.js",
	"//",
	"// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.",
	"",
	'include "iwad01c7.commit-identity-binding.dfy"',
	"",
	"module Iwad01C10RuntimeHarness {",
	"  import M = Iwad01C6InitAllocation",
	"  import C = Iwad01C7CommitBinding",
	"",
	'  function BoolTag(b: bool): string { if b then "true" else "false" }',
	"  function OwnerTag(o: M.Maybe<string>): string {",
	"    match o",
	'    case Nothing => "none"',
	'    case Just(id) => "owner:" + id',
	"  }",
	"  function SelTag(d: M.Decision): string {",
	"    match d",
	'    case NoEligible => "none"',
	'    case Ambiguous(n) => "ambiguous"',
	'    case Unique(x) => "unique:" + x',
	"  }",
	"  function Row(id: string, enabled: bool, s: M.Snapshot, st: C.AllocState, expected: C.BindId, r: C.Receipt): string {",
	"    var res := C.EnsureInitialC7(enabled, s, st, expected, r);",
	'    "IWAD01C10|id=" + id + "|genuine=" + BoolTag(M.GenuineInitial(s)) +',
	'    "|select=" + SelTag(M.SelectUnique(s)) +',
	'    "|attempted=" + BoolTag(res.attempted) +',
	'    "|credited=" + OwnerTag(res.owner) +',
	'    "|admits=" + BoolTag(C.WorkPlaneAdmitsC7(res.owner))',
	"  }",
	"",
	"  method Main() {",
	'    print "IWAD01C10_RUNTIME_ROWS_BEGIN\\n";',
)

for (const row of rows) {
	if (!row.beforeStateProjection) throw new Error(`row ${row.rowId} has no beforeStateProjection`)
	const name = mangle(row.rowId)
	const snap = snapshot(row.beforeStateProjection)
	const st = `C.AllocState(false, ${maybeStr(row.beforeStateProjection.activeItemId)})`
	const expected = bind(row.expectedBinding, row.beforeStateProjection.sessionId)
	const binding = row.receivingBinding ?? row.expectedBinding
	const committed = row.returnedOutcome?.returnedKind === "committed"
	const proposed = row.returnedOutcome?.requestedItemId ?? row.selectedCandidate ?? ""
	const disposition = committed ? "C.DCommitted()" : "C.DRefused()"
	const outcomeOwner = maybeStr(row.returnedOutcome?.returnedOwner ?? null)
	const outcomeRevision = nat(row.returnedOutcome?.returnedRevision)
	const readbackOwner = maybeStr(row.independentReadback?.owner ?? null)
	const readbackRevision = nat(row.independentReadback?.revision)
	const receipt = `C.Receipt(${bind(binding, row.beforeStateProjection.sessionId)}, ${lit(proposed)}, ${disposition}, ${outcomeOwner}, ${outcomeRevision}, ${readbackOwner}, ${readbackRevision})`
	lines.push(
		`    var ${name} := ${snap};`,
		`    print Row(${lit(row.rowId)}, ${row.effectiveIwad ? "true" : "false"}, ${name}, ${st}, ${expected}, ${receipt}), "\\n";`,
	)
}
lines.push('    print "IWAD01C10_RUNTIME_ROWS_END\\n";', "  }", "}", "")
writeFileSync(outPath, lines.join("\n"), "utf8")
console.log(`wrote ${outPath} rows=${rows.length}`)
