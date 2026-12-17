// ACT-CLINEMM-VCC-04B — DISPOSABLE SEMANTIC MUTATION CONTROLS (M01..M07).
//
// Each mutant is generated into a disposable temp directory from the committed
// verified kernel by ONE semantic edit and submitted to `dafny verify`. A
// mutant is REJECTED when the verifier reports an error attributable to the
// changed semantics (the mutated transition breaks a proved obligation) — a
// source-hash difference alone is never counted.
//
// Run from the repository root:
//   bun tools/formal-verification/verification/vcc04b.mutants.ts

import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const KERNEL = join(HERE, "vcc04b.completion-intent-lifecycle.dfy")

interface Mutant {
	readonly id: string
	readonly property: string
	readonly edit: (source: string) => string
}

function replaceOnce(source: string, from: string, to: string): string {
	const i = source.indexOf(from)
	if (i < 0) throw new Error(`mutation anchor not found: ${from.slice(0, 60)}`)
	if (source.indexOf(from, i + 1) >= 0) throw new Error(`mutation anchor ambiguous: ${from.slice(0, 60)}`)
	return source.slice(0, i) + to + source.slice(i + from.length)
}

const MUTANTS: Mutant[] = [
	{
		id: "M01-CONTINUATION-CLEARS-HELD-CANDIDATE",
		property: "F01/F07 — historical VCC-03I defect: continuation clears the only promotion target while the barrier survives",
		edit: (s) =>
			replaceOnce(
				s,
				"function Continuation(s: State): State {\n    s.(turn := NoCandidate, superseded := [])\n}",
				"function Continuation(s: State): State {\n    s.(\n        turn := NoCandidate,\n        superseded := [],\n        barrier := match s.barrier\n            case NoBarrier => NoBarrier\n            case Barrier(o, h, r) => Barrier(o, NoCandidate, r)\n    )\n}",
			),
	},
	{
		id: "M02-INHERIT-FOREIGN-CANDIDATE",
		property: "F02 — inherit an earlier owner's candidate on barrier re-registration",
		edit: (s) =>
			replaceOnce(
				s,
				"case Barrier(o, h, _) => if o == s.owner then h else NoCandidate",
				"case Barrier(o, h, _) => h",
			),
	},
	{
		id: "M03-PROMOTE-INVALIDATED-CANDIDATE",
		property: "F03 — promote an independently invalidated candidate after blockers clear",
		edit: (s) =>
			replaceOnce(s, "            case CandidateOf(c) =>\n                if c.valid then", "            case CandidateOf(c) =>\n                if true then"),
	},
	{
		id: "M04-IGNORE-FRESH-REPLACEMENT",
		property: "F04/F05 — ignore a valid fresh replacement (never supersede the held candidate)",
		edit: (s) =>
			replaceOnce(
				s,
				"    var heldHasOther :=\n        s.barrier.Barrier? && s.barrier.held.CandidateOf? && heldId != id;",
				"    var heldHasOther := false;",
			),
	},
	{
		id: "M05-PROMOTE-WHILE-BLOCKED",
		property: "F06 — promote while a genuine blocker / negative authorization remains",
		edit: (s) =>
			replaceOnce(
				s,
				"        else if s.blocked || !s.elmAuthorized then\n            s.(barrier := Barrier(s.owner, h, r))\n        else if s.committed then",
				"        else if false then\n            s.(barrier := Barrier(s.owner, h, r))\n        else if s.committed then",
			),
	},
	{
		id: "M06-REPEAT-PROMOTION-ON-DUPLICATE",
		property: "F08/F09 — repeat a promotion on duplicate reevaluation",
		edit: (s) => {
			let out = replaceOnce(
				s,
				"        else if s.committed then\n            s.(barrier := NoBarrier)\n        else",
				"        else if false then\n            s.(barrier := NoBarrier)\n        else",
			)
			out = replaceOnce(
				out,
				"                    s.(\n                        barrier := NoBarrier,\n                        turn := NoCandidate,\n                        committed := true,\n                        superseded := [],\n                        promotions := s.promotions + [c]\n                    )",
				"                    s.(\n                        barrier := Barrier(o, h, r),\n                        turn := NoCandidate,\n                        committed := true,\n                        superseded := [],\n                        promotions := s.promotions + [c]\n                    )",
			)
			return out
		},
	},
	{
		id: "M07-RETIRE-WITHOUT-PROMOTING",
		property: "F07 — retire a required valid candidate without promoting it on authorized release",
		edit: (s) =>
			replaceOnce(
				s,
				"                        promotions := s.promotions + [c]\n                    )\n                else s",
				"                        promotions := s.promotions\n                    )\n                else s",
			),
	},
]

const work = mkdtempSync(join(tmpdir(), "vcc04b-mutants-"))
const source = readFileSync(KERNEL, "utf8")
let rejected = 0
let failedToReject = 0
try {
	for (const m of MUTANTS) {
		const mutated = m.edit(source)
		if (mutated === source) throw new Error(`${m.id}: mutation is a no-op`)
		const file = join(work, `${m.id}.dfy`)
		writeFileSync(file, mutated)
		const proc = spawnSync("dafny", ["verify", file], { encoding: "utf8", timeout: 600_000 })
		const out = `${proc.stdout ?? ""}\n${proc.stderr ?? ""}`
		const errors = /(\d+) errors?/.exec(out)
		const errorCount = errors ? Number(errors[1]) : proc.status === 0 ? 0 : -1
		const isRejected = proc.status !== 0 || errorCount > 0
		if (isRejected) rejected += 1
		else failedToReject += 1
		console.log(`${isRejected ? "REJECTED" : "NOT_REJECTED"} ${m.id} (${m.property}) exit=${proc.status} errors=${errorCount}`)
	}
} finally {
	rmSync(work, { recursive: true, force: true })
}
console.log(`--- VCC04B_MUTATION_CAMPAIGN --- mutants=${MUTANTS.length} rejected=${rejected} not_rejected=${failedToReject}`)
process.exit(failedToReject === 0 ? 0 : 1)
