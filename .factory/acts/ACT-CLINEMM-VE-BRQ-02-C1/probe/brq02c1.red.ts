// ACT-CLINEMM-VE-BRQ-02-C1 — W0 RED REPRODUCTION ORCHESTRATOR.
//
// Runs the ACT-local RED harness against the LITERAL PREDECESSOR model bytes
// (sha256 145f4903...). It does not modify or reimplement the predecessor: it
// verifies the digest, copies model + harness into a disposable directory,
// compiles with the pinned `dafny build --target:js`, runs the compiled artifact
// under Bun and stores the raw rows. Exit 0 only when every PREDICTED-RED row is
// observed as predicted (a RED discriminator whose actual differs from
// prediction is a HALT_RED_NOT_REPRODUCED signal).
//
// Run from the repository root:
//   ~/.bun/bin/bun .factory/acts/ACT-CLINEMM-VE-BRQ-02-C1/probe/brq02c1.red.ts

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
	copyFileSync,
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../../..")
const TOOL = join(REPO, "tools/formal-verification")
const PREDECESSOR = join(TOOL, "verification/brq02.baseline-relative-qualification.dfy")
const HARNESS = join(HERE, "brq02c1.red-harness.dfy")
const OUT_DIR = join(REPO, ".factory/acts/ACT-CLINEMM-VE-BRQ-02-C1")
const LOG = join(OUT_DIR, "red-predecessor.log")
const DAFNY = process.env.DAFNY_BIN ?? "dafny"
const HOME_BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const BUN = process.env.BUN_BIN ?? (existsSync(HOME_BUN) ? HOME_BUN : "bun")

const EXPECTED_PREDECESSOR_SHA256 = "145f49038348c795fcc51d2989f7bbab9f529ece4430f6e02da1aa9a82b2ced3"

// PREDICTED-RED map: the predecessor behavior the reviewed source predicts.
// These are OBSERVATIONS of the defective predecessor, not desired behavior.
const PREDICTED_RED: readonly string[] = [
	"RA1-classify-clean-pair|PASS",
	"RA1-credit-with-nocomparisonauth|NON_REGRESSION_CREDIT",
	"RA2-authorize-distinct-candidate|ADMITTED(e0,noauth)",
	"RA2-authorize-baseline-identity|ADMITTED(e0,bound)",
	"RA3-classify-clean-pair|PASS",
	"RA3-credit-stored-binding-disagrees|NON_REGRESSION_CREDIT",
	"RB1-reduced-required-expanded-omitted-B|PASS",
	"RB1b-closed-inventory-reduced-required|INDETERMINATE",
	"RB2-expansion-true|REGRESSION",
	"RB2-expansion-false|INDETERMINATE",
	"RC1a-fail-with-success-exit|BASELINE_PRESERVED",
	"RC1b-clean-with-fail-exit|PASS",
]

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}

function run(cmd: string[], cwd: string) {
	const proc = spawnSync(cmd[0]!, cmd.slice(1), {
		cwd,
		encoding: "utf8",
		env: { ...process.env, NODE_PATH: join(TOOL, "node_modules") },
		timeout: 3_000_000,
	})
	return {
		status: proc.status,
		signal: proc.signal ?? null,
		spawnFailed: proc.error !== undefined,
		out: `${proc.stdout ?? ""}${proc.stderr ?? ""}`,
	}
}

const lines: string[] = []
function note(line: string): void {
	lines.push(line)
	console.log(line)
}

const predSha = sha256(readFileSync(PREDECESSOR))
note(`PREDECESSOR_MODEL=${PREDECESSOR}`)
note(`PREDECESSOR_MODEL_SHA256=${predSha}`)
note(`EXPECTED_PREDECESSOR_SHA256=${EXPECTED_PREDECESSOR_SHA256}`)
if (predSha !== EXPECTED_PREDECESSOR_SHA256) {
	note("FATAL=predecessor model sha256 does not match the admitted parent proof identity")
	writeFileSync(LOG, `${lines.join("\n")}\n`)
	process.exit(2)
}

let rows: string[] = []
let compileOut = ""
let execOut = ""
let artifactSha = ""
const work = mkdtempSync(join(tmpdir(), "brq02c1-red-"))
try {
	copyFileSync(PREDECESSOR, join(work, "brq02.baseline-relative-qualification.dfy"))
	copyFileSync(HARNESS, join(work, "brq02c1.red-harness.dfy"))
	const nm = join(TOOL, "node_modules")
	if (existsSync(nm)) symlinkSync(nm, join(work, "node_modules"))
	const build = run([DAFNY, "build", "--target:js", "brq02c1.red-harness.dfy", "-o", "brq02c1red"], work)
	compileOut = build.out
	const artifact = join(work, "brq02c1red.js")
	if (!existsSync(artifact)) {
		note(`COMPILE_FAILED exit=${build.status}`)
		note(compileOut.slice(-2000))
		writeFileSync(LOG, `${lines.join("\n")}\n`)
		process.exit(3)
	}
	artifactSha = sha256(readFileSync(artifact))
	const execute = run([BUN, "brq02c1red.js"], work)
	execOut = execute.out
	rows = execOut
		.split("\n")
		.map((l) => l.replace(/\r$/, ""))
		.filter((l) => l.length > 0)
	note(`COMPILE_EXIT=${build.status} ARTIFACT_SHA256=${artifactSha} EXECUTE_EXIT=${execute.status} ROWS=${rows.length}`)
} finally {
	rmSync(work, { recursive: true, force: true })
}

const actual = rows.slice().sort()
const predicted = PREDICTED_RED.slice().sort()
const missing = predicted.filter((x) => !actual.includes(x))
const extra = actual.filter((x) => !predicted.includes(x))
const reproduced = missing.length === 0 && extra.length === 0 && actual.length === predicted.length
const failures: string[] = []
if (!reproduced) {
	failures.push(`PREDICTED_RED mismatch missing=[${missing.join(" ; ")}] extra=[${extra.join(" ; ")}]`)
}

note(`RED_ROWS_OBSERVED=${rows.length}`)
note(`PREDICTED_RED_EQUALITY=${reproduced ? "EXACT" : "MISMATCH"}`)
for (const f of failures) note(`FAILURE ${f}`)

const receipt = reproduced
	? [
			"BRQ02C1_RED_REPRODUCTION=PASS",
			`PREDECESSOR_MODEL_SHA256=${predSha}`,
			"PREDECESSOR_BYTES_CONSERVED=TRUE",
			`RED_ROWS=${rows.length}`,
			"PREDICTED_RED_EQUALITY=EXACT",
			`ARTIFACT_SHA256=${artifactSha}`,
			"CLASSIFICATION=EXECUTED_PREDECESSOR_MODEL",
		]
	: ["BRQ02C1_RED_REPRODUCTION=FAIL", ...failures]

const logText = [
	"# ACT-CLINEMM-VE-BRQ-02-C1 W0 RED reproduction log (literal predecessor model bytes)",
	...lines,
	"# RAW COMPILE OUTPUT (tail)",
	compileOut.trim().slice(-1500),
	"# RAW EXECUTED PREDECESSOR MODEL ROWS",
	...rows,
	"# RECEIPT",
	...receipt,
]
writeFileSync(LOG, `${logText.join("\n")}\n`)
process.exit(reproduced ? 0 : 1)

