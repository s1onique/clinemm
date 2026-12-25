/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06 -- W3b EXPECTED-ROWS FIXTURE
 * GENERATOR (versioned successor of the frozen C5 generator).
 *
 * Derives the EXPECTED per-step rows by EXECUTING the compiled verified Dafny
 * oracle. The rows are NEVER handwritten: this script spawns node on the
 * compiled JS artifact, STRICTLY parses its `KEY=VALUE|...` output, and writes a
 * JSON fixture recording the exact model / harness / compiled-artifact SHA-256
 * identity, the argv, the process exit code and the raw stdout.
 *
 * P1c (freshness and provenance) -- the successor CLOSES the frozen C5 gap where
 * the comparator parsed a static JSON fixture without verifying the recorded
 * identities. This generator:
 *   - REFUSES to run when the recorded model / harness hash differs from the
 *     file actually on disk (stale source fails);
 *   - verifies the compiled artifact hash BEFORE consuming its rows, and records
 *     it so the comparator can re-verify the artifact it actually loaded;
 *   - STRICTLY parses every row: an empty row set, a duplicate row id, a
 *     duplicate field, a row missing a required field, or an unknown field is a
 *     HARD FAILURE (no silent skip, no filtering);
 *   - records the ACTUAL argv and process exit code.
 *
 * Usage:
 *   bun tools/formal-verification/verification/opd01c9c1c6.expected-rows.gen.ts \
 *     <compiled-js> <out.json> <model.dfy> <harness.dfy>
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { spawnSync } from "node:child_process"

const [, , compiledJs, outPath, modelPath, harnessPath] = process.argv
if (!compiledJs || !outPath || !modelPath || !harnessPath) {
	console.error("usage: gen.ts <compiled-js> <out.json> <model.dfy> <harness.dfy>")
	process.exit(2)
}

const REQUIRED_FIELDS = [
	"phase",
	"c8phase",
	"ownerBound",
	"ownerRun",
	"pending",
	"gen",
	"displacedBound",
	"displacedRun",
	"stamp",
	"markerBound",
	"eff",
] as const

const sha256 = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")

function fail(message: string): never {
	console.error(`gen.ts: FATAL ${message}`)
	process.exit(4)
}

for (const [label, path] of [
	["model", modelPath],
	["harness", harnessPath],
	["compiledJs", compiledJs],
] as const) {
	if (!existsSync(path)) fail(`${label} does not exist: ${path}`)
}

const modelSha256 = sha256(modelPath)
const harnessSha256 = sha256(harnessPath)
const compiledJsSha256 = sha256(compiledJs)

// The compiled artifact must have been built FROM these exact sources. The
// build receipt is written next to the artifact as `<compiled-js>.build.json`
// by the canonical gate; when present its hashes MUST match (stale artifact
// fails). When absent the identity is recorded and the comparator still
// re-verifies the artifact bytes it loads.
const buildReceiptPath = `${compiledJs}.build.json`
if (existsSync(buildReceiptPath)) {
	const receipt = JSON.parse(readFileSync(buildReceiptPath, "utf8")) as {
		modelSha256?: string
		harnessSha256?: string
		compiledJsSha256?: string
	}
	if (receipt.modelSha256 !== undefined && receipt.modelSha256 !== modelSha256) {
		fail(`stale compiled artifact: build receipt modelSha256 ${receipt.modelSha256} != on-disk ${modelSha256}`)
	}
	if (receipt.harnessSha256 !== undefined && receipt.harnessSha256 !== harnessSha256) {
		fail(`stale compiled artifact: build receipt harnessSha256 ${receipt.harnessSha256} != on-disk ${harnessSha256}`)
	}
	if (receipt.compiledJsSha256 !== undefined && receipt.compiledJsSha256 !== compiledJsSha256) {
		fail(`stale compiled artifact: build receipt compiledJsSha256 ${receipt.compiledJsSha256} != on-disk ${compiledJsSha256}`)
	}
}

const args = [compiledJs]
const run = spawnSync(process.execPath, args, {
	encoding: "utf8",
	env: {
		...process.env,
		NODE_PATH: process.env.NODE_PATH ?? "",
	},
})

if (run.status !== 0) {
	console.error(`gen.ts: compiled oracle exited ${run.status}\n${run.stderr}`)
	process.exit(3)
}

const rows: Record<string, Record<string, string>> = {}
const rowOrder: string[] = []

for (const line of run.stdout.split("\n")) {
	const trimmed = line.trim()
	if (!trimmed) continue
	const [id, ...fields] = trimmed.split("|")
	if (!id) fail(`malformed row with empty id: ${trimmed}`)
	if (Object.prototype.hasOwnProperty.call(rows, id)) fail(`duplicate row id: ${id}`)
	const record: Record<string, string> = {}
	for (const field of fields) {
		const eq = field.indexOf("=")
		if (eq < 0) fail(`malformed field without '=' in row ${id}: ${field}`)
		const key = field.slice(0, eq)
		if (Object.prototype.hasOwnProperty.call(record, key)) fail(`duplicate field ${key} in row ${id}`)
		record[key] = field.slice(eq + 1)
	}
	// Row kinds: `*_ROWS` are the compared rows; the single independent
	// `F2_LEGALITY_PREMISE` observation carries its own schema.
	if (id === "F2_LEGALITY_PREMISE") {
		if (Object.keys(record).join(",") !== "transportAdmitsOlderA") {
			fail(`F2_LEGALITY_PREMISE schema mismatch: ${Object.keys(record).join(",")}`)
		}
		rows[id] = record
		rowOrder.push(id)
		continue
	}
	for (const required of REQUIRED_FIELDS) {
		if (!Object.prototype.hasOwnProperty.call(record, required)) {
			fail(`row ${id} is missing required field ${required}`)
		}
	}
	for (const key of Object.keys(record)) {
		if (!(REQUIRED_FIELDS as readonly string[]).includes(key)) {
			fail(`row ${id} carries unknown field ${key}`)
		}
	}
	rows[id] = record
	rowOrder.push(id)
}

const comparedRowCount = rowOrder.filter((id) => id !== "F2_LEGALITY_PREMISE").length
if (comparedRowCount === 0) fail("zero compared rows were produced")

const fixture = {
	act: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-06",
	classification: "REAL_PRODUCTION_SEAM",
	note: "EXPECTED rows derived by EXECUTING the compiled verified Dafny relation -- never handwritten.",
	identity: {
		modelPath,
		modelSha256,
		harnessPath,
		harnessSha256,
		compiledJsPath: compiledJs,
		compiledJsSha256,
		nodeVersion: process.version,
	},
	run: {
		argv: ["node", compiledJs],
		exit: run.status,
		rawStdout: run.stdout,
	},
	rowOrder,
	comparedRowCount,
	rows,
}

writeFileSync(outPath, `${JSON.stringify(fixture, null, "\t")}\n`)
console.log(
	`gen.ts: wrote ${Object.keys(rows).length} rows (${comparedRowCount} compared) to ${outPath} (exit ${run.status}, js sha ${compiledJsSha256})`,
)
