/**
 * ACT-CLINEMM-TWL-LIVE-ACTIVATION-DISCRIMINATOR-01 (W4) — executable causal
 * discriminator for the ORDINARY FRESH ACT activation path.
 *
 * WHAT THIS EXERCISES (nothing re-implemented):
 *
 *   buildStartSessionInput()                <-- the real fresh-task start input
 *      .prompt === undefined                   (prompt is sent later via send())
 *   attachTaskWorkLedgerForStartedSession() <-- the real identity boundary that
 *                                               VscodeSessionHost.create() calls
 *      with `objective: startInput.prompt ?? null`, EXACTLY as the host does
 *   createVscodeExtraTools()                <-- the real extra-tool registration
 *   taskWorkLedgerCompletionGate()          <-- the real completion gate
 *   SidecarTWLSnapshotStore paths           <-- the real durable sidecar/marker
 *
 * The session directory is left to the production resolver
 * (`resolveSessionDataDir()`), so the assertion also pins WHERE a durable ledger
 * is supposed to appear: `<CLINE_DIR>/data/sessions/<sessionId>.work-ledger.json`.
 *
 * EVIDENCE CLASS: structural (production seams + real filesystem), not live
 * inference.
 */

import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { CoreSessionConfig } from "@cline/core"
import { resolveSessionDataDir } from "@cline/shared/storage"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { buildStartSessionInput } from "../cline-session-factory"
import {
	attachTaskWorkLedgerForStartedSession,
	disposeTaskWorkLedgerBinding,
	getTaskWorkLedgerBinding,
	registerTaskWorkLedgerObjective,
	TASK_WORK_LEDGER_TOOL_NAME,
	taskWorkLedgerCompletionGate,
} from "../task-work-ledger/session-host"
import { twlInitializationMarkerPath, twlSnapshotPath } from "../task-work-ledger/snapshot-store"
import { createVscodeExtraTools } from "../vscode-runtime-builder"

const TASK_TEXT = "Ship the deterministic amount parser with its contract documentation"
const SESSION_ID = "fresh-act-discriminator-session"
const NO_OBJECTIVE_SESSION_ID = "fresh-act-discriminator-no-objective"
const TWL_OFF_SESSION_ID = "fresh-act-discriminator-twl-off"
const SEMANTIC_OFF_SESSION_ID = "fresh-act-discriminator-semantic-off"
const PLAN_SESSION_ID = "fresh-act-discriminator-plan"

const envSnapshot = {
	HOME: process.env.HOME,
	CLINE_DIR: process.env.CLINE_DIR,
	CLINE_SESSION_DATA_DIR: process.env.CLINE_SESSION_DATA_DIR,
	CLINEMM_TASK_WORK_LEDGER: process.env.CLINEMM_TASK_WORK_LEDGER,
	CLINEMM_TWL_SEMANTIC_ATTESTATION: process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION,
}

let root = ""
let workspace = ""

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "twl-fresh-act-"))
	workspace = join(root, "workspace")
	mkdirSync(workspace, { recursive: true })
	// Production default resolution: <CLINE_DIR>/data/sessions. No explicit
	// CLINE_SESSION_DATA_DIR override, so the assertion observes the SAME
	// directory the installed extension uses.
	process.env.HOME = root
	process.env.CLINE_DIR = join(root, ".cline")
	delete process.env.CLINE_SESSION_DATA_DIR
	process.env.CLINEMM_TASK_WORK_LEDGER = "1"
	process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION = "1"
})

afterEach(() => {
	for (const sessionId of [SESSION_ID, NO_OBJECTIVE_SESSION_ID, TWL_OFF_SESSION_ID, SEMANTIC_OFF_SESSION_ID, PLAN_SESSION_ID]) {
		try {
			disposeTaskWorkLedgerBinding(sessionId)
		} catch {
			// A fixture that already failed closed must not mask the assertion.
		}
	}
	if (root.length > 0) rmSync(root, { recursive: true, force: true })
	process.env.HOME = envSnapshot.HOME
	process.env.CLINE_DIR = envSnapshot.CLINE_DIR
	if (envSnapshot.CLINE_SESSION_DATA_DIR === undefined) {
		delete process.env.CLINE_SESSION_DATA_DIR
	} else {
		process.env.CLINE_SESSION_DATA_DIR = envSnapshot.CLINE_SESSION_DATA_DIR
	}
	for (const key of ["CLINEMM_TASK_WORK_LEDGER", "CLINEMM_TWL_SEMANTIC_ATTESTATION"] as const) {
		const previous = envSnapshot[key]
		if (previous === undefined) delete process.env[key]
		else process.env[key] = previous
	}
})

describe("TWL fresh ACT production activation", () => {
	it("resolves the durable ledger under <CLINE_DIR>/data/sessions (storage location)", () => {
		expect(resolveSessionDataDir()).toBe(join(root, ".cline", "data", "sessions"))
	})

	it("records the fail-closed reason when the objective never reaches the boundary", async () => {
		// CONSERVATION CONTROL for the discriminator: this is the exact shape the
		// fresh ACT path had before the bounded repair, and it must keep failing
		// closed. A ledger that is REQUESTED but has no objective to initialize
		// from must never fall back to incumbent completion.
		const config = { cwd: workspace } as unknown as CoreSessionConfig
		const startInput = buildStartSessionInput(config, { prompt: TASK_TEXT, cwd: workspace })
		expect(startInput.prompt).toBeUndefined()

		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: NO_OBJECTIVE_SESSION_ID,
			objective: startInput.prompt ?? null,
			mode: "act",
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
		expect(getTaskWorkLedgerBinding(NO_OBJECTIVE_SESSION_ID)).toBeUndefined()
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), NO_OBJECTIVE_SESSION_ID))).toBe(false)

		// The absence is NOT read as "TWL disabled": completion is held.
		const hold = await taskWorkLedgerCompletionGate(NO_OBJECTIVE_SESSION_ID)
		expect(hold).toContain("requested_without_objective")
	})

	it("preserves incumbent behaviour when TWL is not opted in", async () => {
		delete process.env.CLINEMM_TASK_WORK_LEDGER
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: TWL_OFF_SESSION_ID,
			objective: TASK_TEXT,
			mode: "act",
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), TWL_OFF_SESSION_ID))).toBe(false)
		expect(await taskWorkLedgerCompletionGate(TWL_OFF_SESSION_ID)).toBeUndefined()
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		const mcpHub = { getServers: () => [] } as any
		const tools = await createVscodeExtraTools(mcpHub, { cwd: workspace, sessionId: TWL_OFF_SESSION_ID })
		expect(tools.map((tool) => tool.name)).not.toContain(TASK_WORK_LEDGER_TOOL_NAME)
	})

	it("initializes a durable ledger, registers the tool and does not hold completion", async () => {
		// 1. The REAL fresh-task start input. `prompt` is deliberately undefined
		//    (the task text is dispatched later through send()).
		const config = { cwd: workspace } as unknown as CoreSessionConfig
		const startInput = buildStartSessionInput(config, { prompt: TASK_TEXT, cwd: workspace })
		expect(startInput.prompt).toBeUndefined()

		// 2. The host seam that allocates the authoritative session id
		//    (`sdk-task-start-coordinator`) hands the task text to the ledger
		//    module at exactly this point: the identity and the objective are
		//    both known only after the config build, and `start()` never carries
		//    the prompt.
		registerTaskWorkLedgerObjective(SESSION_ID, TASK_TEXT)

		// 3. The REAL identity boundary, invoked exactly as
		//    VscodeSessionHost.prepareStartSessionInput() invokes it.
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SESSION_ID,
			objective: startInput.prompt ?? null,
			mode: "act",
			workspaceRoots: [workspace],
		})

		// 3. Durable authority must exist on disk.
		const sessionsDir = resolveSessionDataDir()
		expect(binding).not.toBeNull()
		expect(getTaskWorkLedgerBinding(SESSION_ID)).toBeDefined()
		expect(existsSync(twlSnapshotPath(sessionsDir, SESSION_ID))).toBe(true)
		expect(existsSync(twlInitializationMarkerPath(sessionsDir, SESSION_ID))).toBe(true)

		// 4. The model-visible tool surface must carry the ledger tool.
		// biome-ignore lint/suspicious/noExplicitAny: minimal MCP hub surface for the tool builder
		const mcpHub = { getServers: () => [] } as any
		const tools = await createVscodeExtraTools(mcpHub, { cwd: workspace, sessionId: SESSION_ID })
		expect(tools.map((tool) => tool.name)).toContain(TASK_WORK_LEDGER_TOOL_NAME)

		// 5. An attached ledger must not be held for the "no ledger attached"
		//    reason (it may hold for outstanding work, which is the intended
		//    authority — so only the fail-open/no-authority text is rejected).
		const hold = await taskWorkLedgerCompletionGate(SESSION_ID)
		expect(hold ?? "").not.toContain("requested_without_objective")

		// 6. Semantic opt-in (CLINEMM_TWL_SEMANTIC_ATTESTATION=1) is the HOST's
		//    effective policy for this activation, fixed before model execution.
		expect(binding?.projection().completionPolicy).toBe("semantic_attestation_authorized")
	})

	it("keeps the strict host-only policy when semantic attestation is not authorized", async () => {
		delete process.env.CLINEMM_TWL_SEMANTIC_ATTESTATION
		registerTaskWorkLedgerObjective(SEMANTIC_OFF_SESSION_ID, TASK_TEXT)
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: SEMANTIC_OFF_SESSION_ID,
			objective: null,
			mode: "act",
			workspaceRoots: [workspace],
		})
		expect(binding).not.toBeNull()
		expect(binding?.projection().completionPolicy).toBe("host_verification_only")
	})

	it("never attaches a ledger in PLAN mode (no execution quantum)", async () => {
		registerTaskWorkLedgerObjective(PLAN_SESSION_ID, TASK_TEXT)
		const binding = await attachTaskWorkLedgerForStartedSession({
			sessionId: PLAN_SESSION_ID,
			objective: null,
			mode: "plan",
			workspaceRoots: [workspace],
		})
		expect(binding).toBeNull()
		expect(existsSync(twlSnapshotPath(resolveSessionDataDir(), PLAN_SESSION_ID))).toBe(false)
		// PLAN mode has positive evidence of "no execution quantum": completion is
		// not held by this module.
		expect(await taskWorkLedgerCompletionGate(PLAN_SESSION_ID)).toBeUndefined()
	})
})
