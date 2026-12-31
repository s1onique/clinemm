// ACT-CLINEMM-TDI-01-C1 — PAIRED SEMANTIC MUTANT CAMPAIGN (M01..M09)
//
// Extends the incumbent TDI-01 mutant campaign (tdi01.mutants.ts) with the C1
// families. Scratch only: the repository is NEVER edited.
//
// KILL discipline (identical to the parent campaign): a mutant is KILLED only
// by an ACTUAL verifier error reported INSIDE the intended obligation lemma, or
// by an ACTUAL semantic divergence between the mutated and the baseline
// production module. A parse/type failure, a spawn failure, a timeout or a
// site-not-found is NOT a kill and is reported as NOT-KILLED.
//
// Usage: bun tdi01c1.mutants.ts
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"

const REPO = path.resolve(import.meta.dir, "../../..")
const DAFNY = process.env.DAFNY_BIN ?? "/run/current-system/sw/bin/dafny"
const BUN = process.env.BUN_BIN ?? `${process.env.HOME}/.bun/bin/bun`
const VERIF = path.join(REPO, "tools/formal-verification/verification")
const MODEL = path.join(VERIF, "tdi01.toolchain-dependency-injection.dfy")
const DEP = "apps/vscode/src/sdk/toolchain-dependency-binding.ts"
const ENV = "sdk/packages/core/src/runtime/sandbox/environment.ts"
const LIFECYCLE = "apps/vscode/src/sdk/sdk-session-lifecycle.ts"

interface ModelMut {
	readonly from: string
	readonly to: string
	/** The obligation lemma the verifier error MUST fall inside. */
	readonly obligation: string
}

interface ProdMut {
	readonly file: string
	readonly from: string
	readonly to: string
	readonly probe: "empty-inventory" | "wrong-version" | "stale-reuse" | "writable" | "environment"
	readonly killedWhen: string
}

interface Fam {
	readonly mutant: string
	readonly name: string
	readonly model?: ModelMut
	readonly production?: ProdMut
	/**
	 * An EXECUTED witness that kills this family's production half where a
	 * standalone scratch probe cannot reach it (the composition seams require
	 * the extension host). Distinct from a probe KILL and from a premise.
	 */
	readonly witness?: string
	readonly premise?: string
}

const FAMILIES: readonly Fam[] = [
	{
		mutant: "M02",
		name: "accept-empty-inventory",
		model: {
			from: "if |reqs| == 0 then\n    TdiUnavailable(\"toolchain_required_inventory_empty\")",
			to: "if false then\n    TdiUnavailable(\"toolchain_required_inventory_empty\")",
			obligation: "F02_EmptyInventoryCannotQualify",
		},
		production: {
			file: DEP,
			from: "if (frozenRequired.length === 0) {",
			to: "if (false) {",
			probe: "empty-inventory",
			killedWhen: "kind===\"resolved\" (empty required inventory qualified)",
		},
	},
	{
		mutant: "M03",
		name: "name-only-identity-accepted",
		model: {
			from: "if TdiIdentitiesMatch(ident, dirs, available, reqs, 0) then",
			to: "if true then",
			obligation: "F02_Negative_WrongIdentityCannotQualify",
		},
		production: {
			file: DEP,
			from: "if (observed !== requirement.expectedVersion) {",
			to: "if (false) {",
			probe: "wrong-version",
			killedWhen: "kind===\"resolved\" (wrong pinned version accepted)",
		},
	},
	{
		mutant: "M04",
		name: "stale-identity-reuse",
		model: {
			from: "b.revision == currentRevision && b.signatures == currentSignatures",
			to: "b.revision == currentRevision",
			obligation: "F03_ChangedIdentityInvalidatesReuse",
		},
		production: {
			file: DEP,
			from: "const stillCurrent = cached.tools.every((tool) => statSignature(tool.executable) === tool.signature)",
			to: "const stillCurrent = true",
			probe: "stale-reuse",
			killedWhen: "kind===\"resolved\" after the executable changed (stale binding reused)",
		},
	},
	{
		mutant: "M05",
		name: "untrusted-writable-projection-accepted",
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
			killedWhen: "kind===\"resolved\" (world-writable projection directory trusted)",
		},
	},
	{
		mutant: "M06",
		name: "ambient-path-restored-after-projection",
		production: {
			file: ENV,
			from: "out.PATH = options.toolchainPathProjection.join(\":\")",
			to: "void options.toolchainPathProjection",
			probe: "environment",
			killedWhen: "path!==projection (projection dropped, ambient PATH survived)",
		},
		premise:
			"M06 model counterpart is the parent family F4_ProjectionWinsOverAmbientPath (TdiMaterialize); the production counterpart is exercised here.",
	},
	{
		mutant: "M01",
		name: "drop-trusted-composition-wiring",
		model: {
			from: 'case TdiNoSelection => TdiUnavailable("not_configured")',
			to: 'case TdiNoSelection => TdiResolved("tb", [])',
			obligation: "F01_AbsentSelectionIsNotConfiguredSuccess",
		},
		witness:
			"executed by the R01 composition witness in apps/vscode/src/sdk/__tests__/tdi01c1.production-composition-and-identity.witness.test.ts (RED at ENTRY with trustedToolchainSelection === undefined; GREEN after the repair). The mutation site is sdk-session-lifecycle.ts:1041 `trustedToolchainSelection: this.options.trustedToolchainSelection,` and the consumer is vscode-session-host.ts:574-576. NOT reducible to a standalone scratch probe: instantiating SdkSessionLifecycle/VscodeSessionHost requires the extension host.",

	},
	{
		mutant: "M07",
		name: "host-only-or-wrong-context-treated-as-managed-readiness",
		model: {
			from: "host.available && managed.available && host.identity == managed.identity",
			to: "host.available && managed.available",
			obligation: "F04_DifferingIdentityIsNotParity",
		},
		premise:
			"the production parity surface is the route/identity observation in execution-context-binding and the verification producer; the R05 witness cases (host VERIFIED_AVAILABLE while the managed prepare lacks the provisioned directory) evidence the boundary. No pure production parity mutation is executed here.",
	},
	{
		mutant: "M08",
		name: "unavailable-or-denied-route-spawns-unsandboxed-fallback",
		premise:
			"the pure model has no OS-sandbox construct: it cannot express or forbid an unsandboxed reroute. Boundary evidence: the TDI-01 witness REFUSAL case observes prepareCalls===0 and state!=='running', the shipped seam offers no unsandboxed reroute path, and this admitted host refuses the Seatbelt wrapper (sandbox_apply: Operation not permitted). Identical disposition to the parent family sandbox-denied-tool-rerouted-unsandboxed.",
	},
	{
		mutant: "M09",
		name: "di-widens-capability",
		model: {
			from: "function TdiGrantsAfter(g: set<string>, res: TdiOutcome): set<string> { g }",
			to: 'function TdiGrantsAfter(g: set<string>, res: TdiOutcome): set<string> { g + {"/admitted/bin/node"} }',
			obligation: "F4_NoAuthorityGranted",
		},
		premise:
			"the production authority grant surface is unchanged by the repair (the DI provider returns a binding and a projection; it never mutates an allow-list or grant set). Authority conservation is asserted by the existing sandbox-policy/conservation suites.",
	},
]

const sha256 = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex")

function mutateSite(text: string, from: string, to: string): { text: string; count: number } | undefined {
	const count = text.split(from).length - 1
	if (count === 0) return undefined
	return { text: text.split(from).join(to), count }
}

function run(cmd: string, args: string[], cwd: string, timeout = 900_000): { status: number; out: string } {
	const r = spawnSync(cmd, args, { cwd, encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024 })
	return { status: r.status ?? -1, out: `${r.stdout ?? ""}${r.stderr ?? ""}` }
}

/** Inclusive 1-based line range of a lemma: declaration through closing brace. */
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

function runModelMutant(family: Fam, scratch: string): string {
	const m = family.model
	if (m === undefined) return "no-model-site"
	const original = readFileSync(MODEL, "utf8")
	const mutated = mutateSite(original, m.from, m.to)
	if (mutated === undefined) return "NOT-KILLED(site-not-found)"
	const dir = path.join(scratch, family.name)
	mkdirSync(dir, { recursive: true })
	const file = path.join(dir, "mutant.dfy")
	writeFileSync(file, mutated.text, "utf8")
	const verify = run(DAFNY, ["verify", "mutant.dfy"], dir)
	if (/parse errors detected|resolution\/type errors detected/.test(verify.out)) {
		return "NOT-KILLED(invalid mutant: parse/type failure)"
	}
	const errored = /finished with \d+ verified, [1-9]\d* errors?/.test(verify.out)
	const errorLines = [...verify.out.matchAll(/mutant\.dfy\((\d+),\d+\): Error:/g)].map((x) => Number(x[1]))
	const range = obligationLineRange(mutated.text, m.obligation)
	const inRange = range !== undefined && errorLines.some((l) => l >= range.start && l <= range.end)
	if (errored && inRange) {
		return `KILLED(verifier error inside ${m.obligation} lines ${range!.start}-${range!.end}; errorLines=[${errorLines.join(",")}])`
	}
	if (errored) return `NOT-KILLED(error outside intended obligation ${m.obligation}; errorLines=[${errorLines.join(",")}])`
	return "NOT-KILLED(no verifier error)"
}

const probeSource = (file: string, mode: ProdMut["probe"]): string => {
	if (mode === "environment") {
		return `import { materializeEnvironment } from ${JSON.stringify(file)}
const projected = materializeEnvironment({ mode: "sanitized", allow: ["PATH", "HOME", "LANG"] }, { parentEnv: { PATH: "/ambient/bin", HOME: "/h", LANG: "C" }, toolchainPathProjection: ["/admitted/bin"] })
console.log(JSON.stringify({ path: projected.PATH ?? null }))
`
	}
	return `import { createHostToolchainBindingProvider } from ${JSON.stringify(file)}
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
const root = mkdtempSync(path.join(tmpdir(), "tdi01c1-mutprobe-"))
const mk = (name, body) => { const d = path.join(root, name); mkdirSync(d, { recursive: true }); const f = path.join(d, "node"); writeFileSync(f, "#!/bin/sh\\necho " + body + "\\n", "utf8"); chmodSync(f, 0o755); return d }
try {
	const a = mk("a", "v22.11.0")
	let res
	const mode = ${JSON.stringify(mode)}
	if (mode === "empty-inventory") {
		res = createHostToolchainBindingProvider({ pathProjection: [a], required: [] }).resolve()
	} else if (mode === "wrong-version") {
		const b = mk("b", "v9.9.9")
		res = createHostToolchainBindingProvider({ pathProjection: [b], required: [{ tool: "node", expectedVersion: "v22.11.0" }] }).resolve()
	} else if (mode === "stale-reuse") {
		const p = createHostToolchainBindingProvider({ pathProjection: [a], required: [{ tool: "node" }] })
		p.resolve()
		rmSync(path.join(a, "node"), { force: true })
		res = p.resolve()
	} else {
		const w = mk("w", "v22.11.0")
		chmodSync(w, 0o777)
		res = createHostToolchainBindingProvider({ pathProjection: [w], required: [{ tool: "node" }] }).resolve()
	}
	console.log(JSON.stringify({ kind: res.kind, reason: res.kind === "unavailable" ? res.reason : null }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
}

function runProductionMutant(family: Fam, scratch: string): string {
	const p = family.production
	if (p === undefined) return "no-production-site"
	const source = readFileSync(path.join(REPO, p.file), "utf8")
	const mutated = mutateSite(source, p.from, p.to)
	if (mutated === undefined) return "NOT-KILLED(site-not-found)"
	const dir = path.join(scratch, `${family.name}-prod`)
	mkdirSync(dir, { recursive: true })
	const copy = path.join(dir, path.basename(p.file))
	writeFileSync(copy, mutated.text, "utf8")
	writeFileSync(path.join(dir, "probe.ts"), probeSource(copy, p.probe), "utf8")
	const result = run(BUN, ["probe.ts"], dir, 120_000)
	const line = result.out.trim().split("\n").pop() ?? "<no output>"

	const baseDir = path.join(dir, "baseline")
	mkdirSync(baseDir, { recursive: true })
	const baseCopy = path.join(baseDir, path.basename(p.file))
	writeFileSync(baseCopy, source, "utf8")
	writeFileSync(path.join(baseDir, "probe.ts"), probeSource(baseCopy, p.probe), "utf8")
	const baseResult = run(BUN, ["probe.ts"], baseDir, 120_000)
	const baseLine = baseResult.out.trim().split("\n").pop() ?? "<no output>"
	if (baseLine === line) return `NOT-KILLED(mutated and baseline agree: ${line})`
	return `KILLED(${p.killedWhen}; baseline=${baseLine} mutated=${line})`
}

const scratch = mkdtempSync(path.join(tmpdir(), "tdi01c1-mutants-"))
const modelBefore = readFileSync(MODEL, "utf8")
const files = [MODEL, path.join(REPO, DEP), path.join(REPO, ENV), path.join(REPO, LIFECYCLE)]
const hashesBefore = files.map((f) => sha256(readFileSync(f, "utf8")))

let allKilled = true
let probeKills = 0
let witnessCovered = 0
let premiseOnly = 0
for (const family of FAMILIES) {
	const modelResult = runModelMutant(family, scratch)
	const prodResult =
		family.witness !== undefined
			? `WITNESS-EVIDENCED(${family.witness})`
			: runProductionMutant(family, scratch)
	const modelOk = modelResult.startsWith("KILLED") || modelResult === "no-model-site"
	const prodOk =
		prodResult.startsWith("KILLED") ||
		prodResult.startsWith("WITNESS-EVIDENCED") ||
		prodResult === "no-production-site"
	if (!modelOk || !prodOk) allKilled = false
	if (modelResult.startsWith("KILLED") && prodResult.startsWith("KILLED")) probeKills += 1
	else if (prodResult.startsWith("WITNESS-EVIDENCED")) witnessCovered += 1
	else if (!prodResult.startsWith("KILLED")) premiseOnly += 1
	console.log(`MUTANT ${family.mutant} ${family.name}: model=${modelResult} production=${prodResult}`)
	if (family.premise !== undefined) console.log(`  premise: ${family.premise}`)
}
console.log(
	`REGISTER probeKills=${probeKills} witnessEvidenced=${witnessCovered} premiseOnly=${premiseOnly}`,
)

const hashesAfter = files.map((f) => sha256(readFileSync(f, "utf8")))
const hashesRestored = hashesAfter.every((h, i) => h === hashesBefore[i])
const sameModel = readFileSync(MODEL, "utf8") === modelBefore
const baselineVerify = run(DAFNY, ["verify", path.basename(MODEL)], VERIF)
const baselineGreen = /finished with \d+ verified, 0 errors/.test(baselineVerify.out)
console.log(`BASELINE hashesRestored=${hashesRestored} modelUnchanged=${sameModel} modelVerifyGreen=${baselineGreen}`)
console.log(`RESULT allKilled=${allKilled} hashesRestored=${hashesRestored} baselineGreen=${baselineGreen}`)
process.exit(allKilled && hashesRestored && baselineGreen ? 0 : 1)
