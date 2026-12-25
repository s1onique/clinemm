/**
 * ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05 — W3a EXPECTED-ROWS FIXTURE GENERATOR.
 *
 * Derives the EXPECTED per-step rows by EXECUTING the compiled verified Dafny
 * oracle for the decisive A->B trace. The rows are NEVER handwritten: this
 * script spawns node on the compiled JS artifact, parses its `KEY=VALUE|...`
 * output verbatim, and writes a JSON fixture recording the exact model /
 * harness / compiled-artifact SHA-256 identity, the build argv, the run argv
 * and the process exit code.
 *
 * Usage:
 *   bun tools/formal-verification/verification/opd01c9c1c5.expected-rows.gen.ts \
 *     <compiled-js> <out.json> <model.dfy> <harness.dfy>
 */
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { spawnSync } from "node:child_process"

const [, , compiledJs, outPath, modelPath, harnessPath] = process.argv
if (!compiledJs || !outPath || !modelPath || !harnessPath) {
	console.error("usage: gen.ts <compiled-js> <out.json> <model.dfy> <harness.dfy>")
	process.exit(2)
}

const sha256 = (path: string): string => createHash("sha256").update(readFileSync(path)).digest("hex")

const run = spawnSync(process.execPath, [compiledJs], {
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
for (const line of run.stdout.split("\n")) {
	const trimmed = line.trim()
	if (!trimmed) continue
	const [id, ...fields] = trimmed.split("|")
	const record: Record<string, string> = {}
	for (const field of fields) {
		const eq = field.indexOf("=")
		if (eq < 0) continue
		record[field.slice(0, eq)] = field.slice(eq + 1)
	}
	rows[id] = record
}

const fixture = {
	act: "ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-05",
	classification: "REAL_PRODUCTION_SEAM",
	note: "EXPECTED rows derived by EXECUTING the compiled verified Dafny relation — never handwritten.",
	identity: {
		modelPath,
		modelSha256: sha256(modelPath),
		harnessPath,
		harnessSha256: sha256(harnessPath),
		compiledJsPath: compiledJs,
		compiledJsSha256: sha256(compiledJs),
	},
	run: {
		argv: ["node", compiledJs],
		exit: run.status,
		rawStdout: run.stdout,
	},
	rows,
}

writeFileSync(outPath, `${JSON.stringify(fixture, null, "\t")}\n`)
console.log(`gen.ts: wrote ${Object.keys(rows).length} rows to ${outPath} (exit ${run.status})`)
