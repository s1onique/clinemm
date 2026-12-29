// Execute both streams afresh; historical streams and claimed PASS are not inputs.
// Run from a checkout with SDK/protos/Elm built: node <this-file>
// This is an ACT-local comparator, NOT an independently accepted CQ receipt.
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, "../../..")
const model = join(here, "twl-tac01.task-applicability-and-conversational-completion.dfy")
const harness = join(here, "twl-tac01.harness.dfy")
const roster = JSON.parse(readFileSync(join(root, ".factory/evidence/twl-tac01-c4/correspondence.roster.json"), "utf8"))
const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex")
const identity = `IDENTITY|model=${sha(model)}|harness=${sha(harness)}`
const ids = new Set(roster.cases.map((c) => c.id))
if (ids.size !== roster.cases.length || ids.size === 0) throw new Error("ROSTER_INVALID")
if (sha(model) !== roster.expectedSubject.model || sha(harness) !== roster.expectedSubject.harness) throw new Error("ROSTER_SUBJECT_MISMATCH")

function parse(text, label) {
	const errors = []
	const lines = text.trim().split(/\r?\n/)
	if (lines.shift() !== identity) errors.push(`${label}_SUBJECT_MISMATCH`)
	const rows = new Map()
	for (const line of lines) {
		const cut = line.lastIndexOf("|")
		if (cut <= 0 || cut === line.length - 1) { errors.push(`${label}_ROW_INVALID`); continue }
		const id = line.slice(0, cut)
		if (!ids.has(id)) errors.push(`${label}_EXTRA_CASE`)
		if (rows.has(id)) errors.push(`${label}_DUPLICATE_CASE`)
		rows.set(id, line.slice(cut + 1))
	}
	return { rows, errors }
}
function compare(a, b) {
	const o = parse(a, "ORACLE"), p = parse(b, "PRODUCER")
	const errors = [...o.errors, ...p.errors]
	for (const id of ids) {
		if (!o.rows.has(id)) errors.push("ORACLE_MISSING_CASE")
		if (!p.rows.has(id)) errors.push("PRODUCER_MISSING_CASE")
		if (o.rows.has(id) && p.rows.has(id) && o.rows.get(id) !== p.rows.get(id)) errors.push("VALUE_MISMATCH")
	}
	return errors
}
function run(cmd, args, cwd, env = process.env) {
	const result = spawnSync(cmd, args, { cwd, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 })
	if (result.status !== 0 || result.error) throw new Error(`${cmd} failed: ${result.error ?? result.status}\n${result.stdout}\n${result.stderr}`)
	return result.stdout
}
const dir = mkdtempSync(join(tmpdir(), "twl-tac01-correspondence-"))
const oracleEnv = { ...process.env, NODE_PATH: [process.env.NODE_PATH, join(root, "node_modules/.bun/node_modules")].filter(Boolean).join(delimiter) }
const raw = run("dafny", ["run", "--target:js", harness], root, oracleEnv)
// Only the compiled harness's canonical F rows are data; verifier diagnostics are not rows.
const oracle = [identity, ...raw.split(/\r?\n/).filter((line) => /^F\d+\|/.test(line))].join("\n")
writeFileSync(join(dir, "oracle.txt"), oracle)
const stem = "src/sdk/__tests__/task-work-ledger.twl-tac01-c4.correspondence.collector"
const tests = [stem + ".c4.test.ts", stem + "-ownership.c4.test.ts", stem + "-ledger.c4.test.ts"]
const log = run("bun", ["x", "--no-install", "vitest", "run", ...tests], join(root, "apps/vscode"), { ...process.env, TWL_TAC01_STREAM_DIR: dir })
writeFileSync(join(dir, "producer.log"), log)
const prod = []
for (const name of ["production-stream.txt", "production-stream-extended.txt", "production-stream-ledger.txt"]) {
	const lines = readFileSync(join(dir, name), "utf8").trim().split(/\r?\n/)
	if (lines.shift() !== identity) throw new Error(`PRODUCER_SUBJECT_MISMATCH:${name}`)
	prod.push(...lines)
}
const production = [identity, ...prod].join("\n")
writeFileSync(join(dir, "producer.txt"), production)
const clean = compare(oracle, production)
if (clean.length) throw new Error(`CORRESPONDENCE_MISMATCH:${clean.join(",")}; streams=${dir}`)
const o = oracle.split("\n"), p = production.split("\n")
const stale = identity.replace(/model=[a-f0-9]{64}/, `model=${"0".repeat(64)}`)
const corrupt = (rows) => [rows[0], rows[1] + "X", ...rows.slice(2)].join("\n")
const controls = [
	["oracle omitted", o.slice(0, -1).join("\n"), production, "ORACLE_MISSING_CASE"],
	["producer omitted", oracle, p.slice(0, -1).join("\n"), "PRODUCER_MISSING_CASE"],
	["oracle duplicate", [...o, o[1]].join("\n"), production, "ORACLE_DUPLICATE_CASE"],
	["producer duplicate", oracle, [...p, p[1]].join("\n"), "PRODUCER_DUPLICATE_CASE"],
	["oracle extra", [...o, "F99|foreign|true"].join("\n"), production, "ORACLE_EXTRA_CASE"],
	["producer extra", oracle, [...p, "F99|foreign|true"].join("\n"), "PRODUCER_EXTRA_CASE"],
	["oracle empty", "", production, "ORACLE_SUBJECT_MISMATCH"],
	["producer empty", oracle, "", "PRODUCER_SUBJECT_MISMATCH"],
	["stale oracle", [stale, ...o.slice(1)].join("\n"), production, "ORACLE_SUBJECT_MISMATCH"],
	["stale producer", oracle, [stale, ...p.slice(1)].join("\n"), "PRODUCER_SUBJECT_MISMATCH"],
	["wrong value oracle", corrupt(o), production, "VALUE_MISMATCH"],
	["wrong value producer", oracle, corrupt(p), "VALUE_MISMATCH"],
]
for (const [name, a, b, expected] of controls) {
	if (!compare(a, b).includes(expected)) throw new Error(`CONTROL_SURVIVED:${name}`)
}
console.log(`CORRESPONDENCE_OK rows=${ids.size} controls=${controls.length} streams=${dir}`)
