// ACT-CLINEMM-CTX-01-C2 — SEMANTIC MUTATION CAMPAIGN (repair-specific).
//
//  * M15..M20 are PAIRED: ONE model mutant (a disposable copy of the verified
//    ctx01c2.bounded-lifecycle.dfy, checked with `dafny verify`) AND ONE
//    independently mutated PRODUCTION variant (the real source, restored
//    byte-exactly after the run) checked by the real CTX-C2 witness suites.
//  * P-M05/P-M06 are PRODUCTION integration controls.
//
//   PROOF_DETECTED / DETECTED — the verifier / the real suite caught the change.
//   SURVIVED                   — a real residual (must be zero at closure).
//
//   ~/.bun/bin/bun tools/formal-verification/verification/ctx01c2.mutation-campaign.ts <out.json>
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const BUN = `${process.env.HOME}/.bun/bin/bun`
const DAFNY = "/run/current-system/sw/bin/dafny"
const MODEL = "tools/formal-verification/verification/ctx01c2.bounded-lifecycle.dfy"
const DISPOSABLE = "tools/formal-verification/.ctx01c2mutants"
const REPORT = "apps/vscode/src/sdk/context-accounting-report.ts"
const RUNTIME = "sdk/packages/agents/src/agent-runtime.ts"
const COORD = "apps/vscode/src/sdk/sdk-session-event-coordinator.ts"

const VS = "apps/vscode"
const C2_FILES = [
	"src/sdk/__tests__/context-accounting-c2-lifetime.test.ts",
	"src/sdk/__tests__/context-accounting-c2-coverage.test.ts",
	"src/sdk/__tests__/context-accounting-c2-capacity.test.ts",
	"src/sdk/__tests__/context-accounting-c2-q03-receiving.test.ts",
]

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

interface Edit {
	readonly old: string
	readonly new: string
}
interface ModelMutant {
	readonly id: string
	readonly target: string
	readonly edits: readonly Edit[]
}
interface ProdMutant {
	readonly id: string
	readonly file: string
	readonly target: string
	readonly edits: readonly Edit[]
	readonly files: readonly string[]
}

/** FROZEN model roster (M15..M20). */
const MODEL_MUTANTS: readonly ModelMutant[] = [
	{
		id: "M15",
		target: "Admit: cache absence (both caches evicted) mints admission authority",
		edits: [
			{
				old: "function Admit(reg: Registry, s: ScopeId): Registry\n{\n  if IsAuthorised(reg, s) then",
				new: "function Admit(reg: Registry, s: ScopeId): Registry\n{\n  if IsAuthorised(reg, s) || (s !in reg.retired && s !in reg.snapshots) then",
			},
		],
	},
	{
		id: "M16",
		target: "Complete: lost-evidence authority entry is treated as complete again",
		edits: [
			{
				old: "  IsAuthorised(reg, s) && !reg.auth[s].lostEvidence && s in reg.requests && reg.requests[s] > 0",
				new: "  IsAuthorised(reg, s) && s in reg.requests && reg.requests[s] > 0",
			},
		],
	},
	{
		id: "M17",
		target: "Complete: completeness without any admitted observation",
		edits: [
			{
				old: "  IsAuthorised(reg, s) && !reg.auth[s].lostEvidence && s in reg.requests && reg.requests[s] > 0",
				new: "  IsAuthorised(reg, s) && !reg.auth[s].lostEvidence",
			},
		],
	},
	{
		id: "M18",
		target: "ReportedAvailable: a MISSING final cumulative observation still exact",
		edits: [
			{
				old: "  |sequence| > 0 && finalKnown && !Decreased(sequence) && !lost",
				new: "  |sequence| > 0 && !Decreased(sequence) && !lost",
			},
		],
	},
	{
		id: "M19",
		target: "ReportedAvailable: a DECREASING/reset cumulative sequence still exact",
		edits: [
			{
				old: "  |sequence| > 0 && finalKnown && !Decreased(sequence) && !lost",
				new: "  |sequence| > 0 && finalKnown && !lost",
			},
		],
	},
	{
		id: "M20",
		target: "HasPercentage: a missing/zero denominator still renders a percentage",
		edits: [
			{ old: "  reading.OccupancyKnown? && reading.denominator > 0", new: "  reading.OccupancyKnown?" },
		],
	},
]

/** FROZEN production roster (M15..M20 production counterparts + P-M05/P-M06). */
const PROD_MUTANTS: readonly ProdMutant[] = [
	{
		id: "M15",
		file: REPORT,
		target: "admission: a scope without AUTHORITY is admitted (cache absence mints authority)",
		edits: [
			{
				old: "\t\tconst live = liveScopes.get(scopeKey)\n\t\tif (live === undefined) return undefined",
				new: "\t\tconst live = liveScopes.get(scopeKey) ?? { lostEvidence: false }",
			},
		],
		files: C2_FILES,
	},
	{
		id: "M16",
		file: REPORT,
		target: "admission: the LOST-EVIDENCE marker on the authority entry is ignored",
		edits: [
			{
				old: "\t\tif (live.lostEvidence) accumulator.noteLostPriorEvidence()",
				new: "\t\t// mutated: lost evidence forgotten",
			},
		],
		files: C2_FILES,
	},
	{
		id: "M17",
		file: REPORT,
		target: "coverage: unidentified deliveries no longer prevent an overall complete result",
		edits: [{ old: "unidentifiedDeliveries === 0 &&", new: "true && /* mutated */" }],
		files: C2_FILES,
	},
	{
		id: "M18",
		file: REPORT,
		target: "coverage: a MISSING final cumulative observation still yields exact expenditure",
		edits: [
			{
				old: ": this.cumulativeDecreased || !finalReportedInputKnown || lostEvidence",
				new: ": this.cumulativeDecreased || lostEvidence",
			},
		],
		files: C2_FILES,
	},
	{
		id: "M19",
		file: REPORT,
		target: "coverage: a DECREASING/reset cumulative sequence still yields exact expenditure",
		edits: [
			{
				old: ": this.cumulativeDecreased || !finalReportedInputKnown || lostEvidence",
				new: ": !finalReportedInputKnown || lostEvidence",
			},
		],
		files: C2_FILES,
	},
	{
		id: "M20",
		file: RUNTIME,
		target: "capacity: the nominal WINDOW is preferred over the declared input BUDGET",
		edits: [
			{
				old:
					"\tif (budget !== undefined) {\n\t\treturn { value: budget, scope: \"inputBudget\", ...(window !== undefined ? { window } : {}) }\n\t}\n\tif (window !== undefined) return { value: window, scope: \"modelWindow\", window }",
				new:
					"\tif (window !== undefined) return { value: window, scope: \"modelWindow\", window }\n\tif (budget !== undefined) {\n\t\treturn { value: budget, scope: \"inputBudget\", ...(window !== undefined ? { window } : {}) }\n\t}",
			},
		],
		files: C2_FILES,
	},
	{
		id: "P-M05",
		file: RUNTIME,
		target: "producer: the request-bound window/budget observation is REMOVED",
		edits: [
			{
				old: "\tconst window = valid(info.contextWindow)\n\tconst budget = valid(info.maxInputTokens)",
				new:
					"\tconst window = undefined as number | undefined\n\tconst budget = undefined as number | undefined",
			},
		],
		files: ["src/sdk/__tests__/context-accounting-c2-capacity.test.ts"],
	},
	{
		id: "P-M06",
		file: COORD,
		target: "receiving: the owner/liveness fence admits a STALE identified delivery",
		edits: [
			{
				old: "if (owningOccurrence !== this.acceptedOwnerRunId) return",
				new: "if (owningOccurrence !== this.acceptedOwnerRunId) void owningOccurrence",
			},
		],
		files: ["src/sdk/__tests__/context-accounting-c2-q03-receiving.test.ts"],
	},
]

function runVitest(files: readonly string[]): { status: number | null; tail: string } {
	const run = spawnSync(BUN, ["run", "--cwd", VS, "vitest", "run", ...files], {
		encoding: "utf8",
		timeout: 300_000,
	})
	const combined = `${run.stdout ?? ""}${run.stderr ?? ""}`
	const lines = combined.trim().split("\n")
	return { status: run.status, tail: lines.slice(-4).join(" | ").slice(0, 240) }
}

interface VariantResult {
	readonly id: string
	readonly kind: "model" | "production"
	readonly status: "PROOF_DETECTED" | "DIFFERENTIAL_DETECTED" | "DETECTED" | "SURVIVED" | "ANCHOR_MISSING"
	readonly detail: string
}

const out = process.argv[2]
if (out === undefined) {
	console.error("usage: ctx01c2.mutation-campaign.ts <out.json>")
	process.exit(2)
}

const results: VariantResult[] = []
const problems: string[] = []

// ---- 0. BASELINE: the unmutated suites must pass ---------------------------
const baseline = runVitest(C2_FILES)
console.log(`baseline c2 suites: exit ${baseline.status} ${baseline.tail}`)
if (baseline.status !== 0) {
	console.error("BASELINE FAILED — no mutation evidence is admissible")
	process.exit(1)
}

// ---- 1. MODEL mutants (disposable copies) -----------------------------------
mkdirSync(DISPOSABLE, { recursive: true })
const pristineModel = readFileSync(MODEL, "utf8")
const modelSha = sha256(pristineModel)
for (const mutant of MODEL_MUTANTS) {
	let text = pristineModel
	let anchored = true
	for (const edit of mutant.edits) {
		const hits = text.split(edit.old).length - 1
		if (hits !== 1) {
			anchored = false
			problems.push(`${mutant.id} model anchor hits=${hits}`)
			break
		}
		text = text.replace(edit.old, edit.new)
	}
	if (!anchored) {
		results.push({ id: mutant.id, kind: "model", status: "ANCHOR_MISSING", detail: mutant.target })
		continue
	}
	const file = join(DISPOSABLE, `${mutant.id}.dfy`)
	writeFileSync(file, text)
	const run = spawnSync(DAFNY, ["verify", file], { encoding: "utf8", timeout: 300_000 })
	const output = `${run.stdout ?? ""}${run.stderr ?? ""}`
	const errors = Number((/(\d+) errors?/.exec(output) ?? ["0 errors", "0"])[1])
	const summary = (output.match(/Dafny program verifier finished with[^\n]*/) ?? ["(no summary)"])[0]
	results.push({
		id: mutant.id,
		kind: "model",
		status: errors > 0 ? "PROOF_DETECTED" : "SURVIVED",
		detail: `${mutant.target} — ${summary}`,
	})
	console.log(`${mutant.id} model: ${errors > 0 ? "PROOF_DETECTED" : "SURVIVED"} (${summary})`)
	rmSync(file, { force: true })
}
rmSync(DISPOSABLE, { recursive: true, force: true })
if (sha256(readFileSync(MODEL, "utf8")) !== modelSha) problems.push("model file changed during campaign")

// ---- 2. PRODUCTION mutants (restored byte-exactly after each variant) ------
for (const mutant of PROD_MUTANTS) {
	const original = readFileSync(mutant.file, "utf8")
	const originalSha = sha256(original)
	let text = original
	let anchored = true
	for (const edit of mutant.edits) {
		const hits = text.split(edit.old).length - 1
		if (hits !== 1) {
			anchored = false
			problems.push(`${mutant.id} production anchor hits=${hits} in ${mutant.file}`)
			break
		}
		text = text.replace(edit.old, edit.new)
	}
	if (!anchored) {
		results.push({ id: mutant.id, kind: "production", status: "ANCHOR_MISSING", detail: mutant.target })
		continue
	}
	try {
		writeFileSync(mutant.file, text)
		const run = runVitest(mutant.files)
		const status = run.status === 0 ? "SURVIVED" : "DETECTED"
		results.push({ id: mutant.id, kind: "production", status, detail: `${mutant.target} — ${run.tail}` })
		console.log(`${mutant.id} production: ${status} (exit ${run.status})`)
	} finally {
		writeFileSync(mutant.file, original)
		if (sha256(readFileSync(mutant.file, "utf8")) !== originalSha) {
			problems.push(`${mutant.id} RESTORE FAILED for ${mutant.file}`)
		}
	}
}

// ---- 3. re-verify the restored baseline ------------------------------------
const restored = runVitest(C2_FILES)
if (restored.status !== 0) problems.push("restored baseline suites failed")
console.log(`restored baseline: exit ${restored.status}`)

// ---- 4. report -------------------------------------------------------------
const survived = results.filter((r) => r.status === "SURVIVED" || r.status === "ANCHOR_MISSING")
writeFileSync(
	out,
	JSON.stringify(
		{
			modelSha,
			baseline: baseline.status,
			restored: restored.status,
			variants: results,
			problems,
			pairedIds: [...MODEL_MUTANTS.map((m) => m.id)],
			productionOnly: PROD_MUTANTS.filter((m) => m.id.startsWith("P-")).map((m) => m.id),
		},
		null,
		2,
	),
)
console.log(`variants: ${results.length}; survivors: ${survived.length}; problems: ${problems.length}`)
if (survived.length > 0 || problems.length > 0) {
	for (const p of problems) console.error(`PROBLEM: ${p}`)
	console.error("MUTATION CAMPAIGN: FAIL")
	process.exit(1)
}
console.log("MUTATION CAMPAIGN: PASS")


