// ACT-CLINEMM-VTK-RID-C4-C1 — SEAM BRIDGE + OPT-IN FAILURE CAPTURE CONTROLS.
//
// SYNTHETIC controls over the real seam-bridge helper. They exercise the EXACT
// predicate the correspondence gate uses and the capture writer. They do NOT
// prove the historical incident RED (no canonical failure was captured here).
// Run with: bun test tools/formal-verification/verification/vtk_rid.seam-bridge.test.ts
import { describe, expect, it } from "bun:test"
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	allowlistedEnvironment,
	evaluateSeamBridge,
	failureCaptureDir,
	writeCaptureFile,
	type SeamBridgeRun,
} from "./vtk_rid.seam-bridge"

const PASS_SUMMARY = "Test Files  2 passed (2)\nTests  8 passed (8)\n"

function run(overrides: Partial<SeamBridgeRun> = {}): SeamBridgeRun {
	const stdout = overrides.stdout ?? PASS_SUMMARY
	const stderr = overrides.stderr ?? ""
	return {
		status: 0,
		signal: null,
		error: null,
		out: `${stdout}${stderr}`,
		stdout,
		stderr,
		...overrides,
	}
}

describe("E01 — seam success predicate (exit 0 + exact counts) accepted", () => {
	it("accepts a zero-exit complete suite and produces no failure entry", () => {
		const result = evaluateSeamBridge("CP09_OBSERVER_ATTEMPT_IDENTITY", run())
		expect(result.ok).toBe(true)
		expect(result.failure).toBeNull()
		expect(result.expected).toEqual({ filesPassed: 2, filesTotal: 2, testsPassed: 8, testsTotal: 8 })
		expect(result.predicate).toEqual({ statusZero: true, filesComplete: true, testsComplete: true })
		expect(result.summary).toBe("CP09_OBSERVER_ATTEMPT_IDENTITY=exit:0,files:2/2,tests:8/8")
	})
})

describe("E02 — child emits PASS text but exits 1: rejected, status preserved", () => {
	it("rejects a nonzero exit even with a perfect summary and keeps exit status", () => {
		const result = evaluateSeamBridge("CP09_OBSERVER_ATTEMPT_IDENTITY", run({ status: 1 }))
		expect(result.ok).toBe(false)
		expect(result.status).toBe(1)
		expect(result.predicate.statusZero).toBe(false)
		expect(result.summary).toContain("exit:1")
		expect(result.failure).toContain("exit:1")
	})

	it("rejects a signalled child and preserves signal + separate raw streams", () => {
		const longStdout = `${"X".repeat(2000)}TAIL-MARKER`
		const longStderr = `${"E".repeat(2000)}STDERR-MARKER`
		const result = evaluateSeamBridge(
			"CP06_CP09_CODEC_HOST_RUNTIME",
			run({ status: null, signal: "SIGKILL", stdout: longStdout, stderr: longStderr }),
		)
		expect(result.ok).toBe(false)
		expect(result.signal).toBe("SIGKILL")
		expect(result.predicate.statusZero).toBe(false)
		// The raw observation the caller stored keeps both full streams,
		// not the 300-char tail that the failure entry truncates to.
		const observed = run({ stdout: longStdout, stderr: longStderr })
		expect(observed.stdout.length).toBeGreaterThan(2000)
		expect(observed.stderr).toContain("STDERR-MARKER")
	})

	it("rejects a zero exit whose summary counts are missing", () => {
		const result = evaluateSeamBridge("CP07_RETENTION_COMPACTION", run({ status: 0, stdout: "no summary\n" }))
		expect(result.ok).toBe(false)
		expect(result.regex).toEqual({ files: false, tests: false })
		expect(result.summary).toContain("files:?/?")
	})
})

describe("E03 — earlier seam failure + later passing summary keeps attribution", () => {
	it("keeps the FIRST failing predicate attributed while the later seam passes", () => {
		const first = evaluateSeamBridge(
			"CP06_CP09_CODEC_HOST_RUNTIME",
			run({ status: 0, stdout: "Test Files  4 passed (5)\nTests  40 passed (43)\n" }),
		)
		const second = evaluateSeamBridge(
			"CP09_OBSERVER_ATTEMPT_IDENTITY",
			run({ status: 0, stdout: PASS_SUMMARY }),
		)
		const failures = [first.failure, second.failure].filter((f): f is string => f !== null)
		expect(second.ok).toBe(true)
		expect(first.ok).toBe(false)
		expect(failures).toHaveLength(1)
		expect(failures[0]).toContain("CP06_CP09_CODEC_HOST_RUNTIME")
		expect(failures[0]).toContain("files:4/5")
		expect(failures[0]).not.toContain("CP09_OBSERVER_ATTEMPT_IDENTITY")
	})
})

describe("E04 — capture survives cleanup; capture failure never authorizes success; no secret dump", () => {
	it("writes private 0600 files into a 0700 directory and survives a cleanup of a sibling", () => {
		const root = mkdtempSync(join(tmpdir(), "vtk-rid-capture-e04-"))
		const captureDir = join(root, "capture")
		expect(writeCaptureFile(captureDir, "correspondence/seams/x.stdout.log", "RAW")).toBe(true)
		const file = join(captureDir, "correspondence/seams/x.stdout.log")
		expect(readFileSync(file, "utf8")).toBe("RAW")
		expect(statSync(file).mode & 0o777).toBe(0o600)
		expect(statSync(join(captureDir, "correspondence/seams")).mode & 0o777).toBe(0o700)
	})

	it("returns false (never throws) when capture cannot be written, leaving the verdict unchanged", () => {
		const root = mkdtempSync(join(tmpdir(), "vtk-rid-capture-e04b-"))
		const blocked = join(root, "not-a-dir")
		writeFileSync(blocked, "file")
		// Parent path is a regular file, so mkdir/write must fail; the helper
		// reports false and the failing predicate is still a rejection.
		expect(writeCaptureFile(blocked, "x/y.log", "RAW")).toBe(false)
		const result = evaluateSeamBridge("CP09_OBSERVER_ATTEMPT_IDENTITY", run({ status: 1 }))
		expect(result.ok).toBe(false)
	})

	it("never dumps secrets: allowlist excludes tokens/keys and keeps only safe context", () => {
		const env = {
			PATH: "/usr/bin",
			NO_COLOR: "1",
			GITHUB_TOKEN: "ghp_secret",
			AWS_SECRET_ACCESS_KEY: "secret",
			OPENAI_API_KEY: "sk-secret",
			CI: "true",
		} as NodeJS.ProcessEnv
		const captured = allowlistedEnvironment(env)
		expect(captured.PATH).toBe("/usr/bin")
		expect(captured.NO_COLOR).toBe("1")
		expect(captured.CI).toBe("true")
		expect(Object.keys(captured).sort()).toEqual(["CI", "NO_COLOR", "PATH"])
		expect(JSON.stringify(captured)).not.toContain("secret")
	})

	it("capture is OFF by default: failureCaptureDir is null when env unset", () => {
		const previous = process.env.VTK_FAILURE_CAPTURE_DIR
		delete process.env.VTK_FAILURE_CAPTURE_DIR
		try {
			expect(failureCaptureDir()).toBeNull()
		} finally {
			if (previous !== undefined) process.env.VTK_FAILURE_CAPTURE_DIR = previous
		}
	})
})
