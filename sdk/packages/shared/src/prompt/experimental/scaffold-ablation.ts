/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01
 *
 * THE EXPERIMENT-SCOPED COGNITIVE-SCAFFOLD ABLATION OVERRIDE.
 *
 * WHAT THIS IS
 * ------------
 * A DEFAULT-OFF, EXPLICITLY-SELECTED, EXPERIMENT-SCOPED override that omits ONE
 * bounded family of purely prescriptive cognitive guidance from the Act-mode base
 * system prompt:
 *
 *   the Act-mode EXECUTION-TRANSITION CONTRACT (five contiguous paragraphs:
 *   gather the minimum context / prefer executable evidence / do not reread
 *   unchanged source ranges / aim for the first meaningful edit within five
 *   inspection rounds / keep planning brief).
 *
 * WHY THIS FAMILY
 * ---------------
 * The W1 inventory established that this family is the only ALWAYS-PRESENT,
 * model-facing, purely methodological instruction family in the Act-mode request.
 * It carries no authorization, no verification authority, no unique task facts and
 * no durable knowledge, and no runtime enforcement path mirrors it. Every other
 * purely cognitive mechanism found is either conditional (so the contrast would
 * frequently be invisible) or lives inside a tool schema (so changing it would
 * change the capability surface).
 *
 * WHAT THIS IS NOT
 * ----------------
 * It is NOT a product mode, NOT a user-facing profile, and NOT an authority
 * change. It does not touch:
 *
 *   - tool permissions, sandbox restrictions, filesystem or network authority,
 *     user approval requirements (I01);
 *   - evidence authority, provenance, incident identity or verification (I02);
 *   - FWL knowledge integrity or retrieval (I03);
 *   - obligation accounting, settlement requirements or outstanding-work
 *     enforcement (I04);
 *   - background-job lifecycle, continuation, interruption or recovery (I05);
 *   - telemetry, task/session identity or resource accounting (I06);
 *   - externally imposed resource, time and cost limits (I07);
 *   - user intent, repository constraints or acceptance conditions (I08);
 *   - incumbent production callers or configurations (I09);
 *   - the grader, the hidden acceptance fixtures or the promotion decision (I10).
 *
 * It changes ONE thing: the presence of a methodological paragraph block in the
 * model-visible system prompt.
 *
 * DEFAULT-OFF
 * -----------
 * The production constant `CLINE_SYSTEM_PROMPT_ACT_MODE` always renders every
 * clause. This module is reachable only through an explicit call; no mutable
 * global switch exists anywhere in the repository. Removing this file and the
 * `buildClineSystemPromptFromBase` seam restores the previous production source
 * exactly.
 */

import {
	type ClineSystemPromptOptions,
	buildClineSystemPrompt,
	buildClineSystemPromptFromBase,
} from "../cline";
import { DEFAULT_CLINE_SYSTEM_PROMPTS } from "../system";
import {
	ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES,
	CLINE_SYSTEM_PROMPT_ACT_MODE,
} from "../system/act";

/**
 * The two experimental treatment labels.
 *
 * They are EXPERIMENT labels only. They are not product modes and they must not
 * be promoted into a user-facing surface.
 */
export type ScaffoldAblationTreatment =
	| "incumbent"
	| "reduced-cognitive-scaffold";

/**
 * The Act-mode base prompt with the execution-transition clause family OMITTED.
 *
 * Everything else — the preamble, the behavioural reminders, the completion and
 * verification obligations, the placeholder markers — is preserved, so the
 * requirement-bearing content of the prompt is identical in both treatments.
 */
export const ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES = [
	CLINE_SYSTEM_PROMPT_ACT_MODE.replace(
		`\n\n${ACT_PROMPT_EXECUTION_TRANSITION_CLAUSES}`,
		"",
	),
].join("");

/**
 * Render the system prompt for one experimental treatment.
 *
 * ONLY the Act-mode base prompt differs between the treatments. The rules
 * section, the workspace metadata section, the environment block and the
 * placeholder substitution are performed by the SAME production assembly code
 * (`buildClineSystemPromptFromBase`), so no second assembly implementation
 * exists and no other prompt content can drift between the arms.
 *
 * A non-Act mode is rendered identically in both treatments: the experiment
 * ablates an Act-mode family, and inventing an analogue for another mode would
 * be a different experiment.
 */
export function buildClineSystemPromptForScaffoldAblation(
	options: ClineSystemPromptOptions,
	treatment: ScaffoldAblationTreatment,
): string {
	// The incumbent arm is the PRODUCTION prompt, assembled by the production
	// function. It is not a reconstruction.
	if (treatment === "incumbent") {
		return buildClineSystemPrompt(options);
	}
	if (treatment !== "reduced-cognitive-scaffold") {
		// FAIL CLOSED on an unrecognised treatment. An invalid experimental
		// configuration must never silently degrade into the incumbent prompt
		// (which would make the contrast invisible) or into an unknown state.
		throw new Error(
			`Unknown scaffold ablation treatment: ${String(treatment)}. Expected "incumbent" or "reduced-cognitive-scaffold".`,
		);
	}

	// The reduced arm differs ONLY in the Act-mode base prompt. A non-Act
	// mode is rendered exactly as the incumbent: the experiment ablates an
	// Act-mode family, and inventing an analogue for another mode would be a
	// different experiment.
	const basePrompt =
		options.mode === "yolo"
			? DEFAULT_CLINE_SYSTEM_PROMPTS.YOLO
			: options.mode === "plan"
				? DEFAULT_CLINE_SYSTEM_PROMPTS.PLAN
				: ACT_PROMPT_WITHOUT_EXECUTION_TRANSITION_CLAUSES;

	return buildClineSystemPromptFromBase(options, basePrompt);
}
