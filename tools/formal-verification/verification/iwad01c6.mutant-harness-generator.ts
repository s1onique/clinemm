// ACT-CLINEMM-IWAD-01-C6 — mutant oracle harness generator.
//
// Prints, for each observed snapshot, the BASELINE verified classifier/selector
// AND each M1–M7 mutant outcome, plus F4 control rows for M7. Reads ONLY observed
// snapshot projection inputs; no classifier/selector output is copied in.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE.
import { readFileSync, writeFileSync } from "node:fs"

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
interface Row { rowId: string; snapshot: SnapProj }

const STATE: Record<string, string> = {
	pending: "Pending", in_progress: "InProgress", blocked: "Blocked",
	awaiting_verification: "AwaitingVerification", verified: "Verified",
	attested: "Attested", decomposed: "Decomposed", withdrawn: "Withdrawn",
}
function lit(s: string): string { return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` }
function maybeStr(v: string | null): string { return v === null ? "M.Nothing" : `M.Just(${lit(v)})` }
function maybeNat(v: number | null): string { return v === null ? "M.Nothing" : `M.Just(${v})` }
function workState(s: string): string {
	const v = STATE[s]
	if (!v) throw new Error(`state ${s}`)
	return `M.${v}`
}
function status(s: string): string {
	return s === "initialized" ? "M.Initialized" : s === "terminal" ? "M.Terminal" : "M.Uninitialized"
}
function transId(lt: string | null): string {
	if (lt === null) return "M.Nothing"
	const parts = lt.split(":")
	if (parts.length !== 3) return "M.Nothing"
	const [sess, revStr, op] = parts as [string, string, string]
	if (!/^\d+$/.test(revStr)) return "M.Nothing"
	const rev = Number(revStr)
	if (`${sess}:${rev}:${op}` !== lt) return "M.Nothing"
	return `M.Just(M.TransId(${lit(sess)}, ${rev}, ${lit(op)}))`
}
function item(it: ItemProj): string {
	return `M.Item(${lit(it.itemId)}, ${maybeStr(it.parentItemId)}, ${workState(it.state)}, ${it.charged}, ${it.yieldCount}, ${maybeNat(it.expiryCount)}, ${maybeNat(it.renewalCount)}, ${maybeNat(it.pendingRequestRevision)}, [${it.dependencies.map(lit).join(", ")}], [${it.blockers.map(lit).join(", ")}])`
}
function snapshot(s: SnapProj): string {
	return `M.Snapshot(${lit(s.sessionId)}, ${s.revision}, ${status(s.statusKind)}, ${s.suspended ? "true" : "false"}, ${maybeStr(s.activeItemId)}, ${s.roundsUsed}, ${transId(s.lastTransitionId)}, [${s.items.map(item).join(", ")}])`
}

const [, , outPath, ...jsonPaths] = process.argv
if (!outPath || jsonPaths.length === 0) throw new Error("usage: <out.dfy> <rows.json> [...]")
const all: Row[] = []
for (const p of jsonPaths) for (const r of (JSON.parse(readFileSync(p, "utf8")) as { rows: Row[] }).rows) all.push(r)

const lines: string[] = []
lines.push(
	"// ACT-CLINEMM-IWAD-01-C6 — MUTANT ORACLE HARNESS (GENERATED). QUALIFICATION-ONLY.",
	'include "iwad01c6.semantic-mutants.dfy"',
	"",
	"module Iwad01C6MutantHarness {",
	"  import M = Iwad01C6InitAllocation",
	"  import X = Iwad01C6Mutants",
	"",
	'  function BoolTag(b: bool): string { if b then "true" else "false" }',
	"  function NatStr(n: nat): string { if n < 10 then Digits(n) else NatStr(n / 10) + Digits(n % 10) }",
	'  function Digits(d: nat): string { if d == 0 then "0" else if d == 1 then "1" else if d == 2 then "2" else if d == 3 then "3" else if d == 4 then "4" else if d == 5 then "5" else if d == 6 then "6" else if d == 7 then "7" else if d == 8 then "8" else "9" }',
	"  function OwnerTag(o: M.Maybe<string>): string {",
	"    match o",
	'    case Nothing => "none"',
	'    case Just(id) => "owner:" + id',
	"  }",
	"  function SelTag(d: M.Decision): string {",
	"    match d",
	'    case NoEligible => "no_eligible_candidate"',
	'    case Ambiguous(n) => "ambiguous|eligible=" + NatStr(n)',
	'    case Unique(id) => "unique|item=" + id',
	"  }",
	"  function MutRow(id: string, s: M.Snapshot): string {",
	'    "MUT|id=" + id + "|base=" + BoolTag(M.GenuineInitial(s)) +',
	'    "|baseSel=" + SelTag(M.SelectUnique(s)) +',
	'    "|m1=" + BoolTag(X.M1(s)) + "|m2=" + BoolTag(X.M2(s)) + "|m3=" + BoolTag(X.M3(s)) +',
	'    "|m4=" + BoolTag(X.M4(s)) + "|m5=" + BoolTag(X.M5(s)) + "|m6=" + SelTag(X.M6Select(s))',
	"  }",
	"  function F4Row(id: string, s: M.Snapshot, en: bool, attempted: bool, owner: M.Maybe<string>, out: M.SelectOutcome): string {",
	"    var st := M.AllocState(attempted, owner);",
	"    var b := M.EnsureInitial(en, s, st, out);",
	"    var x := X.M7Ensure(en, s, st, out);",
	'    "F4|id=" + id + "|baseOwner=" + OwnerTag(b.owner) + "|m7Owner=" + OwnerTag(x.owner)',
	"  }",
	"  method Main() {",
	'    print "IWAD01C6_MUT_ROWS_BEGIN\\n";',
)
const r1 = all.find((r) => r.rowId === "R1")!
const r2 = all.find((r) => r.rowId === "R2")!
for (const r of all) lines.push(`    print MutRow(${lit(r.rowId)}, ${snapshot(r.snapshot)}), "\\n";`)
lines.push(`    print F4Row("F4-REFUSED", ${snapshot(r1.snapshot)}, true, false, M.Nothing, M.SORefused()), "\\n";`)
lines.push(`    print F4Row("F4-DISABLED", ${snapshot(r1.snapshot)}, false, false, M.Nothing, M.SOCommitted("root")), "\\n";`)
lines.push(`    print F4Row("F4-DUPLICATE", ${snapshot(r1.snapshot)}, true, true, M.Nothing, M.SOCommitted("root")), "\\n";`)
lines.push(`    print F4Row("F4-NONUNIQUE", ${snapshot(r2.snapshot)}, true, false, M.Nothing, M.SOCommitted("root")), "\\n";`)
lines.push(`    print F4Row("F4-COMMITTED", ${snapshot(r1.snapshot)}, true, false, M.Nothing, M.SOCommitted("root")), "\\n";`)
lines.push('    print "IWAD01C6_MUT_ROWS_END\\n";', "  }", "}", "")
writeFileSync(outPath, lines.join("\n"), "utf8")
console.log(`wrote ${outPath} rows=${all.length}`)

