/*
 * ACT-CLINEMM-MODEL-CONVERGENCE-01 — INDEPENDENT ACCEPTANCE PROBE.
 *
 * Authored and frozen BEFORE either experimental arm ran. This file is NOT
 * part of the frozen source tree and is NOT present inside either arm's
 * worktree; the verifier copies it in, runs it, and removes it again.
 *
 * It is deliberately authored against the INVARIANT (not against any
 * particular implementation): during StateManager.initialize the extension
 * must not read the legacy on-disk agent-config directory and must not
 * start a watcher for it, and the persisted state must still load.
 *
 * The acceptance probe is independent of the arms' own work: it is written
 * here, in the experiment's own evidence directory, and it is never revealed
 * to an arm before that arm's run.
 */
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import chokidar from "chokidar"
import { createStorageContext } from "@/shared/storage/storage-context"

mock.module("@/services/logging/distinctId", () => ({ initializeDistinctId: async () => {} }))
mock.module("./disk", () => ({
	readTaskSettingsFromStorage: async () => ({}),
	writeTaskSettingsToStorage: async () => {},
}))
mock.module("./remote-config/utils", () => ({ filterAllowedRemoteConfigFields: () => ({}) }))

describe("MC-01 independent acceptance: state initialization performs no legacy agent-config I/O", () => {
	let temporaryDirectory: string | undefined

	afterEach(async () => {
		mock.restore()
		if (temporaryDirectory) {
			await fs.rm(temporaryDirectory, { recursive: true, force: true })
		}
	})

	it("loads persisted state without reading or watching the legacy agent-config directory", async () => {
		temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "mc01-accept-"))
		const agentsDirectory = path.join(temporaryDirectory, "Documents", "Cline", "Agents")
		await fs.mkdir(agentsDirectory, { recursive: true })
		await fs.writeFile(path.join(agentsDirectory, "legacy.yaml"), "---\nname: Legacy\n---\nLegacy prompt\n")

		spyOn(os, "homedir").mockReturnValue(temporaryDirectory)
		const readdir = spyOn(fs, "readdir")
		const watch = spyOn(chokidar, "watch").mockImplementation((() => {
			throw new Error("state initialization must not start a legacy agent-config watcher")
		}) as never)

		const storage = createStorageContext({ clineDir: path.join(temporaryDirectory, ".cline") })
		storage.globalStateBackingStore.set("clineVersion", "saved-version")
		storage.secrets.set("apiKey", "acceptance-key")
		storage.workspaceState.set("localClineRulesToggles", { "rule.md": true })

		const { StateManager } = await import("@/core/storage/StateManager")
		const stateManager = await StateManager.initialize(storage)

		// 1. The persisted state still loads (the fix must not break persistence).
		expect(stateManager.getGlobalStateKey("clineVersion")).toBe("saved-version")
		expect(stateManager.getSecretKey("apiKey")).toBe("acceptance-key")
		expect(stateManager.getWorkspaceStateKey("localClineRulesToggles")).toEqual({ "rule.md": true })

		// 2. No legacy agent-config directory is read during initialization.
		const agentsReads = readdir.mock.calls.filter((call) => String(call[0]).includes(path.join("Cline", "Agents")))
		expect(agentsReads).toEqual([])

		// 3. No watcher is started for the legacy agent-config directory.
		expect(watch).not.toHaveBeenCalled()
	})
})
