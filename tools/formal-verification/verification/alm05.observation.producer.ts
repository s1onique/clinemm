/**
 * ACT-CLINEMM-ALM-05-C10 — W1d FRESH PER-INVOCATION OBSERVATION PRODUCER.
 *
 * Runs the REAL E/R witness commands with the opt-in observation emitter bound
 * to a NEW confined `observations.jsonl` inside the invocation root, capturing
 * each child's raw exit/stdout/stderr and the frozen subject fingerprint. It
 * never consumes an inherited JSONL, never invents expected values and never
 * mints a verdict: a nonzero child or an absent/empty observation artifact is a
 * FAILURE (exit 1).
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, isAbsolute, join } from "node:path"

const ELM_DOMAIN = "apps/vscode/elm/learn-decision-authority/src/Domain.elm"
const TS_TOOLS = "sdk/packages/shared/src/llms/tools.ts"

/** The REAL witnesses that emit observation rows (module-correct cwd below). */
const WITNESS_ROSTER: readonly {
	readonly id: string
	readonly cwd: string
	readonly file: string
	readonly mode: "test" | "script"
}[] = [
	{ id: "alm05c6.q02-q16-controls", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c6.q02-q16-controls.test.ts", mode: "test" },
	{ id: "alm05c6.q01-real-host-decision", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c6.q01-real-host-decision.test.ts", mode: "test" },
	{ id: "alm05c6.q04-executed-untrusted-envelope", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c6.q04-executed-untrusted-envelope.test.ts", mode: "test" },
	{ id: "alm05c6.q05-q13-authority-freshness", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c6.q05-q13-authority-freshness.test.ts", mode: "test" },
	{ id: "alm05c7.q07-q11-recovery-controlplane", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c7.q07-q11-recovery-controlplane.test.ts", mode: "test" },
	{ id: "alm05c8.q-remaining-receiving", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c8.q-remaining-receiving.test.ts", mode: "test" },
	{ id: "alm05c5.q15-full-composition", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c5.q15-full-composition.test.ts", mode: "test" },
	// C10/W2e: the real admitted-unknown-execution refusal witness (R:Q14).
	{ id: "alm05c10.w2e.q14-admitted-unknown-exec", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts", mode: "test" },
	// C10/W2f: the real host-gate refusal -> adapter -> translator -> renderer
	// witness for BOTH command tool routes (R:Q15).
	{ id: "alm05c10.w2f.q15-refusal-renderer", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c10.w2f.q15-refusal-renderer.witness.test.ts", mode: "test" },
	// C11/W1a — the SIX previously missing R owners. C10's joined run observed 30
	// rows and reported these six cells (Q05, Q06b, Q06c, Q08, Q09, Q13) as
	// MISSING because their emitting owners were absent from this roster.
	{ id: "alm05c4.trust-recovery-witnesses", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c4.trust-recovery-witnesses.test.ts", mode: "test" },
	{ id: "alm05c7.q06-mixed-batch-dispatch", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c7.q06-mixed-batch-dispatch.test.ts", mode: "test" },
	{ id: "alm05c10.w2b.q06b-c.witness", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c10.w2b.q06b-c.witness.test.ts", mode: "test" },
	{ id: "alm05c8.q08-replay-idempotence", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c8.q08-replay-idempotence.test.ts", mode: "test" },
	{ id: "alm05c7.q08-terminal-replay-receiving", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts", mode: "test" },
	{ id: "alm05c6.q13-held-learn-off", cwd: "apps/vscode", file: "src/sdk/__tests__/alm05c6.q13-held-learn-off.test.ts", mode: "test" },
	// T arm — the real CONSERVATION producer (ALM-03/ALM-04 rosters + frozen corpus).
	{
		id: "alm05.t-conservation",
		cwd: ".",
		file: "tools/formal-verification/status/alm05.correspondence.conservation.ts",
		mode: "script",
	},
]

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

function argOf(argv: readonly string[], flag: string): string | undefined {
	const index = argv.indexOf(flag)
	return index < 0 ? undefined : argv[index + 1]
}

/** Frozen subject fingerprint over the canonical input roster. */
async function rosterDigest(repoRoot: string): Promise<string> {
	const { ALM05_CORRESPONDENCE_INPUT_ROSTER } = await import("./alm05.correspondence.manifest.ts")
	const parts: string[] = []
	const seen = new Set<string>()
	const add = (relativePath: string) => {
		if (seen.has(relativePath)) return
		seen.add(relativePath)
		parts.push(`${relativePath}:${sha256(readFileSync(join(repoRoot, relativePath), "utf8"))}`)
	}
	for (const candidate of ALM05_CORRESPONDENCE_INPUT_ROSTER) add(String(candidate))
	for (const extra of [ELM_DOMAIN, TS_TOOLS]) add(extra)
	return sha256(parts.join("\n"))
}

async function main(): Promise<number> {
	const argv = process.argv.slice(2)
	const invocationRoot = argOf(argv, "--invocation-root")
	const runId = argOf(argv, "--run-id")
	if (invocationRoot === undefined || runId === undefined) {
		process.stderr.write("usage: --invocation-root <dir> --run-id <id>\n")
		return 2
	}
	const repoRoot = process.cwd()
	const outDir = isAbsolute(invocationRoot) ? invocationRoot : join(repoRoot, invocationRoot)
	const observations = join(outDir, "observations.jsonl")
	// FRESH per invocation: reusing a prior invocation root is refused.
	if (existsSync(observations)) {
		process.stderr.write(`alm05_observation_producer: refusing to reuse ${invocationRoot}/observations.jsonl\n`)
		return 2
	}
	mkdirSync(outDir, { recursive: true })
	const sourceDigest = await rosterDigest(repoRoot)

	// Producer-side provenance binding, installed by a per-invocation PRELOAD so
	// the REAL witness modules emit the provenance they actually observed.
	const preload = join(outDir, "observation-binding.preload.ts")
	const emitterModule = join(repoRoot, "apps/vscode/src/sdk/__tests__/alm05.observations.emitter.ts")
	writeFileSync(
		preload,
		[
			`import { bindAlm05ObservationContext } from ${JSON.stringify(emitterModule)}`,
			"bindAlm05ObservationContext({",
			"  sourceDigest: process.env.ALM05_OBSERVATION_SOURCE_DIGEST ?? '',",
			"  runId: process.env.ALM05_OBSERVATION_RUN_ID ?? '',",
			"  witnessId: process.env.ALM05_OBSERVATION_WITNESS_ID ?? '',",
			"})",
			"",
		].join("\n"),
		"utf8",
	)

	const children: Record<string, unknown>[] = []
	let failed = false
	for (const witness of WITNESS_ROSTER) {
		const environment = {
			...process.env,
			// The witness preload spawns the repo runtime by name (`bun`), so the
			// runtime actually executing this producer must be reachable on PATH.
			PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ""}`,
			ALM05_OBSERVATIONS_OUT: observations,
			ALM05_OBSERVATION_SOURCE_DIGEST: sourceDigest,
			ALM05_OBSERVATION_RUN_ID: runId,
			ALM05_OBSERVATION_WITNESS_ID: witness.id,
		}
		// module-correct cwd: the witnesses resolve "@/..." inside apps/vscode.
		// A "script" child is executed DIRECTLY (the T conservation producer binds
		// itself from the producer env) — `bun --preload X run Y` is NOT a valid
		// form and silently exited 0 while only listing package scripts.
		const scriptArgs = witness.mode === "test" ? ["test", "--preload", preload, witness.file] : [witness.file]
		const child = spawnSync(process.execPath, scriptArgs, {
			cwd: join(repoRoot, witness.cwd),
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024,
			env: environment,
		})
		const exit = child.status ?? -1
		writeFileSync(join(outDir, `observation-child.${witness.id}.stdout.log`), child.stdout ?? "", "utf8")
		writeFileSync(join(outDir, `observation-child.${witness.id}.stderr.log`), child.stderr ?? "", "utf8")
		writeFileSync(join(outDir, `observation-child.${witness.id}.exit`), `${exit}\n`, "utf8")
		if (exit !== 0) failed = true
		children.push({ witnessId: witness.id, cwd: witness.cwd, file: witness.file, exit })
	}

	const observationsText = existsSync(observations) ? readFileSync(observations, "utf8") : ""

	// C11/W1a (C10-P0-01): `complete` is EXACT REQUIRED-CELL COVERAGE, never
	// `rowCount > 0`. C10's predicate accepted a ONE-ROW artifact as complete.
	// The required R roster is derived from the FROZEN MANIFEST (every key that
	// declares an `R` arm) — it is never inferred from what was observed.
	const { ALM05_CORRESPONDENCE_KEYS } = await import("./alm05.correspondence.manifest.ts")
	// The producer's own roster emits TWO arms: the R witnesses and the T
	// conservation child (T:Q17). Both are REQUIRED observation cells. The E arm
	// is computed in-process by the collectors and D comes from the oracle, so
	// neither is produced here. Derived from the frozen manifest — never from
	// what happened to be observed.
	const requiredCells = ALM05_CORRESPONDENCE_KEYS.flatMap((spec) =>
		spec.arms
			.filter((arm) => arm.arm === "R" || arm.arm === "T")
			.map((arm) => `${arm.arm}:${spec.key}`),
	)

	// C12/W1b: the coverage predicate is EXTRACTED so the orchestration
	// adversaries (one-row/truncated stream, zero-discovery child, omitted Q05,
	// foreign and duplicate occurrence, stale run/source) can be exercised
	// against the REAL predicate. The behaviour of this call site is unchanged.
	const coverage = deriveAlm05ObservationCoverage({
		observationsText,
		requiredCells,
		runId,
		sourceDigest,
		anyChildFailed: failed,
	})

	const summary = {
		schema: "ALM05_OBSERVATION_PRODUCTION",
		runId,
		invocationRoot,
		sourceDigest,
		children,
		observationsSha256: coverage.observationsSha256,
		observationRowCount: coverage.rowCount,
		requiredRowCount: requiredCells.length,
		observedCellCount: coverage.observedCellCount,
		missingCells: coverage.missingCells,
		duplicateCells: coverage.duplicateCells,
		foreignCells: coverage.foreignCells,
		provenanceDefects: coverage.provenanceDefects,
		complete: coverage.complete,
	}
	writeFileSync(join(outDir, "summary-observation-production.json"), `${JSON.stringify(summary, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`)
	return summary.complete ? 0 : 1
}

/**
 * ACT-CLINEMM-ALM-05-C12 — W1b: the producer's OWN coverage predicate, extracted
 * (behaviour unchanged) so the orchestration adversaries can be exercised against
 * the real predicate instead of a restatement of it.
 *
 * `complete` is EXACT REQUIRED-CELL COVERAGE — never `rowCount > 0`: a ONE-ROW
 * or truncated stream is a refusal, a zero-discovery child (exit 0, no rows) is
 * a refusal, and a stale run / foreign source digest / omitted required cell /
 * duplicate or foreign occurrence is a refusal.
 */
export interface Alm05ObservationCoverageInput {
	readonly observationsText: string
	readonly requiredCells: readonly string[]
	readonly runId: string
	readonly sourceDigest: string
	readonly anyChildFailed: boolean
}

export interface Alm05ObservationCoverage {
	readonly observationsSha256: string
	readonly rowCount: number
	readonly observedCellCount: number
	readonly missingCells: string[]
	readonly duplicateCells: string[]
	readonly foreignCells: string[]
	readonly provenanceDefects: string[]
	readonly complete: boolean
}

export function deriveAlm05ObservationCoverage(input: Alm05ObservationCoverageInput): Alm05ObservationCoverage {
	const rowLines = input.observationsText.split(/\r?\n/).filter((line) => line.trim().length > 0)
	const rowCount = rowLines.length

	const observedCounts = new Map<string, number>()
	const provenanceDefects: string[] = []
	for (const line of rowLines) {
		let row: Record<string, unknown>
		try {
			row = JSON.parse(line) as Record<string, unknown>
		} catch {
			provenanceDefects.push("ALM05_OBSERVATION_ROW_MALFORMED")
			continue
		}
		const arm = String(row.arm)
		const key = String(row.key)
		const cell = `${arm}:${key}`
		observedCounts.set(cell, (observedCounts.get(cell) ?? 0) + 1)
		const provenance = row.provenance as Record<string, unknown> | undefined
		if (provenance === undefined) {
			provenanceDefects.push(`ALM05_OBSERVATION_ROW_UNBOUND:${cell}`)
			continue
		}
		// The row must carry THIS invocation's own binding — a stale run, a
		// foreign source digest or an invented witness id is not an observation.
		if (provenance.runId !== input.runId) provenanceDefects.push(`ALM05_OBSERVATION_ROW_STALE_RUN:${cell}`)
		if (provenance.sourceDigest !== input.sourceDigest) {
			provenanceDefects.push(`ALM05_OBSERVATION_ROW_SOURCE_MISMATCH:${cell}`)
		}
		if (typeof provenance.witnessId !== "string" || provenance.witnessId.length === 0) {
			provenanceDefects.push(`ALM05_OBSERVATION_ROW_UNBOUND:${cell}`)
		}
	}

	const requiredSet = new Set(input.requiredCells)
	const missingCells = input.requiredCells.filter((cell) => !observedCounts.has(cell))
	const duplicateCells = [...observedCounts.entries()]
		.filter(([cell, count]) => count > 1 && requiredSet.has(cell))
		.map(([cell, count]) => `${cell}:${count}`)
	const foreignCells = [...observedCounts.keys()].filter((cell) => !requiredSet.has(cell))
	const complete =
		!input.anyChildFailed &&
		missingCells.length === 0 &&
		duplicateCells.length === 0 &&
		foreignCells.length === 0 &&
		provenanceDefects.length === 0 &&
		rowCount > 0

	return {
		observationsSha256: sha256(input.observationsText),
		rowCount,
		observedCellCount: observedCounts.size,
		missingCells,
		duplicateCells,
		foreignCells,
		provenanceDefects,
		complete,
	}
}

if (import.meta.main) {
	process.exit(await main())
}
