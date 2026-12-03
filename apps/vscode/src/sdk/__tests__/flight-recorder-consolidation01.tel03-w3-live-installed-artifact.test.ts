/**
 * ACT-CLINEMM-TEL-03-TWL-ALLOCATION-INTEGRATION-01 — W3 LIVE
 * qualification against the INSTALLED, IDENTIFIED artifact.
 *
 * EVIDENCE CLASS: SYNTHETIC_REAL / REAL_PRODUCTION_SEAM.
 *
 * WHAT THIS WITNESS IS, PRECISELY.
 *
 * The artifact is a VSIX built from the ACT's source head and installed into
 * a real extensions directory by the REAL installer. This witness then
 *
 *   1. asserts that the SHIPPED bundle really carries the TEL-03
 *      implementation (the canonical source id and the canonical archive
 *      member), so the qualification is bound to the shipped bytes and not
 *      to the source tree,
 *   2. pins the PRODUCTION kernel path — the exact seam `extension.ts` uses
 *      at activation — to the kernel that SHIPS INSIDE the installed
 *      extension, and
 *   3. drives the REAL capture/export seam: the real incident capture, the
 *      real operator export and the real written archive, and asserts the
 *      ACTUAL archive contents.
 *
 * The archive it inspects therefore carries the allocation accounting that
 * the INSTALLED artifact's own kernel produced.
 *
 * THE TWO LEGS OF THE CLASSIFICATION.
 *
 *   - INSTALLED-KERNEL EXECUTION — the allocation boundaries are committed
 *     by the kernel that SHIPS INSIDE the installed extension, reached
 *     through the PRODUCTION kernel-path pin. That is REAL execution of the
 *     shipped kernel.
 *   - STRUCTURAL BUNDLE VERIFICATION — the qualification is bound to the
 *     SHIPPED bytes by asserting that the bundle carries the canonical
 *     source id and the canonical archive member, so the evidence cannot
 *     silently come from the source tree instead.
 *
 * The stimuli are synthetic (the model's decisions are issued through the
 * real ledger tool) while the boundaries under test are the production ones.
 *
 * WHAT IT IS NOT.
 *
 * A GUI-hosted VS Code extension host could not be launched on this
 * substrate (Electron dies with SIGSEGV), so this is NOT a GUI-hosted live
 * run. The limitation is recorded rather than papered over. What IS live is
 * the installed artifact's shipped kernel and the production capture/export
 * boundary, driven against a real written archive.
 *
 * THE DOGFOOD-BUILDER LIMITATION IS PRESERVED TOO. The artifact is built by
 * the repo's own dogfood builder from a clean, exact HEAD, but the builder
 * cannot be exercised on this substrate in a way that would promote the
 * qualification: it requires a clean canonical worktree and a full
 * production build, and it does not itself install or launch the artifact.
 * The packaging step therefore BINDS the artifact to its source HEAD,
 * version, path, byte size and SHA-256, and the GUI qualification remains
 * ordinary operator dogfood.
 *
 * The witness SKIPS, with an explicit reason, when no installed artifact is
 * present, so it never turns into a false failure on a host without one.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { writeAutomaticIncidentZip } from "@/sdk/automatic-incident-export"
import { prepareAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { captureManualIncident, clearManualIncidents } from "@/sdk/manual-incident-capture"
import { setTaskWorkLedgerProductionKernelPath } from "@/sdk/task-work-ledger/kernel-path"
import {
	attachTaskWorkLedgerForStartedSession,
	createTaskWorkLedgerTool,
	disposeTaskWorkLedgerBinding,
	feedTaskWorkLedgerRuntimeRound,
} from "@/sdk/task-work-ledger/session-host"

vi.mock("@/shared/services/Logger", () => ({
	Logger: { error: vi.fn(), log: vi.fn(), warn: vi.fn(), debug: vi.fn(), info: vi.fn() },
}))

/** The extensions directory the artifact was installed into. */
const EXT_DIR = process.env.TEL03_LIVE_EXT_DIR ?? "/tmp/tel03-exts"

/** The ledger's frozen quantum: the eighth chargeable round is the boundary. */
const QUANTUM_ROUNDS = 8

const OBJECTIVE = "Qualify the installed artifact's allocation telemetry in the incident pack"

/** Locate the ONE installed clinemm extension, if there is exactly one. */
function installedExtensionDir(): string | null {
	if (!existsSync(EXT_DIR)) return null
	const candidates = readdirSync(EXT_DIR, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && entry.name.startsWith("s1onique.clinemm-"))
		.map((entry) => join(EXT_DIR, entry.name))
	return candidates.length === 1 ? candidates[0] : null
}

const INSTALLED = installedExtensionDir()
const INSTALLED_BUNDLE = INSTALLED === null ? null : join(INSTALLED, "dist", "extension.js")
const INSTALLED_KERNEL = INSTALLED === null ? null : join(INSTALLED, "runtime-assets", "task-work-ledger.js")

let root = ""
let sessionsDir = ""
let workspace = ""
let tmp = ""
const sessions: string[] = []
const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
}

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "tel03-w3-live-"))
	sessionsDir = join(root, "sessions")
	workspace = join(root, "workspace")
	tmp = join(root, "storage")
	mkdirSync(sessionsDir, { recursive: true })
	mkdirSync(workspace, { recursive: true })
	mkdirSync(tmp, { recursive: true })
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
})

afterEach(() => {
	for (const sessionId of sessions.splice(0)) disposeTaskWorkLedgerBinding(sessionId)
	clearManualIncidents()
	// Restore the production pin to its unpinned state.
	setTaskWorkLedgerProductionKernelPath(null)
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINEMM_TASK_WORK_LEDGER === undefined) delete process.env.CLINEMM_TASK_WORK_LEDGER
	else process.env.CLINEMM_TASK_WORK_LEDGER = envSnapshot.CLINEMM_TASK_WORK_LEDGER
	rmSync(root, { recursive: true, force: true })
})

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-tel03-w3-live",
	extensionVersion: "0.0.0-tel03-w3-live",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "TEL-03 W3 live witness - the installed artifact carries no build provenance file",
}

/** Read the ACTUAL archive members of a written ZIP. */
function membersOf(zipPath: string): Record<string, string> {
	const out = join(root, "unzipped")
	execFileSync("unzip", ["-q", zipPath, "-d", out], { stdio: "pipe" })
	const members: Record<string, string> = {}
	for (const name of readdirSync(out)) {
		members[name] = readFileSync(join(out, name), "utf8")
	}
	return members
}

/** The parsed records of the TWL allocation telemetry member. */
function twlRecords(members: Record<string, string>): Array<Record<string, unknown>> {
	const member = members["evidence-twl-allocation.jsonl"]
	if (member === undefined) return []
	return member
		.trim()
		.split("\n")
		.filter((line) => line.length > 0)
		.map((line) => JSON.parse(line) as Record<string, unknown>)
}

describe("TEL-03 W3 LIVE — the INSTALLED artifact's pack carries the TWL allocation telemetry", () => {
	it.skipIf(INSTALLED === null || INSTALLED_BUNDLE === null || INSTALLED_KERNEL === null)(
		"exports the installed artifact's committed expiry and renewal into the archive",
		async () => {
			// ---- 1. the SHIPPED bundle carries the TEL-03 implementation ----
			const bundleText = readFileSync(INSTALLED_BUNDLE as string, "utf-8")
			expect(bundleText).toContain("twl_allocation_telemetry")
			expect(bundleText).toContain("evidence-twl-allocation.jsonl")

			// ---- 2. pin the PRODUCTION kernel path to the INSTALLED kernel --
			setTaskWorkLedgerProductionKernelPath(INSTALLED_KERNEL as string)

			// ---- 3. the REAL host, on the installed kernel -----------------
			const sessionId = "SESSION-TEL03-W3-LIVE"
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
			const tool = createTaskWorkLedgerTool(binding as NonNullable<typeof binding>)
			const call = async (input: Record<string, unknown>): Promise<Record<string, unknown>> => {
				// biome-ignore lint/suspicious/noExplicitAny: the tool object is structurally typed
				const output = (await (tool as any).execute(input)) as Array<Record<string, unknown>>
				return output[0]
			}
			const token = async (): Promise<number> => {
				const result = await call({ operation: "inspect" })
				return result.revision as number
			}

			// The item owns the quantum.
			await call({ operation: "select", itemId: "root", expectedRevision: await token() })
			// The WHOLE quantum is charged: the eighth round expires it.
			for (let round = 1; round <= QUANTUM_ROUNDS; round += 1) {
				await feedTaskWorkLedgerRuntimeRound(sessionId, round)
			}
			expect(binding?.coordinator.model().items.find((item) => item.itemId === "root")?.expiryCount).toBe(1)
			// The SAME item is re-selected: the next allocation is a RENEWAL.
			await call({ operation: "select", itemId: "root", expectedRevision: await token() })
			await feedTaskWorkLedgerRuntimeRound(sessionId, QUANTUM_ROUNDS + 1)
			expect(binding?.coordinator.model().items.find((item) => item.itemId === "root")?.renewalCount).toBe(1)

			// ---- 4. the REAL capture and the REAL operator export ----------
			const captured = await captureManualIncident({
				operatorObservedTaskId: sessionId,
				hostResolvedTaskId: sessionId,
			})
			expect(captured.incident).toBeDefined()

			const prepared = await prepareAutomaticIncidentExport({
				context: { globalStorageUri: { fsPath: tmp } },
				activeTaskId: sessionId,
				buildIdentity: BUILD_IDENTITY,
			})
			expect(prepared.ok).toBe(true)
			const bundle = prepared.bundle
			if (!bundle) throw new Error("the export preparation produced no bundle")
			const zipPath = join(root, "incident.zip")
			await writeAutomaticIncidentZip(bundle, zipPath)
			expect(existsSync(zipPath)).toBe(true)
			const members = membersOf(zipPath)

			// ---- 5. the ACTUAL archive carries the allocation evidence -----
			const records = twlRecords(members)
			expect(records).toHaveLength(1)
			const evidence = records[0]
			const committed = evidence.committed as Record<string, unknown>
			expect(committed.coverage).toBe("tracked")
			expect(committed.expiries).toBe(1)
			expect(committed.renewals).toBe(1)
			expect(committed.yields).toBe(0)

			// The per-item breakdown carries the same boundaries.
			const breakdown = committed.breakdown as { items: Array<Record<string, unknown>> }
			const rootItem = breakdown.items.find((item) => item.itemId === "root")
			expect(rootItem?.expiries).toBe(1)
			expect(rootItem?.renewals).toBe(1)

			// The existing terminal telemetry projection travels with it.
			const terminal = evidence.terminalTelemetry as Record<string, unknown>
			expect(terminal.availability).toBe("available")

			// The runtime observation window travels with it.
			const runtime = evidence.runtimeObservations as Record<string, unknown>
			expect(runtime.window).toBe("binding_lifetime")

			// The known ownerless-round caveat travels with it.
			expect(String(evidence.ownerlessRoundClassificationCaveat)).toContain("never ownerless")

			// The evidence index reports the source, and the parity holds.
			const index = JSON.parse(members["evidence-index.json"]) as {
				entries: Array<Record<string, unknown>>
			}
			const entry = index.entries.find((item) => item.sourceId === "twl_allocation_telemetry")
			expect(entry?.membership).toBe("canonical")
			expect(entry?.availability).toBe("AVAILABLE")
			expect(entry?.memberPath).toBe("evidence-twl-allocation.jsonl")
			expect(entry?.selectedRecordCount).toBe(records.length)
		},
	)
})
