// ACT-CLINEMM-TDI-01-C4 — PAIRED SEMANTIC MUTANT CAMPAIGN (C4 freshness layer)
//
// Reuses the C3 registry/helpers (tdi01c3.mutants.ts). It RE-EXECUTES the 11
// inherited C3 model+production pairs on the corrected subject (conserving
// roster/kill attribution; no stale receipt is reused), then runs the C4
// freshness pairs C4-M01..C4-M04.
//
// Scratch only: the repository is NEVER edited. Each mutant is written to a
// temporary directory, executed there, and the tracked sources are re-hashed
// afterwards to prove restoration.
//
// KILL discipline (identical to the parent campaign): a mutant is KILLED only
// by an ACTUAL verifier error reported INSIDE the intended obligation lemma, or
// by an ACTUAL semantic divergence between the mutated and baseline production
// module executed through its REAL receiving seam. Parse/type failure, spawn
// failure, timeout or site-not-found is NOT a kill.
//
// Usage: bun tdi01c4.mutants.ts
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import {
	BUN,
	DAFNY,
	DEP,
	DIAG,
	ENV,
	FAMILIES as C3_FAMILIES,
	type Fam,
	type ModelMut,
	MODEL,
	mutateSite,
	ORIGIN,
	REPO,
	run,
	runModelMutant,
	runProductionMutant,
	sha256,
	VERIF,
	type ProdOutcome,
} from "./tdi01c3.mutants.ts"

const ENVC = "apps/vscode/src/sdk/execution-context-binding.ts"
const PROD = "apps/vscode/src/sdk/toolchain-verification-producer.ts"
const OBS = "apps/vscode/src/sdk/toolchain-readiness-observation-provider.ts"

type C4ProbeMode =
	| "fresh-retarget-unavailable"
	| "fresh-new-binding-same-path"
	| "fresh-stable-binding"
	| "producer-refuses-before-invoking"

interface C4ProdMut {
	readonly file: string
	readonly from: string
	readonly to: string
	readonly probe: C4ProbeMode
	readonly killedWhen: string
}

interface C4Fam {
	readonly mutant: string
	readonly name: string
	readonly model: ModelMut
	readonly production: C4ProdMut
}

// The C4 freshness pairs. Each `from` string is the EXACT text of the corrected
// subject (verified byte-for-byte before this campaign was executed).
const C4_FAMILIES: readonly C4Fam[] = [
	{
		mutant: "C4-M01",
		name: "first-success-memoization-ignores-current-unavailable",
		model: {
			from:
				'    case TdiAuthUnavailable(reason) =>\n      (TdiEffState("", 0, st.nextId), TdiEffUnavailable(reason))',
			to: "    case TdiAuthUnavailable(reason) =>\n      (st, TdiEffResolved(st.binding, st.identity))",
			obligation: "F03C4_UnavailableInvalidatesEffectiveBinding",
		},
		production: {
			file: ENVC,
			from:
				'\t\t\t\tif (observation.kind !== "resolved") {\n' +
				"\t\t\t\t\t// Invalidate any previously valid effective binding.\n" +
				"\t\t\t\t\tcurrentIdentity = undefined\n" +
				"\t\t\t\t\tcurrentMemorised = undefined\n" +
				'\t\t\t\t\treturn { kind: "unavailable", reason: observation.reason }\n' +
				"\t\t\t\t}",
			to:
				'\t\t\t\tif (observation.kind !== "resolved") {\n' +
				"\t\t\t\t\tif (currentMemorised !== undefined) return currentMemorised\n" +
				"\t\t\t\t\tcurrentIdentity = undefined\n" +
				"\t\t\t\t\tcurrentMemorised = undefined\n" +
				'\t\t\t\t\treturn { kind: "unavailable", reason: observation.reason }\n' +
				"\t\t\t\t}",
			probe: "fresh-retarget-unavailable",
			killedWhen:
				"the freshness-aware provider returned a STALE resolved environment after the current authoritative C2 resolution refused (first-success memoization ignored the current unavailability)",
		},
	},
	{
		mutant: "C4-M02",
		name: "stale-effective-binding-survives-new-authoritative-binding-same-path",
		model: {
			from:
				"        var b := st.nextId + 1;\n        (TdiEffState(identity, b, b), TdiEffResolved(b, identity))",
			to: "        (TdiEffState(identity, st.binding, st.nextId), TdiEffResolved(st.binding, identity))",
			obligation: "F03C4_NewIdentityMintsNewBinding",
		},
		production: {
			file: ENVC,
			from:
				"\t\t\t\t\tcurrentMemorised !== undefined &&\n" +
				"\t\t\t\t\tcurrentIdentity === identity &&\n" +
				'\t\t\t\t\ttypeof identity === "string" &&\n' +
				"\t\t\t\t\tidentity.length > 0\n",
			to: "\t\t\t\t\tcurrentMemorised !== undefined\n",
			probe: "fresh-new-binding-same-path",
			killedWhen:
				"a NEW authoritative binding over the SAME admitted PATH reused the STALE effective binding identity (the binding was keyed on 'any memorised', not the current authoritative identity)",
		},
	},
	{
		mutant: "C4-M03",
		name: "remove-current-launch-admission-check",
		model: {
			from:
				"predicate TdiReceiptAcceptedC4(r: TdiReceiptC4, currentBinding: nat,\n" +
				"                               currentRevision: string,\n" +
				"                               currentObservedIdentity: string) {\n" +
				"  r.binding == currentBinding && r.revision == currentRevision &&",
			to:
				"predicate TdiReceiptAcceptedC4(r: TdiReceiptC4, currentBinding: nat,\n" +
				"                               currentRevision: string,\n" +
				"                               currentObservedIdentity: string) {\n" +
				"  r.revision == currentRevision &&",
			obligation: "F04C4_StaleReceiptNotAcceptedAfterNewBinding",
		},
		production: {
			file: PROD,
			from: '\t\t\tif (environmentResolution.kind !== "resolved") {\n',
			to: "\t\t\tif (false) {\n",
			probe: "producer-refuses-before-invoking",
			killedWhen:
				"the fixed verification EXECUTED after the current configured binding refused (the environment admission check was removed)",
		},
	},
	{
		mutant: "C4-M04",
		name: "mint-new-effective-binding-every-unchanged-valid-use",
		model: {
			from: "      if st.identity == identity && st.binding != 0 then",
			to: "      if false then",
			obligation: "F03C4_Positive_UnchangedIdentityKeepsStableBinding",
		},
		production: {
			file: ENVC,
			from:
				"\t\t\t\t\tcurrentMemorised !== undefined &&\n" +
				"\t\t\t\t\tcurrentIdentity === identity &&\n" +
				'\t\t\t\t\ttypeof identity === "string" &&\n' +
				"\t\t\t\t\tidentity.length > 0\n",
			to:
				"\t\t\t\t\tcurrentMemorised !== undefined &&\n" +
				"\t\t\t\t\tcurrentIdentity === identity &&\n" +
				'\t\t\t\t\ttypeof identity === "string" &&\n' +
				"\t\t\t\t\tidentity.length > 0 &&\n" +
				"\t\t\t\t\tfalse\n",
			probe: "fresh-stable-binding",
			killedWhen:
				"an UNCHANGED validated current binding minted a NEW effective binding (stability regression; gratuitous new identity per call)",
		},
	},
]


// ---------------------------------------------------------------------------
// C4 PROBE SOURCES — real production modules over an ephemeral fixture
// ---------------------------------------------------------------------------
function probeSourceC4(repoRoot: string, copyPath: string, mode: C4ProbeMode): string {
	const dep = JSON.stringify(path.join(repoRoot, DEP))
	const obs = JSON.stringify(path.join(repoRoot, OBS))
	const copy = JSON.stringify(copyPath)
	const envcCopy = JSON.stringify(path.join(path.dirname(copyPath), "execution-context-binding.ts"))
	const commonImports = `
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import * as path from "node:path"
const root = mkdtempSync(path.join(tmpdir(), "tdi01c4-mutprobe-"))
const mk = (name, body) => {
	const d = path.join(root, name)
	mkdirSync(d, { recursive: true })
	const f = path.join(d, "node")
	writeFileSync(f, "#!/bin/sh\\necho " + body + "\\n", "utf8")
	chmodSync(f, 0o755)
	return d
}
const digestOf = (f) => createHash("sha256").update(readFileSync(f)).digest("hex")
const observeOf = (resolver) => () => {
	const r = resolver.resolve()
	return r.kind === "resolved"
		? { kind: "resolved", authoritativeIdentity: r.binding, env: { PATH: r.pathProjection.join(":") } }
		: { kind: "unavailable", reason: r.reason }
}
`
	if (mode === "fresh-retarget-unavailable") {
		return `import { createHostToolchainBindingProvider } from ${dep}
import { createHostExecutionEnvironmentProvider } from ${copy}
${commonImports}
try {
	const a = mk("ta", "v22.11.0")
	const b = mk("tb", "v9.9.9")
	const dA = digestOf(path.join(a, "node"))
	const linkDir = path.join(root, "link")
	mkdirSync(linkDir, { recursive: true })
	const link = path.join(linkDir, "node")
	symlinkSync(path.join(a, "node"), link)
	const resolver = createHostToolchainBindingProvider({ pathProjection: [linkDir], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }] })
	const env = createHostExecutionEnvironmentProvider({ provenance: "configured", observeConfiguredEnvironment: observeOf(resolver) })
	const initial = env.resolve()
	unlinkSync(link)
	symlinkSync(path.join(b, "node"), link)
	const after = env.resolve()
	console.log(JSON.stringify({ initial: initial.kind, after: after.kind }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
	}
	if (mode === "fresh-new-binding-same-path") {
		return `import { createHostToolchainBindingProvider } from ${dep}
import { createHostExecutionEnvironmentProvider } from ${copy}
${commonImports}
try {
	const a = mk("ta", "v22.11.0")
	const dA = digestOf(path.join(a, "node"))
	const selection1 = { configurationRevision: "cfg:r1", pathProjection: [a], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }] }
	const selection2 = { configurationRevision: "cfg:r2", pathProjection: [a], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }] }
	let resolver = createHostToolchainBindingProvider(selection1)
	const env = createHostExecutionEnvironmentProvider({ provenance: "configured", observeConfiguredEnvironment: () => {
		const r = resolver.resolve()
		return r.kind === "resolved"
			? { kind: "resolved", authoritativeIdentity: r.binding, env: { PATH: r.pathProjection.join(":") } }
			: { kind: "unavailable", reason: r.reason }
	} })
	const first = env.resolve()
	const tbFirst = resolver.resolve()
	// the SAME admitted PATH, but a NEW authoritative binding: a superseding
	// resolver identity/revision over the same projection.
	resolver = createHostToolchainBindingProvider(selection2)
	const tbSecond = resolver.resolve()
	const second = env.resolve()
	console.log(JSON.stringify({
		first: first.kind,
		second: second.kind,
		authoritativeChanged: tbFirst.kind === "resolved" && tbSecond.kind === "resolved" ? tbFirst.binding !== tbSecond.binding : null,
		reusedOld: first.kind === "resolved" && second.kind === "resolved" ? second.binding === first.binding : null,
	}))
} finally { rmSync(root, { recursive: true, force: true }) }
`
	}

	if (mode === "fresh-stable-binding") {
		return `import { createHostToolchainBindingProvider } from ${dep}
import { createHostExecutionEnvironmentProvider } from ${copy}
${commonImports}
try {
	const a = mk("ta", "v22.11.0")
	const dA = digestOf(path.join(a, "node"))
	const resolver = createHostToolchainBindingProvider({ pathProjection: [a], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }] })
	const env = createHostExecutionEnvironmentProvider({ provenance: "configured", observeConfiguredEnvironment: observeOf(resolver) })
	const first = env.resolve()
	const second = env.resolve()
	console.log(JSON.stringify({ stable: first.kind === "resolved" && second.kind === "resolved" && first.binding === second.binding }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
	}
	// producer-refuses-before-invoking: the mutated/unmutated PRODUCER is
	// imported from the copy; its environment provider is the (unmutated) copy
	// of execution-context-binding.ts beside it.
	return `import { createToolchainVerificationProducer, mintOperatorToolchainVerificationAuthorization } from ${copy}
import { createHostToolchainBindingProvider } from ${dep}
import { createHostExecutionEnvironmentProvider } from ${envcCopy}
import { createHostToolchainReadinessObservationProvider } from ${obs}
${commonImports}
try {
	const a = mk("ta", "v22.11.0")
	const b = mk("tb", "v9.9.9")
	const dA = digestOf(path.join(a, "node"))
	const linkDir = path.join(root, "link")
	mkdirSync(linkDir, { recursive: true })
	const link = path.join(linkDir, "node")
	symlinkSync(path.join(a, "node"), link)
	const resolver = createHostToolchainBindingProvider({ pathProjection: [linkDir], required: [{ tool: "node", expectedVersion: "v22.11.0", expectedIdentity: dA }] })
	const env = createHostExecutionEnvironmentProvider({ provenance: "configured", observeConfiguredEnvironment: observeOf(resolver) })
	env.resolve()
	unlinkSync(link)
	symlinkSync(path.join(b, "node"), link)
	const refused = env.resolve()
	const amb = mk("amb", "v22.11.0")
	process.env.PATH = amb + ":/usr/bin:/bin"
	const provider = createHostToolchainReadinessObservationProvider({ ownerId: "tdi01c4-m03", resolveConfigurationRevision: () => "cfg:r1" })
	const context = { environment: "backgroundExec", packageIdentity: "tdi01c4-m03", configurationRevision: "cfg:r1" }
	const producer = createToolchainVerificationProducer({ provider, resolveWorkspaceTrust: () => true, resolveContext: () => context, resolveExecutionEnvironment: env })
	const auth = mintOperatorToolchainVerificationAuthorization({ tools: ["node"], context, now: Date.now() })
	const result = await producer.verify(auth)
	console.log(JSON.stringify({ envKind: refused.kind, executed: result.executed }))
} finally { rmSync(root, { recursive: true, force: true }) }
`
}


// ---------------------------------------------------------------------------
// C4 PRODUCTION MUTANT RUNNER (baseline-vs-mutated over the REAL receiving seam)
// ---------------------------------------------------------------------------
const EXTRA_COPY: Record<string, string[]> = {
	"producer-refuses-before-invoking": ["execution-context-binding.ts"],
}

function stageCopy(dir: string, file: string, text: string, probe: C4ProbeMode): string {
	const copy = path.join(dir, path.basename(file))
	writeFileSync(copy, text, "utf8")
	for (const extra of EXTRA_COPY[probe] ?? []) {
		const src = path.join(REPO, path.dirname(file), extra)
		writeFileSync(path.join(dir, extra), readFileSync(src, "utf8"), "utf8")
	}
	return copy
}

function runProductionMutantC4(family: C4Fam, scratch: string): ProdOutcome {
	const p = family.production
	const source = readFileSync(path.join(REPO, p.file), "utf8")
	const mutated = mutateSite(source, p.from, p.to)
	if (mutated === undefined) {
		return { verdict: "NOT-KILLED(site-not-found)", killed: false, outputDigest: "" }
	}
	const dir = path.join(scratch, `${family.name}-prod`)
	mkdirSync(dir, { recursive: true })
	const copy = stageCopy(dir, p.file, mutated.text, p.probe)
	writeFileSync(path.join(dir, "probe.ts"), probeSourceC4(REPO, copy, p.probe), "utf8")
	const result = run(BUN, ["probe.ts"], dir, 120_000)
	const line = result.out.trim().split("\n").pop() ?? "<no output>"
	const outDigest = sha256(result.out)

	// The BASELINE probe runs against a COPY of the UNMUTATED source, so the
	// comparison never depends on the working tree staying pristine.
	const baseDir = path.join(dir, "baseline")
	mkdirSync(baseDir, { recursive: true })
	const baseCopy = stageCopy(baseDir, p.file, source, p.probe)
	writeFileSync(path.join(baseDir, "probe.ts"), probeSourceC4(REPO, baseCopy, p.probe), "utf8")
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

// ---------------------------------------------------------------------------
// CAMPAIGN
// ---------------------------------------------------------------------------
const suite: ReadonlyArray<{ mutant: string; name: string; c3?: Fam; c4?: C4Fam }> = [
	...C3_FAMILIES.map((f) => ({ mutant: f.mutant, name: f.name, c3: f })),
	...C4_FAMILIES.map((f) => ({ mutant: f.mutant, name: f.name, c4: f })),
]

const scratch = mkdtempSync(path.join(tmpdir(), "tdi01c4-mutants-"))
const tracked = [
	MODEL,
	path.join(REPO, ENVC),
	path.join(REPO, PROD),
	path.join(REPO, DEP),
	path.join(REPO, ORIGIN),
	path.join(REPO, DIAG),
	path.join(REPO, ENV),
	path.join(REPO, OBS),
]
const hashesBefore = tracked.map((f) => sha256(readFileSync(f, "utf8")))
console.log(`SCRATCH ${scratch}`)
console.log(
	`MUTATION-HASHES ${tracked.map((f, i) => `${path.basename(f)}=${hashesBefore[i]}`).join(" ")}`,
)

let allKilled = true
let modelKills = 0
let prodKills = 0
for (const entry of suite) {
	const modelOutcome = runModelMutant(entry.c3 ?? (entry.c4 as C4Fam), scratch)
	const prodOutcome =
		entry.c3 !== undefined
			? runProductionMutant(entry.c3, scratch)
			: runProductionMutantC4(entry.c4 as C4Fam, scratch)
	if (!modelOutcome.killed || !prodOutcome.killed) allKilled = false
	if (modelOutcome.killed) modelKills += 1
	if (prodOutcome.killed) prodKills += 1
	console.log(
		`MUTANT ${entry.mutant} ${entry.name}: model=${modelOutcome.verdict} production=${prodOutcome.verdict} modelOutputDigest=${modelOutcome.outputDigest} prodOutputDigest=${prodOutcome.outputDigest}`,
	)
}
console.log(`REGISTER modelKills=${modelKills}/${suite.length} productionKills=${prodKills}/${suite.length}`)

const hashesAfter = tracked.map((f) => sha256(readFileSync(f, "utf8")))
const hashesRestored = hashesAfter.every((h, i) => h === hashesBefore[i])
const baselineVerify = run(DAFNY, ["verify", path.basename(MODEL)], VERIF)
const baselineGreen = /finished with \d+ verified, 0 errors/.test(baselineVerify.out)
console.log(`BASELINE hashesRestored=${hashesRestored} modelVerifyGreen=${baselineGreen}`)
console.log(`RESULT allKilled=${allKilled} hashesRestored=${hashesRestored} baselineGreen=${baselineGreen}`)
rmSync(scratch, { recursive: true, force: true })
process.exit(allKilled && hashesRestored && baselineGreen ? 0 : 1)

