#!/usr/bin/env bun
// ACT-CLINEMM-VTK-10-02 — L2 ACTUAL-ELM PURE-DECISION WITNESS RUNNER.
//
// Development-only, ACT-local. It:
//   1. copies the pinned production Elm sources (Domain.elm / Transition.elm /
//      Codec.elm) into an ISOLATED scratch project, verifying each SHA-256
//      against the frozen VTK-10-01 pins;
//   2. applies the ONLY amendment: the `exposing` header of the SCRATCH copy of
//      Transition.elm is extended to expose the already-defined closure
//      declarations (isOpen, eligibilityRefusal, isEligible,
//      EligibilityRefusal(..)) so the pure witness can call the REAL bodies.
//      No function body, and no production file, is changed;
//   3. compiles the L2Witness.elm worker with the repository-pinned Elm 0.19.2
//      compiler (apps/vscode/elm/completion-authority/vendor/elm);
//   4. runs the compiled worker in node and prints the observed census.
//
// Usage: NODE_BIN=<node> bun vtk10.elm-eligibility.l2-witness.ts [outFile]
//        env: ELM_BIN (default: vendored 0.19.2), ELM_HOME (default ~/.elm).

import { createHash } from "node:crypto"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, "..", "..", "..")
const ELM_SRC = join(ROOT, "apps/vscode/elm/task-work-ledger/src")
const ELM_BIN = process.env.ELM_BIN ?? join(ROOT, "apps/vscode/elm/completion-authority/vendor/elm")
const ELM_HOME = process.env.ELM_HOME ?? join(process.env.HOME ?? "", ".elm")
const NODE_BIN = process.env.NODE_BIN ?? "node"
// ACT-CLINEMM-VTK-CQ-05-C6: the positional output path is the first argument
// that is NOT a flag (and not the value of `--commit`). A flag must never be
// interpreted as an output path — the candidate-rebinding invocation passes
// flags only, and must therefore write no witness file at all.
const OUT = (() => {
	const raw = process.argv.slice(2)
	for (let i = 0; i < raw.length; i++) {
		const a = raw[i]
		if (a === "--commit") {
			i++
			continue
		}
		if (a.startsWith("--")) continue
		return a
	}
	return ""
})()

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex")

const PINS: Record<string, string> = {
	"Domain.elm": "d567d748caf8d76dfc8bac9aa8ae8424927a48d7e6e82cbada6d40d13fd69b6c",
	"Transition.elm": "bf7685a6a3310973ef3e0bd2ab5b0a913df7f5ed2bb924bfc98b219ddfabd0e1",
	"Codec.elm": "c2da29dbd910eff51d35d94be300f4f03424bc59c0ce025205ed2ba50e405ed5",
}

const scratch = mkdtempSync(join(tmpdir(), "vtk10-l2-"))
mkdirSync(join(scratch, "src"), { recursive: true })

// ---------------------------------------------------------------------------
// ACT-CLINEMM-VTK-CQ-05-C6 — BOUNDED CANDIDATE SOURCE REBINDING.
//
// The legacy PINNED mode (default) is preserved byte-for-byte: every one of the
// three frozen whole-file pins must match or the witness refuses. The candidate
// mode (`--candidate-rebind --commit <40-hex commit>`) derives the EXPECTED
// digest of each file from the IMMUTABLE committed subject instead, and still
// requires the worktree bytes to equal the committed blob exactly. No pin file
// is edited and no production source is changed.
// ---------------------------------------------------------------------------
const argv = process.argv.slice(2)
const candidateRebind = argv.includes("--candidate-rebind")
function argValue(flag: string): string {
	const eq = argv.find((a) => a.startsWith(`${flag}=`))
	if (eq !== undefined) return eq.slice(flag.length + 1)
	const idx = argv.indexOf(flag)
	if (idx >= 0 && idx + 1 < argv.length && !argv[idx + 1].startsWith("--")) return argv[idx + 1]
	return ""
}
const candidateCommit = candidateRebind ? argValue("--commit") : ""

function committedSourceDigest(file: string, commit: string): string {
	const rel = `apps/vscode/elm/task-work-ledger/src/${file}`
	const r = spawnSync("git", ["cat-file", "blob", `${commit}:${rel}`], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
	if (r.status !== 0 || typeof r.stdout !== "string" || r.stdout.length === 0) {
		console.error(`L2_SOURCE_UNOBSERVABLE ${commit}:${rel}`)
		process.exit(1)
	}
	return r.stdout
}

const EXPECTED_BY_FILE: Record<string, string> = { ...PINS }
if (candidateRebind) {
	if (!/^[0-9a-f]{40}$/.test(candidateCommit)) {
		console.error(`L2_CANDIDATE_SUBJECT_INVALID ${candidateCommit}`)
		process.exit(1)
	}
	for (const file of Object.keys(EXPECTED_BY_FILE)) {
		EXPECTED_BY_FILE[file] = sha256(committedSourceDigest(file, candidateCommit))
	}
}

console.log(`L2_SCRATCH=${scratch}`)
console.log(candidateRebind ? `L2_MODE=CANDIDATE_REBIND commit=${candidateCommit}` : "L2_MODE=FROZEN_PINS")
console.log("L2_SOURCE_PINS:")
for (const [file, pin] of Object.entries(EXPECTED_BY_FILE)) {
	const text = readFileSync(join(ELM_SRC, file), "utf8")
	const actual = sha256(text)
	if (actual !== pin) {
		console.error(`L2_SOURCE_PIN_MISMATCH ${file} ${actual} != ${pin}`)
		process.exit(1)
	}
	console.log(`  ${file} ${actual}`)
	writeFileSync(join(scratch, "src", file), text, "utf8")
}

// ---- the ONLY amendment: scratch Transition.elm exposing header ----
const transition = readFileSync(join(scratch, "src", "Transition.elm"), "utf8")
const HEADER_END = "\n    )\n"
const endIdx = transition.indexOf(HEADER_END)
if (endIdx < 0 || !transition.startsWith("module Transition exposing\n")) {
	console.error("L2_HEADER_SHAPE_UNEXPECTED")
	process.exit(1)
}
const beforeHeader = transition.slice(0, endIdx)
const afterHeader = transition.slice(endIdx + HEADER_END.length)
const amendedHeader = `${beforeHeader}
    -- ACT-CLINEMM-VTK-10-02 L2 witness adapter (test-only): expose the closure
    -- declarations that are already defined above; NO other change.
    , isOpen
    , eligibilityRefusal
    , isEligible
    , EligibilityRefusal(..)
    )
`
const patched = amendedHeader + afterHeader
if (!patched.endsWith(afterHeader)) {
	console.error("L2_PATCH_INVARIANT_BROKEN")
	process.exit(1)
}
writeFileSync(join(scratch, "src", "Transition.elm"), patched, "utf8")
console.log("L2_TRANSITION_HEADER_ORIGINAL:")
for (const line of (beforeHeader + HEADER_END).split("\n")) console.log(`  | ${line}`)
console.log("L2_TRANSITION_HEADER_AMENDED:")
for (const line of amendedHeader.split("\n")) console.log(`  | ${line}`)
console.log(`L2_TRANSITION_BODY_SHA256_UNCHANGED=${sha256(afterHeader)}`)
console.log(`L2_TRANSITION_PATCHED_SHA256=${sha256(patched)}`)

// ---- scratch elm.json (same dependency versions as the production project) ----
const elmJson = {
	type: "application",
	"source-directories": ["src"],
	"elm-version": "0.19.2",
	dependencies: {
		direct: { "elm/core": "1.0.5", "elm/json": "1.1.4", "elm/random": "1.0.0", "elm/time": "1.0.0" },
		indirect: {},
	},
	"test-dependencies": { direct: {}, indirect: {} },
}
writeFileSync(join(scratch, "elm.json"), `${JSON.stringify(elmJson, null, 2)}\n`, "utf8")

// ---- the witness module (development-only, kept beside this runner) ----
const witnessSource = readFileSync(join(HERE, "vtk10.elm-witness.L2Witness.elm"), "utf8")
writeFileSync(join(scratch, "src", "L2Witness.elm"), witnessSource, "utf8")
console.log(`L2_WITNESS_SHA256=${sha256(witnessSource)}`)

// ---- compile with the repository-pinned Elm 0.19.2 ----
const version = spawnSync(ELM_BIN, ["--version"], { encoding: "utf8" })
if (version.status !== 0 || version.stdout.trim() !== "0.19.2") {
	console.error(`L2_ELM_COMPILER_REJECTED status=${version.status} version=${version.stdout.trim()} err=${version.stderr}`)
	process.exit(1)
}
const compiled = spawnSync(ELM_BIN, ["make", "src/L2Witness.elm", `--output=${join(scratch, "witness.js")}`], {
	cwd: scratch,
	encoding: "utf8",
	env: { ...process.env, ELM_HOME },
})
console.log(`L2_ELM_BIN=${ELM_BIN}`)
console.log(`L2_ELM_VERSION=${version.stdout.trim()}`)
console.log(`L2_ELM_MAKE_EXIT=${compiled.status}`)
if (compiled.status !== 0) {
	console.error(compiled.stdout)
	console.error(compiled.stderr)
	process.exit(1)
}
const witnessJs = readFileSync(join(scratch, "witness.js"))
console.log(`L2_WITNESS_JS_SHA256=${createHash("sha256").update(witnessJs).digest("hex")}`)

// ---- node driver (same sandboxed-namespace loading convention as smoke-test.mjs) ----
const driver = `import fs from "node:fs"
const code = fs.readFileSync(${JSON.stringify(join(scratch, "witness.js"))}, "utf8")
const namespace = {}
const evaluator = new Function("scope", code + "; return this;")
evaluator.call(namespace, namespace)
const Elm = namespace.Elm
if (!Elm?.L2Witness || typeof Elm.L2Witness.init !== "function") {
	console.error("L2_WITNESS_INIT_MISSING")
	process.exit(2)
}
const app = Elm.L2Witness.init()
app.ports.out.subscribe((text) => { process.stdout.write(text + "\\n") })
`
writeFileSync(join(scratch, "driver.mjs"), driver, "utf8")

const run = spawnSync(NODE_BIN, [join(scratch, "driver.mjs")], { encoding: "utf8" })
if (run.status !== 0) {
	console.error(`L2_NODE_EXIT=${run.status}`)
	console.error(run.stderr)
	process.exit(1)
}
if (OUT !== "") writeFileSync(OUT, run.stdout, "utf8")
console.log(`L2_NODE_EXIT=${run.status}`)
process.stdout.write(run.stdout)
