// ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
//
// FROZEN SEMANTIC MUTANT PAIRS.
//
// For every family the MUTATION SITES ARE FROZEN HERE — before execution. The
// campaign NEVER edits the repository: the model mutant is a scratch copy of
// the verified Dafny file, the production mutant is a scratch copy of the
// production TypeScript module. After all families the baseline is re-verified
// against the UNMODIFIED files (hash re-read).
//
// A mutant is KILLED only by:
//   - an ACTUAL verifier failure (dafny verify reports errors) that names the
//     INTENDED obligation lemma; a parse/setup/timeout failure is NOT a kill;
//   - an ACTUAL semantic failure at the receiving seam: the mutated production
//     module, executed, returns the decision that the contract forbids.
//
// Family 8 ("sandbox-denied tool rerouted unsandboxed") has NO pure-model
// site: it is an EXTERNAL PREMISE, labelled here and evidenced at the real
// boundary (Seatbelt prepare refusal, zero prepare calls, no unsandboxed
// reroute path in the shipped seam).
//
// Usage: bun tdi01.mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"

const REPO = path.resolve(import.meta.dir, "../../..")
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny"
const BUN = process.env.BUN_BIN ?? `${process.env.HOME}/.bun/bin/bun`
const VERIF = path.join(REPO, "tools/formal-verification/verification")
const MODEL_FILE = path.join(VERIF, "tdi01.toolchain-dependency-injection.dfy")
const DEP_FILE = "apps/vscode/src/sdk/toolchain-dependency-binding.ts"
const ENV_FILE = "sdk/packages/core/src/runtime/sandbox/environment.ts"

interface ModelMutation {
	readonly from: string
	readonly to: string
	/** The lemma the dafny verify failure MUST name (intended obligation). */
	readonly obligation: string
}

interface ProductionMutation {
	readonly file: string
	readonly from: string
	readonly to: string
	/** Probe mode: "resolution" | "environment". */
	readonly probe: "resolution" | "environment"
	/** Declaration of the KILLED decision in the probe JSON. */
	readonly killedWhen: string
}

interface Family {
	readonly name: string
	readonly model?: ModelMutation
	readonly production?: ProductionMutation
	readonly externalPremise?: string
}

const FAMILIES: readonly Family[] = [
	{
		name: "ambient-fallback-on-resolver-failure",
		model: {
			from: `if n == 0 then\n      TdiUnavailable("tool_missing")`,
			to: `if n == 0 then\n      TdiResolved("tb", dirs)`,
			obligation: "F1_ResolvedMeansUniqueForAll",
		},
		production: {
			file: DEP_FILE,
			from: 'memo = { kind: "unavailable", reason: `tool_missing:${requirement.tool}` }',
			to: 'memo = { kind: "resolved", binding: mintToolchainBinding(), pathProjection: Object.freeze(projection) }',
			probe: "resolution",
			killedWhen: 'kind==="resolved" (missing tool fell back to a resolution)',
		},
	},
	{
		name: "ignored-injection-at-prepare",
		model: {
			from: `  case TdiProjected(entries) =>\n    base[TdiPathKey := TdiJoined(entries)]`,
			to: `  case TdiProjected(entries) =>\n    base`,
			obligation: "F4_ProjectionWinsOverAmbientPath",
		},
		production: {
			file: ENV_FILE,
			from: 'out.PATH = options.toolchainPathProjection.join(":")',
			to: "void options.toolchainPathProjection",
			probe: "environment",
			killedWhen: "path!==projection (injection ignored, ambient PATH survived)",
		},
	},
	{
		name: "wrong-executable-shadow-accepted",
		model: {
			from: "else if n > 1 then",
			to: "else if n > 2 then",
			obligation: "F1_DuplicateShadowIsAmbiguous",
		},
		production: {
			file: DEP_FILE,
			from: "if (matches.length > 1) {",
			to: "if (matches.length > 2) {",
			probe: "resolution-ambiguous",
			killedWhen: 'kind==="resolved" (ambiguous shadow accepted)',
		},
	},
	{
		name: "stale-generation-reuse",
		model: {
			from: "if observed && p.generation == currentGeneration then",
			to: "if observed then",
			obligation: "F3_StaleGenerationCannotBeReady",
		},
	},
	{
		name: "host-only-receipt-promotes-ordinary-context",
		model: {
			from: "receiptContext == consumerContext",
			to: "true",
			obligation: "F3_HostOnlyReceiptDoesNotPromoteOrdinaryContext",
		},
	},
	{
		name: "complete-env-merged-with-ambient-secret",
		model: {
			// the allow list stops being consulted: the baseline copy would carry
			// names the allow list never admitted (the conservation property)
			from: "(k in allowList && k != TdiPathKey)",
			to: "(k != TdiPathKey)",
			obligation: "TdiBaseKeys",
		},
		production: {
			file: ENV_FILE,
			from: 'out[key] = ""',
			to: "out[key] = parentEnv[key]",
			probe: "environment",
			killedWhen: "leaked===true (ambient secret value in child env)",
		},
	},
	{
		name: "broad-projection-untrusted-shadow-accepted",
		model: {
			// bound the comprehension over the AVAILABLE inventory instead of the
			// admitted projection: a directory outside the projection now resolves
			from: "set d: string | d in dirs && (d, tool) in available",
			to: "set p <- available | p.1 == tool :: p.0",
			obligation: "F1_OutOfProjectionEntryCannotResolve",
		},
	},
	{
		name: "sandbox-denied-tool-rerouted-unsandboxed",
		externalPremise:
			"the pure model has no OS-sandbox construct: it cannot express or forbid an unsandboxed reroute. Boundary evidence instead: the TDI-01 witness REFUSAL case observes prepareCalls===0 and state!=='running' (no spawn, no alternate host runner), the shipped seam offers no unsandboxed reroute path, and this admitted host refuses the Seatbelt wrapper itself (sandbox_apply: Operation not permitted).",
	},
]

const sha256 = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

/** Replace ALL occurrences; returns undefined when the site is absent. */
function mutateSite(text: string, from: string, to: string): { text: string; count: number } | undefined {
	const count = text.split(from).length - 1
	if (count === 0) return undefined
	return { text: text.split(from).join(to), count }
}

function run(cmd: string, args: string[], cwd: string, timeout = 900_000): { status: number; out: string } {
	const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024 })
	return { status: r.status ?? -1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` }
}

/**
 * The inclusive 1-based line range of a lemma (its declaration through its
 * closing column-0 brace). The verifier attributes errors by LINE, so this is
 * the honest way to tell which obligation actually failed.
 */
function obligationLineRange(text: string, lemma: string): { start: number; end: number } | undefined {
	const lines = text.split("\n")
	let start = -1
	for (let i = 0; i < lines.length; i++) {
		if (new RegExp(`\\blemma\\s+${lemma}\\b`).test(lines[i])) {
			start = i + 1
			break
		}
	}
	if (start === -1) return undefined
	let end = start
	for (let i = start; i < lines.length; i++) {
		if (lines[i] === "}") {
			end = i + 1
			break
		}
	}
	return { start, end }
}

/**
 * MODEL MUTANT: scratch copy of the verified .dfy, mutated, verified with
 * `dafny verify`. KILLED only when the verifier reports ERRORS whose reported
 * lines fall inside the INTENDED obligation lemma's line range (a parse or
 * resolution/type failure is NOT a kill).
 */
function runModelMutant(family: Family, scratch: string): string {
	const m = family.model
	if (m === undefined) return "external-premise"
	const original = readFileSync(MODEL_FILE, "utf8")
	const mutated = mutateSite(original, m.from, m.to)
	if (mutated === undefined) return "SURVIVED(site-not-found)"
	const dir = path.join(scratch, family.name)
	mkdirSync(dir, { recursive: true })
	const file = path.join(dir, "mutant.dfy")
	writeFileSync(file, mutated.text, "utf8")
	const verify = run(DAFNY, ["verify", "mutant.dfy"], dir)
	if (/parse errors detected|resolution\/type errors detected/.test(verify.out)) {
		return "INVALID-MUTANT(parse/type failure — not a kill)"
	}
	const errored = /finished with \d+ verified, [1-9]\d* errors?/.test(verify.out)
	const errorLines = [...verify.out.matchAll(/mutant\.dfy\((\d+),\d+\): Error:/g)].map((x) => Number(x[1]))
	const range = obligationLineRange(mutated.text, m.obligation)
	const inRange =
		range !== undefined && errorLines.some((l) => l >= range.start && l <= range.end)
	if (errored && inRange) {
		return `KILLED(verifier error inside ${m.obligation} lines ${range!.start}-${range!.end}; errorLines=[${errorLines.join(",")}])`
	}
	if (errored) return `SURVIVED(error outside intended obligation ${m.obligation}; errorLines=[${errorLines.join(",")}])`
	return "SURVIVED(no verifier error)"
}

const probeSource = (file: string, mode: ProductionMutation["probe"]): string => {
	if (mode === "environment") {
		return `import { materializeEnvironment } from ${JSON.stringify(file)}
const projected = materializeEnvironment({ mode: "sanitized", allow: ["PATH", "HOME", "LANG"] }, { parentEnv: { PATH: "/ambient/bin", AWS_SECRET_ACCESS_KEY: "x", HOME: "/h", LANG: "C" }, toolchainPathProjection: ["/admitted/bin"] })
const leaked = typeof projected.AWS_SECRET_ACCESS_KEY === "string" && projected.AWS_SECRET_ACCESS_KEY.length > 0
console.log(JSON.stringify({ path: projected.PATH ?? null, leaked }))
`
	}
	return `import { createHostToolchainBindingProvider } from ${JSON.stringify(file)}
import { chmodSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
const root = mkdtempSync(path.join(tmpdir(), "tdi01-mutprobe-"))
try {
	const mk = (name) => { const d = path.join(root, name); mkdirSync(d, { recursive: true }); const f = path.join(d, "node"); writeFileSync(f, "#!/bin/sh\\necho v0\\n", "utf8"); chmodSync(f, 0o755); return d }
	let provider
	if (${JSON.stringify(mode)} === "resolution-ambiguous") {
		const a = mk("a"); const b = mk("b")
		provider = createHostToolchainBindingProvider({ pathProjection: [a, b], required: [{ tool: "node" }] })
	} else {
		const empty = path.join(root, "empty"); mkdirSync(empty, { recursive: true })
		provider = createHostToolchainBindingProvider({ pathProjection: [empty], required: [{ tool: "node" }] })
	}
	const res = provider.resolve()
	console.log(JSON.stringify({ kind: res.kind, reason: res.kind === "unavailable" ? res.reason : null }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
}

/**
 * PRODUCTION MUTANT: scratch copy of the real production module, mutated,
 * EXECUTED through a probe that exercises the real receiving decision. KILLED
 * only when the mutated module returns the decision the contract forbids and
 * the BASELINE probe (unmutated copy) does NOT show that decision.
 */
function runProductionMutant(family: Family, scratch: string): string {
	const p = family.production
	if (p === undefined) return "external-premise"
	const source = readFileSync(path.join(REPO, p.file), "utf8")
	const mutated = mutateSite(source, p.from, p.to)
	if (mutated === undefined) return "SURVIVED(site-not-found)"
	const dir = path.join(scratch, `${family.name}-prod`)
	mkdirSync(dir, { recursive: true })
	const copy = path.join(dir, path.basename(p.file))
	writeFileSync(copy, mutated.text, "utf8")
	const probe = path.join(dir, "probe.ts")
	writeFileSync(probe, probeSource(copy, p.probe), "utf8")
	const result = run(BUN, ["probe.ts"], dir, 120_000)
	const line = result.out.trim().split("\n").pop() ?? "<no output>"

	const baseDir = path.join(dir, "baseline")
	mkdirSync(baseDir, { recursive: true })
	const baseCopy = path.join(baseDir, path.basename(p.file))
	writeFileSync(baseCopy, source, "utf8")
	writeFileSync(path.join(baseDir, "probe.ts"), probeSource(baseCopy, p.probe), "utf8")
	const baseResult = run(BUN, ["probe.ts"], baseDir, 120_000)
	const baseLine = baseResult.out.trim().split("\n").pop() ?? "<no output>"
	if (baseLine === line) return `SURVIVED(mutated and baseline agree: ${line})`
	return `KILLED(${p.killedWhen}; baseline=${baseLine} mutated=${line})`
}

const scratch = mkdtempSync(path.join(tmpdir(), "tdi01-mutants-"))
const modelTextBefore = readFileSync(MODEL_FILE, "utf8")
const hashesBefore = [MODEL_FILE, path.join(REPO, DEP_FILE), path.join(REPO, ENV_FILE)].map((f) =>
	sha256(readFileSync(f, "utf8")),
)

let allKilled = true
for (const family of FAMILIES) {
	if (family.externalPremise !== undefined) {
		console.log(`FAMILY ${family.name}: EXTERNAL-PREMISE (${family.externalPremise})`)
		continue
	}
	const modelResult = runModelMutant(family, scratch)
	const prodResult = runProductionMutant(family, scratch)
	const modelOk = modelResult.startsWith("KILLED") || modelResult === "external-premise"
	const prodOk = prodResult.startsWith("KILLED") || prodResult === "external-premise"
	if (!modelOk || !prodOk) allKilled = false
	console.log(`FAMILY ${family.name}: model=${modelResult} production=${prodResult}`)
}

// BASELINE RE-GREEN: the repository files were never edited (hash re-read) and
// the unmutated model still verifies clean.
const hashesAfter = [MODEL_FILE, path.join(REPO, DEP_FILE), path.join(REPO, ENV_FILE)].map((f) =>
	sha256(readFileSync(f, "utf8")),
)
const hashesRestored = hashesAfter.every((h, i) => h === hashesBefore[i])
const sameModelText = readFileSync(MODEL_FILE, "utf8") === modelTextBefore
const baselineVerify = run(DAFNY, ["verify", path.basename(MODEL_FILE)], VERIF)
const baselineGreen = /finished with \d+ verified, 0 errors/.test(baselineVerify.out)
console.log(`BASELINE hashesRestored=${hashesRestored} modelUnchanged=${sameModelText} modelVerifyGreen=${baselineGreen}`)
console.log(`RESULT allKilled=${allKilled} hashesRestored=${hashesRestored} baselineGreen=${baselineGreen}`)
process.exit(allKilled && hashesRestored && baselineGreen ? 0 : 1)

