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
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync, copyFileSync } from "node:fs"
import { createHash, randomBytes } from "node:crypto"
import { tmpdir } from "node:os"
import { dirname, join, resolve, sep } from "node:path"
import {
	COMPOSITION,
	COMPOSITION_CHALLENGES,
	COMPOSITION_COMPOSED_DECISION,
	COMPOSITION_THEOREM_CONTRACTS,
	CONSERVATION_DRIVER,
	BWA_CORRESPONDENCE,
	CORRESPONDENCE,
	DOMAIN_DRIVER,
	DOMAIN_EXPECTED_REJECTIONS,
	EXECUTABLE_EVIDENCE,
	type ExecutableEvidenceSuiteSpec,
	HISTORICAL_V1_CONTRACT,
	INTEGRITY_CHALLENGES,
	KERNELS,
	NORMALIZATION_DRIVER,
	NORMALIZATION_MUTATIONS,
	OVERLAYS,
	PRODUCTION_AUTHORITY,
	SEMANTIC_MUTATIONS,
	type CorrespondenceSpec,
	type KernelSpec,
	type OverlaySpec,
	VTK_RID_TARGET,
	VTK_BRQ_TARGET,
	VTK_TOCA_TARGET,
	type BrqTargetSpec,
	type BrqExternalGateSpec,
	VTK_08_COMPLETION_ADMISSION_TARGET,
	VTK_09_PUBLICATION_FENCING_TARGET,
	VTK09_PRODUCTION_MUTANT_SPECS,
	TOCA_COMMITTED_HANDOFF_TARGET,
	TOCA_HANDOFF_BRIDGE,
	TOCA_HANDOFF_BRIDGE_CONFIG,
	TOCA_HANDOFF_REQUIRED_ROWS,
	TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS,
	TOCA_HANDOFF_TYPECHECK_PROJECT,
	VTK_TOCA_SCENARIO_IDS,
	type RidExternalGateSpec,
	type TocaExternalGateSpec,
	type TocaTargetSpec,
	type TocaHandoffExternalGateSpec,
	type TocaCommittedHandoffTargetSpec,
	type RidSeamSpec,
	type RidTargetSpec,
	type Vtk08ExternalGateSpec,
	type Vtk08TargetSpec,
	VTK_AA_01_TARGET,
	AA01_PROOF_MUTANT_IDS,
	type VtkAaExternalGateSpec,
	type VtkAaTargetSpec,
	OPD_TARGET,
	OPD_C7_TARGET,
	OPD_AFV_ROUTE,
	type OpdExternalGateSpec,
	type OpdTargetSpec,
} from "./kernels"
import { validateOpdSourceManifest, OPD_MUTANT_FILE_BY_ID } from "../verification/opd01c5.source-admission"
// ACT-CLINEMM-OPD-02-C7 W4 — thin additive successor source admission. It reuses
// the incumbent validator VERBATIM and only extends the authority map for the C7
// successor manifest's own newly registered C7 subjects; the incumbent validator
// and the frozen C5-C5 manifest are untouched.
import { validateOpdC7SourceManifest } from "../verification/opd02c7.source-admission"
// ACT-CLINEMM-OPD-01-C5-C1 — the ONE pure (compiled-dist-free) exact identity-set
// authority shared with the correspondence driver + the trusted AFV digest/route
// helpers. Neither import pulls the compiled @cline dist, so the native gate can
// conserve the authority BEFORE the AFV preflight / dist importer spawn.
import {
	OPD_CORP_EXPECTED_ROW_IDS,
	OPD_EXPECTED_SEAM_WITNESS_IDS,
	parseIdentityList,
	validateExactIdentitySet,
} from "../verification/opd01c5.identity-sets"
import { RECEIPT_SCHEMA, isInsideRepo, realpathOrNull, sha256File } from "../../../factory/scripts/sdk-artifact-freshness"
import { AA01_CONFIGS, AA01_CORRESPONDENCE_ROWS, AA01_ROSTER_SUITE_PATHS, AA01_SCOPE_IDS, AA01_SCOPE_REGISTRY, AA01_SUITES } from "../verification/aa01c3c4.roster"
import {
	AA01_SCOPE_ADAPTERS,
	aa01ScopeSemanticReceiptFile,
	aa01ScopeSemanticReportRef,
	aa01ScopeSourceRoster,
	validateAa01ScopeAdapter,
} from "../verification/aa01c3c4c1c2c7c3c2c1.scope-adapters"
import {
	AA01C3C4_AGENTS_DIST_ALLOWED_DEEP,
	AA01C3C4_AGENTS_DIST_FORBIDDEN,
	AA01C3C4_AGENTS_SOURCE_CONFIG,
	AA01C3C4_AGENTS_SOURCE_ENTRY,
	AA01C3C4_AGENTS_SOURCE_RUNTIME,
	AA01C3C4_PRODUCTION_VARIANTS,
	AA01C3C4_RP13_CONSUMER_TOTAL,
	AA01C3C4_RP13_HOST_CONFIG,
	AA01C3C4_RP13_HOST_TOTAL,
	AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG,
	AA01C3C4_SOURCE_BOUND_SUITES,
	aa01c3c4SuiteSourceBindingConfig,
} from "../verification/aa01c3c4.production-mutants.roster"
import {
	classifyKill,
	countFailed,
	countSkipped,
	designatedMatches,
	assertionsForSuite,
	parseVitestReport,
	suiteFileResolvesUnder,
	suiteGreen,
	validateReportSchema,
	type VitestReport,
} from "../verification/aa01c3c4.production-mutants.report"
import {
	validateEmitterFramesArtifact,
	validateProjectionArtifact,
} from "../../../apps/vscode/src/shared/aa01-c3c3c2-projection-artifact"
import {
	AA01C3C4C1_PRODUCTION_DISPOSITIONS,
	AA01C3C4C1_REQUIRED_CONTROL_IDS,
	AA01C3C4C1_REQUIRED_PROOF_FAMILIES,
	AA01C3C4C1_REQUIRED_PROTECTIONS,
	AA01C3C4C1_REQUIRED_ROW_IDS,
	AA01C3C4C1_REQUIRED_SUBPROPERTIES,
	type Aa01ProductionDisposition,
} from "../verification/aa01c3c4c1.required-coverage"
import {
	AA01C3C4C1_FROZEN_MODEL_PATH,
	AA01C3C4C1_FROZEN_MODEL_SHA256,
	AA01C3C4C1_NON_MUTANT_PROTECTIONS,
	AA01C3C4C1_RP08_FIXTURE,
	aa01c3c4c1NonMutantSpec,
	type Aa01NonMutantAcceptedRecord,
} from "../verification/aa01c3c4c1.non-mutant-protections"
import {
	classifyAudit,
	classifyVerification,
	processSucceeded,
	proofFailures,
	type ToolResponse,
	type VerificationOutcome,
} from "./outcome"
import { parseDeclarations } from "./declarations"
import { vtk07CompositionCampaign } from "./caseKeys"
import { resolveFreshRidDir } from "../verification/vtk_rid.evidence-out"

const ROOT = resolve(import.meta.dir, "../../..")
const TOOL = join(ROOT, "tools/formal-verification")

const ADVERSARIAL = process.argv.includes("--adversarial")
const ONLY_KERNEL = (() => {
	const i = process.argv.indexOf("--kernel")
	return i >= 0 ? process.argv[i + 1] : null
})()

/** ACT-CLINEMM-VTK-RID-C2 — scoped TARGET selection (the VTK-RID registration). */
const ONLY_TARGET = (() => {
	const i = process.argv.indexOf("--target")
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

function run(cmd: string[], cwd: string, env?: Record<string, string>, timeoutMs?: number): ToolResponse {
	// NODE_PATH is exported for EVERY child so the Dafny-compiled JavaScript can
	// resolve its own runtime dependencies (bignumber.js) from the pinned
	// toolchain's isolated node_modules. This mirrors the incumbent gate.
	// ACT-CLINEMM-VTK-05-C4-CONTINUATION-03: `timeoutMs` is an EXPLICIT bounded
	// execution budget. A child that exceeds it is killed by the platform and
	// classified as a timeout by its SIGNAL — never read as a small exit code.
	try {
		const proc = Bun.spawnSync(cmd, {
			cwd,
			env: { ...process.env, NODE_PATH: join(TOOL, "node_modules"), ...(env ?? {}) },
			stdout: "pipe",
			stderr: "pipe",
			...(timeoutMs === undefined ? {} : { timeout: timeoutMs }),
		})
		return {
			status: proc.exitCode ?? -1,
			// A signalled process has no exit code; recording the signal keeps
			// "killed" distinguishable from "ran and failed" (C03).
			signal: proc.signalCode ?? null,
			spawnFailed: false,
			out: `${proc.stdout.toString()}${proc.stderr.toString()}`,
		}
	} catch (error) {
		return { status: -1, signal: null, spawnFailed: true, out: String(error) }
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
export function checkSourceBinding(overlay: OverlaySpec, overlayTextOverride?: string, announce = true): void {
	// ACT-CLINEMM-VTK-04 — the production source is PER OVERLAY (`overlay.productionSource`)
	// instead of the former single module-level constant, so a kernel registered
	// from an INDEPENDENT production module is bound against ITS OWN source. The
	// incumbent overlays carry the incumbent path verbatim, so their binding
	// behaviour is unchanged.
	const prodPath = join(ROOT, overlay.productionSource)
	const ovlPath = join(ROOT, overlay.path)
	if (!existsSync(prodPath)) throw new GateFailure("SOURCE_BINDING", `production source missing: ${overlay.productionSource}`)
	// ACT-CLINEMM-VTK-03-C1 (QTB06): an adversarial challenge submits its
	// ALTERED overlay TEXT to this SAME function, so the mutated input and the
	// ordinary input are judged by one implementation. The referenced TYPE and
	// INTERFACE declarations are bound too (QTB07), so replacing a type while
	// leaving the executable body untouched is refused.
	const prod = read(prodPath)
	// ACT-CLINEMM-VTK-07 — the DECLARATION closure may legitimately span more
	// than one production module (a referenced type can be declared in a
	// sibling module and merely re-exported from `productionSource`). The
	// declaration texts are concatenated for the EXISTING binder; the
	// executable-span comparison below still reads `productionSource` alone.
	// Absent `declarationSources`, this is exactly `prod` (byte-identical
	// incumbent behaviour).
	const declarationText =
		overlay.declarationSources && overlay.declarationSources.length > 0
			? [prod, ...overlay.declarationSources.map((p) => read(join(ROOT, p)))].join("\n")
			: prod
	let ovl: string
	if (overlayTextOverride !== undefined) {
		ovl = overlayTextOverride
	} else {
		if (!existsSync(ovlPath)) throw new GateFailure("SOURCE_BINDING", `overlay missing: ${overlay.path}`)
		ovl = read(ovlPath)
	}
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
	// QTB07 / C2 W1.2 — bind the DECLARATION CLOSURE, not only the function
	// bodies. The referenced types, interfaces and discriminated unions are what
	// the frozen contract quantifies over, so a type declaration substituted
	// while the executable body stayed byte-identical would silently change the
	// domain. The AST binder refuses a member-type swap, an optionality swap, an
	// omitted declaration and a duplicate declaration.
	const closure = checkDeclarationClosure(overlay, declarationText, ovl)
	spans.push(...closure.map((c) => `${c.name}:${c.sha}`))
	if (announce) pass("1.source", `executable spans and declaration closure conserved (${spans.join(" ")})`)
}

interface ClosureEntry {
	readonly name: string
	readonly sha: string
}

/**
 * ACT-CLINEMM-VTK-03-C2 (W1.2) — THE BOUNDED DECLARATION CLOSURE.
 *
 * Replaces the incumbent sorted-token multiset (`normalizeDecl`), which accepted
 * a member-type swap (RED02) and an optionality swap (RED03), and which SKIPPED
 * a production declaration the overlay omitted (RED04).
 *
 * For the overlay's own selected declaration population this requires:
 *
 *     EXPECTED_DECLARATION_IDS == ACTUAL_DECLARATION_IDS
 *     MISSING_DECLARATIONS   = 0
 *     DUPLICATE_DECLARATIONS = 0
 *     PARSE_DIAGNOSTICS      = 0
 *
 * and then requires each declaration's deterministic structural representation
 * (member names and associated types, optionality, literal values, union
 * alternatives, modifiers, generic parameters, declaration kind and referenced
 * symbols) to be IDENTICAL in the production source and the overlay. Comments
 * and irrelevant formatting are ignored by the printer.
 *
 * It is deliberately NOT a general dependency analyser: the manifest names the
 * exact closure each overlay must carry.
 */
export function checkDeclarationClosure(overlay: OverlaySpec, prod: string, ovl: string): ClosureEntry[] {
	const production = parseDeclarations(prod)
	const overlayDecls = parseDeclarations(ovl)
	if (production.parseDiagnostics > 0) {
		throw new GateFailure("SOURCE_BINDING", `PARSE_DIAGNOSTICS=${production.parseDiagnostics}: the production source is not a parseable declaration population`)
	}
	if (overlayDecls.parseDiagnostics > 0) {
		throw new GateFailure("SOURCE_BINDING", `PARSE_DIAGNOSTICS=${overlayDecls.parseDiagnostics}: the overlay is not a parseable declaration population`)
	}
	if (overlayDecls.duplicates.length > 0) {
		throw new GateFailure("SOURCE_BINDING", `DUPLICATE_DECLARATIONS: ${overlayDecls.duplicates.join(", ")}`)
	}
	const expected = [...overlay.expectedDeclarations].sort()
	const actual = overlayDecls.declarations.map((d) => d.name).sort()
	const missing = expected.filter((name) => !actual.includes(name))
	const unexpected = actual.filter((name) => !expected.includes(name))
	if (missing.length > 0) {
		throw new GateFailure("SOURCE_BINDING", `MISSING_DECLARATIONS: the overlay omits ${missing.join(", ")}`)
	}
	if (unexpected.length > 0) {
		throw new GateFailure("SOURCE_BINDING", `UNEXPECTED_DECLARATIONS: the overlay declares ${unexpected.join(", ")} outside the selected closure`)
	}
	const entries: ClosureEntry[] = []
	for (const name of expected) {
		const prodDecl = production.declarations.find((d) => d.name === name)
		const ovlDecl = overlayDecls.declarations.find((d) => d.name === name)
		if (!prodDecl) {
			throw new GateFailure("SOURCE_BINDING", `MISSING_DECLARATIONS: production does not declare '${name}'`)
		}
		if (!ovlDecl) {
			throw new GateFailure("SOURCE_BINDING", `MISSING_DECLARATIONS: the overlay does not declare '${name}'`)
		}
		if (prodDecl.kind !== ovlDecl.kind) {
			throw new GateFailure(
				"SOURCE_BINDING",
				`DECLARATION CLOSURE NOT CONSERVED for '${name}': production declares a ${prodDecl.kind}, the overlay a ${ovlDecl.kind}`,
			)
		}
		if (prodDecl.canonical !== ovlDecl.canonical) {
			throw new GateFailure(
				"SOURCE_BINDING",
				`DECLARATION CLOSURE NOT CONSERVED for '${name}': the overlay declaration differs structurally from production (production: ${prodDecl.canonical.slice(0, 200)})`,
			)
		}
		entries.push({ name, sha: sha256(prodDecl.canonical).slice(0, 16) })
	}
	return entries
}


// ----------------------------------------------------- [2] CONTRACT INTEGRITY

/**
 * The COMPLETE normalized contract must equal the COMMITTED frozen reference.
 * Counting clauses is not enough: a same-cardinality weakening replaces clause
 * TEXT and is rejected here. The reference is never regenerated in this run.
 */
export function checkContractIntegrity(overlay: OverlaySpec, overlayTextOverride?: string, announce = true): void {
	const ovlPath = join(ROOT, overlay.path)
	const refPath = join(ROOT, overlay.frozenContract)
	if (!existsSync(refPath)) throw new GateFailure("CONTRACT_INTEGRITY", `frozen contract reference missing: ${overlay.frozenContract}`)
	// QTB06: an adversarial challenge submits its ALTERED overlay TEXT to THIS
	// same validator, so mutated and ordinary inputs are judged by one function.
	const ovl = overlayTextOverride ?? read(ovlPath)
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
	if (announce) pass("2.contract", `complete frozen contract bound for ${declared.join(", ")} (reference ${overlay.frozenContract})`)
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
		const generated = join(dir, "model.dfy.gen")
		// A FRESH artifact is only meaningful if the translator actually
		// SUCCEEDED: a leftover file from an earlier run is not evidence (C03).
		rmSync(generated, { force: true })
		const r = run([lsc(), "gen", "model.ts"], dir, { NODE_PATH: join(TOOL, "node_modules") })
		if (!processSucceeded(r)) {
			throw new GateFailure(
				"TRANSLATION",
				`translator exited ${r.status}${r.signal ? ` (signal ${r.signal})` : ""} for '${overlay.id}': ${r.out.slice(0, 400)}`,
			)
		}
		if (!existsSync(generated)) {
			throw new GateFailure("TRANSLATION", `translator exited 0 but produced no fresh model for '${overlay.id}': ${r.out.slice(0, 400)}`)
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
	// ACT-CLINEMM-VTK-04 — the mechanical-image comparison reads the overlay's OWN
	// production source, not a single global module.
	const prod = read(join(ROOT, overlay.productionSource))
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
	// ACT-CLINEMM-VTK-03-C1 (QTB02). The incumbent read ONLY the text and never
	// the auditor's exit status, and Dafny 4.11 exits ZERO even when it reports
	// findings. Audit cleanliness is therefore decided by the CLASSIFIED
	// completion (exit 0 + recognized completion line + ZERO findings).
	const outcome = classifyAudit(audit)
	if (outcome.kind === "audit_failed") {
		throw new GateFailure("PROOF_INTEGRITY", `AUDIT DID NOT COMPLETE: ${outcome.detail}`)
	}
	if (outcome.kind === "audit_findings") {
		throw new GateFailure(
			"PROOF_INTEGRITY",
			`dafny audit reported ${outcome.findings} unapproved finding(s): ${outcome.detail}`,
		)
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
	pass("6.audit", `dafny audit completed with 0 findings (exit ${audit.status}); no assume/axiom/verify-false/extern in the closure`)
}

// ------------------------------------------------------------ [7] VERIFICATION

export interface VerificationSummary {
	readonly verified: number
	readonly errors: number
	readonly timeouts: number
	readonly perDeclaration: Array<{ symbol: string; lemma: string; verified: number }>
}

/**
 * W1.2 / GRED-01 correction. Successful verification now REQUIRES:
 *  - the verifier process to report success (a signalled or non-zero process is
 *    never proof evidence),
 *  - a RECOGNIZED completion summary with a readable ZERO error count,
 *  - POSITIVE verification coverage (`verified >= 1`) — the GRED-01 response of
 *    "0 verified, 0 errors" is REJECTED here,
 *  - no timeout or inconclusive result,
 *  - each EXPECTED proof declaration verified ON ITS OWN via `--filter-symbol`,
 *    so an irrelevant helper cannot satisfy the gate.
 *
 * ACT-CLINEMM-VTK-03-C1: the classification itself is delegated to the SINGLE
 * `classifyVerification` helper so the ordinary run and every adversarial
 * challenge are decided by the same code.
 */
/**
 * THE SHARED VERIFICATION VALIDATOR (QTB06).
 *
 * The ordinary proof gate and every adversarial verification challenge submit
 * their outcome to THIS function, so a mutated response can never be judged by
 * a reconstructed copy of the acceptance logic. It throws at the NAMED boundary
 * unless the outcome is a recognized, positively-covered proof success.
 */
export function assertVerificationAccepted(outcome: VerificationOutcome): void {
	switch (outcome.kind) {
		case "verified":
			return
		case "proof_failed":
			throw new GateFailure("VERIFICATION", `verifier reported ${outcome.errors} error(s): ${outcome.diagnostics.slice(0, 2).join(" | ")}`)
		case "parse_failed":
			throw new GateFailure("VERIFICATION", `verifier could not parse the model (${outcome.errors} parse error(s))`)
		case "resolution_failed":
			throw new GateFailure("VERIFICATION", `verifier could not resolve the model (${outcome.errors} resolution error(s))`)
		case "invalid_invocation":
			throw new GateFailure("VERIFICATION", `verifier invocation was rejected: ${outcome.detail}`)
		case "compilation_failed":
			throw new GateFailure("VERIFICATION", `compilation failed: ${outcome.detail}`)
		case "timeout":
			throw new GateFailure("VERIFICATION", `verification did not conclude: ${outcome.detail}`)
		case "infrastructure_failed":
			throw new GateFailure("VERIFICATION", `verifier infrastructure failure: ${outcome.detail}`)
		case "unrecognized_output":
			throw new GateFailure("VERIFICATION_COVERAGE", `ZERO_VERIFIED_OR_UNRECOGNIZED: ${outcome.detail}`)
	}
}

export function checkVerification(model: ModelHandle, overlay: OverlaySpec): VerificationSummary {
	const modelText = read(model.modelPath)
	const whole = run(["dafny", "verify", model.modelPath], ROOT)
	const outcome = classifyVerification(whole, modelText)
	assertVerificationAccepted(outcome)
	if (outcome.kind !== "verified") {
		// Unreachable: assertVerificationAccepted returns only on `verified`.
		throw new GateFailure("VERIFICATION", "unreachable: non-verified outcome passed the shared validator")
	}
	const perDeclaration: Array<{ symbol: string; lemma: string; verified: number }> = []
	for (const kernel of kernelsOfOverlay(overlay.id)) {
		const one = run(["dafny", "verify", model.modelPath, `--filter-symbol=${kernel.proofLemma}.`], ROOT)
		const p = classifyVerification(one, modelText)
		if (p.kind !== "verified") {
			throw new GateFailure(
				"VERIFICATION_COVERAGE",
				`expected proof declaration '${kernel.proofLemma}' was NOT verified (${p.kind}${
					"detail" in p ? `: ${p.detail}` : ""
				})`,
			)
		}
		perDeclaration.push({ symbol: kernel.symbol, lemma: kernel.proofLemma, verified: p.verified })
	}
	pass(
		"7.verify",
		`${outcome.verified} verified / 0 errors, 0 timeouts; per-declaration ${perDeclaration
			.map((d) => `${d.lemma}=${d.verified}`)
			.join(" ")}`,
	)
	return { verified: outcome.verified, errors: 0, timeouts: 0, perDeclaration }
}

// ------------------------------------------------------------ [8] DIFFERENTIAL

let activeModel: ModelHandle | null = null

interface DifferentialResult {
	readonly sections: Array<{ section: string | null; cases: number; keys: number; sha: string }>
	/** sha256 of the INDEPENDENT expected, compiled-model and production key sets. */
	readonly identities: Record<string, string>
	readonly compiledInputSha: string
	readonly compiledArtifactSha: string
}

/** C2 W1.5.4/W1.5.5 — the artifact identities the final receipt records. */
let lastCompiledInputSha = "unavailable"
let lastCompiledArtifactSha = "unavailable"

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

/** The case KEY is the `inputs` half of an `inputs|outputs` row, or the first
 * `inputFields` comma-separated fields of a FLAT row (the budget stream). */
export function extractCaseKey(row: string, inputFields: number | null = null): string {
	if (inputFields !== null) return row.split(",").slice(0, inputFields).join(",")
	const bar = row.indexOf("|")
	return bar < 0 ? row : row.slice(0, bar)
}

/**
 * C2 W1.4 — THE SHARED EXACT-CASE-POPULATION VALIDATOR.
 *
 * Extracted so the ordinary differential AND the permanent regression suite
 * judge case populations with ONE implementation (never a test-only copy).
 * It requires, for a single population:
 *
 *     EXPECTED_KEYS == TS_KEYS == DAFNY_KEYS
 *     DUPLICATE_KEYS   = 0
 *     OUTPUT_MISMATCHES = 0
 *
 * Matching row counts alone are insufficient (RED05): a substitution applied
 * identically to BOTH streams keeps counts and agreement intact and is detected
 * only because the expected identity set is constructed INDEPENDENTLY.
 */
export function assertExactCasePopulation(input: {
	readonly label: string
	readonly cases: number
	readonly inputFields: number | null
	readonly expected: readonly string[]
	readonly modelRows: readonly string[]
	readonly prodRows: readonly string[]
}): { readonly keys: number; readonly sha: string } {
	const { label, cases, inputFields, expected, modelRows, prodRows } = input
	if (modelRows.length !== cases) {
		throw new GateFailure("DIFFERENTIAL", `COMPILED MODEL case population for '${label}' is ${modelRows.length}, expected ${cases}`)
	}
	if (prodRows.length !== cases) {
		throw new GateFailure("DIFFERENTIAL", `PRODUCTION case population for '${label}' is ${prodRows.length}, expected ${cases}`)
	}
	const modelKeySet = new Set(modelRows.map((row) => extractCaseKey(row, inputFields)))
	const prodKeySet = new Set(prodRows.map((row) => extractCaseKey(row, inputFields)))
	if (modelKeySet.size !== cases) {
		throw new GateFailure("DIFFERENTIAL", `DUPLICATE CASE IDENTITIES in the compiled model for '${label}': ${modelKeySet.size} of ${modelRows.length}`)
	}
	if (prodKeySet.size !== cases) {
		throw new GateFailure("DIFFERENTIAL", `DUPLICATE CASE IDENTITIES in production for '${label}': ${prodKeySet.size} of ${prodRows.length}`)
	}
	if (expected.length !== cases) {
		throw new GateFailure(
			"DIFFERENTIAL",
			`EXPECTED POPULATION SELF-INCONSISTENT for '${label}': the frozen domain yields ${expected.length} identities, the manifest declares ${cases}`,
		)
	}
	const expectedSet = new Set(expected)
	if (expectedSet.size !== expected.length) {
		throw new GateFailure("DIFFERENTIAL", `DUPLICATE EXPECTED CASE IDENTITIES for '${label}': ${expectedSet.size} of ${expected.length}`)
	}
	const modelMissing = [...expectedSet].filter((k) => !modelKeySet.has(k))
	const modelExtra = [...modelKeySet].filter((k) => !expectedSet.has(k))
	const prodMissing = [...expectedSet].filter((k) => !prodKeySet.has(k))
	const prodExtra = [...prodKeySet].filter((k) => !expectedSet.has(k))
	if (modelMissing.length > 0 || modelExtra.length > 0) {
		throw new GateFailure(
			"DIFFERENTIAL",
			`EXPECTED KEY MISMATCH in the compiled model for '${label}': missing [${modelMissing.slice(0, 3).join(" ; ")}] unexpected [${modelExtra.slice(0, 3).join(" ; ")}]`,
		)
	}
	if (prodMissing.length > 0 || prodExtra.length > 0) {
		throw new GateFailure(
			"DIFFERENTIAL",
			`EXPECTED KEY MISMATCH in production for '${label}': missing [${prodMissing.slice(0, 3).join(" ; ")}] unexpected [${prodExtra.slice(0, 3).join(" ; ")}]`,
		)
	}
	const modelSorted = [...modelRows].sort()
	const prodSorted = [...prodRows].sort()
	for (let i = 0; i < modelSorted.length; i += 1) {
		if (modelSorted[i] !== prodSorted[i]) {
			throw new GateFailure("DIFFERENTIAL", `DIFFERENTIAL MISMATCH in '${label}': model '${modelSorted[i]}' vs production '${prodSorted[i]}'`)
		}
	}
	return { keys: modelKeySet.size, sha: sha256(modelSorted.join("\n")) }
}

/**
 * W5 / C2 W1.4 — EXHAUSTIVE finite correspondence over the DECLARED finite domain.
 */
export function checkDifferential(work: string, overlay: OverlaySpec): DifferentialResult {
	const harness = join(ROOT, overlay.harness)
	if (!existsSync(harness)) throw new GateFailure("DIFFERENTIAL", `harness missing: ${overlay.harness}`)
	if (!activeModel) throw new GateFailure("DIFFERENTIAL", "no regenerated model available")
	const diffDir = join(work, `diff-${overlay.id}`)
	mkdirSync(diffDir, { recursive: true })
	const compiledInput = join(diffDir, overlay.harnessInclude)
	copyFileSync(activeModel.modelPath, compiledInput)
	copyFileSync(harness, join(diffDir, "harness.dfy"))
	// C2 W1.5.4 — the COMPILED INPUT must be the VERIFIED model byte-for-byte.
	const compiledInputSha = sha256(read(compiledInput))
	if (compiledInputSha !== activeModel.modelSha) {
		throw new GateFailure(
			"MODEL_IDENTITY",
			`COMPILED INPUT IDENTITY MISMATCH for '${overlay.id}': verified ${activeModel.modelSha.slice(0, 16)}, compiled ${compiledInputSha.slice(0, 16)}`,
		)
	}
	const sweep = join(diffDir, "sweep.js")
	// C2 W1.5: the DUPLICATE compiler invocation introduced during C1 is removed.
	// The expected artifact is cleared FIRST and the single invocation must EXIT
	// SUCCESSFULLY — FILE_EXISTS is not the predicate (QTB05).
	rmSync(sweep, { force: true })
	const build = run(["dafny", "build", "--target:js", "harness.dfy", "-o", "sweep"], diffDir)
	if (!processSucceeded(build)) {
		throw new GateFailure(
			"DIFFERENTIAL",
			`compiler exited ${build.status}${build.signal ? ` (signal ${build.signal})` : ""}: ${build.out.slice(-500)}`,
		)
	}
	if (!existsSync(sweep)) {
		throw new GateFailure("DIFFERENTIAL", `compiler exited 0 but produced no executable artifact: ${build.out.slice(-300)}`)
	}
	const compiledArtifactSha = sha256(readFileSync(sweep))
	const modelRun = run(["node", "sweep.js"], diffDir)
	if (modelRun.status !== 0) throw new GateFailure("DIFFERENTIAL", `compiled model execution failed (exit ${modelRun.status})`)
	const prodRun = run([bunBin(), `./${overlay.differential}`], ROOT)
	if (prodRun.status !== 0) {
		throw new GateFailure("DIFFERENTIAL", `production-side execution failed (exit ${prodRun.status}): ${prodRun.out.slice(-400)}`)
	}
	const modelSections = splitSections(modelRun.out)
	const prodSections = splitSections(prodRun.out)
	const summaries: Array<{ section: string | null; cases: number; keys: number; sha: string }> = []
	// C2 W1.4 — the identity shas of the INDEPENDENT expected set and of each
	// stream's key set, so a reproducibility run can compare them explicitly.
	const identities: Record<string, string> = {}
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
		// C2 W1.4 — ONE shared validator (never a test-only copy). It enforces
		// EXPECTED_KEYS == TS_KEYS == DAFNY_KEYS with zero duplicates and zero
		// output mismatches against the INDEPENDENTLY constructed expected set.
		const expected = population.expectedKeys()
		const checked = assertExactCasePopulation({
			label,
			cases: population.cases,
			inputFields: population.inputFields,
			expected,
			modelRows,
			prodRows,
		})
		summaries.push({ section: population.section, cases: population.cases, keys: checked.keys, sha: checked.sha })
		identities[`${label}:expected`] = sha256([...expected].sort().join("\n"))
		identities[`${label}:model`] = sha256(
			modelRows
				.map((row) => extractCaseKey(row, population.inputFields))
				.sort()
				.join("\n"),
		)
		identities[`${label}:production`] = sha256(
			prodRows
				.map((row) => extractCaseKey(row, population.inputFields))
				.sort()
				.join("\n"),
		)
	}
	lastCompiledInputSha = compiledInputSha
	lastCompiledArtifactSha = compiledArtifactSha
	pass(
		"8.differential",
		summaries.map((s) => `${s.section ?? "(flat)"} ${s.cases}/${s.cases} (${s.keys} unique keys, sha ${s.sha.slice(0, 12)})`).join("; "),
	)
	return { sections: summaries, identities, compiledInputSha, compiledArtifactSha }
}

// ------------------------------------------------------ [9] SEMANTIC DOMAIN

/**
 * ACT-CLINEMM-VTK-03-C2 (W1.1) — THE DISCRIMINATING DOMAIN-GUARD ACCEPTANCE.
 *
 * The incumbent challenge threw `GateFailure("SEMANTIC_DOMAIN", ...)` in BOTH
 * of its branches — once when the driver rejected an invalid fixture, and once
 * when it rejected nothing — and its enclosing `expectRejection()` accepted
 * either. A driver that FAILED to execute and a driver that ADMITTED every
 * out-of-domain fixture were therefore indistinguishable from a genuine
 * adversarial qualification.
 *
 * This function is the ONE place that decides the domain challenge, and it
 * distinguishes exactly three outcomes:
 *
 *   DRIVER_EXECUTION_FAILED   the process did not succeed — never evidence
 *   INVALID_FIXTURE_ACCEPTED  it ran but did not reject every intended fixture
 *   INVALID_FIXTURE_REJECTED  it ran AND rejected every intended fixture
 *
 * Only the last authorizes successful adversarial qualification.
 */
export type DomainGuardDisposition = "DRIVER_EXECUTION_FAILED" | "INVALID_FIXTURE_ACCEPTED" | "INVALID_FIXTURE_REJECTED"

export interface DomainGuardVerdict {
	readonly disposition: DomainGuardDisposition
	readonly rejected: ReadonlyArray<string>
	readonly missing: ReadonlyArray<string>
	readonly detail: string
}

/** The fixture identities a driver response claims to have rejected. */
export function rejectedFixtures(out: string): string[] {
	return [...out.matchAll(/^REJECTED \(([^)]*)\)/gm)].map((m) => m[1]!.trim())
}

/**
 * Classify ONE domain-driver outcome. The intended fixture identity is checked,
 * not merely the COUNT of rejections: rejecting some other fixture, or a subset,
 * is `INVALID_FIXTURE_ACCEPTED`.
 */
export function classifyDomainGuard(
	resp: ToolResponse,
	expected: readonly string[] = DOMAIN_EXPECTED_REJECTIONS,
): DomainGuardVerdict {
	if (!processSucceeded(resp)) {
		return {
			disposition: "DRIVER_EXECUTION_FAILED",
			rejected: [],
			missing: [...expected],
			detail: `the domain driver did not execute successfully (status ${resp.status}${resp.signal ? `, signal ${resp.signal}` : ""})`,
		}
	}
	const rejected = rejectedFixtures(resp.out)
	const missing = expected.filter((id) => !rejected.includes(id))
	if (missing.length > 0) {
		return {
			disposition: "INVALID_FIXTURE_ACCEPTED",
			rejected,
			missing,
			detail: `the domain guard rejected ${rejected.length} fixture(s) but ACCEPTED the intended invalid fixture(s) [${missing.join(" | ")}]`,
		}
	}
	return {
		disposition: "INVALID_FIXTURE_REJECTED",
		rejected,
		missing: [],
		detail: `the domain guard rejected every intended invalid fixture (${rejected.length})`,
	}
}

/** Throws at SEMANTIC_DOMAIN unless a genuine rejection was established. */
export function assertDomainGuardDiscriminating(verdict: DomainGuardVerdict): number {
	if (verdict.disposition !== "INVALID_FIXTURE_REJECTED") {
		throw new GateFailure("SEMANTIC_DOMAIN", `${verdict.disposition}: ${verdict.detail}`)
	}
	return verdict.rejected.length
}

export function checkDomain(): number {
	const r = run([bunBin(), `./${DOMAIN_DRIVER}`], ROOT)
	const rejects = assertDomainGuardDiscriminating(classifyDomainGuard(r))
	pass("9.domain", `${rejects} intended out-of-domain fixtures rejected by the executed guard`)
	return rejects
}


// -------------------------------------------------- [10] PRODUCTION AUTHORITY

/**
 * W3.5 — the verified core must be the code PRODUCTION executes.
 *
 * ACT-CLINEMM-VTK-04. The incumbent hardcoded ONE production family (the renewal
 * adapter delegating to `classifyRenewalProgressCore` / `decideRenewalCore` and
 * the coordinator consuming `decideTwlRenewal`). That made the authority witness
 * a property of the GATE rather than of the registered kernel population, so a
 * second, independent production source could not be qualified at all.
 *
 * The witness is now DATA (`PRODUCTION_AUTHORITY`, one entry per production
 * source). The renewal entry encodes exactly the incumbent assertions, so its
 * qualified behaviour is conserved; the VTK-04 entry asserts that the verified
 * host execution-policy decision is REACHED by its production adapter and
 * request-level consumer.
 */
export function checkProductionAuthority(): void {
	const witnessed: string[] = []
	for (const spec of PRODUCTION_AUTHORITY) {
		const prod = read(join(ROOT, spec.source))
		for (const delegation of spec.delegations) {
			const span = extractSpan(prod, delegation.symbol)
			for (const consumed of delegation.consumes) {
				if (!span.includes(consumed)) {
					throw new GateFailure(
						"PRODUCTION_AUTHORITY",
						`${delegation.symbol} in ${spec.source} does not consume the verified core (missing '${consumed}')`,
					)
				}
			}
		}
		for (const consumer of spec.consumers) {
			const consumerText = read(join(ROOT, consumer.path))
			for (const mention of consumer.mentions) {
				if (!consumerText.includes(mention)) {
					throw new GateFailure(
						"PRODUCTION_AUTHORITY",
						`the production consumer ${consumer.path} does not reach the decision (missing '${mention}')`,
					)
				}
			}
		}
		if (spec.forbidVerificationSelector && /process\.env\.[A-Z_]*VTK/.test(prod)) {
			throw new GateFailure("PRODUCTION_AUTHORITY", `production source carries a verification selector: ${spec.source}`)
		}
		witnessed.push(`${spec.source}(${spec.delegations.length} delegation(s), ${spec.consumers.length} consumer(s))`)
	}
	pass("10.authority", `production authority witnessed: ${witnessed.join(" ")}`)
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
 *
 * C2 W1.3 — the campaign population is EXACT. The executed identity set must
 * equal the mandatory declared set, so a campaign that silently derived fewer
 * mutants (or renamed one) cannot settle. Completeness is never inferred from a
 * PASS-line count.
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
	const executed = [...r.out.matchAll(/NORMALIZATION_MUTANT (\S+)=/g)].map((m) => m[1]!)
	const seen = new Set<string>()
	const duplicates: string[] = []
	for (const id of executed) {
		if (seen.has(id)) duplicates.push(id)
		else seen.add(id)
	}
	if (duplicates.length > 0) {
		throw new GateFailure("NORMALIZATION_CAMPAIGN", `DUPLICATE MUTANT IDENTITIES: ${[...new Set(duplicates)].join(", ")}`)
	}
	const expected = NORMALIZATION_MUTATIONS.map((m) => m.id)
	const missing = expected.filter((id) => !seen.has(id))
	const unexpected = [...seen].filter((id) => !expected.includes(id))
	if (missing.length > 0) {
		throw new GateFailure("NORMALIZATION_CAMPAIGN", `MISSING MUTANT IDENTITIES: ${missing.join(", ")}`)
	}
	if (unexpected.length > 0) {
		throw new GateFailure("NORMALIZATION_CAMPAIGN", `UNEXPECTED MUTANT IDENTITIES: ${unexpected.join(", ")}`)
	}
	pass("11b.normalization", line)
	return line
}

// ------------------------------------- [14] CONTAINMENT CORRESPONDENCE

/**
 * ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — THE FAIL-CLOSED FORMAL QUALIFICATION
 * OF THE CONTAINMENT AUTHORITY.
 *
 * ORDINARY DEVELOPMENT versus EXPLICIT FORMAL QUALIFICATION.
 *
 *   ORDINARY DEVELOPMENT. Dafny is OPTIONAL. A developer running the vitest
 *   suite without the pinned toolchain gets an explicit SKIP of the executed
 *   correspondence block (`describe.skipIf`), because the formal toolchain is
 *   deliberately NOT a prerequisite for building, running or releasing ClineMM.
 *
 *   EXPLICIT FORMAL QUALIFICATION. This function. Here EVERY missing
 *   prerequisite is a HARD FAILURE at a NAMED boundary:
 *
 *       TOOLCHAIN       dafny absent, unusable, or an unsupported version
 *       CORRESPONDENCE  the model or the executed reference is missing
 *       CORRESPONDENCE  a containment control (DM01–DM03) does not verify
 *       CORRESPONDENCE  REFERENCE COMPILATION FAILED
 *       CORRESPONDENCE  REFERENCE EXECUTION FAILED / TIMED OUT
 *       CORRESPONDENCE  ZERO_COMPARISONS (an empty stream is not evidence)
 *       CORRESPONDENCE  UNEXECUTED_DIFFERENTIAL (a skipped production
 *                       differential is not evidence)
 *       CORRESPONDENCE  an exact-population or output mismatch
 *       CORRESPONDENCE  a DM01–DM03 decision control was NOT rejected
 *
 * SAME ACTUAL SOURCE IDENTITY. The controls are verified against ONE copy of
 * the model and the compiled reference EXECUTES that same copy; its digest is
 * captured before verification and re-captured after execution, so a model that
 * changed underneath the campaign cannot be reported as qualified.
 *
 * NO NEW VERIFICATION FRAMEWORK. It reuses the incumbent classifier
 * (`classifyVerification` / `proofFailures`), the incumbent fresh-artifact
 * compilation discipline, the incumbent exact-case-population comparison shape,
 * and the incumbent production suite (through the project's own test runner) as
 * the production-side executor.
 */
export interface CorrespondenceSummary {
	readonly id: string
	readonly cases: number
	readonly keys: number
	readonly outputsSha: string
	readonly controls: Record<string, number>
	readonly decisionControls: ReadonlyArray<{ readonly id: string; readonly disposition: string; readonly detail: string }>
	readonly modelSha256: string
	readonly referenceSha256: string
	readonly productionSources: Record<string, string>
	readonly dafny: string
}

/**
 * The MAJOR version of an observed Dafny version string, or `null` when the
 * string is not a recognized version. An unreadable version is NEVER assumed to
 * be the qualified one.
 *
 * MEASURED: the pinned Dafny prints `Dafny 4.11.0` from `dafny --version`, while
 * some distributions print the bare `4.11.0`. BOTH are accepted; anything else
 * fails closed.
 */
export function parseDafnyMajor(text: string): number | null {
	const prefixed = text.match(/\bDafny\s+(\d+)\.(\d+)\.(\d+)/i)
	const bare = prefixed ?? text.trim().match(/^(\d+)\.(\d+)\.(\d+)\b/m)
	if (!bare) return null
	const major = Number(bare[1])
	return Number.isFinite(major) ? major : null
}

/**
 * THE FAIL-CLOSED TOOLCHAIN GATE. A `probe` may be supplied so an integrity
 * challenge submits a SIMULATED response to this SAME predicate.
 */
export function assertToolchainQualified(spec: CorrespondenceSpec, probe?: ToolResponse): string {
	const response = probe ?? run(["dafny", "--version"], ROOT)
	const shape = `status ${response.status}${response.signal ? `, signal ${response.signal}` : ""}${response.spawnFailed ? ", spawn failed" : ""}`
	if (!processSucceeded(response)) {
		throw new GateFailure(
			"TOOLCHAIN",
			`dafny is not usable for FORMAL QUALIFICATION (${shape}): ${response.out.trim().slice(0, 200) || "(no output)"}. Ordinary development may skip the formal block; qualification may not.`,
		)
	}
	const first = response.out.trim().split("\n")[0]?.trim() ?? ""
	const major = parseDafnyMajor(response.out)
	if (major === null) {
		throw new GateFailure("TOOLCHAIN", `unrecognized Dafny version string: ${first || "(empty)"}`)
	}
	if (major < spec.dafnyMajor) {
		throw new GateFailure(
			"TOOLCHAIN",
			`INCORRECT TOOLCHAIN VERSION: ${first} is older than the qualified major version ${spec.dafnyMajor}`,
		)
	}
	return first
}

/**
 * The `requires`/`ensures` clause block of a NAMED Dafny lemma, normalized to
 * trimmed lines. This is the CONTRACT BINDING for a decision control: the
 * fixture's block must be byte-identical to the committed model's, so a control
 * can never weaken the property its rejection is supposed to demonstrate.
 */
export function extractDafnyLemmaContract(text: string, lemma: string): string[] {
	const lines = text.split("\n")
	const start = lines.findIndex((l) => l.startsWith(`lemma ${lemma}(`))
	if (start < 0) throw new GateFailure("CORRESPONDENCE", `lemma '${lemma}' is absent from the contract source`)
	const out: string[] = []
	for (let i = start + 1; i < lines.length; i += 1) {
		const trimmed = lines[i]!.trim()
		if (trimmed.length === 0) continue
		if (trimmed.startsWith("{")) break
		if (trimmed.startsWith("requires ") || trimmed.startsWith("ensures ")) out.push(trimmed)
		else break
	}
	return out
}

interface DecisionControlResult {
	readonly id: string
	readonly disposition: "REJECTED" | "NOT_REJECTED"
	readonly detail: string
}

/**
 * Execute ONE DM01–DM03 decision control against the SAME classifier the
 * ordinary proof steps use. A control settles only when the verifier reports a
 * RECOGNIZED PROOF-OBLIGATION failure located INSIDE the named lemma — an
 * accepted mutant, a parse/resolution failure or a failure elsewhere does not.
 */
export function runDecisionControl(
	work: string,
	spec: CorrespondenceSpec,
	control: CorrespondenceSpec["decisionControls"][number],
): DecisionControlResult {
	const path = join(ROOT, control.file)
	if (!existsSync(path)) return { id: control.id, disposition: "NOT_REJECTED", detail: `fixture missing: ${control.file}` }
	const fixture = read(path)
	const modelText = read(join(ROOT, spec.model))
	// CONTRACT BINDING — the control must carry the EXACT frozen clause block.
	const expectedBlock = extractDafnyLemmaContract(modelText, control.lemma)
	const actualBlock = extractDafnyLemmaContract(fixture, control.lemma)
	if (expectedBlock.join("\n") !== actualBlock.join("\n")) {
		return {
			id: control.id,
			disposition: "NOT_REJECTED",
			detail: `the control does not carry the exact frozen contract of '${control.lemma}' (${actualBlock.length} clause(s) found, ${expectedBlock.length} required)`,
		}
	}
	const dir = join(work, `dm-${control.id}`)
	mkdirSync(dir, { recursive: true })
	copyFileSync(path, join(dir, "control.dfy"))
	const r = run(["dafny", "verify", "control.dfy"], dir, undefined, 120_000)
	const outcome = classifyVerification(r, fixture)
	if (outcome.kind !== "proof_failed") {
		return {
			id: control.id,
			disposition: "NOT_REJECTED",
			detail: `the verifier did not reach a proof-obligation failure (${outcome.kind}${"detail" in outcome ? `: ${outcome.detail}` : ""})`,
		}
	}
	const failures = proofFailures(r, fixture)
	const relevant = failures.filter((f) => f.declaration === control.lemma)
	if (relevant.length === 0) {
		const where = failures.map((f) => f.declaration ?? "?").join(", ") || "(none)"
		return { id: control.id, disposition: "NOT_REJECTED", detail: `failure(s) landed on [${where}], not on '${control.lemma}'` }
	}
	if (!relevant.some((f) => /postcondition/i.test(f.message))) {
		return {
			id: control.id,
			disposition: "NOT_REJECTED",
			detail: `the failure inside '${control.lemma}' is not a postcondition failure: ${relevant[0]!.message}`,
		}
	}
	return { id: control.id, disposition: "REJECTED", detail: relevant[0]!.message }
}

export interface ReferenceExecution {
	readonly rows: readonly string[]
	readonly modelSha256: string
	readonly referenceSha256: string
	readonly controls: Record<string, number>
}

/**
 * VERIFY THE CONTAINMENT CONTROLS, then COMPILE AND EXECUTE the committed
 * reference — all against ONE copy of the model, whose digest is captured
 * before verification and re-checked after execution.
 *
 * FAIL-CLOSED: a missing model/reference, an unverified control, a compilation
 * failure, an execution failure, a killed (timed-out) execution and an empty
 * result stream are each a HARD FAILURE. None of them is a skip.
 */
export function executeReference(work: string, spec: CorrespondenceSpec, timeoutMs = 120_000): ReferenceExecution {
	const modelPath = join(ROOT, spec.model)
	const referencePath = join(ROOT, spec.reference)
	if (!existsSync(modelPath)) throw new GateFailure("CORRESPONDENCE", `containment model missing: ${spec.model}`)
	if (!existsSync(referencePath)) throw new GateFailure("CORRESPONDENCE", `executed reference missing: ${spec.reference}`)
	const dir = join(work, `corr-${spec.id}`)
	mkdirSync(dir, { recursive: true })
	const modelCopy = join(dir, spec.referenceInclude)
	const referenceCopy = join(dir, "harness.dfy")
	copyFileSync(modelPath, modelCopy)
	copyFileSync(referencePath, referenceCopy)
	// THE ACTUAL SOURCE IDENTITY the whole step is bound to.
	const modelSha256 = sha256(read(modelCopy))
	const referenceSha256 = sha256(read(referenceCopy))
	const modelText = read(modelCopy)

	// ---- CONTROLS: DM01–DM03 verify ON THEIR OWN, against THIS copy --------
	const controls: Record<string, number> = {}
	for (const control of spec.controls) {
		const r = run(["dafny", "verify", spec.referenceInclude, `--filter-symbol=${control}.`], dir, undefined, timeoutMs)
		const outcome = classifyVerification(r, modelText)
		if (outcome.kind !== "verified") {
			throw new GateFailure(
				"CORRESPONDENCE",
				`containment control '${control}' is NOT verified (${outcome.kind}${"detail" in outcome ? `: ${outcome.detail}` : ""})`,
			)
		}
		if (outcome.verified < 1) {
			throw new GateFailure("CORRESPONDENCE", `containment control '${control}' reported no positively verified declaration`)
		}
		controls[control] = outcome.verified
	}

	// ---- COMPILE the executed reference ------------------------------------
	const artifact = join(dir, "corr.js")
	rmSync(artifact, { force: true })
	const build = run(["dafny", "build", "--target:js", "harness.dfy", "-o", "corr"], dir, undefined, timeoutMs)
	if (!processSucceeded(build)) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`REFERENCE COMPILATION FAILED (exit ${build.status}${build.signal ? `, signal ${build.signal}` : ""}): ${build.out.slice(-500)}`,
		)
	}
	if (!existsSync(artifact)) {
		throw new GateFailure("CORRESPONDENCE", `the compiler exited 0 but produced no reference artifact: ${build.out.slice(-300)}`)
	}

	// ---- EXECUTE it under an explicit bounded budget -----------------------
	// The compiled reference is executed with the REPOSITORY RUNTIME (bun,
	// already a hard requirement of this gate), so the step does not depend on a
	// second JavaScript runtime being present.
	const exec = run([bunBin(), "corr.js"], dir, undefined, timeoutMs)
	if (exec.spawnFailed) throw new GateFailure("CORRESPONDENCE", `REFERENCE EXECUTION could not start: ${exec.out.slice(0, 300)}`)
	if (exec.signal !== null) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`REFERENCE EXECUTION DID NOT CONCLUDE: killed by signal ${exec.signal} (bounded budget ${timeoutMs}ms)`,
		)
	}
	if (exec.status !== 0) {
		throw new GateFailure("CORRESPONDENCE", `REFERENCE EXECUTION FAILED (exit ${exec.status}): ${exec.out.slice(-500)}`)
	}
	const rows = exec.out
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.includes("|"))

	// ---- RE-READ the identity the campaign actually executed ---------------
	if (sha256(read(modelCopy)) !== modelSha256) {
		throw new GateFailure("CORRESPONDENCE", `MODEL IDENTITY CHANGED during qualification for '${spec.id}'`)
	}
	if (sha256(read(referenceCopy)) !== referenceSha256) {
		throw new GateFailure("CORRESPONDENCE", `REFERENCE IDENTITY CHANGED during qualification for '${spec.id}'`)
	}
	return { rows, modelSha256, referenceSha256, controls }
}

export interface PopulationCheck {
	readonly keys: number
	readonly comparisons: number
	readonly outputsSha: string
}

/**
 * THE EXACT CORRESPONDENCE POPULATION.
 *
 * Requires, for BOTH streams:
 *
 *     CASE_COUNT == manifest cases
 *     UNIQUE_KEYS == CASE_COUNT
 *     KEY_SET == the INDEPENDENTLY constructed expected set
 *     OUTPUT_FIELD_COUNT == manifest outputFields
 *     OUTPUT_MISMATCHES == 0
 *
 * and additionally requires the reference to EXERCISE both completion outcomes,
 * so a degenerate stream (one repeated answer) cannot qualify. An EMPTY stream
 * is `ZERO_COMPARISONS` / `UNEXECUTED_DIFFERENTIAL` — never a pass.
 */
export function assertCorrespondencePopulation(input: {
	readonly spec: CorrespondenceSpec
	readonly referenceRows: readonly string[]
	readonly productionRows: readonly string[]
}): PopulationCheck {
	const { spec, referenceRows, productionRows } = input
	if (referenceRows.length === 0) {
		throw new GateFailure("CORRESPONDENCE", "ZERO_COMPARISONS: the executed reference produced no correspondence case")
	}
	if (productionRows.length === 0) {
		throw new GateFailure(
			"CORRESPONDENCE",
			"UNEXECUTED_DIFFERENTIAL: the production side produced no correspondence case — a skipped differential is not evidence",
		)
	}
	const expected = spec.expectedKeys()
	if (expected.length !== spec.cases) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`MANIFEST SELF-INCONSISTENT: the frozen domain yields ${expected.length} identities, the manifest declares ${spec.cases}`,
		)
	}
	const expectedSet = new Set(expected)
	if (expectedSet.size !== expected.length) {
		throw new GateFailure("CORRESPONDENCE", `DUPLICATE EXPECTED CASE IDENTITIES: ${expectedSet.size} of ${expected.length}`)
	}
	const parse = (row: string): { key: string; outputs: string } => {
		const bar = row.indexOf("|")
		if (bar < 0) throw new GateFailure("CORRESPONDENCE", `MALFORMED ROW (no output half): ${row}`)
		return { key: row.slice(0, bar).trim(), outputs: row.slice(bar + 1).trim() }
	}
	const side = (label: string, rows: readonly string[]): Map<string, string> => {
		const map = new Map<string, string>()
		for (const row of rows) {
			const { key, outputs } = parse(row)
			if (map.has(key)) throw new GateFailure("CORRESPONDENCE", `DUPLICATE CASE IDENTITY in ${label}: ${key}`)
			const fields = outputs.split(",").length
			if (fields !== spec.outputFields) {
				throw new GateFailure(
					"CORRESPONDENCE",
					`OUTPUT FIELD COUNT for '${key}' in ${label} is ${fields}, the manifest declares ${spec.outputFields}`,
				)
			}
			map.set(key, outputs)
		}
		const missing = [...expectedSet].filter((k) => !map.has(k))
		const unexpected = [...map.keys()].filter((k) => !expectedSet.has(k))
		if (missing.length > 0) {
			throw new GateFailure("CORRESPONDENCE", `EXPECTED KEY MISMATCH in ${label}: missing [${missing.slice(0, 3).join(" ; ")}]`)
		}
		if (unexpected.length > 0) {
			throw new GateFailure("CORRESPONDENCE", `EXPECTED KEY MISMATCH in ${label}: unexpected [${unexpected.slice(0, 3).join(" ; ")}]`)
		}
		return map
	}
	const reference = side("the executed reference", referenceRows)
	const production = side("production", productionRows)
	const completion = (outputs: string): string => outputs.split(",")[3] ?? ""
	const eligible = [...reference.values()].filter((o) => completion(o) === spec.completionEligibleValue).length
	const blocked = [...reference.values()].filter((o) => completion(o) === spec.completionBlockedValue).length
	if (eligible === 0 || blocked === 0) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`DEGENERATE REFERENCE DOMAIN: ${eligible} eligible / ${blocked} blocked — both completion outcomes must be exercised`,
		)
	}
	const mismatches: string[] = []
	for (const key of [...expectedSet].sort()) {
		const want = reference.get(key)!
		const got = production.get(key)!
		if (want !== got) mismatches.push(`${key}: reference=${want} production=${got}`)
	}
	if (mismatches.length > 0) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`CORRESPONDENCE MISMATCH (${mismatches.length} of ${spec.cases}): ${mismatches.slice(0, 3).join(" ; ")}`,
		)
	}
	const canonical = [...expectedSet].sort().map((key) => `${key}|${production.get(key)}`)
	return { keys: production.size, comparisons: canonical.length, outputsSha: sha256(canonical.join("\n")) }
}

export interface ProductionDifferentialExecution {
	readonly rows: readonly string[]
	readonly exit: number
}

/**
 * EXECUTE THE PRODUCTION SIDE of the correspondence.
 *
 * WHY THROUGH THE PROJECT'S TEST RUNNER. The production decision path is the
 * real `SdkController` publication + `BackgroundNotifyCoordinator` authority +
 * the real deferred-completion barrier, which require the host module surface
 * the incumbent vitest suite already mocks. The suite is therefore the
 * executor, and it is driven in QUALIFICATION mode: it must actually RUN, it
 * must emit its observed case stream to `VTK_CORRESPONDENCE_OUT`, and a skipped
 * or filtered-away block leaves no stream at all — which the population check
 * refuses as `UNEXECUTED_DIFFERENTIAL`.
 */
export function executeProductionDifferential(work: string, spec: CorrespondenceSpec, timeoutMs = 600_000): ProductionDifferentialExecution {
	const outPath = join(work, `production-${spec.id}.jsonl`)
	rmSync(outPath, { force: true })
	const suiteDir = join(ROOT, "apps/vscode")
	if (!existsSync(join(suiteDir, spec.productionSuite))) {
		throw new GateFailure("CORRESPONDENCE", `production suite missing: apps/vscode/${spec.productionSuite}`)
	}
	const result = run(
		[bunBin(), "x", "vitest", "run", "--config", "vitest.config.ts", spec.productionSuite, "-t", spec.productionTest, "--reporter=dot"],
		suiteDir,
		{ VTK_QUALIFICATION: "1", VTK_CORRESPONDENCE_OUT: outPath },
		timeoutMs,
	)
	if (result.spawnFailed) {
		throw new GateFailure("CORRESPONDENCE", `the production differential could not be started: ${result.out.slice(0, 300)}`)
	}
	if (result.signal !== null) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`the production differential DID NOT CONCLUDE: killed by signal ${result.signal} (bounded budget ${timeoutMs}ms)`,
		)
	}
	if (result.status !== 0) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`the production differential FAILED (exit ${result.status}): ${result.out.split("\n").slice(-12).join(" | ").slice(-700)}`,
		)
	}
	if (!existsSync(outPath)) {
		throw new GateFailure(
			"CORRESPONDENCE",
			"UNEXECUTED_DIFFERENTIAL: the production suite exited 0 but emitted no observed case stream (the correspondence block did not run)",
		)
	}
	const rows = read(outPath)
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0 && l.includes("|"))
	return { rows, exit: result.status }
}

/**
 * THE FAIL-CLOSED CORRESPONDENCE QUALIFICATION — the whole step.
 */
export function checkFormalCorrespondence(work: string, spec: CorrespondenceSpec = CORRESPONDENCE): CorrespondenceSummary {
	const dafny = assertToolchainQualified(spec)
	const reference = executeReference(work, spec)
	const decisionControls = spec.decisionControls.map((control) => runDecisionControl(work, spec, control))
	const notRejected = decisionControls.filter((c) => c.disposition !== "REJECTED")
	const production = executeProductionDifferential(work, spec)
	const population = assertCorrespondencePopulation({
		spec,
		referenceRows: reference.rows,
		productionRows: production.rows,
	})
	// A decision control that is not rejected fails the qualification AFTER the
	// correspondence itself settled, so the receipt always carries both.
	if (notRejected.length > 0) {
		throw new GateFailure(
			"CORRESPONDENCE",
			`DECISION CONTROL NOT REJECTED: ${notRejected.map((c) => `${c.id} (${c.detail})`).join(" ; ")}`,
		)
	}
	const productionSources: Record<string, string> = {}
	for (const source of spec.productionSources) {
		productionSources[source] = existsSync(join(ROOT, source)) ? sha256(read(join(ROOT, source))) : "unavailable"
	}
	pass(
		"14.correspondence",
		`${population.comparisons}/${spec.cases} cases compared (${population.keys} unique keys, outputs sha ${population.outputsSha.slice(0, 12)}); controls ${Object.keys(
			reference.controls,
		).length} verified; DM01–DM03 ${decisionControls.length} rejected; model ${reference.modelSha256.slice(0, 12)} reference ${reference.referenceSha256.slice(0, 12)}`,
	)
	return {
		id: spec.id,
		cases: spec.cases,
		keys: population.keys,
		outputsSha: population.outputsSha,
		controls: reference.controls,
		decisionControls: decisionControls.map((c) => ({ id: c.id, disposition: c.disposition, detail: c.detail })),
		modelSha256: reference.modelSha256,
		referenceSha256: reference.referenceSha256,
		productionSources,
		dafny,
	}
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
 * W1.3 / GRED-02 / C2 W1.5 corrections.
 *
 * A MISSING fixture is `NOT_EXECUTED` and FAILS the campaign; it is never a skip.
 * The mutant is mechanically translated by the same pinned translator and
 * verified against the FROZEN contract of its overlay — the contract is never
 * weakened to make a mutant pass.
 *
 * C2 W1.5: translation now requires a SUCCESSFUL process and a FRESH artifact
 * (a leftover `.dfy.gen` from an earlier run is not evidence), the historical v1
 * control is bound to its EXACT frozen block rather than to "carries some
 * ensures", and a semantic rejection must be a relevant POSTCONDITION failure
 * inside the expected declaration.
 */
function verifyMutant(
	file: string,
	overlayId: string,
	work: string,
	expectedDeclaration: string | null = null,
): { disposition: MutationDisposition; detail: string } {
	const path = join(ROOT, file)
	if (!existsSync(path)) return { disposition: "NOT_EXECUTED", detail: `fixture missing: ${file}` }
	const overlay = overlayById(overlayId)
	const dir = join(work, `mut-${sha256(file).slice(0, 10)}`)
	mkdirSync(dir, { recursive: true })
	copyFileSync(path, join(dir, "m.ts"))
	const generated = join(dir, "m.dfy.gen")
	// C2 W1.5.1 — a FRESH artifact: clear the target BEFORE translating, and
	// require the translator to have EXITED SUCCESSFULLY.
	rmSync(generated, { force: true })
	const gen = run([lsc(), "gen", "m.ts"], dir, { NODE_PATH: join(TOOL, "node_modules") })
	if (!processSucceeded(gen)) {
		return {
			disposition: "INFRASTRUCTURE_FAILURE",
			detail: `translator exited ${gen.status}${gen.signal ? ` (signal ${gen.signal})` : ""}: ${gen.out.slice(0, 240)}`,
		}
	}
	if (!existsSync(generated)) {
		return { disposition: "INFRASTRUCTURE_FAILURE", detail: `translator exited 0 but produced no fresh model: ${gen.out.slice(0, 240)}` }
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
			// C2 W1.5.2 — the expected-acceptance over-allocation control is valid
			// ONLY while it carries the EXACT HISTORICAL v1 contract. "It has some
			// ensures clause" is not a binding.
			const v1 = HISTORICAL_V1_CONTRACT.get(symbol)
			if (!v1) {
				return {
					disposition: "WRONG_REJECTION_BOUNDARY",
					detail: `control '${symbol}' has no recorded historical v1 contract`,
				}
			}
			if (actual.join("\n") !== v1.join("\n")) {
				return {
					disposition: "WRONG_REJECTION_BOUNDARY",
					detail: `control '${symbol}' does NOT carry the exact historical v1 contract`,
				}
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
	const mutantText = read(generated)
	writeFileSync(mutantPath, mutantText, "utf8")
	if (expectedDeclaration !== null && !new RegExp(`^lemma ${expectedDeclaration}\\(`, "m").test(mutantText)) {
		return {
			disposition: "WRONG_REJECTION_BOUNDARY",
			detail: `expected proof declaration '${expectedDeclaration}' absent from the generated mutant`,
		}
	}
	const r = run(["dafny", "verify", mutantPath], dir)
	// ACT-CLINEMM-VTK-03-C1 (QTB01). The incumbent returned EXPECTED_REJECTION for
	// ANY non-zero status, so a PARSE failure (exit 2) or a RESOLUTION failure
	// (also exit 2) authorized a semantic rejection. Only a RECOGNIZED
	// PROOF-OBLIGATION failure located INSIDE the expected declaration counts.
	const outcome = classifyVerification(r, mutantText)
	switch (outcome.kind) {
		case "proof_failed": {
			const failures = proofFailures(r, mutantText)
			const relevant =
				expectedDeclaration === null ? failures : failures.filter((f) => f.declaration === expectedDeclaration)
			if (relevant.length === 0) {
				return {
					disposition: "WRONG_REJECTION_BOUNDARY",
					detail: `failure(s) landed on [${failures.map((f) => f.declaration ?? "?").join(", ")}], not the expected '${expectedDeclaration ?? "(any)"}'`,
				}
			}
			// C2 W1.5.3 — a semantic rejection must be a POSTCONDITION failure in the
			// expected declaration, not merely an arbitrary proof failure.
			if (expectedDeclaration !== null && !relevant.some((f) => /postcondition/i.test(f.message))) {
				return {
					disposition: "WRONG_REJECTION_BOUNDARY",
					detail: `the failure inside '${expectedDeclaration}' is not a postcondition failure: ${relevant[0]!.message}`,
				}
			}
			return {
				disposition: "EXPECTED_REJECTION_OBSERVED",
				detail: `${relevant.length} relevant failure(s) in '${relevant[0]!.declaration ?? "?"}': ${relevant[0]!.message}`,
			}
		}

		case "verified":
			return { disposition: "EXPECTED_ACCEPTANCE_OBSERVED", detail: `${outcome.verified} verified, 0 errors` }
		case "parse_failed":
			// PARSE_FAILED != SEMANTIC_MUTANT_REJECTED (C03).
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `mutant did not PARSE (${outcome.errors} parse error(s)) — not a counterexample` }
		case "resolution_failed":
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `mutant did not RESOLVE (${outcome.errors} resolution error(s)) — not a counterexample` }
		case "timeout":
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `verification did not conclude: ${outcome.detail}` }
		case "infrastructure_failed":
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `infrastructure failure: ${outcome.detail}` }
		case "invalid_invocation":
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `invalid invocation: ${outcome.detail}` }
		case "compilation_failed":
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `compilation failed: ${outcome.detail}` }
		case "unrecognized_output":
			return { disposition: "INFRASTRUCTURE_FAILURE", detail: `unrecognized verifier outcome: ${outcome.detail}` }
	}
}

export function runSemanticCampaign(work: string): CampaignEntry[] {
	const out: CampaignEntry[] = []
	for (const mutation of SEMANTIC_MUTATIONS) {
		const r = verifyMutant(mutation.file, mutation.overlay, work, mutation.expectedDeclaration)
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

/**
 * W2.2 / C2 W1.3 — EXACT campaign settlement.
 *
 * An EMPTY population never settles (QTB03): "no evidence" is not "all evidence
 * present". The expected identity set is MANDATORY (C2 W1.3): the incumbent left
 * it OPTIONAL on the authoritative path, so a campaign that silently executed
 * fewer cases still settled. The executed set must now EQUAL the declared set
 * with no duplicate, no missing and no unexpected case; only then is each case's
 * required disposition validated.
 */
export function assertCampaignSettled(campaign: CampaignEntry[], expectedIds: readonly string[]): void {
	if (campaign.length === 0) {
		throw new GateFailure(
			"CAMPAIGN_COMPLETENESS",
			"EMPTY POPULATION: a campaign with no executed case cannot authorize qualification",
		)
	}
	if (expectedIds.length === 0) {
		throw new GateFailure(
			"CAMPAIGN_COMPLETENESS",
			"NO EXPECTED POPULATION: an undeclared campaign population cannot authorize qualification",
		)
	}
	const ids = campaign.map((c) => c.id)
	const seen = new Set<string>()
	const duplicates: string[] = []
	for (const id of ids) {
		if (seen.has(id)) duplicates.push(id)
		else seen.add(id)
	}
	if (duplicates.length > 0) {
		throw new GateFailure("CAMPAIGN_COMPLETENESS", `DUPLICATE CASE IDENTITIES: ${[...new Set(duplicates)].join(", ")}`)
	}
	const expected = new Set(expectedIds)
	const missing = [...expected].filter((id) => !seen.has(id))
	const unexpected = [...seen].filter((id) => !expected.has(id))
	if (missing.length > 0) {
		throw new GateFailure("CAMPAIGN_COMPLETENESS", `MISSING CASE IDENTITIES: ${missing.join(", ")}`)
	}
	if (unexpected.length > 0) {
		throw new GateFailure("CAMPAIGN_COMPLETENESS", `UNEXPECTED CASE IDENTITIES: ${unexpected.join(", ")}`)
	}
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


// ------------------------------------------- [12c] COMPOSITION PROOF (VTK-07-C1)

/**
 * ACT-CLINEMM-VTK-07-C1-COMPOSITION-CLOSURE-01 — THE TARGET-SPECIFIC COMPOSITION
 * PROOF.
 *
 * It CONSUMES the two already-verified generated models of THIS run (VTK-04 host
 * execution policy and VTK-07 multi-target aggregation) and appends the committed
 * target-specific lemma file. It never re-implements either authority and never
 * reads a committed `.dfy` artifact: the inputs are the regenerated models.
 *
 * FAIL CLOSED. A missing member model, a drifted shared declaration, a missing
 * lemma or declaration, an unclean audit and an unverified lemma are each a
 * HARD FAILURE at the `COMPOSITION` boundary.
 */
export interface CompositionSummary {
	readonly modelSha256: string
	readonly sharedDeclaration: string
	readonly lemmas: Record<string, number>
	readonly theorems: Record<string, string[]>
	readonly verified: number
}

/**
 * Assemble the composed Dafny text. The SINGLE shared declaration
 * (`datatype EditTargetClassification`) must be IDENTICAL in every member model;
 * the duplicate is elided for the composed text. A drift is refused here, BEFORE
 * any theorem is attempted.
 */
export function assembleComposition(
	members: ReadonlyArray<{ readonly id: string; readonly text: string }>,
	spec: { readonly sharedDeclarationPattern: string },
	lemmaText: string,
): { readonly text: string; readonly sharedDeclaration: string } {
	if (members.length < 2) {
		throw new GateFailure("COMPOSITION", "COMPOSITION GROUP INCOMPLETE: fewer than two member models")
	}
	const re = new RegExp(spec.sharedDeclarationPattern, "m")
	const declarations = members.map((m) => {
		const found = m.text.match(re)
		if (!found) {
			throw new GateFailure("COMPOSITION", `SHARED DECLARATION ABSENT from member '${m.id}': ${spec.sharedDeclarationPattern}`)
		}
		return found[0]
	})
	const shared = declarations[0]!
	for (const [i, decl] of declarations.entries()) {
		if (decl !== shared) {
			throw new GateFailure(
				"COMPOSITION",
				`SHARED DECLARATION DRIFT between '${members[0]!.id}' and '${members[i]!.id}': '${shared}' vs '${decl}'`,
			)
		}
	}
	const parts = members.map((m, i) => {
		// LITERAL string removal (a RegExp would read the `|` alternatives of the
		// datatype declaration as alternation and silently leave the duplicate in).
		const text = i === 0 ? m.text : m.text.split(`${shared}\n`).join("")
		return text.replace(/\s+$/, "")
	})
	const composed = `${parts.join("\n\n")}\n\n${lemmaText}`
	return { text: composed, sharedDeclaration: shared }
}

/** The composed model must carry the two VERIFIED authorities and every theorem lemma. */
export function assertCompositionDeclarations(text: string): void {
	for (const decl of COMPOSITION.requiredDeclarations) {
		const present =
			new RegExp(`^(?:function|lemma|method) ${decl}\\(`, "m").test(text) ||
			new RegExp(`^datatype ${decl}\\b`, "m").test(text)
		if (!present) {
			throw new GateFailure("COMPOSITION", `REQUIRED DECLARATION '${decl}' absent from the composed model`)
		}
	}
	for (const { theorem, lemma } of COMPOSITION.theorems) {
		if (!new RegExp(`^lemma ${lemma}\\(`, "m").test(text)) {
			throw new GateFailure("COMPOSITION", `REQUIRED THEOREM LEMMA '${lemma}' (${theorem}) absent from the composed model`)
		}
	}
}

/**
 * ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — SCOPED
 * SELECTION SEMANTICS FOR THE COMPOSITION STEP.
 *
 * C1 invoked `checkComposition(work, models)` UNCONDITIONALLY inside the
 * executable-qualification block, while `activeOverlays()` filters `models` to
 * the SINGLE overlay a `--kernel <id>` selection names. The result was a
 * REGRESSION: a previously working supported positive scoped invocation
 * (`qualify.sh --kernel editor-auto-approval`) failed at the COMPOSITION
 * boundary with `MISSING MEMBER MODEL 'vtk07.multi-target-authorization'`.
 *
 * The selection rule preserved here is narrow:
 *
 *   - the UNSCOPED canonical run (`onlyKernel === null`) ALWAYS requires the
 *     composition proof: `run` is true, so a missing member model still fails
 *     closed at the COMPOSITION boundary;
 *   - a SCOPED run whose selection includes BOTH member models runs the
 *     composition proof normally;
 *   - a SCOPED run that DELIBERATELY excluded a member model simply does NOT
 *     require the absent member — and it must NOT claim composition
 *     qualification: the step is recorded as `qualified: false`.
 *
 * No third state is introduced: there is no way to obtain a composition-qualified
 * claim without both regenerated member models in THIS run.
 */
export interface CompositionScopeSelection {
	/** Whether the composition proof must be executed for this selection. */
	readonly run: boolean
	/** Whether an absent member is a hard failure (unscoped canonical run). */
	readonly required: boolean
	/** Member ids absent from the selected model map, in manifest order. */
	readonly missingMembers: string[]
	/** Stable, receipt-carrying explanation of the selection decision. */
	readonly reason: string
}

export function compositionScopeSelection(
	models: Record<string, ModelHandle>,
	onlyKernel: string | null,
): CompositionScopeSelection {
	const missingMembers = COMPOSITION.members.filter((id) => !models[id])
	if (onlyKernel === null) {
		return {
			run: true,
			required: true,
			missingMembers,
			reason: "UNSCOPED_CANONICAL_RUN_REQUIRES_COMPOSITION",
		}
	}
	if (missingMembers.length === 0) {
		return {
			run: true,
			required: true,
			missingMembers,
			reason: "SCOPED_SELECTION_INCLUDES_BOTH_COMPOSITION_MEMBERS",
		}
	}
	return {
		run: false,
		required: false,
		missingMembers,
		reason: `SCOPED_SELECTION_EXCLUDES_COMPOSITION_MEMBERS: kernel '${onlyKernel}' does not include ${missingMembers.join(", ")}; composition is NOT QUALIFIED by this scoped run`,
	}
}

/**
 * ACT-CLINEMM-VTK-07-C2 — BOUNDED, TARGET-SPECIFIC THEOREM CONTRACT BINDING.
 *
 * C1 verified the composition lemmas but bound only their NAMES and the
 * verification count: a same-name lemma with a WEAKENED contract would still
 * verify. These two helpers extract the whitespace-normalized clause block of a
 * named composition lemma (signature + `requires`/`ensures` lines) and the
 * `ComposedDecision` definition, and compare them against the FROZEN expected
 * text in kernels.ts. This is a target-specific check, not a generic parser.
 */
export function extractCompositionLemmaClauses(text: string, lemma: string): string[] {
	const lines = text.split("\n")
	const start = lines.findIndex((l) => l.startsWith(`lemma ${lemma}(`))
	if (start < 0) {
		throw new GateFailure("COMPOSITION", `REQUIRED THEOREM LEMMA '${lemma}' absent from the composition evidence`)
	}
	const out: string[] = []
	for (let i = start; i < lines.length; i += 1) {
		const trimmed = lines[i]!.trim()
		if (trimmed.length === 0) continue
		if (trimmed.startsWith("{")) break
		out.push(trimmed)
	}
	return out
}

export function extractComposedDecisionDefinition(text: string): string {
	const lines = text.split("\n")
	const start = lines.findIndex((l) => l.startsWith("function ComposedDecision("))
	if (start < 0) {
		throw new GateFailure("COMPOSITION", "REQUIRED DECLARATION 'ComposedDecision' absent from the composition evidence")
	}
	const out: string[] = []
	let depth = 0
	let opened = false
	for (let i = start; i < lines.length; i += 1) {
		const line = lines[i]!.replace(/\s+$/, "")
		out.push(line)
		for (const ch of line) {
			if (ch === "{") {
				depth += 1
				opened = true
			} else if (ch === "}") {
				depth -= 1
			}
		}
		if (opened && depth === 0) break
	}
	return out.join("\n")
}

export function assertCompositionTheoremContracts(lemmaText: string): void {
	for (const { theorem, lemma, clauses } of COMPOSITION_THEOREM_CONTRACTS) {
		const actual = extractCompositionLemmaClauses(lemmaText, lemma)
		if (actual.join("\n") !== [...clauses].join("\n")) {
			throw new GateFailure(
				"COMPOSITION",
				`THEOREM CONTRACT DRIFT for '${lemma}' (${theorem}): the frozen requires/ensures strength is not conserved (expected ${clauses.length} clause line(s))`,
			)
		}
	}
	const cd = extractComposedDecisionDefinition(lemmaText)
	if (cd !== COMPOSITION_COMPOSED_DECISION) {
		throw new GateFailure("COMPOSITION", "COMPOSED DECISION DEFINITION DRIFT: 'ComposedDecision' is not the frozen wiring")
	}
}

export function checkComposition(work: string, models: Record<string, ModelHandle>): CompositionSummary {
	const spec = COMPOSITION
	const members: Array<{ id: string; text: string }> = []
	for (const id of spec.members) {
		const handle = models[id]
		if (!handle) {
			throw new GateFailure("COMPOSITION", `MISSING MEMBER MODEL '${id}': the composition cannot be qualified without it`)
		}
		members.push({ id, text: read(handle.modelPath) })
	}
	const lemmaPath = join(ROOT, spec.lemmasFile)
	if (!existsSync(lemmaPath)) {
		throw new GateFailure("COMPOSITION", `MISSING_COMPOSITION_EVIDENCE: lemma file absent: ${spec.lemmasFile}`)
	}
	const lemmaText = read(lemmaPath)
	// ACT-CLINEMM-VTK-07-C2 — bind the theorem CONTRACT STRENGTH, not only the
	// lemma names: a same-name weakened contract is refused here.
	assertCompositionTheoremContracts(lemmaText)
	const assembled = assembleComposition(members, spec, lemmaText)
	assertCompositionDeclarations(assembled.text)
	const dir = join(work, "composition")
	mkdirSync(dir, { recursive: true })
	const composedPath = join(dir, "composed.dfy")
	writeFileSync(composedPath, assembled.text, "utf8")
	const modelSha256 = sha256(assembled.text)
	// AUDIT the composed closure: no assume/axiom/extern may enter the proof.
	const audit = classifyAudit(run(["dafny", "audit", composedPath], ROOT))
	if (audit.kind === "audit_failed") {
		throw new GateFailure("COMPOSITION", `COMPOSED AUDIT DID NOT COMPLETE: ${audit.detail}`)
	}
	if (audit.kind === "audit_findings") {
		throw new GateFailure("COMPOSITION", `COMPOSED CLOSURE carries ${audit.findings} unapproved finding(s): ${audit.detail}`)
	}
	const whole = run(["dafny", "verify", composedPath], ROOT)
	const outcome = classifyVerification(whole, assembled.text)
	assertVerificationAccepted(outcome)
	// EVERY theorem lemma verified ON ITS OWN, so no lemma can ride on a helper.
	const lemmas: Record<string, number> = {}
	for (const { lemma } of spec.theorems) {
		const one = run(["dafny", "verify", composedPath, `--filter-symbol=${lemma}.`], ROOT)
		const p = classifyVerification(one, assembled.text)
		if (p.kind !== "verified") {
			throw new GateFailure(
				"COMPOSITION",
				`COMPOSITION LEMMA '${lemma}' was NOT verified (${p.kind}${"detail" in p ? `: ${p.detail}` : ""})`,
			)
		}
		lemmas[lemma] = p.verified
	}
	const theorems: Record<string, string[]> = {}
	for (const { theorem, lemma } of spec.theorems) {
		;(theorems[theorem] ??= []).push(lemma)
	}
	const verified = outcome.kind === "verified" ? outcome.verified : 0
	pass(
		"12.composition",
		`composed model verified (${verified} verified, 0 errors, 0 timeouts); shared type '${assembled.sharedDeclaration}' conserved; ${spec.theorems.length} theorem lemmas verified individually (${Object.keys(theorems).join(", ")})`,
	)
	return { modelSha256, sharedDeclaration: assembled.sharedDeclaration, lemmas, theorems, verified }
}

// ------------------------------------------- [12d] EXECUTABLE COMPOSITION CAMPAIGNS

/**
 * ACT-CLINEMM-VTK-07-C2-EXECUTABLE-COMPOSITION-QUALIFICATION-01 — Q04/Q05
 * EXECUTABLE COMPOSITION CAMPAIGNS.
 *
 * The C1 composition proof VERIFIED the composed model; this step EXECUTES it.
 * The compiled artifact is the COMPOSED model of THIS run (regenerated VTK-04
 * + regenerated VTK-07 + the composition lemmas, copied from the verified
 * `composition/composed.dfy`), never a handwritten model. Three independent
 * streams must agree key-by-key:
 *
 *   compiled composed model  ==  production TypeScript  ==  independent oracle
 *
 * where the oracle lives in gate/caseKeys.ts and is derived from the FROZEN
 * contract only. A missing section, a missing/duplicate/unexpected case key, a
 * model/production disagreement and an oracle mismatch are each a HARD FAILURE
 * at the COMPOSITION boundary (M09 — mandatory executable composition evidence
 * can never be silently absent).
 */
export interface CompositionCampaignResult {
	readonly rows: number
	readonly sections: Record<string, { cases: number; sha: string }>
}

export function compareCompositionCampaigns(modelText: string, prodText: string): CompositionCampaignResult {
	const modelSections = splitSections(modelText)
	const prodSections = splitSections(prodText)
	const campaign = vtk07CompositionCampaign()
	const sections: Record<string, { cases: number; sha: string }> = {}
	let rows = 0
	for (const sec of campaign) {
		const modelRows = modelSections.get(sec.label) ?? []
		const prodRows = prodSections.get(sec.label) ?? []
		if (modelRows.length === 0) {
			throw new GateFailure(
				"COMPOSITION",
				`MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: section '${sec.label}' is absent from the compiled composed-model stream`,
			)
		}
		if (prodRows.length === 0) {
			throw new GateFailure(
				"COMPOSITION",
				`MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: section '${sec.label}' is absent from the production stream`,
			)
		}
		const expectedKeys = [...sec.expected.keys()]
		const checked = assertExactCasePopulation({
			label: sec.label,
			cases: sec.cases,
			inputFields: null,
			expected: expectedKeys,
			modelRows,
			prodRows,
		})
		// INDEPENDENT OUTPUT ORACLE: the expected OUTPUT is not derived from
		// either stream — every observed row is compared to the frozen value.
		for (const row of [...modelRows, ...prodRows]) {
			const bar = row.indexOf("|")
			const key = row.slice(0, bar)
			const observed = row.slice(bar + 1)
			const want = sec.expected.get(key)
			if (want === undefined) {
				throw new GateFailure("COMPOSITION", `UNEXPECTED CASE KEY '${key}' in section '${sec.label}'`)
			}
			if (observed !== want) {
				throw new GateFailure(
					"COMPOSITION",
					`COMPOSITION CAMPAIGN OUTPUT MISMATCH in '${sec.label}' for key '${key}': observed '${observed}', independent oracle expects '${want}'`,
				)
			}
		}
		sections[sec.label] = { cases: sec.cases, sha: checked.sha }
		rows += sec.cases
	}
	return { rows, sections }
}

export function checkCompositionCampaigns(work: string): CompositionCampaignResult {
	const composedPath = join(work, "composition", "composed.dfy")
	if (!existsSync(composedPath)) {
		throw new GateFailure(
			"COMPOSITION",
			"MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: the verified composed model of THIS run is absent (composition step did not produce it)",
		)
	}
	const harnessSrc = join(TOOL, "verification/harness_vtk07_composition.dfy")
	if (!existsSync(harnessSrc)) {
		throw new GateFailure(
			"COMPOSITION",
			"MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: the composition execution harness is absent: verification/harness_vtk07_composition.dfy",
		)
	}
	const prodDriver = join(TOOL, "verification/vtk07.composition.differential.ts")
	if (!existsSync(prodDriver)) {
		throw new GateFailure(
			"COMPOSITION",
			"MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: the production-side Q04/Q05 driver is absent: verification/vtk07.composition.differential.ts",
		)
	}
	const dir = join(work, "composition-campaigns")
	mkdirSync(dir, { recursive: true })
	copyFileSync(composedPath, join(dir, "kernel.dfy"))
	copyFileSync(harnessSrc, join(dir, "harness.dfy"))
	const artifact = join(dir, "comp.js")
	rmSync(artifact, { force: true })
	const build = run(["dafny", "build", "--target:js", "harness.dfy", "-o", "comp"], dir, undefined, 120_000)
	if (!processSucceeded(build)) {
		throw new GateFailure(
			"COMPOSITION",
			`COMPOSED MODEL COMPILATION FAILED (exit ${build.status}${build.signal ? `, signal ${build.signal}` : ""}): ${build.out.slice(-500)}`,
		)
	}
	if (!existsSync(artifact)) {
		throw new GateFailure(
			"COMPOSITION",
			`the compiler exited 0 but produced no executable composition artifact: ${build.out.slice(-300)}`,
		)
	}
	const exec = run([bunBin(), "comp.js"], dir, undefined, 120_000)
	if (exec.spawnFailed) {
		throw new GateFailure("COMPOSITION", `COMPOSED MODEL EXECUTION could not start: ${exec.out.slice(0, 300)}`)
	}
	if (exec.signal !== null) {
		throw new GateFailure("COMPOSITION", `COMPOSED MODEL EXECUTION DID NOT CONCLUDE: killed by signal ${exec.signal}`)
	}
	if (exec.status !== 0) {
		throw new GateFailure("COMPOSITION", `COMPOSED MODEL EXECUTION FAILED (exit ${exec.status}): ${exec.out.slice(-500)}`)
	}
	const prod = run([bunBin(), prodDriver], ROOT, undefined, 120_000)
	if (prod.spawnFailed) {
		throw new GateFailure("COMPOSITION", `PRODUCTION Q04/Q05 DRIVER could not start: ${prod.out.slice(0, 300)}`)
	}
	if (prod.signal !== null) {
		throw new GateFailure("COMPOSITION", `PRODUCTION Q04/Q05 DRIVER DID NOT CONCLUDE: killed by signal ${prod.signal}`)
	}
	if (prod.status !== 0) {
		throw new GateFailure("COMPOSITION", `PRODUCTION Q04/Q05 DRIVER FAILED (exit ${prod.status}): ${prod.out.slice(-500)}`)
	}
	const result = compareCompositionCampaigns(exec.out, prod.out)
	pass(
		"12b.composition_campaigns",
		`executable composition campaigns: ${result.rows} rows across ${Object.keys(result.sections).length} sections; compiled composed model == production == independent oracle`,
	)
	return result
}

// ------------------------------------------- [12c] EXECUTABLE EVIDENCE (Q06/Q07)

/**
 * ACT-CLINEMM-VTK-07-C3-CANONICAL-EVIDENCE-INTEGRATION-01 — Q06/Q07 EXECUTABLE
 * WITNESS ADMISSION.
 *
 * C2 executed the Q06 production-seam witnesses (P01–P12) and the Q07 reachable
 * boundary fixtures OUTSIDE the canonical gate, so an unscoped PASS could be
 * emitted while they were never executed (R01). These functions make their
 * EXECUTION and EXACT IDENTITY a mandatory, fail-closed condition of the
 * canonical unscoped qualification (and of a scope that explicitly includes both
 * composition members). A missing executable, timeout, nonzero exit, missing or
 * malformed report, zero collected tests, wrong suite, missing/duplicate/skipped
 * identity or stale/substituted output is refused at the COMPOSITION boundary.
 *
 * The acceptance predicate is the SAME `admitExecutableEvidence` the ordinary
 * run and the adversarial negative controls submit to; there is no test-only
 * replica.
 */
export interface ExecutableEvidenceAdmission {
	readonly reportText: string
	readonly expected: ReadonlyArray<ExecutableEvidenceSuiteSpec>
	/** Timestamp (ms) the gate run began; the report must not predate it. */
	readonly startedAtMs: number
}

export interface ExecutableEvidenceSummary {
	readonly rows: number
	readonly suites: Record<string, { suite: string; cases: number; sha: string }>
	readonly identities: string[]
	readonly reportSha256: string
	readonly reportStartTime: number
}

function numericField(value: unknown): number | null {
	return typeof value === "number" && Number.isFinite(value) ? value : null
}

export function admitExecutableEvidence(input: ExecutableEvidenceAdmission): ExecutableEvidenceSummary {
	const { reportText, expected, startedAtMs } = input
	let report: Record<string, unknown>
	try {
		report = JSON.parse(reportText) as Record<string, unknown>
	} catch (error) {
		throw new GateFailure("COMPOSITION", `MALFORMED_EXECUTABLE_EVIDENCE: the Vitest JSON report could not be parsed: ${String(error)}`)
	}
	if (report === null || typeof report !== "object" || Array.isArray(report)) {
		throw new GateFailure("COMPOSITION", "MALFORMED_EXECUTABLE_EVIDENCE: the Vitest JSON report is not a JSON object")
	}
	const startTime = numericField(report.startTime)
	if (startTime === null) {
		throw new GateFailure("COMPOSITION", "STALE_EXECUTABLE_EVIDENCE: the report carries no usable numeric startTime")
	}
	if (startTime < startedAtMs - 1000) {
		throw new GateFailure(
			"COMPOSITION",
			`STALE_EXECUTABLE_EVIDENCE: report startTime ${startTime} predates this gate run (${startedAtMs}); refusing substituted/stale output`,
		)
	}
	if (report.success !== true) {
		throw new GateFailure("COMPOSITION", "EXECUTABLE_EVIDENCE_FAILED: the report success flag is not true")
	}
	const failed = numericField(report.numFailedTests)
	const pending = numericField(report.numPendingTests)
	const todo = numericField(report.numTodoTests)
	if (failed !== 0) throw new GateFailure("COMPOSITION", `EXECUTABLE_EVIDENCE_FAILED: ${failed ?? "unknown"} failing test(s) reported`)
	if (pending !== 0) throw new GateFailure("COMPOSITION", `EXECUTABLE_EVIDENCE_SKIPPED: ${pending ?? "unknown"} pending/skipped test(s) reported`)
	if (todo !== 0) throw new GateFailure("COMPOSITION", `EXECUTABLE_EVIDENCE_SKIPPED: ${todo ?? "unknown"} todo test(s) reported`)
	const expectedTotal = expected.reduce((n, spec) => n + spec.expected.length, 0)
	const totalTests = numericField(report.numTotalTests)
	if (totalTests !== expectedTotal) {
		throw new GateFailure(
			"COMPOSITION",
			`WRONG_EXECUTABLE_EVIDENCE_POPULATION: report collected ${totalTests ?? "unknown"} test(s), expected exactly ${expectedTotal}`,
		)
	}
	const testResults = Array.isArray(report.testResults) ? (report.testResults as unknown[]) : []
	if (testResults.length === 0) {
		throw new GateFailure("COMPOSITION", "MISSING_EXECUTABLE_EVIDENCE: the report collected ZERO test suites")
	}
	if (testResults.length !== expected.length) {
		throw new GateFailure(
			"COMPOSITION",
			`WRONG_SUITE_IDENTITY: report carries ${testResults.length} suite(s), expected exactly ${expected.length}`,
		)
	}
	const norm = (p: unknown): string => String(p ?? "").replace(/\\/g, "/")
	const suites: Record<string, { suite: string; cases: number; sha: string }> = {}
	const identities: string[] = []
	let rows = 0
	for (const spec of expected) {
		const hits = testResults
			.map((tr) => tr as Record<string, unknown>)
			.filter((tr) => norm(tr.name).endsWith(spec.suite))
		if (hits.length === 0) {
			throw new GateFailure("COMPOSITION", `WRONG_SUITE_IDENTITY: required suite '${spec.suite}' is absent from the report`)
		}
		if (hits.length > 1) {
			throw new GateFailure("COMPOSITION", `DUPLICATE_SUITE_IDENTITY: required suite '${spec.suite}' appears ${hits.length} times in the report`)
		}
		const suite = hits[0]!
		if (suite.status !== "passed") {
			throw new GateFailure("COMPOSITION", `EXECUTABLE_EVIDENCE_FAILED: suite '${spec.id}' (${spec.suite}) status is '${String(suite.status)}'`)
		}
		const assertions = Array.isArray(suite.assertionResults) ? (suite.assertionResults as Array<Record<string, unknown>>) : []
		const observed = assertions.map((a) => String(a.fullName ?? ""))
		const counts = new Map<string, number>()
		for (const name of observed) counts.set(name, (counts.get(name) ?? 0) + 1)
		for (const want of spec.expected) {
			const c = counts.get(want) ?? 0
			if (c === 0) {
				throw new GateFailure("COMPOSITION", `MISSING_EXECUTABLE_EVIDENCE: required identity absent from suite '${spec.id}' (${spec.suite}): ${want}`)
			}
			if (c > 1) {
				throw new GateFailure(
					"COMPOSITION",
					`DUPLICATE_REQUIRED_IDENTITY: required identity appears ${c} times in suite '${spec.id}' (${spec.suite}): ${want}`,
				)
			}
		}
		for (const name of observed) {
			if (!spec.expected.includes(name)) {
				throw new GateFailure("COMPOSITION", `UNEXPECTED_EXECUTABLE_EVIDENCE: unexpected identity in suite '${spec.id}' (${spec.suite}): ${name}`)
			}
		}
		for (const a of assertions) {
			const st = String(a.status ?? "")
			if (st !== "passed") {
				throw new GateFailure(
					"COMPOSITION",
					`REQUIRED_EXECUTABLE_EVIDENCE_NOT_PASSED: identity '${String(a.fullName ?? "")}' has status '${st}'`,
				)
			}
		}
		const sortedObserved = [...observed].sort()
		suites[spec.id] = { suite: spec.suite, cases: spec.expected.length, sha: sha256(sortedObserved.join("\n")) }
		rows += spec.expected.length
		identities.push(...observed)
	}
	return {
		rows,
		suites,
		identities,
		reportSha256: sha256(reportText),
		reportStartTime: startTime,
	}
}




/**
 * Build a SYNTHETIC report matching the frozen roster. Used ONLY by the
 * adversarial negative controls (never as qualification evidence) so a missing
 * or mutated identity can be submitted to the SAME `admitExecutableEvidence`
 * predicate the ordinary run uses, without rerunning the whole gate.
 */
export function syntheticExecutableEvidenceReport(startTime: number): string {
	const testResults = EXECUTABLE_EVIDENCE.map((spec) => ({
		name: `/repo/${spec.suite}`,
		status: "passed",
		assertionResults: spec.expected.map((fullName) => ({ fullName, status: "passed" })),
	}))
	const total = EXECUTABLE_EVIDENCE.reduce((n, spec) => n + spec.expected.length, 0)
	return JSON.stringify({
		numTotalTests: total,
		numPassedTests: total,
		numFailedTests: 0,
		numPendingTests: 0,
		numTodoTests: 0,
		success: true,
		startTime,
		testResults,
	})
}

export interface ExecutableEvidenceResult extends ExecutableEvidenceSummary {
	readonly qualified: true
	readonly command: string[]
	readonly cwd: string
	readonly toolchain: { vitest: string; node: string; bun: string }
	readonly suite_source_sha256: Record<string, string>
	readonly run_started_at_ms: number
}

/**
 * ACT-CLINEMM-VTK-07-C3 — FINAL COMPOSITION ACCEPTANCE PREDICATE.
 *
 * Requires all of Q04 (composition proof), Q04/Q05 (executable composition
 * campaigns) and Q06/Q07 (executable witnesses) to be present and qualified
 * before a canonical composed PASS may be emitted — not merely an OPTIONAL
 * summary property. A scoped selection that EXCLUDED a composition member must
 * NOT claim any of them qualified. This is the same predicate the negative
 * controls C302/C303/C304 submit to.
 */
export function assertCompositionEvidenceComplete(
	executables: Record<string, unknown>,
	selection: CompositionScopeSelection,
): void {
	const keys = ["composition", "composition_campaigns", "executable_evidence"] as const
	if (!selection.required) {
		for (const key of keys) {
			const rec = executables[key] as Record<string, unknown> | undefined
			if (rec && rec.qualified === true) {
				throw new GateFailure(
					"COMPOSITION",
					`SCOPED_RUN_CLAIMED_COMPOSITION_QUALIFICATION: '${key}' claims qualified on a scoped selection that excluded a composition member`,
				)
			}
		}
		return
	}
	for (const key of keys) {
		const rec = executables[key] as Record<string, unknown> | undefined
		if (rec === undefined || rec === null || typeof rec !== "object") {
			throw new GateFailure(
				"COMPOSITION",
				`MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: mandatory '${key}' is absent from the canonical composed qualification`,
			)
		}
		if (rec.skipped === true || rec.qualified === false) {
			throw new GateFailure("COMPOSITION", `MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: mandatory '${key}' is not qualified`)
		}
	}
	const ev = executables["executable_evidence"] as Record<string, unknown>
	if (ev.qualified !== true) {
		throw new GateFailure("COMPOSITION", "MISSING_EXECUTABLE_COMPOSITION_EVIDENCE: mandatory Q06/Q07 'executable_evidence' is not qualified")
	}
}



/**
 * ACT-CLINEMM-VTK-07-C3 — C305 CHILD-EXECUTION OUTCOME REJECTION.
 *
 * The evidence run is MORE than its exit status: a nonzero exit, an unstartable
 * process or a signalled/timeout termination is refused here, and the report is
 * then validated identity-by-identity. A zero exit NEVER authorises acceptance on
 * its own. This predicate is submitted to by the counter control and by the
 * ordinary run (the SAME code).
 */
export function assertExecutableEvidenceExecution(result: ToolResponse, timeoutMs: number): void {
	if (result.spawnFailed) {
		throw new GateFailure("COMPOSITION", `EXECUTABLE_EVIDENCE_EXECUTION could not start: ${result.out.slice(0, 300)}`)
	}
	if (result.signal !== null) {
		throw new GateFailure(
			"COMPOSITION",
			`EXECUTABLE_EVIDENCE_EXECUTION DID NOT CONCLUDE: killed by signal ${result.signal} (bounded budget ${timeoutMs}ms)`,
		)
	}
	if (result.status !== 0) {
		throw new GateFailure("COMPOSITION", `EXECUTABLE_EVIDENCE_EXECUTION FAILED (exit ${result.status}): ${result.out.slice(-500)}`)
	}
}

export function checkExecutableEvidence(work: string): ExecutableEvidenceResult {
	const suiteDir = join(ROOT, "apps/vscode")
	const vitestBin = join(suiteDir, "node_modules/.bin/vitest")
	if (!existsSync(vitestBin)) {
		throw new GateFailure("COMPOSITION", "MISSING_EXECUTABLE_EVIDENCE: the local pinned Vitest executable is absent: apps/vscode/node_modules/.bin/vitest")
	}
	const suiteSourceSha256: Record<string, string> = {}
	for (const spec of EXECUTABLE_EVIDENCE) {
		const abs = join(ROOT, spec.suite)
		if (!existsSync(abs)) {
			throw new GateFailure("COMPOSITION", `MISSING_EXECUTABLE_EVIDENCE: required evidence suite source is absent: ${spec.suite}`)
		}
		suiteSourceSha256[spec.suite] = sha256(readFileSync(abs))
	}
	let vitestVersion = "unavailable"
	try {
		const parsed = JSON.parse(read(join(suiteDir, "node_modules/vitest/package.json"))) as { version?: string }
		vitestVersion = String(parsed.version ?? "unavailable")
	} catch {
		vitestVersion = "unavailable"
	}
	const dir = join(work, "executable-evidence")
	mkdirSync(dir, { recursive: true })
	const reportPath = join(dir, "qualification-result.json")
	rmSync(reportPath, { force: true })
	const files = EXECUTABLE_EVIDENCE.map((s) => s.suite.replace(/^apps\/vscode\//, ""))
	const args = [bunBin(), "x", "--no-install", "vitest", "run", "--config", "vitest.config.ts", ...files, "--reporter=json", `--outputFile=${reportPath}`]
	const started = Date.now()
	const timeoutMs = 600_000
	const result = run(args, suiteDir, undefined, timeoutMs)
	assertExecutableEvidenceExecution(result, timeoutMs)
	if (!existsSync(reportPath)) {
		throw new GateFailure("COMPOSITION", "MISSING_EXECUTABLE_EVIDENCE: the Vitest JSON report was not produced despite a zero exit")
	}
	const reportText = read(reportPath)
	const admitted = admitExecutableEvidence({ reportText, expected: EXECUTABLE_EVIDENCE, startedAtMs: started })
	pass(
		"12c.executable_evidence",
		`Q06/Q07 executable witnesses: ${admitted.rows} required tests passed (${Object.entries(admitted.suites)
			.map(([id, s]) => `${id} ${s.cases}`)
			.join(", ")}); report sha256 ${admitted.reportSha256.slice(0, 16)}…`,
	)
	return {
		qualified: true,
		...admitted,
		command: args,
		cwd: "apps/vscode",
		toolchain: { vitest: vitestVersion, node: toolVersion(["node", "--version"]), bun: toolVersion([bunBin(), "--version"]) },
		suite_source_sha256: suiteSourceSha256,
		run_started_at_ms: started,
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
 * W1.5 / W2.3 — THE DECLARED INTEGRITY CAMPAIGN.
 *
 * Every challenge is submitted to the SAME function the ordinary qualification
 * run uses (QTB06): an altered input and an ordinary input are judged by one
 * implementation, never by a reconstructed copy. Constructing a mutation is
 * never evidence; the altered artifact must reach the NAMED boundary.
 *
 * The executed set is asserted to EQUAL the declared INTEGRITY_CHALLENGES set
 * (QTB04), so a declared family that is not executed fails the campaign.
 */
export function runIntegrityChallenges(work: string, base: { overlay: OverlaySpec; model: ModelHandle }): ChallengeResult[] {
	const out: ChallengeResult[] = []
	const ovlPath = join(ROOT, base.overlay.path)
	const ovlText = read(ovlPath)

	// ZERO_VERIFICATION — SIMULATED verifier response through the SHARED validator.
	out.push(
		expectRejection("ZERO_VERIFICATION", "VERIFICATION_COVERAGE", () => {
			const simulated: ToolResponse = {
				status: 0,
				signal: null,
				spawnFailed: false,
				out: "Dafny program verifier finished with 0 verified, 0 errors",
			}
			assertVerificationAccepted(classifyVerification(simulated))
		}),
	)

	// PARSE/RESOLUTION responses must ALSO be refused by the same validator, so
	// the two frontend failures can never authorize a success (W1 GREEN).
	out.push(
		expectRejection("OMITTED_TARGET_DECLARATION", "VERIFICATION_COVERAGE", () => {
			const modelText = read(base.model.modelPath)
			const stripped = modelText.replace(/^lemma decideRenewalCore_ensures\(/m, "lemma other_ensures(")
			if (stripped === modelText) throw new Error("control could not omit the proof declaration")
			checkCoverage({ ...base.model, modelPath: tempModel(work, "chg-cov", stripped) }, base.overlay)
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
			checkContractIntegrity(base.overlay, tampered, false)
		}),
	)

	// UNJUSTIFIED_PRECONDITION — a //@ requires injected into a selected span.
	out.push(
		expectRejection("UNJUSTIFIED_PRECONDITION", "CONTRACT_INTEGRITY", () => {
			const tampered = ovlText.replace(
				"\t//@ verify\n\t//@ ensures \\result.classification === facts.classification",
				"\t//@ verify\n\t//@ requires facts.policyEnabled\n\t//@ ensures \\result.classification === facts.classification",
			)
			if (tampered === ovlText) throw new Error("control could not inject a precondition")
			checkContractIntegrity(base.overlay, tampered, false)
		}),
	)

	// CONTRADICTORY_PRECONDITION — a //@ requires that can never hold.
	out.push(
		expectRejection("CONTRADICTORY_PRECONDITION", "CONTRACT_INTEGRITY", () => {
			const tampered = ovlText.replace(
				"\t//@ verify\n\t//@ ensures \\result.classification === facts.classification",
				"\t//@ verify\n\t//@ requires facts.policyEnabled && !facts.policyEnabled\n\t//@ ensures \\result.classification === facts.classification",
			)
			if (tampered === ovlText) throw new Error("control could not inject a contradictory precondition")
			checkContractIntegrity(base.overlay, tampered, false)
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

	// MODIFIED_GENERATED_BODY — a decision removed from the generated body.
	out.push(
		expectRejection("MODIFIED_GENERATED_BODY", "GENERATED_CODE_INTEGRITY", () => {
			const modelText = read(base.model.modelPath)
			const altered = modelText.replace("if facts.budgetExhausted then", "if false then")
			if (altered === modelText) throw new Error("control could not alter the generated body")
			checkGeneratedIntegrity({ ...base.model, modelPath: tempModel(work, "chg-gen", altered) }, base.overlay)
		}),
	)

	// STALE_MODEL / PANEL_SOURCE_SUBSTITUTION — a substituted source through the
	// SAME SOURCE_BINDING validator the ordinary run uses.
	out.push(
		expectRejection("STALE_MODEL", "SOURCE_BINDING", () => {
			const stale = ovlText.replace(
				'\tif (facts.ownedWait) return "owned_wait"',
				'\tif (facts.ownedWait) return "observation_unknown"',
			)
			if (stale === ovlText) throw new Error("control could not produce a stale source")
			checkSourceBinding(base.overlay, stale, false)
		}),
	)
	out.push(
		expectRejection("PANEL_SOURCE_SUBSTITUTION", "SOURCE_BINDING", () => {
			const substituted = `${ovlText}\nexport function injectedHelper(): number {\n\treturn 0\n}\n`
			checkSourceBinding(base.overlay, substituted, false)
		}),
	)

	// MISSING_MANDATORY_MUTANT — an absent case must FAIL the exact population.
	out.push(
		expectRejection("MISSING_MANDATORY_MUTANT", "CAMPAIGN_COMPLETENESS", () => {
			assertCampaignSettled(
				[
					{
						id: "DELIBERATELY-ABSENT",
						disposition: "NOT_EXECUTED",
						detail: "fixture missing",
						expectation: "REJECT",
						protectedProperty: "campaign completeness",
					},
				],
				SEMANTIC_MUTATIONS.map((m) => m.id),
			)
		}),
	)

	// INVALID_NUMERIC_DOMAIN_FIXTURE — C2 W1.1. The incumbent threw SEMANTIC_DOMAIN
	// in BOTH branches, so a driver that failed to execute, a driver that admitted
	// every invalid fixture and a genuine rejection were indistinguishable. The
	// challenge now submits THREE CONTROLLED outcomes to the SAME shared predicate
	// the ordinary run uses, and only a genuine rejection may reach the boundary.
	out.push(
		expectRejection("INVALID_NUMERIC_DOMAIN_FIXTURE", "SEMANTIC_DOMAIN", () => {
			const failed: ToolResponse = { status: 1, signal: null, spawnFailed: false, out: "counterexample failed" }
			const accepted: ToolResponse = { status: 0, signal: null, spawnFailed: false, out: "gate_ok=true counterexamples_ok=true" }
			const rejected: ToolResponse = {
				status: 0,
				signal: null,
				spawnFailed: false,
				out: DOMAIN_EXPECTED_REJECTIONS.map((id) => `REJECTED (${id}): invalid`).join("\n"),
			}
			const observed: Array<{ want: DomainGuardDisposition; got: DomainGuardDisposition }> = [
				{ want: "DRIVER_EXECUTION_FAILED", got: classifyDomainGuard(failed).disposition },
				{ want: "INVALID_FIXTURE_ACCEPTED", got: classifyDomainGuard(accepted).disposition },
				{ want: "INVALID_FIXTURE_REJECTED", got: classifyDomainGuard(rejected).disposition },
			]
			const wrong = observed.filter((o) => o.want !== o.got)
			if (wrong.length > 0) {
				// A NON-boundary error: the challenge must NOT be recorded as a
				// rejection when the predicate failed to discriminate.
				throw new GateFailure(
					"DOMAIN_CHALLENGE_NON_DISCRIMINATING",
					`the domain predicate misclassified ${wrong.map((o) => `want ${o.want} got ${o.got}`).join(", ")}`,
				)
			}
			// Only now is the accepted outcome submitted to the acceptance boundary.
			assertDomainGuardDiscriminating(classifyDomainGuard(accepted))
		}),
	)

	// QTB04 — the EXECUTED set must EQUAL the DECLARED set.
	const executed = new Set(out.map((c) => c.id))
	const declared = INTEGRITY_CHALLENGES.map((c) => c.id)
	const missingDeclared = declared.filter((id) => !executed.has(id))
	if (missingDeclared.length > 0) {
		throw new GateFailure(
			"INTEGRITY_CHALLENGE",
			`DECLARED INTEGRITY FAMILIES NOT EXECUTED (${declared.length} declared, ${executed.size} executed): ${missingDeclared.join(", ")}`,
		)
	}

	for (const r of out) {
		console.log(`  ${r.rejected ? "PASS" : "FAIL"}  CHALLENGE ${r.id} -> ${r.boundary} (${r.detail.slice(0, 150)})`)
	}
	return out
}

/**
 * ACT-CLINEMM-VTK-07-C1 — the COMPOSITION negative controls.
 *
 * Each is submitted to the SAME composition validators the ordinary run uses.
 * Missing / incomplete composition evidence and shared-declaration drift must be
 * refused at the `COMPOSITION` boundary, so a positive standalone aggregation
 * proof (or VTK-04 proof) cannot substitute for composition evidence.
 */
export function runCompositionChallenges(
	work: string,
	models: Record<string, ModelHandle>,
): ChallengeResult[] {
	const out: ChallengeResult[] = []

	// Missing VTK-07 member evidence — a disposable subject with that model absent.
	out.push(
		expectRejection("MISSING_COMPOSITION_EVIDENCE", "COMPOSITION", () => {
			const omitted: Record<string, ModelHandle> = { ...models }
			delete omitted["vtk07.multi-target-authorization"]
			checkComposition(work, omitted)
		}),
	)

	// Shared sibling classification union DRIFT, executable aggregation body unchanged.
	out.push(
		expectRejection("SHARED_DECLARATION_DRIFT", "COMPOSITION", () => {
			const v07 = models["vtk07.multi-target-authorization"]!
			const v04 = models["vtk04.editor-auto-approval"]!
			const drifted = read(v07.modelPath).replace(
				"datatype EditTargetClassification = inside | outside | unavailable",
				"datatype EditTargetClassification = inside | outside | unavailable | unknown",
			)
			if (drifted === read(v07.modelPath)) throw new Error("control could not drift the shared declaration")
			assembleComposition(
				[
					{ id: "vtk04.editor-auto-approval", text: read(v04.modelPath) },
					{ id: "vtk07.multi-target-authorization", text: drifted },
				],
				COMPOSITION,
				read(join(ROOT, COMPOSITION.lemmasFile)),
			)
		}),
	)

	// A theorem lemma omitted from the composition evidence.
	out.push(
		expectRejection("COMPOSITION_LEMMA_OMITTED", "COMPOSITION", () => {
			const v04 = read(models["vtk04.editor-auto-approval"]!.modelPath)
			const v07 = read(models["vtk07.multi-target-authorization"]!.modelPath)
			const lemmas = read(join(ROOT, COMPOSITION.lemmasFile))
			const omitted = lemmas.replace("lemma T12_composed_decision_exact(", "lemma renamed_composed_decision_exact(")
			if (omitted === lemmas) throw new Error("control could not omit the theorem lemma")
			const assembled = assembleComposition(
				[
					{ id: "vtk04.editor-auto-approval", text: v04 },
					{ id: "vtk07.multi-target-authorization", text: v07 },
				],
				COMPOSITION,
				omitted,
			)
			assertCompositionDeclarations(assembled.text)
		}),
	)

	// ACT-CLINEMM-VTK-07-C2 — SAME-NAME WEAKENED CONTRACT: keep the lemma name,
	// replace T11's fail-closed ensures with a tautology. The contract binding
	// (not the name, not the verification count) must reject it.
	out.push(
		expectRejection("COMPOSITION_THEOREM_WEAKENED", "COMPOSITION", () => {
			const lemmas = read(join(ROOT, COMPOSITION.lemmasFile))
			const weakened = lemmas.replace(
				"  ensures ComposedDecision(editFiles, editFilesExternally, cs).ask?\n",
				"  ensures ComposedDecision(editFiles, editFilesExternally, cs) == ComposedDecision(editFiles, editFilesExternally, cs)\n",
			)
			if (weakened === lemmas) throw new Error("control could not weaken the theorem contract")
			assertCompositionTheoremContracts(weakened)
		}),
	)

	// ACT-CLINEMM-VTK-07-C2 — ComposedDecision wiring mutated (a generated
	// downstream policy / wiring drift in the disposable subject): the frozen
	// ComposedDecision definition binding must reject it.
	out.push(
		expectRejection("COMPOSED_DECISION_WIRING_MUTATED", "COMPOSITION", () => {
			const lemmas = read(join(ROOT, COMPOSITION.lemmasFile))
			const mutated = lemmas.replace(
				"evaluateEditAutoApproval(EditApprovalContext(editFiles, editFilesExternally, aggregateClassifications(cs)))",
				"evaluateEditAutoApproval(EditApprovalContext(editFiles, true, aggregateClassifications(cs)))",
			)
			if (mutated === lemmas) throw new Error("control could not mutate the ComposedDecision wiring")
			assertCompositionTheoremContracts(mutated)
		}),
	)

	// ACT-CLINEMM-VTK-07-C3 — MANDATORY EXECUTABLE EVIDENCE OMISSION (M09
	// extension). Submitted to the SAME admission / final-composition predicates
	// the ordinary run uses, with a small focused fixture (no Dafny rerun). Every
	// subcase that SURVIVES (is accepted) throws a NON-boundary error so the
	// challenge is NOT recorded as rejected; only a refusal at the COMPOSITION
	// boundary counts.
	out.push(
		expectRejection("MISSING_EXECUTABLE_EVIDENCE", "COMPOSITION", () => {
			const now = Date.now()
			const base = syntheticExecutableEvidenceReport(now)
			const expected = EXECUTABLE_EVIDENCE
			const startedAt = now - 5
			// Positive control within the fixture: the unaltered roster is admitted.
			admitExecutableEvidence({ reportText: base, expected, startedAtMs: startedAt })
			const mutate = (fn: (doc: Record<string, unknown>) => void): string => {
				const doc = JSON.parse(base) as Record<string, unknown>
				fn(doc)
				return JSON.stringify(doc)
			}
			const suiteOf = (doc: Record<string, unknown>, index: number): Array<Record<string, unknown>> =>
				(doc.testResults as Array<Record<string, unknown>>).filter((tr) =>
					String(tr.name).endsWith(EXECUTABLE_EVIDENCE[index]!.suite),
				)
			const mustReject = (label: string, body: () => void): void => {
				let caught: unknown = null
				try {
					body()
				} catch (error) {
					caught = error
				}
				if (caught === null) {
					throw new Error(`subcase '${label}' SURVIVED (was ACCEPTED) — the executable-evidence validator is not fail-closed`)
				}
				if (!(caught instanceof GateFailure) || caught.boundary !== "COMPOSITION") {
					throw new Error(
						`subcase '${label}' rejected at wrong boundary: ${caught instanceof GateFailure ? caught.boundary : String(caught)}`,
					)
				}
			}
			const completeSelection: CompositionScopeSelection = {
				run: true,
				required: true,
				missingMembers: [],
				reason: "UNSCOPED_CANONICAL_RUN_REQUIRES_COMPOSITION",
			}
			const dropSuite = (index: number): string =>
				mutate((d) => {
					d.testResults = (d.testResults as Array<Record<string, unknown>>).filter(
						(tr) => !String(tr.name).endsWith(EXECUTABLE_EVIDENCE[index]!.suite),
					)
					d.numTotalTests = (d.numTotalTests as number) - EXECUTABLE_EVIDENCE[index]!.expected.length
				})
			const dropLastIdentity = (index: number): string =>
				mutate((d) => {
					const tr = suiteOf(d, index)[0]!
					;(tr.assertionResults as Array<Record<string, unknown>>).pop()
					d.numTotalTests = (d.numTotalTests as number) - 1
				})
			// C302 — Q04/Q05 campaign receipt omitted at final acceptance + missing section.
			mustReject("omit Q04/Q05 campaign receipt", () =>
				assertCompositionEvidenceComplete({ composition: { verified: 26 }, executable_evidence: { qualified: true } }, completeSelection),
			)
			mustReject("omit mandatory Q04/Q05 section", () => compareCompositionCampaigns("", ""))
			// C303 — omit Q06 suite / truncate one P identity.
			mustReject("omit Q06 suite", () =>
				admitExecutableEvidence({ reportText: dropSuite(0), expected, startedAtMs: startedAt }),
			)
			mustReject("truncate one Q06 identity", () =>
				admitExecutableEvidence({ reportText: dropLastIdentity(0), expected, startedAtMs: startedAt }),
			)
			// C304 — omit Q07 suite / omit one boundary identity.
			mustReject("omit Q07 suite", () =>
				admitExecutableEvidence({ reportText: dropSuite(1), expected, startedAtMs: startedAt }),
			)
			mustReject("omit one Q07 boundary identity", () =>
				admitExecutableEvidence({ reportText: dropLastIdentity(1), expected, startedAtMs: startedAt }),
			)
			// C305 — duplicate identity / skipped status / malformed / empty report.
			mustReject("duplicate required identity", () =>
				admitExecutableEvidence({
					reportText: mutate((d) => {
						const tr = suiteOf(d, 0)[0]!
						const arr = tr.assertionResults as Array<Record<string, unknown>>
						arr[arr.length - 1]!.fullName = arr[0]!.fullName
					}),
					expected,
					startedAtMs: startedAt,
				}),
			)
			mustReject("skipped required identity", () =>
				admitExecutableEvidence({
					reportText: mutate((d) => {
						const tr = suiteOf(d, 0)[0]!
						;(tr.assertionResults as Array<Record<string, unknown>>)[0]!.status = "pending"
					}),
					expected,
					startedAtMs: startedAt,
				}),
			)
			mustReject("malformed report", () => admitExecutableEvidence({ reportText: "not-json", expected, startedAtMs: startedAt }))
			mustReject("zero collected tests", () =>
				admitExecutableEvidence({
					reportText: JSON.stringify({
						success: true,
						startTime: now,
						numTotalTests: 0,
						numFailedTests: 0,
						numPendingTests: 0,
						numTodoTests: 0,
						testResults: [],
					}),
					expected,
					startedAtMs: startedAt,
				}),
			)
			// C305 — nonzero child exit / unstartable / timeout through the SAME
			// execution-outcome predicate the ordinary run uses.
			mustReject("nonzero child exit", () =>
				assertExecutableEvidenceExecution({ status: 1, signal: null, spawnFailed: false, out: "some tests failed" }, 600_000),
			)
			mustReject("child could not start", () =>
				assertExecutableEvidenceExecution({ status: -1, signal: null, spawnFailed: true, out: "ENOENT" }, 600_000),
			)
			mustReject("child timeout/signal", () =>
				assertExecutableEvidenceExecution({ status: -1, signal: "SIGTERM", spawnFailed: false, out: "" }, 600_000),
			)
			// C306 — stale report / wrong suite identity.
			mustReject("stale report", () =>
				admitExecutableEvidence({ reportText: syntheticExecutableEvidenceReport(now - 600_000), expected, startedAtMs: startedAt }),
			)
			mustReject("wrong suite identity", () =>
				admitExecutableEvidence({
					reportText: mutate((d) => {
						;(d.testResults as Array<Record<string, unknown>>)[0]!.name = "/repo/apps/vscode/src/sdk/__tests__/WRONG.qual.test.ts"
					}),
					expected,
					startedAtMs: startedAt,
				}),
			)
			// C302/C303 — final-composition predicate refuses a missing
			// executable_evidence key on a required canonical run.
			mustReject("omit Q06/Q07 executable evidence key", () =>
				assertCompositionEvidenceComplete(
					{ composition: { verified: 26 }, composition_campaigns: { rows: 146 } },
					completeSelection,
				),
			)
			// Final submission to the SAME admission boundary: a Q06-omitted report
			// must be refused at COMPOSITION.
			admitExecutableEvidence({ reportText: dropSuite(0), expected, startedAtMs: startedAt })
		}),
	)

	const executed = new Set(out.map((c) => c.id))
	const declared = COMPOSITION_CHALLENGES.map((c) => c.id)
	const missingDeclared = declared.filter((id) => !executed.has(id))
	if (missingDeclared.length > 0) {
		throw new GateFailure(
			"COMPOSITION",
			`DECLARED COMPOSITION CHALLENGE FAMILIES NOT EXECUTED: ${missingDeclared.join(", ")}`,
		)
	}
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

/**
 * ACT-CLINEMM-VTK-CQ-02-C1 (F1) — OBSERVE the effective solver identity by
 * executing the selected solver binary and reading its own version banner.
 * The declared environment variable only selects the candidate path; it is
 * never itself an identity. An observation that cannot be made is reported as
 * such (`unobserved`), never fabricated.
 */
function observeSolverIdentity(candidatePath: string): {
	path: string | null
	version: string | null
	observation: "executed-candidate" | "executed-path-lookup" | "unobserved"
} {
	const tryExec = (bin: string): { path: string; version: string } | null => {
		try {
			const r = run([bin, "--version"], ROOT)
			if (r.status !== 0) return null
			const first = r.out.trim().split("\n")[0]!.trim()
			const m = /(\d+\.\d+\.\d+)/.exec(first)
			if (m === null) return null
			return { path: bin, version: m[1]! }
		} catch {
			return null
		}
	}
	if (candidatePath.length > 0) {
		const direct = tryExec(candidatePath)
		if (direct !== null) {
			return { path: direct.path, version: direct.version, observation: "executed-candidate" }
		}
	}
	const onPath = tryExec("z3")
	if (onPath !== null) {
		return { path: onPath.path, version: onPath.version, observation: "executed-path-lookup" }
	}
	return { path: null, version: null, observation: "unobserved" }
}

function baseReceipt(scope: string, verdict: "PASS" | "FAIL", extra: Record<string, unknown>): Receipt {
	// ACT-CLINEMM-VTK-04 — the receipt binds EVERY registered production source,
	// not one global path, so a receipt covering two independent decision families
	// cannot misreport which source it qualified.
	const productionSources = [...new Set(OVERLAYS.map((o) => o.productionSource))].sort()
	const productionSizes: Record<string, string> = {}
	for (const p of productionSources) {
		productionSizes[p] = existsSync(join(ROOT, p)) ? sha256(read(join(ROOT, p))) : "unavailable"
	}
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
	// ACT-CLINEMM-VTK-CQ-02 — additive, development-only receipt extension. Purely
	// additional fields; no gate semantic/acceptance change. Historical receipts
	// written before this delta keep their meaning and are explicitly legacy.
	const dafnyVersion = toolVersion(["dafny", "--version"])
	const nodeVersion = toolVersion(["node", "--version"])
	// ACT-CLINEMM-VTK-CQ-02-C1 (F1) — the effective solver identity is an
	// OBSERVATION of the selected execution path, not an environment variable.
	// `VTK_Z3_PATH` only names the candidate binary; its version is obtained by
	// executing it here. `VTK_Z3_VERSION` is recorded as declared context only
	// and is NEVER promoted into the effective identity.
	const z3Candidate = (process.env.VTK_Z3_PATH ?? "").trim()
	const observedSolver = observeSolverIdentity(z3Candidate)
	const z3Path = observedSolver.path ?? (z3Candidate.length > 0 ? z3Candidate : "unresolved")
	const z3Version = observedSolver.version ?? "unrecorded"
	const z3VersionObservation = observedSolver.observation
	const runnerIdentities: Record<string, string> = {}
	for (const p of ["tools/formal-verification/gate/vtk-qualify.ts", "tools/formal-verification/gate/kernels.ts"]) {
		runnerIdentities[p] = existsSync(join(ROOT, p)) ? sha256(read(join(ROOT, p))) : "unavailable"
	}
	// ACT-CLINEMM-CQ-06-C4-C1-VTK03-DUAL-SCOPE-MANDATORY-CQ-ENROLLMENT-01 (W1b) —
	// bind every overlay's EXECUTED harness + production differential driver as
	// whole-file runner identities. `checkDifferential` copies the harness into
	// the work dir and runs the differential, so these are consumed executable
	// inputs: a guard reference alone does NOT freshness-bind a harness byte
	// change. Reuses the incumbent `runner_identities` map + `runner` role
	// reader; the two gate files above are conserved unchanged.
	for (const o of OVERLAYS) {
		for (const p of [o.harness, o.differential]) {
			runnerIdentities[p] = existsSync(join(ROOT, p)) ? sha256(read(join(ROOT, p))) : "unavailable"
		}
	}
	const declarationSources = [...new Set(OVERLAYS.flatMap((o) => o.declarationSources ?? []))].sort()
	const declarationClosureIdentities: Record<string, string> = {}
	for (const p of declarationSources) {
		declarationClosureIdentities[p] = existsSync(join(ROOT, p)) ? sha256(read(join(ROOT, p))) : "unavailable"
	}
	let pinnedNixpkgsRev = "unavailable"
	let flakeLockSha = "unavailable"
	try {
		const flakeLockPath = join(TOOL, "flake.lock")
		if (existsSync(flakeLockPath)) {
			flakeLockSha = sha256(read(flakeLockPath))
			const lock = JSON.parse(read(flakeLockPath)) as { nodes?: Record<string, { locked?: { rev?: string } }> }
			pinnedNixpkgsRev = lock.nodes?.nixpkgs?.locked?.rev ?? "unavailable"
		}
	} catch {
		pinnedNixpkgsRev = "unavailable"
		flakeLockSha = "unavailable"
	}
	return {
		scope,
		verdict,
		act_id:
			"ACT-CLINEMM-VTK-03-VERIFIED-RENEWAL-DECISION-CORE+ACT-CLINEMM-VTK-04-HOST-EXECUTION-POLICY-FORMAL-QUALIFICATION-01",
		production_source: productionSources.join(","),
		production_source_sha256: sha256(productionSources.map((p) => `${p}:${productionSizes[p]}`).join("\n")),
		production_sources: productionSizes,
		generated_by: "tools/formal-verification/gate/vtk-qualify.ts",
		schema_version: "vtk-gate-receipt-v2",
		fingerprint_algorithm: "sha256-whole-file-v1",
		dafny: dafnyVersion,
		z3_path: z3Path,
		node: nodeVersion,
		bun: bunVersion,
		lemmascript,
		lockfile_sha256: existsSync(join(TOOL, "package-lock.json")) ? sha256(read(join(TOOL, "package-lock.json"))) : "unavailable",
		runner_identities: runnerIdentities,
		declaration_closure_identities: declarationClosureIdentities,
		effective_tool_identities: {
			dafny: dafnyVersion,
			z3_path: z3Path,
			z3_version: z3Version,
			node: nodeVersion,
			bun: bunVersion,
			lemmascript,
			solver: {
				kind: "z3",
				path: z3Path,
				version: z3Version,
				observation: z3VersionObservation,
				declared_env_path: process.env.VTK_Z3_PATH ?? null,
				declared_env_version_context_only: process.env.VTK_Z3_VERSION ?? null,
			},
			environment: { nixpkgs_rev: pinnedNixpkgsRev, flake_lock_sha256: flakeLockSha },
		},
		input_classes: {
			committed_source: [...new Set([...productionSources, ...declarationSources])],
			build_artifact: [] as string[],
		},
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

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C2 — SCOPED VTK-RID TARGET QUALIFICATION (`--target`).
//
// The incumbent gate selects the REGISTERED VTK-RID target. It reuses the
// shared runner, outcome classifiers and span binder, and adds the VTK-RID
// fail-closed checks: exact byte-conserved model identity, positive `dafny
// verify` at the frozen verified count, `dafny audit` clean plus a no-bypass
// static scan, source binding of the declared production seam spans, the
// executed external-gate receipts (markers required; FAIL refused), and the
// mutation roster (8 ids / 9 arms) plus regression-suite presence. Adversarial
// mode adds negative controls over the SAME validators.
// ---------------------------------------------------------------------------

const RID_RECEIPT_OUT = process.env.RID_RECEIPT_OUT ?? ""

function ridCodeOnly(source: string): string {
	return source
		.split("\n")
		.map((line) => {
			const i = line.indexOf("//")
			return i >= 0 ? line.slice(0, i) : line
		})
		.join("\n")
}

export function checkRidModelIdentity(
	modelPath: string,
	expectedSha: string,
	boundary = "RID_TARGET_IDENTITY",
): string {
	if (!existsSync(modelPath)) throw new GateFailure(boundary, `model missing: ${rel(modelPath)}`)
	const sha = sha256(read(modelPath))
	if (sha !== expectedSha) {
		throw new GateFailure(boundary, `model sha256 ${sha} != frozen ${expectedSha}`)
	}
	return sha
}

export function checkRidNoBypass(modelText: string, tokens: readonly string[]): void {
	const code = ridCodeOnly(modelText)
	const patterns: Record<string, RegExp> = {
		assume: /\bassume\b/,
		axiom: /\baxiom\b/,
		"{:verify false}": /\{:\s*verify\s+false\s*\}/,
		"{:axiom}": /\{:\s*axiom\b/,
		"decreases *": /\bdecreases\s+\*/,
	}
	for (const token of tokens) {
		const re = patterns[token] ?? new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`)
		if (re.test(code)) {
			throw new GateFailure("RID_PROOF_AUDIT", `forbidden no-bypass token '${token}' present in model code`)
		}
	}
}

export function checkRidVerification(modelPath: string, expectedVerified: number): number {
	const resp = run(["dafny", "verify", modelPath], ROOT)
	const outcome = classifyVerification(resp, read(modelPath))
	if (outcome.kind !== "verified") {
		throw new GateFailure("RID_PROOF_VERIFICATION", `dafny verify not positively verified: ${outcome.kind}`)
	}
	if (outcome.verified !== expectedVerified) {
		throw new GateFailure("RID_PROOF_VERIFICATION", `verified=${outcome.verified} != frozen ${expectedVerified}`)
	}
	return outcome.verified
}

export function checkRidAudit(modelPath: string): void {
	const resp = run(["dafny", "audit", modelPath], ROOT)
	const outcome = classifyAudit(resp)
	if (outcome.kind !== "audit_clean") {
		throw new GateFailure("RID_PROOF_AUDIT", `dafny audit not clean: ${outcome.kind}`)
	}
}

export function checkRidSourceBinding(seams: readonly RidSeamSpec[]): string[] {
	const lines: string[] = []
	for (const seam of seams) {
		const p = join(ROOT, seam.path)
		if (!existsSync(p)) throw new GateFailure("RID_SOURCE_BINDING", `production seam missing: ${seam.path}`)
		const text = read(p)
		for (const symbol of seam.symbols) {
			if (!new RegExp(`(?:^|\\n)(?:export )?function ${symbol}\\(`).test(text)) {
				throw new GateFailure("RID_SOURCE_BINDING", `declaration '${symbol}' absent from ${seam.path}`)
			}
			lines.push(`RID_SEAM ${seam.path}#${symbol}=${sha256(extractSpan(text, symbol)).slice(0, 16)}`)
		}
		lines.push(`RID_SEAM_FILE ${seam.path}=${sha256(text)}`)
	}
	return lines
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C3 — STRICT RECEIPT PARSING, ROSTER AND IDENTITY BINDING.
//
// The C2 path (`checkRidExternalReceipt`) accepted a committed historical text
// by marker PREFIX and never executed the producing gate, so a PASS could be
// claimed from evidence that did not belong to the current inputs. The
// functions below are the fail-closed replacement: a bounded strict `KEY=VALUE`
// parser (duplicate / malformed / empty values fail, and `PASS_EXTRA` can never
// satisfy `PASS` because values compare EXACTLY), an exact roster/identity
// validator, and an identity snapshot over every bound input.
// ---------------------------------------------------------------------------

/** Strict bounded `KEY=VALUE` receipt parser. Duplicate/malformed lines fail. */
export function parseRidReceiptStrict(text: string): Map<string, string> {
	const map = new Map<string, string>()
	const lines = text.split("\n")
	for (let i = 0; i < lines.length; i++) {
		const line = (lines[i] ?? "").replace(/\r$/, "")
		if (line === "") continue
		const eq = line.indexOf("=")
		if (eq <= 0) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `malformed receipt line ${i + 1}: ${line.slice(0, 120)}`)
		}
		const key = line.slice(0, eq)
		const value = line.slice(eq + 1)
		if (!/^[A-Z][A-Z0-9_-]*$/.test(key)) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `malformed receipt key at line ${i + 1}: ${key.slice(0, 120)}`)
		}
		if (value.length === 0) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `empty receipt value for key '${key}'`)
		}
		if (map.has(key)) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `duplicate receipt key '${key}'`)
		}
		map.set(key, value)
	}
	return map
}

function ridRequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) {
		throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	}
	if (got !== want) {
		throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}': ${key}=${got} != required ${want}`)
	}
}

interface RidGroupCounters {
	readonly cases: number
	readonly threeWay: number
	readonly modelOnly: number
	readonly mismatches: number
}

/** Exact CP01–CP10 group roster + arithmetic + real seam-suite roster. */
export function validateRidCorrespondenceRoster(target: RidTargetSpec, map: Map<string, string>): void {
	const groups = new Map<string, RidGroupCounters>()
	for (const [key, value] of map) {
		if (!key.startsWith("GROUP_")) continue
		const id = key.slice("GROUP_".length)
		const m = /^cases:(\d+),three_way:(\d+),model_only:(\d+),mismatches:(\d+)$/.exec(value)
		if (m === null) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `GROUP_${id} has a malformed value: ${value.slice(0, 120)}`)
		}
		groups.set(id, { cases: Number(m[1]), threeWay: Number(m[2]), modelOnly: Number(m[3]), mismatches: Number(m[4]) })
	}
	for (const want of target.correspondenceGroups) {
		if (!groups.has(want)) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `required correspondence group GROUP_${want} is absent from the receipt`)
		}
	}
	for (const [id, c] of groups) {
		if (!target.correspondenceGroups.includes(id)) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `unexpected correspondence group GROUP_${id} in the receipt`)
		}
		if (c.mismatches !== 0) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `group ${id} reports ${c.mismatches} unresolved mismatch(es)`)
		}
		if (c.cases <= 0) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `group ${id} reports zero cases`)
		}
		if (c.cases !== c.threeWay + c.modelOnly) {
			throw new GateFailure(
				"RID_CORRESPONDENCE_ROSTER",
				`group ${id}: cases ${c.cases} != three_way ${c.threeWay} + model_only ${c.modelOnly}`,
			)
		}
	}
	const num = (key: string): number => {
		const v = map.get(key)
		if (v === undefined || !/^\d+$/.test(v)) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `receipt lacks a numeric '${key}'`)
		}
		return Number(v)
	}
	const values = [...groups.values()]
	const sumOf = (pick: (c: RidGroupCounters) => number): number => values.reduce((n, c) => n + pick(c), 0)
	if (num("THREE_WAY_CASES") !== sumOf((c) => c.threeWay)) {
		throw new GateFailure("RID_CORRESPONDENCE_ROSTER", "THREE_WAY_CASES does not equal the sum of the group three_way counts")
	}
	if (num("MODEL_ONLY_CASES") !== sumOf((c) => c.modelOnly)) {
		throw new GateFailure("RID_CORRESPONDENCE_ROSTER", "MODEL_ONLY_CASES does not equal the sum of the group model_only counts")
	}
	if (num("CASE_CASES") + num("F03_CASE_COUNT") !== sumOf((c) => c.cases)) {
		throw new GateFailure("RID_CORRESPONDENCE_ROSTER", "CASE_CASES + F03_CASE_COUNT does not equal the sum of the group cases")
	}
	if (num("F03_MODEL_AND_TS") + num("F03_TS_ONLY_OUT_OF_DOMAIN") !== num("F03_CASE_COUNT")) {
		throw new GateFailure("RID_CORRESPONDENCE_ROSTER", "F03 category counts do not sum to F03_CASE_COUNT")
	}
	for (const seam of target.correspondenceSeams) {
		const v = map.get(seam)
		if (v === undefined) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `required real seam-suite line '${seam}' is absent from the receipt`)
		}
		const m = /^exit:0,files:(\d+)\/(\d+),tests:(\d+)\/(\d+)$/.exec(v)
		if (m === null || m[1] !== m[2] || m[3] !== m[4] || Number(m[1]) <= 0 || Number(m[3]) <= 0) {
			throw new GateFailure("RID_CORRESPONDENCE_ROSTER", `seam-suite line '${seam}' is not a complete zero-exit pass: ${v}`)
		}
	}
}

/** Validate one freshly produced gate receipt against its exact roster/identity. */
export function validateRidGateReceipt(gate: RidExternalGateSpec, target: RidTargetSpec, text: string): string {
	const map = parseRidReceiptStrict(text)
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		ridRequireExact(map, gate.gateId, marker.slice(0, eq), marker.slice(eq + 1))
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
		}
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records a failure value: ${key}=${value}`)
		}
	}
	ridRequireExact(map, gate.gateId, "GATE", gate.gate)
	if (gate.gateId === "formal-verify") {
		ridRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		ridRequireExact(map, gate.gateId, "VERIFIED", String(target.expectedVerified))
		const artifact = map.get("COMPILED_ARTIFACT_SHA256") ?? ""
		if (!/^[0-9a-f]{64}$/.test(artifact)) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' lacks a 64-hex COMPILED_ARTIFACT_SHA256`)
		}
		const rows = Number(map.get("EXECUTED_ROWS") ?? "NaN")
		if (!Number.isFinite(rows) || rows <= 0) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' reports no executed model rows`)
		}
	}
	if (gate.gateId === "mutation-campaign") {
		ridRequireExact(map, gate.gateId, "SUBJECT_MODEL_SHA256", target.modelSha256)
	}
	if (gate.gateId === "correspondence") {
		ridRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		const artifact = map.get("COMPILED_ARTIFACT_SHA256") ?? ""
		if (!/^[0-9a-f]{64}$/.test(artifact)) {
			throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' lacks a 64-hex COMPILED_ARTIFACT_SHA256`)
		}
		validateRidCorrespondenceRoster(target, map)
	}
	return sha256(text)
}

/** Bound-input identity snapshot (model + binding files + regression suites). */
export type RidIdentitySnapshot = Record<string, string>

export function ridIdentityPaths(target: RidTargetSpec): string[] {
	return [...new Set([target.model, ...target.bindingFiles, ...target.regressionSuites])].sort()
}

export function ridIdentitySnapshot(target: RidTargetSpec): RidIdentitySnapshot {
	const snap: RidIdentitySnapshot = {}
	for (const path of ridIdentityPaths(target)) {
		const p = join(ROOT, path)
		if (!existsSync(p)) throw new GateFailure("RID_IDENTITY_BINDING", `bound input is missing: ${path}`)
		snap[path] = sha256(read(p))
	}
	return snap
}

export function assertRidIdentityUnchanged(before: RidIdentitySnapshot, after: RidIdentitySnapshot, label: string): void {
	const changed = Object.keys(before).filter((k) => before[k] !== after[k])
	if (changed.length > 0) {
		throw new GateFailure("RID_IDENTITY_DRIFT", `${label}: bound identity changed during execution: ${changed.join(", ")}`)
	}
}

export function checkRidRoster(target: RidTargetSpec): void {
	if (target.mutationIds.length !== 8) {
		throw new GateFailure("RID_MUTATION_ROSTER", `expected 8 mutation ids, registry has ${target.mutationIds.length}`)
	}
	if (new Set(target.mutationIds).size !== target.mutationIds.length) {
		throw new GateFailure("RID_MUTATION_ROSTER", "duplicate mutation ids registered")
	}
	if (target.mutationArmCount !== 9) {
		throw new GateFailure("RID_MUTATION_ROSTER", `expected 9 mutation arms, registry has ${target.mutationArmCount}`)
	}
	const runnerText = read(join(ROOT, target.mutationRunner))
	for (const id of target.mutationIds) {
		if (!runnerText.includes(`id: "${id}"`)) {
			throw new GateFailure("RID_MUTATION_ROSTER", `mutation '${id}' is not implemented by ${target.mutationRunner}`)
		}
	}
	for (const suite of target.regressionSuites) {
		if (!existsSync(join(ROOT, suite))) throw new GateFailure("RID_REGRESSION_SUITES", `regression suite missing: ${suite}`)
	}
	for (const gate of target.externalGates) {
		if (!existsSync(join(ROOT, gate.gate))) {
			throw new GateFailure("RID_EXTERNAL_GATE", `external gate script missing: ${gate.gate}`)
		}
	}
}

function writeRidReceipt(lines: string[]): void {
	if (RID_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(RID_RECEIPT_OUT), { recursive: true })
	writeFileSync(RID_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-RID-C3 — CONTROLLED-RUNNER SEAM + FRESH GATE EXECUTION.
// ---------------------------------------------------------------------------

export interface RidGateProcessOutcome {
	readonly status: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly out: string
}

export type RidGateRunner = (gate: RidExternalGateSpec, outDir: string) => RidGateProcessOutcome

export interface RidGateExecution {
	readonly gateId: string
	readonly gate: string
	readonly outDir: string
	readonly startedAtMs: number
	readonly finishedAtMs: number
	readonly status: number | null
	readonly receiptPath: string
	readonly receiptSha256: string
	readonly stdoutPath: string
}

export function executeRidExternalGate(
	target: RidTargetSpec,
	gate: RidExternalGateSpec,
	outDir: string,
	runner?: RidGateRunner,
): RidGateExecution {
	const startedAtMs = Date.now()
	const actual: RidGateRunner =
		runner ??
		((g, dir) => {
			const r = run([bunBin(), g.gate], ROOT, { RID_EVIDENCE_OUT: dir }, 1_800_000)
			return { status: r.status, signal: r.signal, spawnFailed: r.spawnFailed, out: r.out }
		})
	const outcome = actual(gate, outDir)
	const finishedAtMs = Date.now()
	const stdoutPath = join(outDir, `${gate.gateId}.process.log`)
	writeFileSync(stdoutPath, outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) {
		throw new GateFailure("RID_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`)
	}
	if (outcome.signal !== null) {
		throw new GateFailure("RID_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' was signalled (${outcome.signal}); a killed child is not a pass`)
	}
	if (outcome.status !== 0) {
		throw new GateFailure(
			"RID_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' exited ${String(outcome.status)}; a child PASS string cannot override a failed exit: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) {
		throw new GateFailure("RID_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`)
	}
	const receiptSha256 = validateRidGateReceipt(gate, target, read(receiptPath))
	return { gateId: gate.gateId, gate: gate.gate, outDir, startedAtMs, finishedAtMs, status: outcome.status, receiptPath, receiptSha256, stdoutPath }
}

/** SYNTHETIC fixture receipt for controlled-runner controls ONLY (never qualification evidence). */
export function syntheticRidGateReceipt(gate: RidExternalGateSpec, target: RidTargetSpec): string {
	const lines: string[] = []
	if (gate.gateId === "formal-verify") {
		lines.push(
			"VTK_RID_FORMAL_VERIFY=PASS",
			`MODEL_SHA256=${target.modelSha256}`,
			`VERIFIED=${target.expectedVerified}`,
			"ERRORS=0",
			"TIMEOUTS=0",
			"AUDIT_FINDINGS=0",
			"NO_BYPASS_STATIC_SCAN=CLEAN",
			`COMPILED_ARTIFACT_SHA256=${"a".repeat(64)}`,
			"EXECUTED_ROWS=29",
			"HARNESS_EXPECTED_EQUALITY=EXACT",
			"HARNESS_NEGATIVE_CONTROL=DETECTED",
			"DAFNY_VERSION=4.11.0",
			"EXECUTION_RUNTIME=bun",
			`GATE=${gate.gate}`,
		)
	} else if (gate.gateId === "mutation-campaign") {
		lines.push(
			"VTK_RID_MUTATION_CAMPAIGN=PASS",
			"MUTATION_ID_COUNT=8/8",
			"MUTATION_ARM_COUNT=9/9",
			`SUBJECT_MODEL_SHA256=${target.modelSha256}`,
			"POSITIVE_BEFORE=CLEAN",
			"POSITIVE_AFTER=CLEAN",
			"F04_CLASSIFIER_RED=9-fail-captured",
			"F04_CLASSIFIER_GREEN=20-pass",
			"M02A_ARM=EXPECTED_SEMANTIC_REJECTION",
			"M02B_HISTORICAL_ARM=EXPECTED_SEMANTIC_REJECTION",
			`GATE=${gate.gate}`,
		)
	} else {
		lines.push(
			"VTK_RID_CORRESPONDENCE=PASS",
			"F03_UNICODE_MATRIX=PASS",
			`MODEL_SHA256=${target.modelSha256}`,
			`COMPILED_ARTIFACT_SHA256=${"b".repeat(64)}`,
			"CASE_CASES=452",
			"THREE_WAY_CASES=509",
			"MODEL_ONLY_CASES=11",
			"F03_CASE_COUNT=68",
			"F03_MODEL_AND_TS=66",
			"F03_TS_ONLY_OUT_OF_DOMAIN=2",
			"COMPARATOR_NEGATIVE_CONTROL=DETECTED",
			"CP06_CP09_CODEC_HOST_RUNTIME=exit:0,files:5/5,tests:43/43",
			"CP07_RETENTION_COMPACTION=exit:0,files:1/1,tests:5/5",
			"CP09_OBSERVER_ATTEMPT_IDENTITY=exit:0,files:2/2,tests:8/8",
			"GROUP_CP01=cases:10,three_way:10,model_only:0,mismatches:0",
			"GROUP_CP02=cases:10,three_way:10,model_only:0,mismatches:0",
			"GROUP_CP03=cases:5,three_way:5,model_only:0,mismatches:0",
			"GROUP_CP04=cases:10,three_way:10,model_only:0,mismatches:0",
			"GROUP_CP04-F03=cases:68,three_way:66,model_only:2,mismatches:0",
			"GROUP_CP05=cases:9,three_way:0,model_only:9,mismatches:0",
			"GROUP_CP06=cases:4,three_way:4,model_only:0,mismatches:0",
			"GROUP_CP08=cases:2,three_way:2,model_only:0,mismatches:0",
			"GROUP_CP10=cases:402,three_way:402,model_only:0,mismatches:0",
			`GATE=${gate.gate}`,
		)
	}
	return `${lines.join("\n")}\n`
}

export interface RidScopeSelection {
	readonly run: boolean
	readonly reason: string
}

/**
 * ACT-CLINEMM-VTK-RID-C3 — selection contract: the DEFAULT (unscoped) canonical
 * run includes the RID target; a scoped kernel selection keeps the incumbent
 * semantics and does NOT claim it.
 */
export function ridScopeSelection(kernelSelector: string | null): RidScopeSelection {
	if (kernelSelector === null) return { run: true, reason: "UNSCOPED_CANONICAL_RUN_INCLUDES_RID_TARGET" }
	return { run: false, reason: `SCOPED_KERNEL_SELECTION_EXCLUDES_RID:${kernelSelector}` }
}

/** ACT-CLINEMM-VTK-RID-C3 — reject conflicting / incomplete selectors at the parser boundary. */
export function assertRidSelectorConsistency(argv: readonly string[]): void {
	if (argv.includes("--target") && argv.includes("--kernel")) {
		throw new GateFailure("MANIFEST", "conflicting selectors: --target and --kernel are mutually exclusive")
	}
	const i = argv.indexOf("--target")
	if (i >= 0) {
		const v = argv[i + 1]
		if (v === undefined || v.startsWith("--")) {
			throw new GateFailure("MANIFEST", "--target requires a target id argument")
		}
	}
}

function ridRunDirOrFail(): string {
	const raw = (process.env.RID_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk-rid-run-"))
	try {
		return resolveFreshRidDir(ROOT, "RID_RUN_OUT")
	} catch (error) {
		throw new GateFailure("RID_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error))
	}
}

function runRidAdversarialControls(target: RidTargetSpec, work: string): string[] {
	const results: string[] = []
	const formalGate = target.externalGates.find((g) => g.gateId === "formal-verify")!
	const mutationGate = target.externalGates.find((g) => g.gateId === "mutation-campaign")!
	const corrGate = target.externalGates.find((g) => g.gateId === "correspondence")!
	const dirFor = (label: string): string => mkdtempSync(join(work, `${label}-`))
	const writeReceipt =
		(text: string): RidGateRunner =>
		(g, dir) => {
			writeFileSync(join(dir, g.receiptName), text, "utf8")
			return { status: 0, signal: null, spawnFailed: false, out: "CONTROLLED_FIXTURE" }
		}
	const validRun =
		(gate: RidExternalGateSpec): RidGateRunner =>
		(g, dir) => {
			writeFileSync(join(dir, g.receiptName), syntheticRidGateReceipt(g, target), "utf8")
			return { status: 0, signal: null, spawnFailed: false, out: "CONTROLLED_FIXTURE runner" }
		}
	const mustReject = (label: string, expectedBoundary: string, body: () => void): void => {
		let caught: unknown = null
		try {
			body()
		} catch (error) {
			caught = error
		}
		if (caught === null) {
			throw new GateFailure("RID_ADVERSARIAL", `control ${label} was ACCEPTED (the validator is not fail-closed)`)
		}
		if (!(caught instanceof GateFailure)) throw caught
		if (expectedBoundary.length > 0 && caught.boundary !== expectedBoundary) {
			throw new GateFailure("RID_ADVERSARIAL", `control ${label} rejected at ${caught.boundary}, expected ${expectedBoundary}`)
		}
		results.push(`RID_CONTROL_${label}=REJECTED(${caught.boundary})`)
	}
	const mustAccept = (label: string, body: () => void): void => {
		try {
			body()
		} catch (error) {
			throw new GateFailure(
				"RID_ADVERSARIAL",
				`positive control ${label} was rejected: ${error instanceof GateFailure ? error.detail : String(error)}`,
			)
		}
		results.push(`RID_CONTROL_${label}=ACCEPTED`)
	}

	// Positive control: the synthetic fixture receipt of EVERY gate is accepted by
	// the SAME validator the ordinary run uses (controlled runner).
	for (const gate of target.externalGates) {
		mustAccept(`FIXTURE_VALID_${gate.gateId.replace(/-/g, "_")}`, () => {
			executeRidExternalGate(target, gate, dirFor("pos"), validRun(gate))
		})
	}

	// --- A01 — genuine old receipt + changed load-bearing input. The historical
	// C2 receipt is still on disk; it must NOT authorize a failing current gate.
	{
		const oldReceipt = join(ROOT, ".factory/evidence/ACT-CLINEMM-VTK-RID-C2/formal-verify-receipt.txt")
		if (!existsSync(oldReceipt)) throw new GateFailure("RID_ADVERSARIAL", "A01 fixture missing: the historical C2 receipt")
		const failingRunner: RidGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), "VTK_RID_FORMAL_VERIFY=FAIL\nFAILURE=changed input\n", "utf8")
			return { status: 1, signal: null, spawnFailed: false, out: "FAIL" }
		}
		mustReject("A01_STALE_RECEIPT_CHANGED_INPUT", "RID_EXTERNAL_GATE_EXECUTION", () => {
			executeRidExternalGate(target, formalGate, dirFor("a01"), failingRunner)
		})
		mustReject("A01_FAIL_RECEIPT_EXIT0", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(target, formalGate, dirFor("a01b"), writeReceipt("VTK_RID_FORMAL_VERIFY=FAIL\nFAILURE=changed input\n"))
		})
	}

	// --- A02 — historical PASS present, fresh producer omitted; call census.
	{
		let calls = 0
		for (const gate of target.externalGates) {
			executeRidExternalGate(target, gate, dirFor("a02-census"), (g, dir) => {
				calls += 1
				return validRun(g)(g, dir)
			})
		}
		if (calls !== target.externalGates.length) {
			throw new GateFailure("RID_ADVERSARIAL", `A02 call census ${calls} != ${target.externalGates.length}`)
		}
		results.push(`RID_CONTROL_A02_FRESH_PRODUCER_CALL_CENSUS=${calls}/${target.externalGates.length}`)
		const omittedRunner: RidGateRunner = () => ({ status: 0, signal: null, spawnFailed: false, out: "did nothing" })
		mustReject("A02_OMITTED_FRESH_PRODUCER", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(target, formalGate, dirFor("a02"), omittedRunner)
		})
	}

	// --- A03 — missing fresh receipt, producer claims success.
	{
		const claimsRunner: RidGateRunner = () => ({
			status: 0,
			signal: null,
			spawnFailed: false,
			out: "VTK_RID_FORMAL_VERIFY=PASS\nall good",
		})
		mustReject("A03_MISSING_RECEIPT_CLAIMS_SUCCESS", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(target, formalGate, dirFor("a03"), claimsRunner)
		})
	}

	// --- A04 — corrupt / contradictory / duplicate / prefix-spoof / wrong gate / wrong subject.
	{
		const good = syntheticRidGateReceipt(formalGate, target)
		mustReject("A04_DUPLICATE_KEY", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(target, formalGate, dirFor("a04a"), writeReceipt(`${good}MODEL_SHA256=${target.modelSha256}\n`))
		})
		mustReject("A04_PREFIX_SPOOF_PASS_EXTRA", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(
				target,
				formalGate,
				dirFor("a04b"),
				writeReceipt(good.replace("VTK_RID_FORMAL_VERIFY=PASS", "VTK_RID_FORMAL_VERIFY=PASS_EXTRA")),
			)
		})
		mustReject("A04_WRONG_GATE", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(
				target,
				formalGate,
				dirFor("a04c"),
				writeReceipt(good.replace(formalGate.gate, "tools/formal-verification/verification/other.ts")),
			)
		})
		mustReject("A04_WRONG_SUBJECT", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(
				target,
				formalGate,
				dirFor("a04d"),
				writeReceipt(good.replace(target.modelSha256, "0".repeat(64))),
			)
		})
		mustReject("A04_MALFORMED_LINE", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(target, formalGate, dirFor("a04e"), writeReceipt(`${good}THIS IS NOT A RECEIPT LINE\n`))
		})
		mustAccept("A04_CORRECT_RECEIPT_ACCEPTED", () => {
			executeRidExternalGate(target, formalGate, dirFor("a04f"), writeReceipt(good))
		})
	}

	// --- A05 — required external subprocess fails even with PASS-looking output.
	{
		const passLooking: RidGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), syntheticRidGateReceipt(g, target), "utf8")
			return { status: 2, signal: null, spawnFailed: false, out: "VTK_RID_FORMAL_VERIFY=PASS\nRID_QUALIFICATION_VERDICT=PASS" }
		}
		mustReject("A05_NONZERO_EXIT_WITH_PASS_TEXT", "RID_EXTERNAL_GATE_EXECUTION", () => {
			executeRidExternalGate(target, formalGate, dirFor("a05a"), passLooking)
		})
		const signalled: RidGateRunner = (g, dir) => {
			writeFileSync(join(dir, g.receiptName), syntheticRidGateReceipt(g, target), "utf8")
			return { status: null, signal: "SIGKILL", spawnFailed: false, out: "VTK_RID_FORMAL_VERIFY=PASS" }
		}
		mustReject("A05_SIGNALLED_CHILD", "RID_EXTERNAL_GATE_EXECUTION", () => {
			executeRidExternalGate(target, formalGate, dirFor("a05b"), signalled)
		})
		const spawnFailed: RidGateRunner = () => ({ status: null, signal: null, spawnFailed: true, out: "ENOENT" })
		mustReject("A05_SPAWN_FAILED", "RID_EXTERNAL_GATE_EXECUTION", () => {
			executeRidExternalGate(target, formalGate, dirFor("a05c"), spawnFailed)
		})
	}

	// --- A06 — the ACTUAL public CLI/parser rejects unknown target, missing
	// argument and incompatible selectors (real subprocess invocation).
	{
		const cli = join(ROOT, "tools/formal-verification/gate/vtk-qualify.ts")
		const badArgv: Array<[string, string[]]> = [
			["A06_UNKNOWN_TARGET", ["--target", "vtk-rid-unknown-target"]],
			["A06_MISSING_TARGET_ARGUMENT", ["--target"]],
			["A06_CONFLICTING_SELECTORS", ["--target", target.targetId, "--kernel", "vtk04.editor-auto-approval"]],
		]
		for (const [label, argv] of badArgv) {
			const res = run([bunBin(), cli, ...argv], ROOT, undefined, 120_000)
			if (res.status === 0) {
				throw new GateFailure("RID_ADVERSARIAL", `control ${label} expected a NONZERO CLI exit but got 0`)
			}
			results.push(`RID_CONTROL_${label}=REJECTED(exit=${res.status})`)
		}
	}

	// --- A07 — model identity mismatch (disposable altered copy; original passes).
	{
		const modelText = read(join(ROOT, target.model))
		const tampered = join(work, "tampered-model.dfy")
		writeFileSync(tampered, `${modelText}\n// tampered\n`, "utf8")
		mustReject("A07_MODEL_IDENTITY_MISMATCH", "RID_TARGET_IDENTITY", () => {
			checkRidModelIdentity(tampered, target.modelSha256)
		})
		mustAccept("A07_MODEL_IDENTITY_ORIGINAL", () => {
			checkRidModelIdentity(join(ROOT, target.model), target.modelSha256)
		})
	}

	// --- A08 — missing/duplicate/skipped/wrong-suite executable evidence rejected.
	{
		const goodCorr = syntheticRidGateReceipt(corrGate, target)
		const goodMut = syntheticRidGateReceipt(mutationGate, target)
		mustReject("A08_MISSING_CORRESPONDENCE_GROUP", "RID_CORRESPONDENCE_ROSTER", () => {
			executeRidExternalGate(target, corrGate, dirFor("a08a"), writeReceipt(goodCorr.replace(/^GROUP_CP01=.*\n/m, "")))
		})
		mustReject("A08_MUTATION_ARM_COUNT_MISMATCH", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(
				target,
				mutationGate,
				dirFor("a08b"),
				writeReceipt(goodMut.replace("MUTATION_ARM_COUNT=9/9", "MUTATION_ARM_COUNT=8/9")),
			)
		})
		mustReject("A08_DUPLICATE_CORRESPONDENCE_GROUP", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(
				target,
				corrGate,
				dirFor("a08c"),
				writeReceipt(`${goodCorr}GROUP_CP01=cases:10,three_way:10,model_only:0,mismatches:0\n`),
			)
		})
	}

	// --- A09 — a corrupted actual observation flows through the final receipt
	// decision: a reported mismatch or a missed comparator control is fatal.
	{
		const goodCorr = syntheticRidGateReceipt(corrGate, target)
		mustReject("A09_GROUP_MISMATCH_REPORTED", "RID_CORRESPONDENCE_ROSTER", () => {
			executeRidExternalGate(
				target,
				corrGate,
				dirFor("a09a"),
				writeReceipt(
					goodCorr.replace(
						"GROUP_CP01=cases:10,three_way:10,model_only:0,mismatches:0",
						"GROUP_CP01=cases:10,three_way:10,model_only:0,mismatches:1",
					),
				),
			)
		})
		mustReject("A09_COMPARATOR_CONTROL_MISSED", "RID_EXTERNAL_GATE_RECEIPT", () => {
			executeRidExternalGate(
				target,
				corrGate,
				dirFor("a09b"),
				writeReceipt(goodCorr.replace("COMPARATOR_NEGATIVE_CONTROL=DETECTED", "COMPARATOR_NEGATIVE_CONTROL=MISSED")),
			)
		})
		mustReject("A09_GROUP_ARITHMETIC_DRIFT", "RID_CORRESPONDENCE_ROSTER", () => {
			executeRidExternalGate(
				target,
				corrGate,
				dirFor("a09c"),
				writeReceipt(goodCorr.replace("GROUP_CP03=cases:5,three_way:5,model_only:0", "GROUP_CP03=cases:5,three_way:4,model_only:0")),
			)
		})
	}

	// --- A10 — default dispatch includes RID exactly once; scoped kernel excludes it.
	{
		if (!ridScopeSelection(null).run) {
			throw new GateFailure("RID_ADVERSARIAL", "A10: the unscoped selection does not include the RID target")
		}
		if (ridScopeSelection("vtk04.editor-auto-approval").run) {
			throw new GateFailure("RID_ADVERSARIAL", "A10: a scoped kernel selection must not claim the RID target")
		}
		const gateIds = target.externalGates.map((g) => g.gateId)
		if (new Set(gateIds).size !== gateIds.length) {
			throw new GateFailure("RID_ADVERSARIAL", "A10: duplicate RID gate id in the roster")
		}
		results.push("RID_CONTROL_A10_UNSCOPED_SELECTION_INCLUDES_RID=YES")
	}

	// --- A11 — output destination points at a predecessor tree or holds stale output.
	{
		const previous = process.env.RID_RUN_OUT
		const setRunOut = (value: string | undefined): void => {
			if (value === undefined) delete process.env.RID_RUN_OUT
			else process.env.RID_RUN_OUT = value
		}
		try {
			setRunOut(join(ROOT, ".factory/evidence/ACT-CLINEMM-VTK-RID-C2"))
			mustReject("A11_PREDECESSOR_DESTINATION", "RID_EVIDENCE_DESTINATION", () => {
				ridRunDirOrFail()
			})
			const nonEmpty = join(work, "a11-stale")
			mkdirSync(nonEmpty, { recursive: true })
			writeFileSync(join(nonEmpty, "stale-receipt.txt"), "VTK_RID_FORMAL_VERIFY=PASS\n", "utf8")
			setRunOut(nonEmpty)
			mustReject("A11_NONEMPTY_DESTINATION", "RID_EVIDENCE_DESTINATION", () => {
				ridRunDirOrFail()
			})
		} finally {
			setRunOut(previous)
		}
		mustAccept("A11_FRESH_DESTINATION", () => {
			const prev = process.env.RID_RUN_OUT
			try {
				setRunOut(join(work, "a11-fresh"))
				ridRunDirOrFail()
			} finally {
				setRunOut(prev)
			}
		})
	}

	return results
}

interface RidQualificationSummary {
	readonly modelSha: string
	readonly verified: number
	readonly seamLines: string[]
	readonly identityLines: string[]
	readonly gateLines: string[]
	readonly gateIds: string[]
	readonly controlLines: string[]
	readonly runDir: string
}

/**
 * ACT-CLINEMM-VTK-RID-C3 — the ONE authoritative RID qualification used by the
 * scoped `--target` route AND by the default (unscoped) aggregate. It binds the
 * input identity BEFORE execution, executes the three external gates FRESH into
 * the invocation-owned run directory, validates each receipt strictly, and
 * rejects identity drift afterwards.
 */
function qualifyRidTarget(work: string, adversarial: boolean, runDir: string): RidQualificationSummary {
	const target = VTK_RID_TARGET
	const beforeIdentity = ridIdentitySnapshot(target)
	const modelPath = join(ROOT, target.model)
	const modelSha = checkRidModelIdentity(modelPath, target.modelSha256)
	fmt(`  PASS  [RID_MODEL_IDENTITY] sha256=${modelSha}`)
	const verified = checkRidVerification(modelPath, target.expectedVerified)
	fmt(`  PASS  [RID_PROOF_VERIFICATION] verified=${verified}`)
	checkRidAudit(modelPath)
	fmt("  PASS  [RID_PROOF_AUDIT] dafny audit clean")
	checkRidNoBypass(read(modelPath), target.forbidTokens)
	fmt("  PASS  [RID_PROOF_AUDIT] static no-bypass scan clean")
	const seamLines = checkRidSourceBinding(target.productionSeams)
	fmt(`  PASS  [RID_SOURCE_BINDING] ${target.productionSeams.length} seam module(s) bound`)
	checkRidRoster(target)
	fmt("  PASS  [RID_ROSTER] 8 mutation ids / 9 arms / regression suites present")
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `RID_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeRidExternalGate(target, gate, gateOut)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(
			`RID_EXTERNAL_GATE_${tag}=EXECUTED`,
			`RID_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`,
			`RID_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`,
			`RID_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`,
			`RID_EXTERNAL_GATE_${tag}_MS=${executed.finishedAtMs - executed.startedAtMs}`,
		)
		fmt(`  PASS  [RID_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	assertRidIdentityUnchanged(beforeIdentity, ridIdentitySnapshot(target), "canonical RID gates")
	const controlLines = adversarial ? runRidAdversarialControls(target, work) : []
	for (const c of controlLines) fmt(`  PASS  [RID_ADVERSARIAL] ${c}`)
	return { modelSha, verified, seamLines, identityLines, gateLines, gateIds, controlLines, runDir }
}

function ridMain(): number {
	const targetId = ONLY_TARGET!
	const work = mkdtempSync(join(tmpdir(), "vtk-rid-gate-"))
	fmt(`VTK-RID target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== VTK_RID_TARGET.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const target = VTK_RID_TARGET
		const runDir = ridRunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyRidTarget(work, ADVERSARIAL, runDir)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK_RID_TARGET=REGISTERED",
			`VTK_RID_TARGET_ID=${target.targetId}`,
			`RID_MODE=${ADVERSARIAL ? "adversarial" : "qualify"}`,
			`RID_RUN_DIR=${q.runDir}`,
			`RID_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`RID_MODEL_SHA256=${q.modelSha}`,
			`RID_VERIFIED=${q.verified}`,
			"RID_AUDIT_FINDINGS=0",
			"RID_NO_BYPASS_STATIC_SCAN=CLEAN",
			`RID_MUTATION_IDS=${target.mutationIds.length}`,
			`RID_MUTATION_ARMS=${target.mutationArmCount}`,
			`RID_REGRESSION_SUITES=${target.regressionSuites.length}`,
			...q.identityLines,
			...q.seamLines,
			...q.gateLines,
			...q.controlLines,
			`RID_ADVERSARIAL_CONTROLS=${ADVERSARIAL ? q.controlLines.length : 0}`,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeRidReceipt(out)
		fmt("\nRID_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeRidReceipt(out)
		return 1
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VE-BRQ-04-B-C2 (W1) — SCOPED BRQ TARGET QUALIFICATION (`--target`).
//
// Resolves the registered BRQ target, binds the exact model / harness /
// production-decision / oracle identities BEFORE execution, executes BOTH
// independent relation scripts FRESH into the invocation-owned run directory
// (each emits its own fresh receipt), validates each receipt strictly against
// the registered identity markers, and rejects identity drift afterwards.
// Fail-closed: absent, stale or identity-mismatched receipts never qualify.
// ---------------------------------------------------------------------------
export interface BrqQualificationSummary {
	readonly modelSha: string
	readonly harnessSha: string
	readonly decisionSha: string
	readonly oracleSha: string
	readonly identityLines: string[]
	readonly gateLines: string[]
	readonly gateIds: string[]
	readonly runDir: string
}

const BRQ_RECEIPT_OUT = process.env.BRQ_RECEIPT_OUT ?? ""

function brqRunDirOrFail(): string {
	const raw = (process.env.BRQ_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk-brq-run-"))
	try {
		return resolveFreshRidDir(ROOT, "BRQ_RUN_OUT")
	} catch (error) {
		throw new GateFailure("BRQ_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error))
	}
}

export function brqIdentityPaths(target: BrqTargetSpec): string[] {
	return [...new Set([target.model, target.harness, target.decisionModule, target.oracle, ...target.bindingFiles])].sort()
}

export function brqIdentitySnapshot(target: BrqTargetSpec): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const p of brqIdentityPaths(target)) {
		const abs = join(ROOT, p)
		if (!existsSync(abs)) throw new GateFailure("BRQ_IDENTITY_BINDING", `bound input is missing: ${p}`)
		snap[p] = sha256(read(abs))
	}
	return snap
}

export function validateBrqGateReceipt(gate: BrqExternalGateSpec, target: BrqTargetSpec, text: string): string {
	const map = parseRidReceiptStrict(text)
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("BRQ_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		ridRequireExact(map, gate.gateId, marker.slice(0, eq), marker.slice(eq + 1))
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) {
			throw new GateFailure("BRQ_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
		}
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure("BRQ_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records a failure value: ${key}=${value}`)
		}
	}
	ridRequireExact(map, gate.gateId, "GATE", gate.gate)
	void target
	return sha256(text)
}

function executeBrqExternalGate(
	gate: BrqExternalGateSpec,
	outDir: string,
	runner?: RidGateRunner,
): { status: number | null; receiptSha256: string; outDir: string; startedAtMs: number; finishedAtMs: number } {
	const startedAtMs = Date.now()
	const actual: RidGateRunner =
		runner ??
		((g, dir) => {
			const r = run([bunBin(), g.gate, "--out-dir", dir], ROOT, { BRQ_EVIDENCE_OUT: dir }, 1_800_000)
			return { status: r.status, signal: r.signal, spawnFailed: r.spawnFailed, out: r.out }
		})
	const outcome = actual(gate, outDir)
	const finishedAtMs = Date.now()
	writeFileSync(join(outDir, `${gate.gateId}.process.log`), outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) throw new GateFailure("BRQ_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`)
	if (outcome.signal !== null) throw new GateFailure("BRQ_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' was signalled (${outcome.signal})`)
	if (outcome.status !== 0) throw new GateFailure("BRQ_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' exited ${String(outcome.status)}: ${(outcome.out ?? "").slice(-300)}`)
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) {
		throw new GateFailure("BRQ_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`)
	}
	const receiptSha256 = validateBrqGateReceipt(gate, VTK_BRQ_TARGET, read(receiptPath))
	return { status: outcome.status, receiptSha256, outDir, startedAtMs, finishedAtMs }
}

function qualifyBrqTarget(runDir: string): BrqQualificationSummary {
	const target = VTK_BRQ_TARGET
	const beforeIdentity = brqIdentitySnapshot(target)
	const modelSha = sha256(read(join(ROOT, target.model)))
	if (modelSha !== target.modelSha256) throw new GateFailure("BRQ_IDENTITY_BINDING", `model sha256 ${modelSha} != frozen ${target.modelSha256}`)
	fmt(`  PASS  [BRQ_MODEL_IDENTITY] sha256=${modelSha}`)
	const harnessSha = sha256(read(join(ROOT, target.harness)))
	if (harnessSha !== target.harnessSha256) throw new GateFailure("BRQ_IDENTITY_BINDING", `harness sha256 ${harnessSha} != frozen ${target.harnessSha256}`)
	const decisionSha = sha256(read(join(ROOT, target.decisionModule)))
	if (decisionSha !== target.decisionSha256) throw new GateFailure("BRQ_IDENTITY_BINDING", `decision sha256 ${decisionSha} != frozen ${target.decisionSha256}`)
	const oracleSha = sha256(read(join(ROOT, target.oracle)))
	if (oracleSha !== target.oracleSha256) throw new GateFailure("BRQ_IDENTITY_BINDING", `oracle sha256 ${oracleSha} != frozen ${target.oracleSha256}`)
	fmt(`  PASS  [BRQ_IDENTITY_BINDING] model/harness/decision/oracle identities bound`)
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `BRQ_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeBrqExternalGate(gate, gateOut)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(
			`BRQ_EXTERNAL_GATE_${tag}=EXECUTED`,
			`BRQ_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`,
			`BRQ_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`,
			`BRQ_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`,
			`BRQ_EXTERNAL_GATE_${tag}_MS=${executed.finishedAtMs - executed.startedAtMs}`,
		)
		fmt(`  PASS  [BRQ_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	if (JSON.stringify(beforeIdentity) !== JSON.stringify(brqIdentitySnapshot(target))) {
		throw new GateFailure("BRQ_IDENTITY_DRIFT", "bound identity changed during execution")
	}
	return { modelSha, harnessSha, decisionSha, oracleSha, identityLines, gateLines, gateIds, runDir }
}

function writeBrqReceipt(lines: string[]): void {
	if (BRQ_RECEIPT_OUT.length === 0) return
	const path = resolve(ROOT, BRQ_RECEIPT_OUT)
	mkdirSync(dirname(path), { recursive: true })
	writeFileSync(path, `${lines.join("\n")}\n`, "utf8")
}

function brqMain(): number {
	const targetId = ONLY_TARGET!
	fmt(`VTK-BRQ target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== VTK_BRQ_TARGET.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const target = VTK_BRQ_TARGET
		const runDir = brqRunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyBrqTarget(runDir)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK_BRQ_TARGET=REGISTERED",
			`VTK_BRQ_TARGET_ID=${target.targetId}`,
			`BRQ_MODE=${ADVERSARIAL ? "adversarial" : "qualify"}`,
			`BRQ_RUN_DIR=${q.runDir}`,
			`BRQ_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`BRQ_MODEL_SHA256=${q.modelSha}`,
			`BRQ_HARNESS_SHA256=${q.harnessSha}`,
			`BRQ_DECISION_SHA256=${q.decisionSha}`,
			`BRQ_ORACLE_SHA256=${q.oracleSha}`,
			...q.identityLines,
			...q.gateLines,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeBrqReceipt(out)
		fmt("\nBRQ_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeBrqReceipt(out)
		return 1
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-TOCA-01-C4 — SCOPED VTK-TOCA TARGET QUALIFICATION (`--target`).
//
// VTK-TOCA is registered in `kernels.ts` with its frozen model/harness/bridge
// identities and three EXTERNAL gates (fresh proof, fresh mutation campaign,
// fresh correspondence). This block is the fail-closed dispatcher: it binds the
// input identity BEFORE execution, executes the three gates FRESH into the
// invocation-owned run directory (TOCA_EVIDENCE_OUT per gate), validates each
// receipt strictly (exact KEY=VALUE markers, forbidden keys rejected, model
// sha bound), and rejects identity drift afterwards.
// ---------------------------------------------------------------------------

const TOCA_RECEIPT_OUT = process.env.TOCA_RECEIPT_OUT ?? ""

function writeTocaReceipt(lines: string[]): void {
	if (TOCA_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(TOCA_RECEIPT_OUT), { recursive: true })
	writeFileSync(TOCA_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}

export function tocaIdentityPaths(target: TocaTargetSpec): string[] {
	return [...new Set([target.model, target.harness, ...target.bindingFiles])].sort()
}

export function tocaIdentitySnapshot(target: TocaTargetSpec): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const path of tocaIdentityPaths(target)) {
		const p = join(ROOT, path)
		if (!existsSync(p)) throw new GateFailure("TOCA_IDENTITY_BINDING", `bound input is missing: ${path}`)
		snap[path] = sha256(read(p))
	}
	return snap
}

export function assertTocaIdentityUnchanged(
	before: Record<string, string>,
	after: Record<string, string>,
	label: string,
): void {
	const changed = Object.keys(before).filter((k) => before[k] !== after[k])
	if (changed.length > 0) {
		throw new GateFailure("TOCA_IDENTITY_DRIFT", `${label}: bound identity changed during execution: ${changed.join(", ")}`)
	}
}

function tocaRequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) {
		throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	}
	if (got !== want) {
		throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}': ${key}=${got} != required ${want}`)
	}
}

/** Validate one freshly produced VTK-TOCA gate receipt against its exact markers. */
export function validateTocaGateReceipt(gate: TocaExternalGateSpec, target: TocaTargetSpec, text: string): string {
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(text)
	} catch (error) {
		throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		const key = marker.slice(0, eq)
		const want = marker.slice(eq + 1)
		tocaRequireExact(map, gate.gateId, key, want)
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) {
			throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
		}
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records a failure value: ${key}=${value}`)
		}
	}
	if (gate.gateId !== "mutation-campaign") {
		tocaRequireExact(map, gate.gateId, "GATE", gate.gate)
	}
	if (gate.gateId === "formal-verify") {
		tocaRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		tocaRequireExact(map, gate.gateId, "HARNESS_SHA256", target.harnessSha256)
		tocaRequireExact(map, gate.gateId, "VERIFIED", String(target.expectedVerified))
		tocaRequireExact(map, gate.gateId, "EXECUTED_ROWS", String(target.expectedRows))
	}
	if (gate.gateId === "mutation-campaign") {
		tocaRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
	}
	if (gate.gateId === "correspondence") {
		tocaRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		// Fresh invocation nonce must be present and well-formed (a stale or
		// wrong child receipt is refused).
		const nonce = map.get("INVOCATION_NONCE") ?? ""
		if (!/^[0-9a-f]{32}$/.test(nonce)) {
			throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries no valid fresh INVOCATION_NONCE`)
		}
		const ids = (map.get("SCENARIO_IDS") ?? "").split(",")
		if (ids.length !== target.scenarioIds.length || ids.some((id, i) => id !== target.scenarioIds[i])) {
			throw new GateFailure("TOCA_CORRESPONDENCE_ROSTER", `SCENARIO_IDS roster does not equal the registered ${target.scenarioIds.length}-scenario roster`)
		}
	}
	return sha256(text)
}

export interface TocaGateProcessOutcome {
	readonly status: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly out: string
}

export type TocaGateRunner = (gate: TocaExternalGateSpec, outDir: string) => TocaGateProcessOutcome

export interface TocaGateExecution {
	readonly gateId: string
	readonly gate: string
	readonly outDir: string
	readonly startedAtMs: number
	readonly finishedAtMs: number
	readonly status: number | null
	readonly receiptPath: string
	readonly receiptSha256: string
	readonly stdoutPath: string
}

export function executeTocaExternalGate(
	target: TocaTargetSpec,
	gate: TocaExternalGateSpec,
	outDir: string,
	runner?: TocaGateRunner,
): TocaGateExecution {
	const startedAtMs = Date.now()
	const actual: TocaGateRunner =
		runner ??
		((g, dir) => {
			const r = run([bunBin(), g.gate], ROOT, { TOCA_EVIDENCE_OUT: dir }, 1_800_000)
			return { status: r.status, signal: r.signal, spawnFailed: r.spawnFailed, out: r.out }
		})
	const outcome = actual(gate, outDir)
	const finishedAtMs = Date.now()
	const stdoutPath = join(outDir, `${gate.gateId}.process.log`)
	writeFileSync(stdoutPath, outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) {
		throw new GateFailure("TOCA_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`)
	}
	if (outcome.signal !== null) {
		throw new GateFailure("TOCA_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' was signalled (${outcome.signal}); a killed child is not a pass`)
	}
	if (outcome.status !== 0) {
		throw new GateFailure(
			"TOCA_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' exited ${String(outcome.status)}; a child PASS string cannot override a failed exit: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) {
		throw new GateFailure("TOCA_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`)
	}
	const receiptSha256 = validateTocaGateReceipt(gate, target, read(receiptPath))
	return { gateId: gate.gateId, gate: gate.gate, outDir, startedAtMs, finishedAtMs, status: outcome.status, receiptPath, receiptSha256, stdoutPath }
}

export interface TocaQualificationSummary {
	readonly modelSha: string
	readonly harnessSha: string
	readonly verified: number
	readonly identityLines: string[]
	readonly gateLines: string[]
	readonly gateIds: string[]
	readonly runDir: string
}

function checkTocaVerification(modelPath: string, expectedVerified: number): number {
	const resp = run(["dafny", "verify", "--verification-time-limit:120", modelPath], ROOT, undefined, 1_800_000)
	const outcome = classifyVerification(resp, read(modelPath))
	if (outcome.kind !== "verified") {
		throw new GateFailure("TOCA_PROOF_VERIFICATION", `dafny verify not positively verified: ${outcome.kind}`)
	}
	if (outcome.verified !== expectedVerified) {
		throw new GateFailure("TOCA_PROOF_VERIFICATION", `verified=${outcome.verified} != frozen ${expectedVerified}`)
	}
	return outcome.verified
}

export function tocaScopeSelection(kernelSelector: string | null): RidScopeSelection {
	if (kernelSelector === null) return { run: true, reason: "UNSCOPED_CANONICAL_RUN_INCLUDES_TOCA_TARGET" }
	return { run: false, reason: `SCOPED_KERNEL_SELECTION_EXCLUDES_TOCA:${kernelSelector}` }
}

function tocaRunDirOrFail(): string {
	const raw = (process.env.TOCA_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk-toca-run-"))
	try {
		return resolveFreshRidDir(ROOT, "TOCA_RUN_OUT")
	} catch (error) {
		throw new GateFailure("TOCA_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error))
	}
}

function qualifyTocaTarget(runDir: string): TocaQualificationSummary {
	const target = VTK_TOCA_TARGET
	const beforeIdentity = tocaIdentitySnapshot(target)
	const modelPath = join(ROOT, target.model)
	const modelSha = checkRidModelIdentity(modelPath, target.modelSha256, "TOCA_MODEL_IDENTITY")
	fmt(`  PASS  [TOCA_MODEL_IDENTITY] sha256=${modelSha}`)
	const harnessSha = sha256(read(join(ROOT, target.harness)))
	if (harnessSha !== target.harnessSha256) {
		throw new GateFailure("TOCA_IDENTITY_BINDING", `harness sha256 ${harnessSha} != frozen ${target.harnessSha256}`)
	}
	fmt(`  PASS  [TOCA_HARNESS_IDENTITY] sha256=${harnessSha}`)
	checkRidNoBypass(read(modelPath), target.forbidTokens)
	fmt("  PASS  [TOCA_PROOF_AUDIT] static no-bypass scan clean")
	checkRidAudit(modelPath)
	fmt("  PASS  [TOCA_PROOF_AUDIT] dafny audit clean")
	const verified = checkTocaVerification(modelPath, target.expectedVerified)
	fmt(`  PASS  [TOCA_PROOF_VERIFICATION] verified=${verified} (budget 120s)`)
	const runnerText = read(join(ROOT, target.mutationRunner))
	for (const id of target.mutationIds) {
		// M01–M10 are model mutants declared as `id: "Mxx"`; M11–M13 are the
		// comparator/roster/admission controls implemented as labelled sections
		// (`M11_...`, `M12_...`, `M13_...` receipt markers). Either form in the
		// runner source proves the mutation is implemented there.
		const declared = runnerText.includes(`id: "${id}"`) || new RegExp(`\\b${id}_`).test(runnerText)
		if (!declared) {
			throw new GateFailure("TOCA_MUTATION_ROSTER", `mutation '${id}' is not implemented by ${target.mutationRunner}`)
		}
	}
	fmt(`  PASS  [TOCA_MUTATION_ROSTER] ${target.mutationIds.length} mutation ids present in the runner`)
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `TOCA_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeTocaExternalGate(target, gate, gateOut)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(
			`TOCA_EXTERNAL_GATE_${tag}=EXECUTED`,
			`TOCA_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`,
			`TOCA_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`,
			`TOCA_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`,
			`TOCA_EXTERNAL_GATE_${tag}_MS=${executed.finishedAtMs - executed.startedAtMs}`,
		)
		fmt(`  PASS  [TOCA_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	assertTocaIdentityUnchanged(beforeIdentity, tocaIdentitySnapshot(target), "canonical TOCA gates")
	return { modelSha, harnessSha, verified, identityLines, gateLines, gateIds, runDir }
}

function tocaMain(): number {
	const targetId = ONLY_TARGET!
	const work = mkdtempSync(join(tmpdir(), "vtk-toca-gate-"))
	fmt(`VTK-TOCA target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== VTK_TOCA_TARGET.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const target = VTK_TOCA_TARGET
		const runDir = tocaRunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyTocaTarget(runDir)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK_TOCA_TARGET=REGISTERED",
			`VTK_TOCA_TARGET_ID=${target.targetId}`,
			`TOCA_MODE=${ADVERSARIAL ? "adversarial" : "qualify"}`,
			`TOCA_RUN_DIR=${q.runDir}`,
			`TOCA_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`TOCA_MODEL_SHA256=${q.modelSha}`,
			`TOCA_HARNESS_SHA256=${q.harnessSha}`,
			`TOCA_VERIFIED=${q.verified}`,
			"TOCA_AUDIT_FINDINGS=0",
			"TOCA_NO_BYPASS_STATIC_SCAN=CLEAN",
			`TOCA_MUTATION_IDS=${target.mutationIds.length}`,
			`TOCA_SCENARIO_IDS=${VTK_TOCA_SCENARIO_IDS.join(",")}`,
			`TOCA_STEP_COUNT=${target.stepCount}`,
			...q.identityLines,
			...q.gateLines,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeTocaReceipt(out)
		fmt("\nTOCA_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeTocaReceipt(out)
		return 1
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-EAC-TOCA-C5-C3-C4 — SCOPED COMMITTED-HANDOFF SETTLEMENT TARGET
// QUALIFICATION (`--target toca.committed-handoff-settlement`).
//
// The target is registered in `kernels.ts` with its frozen V2 model identity,
// the EXACT L01–L08 / R01–R07 required-row roster and three REQUIRED external
// producers (formal proof, production correspondence, mutation campaign). This
// dispatcher binds the input identity BEFORE execution, requires every required
// producer to EXIST and run fresh into the invocation-owned run directory,
// validates each receipt strictly (exact KEY=VALUE markers, forbidden keys
// rejected, model sha bound, per-row counts bound to the registered roster), and
// rejects identity drift afterwards. A required producer that is absent or
// unimplemented is a FAIL-CLOSED failure that NAMES the outstanding rows — it
// is never treated as a skip or a pass.
// ---------------------------------------------------------------------------

const TOCA_HANDOFF_RECEIPT_OUT = process.env.TOCA_HANDOFF_RECEIPT_OUT ?? ""

function writeTocaHandoffReceipt(lines: string[]): void {
	if (TOCA_HANDOFF_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(TOCA_HANDOFF_RECEIPT_OUT), { recursive: true })
	writeFileSync(TOCA_HANDOFF_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}

export function tocaHandoffIdentityPaths(target: TocaCommittedHandoffTargetSpec): string[] {
	return [...new Set([target.model, ...target.bindingFiles])].sort()
}

export function tocaHandoffIdentitySnapshot(target: TocaCommittedHandoffTargetSpec): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const path of tocaHandoffIdentityPaths(target)) {
		const p = join(ROOT, path)
		if (!existsSync(p)) throw new GateFailure("TOCA_HANDOFF_IDENTITY_BINDING", `bound input is missing: ${path}`)
		snap[path] = sha256(read(p))
	}
	return snap
}

export function assertTocaHandoffIdentityUnchanged(
	before: Record<string, string>,
	after: Record<string, string>,
	label: string,
): void {
	const changed = Object.keys(before).filter((k) => before[k] !== after[k])
	if (changed.length > 0) {
		throw new GateFailure(
			"TOCA_HANDOFF_IDENTITY_DRIFT",
			`${label}: bound identity changed during execution: ${changed.join(", ")}`,
		)
	}
}

function tocaHandoffRequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) {
		throw new GateFailure("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	}
	if (got !== want) {
		throw new GateFailure(
			"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
			`receipt for '${gateId}': ${key}=${got} != required ${want}`,
		)
	}
}

/** The ONLY keys a correspondence PASS receipt may carry (besides CASE_*). */
const TOCA_HANDOFF_CORRESPONDENCE_RECEIPT_KEYS: ReadonlySet<string> = new Set([
	"VTK_TOCA_HANDOFF_CORRESPONDENCE",
	"MODEL_SHA256",
	"BRIDGE_SHA256",
	"BRIDGE_CONFIG_SHA256",
	"TYPECHECK_PROJECT_SHA256",
	"GATE_SHA256",
	"INVOCATION_NONCE",
	"BRIDGE_EXIT",
	"TYPECHECK_EXIT",
	"BRIDGE_TESTS_PASSED",
	"WITNESS_IN_PROGRAM",
	"EVIDENCE_CLASS",
	"ROWS_ESTABLISHED",
	"ROWS_NOT_ESTABLISHED",
	"GATE",
])

/**
 * ACT-CLINEMM-EAC-TOCA-C5-C3-C5 — CORRESPONDENCE ROW-ROSTER ACCEPTANCE.
 *
 * The acceptance authority must NOT trust a producer's `=PASS` text: it binds
 * the receipt's `ROWS_ESTABLISHED` against the AUTHORITATIVE required roster of
 * the producer (one row per original contract obligation). Rejects:
 *   - an absent or empty roster;
 *   - a row carrying a qualified/partial verdict token (`ID=PARTIAL`);
 *   - an unexpected row;
 *   - a duplicate row;
 *   - a missing required row;
 *   - a roster whose identity/order differs from the registered roster.
 * Returns the admitted row identity list.
 */
export function validateTocaHandoffCorrespondenceRoster(
	gate: TocaHandoffExternalGateSpec,
	map: Map<string, string>,
): string[] {
	const registered = TOCA_HANDOFF_CORRESPONDENCE_ROW_IDS
	if (registered.length === 0) {
		throw new GateFailure("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER", "the registered correspondence roster is empty")
	}
	if (gate.carriesRows.length !== registered.length || gate.carriesRows.some((r, i) => r !== registered[i])) {
		throw new GateFailure(
			"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
			`gate '${gate.gateId}' carriesRows drifted from the authoritative correspondence roster`,
		)
	}
	// A PASS receipt may carry ONLY the producer's declared identity/verdict keys
	// and its per-case bindings: a contradictory marker beside PASS is rejected.
	for (const key of map.keys()) {
		if (!TOCA_HANDOFF_CORRESPONDENCE_RECEIPT_KEYS.has(key) && !/^CASE_[A-Z0-9_]+$/.test(key)) {
			throw new GateFailure(
				"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
				`receipt for '${gate.gateId}' carries an unexpected key '${key}'`,
			)
		}
	}
	const notEstablished = map.get("ROWS_NOT_ESTABLISHED")
	if (notEstablished !== "NONE") {
		throw new GateFailure(
			"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
			`ROWS_NOT_ESTABLISHED=${String(notEstablished)} — every required correspondence row must be established`,
		)
	}
	const raw = map.get("ROWS_ESTABLISHED")
	if (raw === undefined || raw.length === 0) {
		throw new GateFailure(
			"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
			`receipt for '${gate.gateId}' establishes NO correspondence rows; required ${registered.length} rows: ${registered.join(",")}`,
		)
	}
	const tokens = raw.split(",")
	const seen = new Set<string>()
	for (const token of tokens) {
		if (token.length === 0) {
			throw new GateFailure("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER", "empty row identity in ROWS_ESTABLISHED")
		}
		if (token.includes("=")) {
			throw new GateFailure(
				"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
				`row '${token}' carries a PARTIAL/qualified verdict; only a fully established row may be admitted`,
			)
		}
		if (!registered.includes(token)) {
			throw new GateFailure(
				"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
				`unexpected correspondence row '${token}' (not in the authoritative roster)`,
			)
		}
		if (seen.has(token)) {
			throw new GateFailure("TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER", `duplicate correspondence row '${token}'`)
		}
		seen.add(token)
	}
	const missing = registered.filter((r) => !seen.has(r))
	if (missing.length > 0) {
		throw new GateFailure(
			"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
			`${missing.length} required correspondence row(s) NOT established: ${missing.join(",")} (established ${tokens.length}/${registered.length})`,
		)
	}
	if (tokens.join(",") !== registered.join(",")) {
		throw new GateFailure(
			"TOCA_HANDOFF_CORRESPONDENCE_ROW_ROSTER",
			`ROWS_ESTABLISHED identity sequence does not equal the registered roster`,
		)
	}
	return tokens
}

/** Validate one freshly produced committed-handoff gate receipt against its exact markers. */
export function validateTocaHandoffGateReceipt(
	gate: TocaHandoffExternalGateSpec,
	target: TocaCommittedHandoffTargetSpec,
	text: string,
): string {
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(text)
	} catch (error) {
		throw new GateFailure("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		const key = marker.slice(0, eq)
		const want = marker.slice(eq + 1)
		tocaHandoffRequireExact(map, gate.gateId, key, want)
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) {
			throw new GateFailure(
				"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
				`receipt for '${gate.gateId}' carries forbidden key '${key}'`,
			)
		}
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure(
				"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
				`receipt for '${gate.gateId}' records a failure value: ${key}=${value}`,
			)
		}
	}
	if (gate.gateId === "formal-verify") {
		tocaHandoffRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		tocaHandoffRequireExact(map, gate.gateId, "VERIFIED", String(target.expectedVerified))
		// The receipt's per-row counts must EQUAL the registered roster, in order.
		const rowCounts = (map.get("REQUIRED_ROW_COUNTS") ?? "").split(",")
		if (rowCounts.length !== TOCA_HANDOFF_REQUIRED_ROWS.length) {
			throw new GateFailure(
				"TOCA_HANDOFF_REQUIRED_ROW_ROSTER",
				`REQUIRED_ROW_COUNTS carries ${rowCounts.length} rows; registered roster has ${TOCA_HANDOFF_REQUIRED_ROWS.length}`,
			)
		}
		for (let i = 0; i < TOCA_HANDOFF_REQUIRED_ROWS.length; i += 1) {
			const row = TOCA_HANDOFF_REQUIRED_ROWS[i]!
			const want = `${row.rowId}=${row.declarations.length}/${row.declarations.length}`
			if (rowCounts[i] !== want) {
				throw new GateFailure(
					"TOCA_HANDOFF_REQUIRED_ROW_ROSTER",
					`required row ${row.rowId} reports [${rowCounts[i]}] != registered [${want}]`,
				)
			}
		}
	}
	if (gate.gateId === "correspondence") {
		tocaHandoffRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		// DYNAMIC identity binding: the recorded bridge/config digests must equal
		// the CURRENT subject bytes (a stale receipt cannot pass).
		tocaHandoffRequireExact(map, gate.gateId, "BRIDGE_SHA256", sha256(read(join(ROOT, TOCA_HANDOFF_BRIDGE))))
		tocaHandoffRequireExact(
			map,
			gate.gateId,
			"BRIDGE_CONFIG_SHA256",
			sha256(read(join(ROOT, TOCA_HANDOFF_BRIDGE_CONFIG))),
		)
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C5: the producer's own bytes, the witness
		// typecheck project and a per-invocation nonce are bound as well, so a
		// stale producer/config/subject receipt cannot be replayed.
		tocaHandoffRequireExact(
			map,
			gate.gateId,
			"TYPECHECK_PROJECT_SHA256",
			sha256(read(join(ROOT, TOCA_HANDOFF_TYPECHECK_PROJECT))),
		)
		tocaHandoffRequireExact(map, gate.gateId, "GATE_SHA256", sha256(read(join(ROOT, gate.gate))))
		const nonce = map.get("INVOCATION_NONCE") ?? ""
		if (!/^[0-9a-f]{32}$/.test(nonce)) {
			throw new GateFailure(
				"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
				`receipt for '${gate.gateId}' lacks a well-formed per-invocation INVOCATION_NONCE`,
			)
		}
		// THE P0 ACCEPTANCE AUTHORITY: the COMPLETE required row roster.
		validateTocaHandoffCorrespondenceRoster(gate, map)
	}
	if (gate.gateId === "mutation-campaign") {
		tocaHandoffRequireExact(map, gate.gateId, "MODEL_SHA256", target.modelSha256)
		const ids = (map.get("MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.mutationIds.length || ids.some((id, i) => id !== target.mutationIds[i])) {
			throw new GateFailure(
				"TOCA_HANDOFF_MUTATION_ROSTER",
				`MUTANT_IDS roster does not equal the registered ${target.mutationIds.length}-mutant roster`,
			)
		}
	}
	return sha256(text)
}

export interface TocaHandoffGateExecution {
	readonly gateId: string
	readonly gate: string
	readonly outDir: string
	readonly status: number | null
	readonly receiptPath: string
	readonly receiptSha256: string
	readonly stdoutPath: string
}

export type TocaHandoffGateRunner = (
	gate: TocaHandoffExternalGateSpec,
	outDir: string,
) => TocaGateProcessOutcome

export function executeTocaHandoffExternalGate(
	target: TocaCommittedHandoffTargetSpec,
	gate: TocaHandoffExternalGateSpec,
	outDir: string,
	runner?: TocaHandoffGateRunner,
): TocaHandoffGateExecution {
	if (!existsSync(join(ROOT, gate.gate))) {
		throw new GateFailure(
			"TOCA_HANDOFF_REQUIRED_GATE_MISSING",
			`mandatory external gate '${gate.gateId}' has no producer at ${gate.gate}; outstanding required rows: ${gate.carriesRows.join(",")}`,
		)
	}
	const actual: TocaHandoffGateRunner =
		runner ??
		((g, dir) => {
			const r = run([bunBin(), g.gate], ROOT, { TOCA_EVIDENCE_OUT: dir }, 1_800_000)
			return { status: r.status, signal: r.signal, spawnFailed: r.spawnFailed, out: r.out }
		})
	const outcome = actual(gate, outDir)
	const stdoutPath = join(outDir, `${gate.gateId}.process.log`)
	writeFileSync(stdoutPath, outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) {
		throw new GateFailure(
			"TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	if (outcome.signal !== null) {
		throw new GateFailure(
			"TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' was signalled (${outcome.signal}); a killed child is not a pass`,
		)
	}
	if (outcome.status !== 0) {
		throw new GateFailure(
			"TOCA_HANDOFF_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' exited ${String(outcome.status)}; a child PASS string cannot override a failed exit: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) {
		throw new GateFailure(
			"TOCA_HANDOFF_EXTERNAL_GATE_RECEIPT",
			`gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`,
		)
	}
	const receiptSha256 = validateTocaHandoffGateReceipt(gate, target, read(receiptPath))
	return { gateId: gate.gateId, gate: gate.gate, outDir, status: outcome.status, receiptPath, receiptSha256, stdoutPath }
}

export interface TocaHandoffQualificationSummary {
	readonly modelSha: string
	readonly verified: number
	readonly identityLines: string[]
	readonly gateLines: string[]
	readonly gateIds: string[]
	readonly runDir: string
}

function checkTocaHandoffVerification(modelPath: string, expectedVerified: number): number {
	const resp = run(["dafny", "verify", "--verification-time-limit:120", modelPath], ROOT, undefined, 1_800_000)
	const outcome = classifyVerification(resp, read(modelPath))
	if (outcome.kind !== "verified") {
		throw new GateFailure("TOCA_HANDOFF_PROOF_VERIFICATION", `dafny verify not positively verified: ${outcome.kind}`)
	}
	if (outcome.verified !== expectedVerified) {
		throw new GateFailure(
			"TOCA_HANDOFF_PROOF_VERIFICATION",
			`verified=${outcome.verified} != frozen ${expectedVerified}`,
		)
	}
	return outcome.verified
}

export function tocaHandoffScopeSelection(kernelSelector: string | null): RidScopeSelection {
	if (kernelSelector === null) return { run: true, reason: "UNSCOPED_CANONICAL_RUN_INCLUDES_TOCA_HANDOFF_TARGET" }
	return { run: false, reason: `SCOPED_KERNEL_SELECTION_EXCLUDES_TOCA_HANDOFF:${kernelSelector}` }
}

function qualifyTocaCommittedHandoffTarget(runDir: string): TocaHandoffQualificationSummary {
	const target = TOCA_COMMITTED_HANDOFF_TARGET
	const beforeIdentity = tocaHandoffIdentitySnapshot(target)
	const modelPath = join(ROOT, target.model)
	const modelSha = checkRidModelIdentity(modelPath, target.modelSha256, "TOCA_HANDOFF_MODEL_IDENTITY")
	fmt(`  PASS  [TOCA_HANDOFF_MODEL_IDENTITY] sha256=${modelSha}`)
	checkRidNoBypass(read(modelPath), target.forbidTokens)
	fmt("  PASS  [TOCA_HANDOFF_PROOF_AUDIT] static no-bypass scan clean")
	checkRidAudit(modelPath)
	fmt("  PASS  [TOCA_HANDOFF_PROOF_AUDIT] dafny audit clean")
	const verified = checkTocaHandoffVerification(modelPath, target.expectedVerified)
	fmt(`  PASS  [TOCA_HANDOFF_PROOF_VERIFICATION] verified=${verified} (budget 120s)`)
	// Every required external gate id must be REGISTERED (no obligation removal).
	for (const requiredId of target.requiredExternalGateIds) {
		if (!target.externalGates.some((g) => g.gateId === requiredId)) {
			throw new GateFailure(
				"TOCA_HANDOFF_REQUIRED_GATE_MISSING",
				`required external gate '${requiredId}' is not registered on target ${target.targetId}`,
			)
		}
	}
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `TOCA_HANDOFF_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeTocaHandoffExternalGate(target, gate, gateOut)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(
			`TOCA_HANDOFF_EXTERNAL_GATE_${tag}=EXECUTED`,
			`TOCA_HANDOFF_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`,
			`TOCA_HANDOFF_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`,
			`TOCA_HANDOFF_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`,
		)
		fmt(`  PASS  [TOCA_HANDOFF_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	assertTocaHandoffIdentityUnchanged(beforeIdentity, tocaHandoffIdentitySnapshot(target), "canonical committed-handoff gates")
	return { modelSha, verified, identityLines, gateLines, gateIds, runDir }
}

function tocaHandoffRunDirOrFail(): string {
	const raw = (process.env.TOCA_HANDOFF_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk-toca-handoff-run-"))
	try {
		return resolveFreshRidDir(ROOT, "TOCA_HANDOFF_RUN_OUT")
	} catch (error) {
		throw new GateFailure(
			"TOCA_HANDOFF_EVIDENCE_DESTINATION",
			error instanceof Error ? error.message : String(error),
		)
	}
}

function tocaHandoffMain(): number {
	const targetId = ONLY_TARGET!
	writeTocaHandoffReceipt([])
	fmt(`VTK-TOCA committed-handoff qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== TOCA_COMMITTED_HANDOFF_TARGET.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const target = TOCA_COMMITTED_HANDOFF_TARGET
		const runDir = tocaHandoffRunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyTocaCommittedHandoffTarget(runDir)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK_TOCA_HANDOFF_TARGET=REGISTERED",
			`VTK_TOCA_HANDOFF_TARGET_ID=${target.targetId}`,
			`TOCA_HANDOFF_MODE=${ADVERSARIAL ? "adversarial" : "qualify"}`,
			`TOCA_HANDOFF_RUN_DIR=${q.runDir}`,
			`TOCA_HANDOFF_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`TOCA_HANDOFF_MODEL_SHA256=${q.modelSha}`,
			`TOCA_HANDOFF_VERIFIED=${q.verified}`,
			`TOCA_HANDOFF_REQUIRED_ROWS=${TOCA_HANDOFF_REQUIRED_ROWS.map((r) => r.rowId).join(",")}`,
			`TOCA_HANDOFF_MUTATION_IDS=${target.mutationIds.join(",")}`,
			...q.identityLines,
			...q.gateLines,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeTocaHandoffReceipt(out)
		fmt("\nTOCA_HANDOFF_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeTocaHandoffReceipt(out)
		return 1
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-08-C7 W1 — SCOPED COMPOSITE VTK-08 TARGET QUALIFICATION.
//
// `--target vtk-08-completion-admission` dispatches HERE. The target is
// registered in `kernels.ts` (VTK_08_COMPLETION_ADMISSION_TARGET) and is the
// ONLY authority for its required roster. The gate:
//   * binds the frozen C5 model identity byte-exactly and runs the incumbent
//     no-bypass static scan, `dafny audit` and a FRESH `dafny verify` at the
//     frozen verified count;
//   * executes EVERY registered external producer FRESH into the
//     invocation-owned run directory (never a historical transcript), requires
//     a zero exit, requires a fresh receipt and validates it strictly;
//   * validates the witness case roster, the model mutation roster and the
//     production-mapping mutation roster against the REGISTERED identity lists;
//   * checks the bound identity is UNCHANGED after execution.
// Any absent, unexecuted, failed, malformed, duplicate or surviving layer is a
// NON-ZERO qualification. Nothing is optional and nothing has a shortcut.
// ---------------------------------------------------------------------------

const VTK08_RECEIPT_OUT = process.env.VTK08_RECEIPT_OUT ?? ""

function writeVtk08Receipt(lines: string[]): void {
	if (VTK08_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(VTK08_RECEIPT_OUT), { recursive: true })
	writeFileSync(VTK08_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}

export function vtk08IdentityPaths(target: Vtk08TargetSpec): string[] {
	const producers = new Set(target.externalGates.map((g) => g.gate))
	const paths = [...new Set([target.model, ...target.witnessSuites.map((s) => s.suite), ...target.bindingFiles])].sort()
	// A REGISTERED producer that does not exist yet is not silently skipped: the
	// required-layer check refuses it with VTK08_REQUIRED_GATE_MISSING. Every
	// input that DOES exist is bound byte-exactly and checked for drift.
	return paths.filter((p) => !(producers.has(p) && !existsSync(join(ROOT, p))))
}

export function vtk08IdentitySnapshot(target: Vtk08TargetSpec): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const path of vtk08IdentityPaths(target)) {
		const p = join(ROOT, path)
		if (!existsSync(p)) throw new GateFailure("VTK08_IDENTITY_BINDING", `bound input is missing: ${path}`)
		snap[path] = sha256(read(p))
	}
	return snap
}

export function assertVtk08IdentityUnchanged(
	before: Record<string, string>,
	after: Record<string, string>,
	label: string,
): void {
	const changed = Object.keys(before).filter((k) => before[k] !== after[k])
	if (changed.length > 0) {
		throw new GateFailure("VTK08_IDENTITY_DRIFT", `${label}: bound identity changed during execution: ${changed.join(", ")}`)
	}
}

/** Deterministic digest over the registered witness suite bytes (roster binding). */
export function vtk08WitnessRosterDigest(target: Vtk08TargetSpec): string {
	const lines = target.witnessSuites.map((s) => `${s.suite}=${sha256(read(join(ROOT, s.suite)))}`)
	return sha256(lines.join("\n"))
}

function vtk08RequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) {
		throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	}
	if (got !== want) {
		throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}': ${key}=${got} != required ${want}`)
	}
}

/** Registered witness case identity list, in roster order, as one comma string. */
export function vtk08RequiredCaseRoster(target: Vtk08TargetSpec): string[] {
	return target.witnessSuites.flatMap((s) => s.requiredCaseIds)
}

/** Allowed receipt keys per producer (a contradictory marker beside PASS is rejected). */
const VTK08_RECEIPT_KEYS: Record<string, ReadonlySet<string>> = {
	"witness-correspondence": new Set([
		"VTK08C7_WITNESS_CORRESPONDENCE",
		"VTK08C7_MODEL_SHA256",
		"VTK08C7_GATE_SHA256",
		"VTK08C7_WITNESS_ROSTER_DIGEST",
		"VTK08C7_WITNESS_SUITE_COUNTS",
		"VTK08C7_WITNESS_REQUIRED_PASSED",
		"VTK08C7_WITNESS_REQUIRED_FAILED",
		"VTK08C7_WITNESS_TESTS_TOTAL",
		"VTK08C7_WITNESS_TESTS_FAILED",
		"VTK08C7_WITNESS_VITEST_EXIT",
		"VTK08C7_WITNESS_SUBJECT_HEAD",
		"VTK08C7_WITNESS_SUBJECT_TREE",
		"VTK08C7_GATE",
	]),
	"model-mutation": new Set([
		"VTK08C7_MODEL_MUTATION_LAYER",
		"VTK08C7_MODEL_SHA256",
		"VTK08C7_GATE_SHA256",
		"VTK08C7_MODEL_MUTANT_IDS",
		"VTK08C7_MODEL_MUTANTS_KILLED",
		"VTK08C7_MODEL_BASELINE",
		"VTK08C7_MODEL_RESTORED_BASELINE",
		"VTK08C7_DAFNY_VERSION",
		"VTK08C7_MODEL_SUBJECT_HEAD",
		"VTK08C7_MODEL_SUBJECT_TREE",
		"VTK08C7_GATE",
	]),
	"production-mutation": new Set([
		"VTK08C7_PRODUCTION_MUTATION_LAYER",
		"VTK08C7_MODEL_SHA256",
		"VTK08C7_GATE_SHA256",
		"VTK08C7_PRODUCTION_MUTANT_IDS",
		"VTK08C7_PRODUCTION_MUTANTS_KILLED",
		"VTK08C7_PRODUCTION_BASELINE",
		"VTK08C7_PRODUCTION_RESTORED_POSITIVE",
		"VTK08C7_PRODUCTION_SUBJECT_HEAD",
		"VTK08C7_PRODUCTION_SUBJECT_TREE",
		"VTK08C7_PRODUCTION_DETAIL",
		"VTK08C7_PRODUCTION_DETAIL_SHA256",
		"VTK08C7_GATE",
	]),
}

/**
 * ACT-CLINEMM-VTK-08-C8 W2 — the EXACT-SUBJECT BINDING keys each layer must
 * carry. A receipt is admitted only when BOTH the committed HEAD and the tree
 * it observed are well-formed, non-zero and EQUAL to the qualification subject.
 */
const VTK08_SUBJECT_KEYS: Record<string, { head: string; tree: string }> = {
	"witness-correspondence": { head: "VTK08C7_WITNESS_SUBJECT_HEAD", tree: "VTK08C7_WITNESS_SUBJECT_TREE" },
	"model-mutation": { head: "VTK08C7_MODEL_SUBJECT_HEAD", tree: "VTK08C7_MODEL_SUBJECT_TREE" },
	"production-mutation": { head: "VTK08C7_PRODUCTION_SUBJECT_HEAD", tree: "VTK08C7_PRODUCTION_SUBJECT_TREE" },
}

export interface Vtk08SubjectIdentity {
	readonly head: string
	readonly tree: string
}

const VTK08_SHA1 = /^[0-9a-f]{40}$/

/** Reject stale, foreign, zero, malformed or unavailable subject identities. */
export function vtk08ValidateSubjectIdentity(value: string, label: string): string {
	if (!VTK08_SHA1.test(value) || /^0+$/.test(value)) {
		throw new GateFailure("VTK08_SUBJECT_IDENTITY", `${label} is not a usable committed identity: ${value.slice(0, 60)}`)
	}
	return value
}

/**
 * Discover the ACTUAL committed subject of the invocation. Fails closed when Git
 * cannot name the committed HEAD/tree, and when the TRACKED worktree or index is
 * not clean (an unclean subject is not a qualification subject).
 */
export function vtk08SubjectIdentity(): Vtk08SubjectIdentity {
	const head = run(["git", "rev-parse", "HEAD"], ROOT)
	const tree = run(["git", "rev-parse", "HEAD^{tree}"], ROOT)
	if (head.status !== 0 || tree.status !== 0) {
		throw new GateFailure("VTK08_SUBJECT_IDENTITY", "committed subject identity is unavailable (git rev-parse failed)")
	}
	const identity: Vtk08SubjectIdentity = {
		head: vtk08ValidateSubjectIdentity(head.out.trim(), "HEAD"),
		tree: vtk08ValidateSubjectIdentity(tree.out.trim(), "HEAD^{tree}"),
	}
	const tracked = run(["git", "status", "--porcelain", "--untracked-files=no"], ROOT)
	if (tracked.status !== 0) {
		throw new GateFailure("VTK08_SUBJECT_IDENTITY", "tracked worktree state is unavailable (git status failed)")
	}
	const dirty = tracked.out.trim()
	if (dirty.length > 0) {
		throw new GateFailure(
			"VTK08_SUBJECT_DIRTY",
			`tracked worktree/index is not clean at ${identity.head}: ${dirty.split("\n")[0]}`,
		)
	}
	return identity
}

/** The subject must still be the same committed HEAD/tree at every boundary. */
export function assertVtk08SubjectUnchanged(
	before: Vtk08SubjectIdentity,
	label: string,
): Vtk08SubjectIdentity {
	const after = vtk08SubjectIdentity()
	if (after.head !== before.head || after.tree !== before.tree) {
		throw new GateFailure(
			"VTK08_SUBJECT_DRIFT",
			`${label}: subject changed during execution (${before.head}/${before.tree} -> ${after.head}/${after.tree})`,
		)
	}
	return after
}

function currentSubjectHead(): string {
	const r = run(["git", "rev-parse", "HEAD"], ROOT)
	return r.status === 0 ? r.out.trim() : "UNAVAILABLE"
}

/** Strict validation of one freshly produced VTK-08 gate receipt. Returns its sha256. */
export function validateVtk08GateReceipt(
	gate: Vtk08ExternalGateSpec,
	target: Vtk08TargetSpec,
	text: string,
	expectedSubject?: Vtk08SubjectIdentity,
): string {
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(text)
	} catch (error) {
		throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	const allowed = VTK08_RECEIPT_KEYS[gate.gateId]
	if (allowed !== undefined) {
		for (const key of map.keys()) {
			if (!allowed.has(key) && !/^VTK08C7_CASE_[A-Z0-9_]+$/.test(key)) {
				throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries an unexpected key '${key}'`)
			}
		}
	}
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		vtk08RequireExact(map, gate.gateId, marker.slice(0, eq), marker.slice(eq + 1))
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) {
			throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
		}
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records a failure value: ${key}=${value}`)
		}
	}
	// Static identity binding: the producer's own bytes and the frozen model.
	vtk08RequireExact(map, gate.gateId, "VTK08C7_MODEL_SHA256", target.modelSha256)
	vtk08RequireExact(map, gate.gateId, "VTK08C7_GATE_SHA256", sha256(read(join(ROOT, gate.gate))))
	vtk08RequireExact(map, gate.gateId, "VTK08C7_GATE", gate.gate)
	// ACT-CLINEMM-VTK-08-C8 W2 — EXACT-SUBJECT BINDING (not mere recording).
	const subjectKeys = VTK08_SUBJECT_KEYS[gate.gateId]
	if (subjectKeys === undefined) {
		throw new GateFailure("VTK08_SUBJECT_IDENTITY", `gate '${gate.gateId}' has no registered subject-binding keys`)
	}
	if (!map.has(subjectKeys.head) || !map.has(subjectKeys.tree)) {
		throw new GateFailure(
			"VTK08_SUBJECT_IDENTITY",
			`receipt for '${gate.gateId}' lacks its subject identity keys (${subjectKeys.head}, ${subjectKeys.tree})`,
		)
	}
	const observedHead = vtk08ValidateSubjectIdentity(map.get(subjectKeys.head)!, `${gate.gateId} ${subjectKeys.head}`)
	const observedTree = vtk08ValidateSubjectIdentity(map.get(subjectKeys.tree)!, `${gate.gateId} ${subjectKeys.tree}`)
	if (expectedSubject !== undefined) {
		if (observedHead !== expectedSubject.head) {
			throw new GateFailure(
				"VTK08_SUBJECT_MISMATCH",
				`receipt for '${gate.gateId}' observed HEAD ${observedHead} != qualification subject ${expectedSubject.head}`,
			)
		}
		if (observedTree !== expectedSubject.tree) {
			throw new GateFailure(
				"VTK08_SUBJECT_MISMATCH",
				`receipt for '${gate.gateId}' observed TREE ${observedTree} != qualification subject ${expectedSubject.tree}`,
			)
		}
	}
	if (gate.gateId === "witness-correspondence") {
		// DYNAMIC roster binding: the recorded digest must equal the CURRENT bytes.
		vtk08RequireExact(map, gate.gateId, "VTK08C7_WITNESS_ROSTER_DIGEST", vtk08WitnessRosterDigest(target))
		const required = vtk08RequiredCaseRoster(target)
		vtk08RequireExact(map, gate.gateId, "VTK08C7_WITNESS_REQUIRED_PASSED", `${required.length}/${required.length}`)
		vtk08RequireExact(map, gate.gateId, "VTK08C7_WITNESS_REQUIRED_FAILED", "0")
		vtk08RequireExact(map, gate.gateId, "VTK08C7_WITNESS_TESTS_FAILED", "0")
		// ACT-CLINEMM-VTK-08-C8 W2: the runner exit and the executed test total
		// are REQUIRED (not merely allowed) and must cover the required roster.
		vtk08RequireExact(map, gate.gateId, "VTK08C7_WITNESS_VITEST_EXIT", "0")
		if (!map.has("VTK08C7_WITNESS_TESTS_TOTAL")) {
			throw new GateFailure("VTK08_WITNESS_CASE_ROSTER", "witness receipt lacks its executed test total")
		}
		const executedTotal = Number(map.get("VTK08C7_WITNESS_TESTS_TOTAL"))
		if (!Number.isInteger(executedTotal) || executedTotal < required.length) {
			throw new GateFailure(
				"VTK08_WITNESS_CASE_ROSTER",
				`witness executed test total ${map.get("VTK08C7_WITNESS_TESTS_TOTAL")} does not cover the required roster (${required.length})`,
			)
		}
		const counts = (map.get("VTK08C7_WITNESS_SUITE_COUNTS") ?? "").split(",")
		if (counts.length !== target.witnessSuites.length) {
			throw new GateFailure(
				"VTK08_WITNESS_CASE_ROSTER",
				`VTK08C7_WITNESS_SUITE_COUNTS carries ${counts.length} suites; registered roster has ${target.witnessSuites.length}`,
			)
		}
		for (let i = 0; i < target.witnessSuites.length; i += 1) {
			const suite = target.witnessSuites[i]!
			const want = `${suite.suite.split("/").pop()}=${suite.requiredCaseIds.length}/${suite.requiredCaseIds.length}`
			if (counts[i] !== want) {
				throw new GateFailure("VTK08_WITNESS_CASE_ROSTER", `witness suite roster [${counts[i]}] != registered [${want}]`)
			}
			for (const id of suite.requiredCaseIds) {
				const key = `VTK08C7_CASE_${id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
				vtk08RequireExact(map, gate.gateId, key, "PASS")
			}
		}
	}
	if (gate.gateId === "model-mutation") {
		const ids = (map.get("VTK08C7_MODEL_MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.modelMutantIds.length || ids.some((id, i) => id !== target.modelMutantIds[i])) {
			throw new GateFailure("VTK08_MODEL_MUTATION_ROSTER", "model mutant id roster does not equal the registered roster")
		}
		vtk08RequireExact(map, gate.gateId, "VTK08C7_DAFNY_VERSION", target.dafnyVersion)
	}
	if (gate.gateId === "production-mutation") {
		const ids = (map.get("VTK08C7_PRODUCTION_MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.productionMutantIds.length || ids.some((id, i) => id !== target.productionMutantIds[i])) {
			throw new GateFailure("VTK08_PRODUCTION_MUTATION_ROSTER", "production mutant id roster does not equal the registered roster")
		}
		// ACT-CLINEMM-VTK-08-C8 W2: every required variant killed, baseline and
		// restored positive, and a bound per-variant detail digest. A partial
		// roster or an unbound aggregate can no longer satisfy this layer.
		vtk08RequireExact(
			map,
			gate.gateId,
			"VTK08C7_PRODUCTION_MUTANTS_KILLED",
			`${target.productionMutantIds.length}/${target.productionMutantIds.length}`,
		)
		vtk08RequireExact(map, gate.gateId, "VTK08C7_PRODUCTION_BASELINE", "PASS")
		const detailName = map.get("VTK08C7_PRODUCTION_DETAIL") ?? ""
		if (detailName !== "production-mutants-detail.txt") {
			throw new GateFailure(
				"VTK08_EXTERNAL_GATE_RECEIPT",
				`production-mutation detail artefact '${detailName}' is not the registered per-variant detail`,
			)
		}
		const detailSha = map.get("VTK08C7_PRODUCTION_DETAIL_SHA256") ?? ""
		if (!/^[0-9a-f]{64}$/.test(detailSha)) {
			throw new GateFailure(
				"VTK08_EXTERNAL_GATE_RECEIPT",
				"production-mutation receipt carries no valid per-variant detail digest",
			)
		}
	}
	return sha256(text)
}

/** The REGISTERED production-mutation per-variant detail filename. */
const VTK08_PRODUCTION_DETAIL_FILENAME = "production-mutants-detail.txt"

/**
 * ACT-CLINEMM-VTK-08-C8-C1 (K06) — the production-mutation receipt digest is only
 * credible when it equals the SHA-256 of the ACTUAL detail bytes this invocation
 * stored. The artefact is resolved from the REGISTERED fixed filename under the
 * invocation-owned output directory (never from a receipt-supplied path), must be
 * an existing regular readable file that does not resolve outside that directory,
 * and is hashed as RAW BYTES with no newline or whitespace normalisation. A
 * well-formed but incorrect digest is REFUSED: the digest is content integrity,
 * never a substitute for the producer execution and semantic mutation oracle.
 */
function vtk08VerifyProductionDetailIntegrity(outDir: string, receiptText: string): string {
	const map = parseRidReceiptStrict(receiptText)
	const expected = map.get("VTK08C7_PRODUCTION_DETAIL_SHA256") ?? ""
	if (!/^[0-9a-f]{64}$/.test(expected)) {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation receipt carries no valid per-variant detail digest: '${expected.slice(0, 80)}'`,
		)
	}
	const detailPath = join(outDir, VTK08_PRODUCTION_DETAIL_FILENAME)
	let stat: ReturnType<typeof lstatSync>
	try {
		stat = lstatSync(detailPath)
	} catch {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation detail artefact is absent at ${detailPath}`,
		)
	}
	if (!stat.isFile()) {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation detail artefact at ${detailPath} is not a regular file (symlink=${String(stat.isSymbolicLink())}, directory=${String(stat.isDirectory())})`,
		)
	}
	// A regular file that still resolves OUTSIDE the invocation-owned directory is
	// an unexpected alias: refuse it rather than follow it.
	let realDir: string
	let realDetail: string
	try {
		realDir = realpathSync(outDir)
		realDetail = realpathSync(detailPath)
	} catch {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation detail artefact at ${detailPath} cannot be resolved`,
		)
	}
	if (!realDetail.startsWith(`${realDir}${sep}`)) {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation detail artefact ${realDetail} resolves outside the invocation-owned output directory ${realDir}`,
		)
	}
	let bytes: Buffer
	try {
		bytes = readFileSync(detailPath)
	} catch (error) {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation detail artefact at ${detailPath} is unreadable: ${error instanceof Error ? error.message : String(error)}`,
		)
	}
	if (bytes.length === 0) {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation detail artefact at ${detailPath} is empty`,
		)
	}
	const actual = createHash("sha256").update(bytes).digest("hex")
	if (actual !== expected) {
		throw new GateFailure(
			"VTK08_PRODUCTION_DETAIL_INTEGRITY",
			`production-mutation receipt detail digest ${expected} != SHA-256 of the actual detail bytes ${actual}`,
		)
	}
	return actual
}

export interface Vtk08GateExecution {
	readonly gateId: string
	readonly gate: string
	readonly outDir: string
	readonly status: number | null
	readonly receiptPath: string
	readonly receiptSha256: string
	readonly stdoutPath: string
}

export type Vtk08GateRunner = (gate: Vtk08ExternalGateSpec, outDir: string) => ToolResponse

/**
 * Execute ONE registered VTK-08 producer FRESH into `outDir`. An absent producer
 * is a fail-closed REQUIRED_GATE_MISSING refusal naming the unestablished layer
 * (never a silent skip); a signalled or non-zero child is never a pass, whatever
 * its stdout claims; and a zero exit without a valid receipt fails.
 */
export function executeVtk08ExternalGate(
	target: Vtk08TargetSpec,
	gate: Vtk08ExternalGateSpec,
	outDir: string,
	runner?: Vtk08GateRunner,
	expectedSubject?: Vtk08SubjectIdentity,
): Vtk08GateExecution {
	if (!existsSync(join(ROOT, gate.gate))) {
		throw new GateFailure(
			"VTK08_REQUIRED_GATE_MISSING",
			`required VTK-08 layer '${gate.gateId}' has no producer at ${gate.gate}`,
		)
	}
	const actual: Vtk08GateRunner =
		runner ??
		((g, dir) =>
			run(
				[bunBin(), g.gate],
				ROOT,
				{
					[g.evidenceEnv]: dir,
					// The producer independently OBSERVES the committed subject and
					// refuses when its own observation differs from this expectation.
					...(expectedSubject === undefined
						? {}
						: {
								VTK08_EXPECTED_SUBJECT_HEAD: expectedSubject.head,
								VTK08_EXPECTED_SUBJECT_TREE: expectedSubject.tree,
							}),
				},
				1_800_000,
			))
	const outcome = actual(gate, outDir)
	const stdoutPath = join(outDir, `${gate.gateId}.process.log`)
	writeFileSync(stdoutPath, outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) {
		throw new GateFailure("VTK08_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`)
	}
	if (outcome.signal !== null) {
		throw new GateFailure("VTK08_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' was signalled (${outcome.signal}); a killed child is not a pass`)
	}
	if (outcome.status !== 0) {
		throw new GateFailure(
			"VTK08_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' exited ${String(outcome.status)}; a child PASS string cannot override a failed exit: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) {
		throw new GateFailure("VTK08_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`)
	}
	const receiptText = read(receiptPath)
	const receiptSha256 = validateVtk08GateReceipt(gate, target, receiptText, expectedSubject)
	// ACT-CLINEMM-VTK-08-C8-C1 (K06): AFTER the child exited zero and its receipt was
	// validated, the production-mutation layer's detail binding is RECOMPUTED from
	// the artefact bytes this invocation stored. The receipt's digest is content
	// integrity, not a substitute for the execution and semantic mutation oracle.
	if (gate.gateId === "production-mutation") {
		vtk08VerifyProductionDetailIntegrity(outDir, receiptText)
	}
	if (expectedSubject !== undefined) {
		assertVtk08SubjectUnchanged(expectedSubject, `layer '${gate.gateId}'`)
	}
	return { gateId: gate.gateId, gate: gate.gate, outDir, status: outcome.status, receiptPath, receiptSha256, stdoutPath }
}

export interface Vtk08QualificationSummary {
	readonly modelSha: string
	readonly verified: number
	readonly identityLines: string[]
	readonly gateLines: string[]
	readonly gateIds: string[]
	readonly runDir: string
	readonly subjectHead: string
	readonly subjectTree: string
}

function vtk08CheckVerification(modelPath: string, expectedVerified: number): number {
	const resp = run(["dafny", "verify", "--verification-time-limit:120", modelPath], ROOT, undefined, 1_800_000)
	const outcome = classifyVerification(resp, read(modelPath))
	if (outcome.kind !== "verified") {
		throw new GateFailure("VTK08_PROOF_VERIFICATION", `dafny verify not positively verified: ${outcome.kind}`)
	}
	if (outcome.verified !== expectedVerified) {
		throw new GateFailure("VTK08_PROOF_VERIFICATION", `verified=${outcome.verified} != frozen ${expectedVerified}`)
	}
	return outcome.verified
}

function vtk08RunDirOrFail(): string {
	const raw = (process.env.VTK08_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk08-gate-run-"))
	try {
		return resolveFreshRidDir(ROOT, "VTK08_RUN_OUT")
	} catch (error) {
		throw new GateFailure("VTK08_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error))
	}
}

function qualifyVtk08Target(runDir: string): Vtk08QualificationSummary {
	const target = VTK_08_COMPLETION_ADMISSION_TARGET
	// ACT-CLINEMM-VTK-08-C8 W2: the qualification subject is the ACTUAL committed
	// HEAD/tree of this invocation, discovered before any layer runs. An unknown
	// or unclean subject is refused; the same identity is required of every
	// fresh producer and re-asserted at every boundary.
	const subject = vtk08SubjectIdentity()
	fmt(`  PASS  [VTK08_SUBJECT_IDENTITY] head=${subject.head} tree=${subject.tree}`)
	const beforeIdentity = vtk08IdentitySnapshot(target)
	const modelPath = join(ROOT, target.model)
	const modelSha = checkRidModelIdentity(modelPath, target.modelSha256, "VTK08_MODEL_IDENTITY")
	fmt(`  PASS  [VTK08_MODEL_IDENTITY] sha256=${modelSha}`)
	checkRidNoBypass(read(modelPath), target.forbidTokens)
	fmt("  PASS  [VTK08_PROOF_AUDIT] static no-bypass scan clean")
	checkRidAudit(modelPath)
	fmt("  PASS  [VTK08_PROOF_AUDIT] dafny audit clean")
	const verified = vtk08CheckVerification(modelPath, target.expectedVerified)
	fmt(`  PASS  [VTK08_PROOF_VERIFICATION] verified=${verified} (budget 120s)`)
	// Every required layer must be REGISTERED: no obligation can be removed.
	for (const requiredId of target.requiredExternalGateIds) {
		if (!target.externalGates.some((g) => g.gateId === requiredId)) {
			throw new GateFailure(
				"VTK08_REQUIRED_GATE_MISSING",
				`required VTK-08 layer '${requiredId}' is not registered on target ${target.targetId}`,
			)
		}
	}
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `VTK08_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeVtk08ExternalGate(target, gate, gateOut, undefined, subject)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(
			`VTK08_EXTERNAL_GATE_${tag}=EXECUTED`,
			`VTK08_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`,
			`VTK08_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`,
			`VTK08_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`,
		)
		fmt(`  PASS  [VTK08_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	assertVtk08IdentityUnchanged(beforeIdentity, vtk08IdentitySnapshot(target), "canonical VTK-08 layers")
	// The subject every layer was bound to must STILL be the committed subject
	// immediately before the verdict is returned.
	assertVtk08SubjectUnchanged(subject, "canonical VTK-08 closure")
	return {
		modelSha,
		verified,
		identityLines,
		gateLines,
		gateIds,
		runDir,
		subjectHead: subject.head,
		subjectTree: subject.tree,
	}
}

/**
 * ACT-CLINEMM-VTK-08-C7 W1 — the scoped `--target vtk-08-completion-admission`
 * entry. Registration is reported separately from the qualification verdict:
 * a registered target that cannot establish its mandatory roster exits NON-ZERO
 * with the exact rejection boundary.
 */
function vtk08Main(): number {
	const targetId = ONLY_TARGET!
	writeVtk08Receipt([])
	fmt(`VTK-08 completion-admission target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== VTK_08_COMPLETION_ADMISSION_TARGET.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const target = VTK_08_COMPLETION_ADMISSION_TARGET
		const runDir = vtk08RunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyVtk08Target(runDir)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK08_TARGET=REGISTERED",
			`VTK08_TARGET_ID=${target.targetId}`,
			`VTK08_RUN_DIR=${q.runDir}`,
			`VTK08_SUBJECT_HEAD=${q.subjectHead}`,
			`VTK08_SUBJECT_TREE=${q.subjectTree}`,
			`VTK08_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`VTK08_MODEL_SHA256=${q.modelSha}`,
			`VTK08_VERIFIED=${q.verified}`,
			`VTK08_DAFNY_VERSION=${target.dafnyVersion}`,
			`VTK08_WITNESS_ROSTER_DIGEST=${vtk08WitnessRosterDigest(target)}`,
			`VTK08_REQUIRED_CASES=${vtk08RequiredCaseRoster(target).join(",")}`,
			`VTK08_MODEL_MUTANT_IDS=${target.modelMutantIds.join(",")}`,
			`VTK08_PRODUCTION_MUTANT_IDS=${target.productionMutantIds.join(",")}`,
			...q.identityLines,
			...q.gateLines,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeVtk08Receipt(out)
		fmt("\nVTK08_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push(
			"VTK08_TARGET=REGISTERED",
			"VTK_CANONICAL_QUALIFICATION=FAIL",
			`FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`,
		)
		writeVtk08Receipt(out)
		fmt("\nVTK08_QUALIFICATION_VERDICT=FAIL")
		return 1
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-09-C1-PUBLICATION-FENCING-CANONICAL-QUALIFICATION-01
// Scoped `--target vtk-09-publication-fencing` qualification. Additive: it reuses
// the incumbent generic VTK-08 machinery (subject binding, identity snapshot,
// model identity, no-bypass, dafny audit, fresh verify) and adds its OWN fresh
// external producers + strict receipt validation. VTK-08 behaviour is untouched.
// ---------------------------------------------------------------------------

const VTK09_RECEIPT_OUT = process.env.VTK09_RECEIPT_OUT ?? ""
function writeVtk09Receipt(lines: string[]): void {
	if (VTK09_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(VTK09_RECEIPT_OUT), { recursive: true })
	writeFileSync(VTK09_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}
const VTK09_SUBJECT_KEYS: Record<string, { head: string; tree: string }> = {
	correspondence: { head: "VTK09C1_SUBJECT_HEAD", tree: "VTK09C1_SUBJECT_TREE" },
	"model-mutation": { head: "VTK09C1_MODEL_SUBJECT_HEAD", tree: "VTK09C1_MODEL_SUBJECT_TREE" },
	"production-mutation": { head: "VTK09C1_PRODUCTION_SUBJECT_HEAD", tree: "VTK09C1_PRODUCTION_SUBJECT_TREE" },
}
const VTK09_RECEIPT_KEYS: Record<string, ReadonlySet<string>> = {
	correspondence: new Set([
		"VTK09C1_MODEL_SHA256","VTK09C1_GATE_SHA256","VTK09C1_GATE","VTK09C1_WITNESS_ROSTER_DIGEST",
		"VTK09C1_WITNESS_VITEST_EXIT","VTK09C1_WITNESS_SUITE_COUNTS","VTK09C1_WITNESS_REQUIRED_PASSED",
		"VTK09C1_WITNESS_REQUIRED_FAILED","VTK09C1_WITNESS_TESTS_TOTAL","VTK09C1_WITNESS_TESTS_FAILED",
		"VTK09C1_CARTESIAN_ROWS","VTK09C1_CARTESIAN_UNIQUE","VTK09C1_CARTESIAN_MATCHED",
		"VTK09C1_EMPTY_INIT_ROWS","VTK09C1_INVALIDATE_SEED_ROWS","VTK09C1_READ_FENCE_ROWS","VTK09C1_TRACE_ROWS",
		"VTK09C1_POST_STATE_MATCHED","VTK09C1_NEGATIVE_CONTROL","VTK09C1_SUBJECT_HEAD","VTK09C1_SUBJECT_TREE",
		"VTK09C2_LIFECYCLE_ROWS","VTK09C2_LIFECYCLE_UNIQUE","VTK09C2_LIFECYCLE_MATCHED","VTK09C2_LIFECYCLE_NEGATIVE_CONTROL",
		"VTK09C1_CORRESPONDENCE",
	]),
	"model-mutation": new Set([
		"VTK09C1_MODEL_SHA256","VTK09C1_GATE_SHA256","VTK09C1_GATE","VTK09C1_DAFNY_VERSION",
		"VTK09C1_MODEL_MUTANT_IDS","VTK09C1_MODEL_MUTANTS_KILLED","VTK09C1_MODEL_BASELINE",
		"VTK09C1_MODEL_RESTORED_BASELINE","VTK09C1_MODEL_SUBJECT_HEAD","VTK09C1_MODEL_SUBJECT_TREE",
		"VTK09C1_MODEL_MUTATION_LAYER",
	]),
	"production-mutation": new Set([
		"VTK09C1_MODEL_SHA256","VTK09C1_GATE_SHA256","VTK09C1_GATE","VTK09C1_PRODUCTION_MUTANT_IDS",
		"VTK09C1_PRODUCTION_MUTANTS_KILLED","VTK09C1_PRODUCTION_BASELINE","VTK09C1_PRODUCTION_RESTORED_POSITIVE",
		"VTK09C1_PRODUCTION_SUBJECT_HEAD","VTK09C1_PRODUCTION_SUBJECT_TREE","VTK09C1_PRODUCTION_DETAIL",
		"VTK09C1_PRODUCTION_DETAIL_SHA256","VTK09C1_PRODUCTION_MUTATION_LAYER",
	]),
}
function vtk09RequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	if (got !== want) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}': ${key}=${got} != required ${want}`)
}
export function validateVtk09GateReceipt(gate: Vtk08ExternalGateSpec, target: Vtk08TargetSpec, text: string, expectedSubject?: Vtk08SubjectIdentity): string {
	let map: Map<string, string>
	try { map = parseRidReceiptStrict(text) } catch (error) {
		throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	const allowed = VTK09_RECEIPT_KEYS[gate.gateId]
	if (allowed === undefined) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' has no receipt key registry`)
	for (const key of map.keys()) {
		if (!allowed.has(key) && !/^VTK09(?:C1|C2)_CASE_[A-Z0-9_]+$/.test(key)) {
			throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries unexpected key '${key}'`)
		}
	}
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `malformed marker: ${marker}`)
		vtk09RequireExact(map, gate.gateId, marker.slice(0, eq), marker.slice(eq + 1))
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records failure: ${key}=${value}`)
	}
	vtk09RequireExact(map, gate.gateId, "VTK09C1_MODEL_SHA256", target.modelSha256)
	vtk09RequireExact(map, gate.gateId, "VTK09C1_GATE_SHA256", sha256(read(join(ROOT, gate.gate))))
	vtk09RequireExact(map, gate.gateId, "VTK09C1_GATE", gate.gate)
	const sk = VTK09_SUBJECT_KEYS[gate.gateId]
	if (sk === undefined) throw new GateFailure("VTK09_SUBJECT_IDENTITY", `gate '${gate.gateId}' has no subject keys`)
	if (!map.has(sk.head) || !map.has(sk.tree)) throw new GateFailure("VTK09_SUBJECT_IDENTITY", `receipt for '${gate.gateId}' lacks subject keys`)
	const observedHead = vtk08ValidateSubjectIdentity(map.get(sk.head)!, `${gate.gateId} ${sk.head}`)
	const observedTree = vtk08ValidateSubjectIdentity(map.get(sk.tree)!, `${gate.gateId} ${sk.tree}`)
	if (expectedSubject !== undefined) {
		if (observedHead !== expectedSubject.head) throw new GateFailure("VTK09_SUBJECT_MISMATCH", `receipt '${gate.gateId}' HEAD ${observedHead} != subject ${expectedSubject.head}`)
		if (observedTree !== expectedSubject.tree) throw new GateFailure("VTK09_SUBJECT_MISMATCH", `receipt '${gate.gateId}' TREE ${observedTree} != subject ${expectedSubject.tree}`)
	}
	if (gate.gateId === "correspondence") {
		vtk09RequireExact(map, gate.gateId, "VTK09C1_WITNESS_ROSTER_DIGEST", vtk08WitnessRosterDigest(target))
		const req = vtk08RequiredCaseRoster(target)
		vtk09RequireExact(map, gate.gateId, "VTK09C1_WITNESS_REQUIRED_PASSED", `${req.length}/${req.length}`)
		vtk09RequireExact(map, gate.gateId, "VTK09C1_WITNESS_REQUIRED_FAILED", "0")
		vtk09RequireExact(map, gate.gateId, "VTK09C1_WITNESS_VITEST_EXIT", "0")
		vtk09RequireExact(map, gate.gateId, "VTK09C1_POST_STATE_MATCHED", "YES")
		vtk09RequireExact(map, gate.gateId, "VTK09C1_NEGATIVE_CONTROL", "REJECTED")
		for (const id of req) {
			const key = `${id.startsWith("VTK09C2-") ? "VTK09C2_CASE_" : "VTK09C1_CASE_"}${id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
			vtk09RequireExact(map, gate.gateId, key, "PASS")
		}
	}
	if (gate.gateId === "model-mutation") {
		const ids = (map.get("VTK09C1_MODEL_MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.modelMutantIds.length || ids.some((id, i) => id !== target.modelMutantIds[i])) {
			throw new GateFailure("VTK09_MODEL_MUTATION_ROSTER", "model mutant roster != registered roster")
		}
		vtk09RequireExact(map, gate.gateId, "VTK09C1_DAFNY_VERSION", target.dafnyVersion)
		vtk09RequireExact(map, gate.gateId, "VTK09C1_MODEL_MUTANTS_KILLED", `${target.modelMutantIds.length}/${target.modelMutantIds.length}`)
	}
	if (gate.gateId === "production-mutation") {
		const ids = (map.get("VTK09C1_PRODUCTION_MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.productionMutantIds.length || ids.some((id, i) => id !== target.productionMutantIds[i])) {
			throw new GateFailure("VTK09_PRODUCTION_MUTATION_ROSTER", "production mutant roster != registered roster")
		}
		vtk09RequireExact(map, gate.gateId, "VTK09C1_PRODUCTION_MUTANTS_KILLED", `${target.productionMutantIds.length}/${target.productionMutantIds.length}`)
		if ((map.get("VTK09C1_PRODUCTION_DETAIL") ?? "") !== "production-mutants-detail.txt") throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", "production detail artefact mismatch")
		const dsha = map.get("VTK09C1_PRODUCTION_DETAIL_SHA256") ?? ""
		if (!/^[0-9a-f]{64}$/.test(dsha)) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", "production detail digest malformed")
	}
	return sha256(text)
}
export function executeVtk09ExternalGate(target: Vtk08TargetSpec, gate: Vtk08ExternalGateSpec, outDir: string, expectedSubject?: Vtk08SubjectIdentity): { gateId: string; status: number; receiptSha256: string; outDir: string } {
	if (!existsSync(join(ROOT, gate.gate))) throw new GateFailure("VTK09_REQUIRED_GATE_MISSING", `required VTK-09 layer '${gate.gateId}' has no producer at ${gate.gate}`)
	const r = run([bunBin(), gate.gate], ROOT, { [gate.evidenceEnv]: outDir, ...(expectedSubject === undefined ? {} : { VTK09_EXPECTED_SUBJECT_HEAD: expectedSubject.head, VTK09_EXPECTED_SUBJECT_TREE: expectedSubject.tree }) }, 1_800_000)
	writeFileSync(join(outDir, `${gate.gateId}.process.log`), r.out, "utf8")
	if (r.spawnFailed) throw new GateFailure("VTK09_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not spawn`)
	if (r.signal !== null) throw new GateFailure("VTK09_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' signalled (${r.signal})`)
	if (!processSucceeded(r)) throw new GateFailure("VTK09_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' exited ${String(r.status)}: ${r.out.slice(-400)}`)
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) throw new GateFailure("VTK09_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' wrote no fresh receipt`)
	const receiptText = read(receiptPath)
	const receiptSha256 = validateVtk09GateReceipt(gate, target, receiptText, expectedSubject)
	if (gate.gateId === "production-mutation") {
		vtk09VerifyProductionDetail(outDir, receiptText, target)
	}
	if (expectedSubject !== undefined) assertVtk08SubjectUnchanged(expectedSubject, `layer '${gate.gateId}'`)
	return { gateId: gate.gateId, status: r.status, receiptSha256, outDir }
}
/**
 * ACT-CLINEMM-VTK-09-C2-SUPERSEDED-IDENTITY-CONSERVATION-01 — bounded
 * production-detail integrity correction (P1).
 *
 * ACT-CLINEMM-VTK-09-C2-C1-QUALIFICATION-INTEGRITY-CLOSURE-01 (I01) — the
 * detail validator is now an EXACT, FAIL-CLOSED SCHEMA bound to the registered
 * mutant specs, not a permissive last-write-wins scan. The C2 form accepted a
 * correctly hashed detail whose EXIT was non-numeric ("EXIT=", "EXIT=abc"),
 * whose duplicated scalar/field rows OVERWROTE earlier values, and whose
 * designated witness was only checked against the detail's OWN FAILED_CASES.
 * Every expectation below is derived from the INDEPENDENTLY REGISTERED target
 * metadata (`VTK09_PRODUCTION_MUTANT_SPECS` + the registered witness roster),
 * never from the untrusted receipt or detail itself:
 *
 *   - fixed registered filename under the invocation-owned output directory,
 *     regular file, realpath containment, raw-byte SHA-256 equality (incumbent
 *     VTK-08 discipline, preserved verbatim);
 *   - every non-empty line is either a `VARIANT <ID> <FIELD>=<value>` row of a
 *     REGISTERED mutant or one of the exact registered scalar rows — an
 *     unrecognised line is refused, never skipped;
 *   - every field/scalar appears EXACTLY ONCE (a duplicate is refused, never
 *     overwritten), each mutant has exactly ONE contiguous block, and the id
 *     set equals the registered roster (no missing, extra or duplicate ids);
 *   - FILE equals the registered production file of that mutant, DESIGNATED_CASE
 *     equals its registered designated witness, FAILED_CASES is a duplicate-free
 *     subset of the registered witness roster containing that designated witness;
 *   - mandatory numeric fields use a CANONICAL integer grammar (`0` or
 *     `[1-9][0-9]*`) and a verified domain: a mutant EXIT must be the semantic
 *     test-failure exit of the real runner (vitest exits `1` when tests fail —
 *     the producer distinguishes spawn failure, signal termination and timeout
 *     explicitly, so no other value is evidence of a kill);
 *   - VERDICT is KILLED, MUTANT_SHA256 is a 64-hex digest, DEFECT non-empty;
 *   - the baseline and restored-positive rows are clean (`EXIT=0`, `FAILED=0`)
 *     with `TOTAL` equal to the registered witness-case cardinality.
 */
export function vtk09VerifyProductionDetail(outDir: string, receiptText: string, target: Vtk08TargetSpec): void {
	const FILENAME = "production-mutants-detail.txt"
	/** Canonical integer grammar: no sign, no whitespace, no leading zeros. */
	const CANONICAL_INT = /^(?:0|[1-9][0-9]*)$/
	/** The semantic test-failure exit of the real runner (vitest exits 1 on failure). */
	const SEMANTIC_FAILURE_EXIT = "1"
	const MANDATORY_FIELDS = ["FILE", "DEFECT", "MUTANT_SHA256", "DESIGNATED_CASE", "FAILED_CASES", "EXIT", "VERDICT"] as const
	const SCALAR_KEYS = ["BASELINE_EXIT", "BASELINE_FAILED", "BASELINE_TOTAL", "RESTORED_EXIT", "RESTORED_FAILED", "RESTORED_TOTAL"] as const
	const claimed = /^VTK09C1_PRODUCTION_DETAIL_SHA256=([0-9a-f]{64})$/m.exec(receiptText)?.[1]
	if (claimed === undefined) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", "production detail digest key absent from the receipt")
	const detailPath = join(outDir, FILENAME)
	let stat: ReturnType<typeof lstatSync>
	try { stat = lstatSync(detailPath) } catch { throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `production detail artefact is absent at ${detailPath}`) }
	if (!stat.isFile()) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `production detail artefact at ${detailPath} is not a regular file`)
	let realDir: string
	let realDetail: string
	try { realDir = realpathSync(outDir); realDetail = realpathSync(detailPath) } catch { throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", "production detail artefact cannot be resolved") }
	if (!realDetail.startsWith(`${realDir}${sep}`)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `production detail artefact ${realDetail} resolves outside ${realDir}`)
	const bytes = readFileSync(detailPath)
	if (bytes.length === 0) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", "production detail artefact is empty")
	const actual = createHash("sha256").update(bytes).digest("hex")
	if (actual !== claimed) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `production detail digest ${claimed} != SHA-256 of the actual detail bytes ${actual}`)
	// ---- expectations derived from the REGISTERED target metadata -----------
	const specs = new Map(VTK09_PRODUCTION_MUTANT_SPECS.map((s) => [s.id, s]))
	const roster = vtk08RequiredCaseRoster(target)
	const registeredCases = new Set(roster)
	if (roster.length === 0) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", "registered witness roster is empty")
	const registered = new Set(target.productionMutantIds)
	if (registered.size !== target.productionMutantIds.length) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", "registered production mutant roster carries duplicate ids")
	for (const id of registered) {
		const spec = specs.get(id)
		if (spec === undefined) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `registered mutant ${id} has no declarative spec`)
		if (!registeredCases.has(spec.designatedCase)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `registered mutant ${id} names an unregistered designated witness ${spec.designatedCase}`)
		if (spec.suite !== undefined && !target.witnessSuites.some((s) => s.suite === spec.suite && s.requiredCaseIds.includes(spec.designatedCase))) {
			throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `registered mutant ${id} designates a witness outside its registered suite`)
		}
	}
	// ---- exact line grammar + exactly-once population ------------------------
	const lines = bytes.toString("utf8").split("\n")
	const rows = new Map<string, Map<string, string>>()
	const scalars = new Map<string, string>()
	const order: string[] = []
	const closedBlocks = new Set<string>()
	for (const line of lines) {
		if (line.length === 0) continue
		const variant = /^VARIANT ([A-Za-z0-9_]+) ([A-Z0-9_]+)=(.*)$/.exec(line)
		if (variant !== null) {
			const [, id, field, value] = variant
			if (id === undefined || field === undefined || value === undefined) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `unrecognised detail line: ${line.slice(0, 80)}`)
			if (!(MANDATORY_FIELDS as readonly string[]).includes(field)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for ${id} carries an unknown field ${field}`)
			if (value.length === 0) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for ${id} carries an empty ${field}`)
			let row = rows.get(id)
			if (row === undefined) {
				row = new Map<string, string>()
				rows.set(id, row)
				order.push(id)
			} else if (order[order.length - 1] !== id) {
				throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail carries a non-contiguous/duplicate VARIANT block for mutant ${id}`)
			}
			if (row.has(field)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} carries a duplicate ${field}`)
			row.set(field, value)
			if (row.size === MANDATORY_FIELDS.length) closedBlocks.add(id)
			continue
		}
		const scalar = /^([A-Z_]+)=(.*)$/.exec(line)
		if (scalar === null || scalar[1] === undefined || scalar[2] === undefined) {
			throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `unrecognised detail line: ${line.slice(0, 80)}`)
		}
		const [, key, value] = scalar
		if (!(SCALAR_KEYS as readonly string[]).includes(key)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail carries an unknown scalar row ${key}`)
		if (scalars.has(key)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail carries a duplicate scalar row ${key}`)
		if (value.length === 0) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail scalar row ${key} is empty`)
		scalars.set(key, value)
	}
	for (const id of rows.keys()) {
		if (!registered.has(id)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail carries an unregistered/extra VARIANT row ${id}`)
	}

	// ---- per-mutant semantic contract ---------------------------------------
	for (const id of target.productionMutantIds) {
		const spec = specs.get(id)!
		const row = rows.get(id)
		if (row === undefined) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail lacks a VARIANT row for registered mutant ${id}`)
		if (!closedBlocks.has(id)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail VARIANT block for mutant ${id} is incomplete`)
		for (const field of MANDATORY_FIELDS) {
			if (!row.has(field)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} lacks ${field}`)
		}
		if (row.get("FILE") !== spec.file) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} names file ${String(row.get("FILE"))} != registered ${spec.file}`)
		if (!/^[0-9a-f]{64}$/.test(row.get("MUTANT_SHA256") ?? "")) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} carries a malformed MUTANT_SHA256`)
		if (row.get("VERDICT") !== "KILLED") throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} verdict ${String(row.get("VERDICT"))} != KILLED`)
		const exitText = row.get("EXIT") ?? ""
		if (!CANONICAL_INT.test(exitText)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} records a malformed EXIT '${exitText.slice(0, 32)}'`)
		if (exitText !== SEMANTIC_FAILURE_EXIT) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} records EXIT=${exitText}, not the semantic test-failure exit ${SEMANTIC_FAILURE_EXIT}`)
		const designated = row.get("DESIGNATED_CASE") ?? ""
		if (designated !== spec.designatedCase) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} names designated witness ${designated} != registered ${spec.designatedCase}`)
		const failedTokens = (row.get("FAILED_CASES") ?? "").split(",")
		if (failedTokens.some((t) => t.length === 0 || t !== t.trim())) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} carries a malformed FAILED_CASES list`)
		const failed = new Set(failedTokens)
		if (failed.size !== failedTokens.length) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} carries duplicate FAILED_CASES entries`)
		for (const token of failedTokens) {
			if (!registeredCases.has(token)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} names an unregistered failing case ${token}`)
		}
		if (!failed.has(spec.designatedCase)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail row for mutant ${id} designated witness ${spec.designatedCase} is not among the failed cases`)
	}
	// ---- exact clean baseline and restored positive --------------------------
	for (const key of SCALAR_KEYS) {
		if (!scalars.has(key)) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail lacks the mandatory scalar row ${key}`)
		if (!CANONICAL_INT.test(scalars.get(key) ?? "")) throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail scalar row ${key} is not a canonical integer`)
	}
	const expectedTotal = String(roster.length)
	if (scalars.get("BASELINE_EXIT") !== "0" || scalars.get("BASELINE_FAILED") !== "0" || scalars.get("BASELINE_TOTAL") !== expectedTotal) {
		throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail baseline row is not a clean positive (exit=${String(scalars.get("BASELINE_EXIT"))} failed=${String(scalars.get("BASELINE_FAILED"))} total=${String(scalars.get("BASELINE_TOTAL"))} expectedTotal=${expectedTotal})`)
	}
	if (scalars.get("RESTORED_EXIT") !== "0" || scalars.get("RESTORED_FAILED") !== "0" || scalars.get("RESTORED_TOTAL") !== expectedTotal) {
		throw new GateFailure("VTK09_PRODUCTION_DETAIL_INTEGRITY", `detail restored-positive row is not clean (exit=${String(scalars.get("RESTORED_EXIT"))} failed=${String(scalars.get("RESTORED_FAILED"))} total=${String(scalars.get("RESTORED_TOTAL"))} expectedTotal=${expectedTotal})`)
	}}

function vtk09RunDirOrFail(): string {
	const raw = (process.env.VTK09_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk09-gate-run-"))
	try { return resolveFreshRidDir(ROOT, "VTK09_RUN_OUT") } catch (error) { throw new GateFailure("VTK09_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error)) }
}
function qualifyVtk09Target(runDir: string): Vtk08QualificationSummary {
	const target = VTK_09_PUBLICATION_FENCING_TARGET
	const subject = vtk08SubjectIdentity()
	fmt(`  PASS  [VTK09_SUBJECT_IDENTITY] head=${subject.head} tree=${subject.tree}`)
	const beforeIdentity = vtk08IdentitySnapshot(target)
	const modelPath = join(ROOT, target.model)
	const modelSha = checkRidModelIdentity(modelPath, target.modelSha256, "VTK09_MODEL_IDENTITY")
	fmt(`  PASS  [VTK09_MODEL_IDENTITY] sha256=${modelSha}`)
	checkRidNoBypass(read(modelPath), target.forbidTokens)
	fmt("  PASS  [VTK09_PROOF_AUDIT] static no-bypass scan clean")
	checkRidAudit(modelPath)
	fmt("  PASS  [VTK09_PROOF_AUDIT] dafny audit clean")
	const verified = vtk08CheckVerification(modelPath, target.expectedVerified)
	fmt(`  PASS  [VTK09_PROOF_VERIFICATION] verified=${verified}`)
	for (const requiredId of target.requiredExternalGateIds) {
		if (!target.externalGates.some((g) => g.gateId === requiredId)) throw new GateFailure("VTK09_REQUIRED_GATE_MISSING", `required VTK-09 layer '${requiredId}' is not registered`)
	}
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `VTK09_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeVtk09ExternalGate(target, gate, gateOut, subject)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(`VTK09_EXTERNAL_GATE_${tag}=EXECUTED`, `VTK09_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`, `VTK09_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`, `VTK09_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`)
		fmt(`  PASS  [VTK09_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	assertVtk08IdentityUnchanged(beforeIdentity, vtk08IdentitySnapshot(target), "canonical VTK-09 layers")
	assertVtk08SubjectUnchanged(subject, "canonical VTK-09 closure")
	return { modelSha, verified, identityLines, gateLines, gateIds, runDir, subjectHead: subject.head, subjectTree: subject.tree }
}
function vtk09Main(): number {
	const targetId = ONLY_TARGET!
	writeVtk09Receipt([])
	fmt(`VTK-09 publication-fencing target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== VTK_09_PUBLICATION_FENCING_TARGET.targetId) throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		const target = VTK_09_PUBLICATION_FENCING_TARGET
		const runDir = vtk09RunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyVtk09Target(runDir)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK09_TARGET=REGISTERED",
			`VTK09_TARGET_ID=${target.targetId}`,
			`VTK09_RUN_DIR=${q.runDir}`,
			`VTK09_SUBJECT_HEAD=${q.subjectHead}`,
			`VTK09_SUBJECT_TREE=${q.subjectTree}`,
			`VTK09_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`VTK09_MODEL_SHA256=${q.modelSha}`,
			`VTK09_VERIFIED=${q.verified}`,
			`VTK09_DAFNY_VERSION=${target.dafnyVersion}`,
			`VTK09_WITNESS_ROSTER_DIGEST=${vtk08WitnessRosterDigest(target)}`,
			`VTK09_REQUIRED_CASES=${vtk08RequiredCaseRoster(target).join(",")}`,
			`VTK09_MODEL_MUTANT_IDS=${target.modelMutantIds.join(",")}`,
			`VTK09_PRODUCTION_MUTANT_IDS=${target.productionMutantIds.join(",")}`,
			...q.identityLines,
			...q.gateLines,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeVtk09Receipt(out)
		fmt("\nVTK09_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK09_TARGET=REGISTERED", "VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeVtk09Receipt(out)
		fmt("\nVTK09_QUALIFICATION_VERDICT=FAIL")
		return 1
	}
}
// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-AA-01-C3-C4 — SCOPED AUTO-APPROVAL AUTHORITY TARGET
// QUALIFICATION (`--target vtk-aa-01-auto-approval-authority`).
// ---------------------------------------------------------------------------

const AA01_RECEIPT_OUT = process.env.AA01_RECEIPT_OUT ?? ""
function writeAa01Receipt(lines: string[]): void {
	if (AA01_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(AA01_RECEIPT_OUT), { recursive: true })
	writeFileSync(AA01_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}

export function aa01IdentityPaths(target: VtkAaTargetSpec): string[] {
	return [...new Set([target.model, ...target.bindingFiles])].sort()
}

export function aa01IdentitySnapshot(target: VtkAaTargetSpec): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const path of aa01IdentityPaths(target)) {
		const p = join(ROOT, path)
		if (!existsSync(p)) throw new GateFailure("AA01_IDENTITY_BINDING", `bound input is missing: ${path}`)
		snap[path] = sha256(read(p))
	}
	return snap
}

export function assertAa01IdentityUnchanged(before: Record<string, string>, after: Record<string, string>, label: string): void {
	const changed = Object.keys(before).filter((k) => before[k] !== after[k])
	if (changed.length > 0) {
		throw new GateFailure("AA01_IDENTITY_DRIFT", `${label}: bound identity changed during execution: ${changed.join(", ")}`)
	}
}

const AA01_SUBJECT_KEYS: Record<string, { head: string; tree: string }> = {
	"formal-verify": { head: "AA01_SUBJECT_HEAD", tree: "AA01_SUBJECT_TREE" },
	"proof-mutation": { head: "AA01_PROOF_SUBJECT_HEAD", tree: "AA01_PROOF_SUBJECT_TREE" },
	correspondence: { head: "AA01C3C4_SUBJECT_HEAD", tree: "AA01C3C4_SUBJECT_TREE" },
	"production-mutation": { head: "AA01C3C4_PM_SUBJECT_HEAD", tree: "AA01C3C4_PM_SUBJECT_TREE" },
}

function aa01RequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) {
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	}
	if (got !== want) {
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}': ${key}=${got} != required ${want}`)
	}
}

export function aa01RowKey(id: string): string {
	return `AA01C3C4_ROW_${id.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}`
}

export function aa01ProofMutantKey(id: string): string {
	return `AA01_PROOF_MUTANT_${id.toUpperCase()}`
}

const AA01_RECEIPT_KEYS: Record<string, ReadonlySet<string>> = {
	"formal-verify": new Set([
		"AA01_FORMAL_VERIFY", "AA01_GATE", "AA01_GATE_SHA256", "AA01_MODEL_SHA256", "AA01_DAFNY_VERSION",
		"AA01_VERIFY_EXIT", "AA01_VERIFIED", "AA01_ERRORS", "AA01_TIMEOUTS", "AA01_AUDIT_EXIT", "AA01_AUDIT_FINDINGS",
		"AA01_NO_BYPASS_STATIC_SCAN", "AA01_REQUIRED_LEMMAS", "AA01_MISSING_LEMMAS", "AA01_REQUIRED_WITNESSES",
		"AA01_MISSING_WITNESSES", "AA01_LEMMA_COUNT", "AA01_WITNESS_METHOD_COUNT", "AA01_SUBJECT_HEAD", "AA01_SUBJECT_TREE",
	]),
	"proof-mutation": new Set([
		"AA01_PROOF_MUTATION_LAYER", "AA01_PROOF_GATE", "AA01_PROOF_GATE_SHA256", "AA01_PROOF_MODEL_SHA256",
		"AA01_PROOF_DAFNY_VERSION", "AA01_PROOF_MUTANT_IDS", "AA01_PROOF_MUTANTS_KILLED", "AA01_PROOF_BASELINE_VERIFIED",
		"AA01_PROOF_BASELINE_ERRORS", "AA01_PROOF_RESTORATION", "AA01_PROOF_RESTORED_SHA256", "AA01_PROOF_SUBJECT_HEAD",
		"AA01_PROOF_SUBJECT_TREE",
	]),
	correspondence: new Set([
		"AA01C3C4_MODEL_SHA256", "AA01C3C4_GATE_SHA256", "AA01C3C4_ROSTER_SHA256", "AA01C3C4_GATE",
		"AA01C3C4_ROSTER_SUITE_DIGEST", "AA01C3C4_VITEST_DEFAULT_EXIT", "AA01C3C4_VITEST_QUEUE_EXIT",
		"AA01C3C4_VITEST_AGENTS_SOURCE_EXIT",
		"AA01C3C4_TESTS_FAILED", "AA01C3C4_TESTS_SKIPPED", "AA01C3C4_PAIRED_PROJECTION_EXIT", "AA01C3C4_PAIRED_PROJECTION",
		"AA01C3C4_SUBJECT_HEAD", "AA01C3C4_SUBJECT_TREE", "AA01C3C4_REQUIRED_ROW_IDS", "AA01C3C4_REQUIRED_PASSED",
		"AA01C3C4_ROW_TOTAL", "AA01C3C4_CORRESPONDENCE", "AA01C3C4_DETAIL", "AA01C3C4_DETAIL_SHA256",
		"AA01C3C4_RUN_ID", "AA01C3C4_RAW_REPORT_SHA256",
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4 — SHARED-PRODUCER diagnostic
		// keys the canonical correspondence producer emits (one execution serves the
		// group AND its scope; no duplicate suite run). They are binding identities,
		// not acceptance: the gate re-derives every report/scope fact from the
		// ACTUAL bytes under the invocation subject/run.
		"AA01C3C4_QUEUE_PRODUCER", "AA01C3C4_QUEUE_PRODUCER_NEGATIVES",
		"AA01C3C4_AIO_PRODUCER", "AA01C3C4_AIO_REPORT", "AA01C3C4_AIO_REPORT_SHA256",
		"AA01C3C4_AIO_OBSERVATION", "AA01C3C4_AIO_OBSERVATION_SHA256",
		"AA01C3C4_MKT_PRODUCER", "AA01C3C4_MKT_REPORT", "AA01C3C4_MKT_REPORT_SHA256",
		"AA01C3C4_SCOPE_SP_X14_3D_REAL_PARSER_SEMANTIC", "AA01C3C4_SCOPE_SP_X14_3D_REAL_PARSER_SEMANTIC_SHA256",
		"AA01C3C4_SCOPE_SP_X14_3D_REAL_PARSER_ADAPTER",
		"AA01C3C4_SCOPE_SP_S02_BARRIER_SEMANTIC", "AA01C3C4_SCOPE_SP_S02_BARRIER_SEMANTIC_SHA256",
		"AA01C3C4_SCOPE_SP_S02_BARRIER_ADAPTER",
		"AA01C3C4_SCOPE_SP_AUTO_IDENTITY_ORDER_SEMANTIC", "AA01C3C4_SCOPE_SP_AUTO_IDENTITY_ORDER_SEMANTIC_SHA256",
		"AA01C3C4_SCOPE_SP_AUTO_IDENTITY_ORDER_ADAPTER",
		"AA01C3C4_SCOPE_SP_QUEUE_PROJECTION_JOIN_SEMANTIC", "AA01C3C4_SCOPE_SP_QUEUE_PROJECTION_JOIN_SEMANTIC_SHA256",
		"AA01C3C4_SCOPE_SP_QUEUE_PROJECTION_JOIN_ADAPTER",
		"AA01C3C4_SCOPE_SP_MKT_ROOT_DOWNSTREAM_SEMANTIC", "AA01C3C4_SCOPE_SP_MKT_ROOT_DOWNSTREAM_SEMANTIC_SHA256",
		"AA01C3C4_SCOPE_SP_MKT_ROOT_DOWNSTREAM_ADAPTER",
		"AA01C3C4_SCOPE_SP_P06_A2_A7_SCOPE_SEMANTIC", "AA01C3C4_SCOPE_SP_P06_A2_A7_SCOPE_SEMANTIC_SHA256",
		"AA01C3C4_SCOPE_SP_P06_A2_A7_SCOPE_ADAPTER",
	]),
	"production-mutation": new Set([
		"AA01C3C4_PM_GATE", "AA01C3C4_PM_GATE_SHA256", "AA01C3C4_PM_MODEL_SHA256", "AA01C3C4_PM_ROSTER_SHA256",
		"AA01C3C4_PM_SUBJECT_HEAD", "AA01C3C4_PM_SUBJECT_TREE", "AA01C3C4_PM_RUN_ID", "AA01C3C4_PRODUCTION_MUTANT_IDS",
		"AA01C3C4_PRODUCTION_MUTANTS_KILLED", "AA01C3C4_PRODUCTION_MUTANT_FAMILIES", "AA01C3C4_PRODUCTION_MUTATION_LAYER",
		"AA01C3C4_PRODUCTION_DETAIL", "AA01C3C4_PRODUCTION_DETAIL_SHA256",
	]),
}

export function validateAa01GateReceipt(
	gate: VtkAaExternalGateSpec,
	target: VtkAaTargetSpec,
	text: string,
	expectedSubject?: Vtk08SubjectIdentity,
	outDir?: string,
	options?: { requireScopes?: boolean; expectedRun?: string },
): string {
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(text)
	} catch (error) {
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	const allowed = AA01_RECEIPT_KEYS[gate.gateId]
	if (allowed === undefined) throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' is not registered`)
	const rosterKeys = new Set(target.rosterRowIds.map(aa01RowKey))
	const proofKeys = new Set(target.proofMutantIds.map(aa01ProofMutantKey))
	for (const key of map.keys()) {
		if (allowed.has(key)) continue
		if (gate.gateId === "correspondence" && rosterKeys.has(key)) continue
		if (gate.gateId === "proof-mutation" && proofKeys.has(key)) continue
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries an unexpected key '${key}'`)
	}
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		aa01RequireExact(map, gate.gateId, marker.slice(0, eq), marker.slice(eq + 1))
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records a failure value: ${key}=${value}`)
		}
	}
	const modelKey =
		gate.gateId === "formal-verify" ? "AA01_MODEL_SHA256" :
		gate.gateId === "proof-mutation" ? "AA01_PROOF_MODEL_SHA256" :
		gate.gateId === "correspondence" ? "AA01C3C4_MODEL_SHA256" : "AA01C3C4_PM_MODEL_SHA256"
	aa01RequireExact(map, gate.gateId, modelKey, target.modelSha256)
	const gateShaKey =
		gate.gateId === "formal-verify" ? "AA01_GATE_SHA256" :
		gate.gateId === "proof-mutation" ? "AA01_PROOF_GATE_SHA256" :
		gate.gateId === "correspondence" ? "AA01C3C4_GATE_SHA256" : "AA01C3C4_PM_GATE_SHA256"
	aa01RequireExact(map, gate.gateId, gateShaKey, sha256(read(join(ROOT, gate.gate))))
	const sk = AA01_SUBJECT_KEYS[gate.gateId]!
	if (!map.has(sk.head) || !map.has(sk.tree)) {
		throw new GateFailure("AA01_SUBJECT_IDENTITY", `receipt for '${gate.gateId}' lacks subject identity keys (${sk.head}, ${sk.tree})`)
	}
	const observedHead = vtk08ValidateSubjectIdentity(map.get(sk.head)!, `${gate.gateId} ${sk.head}`)
	const observedTree = vtk08ValidateSubjectIdentity(map.get(sk.tree)!, `${gate.gateId} ${sk.tree}`)
	if (expectedSubject !== undefined) {
		if (observedHead !== expectedSubject.head) {
			throw new GateFailure("AA01_SUBJECT_MISMATCH", `receipt for '${gate.gateId}' HEAD ${observedHead} != qualification subject ${expectedSubject.head}`)
		}
		if (observedTree !== expectedSubject.tree) {
			throw new GateFailure("AA01_SUBJECT_MISMATCH", `receipt for '${gate.gateId}' TREE ${observedTree} != qualification subject ${expectedSubject.tree}`)
		}
	}
	// C7-C3-C2 W1.2: an independently supplied expected invocation run MUST equal
	// the receipt run id for the correspondence gate. It is never derived from the
	// receipt, a report startTime or a mutable artifact; the detail RUN and every
	// scope RUN are separately bound to this same receipt run id.
	if (gate.gateId === "correspondence" && options?.expectedRun !== undefined) {
		aa01RequireExact(map, gate.gateId, "AA01C3C4_RUN_ID", options.expectedRun)
	}
	validateAa01GateSemantics(gate, target, map, outDir, options)
	return sha256(text)
}

function aa01SuiteDigest(): string {
	const lines = AA01_ROSTER_SUITE_PATHS.map((p) => `${p}=${sha256(read(join(ROOT, p)))}`)
	return sha256(lines.join("\n"))
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 — SCOPED 24-ROW CORRESPONDENCE
 * REPLAY ENTRY POINT.
 *
 * This is a NARROW scope-specific replay of ONE already-produced correspondence
 * evidence directory through the ACTUAL canonical validation functions under an
 * INDEPENDENTLY SUPPLIED subject identity and invocation run id. It is NOT a
 * full correspondence / four-layer PASS: the six required SP identities and the
 * other AA layers (formal verification, proof mutation, production mutation,
 * required coverage) are NOT validated here, and the full canonical target
 * still fails closed without them.
 */
export interface Aa01CorrespondenceScopeResult {
	readonly scope: "SCOPED_ROW_VALIDATION_NOT_FULL_CORRESPONDENCE"
	readonly runId: string
	readonly subjectHead: string
	readonly subjectTree: string
	readonly receiptSha256: string
	readonly detailSha256: string
	readonly rows: number
}

export function validateAa01CorrespondenceScope(
	outDir: string,
	expected: { subject: Vtk08SubjectIdentity; runId: string },
): Aa01CorrespondenceScopeResult {
	const gate = VTK_AA_01_TARGET.externalGates.find((g) => g.gateId === "correspondence")
	if (gate === undefined) throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", "correspondence gate is not registered")
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) throw new GateFailure("AA01_SUBJECT_IDENTITY", `scoped correspondence replay: no receipt at ${receiptPath}`)
	const text = read(receiptPath)
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(text)
	} catch (error) {
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	const runId = map.get("AA01C3C4_RUN_ID") ?? ""
	if (runId !== expected.runId) {
		throw new GateFailure("AA01_SUBJECT_MISMATCH", `correspondence receipt run id '${runId}' != independently supplied run '${expected.runId}'`)
	}
	// The explicitly limited rows-only diagnostic replay NEVER satisfies the
	// full correspondence acceptance: the mandatory six-scope guard is skipped
	// ONLY in this dedicated diagnostic entry (never in the canonical target).
	const receiptSha256 = validateAa01GateReceipt(gate, VTK_AA_01_TARGET, text, expected.subject, outDir, {
		requireScopes: false,
	})
	const detailSha256 = map.get("AA01C3C4_DETAIL_SHA256") ?? ""
	if (!/^[0-9a-f]{64}$/.test(detailSha256)) {
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", "correspondence receipt carries no valid detail digest")
	}
	return {
		scope: "SCOPED_ROW_VALIDATION_NOT_FULL_CORRESPONDENCE",
		runId,
		subjectHead: expected.subject.head,
		subjectTree: expected.subject.tree,
		receiptSha256,
		detailSha256,
		rows: VTK_AA_01_TARGET.rosterRowIds.length,
	}
}

function aa01VerifyDetailIntegrity(outDir: string, filename: string, expectedSha: string): string {
	const detailPath = join(outDir, filename)
	if (!existsSync(detailPath)) {
		throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail artefact is absent at ${detailPath}`)
	}
	const bytes = readFileSync(detailPath)
	if (bytes.length === 0) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail artefact ${filename} is empty`)
	const actual = createHash("sha256").update(bytes).digest("hex")
	if (actual !== expectedSha) {
		throw new GateFailure(
			"AA01_DETAIL_INTEGRITY",
			`receipt detail digest ${expectedSha} != SHA-256 of the actual ${filename} bytes ${actual}`,
		)
	}
	return actual
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 — RAW CORRESPONDENCE EVIDENCE.
 *
 * The correspondence layer is accepted ONLY from the ACTUAL raw Vitest JSON
 * reports of THIS run. A `ROW <id> … VERDICT=PASS` text line is no longer
 * evidence on its own: the gate re-parses every raw report, re-derives every
 * required case join at the EXACT registered suite path with the shared
 * interpreter's complete-token rule, re-checks the run/subject/config/source
 * bindings and re-validates the P15 paired artifact through the incumbent
 * paired validators.
 */
const AA01_CORRESS_GROUPS: readonly string[] = ["default", "agents-source", "queue"]
const AA01_P15_NEGATIVES: readonly string[] = ["missing", "wrong-run-id", "altered-bytes", "wrong-subject-head", "wrong-subject-tree"]

function aa01CorrFail(detail: string): never {
	throw new GateFailure("AA01_DETAIL_INTEGRITY", detail)
}

/** A single safe path segment (no separator, no traversal, no absolute path). */
function aa01CorrAssetName(name: string, label: string): string {
	if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || name.includes("..")) {
		aa01CorrFail(`correspondence ${label} asset name '${name}' is not a safe out-dir relative file name`)
	}
	return name
}

/** Read a raw evidence asset: exact regular, non-symlink, contained file. */
function aa01CorrAsset(outDir: string, name: string, expectedSha: string, label: string): Buffer {
	const path = join(outDir, aa01CorrAssetName(name, label))
	if (!existsSync(path)) aa01CorrFail(`correspondence ${label} asset '${name}' is absent from the evidence dir`)
	const stat = lstatSync(path)
	if (!stat.isFile()) aa01CorrFail(`correspondence ${label} asset '${name}' is not a regular file`)
	const real = realpathSync(path)
	if (!real.startsWith(`${realpathSync(outDir)}${sep}`)) aa01CorrFail(`correspondence ${label} asset '${name}' escapes the evidence dir`)
	const bytes = readFileSync(path)
	const actual = createHash("sha256").update(bytes).digest("hex")
	if (actual !== expectedSha) aa01CorrFail(`correspondence ${label} asset '${name}' digest ${expectedSha} != actual ${actual}`)
	return bytes
}

/** The exact registered Vitest argv (report file name in place of the run path). */
function aa01CorrArgv(group: string, reportName: string): string[] {
	const config = AA01_CONFIGS[group as keyof typeof AA01_CONFIGS]
	if (config === undefined) aa01CorrFail(`correspondence group '${group}' has no registered config`)
	const suites = (Object.keys(AA01_SUITES) as Array<keyof typeof AA01_SUITES>)
		.filter((k) => AA01_SUITES[k].config === group)
		.map((k) => AA01_SUITES[k].path.replace(/^apps\/vscode\//, ""))
	return ["x", "vitest", "run", "--config", config.configPath.split("/").pop()!, "--reporter=json", `--outputFile=${reportName}`, ...suites]
}

/**
 * True ONLY when a raw report file entry names the EXACT committed suite file.
 * A report entry from another checkout (same repo-relative tail, different
 * root) or a different directory is never accepted — the basename/tail rule
 * alone would let `…/wrong/checkout/apps/vscode/src/…/x.test.ts` pass.
 */
function aa01CorrSuiteIsExact(name: string | undefined, suiteRel: string): boolean {
	if (typeof name !== "string" || name.length === 0) return false
	const expected = join(ROOT, suiteRel)
	if (resolve(name) !== expected) return false
	try {
		return realpathSync(resolve(name)) === realpathSync(expected)
	} catch {
		return false
	}
}

/** All assertions of the EXACT committed suite file in a raw report. */
function aa01CorrAssertions(report: VitestReport | null, suiteRel: string): ReadonlyArray<{ title?: string; status?: string }> {
	const out: Array<{ title?: string; status?: string }> = []
	for (const f of report?.testResults ?? []) {
		if (!aa01CorrSuiteIsExact(f.name, suiteRel)) continue
		for (const a of f.assertionResults ?? []) out.push(a)
	}
	return out
}

function aa01CorrRequireSuites(report: VitestReport | null, group: string, label: string): void {
	const expected = (Object.keys(AA01_SUITES) as Array<keyof typeof AA01_SUITES>)
		.filter((k) => AA01_SUITES[k].config === group)
		.map((k) => AA01_SUITES[k].path)
	const files = report?.testResults ?? []
	if (files.length !== expected.length) {
		aa01CorrFail(`correspondence ${label} report carries ${files.length} suite(s), registered ${group} group has ${expected.length}`)
	}
	for (const suitePath of expected) {
		const matches = files.filter((f) => aa01CorrSuiteIsExact(f.name, suitePath))
		if (matches.length !== 1) {
			aa01CorrFail(`correspondence ${label} report carries ${matches.length} entrie(s) for registered suite ${suitePath}`)
		}
	}
}

/** Re-derive one registered row case join from the exact raw report bytes. */
function aa01CorrCasePassed(
	reports: ReadonlyMap<string, VitestReport | null>,
	suiteKey: keyof typeof AA01_SUITES,
	caseId: string,
): { ok: boolean; why: string } {
	const spec = AA01_SUITES[suiteKey]
	if (spec === undefined) return { ok: false, why: `unregistered suite '${suiteKey}'` }
	const report = reports.get(spec.config) ?? null
	if (report === null) return { ok: false, why: `no raw report for group '${spec.config}'` }
	const matches = aa01CorrAssertions(report, spec.path).filter((a) => designatedMatches(a.title, caseId))
	if (matches.length !== 1) return { ok: false, why: `case ${caseId} matched ${matches.length} in ${spec.path}` }
	if (matches[0]!.status !== "passed") return { ok: false, why: `case ${caseId} status=${String(matches[0]!.status)}` }
	return { ok: true, why: "PASS" }
}

function aa01VerifyCorrespondenceDetail(
	outDir: string,
	target: VtkAaTargetSpec,
	receipt: Map<string, string>,
	options?: { requireScopes?: boolean },
): void {
	const requireScopes = options?.requireScopes !== false
	const detailPath = join(outDir, "correspondence-detail.txt")
	const text = readFileSync(detailPath, "utf8")
	if (text.trim().length === 0) aa01CorrFail("correspondence detail is empty")
	const lines = text.split("\n").filter((l) => l.length > 0)

	// ---- run envelope ----
	let runLines = 0
	let detailRun = ""
	let headLines = 0
	let detailHead = ""
	let treeLines = 0
	let detailTree = ""
	const groups = new Map<string, { config: string; configSha: string; cwd: string; exit: string; argvSha: string; report: string; reportSha: string }>()
	const rowLines = new Map<string, string>()
	const joins = new Map<string, Array<{ suite: string; caseId: string }>>()
	const scopeLines = new Map<
		string,
		{
			row: string
			run: string
			head: string
			tree: string
			report: string
			reportSha: string
			semantic: string | undefined
			semanticSha: string | undefined
		}
	>()
	const pairLines: string[] = []

	for (const line of lines) {
		if (line.startsWith("RUN=")) {
			runLines += 1
			detailRun = line.slice(4)
			continue
		}
		if (line.startsWith("SUBJECT_HEAD=")) {
			headLines += 1
			detailHead = line.slice("SUBJECT_HEAD=".length)
			continue
		}
		if (line.startsWith("SUBJECT_TREE=")) {
			treeLines += 1
			detailTree = line.slice("SUBJECT_TREE=".length)
			continue
		}
		const group = /^GROUP (\S+) config=(\S+) config_sha256=([0-9a-f]{64}) cwd=(\S+) exit=(-?\d+) argv_sha256=([0-9a-f]{64}) report=(\S+) report_sha256=([0-9a-f]{64})$/.exec(line)
		if (group !== null) {
			const key = group[1]!
			if (groups.has(key)) aa01CorrFail(`duplicate correspondence GROUP ${key}`)
			groups.set(key, {
				config: group[2]!,
				configSha: group[3]!,
				cwd: group[4]!,
				exit: group[5]!,
				argvSha: group[6]!,
				report: group[7]!,
				reportSha: group[8]!,
			})
			continue
		}
		if (line.startsWith("GROUP ")) aa01CorrFail(`malformed correspondence GROUP line: ${line.slice(0, 120)}`)
		const row = /^ROW ([A-Za-z0-9_-]+) KIND=(\S+) DISPOSITION=(\S+) VERDICT=(\S+)(?: PROPERTY=.*)?$/.exec(line)
		if (row !== null) {
			const id = row[1]!
			if (rowLines.has(id)) aa01CorrFail(`duplicate correspondence ROW ${id}`)
			if (row[4] !== "PASS") aa01CorrFail(`correspondence ROW ${id} VERDICT=${row[4]} is not PASS`)
			rowLines.set(id, line)
			continue
		}
		if (line.startsWith("ROW ")) aa01CorrFail(`malformed correspondence ROW line: ${line.slice(0, 120)}`)
		const join = /^JOIN ([A-Za-z0-9_-]+) suite=([A-Za-z0-9_-]+) case=(.+)$/.exec(line)
		if (join !== null) {
			const rowId = join[1]!
			const entry = { suite: join[2]!, caseId: join[3]! }
			const prev = joins.get(rowId) ?? []
			if (prev.some((p) => p.suite === entry.suite && p.caseId === entry.caseId)) {
				aa01CorrFail(`duplicate correspondence JOIN ${rowId} ${entry.suite}|${entry.caseId}`)
			}
			prev.push(entry)
			joins.set(rowId, prev)
			continue
		}
		if (line.startsWith("JOIN ")) aa01CorrFail(`malformed correspondence JOIN line: ${line.slice(0, 120)}`)
		const scope = /^SCOPE ([A-Za-z0-9_-]+) ROW=(\S+) RUN=(\S+) HEAD=([0-9a-f]{40}) TREE=([0-9a-f]{40}) REPORT=(\S+) REPORT_SHA256=([0-9a-f]{64})(?: SEMANTIC=(\S+) SEMANTIC_SHA256=([0-9a-f]{64}))?$/.exec(line)
		if (scope !== null) {
			const id = scope[1]!
			if (scopeLines.has(id)) aa01CorrFail(`duplicate correspondence SCOPE ${id}`)
			scopeLines.set(id, {
				row: scope[2]!,
				run: scope[3]!,
				head: scope[4]!,
				tree: scope[5]!,
				report: scope[6]!,
				reportSha: scope[7]!,
				semantic: scope[8],
				semanticSha: scope[9],
			})
			continue
		}
		if (line.startsWith("SCOPE ")) aa01CorrFail(`malformed correspondence SCOPE line: ${line.slice(0, 120)}`)
		if (line.startsWith("PAIR ")) {
			pairLines.push(line)
			continue
		}
		aa01CorrFail(`correspondence detail carries an unexpected line: ${line.slice(0, 120)}`)
	}

	// The detail envelope must equal the independently validated receipt envelope.
	if (runLines !== 1) aa01CorrFail(`correspondence detail carries ${runLines} RUN line(s)`)
	if (headLines !== 1 || treeLines !== 1) aa01CorrFail("correspondence detail must carry exactly one SUBJECT_HEAD/SUBJECT_TREE line")
	if (receipt.get("AA01C3C4_RUN_ID") !== detailRun) {
		aa01CorrFail(`correspondence detail RUN '${detailRun}' != receipt run id '${String(receipt.get("AA01C3C4_RUN_ID"))}'`)
	}
	if (receipt.get("AA01C3C4_SUBJECT_HEAD") !== detailHead || receipt.get("AA01C3C4_SUBJECT_TREE") !== detailTree) {
		aa01CorrFail("correspondence detail subject identity != receipt subject identity")
	}
	aa01VerifyCorrespondenceGroups(outDir, groups, joins, rowLines, target, detailRun, detailHead, detailTree, pairLines)
	if (requireScopes) {
		aa01VerifyCorrespondenceScopes(outDir, scopeLines, detailRun, detailHead, detailTree)
	}
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2 — MANDATORY SIX-SCOPE GUARD
 * (W1.1).
 *
 * The FULL correspondence layer accepts ONLY when the exact six registered SP
 * scope subproperties are carried as independent, invocation-bound SCOPE
 * records whose required case joins are re-derived from the ACTUAL raw report
 * bytes. This is NOT the `validateAa01CorrespondenceScope` rows-only
 * diagnostic (which explicitly remains `SCOPED_ROW_VALIDATION_NOT_FULL_CORRESPONDENCE`
 * and never satisfies this path). A `SCOPE …` PASS token alone is not
 * acceptance: every required case of every scope must be re-parsed from its raw
 * report bytes at the registered exact witness suite path.
 */
function aa01VerifyCorrespondenceScopes(
	outDir: string,
	scopeLines: ReadonlyMap<
		string,
		{ row: string; run: string; head: string; tree: string; report: string; reportSha: string; semantic: string | undefined; semanticSha: string | undefined }
	>,
	detailRun: string,
	detailHead: string,
	detailTree: string,
): void {
	const registered = new Map(AA01_SCOPE_REGISTRY.map((s) => [s.id, s] as const))
	for (const id of scopeLines.keys()) {
		if (!registered.has(id)) aa01CorrFail(`correspondence detail carries an UNREGISTERED SCOPE ${id}`)
	}
	for (const spec of AA01_SCOPE_REGISTRY) {
		const rec = scopeLines.get(spec.id)
		if (rec === undefined) aa01CorrFail(`correspondence detail lacks the mandatory SCOPE ${spec.id} (parent ${spec.parentRow})`)
		aa01VerifyCorrespondenceScopeRecord(spec, rec, outDir, detailRun, detailHead, detailTree)
	}
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C2 — PER-SCOPE canonical acceptance.
 *
 * Extracted so that a SCOPED replay executes the SAME validator with the SAME
 * SCOPE asset + run binding the full gate uses. It is NOT a separate weaker
 * path: the full gate calls it for every registered scope.
 *
 * Fail-closed bindings:
 *   * a required SP with NO registered semantic adapter is REFUSED (an
 *     incomplete registry never silently passes a report-only SCOPE);
 *   * the SCOPE `SEMANTIC=` reference must name the EXACT semantic receipt file
 *     the registered adapter opens, and its digest is re-derived from the bytes
 *     the adapter then reads;
 *   * the SCOPE `REPORT=`/`REPORT_SHA256=` must be the EXACT raw report the
 *     semantic receipt binds by role — an unrelated green report is refused even
 *     when rehashed.
 */
export function aa01VerifyCorrespondenceScopeRecord(
	spec: { readonly id: string; readonly parentRow: string; readonly witnessSuite: string; readonly requiredCases: readonly string[] },
	rec: {
		readonly row: string
		readonly run: string
		readonly head: string
		readonly tree: string
		readonly report: string
		readonly reportSha: string
		readonly semantic: string | undefined
		readonly semanticSha: string | undefined
	},
	outDir: string,
	detailRun: string,
	detailHead: string,
	detailTree: string,
): void {
	if (rec.row !== spec.parentRow) {
		aa01CorrFail(`SCOPE ${spec.id} ROW='${rec.row}' != registered parent row '${spec.parentRow}'`)
	}
	if (rec.run !== detailRun) aa01CorrFail(`SCOPE ${spec.id} run '${rec.run}' != invocation run '${detailRun}'`)
	if (rec.head !== detailHead || rec.tree !== detailTree) {
		aa01CorrFail(`SCOPE ${spec.id} subject identity != invocation subject identity`)
	}
	const bytes = aa01CorrAsset(outDir, rec.report, rec.reportSha, `SCOPE ${spec.id} raw report`)
	const report = parseVitestReport(bytes)
	const schema = validateReportSchema(report)
	if (!schema.ok) aa01CorrFail(`SCOPE ${spec.id} raw report is not schema-valid: ${schema.why}`)
	if (countFailed(report) !== 0) aa01CorrFail(`SCOPE ${spec.id} raw report carries failing assertions`)
	if (countSkipped(report) !== 0) aa01CorrFail(`SCOPE ${spec.id} raw report carries skipped/pending/todo assertions`)
	const files = (report?.testResults ?? []).filter((f) => aa01CorrSuiteIsExact(f.name, spec.witnessSuite))
	if (files.length !== 1) {
		aa01CorrFail(`SCOPE ${spec.id} raw report carries ${files.length} entrie(s) for registered witness ${spec.witnessSuite}`)
	}
	for (const caseId of spec.requiredCases) {
		const matches = aa01CorrAssertions(report, spec.witnessSuite).filter((a) => designatedMatches(a.title, caseId))
		if (matches.length !== 1) aa01CorrFail(`SCOPE ${spec.id} required case ${caseId} matched ${matches.length} in ${spec.witnessSuite}`)
		if (matches[0]!.status !== "passed") {
			aa01CorrFail(`SCOPE ${spec.id} required case ${caseId} status=${String(matches[0]!.status)}`)
		}
	}
	// ---- semantic scope receipt: the promoted adapter re-derives the facts from
	// the ACTUAL bytes. A green case report alone (report-only SCOPE) is NOT
	// acceptance; the gate EXECUTES the registered adapter here.
	const adapter = AA01_SCOPE_ADAPTERS.get(spec.id)
	if (adapter === undefined) {
		aa01CorrFail(`SCOPE ${spec.id} has NO registered semantic adapter: an incomplete registry is refused at the full correspondence path`)
	}
	if (rec.semantic === undefined || rec.semanticSha === undefined) {
		aa01CorrFail(`SCOPE ${spec.id} carries NO semantic receipt reference: a report-only SCOPE is NOT acceptance`)
	}
	const expectedSemantic = aa01ScopeSemanticReceiptFile(spec.id)
	if (expectedSemantic === undefined || rec.semantic !== expectedSemantic) {
		aa01CorrFail(
			`SCOPE ${spec.id} semantic receipt '${rec.semantic}' != registered adapter receipt '${String(expectedSemantic)}'`,
		)
	}
	aa01CorrAsset(outDir, rec.semantic, rec.semanticSha, `SCOPE ${spec.id} semantic receipt`)
	const bound = aa01ScopeSemanticReportRef(spec.id, outDir)
	if ("token" in bound) aa01CorrFail(`SCOPE ${spec.id} semantic receipt report join unavailable: ${bound.token}`)
	if (bound.file !== rec.report || bound.sha256 !== rec.reportSha) {
		aa01CorrFail(
			`SCOPE ${spec.id} raw report '${rec.report}' is not the report bound by its semantic receipt ('${bound.file}')`,
		)
	}
	const outcome = validateAa01ScopeAdapter(spec.id, outDir, {
		head: detailHead,
		tree: detailTree,
		runId: detailRun,
	})
	if (!outcome.ok) {
		aa01CorrFail(`SCOPE ${spec.id} semantic validation REJECTED: ${outcome.tokens.slice(0, 4).join(",")}`)
	}
}

interface Aa01CorrGroupLine {
	readonly config: string
	readonly configSha: string
	readonly cwd: string
	readonly exit: string
	readonly argvSha: string
	readonly report: string
	readonly reportSha: string
}

function aa01VerifyCorrespondenceGroups(
	outDir: string,
	groups: ReadonlyMap<string, Aa01CorrGroupLine>,
	joins: ReadonlyMap<string, ReadonlyArray<{ suite: string; caseId: string }>>,
	rowLines: ReadonlyMap<string, string>,
	target: VtkAaTargetSpec,
	detailRun: string,
	detailHead: string,
	detailTree: string,
	pairLines: readonly string[],
): void {
	// ---- registered execution groups + raw reports ----
	for (const key of AA01_CORRESS_GROUPS) {
		if (!groups.has(key)) aa01CorrFail(`correspondence detail lacks the registered GROUP ${key}`)
	}
	for (const key of groups.keys()) {
		if (!AA01_CORRESS_GROUPS.includes(key)) aa01CorrFail(`correspondence detail carries an unregistered GROUP ${key}`)
	}
	const reports = new Map<string, VitestReport | null>()
	for (const [key, g] of groups) {
		const registered = AA01_CONFIGS[key as keyof typeof AA01_CONFIGS]!
		if (g.config !== registered.configPath) {
			aa01CorrFail(`correspondence GROUP ${key} config '${g.config}' != registered '${registered.configPath}'`)
		}
		if (g.cwd !== registered.cwd) aa01CorrFail(`correspondence GROUP ${key} cwd '${g.cwd}' != registered '${registered.cwd}'`)
		const committedConfigSha = sha256(read(join(ROOT, registered.configPath)))
		if (g.configSha !== committedConfigSha) {
			aa01CorrFail(`correspondence GROUP ${key} config_sha256 ${g.configSha} != committed ${registered.configPath} ${committedConfigSha}`)
		}
		if (g.exit !== "0") aa01CorrFail(`correspondence GROUP ${key} exit=${g.exit}`)
		const expectedArgvSha = createHash("sha256")
			.update(aa01CorrArgv(key, aa01CorrAssetName(g.report, "report")).join("\u0000"), "utf8")
			.digest("hex")
		if (g.argvSha !== expectedArgvSha) {
			aa01CorrFail(`correspondence GROUP ${key} argv_sha256 ${g.argvSha} != registered run argv ${expectedArgvSha}`)
		}
		const bytes = aa01CorrAsset(outDir, g.report, g.reportSha, `GROUP ${key} report`)
		const report = parseVitestReport(bytes)
		const schema = validateReportSchema(report)
		if (!schema.ok) aa01CorrFail(`correspondence GROUP ${key} raw report is not schema-valid: ${schema.why}`)
		if (countFailed(report) !== 0) aa01CorrFail(`correspondence GROUP ${key} raw report carries failing assertions`)
		if (countSkipped(report) !== 0) aa01CorrFail(`correspondence GROUP ${key} raw report carries skipped/pending/todo assertions`)
		aa01CorrRequireSuites(report, key, `GROUP ${key}`)
		reports.set(key, report)
	}

	// ---- rows: exact registered roster, kind, disposition, property ----
	const registered = new Map(AA01_CORRESPONDENCE_ROWS.map((r) => [r.id, r]))
	for (const id of target.rosterRowIds) {
		const line = rowLines.get(id)
		if (line === undefined) aa01CorrFail(`correspondence detail lacks ROW ${id}`)
		const spec = registered.get(id)!
		if (!line.includes(`KIND=${spec.kind}`)) aa01CorrFail(`ROW ${id} KIND does not equal registered ${spec.kind}`)
		if (!line.includes(`DISPOSITION=${spec.disposition}`)) {
			aa01CorrFail(`ROW ${id} DISPOSITION does not equal registered ${spec.disposition}`)
		}
		if (!line.includes(`PROPERTY=${spec.property}`)) aa01CorrFail(`ROW ${id} PROPERTY does not equal the registered property`)
	}
	for (const id of rowLines.keys()) {
		if (!target.rosterRowIds.includes(id)) aa01CorrFail(`correspondence detail carries an unexpected ROW ${id}`)
	}

	// ---- per-row exact case joins re-derived from the raw reports ----
	let joinedCases = 0
	for (const id of target.rosterRowIds) {
		const spec = registered.get(id)!
		const declared = joins.get(id) ?? []
		if (spec.pairedProjection === true) {
			if (declared.length > 0) aa01CorrFail(`ROW ${id} is the paired-projection row; it must not declare raw case JOINs`)
			continue
		}
		if (declared.length === 0) aa01CorrFail(`ROW ${id} declares no raw case JOIN`)
		const wanted = spec.cases.map((c) => `${c.suite}|${c.caseId}`).sort()
		const got = declared.map((j) => `${j.suite}|${j.caseId}`).sort()
		if (wanted.length !== got.length || wanted.some((w, i) => w !== got[i])) {
			aa01CorrFail(`ROW ${id} raw case JOIN set does not equal the registered case roster`)
		}
		for (const j of declared) {
			const suiteKey = j.suite as keyof typeof AA01_SUITES
			if (AA01_SUITES[suiteKey] === undefined) aa01CorrFail(`ROW ${id} JOIN names unregistered suite '${j.suite}'`)
			const reg = spec.cases.find((c) => c.suite === suiteKey && c.caseId === j.caseId)
			if (reg === undefined) aa01CorrFail(`ROW ${id} JOIN ${j.suite}|${j.caseId} is not a registered case of that row`)
			const result = aa01CorrCasePassed(reports, suiteKey, j.caseId)
			if (!result.ok) aa01CorrFail(`ROW ${id} raw case join failed: ${result.why}`)
			joinedCases += 1
		}
	}
	if (joinedCases === 0) aa01CorrFail("correspondence detail carries no raw case join at all")

	// ---- P15: independently checked paired projection evidence ----
	aa01VerifyCorrespondencePair(outDir, pairLines, detailRun, detailHead, detailTree)
}

/** Exact registered P15 paired suites: host/consumer/emitter producer/emitter consumer. */
const AA01_P15_REGISTERED: ReadonlyArray<{ role: string; suite: string; cases: readonly string[] }> = [
	{
		role: "host",
		suite: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.host.test.ts",
		cases: ["Q15-1/Q15-2/Q15-3/Q13-1/Q13-2"],
	},
	{
		role: "consumer",
		suite: "apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c1.committed-projection.consumer.test.tsx",
		cases: ["binds the artifact to the frozen source and its recorded wire bytes", "Q15-1", "Q15-2", "Q15-3 + Q13-1"],
	},
	{
		role: "emitter-host",
		suite: "apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.frames.host.test.ts",
		cases: ["produces exact host frames for E1 and E3 with occurrence identity joins"],
	},
	{
		role: "emitter-consumer",
		suite:
			"apps/vscode/webview-ui/src/components/chat/chat-view/__tests__/act-clinemm-vtk-aa-01-c3-c3-c2-c2.webview-emitter.test.tsx",
		cases: ["E1", "E2", "E3", "E4", "E5", "E6", "B12-1", "B13-4", "B13-1/B13-2", "B13-3"],
	},
]

function aa01VerifyCorrespondencePair(
	outDir: string,
	pairLines: readonly string[],
	detailRun: string,
	detailHead: string,
	detailTree: string,
): void {
	if (pairLines.length !== 1) aa01CorrFail(`P15 requires exactly one PAIR evidence line, found ${pairLines.length}`)
	const line = pairLines[0]!
	const tokens = new Map<string, string>()
	for (const part of line.slice("PAIR ".length).split(" ")) {
		const eq = part.indexOf("=")
		if (eq <= 0) aa01CorrFail(`malformed PAIR evidence token: ${part.slice(0, 60)}`)
		const key = part.slice(0, eq)
		if (tokens.has(key)) aa01CorrFail(`duplicate PAIR evidence token ${key}`)
		tokens.set(key, part.slice(eq + 1))
	}
	const need = (key: string): string => {
		const value = tokens.get(key)
		if (value === undefined || value.length === 0) aa01CorrFail(`PAIR evidence lacks required token '${key}'`)
		return value
	}
	if (need("run") !== detailRun) aa01CorrFail(`PAIR run '${need("run")}' != invocation run '${detailRun}'`)
	if (need("head") !== detailHead || need("tree") !== detailTree) {
		aa01CorrFail("PAIR subject identity != invocation subject identity")
	}
	if (need("negatives") !== "10/10") aa01CorrFail(`PAIR negatives=${need("negatives")} != 10/10 rejected controls`)

	// ---- paired artifacts re-validated through the incumbent paired validators ----
	const source = { head: detailHead, tree: detailTree, trackedClean: true }
	const hostArtifactBytes = aa01CorrAsset(outDir, need("artifact"), need("artifact_sha256"), "P15 host artifact")
	try {
		validateProjectionArtifact(JSON.parse(hostArtifactBytes.toString("utf8")) as unknown, { runId: detailRun, source })
	} catch (error) {
		aa01CorrFail(`P15 host artifact rejected by the incumbent paired validator: ${(error as Error).message}`)
	}
	const emitterArtifactBytes = aa01CorrAsset(
		outDir,
		need("emitter_artifact"),
		need("emitter_artifact_sha256"),
		"P15 emitter artifact",
	)
	try {
		validateEmitterFramesArtifact(JSON.parse(emitterArtifactBytes.toString("utf8")) as unknown, {
			runId: `${detailRun}-emitter`,
			source,
		})
	} catch (error) {
		aa01CorrFail(`P15 emitter artifact rejected by the incumbent paired validator: ${(error as Error).message}`)
	}

	// ---- raw paired reports: exact registered suites + designated cases passed ----
	for (const spec of AA01_P15_REGISTERED) {
		const field = spec.role.replace(/-/g, "_")
		const reportKey = `${field}_report`
		const bytes = aa01CorrAsset(outDir, need(reportKey), need(`${reportKey}_sha256`), `P15 ${spec.role} report`)
		const report = parseVitestReport(bytes)
		const schema = validateReportSchema(report)
		if (!schema.ok) aa01CorrFail(`P15 ${spec.role} raw report is not schema-valid: ${schema.why}`)
		if (countFailed(report) !== 0) aa01CorrFail(`P15 ${spec.role} raw report carries failing assertions`)
		if (countSkipped(report) !== 0) aa01CorrFail(`P15 ${spec.role} raw report carries skipped/pending/todo assertions`)
		const files = (report?.testResults ?? []).filter((f) => aa01CorrSuiteIsExact(f.name, spec.suite))
		if (files.length !== 1) aa01CorrFail(`P15 ${spec.role} raw report carries ${files.length} entrie(s) for ${spec.suite}`)
		for (const caseId of spec.cases) {
			const matches = aa01CorrAssertions(report, spec.suite).filter((a) => designatedMatches(a.title, caseId))
			if (matches.length !== 1) aa01CorrFail(`P15 ${spec.role} case ${caseId} matched ${matches.length}`)
			if (matches[0]!.status !== "passed") {
				aa01CorrFail(`P15 ${spec.role} case ${caseId} status=${String(matches[0]!.status)}`)
			}
		}
	}

	// ---- paired process log: this run's identity, qualification and 10 rejected controls ----
	const logText = aa01CorrAsset(outDir, need("log"), need("log_sha256"), "P15 paired log").toString("utf8")
	const logLines = logText.split("\n")
	if (!logLines.some((l) => l.includes(`runId=${detailRun}`))) {
		aa01CorrFail(`P15 paired log carries no invocation run identity runId=${detailRun}`)
	}
	if (!logLines.some((l) => l.includes("QUALIFIED: producer+consumer PASS") && l.includes("negativesRejected=5"))) {
		aa01CorrFail("P15 paired log carries no host producer+consumer QUALIFIED line with 5 rejected controls")
	}
	if (!logLines.some((l) => l.includes("EMITTER QUALIFIED: producer+consumer PASS") && l.includes("negativesRejected=5"))) {
		aa01CorrFail("P15 paired log carries no emitter QUALIFIED line with 5 rejected controls")
	}
	for (const negative of AA01_P15_NEGATIVES) {
		const host = logLines.find((l) => l.includes(`] negative[${negative}] status=`))
		if (host === undefined) aa01CorrFail(`P15 paired log carries no host negative-control result for '${negative}'`)
		const hostStatus = Number(/status=(-?\d+)/.exec(host)?.[1] ?? "0")
		if (!Number.isFinite(hostStatus) || hostStatus === 0 || !/passed=0\b/.test(host)) {
			aa01CorrFail(`P15 host negative control '${negative}' was not rejected: ${host.slice(0, 120)}`)
		}
		const emitter = logLines.find((l) => l.includes(`] emitter negative[${negative}] status=`))
		if (emitter === undefined) aa01CorrFail(`P15 paired log carries no emitter negative-control result for '${negative}'`)
		const emitterStatus = Number(/status=(-?\d+)/.exec(emitter)?.[1] ?? "0")
		if (!Number.isFinite(emitterStatus) || emitterStatus === 0 || !/passed=0\b/.test(emitter)) {
			aa01CorrFail(`P15 emitter negative control '${negative}' was not rejected: ${emitter.slice(0, 120)}`)
		}
	}
}

/** Recompute a registered production mutation from the FROZEN original bytes. */
function aa01RecomputeMutant(file: string, from: string, to: string): { originalSha: string; mutantSha: string; anchors: number } {
	const original = read(join(ROOT, file))
	const anchors = original.split(from).length - 1
	const mutant = original.replace(from, to)
	return { originalSha: sha256(original), mutantSha: sha256(mutant), anchors }
}

/** Raw shape of the RP-13 host publication artifact the canonical validator re-derives from. */
interface Rp13HostArtifactShape {
	readonly runId?: unknown
	readonly subject?: { readonly head?: unknown; readonly tree?: unknown }
	readonly cases?: ReadonlyArray<{
		readonly caseId?: unknown
		readonly frames?: ReadonlyArray<{ readonly phase?: unknown; readonly stateJson?: unknown; readonly sha256?: unknown }>
		readonly responses?: ReadonlyArray<{ readonly role?: unknown; readonly sha256?: unknown; readonly bytesBase64?: unknown }>
	}>
}

/** Consumer-emitted response role -> host artifact case/response role (registered join roster). */
const AA01_RP13_EXPECTED_JOINS: ReadonlyArray<{ readonly consumerRole: string; readonly caseId: string; readonly hostRole: string }> = [
	{ consumerRole: "M_YES", caseId: "RP08-1", hostRole: "M" },
	{ consumerRole: "M_YES_AFTER_UNRELATED_F2", caseId: "RP08-1", hostRole: "M" },
	{ consumerRole: "A_YES", caseId: "RP08-1", hostRole: "A" },
	{ consumerRole: "M_delayed_after_F5", caseId: "RP08-1", hostRole: "M_stale_after_settle" },
	{ consumerRole: "M_NO", caseId: "RP08-2", hostRole: "M" },
]

function aa01VerifyProductionDetail(outDir: string, target: VtkAaTargetSpec, receipt: Map<string, string>): void {
	const detailPath = join(outDir, "production-mutants-detail.txt")
	const lines = readFileSync(detailPath, "utf8").split("\n").filter((l) => l.length > 0)
	const byVariant = new Map<string, Map<string, string>>()
	const baselineSuites = new Map<string, string>()
	const restoredSuites = new Map<string, string>()
	const conservedFiles = new Map<string, string>()
	const artifacts = new Map<string, { file: string; sha: string }>()
	interface BindingRow {
		readonly configRel: string
		readonly configSha: string
		readonly entryRel: string
		readonly entrySha: string
		readonly cwd: string
		readonly argvSha: string
		readonly loaded: Map<string, { file: string; sha: string }>
		readonly escapes: Map<string, string>
	}
	const bindings = new Map<string, BindingRow>()
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1: RP-13 webview paired-adapter rows.
	interface Rp13HostRow {
		readonly configRel: string
		readonly configSha: string
		readonly artifactFile: string
		readonly artifactDigest: string
		readonly reportFile: string
		readonly reportDigest: string
		readonly head: string
		readonly tree: string
		readonly run: string
	}
	interface Rp13PhaseRow {
		readonly phase: string
		readonly configRel: string
		readonly configSha: string
		readonly suiteSha: string
		readonly reducerSha: string
		readonly consumerOutFile: string
		readonly consumerOutDigest: string
		readonly hostArtifactDigest: string
		readonly hostReportDigest: string
	}
	interface Rp13JoinRow {
		readonly phase: string
		readonly consumerRole: string
		readonly hostCase: string
		readonly hostRole: string
		readonly sha256: string
	}
	interface Rp13LoadRow {
		readonly phase: string
		readonly role: string
		readonly file: string
		readonly sha256: string
	}
	interface Rp13GraphRow {
		readonly phase: string
		readonly sources: string
		readonly escapes: string
	}
	const rp13Hosts: Rp13HostRow[] = []
	const rp13Phases = new Map<string, Rp13PhaseRow>()
	const rp13Joins: Rp13JoinRow[] = []
	const rp13Loads: Rp13LoadRow[] = []
	const rp13Graphs = new Map<string, Rp13GraphRow>()
	const rp13GeneratedMirrors = new Map<string, string>()
	let subjectHeads = 0
	let subjectTrees = 0
	let detailSubjectHead = ""
	let detailSubjectTree = ""
	let runIds = 0
	let runId = ""
	for (const line of lines) {
		const variant = /^VARIANT ([A-Za-z0-9_-]+) ([A-Z0-9_]+)=(.*)$/.exec(line)
		if (variant !== null) {
			const id = variant[1]!
			const field = variant[2]!
			const value = variant[3]!
			let row = byVariant.get(id)
			if (row === undefined) {
				row = new Map<string, string>()
				byVariant.set(id, row)
			}
			if (row.has(field)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate field ${field} for VARIANT ${id}`)
			row.set(field, value)
			continue
		}
		const art = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (art !== null) {
			const alias = art[1]!
			if (artifacts.has(alias)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate ARTIFACT ${alias}`)
			artifacts.set(alias, { file: art[2]!, sha: art[3]! })
			continue
		}
		if (line.startsWith("ARTIFACT ")) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed ARTIFACT row: ${line.slice(0, 100)}`)
		const baseline = /^BASELINE suite=(\S+) exit=(\d+) failed=(\d+) skipped=(\d+) (PASS|FAIL)$/.exec(line)
		if (baseline !== null) {
			if (baseline[5] !== "PASS" || baseline[2] !== "0" || baseline[3] !== "0" || baseline[4] !== "0") {
				throw new GateFailure("AA01_DETAIL_INTEGRITY", `baseline row is not a clean positive: ${line.slice(0, 100)}`)
			}
			if (baselineSuites.has(baseline[1]!)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate BASELINE suite ${baseline[1]}`)
			baselineSuites.set(baseline[1]!, line)
			continue
		}
		if (line.startsWith("BASELINE ")) throw new GateFailure("AA01_DETAIL_INTEGRITY", `baseline row is not a clean positive: ${line.slice(0, 100)}`)
		const restored = /^RESTORED suite=(\S+) exit=(\d+) failed=(\d+) skipped=(\d+) (PASS|FAIL)$/.exec(line)
		if (restored !== null) {
			if (restored[5] !== "PASS" || restored[2] !== "0" || restored[3] !== "0" || restored[4] !== "0") {
				throw new GateFailure("AA01_DETAIL_INTEGRITY", `restored row is not a clean positive: ${line.slice(0, 100)}`)
			}
			if (restoredSuites.has(restored[1]!)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate RESTORED suite ${restored[1]}`)
			restoredSuites.set(restored[1]!, line)
			continue
		}
		if (line.startsWith("RESTORED ")) throw new GateFailure("AA01_DETAIL_INTEGRITY", `restored row is not a clean positive: ${line.slice(0, 100)}`)
		const conserved = /^SOURCE_CONSERVED file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (conserved !== null) { conservedFiles.set(conserved[1]!, conserved[2]!); continue }
		if (line.startsWith("SOURCE_CONSERVED ")) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed SOURCE_CONSERVED row: ${line.slice(0, 100)}`)
		if (line.startsWith("SUBJECT_HEAD=")) { subjectHeads += 1; detailSubjectHead = line.slice("SUBJECT_HEAD=".length); continue }
		if (line.startsWith("SUBJECT_TREE=")) { subjectTrees += 1; detailSubjectTree = line.slice("SUBJECT_TREE=".length); continue }
		if (line.startsWith("RUN=")) { runIds += 1; runId = line.slice(4); continue }
		if (line.startsWith("GATE=")) continue
		if (line.startsWith("BINDING ")) {
			// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: cross-package source
			// binding rows. Parsed strictly; verified against the RAW loader
			// trace artifact below.
			const cfg = /^BINDING phase=(\S+) config=(\S+) config_sha256=([0-9a-f]{64}) entry=(\S+) entry_sha256=([0-9a-f]{64}) cwd=(\S+) argv_sha256=([0-9a-f]{64})$/.exec(
				line,
			)
			if (cfg !== null) {
				const phase = cfg[1]!
				const existing = bindings.get(phase)
				if (existing !== undefined) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate BINDING config row for phase ${phase}`)
				bindings.set(phase, {
					configRel: cfg[2]!,
					configSha: cfg[3]!,
					entryRel: cfg[4]!,
					entrySha: cfg[5]!,
					cwd: cfg[6]!,
					argvSha: cfg[7]!,
					loaded: new Map<string, { file: string; sha: string }>(),
					escapes: new Map<string, string>(),
				})
				continue
			}
			const loaded = /^BINDING phase=(\S+) loaded role=(\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			if (loaded !== null) {
				const phase = loaded[1]!
				const row = bindings.get(phase)
				if (row === undefined) throw new GateFailure("AA01_DETAIL_INTEGRITY", `BINDING loaded row without a config row for phase ${phase}`)
				const role = loaded[2]!
				if (row.loaded.has(role)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate BINDING loaded role ${role} for phase ${phase}`)
				row.loaded.set(role, { file: loaded[3]!, sha: loaded[4]! })
				continue
			}
			const escape = /^BINDING phase=(\S+) escape file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			if (escape !== null) {
				const phase = escape[1]!
				const row = bindings.get(phase)
				if (row === undefined) throw new GateFailure("AA01_DETAIL_INTEGRITY", `BINDING escape row without a config row for phase ${phase}`)
				if (row.escapes.has(escape[2]!)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate BINDING escape ${escape[2]} for phase ${phase}`)
				row.escapes.set(escape[2]!, escape[3]!)
				continue
			}
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed BINDING row: ${line.slice(0, 120)}`)
		}
		if (line.startsWith("RP13_HOST ")) {
			const m =
				/^RP13_HOST config=(\S+) config_sha256=([0-9a-f]{64}) artifact=(\S+) artifact_sha256=([0-9a-f]{64}) report=(\S+) report_sha256=([0-9a-f]{64}) head=([0-9a-f]{40}) tree=([0-9a-f]{40}) run=(\S+)$/.exec(
					line,
				)
			if (m === null) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed RP13_HOST row: ${line.slice(0, 120)}`)
			rp13Hosts.push({
				configRel: m[1]!,
				configSha: m[2]!,
				artifactFile: m[3]!,
				artifactDigest: m[4]!,
				reportFile: m[5]!,
				reportDigest: m[6]!,
				head: m[7]!,
				tree: m[8]!,
				run: m[9]!,
			})
			continue
		}
		if (line.startsWith("RP13_PHASE ")) {
			const m =
				/^RP13_PHASE phase=(\S+) config=(\S+) config_sha256=([0-9a-f]{64}) suite_sha256=([0-9a-f]{64}) reducer_sha256=([0-9a-f]{64}) consumer_out=(\S+) consumer_out_sha256=([0-9a-f]{64}) host_artifact_sha256=([0-9a-f]{64}) host_report_sha256=([0-9a-f]{64})$/.exec(
					line,
				)
			if (m === null) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed RP13_PHASE row: ${line.slice(0, 120)}`)
			if (rp13Phases.has(m[1]!)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate RP13_PHASE row for ${m[1]}`)
			rp13Phases.set(m[1]!, {
				phase: m[1]!,
				configRel: m[2]!,
				configSha: m[3]!,
				suiteSha: m[4]!,
				reducerSha: m[5]!,
				consumerOutFile: m[6]!,
				consumerOutDigest: m[7]!,
				hostArtifactDigest: m[8]!,
				hostReportDigest: m[9]!,
			})
			continue
		}
		if (line.startsWith("RP13_JOIN ")) {
			const m = /^RP13_JOIN phase=(\S+) consumer_role=(\S+) host_case=(\S+) host_role=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			if (m === null) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed RP13_JOIN row: ${line.slice(0, 120)}`)
			rp13Joins.push({ phase: m[1]!, consumerRole: m[2]!, hostCase: m[3]!, hostRole: m[4]!, sha256: m[5]! })
			continue
		}
		if (line.startsWith("RP13_LOAD ")) {
			const m = /^RP13_LOAD phase=(\S+) role=(\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			if (m === null) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed RP13_LOAD row: ${line.slice(0, 120)}`)
			rp13Loads.push({ phase: m[1]!, role: m[2]!, file: m[3]!, sha256: m[4]! })
			continue
		}
		if (line.startsWith("RP13_GRAPH ")) {
			const m = /^RP13_GRAPH phase=(\S+) sources=(\d+) escapes=(\d+)$/.exec(line)
			if (m === null) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed RP13_GRAPH row: ${line.slice(0, 120)}`)
			if (rp13Graphs.has(m[1]!)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate RP13_GRAPH row for ${m[1]}`)
			rp13Graphs.set(m[1]!, { phase: m[1]!, sources: m[2]!, escapes: m[3]! })
			continue
		}
		if (line.startsWith("WEBVIEW_GENERATED_MIRROR ")) {
			const m = /^WEBVIEW_GENERATED_MIRROR file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
			if (m === null) throw new GateFailure("AA01_DETAIL_INTEGRITY", `malformed WEBVIEW_GENERATED_MIRROR row: ${line.slice(0, 120)}`)
			if (rp13GeneratedMirrors.has(m[1]!)) {
				throw new GateFailure("AA01_DETAIL_INTEGRITY", `duplicate WEBVIEW_GENERATED_MIRROR ${m[1]}`)
			}
			rp13GeneratedMirrors.set(m[1]!, m[2]!)
			continue
		}
		throw new GateFailure("AA01_DETAIL_INTEGRITY", `unrecognised production detail line: ${line.slice(0, 100)}`)
	}
	if (subjectHeads !== 1 || subjectTrees !== 1) {
		throw new GateFailure("AA01_DETAIL_INTEGRITY", "production detail lacks its single subject identity rows")
	}
	if (runIds !== 1 || !/^[A-Za-z0-9._-]+$/.test(runId)) {
		throw new GateFailure("AA01_DETAIL_INTEGRITY", "production detail lacks its single RUN identity row")
	}
	const specs = new Map(AA01C3C4_PRODUCTION_VARIANTS.map((v) => [v.id, v]))
	const registeredIds = new Set(target.productionMutantIds)
	for (const id of byVariant.keys()) {
		if (!registeredIds.has(id)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail carries an unregistered VARIANT ${id}`)
	}
	const requiredSuites = new Set(target.productionMutantIds.map((id) => specs.get(id)!.suite))
	for (const suite of requiredSuites) {
		const base = suite.split("/").pop()!
		if (!baselineSuites.has(base)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail lacks a clean baseline for suite ${base}`)
		if (!restoredSuites.has(base)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail lacks a clean restored positive for suite ${base}`)
	}
	for (const id of target.productionMutantIds) {
		const spec = specs.get(id)!
		const row = byVariant.get(id)
		if (row === undefined) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail lacks VARIANT ${id}`)
		for (const field of ["FAMILIES", "FILE", "DEFECT", "ORIGINAL_SHA256", "MUTANT_SHA256", "WITNESS_SHA256", "SUITE", "DESIGNATED", "EXIT", "VERDICT", "REASON"]) {
			// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W3): a registered EXTRA
			// production protection that carries NO proof family (families: [])
			// is the only case where an empty FAMILIES value is well-formed. The
			// exact equality check below still requires the field to equal the
			// registered list, and required proof-family coverage is unchanged.
			const emptyAllowed = field === "FAMILIES" && spec.families.length === 0
			if (!row.has(field) || (row.get(field)!.length === 0 && !emptyAllowed)) {
				throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} lacks ${field}`)
			}
		}
		if (row.get("VERDICT") !== "KILLED") throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} verdict ${row.get("VERDICT")} != KILLED`)
		if (row.get("EXIT") !== "1") throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} EXIT ${row.get("EXIT")} != 1 (semantic test failure)`)
		if (row.get("DESIGNATED") !== spec.designatedCase) throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} DESIGNATED ${row.get("DESIGNATED")} != registered ${spec.designatedCase}`)
		if (row.get("FILE") !== spec.file) throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} FILE ${row.get("FILE")} != registered ${spec.file}`)
		if (row.get("SUITE") !== spec.suite) throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} SUITE != registered suite`)
		if (row.get("FAMILIES") !== spec.families.join(",")) throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} FAMILIES != registered families`)
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C1: recompute the expected mutation from
		// the FROZEN original + registered unique edit (never a bare 64-hex check).
		const recomputed = aa01RecomputeMutant(spec.file, spec.from, spec.to)
		if (recomputed.anchors !== 1) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `registered edit for ${id} has ${recomputed.anchors} anchors in ${spec.file}`)
		}
		if (row.get("ORIGINAL_SHA256") !== recomputed.originalSha) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} ORIGINAL_SHA256 != SHA-256 of the current original ${spec.file}`)
		}
		if (row.get("MUTANT_SHA256") !== recomputed.mutantSha) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} MUTANT_SHA256 != recomputed mutation of the frozen original`)
		}
		if (row.get("WITNESS_SHA256") !== sha256(read(join(ROOT, spec.suite)))) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} WITNESS_SHA256 != SHA-256 of the witness ${spec.suite}`)
		}
		for (const token of spec.expectedTokens ?? []) {
			if (!(row.get("REASON") ?? "").includes(token)) {
				throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} REASON lacks semantic discriminator ${token}`)
			}
		}
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: CROSS-PACKAGE SOURCE BINDING.
	// A variant that mutates source OUTSIDE apps/vscode is UNOBSERVED by an
	// ordinary run (a workspace package resolves to its prebuilt dist through
	// the linked node_modules). It is accepted ONLY with the registered binding
	// config used identically in baseline / variant / restoration AND a raw
	// loader trace showing the OWNED worktree's source modules were the ones
	// loaded. Anything else fails closed — never a survivor/kill claim.
	interface BoundPhase {
		readonly suite: string
		readonly role: "baseline" | "restore" | "variant"
		readonly variantId?: string
	}
	const boundPhases = new Map<string, BoundPhase>()
	const boundSuites = new Set<string>()
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2: the source binding is a SUITE
	// property. The single shared authority is the registered suite roster
	// `AA01C3C4_SOURCE_BOUND_SUITES` — the producer derives its per-suite config
	// from the same function, so the two cannot drift. Every variant in a
	// source-bound suite (including a HOST-source mutation) is bound; the
	// variant's own declared config must agree with the suite binding, and the
	// expected runtime digest is the frozen original unless the variant itself
	// mutates the AgentRuntime source (verified below).
	for (const suite of AA01C3C4_SOURCE_BOUND_SUITES) {
		if (aa01c3c4SuiteSourceBindingConfig(suite) !== AA01C3C4_AGENTS_SOURCE_CONFIG) {
			throw new GateFailure("AA01_SOURCE_BINDING", `registered source-bound suite ${suite} carries an unregistered binding config`)
		}
	}
	for (const id of target.productionMutantIds) {
		const spec = specs.get(id)!
		const crossPackage = !spec.file.startsWith("apps/vscode/")
		const suiteCfg = aa01c3c4SuiteSourceBindingConfig(spec.suite)
		if (spec.vitestConfig !== undefined) {
			if (spec.vitestConfig !== AA01C3C4_AGENTS_SOURCE_CONFIG) {
				throw new GateFailure("AA01_SOURCE_BINDING", `VARIANT ${id} carries an unregistered binding config ${spec.vitestConfig}`)
			}
			if (spec.vitestConfig !== suiteCfg) {
				throw new GateFailure(
					"AA01_SOURCE_BINDING",
					`VARIANT ${id} declares config ${spec.vitestConfig} conflicting with its suite binding ${String(suiteCfg)}`,
				)
			}
		}
		if (suiteCfg === null) {
			if (crossPackage) {
				throw new GateFailure(
					"AA01_SOURCE_BINDING",
					`VARIANT ${id} mutates cross-package source ${spec.file} without a registered import binding`,
				)
			}
			continue
		}
		if (suiteCfg !== AA01C3C4_AGENTS_SOURCE_CONFIG) {
			throw new GateFailure("AA01_SOURCE_BINDING", `suite ${spec.suite} carries an unregistered binding config ${suiteCfg}`)
		}
		boundSuites.add(spec.suite)
	}
	for (const suite of requiredSuites) {
		if (!boundSuites.has(suite)) continue
		const base = suite.split("/").pop()!
		boundPhases.set(`baseline-${base}`, { suite, role: "baseline" })
		boundPhases.set(`restore-${base}`, { suite, role: "restore" })
	}
	for (const id of target.productionMutantIds) {
		const spec = specs.get(id)!
		if (!boundSuites.has(spec.suite)) continue
		boundPhases.set(`variant-${id}-mutant`, { suite: spec.suite, role: "variant", variantId: id })
	}
	for (const phase of bindings.keys()) {
		if (!boundPhases.has(phase)) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail carries a BINDING row for an unbound phase ${phase}`)
		}
	}
	// Raw artifact binding: exact alias set, exact file name, exact digest, exact existence.
	const expectedArtifacts = new Map<string, string>()
	const addExpected = (alias: string, filename: string): void => {
		expectedArtifacts.set(alias, filename)
	}
	for (const fullSuite of requiredSuites) {
		const s = fullSuite.split("/").pop()!
		addExpected(`LOG:baseline-${s}`, `pm-${runId}-baseline-${s}.log`)
		addExpected(`REPORT:baseline-${s}`, `pm-${runId}-baseline-${s}-report.json`)
		addExpected(`LOG:restore-${s}`, `pm-${runId}-restore-${s}.log`)
		addExpected(`REPORT:restore-${s}`, `pm-${runId}-restore-${s}-report.json`)
	}
	for (const id of target.productionMutantIds) {
		addExpected(`LOG:variant-${id}-mutant`, `pm-${runId}-variant-${id}-mutant.log`)
		addExpected(`REPORT:variant-${id}-mutant`, `pm-${runId}-variant-${id}-mutant-report.json`)
	}
	for (const phase of boundPhases.keys()) {
		addExpected(`TRACE:${phase}`, `pm-${runId}-${phase}-load-trace.json`)
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1: the registered webview paired
	// adapter's artifacts (host publication artifact/report/log + per-phase
	// consumer observations and reducer-graph load trace). Names are fixed by
	// the registered adapter, never by the caller.
	const webviewVariantIds = target.productionMutantIds.filter(
		(id) => specs.get(id)!.webviewAdapter === "rp13-webview-pair",
	)
	const webviewPhaseNames = new Set<string>()
	if (webviewVariantIds.length > 0) {
		addExpected("RP13_HOST_ARTIFACT", `pm-${runId}-rp13-host-artifact.json`)
		addExpected("RP13_HOST_REPORT", `pm-${runId}-rp13-host-report.json`)
		addExpected("RP13_HOST_LOG", `pm-${runId}-rp13-host.log`)
	}
	for (const id of webviewVariantIds) {
		const spec = specs.get(id)!
		const base = spec.suite.split("/").pop()!
		for (const phase of [`baseline-${base}`, `variant-${id}-mutant`, `restore-${base}`]) {
			webviewPhaseNames.add(phase)
			addExpected(`RP13_CONSUMER_OUT:${phase}`, `pm-${runId}-${phase}-consumer-out.json`)
			addExpected(`RP13_TRACE:${phase}`, `pm-${runId}-${phase}-rp13-load-trace.json`)
		}
	}
	for (const [alias, expectedFile] of expectedArtifacts) {
		const got = artifacts.get(alias)
		if (got === undefined) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail lacks ARTIFACT ${alias}`)
		if (got.file !== expectedFile) throw new GateFailure("AA01_DETAIL_INTEGRITY", `ARTIFACT ${alias} file ${got.file} != expected ${expectedFile}`)
	}
	for (const alias of artifacts.keys()) {
		if (!expectedArtifacts.has(alias)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail carries an unexpected ARTIFACT ${alias}`)
	}
	const boundFiles = new Map<string, string>()
	for (const [alias, got] of artifacts) {
		if (boundFiles.has(got.file)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `ARTIFACT file ${got.file} bound by more than one alias`)
		boundFiles.set(got.file, alias)
		const p = join(outDir, got.file)
		if (!existsSync(p)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `ARTIFACT ${alias} file ${got.file} is absent from the run directory`)
		const actual = sha256(readFileSync(p))
		if (actual !== got.sha) throw new GateFailure("AA01_DETAIL_INTEGRITY", `ARTIFACT ${alias} digest ${got.sha} != SHA-256 of the actual bytes ${actual}`)
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: verify the BINDING identity rows
	// against the RAW loader-trace artifact and the recomputed frozen source /
	// mutant digests. Fails closed when the binding cannot be verified.
	const artifactBytes = (alias: string): Buffer => {
		const got = artifacts.get(alias)
		if (got === undefined) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail lacks ARTIFACT ${alias}`)
		return readFileSync(join(outDir, got.file))
	}
	const worktreeMarker = `/.worktrees/aa01c3c4-pm-${runId}/`
	for (const [phase, meta] of boundPhases) {
		const row = bindings.get(phase)
		if (row === undefined) {
			throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} carries no BINDING identity row`)
		}
		if (row.configRel !== AA01C3C4_AGENTS_SOURCE_CONFIG) {
			throw new GateFailure(
				"AA01_SOURCE_BINDING",
				`bound phase ${phase} used config ${row.configRel} != registered ${AA01C3C4_AGENTS_SOURCE_CONFIG}`,
			)
		}
		if (row.configSha !== sha256(read(join(ROOT, AA01C3C4_AGENTS_SOURCE_CONFIG)))) {
			throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} config SHA does not match the frozen binding config`)
		}
		if (row.entryRel !== AA01C3C4_AGENTS_SOURCE_ENTRY) {
			throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} binds ${row.entryRel} != registered ${AA01C3C4_AGENTS_SOURCE_ENTRY}`)
		}
		const frozenEntrySha = sha256(read(join(ROOT, AA01C3C4_AGENTS_SOURCE_ENTRY)))
		if (row.entrySha !== frozenEntrySha) {
			throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} entry SHA != frozen ${AA01C3C4_AGENTS_SOURCE_ENTRY}`)
		}
		if (row.cwd !== "apps/vscode") {
			throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} cwd ${row.cwd} != apps/vscode`)
		}
		let expectedRuntimeSha = sha256(read(join(ROOT, AA01C3C4_AGENTS_SOURCE_RUNTIME)))
		if (meta.role === "variant") {
			const vspec = specs.get(meta.variantId!)!
			// Only a variant that mutates the agents runtime changes the loaded
			// source identity; any other variant in a bound suite must still load
			// the UNCHANGED frozen runtime.
			if (vspec.file === AA01C3C4_AGENTS_SOURCE_RUNTIME) {
				expectedRuntimeSha = aa01RecomputeMutant(vspec.file, vspec.from, vspec.to).mutantSha
			}
		}
		const traceAlias = `TRACE:${phase}`
		const traceBuf = artifactBytes(traceAlias)
		let traceRecords: unknown
		try {
			traceRecords = (JSON.parse(traceBuf.toString("utf8")) as { records?: unknown }).records
		} catch {
			traceRecords = undefined
		}
		if (!Array.isArray(traceRecords)) {
			throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} loader trace artifact is unreadable`)
		}
		const asRecords = traceRecords as Array<{ role?: unknown; path?: unknown; sha256?: unknown }>
		for (const [role, rel, expectedSha] of [
			["runtime", AA01C3C4_AGENTS_SOURCE_RUNTIME, expectedRuntimeSha],
			["entry", AA01C3C4_AGENTS_SOURCE_ENTRY, frozenEntrySha],
		] as const) {
			const matched = asRecords.filter((r) => r.role === role)
			if (matched.length !== 1) {
				throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} loader trace has ${matched.length} ${role} records (1 required)`)
			}
			const rec = matched[0]!
			const recPath = typeof rec.path === "string" ? rec.path : ""
			const recSha = typeof rec.sha256 === "string" ? rec.sha256 : ""
			if (!recPath.includes(worktreeMarker) || !recPath.endsWith(`/${rel}`)) {
				throw new GateFailure(
					"AA01_SOURCE_BINDING",
					`bound phase ${phase} ${role} loaded ${recPath} which is not the OWNED worktree ${rel}`,
				)
			}
			if (recSha !== expectedSha) {
				throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} ${role} loaded SHA ${recSha} != expected ${expectedSha}`)
			}
			const detailLoaded = row.loaded.get(role)
			if (detailLoaded === undefined || detailLoaded.file !== rel || detailLoaded.sha !== expectedSha) {
				throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} BINDING loaded row for ${role} does not match the raw loader trace`)
			}
		}
		const escapes: string[] = []
		for (const rec of asRecords) {
			const recPath = typeof rec.path === "string" ? rec.path : ""
			if (AA01C3C4_AGENTS_DIST_FORBIDDEN.some((f) => recPath.endsWith(`/${f}`))) {
				throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} loaded forbidden dist identity ${recPath}`)
			}
			if (rec.role === "escape") {
				if (!recPath.endsWith(`/${AA01C3C4_AGENTS_DIST_ALLOWED_DEEP}`)) {
					throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} loaded an unexpected escaped module ${recPath}`)
				}
				escapes.push(AA01C3C4_AGENTS_DIST_ALLOWED_DEEP)
			}
		}
		for (const key of row.escapes.keys()) {
			if (key !== AA01C3C4_AGENTS_DIST_ALLOWED_DEEP || !escapes.includes(key)) {
				throw new GateFailure("AA01_SOURCE_BINDING", `bound phase ${phase} BINDING escape row ${key} is not supported by the raw loader trace`)
			}
		}
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1: bind receipt/detail identity AND
	// re-derive every baseline/restoration/case status from the ACTUAL raw Vitest
	// report bytes using the shared interpreter. Nothing is accepted from a
	// hand-written detail row alone.
	const receiptHead = receipt.get("AA01C3C4_PM_SUBJECT_HEAD") ?? ""
	const receiptTree = receipt.get("AA01C3C4_PM_SUBJECT_TREE") ?? ""
	if (detailSubjectHead !== receiptHead || detailSubjectTree !== receiptTree) {
		throw new GateFailure(
			"AA01_DETAIL_INTEGRITY",
			`detail SUBJECT ${detailSubjectHead}/${detailSubjectTree} != receipt ${receiptHead}/${receiptTree}`,
		)
	}
	const receiptRunId = receipt.get("AA01C3C4_PM_RUN_ID") ?? ""
	if (receiptRunId.length === 0 || receiptRunId !== runId) {
		throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail RUN ${runId} != receipt AA01C3C4_PM_RUN_ID ${receiptRunId}`)
	}
	const requiredPrefixesFor = (suite: string): string[] => [
		...new Set(
			target.productionMutantIds
				.filter((id) => specs.get(id)!.suite === suite)
				.map((id) => specs.get(id)!.designatedCase),
		),
	]
	const assertSuitePhase = (phase: "baseline" | "restore", suite: string): void => {
		const base = suite.split("/").pop()!
		const report: VitestReport | null = parseVitestReport(artifactBytes(`REPORT:${phase}-${base}`))
		const green = suiteGreen({ exit: 0, signal: null, timedOut: false, report }, suite, requiredPrefixesFor(suite), runId)
		if (!green.ok) {
			throw new GateFailure(
				"AA01_DETAIL_INTEGRITY",
				`${phase} raw report for suite ${base} is not a clean positive: ${green.why}`,
			)
		}
		if (countFailed(report) !== 0 || countSkipped(report) !== 0) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `${phase} raw report for suite ${base} carries failed/skipped cases`)
		}
	}
	for (const suite of requiredSuites) {
		assertSuitePhase("baseline", suite)
		assertSuitePhase("restore", suite)
	}
	for (const id of target.productionMutantIds) {
		const spec = specs.get(id)!
		const row = byVariant.get(id)!
		const report: VitestReport | null = parseVitestReport(artifactBytes(`REPORT:variant-${id}-mutant`))
		const kill = classifyKill(
			{ exit: Number(row.get("EXIT")), signal: null, timedOut: false, report },
			{ suite: spec.suite, designatedCase: spec.designatedCase, expectedTokens: spec.expectedTokens ?? [], runId },
		)
		if (!kill.killed) {
			throw new GateFailure("AA01_DETAIL_INTEGRITY", `VARIANT ${id} raw report does not support a kill: ${kill.reason}`)
		}
	}
	// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1: RP-13 WEBVIEW PAIRED ADAPTER.
	// The adapter is verified from the ACTUAL raw artifact bytes only — never
	// from a detail row alone. A run that does not select a webview-adapter
	// variant must carry NO RP-13 adapter rows at all (fail closed).
	if (webviewVariantIds.length === 0) {
		if (
			rp13Hosts.length !== 0 ||
			rp13Phases.size !== 0 ||
			rp13Joins.length !== 0 ||
			rp13Loads.length !== 0 ||
			rp13Graphs.size !== 0 ||
			rp13GeneratedMirrors.size !== 0
		) {
			throw new GateFailure("AA01_RP13_ADAPTER", "detail carries RP-13 adapter rows without a selected webview-adapter variant")
		}
	} else {
		if (rp13Hosts.length !== 1) {
			throw new GateFailure("AA01_RP13_ADAPTER", `detail carries ${rp13Hosts.length} RP13_HOST rows (1 required)`)
		}
		const host = rp13Hosts[0]!
		if (host.configRel !== AA01C3C4_RP13_HOST_CONFIG) {
			throw new GateFailure("AA01_RP13_ADAPTER", `RP13_HOST config ${host.configRel} != registered ${AA01C3C4_RP13_HOST_CONFIG}`)
		}
		if (host.configSha !== sha256(read(join(ROOT, AA01C3C4_RP13_HOST_CONFIG)))) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP13_HOST config SHA does not match the frozen host config")
		}
		if (host.artifactFile !== `pm-${runId}-rp13-host-artifact.json` || host.reportFile !== `pm-${runId}-rp13-host-report.json`) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP13_HOST artifact/report file names are not the registered run-scoped names")
		}
		if (host.head !== receiptHead || host.tree !== receiptTree || host.head !== detailSubjectHead || host.tree !== detailSubjectTree) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP13_HOST subject identity does not equal the receipt subject")
		}
		if (host.run !== runId) throw new GateFailure("AA01_RP13_ADAPTER", `RP13_HOST run ${host.run} != detail RUN ${runId}`)
		if (runId === "rp13run1") {
			throw new GateFailure("AA01_RP13_ADAPTER", "the historic rp13run1 label may not be accepted as a fresh paired run")
		}
		const hostArtifactBytes = artifactBytes("RP13_HOST_ARTIFACT")
		const hostReportBytes = artifactBytes("RP13_HOST_REPORT")
		if (sha256(hostArtifactBytes) !== host.artifactDigest) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP13_HOST artifact digest does not match the actual host artifact bytes")
		}
		if (sha256(hostReportBytes) !== host.reportDigest) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP13_HOST report digest does not match the actual host report bytes")
		}
		const hostReport = parseVitestReport(hostReportBytes)
		const hostSchema = validateReportSchema(hostReport)
		if (!hostSchema.ok) {
			throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 host raw report is not schema-valid: ${hostSchema.why}`)
		}
		if (countFailed(hostReport) !== 0 || countSkipped(hostReport) !== 0) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP-13 host raw report carries failed/skipped cases")
		}
		if (
			hostReport === null ||
			hostReport.numTotalTests !== AA01C3C4_RP13_HOST_TOTAL ||
			hostReport.numPassedTests !== AA01C3C4_RP13_HOST_TOTAL
		) {
			throw new GateFailure(
				"AA01_RP13_ADAPTER",
				`RP-13 host raw report is not the ${AA01C3C4_RP13_HOST_TOTAL}-case zero-skip report (total=${String(hostReport?.numTotalTests)} passed=${String(hostReport?.numPassedTests)})`,
			)
		}
		const hostTitles = (hostReport.testResults ?? []).flatMap((f) => (f.assertionResults ?? []).map((a) => a.title ?? ""))
		for (const prefix of ["RP08-1 ", "RP08-2 "]) {
			if (!hostTitles.some((t) => t.startsWith(prefix))) {
				throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 host raw report lacks case ${prefix.trim()}`)
			}
		}
		let artifactShape: Rp13HostArtifactShape
		try {
			artifactShape = JSON.parse(hostArtifactBytes.toString("utf8")) as Rp13HostArtifactShape
		} catch {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP-13 host artifact is not readable JSON")
		}
		if (artifactShape.runId !== runId) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP-13 host artifact run id does not match the invocation run")
		}
		if (artifactShape.subject?.head !== host.head || artifactShape.subject?.tree !== host.tree) {
			throw new GateFailure("AA01_RP13_ADAPTER", "RP-13 host artifact subject does not match the invocation subject")
		}
		const rp13Cases = Array.isArray(artifactShape.cases) ? artifactShape.cases : []
		const rp13CaseById = new Map(rp13Cases.map((c) => [String(c.caseId ?? ""), c]))
		for (const requiredCase of ["RP08-1", "RP08-2"]) {
			if (!rp13CaseById.has(requiredCase)) {
				throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 host artifact lacks case ${requiredCase}`)
			}
		}
		for (const c of rp13Cases) {
			const frames = Array.isArray(c.frames) ? c.frames : []
			if (frames.length === 0) {
				throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 host artifact case ${String(c.caseId)} carries no publication frames`)
			}
			for (const frame of frames) {
				if (typeof frame.stateJson !== "string" || typeof frame.sha256 !== "string") {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 host frame ${String(c.caseId)}/${String(frame.phase)} lacks payload bytes`)
				}
				if (sha256(frame.stateJson) !== frame.sha256) {
					throw new GateFailure(
						"AA01_RP13_ADAPTER",
						`RP-13 host frame ${String(c.caseId)}/${String(frame.phase)} payload sha256 mismatch`,
					)
				}
			}
			for (const resp of Array.isArray(c.responses) ? c.responses : []) {
				if (typeof resp.bytesBase64 !== "string" || typeof resp.sha256 !== "string") {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 host response ${String(c.caseId)}/${String(resp.role)} lacks bytes`)
				}
				if (sha256(Buffer.from(resp.bytesBase64, "base64")) !== resp.sha256) {
					throw new GateFailure(
						"AA01_RP13_ADAPTER",
						`RP-13 host response ${String(c.caseId)}/${String(resp.role)} protobuf sha256 mismatch`,
					)
				}
			}
		}
		for (const phase of rp13Phases.keys()) {
			if (!webviewPhaseNames.has(phase)) {
				throw new GateFailure("AA01_RP13_ADAPTER", `detail carries RP13_PHASE for an unselected phase ${phase}`)
			}
		}
		const rp13MirrorPath = "apps/vscode/webview-ui/src/services/grpc-client.ts"
		for (const [rel, digest] of rp13GeneratedMirrors) {
			if (rel !== rp13MirrorPath) {
				throw new GateFailure("AA01_RP13_ADAPTER", `detail carries an unregistered webview generated mirror ${rel}`)
			}
			if (digest !== sha256(read(join(ROOT, rel)))) {
				throw new GateFailure("AA01_RP13_ADAPTER", "webview generated mirror digest does not match the current generated bytes")
			}
		}
		const rp13ConfigSha = sha256(read(join(ROOT, AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG)))
		const rp13WorktreeMarker = `/.worktrees/aa01c3c4-pm-${runId}/`
		for (const id of webviewVariantIds) {
			const spec = specs.get(id)!
			const base = spec.suite.split("/").pop()!
			const recomputed = aa01RecomputeMutant(spec.file, spec.from, spec.to)
			if (recomputed.anchors !== 1) {
				throw new GateFailure(
					"AA01_RP13_ADAPTER",
					`registered RP-13 edit for ${id} has ${recomputed.anchors} anchors in ${spec.file}`,
				)
			}
			const suiteSha = sha256(read(join(ROOT, spec.suite)))
			const phases: ReadonlyArray<{ readonly phase: string; readonly role: "baseline" | "restore" | "variant"; readonly reducerSha: string }> = [
				{ phase: `baseline-${base}`, role: "baseline", reducerSha: recomputed.originalSha },
				{ phase: `restore-${base}`, role: "restore", reducerSha: recomputed.originalSha },
				{ phase: `variant-${id}-mutant`, role: "variant", reducerSha: recomputed.mutantSha },
			]
			const baselineReport = parseVitestReport(artifactBytes(`REPORT:baseline-${base}`))
			const baselineTitles = new Set<string>()
			for (const f of baselineReport?.testResults ?? []) {
				if (typeof f.name === "string" && (f.name === spec.suite || f.name.endsWith(`/${spec.suite}`))) {
					for (const a of f.assertionResults ?? []) baselineTitles.add(a.title ?? "")
				}
			}
			for (const meta of phases) {
				const prow = rp13Phases.get(meta.phase)
				if (prow === undefined) {
					throw new GateFailure("AA01_RP13_ADAPTER", `detail lacks RP13_PHASE ${meta.phase}`)
				}
				if (prow.configRel !== AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} config ${prow.configRel} != registered`)
				}
				if (prow.configSha !== rp13ConfigSha) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} config SHA does not match the frozen binding config`)
				}
				if (prow.suiteSha !== suiteSha) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} suite digest does not match the frozen consumer suite`)
				}
				if (prow.reducerSha !== meta.reducerSha) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} reducer digest != recomputed ${meta.role} source`)
				}
				if (prow.hostArtifactDigest !== host.artifactDigest || prow.hostReportDigest !== host.reportDigest) {
					throw new GateFailure(
						"AA01_RP13_ADAPTER",
						`RP-13 ${meta.phase} host digest differs from the host row (host bytes changed between phases)`,
					)
				}
				if (prow.consumerOutFile !== `pm-${runId}-${meta.phase}-consumer-out.json`) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} consumer-out file name is not the registered name`)
				}
				const outBytes = artifactBytes(`RP13_CONSUMER_OUT:${meta.phase}`)
				if (sha256(outBytes) !== prow.consumerOutDigest) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} consumer-out digest does not match the actual bytes`)
				}
				let cout: {
					mode?: unknown
					runId?: unknown
					artifactSha256?: unknown
					emissions?: ReadonlyArray<{ role?: unknown; sha256?: unknown; bytesBase64?: unknown }>
				} | null = null
				try {
					cout = JSON.parse(outBytes.toString("utf8")) as typeof cout
				} catch {
					cout = null
				}
				if (cout === null || cout.mode !== "fresh_pair" || cout.runId !== runId) {
					throw new GateFailure(
						"AA01_RP13_ADAPTER",
						`RP-13 ${meta.phase} consumer observations are not a fresh_pair observation for this run`,
					)
				}
				if (cout.artifactSha256 !== host.artifactDigest) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} consumer artifact digest != host artifact digest`)
				}
				const creport = parseVitestReport(artifactBytes(`REPORT:${meta.phase}`))
				if (meta.role !== "variant") {
					const cschema = validateReportSchema(creport)
					if (!cschema.ok) {
						throw new GateFailure(
							"AA01_RP13_ADAPTER",
							`RP-13 ${meta.phase} raw report is not schema-valid: ${cschema.why}`,
						)
					}
					if (countFailed(creport) !== 0 || countSkipped(creport) !== 0) {
						throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} raw report carries failed/skipped cases`)
					}
					if (
						creport === null ||
						creport.numTotalTests !== AA01C3C4_RP13_CONSUMER_TOTAL ||
						creport.numPassedTests !== AA01C3C4_RP13_CONSUMER_TOTAL
					) {
						throw new GateFailure(
							"AA01_RP13_ADAPTER",
							`RP-13 ${meta.phase} raw report is not the ${AA01C3C4_RP13_CONSUMER_TOTAL}/${AA01C3C4_RP13_CONSUMER_TOTAL} zero-skip report (total=${String(creport?.numTotalTests)} passed=${String(creport?.numPassedTests)})`,
						)
					}
				} else {
					const failedTitles = (creport?.testResults ?? []).flatMap((f) =>
						(f.assertionResults ?? []).filter((a) => a.status === "failed").map((a) => a.title ?? ""),
					)
					if (failedTitles.length === 0) {
						throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} raw report shows no failed case`)
					}
					for (const failedTitle of failedTitles) {
						if (!baselineTitles.has(failedTitle)) {
							throw new GateFailure(
								"AA01_RP13_ADAPTER",
								`RP-13 ${meta.phase} failed a case that is not a baseline case (collateral must be a real suite case): ${failedTitle.slice(0, 60)}`,
							)
						}
					}
				}
				const emissions = cout.emissions ?? []
				for (const pair of AA01_RP13_EXPECTED_JOINS) {
					const joinRow = rp13Joins.find((j) => j.phase === meta.phase && j.consumerRole === pair.consumerRole)
					if (joinRow === undefined) {
						if (meta.role !== "variant") {
							throw new GateFailure(
								"AA01_RP13_ADAPTER",
								`RP-13 ${meta.phase} lacks the host/consumer join for ${pair.consumerRole}`,
							)
						}
						continue
					}
					if (joinRow.hostCase !== pair.caseId || joinRow.hostRole !== pair.hostRole) {
						throw new GateFailure(
							"AA01_RP13_ADAPTER",
							`RP-13 ${meta.phase} join row for ${pair.consumerRole} names ${joinRow.hostCase}/${joinRow.hostRole} != registered`,
						)
					}
					const hostResp = rp13CaseById.get(pair.caseId)?.responses?.find((r) => r.role === pair.hostRole)
					const emitted = emissions.find((e) => e.role === pair.consumerRole)
					if (hostResp === undefined || emitted === undefined) {
						throw new GateFailure(
							"AA01_RP13_ADAPTER",
							`RP-13 ${meta.phase} join for ${pair.consumerRole} lacks a host response or a consumer emission`,
						)
					}
					if (emitted.bytesBase64 !== hostResp.bytesBase64 || emitted.sha256 !== hostResp.sha256) {
						throw new GateFailure(
							"AA01_RP13_ADAPTER",
							`RP-13 ${meta.phase} consumer emission bytes do not equal the host response bytes for ${pair.consumerRole}`,
						)
					}
					if (joinRow.sha256 !== hostResp.sha256) {
						throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} join row sha256 != host response sha256`)
					}
				}
				const traceBytes = artifactBytes(`RP13_TRACE:${meta.phase}`)
				let traceRecords: Array<{ role?: unknown; path?: unknown; sha256?: unknown }> = []
				try {
					const parsedTrace = JSON.parse(traceBytes.toString("utf8")) as { records?: unknown }
					traceRecords = Array.isArray(parsedTrace.records) ? (parsedTrace.records as typeof traceRecords) : []
				} catch {
					traceRecords = []
				}
				const recOf = (role: string) => traceRecords.filter((x) => x.role === role)
				const reducerRecs = recOf("reducer")
				const suiteRecs = recOf("suite")
				const reducerRec = reducerRecs[0]
				if (
					reducerRecs.length !== 1 ||
					typeof reducerRec?.path !== "string" ||
					typeof reducerRec.sha256 !== "string" ||
					!reducerRec.path.includes(rp13WorktreeMarker) ||
					!reducerRec.path.endsWith(`/${spec.file}`) ||
					reducerRec.sha256 !== meta.reducerSha
				) {
					throw new GateFailure(
						"AA01_RP13_ADAPTER",
						`RP-13 ${meta.phase} loader trace does not show the owned-worktree reducer ${spec.file}`,
					)
				}
				const suiteRec = suiteRecs[0]
				if (
					suiteRecs.length !== 1 ||
					typeof suiteRec?.path !== "string" ||
					typeof suiteRec.sha256 !== "string" ||
					!suiteRec.path.includes(rp13WorktreeMarker) ||
					!suiteRec.path.endsWith(`/${spec.suite}`) ||
					suiteRec.sha256 !== suiteSha
				) {
					throw new GateFailure(
						"AA01_RP13_ADAPTER",
						`RP-13 ${meta.phase} loader trace does not show the owned-worktree consumer suite`,
					)
				}
				if (recOf("escape").length !== 0) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} loader trace records a reducer escape`)
				}
				for (const rec of recOf("source")) {
					const p = typeof rec.path === "string" ? rec.path : ""
					if (!p.includes(rp13WorktreeMarker)) {
						throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} loaded source outside the owned worktree: ${p}`)
					}
				}
				const loadReducerRow = rp13Loads.find((l) => l.phase === meta.phase && l.role === "reducer")
				if (loadReducerRow === undefined || loadReducerRow.file !== spec.file || loadReducerRow.sha256 !== meta.reducerSha) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} lacks a matching RP13_LOAD reducer row`)
				}
				const loadSuiteRow = rp13Loads.find((l) => l.phase === meta.phase && l.role === "suite")
				if (loadSuiteRow === undefined || loadSuiteRow.file !== spec.suite || loadSuiteRow.sha256 !== suiteSha) {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} lacks a matching RP13_LOAD suite row`)
				}
				const graphRow = rp13Graphs.get(meta.phase)
				if (graphRow === undefined || graphRow.escapes !== "0") {
					throw new GateFailure("AA01_RP13_ADAPTER", `RP-13 ${meta.phase} lacks a zero-escape RP13_GRAPH row`)
				}
			}
		}
		for (const joinRow of rp13Joins) {
			if (!webviewPhaseNames.has(joinRow.phase)) {
				throw new GateFailure("AA01_RP13_ADAPTER", `detail carries an RP13_JOIN row for an unselected phase ${joinRow.phase}`)
			}
		}
		for (const loadRow of rp13Loads) {
			if (!webviewPhaseNames.has(loadRow.phase)) {
				throw new GateFailure("AA01_RP13_ADAPTER", `detail carries an RP13_LOAD row for an unselected phase ${loadRow.phase}`)
			}
		}
		for (const graphPhase of rp13Graphs.keys()) {
			if (!webviewPhaseNames.has(graphPhase)) {
				throw new GateFailure("AA01_RP13_ADAPTER", `detail carries an RP13_GRAPH row for an unselected phase ${graphPhase}`)
			}
		}
		for (const phase of webviewPhaseNames) {
			if (!rp13Phases.has(phase)) {
				throw new GateFailure("AA01_RP13_ADAPTER", `webview-adapter phase ${phase} carries no RP13_PHASE row`)
			}
		}
	}
	const registeredFiles = new Set(
		AA01C3C4_PRODUCTION_VARIANTS.filter((v) => registeredIds.has(v.id)).map((v) => v.file),
	)
	for (const file of registeredFiles) {
		const now = sha256(read(join(ROOT, file)))
		if (!conservedFiles.has(file)) throw new GateFailure("AA01_DETAIL_INTEGRITY", `detail lacks SOURCE_CONSERVED for ${file}`)
		if (conservedFiles.get(file) !== now) throw new GateFailure("AA01_DETAIL_INTEGRITY", `SOURCE_CONSERVED for ${file} does not match current bytes`)
	}
}

export function validateAa01GateSemantics(
	gate: VtkAaExternalGateSpec,
	target: VtkAaTargetSpec,
	map: Map<string, string>,
	outDir?: string,
	options?: { requireScopes?: boolean; expectedRun?: string },
): void {
	if (gate.gateId === "formal-verify") {
		aa01RequireExact(map, gate.gateId, "AA01_FORMAL_VERIFY", "PASS")
		aa01RequireExact(map, gate.gateId, "AA01_VERIFIED", String(target.expectedVerified))
		aa01RequireExact(map, gate.gateId, "AA01_ERRORS", "0")
		aa01RequireExact(map, gate.gateId, "AA01_TIMEOUTS", "0")
		aa01RequireExact(map, gate.gateId, "AA01_AUDIT_FINDINGS", "0")
		aa01RequireExact(map, gate.gateId, "AA01_NO_BYPASS_STATIC_SCAN", "CLEAN")
		aa01RequireExact(map, gate.gateId, "AA01_REQUIRED_LEMMAS", String(target.requiredLemmas))
		aa01RequireExact(map, gate.gateId, "AA01_MISSING_LEMMAS", "0")
		aa01RequireExact(map, gate.gateId, "AA01_REQUIRED_WITNESSES", String(target.requiredWitnesses))
		aa01RequireExact(map, gate.gateId, "AA01_MISSING_WITNESSES", "0")
		const lemmaCount = Number(map.get("AA01_LEMMA_COUNT") ?? "NaN")
		const witnessCount = Number(map.get("AA01_WITNESS_METHOD_COUNT") ?? "NaN")
		if (!Number.isInteger(lemmaCount) || lemmaCount < target.requiredLemmas) {
			throw new GateFailure("AA01_FORMAL_ROSTER", `lemma count ${String(map.get("AA01_LEMMA_COUNT"))} does not cover required ${target.requiredLemmas}`)
		}
		if (!Number.isInteger(witnessCount) || witnessCount < target.requiredWitnesses) {
			throw new GateFailure("AA01_FORMAL_ROSTER", `witness count ${String(map.get("AA01_WITNESS_METHOD_COUNT"))} does not cover required ${target.requiredWitnesses}`)
		}
	}
	if (gate.gateId === "proof-mutation") {
		aa01RequireExact(map, gate.gateId, "AA01_PROOF_MUTATION_LAYER", "PASS")
		const ids = (map.get("AA01_PROOF_MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.proofMutantIds.length || ids.some((id, i) => id !== target.proofMutantIds[i])) {
			throw new GateFailure("AA01_PROOF_MUTATION_ROSTER", "proof mutant id roster != registered roster")
		}
		aa01RequireExact(map, gate.gateId, "AA01_PROOF_MUTANTS_KILLED", `${target.proofMutantIds.length}/${target.proofMutantIds.length}`)
		for (const id of target.proofMutantIds) {
			aa01RequireExact(map, gate.gateId, aa01ProofMutantKey(id), "KILLED")
		}
		aa01RequireExact(map, gate.gateId, "AA01_PROOF_RESTORATION", "PASS")
		aa01RequireExact(map, gate.gateId, "AA01_PROOF_RESTORED_SHA256", target.modelSha256)
		aa01RequireExact(map, gate.gateId, "AA01_PROOF_DAFNY_VERSION", target.dafnyVersion)
	}
	if (gate.gateId === "correspondence") {
		aa01RequireExact(map, gate.gateId, "AA01C3C4_CORRESPONDENCE", "PASS")
		aa01RequireExact(
			map,
			gate.gateId,
			"AA01C3C4_ROSTER_SHA256",
			sha256(read(join(ROOT, "tools/formal-verification/verification/aa01c3c4.roster.ts"))),
		)
		aa01RequireExact(
			map,
			gate.gateId,
			"AA01C3C4_ROSTER_SUITE_DIGEST",
			aa01SuiteDigest(),
		)
		const requiredSorted = [...target.requiredRowIds].sort().join(",")
		aa01RequireExact(map, gate.gateId, "AA01C3C4_REQUIRED_ROW_IDS", requiredSorted)
		aa01RequireExact(map, gate.gateId, "AA01C3C4_REQUIRED_PASSED", `${target.requiredRowIds.length}/${target.requiredRowIds.length}`)
		aa01RequireExact(map, gate.gateId, "AA01C3C4_ROW_TOTAL", String(target.rosterRowIds.length))
		for (const id of target.rosterRowIds) {
			aa01RequireExact(map, gate.gateId, aa01RowKey(id), "PASS")
		}
		aa01RequireExact(map, gate.gateId, "AA01C3C4_DETAIL", "correspondence-detail.txt")
		const detailSha = map.get("AA01C3C4_DETAIL_SHA256") ?? ""
		if (!/^[0-9a-f]{64}$/.test(detailSha)) {
			throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", "correspondence receipt carries no valid detail digest")
		}
		if (outDir !== undefined) {
			aa01VerifyDetailIntegrity(outDir, "correspondence-detail.txt", detailSha)
			aa01VerifyCorrespondenceDetail(outDir, target, map, options)
		}
	}
	if (gate.gateId === "production-mutation") {
		aa01RequireExact(map, gate.gateId, "AA01C3C4_PRODUCTION_MUTATION_LAYER", "PASS")
		aa01RequireExact(
			map,
			gate.gateId,
			"AA01C3C4_PM_ROSTER_SHA256",
			sha256(read(join(ROOT, "tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts"))),
		)
		const ids = (map.get("AA01C3C4_PRODUCTION_MUTANT_IDS") ?? "").split(",")
		if (ids.length !== target.productionMutantIds.length || ids.some((id, i) => id !== target.productionMutantIds[i])) {
			throw new GateFailure("AA01_PRODUCTION_MUTATION_ROSTER", "production mutant id roster != registered roster")
		}
		aa01RequireExact(map, gate.gateId, "AA01C3C4_PRODUCTION_MUTANTS_KILLED", `${target.productionMutantIds.length}/${target.productionMutantIds.length}`)
		aa01RequireExact(map, gate.gateId, "AA01C3C4_PRODUCTION_DETAIL", "production-mutants-detail.txt")
		const detailSha = map.get("AA01C3C4_PRODUCTION_DETAIL_SHA256") ?? ""
		if (!/^[0-9a-f]{64}$/.test(detailSha)) {
			throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", "production-mutation receipt carries no valid detail digest")
		}
		if (outDir !== undefined) {
			aa01VerifyDetailIntegrity(outDir, "production-mutants-detail.txt", detailSha)
			aa01VerifyProductionDetail(outDir, target, map)
		}
	}
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1 — INDEPENDENT REQUIRED-COVERAGE GUARD (P0-Q1).
 *
 * The canonical AA target must fail closed on MISSING CONTRACTUAL COVERAGE. The
 * required obligations are frozen in `aa01c3c4c1.required-coverage.ts` and are
 * NEVER derived from whichever mutants/tests the producer happens to implement.
 *
 * The guard enforces independent obligation set equality for proof families,
 * protections, correspondence rows and controls; single-family ownership; a
 * resolved production disposition map (no unresolved NOT_ESTABLISHED); abstract
 * exclusions only where permitted; and every required scope subproperty carried
 * by a registered correspondence row.
 */
export interface Aa01CoverageDiagnosis {
	readonly ok: boolean
	readonly missingProofFamilies: readonly string[]
	readonly extraProofFamilies: readonly string[]
	readonly missingProtections: readonly string[]
	readonly extraProtections: readonly string[]
	readonly unresolvedProtections: readonly string[]
	readonly duplicateMappings: readonly string[]
	readonly missingRows: readonly string[]
	readonly extraRows: readonly string[]
	readonly missingControls: readonly string[]
	readonly extraControls: readonly string[]
	readonly missingSubproperties: readonly string[]
}

function aa01SetDiff(a: readonly string[], b: readonly string[]): string[] {
	const bs = new Set(b)
	return [...new Set(a)].filter((x) => !bs.has(x)).sort()
}

function aa01Duplicates(values: readonly string[]): string[] {
	const seen = new Set<string>()
	const dup = new Set<string>()
	for (const v of values) {
		if (seen.has(v)) dup.add(v)
		seen.add(v)
	}
	return [...dup].sort()
}

export function diagnoseAa01RequiredCoverage(
	target: VtkAaTargetSpec,
	dispositions: readonly Aa01ProductionDisposition[] = AA01C3C4C1_PRODUCTION_DISPOSITIONS,
	coveredFamilyList: readonly string[] = [],
): Aa01CoverageDiagnosis {
	const requiredProtections = AA01C3C4C1_REQUIRED_PROTECTIONS.map((p) => p.id)
	const mappedProtections = dispositions.map((d) => d.protection)

	const coveredFamilies = new Set<string>(coveredFamilyList)
	const requiredFamilies = [...AA01C3C4C1_REQUIRED_PROOF_FAMILIES]
	const missingProofFamilies = aa01SetDiff(requiredFamilies, [...coveredFamilies])
	const extraProofFamilies = aa01SetDiff([...coveredFamilies], requiredFamilies)

	const missingProtections = aa01SetDiff(requiredProtections, mappedProtections)
	const extraProtections = aa01SetDiff(mappedProtections, requiredProtections)
	const duplicateMappings = aa01Duplicates(mappedProtections)

	const familyOwners = new Map<string, number>()
	for (const protection of AA01C3C4C1_REQUIRED_PROTECTIONS) {
		for (const family of protection.proofFamilies) {
			familyOwners.set(family, (familyOwners.get(family) ?? 0) + 1)
		}
	}
	const duplicatedFamilies = [...familyOwners.entries()].filter(([, n]) => n > 1).map(([f]) => f)

	const unresolvedProtections: string[] = []
	for (const d of dispositions) {
		const required = AA01C3C4C1_REQUIRED_PROTECTIONS.find((p) => p.id === d.protection)
		const isUnresolved = d.disposition === "NOT_ESTABLISHED"
		const illegalAbstract = d.disposition === "ABSTRACT_ONLY_EXCLUSION" && required?.abstractExclusionPermitted !== true
		if (isUnresolved || illegalAbstract) unresolvedProtections.push(d.protection)
	}
	for (const f of duplicatedFamilies) unresolvedProtections.push(`DUPLICATE_FAMILY_OWNER:${f}`)

	const requiredRows = [...AA01C3C4C1_REQUIRED_ROW_IDS]
	const requiredControls = [...AA01C3C4C1_REQUIRED_CONTROL_IDS]
	const missingRows = aa01SetDiff(requiredRows, [...target.requiredRowIds])
	const extraRows = aa01SetDiff([...target.requiredRowIds], requiredRows)
	const declaredControls = target.rosterRowIds.filter((id) => id.startsWith("C-"))
	const missingControls = aa01SetDiff(requiredControls, declaredControls)
	const extraControls = aa01SetDiff(declaredControls, requiredControls)
	const missingSubproperties = AA01C3C4C1_REQUIRED_SUBPROPERTIES.filter((sp) => !target.rosterRowIds.includes(sp.row)).map(
		(sp) => sp.id,
	)

	return {
		ok:
			missingProofFamilies.length === 0 &&
			extraProofFamilies.length === 0 &&
			missingProtections.length === 0 &&
			extraProtections.length === 0 &&
			duplicateMappings.length === 0 &&
			unresolvedProtections.length === 0 &&
			missingRows.length === 0 &&
			extraRows.length === 0 &&
			missingControls.length === 0 &&
			extraControls.length === 0 &&
			missingSubproperties.length === 0,
		missingProofFamilies,
		extraProofFamilies,
		missingProtections,
		extraProtections,
		unresolvedProtections,
		duplicateMappings,
		missingRows,
		extraRows,
		missingControls,
		extraControls,
		missingSubproperties,
	}
}

export function assertAa01RequiredCoverage(
	target: VtkAaTargetSpec,
	dispositions: readonly Aa01ProductionDisposition[] = AA01C3C4C1_PRODUCTION_DISPOSITIONS,
	coveredFamilyList?: readonly string[],
): Aa01CoverageDiagnosis {
	const diag = diagnoseAa01RequiredCoverage(target, dispositions, coveredFamilyList)
	if (diag.missingProofFamilies.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY",
			`required proof families not covered by any production protection: ${diag.missingProofFamilies.join(",")}`,
		)
	}
	if (diag.duplicateMappings.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_DUPLICATE_MAPPING",
			`required protection mapped more than once: ${diag.duplicateMappings.join(",")}`,
		)
	}
	if (diag.missingProtections.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_MISSING_PROTECTION",
			`required protections absent from the production disposition map: ${diag.missingProtections.join(",")}`,
		)
	}
	if (diag.extraProtections.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_EXTRA_PROTECTION",
			`production disposition map carries unregistered protections: ${diag.extraProtections.join(",")}`,
		)
	}
	if (diag.extraProofFamilies.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_EXTRA_PROOF_FAMILY",
			`production mutants cover unregistered proof families: ${diag.extraProofFamilies.join(",")}`,
		)
	}
	if (diag.missingRows.length > 0) {
		throw new GateFailure("AA01_REQUIRED_COVERAGE_MISSING_ROW", `required correspondence rows absent: ${diag.missingRows.join(",")}`)
	}
	if (diag.extraRows.length > 0) {
		throw new GateFailure("AA01_REQUIRED_COVERAGE_EXTRA_ROW", `registered correspondence carries unrequired rows: ${diag.extraRows.join(",")}`)
	}
	if (diag.missingControls.length > 0) {
		throw new GateFailure("AA01_REQUIRED_COVERAGE_MISSING_CONTROL", `required controls absent: ${diag.missingControls.join(",")}`)
	}
	if (diag.extraControls.length > 0) {
		throw new GateFailure("AA01_REQUIRED_COVERAGE_EXTRA_CONTROL", `registered controls carry unrequired controls: ${diag.extraControls.join(",")}`)
	}
	if (diag.missingSubproperties.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_MISSING_SUBPROPERTY",
			`required scope subproperties not carried by a registered row: ${diag.missingSubproperties.join(",")}`,
		)
	}
	if (diag.unresolvedProtections.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_UNRESOLVED",
			`required protections are not established: ${diag.unresolvedProtections.join(",")}`,
		)
	}
	return diag
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — STRUCTURAL PREFLIGHT vs EXECUTED
 * COVERAGE.
 *
 * A static disposition map / roster row is NOT coverage evidence. Structural
 * preflight validates the exact contract, the registrations, the variant
 * ownership partition and the PERMISSIBLE dispositions (guard only where a
 * registered non-mutant guard exists; abstract exclusion only where the frozen
 * contract permits it and a registered exclusion exists). It admits the actual
 * producers without falsely claiming that any family is covered.
 *
 * Executed coverage is derived ONLY from accepted executed records (concrete
 * named-kill production facts and canonically validated non-mutant
 * guard/exclusion records) by `deriveAa01ExecutedCoverage`.
 */
function aa01NonMutantDispositionRegistered(protection: string, disposition: Aa01ProductionDispositionClass): boolean {
	const spec = aa01c3c4c1NonMutantSpec(protection)
	return spec !== null && spec.disposition === disposition
}

export interface Aa01StructuralCoverageDiagnosis {
	readonly ok: boolean
	readonly missingProtections: readonly string[]
	readonly extraProtections: readonly string[]
	readonly duplicateMappings: readonly string[]
	readonly missingProofFamilies: readonly string[]
	readonly duplicatedFamilyOwners: readonly string[]
	readonly illegalDispositions: readonly string[]
	readonly foreignVariants: readonly string[]
	readonly wrongFamilyOwnership: readonly string[]
	readonly missingVariants: readonly string[]
	readonly duplicateVariantOwnership: readonly string[]
	readonly missingRows: readonly string[]
	readonly extraRows: readonly string[]
	readonly missingControls: readonly string[]
	readonly extraControls: readonly string[]
	readonly missingSubproperties: readonly string[]
}

export function diagnoseAa01StructuralCoverage(
	target: VtkAaTargetSpec,
	dispositions: readonly Aa01ProductionDisposition[] = AA01C3C4C1_PRODUCTION_DISPOSITIONS,
): Aa01StructuralCoverageDiagnosis {
	const requiredProtections = AA01C3C4C1_REQUIRED_PROTECTIONS.map((p) => p.id)
	const mappedProtections = dispositions.map((d) => d.protection)
	const missingProtections = aa01SetDiff(requiredProtections, mappedProtections)
	const extraProtections = aa01SetDiff(mappedProtections, requiredProtections)
	const duplicateMappings = aa01Duplicates(mappedProtections)

	const requiredFamilies = [...AA01C3C4C1_REQUIRED_PROOF_FAMILIES]
	const contractOwners = new Map<string, number>()
	for (const p of AA01C3C4C1_REQUIRED_PROTECTIONS) {
		for (const f of p.proofFamilies) contractOwners.set(f, (contractOwners.get(f) ?? 0) + 1)
	}
	const duplicatedFamilyOwners = [...contractOwners.entries()].filter(([, n]) => n > 1).map(([f]) => f)
	const missingProofFamilies = aa01SetDiff(requiredFamilies, [...contractOwners.keys()])

	const variantSpecs = new Map(AA01C3C4_PRODUCTION_VARIANTS.map((v) => [v.id, v]))
	const variantOwners = new Map<string, number>()
	const foreignVariants: string[] = []
	const wrongFamilyOwnership: string[] = []
	const illegalDispositions: string[] = []
	for (const d of dispositions) {
		const required = AA01C3C4C1_REQUIRED_PROTECTIONS.find((p) => p.id === d.protection)
		if (d.disposition === "NOT_ESTABLISHED") {
			illegalDispositions.push(`${d.protection}:NOT_ESTABLISHED`)
			continue
		}
		if (d.disposition === "ABSTRACT_ONLY_EXCLUSION") {
			if (required?.abstractExclusionPermitted !== true) illegalDispositions.push(`${d.protection}:ABSTRACT_NOT_PERMITTED`)
			if (!aa01NonMutantDispositionRegistered(d.protection, "ABSTRACT_ONLY_EXCLUSION")) {
				illegalDispositions.push(`${d.protection}:ABSTRACT_UNREGISTERED`)
			}
		}
		if (d.disposition === "VERIFIED_ACTUAL_GUARD") {
			if (required !== undefined && required.proofFamilies.length === 0) {
				illegalDispositions.push(`${d.protection}:GUARD_WITHOUT_FAMILY`)
			}
			if (!aa01NonMutantDispositionRegistered(d.protection, "VERIFIED_ACTUAL_GUARD")) {
				illegalDispositions.push(`${d.protection}:GUARD_UNREGISTERED`)
			}
		}
		if (d.disposition !== "KILLED_CONCRETE_MUTANT") {
			if (d.variants.length > 0) illegalDispositions.push(`${d.protection}:VARIANT_ON_NON_CONCRETE`)
			continue
		}
		if (d.variants.length === 0) {
			illegalDispositions.push(`${d.protection}:NO_REGISTERED_VARIANT`)
			continue
		}
		const covered = new Set<string>()
		for (const id of d.variants) {
			const vs = variantSpecs.get(id)
			if (vs === undefined) {
				foreignVariants.push(id)
				continue
			}
			variantOwners.set(id, (variantOwners.get(id) ?? 0) + 1)
			if (required === undefined) continue
			const outside = vs.families.filter((f) => !required.proofFamilies.includes(f))
			if (outside.length > 0) wrongFamilyOwnership.push(`${d.protection}:${id}:${outside.join("+")}`)
			if (required.proofFamilies.length === 0 && vs.families.length > 0) {
				wrongFamilyOwnership.push(`${d.protection}:${id}:EXTRA_FAMILY`)
			}
			for (const f of vs.families) covered.add(f)
		}
		if (required !== undefined) {
			const unowned = required.proofFamilies.filter((f) => !covered.has(f))
			if (unowned.length > 0) wrongFamilyOwnership.push(`${d.protection}:UNOWNED:${unowned.join("+")}`)
		}
	}
	for (const spec of AA01C3C4C1_NON_MUTANT_PROTECTIONS) {
		const required = AA01C3C4C1_REQUIRED_PROTECTIONS.find((p) => p.id === spec.protection)
		if (required === undefined) {
			illegalDispositions.push(`${spec.protection}:REGISTRY_UNKNOWN_PROTECTION`)
			continue
		}
		if (
			aa01SetDiff(spec.proofFamilies, required.proofFamilies).length > 0 ||
			aa01SetDiff(required.proofFamilies, spec.proofFamilies).length > 0
		) {
			illegalDispositions.push(`${spec.protection}:REGISTRY_FAMILY_MISMATCH`)
		}
	}
	const registeredIds = AA01C3C4_PRODUCTION_VARIANTS.map((v) => v.id)
	const missingVariants = registeredIds.filter((id) => !variantOwners.has(id))
	const duplicateVariantOwnership = [...variantOwners.entries()].filter(([, n]) => n > 1).map(([id]) => id)

	const requiredRows = [...AA01C3C4C1_REQUIRED_ROW_IDS]
	const requiredControls = [...AA01C3C4C1_REQUIRED_CONTROL_IDS]
	const missingRows = aa01SetDiff(requiredRows, [...target.requiredRowIds])
	const extraRows = aa01SetDiff([...target.requiredRowIds], requiredRows)
	const declaredControls = target.rosterRowIds.filter((id) => id.startsWith("C-"))
	const missingControls = aa01SetDiff(requiredControls, declaredControls)
	const extraControls = aa01SetDiff(declaredControls, requiredControls)
	const missingSubproperties = AA01C3C4C1_REQUIRED_SUBPROPERTIES.filter((sp) => !target.rosterRowIds.includes(sp.row)).map(
		(sp) => sp.id,
	)

	return {
		ok:
			missingProtections.length === 0 &&
			extraProtections.length === 0 &&
			duplicateMappings.length === 0 &&
			missingProofFamilies.length === 0 &&
			duplicatedFamilyOwners.length === 0 &&
			illegalDispositions.length === 0 &&
			foreignVariants.length === 0 &&
			wrongFamilyOwnership.length === 0 &&
			missingVariants.length === 0 &&
			duplicateVariantOwnership.length === 0 &&
			missingRows.length === 0 &&
			extraRows.length === 0 &&
			missingControls.length === 0 &&
			extraControls.length === 0 &&
			missingSubproperties.length === 0,
		missingProtections,
		extraProtections,
		duplicateMappings,
		missingProofFamilies,
		duplicatedFamilyOwners,
		illegalDispositions,
		foreignVariants,
		wrongFamilyOwnership,
		missingVariants,
		duplicateVariantOwnership,
		missingRows,
		extraRows,
		missingControls,
		extraControls,
		missingSubproperties,
	}
}

export function assertAa01StructuralCoverage(
	target: VtkAaTargetSpec,
	dispositions: readonly Aa01ProductionDisposition[] = AA01C3C4C1_PRODUCTION_DISPOSITIONS,
): Aa01StructuralCoverageDiagnosis {
	const diag = diagnoseAa01StructuralCoverage(target, dispositions)
	const reject = (boundary: string, detail: string, list: readonly string[]): void => {
		if (list.length > 0) throw new GateFailure(boundary, detail)
	}
	reject(
		"AA01_REQUIRED_COVERAGE_MISSING_PROTECTION",
		`required protections absent from the production disposition map: ${diag.missingProtections.join(",")}`,
		diag.missingProtections,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_EXTRA_PROTECTION",
		`production disposition map carries unregistered protections: ${diag.extraProtections.join(",")}`,
		diag.extraProtections,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_DUPLICATE_MAPPING",
		`required protection mapped more than once: ${diag.duplicateMappings.join(",")}`,
		diag.duplicateMappings,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY",
		`required proof families not owned by any production protection: ${diag.missingProofFamilies.join(",")}`,
		diag.missingProofFamilies,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_DUPLICATE_FAMILY_OWNER",
		`required proof family owned by more than one protection: ${diag.duplicatedFamilyOwners.join(",")}`,
		diag.duplicatedFamilyOwners,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_ILLEGAL_DISPOSITION",
		`impermissible production disposition: ${diag.illegalDispositions.join(",")}`,
		diag.illegalDispositions,
	)
	reject(
		"AA01_PRODUCTION_MUTATION_ROSTER",
		`disposition map names unregistered production variants: ${diag.foreignVariants.join(",")}`,
		diag.foreignVariants,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_WRONG_FAMILY_OWNERSHIP",
		`variant/family ownership inconsistent with the required contract: ${diag.wrongFamilyOwnership.join(",")}`,
		diag.wrongFamilyOwnership,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_DUPLICATE_VARIANT_OWNER",
		`registered production variant owned by more than one protection: ${diag.duplicateVariantOwnership.join(",")}`,
		diag.duplicateVariantOwnership,
	)
	reject(
		"AA01_REQUIRED_COVERAGE_MISSING_VARIANT",
		`registered production variant not owned by any disposition: ${diag.missingVariants.join(",")}`,
		diag.missingVariants,
	)
	reject("AA01_REQUIRED_COVERAGE_MISSING_ROW", `required correspondence rows absent: ${diag.missingRows.join(",")}`, diag.missingRows)
	reject("AA01_REQUIRED_COVERAGE_EXTRA_ROW", `registered correspondence carries unrequired rows: ${diag.extraRows.join(",")}`, diag.extraRows)
	reject("AA01_REQUIRED_COVERAGE_MISSING_CONTROL", `required controls absent: ${diag.missingControls.join(",")}`, diag.missingControls)
	reject("AA01_REQUIRED_COVERAGE_EXTRA_CONTROL", `registered controls carry unrequired controls: ${diag.extraControls.join(",")}`, diag.extraControls)
	reject(
		"AA01_REQUIRED_COVERAGE_MISSING_SUBPROPERTY",
		`required scope subproperties not carried by a registered row: ${diag.missingSubproperties.join(",")}`,
		diag.missingSubproperties,
	)
	return diag
}

export interface Aa01NonMutantValidationResult {
	readonly records: readonly Aa01NonMutantAcceptedRecord[]
	readonly families: readonly string[]
	readonly runId: string
	readonly subjectHead: string
	readonly subjectTree: string
	readonly receiptSha256: string
	readonly detailSha256: string
}

const AA01_NON_MUTANT_RECEIPT_KEYS: ReadonlySet<string> = new Set([
	"AA01C3C4C1_NON_MUTANT_RECORDS",
	"AA01C3C4C1_NON_MUTANT_GATE",
	"AA01C3C4C1_NON_MUTANT_GATE_SHA256",
	"AA01C3C4C1_NON_MUTANT_REGISTRY_SHA256",
	"AA01C3C4C1_NON_MUTANT_MODEL_SHA256",
	"AA01C3C4C1_NON_MUTANT_RUN_ID",
	"AA01C3C4C1_NON_MUTANT_SUBJECT_HEAD",
	"AA01C3C4C1_NON_MUTANT_SUBJECT_TREE",
	"AA01C3C4C1_NON_MUTANT_PROTECTIONS",
	"AA01C3C4C1_NON_MUTANT_FAMILIES",
	"AA01C3C4C1_NON_MUTANT_DETAIL",
	"AA01C3C4C1_NON_MUTANT_DETAIL_SHA256",
])

const AA01_NON_MUTANT_PRODUCER =
	"tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.produce.ts"
const AA01_NON_MUTANT_REGISTRY =
	"tools/formal-verification/verification/aa01c3c4c1.non-mutant-protections.ts"
const AA01_NON_MUTANT_HISTORIC_RUN_IDS: ReadonlySet<string> = new Set([
	"rp08run1",
	"c2run1",
	"c1run3",
	"18fb202a8325de3f",
	"rp13run1",
])

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C2 — CANONICAL NON-MUTANT RECORD
 * VALIDATOR.
 *
 * Fail-closed acceptance of the three registered non-mutant protection records.
 * Every fact is re-derived from the RAW bytes on disk (receipt, detail, raw
 * Vitest reports, raw logs, event/effect artifacts) and from the COMMITTED
 * source digests; a caller-supplied enum, prose or JSON boolean is never proof.
 * Absence at final adjudication is a rejection (`AA01_NON_MUTANT_MISSING`).
 */
export function validateAa01NonMutantRecords(
	outDir: string,
	expectedSubject?: { readonly head: string; readonly tree: string },
	expectedRun?: string,
): Aa01NonMutantValidationResult {
	const receiptPath = join(outDir, "non-mutant-receipt.txt")
	const detailPath = join(outDir, "non-mutant-detail.txt")
	if (!existsSync(receiptPath)) {
		throw new GateFailure("AA01_NON_MUTANT_MISSING", `non-mutant receipt is absent at ${receiptPath}`)
	}
	if (!existsSync(detailPath)) {
		throw new GateFailure("AA01_NON_MUTANT_MISSING", `non-mutant detail is absent at ${detailPath}`)
	}
	const receiptText = readFileSync(receiptPath, "utf8")
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(receiptText)
	} catch (error) {
		throw new GateFailure("AA01_NON_MUTANT_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	for (const key of map.keys()) {
		if (!AA01_NON_MUTANT_RECEIPT_KEYS.has(key)) {
			throw new GateFailure("AA01_NON_MUTANT_RECEIPT", `non-mutant receipt carries an unexpected key '${key}'`)
		}
	}
	for (const key of AA01_NON_MUTANT_RECEIPT_KEYS) {
		if (!map.has(key)) throw new GateFailure("AA01_NON_MUTANT_RECEIPT", `non-mutant receipt lacks required key '${key}'`)
	}
	const req = (key: string, want: string): void => {
		const got = map.get(key)
		if (got !== want) throw new GateFailure("AA01_NON_MUTANT_RECEIPT", `${key}=${String(got)} != required ${want}`)
	}
	req("AA01C3C4C1_NON_MUTANT_RECORDS", "PASS")
	req("AA01C3C4C1_NON_MUTANT_GATE", AA01_NON_MUTANT_PRODUCER)
	req("AA01C3C4C1_NON_MUTANT_GATE_SHA256", sha256(read(join(ROOT, AA01_NON_MUTANT_PRODUCER))))
	req("AA01C3C4C1_NON_MUTANT_REGISTRY_SHA256", sha256(read(join(ROOT, AA01_NON_MUTANT_REGISTRY))))
	req("AA01C3C4C1_NON_MUTANT_MODEL_SHA256", sha256(read(join(ROOT, AA01C3C4C1_FROZEN_MODEL_PATH))))
	if (sha256(read(join(ROOT, AA01C3C4C1_FROZEN_MODEL_PATH))) !== AA01C3C4C1_FROZEN_MODEL_SHA256) {
		throw new GateFailure("AA01_NON_MUTANT_RECEIPT", "frozen model digest is not the required contract digest")
	}
	req(
		"AA01C3C4C1_NON_MUTANT_PROTECTIONS",
		AA01C3C4C1_NON_MUTANT_PROTECTIONS.map((s) => s.protection).join(","),
	)
	req(
		"AA01C3C4C1_NON_MUTANT_FAMILIES",
		AA01C3C4C1_NON_MUTANT_PROTECTIONS.flatMap((s) => [...s.proofFamilies]).join(","),
	)
	req("AA01C3C4C1_NON_MUTANT_DETAIL", "non-mutant-detail.txt")
	const runId = map.get("AA01C3C4C1_NON_MUTANT_RUN_ID") ?? ""
	if (!/^[A-Za-z0-9._-]+$/.test(runId) || runId === "." || runId === "..") {
		throw new GateFailure("AA01_NON_MUTANT_RECEIPT", `non-mutant RUN_ID is unsafe: ${runId}`)
	}
	if (AA01_NON_MUTANT_HISTORIC_RUN_IDS.has(runId)) {
		throw new GateFailure("AA01_NON_MUTANT_RECEIPT", `predecessor run id ${runId} may not be relabelled as a fresh run`)
	}
	// C7-C3-C2 W1.5: the non-mutant RUN may NOT be trusted solely from the
	// record's OWN receipt. At canonical final adjudication the parent
	// production-mutation invocation supplies an INDEPENDENT expected run; a
	// same-subject FOREIGN-run record (even after rehashing) is refused.
	if (expectedRun !== undefined && runId !== expectedRun) {
		throw new GateFailure(
			"AA01_NON_MUTANT_RUN_MISMATCH",
			`non-mutant RUN_ID ${runId} != independent production invocation run ${expectedRun}`,
		)
	}
	const subjectHead = vtk08ValidateSubjectIdentity(map.get("AA01C3C4C1_NON_MUTANT_SUBJECT_HEAD") ?? "", "non-mutant HEAD")
	const subjectTree = vtk08ValidateSubjectIdentity(map.get("AA01C3C4C1_NON_MUTANT_SUBJECT_TREE") ?? "", "non-mutant TREE")
	if (expectedSubject !== undefined) {
		if (subjectHead !== expectedSubject.head) {
			throw new GateFailure("AA01_SUBJECT_MISMATCH", `non-mutant HEAD ${subjectHead} != qualification subject ${expectedSubject.head}`)
		}
		if (subjectTree !== expectedSubject.tree) {
			throw new GateFailure("AA01_SUBJECT_MISMATCH", `non-mutant TREE ${subjectTree} != qualification subject ${expectedSubject.tree}`)
		}
	}
	const detailBytes = readFileSync(detailPath)
	const detailSha = createHash("sha256").update(detailBytes).digest("hex")
	if (detailSha !== map.get("AA01C3C4C1_NON_MUTANT_DETAIL_SHA256")) {
		throw new GateFailure("AA01_NON_MUTANT_DETAIL", "non-mutant detail digest does not match the receipt")
	}
	return aa01ValidateNonMutantDetail({
		outDir,
		detailText: detailBytes.toString("utf8"),
		runId,
		subjectHead,
		subjectTree,
		receiptSha256: sha256(receiptText),
		detailSha256: detailSha,
	})
}

interface Aa01NonMutantDetailInput {
	readonly outDir: string
	readonly detailText: string
	readonly runId: string
	readonly subjectHead: string
	readonly subjectTree: string
	readonly receiptSha256: string
	readonly detailSha256: string
}

function aa01NonMutantDetailFail(message: string): never {
	throw new GateFailure("AA01_NON_MUTANT_DETAIL", message)
}

function aa01ValidateNonMutantDetail(input: Aa01NonMutantDetailInput): Aa01NonMutantValidationResult {
	const { outDir, detailText, runId, subjectHead, subjectTree } = input
	const lines = detailText.split("\n").filter((l) => l.length > 0)
	const protections = new Map<
		string,
		{
			disposition: string
			families: string
			record: Map<string, string>
			cases: Map<string, string>
			sources: Map<string, string>
		}
	>()
	const artifacts = new Map<string, { file: string; sha: string }>()
	let runRows = 0
	let headRows = 0
	let treeRows = 0
	let gateRows = 0
	for (const line of lines) {
		if (line.startsWith("RUN=")) {
			runRows++
			if (line.slice(4) !== runId) aa01NonMutantDetailFail("detail RUN does not equal the receipt run id")
			continue
		}
		if (line.startsWith("SUBJECT_HEAD=")) {
			headRows++
			if (line.slice(13) !== subjectHead) aa01NonMutantDetailFail("detail SUBJECT_HEAD does not equal the receipt subject")
			continue
		}
		if (line.startsWith("SUBJECT_TREE=")) {
			treeRows++
			if (line.slice(13) !== subjectTree) aa01NonMutantDetailFail("detail SUBJECT_TREE does not equal the receipt subject")
			continue
		}
		if (line.startsWith("GATE=")) {
			gateRows++
			if (line.slice(5) !== AA01_NON_MUTANT_PRODUCER) aa01NonMutantDetailFail("detail GATE is not the registered producer")
			continue
		}
		const prot = /^PROTECTION (\S+) DISPOSITION=(\S+) FAMILIES=(.*)$/.exec(line)
		if (prot !== null) {
			const id = prot[1]!
			if (protections.has(id)) aa01NonMutantDetailFail(`duplicate PROTECTION ${id}`)
			protections.set(id, { disposition: prot[2]!, families: prot[3]!, record: new Map(), cases: new Map(), sources: new Map() })
			continue
		}
		const rec = /^RECORD (\S+) (.*)$/.exec(line)
		if (rec !== null) {
			const row = protections.get(rec[1]!)
			if (row === undefined) aa01NonMutantDetailFail(`RECORD row for unknown PROTECTION ${rec[1]}`)
			for (const part of rec[2]!.split(" ")) {
				const eq = part.indexOf("=")
				if (eq <= 0) aa01NonMutantDetailFail("malformed RECORD field")
				if (row.record.has(part.slice(0, eq))) aa01NonMutantDetailFail(`duplicate RECORD field for ${rec[1]}`)
				row.record.set(part.slice(0, eq), part.slice(eq + 1))
			}
			continue
		}
		const caseRow = /^CASE (\S+) id=(\S+) status=(\S+)$/.exec(line)
		if (caseRow !== null) {
			const row = protections.get(caseRow[1]!)
			if (row === undefined) aa01NonMutantDetailFail(`CASE row for unknown PROTECTION ${caseRow[1]}`)
			if (row.cases.has(caseRow[2]!)) aa01NonMutantDetailFail(`duplicate CASE ${caseRow[2]}`)
			row.cases.set(caseRow[2]!, caseRow[3]!)
			continue
		}
		const sourceRow = /^SOURCE (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (sourceRow !== null) {
			const row = protections.get(sourceRow[1]!)
			if (row === undefined) aa01NonMutantDetailFail(`SOURCE row for unknown PROTECTION ${sourceRow[1]}`)
			if (row.sources.has(sourceRow[2]!)) aa01NonMutantDetailFail(`duplicate SOURCE ${sourceRow[2]}`)
			row.sources.set(sourceRow[2]!, sourceRow[3]!)
			continue
		}
		const artifactRow = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (artifactRow !== null) {
			if (artifacts.has(artifactRow[1]!)) aa01NonMutantDetailFail(`duplicate ARTIFACT ${artifactRow[1]}`)
			artifacts.set(artifactRow[1]!, { file: artifactRow[2]!, sha: artifactRow[3]! })
			continue
		}
		aa01NonMutantDetailFail(`unrecognised non-mutant detail line: ${line.slice(0, 100)}`)
	}
	if (runRows !== 1 || headRows !== 1 || treeRows !== 1 || gateRows !== 1) {
		aa01NonMutantDetailFail("detail must carry exactly one RUN / SUBJECT_HEAD / SUBJECT_TREE / GATE row")
	}
	const requiredProtections = AA01C3C4C1_NON_MUTANT_PROTECTIONS.map((s) => s.protection)
	for (const id of requiredProtections) {
		if (!protections.has(id)) aa01NonMutantDetailFail(`detail lacks PROTECTION ${id}`)
	}
	for (const id of protections.keys()) {
		if (!requiredProtections.includes(id)) aa01NonMutantDetailFail(`detail carries an unregistered PROTECTION ${id}`)
	}
	return aa01AcceptNonMutantRecords({ input, protections, artifacts })
}

interface Aa01NonMutantAcceptInput {
	readonly input: Aa01NonMutantDetailInput
	readonly protections: ReadonlyMap<
		string,
		{
			readonly disposition: string
			readonly families: string
			readonly record: ReadonlyMap<string, string>
			readonly cases: ReadonlyMap<string, string>
			readonly sources: ReadonlyMap<string, string>
		}
	>
	readonly artifacts: ReadonlyMap<string, { readonly file: string; readonly sha: string }>
}

function aa01NonMutantReportFail(message: string): never {
	throw new GateFailure("AA01_NON_MUTANT_REPORT", message)
}

function aa01NonMutantEventFail(message: string): never {
	throw new GateFailure("AA01_NON_MUTANT_EFFECT", message)
}

/** Re-derive every raw-report fact from the committed binding (never count-only). */
function aa01ValidateNonMutantReport(spec: Aa01NonMutantProtectionSpecLike, reportBytes: Buffer): void {
	const report = parseVitestReport(reportBytes)
	if (report === null) aa01NonMutantReportFail(`${spec.protection} raw report is unreadable`)
	const schema = validateReportSchema(report)
	if (!schema.ok) aa01NonMutantReportFail(`${spec.protection} raw report schema invalid: ${schema.why}`)
	if (report.numFailedTests !== 0 || countFailed(report) !== 0) {
		aa01NonMutantReportFail(`${spec.protection} raw report records failed tests`)
	}
	if (countSkipped(report) !== 0 || report.numPendingTests !== 0 || report.numTodoTests !== 0) {
		aa01NonMutantReportFail(`${spec.protection} raw report records skipped/pending/todo tests`)
	}
	if (report.numTotalTests !== spec.suiteTotal) {
		aa01NonMutantReportFail(`${spec.protection} raw report total ${report.numTotalTests} != registered ${spec.suiteTotal}`)
	}
	if (report.numPassedTests !== report.numTotalTests) aa01NonMutantReportFail(`${spec.protection} raw report is not all-passed`)
	if (report.testResults.length !== 1) aa01NonMutantReportFail(`${spec.protection} raw report does not carry exactly one suite file`)
	const file = report.testResults[0]!
	const suiteName = file.name.replace(/\\/g, "/")
	if (!suiteName.endsWith(`/${spec.witnessSuite}`) && suiteName !== spec.witnessSuite) {
		aa01NonMutantReportFail(`${spec.protection} raw report suite file ${suiteName} != registered ${spec.witnessSuite}`)
	}
	if (file.assertionResults.length !== spec.suiteTotal) {
		aa01NonMutantReportFail(`${spec.protection} raw report assertion count ${file.assertionResults.length} != complete counters`)
	}
	for (const caseId of spec.requiredCases) {
		const hits = file.assertionResults.filter(
			(a) => a.title.startsWith(`${caseId} `) || a.title.startsWith(`${caseId}:`) || a.title === caseId,
		)
		if (hits.length !== 1) aa01NonMutantReportFail(`${spec.protection} raw report required case ${caseId} appears ${hits.length} times`)
		if (hits[0]!.status !== "passed") aa01NonMutantReportFail(`${spec.protection} raw report required case ${caseId} is not passed`)
	}
	const witnessText = read(join(ROOT, spec.witnessSuite))
	for (const token of spec.requiredNamedAssertions) {
		if (!witnessText.includes(token)) aa01NonMutantReportFail(`${spec.protection} witness lacks named assertion token ${token}`)
	}
}

type Aa01NonMutantProtectionSpecLike = (typeof AA01C3C4C1_NON_MUTANT_PROTECTIONS)[number]

/** Re-derive the RAW event/effect artifact facts for one registered protection. */
function aa01ValidateNonMutantEvent(
	spec: Aa01NonMutantProtectionSpecLike,
	eventBytes: Buffer,
	runId: string,
	subjectHead: string,
	subjectTree: string,
): void {
	let parsed: Record<string, unknown>
	try {
		parsed = JSON.parse(eventBytes.toString("utf8")) as Record<string, unknown>
	} catch {
		aa01NonMutantEventFail(`${spec.protection} event artifact is not readable JSON`)
	}
	const required = spec.requiredEffects ?? {}
	const str = (v: unknown): string => (typeof v === "string" ? v : "")
	if (spec.eventRole === "rp08-event") {
		if (parsed.scopeId !== "RP08-PENDING-CONSERVATION") aa01NonMutantEventFail("RP-08 event artifact scope mismatch")
		if (parsed.proofFamily !== "M08") aa01NonMutantEventFail("RP-08 event artifact proof family mismatch")
		if (parsed.runId !== runId) aa01NonMutantEventFail("RP-08 event artifact run id does not equal the receipt run id")
		const subj = (parsed.subject ?? {}) as Record<string, unknown>
		if (subj.head !== subjectHead || subj.tree !== subjectTree) aa01NonMutantEventFail("RP-08 event artifact subject mismatch")
		if (subj.trackedClean !== true) aa01NonMutantEventFail("RP-08 event artifact subject was not captured tracked-clean")
		const cases = Array.isArray(parsed.cases) ? (parsed.cases as Array<Record<string, unknown>>) : []
		for (const caseId of spec.requiredCases) {
			const c = cases.find((x) => x.caseId === caseId)
			if (c === undefined) aa01NonMutantEventFail(`RP-08 event artifact lacks case ${caseId}`)
			if (c.verdict !== "GREEN") aa01NonMutantEventFail(`RP-08 event artifact case ${caseId} is not GREEN`)
			const events = Array.isArray(c.events) ? (c.events as Array<Record<string, unknown>>) : []
			if (events.length === 0) aa01NonMutantEventFail(`RP-08 event artifact case ${caseId} records no ordered events`)
			let last = -1
			for (const e of events) {
				const seq = typeof e.seq === "number" ? e.seq : NaN
				if (!Number.isFinite(seq) || seq <= last) aa01NonMutantEventFail(`RP-08 event artifact case ${caseId} seq order is not strictly increasing`)
				last = seq
			}
			const counts = (c.counts ?? {}) as Record<string, unknown>
			for (const [key, want] of Object.entries(required[caseId] ?? {})) {
				if (counts[key] !== want) aa01NonMutantEventFail(`RP-08 event artifact case ${caseId} count ${key}=${String(counts[key])} != ${String(want)}`)
			}
			if (caseId === "RP08-1") {
				const ids = (c.identities ?? {}) as Record<string, unknown>
				const m = (ids.m ?? {}) as Record<string, unknown>
				const a = (ids.a ?? {}) as Record<string, unknown>
				const mId = str(m.approvalRequestId)
				const aId = str(a.approvalRequestId)
				if (mId.length === 0 || aId.length === 0) aa01NonMutantEventFail("RP-08 RP08-1 lacks m/a approval identity")
				if (mId === aId) aa01NonMutantEventFail("RP-08 RP08-1 fresh A reuses M's approval identity")
			}
		}
		return
	}
	if (spec.eventRole === "rp14-effect") {
		if (parsed.scopeId !== "RP14-FRESH-OCCURRENCE-ADMISSIBLE") aa01NonMutantEventFail("RP-14 effect artifact scope mismatch")
		if (parsed.proofFamily !== "M20b") aa01NonMutantEventFail("RP-14 effect artifact proof family mismatch")
		if (parsed.runId !== runId) aa01NonMutantEventFail("RP-14 effect artifact run id does not equal the receipt run id")
		const subj = (parsed.subject ?? {}) as Record<string, unknown>
		if (subj.head !== subjectHead || subj.tree !== subjectTree) aa01NonMutantEventFail("RP-14 effect artifact subject mismatch")
		const cases = Array.isArray(parsed.cases) ? (parsed.cases as Array<Record<string, unknown>>) : []
		for (const caseId of spec.requiredCases) {
			const c = cases.find((x) => x.caseId === caseId)
			if (c === undefined) aa01NonMutantEventFail(`RP-14 effect artifact lacks case ${caseId}`)
			if (c.verdict !== "GREEN") aa01NonMutantEventFail(`RP-14 effect artifact case ${caseId} is not GREEN`)
			const effects = (c.effects ?? {}) as Record<string, unknown>
			for (const [key, want] of Object.entries(required[caseId] ?? {})) {
				if (effects[key] !== want) aa01NonMutantEventFail(`RP-14 effect artifact case ${caseId} effect ${key}=${String(effects[key])} != ${String(want)}`)
			}
		}
		return
	}
	aa01ValidateNonMutantBarrier(spec, parsed, runId, subjectHead, subjectTree, required)
}

function aa01ValidateNonMutantBarrier(
	_spec: Aa01NonMutantProtectionSpecLike,
	parsed: Record<string, unknown>,
	runId: string,
	subjectHead: string,
	subjectTree: string,
	required: Readonly<Record<string, Readonly<Record<string, number | boolean | string>>>>,
): void {
	if (parsed.scope_id !== "SP-S02-BARRIER") aa01NonMutantEventFail("RP-03 barrier artifact scope mismatch")
	if (parsed.run_id !== runId) aa01NonMutantEventFail("RP-03 barrier artifact run id does not equal the receipt run id")
	const subj = (parsed.subject ?? {}) as Record<string, unknown>
	if (subj.head !== subjectHead || subj.tree !== subjectTree) aa01NonMutantEventFail("RP-03 barrier artifact subject mismatch")
	const counts = (parsed.counts ?? {}) as Record<string, unknown>
	for (const [key, want] of Object.entries(required["SP-S02-BARRIER"] ?? {})) {
		if (counts[key] !== want) aa01NonMutantEventFail(`RP-03 barrier artifact count ${key}=${String(counts[key])} != ${String(want)}`)
	}
	const observations = Array.isArray(parsed.ordered_observations)
		? (parsed.ordered_observations as Array<Record<string, unknown>>)
		: []
	const before = observations.find((o) => o.stage === "barrier-before-availability-write")
	const after = observations.find((o) => o.stage === "barrier-after-availability-write")
	const managerEntry = observations.find((o) => o.stage === "manager-start-entry")
	const managerOutcome = observations.find((o) => o.stage === "manager-outcome")
	if (before === undefined || after === undefined || managerEntry === undefined || managerOutcome === undefined) {
		aa01NonMutantEventFail("RP-03 barrier artifact lacks an ordered barrier/manager observation")
	}
	if (before.availability === after.availability) {
		aa01NonMutantEventFail("RP-03 barrier artifact records no availability change across the barrier")
	}
	if (managerEntry.mandatorySeatbeltExecutionOnContext !== true) {
		aa01NonMutantEventFail("RP-03 barrier artifact: the runtime-issued mandatory obligation did not reach the manager")
	}
	if (managerOutcome.prepares !== 0 || managerOutcome.supervisors !== 0) {
		aa01NonMutantEventFail("RP-03 barrier artifact: automatic prepare/supervisor occurred despite unavailability")
	}
	if (managerOutcome.resultContainsRefusal !== true) {
		aa01NonMutantEventFail("RP-03 barrier artifact: no seatbelt-required-but-unavailable refusal observed")
	}
}

export interface Aa01ConcreteKillFact {
	readonly variantId: string
	readonly designatedCase: string
	readonly families: readonly string[]
}

export interface Aa01ExecutedCoverage {
	readonly ok: boolean
	readonly creditedProtections: readonly string[]
	readonly creditedFamilies: readonly string[]
	readonly creditedVariants: readonly string[]
	readonly creditedGuards: readonly string[]
	readonly creditedExclusions: readonly string[]
	readonly missingProtections: readonly string[]
	readonly missingFamilies: readonly string[]
	readonly missingVariants: readonly string[]
	readonly recordDigest: string
}

export interface Aa01ExecutedCoverageInput {
	readonly target: VtkAaTargetSpec
	readonly concreteKills: readonly Aa01ConcreteKillFact[]
	readonly nonMutantRecords: readonly Aa01NonMutantAcceptedRecord[]
}

/**
 * ACT-C7-C2 — EXECUTED COVERAGE DERIVATION.
 *
 * Family/protection credit comes ONLY from accepted executed records:
 *   * a concrete disposition is credited only when EVERY registered variant it
 *     declares carries an accepted named-kill fact (and its registered families
 *     match the owning protection);
 *   * a guard/exclusion disposition is credited only through a canonically
 *     validated non-mutant record with the exact registered protection,
 *     disposition and families;
 *   * an unregistered / mismatched non-mutant record is REJECTED (no generic
 *     guard or exclusion fallback exists for any other protection).
 */
/**
 * ACT-C7-C2 — CONCRETE KILL EXTRACTION FROM THE VALIDATED PRODUCTION DETAIL.
 *
 * A concrete disposition is credited only for a registered variant whose
 * validated detail row records the registered designated case as a semantic
 * KILL (VERDICT=KILLED, EXIT=1, DESIGNATED equal to the registered case) AND
 * whose bound raw report shows that designated assertion FAILED. A missing
 * designated concrete failure yields no fact (fail closed, never inferred).
 */
export function aa01AcceptedConcreteKills(outDir: string, target: VtkAaTargetSpec): Aa01ConcreteKillFact[] {
	const detailPath = join(outDir, "production-mutants-detail.txt")
	if (!existsSync(detailPath)) {
		throw new GateFailure("AA01_DETAIL_INTEGRITY", "production detail absent for concrete-kill extraction")
	}
	const rows = new Map<string, Map<string, string>>()
	const artifacts = new Map<string, { file: string; sha: string }>()
	for (const line of readFileSync(detailPath, "utf8").split("\n").filter((l) => l.length > 0)) {
		const variant = /^VARIANT ([A-Za-z0-9_-]+) ([A-Z0-9_]+)=(.*)$/.exec(line)
		if (variant !== null) {
			const id = variant[1]!
			let row = rows.get(id)
			if (row === undefined) {
				row = new Map()
				rows.set(id, row)
			}
			row.set(variant[2]!, variant[3]!)
			continue
		}
		const art = /^ARTIFACT (\S+) file=(\S+) sha256=([0-9a-f]{64})$/.exec(line)
		if (art !== null) artifacts.set(art[1]!, { file: art[2]!, sha: art[3]! })
	}
	const specs = new Map(AA01C3C4_PRODUCTION_VARIANTS.map((v) => [v.id, v]))
	const facts: Aa01ConcreteKillFact[] = []
	for (const id of target.productionMutantIds) {
		const row = rows.get(id)
		const spec = specs.get(id)
		if (row === undefined || spec === undefined) continue
		if (row.get("VERDICT") !== "KILLED") continue
		if (row.get("EXIT") !== "1") continue
		if (row.get("DESIGNATED") !== spec.designatedCase) continue
		if (row.get("SUITE") !== spec.suite) continue
		if (row.get("FAMILIES") !== spec.families.join(",")) continue
		const art = artifacts.get(`REPORT:variant-${id}-mutant`)
		if (art === undefined) continue
		const reportPath = join(outDir, art.file)
		if (!existsSync(reportPath)) continue
		const report = parseVitestReport(readFileSync(reportPath))
		if (report === null) continue
		const failed = report.testResults
			.flatMap((f) => f.assertionResults)
			.find((a) => a.title.startsWith(spec.designatedCase) && a.status === "failed")
		if (failed === undefined) continue
		facts.push({ variantId: id, designatedCase: spec.designatedCase, families: spec.families })
	}
	return facts
}

export function deriveAa01ExecutedCoverage(input: Aa01ExecutedCoverageInput): Aa01ExecutedCoverage {
	const { concreteKills, nonMutantRecords } = input
	const killById = new Map(concreteKills.map((k) => [k.variantId, k] as const))
	const variantSpecs = new Map(AA01C3C4_PRODUCTION_VARIANTS.map((v) => [v.id, v]))
	const acceptedRecordByProtection = new Map<string, Aa01NonMutantAcceptedRecord>()
	for (const record of nonMutantRecords) {
		const spec = aa01c3c4c1NonMutantSpec(record.protection)
		if (spec === null) {
			throw new GateFailure("AA01_NON_MUTANT_RECORD_ILLEGAL", `non-mutant record for unregistered protection ${record.protection}`)
		}
		if (record.disposition !== spec.disposition) {
			throw new GateFailure("AA01_NON_MUTANT_RECORD_ILLEGAL", `non-mutant record ${record.protection} disposition mismatch`)
		}
		if (
			aa01SetDiff(record.proofFamilies, spec.proofFamilies).length > 0 ||
			aa01SetDiff(spec.proofFamilies, record.proofFamilies).length > 0
		) {
			throw new GateFailure("AA01_NON_MUTANT_RECORD_ILLEGAL", `non-mutant record ${record.protection} families mismatch`)
		}
		if (acceptedRecordByProtection.has(record.protection)) {
			throw new GateFailure("AA01_NON_MUTANT_RECORD_ILLEGAL", `duplicate non-mutant record for ${record.protection}`)
		}
		acceptedRecordByProtection.set(record.protection, record)
	}
	const creditedProtections: string[] = []
	const creditedFamilies = new Set<string>()
	const creditedVariants: string[] = []
	const creditedGuards: string[] = []
	const creditedExclusions: string[] = []
	for (const disposition of AA01C3C4C1_PRODUCTION_DISPOSITIONS) {
		const protection = AA01C3C4C1_REQUIRED_PROTECTIONS.find((p) => p.id === disposition.protection)
		if (protection === undefined) continue
		if (disposition.disposition === "KILLED_CONCRETE_MUTANT") {
			if (disposition.variants.length === 0) continue
			let credited = true
			for (const id of disposition.variants) {
				const fact = killById.get(id)
				const vs = variantSpecs.get(id)
				if (fact === undefined || vs === undefined) {
					credited = false
					break
				}
				if (fact.designatedCase !== vs.designatedCase) {
					credited = false
					break
				}
				if (aa01SetDiff(fact.families, vs.families).length > 0 || aa01SetDiff(vs.families, fact.families).length > 0) {
					credited = false
					break
				}
				if (vs.families.some((f) => !protection.proofFamilies.includes(f))) {
					credited = false
					break
				}
			}
			if (!credited) continue
			creditedProtections.push(disposition.protection)
			for (const id of disposition.variants) {
				creditedVariants.push(id)
				for (const f of killById.get(id)!.families) creditedFamilies.add(f)
			}
			continue
		}
		const record = acceptedRecordByProtection.get(disposition.protection)
		if (record === undefined) continue
		if (record.disposition !== disposition.disposition) continue
		creditedProtections.push(disposition.protection)
		for (const f of record.proofFamilies) creditedFamilies.add(f)
		if (record.disposition === "VERIFIED_ACTUAL_GUARD") creditedGuards.push(disposition.protection)
		else creditedExclusions.push(disposition.protection)
	}
	const requiredProtections = AA01C3C4C1_REQUIRED_PROTECTIONS.map((p) => p.id)
	const requiredFamilies = [...AA01C3C4C1_REQUIRED_PROOF_FAMILIES]
	const requiredVariants = AA01C3C4_PRODUCTION_VARIANTS.filter((v) => {
		const guardedFamily = AA01C3C4C1_NON_MUTANT_PROTECTIONS.some((s) =>
			v.families.some((f) => s.proofFamilies.includes(f)),
		)
		return v.families.length === 0 || !guardedFamily
	}).map((v) => v.id)
	const missingProtections = aa01SetDiff(requiredProtections, creditedProtections)
	const missingFamilies = aa01SetDiff(requiredFamilies, [...creditedFamilies])
	const missingVariants = aa01SetDiff(requiredVariants, creditedVariants)
	const recordDigest = createHash("sha256")
		.update(
			JSON.stringify({
				creditedProtections: [...creditedProtections].sort(),
				creditedFamilies: [...creditedFamilies].sort(),
				creditedVariants: [...creditedVariants].sort(),
				creditedGuards: [...creditedGuards].sort(),
				creditedExclusions: [...creditedExclusions].sort(),
				records: nonMutantRecords.map((r) => [r.protection, r.recordDigest]),
			}),
		)
		.digest("hex")
	return {
		ok: missingProtections.length === 0 && missingFamilies.length === 0 && missingVariants.length === 0,
		creditedProtections,
		creditedFamilies: [...creditedFamilies].sort(),
		creditedVariants,
		creditedGuards,
		creditedExclusions,
		missingProtections,
		missingFamilies,
		missingVariants,
		recordDigest,
	}
}

export function assertAa01ExecutedCoverage(coverage: Aa01ExecutedCoverage): void {
	if (coverage.missingFamilies.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY",
			`executed evidence does not cover required proof families: ${coverage.missingFamilies.join(",")}`,
		)
	}
	if (coverage.missingProtections.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_MISSING_PROTECTION",
			`executed evidence does not cover required protections: ${coverage.missingProtections.join(",")}`,
		)
	}
	if (coverage.missingVariants.length > 0) {
		throw new GateFailure(
			"AA01_REQUIRED_COVERAGE_MISSING_VARIANT",
			`executed evidence does not cover required production variants: ${coverage.missingVariants.join(",")}`,
		)
	}
}

function aa01AcceptNonMutantRecords(args: Aa01NonMutantAcceptInput): Aa01NonMutantValidationResult {
	const { input, protections, artifacts } = args
	const { outDir, runId, subjectHead, subjectTree } = input
	const records: Aa01NonMutantAcceptedRecord[] = []
	for (const spec of AA01C3C4C1_NON_MUTANT_PROTECTIONS) {
		const row = protections.get(spec.protection)!
		if (row.disposition !== spec.disposition) aa01NonMutantDetailFail(`PROTECTION ${spec.protection} disposition mismatch`)
		if (row.families !== spec.proofFamilies.join(",")) aa01NonMutantDetailFail(`PROTECTION ${spec.protection} families mismatch`)
		const expectRecord: Record<string, string> = {
			SUITE: spec.witnessSuite,
			CONFIG: spec.suiteConfig,
			SUITE_SHA256: sha256(read(join(ROOT, spec.witnessSuite))),
			CONFIG_SHA256: sha256(read(join(ROOT, spec.suiteConfig))),
			TOTAL: String(spec.suiteTotal),
		}
		for (const [k, v] of Object.entries(expectRecord)) {
			if (row.record.get(k) !== v) aa01NonMutantDetailFail(`RECORD ${spec.protection} ${k} does not equal the committed binding`)
		}
		if (row.record.size !== Object.keys(expectRecord).length) aa01NonMutantDetailFail(`RECORD ${spec.protection} carries unexpected fields`)
		if (row.cases.size !== spec.requiredCases.length) aa01NonMutantDetailFail(`PROTECTION ${spec.protection} CASE roster size mismatch`)
		for (const caseId of spec.requiredCases) {
			if (row.cases.get(caseId) !== "passed") aa01NonMutantDetailFail(`PROTECTION ${spec.protection} case ${caseId} is not passed`)
		}
		if (row.sources.size !== spec.governingSources.length) {
			aa01NonMutantDetailFail(`PROTECTION ${spec.protection} governing SOURCE roster size mismatch`)
		}
		const sourceDigests: { file: string; sha256: string }[] = []
		for (const src of spec.governingSources) {
			const got = row.sources.get(src.file)
			const actual = sha256(read(join(ROOT, src.file)))
			if (got !== actual) aa01NonMutantDetailFail(`SOURCE ${spec.protection} ${src.file} digest does not equal current committed bytes`)
			sourceDigests.push({ file: src.file, sha256: actual })
		}
		const report = artifacts.get(`REPORT:${spec.protection}`)
		const log = artifacts.get(`LOG:${spec.protection}`)
		const event = artifacts.get(`EVENT:${spec.protection}`)
		if (report === undefined || log === undefined || event === undefined) {
			aa01NonMutantDetailFail(`PROTECTION ${spec.protection} lacks REPORT/LOG/EVENT artifact rows`)
		}
		for (const [alias, art] of [
			[`REPORT:${spec.protection}`, report],
			[`LOG:${spec.protection}`, log],
			[`EVENT:${spec.protection}`, event],
		] as const) {
			const p = join(outDir, art.file)
			if (!existsSync(p)) throw new GateFailure("AA01_NON_MUTANT_DETAIL", `artifact ${alias} file is absent from the run directory`)
			const actual = sha256(readFileSync(p))
			if (actual !== art.sha) throw new GateFailure("AA01_NON_MUTANT_DETAIL", `artifact ${alias} digest does not match the actual bytes`)
		}
		const reportBytes = readFileSync(join(outDir, report.file))
		const parse = parseVitestReport(reportBytes)
		if (parse === null) throw new GateFailure("AA01_NON_MUTANT_REPORT", `${spec.protection} raw report is not a Vitest JSON report`)
		aa01ValidateNonMutantReport(spec, reportBytes)
		const eventBytes = readFileSync(join(outDir, event.file))
		aa01ValidateNonMutantEvent(spec, eventBytes, runId, subjectHead, subjectTree)
		const recordDigest = createHash("sha256")
			.update(
				JSON.stringify({
					protection: spec.protection,
					disposition: spec.disposition,
					families: spec.proofFamilies,
					witness: expectRecord.SUITE_SHA256,
					config: expectRecord.CONFIG_SHA256,
					sources: sourceDigests,
					report: report.sha,
					log: log.sha,
					event: event.sha,
					runId,
					subjectHead,
					subjectTree,
				}),
			)
			.digest("hex")
		records.push({
			protection: spec.protection,
			disposition: spec.disposition,
			proofFamilies: spec.proofFamilies,
			witnessSha256: expectRecord.SUITE_SHA256!,
			configSha256: expectRecord.CONFIG_SHA256!,
			governingSourceDigests: sourceDigests,
			rawReportSha256: report.sha,
			rawLogSha256: log.sha,
			eventArtifactSha256: event.sha,
			runId,
			subjectHead,
			subjectTree,
			recordDigest,
		})
	}
	for (const alias of artifacts.keys()) {
		const known = AA01C3C4C1_NON_MUTANT_PROTECTIONS.flatMap((s) => [
			`REPORT:${s.protection}`,
			`LOG:${s.protection}`,
			`EVENT:${s.protection}`,
		])
		if (!known.includes(alias)) throw new GateFailure("AA01_NON_MUTANT_DETAIL", `detail carries an unexpected ARTIFACT ${alias}`)
	}
	return {
		records,
		families: [...new Set(records.flatMap((r) => [...r.proofFamilies]))],
		runId,
		subjectHead,
		subjectTree,
		receiptSha256: input.receiptSha256,
		detailSha256: input.detailSha256,
	}
}

export function checkAa01RequiredLayers(target: VtkAaTargetSpec): void {
	for (const requiredId of target.requiredExternalGateIds) {
		const matches = target.externalGates.filter((g) => g.gateId === requiredId)
		if (matches.length === 0) {
			throw new GateFailure("AA01_REQUIRED_GATE_MISSING", `required AA layer '${requiredId}' is not registered on target ${target.targetId}`)
		}
		if (matches.length > 1) {
			throw new GateFailure("AA01_REQUIRED_GATE_DUPLICATE", `required AA layer '${requiredId}' is registered ${matches.length} times`)
		}
	}
	if (target.proofMutantIds.length !== AA01_PROOF_MUTANT_IDS.length) {
		throw new GateFailure("AA01_PROOF_MUTATION_ROSTER", `proof mutant roster has ${target.proofMutantIds.length} ids, expected ${AA01_PROOF_MUTANT_IDS.length}`)
	}
	for (const id of AA01_PROOF_MUTANT_IDS) {
		if (!target.proofMutantIds.includes(id)) throw new GateFailure("AA01_PROOF_MUTATION_ROSTER", `proof mutant roster is missing ${id}`)
	}
	if (target.productionMutantIds.length === 0) {
		throw new GateFailure("AA01_PRODUCTION_MUTATION_ROSTER", "production mutant roster is empty")
	}
	for (const id of target.productionMutantIds) {
		if (!AA01C3C4_PRODUCTION_VARIANTS.some((v) => v.id === id)) {
			throw new GateFailure("AA01_PRODUCTION_MUTATION_ROSTER", `production mutant ${id} has no declarative spec`)
		}
	}
	// P0-Q1 (ACT-C7-C2): STRUCTURAL PREFLIGHT ONLY. It validates the exact
	// contract, registrations, variant/family ownership and permissible
	// dispositions; it does NOT credit coverage from the roster/dispositions
	// alone. Executed coverage is derived from accepted executed records at final
	// adjudication (`deriveAa01ExecutedCoverage`).
	assertAa01StructuralCoverage(target)
}

export type Aa01GateRunner = (gate: VtkAaExternalGateSpec, outDir: string) => ToolResponse

export function executeAa01ExternalGate(
	target: VtkAaTargetSpec,
	gate: VtkAaExternalGateSpec,
	outDir: string,
	runner?: Aa01GateRunner,
	expectedSubject?: Vtk08SubjectIdentity,
	expectedRun?: string,
): { gateId: string; status: number | null; receiptSha256: string; outDir: string } {
	if (!existsSync(join(ROOT, gate.gate))) {
		throw new GateFailure("AA01_REQUIRED_GATE_MISSING", `required AA layer '${gate.gateId}' has no producer at ${gate.gate}`)
	}
	const receiptPath = join(outDir, gate.receiptName)
	if (existsSync(receiptPath)) {
		throw new GateFailure("AA01_STALE_RESULT", `pre-existing receipt at ${receiptPath} is not qualification evidence; use a fresh run directory`)
	}
	const actual: Aa01GateRunner =
		runner ??
		((g, dir) =>
			run(
				[bunBin(), g.gate],
				ROOT,
				{
					[g.evidenceEnv]: dir,
					...(expectedSubject === undefined
						? {}
						: {
								AA01_EXPECTED_SUBJECT_HEAD: expectedSubject.head,
								AA01_EXPECTED_SUBJECT_TREE: expectedSubject.tree,
							}),
					...(g.gateId === "correspondence" && expectedRun !== undefined ? { AA01C3C4_RUN_ID: expectedRun } : {}),
				},
				1_800_000,
			))
	const outcome = actual(gate, outDir)
	const stdoutPath = join(outDir, `${gate.gateId}.process.log`)
	writeFileSync(stdoutPath, outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) {
		throw new GateFailure("AA01_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`)
	}
	if (outcome.signal !== null) {
		throw new GateFailure("AA01_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' was signalled (${outcome.signal}); a killed child is not a pass`)
	}
	if (outcome.status !== 0) {
		throw new GateFailure(
			"AA01_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' exited ${String(outcome.status)}; a child PASS string cannot override a failed exit: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	if (!existsSync(receiptPath)) {
		throw new GateFailure("AA01_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`)
	}
	const receiptSha256 = validateAa01GateReceipt(
		gate,
		target,
		read(receiptPath),
		expectedSubject,
		outDir,
		expectedRun !== undefined ? { expectedRun } : undefined,
	)
	return { gateId: gate.gateId, status: outcome.status, receiptSha256, outDir }
}

/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 — synthetic correspondence fixture
 * (SCHEMA-VALID raw evidence, synthetic only — never actual qualification).
 *
 * The synthetic positive control for the correspondence layer now emits the
 * SAME raw shape the real producer emits: a schema-valid raw Vitest JSON
 * report per registered config group with the registered exact case titles,
 * per-row JOINs, and a P15 PAIR envelope whose artifacts pass the incumbent
 * paired validators. A hand-written ROW summary alone is no longer accepted.
 */
function aa01SyntheticCorrespondence(
	gate: VtkAaExternalGateSpec,
	target: VtkAaTargetSpec,
	subject: Vtk08SubjectIdentity,
): { lines: string[]; detail: { name: string; bytes: Buffer }; artifacts: { name: string; bytes: Buffer }[] } {
	const shaOf = (p: string): string => sha256(read(join(ROOT, p)))
	const runId = "synthetic-correspondence-run"
	const artifacts: { name: string; bytes: Buffer }[] = []
	const add = (name: string, bytes: Buffer): string => {
		artifacts.push({ name, bytes })
		return sha256(bytes)
	}
	const report = (suitePath: string, titles: readonly string[]): Buffer => {
		const passed = titles.length
		return Buffer.from(
			`${JSON.stringify({
				numTotalTestSuites: 1,
				numPassedTestSuites: 1,
				numFailedTestSuites: 0,
				numPendingTestSuites: 0,
				numTotalTests: passed,
				numPassedTests: passed,
				numFailedTests: 0,
				numPendingTests: 0,
				numTodoTests: 0,
				success: true,
				testResults: [
					{
						name: join(ROOT, suitePath),
						status: "passed",
						message: "",
						assertionResults: titles.map((title) => ({
							ancestorTitles: ["synthetic"],
							fullName: `synthetic ${title}`,
							status: "passed",
							title,
							failureMessages: [],
						})),
					},
				],
			})}\n`,
			"utf8",
		)
	}
	const casesForSuite = (suiteKey: keyof typeof AA01_SUITES): string[] => {
		const out = new Set<string>()
		for (const id of target.rosterRowIds) {
			const spec = AA01_CORRESPONDENCE_ROWS.find((r) => r.id === id)!
			for (const c of spec.cases) if (c.suite === suiteKey) out.add(`${c.caseId}: synthetic case`)
		}
		return [...out]
	}
	const groupLines: string[] = []
	for (const key of AA01_CORRESS_GROUPS) {
		const config = AA01_CONFIGS[key as keyof typeof AA01_CONFIGS]!
		const suites = (Object.keys(AA01_SUITES) as Array<keyof typeof AA01_SUITES>).filter(
			(k) => AA01_SUITES[k].config === key,
		)
		const perSuite = suites.map((k) => report(AA01_SUITES[k].path, casesForSuite(k)))
		const parsed = perSuite.map((b) => JSON.parse(b.toString("utf8")) as { testResults: unknown[]; numTotalTests: number })
		const total = parsed.reduce((n, r) => n + r.numTotalTests, 0)
		const merged = {
			numTotalTestSuites: parsed.length,
			numPassedTestSuites: parsed.length,
			numFailedTestSuites: 0,
			numPendingTestSuites: 0,
			numTotalTests: total,
			numPassedTests: total,
			numFailedTests: 0,
			numPendingTests: 0,
			numTodoTests: 0,
			success: true,
			testResults: parsed.flatMap((r) => r.testResults),
		}
		const reportName = `vitest-${key}.json`
		const reportSha = add(reportName, Buffer.from(`${JSON.stringify(merged)}\n`, "utf8"))
		const argvSha = createHash("sha256")
			.update(aa01CorrArgv(key, reportName).join("\u0000"), "utf8")
			.digest("hex")
		groupLines.push(
			`GROUP ${key} config=${config.configPath} config_sha256=${shaOf(config.configPath)} cwd=${config.cwd} exit=0 argv_sha256=${argvSha} report=${reportName} report_sha256=${reportSha}`,
		)
	}
	return aa01SyntheticCorrespondencePair(gate, target, subject, runId, groupLines, add, artifacts)
}

/** Synthetic P15 paired envelope (synthetic only — never actual qualification). */
function aa01SyntheticCorrespondencePair(
	gate: VtkAaExternalGateSpec,
	target: VtkAaTargetSpec,
	subject: Vtk08SubjectIdentity,
	runId: string,
	groupLines: readonly string[],
	add: (name: string, bytes: Buffer) => string,
	artifacts: { name: string; bytes: Buffer }[],
): { lines: string[]; detail: { name: string; bytes: Buffer }; artifacts: { name: string; bytes: Buffer }[] } {
	const stateA = JSON.stringify({ clineMessages: [{ type: "ask", ts: 1001, ask: "command", text: "echo synthetic A" }] })
	const stateB = JSON.stringify({ clineMessages: [{ type: "ask", ts: 2002, ask: "command", text: "echo synthetic B" }] })
	const stateEmpty = JSON.stringify({ clineMessages: [] })
	const hostFrames = [
		["Q15-1_A_pending", stateA],
		["Q15-2_A_settled", stateEmpty],
		["Q15-3_B_pending", stateB],
		["Q13-1_B_pending_after_unrelated_publication", stateEmpty],
		["Q13-1_B_pending_after_unrelated_response", stateEmpty],
		["Q15-3_B_settled", stateEmpty],
	].map(([label, stateJson], index) => ({
		label,
		stateJson,
		sha256: sha256(stateJson!),
		stateVersion: index + 1,
	}))
	const hostArtifact = {
		runId,
		source: { head: subject.head, tree: subject.tree, trackedClean: true },
		identities: {
			sessionId: "synthetic-session",
			occurrenceA: { toolCallId: "syn-A", messageTs: 1001, command: "echo synthetic A" },
			occurrenceB: { toolCallId: "syn-B", messageTs: 2002, command: "echo synthetic B" },
		},
		frames: hostFrames,
		observations: {},
	}
	const hostArtifactName = "pair-host-state.json"
	const hostArtifactSha = add(hostArtifactName, Buffer.from(`${JSON.stringify(hostArtifact)}\n`, "utf8"))
	const occA = { toolCallId: "synE-A", messageTs: 3001, command: "echo synthetic E A", approvalRequestId: "apr-syn-A" }
	const occB = { toolCallId: "synE-B", messageTs: 4002, command: "echo synthetic E B", approvalRequestId: "apr-syn-B" }
	const occM = { toolCallId: "synE-M", messageTs: 5003, command: "echo synthetic E M", approvalRequestId: "apr-syn-M" }
	const askRow = (o: typeof occA) => ({
		type: "ask",
		ts: o.messageTs,
		ask: "command",
		text: o.command,
		approvalRequestId: o.approvalRequestId,
	})
	const emitterStates: Array<[string, string]> = [
		["E1_A_pending", JSON.stringify({ clineMessages: [askRow(occA)] })],
		["E3_A_pending_trailing", JSON.stringify({ clineMessages: [askRow(occA), { type: "say", ts: 3002, text: "trailing" }] })],
		["E4_B_pending", JSON.stringify({ clineMessages: [askRow(occB)] })],
		["B12_A_auto_after_J_terminal", JSON.stringify({ clineMessages: [], turnState: { phase: "idle" } })],
		[
			"B12_A_auto_while_M_pending",
			JSON.stringify({ clineMessages: [askRow(occM)], turnState: { phase: "awaiting_approval", anchorTs: occM.messageTs } }),
		],
		[
			"B13_M_pending_after_J_terminal",
			JSON.stringify({ clineMessages: [askRow(occM)], turnState: { phase: "awaiting_approval", anchorTs: occM.messageTs } }),
		],
		["B13_M_settled", JSON.stringify({ clineMessages: [askRow(occM)], turnState: { phase: "idle" } })],
		["B13_M_settled_stale_replay", JSON.stringify({ clineMessages: [askRow(occM)], turnState: { phase: "idle" } })],
	]
	const emitterArtifact = {
		runId: `${runId}-emitter`,
		source: { head: subject.head, tree: subject.tree, trackedClean: true },
		identities: { sessionId: "synthetic-session", occurrenceA: occA, occurrenceB: occB, occurrenceM: occM },
		frames: emitterStates.map(([label, stateJson], index) => ({
			label,
			stateJson,
			sha256: sha256(stateJson!),
			stateVersion: index + 1,
		})),
	}
	const emitterArtifactName = "pair-emitter-state.json"
	const emitterArtifactSha = add(emitterArtifactName, Buffer.from(`${JSON.stringify(emitterArtifact)}\n`, "utf8"))
	const pairReport = (name: string, suitePath: string, titles: readonly string[]): string => {
		const passed = titles.length
		return add(
			name,
			Buffer.from(
				`${JSON.stringify({
					numTotalTestSuites: 1,
					numPassedTestSuites: 1,
					numFailedTestSuites: 0,
					numPendingTestSuites: 0,
					numTotalTests: passed,
					numPassedTests: passed,
					numFailedTests: 0,
					numPendingTests: 0,
					numTodoTests: 0,
					success: true,
					testResults: [
						{
							name: join(ROOT, suitePath),
							status: "passed",
							message: "",
							assertionResults: titles.map((title) => ({
								ancestorTitles: ["synthetic"],
								fullName: `synthetic ${title}`,
								status: "passed",
								title,
								failureMessages: [],
							})),
						},
					],
				})}\n`,
				"utf8",
			),
		)
	}
	const register = AA01_P15_REGISTERED
	const reportShas = new Map<string, string>()
	for (const spec of register) {
		const field = spec.role.replace(/-/g, "_")
		const name = `pair-${spec.role}-report.json`
		reportShas.set(
			field,
			pairReport(
				name,
				spec.suite,
				spec.cases.map((c) => `${c}: synthetic case`),
			),
		)
	}
	const logLines = [
		`[aa01-c3c3c2-pair] source head=${subject.head} tree=${subject.tree} trackedClean=true`,
		`[aa01-c3c3c2-pair] runDir=/synthetic/pair runId=${runId}`,
		"[aa01-c3c3c2-pair] producer status=0 passed=1",
		"[aa01-c3c3c2-pair] consumer status=0 passed=4 skipped=0",
		...AA01_P15_NEGATIVES.map((n) => `[aa01-c3c3c2-pair] negative[${n}] status=1 passed=0`),
		"[aa01-c3c3c2-pair] QUALIFIED: producer+consumer PASS (passed=4), artifactValidated=true, negativesRejected=5",
		"[aa01-c3c3c2-pair] artifact=/synthetic/artifact.json",
		`[aa01-c3c3c2-pair] emitter runDir=/synthetic/emitter runId=${runId}-emitter`,
		...AA01_P15_NEGATIVES.map((n) => `[aa01-c3c3c2-pair] emitter negative[${n}] status=1 passed=0`),
		"[aa01-c3c3c2-pair] EMITTER QUALIFIED: producer+consumer PASS (passed=10 skipped=0), emitterValidated=true, negativesRejected=5",
		"[aa01-c3c3c2-pair] emitter artifact=/synthetic/emitter/artifact.json",
	]
	const logText = `${logLines.join("\n")}\n`
	const logSha = add("pair-log.txt", Buffer.from(logText, "utf8"))
	const pairLine = [
		"PAIR",
		`run=${runId}`,
		`head=${subject.head}`,
		`tree=${subject.tree}`,
		`artifact=${hostArtifactName}`,
		`artifact_sha256=${hostArtifactSha}`,
		`emitter_artifact=${emitterArtifactName}`,
		`emitter_artifact_sha256=${emitterArtifactSha}`,
		`host_report=pair-host-report.json`,
		`host_report_sha256=${reportShas.get("host")}`,
		`consumer_report=pair-consumer-report.json`,
		`consumer_report_sha256=${reportShas.get("consumer")}`,
		`emitter_host_report=pair-emitter-host-report.json`,
		`emitter_host_report_sha256=${reportShas.get("emitter_host")}`,
		`emitter_consumer_report=pair-emitter-consumer-report.json`,
		`emitter_consumer_report_sha256=${reportShas.get("emitter_consumer")}`,
		`log=pair-log.txt`,
		`log_sha256=${logSha}`,
		`negatives=10/10`,
	].join(" ")
	const rowLines: string[] = []
	const joinLines: string[] = []
	for (const id of target.rosterRowIds) {
		const spec = AA01_CORRESPONDENCE_ROWS.find((r) => r.id === id)!
		rowLines.push(`ROW ${id} KIND=${spec.kind} DISPOSITION=${spec.disposition} VERDICT=PASS PROPERTY=${spec.property}`)
		if (spec.pairedProjection !== true) {
			for (const c of spec.cases) joinLines.push(`JOIN ${id} suite=${c.suite} case=${c.caseId}`)
		}
	}
	// C7-C3-C2 W1.1 — SYNTHETIC six scope records (synthetic-only positive
	// control). The MANDATORY six-scope guard re-parses each scope's raw report
	// bytes; here the report is synthetic but SCHEMA-VALID with the registered
	// required case titles at the exact registered witness suite path. This is
	// never actual qualification (the real producer emits real reports).
	const scopeLines: string[] = []
	for (const spec of AA01_SCOPE_REGISTRY) {
		const slug = spec.id.toLowerCase().replace(/[^a-z0-9]/g, "_")
		const reportName = `scope-${slug}-report.json`
		const passed = spec.requiredCases.length
		const scopeReport = Buffer.from(
			`${JSON.stringify({
				numTotalTestSuites: 1,
				numPassedTestSuites: 1,
				numFailedTestSuites: 0,
				numPendingTestSuites: 0,
				numTotalTests: passed,
				numPassedTests: passed,
				numFailedTests: 0,
				numPendingTests: 0,
				numTodoTests: 0,
				success: true,
				testResults: [
					{
						name: join(ROOT, spec.witnessSuite),
						status: "passed",
						message: "",
						assertionResults: spec.requiredCases.map((title) => ({
							ancestorTitles: ["synthetic"],
							fullName: `synthetic ${title}`,
							status: "passed",
							title: `${title}: synthetic case`,
							failureMessages: [],
						})),
					},
				],
			})}\n`,
			"utf8",
		)
		const scopeSha = add(reportName, scopeReport)
		let semanticSuffix = ""
		if (spec.id === "SP-MKT-ROOT-DOWNSTREAM") {
			// SYNTHETIC semantic bundle (synthetic-only positive control): the
			// registered promoted adapter re-derives every fact from these bytes.
			const d1Root = "/synthetic/mkt-canonical-root"
			const d2Raw = "/synthetic/raw-alias"
			const d2Canonical = "/synthetic/mkt-canonical-root"
			const d1Profile = `(version 1)\n(allow file-write-create\n  (subpath "${d1Root}")\n)\n`
			const d2Profile = `(version 1)\n(allow file-write-create\n  (subpath "${d2Canonical}")\n)\n`
			const d1Rule = `(allow file-write-create\n  (subpath "${d1Root}")\n)`
			const d2Rule = `(allow file-write-create\n  (subpath "${d2Canonical}")\n)`
			const d1Name = "scope-mkt-d1-evidence.json"
			const d1ProfileName = "scope-mkt-d1-profile.txt"
			const d2Name = "scope-mkt-d2-evidence.json"
			const d2ProfileName = "scope-mkt-d2-profile.txt"
			const d3Name = "scope-mkt-d3-evidence.json"
			const d4Name = "scope-mkt-d4-evidence.json"
			const artifacts: Array<{ role: string; file: string; sha256: string }> = [
				{
					role: "d1-evidence",
					file: d1Name,
					sha256: add(
						d1Name,
						Buffer.from(
							`${JSON.stringify({
								classification: "CANONICAL_POSITIVE",
								capabilityRoot: d1Root,
								profileSha256: sha256(Buffer.from(d1Profile, "utf8")),
								profileRule: d1Rule,
								supervisorCount: 1,
								sandboxExecSpawnCount: 0,
							})}\n`,
							"utf8",
						),
					),
				},
				{ role: "d1-profile", file: d1ProfileName, sha256: add(d1ProfileName, Buffer.from(d1Profile, "utf8")) },
				{
					role: "d2-evidence",
					file: d2Name,
					sha256: add(
						d2Name,
						Buffer.from(
							`${JSON.stringify({
								classification: "CANONICALIZED_AT_BACKEND",
								rawHostGetconfRoot: d2Raw,
								independentExpectedCanonical: d2Canonical,
								collectorRealpathOutcome: "override-throw",
								profileSha256: sha256(Buffer.from(d2Profile, "utf8")),
								profileRule: d2Rule,
								sandboxExecSpawnCount: 0,
							})}\n`,
							"utf8",
						),
					),
				},
				{ role: "d2-profile", file: d2ProfileName, sha256: add(d2ProfileName, Buffer.from(d2Profile, "utf8")) },
				{
					role: "d3-evidence",
					file: d3Name,
					sha256: add(
						d3Name,
						Buffer.from(
							`${JSON.stringify({
								classification: "REFUSED_AT_BACKEND",
								rawHostGetconfRoot: d2Raw,
								capabilityRoot: d2Raw,
								supervisorCount: 0,
								sandboxExecSpawnCount: 0,
								refusalJobResult: ["canonicalization-failed"],
							})}\n`,
							"utf8",
						),
					),
				},
				{
					role: "d4-evidence",
					file: d4Name,
					sha256: add(
						d4Name,
						Buffer.from(
							`${JSON.stringify({
								neighborCreateOnlyRule: null,
								laterCreateOnlyRule: null,
								forgedDecisions: 0,
								sandboxExecSpawnCount: 0,
								contextCaps: [{ kind: "filesystem-create-only" }, null],
							})}\n`,
							"utf8",
						),
					),
				},
			]
			const semanticName = "scope-sp-mkt-root-downstream-receipt.json"
			const semanticSha = add(
				semanticName,
				Buffer.from(
					`${JSON.stringify({
						scope_id: spec.id,
						parent_row: spec.parentRow,
						subject: { head: subject.head, tree: subject.tree },
						run_id: runId,
						artifacts,
						sources: aa01ScopeSourceRoster(spec.id, subject.head),
					}, null, "\t")}\n`,
					"utf8",
				),
			)
			semanticSuffix = ` SEMANTIC=${semanticName} SEMANTIC_SHA256=${semanticSha}`
		}
		scopeLines.push(
			`SCOPE ${spec.id} ROW=${spec.parentRow} RUN=${runId} HEAD=${subject.head} TREE=${subject.tree} REPORT=${reportName} REPORT_SHA256=${scopeSha}${semanticSuffix}`,
		)
	}
	const detailBytes = Buffer.from(
		[
			`RUN=${runId}`,
			`SUBJECT_HEAD=${subject.head}`,
			`SUBJECT_TREE=${subject.tree}`,
			...groupLines,
			...rowLines,
			...joinLines,
			...scopeLines,
			pairLine,
		].join("\n") + "\n",
		"utf8",
	)
	const sha = (p: string): string => sha256(read(join(ROOT, p)))
	const lines = [
		`AA01C3C4_MODEL_SHA256=${target.modelSha256}`,
		`AA01C3C4_GATE_SHA256=${sha(gate.gate)}`,
		`AA01C3C4_ROSTER_SHA256=${sha("tools/formal-verification/verification/aa01c3c4.roster.ts")}`,
		`AA01C3C4_GATE=${gate.gate}`,
		`AA01C3C4_RUN_ID=${runId}`,
		`AA01C3C4_ROSTER_SUITE_DIGEST=${aa01SuiteDigest()}`,
		"AA01C3C4_VITEST_DEFAULT_EXIT=0",
		"AA01C3C4_VITEST_QUEUE_EXIT=0",
		"AA01C3C4_VITEST_AGENTS_SOURCE_EXIT=0",
		"AA01C3C4_TESTS_FAILED=0",
		"AA01C3C4_TESTS_SKIPPED=0",
		"AA01C3C4_PAIRED_PROJECTION_EXIT=0",
		"AA01C3C4_PAIRED_PROJECTION=QUALIFIED",
		`AA01C3C4_SUBJECT_HEAD=${subject.head}`,
		`AA01C3C4_SUBJECT_TREE=${subject.tree}`,
		`AA01C3C4_REQUIRED_ROW_IDS=${[...target.requiredRowIds].sort().join(",")}`,
		...target.rosterRowIds.map((id) => `${aa01RowKey(id)}=PASS`),
		`AA01C3C4_REQUIRED_PASSED=${target.requiredRowIds.length}/${target.requiredRowIds.length}`,
		`AA01C3C4_ROW_TOTAL=${target.rosterRowIds.length}`,
		"AA01C3C4_CORRESPONDENCE=PASS",
		"AA01C3C4_DETAIL=correspondence-detail.txt",
		`AA01C3C4_DETAIL_SHA256=${sha256(detailBytes)}`,
	]
	return { lines, detail: { name: "correspondence-detail.txt", bytes: detailBytes }, artifacts }
}

function completeAa01SyntheticReceipt(
	gate: VtkAaExternalGateSpec,
	target: VtkAaTargetSpec,
	subject: Vtk08SubjectIdentity,
	override: Record<string, string> | undefined,
	lines: string[],
	detail: { name: string; bytes: Buffer } | undefined,
): Aa01ReceiptFixture {
	const sha = (p: string): string => sha256(read(join(ROOT, p)))
	let artifacts: { name: string; bytes: Buffer }[] | undefined
	if (gate.gateId === "correspondence") {
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1: the synthetic positive
		// control now emits SCHEMA-VALID raw correspondence evidence (raw
		// Vitest reports per registered config group, exact registered case
		// titles, P15 paired artifacts passing the incumbent paired validators).
		// Synthetic only — never actual qualification.
		const synthetic = aa01SyntheticCorrespondence(gate, target, subject)
		detail = synthetic.detail
		lines = synthetic.lines
		artifacts = synthetic.artifacts
	} else if (gate.gateId === "production-mutation") {
		const specs = new Map(AA01C3C4_PRODUCTION_VARIANTS.map((v) => [v.id, v]))
		const suites = [...new Set(target.productionMutantIds.map((id) => specs.get(id)!.suite.split("/").pop()!))]
		const files = [
			...new Set(AA01C3C4_PRODUCTION_VARIANTS.filter((v) => target.productionMutantIds.includes(v.id)).map((v) => v.file)),
		]
		const runId = "synthetic"
		artifacts = []
		const artifactLines: string[] = []
		const addArtifact = (alias: string, name: string, bytes: Buffer): void => {
			artifacts!.push({ name, bytes })
			artifactLines.push(`ARTIFACT ${alias} file=${name} sha256=${createHash("sha256").update(bytes).digest("hex")}`)
		}
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1: the synthetic positive control now
		// emits SCHEMA-VALID raw Vitest reports (with consistent counters and the
		// registered designated cases) rather than a placeholder `{"synthetic":true}`
		// object, so the same shared interpreter the canonical gate uses can parse
		// and re-derive every fact. Synthetic only — never actual qualification.
		const fullSuiteFor = (s: string): string =>
			AA01C3C4_PRODUCTION_VARIANTS.find(
				(v) => target.productionMutantIds.includes(v.id) && v.suite.split("/").pop() === s,
			)!.suite
		const prefixesFor = (s: string): string[] => [
			...new Set(
				target.productionMutantIds
					.filter((id) => specs.get(id)!.suite.split("/").pop() === s)
					.map((id) => specs.get(id)!.designatedCase),
			),
		]
		const buildReport = (
			suiteRel: string,
			fileStatus: "passed" | "failed",
			assertions: ReadonlyArray<{ title: string; status: "passed" | "failed"; failureMessages: string[] }>,
		): Buffer => {
			const failed = assertions.filter((a) => a.status === "failed").length
			const passed = assertions.length - failed
			const report = {
				numTotalTestSuites: 1,
				numPassedTestSuites: failed === 0 ? 1 : 0,
				numFailedTestSuites: failed === 0 ? 0 : 1,
				numPendingTestSuites: 0,
				numTotalTests: assertions.length,
				numPassedTests: passed,
				numFailedTests: failed,
				numPendingTests: 0,
				numTodoTests: 0,
				success: failed === 0,
				testResults: [
					{
						name: `/.worktrees/aa01c3c4-pm-${runId}/${suiteRel}`,
						status: fileStatus,
						message: "",
						assertionResults: assertions.map((a) => ({
							ancestorTitles: ["synthetic"],
							fullName: `synthetic ${a.title}`,
							status: a.status,
							title: a.title,
							failureMessages: a.failureMessages,
						})),
					},
				],
			}
			return Buffer.from(`${JSON.stringify(report)}\n`, "utf8")
		}
		const greenFor = (s: string): Buffer => {
			// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1: the committed webview
			// consumer suite carries the QP-1..QP-5 zero-skip roster. The
			// synthetic fixture mirrors that real format (synthetic only).
			const webviewSpec = target.productionMutantIds
				.map((id) => specs.get(id)!)
				.find((v) => v.suite.split("/").pop() === s && v.webviewAdapter === "rp13-webview-pair")
			if (webviewSpec !== undefined) {
				return buildReport(
					webviewSpec.suite,
					"passed",
					["QP-1", "QP-2", "QP-3", "QP-4", "QP-5"].map((q) => ({
						title: q === webviewSpec.designatedCase ? `${q} synthetic designated case` : `${q} synthetic case`,
						status: "passed" as const,
						failureMessages: [],
					})),
				)
			}
			return buildReport(
				fullSuiteFor(s),
				"passed",
				prefixesFor(s).map((p) => ({ title: `${p} synthetic designated case`, status: "passed" as const, failureMessages: [] })),
			)
		}
		const mutantFor = (id: string): Buffer => {
			const spec = specs.get(id)!
			const suiteBase = spec.suite.split("/").pop()!
			const tokens = (spec.expectedTokens ?? []).join(" ")
			return buildReport(
				spec.suite,
				"failed",
				prefixesFor(suiteBase).map((p) =>
					p === spec.designatedCase
						? {
								title: `${spec.designatedCase} synthetic designated case`,
								status: "failed" as const,
								failureMessages: [`AssertionError: synthetic ${tokens}`],
							}
						: { title: `${p} synthetic designated case`, status: "passed" as const, failureMessages: [] },
				),
			)
		}
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1: bound-suite synthetic loader
		// traces + BINDING identity rows (synthetic positive control only).
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2: the bound suites are the
		// registered suite-level source bindings (shared authority), so a
		// HOST-source variant in a source-bound suite is covered too.
		const boundSuiteList = [
			...new Set(
				target.productionMutantIds
					.filter((id) => aa01c3c4SuiteSourceBindingConfig(specs.get(id)!.suite) !== null)
					.map((id) => specs.get(id)!.suite.split("/").pop()!),
			),
		]
		const syntheticEntrySha = sha(AA01C3C4_AGENTS_SOURCE_ENTRY)
		const syntheticDeepSha = "1".repeat(64)
		const traceFor = (runtimeSha: string): Buffer =>
			Buffer.from(
				`${JSON.stringify(
					{
						agentsSourceRoot: "<synthetic>",
						agentsSourceEntry: `<synthetic>/${AA01C3C4_AGENTS_SOURCE_ENTRY}`,
						records: [
							{
								role: "entry",
								path: `/.worktrees/aa01c3c4-pm-${runId}/${AA01C3C4_AGENTS_SOURCE_ENTRY}`,
								sha256: syntheticEntrySha,
							},
							{
								role: "runtime",
								path: `/.worktrees/aa01c3c4-pm-${runId}/${AA01C3C4_AGENTS_SOURCE_RUNTIME}`,
								sha256: runtimeSha,
							},
							{ role: "escape", path: `<synthetic>/${AA01C3C4_AGENTS_DIST_ALLOWED_DEEP}`, sha256: syntheticDeepSha },
						],
					},
					null,
					"\t",
				)}\n`,
				"utf8",
			)
		const bindingLinesFor = (phase: string, runtimeSha: string): string[] => [
			`BINDING phase=${phase} config=${AA01C3C4_AGENTS_SOURCE_CONFIG} config_sha256=${sha(AA01C3C4_AGENTS_SOURCE_CONFIG)} entry=${AA01C3C4_AGENTS_SOURCE_ENTRY} entry_sha256=${syntheticEntrySha} cwd=apps/vscode argv_sha256=${"2".repeat(64)}`,
			`BINDING phase=${phase} loaded role=runtime file=${AA01C3C4_AGENTS_SOURCE_RUNTIME} sha256=${runtimeSha}`,
			`BINDING phase=${phase} loaded role=entry file=${AA01C3C4_AGENTS_SOURCE_ENTRY} sha256=${syntheticEntrySha}`,
			`BINDING phase=${phase} escape file=${AA01C3C4_AGENTS_DIST_ALLOWED_DEEP} sha256=${syntheticDeepSha}`,
		]
		// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1: synthetic RP-13 webview paired
		// adapter evidence for the registered adapter variant (schema-valid
		// fixture only — never actual qualification).
		const rp13Rows: string[] = []
		const rp13HostArtifactFile = `pm-${runId}-rp13-host-artifact.json`
		const rp13HostReportFile = `pm-${runId}-rp13-host-report.json`
		const rp13HostResponse = (label: string): { bytesBase64: string; sha256: string } => {
			const b = Buffer.from(label, "utf8")
			return { bytesBase64: b.toString("base64"), sha256: createHash("sha256").update(b).digest("hex") }
		}
		const rp13Frame = (phase: string, stateJson: string): Record<string, string> => ({
			phase,
			stateJson,
			sha256: createHash("sha256").update(stateJson, "utf8").digest("hex"),
		})
		const rp13HostArtifactBytes = Buffer.from(
			`${JSON.stringify(
				{
					runId,
					subject: { head: subject.head, tree: subject.tree, trackedClean: true },
					cases: [
						{
							caseId: "RP08-1",
							frames: [rp13Frame("F1_M_pending", '{"synthetic":true,"case":"RP08-1","phase":"F1_M_pending"}')],
							responses: [
								{ role: "M", ...rp13HostResponse("synthetic host response RP08-1/M") },
								{ role: "A", ...rp13HostResponse("synthetic host response RP08-1/A") },
								{ role: "M_stale_after_settle", ...rp13HostResponse("synthetic host response RP08-1/M_stale_after_settle") },
							],
						},
						{
							caseId: "RP08-2",
							frames: [rp13Frame("F4_M_settled_no", '{"synthetic":true,"case":"RP08-2","phase":"F4_M_settled_no"}')],
							responses: [{ role: "M", ...rp13HostResponse("synthetic host response RP08-2/M") }],
						},
					],
				},
				null,
				"\t",
			)}\n`,
			"utf8",
		)
		const rp13HostReportBytes = buildReport(
			"apps/vscode/src/sdk/__tests__/synthetic-rp13-host.test.ts",
			"passed",
			[1, 2, 3, 4, 5, 6].flatMap((i) => [
				{ title: `RP08-1 synthetic host case ${i}`, status: "passed" as const, failureMessages: [] },
				{ title: `RP08-2 synthetic host case ${i}`, status: "passed" as const, failureMessages: [] },
			]),
		)
		const syntheticRuntimeSha = sha(AA01C3C4_AGENTS_SOURCE_RUNTIME)
		for (const s of suites) {
			addArtifact(`LOG:baseline-${s}`, `pm-${runId}-baseline-${s}.log`, Buffer.from("synthetic baseline log\n", "utf8"))
			addArtifact(`REPORT:baseline-${s}`, `pm-${runId}-baseline-${s}-report.json`, greenFor(s))
			if (boundSuiteList.includes(s)) {
				addArtifact(`TRACE:baseline-${s}`, `pm-${runId}-baseline-${s}-load-trace.json`, traceFor(syntheticRuntimeSha))
			}
		}
		for (const id of target.productionMutantIds) {
			addArtifact(`LOG:variant-${id}-mutant`, `pm-${runId}-variant-${id}-mutant.log`, Buffer.from(`synthetic mutant log ${id}\n`, "utf8"))
			addArtifact(`REPORT:variant-${id}-mutant`, `pm-${runId}-variant-${id}-mutant-report.json`, mutantFor(id))
			const vspec = specs.get(id)!
			if (boundSuiteList.includes(vspec.suite.split("/").pop()!)) {
				const runtimeSha =
					vspec.file === AA01C3C4_AGENTS_SOURCE_RUNTIME
						? aa01RecomputeMutant(vspec.file, vspec.from, vspec.to).mutantSha
						: syntheticRuntimeSha
				addArtifact(`TRACE:variant-${id}-mutant`, `pm-${runId}-variant-${id}-mutant-load-trace.json`, traceFor(runtimeSha))
			}
		}
		for (const s of suites) {
			addArtifact(`LOG:restore-${s}`, `pm-${runId}-restore-${s}.log`, Buffer.from("synthetic restore log\n", "utf8"))
			addArtifact(`REPORT:restore-${s}`, `pm-${runId}-restore-${s}-report.json`, greenFor(s))
			if (boundSuiteList.includes(s)) {
				addArtifact(`TRACE:restore-${s}`, `pm-${runId}-restore-${s}-load-trace.json`, traceFor(syntheticRuntimeSha))
			}
		}
		for (const id of target.productionMutantIds.filter((vid) => specs.get(vid)!.webviewAdapter === "rp13-webview-pair")) {
			const spec = specs.get(id)!
			const base = spec.suite.split("/").pop()!
			const recomputed = aa01RecomputeMutant(spec.file, spec.from, spec.to)
			const suiteSha = sha(spec.suite)
			addArtifact("RP13_HOST_ARTIFACT", rp13HostArtifactFile, rp13HostArtifactBytes)
			addArtifact("RP13_HOST_REPORT", rp13HostReportFile, rp13HostReportBytes)
			addArtifact("RP13_HOST_LOG", `pm-${runId}-rp13-host.log`, Buffer.from("synthetic rp13 host log\n", "utf8"))
			const hostArtifactSha = createHash("sha256").update(rp13HostArtifactBytes).digest("hex")
			const hostReportSha = createHash("sha256").update(rp13HostReportBytes).digest("hex")
			rp13Rows.push(
				`RP13_HOST config=${AA01C3C4_RP13_HOST_CONFIG} config_sha256=${sha(AA01C3C4_RP13_HOST_CONFIG)} artifact=${rp13HostArtifactFile} artifact_sha256=${hostArtifactSha} report=${rp13HostReportFile} report_sha256=${hostReportSha} head=${subject.head} tree=${subject.tree} run=${runId}`,
			)
			const rp13Joins = [
				{ consumerRole: "M_YES", caseId: "RP08-1", hostRole: "M", label: "synthetic host response RP08-1/M" },
				{ consumerRole: "M_YES_AFTER_UNRELATED_F2", caseId: "RP08-1", hostRole: "M", label: "synthetic host response RP08-1/M" },
				{ consumerRole: "A_YES", caseId: "RP08-1", hostRole: "A", label: "synthetic host response RP08-1/A" },
				{
					consumerRole: "M_delayed_after_F5",
					caseId: "RP08-1",
					hostRole: "M_stale_after_settle",
					label: "synthetic host response RP08-1/M_stale_after_settle",
				},
				{ consumerRole: "M_NO", caseId: "RP08-2", hostRole: "M", label: "synthetic host response RP08-2/M" },
			]
			const phases = [
				{ phase: `baseline-${base}`, reducerSha: recomputed.originalSha },
				{ phase: `restore-${base}`, reducerSha: recomputed.originalSha },
				{ phase: `variant-${id}-mutant`, reducerSha: recomputed.mutantSha },
			]
			for (const p of phases) {
				const outFile = `pm-${runId}-${p.phase}-consumer-out.json`
				const traceFile = `pm-${runId}-${p.phase}-rp13-load-trace.json`
				const emissions = rp13Joins.map((j) => {
					const resp = rp13HostResponse(j.label)
					return { role: j.consumerRole, sha256: resp.sha256, bytesBase64: resp.bytesBase64 }
				})
				const outBytes = Buffer.from(
					`${JSON.stringify({ mode: "fresh_pair", runId, artifactSha256: hostArtifactSha, emissions }, null, "\t")}\n`,
					"utf8",
				)
				addArtifact(`RP13_CONSUMER_OUT:${p.phase}`, outFile, outBytes)
				const traceBytes = Buffer.from(
					`${JSON.stringify(
						{
							webviewRoot: "<synthetic>",
							records: [
								{ role: "reducer", path: `/.worktrees/aa01c3c4-pm-${runId}/${spec.file}`, sha256: p.reducerSha },
								{ role: "suite", path: `/.worktrees/aa01c3c4-pm-${runId}/${spec.suite}`, sha256: suiteSha },
								{
									role: "source",
									path: `/.worktrees/aa01c3c4-pm-${runId}/apps/vscode/webview-ui/src/components/chat/chat-view/synthetic.ts`,
									sha256: "3".repeat(64),
								},
							],
						},
						null,
						"\t",
					)}\n`,
					"utf8",
				)
				addArtifact(`RP13_TRACE:${p.phase}`, traceFile, traceBytes)
				rp13Rows.push(
					`RP13_PHASE phase=${p.phase} config=${AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG} config_sha256=${sha(AA01C3C4_RP13_WEBVIEW_SOURCE_CONFIG)} suite_sha256=${suiteSha} reducer_sha256=${p.reducerSha} consumer_out=${outFile} consumer_out_sha256=${createHash("sha256").update(outBytes).digest("hex")} host_artifact_sha256=${hostArtifactSha} host_report_sha256=${hostReportSha}`,
				)
				for (const j of rp13Joins) {
					rp13Rows.push(
						`RP13_JOIN phase=${p.phase} consumer_role=${j.consumerRole} host_case=${j.caseId} host_role=${j.hostRole} sha256=${rp13HostResponse(j.label).sha256}`,
					)
				}
				rp13Rows.push(`RP13_LOAD phase=${p.phase} role=reducer file=${spec.file} sha256=${p.reducerSha}`)
				rp13Rows.push(`RP13_LOAD phase=${p.phase} role=suite file=${spec.suite} sha256=${suiteSha}`)
				rp13Rows.push(`RP13_GRAPH phase=${p.phase} sources=1 escapes=0`)
			}
		}
		const rp13MirrorRel = "apps/vscode/webview-ui/src/services/grpc-client.ts"
		if (
			target.productionMutantIds.some((vid) => specs.get(vid)!.webviewAdapter === "rp13-webview-pair") &&
			existsSync(join(ROOT, rp13MirrorRel))
		) {
			rp13Rows.push(`WEBVIEW_GENERATED_MIRROR file=${rp13MirrorRel} sha256=${sha(rp13MirrorRel)}`)
		}
		const detailLines = [
			`RUN=${runId}`,
			`SUBJECT_HEAD=${subject.head}`,
			`SUBJECT_TREE=${subject.tree}`,
			`GATE=${gate.gate}`,
			...suites.map((s) => `BASELINE suite=${s} exit=0 failed=0 skipped=0 PASS`),
			...target.productionMutantIds.flatMap((id) => {
				const spec = specs.get(id)!
				const recomputed = aa01RecomputeMutant(spec.file, spec.from, spec.to)
				const reason = ["fixture_semantic_failure", ...(spec.expectedTokens ?? [])].join(" ")
				return [
					`VARIANT ${id} FAMILIES=${spec.families.join(",")}`,
					`VARIANT ${id} FILE=${spec.file}`,
					`VARIANT ${id} DEFECT=${spec.defect}`,
					`VARIANT ${id} ORIGINAL_SHA256=${recomputed.originalSha}`,
					`VARIANT ${id} MUTANT_SHA256=${recomputed.mutantSha}`,
					`VARIANT ${id} WITNESS_SHA256=${sha(spec.suite)}`,
					`VARIANT ${id} SUITE=${spec.suite}`,
					`VARIANT ${id} DESIGNATED=${spec.designatedCase}`,
					`VARIANT ${id} EXIT=1`,
					`VARIANT ${id} VERDICT=KILLED`,
					`VARIANT ${id} REASON=${reason}`,
				]
			}),
			...suites.map((s) => `RESTORED suite=${s} exit=0 failed=0 skipped=0 PASS`),
			...files.map((f) => `SOURCE_CONSERVED file=${f} sha256=${sha(f)}`),
			...boundSuiteList.flatMap((s) => bindingLinesFor(`baseline-${s}`, syntheticRuntimeSha)),
			...target.productionMutantIds
				.filter((id) => boundSuiteList.includes(specs.get(id)!.suite.split("/").pop()!))
				.flatMap((id) => {
					const vspec = specs.get(id)!
					const runtimeSha =
						vspec.file === AA01C3C4_AGENTS_SOURCE_RUNTIME
							? aa01RecomputeMutant(vspec.file, vspec.from, vspec.to).mutantSha
							: syntheticRuntimeSha
					return bindingLinesFor(`variant-${id}-mutant`, runtimeSha)
				}),
			...boundSuiteList.flatMap((s) => bindingLinesFor(`restore-${s}`, syntheticRuntimeSha)),
			...rp13Rows,
			...artifactLines,
		]
		const bytes = Buffer.from(`${detailLines.join("\n")}\n`, "utf8")
		detail = { name: "production-mutants-detail.txt", bytes }
		lines = [
			`AA01C3C4_PM_GATE=${gate.gate}`,
			`AA01C3C4_PM_GATE_SHA256=${sha(gate.gate)}`,
			`AA01C3C4_PM_MODEL_SHA256=${target.modelSha256}`,
			`AA01C3C4_PM_ROSTER_SHA256=${sha("tools/formal-verification/verification/aa01c3c4.production-mutants.roster.ts")}`,
			`AA01C3C4_PM_SUBJECT_HEAD=${subject.head}`,
			`AA01C3C4_PM_SUBJECT_TREE=${subject.tree}`,
			`AA01C3C4_PM_RUN_ID=${runId}`,
			`AA01C3C4_PRODUCTION_MUTANT_IDS=${target.productionMutantIds.join(",")}`,
			`AA01C3C4_PRODUCTION_MUTANTS_KILLED=${target.productionMutantIds.length}/${target.productionMutantIds.length}`,
			`AA01C3C4_PRODUCTION_MUTANT_FAMILIES=${[...new Set(AA01C3C4_PRODUCTION_VARIANTS.flatMap((v) => v.families))].join(",")}`,
			"AA01C3C4_PRODUCTION_MUTATION_LAYER=PASS",
			"AA01C3C4_PRODUCTION_DETAIL=production-mutants-detail.txt",
			`AA01C3C4_PRODUCTION_DETAIL_SHA256=${createHash("sha256").update(bytes).digest("hex")}`,
		]
	}
	let merged = lines.map((line) => {
		const eq = line.indexOf("=")
		const key = eq > 0 ? line.slice(0, eq) : ""
		if (override !== undefined && Object.prototype.hasOwnProperty.call(override, key)) return `${key}=${override[key]}`
		return line
	})
	for (const [key, value] of Object.entries(override ?? {})) {
		if (key.startsWith("__")) continue
		if (!merged.some((l) => l.startsWith(`${key}=`))) merged.push(`${key}=${value}`)
	}
	if (detail !== undefined) {
		if (override !== undefined && Object.prototype.hasOwnProperty.call(override, "__DETAIL_BYTES")) {
			detail = { name: detail.name, bytes: Buffer.from(override["__DETAIL_BYTES"]!, "utf8") }
		}
		const digest = createHash("sha256").update(detail.bytes).digest("hex")
		merged = merged.map((line) => {
			if (override !== undefined && Object.prototype.hasOwnProperty.call(override, "__KEEP_DETAIL_DIGEST")) return line
			if (line.startsWith("AA01C3C4_DETAIL_SHA256=")) return `AA01C3C4_DETAIL_SHA256=${digest}`
			if (line.startsWith("AA01C3C4_PRODUCTION_DETAIL_SHA256=")) return `AA01C3C4_PRODUCTION_DETAIL_SHA256=${digest}`
			return line
		})
	}
	return { text: `${merged.join("\n")}\n`, detail, artifacts }
}

function aa01RunDirOrFail(): string {
	const raw = (process.env.AA01_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk-aa01-gate-run-"))
	try {
		return resolveFreshRidDir(ROOT, "AA01_RUN_OUT")
	} catch (error) {
		throw new GateFailure("AA01_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error))
	}
}

export interface Aa01ReceiptFixture {
	readonly text: string
	readonly detail?: { readonly name: string; readonly bytes: Buffer }
	/** ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C1: raw per-phase artifacts bound by detail. */
	readonly artifacts?: readonly { readonly name: string; readonly bytes: Buffer }[]
}

export function aa01SyntheticReceipt(
	gate: VtkAaExternalGateSpec,
	target: VtkAaTargetSpec,
	subject: Vtk08SubjectIdentity,
	override?: Record<string, string>,
): Aa01ReceiptFixture {
	const sha = (p: string): string => sha256(read(join(ROOT, p)))
	const lines: string[] = []
	let detail: { name: string; bytes: Buffer } | undefined
	if (gate.gateId === "formal-verify") {
		lines.push(
			"AA01_FORMAL_VERIFY=PASS",
			`AA01_GATE=${gate.gate}`,
			`AA01_GATE_SHA256=${sha(gate.gate)}`,
			`AA01_MODEL_SHA256=${target.modelSha256}`,
			`AA01_DAFNY_VERSION=${target.dafnyVersion}`,
			"AA01_VERIFY_EXIT=0",
			`AA01_VERIFIED=${target.expectedVerified}`,
			"AA01_ERRORS=0",
			"AA01_TIMEOUTS=0",
			"AA01_AUDIT_EXIT=0",
			"AA01_AUDIT_FINDINGS=0",
			"AA01_NO_BYPASS_STATIC_SCAN=CLEAN",
			`AA01_REQUIRED_LEMMAS=${target.requiredLemmas}`,
			"AA01_MISSING_LEMMAS=0",
			`AA01_REQUIRED_WITNESSES=${target.requiredWitnesses}`,
			"AA01_MISSING_WITNESSES=0",
			`AA01_LEMMA_COUNT=${target.requiredLemmas}`,
			`AA01_WITNESS_METHOD_COUNT=${target.requiredWitnesses}`,
			`AA01_SUBJECT_HEAD=${subject.head}`,
			`AA01_SUBJECT_TREE=${subject.tree}`,
		)
	} else if (gate.gateId === "proof-mutation") {
		lines.push(
			"AA01_PROOF_MUTATION_LAYER=PASS",
			`AA01_PROOF_GATE=${gate.gate}`,
			`AA01_PROOF_GATE_SHA256=${sha(gate.gate)}`,
			`AA01_PROOF_MODEL_SHA256=${target.modelSha256}`,
			`AA01_PROOF_DAFNY_VERSION=${target.dafnyVersion}`,
			`AA01_PROOF_MUTANT_IDS=${target.proofMutantIds.join(",")}`,
			`AA01_PROOF_MUTANTS_KILLED=${target.proofMutantIds.length}/${target.proofMutantIds.length}`,
			`AA01_PROOF_BASELINE_VERIFIED=${target.expectedVerified}`,
			"AA01_PROOF_BASELINE_ERRORS=0",
			"AA01_PROOF_RESTORATION=PASS",
			`AA01_PROOF_RESTORED_SHA256=${target.modelSha256}`,
			`AA01_PROOF_SUBJECT_HEAD=${subject.head}`,
			`AA01_PROOF_SUBJECT_TREE=${subject.tree}`,
			...target.proofMutantIds.map((id) => `${aa01ProofMutantKey(id)}=KILLED`),
		)
	}
	return completeAa01SyntheticReceipt(gate, target, subject, override, lines, detail)
}

export interface Aa01QualificationSummary {
	readonly modelSha: string
	readonly verified: number
	readonly identityLines: string[]
	readonly gateLines: string[]
	readonly gateIds: string[]
	readonly controlLines: string[]
	readonly runDir: string
	readonly subjectHead: string
	readonly subjectTree: string
}

export function runAa01AdversarialControls(
	target: VtkAaTargetSpec,
	work: string,
	subject: Vtk08SubjectIdentity,
): string[] {
	const results: string[] = []
	const gates = new Map(target.externalGates.map((g) => [g.gateId, g] as const))
	const formalGate = gates.get("formal-verify")!
	const proofGate = gates.get("proof-mutation")!
	const corrGate = gates.get("correspondence")!
	const prodGate = gates.get("production-mutation")!
	const dirFor = (label: string): string => {
		const d = join(work, `aa01-${label}-${Math.random().toString(36).slice(2, 10)}`)
		mkdirSync(d, { recursive: true })
		return d
	}
	const writeFixture = (
		dir: string,
		gate: VtkAaExternalGateSpec,
		override?: Record<string, string>,
	): Aa01ReceiptFixture => {
		const fixture = aa01SyntheticReceipt(gate, target, subject, override)
		if (fixture.detail !== undefined) writeFileSync(join(dir, fixture.detail.name), fixture.detail.bytes)
		for (const art of fixture.artifacts ?? []) writeFileSync(join(dir, art.name), art.bytes)
		return fixture
	}
	const mustReject = (label: string, expectedBoundary: string, body: () => void): void => {
		let caught: unknown = null
		try {
			body()
		} catch (error) {
			caught = error
		}
		if (caught === null) {
			throw new GateFailure("AA01_ADVERSARIAL", `control ${label} was ACCEPTED (validator is not fail-closed)`)
		}
		if (!(caught instanceof GateFailure)) throw caught
		if (expectedBoundary.length > 0 && caught.boundary !== expectedBoundary) {
			throw new GateFailure("AA01_ADVERSARIAL", `control ${label} rejected at ${caught.boundary}, expected ${expectedBoundary}`)
		}
		results.push(`AA01_CONTROL_${label}=REJECTED(${caught.boundary})`)
	}
	const mustAccept = (label: string, body: () => void): void => {
		try {
			body()
		} catch (error) {
			throw new GateFailure(
				"AA01_ADVERSARIAL",
				`positive control ${label} was rejected: ${error instanceof GateFailure ? error.detail : String(error)}`,
			)
		}
		results.push(`AA01_CONTROL_${label}=ACCEPTED`)
	}
	const registryComplete = AA01_SCOPE_IDS.every((id) => AA01_SCOPE_ADAPTERS.has(id))
	for (const gate of target.externalGates) {
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		if (gate.gateId === "correspondence") {
			// ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C4 — the six-scope registry is
			// COMPLETE, so the correspondence layer executes ALL SIX registered semantic
			// adapters against actual invocation-bound bytes. A synthetic receipt is NOT
			// a production receipt: it carries no real semantic bundle for the five
			// non-synthetic scopes, so the synthetic fixture is EXPECTED to be refused at
			// the detail boundary in both regimes (incomplete registry: no adapter;
			// complete registry: no real semantic bundle). The correct all-six positive
			// is demonstrated by the actual composed correspondence invocation under its
			// independent subject/run — never by this synthetic fixture.
			mustReject(
				`POSITIVE_${tag}_SYNTHETIC_SCOPE_ASSETS_${registryComplete ? "COMPLETE_REGISTRY" : "INCOMPLETE_REGISTRY"}`,
				"AA01_DETAIL_INTEGRITY",
				() => {
					const dir = dirFor(`pos-${gate.gateId}`)
					const f = writeFixture(dir, gate)
					validateAa01GateReceipt(gate, target, f.text, subject, dir)
				},
			)
			continue
		}
		mustAccept(`POSITIVE_${tag}`, () => {
			const dir = dirFor(`pos-${gate.gateId}`)
			const f = writeFixture(dir, gate)
			validateAa01GateReceipt(gate, target, f.text, subject, dir)
		})
	}
	const otherHead = `${subject.head[0] === "a" ? "b" : "a"}${subject.head.slice(1)}`
	const otherTree = `${subject.tree[0] === "a" ? "b" : "a"}${subject.tree.slice(1)}`
	mustReject("WRONG_SUBJECT_HEAD", "AA01_SUBJECT_MISMATCH", () => {
		const dir = dirFor("wrong-head")
		const f = writeFixture(dir, formalGate, { AA01_SUBJECT_HEAD: otherHead })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("WRONG_SUBJECT_TREE", "AA01_SUBJECT_MISMATCH", () => {
		const dir = dirFor("wrong-tree")
		const f = writeFixture(dir, formalGate, { AA01_SUBJECT_TREE: otherTree })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("ZERO_SUBJECT_IDENTITY", "VTK08_SUBJECT_IDENTITY", () => {
		const dir = dirFor("zero-head")
		const f = writeFixture(dir, formalGate, { AA01_SUBJECT_HEAD: "0".repeat(40) })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("MISSING_SUBJECT_KEY", "AA01_SUBJECT_IDENTITY", () => {
		const dir = dirFor("missing-subject")
		const f = writeFixture(dir, formalGate)
		const text = f.text.replace(/^AA01_SUBJECT_TREE=.*\n/m, "")
		validateAa01GateReceipt(formalGate, target, text, subject, dir)
	})
	mustReject("WRONG_MODEL_SHA", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("wrong-model")
		const f = writeFixture(dir, formalGate, { AA01_MODEL_SHA256: "0".repeat(64) })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("WRONG_GATE_SHA", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("wrong-gate")
		const f = writeFixture(dir, formalGate, { AA01_GATE_SHA256: "0".repeat(64) })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("DUPLICATE_KEY", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("duplicate-key")
		const f = writeFixture(dir, formalGate)
		validateAa01GateReceipt(formalGate, target, `${f.text}AA01_VERIFIED=${target.expectedVerified}\n`, subject, dir)
	})
	mustReject("MALFORMED_LINE", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("malformed")
		const f = writeFixture(dir, formalGate)
		validateAa01GateReceipt(formalGate, target, `${f.text}NOT_A_RECEIPT_LINE\n`, subject, dir)
	})
	mustReject("UNEXPECTED_KEY", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("unexpected")
		const f = writeFixture(dir, formalGate)
		validateAa01GateReceipt(formalGate, target, `${f.text}UNEXPECTED_KEY=x\n`, subject, dir)
	})
	mustReject("FORBIDDEN_FAILURE_KEY", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("forbidden")
		const f = writeFixture(dir, formalGate)
		validateAa01GateReceipt(formalGate, target, `${f.text}FAILURE=injected\n`, subject, dir)
	})
	mustReject("FAIL_VALUE", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("fail-value")
		const f = writeFixture(dir, formalGate, { AA01_FORMAL_VERIFY: "FAIL" })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("ZERO_VERIFIED", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("zero-verified")
		const f = writeFixture(dir, formalGate, { AA01_VERIFIED: "0" })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("AUDIT_FINDING", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("audit-finding")
		const f = writeFixture(dir, formalGate, { AA01_AUDIT_FINDINGS: "1" })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("BYPASS_STATIC_SCAN_FINDINGS", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("bypass-finding")
		const f = writeFixture(dir, formalGate, { AA01_NO_BYPASS_STATIC_SCAN: "FINDINGS" })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("MISSING_NON_VACUITY_WITNESS", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("missing-witness")
		const f = writeFixture(dir, formalGate, { AA01_MISSING_WITNESSES: "1" })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("MISSING_REQUIRED_LEMMA", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("missing-lemma")
		const f = writeFixture(dir, formalGate, { AA01_MISSING_LEMMAS: "1" })
		validateAa01GateReceipt(formalGate, target, f.text, subject, dir)
	})
	mustReject("PROOF_SURVIVOR", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("proof-survivor")
		const f = writeFixture(dir, proofGate, { [aa01ProofMutantKey("M05")]: "SURVIVED" })
		validateAa01GateReceipt(proofGate, target, f.text, subject, dir)
	})
	mustReject("PROOF_MUTANT_IDENTITY_MISSING", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("proof-missing-id")
		const f = writeFixture(dir, proofGate)
		const text = f.text.replace(/^AA01_PROOF_MUTANT_M21=.*\n/m, "")
		validateAa01GateReceipt(proofGate, target, text, subject, dir)
	})
	mustReject("PROOF_MUTANT_IDENTITY_UNEXPECTED", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("proof-unexpected-id")
		const f = writeFixture(dir, proofGate)
		validateAa01GateReceipt(proofGate, target, `${f.text}AA01_PROOF_MUTANT_M99=KILLED\n`, subject, dir)
	})
	mustReject("CORRESPONDENCE_MISSING_ROW", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("corr-missing-row")
		const f = writeFixture(dir, corrGate)
		const text = f.text.replace(/^AA01C3C4_ROW_P01=.*\n/m, "")
		validateAa01GateReceipt(corrGate, target, text, subject, dir)
	})
	mustReject("CORRESPONDENCE_UNEXPECTED_ROW", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("corr-unexpected-row")
		const f = writeFixture(dir, corrGate)
		validateAa01GateReceipt(corrGate, target, `${f.text}AA01C3C4_ROW_P99=PASS\n`, subject, dir)
	})
	mustReject("CORRESPONDENCE_PARTIAL_ROW", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("corr-partial")
		const f = writeFixture(dir, corrGate, { AA01C3C4_REQUIRED_PASSED: "15/16" })
		validateAa01GateReceipt(corrGate, target, f.text, subject, dir)
	})
	mustReject("CORRESPONDENCE_SKIPPED_CASE", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("corr-skipped")
		const f = writeFixture(dir, corrGate, { AA01C3C4_TESTS_SKIPPED: "1" })
		validateAa01GateReceipt(corrGate, target, f.text, subject, dir)
	})
	mustReject("CORRESPONDENCE_DETAIL_ALTERED_BYTES", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("corr-altered-detail")
		const base = aa01SyntheticReceipt(corrGate, target, subject)
		const altered = base.text.replace(/^AA01C3C4_DETAIL_SHA256=.*/m, `AA01C3C4_DETAIL_SHA256=${"0".repeat(64)}`)
		writeFileSync(join(dir, base.detail!.name), base.detail!.bytes)
		validateAa01GateReceipt(corrGate, target, altered, subject, dir)
	})
	mustReject("CORRESPONDENCE_DETAIL_ROW_FAIL", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("corr-row-fail")
		const base = aa01SyntheticReceipt(corrGate, target, subject)
		const mutated = base.detail!.bytes
			.toString("utf8")
			.replace(
				"ROW P01 KIND=required DISPOSITION=ESTABLISHED_REAL_PRODUCTION_SEAM VERDICT=PASS",
				"ROW P01 KIND=required DISPOSITION=ESTABLISHED_REAL_PRODUCTION_SEAM VERDICT=FAIL",
			)
		const f = writeFixture(dir, corrGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(corrGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_DETAIL_ALTERED_BYTES", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-altered-detail")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const altered = base.text.replace(/^AA01C3C4_PRODUCTION_DETAIL_SHA256=.*/m, `AA01C3C4_PRODUCTION_DETAIL_SHA256=${"0".repeat(64)}`)
		writeFileSync(join(dir, base.detail!.name), base.detail!.bytes)
		validateAa01GateReceipt(prodGate, target, altered, subject, dir)
	})
	mustReject("PRODUCTION_SURVIVOR", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-survivor")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes
			.toString("utf8")
			.replace("VARIANT PM-M01 VERDICT=KILLED", "VARIANT PM-M01 VERDICT=NOT_KILLED")
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_WRONG_DISCRIMINATOR", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-wrong-disc")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace("VARIANT PM-M01 DESIGNATED=E01-A:", "VARIANT PM-M01 DESIGNATED=WRONG-CASE")
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_MODIFIED_TARGET_FILE", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-wrong-file")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace(
			"VARIANT PM-M01 FILE=apps/vscode/src/sdk/sdk-tool-policies.ts",
			"VARIANT PM-M01 FILE=apps/vscode/src/sdk/other.ts",
		)
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_SOURCE_HASH_MISMATCH", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-source-hash")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace(
			/SOURCE_CONSERVED file=apps\/vscode\/src\/sdk\/sdk-tool-policies\.ts sha256=[0-9a-f]{64}/,
			`SOURCE_CONSERVED file=apps/vscode/src/sdk/sdk-tool-policies.ts sha256=${"0".repeat(64)}`,
		)
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_WRONG_MUTANT_HASH", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-wrong-mutant-hash")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace(
			/VARIANT PM-M01 MUTANT_SHA256=[0-9a-f]{64}/,
			`VARIANT PM-M01 MUTANT_SHA256=${"0".repeat(64)}`,
		)
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_MISSING_ARTIFACT", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-missing-artifact")
		const f = writeFixture(dir, prodGate)
		rmSync(join(dir, f.artifacts![0]!.name), { force: true })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_ARTIFACT_TAMPERED", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-tampered-artifact")
		const f = writeFixture(dir, prodGate)
		writeFileSync(join(dir, f.artifacts![0]!.name), "tampered\n", "utf8")
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_WRONG_RUN_ID", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-wrong-run-id")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace(/^RUN=synthetic$/m, "RUN=foreignrun")
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_SKIPPED_CASE", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-skipped-case")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace("VARIANT PM-M01 EXIT=1", "VARIANT PM-M01 EXIT=0")
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCTION_MISSING_SEMANTIC_TOKEN", "AA01_DETAIL_INTEGRITY", () => {
		const dir = dirFor("prod-missing-token")
		const base = aa01SyntheticReceipt(prodGate, target, subject)
		const mutated = base.detail!.bytes.toString("utf8").replace(
			/^VARIANT PM-M01 REASON=.*$/m,
			"VARIANT PM-M01 REASON=fixture_semantic_failure",
		)
		const f = writeFixture(dir, prodGate, { __DETAIL_BYTES: mutated })
		validateAa01GateReceipt(prodGate, target, f.text, subject, dir)
	})
	mustReject("PRODUCER_NONZERO_EXIT", "AA01_EXTERNAL_GATE_EXECUTION", () => {
		const dir = dirFor("producer-nonzero")
		const f = writeFixture(dir, formalGate)
		executeAa01ExternalGate(target, formalGate, dir, () => {
			writeFileSync(join(dir, formalGate.receiptName), f.text, "utf8")
			return { status: 1, signal: null, spawnFailed: false, out: "PASS string on failed exit" }
		})
	})
	mustReject("PRODUCER_SIGNALLED", "AA01_EXTERNAL_GATE_EXECUTION", () => {
		const dir = dirFor("producer-signal")
		const f = writeFixture(dir, formalGate)
		executeAa01ExternalGate(target, formalGate, dir, () => {
			writeFileSync(join(dir, formalGate.receiptName), f.text, "utf8")
			return { status: null, signal: "SIGKILL", spawnFailed: false, out: "" }
		})
	})
	mustReject("PRODUCER_MISSING_RECEIPT", "AA01_EXTERNAL_GATE_RECEIPT", () => {
		const dir = dirFor("producer-no-receipt")
		executeAa01ExternalGate(target, formalGate, dir, () => ({ status: 0, signal: null, spawnFailed: false, out: "claimed PASS without receipt" }))
	})
	mustReject("STALE_PREEXISTING_RESULT", "AA01_STALE_RESULT", () => {
		const dir = dirFor("stale-result")
		const f = writeFixture(dir, formalGate)
		writeFileSync(join(dir, formalGate.receiptName), f.text, "utf8")
		executeAa01ExternalGate(target, formalGate, dir, () => ({ status: 0, signal: null, spawnFailed: false, out: "" }))
	})
	mustReject("MANDATORY_LAYER_ABSENT", "AA01_REQUIRED_GATE_MISSING", () => {
		checkAa01RequiredLayers({ ...target, externalGates: target.externalGates.filter((g) => g.gateId !== "correspondence") })
	})
	mustReject("MANDATORY_LAYER_DUPLICATE", "AA01_REQUIRED_GATE_DUPLICATE", () => {
		checkAa01RequiredLayers({ ...target, externalGates: [...target.externalGates, target.externalGates[0]!] })
	})
	mustReject("IDENTITY_DRIFT", "AA01_IDENTITY_DRIFT", () => {
		assertAa01IdentityUnchanged({ a: "1" }, { a: "2" }, "control")
	})
	const otherTargetIds = [
		VTK_RID_TARGET.targetId,
		VTK_TOCA_TARGET.targetId,
		VTK_08_COMPLETION_ADMISSION_TARGET.targetId,
		VTK_09_PUBLICATION_FENCING_TARGET.targetId,
		TOCA_COMMITTED_HANDOFF_TARGET.targetId,
	]
	if (otherTargetIds.includes(target.targetId)) {
		throw new GateFailure("AA01_ADVERSARIAL", `AA target id collides with an incumbent target: ${target.targetId}`)
	}
	results.push("AA01_CONTROL_UNRELATED_TARGET_CONSERVED=ACCEPTED")
	return results
}

function qualifyAa01Target(runDir: string, work: string, adversarial: boolean): Aa01QualificationSummary {
	const target = VTK_AA_01_TARGET
	const subject = vtk08SubjectIdentity()
	fmt(`  PASS  [AA01_SUBJECT_IDENTITY] head=${subject.head} tree=${subject.tree}`)
	const beforeIdentity = aa01IdentitySnapshot(target)
	const modelPath = join(ROOT, target.model)
	const modelSha = checkRidModelIdentity(modelPath, target.modelSha256, "AA01_MODEL_IDENTITY")
	fmt(`  PASS  [AA01_MODEL_IDENTITY] sha256=${modelSha}`)
	checkRidNoBypass(read(modelPath), target.forbidTokens)
	fmt("  PASS  [AA01_PROOF_AUDIT] static no-bypass scan clean")
	checkRidAudit(modelPath)
	fmt("  PASS  [AA01_PROOF_AUDIT] dafny audit clean")
	const verified = vtk08CheckVerification(modelPath, target.expectedVerified)
	fmt(`  PASS  [AA01_PROOF_VERIFICATION] verified=${verified}`)
	checkAa01RequiredLayers(target)
	fmt("  PASS  [AA01_REQUIRED_LAYERS] all four mandatory fresh layers registered once")
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `AA01_BIND ${p}=${s}`)
	const gateLines: string[] = []
	const gateIds: string[] = []
	// C7-C3-C2 W1.2: allocate ONE fresh invocation identity OUTSIDE the producers
	// and pass it explicitly to the correspondence producer + full gate validation.
	const aa01InvocationRun = `aa01gate-${randomBytes(8).toString("hex")}`
	gateLines.push(`AA01_INVOCATION_RUN=${aa01InvocationRun}`)
	let productionOutDir: string | undefined
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const expectedRun = gate.gateId === "correspondence" ? aa01InvocationRun : undefined
		const executed = executeAa01ExternalGate(target, gate, gateOut, undefined, subject, expectedRun)
		const tag = gate.gateId.replace(/-/g, "_").toUpperCase()
		gateIds.push(gate.gateId)
		gateLines.push(
			`AA01_EXTERNAL_GATE_${tag}=EXECUTED`,
			`AA01_EXTERNAL_GATE_${tag}_EXIT=${executed.status}`,
			`AA01_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${executed.receiptSha256}`,
			`AA01_EXTERNAL_GATE_${tag}_OUT=${executed.outDir}`,
		)
		if (gate.gateId === "production-mutation") productionOutDir = executed.outDir
		fmt(`  PASS  [AA01_EXTERNAL_GATE] ${gate.gateId} executed fresh exit=0 receipt=${executed.receiptSha256.slice(0, 16)}`)
	}
	assertAa01IdentityUnchanged(beforeIdentity, aa01IdentitySnapshot(target), "canonical AA layers")
	assertVtk08SubjectUnchanged(subject, "canonical AA closure")
	// ACT-C7-C2 — FINAL ADJUDICATION: executed coverage from ACCEPTED records only.
	// Absence of the non-mutant receipts at adjudication is FAIL-CLOSED (never a
	// preflight failure): the production-mutation layer must carry the canonically
	// validated guard/exclusion records and the validated concrete-kill detail.
	if (productionOutDir === undefined) {
		throw new GateFailure("AA01_REQUIRED_COVERAGE_MISSING_PROTECTION", "production-mutation layer produced no accepted evidence")
	}
	const nonMutantDir = join(productionOutDir, "non-mutant")
	// C7-C3-C2 W1.5: the parent production invocation run is read from the
	// ACCEPTED production-mutation receipt (itself subject+semantics validated
	// by executeAa01ExternalGate) and supplied INDEPENDENTLY to the non-mutant
	// validator, so a same-subject foreign-run record cannot ride the parent.
	const pmReceiptPath = join(productionOutDir, "production-mutants-receipt.txt")
	let productionInvocationRun: string | undefined
	if (existsSync(pmReceiptPath)) {
		try {
			productionInvocationRun = parseRidReceiptStrict(readFileSync(pmReceiptPath, "utf8")).get("AA01C3C4_PM_RUN_ID")
		} catch {
			productionInvocationRun = undefined
		}
	}
	if (productionInvocationRun === undefined || productionInvocationRun.length === 0) {
		throw new GateFailure(
			"AA01_NON_MUTANT_RUN_MISMATCH",
			"accepted production-mutation receipt carries no AA01C3C4_PM_RUN_ID to bind the non-mutant subphase",
		)
	}
	const nonMutant = validateAa01NonMutantRecords(
		existsSync(nonMutantDir) ? nonMutantDir : productionOutDir,
		subject,
		productionInvocationRun,
	)
	const concreteKills = aa01AcceptedConcreteKills(productionOutDir, target)
	const coverage = deriveAa01ExecutedCoverage({ target, concreteKills, nonMutantRecords: nonMutant.records })
	assertAa01ExecutedCoverage(coverage)
	fmt(
		`  PASS  [AA01_EXECUTED_COVERAGE] protections=${coverage.creditedProtections.length}/${AA01C3C4C1_REQUIRED_PROTECTIONS.length} families=${coverage.creditedFamilies.length}/${AA01C3C4C1_REQUIRED_PROOF_FAMILIES.length} variants=${coverage.creditedVariants.length}`,
	)
	gateLines.push(
		`AA01_EXECUTED_COVERAGE_PROTECTIONS=${coverage.creditedProtections.join(",")}`,
		`AA01_EXECUTED_COVERAGE_FAMILIES=${coverage.creditedFamilies.join(",")}`,
		`AA01_EXECUTED_COVERAGE_VARIANTS=${coverage.creditedVariants.join(",")}`,
		`AA01_EXECUTED_COVERAGE_GUARDS=${coverage.creditedGuards.join(",")}`,
		`AA01_EXECUTED_COVERAGE_EXCLUSIONS=${coverage.creditedExclusions.join(",")}`,
		`AA01_EXECUTED_COVERAGE_RECORD_DIGEST=${coverage.recordDigest}`,
		`AA01_NON_MUTANT_RECORD_DIGESTS=${nonMutant.records.map((r) => `${r.protection}:${r.recordDigest}`).join(",")}`,
		`AA01_NON_MUTANT_RECEIPT_SHA256=${nonMutant.receiptSha256}`,
		`AA01_NON_MUTANT_DETAIL_SHA256=${nonMutant.detailSha256}`,
		`AA01_NON_MUTANT_PARENT_RUN=${productionInvocationRun}`,
	)
	const controlLines = adversarial ? runAa01AdversarialControls(target, work, subject) : []
	for (const c of controlLines) fmt(`  PASS  [AA01_ADVERSARIAL] ${c}`)
	return {
		modelSha,
		verified,
		identityLines,
		gateLines,
		gateIds,
		controlLines,
		runDir,
		subjectHead: subject.head,
		subjectTree: subject.tree,
	}
}

function aa01Main(): number {
	const targetId = ONLY_TARGET!
	writeAa01Receipt([])
	fmt(`VTK-AA auto-approval-authority target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	const work = mkdtempSync(join(tmpdir(), "vtk-aa01-gate-"))
	try {
		if (targetId !== VTK_AA_01_TARGET.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const target = VTK_AA_01_TARGET
		const runDir = aa01RunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		const q = qualifyAa01Target(runDir, work, ADVERSARIAL)
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"VTK_AA_TARGET=REGISTERED",
			`VTK_AA_TARGET_ID=${target.targetId}`,
			`AA01_MODE=${ADVERSARIAL ? "adversarial" : "qualify"}`,
			`AA01_RUN_DIR=${q.runDir}`,
			`AA01_SUBJECT_HEAD=${q.subjectHead}`,
			`AA01_SUBJECT_TREE=${q.subjectTree}`,
			`AA01_EXTERNAL_GATE_ROSTER=${q.gateIds.join(",")}`,
			`AA01_MODEL_SHA256=${q.modelSha}`,
			`AA01_VERIFIED=${q.verified}`,
			`AA01_DAFNY_VERSION=${target.dafnyVersion}`,
			`AA01_REQUIRED_LEMMAS=${target.requiredLemmas}`,
			`AA01_REQUIRED_WITNESSES=${target.requiredWitnesses}`,
			`AA01_PROOF_MUTANT_IDS=${target.proofMutantIds.join(",")}`,
			`AA01_PRODUCTION_MUTANT_IDS=${target.productionMutantIds.join(",")}`,
			`AA01_REQUIRED_ROW_IDS=${[...target.requiredRowIds].sort().join(",")}`,
			`AA01_ROSTER_ROW_IDS=${target.rosterRowIds.join(",")}`,
			...q.identityLines,
			...q.gateLines,
			...q.controlLines,
			`AA01_ADVERSARIAL_CONTROLS=${ADVERSARIAL ? q.controlLines.length : 0}`,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeAa01Receipt(out)
		fmt("\nAA01_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK_AA_TARGET=REGISTERED", "VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeAa01Receipt(out)
		fmt("\nAA01_QUALIFICATION_VERDICT=FAIL")
		return 1
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5 — OPD CANONICAL GATE DISPATCHER
// (`--target opd01-canonical-adversarial-gate`).
//
// One authoritative native OPD registration whose logical verdict is the AND of:
//   Identity/A02  the versioned manifest validates against the EXACT authority
//                 map (no missing/extra/duplicate/malformed/mismatched subject);
//   Artifact      a FRESH AFV receipt on the committed subject is obtained
//                 BEFORE the correspondence driver (which imports compiled
//                 @cline dist) is spawned;
//   Formal        BOTH frozen Dafny models verify (0 errors) and audit clean;
//   Adversarial   all 13 semantic mutants reject on their intended postcondition;
//   Correspondence the CORP 27 independent-oracle rows and the EXACT 33
//                 production-seam witness set all pass with exact multiplicity.
// ---------------------------------------------------------------------------

function opdRunDirOrFail(): string {
	const raw = (process.env.OPD_RUN_OUT ?? "").trim()
	if (raw === "") return mkdtempSync(join(tmpdir(), "vtk-opd-run-"))
	try {
		return resolveFreshRidDir(ROOT, "OPD_RUN_OUT")
	} catch (error) {
		throw new GateFailure("OPD_EVIDENCE_DESTINATION", error instanceof Error ? error.message : String(error))
	}
}

export function opdIdentityPaths(target: OpdTargetSpec): string[] {
	return [...new Set([...target.models.map((m) => m.path), target.oracle, ...target.bindingFiles])].sort()
}

export function opdIdentitySnapshot(target: OpdTargetSpec): Record<string, string> {
	const snap: Record<string, string> = {}
	for (const path of opdIdentityPaths(target)) {
		const p = join(ROOT, path)
		if (!existsSync(p)) throw new GateFailure("OPD_IDENTITY_BINDING", `bound input is missing: ${path}`)
		snap[path] = sha256(read(p))
	}
	return snap
}

export function assertOpdIdentityUnchanged(
	before: Record<string, string>,
	after: Record<string, string>,
	label: string,
): void {
	const changed = Object.keys(before).filter((k) => before[k] !== after[k])
	if (changed.length > 0) {
		throw new GateFailure("OPD_IDENTITY_DRIFT", `${label}: bound identity changed during execution: ${changed.join(", ")}`)
	}
}

function opdRequireExact(map: Map<string, string>, gateId: string, key: string, want: string): void {
	const got = map.get(key)
	if (got === undefined) {
		throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}' lacks required key '${key}'`)
	}
	if (got !== want) {
		throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", `receipt for '${gateId}': ${key}=${got} != required ${want}`)
	}
}

/** Validate one freshly produced OPD correspondence receipt against its exact markers. */
export function validateOpdGateReceipt(gate: OpdExternalGateSpec, target: OpdTargetSpec, text: string): string {
	let map: Map<string, string>
	try {
		map = parseRidReceiptStrict(text)
	} catch (error) {
		throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", error instanceof Error ? error.message : String(error))
	}
	for (const marker of gate.markers) {
		const eq = marker.indexOf("=")
		if (eq <= 0) throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", `registry marker is malformed: ${marker}`)
		opdRequireExact(map, gate.gateId, marker.slice(0, eq), marker.slice(eq + 1))
	}
	for (const key of gate.forbiddenKeys ?? []) {
		if (map.has(key)) {
			throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' carries forbidden key '${key}'`)
		}
	}
	for (const [key, value] of map) {
		if (value === "FAIL" || value.startsWith("FAIL:")) {
			throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", `receipt for '${gate.gateId}' records a failure value: ${key}=${value}`)
		}
	}
	opdRequireExact(map, gate.gateId, "GATE", gate.gate)
	// ACT-CLINEMM-OPD-01-C5-C2 — CANONICAL SUBJECT-AUTHORITY EQUALITY.
	// The child must have admitted THE SAME canonical manifest the native stage
	// admitted: exact digest + exact checked subject count. A different (even
	// otherwise valid) manifest cannot compose a canonical composed result.
	{
		const canonicalManifestAbs = join(ROOT, target.manifest)
		const canonicalManifestText = read(canonicalManifestAbs)
		opdRequireExact(map, gate.gateId, "A02_MANIFEST_SHA256", sha256(canonicalManifestText))
		opdRequireExact(
			map,
			gate.gateId,
			"A02_CHECKED",
			// The native stage admitted THIS canonical manifest with the PER-TARGET
			// validator; the child must report the SAME admitted count from the SAME
			// validator. For the incumbent target this is the incumbent validator,
			// unchanged.
			String(opdManifestValidatorFor(target)(canonicalManifestText, ROOT).checked),
		)
	}
	// ACT-CLINEMM-OPD-01-C5-C1 — EXACT IDENTITY-SET CONSERVATION (not cardinality).
	// The production correspondence driver already enforces the exact CORP/SEAM
	// rosters internally; the native CONSUMER must conserve that same authority, so
	// a same-count substitution or a duplicate replacing a different expected id
	// cannot pass. Membership and multiplicity 1 are exact; ordering is set-based
	// (the driver's own validation is set-based). Count is a DIAGNOSTIC only.
	if (
		OPD_EXPECTED_SEAM_WITNESS_IDS.length !== target.expectedSeamWitnesses ||
		OPD_CORP_EXPECTED_ROW_IDS.length !== target.expectedCorpRows
	) {
		throw new GateFailure(
			"OPD_EXTERNAL_GATE_RECEIPT",
			"OPD target registration disagrees with the authoritative identity sets",
		)
	}
	// The exact CORP/SEAM identity rosters belong to the INCUMBENT correspondence
	// authority: they are required of every gate whose markers claim that
	// verdict. An additive gate (the C7 native phase) reports its OWN row families
	// and conserves the incumbent coverage by the retained correspondence gate in
	// the SAME target's gate list — it must NOT be asked to attest rosters it did
	// not observe. For the incumbent target this branch is unchanged.
	const conservesCorrespondence = gate.markers.some((m) => m.startsWith("OPD_C5_CORRESPONDENCE="))
	if (conservesCorrespondence) {
		const seamSet = validateExactIdentitySet(OPD_EXPECTED_SEAM_WITNESS_IDS, parseIdentityList(map.get("SEAM_WITNESS_IDS")))
		if (!seamSet.ok) {
			throw new GateFailure(
				"OPD_EXTERNAL_GATE_RECEIPT",
				`receipt SEAM_WITNESS_IDS does not conserve the exact ${OPD_EXPECTED_SEAM_WITNESS_IDS.length}-witness roster: ${seamSet.reasons.join("; ")}`,
			)
		}
		const corpSet = validateExactIdentitySet(OPD_CORP_EXPECTED_ROW_IDS, parseIdentityList(map.get("CORP_ROW_IDS")))
		if (!corpSet.ok) {
			throw new GateFailure(
				"OPD_EXTERNAL_GATE_RECEIPT",
				`receipt CORP_ROW_IDS does not conserve the exact ${OPD_CORP_EXPECTED_ROW_IDS.length}-row roster: ${corpSet.reasons.join("; ")}`,
			)
		}
	}
	return sha256(text)
}

export interface OpdGateProcessOutcome {
	readonly status: number | null
	readonly signal: string | null
	readonly spawnFailed: boolean
	readonly out: string
}

export type OpdGateRunner = (gate: OpdExternalGateSpec, outDir: string) => OpdGateProcessOutcome

export interface OpdGateExecution {
	readonly gateId: string
	readonly gate: string
	readonly outDir: string
	readonly status: number | null
	readonly receiptPath: string
	readonly receiptSha256: string
	readonly stdoutPath: string
}

export function executeOpdExternalGate(
	target: OpdTargetSpec,
	gate: OpdExternalGateSpec,
	outDir: string,
	runner?: OpdGateRunner,
): OpdGateExecution {
	const actual: OpdGateRunner =
		runner ??
		((g, dir) => {
			// OPD_EVIDENCE_OUT is the INVOCATION-OWNED destination; the driver writes
			// its structured receipt there. AFV was already admitted BEFORE this spawn.
			// ACT-CLINEMM-OPD-01-C5-C2 — pass the CANONICAL manifest explicitly so an
			// unrelated inherited OPD_MANIFEST_PATH cannot make the child diverge from
			// the manifest the native OPD stage admitted. `run` merges process.env
			// first, then this explicit map, so the canonical path wins.
			const r = run([bunBin(), g.gate], ROOT, { OPD_EVIDENCE_OUT: dir, OPD_MANIFEST_PATH: join(ROOT, target.manifest) }, 1_800_000)
			return { status: r.status, signal: r.signal, spawnFailed: r.spawnFailed, out: r.out }
		})
	const outcome = actual(gate, outDir)
	const stdoutPath = join(outDir, `${gate.gateId}.process.log`)
	writeFileSync(stdoutPath, outcome.out ?? "", "utf8")
	if (outcome.spawnFailed) {
		throw new GateFailure("OPD_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' could not be spawned: ${(outcome.out ?? "").slice(-300)}`)
	}
	if (outcome.signal !== null) {
		throw new GateFailure("OPD_EXTERNAL_GATE_EXECUTION", `gate '${gate.gateId}' was signalled (${outcome.signal}); a killed child is not a pass`)
	}
	if (outcome.status !== 0) {
		throw new GateFailure(
			"OPD_EXTERNAL_GATE_EXECUTION",
			`gate '${gate.gateId}' exited ${String(outcome.status)}; a child PASS string cannot override a failed exit: ${(outcome.out ?? "").slice(-300)}`,
		)
	}
	const receiptPath = join(outDir, gate.receiptName)
	if (!existsSync(receiptPath)) {
		throw new GateFailure("OPD_EXTERNAL_GATE_RECEIPT", `gate '${gate.gateId}' exited 0 but wrote no fresh receipt at ${receiptPath}`)
	}
	const receiptSha256 = validateOpdGateReceipt(gate, target, read(receiptPath))
	return { gateId: gate.gateId, gate: gate.gate, outDir, status: outcome.status, receiptPath, receiptSha256, stdoutPath }
}

export interface OpdAfvProcessOutcome {
	readonly status: number | null
	readonly out: string
}

/** Deterministic injection seam (mirrors OpdGateRunner) for the AFV child process. */
export type OpdAfvRunner = (target: OpdTargetSpec, runDir: string) => OpdAfvProcessOutcome

/**
 * ACT-CLINEMM-OPD-01-C5-C1 — freeze the qualifying Git subject at native run
 * admission from the actual repository context (trusted `git rev-parse`).
 */
export function opdSubjectIdentity(): Vtk08SubjectIdentity {
	const head = run(["git", "rev-parse", "HEAD"], ROOT)
	const tree = run(["git", "rev-parse", "HEAD^{tree}"], ROOT)
	if (head.status !== 0 || tree.status !== 0) {
		throw new GateFailure("OPD_SUBJECT_IDENTITY", "committed subject identity is unavailable (git rev-parse failed)")
	}
	return {
		head: vtk08ValidateSubjectIdentity(head.out.trim(), "HEAD"),
		tree: vtk08ValidateSubjectIdentity(tree.out.trim(), "HEAD^{tree}"),
	}
}

/** The qualifying subject must still be the committed subject at every boundary. */
export function assertOpdSubjectUnchanged(before: Vtk08SubjectIdentity, label: string): Vtk08SubjectIdentity {
	const after = opdSubjectIdentity()
	if (after.head !== before.head || after.tree !== before.tree) {
		throw new GateFailure(
			"OPD_SUBJECT_DRIFT",
			`${label}: subject changed during execution (${before.head}/${before.tree} -> ${after.head}/${after.tree})`,
		)
	}
	return after
}

export interface OpdAfvResult {
	readonly outcome: string
	readonly ok: boolean
	readonly receiptPath: string
	readonly subjectHead: string
	readonly subjectTree: string
	readonly routeConfig: string
	readonly configDigest: string
	readonly requestedSpecifiers: readonly string[]
	readonly artifacts: Record<string, string>
}

/**
 * ARTIFACT ADMISSION. Runs the EXISTING freshness authority (`sdk-artifact-freshness.ts`)
 * on the selected route + specifiers, targeting the committed subject. This is
 * invoked BEFORE the correspondence driver (which statically imports compiled
 * @cline dist) is spawned, so a stale/foreign/missing artifact cannot be
 * consumed by a correspondence child. A non-qualifying outcome is a FAILURE.
 */
export function opdAfvPreflight(
	target: OpdTargetSpec,
	runDir: string,
	expectedSubject: Vtk08SubjectIdentity,
	afvRunner?: OpdAfvRunner,
): OpdAfvResult {
	// ACT-CLINEMM-OPD-01-C5-C1 — `expectedSubject` is the qualifying Git subject
	// frozen at native admission. The preflight proves the AFV receipt carries THIS
	// subject, the selected route/config digest, the exact expected specifiers and
	// the actual resolved compiled-artifact identities.
	const actual: OpdAfvRunner =
		afvRunner ??
		((t) => {
			const resp = run(
				[
					bunBin(),
					"factory/scripts/sdk-artifact-freshness.ts",
					"--config",
					t.afvRoute,
					"--base-dir",
					"apps/vscode",
					"--specifiers",
					t.afvSpecifiers.join(","),
				],
				ROOT,
				undefined,
				1_800_000,
			)
			return { status: resp.status, out: resp.out ?? "" }
		})
	const resp = actual(target, runDir)
	const out = resp.out ?? ""
	const jsonStart = out.indexOf("{")
	const jsonEnd = out.lastIndexOf("}")
	if (jsonStart < 0 || jsonEnd <= jsonStart) {
		throw new GateFailure("OPD_AFV_ADMISSION", `AFV produced no JSON (exit ${resp.status}): ${out.slice(-400)}`)
	}
	const text = out.slice(jsonStart, jsonEnd + 1)
	const receiptPath = join(runDir, "opd-afv-receipt.json")
	writeFileSync(receiptPath, text, "utf8")
	let parsed: {
		outcome?: unknown
		ok?: unknown
		receipt?: {
			schema?: unknown
			subjectHead?: unknown
			subjectTree?: unknown
			config?: unknown
			configDigest?: unknown
			requestedSpecifiers?: unknown
			artifacts?: unknown
			packages?: unknown
		}
	}
	try {
		parsed = JSON.parse(text)
	} catch (error) {
		throw new GateFailure("OPD_AFV_ADMISSION", `AFV JSON is unparseable: ${error instanceof Error ? error.message : String(error)}`)
	}
	const outcome = typeof parsed.outcome === "string" ? parsed.outcome : "UNKNOWN"
	const ok = parsed.ok === true
	const qualifying = outcome === "FRESH_VERIFIED" || outcome === "FRESH_AFTER_REBUILD"
	if (resp.status !== 0 || !ok || !qualifying) {
		throw new GateFailure(
			"OPD_AFV_ADMISSION",
			`AFV not qualifying (exit ${resp.status}, outcome=${outcome}, ok=${String(ok)}): ${out.slice(-400)}`,
		)
	}
	const receipt = parsed.receipt
	if (!receipt || typeof receipt !== "object") {
		throw new GateFailure("OPD_AFV_ADMISSION", "AFV receipt lacks a receipt object")
	}
	// --- receipt schema identity (reuse the AFV-owned schema constant).
	if (receipt.schema !== RECEIPT_SCHEMA) {
		throw new GateFailure("OPD_AFV_ADMISSION", `AFV receipt schema is ${String(receipt.schema)}, expected ${RECEIPT_SCHEMA}`)
	}
	// --- EXACT SUBJECT IDENTITY: observed HEAD/TREE must be well-formed, non-zero
	//     and literally equal to the qualifying Git subject frozen at admission.
	// Reuse the incumbent trusted identity validator, but fail at the OPD AFV
	// admission boundary so a malformed/absent subject is an OPD_AFV_ADMISSION.
	const requireSubject = (value: unknown, label: string): string => {
		try {
			return vtk08ValidateSubjectIdentity(typeof value === "string" ? value : "", label)
		} catch (error) {
			const e = error as GateFailure
			throw new GateFailure(
				"OPD_AFV_ADMISSION",
				`${label} is not a usable committed identity: ${e.detail ?? String(error)}`,
			)
		}
	}
	const observedHead = requireSubject(receipt.subjectHead, "OPD AFV subjectHead")
	const observedTree = requireSubject(receipt.subjectTree, "OPD AFV subjectTree")
	if (observedHead !== expectedSubject.head || observedTree !== expectedSubject.tree) {
		throw new GateFailure(
			"OPD_AFV_ADMISSION",
			`AFV receipt subject (${observedHead}/${observedTree}) != qualifying subject (${expectedSubject.head}/${expectedSubject.tree})`,
		)
	}
	// --- selected route/config identity + digest (reuse the AFV digest helper).
	const routeConfigAbs = resolve(ROOT, target.afvRoute)
	if (typeof receipt.config !== "string" || resolve(receipt.config) !== routeConfigAbs) {
		throw new GateFailure(
			"OPD_AFV_ADMISSION",
			`AFV receipt route config is ${String(receipt.config)}, expected ${routeConfigAbs}`,
		)
	}
	const liveConfigDigest = sha256File(routeConfigAbs)
	if (liveConfigDigest === null) {
		throw new GateFailure("OPD_AFV_ADMISSION", `route config is unreadable: ${routeConfigAbs}`)
	}
	if (receipt.configDigest !== liveConfigDigest) {
		throw new GateFailure(
			"OPD_AFV_ADMISSION",
			`AFV receipt configDigest ${String(receipt.configDigest)} != current ${liveConfigDigest}`,
		)
	}
	// --- expected specifiers exactly.
	const reqRaw = Array.isArray(receipt.requestedSpecifiers) ? receipt.requestedSpecifiers : []
	const req = reqRaw.filter((s): s is string => typeof s === "string")
	const specExpected = [...target.afvSpecifiers]
	const specMissing = specExpected.filter((s) => !req.includes(s))
	const specExtra = req.filter((s) => !specExpected.includes(s))
	if (specMissing.length > 0 || specExtra.length > 0 || req.length !== specExpected.length) {
		throw new GateFailure(
			"OPD_AFV_ADMISSION",
			`AFV receipt requestedSpecifiers [${req.join(",")}] != expected [${specExpected.join(",")}]`,
		)
	}
	// --- required RESOLVED artifact identities (current bytes) + package dist identities.
	const arts = Array.isArray(receipt.artifacts) ? (receipt.artifacts as Array<Record<string, unknown>>) : []
	const pkgs = Array.isArray(receipt.packages) ? (receipt.packages as Array<Record<string, unknown>>) : []
	const artifacts: Record<string, string> = {}
	for (const spec of specExpected) {
		const art = arts.find((a) => a && a.specifier === spec)
		if (!art) throw new GateFailure("OPD_AFV_ADMISSION", `AFV receipt lacks the required resolved artifact for ${spec}`)
		const realPath = typeof art.realPath === "string" ? art.realPath : ""
		const liveReal = realPath.length > 0 ? realpathOrNull(realPath) : null
		if (liveReal === null || !isInsideRepo(ROOT, liveReal)) {
			throw new GateFailure(
				"OPD_AFV_ADMISSION",
				`AFV receipt artifact for ${spec} does not resolve inside the checkout: ${realPath}`,
			)
		}
		if (art.kind !== "compiled-dist") {
			throw new GateFailure("OPD_AFV_ADMISSION", `AFV receipt artifact for ${spec} is kind ${String(art.kind)}, expected compiled-dist`)
		}
		const liveDigest = sha256File(liveReal)
		if (liveDigest === null) {
			throw new GateFailure("OPD_AFV_ADMISSION", `AFV receipt artifact for ${spec} is unreadable: ${liveReal}`)
		}
		if (art.fileSha256 !== liveDigest) {
			throw new GateFailure(
				"OPD_AFV_ADMISSION",
				`AFV receipt artifact digest for ${spec} (${String(art.fileSha256)}) != current ${liveDigest}`,
			)
		}
		const pkg = pkgs.find((p) => p && p.name === spec)
		if (!pkg || typeof pkg.distDigest !== "string" || !/^[0-9a-f]{64}$/.test(pkg.distDigest)) {
			throw new GateFailure("OPD_AFV_ADMISSION", `AFV receipt lacks a package distDigest for ${spec}`)
		}
		artifacts[spec] = liveDigest
	}
	return {
		outcome,
		ok,
		receiptPath,
		subjectHead: observedHead,
		subjectTree: observedTree,
		routeConfig: routeConfigAbs,
		configDigest: liveConfigDigest,
		requestedSpecifiers: specExpected,
		artifacts,
	}
}

export interface OpdQualificationSummary {
	readonly subjectHead: string
	readonly subjectTree: string
	readonly identityLines: string[]
	readonly models: ReadonlyArray<{ readonly id: string; readonly sha256: string; readonly verified: number }>
	readonly mutantsRejected: number
	readonly a02Checked: number
	readonly a02ManifestSha256: string
	readonly afvOutcome: string
	readonly afvSubjectHead: string
	readonly afvSubjectTree: string
	readonly afvConfigDigest: string
	readonly afvArtifacts: Record<string, string>
	readonly gateLines: string[]
	readonly runDir: string
}

/**
 * THE ONE native OPD qualification. Runs the non-dist layers (both models
 * verify/audit, 13 semantic mutants, A02 source admission) and the AFV preflight
 * BEFORE spawning the correspondence driver, then validates its receipt and
 * asserts the bound identity is unchanged. Any failure is a GateFailure.
 */
export interface OpdAdmittedGateStatus {
	readonly gateId: string
	readonly status: number | null
	readonly receiptSha256: string
	readonly outDir: string
}

/**
 * ACT-CLINEMM-OPD-01-C5-C1 — the PRE-IMPORT ADMISSION seam. It performs the AFV
 * artifact admission (which proves the current qualifying Git subject, the
 * selected route/config digest and the resolved compiled-artifact identities),
 * re-proves the subject is still current, and ONLY THEN spawns the dist-importing
 * correspondence child. A wrong/missing/stale/foreign AFV receipt is rejected
 * BEFORE any correspondence child can launch. Exported so the "no launch on
 * invalid AFV" propagation is testable without running the formal (Dafny) layers.
 */
export function opdRunAdmittedCorrespondence(
	target: OpdTargetSpec,
	runDir: string,
	expectedSubject: Vtk08SubjectIdentity,
	afvRunner?: OpdAfvRunner,
	runner?: OpdGateRunner,
): { readonly afv: OpdAfvResult; readonly statuses: readonly OpdAdmittedGateStatus[] } {
	const afv = opdAfvPreflight(target, runDir, expectedSubject, afvRunner)
	assertOpdSubjectUnchanged(expectedSubject, "canonical OPD gates pre-import")
	const statuses: OpdAdmittedGateStatus[] = []
	for (const gate of target.externalGates) {
		const gateOut = join(runDir, gate.gateId)
		mkdirSync(gateOut, { recursive: true })
		const executed = executeOpdExternalGate(target, gate, gateOut, runner)
		statuses.push({ gateId: gate.gateId, status: executed.status, receiptSha256: executed.receiptSha256, outDir: executed.outDir })
	}
	return { afv, statuses }
}

// ---------------------------------------------------------------------------
// ACT-CLINEMM-OPD-01-C5-C3 — PURE FAIL-FAST OPD SOURCE-ADMISSION PREFLIGHT.
//
// WHY. The HAA-04-03-C7 dispatch-admission ordering change invalidated the
// whole-file OPD source binding for `production:agent-runtime`. The native OPD
// stage previously ran the COSTLY layers (both Dafny model verifications and
// the 13 semantic mutants) BEFORE the A02 source admission, so a stale /
// malformed / missing selected manifest was only rejected after minutes of
// wasted work. This preflight runs the SAME canonical OPD manifest selector +
// the SAME `validateOpdSourceManifest` validator BEFORE any costly layer starts
// in BOTH routes that select OPD (the OPD-targeted route and the unscoped
// canonical packaging route).
//
// It is a PURE OPTIMISATION, never an admission substitute: the native A02
// admission block inside `qualifyOpdTarget`, the child driver revalidation, the
// AFV preflight and the identity/terminal-subject guards all remain the real
// admission seams. Failed/unavailable validation is fail-closed.
// ---------------------------------------------------------------------------
export interface OpdQualifySeam {
	/** NEGATIVE-CONTROL ONLY (tests): alternate manifest TEXT validated instead
	 *  of the canonical file; `null` simulates an ABSENT manifest. It cannot make
	 *  an invalid manifest admissible — the SAME validator decides admission. */
	readonly manifestText?: string | null
	/** OBSERVATION ONLY (tests): invoked immediately BEFORE each COSTLY layer
	 *  (formal verify, mutation, correspondence). It may count calls, and it may
	 *  throw to abort the layer; it cannot admit anything. */
	readonly onCostlyCall?: (layer: string) => void
}

export interface OpdSourceAdmissionPreflightResult {
	readonly checked: number
	readonly manifestSha256: string
}

// ACT-CLINEMM-OPD-02-C7 W4 — PER-TARGET source-admission validator selection.
//
// The incumbent validator remains the default for every pre-existing target
// (including the frozen `OPD_TARGET`), so no inherited admission is weakened.
// Only the additive C7 successor target selects the successor admission, which
// is the incumbent validator invoked with the extended authority map.
const OPD_MANIFEST_VALIDATOR_BY_TARGET: Readonly<Record<string, typeof validateOpdSourceManifest>> = {
	[OPD_C7_TARGET.targetId]: validateOpdC7SourceManifest,
}

export function opdManifestValidatorFor(target: OpdTargetSpec): typeof validateOpdSourceManifest {
	return OPD_MANIFEST_VALIDATOR_BY_TARGET[target.targetId] ?? validateOpdSourceManifest
}

export function opdSourceAdmissionPreflight(
	target: OpdTargetSpec,
	seam?: OpdQualifySeam,
	repoRoot: string = ROOT,
): OpdSourceAdmissionPreflightResult {
	let manifestText: string
	if (seam !== undefined && seam.manifestText !== undefined) {
		if (seam.manifestText === null) {
			throw new GateFailure("OPD_A02_SOURCE_ADMISSION", `manifest is missing: ${target.manifest}`)
		}
		manifestText = seam.manifestText
	} else {
		const manifestPath = join(repoRoot, target.manifest)
		if (!existsSync(manifestPath)) {
			throw new GateFailure("OPD_A02_SOURCE_ADMISSION", `manifest is missing: ${target.manifest}`)
		}
		manifestText = read(manifestPath)
	}
	const verdict = opdManifestValidatorFor(target)(manifestText, repoRoot)
	if (!verdict.ok) {
		throw new GateFailure("OPD_A02_SOURCE_ADMISSION", verdict.reasons.join("; "))
	}
	return { checked: verdict.checked, manifestSha256: sha256(manifestText) }
}

/**
 * ACT-CLINEMM-OPD-01-C5-C3 — the UNSCOPED-route fail-fast gate. Applies the
 * canonical OPD scope selector; when this run selects the OPD target it runs the
 * canonical preflight BEFORE any costly base-proof work. A scoped kernel
 * selection that excludes OPD neither requires the OPD manifest nor claims OPD.
 */
export function opdUnscopedEarlySourceAdmissionPreflight(
	kernelSelector: string | null,
	seam?: OpdQualifySeam,
): RidScopeSelection {
	const selection = opdScopeSelection(kernelSelector)
	if (selection.run) opdSourceAdmissionPreflight(OPD_TARGET, seam)
	return selection
}

export function qualifyOpdTarget(
	runDir: string,
	runner?: OpdGateRunner,
	afvRunner?: OpdAfvRunner,
	seam?: OpdQualifySeam,
	// ACT-CLINEMM-OPD-02-C7 W4 — the target is an explicit parameter so the
	// additive C7 successor target runs the SAME native qualification body as the
	// frozen OPD_TARGET. The default preserves every incumbent caller byte-exactly.
	target: OpdTargetSpec = OPD_TARGET,
): OpdQualificationSummary {
	// ACT-CLINEMM-OPD-01-C5-C3 — FAIL-FAST source-admission PREFLIGHT, BEFORE any
	// costly layer. Optimisation only; the native A02 admission block below stays
	// the real seam.
	opdSourceAdmissionPreflight(target, seam)
	// ACT-CLINEMM-OPD-01-C5-C1 — freeze the qualifying Git subject at native
	// admission, before any layer runs; every layer must conserve this subject.
	const subject = opdSubjectIdentity()
	const beforeIdentity = opdIdentitySnapshot(target)

	const models: Array<{ id: string; sha256: string; verified: number }> = []
	for (const m of target.models) {
		const modelPath = join(ROOT, m.path)
		const modelSha = checkRidModelIdentity(modelPath, m.sha256, "OPD_MODEL_IDENTITY")
		checkRidNoBypass(read(modelPath), target.forbidTokens)
		seam?.onCostlyCall?.(`model:${m.id}`)
		checkRidAudit(modelPath)
		const verified = checkRidVerification(modelPath, m.expectedVerified)
		fmt(`  PASS  [OPD_FORMAL] model ${m.id} verified=${verified} audit clean sha=${modelSha.slice(0, 16)}…`)
		models.push({ id: m.id, sha256: modelSha, verified })
	}

	// 13 semantic mutants (C3-C3 M1–M10 + C8 M1–M3). Run in BOTH modes; a mutant
	// that does NOT fail at a postcondition (parse/type/setup) is a FAILURE.
	let mutantsRejected = 0
	for (const id of target.mutantIds) {
		const rel = OPD_MUTANT_FILE_BY_ID[id]
		if (!rel) throw new GateFailure("OPD_MUTATION_ROSTER", `unknown mutant id '${id}'`)
		const mp = join(ROOT, rel)
		if (!existsSync(mp)) throw new GateFailure("OPD_MUTATION_ROSTER", `mutant '${id}' missing: ${rel}`)
		seam?.onCostlyCall?.(`mutant:${id}`)
		const r = run(["dafny", "verify", mp], ROOT, undefined, 1_800_000)
		const outcome = classifyVerification(r, read(mp))
		if (outcome.kind !== "proof_failed") {
			throw new GateFailure("OPD_MUTATION_REJECTION", `mutant '${id}' was not rejected on a postcondition: ${outcome.kind}`)
		}
		mutantsRejected += 1
	}
	fmt(`  PASS  [OPD_MUTATIONS] ${mutantsRejected}/${target.mutantIds.length} semantic mutants rejected on intended postconditions`)

	// A02 — REAL source admission (native). The driver re-validates the same
	// manifest with the SAME validator; the gate fails here first on tamper.
	const manifestPath = join(ROOT, target.manifest)
	if (!existsSync(manifestPath)) {
		throw new GateFailure("OPD_A02_SOURCE_ADMISSION", `manifest is missing: ${target.manifest}`)
	}
	const manifestText = read(manifestPath)
	const verdict = opdManifestValidatorFor(target)(manifestText, ROOT)
	if (!verdict.ok) {
		throw new GateFailure("OPD_A02_SOURCE_ADMISSION", verdict.reasons.join("; "))
	}
	fmt(`  PASS  [OPD_A02] ${verdict.checked} source subjects admitted (manifest ${sha256(manifestText).slice(0, 16)}…)`)

	// AFV admission + correspondence (CORP + SEAM) — the pre-import admission
	// proves the qualifying subject/route/artifacts BEFORE the dist-importing
	// correspondence child (which statically imports compiled @cline dist) spawns.
	seam?.onCostlyCall?.("correspondence")
	const admitted = opdRunAdmittedCorrespondence(target, runDir, subject, afvRunner, runner)
	const afv = admitted.afv
	fmt(`  PASS  [OPD_AFV] ${afv.outcome} subject=${afv.subjectHead.slice(0, 12)}… route=${afv.requestedSpecifiers.join(",")}`)
	const gateLines: string[] = []
	for (const st of admitted.statuses) {
		const tag = st.gateId.replace(/-/g, "_").toUpperCase()
		gateLines.push(
			`OPD_EXTERNAL_GATE_${tag}=EXECUTED`,
			`OPD_EXTERNAL_GATE_${tag}_EXIT=${st.status}`,
			`OPD_EXTERNAL_GATE_${tag}_RECEIPT_SHA256=${st.receiptSha256}`,
			`OPD_EXTERNAL_GATE_${tag}_OUT=${st.outDir}`,
		)
		fmt(`  PASS  [OPD_EXTERNAL_GATE] ${st.gateId} executed fresh exit=0 receipt=${st.receiptSha256.slice(0, 16)}`)
	}

	assertOpdIdentityUnchanged(beforeIdentity, opdIdentitySnapshot(target), "canonical OPD gates")
	assertOpdSubjectUnchanged(subject, "canonical OPD terminal")
	const identityLines = Object.entries(beforeIdentity).map(([p, s]) => `OPD_BIND ${p}=${s}`)
	return {
		subjectHead: subject.head,
		subjectTree: subject.tree,
		identityLines,
		models,
		mutantsRejected,
		a02Checked: verdict.checked,
		a02ManifestSha256: sha256(manifestText),
		afvOutcome: afv.outcome,
		afvSubjectHead: afv.subjectHead,
		afvSubjectTree: afv.subjectTree,
		afvConfigDigest: afv.configDigest,
		afvArtifacts: afv.artifacts,
		gateLines,
		runDir,
	}
}

const OPD_RECEIPT_OUT = process.env.OPD_RECEIPT_OUT ?? ""

function writeOpdReceipt(lines: readonly string[]): void {
	if (OPD_RECEIPT_OUT.length === 0) return
	mkdirSync(dirname(OPD_RECEIPT_OUT), { recursive: true })
	writeFileSync(OPD_RECEIPT_OUT, `${lines.join("\n")}\n`, "utf8")
}

export function opdScopeSelection(kernelSelector: string | null): RidScopeSelection {
	if (kernelSelector === null) return { run: true, reason: "UNSCOPED_CANONICAL_RUN_INCLUDES_OPD_TARGET" }
	return { run: false, reason: `SCOPED_KERNEL_SELECTION_EXCLUDES_OPD:${kernelSelector}` }
}

function opdMain(target: OpdTargetSpec = OPD_TARGET): number {
	const targetId = ONLY_TARGET!
	const work = mkdtempSync(join(tmpdir(), "vtk-opd-gate-"))
	fmt(`OPD target qualification  mode=${ADVERSARIAL ? "adversarial" : "qualify"}  target=${targetId}`)
	const out: string[] = []
	try {
		if (targetId !== target.targetId) {
			throw new GateFailure("MANIFEST", `unknown target '${targetId}'`)
		}
		const runDir = opdRunDirOrFail()
		fmt(`  run dir: ${runDir}`)
		// ACT-CLINEMM-OPD-02-C7 W4 — the SELECTED target is threaded through: the
		// default parameter would otherwise silently qualify the frozen OPD_TARGET
		// (and its frozen C5-C5 manifest) while the receipt claimed this target id.
		const q = qualifyOpdTarget(runDir, undefined, undefined, undefined, target)
		const modelLines: string[] = []
		for (const m of q.models) {
			const tag = m.id.toUpperCase()
			modelLines.push(`OPD_MODEL_${tag}_SHA256=${m.sha256}`, `OPD_MODEL_${tag}_VERIFIED=${m.verified}`)
		}
		out.push(
			"VTK_CANONICAL_QUALIFICATION=PASS",
			"OPD_TARGET=REGISTERED",
			`OPD_TARGET_ID=${target.targetId}`,
			`OPD_MODE=${ADVERSARIAL ? "adversarial" : "qualify"}`,
			`OPD_RUN_DIR=${q.runDir}`,
			...modelLines,
			`OPD_MUTANTS_REJECTED=${q.mutantsRejected}/${target.mutantIds.length}`,
			`OPD_A02_CHECKED=${q.a02Checked}`,
			`OPD_A02_MANIFEST_SHA256=${q.a02ManifestSha256}`,
			`OPD_AFV_OUTCOME=${q.afvOutcome}`,
			`OPD_SUBJECT_HEAD=${q.subjectHead}`,
			`OPD_SUBJECT_TREE=${q.subjectTree}`,
			`OPD_AFV_SUBJECT_HEAD=${q.afvSubjectHead}`,
			`OPD_AFV_SUBJECT_TREE=${q.afvSubjectTree}`,
			`OPD_AFV_CONFIG_DIGEST=${q.afvConfigDigest}`,
			...Object.entries(q.afvArtifacts).map(
				([s, d]) => `OPD_AFV_ARTIFACT_${s.replace(/[^A-Za-z0-9]/g, "_").toUpperCase()}=${d}`,
			),
			`OPD_EXTERNAL_GATE_ROSTER=${target.externalGates.map((g) => g.gateId).join(",")}`,
			...q.identityLines,
			...q.gateLines,
			"GATE=tools/formal-verification/gate/vtk-qualify.ts",
		)
		writeOpdReceipt(out)
		fmt("\nOPD_QUALIFICATION_VERDICT=PASS")
		return 0
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		out.push("VTK_CANONICAL_QUALIFICATION=FAIL", `FAILURE=${e.boundary ?? "UNKNOWN"}: ${e.detail ?? String(error)}`)
		writeOpdReceipt(out)
		fmt("\nOPD_QUALIFICATION_VERDICT=FAIL")
		return 1
	} finally {
		rmSync(work, { recursive: true, force: true })
	}
}

function main(): number {
	try {
		assertRidSelectorConsistency(process.argv)
	} catch (error) {
		const e = error as GateFailure
		fmt(`\n  FAIL  ${e.boundary ?? "MANIFEST"}: ${e.detail ?? String(error)}`)
		fmt("QUALIFICATION_VERDICT=FAIL\nRESULT=FAIL")
		return 1
	}
	if (ONLY_TARGET !== null) {
		if (ONLY_TARGET === VTK_BRQ_TARGET.targetId) return brqMain()
		if (ONLY_TARGET === TOCA_COMMITTED_HANDOFF_TARGET.targetId) return tocaHandoffMain()
		if (ONLY_TARGET === VTK_TOCA_TARGET.targetId) return tocaMain()
		if (ONLY_TARGET === VTK_08_COMPLETION_ADMISSION_TARGET.targetId) return vtk08Main()
		if (ONLY_TARGET === VTK_09_PUBLICATION_FENCING_TARGET.targetId) return vtk09Main()
		if (ONLY_TARGET === VTK_AA_01_TARGET.targetId) return aa01Main()
		if (ONLY_TARGET === OPD_TARGET.targetId) return opdMain()
		// ACT-CLINEMM-OPD-02-C7 W4 — the additive successor target runs the SAME
		// native qualification body, with the successor manifest/admission and the
		// shared W1b dispatcher as its external gate.
		if (ONLY_TARGET === OPD_C7_TARGET.targetId) return opdMain(OPD_C7_TARGET)
		return ridMain()
	}
	const work = mkdtempSync(join(tmpdir(), "vtk03-gate-"))
	fmt(`VTK-03 qualification gate  mode=${ADVERSARIAL ? "adversarial" : "qualify"}`)
	fmt(`  root : ${ROOT}`)

	// ACT-CLINEMM-OPD-01-C5-C3 — FAIL-FAST OPD SOURCE-ADMISSION PREFLIGHT for the
	// UNSCOPED canonical packaging route, BEFORE any costly base-proof layer. When
	// this run selects the OPD target, a stale/malformed/missing selected manifest
	// is rejected immediately (not after minutes of formal work). A scoped kernel
	// selection that excludes OPD neither requires the OPD manifest nor claims
	// OPD. The native A02 admission (inside qualifyOpdTarget) and the child
	// revalidation remain the real admission authority; this is an optimisation.
	try {
		opdUnscopedEarlySourceAdmissionPreflight(ONLY_KERNEL)
	} catch (error) {
		return fail("OPD_SOURCE_ADMISSION_PREFLIGHT", error, work)
	}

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
		// ACT-CLINEMM-VTK-05-C4-CONTINUATION-03 — the EXPLICIT FORMAL
		// QUALIFICATION of the containment authority. It runs in BOTH modes: it is
		// part of qualification, never an optional extra, so no PASS receipt can be
		// composed while it has not settled.
		executables["correspondence"] = checkFormalCorrespondence(work)
		// ACT-CLINEMM-VTK-BWA-02-C2 — the structured managed-command join
		// correspondence. Mandatory in BOTH qualification modes; fail-closed.
		executables["bwa_correspondence"] = checkFormalCorrespondence(work, BWA_CORRESPONDENCE)
		// ACT-CLINEMM-VTK-07-C1 — the target-specific composition proof over the
		// REGENERATED member models. It is part of qualification in BOTH modes.
		//
		// ACT-CLINEMM-VTK-07-C2 — SCOPED SELECTION PRESERVATION. The step is
		// required for the unscoped canonical run and for a scope that includes
		// BOTH members; a scope that excluded a member does not require the
		// absent member and MUST NOT claim composition qualification.
		const compositionSelection = compositionScopeSelection(models, ONLY_KERNEL)
		if (compositionSelection.run) {
			executables["composition"] = checkComposition(work, models)
			// ACT-CLINEMM-VTK-07-C2 — Q04/Q05 EXECUTABLE composition campaigns over
			// the composed model THIS run just verified.
			executables["composition_campaigns"] = checkCompositionCampaigns(work)
			// ACT-CLINEMM-VTK-07-C3 — Q06/Q07 EXECUTABLE witnesses (12 P01–P12 +
			// 8 Q07 boundary fixtures), identity-checked and mandatory so no
			// canonical PASS can be emitted while they were never executed (R01).
			executables["executable_evidence"] = checkExecutableEvidence(work)
		} else {
			executables["composition"] = {
				qualified: false,
				skipped: true,
				reason: compositionSelection.reason,
				missing_members: compositionSelection.missingMembers,
			}
			executables["composition_campaigns"] = {
				qualified: false,
				skipped: true,
				reason: compositionSelection.reason,
			}
			executables["executable_evidence"] = {
				qualified: false,
				skipped: true,
				reason: compositionSelection.reason,
			}
		}
		// ACT-CLINEMM-VTK-07-C3 — FINAL COMPOSITION ACCEPTANCE: all Q04–Q07 must
		// be present and qualified before any composed PASS may be emitted; a
		// scoped selection that excluded a composition member must not claim it.
		assertCompositionEvidenceComplete(executables, compositionSelection)
		// ACT-CLINEMM-VTK-RID-C3 — the DEFAULT (unscoped) canonical qualification
		// includes the registered VTK-RID target exactly once, executing its three
		// external gates FRESH. A scoped kernel selection keeps the incumbent
		// semantics and does NOT claim the RID target.
		const ridSelection = ridScopeSelection(ONLY_KERNEL)
		if (ridSelection.run) {
			const ridRunDir = ridRunDirOrFail()
			executables["rid_target"] = { qualified: true, run_dir: ridRunDir, ...qualifyRidTarget(work, false, ridRunDir) }
		} else {
			executables["rid_target"] = { qualified: false, skipped: true, reason: ridSelection.reason }
		}
		// ACT-CLINEMM-VTK-TOCA-01-C4 — the DEFAULT (unscoped) canonical
		// qualification includes the registered VTK-TOCA target exactly once,
		// executing its three external gates FRESH. A scoped kernel selection
		// keeps the incumbent semantics and does NOT claim the TOCA target.
		const tocaSelection = tocaScopeSelection(ONLY_KERNEL)
		if (tocaSelection.run) {
			const tocaRunDir = tocaRunDirOrFail()
			executables["toca_target"] = { qualified: true, run_dir: tocaRunDir, ...qualifyTocaTarget(tocaRunDir) }
		} else {
			executables["toca_target"] = { qualified: false, skipped: true, reason: tocaSelection.reason }
		}
		// ACT-CLINEMM-EAC-TOCA-C5-C3-C4 — the DEFAULT (unscoped) canonical
		// qualification includes the registered COMMITTED-HANDOFF target exactly
		// once, executing its three REQUIRED external producers FRESH. A scoped
		// kernel selection keeps the incumbent semantics and does NOT claim it.
		const tocaHandoffSelection = tocaHandoffScopeSelection(ONLY_KERNEL)
		if (tocaHandoffSelection.run) {
			const tocaHandoffRunDir = tocaHandoffRunDirOrFail()
			executables["toca_committed_handoff_target"] = {
				qualified: true,
				run_dir: tocaHandoffRunDir,
				...qualifyTocaCommittedHandoffTarget(tocaHandoffRunDir),
			}
		} else {
			executables["toca_committed_handoff_target"] = {
				qualified: false,
				skipped: true,
				reason: tocaHandoffSelection.reason,
			}
		}
		// ACT-CLINEMM-OPD-01-C5 — the DEFAULT (unscoped) canonical qualification
		// includes the registered OPD target exactly once, executing its native
		// proof/adversarial/artifact/correspondence layers FRESH. A scoped kernel
		// selection keeps the incumbent semantics and does NOT claim the OPD target.
		const opdSelection = opdScopeSelection(ONLY_KERNEL)
		if (opdSelection.run) {
			const opdRunDir = opdRunDirOrFail()
			executables["opd_target"] = { qualified: true, run_dir: opdRunDir, ...qualifyOpdTarget(opdRunDir) }
		} else {
			executables["opd_target"] = { qualified: false, skipped: true, reason: opdSelection.reason }
		}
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
		// C2 W1.3 — the EXPECTED semantic campaign population is MANDATORY.
		assertCampaignSettled(
			campaign,
			SEMANTIC_MUTATIONS.map((m) => m.id),
		)
		const challengeId = "vtk03.renewal-decision-core"
		const challengeOverlay = overlayRefs[challengeId] ?? overlayRefs[Object.keys(overlayRefs)[0]!]!
		const challenges = runIntegrityChallenges(work, {
			overlay: challengeOverlay,
			model: models[challengeOverlay.id]!,
		})
		// ACT-CLINEMM-VTK-07-C1 — the composition negative controls over the
		// REGENERATED member models of this run.
		//
		// ACT-CLINEMM-VTK-07-C2 — scoped selection: a scope that excluded a
		// composition member has no member models to challenge, so the
		// composition challenge families are not claimed as executed for that
		// scope (and composition is NOT qualified there).
		const adversarialComposition = compositionScopeSelection(models, ONLY_KERNEL)
		const compositionChallenges = adversarialComposition.run ? runCompositionChallenges(work, models) : []
		challenges.push(...compositionChallenges)
		// ACT-CLINEMM-VTK-RID-C3 — the RID adversarial controls (A01–A11) run in
		// the unscoped adversarial mode too; a scoped kernel selection does not
		// claim them.
		const ridAdversarial = ridScopeSelection(ONLY_KERNEL).run ? runRidAdversarialControls(VTK_RID_TARGET, work) : []
		for (const c of ridAdversarial) fmt(`  PASS  [RID_ADVERSARIAL] ${c}`)
		// C2 W1.3 — the EXECUTED integrity set must EQUAL the DECLARED set, with
		// no duplicate and no unexpected family.
		const declaredIds = [
			...INTEGRITY_CHALLENGES.map((c) => c.id),
			...(adversarialComposition.run ? COMPOSITION_CHALLENGES.map((c) => c.id) : []),
		]
		const executedIds = challenges.map((c) => c.id)
		const execSeen = new Set<string>()
		const execDup: string[] = []
		for (const id of executedIds) {
			if (execSeen.has(id)) execDup.push(id)
			else execSeen.add(id)
		}
		if (execDup.length > 0) {
			throw new GateFailure("INTEGRITY_CHALLENGE", `DUPLICATE CHALLENGE IDENTITIES: ${[...new Set(execDup)].join(", ")}`)
		}
		const notDeclared = [...execSeen].filter((id) => !declaredIds.includes(id))
		if (notDeclared.length > 0) {
			throw new GateFailure("INTEGRITY_CHALLENGE", `UNDECLARED CHALLENGE IDENTITIES: ${notDeclared.join(", ")}`)
		}
		const notExecuted = declaredIds.filter((id) => !execSeen.has(id))
		if (notExecuted.length > 0) {
			throw new GateFailure("INTEGRITY_CHALLENGE", `DECLARED CHALLENGE IDENTITIES NOT EXECUTED: ${notExecuted.join(", ")}`)
		}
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
				semantic_expected: SEMANTIC_MUTATIONS.length,
				semantic_executed: campaign.length,
				integrity_expected: declaredIds.length,
				integrity_executed: challenges.length,
				required_mutations_not_executed: campaign.filter((c) => c.disposition === "NOT_EXECUTED").length,
				wrong_rejection_boundaries: campaign.filter((c) => c.disposition === "WRONG_REJECTION_BOUNDARY").length,
				rid_adversarial_controls: ridAdversarial,
			}),
		)
	} catch (error) {
		settled = false
		const e = error as GateFailure
		composedFailureBoundary = e.boundary ?? "UNKNOWN"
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

/**
 * ACT-CLINEMM-VTK-03-C2 — the entry point runs ONLY when this module is executed
 * directly. The permanent regression suite imports the exported validators, and
 * an unconditional `process.exit(main())` at import time would run the whole
 * qualification from inside a test process.
 */
if (import.meta.main) process.exit(main())


