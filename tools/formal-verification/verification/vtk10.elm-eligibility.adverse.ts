#!/usr/bin/env bun
// ACT-CLINEMM-VTK-10-02 — W4 ADVERSE DISCRIMINATION RUNNER.
//
// Two SEPARATE populations (never merged):
//   P1  proof-model mutants (expected: semantic verification failure)
//   P2  source-binding negative controls (NOT mathematical kills)
//
// Everything happens in ISOLATED mkdtemp scratch copies. The authoritative
// checkout, the checked-in formal artifacts, the production Elm sources and the
// deployed artifact are never modified.
//
// Roster (frozen before execution): w4/adverse-roster.md
//   ADVERSE_EXPECTED=12  SOURCE_BINDING_NEGATIVE_EXPECTED=5

import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, "..", "..", "..")
const ELM_SRC = join(ROOT, "apps/vscode/elm/task-work-ledger/src")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const BUN = process.execPath

const MODEL = "vtk10.elm-obligation-eligibility.model.dfy"
const SPEC = "vtk10.elm-obligation-eligibility.spec.dfy"
const ADAPTER = "vtk10.elm-eligibility.adapter.ts"

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex")

type Mutant = { id: string; what: string; find: string; replace: string }

const ELIG =
	"  (if (m).suspended then Just(RefusedSuspended) else (if !(isOpen((item).state)) then Just(RefusedClosedState) else (if (((item).state == Blocked) && !((|(item).blockers| == 0))) then Just(RefusedBlocked) else (if !((|unresolvedDependencies(m, (item).dependencies)| == 0)) then Just(RefusedDependency) else Nothing))))"
const OPEN = "  ((((state == Pending) || (state == InProgress)) || (state == Blocked)) || (state == AwaitingVerification))"
const TERMINAL = "  (((state == Verified) || (state == Attested)) || (state == Withdrawn))"
const FILTER_LINE =
	"  else (if (match findItem(dependencyIds[0], model) case Just(item) => !((hasTerminalDisposition((item).state) && applicabilityApplies(item))) case Nothing => true) then [dependencyIds[0]] else []) + unresolvedDependencies_filter(model, dependencyIds[1..])"

const MUTANTS: Mutant[] = [
	{
		id: "A1",
		what: "omitted dependency requirement (dependency guard dropped)",
		find: "else (if !((|unresolvedDependencies(m, (item).dependencies)| == 0)) then Just(RefusedDependency) else Nothing)",
		replace: "else Nothing",
	},
	{
		id: "A2",
		what: "ANY substituted for ALL (refuse only when ALL deps unresolved)",
		find: "if !((|unresolvedDependencies(m, (item).dependencies)| == 0))",
		replace: "if (|unresolvedDependencies(m, (item).dependencies)| == |(item).dependencies|)",
	},
	{
		id: "A3",
		what: "Decomposed classified as terminal",
		find: TERMINAL,
		replace: "  ((((state == Verified) || (state == Attested)) || (state == Withdrawn)) || (state == Decomposed))",
	},
	{
		id: "A4a",
		what: "open-state omission (AwaitingVerification removed)",
		find: OPEN,
		replace: "  (((state == Pending) || (state == InProgress)) || (state == Blocked))",
	},
	{
		id: "A4b",
		what: "open-state extra (Verified added)",
		find: OPEN,
		replace:
			"  ((((state == Pending) || (state == InProgress)) || (state == Blocked)) || (state == AwaitingVerification)) || (state == Verified)",
	},
	{
		id: "A5",
		what: "missing reference treated as resolved (Nothing branch true->false)",
		find: "case Nothing => true) then [dependencyIds[0]]",
		replace: "case Nothing => false) then [dependencyIds[0]]",
	},
	{
		id: "A6",
		what: "wrong identity lookup (findItem matches on !=)",
		find: "else if ((xs[0]).itemId == itemId) then Just(xs[0])",
		replace: "else if ((xs[0]).itemId != itemId) then Just(xs[0])",
	},
	{
		id: "A7",
		what: "applicability removed from resolution (always true)",
		find: "  ((item).qualificationApplicability == Applicable)",
		replace: "  true",
	},
	{
		id: "A8",
		what: "order/duplicate sensitivity (filter drops recursive accumulation)",
		find: "then [dependencyIds[0]] else []) + unresolvedDependencies_filter(model, dependencyIds[1..])",
		replace: "then [dependencyIds[0]] else [])",
	},
	{
		id: "A9",
		what: "suspension check omitted",
		find: "(if (m).suspended then Just(RefusedSuspended)",
		replace: "(if false then Just(RefusedSuspended)",
	},
	{
		id: "A10",
		what: "blocked-nonempty condition omitted",
		find: "(((item).state == Blocked) && !((|(item).blockers| == 0)))",
		replace: "((item).state == Blocked)",
	},
	{
		id: "A11",
		what: "refusal precedence changed (dependency guard before blocked guard)",
		find: "(if (((item).state == Blocked) && !((|(item).blockers| == 0))) then Just(RefusedBlocked) else (if !((|unresolvedDependencies(m, (item).dependencies)| == 0)) then Just(RefusedDependency) else Nothing))",
		replace:
			"(if !((|unresolvedDependencies(m, (item).dependencies)| == 0)) then Just(RefusedDependency) else (if (((item).state == Blocked) && !((|(item).blockers| == 0))) then Just(RefusedBlocked) else Nothing))",
	},
]

if (ELIG.length === 0) throw new Error("unreachable")

const scratch = mkdtempSync(join(tmpdir(), "vtk10-w4-"))
console.log(`W4_SCRATCH=${scratch}`)

const pristineModel = readFileSync(join(HERE, MODEL), "utf8")
const pristineSpec = readFileSync(join(HERE, SPEC), "utf8")

// ----------------------- P1: proof-model mutants -----------------------
let killed = 0
let survived = 0
let invalid = 0
console.log(`W4_ADVERSE_EXPECTED=${MUTANTS.length}`)
for (const m of MUTANTS) {
	const dir = join(scratch, "p1-" + m.id)
	mkdirSync(dir, { recursive: true })
	const occurrences = pristineModel.split(m.find).length - 1
	if (occurrences !== 1) {
		invalid++
		console.log(`CONTROL ${m.id} INVALID replacements=${occurrences} (${m.what})`)
		continue
	}
	writeFileSync(join(dir, MODEL), pristineModel.replace(m.find, m.replace), "utf8")
	writeFileSync(join(dir, SPEC), pristineSpec, "utf8")
	const v = spawnSync(DAFNY, ["verify", SPEC], { cwd: dir, encoding: "utf8" })
	const out = `${v.stdout}\n${v.stderr}`
	const survivedOk = v.status === 0 && !/Error:/.test(out) && /\b0 errors\b/.test(out)
	if (survivedOk) {
		survived++
		console.log(`CONTROL ${m.id} SURVIVED (${m.what})`)
	} else {
		killed++
		const firstError = (out.split("\n").find((l) => l.includes("Error:")) ?? "").trim()
		console.log(`CONTROL ${m.id} SEMANTIC_KILLED (${m.what}) first_error=${JSON.stringify(firstError.slice(0, 180))}`)
	}
}
console.log(`W4_ADVERSE_EXECUTED=${killed + survived + invalid}`)
console.log(`W4_ADVERSE_SEMANTIC_KILLED=${killed}`)
console.log(`W4_ADVERSE_SURVIVED=${survived}`)
console.log(`W4_ADVERSE_INVALID=${invalid}`)

// ------------------- P2: source-binding negative controls -------------------
type Layout = { vdir: string; srcDir: string; adapter: string }

/**
 * Rebind the FIXTURE adapter copy to the fixture source bytes.
 *
 * ACT-CLINEMM-VTK-CQ-05-C6: the frozen adapter carries FROZEN pin digests which
 * legitimately differ from the current committed source. The negative controls
 * must keep their ORIGINAL discrimination, so the fixture adapter is rebound to
 * the exact fixture source first (this is the synthetic control fixture, NOT a
 * repository edit): the adapter's declared pin entry is replaced with the actual
 * digest of the corresponding fixture source file.
 */
function repin(l: Layout): void {
	let text = readFileSync(l.adapter, "utf8")
	for (const f of ["Transition.elm", "Domain.elm"]) {
		const actual = sha256(readFileSync(join(l.srcDir, f), "utf8"))
		const key = `"${f}": "`
		const at = text.indexOf(key)
		if (at < 0) throw new Error(`declared pin for ${f} not found in adapter copy`)
		const hexStart = at + key.length
		const hex = text.slice(hexStart, hexStart + 64)
		if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error(`declared pin for ${f} is not a whole-file sha256`)
		text = text.slice(0, hexStart) + actual + text.slice(hexStart + 64)
	}
	writeFileSync(l.adapter, text, "utf8")
}

function layout(name: string): Layout {
	const root = join(scratch, "p2-" + name)
	const vdir = join(root, "tools", "formal-verification", "verification")
	const srcDir = join(root, "apps", "vscode", "elm", "task-work-ledger", "src")
	mkdirSync(vdir, { recursive: true })
	mkdirSync(srcDir, { recursive: true })
	copyFileSync(join(HERE, ADAPTER), join(vdir, ADAPTER))
	for (const f of ["Transition.elm", "Domain.elm"]) copyFileSync(join(ELM_SRC, f), join(srcDir, f))
	const l: Layout = { vdir, srcDir, adapter: join(vdir, ADAPTER) }
	// Baseline: a fixture adapter bound to the fixture source, so the following
	// mutation is the ONLY divergence each control introduces.
	repin(l)
	return l
}

function runAdapter(l: Layout) {
	const r = spawnSync(BUN, [l.adapter], { cwd: l.vdir, encoding: "utf8" })
	return { status: r.status, out: `${r.stdout}\n${r.stderr}` }
}

function replaceOnce(text: string, find: string, replace: string): string {
	const n = text.split(find).length - 1
	if (n !== 1) throw new Error(`target not unique (${n}): ${find.slice(0, 60)}`)
	return text.replace(find, replace)
}

let p2Rejected = 0
let p2NotRejected = 0
let p2Invalid = 0
console.log(`W4_SOURCE_CONTROLS_EXPECTED=5`)

function reportS(id: string, rejected: boolean, detail: string): void {
	if (rejected) p2Rejected++
	else p2NotRejected++
	console.log(`SOURCE_CONTROL ${id} ${rejected ? "REJECTED" : "NOT_REJECTED"} detail=${JSON.stringify(detail.slice(0, 180))}`)
}

// S1 — pinned source byte changed, pin UNCHANGED -> SOURCE_PIN_MISMATCH.
try {
	const l = layout("S1")
	const p = join(l.srcDir, "Transition.elm")
	writeFileSync(p, readFileSync(p, "utf8") + "\n", "utf8")
	const r = runAdapter(l)
	reportS("S1", r.status !== 0 && r.out.includes("SOURCE_PIN_MISMATCH"), r.out.trim())
} catch (e) {
	p2Invalid++
	console.log(`SOURCE_CONTROL S1 INVALID ${String(e)}`)
}

// S2 — re-pinned source with an UNSUPPORTED form in the closure -> UNSUPPORTED_ELM_FORM.
try {
	const l = layout("S2")
	const p = join(l.srcDir, "Transition.elm")
	writeFileSync(
		p,
		replaceOnce(
			readFileSync(p, "utf8"),
			"not (List.isEmpty (unresolvedDependencies m item.dependencies))",
			"List.length (unresolvedDependencies m item.dependencies) > 0",
		),
		"utf8",
	)
	repin(l)
	const r = runAdapter(l)
	reportS("S2", r.status !== 0 && r.out.includes("UNSUPPORTED_ELM_FORM"), r.out.trim())
} catch (e) {
	p2Invalid++
	console.log(`SOURCE_CONTROL S2 INVALID ${String(e)}`)
}

// S3 — re-pinned source whose closure reaches the sibling dependenciesSatisfied -> CLOSURE_DRIFT.
try {
	const l = layout("S3")
	const p = join(l.srcDir, "Transition.elm")
	writeFileSync(
		p,
		replaceOnce(
			readFileSync(p, "utf8"),
			"not (List.isEmpty (unresolvedDependencies m item.dependencies))",
			"not (dependenciesSatisfied m item.dependencies)",
		),
		"utf8",
	)
	repin(l)
	const r = runAdapter(l)
	reportS("S3", r.status !== 0 && r.out.includes("CLOSURE_DRIFT"), r.out.trim())
} catch (e) {
	p2Invalid++
	console.log(`SOURCE_CONTROL S3 INVALID ${String(e)}`)
}

// S4 — re-pinned source reading a NON-PROJECTED field (title) -> PROJECTION_DRIFT.
try {
	const l = layout("S4")
	const p = join(l.srcDir, "Transition.elm")
	writeFileSync(
		p,
		replaceOnce(
			readFileSync(p, "utf8"),
			"else if item.state == Blocked && not (List.isEmpty item.blockers) then",
			'else if item.state == Blocked && not (List.isEmpty item.blockers) && item.title == "x" then',
		),
		"utf8",
	)
	repin(l)
	const r = runAdapter(l)
	reportS("S4", r.status !== 0 && r.out.includes("PROJECTION_DRIFT"), r.out.trim())
} catch (e) {
	p2Invalid++
	console.log(`SOURCE_CONTROL S4 INVALID ${String(e)}`)
}

// S5 — re-pinned source with a deliberate semantic change (Decomposed becomes
// terminal): the adapter succeeds, and the REGENERATED model FAILS the
// unchanged verified specification.
try {
	const l = layout("S5")
	const p = join(l.srcDir, "Domain.elm")
	writeFileSync(
		p,
		replaceOnce(
			readFileSync(p, "utf8"),
			"    state == Verified || state == Attested || state == Withdrawn",
			"    state == Verified || state == Attested || state == Withdrawn || state == Decomposed",
		),
		"utf8",
	)
	repin(l)
	const generated = runAdapter(l)
	if (generated.status !== 0) {
		p2Invalid++
		console.log(`SOURCE_CONTROL S5 INVALID adapter_status=${generated.status} detail=${JSON.stringify(generated.out.trim().slice(0, 160))}`)
	} else {
		copyFileSync(join(HERE, SPEC), join(l.vdir, SPEC))
		const v = spawnSync(DAFNY, ["verify", SPEC], { cwd: l.vdir, encoding: "utf8" })
		const out = `${v.stdout}\n${v.stderr}`
		const rejected = !(v.status === 0 && !/Error:/.test(out) && /\b0 errors\b/.test(out))
		const firstError = (out.split("\n").find((line) => line.includes("Error:")) ?? "").trim()
		reportS("S5", rejected, firstError)
	}
} catch (e) {
	p2Invalid++
	console.log(`SOURCE_CONTROL S5 INVALID ${String(e)}`)
}

console.log(`W4_SOURCE_CONTROLS_EXECUTED=${p2Rejected + p2NotRejected + p2Invalid}`)
console.log(`W4_SOURCE_CONTROLS_REJECTED=${p2Rejected}`)
console.log(`W4_SOURCE_CONTROLS_NOT_REJECTED=${p2NotRejected}`)
console.log(`W4_SOURCE_CONTROLS_INVALID=${p2Invalid}`)

const p1Clean = invalid === 0 && survived === 0 && killed === MUTANTS.length
const p2Clean = p2Invalid === 0 && p2NotRejected === 0 && p2Rejected === 5
console.log(`W4_ADVERSE=${p1Clean ? "PASS" : "FAIL"}`)
console.log(`W4_SOURCE_BINDING=${p2Clean ? "PASS" : "FAIL"}`)
process.exit(p1Clean && p2Clean ? 0 : 1)

