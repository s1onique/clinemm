/**
 * ACT-CLINEMM-LRI-01-C1-C4 — T1 ABNORMAL TRANSPORT OWNERSHIP DISCRIMINATOR.
 *
 * Runs ONE bounded disposable child (`control-seam.fleet-lri01-c1-c4-t1-child.fixture.ts`,
 * bundled with `bun build --target=node --format=cjs`) under:
 *
 *   1. the repository's BUN test runtime (`~/.bun/bin/bun`), and
 *   2. the installed EXTENSION-HOST runtime: the Visual Studio Code Electron
 *      binary run as Node (`ELECTRON_RUN_AS_NODE=1`).
 *
 * The child drives the REAL production `ControlSeamServer` start/dispose on a
 * disposable private root, substitutes the derived parent deterministically
 * (as in O2) so disposal takes the abnormal branch
 * (`settleListenerWithoutPathnameUnlink`: private `_handle.fd` -> closeSync ->
 * server.unref()), and measures the RUNTIME OWNERSHIP of that numeric
 * descriptor: native fd state, runtime handle/ref state, deterministic
 * descriptor reuse with a disposable sentinel, subsequent event-loop work and
 * an independent new listener.
 *
 * REAL_PROC        — a real disposable child under two real runtimes.
 * REAL_TRANSPORT   — a real AF_UNIX listener bound by the production server.
 * REAL_PRODUCTION_SEAM — the real `ControlSeamServer` disposal path.
 * SYNTHETIC_REAL   — disposable private roots and synthetic sentinels only.
 * NOT EXECUTED HERE — the installed VS Code EXTENSION HOST GUI; this is the
 *                    installed Electron binary run as Node, NOT a live host.
 */

import { execFileSync, spawnSync } from "node:child_process"
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { join, resolve } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

const disposables: string[] = []
afterEach(() => {
	for (const path of disposables.splice(0)) {
		try {
			rmSync(path, { recursive: true, force: true })
		} catch {
			// A leftover disposable fixture is inert.
		}
	}
})

const BUN_BIN = join(process.env.HOME ?? "", ".bun/bin/bun")
/** The installed Visual Studio Code Electron binary (also its `Electron` symlink). */
const HOST_ELECTRON_BIN = "/Applications/Visual Studio Code.app/Contents/MacOS/Code"
const CHILD_FIXTURE = join(__dirname, "control-seam.fleet-lri01-c1-c4-t1-child.fixture.ts")
const APP_ROOT = resolve(__dirname, "../../..")

interface ProbeStep {
	readonly step: string
	readonly [key: string]: unknown
}

interface ProbeReport {
	readonly runtime: {
		readonly execPath: string
		readonly platform: string
		readonly arch: string
		readonly node?: string
		readonly bun?: string | null
		readonly electron?: string | null
	}
	readonly steps: ProbeStep[]
	readonly uncaught: string[]
	readonly unhandled: string[]
}

function step(report: ProbeReport, name: string): ProbeStep {
	const found = report.steps.find((entry) => entry.step === name)
	if (!found) {
		throw new Error(`the T1 probe did not record the "${name}" step`)
	}
	return found
}

function makeDisposable(tag: string): string {
	const dir = mkdtempSync(join("/tmp", `lri01c1c4-t1-${tag}-`))
	disposables.push(dir)
	chmodSync(dir, 0o700)
	return dir
}

function buildBundle(): string {
	const dir = makeDisposable("bundle")
	const outfile = join(dir, "t1-child.cjs")
	execFileSync(BUN_BIN, ["build", CHILD_FIXTURE, "--target=node", "--format=cjs", "--outfile", outfile], {
		cwd: APP_ROOT,
		stdio: "ignore",
	})
	return outfile
}

function runProbe(
	bundlePath: string,
	kind: "bun" | "electron",
): { readonly report: ProbeReport; readonly status: number | null; readonly signal: string | null } {
	const root = makeDisposable(`root-${kind}`)
	const external = makeDisposable(`ext-${kind}`)
	const reportPath = join(root, "report.json")
	const env: NodeJS.ProcessEnv = {
		...process.env,
		LRI01C1C4_T1_ROOT: root,
		LRI01C1C4_T1_EXTERNAL: external,
		LRI01C1C4_T1_REPORT: reportPath,
	}
	const command = kind === "bun" ? BUN_BIN : HOST_ELECTRON_BIN
	if (kind === "electron") {
		env.ELECTRON_RUN_AS_NODE = "1"
	}
	const child = spawnSync(command, [bundlePath], { env, stdio: "ignore", timeout: 25_000 })
	const raw = existsSync(reportPath) ? readFileSync(reportPath, "utf8") : ""
	if (raw.length === 0) {
		throw new Error(`the ${kind} T1 probe produced no report (status=${child.status} signal=${child.signal})`)
	}
	return { report: JSON.parse(raw) as ProbeReport, status: child.status, signal: child.signal }
}

/** The causal observations shared by both runtimes. */
function assertProbe(report: ProbeReport, label: string): void {
	expect(report.uncaught, `${label}: uncaught`).toEqual([])
	expect(report.unhandled, `${label}: unhandled rejections`).toEqual([])

	expect(step(report, "started").started).toBe(true)
	expect(step(report, "reachable-before-dispose").connect).toBe("CONNECTED")

	const before = step(report, "before-dispose")
	expect(before.listening, `${label}: listening before`).toBe(true)
	expect(before.handlePresent, `${label}: handle before`).toBe(true)
	expect(typeof before.fd, `${label}: fd before`).toBe("number")
	expect(before.descriptorState, `${label}: descriptor before`).toBe("OPEN")

	const after = step(report, "after-dispose")
	// O2's external-byte protection is conserved.
	expect(after.externalSentinelPreserved, `${label}: external bytes preserved`).toBe(true)
	// The moved pathname is no longer served (O2 conserved), but that alone is
	// NOT listener-settlement proof — the facts below qualify what settled.
	expect(after.movedPathnameConnect, `${label}: moved pathname`).not.toBe("CONNECTED")
	// The NATIVE descriptor was closed by the raw-fd close.
	expect(after.descriptorState, `${label}: native descriptor state after dispose`).toBe("ERR:EBADF")
	// MEASURED LIMITATION: the runtime HANDLE is not closed. `unref()` is not
	// proof of handle closure: the handle is still present and still reports
	// itself as listening with the (now stale) numeric descriptor it no longer
	// owns. This is recorded, never reported as a settled listener.
	expect(after.handlePresent, `${label}: handle present after`).toBe(true)
	expect(after.listening, `${label}: handle still reports listening`).toBe(true)
	expect(after.handleFd, `${label}: stale handle fd`).toBe(before.fd)

	// Deterministic descriptor REUSE in the same still-running child.
	const reuse = step(report, "reuse")
	expect(reuse.reused, `${label}: the old descriptor number was reused`).toBe(true)
	expect(typeof reuse.attempts === "number" && reuse.attempts >= 1 && reuse.attempts <= 512).toBe(true)

	const replacement = step(report, "replacement-and-independent")
	expect(replacement.replacementFileContent, `${label}: replacement bytes`).toBe(replacement.replacementExpected)
	expect(replacement.rereadThroughFd, `${label}: reread through reused fd`).toBe(replacement.replacementExpected)
	expect(replacement.replacementDescriptorState, `${label}: replacement descriptor state`).toBe("OPEN")
	expect(replacement.independentListening, `${label}: independent listener`).toBe(true)
	expect(replacement.independentError, `${label}: independent listener error`).toBeNull()
	expect(replacement.echo, `${label}: independent listener echo`).toBe("ECHO:independent-ping")
	expect(replacement.uncaught, `${label}: uncaught after reuse`).toEqual([])
	expect(replacement.unhandled, `${label}: unhandled after reuse`).toEqual([])

	// The replacement resource's OWN normal settlement still works.
	expect(step(report, "done").finalDescriptorState).toBe("ERR:EBADF")
	// The controlled negatives qualify truthful reporting only.
	const negative = step(report, "controlled-negative")
	expect(negative.inaccessibleReported).toBe(true)
	expect(negative.closeFailureObserved).toBe(true)
}

describe("ACT-CLINEMM-LRI-01-C1-C4 (T1) abnormal listener settlement: runtime descriptor ownership", () => {
	it("Bun (repository test runtime) and the installed extension-host Electron runtime-as-Node both close the native descriptor but RETAIN the runtime handle", () => {
		const bundle = buildBundle()

		const bunProbe = runProbe(bundle, "bun")
		expect(bunProbe.signal).toBeNull()
		expect(bunProbe.status).toBe(0)
		expect(bunProbe.report.runtime.bun).not.toBeNull()
		expect(bunProbe.report.runtime.platform).toBe(process.platform)
		assertProbe(bunProbe.report, "bun")

		// The installed extension-host runtime. If the operator's machine does
		// not carry this binary the row is honestly NOT_EXECUTED, never simulated.
		if (!existsSync(HOST_ELECTRON_BIN)) {
			throw new Error(
				`the installed extension-host runtime is unavailable at ${HOST_ELECTRON_BIN}; the host-runtime T1 row is NOT_EXECUTED`,
			)
		}
		const hostProbe = runProbe(bundle, "electron")
		expect(hostProbe.signal).toBeNull()
		expect(hostProbe.status).toBe(0)
		expect(hostProbe.report.runtime.electron).not.toBeNull()
		expect(hostProbe.report.runtime.node).toBeDefined()
		expect(hostProbe.report.runtime.execPath).toBe(HOST_ELECTRON_BIN)
		assertProbe(hostProbe.report, "electron-as-node")
	})
})
