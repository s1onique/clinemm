/**
 * ACT-CLINEMM-LRI-01-C1-C6 — T1 ABNORMAL TRANSPORT HANDLE-LIFETIME ORACLE
 * over the ACTUAL FLEET PRODUCTION COMPOSITION.
 *
 * Runs ONE bounded disposable child (`control-seam.fleet-lri01-c1-c4-t1-child.fixture.ts`,
 * bundled with `bun build --target=node --format=cjs`) under:
 *
 *   1. the repository's BUN test runtime (`~/.bun/bin/bun`), and
 *   2. the locally available, explicitly authorized EXTENSION-HOST runtime
 *      (an installed Electron binary run as Node via `ELECTRON_RUN_AS_NODE=1`).
 *
 * The child drives the REAL fleet production creation/disposal
 * (`startControlSeamFleetEndpoint`) — not a bare server and not a synthetic
 * option — so the runtime's listener is bound in its own private transport
 * namespace (B) while the discovery tree holds only a validated ALIAS (P).
 * It then substitutes the DISCOVERY tree deterministically (as in O2) and
 * measures whether the runtime's TRANSPORT OWNERSHIP was actually settled.
 *
 * THIS ORACLE REQUIRES TRUE SETTLEMENT. The C1-C4 witness recorded the
 * incomplete settlement as a PASS (retained handle, `listening === true`,
 * stale descriptor number) and forced `process.exit(0)`, so a passing status
 * could not prove that runtime ownership was released. The C1-C5 witness
 * required settlement and was RED on both runtimes because the bind pathname
 * WAS the discovery pathname. Those same observations are still recorded —
 * they are the historical discriminator — and they are required to be
 * SETTLED, with the child exiting naturally so the runtime performs its own
 * handle teardown.
 *
 * REAL_PROC        — a real disposable child under two real runtimes.
 * REAL_TRANSPORT   — a real AF_UNIX listener bound by the production fleet
 *                    endpoint in its own namespace.
 * REAL_PRODUCTION_SEAM — the real fleet endpoint creation/disposal path.
 * SYNTHETIC_REAL   — disposable private roots, synthetic sentinels and
 *                    test-controlled negatives only.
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
const CHILD_FIXTURE = join(__dirname, "control-seam.fleet-lri01-c1-c4-t1-child.fixture.ts")
const APP_ROOT = resolve(__dirname, "../../..")

/**
 * The locally available extension-host runtime. Selected by a narrow
 * TEST-ONLY parameter (`LRI01C1C5_HOST_RUNTIME_BIN`) or by ordinary candidate
 * discovery of an installed Electron-as-Node binary. A missing binary is
 * NOT_EXECUTED for the mandatory host-runtime row — never a fabricated pass —
 * so an ordinary CI run does not have to pretend the host binary is present.
 */
function resolveHostRuntime(): string | undefined {
	const configured = process.env.LRI01C1C5_HOST_RUNTIME_BIN
	if (configured !== undefined && configured.length > 0 && existsSync(configured)) {
		return configured
	}
	const candidates = [
		"/Applications/Visual Studio Code.app/Contents/MacOS/Code",
		"/Applications/Visual Studio Code - Insiders.app/Contents/MacOS/Code - Insiders",
		"/Applications/VSCodium.app/Contents/MacOS/Electron",
		"/usr/share/code/code",
		"/usr/lib/code/code",
	]
	return candidates.find((candidate) => existsSync(candidate))
}

const HOST_RUNTIME_BIN = resolveHostRuntime()

interface ProbeCycle {
	readonly index: number
	readonly started: boolean
	readonly reachableBeforeDispose: string
	readonly bindPath?: string
	readonly publishedPath?: string
	readonly layout?: "direct" | "bridge"
	readonly transport?: {
		readonly bindPathBytes: number
		readonly publishedPathBytes: number
		readonly bindDiffersFromPublished: boolean
		readonly publishedIsAlias: boolean
		readonly publishedAliasTargetMatchesBind: boolean
		readonly bindInsideTransportRoot: boolean
		readonly bindPathCleanedAfterDispose: boolean
		readonly configuredTransportRoot: string
		readonly admittedCanonicalTransportRoot: string
		readonly bindPathTraversesDiscoveryRoot: boolean
		readonly publishedAliasTargetIsCanonical: boolean
	}
	readonly before: {
		readonly listening: boolean | null
		readonly handlePresent: boolean
		readonly fd: number | null
		readonly descriptorState: string | null
		readonly activeHandles: string[] | null
	}
	readonly after: {
		readonly externalSentinelPreserved: boolean
		readonly externalSentinelPath?: string
		readonly movedPathnameConnect: string
		readonly listening: boolean | null
		readonly handlePresent: boolean
		readonly handleFd: number | null
		readonly descriptorState: string | null
		readonly closeEventObserved: boolean
		readonly acceptedClientClosed: boolean
		readonly disposalDiagnostics: string[]
		readonly activeHandles: string[] | null
	}
	readonly reuse?: Record<string, unknown>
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
	readonly cycles: ProbeCycle[]
	readonly steps: { readonly step: string; readonly [key: string]: unknown }[]
	readonly uncaught: string[]
	readonly unhandled: string[]
}

function step(report: ProbeReport, name: string): { readonly step: string; readonly [key: string]: unknown } {
	const found = report.steps.find((entry) => entry.step === name)
	if (!found) {
		throw new Error(`the T1 probe did not record the "${name}" step`)
	}
	return found
}

function makeDisposable(tag: string): string {
	// ACT-CLINEMM-LRI-01-C1-C7: the disposable prefix is kept SHORT so that the
	// CANONICAL transport spelling (`/private/tmp/...` on macOS) still fits the
	// incumbent 100-byte AF_UNIX budget — the budget the production checks on
	// the path it actually binds, never on the shorter raw spelling.
	const dir = mkdtempSync(join("/tmp", `c1c7-${tag}-`))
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

interface ProbeRun {
	readonly report: ProbeReport
	readonly status: number | null
	readonly signal: string | null
	readonly externalRoot: string
}

function runProbe(bundlePath: string, kind: "bun" | "electron", layout: "direct" | "bridge" = "direct"): ProbeRun {
	const root = makeDisposable(`root-${kind}-${layout}`)
	const external = makeDisposable(`ext-${kind}-${layout}`)
	const reportPath = join(root, "report.json")
	const env: NodeJS.ProcessEnv = {
		...process.env,
		LRI01C1C4_T1_ROOT: root,
		LRI01C1C4_T1_EXTERNAL: external,
		LRI01C1C4_T1_REPORT: reportPath,
		LRI01C1C4_T1_LAYOUT: layout,
	}
	const command = kind === "bun" ? BUN_BIN : (HOST_RUNTIME_BIN as string)
	if (kind === "electron") {
		env.ELECTRON_RUN_AS_NODE = "1"
	}
	// A bounded EXTERNAL watchdog. A watchdog kill is an intentional negative
	// classification (status null / signal), never reported as a settlement.
	const child = spawnSync(command, [bundlePath], { env, stdio: "ignore", timeout: 30_000 })
	const raw = existsSync(reportPath) ? readFileSync(reportPath, "utf8") : ""
	if (raw.length === 0) {
		throw new Error(`the ${kind} T1 probe produced no report (status=${child.status} signal=${child.signal})`)
	}
	return { report: JSON.parse(raw) as ProbeReport, status: child.status, signal: child.signal, externalRoot: external }
}

/**
 * The C1-C5 contract: the ABNORMAL disposal must leave the runtime transport
 * ownership SETTLED while conserving O2's pathname protection.
 */
function assertSettled(run: ProbeRun, label: string): void {
	const { report } = run
	expect(report.uncaught, `${label}: uncaught`).toEqual([])
	expect(report.unhandled, `${label}: unhandled rejections`).toEqual([])
	expect(report.cycles.length, `${label}: start/dispose cycles executed`).toBeGreaterThanOrEqual(3)

	for (const cycle of report.cycles) {
		const at = `${label}: cycle ${cycle.index}`
		expect(cycle.started, `${at}: the production server started`).toBe(true)
		expect(cycle.reachableBeforeDispose, `${at}: the listener was reachable before disposal`).toBe("CONNECTED")
		expect(cycle.before.listening, `${at}: listening before`).toBe(true)
		expect(cycle.before.handlePresent, `${at}: handle before`).toBe(true)
		expect(cycle.before.descriptorState, `${at}: descriptor before`).toBe("OPEN")

		// O2 conservation: the substituted external pathname is NEVER addressed.
		expect(cycle.after.externalSentinelPreserved, `${at}: external sentinel bytes preserved`).toBe(true)
		// ACT-CLINEMM-LRI-01-C1-C6 (C6): the ACTUAL creation and routing is an
		// INDEPENDENT transport bind pathname publicised as a validated alias,
		// and the physical listener pathname is cleaned by the runtime's own
		// supported close without touching the discovery tree.
		const transport = cycle.transport
		expect(transport, `${at}: the transport separation was measured`).toBeDefined()
		expect(transport?.bindDiffersFromPublished, `${at}: the bind pathname is independent of the publication pathname`).toBe(
			true,
		)
		expect(cycle.bindPath, `${at}: the bind pathname is recorded`).toBeDefined()
		expect(cycle.bindPath, `${at}: the bind pathname is not the published pathname`).not.toBe(cycle.publishedPath)
		expect(transport?.bindInsideTransportRoot, `${at}: the runtime binds inside the private transport namespace`).toBe(true)
		// ACT-CLINEMM-LRI-01-C1-C7: the admitted CANONICAL transport identity — not
		// the configured spelling — is what the runtime binds and what the
		// publication alias names. A configured path that traverses the mutable
		// discovery namespace must never remain the actual bind spelling.
		expect(
			transport?.bindPathTraversesDiscoveryRoot,
			`${at}: the bind pathname does not traverse the mutable discovery root`,
		).toBe(false)
		expect(
			transport?.publishedAliasTargetIsCanonical,
			`${at}: the published alias names the admitted canonical transport identity`,
		).toBe(true)
		expect(
			cycle.bindPath?.startsWith(`${transport?.admittedCanonicalTransportRoot}/`),
			`${at}: the recorded bind pathname lies in the admitted canonical transport root`,
		).toBe(true)
		expect(transport?.publishedIsAlias, `${at}: the publication leaf is a validated alias`).toBe(true)
		expect(transport?.publishedAliasTargetMatchesBind, `${at}: the alias names exactly the bound socket`).toBe(true)
		expect(transport?.bindPathCleanedAfterDispose, `${at}: the physical listener pathname is cleaned`).toBe(true)
		expect(transport?.bindPathBytes, `${at}: the bind pathname stays inside the AF_UNIX budget`).toBeLessThanOrEqual(104)
		expect(
			transport?.publishedPathBytes,
			`${at}: the published pathname stays inside the AF_UNIX budget`,
		).toBeLessThanOrEqual(104)
		expect(cycle.after.movedPathnameConnect, `${at}: moved pathname refuses`).not.toBe("CONNECTED")
		// The accepted client and the native descriptor did settle.
		expect(cycle.after.acceptedClientClosed, `${at}: the accepted client connection settled`).toBe(true)
		expect(cycle.after.descriptorState, `${at}: native descriptor state after dispose`).toBe("ERR:EBADF")

		// TRUE COMPLETED OWNERSHIP SETTLEMENT. These are the observations the
		// C1-C4 witness recorded as evidence of an INCOMPLETE settlement; they
		// are required to be settled, not merely recorded.
		expect(cycle.after.listening, `${at}: the runtime listener must be settled`).toBe(false)
		expect(cycle.after.handlePresent, `${at}: the runtime listener handle must be released`).toBe(false)
		expect(cycle.after.handleFd, `${at}: no stale descriptor reference may survive`).toBeNull()
		expect(cycle.after.closeEventObserved, `${at}: the runtime close event must be observed`).toBe(true)

		// TRUTHFUL EXPOSURE: a diagnostic may claim the listener was settled
		// only when the measured runtime listener state is actually settled.
		const claimedSettled = cycle.after.disposalDiagnostics.some((line) => /listener was settled/i.test(line))
		expect(
			claimedSettled,
			`${at}: a diagnostic must not claim the listener was settled while the runtime listener is still live`,
		).toBe(cycle.after.listening === false)
	}

	// The retired numeric descriptor is REUSED in the same still-running child
	// and the replacement resource must stay correct and undisturbed.
	const reuse = report.cycles[0]?.reuse ?? {}
	expect(reuse.reused, `${label}: the retired descriptor number was reused`).toBe(true)
	expect(
		typeof reuse.attempts === "number" && reuse.attempts >= 1 && reuse.attempts <= 512,
		`${label}: the reuse attempt count is bounded`,
	).toBe(true)

	const replacement = step(report, "replacement-and-independent")
	expect(replacement.replacementFileContent, `${label}: replacement bytes`).toBe(replacement.replacementExpected)
	expect(replacement.rereadThroughFd, `${label}: reread through the reused descriptor`).toBe(replacement.replacementExpected)
	expect(replacement.replacementDescriptorState, `${label}: replacement descriptor state`).toBe("OPEN")
	expect(replacement.independentListening, `${label}: independent listener`).toBe(true)
	expect(replacement.independentError, `${label}: independent listener error`).toBeNull()
	expect(replacement.echo, `${label}: independent listener echo`).toBe("ECHO:independent-ping")
	expect(replacement.uncaught, `${label}: uncaught after reuse`).toEqual([])
	expect(replacement.unhandled, `${label}: unhandled after reuse`).toEqual([])

	// The replacement resource's OWN normal settlement still works.
	expect(step(report, "reuse-final-descriptor-state").retiredDescriptorState).toBe("ERR:EBADF")

	// The child exited NATURALLY (no forced process exit); an external bounded
	// watchdog kill would surface as a null status or a signal.
	expect(run.signal, `${label}: the child was not killed by the watchdog`).toBeNull()
	expect(run.status, `${label}: the child exited naturally`).toBe(0)
	expect(step(report, "natural-exit").pid, `${label}: the natural exit was recorded`).toBeGreaterThan(0)

	// O2 conservation must survive the runtime's OWN handle teardown at exit:
	// the substituted external pathname must still be untouched after the
	// child has exited.
	for (const cycle of report.cycles) {
		const sentinel = cycle.after.externalSentinelPath ?? join(run.externalRoot, `cycle${cycle.index}`, "s.sock")
		expect(
			existsSync(sentinel),
			`${label}: cycle ${cycle.index} external pathname must survive the child's natural exit`,
		).toBe(true)
	}

	// The controlled negatives are qualified from the production's OWN
	// diagnostics, never from a locally invented boolean.
	const negative = step(report, "controlled-negative")
	const noDescriptorDiagnostics = negative.noDescriptorDiagnostics as string[]
	const closeFailureDiagnostics = negative.closeFailureDiagnostics as string[]
	expect(
		noDescriptorDiagnostics.some((line) => /unreachable|refusing/i.test(line)),
		`${label}: an unreachable listener descriptor is reported as a refusal`,
	).toBe(true)
	expect(
		closeFailureDiagnostics.some((line) => /could not be closed/i.test(line)),
		`${label}: a failing listener descriptor close is reported`,
	).toBe(true)
	expect(negative.closeFailure, `${label}: the controlled close failure is a real errno`).toBe("EBADF")
}

/**
 * ACT-CLINEMM-LRI-01-C1-C7: the TRANSPORT ROOT LAYOUT cases of the SAME T1
 * fixture (no dedicated harness):
 *
 *   "direct" — the conserved C1-C6 layout: a private transport root created
 *              directly, with the derived incarnation directory substituted.
 *   "bridge" — the NEW DISCRIMINATOR: the configured transport root is reached
 *              through an INTERMEDIATE SYMLINK BRIDGE inside the mutable
 *              discovery root, and the DISCOVERY ROOT ITSELF is substituted.
 *              The admitted canonical transport identity must survive it.
 */
const LAYOUTS: readonly ("direct" | "bridge")[] = ["direct", "bridge"]

describe("ACT-CLINEMM-LRI-01-C1-C5 (T1) abnormal disposal settles runtime transport ownership", () => {
	for (const layout of LAYOUTS) {
		it(`the repository test runtime (Bun) settles the listener handle without addressing the substituted pathname [${layout}]`, () => {
			const bundle = buildBundle()
			const bunRun = runProbe(bundle, "bun", layout)
			expect(bunRun.report.runtime.bun).not.toBeNull()
			expect(bunRun.report.runtime.platform).toBe(process.platform)
			expect(bunRun.report.cycles.map((cycle) => cycle.layout)).toEqual([layout, layout, layout])
			assertSettled(bunRun, `bun/${layout}`)
		})

		// NOT_EXECUTED when the host runtime binary is genuinely absent: the row is
		// skipped rather than faked, and the mandatory host-runtime qualification
		// stays visibly open.
		it.skipIf(HOST_RUNTIME_BIN === undefined)(
			`the locally available extension-host runtime settles the listener handle without addressing the substituted pathname [${layout}]`,
			() => {
				const bundle = buildBundle()
				const hostRun = runProbe(bundle, "electron", layout)
				expect(hostRun.report.runtime.electron).not.toBeNull()
				expect(hostRun.report.runtime.node).toBeDefined()
				expect(hostRun.report.runtime.execPath).toBe(HOST_RUNTIME_BIN)
				expect(hostRun.report.cycles.map((cycle) => cycle.layout)).toEqual([layout, layout, layout])
				assertSettled(hostRun, `electron-as-node/${layout}`)
			},
		)
	}
})
