import { describe, expect, it } from "vitest";
import { buildClineSystemPrompt } from "./cline";
import {
	ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES,
	buildClineSystemPromptForScaffoldAblation,
} from "./experimental/scaffold-ablation";
import {
	ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES,
	CLINE_SYSTEM_PROMPT_ACT_MODE,
} from "./system/act";
import { FROZEN_INCUMBENT_ACT_MODE_PROMPT_BODY } from "./system/act-mode-incumbent-prompt.fixture";

/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — the executable conservation
 * witnesses for the bounded cognitive-scaffold ablation.
 *
 * EVIDENCE CLASS: STRUCTURAL (executed against the REAL production assembly
 * seam `buildClineSystemPrompt`, not a reconstructed prompt).
 *
 * These witnesses establish:
 *   W3.1 incumbent conservation (byte equality with the frozen pre-change bytes),
 *   W3.2 the positive contrast (treatment B really suppresses the family),
 *   W3.3 protected-content conservation (requirements, authority, facts survive),
 *   W3.5 adversarial witnesses (invalid configuration fails closed; no leakage).
 */

const BASE_OPTIONS = {
	ide: "VS Code",
	workspaceRoot: "/workspace/project",
	workspaceName: "project",
	platform: "linux",
} as const;

const RULES = "# Rules\n## house-style\nUse tabs.";

describe("W3.1 — incumbent conservation", () => {
	it("renders the Act-mode base prompt byte-identically to the frozen pre-change bytes", () => {
		expect(CLINE_SYSTEM_PROMPT_ACT_MODE).toBe(FROZEN_INCUMBENT_ACT_MODE_PROMPT_BODY);
	});

	it("renders the incumbent TREATMENT A through the production assembly seam", () => {
		const incumbent = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"incumbent",
		);
		// The incumbent arm IS the production prompt, not a reconstruction of it.
		expect(incumbent).toBe(buildClineSystemPrompt({ ...BASE_OPTIONS, mode: "act" }));
	});

	it("keeps the incumbent prompt unchanged when the experiment is never invoked", () => {
		// The default-off property: the production constant carries the family,
		// so no production caller can be affected by the experiment.
		expect(buildClineSystemPrompt({ ...BASE_OPTIONS, mode: "act" })).toContain(
			ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES,
		);
	});
});

describe("W3.2 — positive contrast witness", () => {
	it("SUPPRESSES the execution-transition family in treatment B", () => {
		const reduced = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"reduced-cognitive-scaffold",
		);
		expect(reduced).not.toContain(ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES);
		for (const marker of [
			"Gather the minimum context sufficient for the next correct action.",
			"Prefer executable evidence over additional deliberation.",
			"Do not reread unchanged source ranges",
			"For implementation tasks, aim to make the first meaningful source",
			"Keep planning brief.",
		]) {
			expect(reduced).not.toContain(marker);
		}
	});

	it("PRESERVES the same family in treatment A", () => {
		const incumbent = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"incumbent",
		);
		expect(incumbent).toContain(ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES);
	});

	it("produces a STRICTLY SHORTER treatment B prompt (the family is the only difference)", () => {
		const incumbent = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"incumbent",
		);
		const reduced = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"reduced-cognitive-scaffold",
		);
		expect(reduced.length).toBeLessThan(incumbent.length);
		expect(incumbent.length - reduced.length).toBe(
			ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES.length + 2,
		);
	});
});

describe("W3.3 — protected-content conservation", () => {
	const PROTECTED_MARKERS = [
		// Completion / verification obligations.
		"Always verify the files you have edited or created at the end of the task",
		"Always validate the new unit test at the end including running the code if possible for live feedback.",
		"IMPORTANT: Always includes tool calls in your response until the task is completed.",
		"When you have completed the task, please provide a summary of what you did",
		// Absolute-path requirement.
		"Always use absolute paths when referring to files.",
		// Convention / capability requirements.
		"Always adhere to existing code conventions and patterns.",
		"Use only libraries and frameworks that are confirmed to be in use in the current codebase.",
		"Provide complete and functional code without omissions or placeholders.",
		// The runtime-channel description (mode tags).
		"<user_input mode=",
	];

	it("conserves every requirement-bearing clause in BOTH arms", () => {
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const prompt = buildClineSystemPromptForScaffoldAblation(
				{ ...BASE_OPTIONS, mode: "act" },
				treatment,
			);
			for (const marker of PROTECTED_MARKERS) {
				expect(prompt, `${treatment}: ${marker}`).toContain(marker);
			}
		}
	});

	it("conserves the repository rules section in BOTH arms", () => {
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const prompt = buildClineSystemPromptForScaffoldAblation(
				{ ...BASE_OPTIONS, mode: "act", rules: RULES },
				treatment,
			);
			expect(prompt, treatment).toContain("# Rules");
			expect(prompt, treatment).toContain("## house-style");
			expect(prompt, treatment).toContain("Use tabs.");
		}
	});

	it("conserves the workspace metadata and environment block in BOTH arms", () => {
		for (const treatment of ["incumbent", "reduced-cognitive-scaffold"] as const) {
			const prompt = buildClineSystemPromptForScaffoldAblation(
				{
					...BASE_OPTIONS,
					mode: "act",
					providerId: "cline",
					metadata: JSON.stringify({
						workspaces: { "/workspace/project": { hint: "project" } },
					}),
				},
				treatment,
			);
			expect(prompt, treatment).toContain("# Workspace Configuration");
			expect(prompt, treatment).toContain("1. Platform: linux");
			expect(prompt, treatment).toContain(
				"4. Working Directory: /workspace/project",
			);
		}
	});

	it("leaves the plan-mode and yolo-mode prompts UNCHANGED in both arms", () => {
		for (const mode of ["plan", "yolo"] as const) {
			const incumbent = buildClineSystemPromptForScaffoldAblation(
				{ ...BASE_OPTIONS, mode },
				"incumbent",
			);
			const reduced = buildClineSystemPromptForScaffoldAblation(
				{ ...BASE_OPTIONS, mode },
				"reduced-cognitive-scaffold",
			);
			expect(reduced, mode).toBe(incumbent);
			expect(reduced, mode).toBe(buildClineSystemPrompt({ ...BASE_OPTIONS, mode }));
		}
	});

	it("keeps the plan-mode no-execution contract intact in plan mode", () => {
		const prompt = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "plan" },
			"reduced-cognitive-scaffold",
		);
		expect(prompt).toContain("Do NOT edit files, write code, run destructive commands");
	});
});

describe("W3.5 — adversarial witnesses", () => {
	it("fails closed on an invalid experimental configuration", () => {
		expect(() =>
			buildClineSystemPromptForScaffoldAblation(
				{ ...BASE_OPTIONS, mode: "act" },
				"not-a-treatment" as never,
			),
		).toThrow(/Unknown scaffold ablation treatment/);
	});

	it("does NOT leak experimental state into an incumbent execution", () => {
		// Render the reduced arm FIRST, then the incumbent arm: the incumbent
		// must be unaffected by any prior experimental rendering.
		buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"reduced-cognitive-scaffold",
		);
		const incumbentAfter = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"incumbent",
		);
		expect(incumbentAfter).toBe(
			buildClineSystemPrompt({ ...BASE_OPTIONS, mode: "act" }),
		);
		expect(incumbentAfter).toContain(ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES);
	});

	it("CANNOT suppress protected guidance through the experimental seam", () => {
		// There is no experimental knob that removes a requirement-bearing
		// clause: the only reduced base prompt is the one without the
		// execution-transition family, and it retains every obligation.
		const reduced = buildClineSystemPromptForScaffoldAblation(
			{ ...BASE_OPTIONS, mode: "act" },
			"reduced-cognitive-scaffold",
		);
		expect(reduced).toContain(
			"IMPORTANT: Always includes tool calls in your response until the task is completed.",
		);
		expect(reduced).toContain(
			"Always verify the files you have edited or created at the end of the task",
		);
	});

	it("does NOT change the ACT base prompt constant itself", () => {
		// The production constant is unaffected by the experiment: the reduced
		// prompt is a SEPARATE derived constant.
		expect(CLINE_SYSTEM_PROMPT_ACT_MODE).toBe(FROZEN_INCUMBENT_ACT_MODE_PROMPT_BODY);
		expect(ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES).not.toBe(
			CLINE_SYSTEM_PROMPT_ACT_MODE,
		);
	});
});
