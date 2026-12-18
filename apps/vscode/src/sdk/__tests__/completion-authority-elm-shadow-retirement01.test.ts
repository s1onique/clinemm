/**
 * ACT-CLINEMM-ALS-03 — Superseded Elm completion-authority shadow retirement
 *
 * The retired Elm SHADOW observer pair
 * (`completion-authority-elm-shadow.ts` + `completion-authority-elm-shadow-runtime.ts`)
 * has been DELETED. This suite conserves the still-relevant assertions of the
 * retired ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-SHADOW02 fixture:
 *
 *   - absence of the retired modules and of any production wiring into them
 *     (ELS02-16-DEFAULT01.A/B/C/D + replaced E);
 *   - unconditional mandatory Elm authority activation and fail-closed
 *     missing-kernel behavior (ELS02-16-DEFAULT01.B2/B3/F);
 *   - the shared REAL compiled Elm kernel ingress/egress, record adaptation,
 *     chronology/session-isolation/model-shape invariants and negative
 *     controls (ELS02-02/03/04/05/06/07/08/09/10), driven through the SHARED
 *     replay seam (`adaptRecord`, `loadKernel`) — NOT through a recreated
 *     observer;
 *   - adapter reuse by the production authority runtime
 *     (replaces ELS02-12/15.A/15.B).
 *
 * The production authority runtime (`completion-authority-elm-authority-runtime.ts`)
 * and its real-provider suite remain the qualified successor.
 */

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import * as dogfoodProfile from "../dogfood-diagnostic-profile"
import { type KernelHandle, type KernelOutbound, adaptRecord, loadKernel } from "../completion-authority-elm-replay"

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(TEST_DIR, "../../../../../")
const KERNEL_PATH = path.resolve(REPO_ROOT, "apps/vscode/elm/completion-authority/vendor/completion-authority.js")
const FIVE_EVENT_PROJECTION = path.resolve(
	REPO_ROOT,
	".factory/evidence/ACT-CLINEMM-COMPLETION-AUTHORITY-ELM-COMMIT-WHILE-RUN-ACTIVE-DISCRIMINATOR01/02-replayable-projection.jsonl",
)

function flushKernel(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0))
}

function lastState(outbound: KernelOutbound[]): { model: Record<string, unknown>; violation?: string } | undefined {
	const states = outbound.filter((o) => o.kind === "state")
	const last = states[states.length - 1]
	return last && last.kind === "state" ? { model: last.model, violation: last.violation } : undefined
}

async function sendDirect(kernel: KernelHandle, record: Record<string, unknown>): Promise<KernelOutbound[]> {
	const outcome = adaptRecord(record)
	expect(outcome.status).toBe("DIRECT")
	if (outcome.status !== "DIRECT") return []
	kernel.send(outcome.elmMsg)
	await flushKernel()
	return kernel.drainOutbound()
}

function codeOnly(source: string): string {
	return source
		.split("\n")
		.filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
		.join("\n")
}

// ----------------------------------------------------------------------------
// Retirement / absence of legacy wiring
// ----------------------------------------------------------------------------

describe("ALS03 — retired shadow modules absence and non-reintroduction", () => {
	test("ALS03-ABS-01: both retired shadow modules are absent from the source tree", () => {
		const retired = [
			"apps/vscode/src/sdk/completion-authority-elm-shadow.ts",
			"apps/vscode/src/sdk/completion-authority-elm-shadow-runtime.ts",
		]
		for (const rel of retired) {
			expect(fs.existsSync(path.resolve(REPO_ROOT, rel))).toBe(false)
		}
	})

	test("ALS03-ABS-02: no production source imports the retired shadow modules", () => {
		const sources = [
			"apps/vscode/src/extension.ts",
			"apps/vscode/src/sdk/dogfood-diagnostic-profile.ts",
			"apps/vscode/src/sdk/continuation-cardinality-authority.ts",
			"apps/vscode/src/sdk/SdkController.ts",
			"apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts",
			"apps/vscode/src/sdk/completion-authority-elm-authority-runtime-host.ts",
		]
		for (const rel of sources) {
			const code = codeOnly(fs.readFileSync(path.resolve(REPO_ROOT, rel), "utf8"))
			expect(code).not.toMatch(/from\s+["'][^"']*completion-authority-elm-shadow["']/)
			expect(code).not.toMatch(/import\s*\(\s*["'][^"']*completion-authority-elm-shadow/)
			expect(code).not.toMatch(/require\s*\(\s*["'][^"']*completion-authority-elm-shadow/)
		}
	})

	test("ALS03-ABS-03: the production Elm authority runtime delegates to the shared replay adapter", () => {
		const src = fs.readFileSync(
			path.resolve(REPO_ROOT, "apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts"),
			"utf8",
		)
		expect(src).toMatch(/from\s+["']\.\/completion-authority-elm-replay["']/)
		expect(src).toMatch(/\badaptRecord\(/)
	})

	test("ELS02-16-DEFAULT01.A: applyElmShadowDiagnosticProfile is REMOVED from dogfood-diagnostic-profile.ts", () => {
		const profilePath = path.resolve(REPO_ROOT, "apps/vscode/src/sdk/dogfood-diagnostic-profile.ts")
		const source = fs.readFileSync(profilePath, "utf8")
		expect(source).not.toMatch(/export\s+function\s+applyElmShadowDiagnosticProfile/)
		expect(source).not.toMatch(/CLINEMM_COMPLETION_AUTHORITY_ELM_SHADOW\s*=/)
	})

	test("ELS02-16-DEFAULT01.B: extension.ts does NOT call applyElmShadowDiagnosticProfile or register DumpCompletionAuthorityElmShadow", () => {
		const extPath = path.resolve(REPO_ROOT, "apps/vscode/src/extension.ts")
		const source = fs.readFileSync(extPath, "utf8")
		expect(source).not.toMatch(/applyElmShadowDiagnosticProfile/)
		expect(source).not.toMatch(/DumpCompletionAuthorityElmShadow/)
	})

	test("ELS02-16-DEFAULT01.B2: extension.ts resolves the kernel path from context.extensionUri.fsPath for the MANDATORY Elm authority runtime", () => {
		const extPath = path.resolve(REPO_ROOT, "apps/vscode/src/extension.ts")
		const source = fs.readFileSync(extPath, "utf8")
		expect(source).toMatch(/context\.extensionUri\.fsPath/)
		expect(source).toMatch(/runtime-assets[\s\S]*?completion-authority\.js/)
		expect(source).toMatch(/initializeElmAuthorityRuntime/)
		expect(source).not.toMatch(/globalThis[\s\S]*?_importMetaUrl/)
		expect(source).not.toMatch(/\(globalThis as any\)/)
	})

	test("ELS02-16-DEFAULT01.B3: the compiled Elm completion-authority kernel bundle exists", () => {
		expect(fs.existsSync(KERNEL_PATH)).toBe(true)
	})

	test("ELS02-16-DEFAULT01.C: registry.ts does NOT expose the retired shadow dump command", () => {
		const regPath = path.resolve(REPO_ROOT, "apps/vscode/src/registry.ts")
		const source = fs.readFileSync(regPath, "utf8")
		expect(source).not.toMatch(/DumpCompletionAuthorityElmShadow/)
	})

	test("ELS02-16-DEFAULT01.D: package.json does NOT declare the retired shadow dump command for the contribution point", () => {
		const pkg = JSON.parse(fs.readFileSync(path.resolve(REPO_ROOT, "apps/vscode/package.json"), "utf8")) as {
			contributes?: { commands?: Array<{ command?: string }> }
		}
		const ids = (pkg.contributes?.commands ?? []).map((c) => c.command ?? "")
		expect(ids).not.toContain("cline.debug.dumpCompletionAuthorityElmShadow")
	})

	test("ELS02-16-DEFAULT01.F: initializeElmAuthorityRuntime is UNCONDITIONAL (no env gate)", () => {
		const init = dogfoodProfile.initializeElmAuthorityRuntime as (kernelPath: string | null) => {
			enabled: boolean
			flipped: boolean
			kernelPath: string | null
		}
		// Null kernelPath -> fail-closed OFF, kernel not armed.
		const a = init(null)
		expect(a.enabled).toBe(false)
		expect(a.kernelPath).toBeNull()
		// Non-null kernelPath -> enabled, no env gate.
		const b = init(KERNEL_PATH)
		expect(b.enabled).toBe(true)
		expect(b.kernelPath).toBe(KERNEL_PATH)
		// Reset for downstream tests
		init(null)
	})
})

// ----------------------------------------------------------------------------
// Shared REAL Elm kernel machinery (conserved from the retired shadow harness)
// ----------------------------------------------------------------------------

describe("ELS02 (conserved) — shared REAL Elm kernel machinery", () => {
	test("ELS02-02: task_started DIRECT crosses adapt → kernel → outbound state", async () => {
		const kernel = loadKernel(KERNEL_PATH)
		const outcome = adaptRecord({
			stage: "task_started",
			origin: "explicit_user",
			sessionId: "S-02",
			taskId: "S-02",
		})
		expect(outcome.status).toBe("DIRECT")
		if (outcome.status !== "DIRECT") return
		expect(outcome.elmMsg.tag).toBe("task_started")
		kernel.send(outcome.elmMsg)
		await flushKernel()
		const state = lastState(kernel.drainOutbound())
		expect(state).toBeDefined()
	})

	test("ELS02-03: the canonical 5-event REAL projection drives the shared kernel and the final Elm model matches offline replay", async () => {
		expect(fs.existsSync(FIVE_EVENT_PROJECTION)).toBe(true)
		const lines = fs
			.readFileSync(FIVE_EVENT_PROJECTION, "utf8")
			.split("\n")
			.filter((l) => l.length > 0)
		expect(lines.length).toBe(5)
		const kernel = loadKernel(KERNEL_PATH)
		let states = 0
		let violations = 0
		let finalModel: Record<string, unknown> | null = null
		for (const line of lines) {
			const record = JSON.parse(line) as Record<string, unknown>
			const outbound = await sendDirect(kernel, record)
			for (const o of outbound) {
				if (o.kind === "state") {
					states += 1
					if (o.violation) violations += 1
					finalModel = o.model
				}
			}
		}
		expect(states).toBe(5)
		expect(violations).toBe(0)
		expect(finalModel?.["task"]).toBe("completion_committed")
		expect(finalModel?.["activeRun"]).toBeNull()
		expect(finalModel?.["commitReadyRun"]).toBeNull()
		expect(finalModel?.["committedCompletion"]).toBe("completion-1790809530345_lrsk9-1")
	})

	test("ELS02-04: execute_turn_prelude_enter without runId yields INSUFFICIENT_IDENTITY and no inbound.send", () => {
		const outcome = adaptRecord({
			stage: "execute_turn_prelude_enter",
			origin: "explicit_user",
			sessionId: "S-04",
		})
		expect(outcome.status).toBe("INSUFFICIENT_IDENTITY")
		expect("elmMsg" in outcome).toBe(false)
	})

	test("ELS02-05: terminal_committed without terminalKind yields INSUFFICIENT_IDENTITY", () => {
		const outcome = adaptRecord({
			stage: "terminal_committed",
			origin: "background_terminal",
			jobId: "J-05",
			ownerId: "O-05",
			sessionId: "S-05",
		})
		expect(outcome.status).toBe("INSUFFICIENT_IDENTITY")
		expect("elmMsg" in outcome).toBe(false)
	})

	test("ELS02-06: S1 and S2 maintain independent Elm models across interleaving", async () => {
		const k1 = loadKernel(KERNEL_PATH)
		const k2 = loadKernel(KERNEL_PATH)
		const s1: Array<Record<string, unknown>> = [
			{ stage: "task_started", origin: "explicit_user", sessionId: "S1", taskId: "S1" },
			{ stage: "run_turn_started", origin: "explicit_user", sessionId: "S1", runId: "R1" },
			{
				stage: "submit_and_exit_seen",
				origin: "pending_prompt_drain",
				sessionId: "S1",
				taskId: "S1",
				submitId: "sub-1",
			},
		]
		const s2: Array<Record<string, unknown>> = [
			{ stage: "task_started", origin: "explicit_user", sessionId: "S2", taskId: "S2" },
			{ stage: "run_turn_started", origin: "explicit_user", sessionId: "S2", runId: "R2" },
		]
		let m1: Record<string, unknown> | null = null
		let m2: Record<string, unknown> | null = null
		for (let i = 0; i < Math.max(s1.length, s2.length); i++) {
			if (i < s1.length) {
				const st = lastState(await sendDirect(k1, s1[i]!))
				if (st) m1 = st.model
			}
			if (i < s2.length) {
				const st = lastState(await sendDirect(k2, s2[i]!))
				if (st) m2 = st.model
			}
		}
		expect(m1?.["activeRun"]).toBe("R1")
		expect(m1?.["submitCount"]).toBe(1)
		expect(m2?.["activeRun"]).toBe("R2")
		expect(m2?.["submitCount"]).toBe(0)
	})

	test("ELS02-07: synchronous source records produce 1:1 in-order outbound correspondence", async () => {
		const kernel = loadKernel(KERNEL_PATH)
		const sessionId = "S-07"
		const events: Array<Record<string, unknown>> = [
			{ stage: "task_started", origin: "explicit_user", sessionId, taskId: sessionId },
			{ stage: "run_turn_started", origin: "explicit_user", sessionId, runId: "R7-1" },
			{
				stage: "submit_and_exit_seen",
				origin: "pending_prompt_drain",
				sessionId,
				taskId: sessionId,
				submitId: "sub-7-1",
			},
			{
				stage: "task_completion_committed",
				origin: "pending_prompt_drain",
				sessionId,
				taskId: sessionId,
				completionId: "c-7-1",
			},
			{ stage: "agent_turn_done", origin: "explicit_user", sessionId, runId: "R7-1" },
		]
		const sourceStages: string[] = []
		const tags: string[] = []
		const states: Array<Record<string, unknown>> = []
		for (const e of events) {
			const outcome = adaptRecord(e)
			expect(outcome.status).toBe("DIRECT")
			if (outcome.status !== "DIRECT") return
			sourceStages.push(String(e.stage))
			tags.push(String(outcome.elmMsg.tag))
			kernel.send(outcome.elmMsg)
			await flushKernel()
			const st = lastState(kernel.drainOutbound())
			if (st) states.push(st.model)
		}
		expect(sourceStages).toEqual([
			"task_started",
			"run_turn_started",
			"submit_and_exit_seen",
			"task_completion_committed",
			"agent_turn_done",
		])
		expect(tags).toEqual([
			"task_started",
			"run_started",
			"submit_and_exit_seen",
			"task_completion_committed",
			"agent_turn_done",
		])
		expect(states.length).toBe(events.length)
	})

	test("ELS02-08: a sequence reaching completion keeps the documented Elm model shape", async () => {
		const kernel = loadKernel(KERNEL_PATH)
		const sessionId = "S-08"
		const events: Array<Record<string, unknown>> = [
			{ stage: "task_started", origin: "explicit_user", sessionId, taskId: sessionId },
			{ stage: "run_turn_started", origin: "explicit_user", sessionId, runId: "R8" },
			{
				stage: "task_completion_committed",
				origin: "pending_prompt_drain",
				sessionId,
				taskId: sessionId,
				completionId: "c-8",
			},
		]
		let model: Record<string, unknown> | null = null
		for (const e of events) {
			const st = lastState(await sendDirect(kernel, e))
			if (st) model = st.model
		}
		expect(model).not.toBeNull()
		expect(Object.keys(model ?? {}).sort()).toEqual(
			[
				"activeRun",
				"commitReadyRun",
				"committedCompletion",
				"completionAuthorized",
				"holdReasons",
				"jobRunningCount",
				"pendingPromptCount",
				"presentedCompletion",
				"scheduledContinuationCount",
				"submitCount",
				"task",
			].sort(),
		)
	})

	test("ELS02-09 (negative control): a non-existent kernel path fails closed at the shared loader", () => {
		expect(() =>
			loadKernel(path.join(REPO_ROOT, "apps/vscode/elm/completion-authority/vendor/does-not-exist.js")),
		).toThrow(/KERNEL_LOAD_FAIL/)
	})

	test("ELS02-10: a fresh kernel instance starts from the empty Elm model", async () => {
		const kernel = loadKernel(KERNEL_PATH)
		const st = lastState(
			await sendDirect(kernel, {
				stage: "task_started",
				origin: "explicit_user",
				sessionId: "S-10-fresh",
				taskId: "S-10-fresh",
			}),
		)
		const model = st?.model ?? {}
		expect(model["task"]).toBe("active")
		expect(model["activeRun"]).toBeNull()
		expect(model["submitCount"]).toBe(0)
		expect(model["committedCompletion"]).toBeNull()
	})
})
