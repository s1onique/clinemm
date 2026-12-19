/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C2 — SCOPED canonical gate replay.
 *
 * Calls the ACTUAL shared per-scope gate acceptance function
 * (`aa01VerifyCorrespondenceScopeRecord`, the same one the full gate executes)
 * for the two validated C5 scopes, with an INDEPENDENTLY SUPPLIED
 * HEAD/TREE/run. It also exercises the named fail-closed negatives on a COPY of
 * the evidence dir: alternate semantic filename, report bound to a different
 * green report, mismatched run/subject, and the missing-adapter refusal.
 */
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

const outDir = resolve(process.argv[2] ?? "")
const runId = process.argv[3] ?? ""
const head = process.argv[4] ?? ""
const tree = process.argv[5] ?? ""
if (outDir.length === 0 || runId.length === 0 || !/^[0-9a-f]{40}$/.test(head) || !/^[0-9a-f]{40}$/.test(tree)) {
	process.stderr.write("FAIL-CLOSED: <evidenceDir> <runId> <head40> <tree40> are required\n")
	process.exit(4)
}

const gateModule = await import("../../../tools/formal-verification/gate/vtk-qualify.ts")
const rosterModule = await import("../../../tools/formal-verification/verification/aa01c3c4.roster.ts")
const verifyScope = gateModule.aa01VerifyCorrespondenceScopeRecord
const registry = rosterModule.AA01_SCOPE_REGISTRY as ReadonlyArray<{
	readonly id: string
	readonly parentRow: string
	readonly witnessSuite: string
	readonly requiredCases: readonly string[]
}>

const REPORT = "vitest-agents-source.json"
const reportSha = sha256(readFileSync(join(outDir, REPORT)))

interface ScopeCase {
	readonly id: string
	readonly semantic: string
}
const SCOPES: readonly ScopeCase[] = [
	{ id: "SP-X14-3D-REAL-PARSER", semantic: "scope-sp-x14-3d-real-parser-receipt.json" },
	{ id: "SP-S02-BARRIER", semantic: "scope-sp-s02-barrier-receipt.json" },
]

const specOf = (id: string) => registry.find((s) => s.id === id)

function recFor(dir: string, c: ScopeCase, over: Record<string, string | undefined> = {}) {
	const spec = specOf(c.id)
	if (spec === undefined) throw new Error(`unregistered scope ${c.id}`)
	const semPath = join(dir, c.semantic)
	const semanticSha = existsSync(semPath) ? sha256(readFileSync(semPath)) : ""
	return {
		spec,
		rec: {
			row: spec.parentRow,
			run: runId,
			head,
			tree,
			report: REPORT,
			reportSha,
			semantic: c.semantic as string | undefined,
			semanticSha: semanticSha as string | undefined,
			...over,
		},
	}
}

let allOk = true
for (const c of SCOPES) {
	const spec = specOf(c.id)
	if (spec === undefined) {
		process.stdout.write(`SCOPED_REPLAY ${c.id}=NO_REGISTRY_SPEC\n`)
		allOk = false
		continue
	}
	const { rec } = recFor(outDir, c)
	try {
		verifyScope(spec, rec, outDir, runId, head, tree)
		process.stdout.write(`SCOPED_REPLAY ${c.id}=ACCEPTED\n`)
	} catch (error) {
		const boundary = (error as { boundary?: string }).boundary ?? String(error)
		process.stdout.write(
			`SCOPED_REPLAY ${c.id}=REJECTED boundary=${boundary} detail=${String((error as Error).message).slice(0, 160)}\n`,
		)
		allOk = false
	}
}

// ---- named fail-closed negatives on owned COPIES ---------------------------
const base = mkdtempSync(join(tmpdir(), "aa01-c7c3c2c2-replay-neg-"))
const expectReject = (label: string, body: () => void): void => {
	try {
		body()
		process.stdout.write(`REPLAY_NEG ${label}=ACCEPTED_UNEXPECTED\n`)
		allOk = false
	} catch (error) {
		const boundary = (error as { boundary?: string }).boundary ?? "UNKNOWN"
		process.stdout.write(`REPLAY_NEG ${label}=REJECTED boundary=${boundary}\n`)
		if (boundary !== "AA01_DETAIL_INTEGRITY") allOk = false
	}
}
try {
	const copy = (name: string): string => {
		const d = join(base, name)
		cpSync(outDir, d, { recursive: true })
		return d
	}
	const x14 = SCOPES[0]!

	// 1. same-run ALTERNATE semantic filename (rehashed, identical bytes)
	expectReject("alternate_semantic_filename", () => {
		const d = copy("alt-semantic")
		writeFileSync(join(d, "scope-alt-x14-receipt.json"), readFileSync(join(d, x14.semantic)))
		const { spec, rec } = recFor(d, x14, { semantic: "scope-alt-x14-receipt.json" })
		verifyScope(spec, rec, d, runId, head, tree)
	})

	// 2. SCOPE REPORT pointing at a DIFFERENT green report (rehashed)
	expectReject("report_not_bound_by_semantic_receipt", () => {
		const d = copy("alt-report")
		const bytes = readFileSync(join(d, REPORT))
		writeFileSync(join(d, "vitest-agents-source-alt.json"), bytes)
		const { spec, rec } = recFor(d, x14, {
			report: "vitest-agents-source-alt.json",
			reportSha: sha256(bytes),
		})
		verifyScope(spec, rec, d, runId, head, tree)
	})

	// 3. mismatched run id
	expectReject("mismatched_run", () => {
		const { spec, rec } = recFor(outDir, x14, { run: "foreignrun99" })
		verifyScope(spec, rec, outDir, runId, head, tree)
	})

	// 4. mismatched subject head
	expectReject("mismatched_subject_head", () => {
		const { spec, rec } = recFor(outDir, x14, { head: "c".repeat(40) })
		verifyScope(spec, rec, outDir, runId, head, tree)
	})

	// 5. MISSING ADAPTER: a required SP with no registered semantic adapter is
	// refused by the fail-closed incomplete-registry guard.
	expectReject("missing_adapter_incomplete_registry", () => {
		const unregistered = specOf("SP-AUTO-IDENTITY-ORDER")!
		verifyScope(
			unregistered,
			{
				row: unregistered.parentRow,
				run: runId,
				head,
				tree,
				report: REPORT,
				reportSha,
				semantic: undefined,
				semanticSha: undefined,
			},
			outDir,
			runId,
			head,
			tree,
		)
	})

	// 6. report-only SCOPE (SEMANTIC stripped) for a registered adapter
	expectReject("report_only_scope_registered_adapter", () => {
		const { spec, rec } = recFor(outDir, x14, { semantic: undefined, semanticSha: undefined })
		verifyScope(spec, rec, outDir, runId, head, tree)
	})
} finally {
	rmSync(base, { recursive: true, force: true })
}

process.stdout.write(`SCOPED_REPLAY_ALL_OK=${allOk}\n`)
process.exit(allOk ? 0 : 1)
