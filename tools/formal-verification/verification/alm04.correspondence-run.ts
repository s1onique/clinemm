/**
 * ACT-CLINEMM-ALM-04 (W3) — PARENT-OWNED EXECUTABLE CORRESPONDENCE.
 *
 * Arms:
 *   D — freshly executed Dafny oracle (`dafny run --target:py`) over its
 *       declarative roster. No expected answer is imported into the model.
 *   E — the real production classifier (apps/vscode/src/sdk/alm04.learn-corpus-telemetry.ts)
 *       evaluated over the SAME roster, mapped from the model's raw Facts.
 *   V — independent validator: compares the D and E normalized semantics AND
 *       checks the independently declared expected relation for each key.
 *   T — the production-seam conservation suites (alm04 w0/w1) executed as a
 *       child process.
 *
 * Usage: bun tools/formal-verification/verification/alm04.correspondence-run.ts
 */
import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import {
	classifyLearnOccurrence,
	normalizeSafeFacts,
	safeFactsComparable,
	type LearnCorpusIndex,
	type LearnSafeFacts,
} from "../../../apps/vscode/src/sdk/alm04.learn-corpus-telemetry.ts"

const ROOT = process.cwd()
const OUT = resolve(
	ROOT,
	".factory/evidence/ACT-CLINEMM-ALM-04-DETERMINISTIC-LEARN-TELEMETRY-AND-CORPUS-CANDIDATE-EXPORT-01/w3",
)
mkdirSync(OUT, { recursive: true })
const sha256 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")

const HEAD = execFileSync("git", ["rev-parse", "HEAD"]).toString().trim()
const TREE = execFileSync("git", ["rev-parse", "HEAD^{tree}"]).toString().trim()
const ORACLE = "tools/formal-verification/verification/alm04.learn-corpus-telemetry.oracle.dfy"
const MODEL = "tools/formal-verification/verification/alm04.learn-corpus-telemetry.dfy"
const PROD = "apps/vscode/src/sdk/alm04.learn-corpus-telemetry.ts"
const INDEX = "apps/vscode/src/sdk/alm04.learn-corpus-index.json"
const BUN = process.execPath
const ASK_SRC = "host_mode_all_opaque_authority_indeterminate"

const memberHashes: Record<string, string> = {}
for (const f of [MODEL, ORACLE, PROD, INDEX]) {
	memberHashes[f] = sha256(readFileSync(resolve(ROOT, f)))
}

// --- D arm -------------------------------------------------------------
const oracleProc = spawnSync("dafny", ["run", "--target:py", ORACLE], {
	cwd: ROOT,
	maxBuffer: 32 * 1024 * 1024,
})
const oracleOut = (oracleProc.stdout as Buffer) ?? Buffer.from("")
writeFileSync(resolve(OUT, "oracle-stdout.txt"), oracleOut)
const oracleRows = oracleOut
	.toString("utf8")
	.split("\n")
	.map((l) => l.trimEnd())
	.filter((l) => l.includes("\t"))
	.map((l) => l.split("\t"))
const dRows = new Map<string, string[]>()
for (const r of oracleRows) {
	if (r.length === 8 && r[0] && !r[0].startsWith("COVERAGE") && !r[0].startsWith("EXPORT") && !r[0].startsWith("SEAL")) {
		dRows.set(r[0]!, r)
	}
}

// --- E arm -------------------------------------------------------------
type Row = {
	name: string
	dir: "allow" | "ask" | "deny" | "unknown"
	source: string
	parser: "structured" | "opaque" | "unknown"
	outcome: "execute" | "refuse" | "reformulate" | "ordinary"
	corpus: "verified" | "unavailable" | "incompatible" | "ambiguous"
}

const ROSTER: Row[] = [
	{ name: "Q04_exact_match", dir: "ask", source: ASK_SRC, parser: "opaque", outcome: "execute", corpus: "verified" },
	{ name: "Q05_new_facts", dir: "deny", source: "host_hard_deny", parser: "opaque", outcome: "refuse", corpus: "verified" },
	{ name: "Q06_divergence", dir: "allow", source: ASK_SRC, parser: "opaque", outcome: "execute", corpus: "verified" },
	{ name: "Q13_unverified", dir: "ask", source: ASK_SRC, parser: "opaque", outcome: "execute", corpus: "unavailable" },
	{ name: "Q13_incompatible", dir: "ask", source: ASK_SRC, parser: "opaque", outcome: "execute", corpus: "incompatible" },
	{ name: "Q13_ambiguous", dir: "ask", source: ASK_SRC, parser: "opaque", outcome: "execute", corpus: "ambiguous" },
	{ name: "Q14_redacted", dir: "ask", source: "", parser: "opaque", outcome: "execute", corpus: "verified" },
	{ name: "Q14_free_text", dir: "ask", source: "rm -rf /tmp", parser: "opaque", outcome: "execute", corpus: "verified" },
	{ name: "Q14_unknown_parser", dir: "ask", source: ASK_SRC, parser: "unknown", outcome: "execute", corpus: "verified" },
]

function corpusFor(kind: Row["corpus"]): LearnCorpusIndex {
	if (kind === "unavailable")
		return { status: "UNAVAILABLE", cardinality: null, sha256: null, schema: null, cases: [], reason: "corpus_unavailable" }
	if (kind === "incompatible")
		return { status: "INCOMPATIBLE", cardinality: null, sha256: null, schema: null, cases: [], reason: "corpus_incompatible" }
	if (kind === "ambiguous")
		return {
			status: "VERIFIED",
			cardinality: 2,
			sha256: null,
			schema: "synthetic.ambiguous",
			cases: [
				{ key: "a", governingSource: ASK_SRC, expectedLabel: "ask" },
				{ key: "b", governingSource: ASK_SRC, expectedLabel: "allow" },
			],
		}
	return {
		status: "VERIFIED",
		cardinality: 1,
		sha256: null,
		schema: "synthetic.verified",
		cases: [{ key: "c1", governingSource: ASK_SRC, expectedLabel: "ask" }],
	}
}

const eRows = new Map<string, Record<string, unknown>>()
for (const r of ROSTER) {
	const raw: LearnSafeFacts = {
		governingDecision: r.dir,
		governingSource: r.source === "" ? null : r.source,
		parserCategory: r.parser,
		route: "command",
		hostMode: null,
		outcome: r.outcome,
	}
	const normalized = normalizeSafeFacts(raw)
	const res = classifyLearnOccurrence(raw, corpusFor(r.corpus))
	eRows.set(r.name, {
		classification: res.classification,
		comparable: safeFactsComparable(normalized) ? "comparable" : "incomparable",
		source: normalized.governingSource ?? "redacted",
		reasonCode: res.reasonCode,
	})
}

// --- V arm: independent expected relation (declared before execution) ----
const EXPECTED: Record<string, { classification: string; comparable: string; source: string }> = {
	Q04_exact_match: { classification: "MATCH", comparable: "comparable", source: ASK_SRC },
	Q05_new_facts: { classification: "NEW_FACTS", comparable: "comparable", source: "host_hard_deny" },
	Q06_divergence: { classification: "DIVERGENCE", comparable: "comparable", source: ASK_SRC },
	Q13_unverified: { classification: "INCOMPARABLE", comparable: "comparable", source: ASK_SRC },
	Q13_incompatible: { classification: "INCOMPARABLE", comparable: "comparable", source: ASK_SRC },
	Q13_ambiguous: { classification: "INCOMPARABLE", comparable: "comparable", source: ASK_SRC },
	Q14_redacted: { classification: "INCOMPARABLE", comparable: "incomparable", source: "redacted" },
	Q14_free_text: { classification: "INCOMPARABLE", comparable: "incomparable", source: "redacted" },
	Q14_unknown_parser: { classification: "INCOMPARABLE", comparable: "incomparable", source: ASK_SRC },
}

const results: Array<Record<string, unknown>> = []
let mismatches = 0
for (const r of ROSTER) {
	const d = dRows.get(r.name)
	const e = eRows.get(r.name)!
	const exp = EXPECTED[r.name]!
	const dNorm = d ? { classification: d[1]!, comparable: d[5]!, source: d[6]! } : null
	const eNorm = { classification: e.classification as string, comparable: e.comparable as string, source: e.source as string }
	const deAgree =
		dNorm !== null &&
		dNorm.classification === eNorm.classification &&
		dNorm.comparable === eNorm.comparable &&
		dNorm.source === eNorm.source
	const expectedAgree =
		eNorm.classification === exp.classification &&
		eNorm.comparable === exp.comparable &&
		eNorm.source === exp.source &&
		dNorm !== null &&
		dNorm.classification === exp.classification
	const ok = deAgree && expectedAgree
	if (!ok) mismatches += 1
	results.push({ vectorId: r.name, d: dNorm, e: eNorm, expected: exp, deAgree, expectedAgree, ok })
}

// --- T arm: production-seam conservation suites -------------------------
const testStart = Date.now()
const testProc = spawnSync(
	BUN,
	[
		"x",
		"vitest",
		"run",
		"--config",
		"vitest.config.ts",
		"src/sdk/__tests__/alm04.w0.host-learn-section.red.test.ts",
		"src/sdk/__tests__/alm04.w1.learn-corpus-telemetry.test.ts",
	],
	{ cwd: resolve(ROOT, "apps/vscode"), maxBuffer: 64 * 1024 * 1024 },
)
const testOut = (testProc.stdout as Buffer) ?? Buffer.from("")
writeFileSync(resolve(OUT, "conservation-suite-stdout.txt"), testOut)
const testText = testOut.toString("utf8")
const testSummary = testText.split("\n").filter((l) => /Test Files|Tests\s+\d/.test(l))

const report = {
	schema: "alm04.correspondence.w3.v1",
	head: HEAD,
	tree: TREE,
	memberHashes,
	oracle: {
		command: "dafny run --target:py " + ORACLE,
		exit: oracleProc.status,
		rows: dRows.size,
		outputSha256: sha256(oracleOut),
	},
	arms: {
		D: "dafny oracle rows parsed from " + ORACLE,
		E: "production classifyLearnOccurrence over the same roster",
		V: "independent expected relation + D/E agreement",
		T: {
			command: "bun x vitest run --config vitest.config.ts <alm04 w0+w1>",
			exit: testProc.status,
			elapsedMs: Date.now() - testStart,
			summary: testSummary,
		},
	},
	vectors: results,
	mismatches,
	verdict: mismatches === 0 && oracleProc.status === 0 && testProc.status === 0 ? "CORRESPONDENT" : "MISMATCH",
}
writeFileSync(resolve(OUT, "correspondence-report.json"), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ verdict: report.verdict, mismatches, dRows: dRows.size, oracleExit: oracleProc.status, testExit: testProc.status, testSummary }, null, 2))
for (const v of results) {
	console.log(`${a(v)}`)
}
function a(v: Record<string, unknown>): string {
	return `${v.key} ok=${v.ok} D=${JSON.stringify(v.d)} E=${JSON.stringify(v.e)}`
}

