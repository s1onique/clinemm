/**
 * ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01
 * QUALIFICATION-ONLY SEMANTIC MUTANT + COMPARATOR-CONTROL RUNNER.
 *
 * NEVER edits production or frozen bytes: every mutation is applied to a COPY
 * of the closure inside an outside-repo scratch directory, then the pinned
 * Dafny verifier is run against the mutated copy. The pristine subject is
 * re-hashed before AND after to prove exact restoration.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { compare } from "./opd01c9c2c6.correspondence-comparator"

const VERIF = "tools/formal-verification/verification"
const SCRATCH = "/tmp/c9c2c6-mutants"

/** The transitive closure copied into scratch for every mutant. */
export const CLOSURE: readonly string[] = [
	"opd01c9c2c6.p-ownership-successor.dfy",
	"opd01c9c2c6.p-ownership.harness.dfy",
	"opd01c9c2c5.p-ownership.dfy",
	"opd01c9c2c4.p-interaction.dfy",
	"opd01c9c2c4.p-interaction.harness.dfy",
	"opd01c9c1c10.composed-owner-lifecycle.dfy",
	"opd01c9c1c7.composed-owner-lifecycle.dfy",
	"opd01c9c1c6.composed-owner-lifecycle.dfy",
	"opd01c9c1c5.composed-owner-lifecycle.dfy",
	"opd01c9c1c4.composed-owner-lifecycle.dfy",
	"opd01c9c1.accepted-owner-lifecycle.dfy",
	"opd01c3c8.terminal-admission-atomicity.dfy",
	"opd01c3c3.terminal-application-authority.dfy",
]

const sha = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex")

export interface Mutant {
	id: string
	/** the closure file mutated INSIDE the scratch copy */
	file: string
	find: string
	replace: string
	/** the intended explicit proof obligation / discriminator */
	expect: string
}

/**
 * M1..M6 -- the six required ACTUAL SEMANTIC mutant classes.
 */
export const MUTANTS: readonly Mutant[] = [
	{
		id: "M1_wrong_decision_polarity",
		file: "opd01c9c2c6.p-ownership-successor.dfy",
		find: "if d == P4.DYes then DecYes else DecNo",
		replace: "if d == P4.DYes then DecNo else DecYes",
		expect: "C6_L1/C6_L2 decision polarity (dec == DecYes / dec == DecNo)",
	},
	{
		id: "M2_no_permits_positive_admission",
		file: "opd01c9c2c6.p-ownership-successor.dfy",
		find: "if o.dec == DecYes && !o.admitted then",
		replace: "if (o.dec == DecYes || o.dec == DecNo) && !o.admitted then",
		expect: "C6_L2 MatchedNoCreatesNoPositiveAdmission (a.adm == 0)",
	},
	{
		id: "M3_matched_consumption_absent",
		file: "opd01c9c2c4.p-interaction.dfy",
		find: "PObs(o.comp, 0, o.questionSlot,",
		replace: "PObs(o.comp, o.approvalSlot, o.questionSlot,",
		expect: "frozen C4 consumption: L1/L2 approvalSlot == 0 (slot NOT cleared)",
	},
	{
		id: "M4_consumed_interaction_changes_owner",
		file: "opd01c9c2c6.p-ownership-successor.dfy",
		find: "C6Obs(P4.ApplyP(o.p, P4.OpRespond(d, id)),",
		replace: "C6Obs(P4.ApplyP(P4.ApplyP(o.p, P4.OpRespond(d, id)), P4.OpActivate(RunOccA())),",
		expect: "C6_L5 ownership conservation (generation/owner conserved through the decision)",
	},
	{
		id: "M5_consumed_interaction_dispatches_resume",
		file: "opd01c9c2c4.p-interaction.dfy",
		find: "o.dispatch,\n        (if yes then \"approval_settled_yes\" else \"approval_settled_no\"))",
		replace: "o.dispatch + 1,\n        (if yes then \"approval_settled_yes\" else \"approval_settled_no\"))",
		expect: "C5_L3 / C6 dispatch conservation (r.dispatch == o.dispatch)",
	},
	{
		id: "M6_same_owner_terminal_not_settled",
		file: "opd01c9c2c6.p-ownership-successor.dfy",
		find: "C6Obs(p2, o.wlog + [P4.WTerminal()], o.dec, false, o.adm)",
		replace: "C6Obs(p2, o.wlog, o.dec, false, o.adm)",
		expect: "C6_L6 same-owner terminal settles once (WB(t) == WB(a)+1, eff + 1)",
	},
]

interface VerifyResult {
	exit: number
	out: string
}

function seed(dir: string): void {
	rmSync(dir, { recursive: true, force: true })
	mkdirSync(dir, { recursive: true })
	for (const f of CLOSURE) cpSync(join(VERIF, f), join(dir, f))
}

function verifyIn(dir: string, target: string): VerifyResult {
	try {
		const out = execFileSync(
			"nix",
			["develop", "path:./tools/formal-verification", "-c", "dafny", "verify", join(dir, target)],
			{
				encoding: "utf8",
				env: { ...process.env, XDG_CACHE_HOME: "/tmp/c9c2c6-xdg" },
				stdio: ["ignore", "pipe", "pipe"],
				timeout: 600_000,
			},
		)
		return { exit: 0, out }
	} catch (e: unknown) {
		const err = e as { status?: number; stdout?: string; stderr?: string }
		return { exit: err.status ?? 1, out: `${err.stdout ?? ""}${err.stderr ?? ""}` }
	}
}

/** Both obligations that can catch a mutant: the C6 successor AND the C5
 * lemma-bearing file (a successor verify covers only its own declarations, so
 * the frozen-lemma witness is checked too). */
const TARGETS = ["opd01c9c2c6.p-ownership-successor.dfy", "opd01c9c2c5.p-ownership.dfy"] as const

export interface MutantResult {
	id: string
	file: string
	expect: string
	applied: boolean
	mutationSha256: string
	targetExits: Record<string, number>
	killed: boolean
	discriminator: string
}

function firstFailure(out: string): string {
	const m = out.match(/(Error: [^\n]+)/)
	if (m) return m[1]!.slice(0, 200)
	const t = out.match(/(\d+ errors?)/)
	return t ? t[0] : "no-diagnostic-line"
}

export function runMutants(): MutantResult[] {
	const results: MutantResult[] = []
	for (const mut of MUTANTS) {
		const dir = join(SCRATCH, mut.id)
		seed(dir)
		const path = join(dir, mut.file)
		const original = readFileSync(path, "utf8")
		const mutated = original.replace(mut.find, mut.replace)
		const applied = mutated !== original
		writeFileSync(path, mutated, "utf8")
		const targetExits: Record<string, number> = {}
		let out = ""
		for (const t of TARGETS) {
			const r = verifyIn(dir, t)
			targetExits[t] = r.exit
			if (r.exit !== 0 && out.length === 0) out = r.out
		}
		const killed = Object.values(targetExits).some((e) => e !== 0)
		results.push({
			id: mut.id,
			file: mut.file,
			expect: mut.expect,
			applied,
			mutationSha256: sha(mutated),
			targetExits,
			killed,
			discriminator: killed ? firstFailure(out) : "NOT_KILLED",
		})
	}
	return results
}

export interface ControlResult {
	id: string
	rejected: boolean
	kinds: string[]
}

/** Comparator controls: same-shape disturbances that MUST be rejected. */
export function runComparatorControls(expectedRaw: string, observedRaw: string): ControlResult[] {
	const rows = observedRaw.split(/\r?\n/).filter((l) => l.trim().length > 0 && !l.startsWith("OPD01C9C2C6_"))
	const mutateRow = (index: number, fn: (r: string) => string): string =>
		rows.map((r, i) => (i === index ? fn(r) : r)).join("\n")
	const setField = (row: string, field: string, value: string): string =>
		row.replace(new RegExp(`\\|${field}=[^|]*`), `|${field}=${value}`)
	const controls: Array<{ id: string; observed: string }> = [
		{ id: "duplicate_row_id", observed: `${rows.join("\n")}\n${rows[0]}` },
		{ id: "duplicate_field_key", observed: mutateRow(0, (r) => `${r}|gen=2`) },
		{ id: "missing_row", observed: rows.slice(1).join("\n") },
		{ id: "extra_row", observed: `${rows.join("\n")}\nEXTRA_99_ROW|gen=1` },
		{ id: "row_order_swapped", observed: [rows[1]!, rows[0]!, ...rows.slice(2)].join("\n") },
		{ id: "type_bool_violation", observed: mutateRow(0, (r) => setField(r, "ownerBound", "yes")) },
		{ id: "enum_violation", observed: mutateRow(0, (r) => setField(r, "dec", "maybe")) },
		{ id: "zero_below_floor", observed: mutateRow(0, (r) => setField(r, "ownerOcc", "0")) },
		{ id: "malformed_line", observed: `${rows.join("\n")}\nNOT_A_ROW` },
		{ id: "wrong_owner_value", observed: mutateRow(0, (r) => setField(r, "ownerOcc", "12")) },
		{ id: "wrong_decision_value", observed: mutateRow(2, (r) => setField(r, "dec", "no")) },
		{ id: "wrong_generation_value", observed: mutateRow(0, (r) => setField(r, "gen", "3")) },
		{ id: "wrong_terminal_value", observed: mutateRow(4, (r) => setField(r, "eff", "1")) },
		{ id: "stale_identity", observed: mutateRow(1, (r) => setField(r, "aSlot", "1002")) },
	]
	return controls.map((c) => {
		const r = compare(expectedRaw, c.observed)
		const kinds = [
			...r.problems.map((p) => p.kind),
			...(r.mismatches.length > 0 ? ["semantic_mismatch"] : []),
		]
		return { id: c.id, rejected: kinds.length > 0, kinds: Array.from(new Set(kinds)) }
	})
}

// ---------------------------------------------------------------------------
// MAIN
// ---------------------------------------------------------------------------
if (process.argv[1]?.endsWith("opd01c9c2c6.mutants.ts")) {
	const before: Record<string, string> = {}
	for (const f of CLOSURE) before[f] = sha(readFileSync(join(VERIF, f), "utf8"))

	const baseDir = join(SCRATCH, "BASELINE")
	seed(baseDir)
	const baseExits: Record<string, number> = {}
	for (const t of TARGETS) baseExits[t] = verifyIn(baseDir, t).exit
	console.log(
		`C6_MUTANTS|baseline=${JSON.stringify(baseExits)}|pass=${Object.values(baseExits).every((e) => e === 0)}`,
	)

	const mutants = runMutants()
	for (const m of mutants) {
		console.log(
			`C6_MUTANT|id=${m.id}|applied=${m.applied}|killed=${m.killed}|exit=${JSON.stringify(m.targetExits)}|sha=${m.mutationSha256}|discriminator=${m.discriminator}`,
		)
	}
	const allKilled = mutants.every((m) => m.killed && m.applied)
	console.log(`C6_MUTANTS|all_killed=${allKilled}|count=${mutants.length}`)

	const EV = "docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C6-P-PLUS-MINUS-REAL-SEAM-EXECUTABLE-CLOSURE-01/evidence"
	const expectedRaw = readFileSync(`${EV}/expected.raw`, "utf8")
	const observedRaw = readFileSync(`${EV}/observed.transcript`, "utf8")
	const controls = runComparatorControls(expectedRaw, observedRaw)
	for (const c of controls) console.log(`C6_CONTROL|id=${c.id}|rejected=${c.rejected}|kinds=${c.kinds.join(",")}`)
	console.log(`C6_CONTROLS|all_rejected=${controls.every((c) => c.rejected)}|count=${controls.length}`)

	let restored = true
	for (const f of CLOSURE) {
		if (sha(readFileSync(join(VERIF, f), "utf8")) !== before[f]) {
			restored = false
			console.log(`C6_RESTORE|MISMATCH|${f}`)
		}
	}
	console.log(`C6_RESTORE|exact=${restored}`)
	console.log(
		`C6_MUTANTS_STATUS=${allKilled && restored && controls.every((c) => c.rejected) ? "GREEN" : "RED"}`,
	)
}
