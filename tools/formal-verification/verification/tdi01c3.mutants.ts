// ACT-CLINEMM-TDI-01-C3 — PAIRED SEMANTIC MUTANT CAMPAIGN (M01..M09, C3 layer)
//
// Extends the incumbent TDI-01 / C1 campaigns (tdi01.mutants.ts,
// tdi01c1.mutants.ts) with the C3 families: the configuration ORIGIN, the
// PINNED (version + content) identity, FRESHNESS, the ONE shared receiving
// binding receipt, the projection and the no-fallback / no-authority invariants.
//
// Scratch only: the repository is NEVER edited. Every mutant is written into a
// temporary directory, executed there, and the tracked sources are re-hashed
// afterwards to prove restoration.
//
// KILL discipline (identical to the parent campaign): a mutant is KILLED only
// by an ACTUAL verifier error reported INSIDE the intended obligation lemma, or
// by an ACTUAL semantic divergence between the mutated and baseline production
// module executed through its REAL receiving seam. A parse/type failure, spawn
// failure, timeout or site-not-found is NOT a kill.
//
// Usage: bun tdi01c3.mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import { fileURLToPath } from "node:url"

export const REPO = path.resolve(import.meta.dir, "../../..")
export const DAFNY = process.env.DAFNY_BIN ?? "dafny"
export const BUN = process.env.BUN_BIN ?? `${process.env.HOME}/.bun/bin/bun`
export const VERIF = path.join(REPO, "tools/formal-verification/verification")
export const MODEL = path.join(VERIF, "tdi01.toolchain-dependency-injection.dfy")
export const DEP = "apps/vscode/src/sdk/toolchain-dependency-binding.ts"
export const ORIGIN = "apps/vscode/src/sdk/trusted-toolchain-configuration.ts"
export const DIAG = "apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts"
export const ENV = "sdk/packages/core/src/runtime/sandbox/environment.ts"

export interface ModelMut {
	readonly from: string
	readonly to: string
	/** The obligation lemma the verifier error MUST fall inside. */
	readonly obligation: string
}

export type ProbeMode =
	| "origin-selection"
	| "empty-inventory"
	| "unpinned"
	| "wrong-bytes"
	| "stale-retarget"
	| "writable"
	| "environment"
	| "receipt-revision"
	| "receipt-binding"
	| "binding-as-capability"

export interface ProdMut {
	readonly file: string
	readonly from: string
	readonly to: string
	readonly probe: ProbeMode
	readonly killedWhen: string
}

export interface Fam {
	readonly mutant: string
	readonly name: string
	readonly model: ModelMut
	readonly production: ProdMut
}

export const FAMILIES: readonly Fam[] = [
	{
		mutant: "M01",
		name: "drop-configured-origin",
		model: {
			from: "case TdiOriginConfigured(dirs, reqs, revision) =>\n      TdiResolveC1(dirs, available, ident, reqs)",
			to: 'case TdiOriginConfigured(dirs, reqs, revision) =>\n      TdiUnavailable("not_configured")',
			obligation: "F01C3_ConfiguredOriginIsCarried",
		},
		production: {
			file: ORIGIN,
			from: "return resolution.selection",
			to: "return undefined",
			probe: "origin-selection",
			killedWhen: "the configured origin no longer hands its real selection to the composition root",
		},
	},
	{
		mutant: "M02",
		name: "accept-empty-inventory",
		model: {
			from:
				"if |reqs| == 0 then\n    TdiUnavailable(\"toolchain_required_inventory_empty\")",
			to: 'if false then\n    TdiUnavailable("toolchain_required_inventory_empty")',
			obligation: "F02_EmptyInventoryCannotQualify",
		},
		production: {
			file: DEP,
			from: "if (frozenRequired.length === 0) {",
			to: "if (false) {",
			probe: "empty-inventory",
			killedWhen: 'kind==="resolved" (empty required inventory qualified)',
		},
	},
	{
		mutant: "M03",
		name: "unpinned-requirement-accepted",
		model: {
			from:
				'else if r.expectedVersion == "" || r.expectedIdentity == "" then\n      TdiUnavailable("tool_requirement_unpinned")',
			to: 'else if false then\n      TdiUnavailable("tool_requirement_unpinned")',
			obligation: "F02C3_UnpinnedIsRefused",
		},
		production: {
			file: DEP,
			from: "if (!pinnedVersion || !pinnedIdentity) {",
			to: "if (false) {",
			probe: "unpinned",
			killedWhen: "the unpinned requirement is no longer refused at the pin gate",
		},
	},
	{
		mutant: "M03",
		name: "version-only-identity-accepted",
		model: {
			from:
				'if TdiObservedFact(content, d, r.tool) != r.expectedIdentity then\n        TdiUnavailable("tool_content_mismatch")',
			to: 'if false then\n        TdiUnavailable("tool_content_mismatch")',
			obligation: "F02C3_WrongContentIsRefused",
		},
		production: {
			file: DEP,
			from: "if (digest !== requirement.expectedIdentity) {",
			to: "if (false) {",
			probe: "wrong-bytes",
			killedWhen: "the exact executable content identity is ignored (version alone qualified)",
		},
	},
	{
		mutant: "M04",
		name: "stale-binding-reuse-after-retarget",
		model: {
			from: "b.revision == currentRevision && b.signatures == currentSignatures",
			to: "b.revision == currentRevision",
			obligation: "F03_ChangedIdentityInvalidatesReuse",
		},
		production: {
			file: DEP,
			from: "if (stillCurrent) return cached.binding",
			to: "if (true) return cached.binding",
			probe: "stale-retarget",
			killedWhen: 'kind==="resolved" after the lookup was retargeted (stale binding reused)',
		},
	},
	{
		mutant: "M04",
		name: "stale-receipt-old-revision-accepted",
		model: {
			from:
				"r.binding == currentBinding && r.revision == currentRevision &&\n  r.observedIdentity == currentObservedIdentity",
			to: "r.binding == currentBinding &&\n  r.observedIdentity == currentObservedIdentity",
			obligation: "F04C3_StaleRevisionNotAccepted",
		},
		production: {
			file: DIAG,
			from: "if (candidate.context.configurationRevision !== context.configurationRevision) {",
			to: "if (false) {",
			probe: "receipt-revision",
			killedWhen: "a receipt recorded under an OLDER configuration revision promoted readiness",
		},
	},
	{
		mutant: "M05",
		name: "untrusted-projection-accepted",
		model: {
			from: "f.canonical && f.nonEmpty && f.separatorFree && f.absolute && f.noAlias && f.trusted",
			to: "f.canonical && f.nonEmpty && f.separatorFree && f.absolute && f.noAlias",
			obligation: "F05_ProjectionUntrustedIsRejected",
		},
		production: {
			file: DEP,
			from: "if (hasWorldWritableAncestor(dir)) {",
			to: "if (false) {",
			probe: "writable",
			killedWhen: 'kind==="resolved" (world-writable projection directory trusted)',
		},
	},
	{
		mutant: "M06",
		name: "ambient-path-restored-after-projection",
		model: {
			from: "  case TdiProjected(entries) =>\n    base[TdiPathKey := TdiJoined(entries)]",
			to: "  case TdiProjected(entries) =>\n    base",
			obligation: "F4_ProjectionWinsOverAmbientPath",
		},
		production: {
			file: ENV,
			from: 'out.PATH = options.toolchainPathProjection.join(":")',
			to: "void options.toolchainPathProjection",
			probe: "environment",
			killedWhen: "path!==projection (projection dropped, ambient PATH survived)",
		},
	},
	{
		mutant: "M07",
		name: "wrong-binding-receipt-accepted-at-consumer",
		model: {
			from:
				"r.binding == currentBinding && r.revision == currentRevision &&\n  r.observedIdentity == currentObservedIdentity",
			to: "r.revision == currentRevision &&\n  r.observedIdentity == currentObservedIdentity",
			obligation: "F04C3_DifferentBindingNotAccepted",
		},
		production: {
			file: DIAG,
			from: "if (observationBinding !== contextBinding) {",
			to: "if (false) {",
			probe: "receipt-binding",
			killedWhen: "a receipt taken in a DIFFERENT receiving binding promoted readiness",
		},
	},
	{
		mutant: "M08",
		name: "unavailable-route-attempts-a-spawn",
		model: {
			from: "  case TdiUnavailable(reason) =>\n    TdiAttemptResult(TdiRefuse(reason), 0, false)",
			to:
				'  case TdiUnavailable(reason) =>\n    TdiAttemptResult(TdiSpawn(TdiPrepare("tb", [], cwd, generation)), 1, false)',
			obligation: "F5_RefusalIsNotASpawn",
		},
		production: {
			file: DEP,
			from:
				'if (frozenRequired.length === 0) {\n\t\t\treturn { resolution: { kind: "unavailable", reason: "toolchain_required_inventory_empty" } }',
			to:
				'if (frozenRequired.length === 0) {\n\t\t\treturn { resolution: { kind: "resolved", binding: "ambient-fallback", pathProjection: (process.env.PATH ?? "").split(":") } }',
			probe: "empty-inventory",
			killedWhen: "a refused configuration fell back to the ambient PATH (the unavailable lane became an ambient route)",
		},
	},
	{
		mutant: "M09",
		name: "di-widens-capability",
		model: {
			from: "function TdiGrantsAfter(g: set<string>, res: TdiOutcome): set<string> { g }",
			to: 'function TdiGrantsAfter(g: set<string>, res: TdiOutcome): set<string> { g + {"/admitted/bin/node"} }',
			obligation: "F4_NoAuthorityGranted",
		},
		production: {
			file: DIAG,
			from:
				'\tif (observations.length === 0) {\n\t\treturn { kind: "UNKNOWN", reason: "NO_TRUSTED_OBSERVATION", nextStep: NEXT_STEP_NO_OBSERVATION }',
			to: '\tif (observations.length === 0) {\n\t\treturn { kind: "KNOWN_AVAILABLE", reason: "TRUSTED_OBSERVATION_OBSERVED_AVAILABLE" }',
			probe: "binding-as-capability",
			killedWhen:
				"a bound effective context alone derived KNOWN_AVAILABLE with no trusted observation (the tool binding was treated as a granted capability)",
		},
	},
]

export const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex")

export function mutateSite(text: string, from: string, to: string): { text: string; count: number } | undefined {
	const count = text.split(from).length - 1
	if (count === 0) return undefined
	return { text: text.split(from).join(to), count }
}

export function run(cmd: string, args: string[], cwd: string, timeout = 900_000): { status: number; out: string } {
	const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024 })
	return { status: r.status ?? -1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` }
}

/** Inclusive 1-based line range of a lemma: declaration through closing brace. */
export function obligationLineRange(text: string, lemma: string): { start: number; end: number } | undefined {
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

export interface ModelOutcome {
	readonly verdict: string
	readonly killed: boolean
	readonly outputDigest: string
}

export function runModelMutant(
	family: { readonly model: ModelMut; readonly name: string },
	scratch: string,
): ModelOutcome {
	const m = family.model
	const original = readFileSync(MODEL, "utf8")
	const mutated = mutateSite(original, m.from, m.to)
	if (mutated === undefined) {
		return { verdict: "NOT-KILLED(site-not-found)", killed: false, outputDigest: "" }
	}
	const dir = path.join(scratch, `${family.name}-model`)
	mkdirSync(dir, { recursive: true })
	const file = path.join(dir, "mutant.dfy")
	writeFileSync(file, mutated.text, "utf8")
	const verify = run(DAFNY, ["verify", "mutant.dfy"], dir)
	const digest = sha256(verify.out)
	if (/parse errors detected|resolution\/type errors detected/.test(verify.out)) {
		return { verdict: "NOT-KILLED(invalid mutant: parse/type failure)", killed: false, outputDigest: digest }
	}
	const errored = /finished with \d+ verified, [1-9]\d* errors?/.test(verify.out)
	const errorLines = [...verify.out.matchAll(/mutant\.dfy\((\d+),\d+\): Error:/g)].map((x) => Number(x[1]))
	const range = obligationLineRange(mutated.text, m.obligation)
	const inRange = range !== undefined && errorLines.some((l) => l >= range.start && l <= range.end)
	if (errored && inRange) {
		return {
			verdict: `KILLED(verifier error inside ${m.obligation} lines ${range!.start}-${range!.end}; errorLines=[${errorLines.join(",")}])`,
			killed: true,
			outputDigest: digest,
		}
	}
	if (errored) {
		return {
			verdict: `NOT-KILLED(error outside intended obligation ${m.obligation}; errorLines=[${errorLines.join(",")}])`,
			killed: false,
			outputDigest: digest,
		}
	}
	return { verdict: "NOT-KILLED(no verifier error)", killed: false, outputDigest: digest }
}

export function probeSource(file: string, mode: ProbeMode): string {
	if (mode === "environment") {
		return `import { materializeEnvironment } from ${JSON.stringify(file)}
const projected = materializeEnvironment({ mode: "sanitized", allow: ["PATH", "HOME", "LANG"] }, { parentEnv: { PATH: "/ambient/bin", HOME: "/h", LANG: "C" }, toolchainPathProjection: ["/admitted/bin"] })
console.log(JSON.stringify({ path: projected.PATH ?? null }))
`
	}
	if (mode === "origin-selection") {
		return `import { resolveTrustedToolchainSelectionForHost } from ${JSON.stringify(file)}
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import * as path from "node:path"
const root = mkdtempSync(path.join(tmpdir(), "tdi01c3-mutprobe-"))
try {
	const d = path.join(root, "admitted")
	mkdirSync(d, { recursive: true })
	const f = path.join(d, "node")
	writeFileSync(f, "#!/bin/sh\\necho v22.11.0\\n", "utf8")
	chmodSync(f, 0o755)
	const identity = createHash("sha256").update(readFileSync(f)).digest("hex")
	const cfg = path.join(root, "cfg.json")
	writeFileSync(cfg, JSON.stringify({ configurationRevision: "cfg:r1", pathProjection: [d], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: identity }] }), "utf8")
	const selection = resolveTrustedToolchainSelectionForHost(cfg)
	console.log(JSON.stringify({ selection: selection === undefined ? null : "present" }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
	}
	if (mode === "binding-as-capability") {
		return `import { deriveContextBoundToolchainReadiness, TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS } from ${JSON.stringify(file)}
const status = deriveContextBoundToolchainReadiness({
	tools: ["node"],
	context: { environment: "backgroundExec", packageIdentity: "tdi01c3", configurationRevision: "cfg:r1", effectiveBinding: "ee:1" },
	observations: [],
	now: Date.now(),
	maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
})
const entry = status.entries[0]
console.log(JSON.stringify({ readiness: entry === undefined ? null : entry.readiness, reason: entry === undefined ? null : entry.reason }))
`
	}
	if (mode === "receipt-revision" || mode === "receipt-binding") {
		const overrides =
			mode === "receipt-revision"
				? `configurationRevision: "cfg:r2", effectiveBinding: "ee:1"`
				: `configurationRevision: "cfg:r1", effectiveBinding: "ee:2"`
		return `import { deriveContextBoundToolchainReadiness, TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS } from ${JSON.stringify(file)}
const now = Date.now()
const observation = {
	tool: "node",
	observed: "AVAILABLE",
	observedAt: now,
	source: "TRUSTED_HOST_OBSERVATION",
	context: { environment: "backgroundExec", packageIdentity: "tdi01c3", configurationRevision: "cfg:r1", effectiveBinding: "ee:1" },
}
const status = deriveContextBoundToolchainReadiness({
	tools: ["node"],
	context: { environment: "backgroundExec", packageIdentity: "tdi01c3", ${overrides} },
	observations: [observation],
	now,
	maxObservationAgeMs: TOOLCHAIN_READINESS_MAX_OBSERVATION_AGE_MS,
})
const entry = status.entries[0]
console.log(JSON.stringify({ readiness: entry === undefined ? null : entry.readiness, reason: entry === undefined ? null : entry.reason }))
`
	}
	return `import { createHostToolchainBindingProvider } from ${JSON.stringify(file)}
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import * as path from "node:path"
const root = mkdtempSync(path.join(tmpdir(), "tdi01c3-mutprobe-"))
const mk = (name, body) => { const d = path.join(root, name); mkdirSync(d, { recursive: true }); const f = path.join(d, "node"); writeFileSync(f, "#!/bin/sh\\necho " + body + "\\n", "utf8"); chmodSync(f, 0o755); return d }
const digest = (f) => createHash("sha256").update(readFileSync(f)).digest("hex")
try {
	const mode = ${JSON.stringify(mode)}
	const a = mk("a", "v22.11.0")
	const dA = digest(path.join(a, "node"))
	let res
	if (mode === "empty-inventory") {
		res = createHostToolchainBindingProvider({ pathProjection: [a], required: [] }).resolve()
	} else if (mode === "unpinned") {
		res = createHostToolchainBindingProvider({ pathProjection: [a], required: [{ tool: "node", expectedIdentity: dA }] }).resolve()
	} else if (mode === "wrong-bytes") {
		const b = mk("b", "v9.9.9")
		const dB = digest(path.join(b, "node"))
		res = createHostToolchainBindingProvider({ pathProjection: [a], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dB }] }).resolve()
	} else if (mode === "stale-retarget") {
		const tB = mk("tB", "v9.9.9")
		const linkDir = path.join(root, "link")
		mkdirSync(linkDir, { recursive: true })
		const linkPath = path.join(linkDir, "node")
		symlinkSync(path.join(a, "node"), linkPath)
		const p = createHostToolchainBindingProvider({ pathProjection: [linkDir], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }] })
		p.resolve()
		unlinkSync(linkPath)
		symlinkSync(path.join(tB, "node"), linkPath)
		res = p.resolve()
	} else {
		const w = mk("w", "v22.11.0")
		chmodSync(w, 0o777)
		const dW = digest(path.join(w, "node"))
		res = createHostToolchainBindingProvider({ pathProjection: [w], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dW }] }).resolve()
	}
	console.log(JSON.stringify({ kind: res.kind, reason: res.kind === "unavailable" ? res.reason : null }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
}

export interface ProdOutcome {
	readonly verdict: string
	readonly killed: boolean
	readonly outputDigest: string
}

export function runProductionMutant(family: Fam, scratch: string): ProdOutcome {
	const p = family.production
	const source = readFileSync(path.join(REPO, p.file), "utf8")
	const mutated = mutateSite(source, p.from, p.to)
	if (mutated === undefined) {
		return { verdict: "NOT-KILLED(site-not-found)", killed: false, outputDigest: "" }
	}
	const dir = path.join(scratch, `${family.name}-prod`)
	mkdirSync(dir, { recursive: true })
	const copy = path.join(dir, path.basename(p.file))
	writeFileSync(copy, mutated.text, "utf8")
	writeFileSync(path.join(dir, "probe.ts"), probeSource(copy, p.probe), "utf8")
	const result = run(BUN, ["probe.ts"], dir, 120_000)
	const line = result.out.trim().split("\n").pop() ?? "<no output>"
	const outDigest = sha256(result.out)

	// The BASELINE probe runs against a COPY of the UNMUTATED source, so the
	// comparison never depends on the working tree staying pristine.
	const baseDir = path.join(dir, "baseline")
	mkdirSync(baseDir, { recursive: true })
	const baseCopy = path.join(baseDir, path.basename(p.file))
	writeFileSync(baseCopy, source, "utf8")
	writeFileSync(path.join(baseDir, "probe.ts"), probeSource(baseCopy, p.probe), "utf8")
	const baseResult = run(BUN, ["probe.ts"], baseDir, 120_000)
	const baseLine = baseResult.out.trim().split("\n").pop() ?? "<no output>"
	const digest = sha256(`${sha256(baseResult.out)}:${outDigest}`)
	if (result.status !== 0) {
		return { verdict: `NOT-KILLED(probe failed to run: exit ${result.status})`, killed: false, outputDigest: digest }
	}
	if (baseLine === line) {
		return { verdict: `NOT-KILLED(mutated and baseline agree: ${line})`, killed: false, outputDigest: digest }
	}
	return { verdict: `KILLED(${p.killedWhen}; baseline=${baseLine} mutated=${line})`, killed: true, outputDigest: digest }
}

// The C3 campaign runs only when this module is the process entry point.
// `tdi01c4.mutants.ts` imports FAMILIES/helpers from here to REUSE the
// inherited registry, so importing must not execute the campaign.
const isMain =
	process.argv[1] !== undefined &&
	path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))

if (isMain) {
	const scratch = mkdtempSync(path.join(tmpdir(), "tdi01c3-mutants-"))
	const tracked = [MODEL, path.join(REPO, DEP), path.join(REPO, ORIGIN), path.join(REPO, DIAG), path.join(REPO, ENV)]
	const hashesBefore = tracked.map((f) => sha256(readFileSync(f, "utf8")))
	console.log(`SCRATCH ${scratch}`)
	console.log(
		`MUTATION-HASHES ${tracked.map((f, i) => `${path.basename(f)}=${hashesBefore[i]}`).join(" ")}`,
	)

	let allKilled = true
	let modelKills = 0
	let prodKills = 0
	for (const family of FAMILIES) {
		const modelOutcome = runModelMutant(family, scratch)
		const prodOutcome = runProductionMutant(family, scratch)
		if (!modelOutcome.killed || !prodOutcome.killed) allKilled = false
		if (modelOutcome.killed) modelKills += 1
		if (prodOutcome.killed) prodKills += 1
		console.log(
			`MUTANT ${family.mutant} ${family.name}: model=${modelOutcome.verdict} production=${prodOutcome.verdict} modelOutputDigest=${modelOutcome.outputDigest} prodOutputDigest=${prodOutcome.outputDigest}`,
		)
	}
	console.log(
		`REGISTER modelKills=${modelKills}/${FAMILIES.length} productionKills=${prodKills}/${FAMILIES.length}`,
	)

	const hashesAfter = tracked.map((f) => sha256(readFileSync(f, "utf8")))
	const hashesRestored = hashesAfter.every((h, i) => h === hashesBefore[i])
	const baselineVerify = run(DAFNY, ["verify", path.basename(MODEL)], VERIF)
	const baselineGreen = /finished with \d+ verified, 0 errors/.test(baselineVerify.out)
	console.log(`BASELINE hashesRestored=${hashesRestored} modelVerifyGreen=${baselineGreen}`)
	console.log(
		`RESULT allKilled=${allKilled} hashesRestored=${hashesRestored} baselineGreen=${baselineGreen}`,
	)
	rmSync(scratch, { recursive: true, force: true })
	process.exit(allKilled && hashesRestored && baselineGreen ? 0 : 1)
}

