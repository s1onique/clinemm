// ACT-CLINEMM-CCC-01-C1-CANCEL-RESUME-REAL-PERSISTENCE-CONTINUITY-01
// CCC-C1 — FAIL-CLOSED DAFNY + EXECUTABLE PRODUCTION CORRESPONDENCE RUNNER.
//
// Verification-only tooling: it proves nothing itself. It runs the PINNED Dafny
// toolchain against the CCC-C1 kernel and its executable anti-vacuity harness,
// and compares the kernel's own PRODUCED rows against the REAL production pure
// functions evaluated on aligned fixtures:
//
//   baseline   `dafny verify` on the kernel reports `0 errors` and at least the
//              frozen verified floor.
//   audit      comment-stripped kernel + harness carry none of
//              assume / {:axiom} / {:verify false} / expect / extern.
//   harness    `dafny translate js --include-runtime` (verification ENABLED)
//              exits cleanly; the emitted JS EXECUTES under bun and its rows
//              EQUAL the frozen expected rows; a deliberately wrong expectation
//              is DISTINGUISHED.
//   production the REAL production functions
//                - `createSessionCompactionState`
//                - `projectSessionCompactionState`
//                - `canonicalSourcePrefixKey`
//                - `sanitizeInitialMessagesForSessionStart` (the repaired resume
//                  route step)
//              are evaluated on aligned fixtures and the ordered outcomes
//              compared (adopt/reject, summary+tail ids).
//   mutants    targeted disposable copies of the kernel (install on refusal,
//              owner ignored, tail dropped, gate always compact, prefix ignored)
//              each FAIL verification with a genuine semantic error.
//
// Run from the repository root:
//   ~/.bun/bin/bun tools/formal-verification/verification/ccc01c1.correspondence.ts \
//     --out-dir <evidence-dir>/formal

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "ccc01c1.resume-compaction-continuity.dfy")
const HARNESS = join(HERE, "ccc01c1.execution-harness.dfy")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun")
const VERIFIED_FLOOR = 42

function arg(name: string): string | null {
	const i = process.argv.indexOf(name)
	return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1]! : null
}
const OUT_DIR = resolve(
	REPO,
	arg("--out-dir") ??
		"tools/formal-verification/verification/ccc01c1.correspondence-receipt",
)
mkdirSync(OUT_DIR, { recursive: true })

function sha256(data: string | Buffer): string {
	return createHash("sha256").update(data).digest("hex")
}

function run(cmd: string, args: string[]) {
	const r = spawnSync(cmd, args, {
		cwd: REPO,
		encoding: "utf8",
		maxBuffer: 64 * 1024 * 1024,
	})
	return {
		status: r.status ?? -1,
		stdout: r.stdout ?? "",
		stderr: r.stderr ?? "",
		combined: `${r.stdout ?? ""}${r.stderr ?? ""}`,
	}
}

const decisions: Array<{ id: string; pass: boolean; detail: string }> = []
function decide(id: string, pass: boolean, detail: string) {
	decisions.push({ id, pass, detail })
	console.log(`${pass ? "PASS" : "FAIL"} ${id} — ${detail}`)
}

const cleanSource = (text: string) =>
	text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")

// ---------------------------------------------------------------- baseline
const baseline = run(DAFNY, ["verify", MODEL])
const verifiedMatch = /finished with (\d+) verified, (\d+) errors/.exec(
	baseline.combined,
)
const verified = verifiedMatch ? Number(verifiedMatch[1]) : -1
const errors = verifiedMatch ? Number(verifiedMatch[2]) : -1
decide(
	"baseline",
	errors === 0 && verified >= VERIFIED_FLOOR,
	`verified=${verified} errors=${errors} floor=${VERIFIED_FLOOR}`,
)

// ------------------------------------------------------------------- audit
const forbidden = ["assume", "{:axiom}", "{:verify false}", "expect", "extern"]
const kernelText = cleanSource(readFileSync(MODEL, "utf8"))
const harnessText = cleanSource(readFileSync(HARNESS, "utf8"))
const hits = forbidden.filter(
	(tok) => kernelText.includes(tok) || harnessText.includes(tok),
)
decide("audit", hits.length === 0, `forbidden_hits=${hits.join(",") || "none"}`)

// ----------------------------------------------------------------- harness
const workDir = mkdtempSync(join(tmpdir(), "ccc01c1-correspondence-"))
const outBase = join(workDir, "ccc01c1witness")
const translate = run(DAFNY, [
	"translate",
	"js",
	"--include-runtime",
	HARNESS,
	"-o",
	outBase,
])
const jsPath = `${outBase}.js`
const harnessExecuted =
	translate.status === 0 && existsSync(jsPath)
		? run(BUN, [jsPath])
		: { status: -1, stdout: "", stderr: translate.combined, combined: "" }
const producedRows = harnessExecuted.stdout
	.trim()
	.split("\n")
	.map((l) => l.trim())
	.filter(Boolean)

const FROZEN_ROWS = [
	"F1_ACK|ok=true|rev=1",
	"F1_REFUSED|ok=false|rev=0",
	"F1_CANCELLED|ok=false|rev=0",
	"F1_CANCEL_PRIOR|ok=false|rev=1|retainsPrior=true",
	"F2_RESUME|activationIndependent=true",
	"F2_RESUME|projection=sum|m2,m3,t0,t1",
	"F2_RESUME|stateConserved=true",
	"F3_TAIL|jm=m2,m3,t0,t1",
	"F4_CYCLES|rev=1|history=m0,m1,m2,m3,t0,t1,t2",
	"F5_MISSING|adopt=NONE",
	"F5_FOREIGN|adopt=NONE",
	"F5_TRUNCATED|adopt=NONE",
	"F5_PREFIX|adopt=NONE",
	"F6_BELOW|recompacted=false",
	"F6_AT|recompacted=true",
	"F6_ABOVE|recompacted=true",
]
const rowsEqual = JSON.stringify(producedRows) === JSON.stringify(FROZEN_ROWS)
decide(
	"harness",
	harnessExecuted.status === 0 && rowsEqual,
	`rows=${producedRows.length} equal=${rowsEqual}`,
)
// comparator control: a deliberately wrong expectation must NOT compare equal.
const wrongRows = [...FROZEN_ROWS]
wrongRows[1] = "F1_REFUSED|ok=true|rev=1"
decide(
	"comparator_control",
	JSON.stringify(producedRows) !== JSON.stringify(wrongRows),
	"a wrong expected row is distinguished",
)

// ------------------------------------------------------------- production
const sessionCompaction = await import(
	pathToFileURL(
		join(REPO, "sdk/packages/core/src/session/models/session-compaction.ts"),
	).href
)
const sanitizer = await import(
	pathToFileURL(
		join(REPO, "apps/vscode/src/sdk/initial-message-sanitizer.ts"),
	).href
)

type M = { role: "user" | "assistant"; content: string; id: string }
const msg = (id: string, role: "user" | "assistant", content: string): M => ({
	role,
	content,
	id,
})
const canonical: M[] = [
	msg("m0", "user", "u0"),
	msg("m1", "assistant", "a1"),
	msg("m2", "user", "u2"),
	msg("m3", "assistant", "a3"),
]
const summary = [msg("sum", "assistant", "SUMMARY")]
const tailAdd = [msg("t0", "user", "tail-u"), msg("t1", "assistant", "tail-tool")]
const ids = (ms: Array<{ id?: string }>) => ms.map((m) => m.id ?? "").join(",")

const state = sessionCompaction.createSessionCompactionState({
	sourceMessages: canonical.slice(0, 2),
	compactedMessages: summary,
	updatedAt: "2026-01-01T00:00:00.000Z",
})
const adoptValid = sessionCompaction.projectSessionCompactionState(
	state,
	canonical,
)
decide(
	"correspond_F2_adopt",
	adoptValid !== undefined && ids(adoptValid) === "sum,m2,m3",
	`production projection=${adoptValid ? ids(adoptValid) : "undefined"} model tail=m2,m3`,
)

const adoptAppend = sessionCompaction.projectSessionCompactionState(state, [
	...canonical,
	...tailAdd,
])
decide(
	"correspond_F2_append",
	adoptAppend !== undefined && ids(adoptAppend) === "sum,m2,m3,t0,t1",
	`production projection=${adoptAppend ? ids(adoptAppend) : "undefined"} == model tail`,
)

const truncated = sessionCompaction.projectSessionCompactionState(
	{ ...state, source_message_count: 9 },
	canonical,
)
decide(
	"correspond_F5_truncated",
	truncated === undefined,
	`production projection=${truncated === undefined ? "undefined" : ids(truncated)}`,
)

const mutated = canonical.map((m, i) =>
	i === 1 ? { ...m, content: "a1-MUTATED" } : m,
)
const changedPrefix = sessionCompaction.projectSessionCompactionState(
	state,
	mutated,
)
decide(
	"correspond_F5_changed_prefix",
	changedPrefix === undefined,
	`production projection=${changedPrefix === undefined ? "undefined" : ids(changedPrefix)}`,
)

const splitToolHistory: Array<Record<string, unknown>> = [
	{ role: "user", content: "do the work", id: "u0" },
	{
		role: "assistant",
		content: [
			{ type: "tool_use", id: "call_1", name: "run", input: {} },
			{ type: "tool_use", id: "call_2", name: "run", input: {} },
		],
		id: "acall",
	},
	{
		role: "user",
		content: [{ type: "tool_result", tool_use_id: "call_1", content: "r1" }],
		id: "tr1",
	},
	{
		role: "user",
		content: [{ type: "tool_result", tool_use_id: "call_2", content: "r2" }],
		id: "tr2",
	},
]
const beforeKey = sessionCompaction.canonicalSourcePrefixKey(
	splitToolHistory as never,
)
const sanitized = sanitizer.sanitizeInitialMessagesForSessionStart(
	splitToolHistory as never,
) as Array<Record<string, unknown>>
const afterKey = sessionCompaction.canonicalSourcePrefixKey(sanitized as never)
decide(
	"correspond_F2_sanitizer_conserves_prefix",
	beforeKey === afterKey &&
		sessionCompaction.canonicalSourceMessages(sanitized as never).length ===
			sessionCompaction.canonicalSourceMessages(splitToolHistory as never)
				.length,
	`same=${beforeKey === afterKey} before=${beforeKey.slice(0, 20)} after=${afterKey.slice(0, 20)}`,
)

const missingResult: Array<Record<string, unknown>> = [
	splitToolHistory[0]!,
	splitToolHistory[1]!,
	splitToolHistory[2]!,
]
const repaired = sanitizer.sanitizeInitialMessagesForSessionStart(
	missingResult as never,
) as Array<Record<string, unknown>>
const repairedToolResults = repaired
	.filter((m) => m.role === "user" && Array.isArray(m.content))
	.flatMap((m) => m.content as Array<Record<string, unknown>>)
	.filter((b) => b.type === "tool_result")
	.map((b) => String(b.tool_use_id))
decide(
	"sanitizer_control_defect_still_repaired",
	repairedToolResults.join(",") === "call_1,call_2",
	`repaired tool_result ids=${repairedToolResults.join(",")}`,
)

// ---------------------------------------------------------------- mutants
const MUTANTS: Array<{ id: string; from: string; to: string; property: string }> =
	[
		{
			id: "M01_INSTALL_ON_REFUSAL",
			from: "if authorized && candidateValid && outcome == Installed then",
			to: "if authorized && candidateValid then",
			property: "F1 refused install must retain prior",
		},
		{
			id: "M02_OWNER_IGNORED",
			from: "if o == owner && (if b <= |H| then pf == PrefixIdentity(H, b) else false) then",
			to: "if (if b <= |H| then pf == PrefixIdentity(H, b) else false) then",
			property: "F5 foreign owner must be rejected",
		},
		{
			id: "M03_TAIL_DROPPED",
			from: "Some(Projection(sum, TailFrom(H, b)))",
			to: "Some(Projection(sum, []))",
			property: "F3 projection must retain the ordered tail",
		},
		{
			id: "M04_GATE_ALWAYS_COMPACT",
			from: "inputEstimate >= effectiveTrigger",
			to: "true",
			property: "F6 below-trigger must not authorize fresh compaction",
		},
		{
			id: "M05_PREFIX_IGNORED",
			from:
				"  case Committed(o, b, pf, sum, rev) =>\n    o == owner && (if b <= |H| then pf == PrefixIdentity(H, b) else false)\n}",
			to: "  case Committed(o, b, pf, sum, rev) =>\n    o == owner\n}",
			property: "F5 changed prefix must be rejected",
		},
	]
const modelSource = readFileSync(MODEL, "utf8")
const mutantRows: Array<{ id: string; killed: boolean; detail: string }> = []
for (const m of MUTANTS) {
	const occurrences = modelSource.split(m.from).length - 1
	if (occurrences !== 1) {
		mutantRows.push({
			id: m.id,
			killed: false,
			detail: `mutation anchor occurs ${occurrences} times`,
		})
		continue
	}
	const dir = mkdtempSync(join(tmpdir(), "ccc01c1-mutant-"))
	const mutatedPath = join(dir, "model.dfy")
	writeFileSync(mutatedPath, modelSource.replace(m.from, m.to))
	const r = run(DAFNY, ["verify", mutatedPath])
	const genuine = /Error:/.test(r.combined) && !/parse error/.test(r.combined)
	mutantRows.push({
		id: m.id,
		killed: genuine,
		detail: genuine
			? `verification failed: ${(r.combined.match(/Error:[^\n]*/) ?? [""])[0].slice(0, 120)}`
			: `NOT KILLED by a semantic error (${m.property})`,
	})
	rmSync(dir, { recursive: true, force: true })
}
decide(
	"mutants",
	mutantRows.every((m) => m.killed),
	mutantRows
		.map((m) => `${m.id}:${m.killed ? "killed" : "SURVIVED"}`)
		.join(","),
)

// ---------------------------------------------------------------- receipt
const allPass = decisions.every((d) => d.pass)
const receipt = {
	act: "ACT-CLINEMM-CCC-01-C1-CANCEL-RESUME-REAL-PERSISTENCE-CONTINUITY-01",
	runner_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
	model_path:
		"tools/formal-verification/verification/ccc01c1.resume-compaction-continuity.dfy",
	model_sha256: sha256(readFileSync(MODEL)),
	harness_path:
		"tools/formal-verification/verification/ccc01c1.execution-harness.dfy",
	harness_sha256: sha256(readFileSync(HARNESS)),
	toolchain: {
		dafny_version: run(DAFNY, ["--version"]).stdout.trim().split("\n")[0],
		bun_version: run(BUN, ["--version"]).stdout.trim(),
	},
	baseline: { verified, errors, floor: VERIFIED_FLOOR },
	produced_rows: producedRows,
	frozen_rows: FROZEN_ROWS,
	mutants: mutantRows,
	decisions,
	conclusion: allPass ? "CCC01_C1_FORMAL_CORRESPONDENCE_PASS" : "FAIL_CLOSED",
}
writeFileSync(
	join(OUT_DIR, "ccc01c1.correspondence-receipt.json"),
	`${JSON.stringify(receipt, null, 2)}\n`,
)
rmSync(workDir, { recursive: true, force: true })
console.log(
	allPass
		? "CCC01_C1_FORMAL_CORRESPONDENCE_PASS"
		: "CCC01_C1_FORMAL_CORRESPONDENCE_FAIL",
)
process.exit(allPass ? 0 : 1)
