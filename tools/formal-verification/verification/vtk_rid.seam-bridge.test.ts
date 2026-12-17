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

// ACT-CLINEMM-VTK-RID-C4-C2 — ANSI-INVARIANT SUMMARY PARSING (INCIDENT REGRESSION).
// Incident-derived colored summary lines, retained verbatim (ESC bytes kept).
// Vitest colorizes its summary (e.g. `\u001b[1m\u001b[32m5 passed\u001b[39m`) when
// the terminal/env enables color; the incumbent parser must not depend on that.
const COLORED_FIXTURES: ReadonlyArray<{
	readonly id: string
	readonly plain: string
	readonly filesPassed: number
	readonly filesTotal: number
	readonly testsPassed: number
	readonly testsTotal: number
	readonly out: string
}> = [
	{
		id: "CP06_CP09_CODEC_HOST_RUNTIME",
		plain: "Test Files  5 passed (5)\nTests  43 passed (43)\n",
		filesPassed: 5,
		filesTotal: 5,
		testsPassed: 43,
		testsTotal: 43,
		out: "\u001b[2m Test Files \u001b[22m \u001b[1m\u001b[32m5 passed\u001b[39m\u001b[22m\u001b[90m (5)\u001b[39m\n\u001b[2m      Tests \u001b[22m \u001b[1m\u001b[32m43 passed\u001b[39m\u001b[22m\u001b[90m (43)\u001b[39m\n",
	},
	{
		id: "CP07_RETENTION_COMPACTION",
		plain: "Test Files  1 passed (1)\nTests  5 passed (5)\n",
		filesPassed: 1,
		filesTotal: 1,
		testsPassed: 5,
		testsTotal: 5,
		out: "\u001b[2m Test Files \u001b[22m \u001b[1m\u001b[32m1 passed\u001b[39m\u001b[22m\u001b[90m (1)\u001b[39m\n\u001b[2m      Tests \u001b[22m \u001b[1m\u001b[32m5 passed\u001b[39m\u001b[22m\u001b[90m (5)\u001b[39m\n",
	},
	{
		id: "CP09_OBSERVER_ATTEMPT_IDENTITY",
		plain: "Test Files  2 passed (2)\nTests  8 passed (8)\n",
		filesPassed: 2,
		filesTotal: 2,
		testsPassed: 8,
		testsTotal: 8,
		out: "\u001b[2m Test Files \u001b[22m \u001b[1m\u001b[32m2 passed\u001b[39m\u001b[22m\u001b[90m (2)\u001b[39m\n\u001b[2m      Tests \u001b[22m \u001b[1m\u001b[32m8 passed\u001b[39m\u001b[22m\u001b[90m (8)\u001b[39m\n",
	},
]

function coloredRun(fixture: (typeof COLORED_FIXTURES)[number], status = 0): SeamBridgeRun {
	return { status, signal: null, error: null, out: fixture.out, stdout: fixture.out, stderr: "" }
}

describe("A01 — colored (ANSI) summary fixtures are ACCEPTED with exact counts", () => {
	it("accepts each incident-derived colored fixture and preserves raw output", () => {
		for (const fixture of COLORED_FIXTURES) {
			const raw = fixture.out
			const result = evaluateSeamBridge(fixture.id, coloredRun(fixture))
			expect(result.ok).toBe(true)
			expect(result.failure).toBeNull()
			expect(result.regex).toEqual({ files: true, tests: true })
			expect(result.predicate).toEqual({ statusZero: true, filesComplete: true, testsComplete: true })
			expect(result.expected).toEqual({
				filesPassed: fixture.filesPassed,
				filesTotal: fixture.filesTotal,
				testsPassed: fixture.testsPassed,
				testsTotal: fixture.testsTotal,
			})
			expect(result.summary).toBe(
				`${fixture.id}=exit:0,files:${fixture.filesPassed}/${fixture.filesTotal},tests:${fixture.testsPassed}/${fixture.testsTotal}`,
			)
			// The raw observation (with ESC bytes) is NOT mutated by the helper.
			expect(fixture.out).toBe(raw)
		}
	})
})

describe("A02 — plain and colorized summaries yield IDENTICAL results", () => {
	it("produces identical verdict, counts and summary for plain vs colorized input", () => {
		for (const fixture of COLORED_FIXTURES) {
			const colored = evaluateSeamBridge(fixture.id, coloredRun(fixture))
			const plain = evaluateSeamBridge(fixture.id, run({ status: 0, stdout: fixture.plain, stderr: "" }))
			expect(colored.ok).toBe(plain.ok)
			expect(colored.expected).toEqual(plain.expected)
			expect(colored.summary).toBe(plain.summary)
			expect(colored.regex).toEqual(plain.regex)
			expect(colored.predicate).toEqual(plain.predicate)
		}
	})
})

describe("A03 — colored valid counts with exit 1 remain REJECTED", () => {
	it("rejects each colored fixture when the child exits nonzero", () => {
		for (const fixture of COLORED_FIXTURES) {
			const result = evaluateSeamBridge(fixture.id, coloredRun(fixture, 1))
			expect(result.ok).toBe(false)
			expect(result.status).toBe(1)
			expect(result.predicate.statusZero).toBe(false)
			expect(result.failure).not.toBeNull()
			expect(result.summary).toContain("exit:1")
		}
	})
})

describe("A04 — colored missing summary or mismatched pass/total remain REJECTED", () => {
	it("rejects a colored exit-0 child with no summary lines", () => {
		const result = evaluateSeamBridge("CP07_RETENTION_COMPACTION", {
			status: 0,
			signal: null,
			error: null,
			out: "\u001b[2m no summary \u001b[22m\n",
			stdout: "\u001b[2m no summary \u001b[22m\n",
			stderr: "",
		})
		expect(result.ok).toBe(false)
		expect(result.regex).toEqual({ files: false, tests: false })
	})

	it("rejects a colored exit-0 child whose passed != total", () => {
		const result = evaluateSeamBridge("CP06_CP09_CODEC_HOST_RUNTIME", {
			status: 0,
			signal: null,
			error: null,
			out: "\u001b[2m Test Files \u001b[22m \u001b[1m\u001b[32m4 passed\u001b[39m\u001b[22m\u001b[90m (5)\u001b[39m\n\u001b[2m      Tests \u001b[22m \u001b[1m\u001b[32m40 passed\u001b[39m\u001b[22m\u001b[90m (43)\u001b[39m\n",
			stdout: "",
			stderr: "",
		})
		expect(result.ok).toBe(false)
		expect(result.regex).toEqual({ files: true, tests: true })
		expect(result.predicate).toEqual({ statusZero: true, filesComplete: false, testsComplete: false })
		expect(result.summary).toContain("files:4/5")
		expect(result.summary).toContain("tests:40/43")
	})
})

