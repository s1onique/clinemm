/**
 * ACT-CLINEMM-INTERACTIVE-TOOL-COEXISTENCE-01 (W0 RED + W2 qualification).
 *
 * W0 RED (this file's history): the LIVE dogfood
 * `manual-incident-mxcbsp2z-1-40ikd4` (runtime 4.1.26-44c3eb36d, model
 * MiniMax-M3) reported that `ask_question` was ABSENT from the model-visible
 * tool set while `submit_and_exit` was PRESENT.
 *
 * The defect is a CAPABILITY-REGISTRATION coupling in `createDefaultTools`:
 *
 *   if (enableAskQuestion && executors.askQuestion && !submitExecutor)
 *
 * The `!submitExecutor` clause suppresses the structured operator-interaction
 * tool whenever terminal completion is available. It was introduced by commit
 * 4ba11c3ce ("fix: wire submit_and_exit completion policy (#9)") as a
 * HISTORICAL IMPLEMENTATION CONSTRAINT — not an executor invariant: the ask
 * executor (`ToolExecutors.askQuestion`) and the submit executor
 * (`ToolExecutors.submit`) are INDEPENDENT executors, and the VS Code host
 * wires BOTH independently
 * (`apps/vscode/src/sdk/vscode-session-host.ts:412-413` askQuestion,
 * `:440` submit).
 *
 * The exclusion is NOT an intentional headless policy: the headless
 * discriminator that already exists is the AVAILABILITY of the ask executor
 * itself (`executors.askQuestion`). A headless host supplies no ask executor,
 * so it registers no `ask_question` regardless of the submit gate.
 *
 * This file asserts the FINAL MODEL-VISIBLE tool set (the array returned by
 * the real registration path), not an intermediate configuration object.
 */

import { describe, expect, it, vi } from "vitest";
import { createDefaultTools } from "./definitions";

/**
 * The effective interactive Factory configuration, as produced by the real
 * VS Code host wiring:
 *
 *  - `enableAskQuestion: true`  — ToolPresets.act / ToolPresets.plan both
 *    carry `enableAskQuestion: true` (`presets.ts:33`, `:53`), and the VS Code
 *    host supplies a real ask executor.
 *  - `enableSubmitAndExit: true` — derived by the VS Code host from
 *    `deriveExplicitCompletionAuthority({ interactive: true, ... })`
 *    (`apps/vscode/src/sdk/cline-session-factory.ts:1653-1662`).
 */
const INTERACTIVE_FACTORY_CONFIG = {
	enableReadFiles: false,
	enableSearch: false,
	enableBash: false,
	enableWebFetch: false,
	enableEditor: false,
	enableSkills: false,
	enableAskQuestion: true,
	enableSubmitAndExit: true,
} as const;

const INTERACTIVE_EXECUTORS = {
	askQuestion: vi.fn(async () => "operator answer"),
	submit: vi.fn(async () => "submitted"),
} as const;

describe("ACT-CLINEMM-INTERACTIVE-TOOL-COEXISTENCE-01 — interactive tool coexistence", () => {
	it("W0 RED (now GREEN): interactive config with both executors registers BOTH submit_and_exit and ask_question", () => {
		const toolNames = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			executors: {
				askQuestion: INTERACTIVE_EXECUTORS.askQuestion,
				submit: INTERACTIVE_EXECUTORS.submit,
			},
		}).map((tool) => tool.name);

		// The reported live observation was: submit_and_exit PRESENT,
		// ask_question ABSENT. Both are now present.
		expect(toolNames).toContain("submit_and_exit");
		expect(toolNames).toContain("ask_question");
	});

	// -------------------------------------------------------------------------
	// W2 required-case matrix. Every case asserts the FINAL MODEL-VISIBLE tool
	// set (the array returned by the real registration path), not an
	// intermediate configuration object.
	// -------------------------------------------------------------------------

	it("registers both tools when interactive, ask enabled, submit enabled, both executors available", () => {
		const toolNames = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			executors: {
				askQuestion: async () => "operator answer",
				submit: async () => "submitted",
			},
		}).map((tool) => tool.name);

		expect(toolNames).toContain("ask_question");
		expect(toolNames).toContain("submit_and_exit");
	});

	it("preserves existing ask behaviour when interactive, ask enabled, submit disabled", () => {
		const tools = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			enableSubmitAndExit: false,
			executors: {
				askQuestion: async () => "operator answer",
				submit: async () => "submitted",
			},
		});
		const toolNames = tools.map((tool) => tool.name);

		expect(toolNames).toContain("ask_question");
		expect(toolNames).not.toContain("submit_and_exit");
	});

	it("introduces no human-input wait when headless (no ask executor) and submit enabled", () => {
		// A HEADLESS host supplies NO ask executor. That executor-availability
		// discriminator — not the submit gate — is what keeps `ask_question`
		// out of a headless tool set.
		const toolNames = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			executors: {
				submit: async () => "submitted",
			},
		}).map((tool) => tool.name);

		expect(toolNames).toContain("submit_and_exit");
		expect(toolNames).not.toContain("ask_question");
	});

	it("keeps ask absent when ask is disabled", () => {
		const toolNames = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			enableAskQuestion: false,
			executors: {
				askQuestion: async () => "operator answer",
				submit: async () => "submitted",
			},
		}).map((tool) => tool.name);

		expect(toolNames).not.toContain("ask_question");
		expect(toolNames).toContain("submit_and_exit");
	});

	it("keeps ask absent when the ask executor is unavailable", () => {
		const toolNames = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			executors: {
				submit: async () => "submitted",
			},
		}).map((tool) => tool.name);

		expect(toolNames).not.toContain("ask_question");
		expect(toolNames).toContain("submit_and_exit");
	});

	it("fabricates no submit capability when submit is disabled", () => {
		const toolNames = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			enableSubmitAndExit: false,
			executors: {
				askQuestion: async () => "operator answer",
				submit: async () => "submitted",
			},
		}).map((tool) => tool.name);

		expect(toolNames).not.toContain("submit_and_exit");
		expect(toolNames).toContain("ask_question");
	});

	it("keeps submit_and_exit's completion lifecycle intact while ask_question coexists", () => {
		const tools = createDefaultTools({
			...INTERACTIVE_FACTORY_CONFIG,
			executors: {
				askQuestion: async () => "operator answer",
				submit: async () => "submitted",
			},
		});

		const submitTool = tools.find((tool) => tool.name === "submit_and_exit");
		expect(submitTool).toBeDefined();
		expect(submitTool?.lifecycle).toEqual({ completesRun: true });

		const askTool = tools.find((tool) => tool.name === "ask_question");
		expect(askTool).toBeDefined();
		// ask_question is NOT a completion tool: it must not terminate the run.
		expect(askTool?.lifecycle).toBeUndefined();
	});
});
