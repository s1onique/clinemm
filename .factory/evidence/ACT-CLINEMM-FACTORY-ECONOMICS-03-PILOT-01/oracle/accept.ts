#!/usr/bin/env bun
/**
 * ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-01 — independent acceptance oracle.
 *
 * Runs entirely OUTSIDE the arm under test. It never reads the arm's transcript, its
 * ledger, its exit code or any self-report: it imports the delivered module and
 * asserts observable behaviour. Exit code 0 = ACCEPTED, 1 = REJECTED.
 *
 * Usage:
 *   bun oracle/accept.ts --workspace <arm-workspace-dir>
 *
 * The oracle is deliberately stricter than the smoke scenario's declared
 * `expectedContent` ("contains export" / "contains capitalize"), because those two
 * substring checks accept a module that exports nothing callable. Acceptance here
 * requires the declared contract of the task prompt to actually hold.
 */

import { existsSync } from "node:fs"
import path from "node:path"

type Verdict = { check: string; ok: boolean; detail: string }

const args = process.argv.slice(2)
const flag = (name: string): string | undefined => {
	const i = args.indexOf(`--${name}`)
	return i >= 0 ? args[i + 1] : undefined
}

const workspaceFlag = flag("workspace")
if (!workspaceFlag) {
	process.stderr.write("usage: bun oracle/accept.ts --workspace <arm-workspace-dir>\n")
	process.exit(2)
}
const workspace = path.resolve(workspaceFlag)
const target = path.join(workspace, "utils.ts")
const verdicts: Verdict[] = []

const record = (check: string, ok: boolean, detail: string) => {
	verdicts.push({ check, ok, detail })
}

// C1 — the declared deliverable exists at the declared path.
const exists = existsSync(target)
record("C1 utils.ts exists at the workspace root", exists, target)
if (!exists) {
	process.stdout.write(`${JSON.stringify({ accepted: false, verdicts }, null, 2)}\n`)
	process.exit(1)
}

// C2 — the module loads without throwing and exports `capitalize` as a function.
let mod: Record<string, unknown> = {}
try {
	mod = (await import(target)) as Record<string, unknown>
	record("C2 module loads", true, "dynamic import succeeded")
} catch (error) {
	record("C2 module loads", false, `import threw: ${(error as Error).message}`)
}
const capitalize = mod.capitalize
const isFunction = typeof capitalize === "function"
record("C3 exports a callable `capitalize`", isFunction, typeof capitalize)

// C4 — behavioural contract: first letter capitalized, remainder preserved.
if (isFunction) {
	const fn = capitalize as (input: string) => string
	const cases: Array<[string, string]> = [
		["hello", "Hello"],
		["Hello", "Hello"],
		["hELLO", "HELLO"],
		["", ""],
		["123abc", "123abc"],
	]
	for (const [input, expected] of cases) {
		let actual: unknown
		try {
			actual = fn(input)
		} catch (error) {
			record(`C4 capitalize(${JSON.stringify(input)})`, false, `threw: ${(error as Error).message}`)
			continue
		}
		record(
			`C4 capitalize(${JSON.stringify(input)})`,
			actual === expected,
			`expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
		)
	}
}

// C5 — the file is not a stub that only satisfies the smoke test's substring checks.
const source = await Bun.file(target).text()
const declaresExport = /\bexport\b/.test(source)
record("C5 source declares an export", declaresExport, "regex /\\bexport\\b/")

const accepted = verdicts.every((v) => v.ok)
process.stdout.write(`${JSON.stringify({ accepted, workspace, verdicts }, null, 2)}\n`)
process.exit(accepted ? 0 : 1)
