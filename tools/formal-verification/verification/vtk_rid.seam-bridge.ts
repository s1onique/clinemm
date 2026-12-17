// ACT-CLINEMM-VTK-RID-C4-C1 — REAL SEAM BRIDGE EVALUATION + OPT-IN FAILURE CAPTURE.
//
// The canonical correspondence gate executes the three incumbent production-seam
// suites (CP06/CP09 codec-host-runtime, CP07 retention-compaction, CP09
// observer-attempt identity) and decides each one from the child's exit status
// AND the vitest summary counts. Before C4-C1 only a 300-character tail of the
// merged stdout+stderr was retained, so a canonical failure could not be
// attributed to a predicate.
//
// This module is the ONE place that (a) evaluates a seam suite from its raw
// subprocess result and (b) writes opt-in failure-capture evidence. It is
// purely additive: when the capture environment variable is absent/empty no
// files are written and the evaluation result is byte-identical to the inline
// predicate it replaces.
//
// Capture is opt-in via `VTK_FAILURE_CAPTURE_DIR` (absolute path). Files are
// written with mode 0600 inside directories created with mode 0700. Capture
// failures NEVER change a verdict: a write error is reported to stderr and the
// evaluation result is returned unchanged.

import { chmodSync, mkdirSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { stripVTControlCharacters } from "node:util"

/** Opt-in capture destination env var. Absent/empty => capture disabled. */
export const VTK_FAILURE_CAPTURE_ENV = "VTK_FAILURE_CAPTURE_DIR"

/** Non-secret environment allowlist (command/host context capture only). */
export const CAPTURE_ENV_ALLOWLIST: readonly string[] = [
	"CI",
	"NO_COLOR",
	"FORCE_COLOR",
	"CLICOLOR",
	"CLICOLOR_FORCE",
	"COLORTERM",
	"TERM",
	"GITHUB_ACTIONS",
	"PATH",
	"NODE_PATH",
	"SHELL",
	"LANG",
	"LC_ALL",
	"TMPDIR",
	"VTK_FAILURE_CAPTURE_DIR",
	"RID_RUN_OUT",
	"RID_EVIDENCE_OUT",
]

/** The raw observation of one seam-suite child process. */
export interface SeamBridgeRun {
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	/** Merged stream — the EXACT text the incumbent predicate consumes. */
	readonly out: string
	readonly stdout: string
	readonly stderr: string
}

/** The structured evaluation of one seam suite. */
export interface SeamBridgeResult {
	readonly id: string
	readonly ok: boolean
	readonly status: number | null
	readonly signal: string | null
	readonly error: string | null
	readonly expected: {
		readonly filesPassed: number | null
		readonly filesTotal: number | null
		readonly testsPassed: number | null
		readonly testsTotal: number | null
	}
	readonly regex: { readonly files: boolean; readonly tests: boolean }
	readonly predicate: {
		readonly statusZero: boolean
		readonly filesComplete: boolean
		readonly testsComplete: boolean
	}
	readonly summary: string
	/** The exact failure entry the receipt records (null when ok). */
	readonly failure: string | null
}

/**
 * Evaluate one seam suite. The acceptance predicate is IDENTICAL to the
 * incumbent inline one: exit status 0, both vitest summary regexes matched,
 * and passed == total for files AND tests.
 */
export function evaluateSeamBridge(id: string, res: SeamBridgeRun): SeamBridgeResult {
	// ACT-CLINEMM-VTK-RID-C4-C2 — ANSI-INVARIANT SUMMARY PARSING.
	// Vitest may colorize its summary (e.g. `\u001b[1m\u001b[32m5 passed\u001b[39m`),
	// which the incumbent regexes cannot see. Normalize a LOCAL parser view of
	// the merged stream ONCE (Node util.stripVTControlCharacters) so presentation
	// no longer changes the verdict. The raw `res.out` (and streams) are retained
	// untouched for diagnostics; only this local view drives the two regexes.
	const parserView = stripVTControlCharacters(res.out)
	const filesMatch = /Test Files\s+(\d+)\s+passed\s+\((\d+)\)/.exec(parserView)
	const testsMatch = /Tests\s+(\d+)\s+passed\s+\((\d+)\)/.exec(parserView)
	const statusZero = res.status === 0
	const filesComplete = filesMatch !== null && filesMatch[1] === filesMatch[2]
	const testsComplete = testsMatch !== null && testsMatch[1] === testsMatch[2]
	const ok = statusZero && filesComplete && testsComplete
	const summary = `${id}=exit:${res.status},files:${filesMatch?.[1] ?? "?"}/${filesMatch?.[2] ?? "?"},tests:${testsMatch?.[1] ?? "?"}/${testsMatch?.[2] ?? "?"}`
	const failure = ok ? null : `SEAM BRIDGE ${id}: ${summary} tail=${res.out.trim().slice(-300)}`
	return {
		id,
		ok,
		status: res.status,
		signal: res.signal,
		error: res.error,
		expected: {
			filesPassed: filesMatch ? Number(filesMatch[1]) : null,
			filesTotal: filesMatch ? Number(filesMatch[2]) : null,
			testsPassed: testsMatch ? Number(testsMatch[1]) : null,
			testsTotal: testsMatch ? Number(testsMatch[2]) : null,
		},
		regex: { files: filesMatch !== null, tests: testsMatch !== null },
		predicate: { statusZero, filesComplete, testsComplete },
		summary,
		failure,
	}
}

/** Resolve the opt-in capture directory, or null when capture is disabled. */
export function failureCaptureDir(): string | null {
	const raw = (process.env[VTK_FAILURE_CAPTURE_ENV] ?? "").trim()
	if (raw.length === 0) return null
	return resolve(raw)
}

/** Allowlisted, non-secret environment snapshot (never a full env dump). */
export function allowlistedEnvironment(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
	const out: Record<string, string> = {}
	for (const key of CAPTURE_ENV_ALLOWLIST) {
		const value = env[key]
		if (typeof value === "string") out[key] = value
	}
	return out
}

/**
 * Write one capture file (mode 0600, parent dir 0700). NEVER throws and NEVER
 * changes a qualification decision on failure — it only reports to stderr.
 * Returns true when the bytes were written.
 */
export function writeCaptureFile(dir: string, relativePath: string, content: string): boolean {
	try {
		const target = join(dir, relativePath)
		mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
		writeFileSync(target, content, { encoding: "utf8", mode: 0o600 })
		try {
			chmodSync(target, 0o600)
		} catch {
			// Permission tightening is best-effort; the bytes are still captured.
		}
		return true
	} catch (error) {
		console.error(`WARNING: failure capture write failed (${relativePath}): ${String(error)}`)
		return false
	}
}

/** Non-secret execution context relevant to reporter/color/CI behaviour. */
export function captureContext(extra: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		execPath: process.execPath,
		version: process.version,
		platform: process.platform,
		arch: process.arch,
		argv: process.argv,
		cwd: process.cwd(),
		stdoutIsTTY: Boolean(process.stdout.isTTY),
		stderrIsTTY: Boolean(process.stderr.isTTY),
		pid: process.pid,
		env: allowlistedEnvironment(),
		...extra,
	}
}
