/**
 * ACT-CLINEMM-ALM-05-C10 — W1d observation-producer / observation-derived
 * verdict controls (C9-P0-04).
 *
 * Every control drives the REAL producer and the REAL correspondence witness as
 * child processes; nothing here mints a comparison or edits a comparator.
 */
import { describe, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const REPO = process.cwd()
const PRODUCER = "tools/formal-verification/verification/alm05.observation.producer.ts"
const WITNESS = "tools/formal-verification/verification/alm05.correspondence.witness.ts"

function run(script: string, args: readonly string[]): { status: number | null; stderr: string } {
	const child = spawnSync(process.execPath, [script, ...args], {
		cwd: REPO,
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	})
	return { status: child.status, stderr: child.stderr ?? "" }
}

function freshRoot(): string {
	return mkdtempSync(join(tmpdir(), "alm05-w1d-"))
}

describe("ALM-05 C10 W1d — observation producer and observation-derived verdicts", () => {
	test("the producer refuses to REUSE an invocation root that already holds observations.jsonl", () => {
		const root = freshRoot()
		writeFileSync(join(root, "observations.jsonl"), "{}\n", "utf8")
		const result = run(PRODUCER, ["--invocation-root", root, "--run-id", "reuse-probe"])
		expect(result.status).toBe(2)
		expect(result.stderr).toContain("refusing to reuse")
	})

	test("the producer refuses missing required arguments (no implicit invocation root)", () => {
		const missing = run(PRODUCER, ["--run-id", "no-root"])
		expect(missing.status).toBe(2)
		expect(missing.stderr).toContain("usage:")
		const noRun = run(PRODUCER, ["--invocation-root", freshRoot()])
		expect(noRun.status).toBe(2)
	})

	test("the witness refuses when the producer produced NO observation artifact", () => {
		const root = freshRoot()
		writeFileSync(join(root, "oracle.stdout.log"), "", "utf8")
		writeFileSync(join(root, "oracle.exit"), "0\n", "utf8")
		const result = run(WITNESS, ["--invocation-root", root, "--run-id", "missing-observations"])
		expect(result.status).toBe(1)
		expect(result.stderr).toContain("missing input")
	})

	test("the witness refuses when the oracle artifact is missing even with observations present", () => {
		const root = freshRoot()
		writeFileSync(join(root, "observations.jsonl"), "{}\n", "utf8")
		const result = run(WITNESS, ["--invocation-root", root, "--run-id", "missing-oracle"])
		expect(result.status).toBe(1)
		expect(result.stderr).toContain("missing input")
	})

	test("the witness refuses an observation artifact from a DIFFERENT run (stale run binding)", () => {
		const root = freshRoot()
		mkdirSync(root, { recursive: true })
		writeFileSync(join(root, "oracle.stdout.log"), "", "utf8")
		writeFileSync(join(root, "oracle.exit"), "0\n", "utf8")
		writeFileSync(
			join(root, "observations.jsonl"),
			`${JSON.stringify({
				arm: "R",
				key: "Q01",
				value: "refused",
				provenance: { sourceDigest: "deadbeef", runId: "OTHER-RUN", witnessId: "w", occurrence: "R:Q01" },
			})}\n`,
			"utf8",
		)
		const result = run(WITNESS, ["--invocation-root", root, "--run-id", "this-run"])
		expect(result.status).toBe(1)
	})
})
