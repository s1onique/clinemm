// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01 (W3 witness V04).
// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01-C1: the storage witnesses now
// drive the REAL file-backed load path (ClineFileStorage on a real
// globalState.json) instead of an in-memory `get` stub.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { readGlobalStateFromStorage } from "@/core/storage/utils/state-helpers"
import { ClineFileStorage } from "./storage/ClineFileStorage"
import { isRetiredPlanMode, normalizeVscodeMode, resolveVscodeEffectiveMode, VSCODE_ACT_ONLY_MODE } from "./act-only-mode"

describe("act-only-mode", () => {
	const temporaryDirectories: string[] = []

	afterEach(() => {
		for (const directory of temporaryDirectories.splice(0)) {
			rmSync(directory, { force: true, recursive: true })
		}
	})

	async function loadModeFromRealGlobalStateJson(storedMode: string | undefined) {
		const directory = mkdtempSync(join(tmpdir(), "cline-act-only-mode-"))
		temporaryDirectories.push(directory)
		const storage = new ClineFileStorage(join(directory, "globalState.json"))
		if (storedMode !== undefined) {
			await storage.update("mode", storedMode)
		}
		return await readGlobalStateFromStorage(storage)
	}

	it("resolves a single host-owned effective Act mode", () => {
		expect(VSCODE_ACT_ONLY_MODE).toBe("act")
		expect(resolveVscodeEffectiveMode()).toBe("act")
		expect(normalizeVscodeMode("plan")).toBe("act")
		expect(normalizeVscodeMode("act")).toBe("act")
		expect(normalizeVscodeMode(undefined)).toBe("act")
		expect(isRetiredPlanMode("plan")).toBe(true)
		expect(isRetiredPlanMode("act")).toBe(false)
	})

	it("V04: normalizes a legacy persisted Plan selection to Act at the file-backed load boundary", async () => {
		const result = await loadModeFromRealGlobalStateJson("plan")
		expect(result.mode).toBe("act")
	})

	it("defaults to Act when no persisted mode exists", async () => {
		const result = await loadModeFromRealGlobalStateJson(undefined)
		expect(result.mode).toBe("act")
	})
})
