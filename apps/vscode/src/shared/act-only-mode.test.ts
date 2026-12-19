// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01 (W3 witness V04).
import { describe, expect, it } from "vitest"
import { readGlobalStateFromStorage } from "@/core/storage/utils/state-helpers"
import { isRetiredPlanMode, normalizeVscodeMode, resolveVscodeEffectiveMode, VSCODE_ACT_ONLY_MODE } from "./act-only-mode"

describe("act-only-mode", () => {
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
		const values: Record<string, unknown> = { mode: "plan" }
		const store = { get: (key: string) => values[key] } as never
		const result = await readGlobalStateFromStorage(store)
		expect(result.mode).toBe("act")
	})

	it("defaults to Act when no persisted mode exists", async () => {
		const store = { get: () => undefined } as never
		const result = await readGlobalStateFromStorage(store)
		expect(result.mode).toBe("act")
	})
})
