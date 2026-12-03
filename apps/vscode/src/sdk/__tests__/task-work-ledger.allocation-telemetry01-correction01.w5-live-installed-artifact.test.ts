/**
 * ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01 (W5) — live
 * qualification against the INSTALLED, IDENTIFIED artifact.
 *
 * WHAT THIS WITNESS IS, PRECISELY.
 *
 * The artifact is the dogfood VSIX built from the dynamically discovered
 * SUBJECT_HEAD and installed into a real extensions directory by the real
 * installer. This witness then pins the PRODUCTION kernel path — the exact
 * seam `extension.ts` uses at activation — to the kernel that SHIPS INSIDE
 * the installed extension, and drives the REAL host stack against it: the real
 * coordinator, the real compiled Elm kernel, the real production round feed
 * and the real durable sidecar store. The sidecar this run produces is
 * written BY the running host, during the run. Nothing is restored from a
 * scratch copy.
 *
 * WHAT IT IS NOT.
 *
 * A GUI-hosted VS Code extension host could not be launched on this substrate
 * (Electron does not start in this sandbox), so this is NOT a GUI-hosted live
 * run. The limitation is recorded in the correction's terminal record rather
 * than papered over. The installed artifact's own kernel — the piece that
 * carries this ACT's correction — IS what executes.
 *
 * The witness SKIPS, with an explicit reason, when no installed artifact is
 * present, so it never turns into a false failure on a host without one.
 */

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { setTaskWorkLedgerProductionKernelPath } from "../task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
	resolveTerminalTelemetryReportForSession,
} from "../task-work-ledger/session-host"
import { SidecarTWLSnapshotStore } from "../task-work-ledger/snapshot-store"

const OBJECTIVE = "Qualify the installed artifact's allocation boundary end to end"

/** The extensions directory the artifact was installed into. */
const EXT_DIR = process.env.TWL_W5_INSTALLED_EXT_DIR ?? "/tmp/twl-live-exts"

/**
 * The EXACT artifact this witness qualifies, as an OPT-IN pin.
 *
 * The witness is a FROZEN qualification witness: it names one specific
 * artifact, so it can only assert the exact source HEAD and the exact
 * kernel SHA-256 when the operator tells it which artifact that is. Making
 * those assertions unconditional would make this a permanent regression test
 * against artifacts that do not exist yet: a later build that is CORRECT but
 * simply has a different SHA would fail here for no reason.
 *
 * So the exact identity is OPT-IN (set both variables to qualify a specific
 * artifact) and the ALWAYS-ON assertions are the ones that hold for ANY
 * installed artifact: the provenance records a source HEAD, the shipped
 * kernel matches its own installed sidecar, and the allocation boundary
 * really commits an expiry and a renewal against that installed kernel.
 */
const EXPECT_SOURCE_HEAD = process.env.TWL_W5_EXPECT_SOURCE_HEAD
const EXPECT_KERNEL_SHA256 = process.env.TWL_W5_EXPECT_KERNEL_SHA256

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

function installedExtensionDir(): string | null {
	if (!existsSync(EXT_DIR)) return null
	const candidates = readdirSync(EXT_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && entry.name.startsWith("s1onique.clinemm-"))
		.map((entry) => join(EXT_DIR, entry.name))
	return candidates.length === 1 ? candidates[0] : null
}

const INSTALLED = installedExtensionDir()
const INSTALLED_KERNEL = INSTALLED === null ? null : join(INSTALLED, "runtime-assets", "task-work-ledger.js")

let root = ""
let sessionsDir = ""
let workspace = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-w5-live-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	// TWL ENABLED: the dogfood task must run with the work ledger active.
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	// Restore the production pin to its unpinned state.
	setTaskWorkLedgerProductionKernelPath(null)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

describe("W5 — the INSTALLED artifact's kernel commits an expiry and a renewal", () => {
	it.skipIf(INSTALLED === null || INSTALLED_KERNEL === null)(
		"writes both into the running host's own durable sidecar",
		async () => {
			// ---- 1. the INSTALLED artifact is IDENTIFIED --------------------
			const provenance = JSON.parse(readFileSync(join(INSTALLED as string, "build-provenance.json"), "utf-8"))
			// The installed artifact IDENTIFIES ITSELF: it always records the
			// source HEAD it was built from.
			expect(typeof provenance.sourceHead).toBe("string")
			expect(provenance.sourceHead.length).toBe(40)
			// The EXACT artifact identity is an OPT-IN pin: a later, correct
			// build with a different HEAD must not fail this witness.
			if (EXPECT_SOURCE_HEAD !== undefined) expect(provenance.sourceHead).toBe(EXPECT_SOURCE_HEAD)

			// The kernel that ships INSIDE the installed artifact is the one
			// this ACT corrected: its bytes match the installed sidecar.
			const installedKernelBytes = readFileSync(INSTALLED_KERNEL as string)
			const installedKernelSha = createHash("sha256").update(installedKernelBytes).digest("hex")
			const sidecarSha = readFileSync(`${INSTALLED_KERNEL as string}.sha256`, "utf-8").trim()
			expect(installedKernelSha).toBe(sidecarSha)
			// The EXACT kernel identity is likewise an OPT-IN pin.
			if (EXPECT_KERNEL_SHA256 !== undefined) expect(installedKernelSha).toBe(EXPECT_KERNEL_SHA256)

			// ---- 2. pin the PRODUCTION kernel path, exactly as the extension
			// host does at activation (extension.ts pins
			// <extensionRoot>/runtime-assets/task-work-ledger.js) ----------
			setTaskWorkLedgerProductionKernelPath(INSTALLED_KERNEL as string)

			// ---- 3. the RUNNING host, on the installed kernel --------------
			const sessionId = "SESSION-W5-LIVE"
			sessions.push(sessionId)
			const binding = await attachTaskWorkLedgerForStartedSession({
				sessionId,
				objective: OBJECTIVE,
				mode: "act",
				completionCondition: null,
				sessionsDir,
				workspaceRoots: [workspace],
			})
			expect(binding).not.toBeNull()
			const coordinator = binding?.coordinator

			// Select the root so the quantum has an owner.
			await coordinator?.selectItem("root")

			// ---- 4. charge the whole quantum: the EIGHTH round expires ----
			for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
				await feedTaskWorkLedgerRuntimeRound(sessionId, round)
			}
			const afterExpiry = coordinator?.model()
			expect(afterExpiry?.items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)

			// ---- 5. a SUBSEQUENT renewal of the same item ----------------
			await coordinator?.selectItem("root")
			const afterRenewal = coordinator?.model()
			expect(afterRenewal?.items.find((item) => item.itemId === "root")?.renewalCount).toBe(1)
			expect(afterRenewal?.items.find((item) => item.itemId === "root")?.renewalPending).toBe(false)

			// ---- 6. THE RUNNING HOST'S OWN DURABLE SIDECAR ----------------
			// Read the file the running host wrote during THIS run. Nothing
			// was restored from a scratch copy.
			const durable = new SidecarTWLSnapshotStore(sessionsDir).read(sessionId)
			expect(durable).toBeDefined()
			const durableRoot = durable?.items.find((item) => item.itemId === "root")
			expect(durableRoot?.expiryCount).toBe(1)
			expect(durableRoot?.renewalCount).toBe(1)
			expect(durableRoot?.renewalPending).toBe(false)
			// The coverage is TRACKED for a newly initialized ledger.
			expect(durable?.allocationTracking).toBe(true)
			expect(durable?.allocationHistoryComplete).toBe(true)
			// And the durable state is the committed state — parity.
			expect(durable?.revision).toBe(afterRenewal?.revision)

			// ---- 7. terminal report parity --------------------------------
			const report = resolveTerminalTelemetryReportForSession(sessionId)
			expect(report?.allocation?.expiries ?? 0).toBe(1)
			expect(report?.allocation?.renewals ?? 0).toBe(1)
			expect(report?.allocation?.coverage).toBe("tracked")
		},
	)
})
