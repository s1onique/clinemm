/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C3 — W1 SCOPED canonical gate
 * replay for SP-AUTO-IDENTITY-ORDER.
 *
 * Calls the ACTUAL shared per-scope gate acceptance function
 * (`aa01VerifyCorrespondenceScopeRecord`, the same one the full gate executes)
 * with an INDEPENDENTLY SUPPLIED HEAD/TREE/run. It also exercises named
 * fail-closed negatives on a COPY of the evidence dir: alternate semantic
 * filename, report bound to a different green report, mismatched run/subject,
 * report-only SCOPE for a registered adapter, and the missing-adapter refusal.
 *
 *   bun replay-scoped-gate.ts <evidenceDir> <runId> <head40> <tree40>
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

const gateModule = await import("../../../../tools/formal-verification/gate/vtk-qualify.ts")
const rosterModule = await import("../../../../tools/formal-verification/verification/aa01c3c4.roster.ts")
const verifyScope = gateModule.aa01VerifyCorrespondenceScopeRecord
const registry = rosterModule.AA01_SCOPE_REGISTRY as ReadonlyArray<{
	readonly id: string
	readonly parentRow: string
	readonly witnessSuite: string
	readonly requiredCases: readonly string[]
}>

const REPORT = "sp-aio-source-bound-report.json"
const SEMANTIC = "scope-sp-auto-identity-order-receipt.json"
const SCOPE_ID = "SP-AUTO-IDENTITY-ORDER"

const reportSha = sha256(readFileSync(join(outDir, REPORT)))
const semanticSha = existsSync(join(outDir, SEMANTIC)) ? sha256(readFileSync(join(outDir, SEMANTIC))) : ""

const spec = registry.find((s) => s.id === SCOPE_ID)
if (spec === undefined) {
	process.stdout.write(`SCOPED_REPLAY ${SCOPE_ID}=NO_REGISTRY_SPEC\n`)
	process.exit(1)
}

function recFor(dir: string, over: Record<string, string | undefined> = {}) {
	const semPath = join(dir, SEMANTIC)
	const sha = existsSync(semPath) ? sha256(readFileSync(semPath)) : ""
	const repPath = join(dir, REPORT)
	const repSha = existsSync(repPath) ? sha256(readFileSync(repPath)) : ""
	return {
		row: spec!.parentRow,
		run: runId,
		head,
		tree,
		report: REPORT,
		reportSha: repSha,
		semantic: SEMANTIC as string | undefined,
		semanticSha: sha as string | undefined,
		...over,
	}
}

let allOk = true
try {
	verifyScope(spec, recFor(outDir), outDir, runId, head, tree)
	process.stdout.write(`SCOPED_REPLAY ${SCOPE_ID}=ACCEPTED\n`)
} catch (error) {
	const boundary = (error as { boundary?: string }).boundary ?? String(error)
	process.stdout.write(
		`SCOPED_REPLAY ${SCOPE_ID}=REJECTED boundary=${boundary} detail=${String((error as Error).message).slice(0, 160)}\n`,
	)
	allOk = false
}

// ---- named fail-closed negatives on owned COPIES ---------------------------
const base = mkdtempSync(join(tmpdir(), "aa01-c7c3c2c3-w1-replay-neg-"))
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

	// 1. same-run ALTERNATE semantic filename (rehashed, identical bytes)
	expectReject("alternate_semantic_filename", () => {
		const d = copy("alt-semantic")
		writeFileSync(join(d, "scope-alt-aio-receipt.json"), readFileSync(join(d, SEMANTIC)))
		verifyScope(spec, recFor(d, { semantic: "scope-alt-aio-receipt.json" }), d, runId, head, tree)
	})

	// 2. SCOPE REPORT pointing at a DIFFERENT green report (rehashed)
	expectReject("report_not_bound_by_semantic_receipt", () => {
		const d = copy("alt-report")
		const bytes = readFileSync(join(d, REPORT))
		writeFileSync(join(d, "sp-aio-source-bound-report-alt.json"), bytes)
		verifyScope(
			spec,
			recFor(d, { report: "sp-aio-source-bound-report-alt.json", reportSha: sha256(bytes) }),
			d,
			runId,
			head,
			tree,
		)
	})

	// 3. mismatched run id
	expectReject("mismatched_run", () => {
		verifyScope(spec, recFor(outDir, { run: "foreignrun99" }), outDir, runId, head, tree)
	})

	// 4. mismatched subject head
	expectReject("mismatched_subject_head", () => {
		verifyScope(spec, recFor(outDir, { head: "c".repeat(40) }), outDir, runId, head, tree)
	})

	// 5. report-only SCOPE (SEMANTIC stripped) for the registered adapter
	expectReject("report_only_scope_registered_adapter", () => {
		verifyScope(
			spec,
			recFor(outDir, { semantic: undefined, semanticSha: undefined }),
			outDir,
			runId,
			head,
			tree,
		)
	})

	// 6. MISSING ADAPTER: a required SP with no registered semantic adapter is
	// refused by the fail-closed incomplete-registry guard.
	expectReject("missing_adapter_incomplete_registry", () => {
		const unregistered = registry.find((s) => s.id === "SP-P06-A2-A7-SCOPE")!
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
} finally {
	rmSync(base, { recursive: true, force: true })
}

process.stdout.write(`SCOPED_REPLAY_ALL_OK=${allOk}\n`)
process.exit(allOk ? 0 : 1)
