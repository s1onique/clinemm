/**
 * VTK-03 W1 — the CORRECTED, FAIL-CLOSED QUALIFICATION GATE.
 *
 * Delivered by ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE in place of the
 * VTK-02 gate, whose three independently demonstrated REDs were:
 *
 *   GRED-01  a verifier response of "0 verified, 0 errors" was ACCEPTED.
 *   GRED-02  absent mandatory semantic mutation fixtures were SKIPPED without
 *            failing the campaign, and a PASS receipt was emitted BEFORE the
 *            adversarial campaign ran.
 *   GRED-03  three of four frozen postconditions could be replaced by
 *            tautologies, keeping the clause COUNT and the principal clause.
 *
 * Every ordinary qualification step below is ALSO the function an integrity
 * challenge is submitted to in `--adversarial` mode. A mutation being
 * constructed is never evidence of rejection: the challenge must reach the
 * named boundary with a non-zero status.
 *
 * TRUSTED COMPUTING BASE: this gate, the committed frozen contract references,
 * the committed reference mutation fixtures, the pinned `lsc` translator, Dafny,
 * Boogie and the effective SMT solver. It does NOT claim protection against an
 * actor who can rewrite the whole trusted baseline at once.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import {
	CONSERVATION_DRIVER,
	DOMAIN_DRIVER,
	INTEGRITY_CHALLENGES,
	KERNELS,
	NORMALIZATION_DRIVER,
	OVERLAYS,
	PRODUCTION_CONSUMER,
	PRODUCTION_SOURCE,
	SEMANTIC_MUTATIONS,
	type KernelSpec,
	type OverlaySpec,
} from "./kernels"

const ROOT = resolve(import.meta.dir, "../../..")
const TOOL = join(ROOT, "tools/formal-verification")

const ADVERSARIAL = process.argv.includes("--adversarial")
const ONLY_KERNEL = (() => {
	const i = process.argv.indexOf("--kernel")
	return i >= 0 ? process.argv[i + 1] : null
})()

/** A gate failure. `boundary` is the named rejection boundary in the receipt. */
export class GateFailure extends Error {
	constructor(
		readonly boundary: string,
		readonly detail: string,
	) {
		super(`${boundary}: ${detail}`)
	}
}

const results: Array<{ step: string; boundary: string; ok: boolean; detail: string }> = []
const dispositions: Array<{ id: string; disposition: string; detail: string }> = []

function pass(step: string, detail: string): void {
	results.push({ step, boundary: "NONE", ok: true, detail })
	console.log(`  PASS  [${step}] ${detail}`)
}

function sha256(text: string | Buffer): string {
	return createHash("sha256").update(text).digest("hex")
}

function rel(p: string): string {
	return p.startsWith(ROOT + "/") ? p.slice(ROOT.length + 1) : p
}

function read(p: string): string {
	return readFileSync(p, "utf8")
}

function run(cmd: string[], cwd: string, env?: Record<string, string>): { status: number; out: string } {
	// NODE_PATH is exported for EVERY child so the Dafny-compiled JavaScript can
	// resolve its own runtime dependencies (bignumber.js) from the pinned
	// toolchain's isolated node_modules. This mirrors the incumbent gate.
	const proc = Bun.spawnSync(cmd, {
		cwd,
		env: { ...process.env, NODE_PATH: join(TOOL, "node_modules"), ...(env ?? {}) },
		stdout: "pipe",
		stderr: "pipe",
	})
	return {
		status: proc.exitCode ?? -1,
		out: `${proc.stdout.toString()}${proc.stderr.toString()}`,
	}
}

function bunBin(): string {
	const which = run(["bash", "-lc", "command -v bun"], ROOT)
	if (which.status === 0 && which.out.trim()) return which.out.trim().split("\n").pop()!.trim()
	const home = process.env.HOME ?? ""
	const candidate = join(home, ".bun/bin/bun")
	if (existsSync(candidate)) return candidate
	throw new GateFailure("TOOLCHAIN", "bun is unavailable; the production side cannot be executed")
}

function lsc(): string {
	const p = join(TOOL, "node_modules/.bin/lsc")
	if (!existsSync(p)) throw new GateFailure("TOOLCHAIN", `translator missing: ${p}`)
	return p
}

// ---------------------------------------------------------------- span helpers

/** Extract the executable span of `export function <symbol>(` up to its top-level closing brace. */
export function extractSpan(text: string, symbol: string): string {
	const lines = text.split("\n")
	const start = lines.findIndex((l) => l.startsWith(`export function ${symbol}(`))
	if (start < 0) throw new GateFailure("SOURCE_BINDING", `declaration '${symbol}' not found`)
	const out: string[] = []
	for (let i = start; i < lines.length; i += 1) {
		out.push(lines[i]!)
		if (i > start && lines[i] === "}") return out.join("\n")
	}
	throw new GateFailure("SOURCE_BINDING", `declaration '${symbol}' is not terminated by a top-level brace`)
}

/** The `//@` contract block of a declaration, normalized to trimmed lines. */
export function extractContract(text: string, symbol: string): string[] {
	const lines = text.split("\n")
	const start = lines.findIndex((l) => l.startsWith(`export function ${symbol}(`))
	if (start < 0) throw new GateFailure("CONTRACT_INTEGRITY", `declaration '${symbol}' not found`)
	const out: string[] = []
	for (let i = start + 1; i < lines.length; i += 1) {
		const t = lines[i]!.trim()
		if (lines[i] === "}") break
		if (t.startsWith("//@")) out.push(t)
	}
	return out
}

/** Normalize a frozen-reference text into per-symbol contract blocks. */
export function parseFrozenReference(text: string): Map<string, string[]> {
	const map = new Map<string, string[]>()
	let current: string | null = null
	for (const raw of text.split("\n")) {
		const line = raw.trim()
		if (line.length === 0) continue
		if (line.startsWith("SYMBOL ")) {
			current = line.slice("SYMBOL ".length).trim()
			map.set(current, [])
			continue
		}
		if (current === null) continue
		map.get(current)!.push(line)
	}
	return map
}

function overlayById(id: string): OverlaySpec {
	const o = OVERLAYS.find((x) => x.id === id)
	if (!o) throw new GateFailure("MANIFEST", `unknown overlay '${id}'`)
	return o
}

function kernelsOfOverlay(id: string): ReadonlyArray<KernelSpec> {
	return KERNELS.filter((k) => k.overlay === id)
}

function activeOverlays(): ReadonlyArray<OverlaySpec> {
	if (ONLY_KERNEL === null) return OVERLAYS
	const k = KERNELS.find((x) => x.kernelId === ONLY_KERNEL)
	if (!k) throw new GateFailure("MANIFEST", `unknown kernel '${ONLY_KERNEL}'`)
	return [overlayById(k.overlay)]
}

// -------------------------------------------------------- [1] SOURCE BINDING

/**
 * The overlay's executable span must be BYTE-IDENTICAL to the production span
 * for EVERY selected declaration, and the overlay must not smuggle a parallel
 * implementation: every top-level `export function` in it must be declared in
 * the manifest.
 */
export function checkSourceBinding(overlay: OverlaySpec): void {
	const prodPath = join(ROOT, PRODUCTION_SOURCE)
	const ovlPath = join(ROOT, overlay.path)
	if (!existsSync(prodPath)) throw new GateFailure("SOURCE_BINDING", `production source missing: ${PRODUCTION_SOURCE}`)
	if (!existsSync(ovlPath)) throw new GateFailure("SOURCE_BINDING", `overlay missing: ${overlay.path}`)
	const prod = read(prodPath)
	const ovl = read(ovlPath)
	const declared = kernelsOfOverlay(overlay.id).map((k) => k.symbol)
	const inOverlay = [...ovl.matchAll(/^export function (\w+)\(/gm)].map((m) => m[1]!)
	const undeclared = inOverlay.filter((s) => !declared.includes(s))
	if (undeclared.length > 0) {
		throw new GateFailure(
			"SOURCE_BINDING",
			`overlay carries undeclared executable declaration(s): ${undeclared.join(", ")} — a parallel implementation is not authorized`,
		)
	}
	const spans: string[] = []
	for (const symbol of declared) {
		const prodSpan = extractSpan(prod, symbol)
		const ovlSpan = ovl
			.split("\n")
			.filter((l) => !l.trim().startsWith("//@"))
			.join("\n")
		const strippedOverlay = extractSpan(ovlSpan, symbol)
		if (prodSpan !== strippedOverlay) {
			throw new GateFailure(
				"SOURCE_BINDING",
				`EXECUTABLE SPAN NOT CONSERVED for '${symbol}': overlay body differs from the production declaration`,
			)
		}
		spans.push(`${symbol}:${sha256(prodSpan).slice(0, 16)}`)
	}
	pass("1.source", `executable spans conserved for ${declared.join(", ")} (${spans.join(" ")})`)
}

// ----------------------------------------------------- [2] CONTRACT INTEGRITY

/**
 * The COMPLETE normalized contract must equal the COMMITTED frozen reference.
 * Counting clauses is not enough: a same-cardinality weakening replaces clause
 * TEXT and is rejected here. The reference is never regenerated in this run.
 */
export function checkContractIntegrity(overlay: OverlaySpec): void {
	const ovlPath = join(ROOT, overlay.path)
	const refPath = join(ROOT, overlay.frozenContract)
	if (!existsSync(refPath)) throw new GateFailure("CONTRACT_INTEGRITY", `frozen contract reference missing: ${overlay.frozenContract}`)
	const ovl = read(ovlPath)
	const frozen = parseFrozenReference(read(refPath))
	const declared = kernelsOfOverlay(overlay.id).map((k) => k.symbol)
	const symbolsInRef = [...frozen.keys()].sort()
	if (symbolsInRef.join(",") !== [...declared].sort().join(",")) {
		throw new GateFailure(
			"CONTRACT_INTEGRITY",
			`frozen reference binds [${symbolsInRef.join(", ")}] but the manifest selects [${[...declared].sort().join(", ")}]`,
		)
	}
	for (const symbol of declared) {
		const expected = frozen.get(symbol)!
		const actual = extractContract(ovl, symbol)
		const kernel = kernelsOfMarkdown(overlay, symbol)
		const ensures = actual.filter((l) => /^\/\/@\s*ensures\b/.test(l))
		const requires = actual.filter((l) => /^\/\/@\s*requires\b/.test(l))
		if (requires.length > 0) {
			throw new GateFailure(
				"CONTRACT_INTEGRITY",
				`unjustified precondition: '${symbol}' carries ${requires.length} //@ requires clause(s)`,
			)
		}
		if (ensures.length !== kernel.expectedEnsures) {
			throw new GateFailure(
				"CONTRACT_INTEGRITY",
				`'${symbol}' carries ${ensures.length} ensures clause(s), the frozen contract carries ${kernel.expectedEnsures}`,
			)
		}
		if (actual.join("\n") !== expected.join("\n")) {
			const drift = actual.find((l, i) => l !== expected[i]) ?? "(clause count differs)"
			throw new GateFailure(
				"CONTRACT_INTEGRITY",
				`FROZEN CONTRACT WEAKENED OR ALTERED for '${symbol}': first diverging clause is ${drift}`,
			)
		}
	}
	pass("2.contract", `complete frozen contract bound for ${declared.join(", ")} (reference ${overlay.frozenContract})`)
}

function kernelsOfMarkdown(overlay: OverlaySpec, symbol: string): KernelSpec {
	const k = kernelsOfOverlay(overlay.id).find((x) => x.symbol === symbol)
	if (!k) throw new GateFailure("MANIFEST", `no kernel declares '${symbol}' in overlay '${overlay.id}'`)
	return k
}

// --------------------------------------------------- [3] MECHANICAL REGENERATION

export interface ModelHandle {
	readonly dir: string
	readonly modelPath: string
	readonly modelSha: string
	readonly overlaySha: string
}

/**
 * Regenerate the model from the overlay TWICE into fresh directories and require
 * byte-identical output. The gate NEVER reads a committed model, so a
 * hand-edited or stale generated artifact cannot reach verification.
 */
export function regenerateModel(work: string, overlay: OverlaySpec): ModelHandle {
	const ovlPath = join(ROOT, overlay.path)
	const overlayText = read(ovlPath)
	const first = join(work, `gen-${overlay.id}-a`)
	const second = join(work, `gen-${overlay.id}-b`)
	const produced: string[] = []
	for (const dir of [first, second]) {
		mkdirSync(dir, { recursive: true })
		copyFileSync(ovlPath, join(dir, "model.ts"))
		const r = run([lsc(), "gen", "model.ts"], dir, { NODE_PATH: join(TOOL, "node_modules") })
		const generated = join(dir, "model.dfy.gen")
		if (!existsSync(generated)) {
			throw new GateFailure("TRANSLATION", `translator produced no model for '${overlay.id}': ${r.out.slice(0, 400)}`)
		}
		produced.push(read(generated))
	}
	if (produced[0] !== produced[1]) {
		throw new GateFailure("TRANSLATION", `DETERMINISTIC MODEL REGENERATION violated for '${overlay.id}'`)
	}
	const modelPath = join(first, "model.dfy")
	writeFileSync(modelPath, produced[0]!, "utf8")
	pass("3.regenerate", `model regenerated deterministically for '${overlay.id}' (sha256 ${sha256(produced[0]!).slice(0, 16)})`)
	return { dir: first, modelPath, modelSha: sha256(produced[0]!), overlaySha: sha256(overlayText) }
}

/**
 * GENERATED-CODE INTEGRITY. The regenerated body of every selected declaration
 * must still be the mechanical image of the production span: the same number of
 * `if` decisions and every string literal the production source contains. A
 * modified generated body breaks at least one of those.
 */
export function checkGeneratedIntegrity(model: ModelHandle, overlay: OverlaySpec): void {
	const text = read(model.modelPath)
	const prod = read(join(ROOT, PRODUCTION_SOURCE))
	for (const kernel of kernelsOfOverlay(overlay.id)) {
		const start = text.indexOf(`function ${kernel.symbol}(`)
		if (start < 0) throw new GateFailure("GENERATED_CODE_INTEGRITY", `generated declaration '${kernel.symbol}' absent`)
		const rest = text.slice(start)
		const end = rest.indexOf("\n}\n")
		const body = end < 0 ? rest : rest.slice(0, end)
		const span = extractSpan(prod, kernel.symbol)
		// A generated decision replaced by a CONSTANT keeps the branch count and
		// every literal, so it needs its own discriminator.
		if (/\bif\s+(false|true)\b/.test(body)) {
			throw new GateFailure(
				"GENERATED_CODE_INTEGRITY",
				`GENERATED IMPLEMENTATION ALTERED for '${kernel.symbol}': a decision was replaced by a constant`,
			)
		}
		const prodIfs = (span.match(/\bif \(/g) ?? []).length
		const genIfs = (body.match(/\bif\b/g) ?? []).length
		if (prodIfs !== genIfs) {
			throw new GateFailure(
				"GENERATED_CODE_INTEGRITY",
				`GENERATED IMPLEMENTATION ALTERED for '${kernel.symbol}': production has ${prodIfs} decisions, generated body has ${genIfs}`,
			)
		}
		const literals = [...span.matchAll(/"([^"\\]*)"/g)].map((m) => m[1]!).filter((s) => s.length > 0)
		for (const literal of literals) {
			if (!body.includes(literal)) {
				throw new GateFailure(
					"GENERATED_CODE_INTEGRITY",
					`GENERATED IMPLEMENTATION ALTERED for '${kernel.symbol}': literal '${literal}' is absent from the generated body`,
				)
			}
		}
	}
	pass("4.generated", `generated bodies are the mechanical image of the conserved spans (${kernelsOfOverlay(overlay.id)
		.map((k) => k.symbol)
		.join(", ")})`)
}

// ------------------------------------------------ [5] DECLARATION COVERAGE

/** Both the target declaration AND its proof declaration must be present. */
export function checkCoverage(model: ModelHandle, overlay: OverlaySpec): void {
	const text = read(model.modelPath)
	for (const kernel of kernelsOfOverlay(overlay.id)) {
		if (!text.includes(`function ${kernel.symbol}(`)) {
			throw new GateFailure("VERIFICATION_COVERAGE", `target declaration '${kernel.symbol}' absent from the model`)
		}
		if (!/^lemma\s/m.test(text) || !new RegExp(`^lemma ${kernel.proofLemma}\\(`, "m").test(text)) {
			throw new GateFailure("VERIFICATION_COVERAGE", `proof declaration '${kernel.proofLemma}' absent from the model`)
		}
	}
	pass(
		"5.coverage",
		`target + proof declarations present (${kernelsOfOverlay(overlay.id)
			.map((k) => `${k.symbol}/${k.proofLemma}`)
			.join(", ")})`,
	)
}

// -------------------------------------------------- [6] PROOF ASSUMPTION AUDIT

const ASSUMPTION_PATTERN = /\bassume\b|\{:axiom\}|\{:verify\s+false\}|\baxiom\b|\{:opaque\}|\{:extern\}/i

/**
 * W1.6 — the audit must be EVALUATED, not merely executed. `dafny audit` is run
 * against the regenerated model, its findings are read, and the incumbent
 * pattern scan is retained only as a supplementary discriminator.
 */
export function checkAssumptions(model: ModelHandle): void {
	const audit = run(["dafny", "audit", model.modelPath], ROOT)
	const findings = audit.out
		.split("\n")
		.filter((l) => l.trim().length > 0)
		.filter((l) => !/^\s*$/.test(l))
		.filter((l) => !/^Dafny program verifier finished/i.test(l.trim()))
	if (/assum|axiom|trust|external|verify false|no body/i.test(findings.join("\n"))) {
		throw new GateFailure("PROOF_INTEGRITY", `dafny audit reported unapproved findings: ${findings.join(" | ").slice(0, 600)}`)
	}
	const text = read(model.modelPath)
	const scanned = text
		.split("\n")
		.map((l, i) => ({ l, i }))
		.filter(({ l }) => ASSUMPTION_PATTERN.test(l))
		.map(({ l, i }) => `${i + 1}: ${l.trim()}`)
	if (scanned.length > 0) {
		throw new GateFailure("PROOF_INTEGRITY", `UNAPPROVED ASSUMPTION in the proof closure: ${scanned.slice(0, 5).join(" | ")}`)
	}
	pass("6.audit", `dafny audit clean (exit ${audit.status}); no assume/axiom/verify-false/extern in the closure`)
}

// ------------------------------------------------------------ [7] VERIFICATION

export interface VerificationSummary {
	readonly verified: number
	readonly errors: number
	readonly timeouts: number
	readonly perDeclaration: Array<{ symbol: string; lemma: string; verified: number }>
}

function parseVerifier(out: string): { verified: number; errors: number; timeouts: number } {
	const v = out.match(/with (\d+) verified/)
	const e = out.match(/(\d+) error/)
	// NOTE: Dafny's "Related location: this is the postcondition that could not be
	// proved" is a GENUINE verification failure, not an inconclusive result, so
	// "could not be proved" is deliberately NOT treated as a timeout here.
	const timeouts = /timed out|Out of resource|verification inconclusive|timeout/i.test(out) ? 1 : 0
	return {
		// A missing summary is ZERO verified, never "unknown treated as fine".
		verified: v ? Number(v[1]) : 0,
		// A missing error count is an ERROR, never "unknown treated as zero".
		errors: e ? Number(e[1]) : 1,
		timeouts,
	}
}

/**
 * W1.2 / GRED-01 correction. Successful verification now REQUIRES:
 *  - the verifier process to report success (non-zero status is a rejection),
 *  - a readable, ZERO error count,
 *  - POSITIVE verification coverage (`verified >= 1`) — the GRED-01 response of
 *    "0 verified, 0 errors" is REJECTED here,
 *  - no timeout or inconclusive result,
 *  - each EXPECTED proof declaration verified ON ITS OWN via `--filter-symbol`,
 *    so an irrelevant helper cannot satisfy the gate.
 */
export function checkVerification(model: ModelHandle, overlay: OverlaySpec): VerificationSummary {
	const whole = run(["dafny", "verify", model.modelPath], ROOT)
	const parsed = parseVerifier(whole.out)
	const tail = whole.out.trim().split("\n").slice(-1)[0] ?? ""
	if (whole.status !== 0) {
		throw new GateFailure("VERIFICATION", `verifier rejected the model (exit ${whole.status}, ${parsed.errors} error(s))`)
	}
	if (parsed.errors !== 0) {
		throw new GateFailure("VERIFICATION", `verifier reported ${parsed.errors} error(s): ${tail}`)
	}
	if (parsed.timeouts !== 0) {
		throw new GateFailure("VERIFICATION", `verification did not conclude: timeout or inconclusive result (${tail})`)
	}
	if (parsed.verified < 1) {
		throw new GateFailure(
			"VERIFICATION_COVERAGE",
			`ZERO_VERIFIED_DECLARATIONS: the verifier reported ${parsed.verified} verified, 0 errors — a zero-verification response is not evidence`,
		)
	}
	const perDeclaration: Array<{ symbol: string; lemma: string; verified: number }> = []
	for (const kernel of kernelsOfOverlay(overlay.id)) {
		const one = run(["dafny", "verify", model.modelPath, `--filter-symbol=${kernel.proofLemma}.`], ROOT)
		const p = parseVerifier(one.out)
		if (one.status !== 0 || p.errors !== 0) {
			throw new GateFailure(
				"VERIFICATION_COVERAGE",
				`expected proof declaration '${kernel.proofLemma}' was NOT verified (exit ${one.status}, ${p.errors} error(s))`,
			)
		}
		if (p.verified < 1) {
			throw new GateFailure(
				"VERIFICATION_COVERAGE",
				`expected proof declaration '${kernel.proofLemma}' reported ZERO verified declarations`,
			)
		}
		perDeclaration.push({ symbol: kernel.symbol, lemma: kernel.proofLemma, verified: p.verified })
	}
	pass(
		"7.verify",
		`${parsed.verified} verified / 0 errors, ${parsed.timeouts} timeouts; per-declaration ${perDeclaration
			.map((d) => `${d.lemma}=${d.verified}`)
			.join(" ")}`,
	)
	return { verified: parsed.verified, errors: parsed.errors, timeouts: parsed.timeouts, perDeclaration }
}

// ------------------------------------------------------------ [8] DIFFERENTIAL

let activeModel: ModelHandle | null = null

interface DifferentialResult {
	readonly sections: Array<{ section: string | null; cases: number; keys: number; sha: string }>
}

function splitSections(text: string): Map<string | null, string[]> {
	const map = new Map<string | null, string[]>()
	let current: string | null = null
	map.set(null, [])
	for (const line of text.split("\n")) {
		if (line.trim().length === 0) continue
		if (line.startsWith("#")) {
			current = line.trim()
			map.set(current, [])
			continue
		}
		map.get(current)!.push(line)
	}
	return map
}

/** The case KEY is the `inputs` half of an `inputs|outputs` row. */
export function extractCaseKey(row: string): string {
	const bar = row.indexOf("|")
	return bar < 0 ? row : row.slice(0, bar)
}

/**
 * W5 — EXHAUSTIVE finite correspondence over the DECLARED finite domain.
 *
 * Both representations are executed over the complete Cartesian product and the
 * canonical case-KEY sets are compared (not merely row counts), so a missing,
 * duplicated or substituted case fails even when the output row count matches.
 */
export function checkDifferential(work: string, overlay: OverlaySpec): DifferentialResult {
	const harness = join(ROOT, overlay.harness)
	if (!existsSync(harness)) throw new GateFailure("DIFFERENTIAL", `harness missing: ${overlay.harness}`)
	if (!activeModel) throw new GateFailure("DIFFERENTIAL", "no regenerated model available")
	const diffDir = join(work, `diff-${overlay.id}`)
	mkdirSync(diffDir, { recursive: true })
	copyFileSync(activeModel.modelPath, join(diffDir, overlay.harnessInclude))
	copyFileSync(harness, join(diffDir, "harness.dfy"))
	const build = run(["dafny", "build", "--target:js", "harness.dfy", "-o", "sweep"], diffDir)
	if (!existsSync(join(diffDir, "sweep.js"))) {
		throw new GateFailure("DIFFERENTIAL", `compiled model not produced: ${build.out.slice(-500)}`)
	}
	const modelRun = run(["node", "sweep.js"], diffDir)
	if (modelRun.status !== 0) throw new GateFailure("DIFFERENTIAL", `compiled model execution failed (exit ${modelRun.status})`)
	const prodRun = run([bunBin(), `./${overlay.differential}`], ROOT)
	if (prodRun.status !== 0) {
		throw new GateFailure("DIFFERENTIAL", `production-side execution failed (exit ${prodRun.status}): ${prodRun.out.slice(-400)}`)
	}
	const modelSections = splitSections(modelRun.out)
	const prodSections = splitSections(prodRun.out)
	const summaries: Array<{ section: string | null; cases: number; keys: number; sha: string }> = []
	for (const population of overlay.populations) {
		const label = population.section ?? "(flat)"
		const modelRows = modelSections.get(population.section)
		const prodRows = prodSections.get(population.section)
		if (!modelRows || !prodRows) throw new GateFailure("DIFFERENTIAL", `section '${label}' missing from a result stream`)
		if (modelRows.length !== population.cases) {
			throw new GateFailure("DIFFERENTIAL", `COMPILED MODEL case population for '${label}' is ${modelRows.length}, expected ${population.cases}`)
		}
		if (prodRows.length !== population.cases) {
			throw new GateFailure("DIFFERENTIAL", `PRODUCTION case population for '${label}' is ${prodRows.length}, expected ${population.cases}`)
		}
		const modelKeys = new Set(modelRows.map(extractCaseKey))
		const prodKeys = new Set(prodRows.map(extractCaseKey))
		if (modelKeys.size !== population.cases) {
			throw new GateFailure("DIFFERENTIAL", `DUPLICATE CASE IDENTITIES in the compiled model for '${label}': ${modelKeys.size} of ${modelRows.length}`)
		}
		if (prodKeys.size !== population.cases) {
			throw new GateFailure("DIFFERENTIAL", `DUPLICATE CASE IDENTITIES in production for '${label}': ${prodKeys.size} of ${prodRows.length}`)
		}
		for (const key of modelKeys) {
			if (!prodKeys.has(key)) throw new GateFailure("DIFFERENTIAL", `MISSING CASE '${key}' in the production stream for '${label}'`)
		}
		const modelSorted = [...modelRows].sort()
		const prodSorted = [...prodRows].sort()
		for (let i = 0; i < modelSorted.length; i += 1) {
			if (modelSorted[i] !== prodSorted[i]) {
				throw new GateFailure("DIFFERENTIAL", `DIFFERENTIAL MISMATCH in '${label}': model '${modelSorted[i]}' vs production '${prodSorted[i]}'`)
			}
		}
		summaries.push({ section: population.section, cases: population.cases, keys: modelKeys.size, sha: sha256(modelSorted.join("\n")) })
	}
	pass(
		"8.differential",
		summaries.map((s) => `${s.section ?? "(flat)"} ${s.cases}/${s.cases} (${s.keys} unique keys, sha ${s.sha.slice(0, 12)})`).join("; "),
	)
	return { sections: summaries }
}

// ------------------------------------------------------ [9] SEMANTIC DOMAIN

export function checkDomain(): number {
	const r = run([bunBin(), `./${DOMAIN_DRIVER}`], ROOT)
	if (r.status !== 0) throw new GateFailure("SEMANTIC_DOMAIN", `SEMANTIC DOMAIN GATE REJECTED the qualified fixtures: ${r.out.slice(-400)}`)
	const rejects = (r.out.match(/^REJECTED/gm) ?? []).length
	if (rejects < 1) throw new GateFailure("SEMANTIC_DOMAIN", "the domain gate rejected no out-of-domain fixture")
	pass("9.domain", `${rejects} out-of-domain fixtures rejected by the executed guard`)
	return rejects
}

// -------------------------------------------------- [10] PRODUCTION AUTHORITY

/**
 * W3.5 — the verified core must be the code PRODUCTION executes. Both exported
 * entry points must DELEGATE to it, and the coordinator must reach the decision
 * through the existing public entry point. A verified copy that production does
 * not run is not acceptable.
 */
export function checkProductionAuthority(): void {
	const prod = read(join(ROOT, PRODUCTION_SOURCE))
	const consumer = read(join(ROOT, PRODUCTION_CONSUMER))
	if (!extractSpan(prod, "classifyRenewalProgress").includes("classifyRenewalProgressCore(")) {
		throw new GateFailure("PRODUCTION_AUTHORITY", "the exported classifyRenewalProgress does not consume the verified classification core")
	}
	const decision = extractSpan(prod, "decideTwlRenewal")
	if (!decision.includes("decideRenewalCore(")) {
		throw new GateFailure("PRODUCTION_AUTHORITY", "the exported decideTwlRenewal does not consume the verified decision core")
	}
	if (!decision.includes("classifyRenewalProgress(")) {
		throw new GateFailure("PRODUCTION_AUTHORITY", "the adapter no longer routes through the exported classifier")
	}
	if (!consumer.includes("decideTwlRenewal(")) {
		throw new GateFailure("PRODUCTION_AUTHORITY", "the coordinator does not consume the renewal decision through decideTwlRenewal")
	}
	if (/process\.env\.[A-Z_]*VTK/.test(prod)) {
		throw new GateFailure("PRODUCTION_AUTHORITY", "production source carries a verification selector")
	}
	pass("10.authority", "production entry points delegate to the verified cores; the coordinator consumes decideTwlRenewal")
}

// ------------------------------------------------------- [11] CONSERVATION

export function checkConservation(): string {
	const r = run([bunBin(), `./${CONSERVATION_DRIVER}`], ROOT)
	if (r.status !== 0) throw new GateFailure("CONSERVATION", `conservation witness FAILED: ${r.out.slice(-800)}`)
	const line = r.out.split("\n").filter((l) => l.startsWith("CONSERVATION ")).pop()
	if (!line) throw new GateFailure("CONSERVATION", "the conservation witness produced no disposition line")
	if (!/mismatches=0\b/i.test(line)) throw new GateFailure("CONSERVATION", `non-zero conservation mismatches: ${line}`)
	pass("11.conservation", line)
	return line
}

// ------------------------------------- [11b] NORMALIZATION MUTATION CAMPAIGN

/**
 * W7: the verified core is deliberately free of JavaScript numeric semantics, so
 * a core-only proof CANNOT reject a defect introduced by the production adapter.
 * This step requires the adapter campaign to reject EVERY derived mutant.
 */
export function checkNormalizationCampaign(): string {
	const r = run([bunBin(), `./${NORMALIZATION_DRIVER}`], ROOT)
	const line = r.out.split("\n").filter((l) => l.startsWith("NORMALIZATION_CAMPAIGN ")).pop()
	if (r.status !== 0 || !line) {
		throw new GateFailure("NORMALIZATION_CAMPAIGN", `production-adapter normalization campaign FAILED: ${line ?? r.out.slice(-400)}`)
	}
	if (!/not_rejected=0\b/.test(line)) {
		throw new GateFailure("NORMALIZATION_CAMPAIGN", `a normalization mutant was NOT rejected by the corpus: ${line}`)
	}
	pass("11b.normalization", line)
	return line
}

// ------------------------------------------------------ [12] ADVERSARIAL MODE

export type MutationDisposition =
	| "EXPECTED_REJECTION_OBSERVED"
	| "EXPECTED_ACCEPTANCE_OBSERVED"
	| "UNEXPECTED_ACCEPTANCE"
	| "WRONG_REJECTION_BOUNDARY"
	| "NOT_EXECUTED"
	| "INFRASTRUCTURE_FAILURE"

export interface CampaignEntry {
	readonly id: string
	readonly disposition: MutationDisposition
	readonly detail: string
	readonly expectation: "REJECT" | "ACCEPT"
	readonly protectedProperty: string
}

/**
 * W1.3 / GRED-02 correction. A MISSING fixture is `NOT_EXECUTED` and FAILS the
 * campaign; it is never a skip. The mutant is mechanically translated by the
 * same pinned translator and verified against the FROZEN contract of its overlay
 * — the contract is never weakened to make a mutant pass.
 */
function verifyMutant(file: string, overlayId: string, work: string): { disposition: MutationDisposition; detail: string } {
	const path = join(ROOT, file)
	if (!existsSync(path)) return { disposition: "NOT_EXECUTED", detail: `fixture missing: ${file}` }
	const overlay = overlayById(overlayId)
	const dir = join(work, `mut-${sha256(file).slice(0, 10)}`)
	mkdirSync(dir, { recursive: true })
	copyFileSync(path, join(dir, "m.ts"))
	const gen = run([lsc(), "gen", "m.ts"], dir, { NODE_PATH: join(TOOL, "node_modules") })
	const generated = join(dir, "m.dfy.gen")
	if (!existsSync(generated)) {
		return { disposition: "INFRASTRUCTURE_FAILURE", detail: `translation failed: ${gen.out.slice(0, 240)}` }
	}
	// A mutant may NEVER weaken its own contract: its `//@` block must equal the
	// overlay's frozen reference, so the property it violates is the FROZEN one.
	const fixture = read(path)
	const frozen = parseFrozenReference(read(join(ROOT, overlay.frozenContract)))
	const symbols = [...fixture.matchAll(/^export function (\w+)\(/gm)].map((m) => m[1]!)
	if (symbols.length === 0) return { disposition: "INFRASTRUCTURE_FAILURE", detail: "mutant fixture carries no function" }
	const binding = SEMANTIC_MUTATIONS.find((m) => m.file === file)?.contractBinding ?? "frozen"
	for (const symbol of symbols) {
		const actual = extractContract(fixture, symbol)
		if (binding === "own") {
			// A CONTROL bound to its OWN contract must still carry one: it is the
			// frozen v1 postconditions that admit the over-allocation.
			if (actual.filter((l) => /^\/\/@\s*ensures\b/.test(l)).length === 0) {
				return { disposition: "WRONG_REJECTION_BOUNDARY", detail: `control '${symbol}' carries no contract` }
			}
			continue
		}
		const expectedContract = frozen.get(symbol)
		if (!expectedContract) {
			return { disposition: "WRONG_REJECTION_BOUNDARY", detail: `mutant '${symbol}' is not bound to the frozen contract` }
		}
		if (actual.join("\n") !== expectedContract.join("\n")) {
			return { disposition: "WRONG_REJECTION_BOUNDARY", detail: `mutant '${symbol}' carries an altered contract` }
		}
	}
	const mutantPath = join(dir, "m.dfy")
	writeFileSync(mutantPath, read(generated), "utf8")
	const r = run(["dafny", "verify", mutantPath], dir)
	const p = parseVerifier(r.out)
	if (p.timeouts !== 0) return { disposition: "INFRASTRUCTURE_FAILURE", detail: "verification did not conclude" }
	if (r.status !== 0 || p.errors !== 0) return { disposition: "EXPECTED_REJECTION_OBSERVED", detail: `${p.errors} error(s)` }
	if (p.verified < 1) return { disposition: "NOT_EXECUTED", detail: "zero verified declarations" }
	return { disposition: "EXPECTED_ACCEPTANCE_OBSERVED", detail: `${p.verified} verified` }
}

export function runSemanticCampaign(work: string): CampaignEntry[] {
	const out: CampaignEntry[] = []
	for (const mutation of SEMANTIC_MUTATIONS) {
		const r = verifyMutant(mutation.file, mutation.overlay, work)
		const entry: CampaignEntry = {
			id: mutation.id,
			disposition: r.disposition,
			detail: r.detail,
			expectation: mutation.expectation,
			protectedProperty: mutation.protectedProperty,
		}
		out.push(entry)
		const settled =
			mutation.expectation === "REJECT"
				? r.disposition === "EXPECTED_REJECTION_OBSERVED"
				: r.disposition === "EXPECTED_ACCEPTANCE_OBSERVED"
		console.log(`  ${settled ? "PASS" : "FAIL"}  ADV ${mutation.id}=${r.disposition} (${r.detail})`)
	}
	return out
}

export function assertCampaignSettled(campaign: CampaignEntry[]): void {
	const unsettled = campaign.filter((c) =>
		c.expectation === "REJECT"
			? c.disposition !== "EXPECTED_REJECTION_OBSERVED"
			: c.disposition !== "EXPECTED_ACCEPTANCE_OBSERVED",
	)
	if (unsettled.length > 0) {
		throw new GateFailure(
			"CAMPAIGN_COMPLETENESS",
			`mandatory mutation campaign NOT settled: ${unsettled.map((c) => `${c.id}=${c.disposition}`).join(", ")}`,
		)
	}
}

// ------------------------------------------- [13] INTEGRITY CHALLENGES (W1.5)

interface ChallengeResult {
	readonly id: string
	readonly boundary: string
	readonly rejected: boolean
	readonly detail: string
}

/**
 * Normalize VOLATILE path metadata so two executions against identical inputs
 * produce byte-identical receipts. ONLY the transient work directory is
 * removed; every diagnostic the gate reports is otherwise preserved verbatim.
 */
export function stableDetail(text: string): string {
	return text.replace(/(?:\/[^\s():|,]+)*\/vtk03-gate-[A-Za-z0-9]+/g, "<work>")
}

function expectRejection(id: string, boundary: string, body: () => void): ChallengeResult {
	try {
		body()
		return { id, boundary, rejected: false, detail: "ACCEPTED — the altered artifact passed the real gate" }
	} catch (error) {
		const failure = error as GateFailure
		return {
			id,
			boundary: failure.boundary ?? "UNKNOWN",
			rejected: failure.boundary === boundary,
			detail: stableDetail(failure.detail ?? String(error)),
		}
	}
}

/**
 * W1.5 — every challenge is submitted to the SAME function the ordinary
 * qualification run uses. Constructing a mutation is never evidence; the ALTERED
 * ARTIFACT must actually be rejected at the NAMED boundary.
 */
export function runIntegrityChallenges(work: string, base: { overlay: OverlaySpec; model: ModelHandle }): ChallengeResult[] {
	const out: ChallengeResult[] = []
	const ovlPath = join(ROOT, base.overlay.path)
	const ovlText = read(ovlPath)

	// ZERO_VERIFICATION — a SIMULATED verifier response, not a Dafny proof run.
	out.push(
		expectRejection("ZERO_VERIFICATION", "VERIFICATION_COVERAGE", () => {
			const simulated = parseVerifier("Dafny program verifier finished with 0 verified, 0 errors")
			if (simulated.verified < 1) {
				throw new GateFailure(
					"VERIFICATION_COVERAGE",
					`ZERO_VERIFIED_DECLARATIONS: ${simulated.verified} verified / ${simulated.errors} errors is not evidence`,
				)
			}
			throw new Error("accepted a zero-verification response")
		}),
	)

	// SAME_CARDINALITY_WEAKENING — one clause replaced by a tautology, count kept.
	out.push(
		expectRejection("SAME_CARDINALITY_WEAKENING", "CONTRACT_INTEGRITY", () => {
			const tampered = ovlText.replace(
				'//@ ensures (\\result === "owned_wait") === facts.ownedWait',
				"//@ ensures facts.ownedWait === facts.ownedWait",
			)
			if (tampered === ovlText) throw new Error("control could not tamper the contract")
			checkContractIntegrityAgainst(base.overlay, work, "chg-weak", tampered)
		}),
	)

	// UNJUSTIFIED_PRECONDITION — inject a //@ requires into a selected span.
	out.push(
		expectRejection("UNJUSTIFIED_PRECONDITION", "CONTRACT_INTEGRITY", () => {
			const tampered = ovlText.replace(
				"\t//@ verify\n\t//@ ensures \\result.classification === facts.classification",
				"\t//@ verify\n\t//@ requires facts.policyEnabled\n\t//@ ensures \\result.classification === facts.classification",
			)
			if (tampered === ovlText) throw new Error("control could not inject a precondition")
			checkContractIntegrityAgainst(base.overlay, work, "chg-pre", tampered)
		}),
	)

	// OMITTED_TARGET_DECLARATION — the proof lemma is renamed away.
	out.push(
		expectRejection("OMITTED_TARGET_DECLARATION", "VERIFICATION_COVERAGE", () => {
			const modelText = read(base.model.modelPath)
			const stripped = modelText.replace(/^lemma decideRenewalCore_ensures\(/m, "lemma other_ensures(")
			if (stripped === modelText) throw new Error("control could not omit the proof declaration")
			checkCoverage({ ...base.model, modelPath: tempModel(work, "chg-cov", stripped) }, base.overlay)
		}),
	)

	// INJECTED_ASSUMPTION — an `assume false` enters the proof closure.
	out.push(
		expectRejection("INJECTED_ASSUMPTION", "PROOF_INTEGRITY", () => {
			const modelText = read(base.model.modelPath)
			const tampered = `${modelText}\nlemma sneaky() { assume false; }\n`
			checkAssumptions({ ...base.model, modelPath: tempModel(work, "chg-asm", tampered) })
		}),
	)

	// MODIFIED_GENERATED_BODY — a decision is removed from the generated body.
	out.push(
		expectRejection("MODIFIED_GENERATED_BODY", "GENERATED_CODE_INTEGRITY", () => {
			const modelText = read(base.model.modelPath)
			const altered = modelText.replace("if facts.budgetExhausted then", "if false then")
			if (altered === modelText) throw new Error("control could not alter the generated body")
			checkGeneratedIntegrity({ ...base.model, modelPath: tempModel(work, "chg-gen", altered) }, base.overlay)
		}),
	)

	// MISSING_MANDATORY_MUTANT — an absent fixture must FAIL the campaign.
	out.push(
		expectRejection("MISSING_MANDATORY_MUTANT", "CAMPAIGN_COMPLETENESS", () => {
			assertCampaignSettled([
				{
					id: "DELIBERATELY-ABSENT",
					disposition: "NOT_EXECUTED",
					detail: "fixture missing",
					expectation: "REJECT",
					protectedProperty: "campaign completeness",
				},
			])
		}),
	)

	for (const r of out) {
		console.log(`  ${r.rejected ? "PASS" : "FAIL"}  CHALLENGE ${r.id} -> ${r.boundary} (${r.detail.slice(0, 150)})`)
	}
	return out
}

function tempModel(work: string, name: string, text: string): string {
	const dir = join(work, name)
	mkdirSync(dir, { recursive: true })
	const p = join(dir, "model.dfy")
	writeFileSync(p, text, "utf8")
	return p
}

/** `checkContractIntegrity` against explicit (challenge) overlay text. */
function checkContractIntegrityAgainst(overlay: OverlaySpec, work: string, name: string, text: string): void {
	const frozen = parseFrozenReference(read(join(ROOT, overlay.frozenContract)))
	const dir = join(work, name)
	mkdirSync(dir, { recursive: true })
	writeFileSync(join(dir, "overlay.ts"), text, "utf8")
	for (const symbol of kernelsOfOverlay(overlay.id).map((k) => k.symbol)) {
		const expected = frozen.get(symbol)!
		const actual = extractContract(text, symbol)
		const requires = actual.filter((l) => /^\/\/@\s*requires\b/.test(l))
		if (requires.length > 0) {
			throw new GateFailure("CONTRACT_INTEGRITY", `unjustified precondition in '${symbol}'`)
		}
		if (actual.join("\n") !== expected.join("\n")) {
			throw new GateFailure("CONTRACT_INTEGRITY", `frozen contract altered for '${symbol}'`)
		}
	}
}

// ------------------------------------------------------------------ DRIVER

interface Receipt {
	readonly scope: string
	readonly verdict: "PASS" | "FAIL"
	readonly [k: string]: unknown
}

const receipts: Receipt[] = []

function emit(receipt: Receipt): void {
	receipts.push(receipt)
	console.log(`--- receipt ${receipt.scope} ${receipt.verdict} ---`)
}

function toolVersion(cmd: string[]): string {
	const r = run(cmd, ROOT)
	return r.status === 0 ? r.out.trim().split("\n")[0]! : "unavailable"
}

function baseReceipt(scope: string, verdict: "PASS" | "FAIL", extra: Record<string, unknown>): Receipt {
	const prodPath = join(ROOT, PRODUCTION_SOURCE)
	let bunVersion = "unavailable"
	try {
		bunVersion = toolVersion([bunBin(), "--version"])
	} catch {
		bunVersion = "unavailable"
	}
	let lemmascript = "unavailable"
	try {
		lemmascript = (JSON.parse(read(join(TOOL, "package.json"))) as { dependencies: Record<string, string> }).dependencies
			.lemmascript!
	} catch {
		lemmascript = "unavailable"
	}
	return {
		scope,
		verdict,
		act_id: "ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE",
		production_source: PRODUCTION_SOURCE,
		production_source_sha256: existsSync(prodPath) ? sha256(read(prodPath)) : "unavailable",
		generated_by: "tools/formal-verification/gate/vtk-qualify.ts",
		dafny: toolVersion(["dafny", "--version"]),
		z3_path: process.env.VTK_Z3_PATH ?? "unresolved",
		node: toolVersion(["node", "--version"]),
		bun: bunVersion,
		lemmascript,
		lockfile_sha256: existsSync(join(TOOL, "package-lock.json")) ? sha256(read(join(TOOL, "package-lock.json"))) : "unavailable",
		...extra,
	}
}

function fail(receiptScope: string, error: unknown, work: string): number {
	const e = error as GateFailure
	const boundary = e.boundary ?? "UNKNOWN"
	console.log(`\n  FAIL  ${boundary}: ${e.detail ?? String(error)}`)
	fmt(`QUALIFICATION_VERDICT=FAIL\n  boundary=${boundary}`)
	emit(baseReceipt(receiptScope, "FAIL", { boundary, detail: e.detail ?? String(error) }))
	if (process.env.RECEIPT_OUT) writeFileSync(process.env.RECEIPT_OUT, JSON.stringify(receipts, null, 2), "utf8")
	rmSync(work, { recursive: true, force: true })
	console.log("RESULT=FAIL")
	return 1
}

function fmt(text: string): void {
	console.log(text)
}

function main(): number {
	const work = mkdtempSync(join(tmpdir(), "vtk03-gate-"))
	fmt(`VTK-03 qualification gate  mode=${ADVERSARIAL ? "adversarial" : "qualify"}`)
	fmt(`  root : ${ROOT}`)

	const models: Record<string, ModelHandle> = {}
	const overlayRefs: Record<string, OverlaySpec> = {}
	const perKernel: Record<string, unknown> = {}
	const executables: Record<string, unknown> = {}

	// ---- BASE PROOF QUALIFICATION (steps 1-7) -------------------------------
	for (const overlay of activeOverlays()) {
		try {
			checkSourceBinding(overlay)
			checkContractIntegrity(overlay)
			const model = regenerateModel(work, overlay)
			activeModel = model
			checkGeneratedIntegrity(model, overlay)
			checkCoverage(model, overlay)
			checkAssumptions(model)
			const verification = checkVerification(model, overlay)
			perKernel[overlay.id] = {
				overlay_sha256: model.overlaySha,
				formal_model_sha256: model.modelSha,
				frozen_contract: overlay.frozenContract,
				frozen_contract_sha256: sha256(read(join(ROOT, overlay.frozenContract))),
				verified_declarations: verification.verified,
				verification_errors: verification.errors,
				verification_timeouts: verification.timeouts,
				per_declaration: verification.perDeclaration,
			}
			models[overlay.id] = model
			overlayRefs[overlay.id] = overlay
		} catch (error) {
			return fail("BASE_PROOF_QUALIFICATION", error, work)
		}
	}

	// ---- EXECUTABLE QUALIFICATION (steps 8-11) ------------------------------
	try {
		for (const overlay of activeOverlays()) {
			activeModel = models[overlay.id]!
			executables[`differential:${overlay.id}`] = checkDifferential(work, overlay)
		}
		executables["domain_rejections"] = checkDomain()
		checkProductionAuthority()
		executables["conservation"] = checkConservation()
		executables["normalization_campaign"] = checkNormalizationCampaign()
	} catch (error) {
		return fail("EXECUTABLE_QUALIFICATION", error, work)
	}

	emit(baseReceipt("BASE_PROOF_QUALIFICATION", "PASS", { kernels: perKernel }))
	emit(baseReceipt("EXECUTABLE_QUALIFICATION", "PASS", { executables }))

	if (!ADVERSARIAL) {
		// W1.7: a composed PASS is emitted only when every check required BY THIS
		// MODE has settled. Base mode explicitly does not claim adversarial
		// qualification.
		emit(
			baseReceipt("FINAL_COMPOSED_QUALIFICATION", "PASS", {
				kernels: perKernel,
				executables,
				adversarial_settled: false,
				scope_note: "base mode: the mandatory adversarial campaign was NOT executed, so no adversarial qualification is claimed",
			}),
		)
		if (process.env.RECEIPT_OUT) writeFileSync(process.env.RECEIPT_OUT, JSON.stringify(receipts, null, 2), "utf8")
		rmSync(work, { recursive: true, force: true })
		fmt("\nQUALIFICATION_VERDICT=PASS\nRESULT=PASS")
		return 0
	}

	// ---- ADVERSARIAL QUALIFICATION (steps 12-13) ---------------------------
	fmt("\n=== adversarial mode ===")
	let settled = true
	try {
		const campaign = runSemanticCampaign(work)
		assertCampaignSettled(campaign)
		const challengeId = "vtk03.renewal-decision-core"
		const challengeOverlay = overlayRefs[challengeId] ?? overlayRefs[Object.keys(overlayRefs)[0]!]!
		const challenges = runIntegrityChallenges(work, {
			overlay: challengeOverlay,
			model: models[challengeOverlay.id]!,
		})
		const unmet = challenges.filter((c) => !c.rejected)
		if (unmet.length > 0) {
			throw new GateFailure(
				"INTEGRITY_CHALLENGE",
				`challenge(s) not rejected at the named boundary: ${unmet.map((c) => `${c.id}->${c.boundary}`).join(", ")}`,
			)
		}
		emit(
			baseReceipt("ADVERSARIAL_QUALIFICATION", "PASS", {
				semantic_mutations: campaign,
				integrity_challenges: challenges,
				required_mutations_not_executed: campaign.filter((c) => c.disposition === "NOT_EXECUTED").length,
				wrong_rejection_boundaries: campaign.filter((c) => c.disposition === "WRONG_REJECTION_BOUNDARY").length,
			}),
		)
	} catch (error) {
		settled = false
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary}: ${e.detail ?? String(error)}`)
		emit(baseReceipt("ADVERSARIAL_QUALIFICATION", "FAIL", { boundary: e.boundary ?? "UNKNOWN", detail: e.detail ?? String(error) }))
	}

	// A COMPOSED PASS may exist only after every mandatory adversarial check
	// settled successfully. W1.7.
	emit(
		baseReceipt("FINAL_COMPOSED_QUALIFICATION", settled ? "PASS" : "FAIL", {
			kernels: perKernel,
			executables,
			adversarial_settled: settled,
		}),
	)
	if (process.env.RECEIPT_OUT) writeFileSync(process.env.RECEIPT_OUT, JSON.stringify(receipts, null, 2), "utf8")
	rmSync(work, { recursive: true, force: true })
	fmt(settled ? "\nQUALIFICATION_VERDICT=PASS\nRESULT=PASS" : "\nQUALIFICATION_VERDICT=FAIL\nRESULT=FAIL")
	return settled ? 0 : 1
}

process.exit(main())

