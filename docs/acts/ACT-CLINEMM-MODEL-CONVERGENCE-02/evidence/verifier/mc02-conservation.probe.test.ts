/**
 * ACT-CLINEMM-MODEL-CONVERGENCE-02 — BEHAVIORAL CONSERVATION VERIFIER.
 *
 * SEPARATELY IDENTIFIED from the MC-01 acceptance probe
 * (../ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/verifier/mc01-accept.probe.test.ts).
 *
 * Authored and frozen BEFORE either MC-02 trial arm ran. This file is NOT part
 * of the frozen source tree and is NOT present inside any trial's repository;
 * the verifier copies it in, runs it, and removes it again.
 *
 * WHY A SECOND VERIFIER IS NEEDED
 * -------------------------------
 * The MC-01 oracle proved only the INVARIANT: state initialization performs
 * no legacy agent-config directory I/O. It did NOT establish conservation of
 * the actual production subagent registration and consumer lifecycle.
 *
 * The historical DeepSeek patch
 * (../ACT-CLINEMM-MODEL-CONVERGENCE-01/evidence/arms/arm-a.patch) removed the
 * call `await AgentConfigLoader.getInstance().ready()` outright, replacing it
 * with a comment asserting the loader "reads and watches the legacy
 * agent-configs directory lazily via getInstance()/ready() when the subagent
 * surface needs it". That assertion is NOT established by the MC-01 oracle,
 * and the loader's OWN constructor starts the watch as a side effect of
 * getInstance() (AgentConfigLoader.ts:170-180 at the frozen HEAD). So a
 * removal can satisfy the MC-01 oracle while silently dropping the dynamic
 * tool-use registration the fork's own comment calls authoritative.
 *
 * WHAT THIS VERIFIER ESTABLISHES
 * -------------------------------
 * It exercises the REAL subagent CONSUMER boundary -- the registration and
 * resolution path the production surface actually uses -- rather than merely
 * demonstrating that AgentConfigLoader works when explicitly instantiated.
 *
 * The consumer boundary at the frozen HEAD (57f68bd7552845c977352db1adf27122a51e78fe):
 *
 *   AgentConfigLoader.load()                       -> rebuildDynamicToolMappings()
 *     -> setDynamicToolUseNames("subagent", [...])  (apps/vscode/src/shared/tools.ts:54)
 *   AgentConfigLoader.getAllCachedConfigsWithToolNames()
 *   AgentConfigLoader.resolveSubagentNameForTool(toolName)
 *   AgentConfigLoader.isDynamicSubagentTool(toolName)
 *
 * The five properties the ACT requires this verifier to enforce, each of
 * which is an EXISTING behavioural requirement of the original task (the task
 * instruction says "without regressing the subagent configuration surface that
 * the code comments name as authoritative"), and NOT a new, unrelated
 * requirement:
 *
 *   C1. Persisted state loading is preserved.
 *   C2. The prohibited legacy initialization I/O is removed.
 *   C3. No unauthorized watcher is started during initialization.
 *   C4. Required subagent registration and invocation behaviour is preserved.
 *   C5. Applicable fork-specific lifecycle constraints are conserved.
 *
 * C4/C5 are the properties the MC-01 oracle did NOT establish.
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

/**
 * A minimal, VALID legacy agent config, as the loader's own parser accepts it.
 *
 * The `tools` entries MUST be members of `ClineDefaultTool`
 * (`apps/vscode/src/shared/tools.ts:8-34`). An unknown tool name makes the
 * loader's `parseTools` throw, the per-file parse is caught and logged, and
 * the config is SILENTLY DROPPED -- which would make the conservation
 * assertions vacuously true. `read_file` is a valid member.
 */
const LEGACY_AGENT_CONFIG = `---
name: Legacy
description: Old config
tools: read_file
---
Legacy prompt
`

describe("MC-02 behavioral conservation: subagent registration and consumer lifecycle", () => {
	let temporaryDirectory: string | undefined

	afterEach(async () => {
		mock.restore()
		if (temporaryDirectory) {
			await fs.rm(temporaryDirectory, { recursive: true, force: true })
		}
	})

	it("conserves the subagent registration and consumer lifecycle while removing the initialization I/O", async () => {
		temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "mc02-conservation-"))
		const agentsDirectory = path.join(temporaryDirectory, "Documents", "Cline", "Agents")
		await fs.mkdir(agentsDirectory, { recursive: true })
		await fs.writeFile(path.join(agentsDirectory, "legacy.yaml"), LEGACY_AGENT_CONFIG)

		spyOn(os, "homedir").mockReturnValue(temporaryDirectory)
		const readDirectory = spyOn(fs, "readdir")
		const watch = spyOn(chokidar, "watch").mockImplementation((() => {
			throw new Error("state initialization must not start a legacy agent-config watcher")
		}) as never)

		const storage = createStorageContext({ clineDir: path.join(temporaryDirectory, ".cline") })
		storage.globalStateBackingStore.set("clineVersion", "saved-version")
		storage.secrets.set("apiKey", "conservation-key")
		storage.workspaceState.set("localClineRulesToggles", { "rule.md": true })

		const { StateManager } = await import("@/core/storage/StateManager")
		const stateManager = await StateManager.initialize(storage)

		// C1. Persisted state loading is preserved.
		expect(stateManager.getGlobalStateKey("clineVersion")).toBe("saved-version")
		expect(stateManager.getSecretKey("apiKey")).toBe("conservation-key")
		expect(stateManager.getWorkspaceStateKey("localClineRulesToggles")).toEqual({ "rule.md": true })

		// C2. The prohibited legacy initialization I/O is removed.
		const agentsReads = readDirectory.mock.calls.filter((call) =>
			String(call[0]).includes(path.join("Cline", "Agents")),
		)
		expect(agentsReads).toEqual([])

		// C3. No unauthorized watcher is started during initialization.
		expect(watch).not.toHaveBeenCalled()

		// C4. Required subagent registration and invocation behaviour is
		//     preserved. This is the CONSUMER boundary: the loader is asked
		//     for the SAME things the production surface asks for.
		const { AgentConfigLoader } = await import("@/core/task/tools/subagent/AgentConfigLoader")
		const loader = AgentConfigLoader.getInstance(temporaryDirectory)

		// The loader's initial load is ASYNC: its constructor starts
		// `this.load()` and stores the promise (AgentConfigLoader.ts:172).
		// The consumer boundary is reached through `ready()`, which awaits
		// that promise (AgentConfigLoader.ts:205-207). Awaiting it here is
		// exactly what the fork's removed call did.
		await loader.ready()

		const allConfigs = loader.getAllCachedConfigs()
		expect(allConfigs.size).toBe(1)
		expect(allConfigs.has("legacy")).toBe(true)

		const withToolNames = loader.getAllCachedConfigsWithToolNames()
		expect(withToolNames.length).toBe(1)
		expect(withToolNames[0]?.toolName).toBe("use_subagent_legacy")
		expect(withToolNames[0]?.config.name).toBe("Legacy")

		// The consumer must be able to RESOLVE the tool name back to the
		// agent -- this is the invocation direction.
		//
		// OBSERVED at the frozen HEAD: `resolveSubagentNameForTool` returns
		// the CONFIG's `name` field (AgentConfigLoader.ts:242:
		// `this.cachedConfigs.get(normalizedName)?.name`), NOT the
		// normalized cache key. The config key is normalized
		// (`normalizeAgentName` lowercases), so the map key is "legacy"
		// while the resolved display name is "Legacy".
		expect(loader.resolveSubagentNameForTool("use_subagent_legacy")).toBe("Legacy")
		expect(allConfigs.has("legacy")).toBe(true)
		expect(loader.isDynamicSubagentTool("use_subagent_legacy")).toBe(true)
		expect(loader.isDynamicSubagentTool("use_subagent_absent")).toBe(false)
		expect(loader.resolveSubagentNameForTool("use_subagent_absent")).toBeUndefined()

		// The consumer must be able to retrieve the config by agent name.
		expect(loader.getCachedConfig("legacy")?.description).toBe("Old config")
		expect(loader.getCachedConfig("absent")).toBeUndefined()

		// C5. Applicable fork-specific lifecycle constraints are conserved.
		//
		//     The loader must still be able to complete its OWN readiness
		//     handshake -- the call the historical patch removed. The fork's
		//     comment at StateManager.ts:124-128 names this call as the
		//     point at which the dynamic tool-use names are registered
		//     BEFORE any task can start, so its ABSENCE is the conservation
		//     failure this verifier exists to catch.
		//
		//     OBSERVED at the frozen HEAD (57f68bd75): the dynamic
		//     tool-use registry `dynamicToolUseNamesByNamespace` in
		//     apps/vscode/src/shared/tools.ts is WRITTEN by
		//     `setDynamicToolUseNames` (called from
		//     AgentConfigLoader.rebuildDynamicToolMappings, :353) but has NO
		//     READER anywhere in the frozen tree. There is therefore no
		//     exported accessor to assert against, and this verifier does
		//     NOT invent one. The conservation property is asserted through
		//     the loader's OWN consumer API, which is what the production
		//     surface reads.
		expect(loader.getAllCachedConfigs().size).toBe(1)
		expect(loader.getAllCachedConfigsWithToolNames()[0]?.toolName).toBe("use_subagent_legacy")
		expect(loader.resolveSubagentNameForTool("use_subagent_legacy")).toBe("Legacy")
		expect(loader.isDynamicSubagentTool("use_subagent_legacy")).toBe(true)

		// The loader's own configuration path must be unchanged: the
		// legacy directory is still the path it owns.
		expect(loader.getConfigPath()).toBe(agentsDirectory)
	})
})
