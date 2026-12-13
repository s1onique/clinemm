/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W4) —
 * THE HOST-DECLARED CHECK THE OPERATOR CAN SELECT.
 *
 * `activation-policy.ts` resolves the operator's SELECTION (a closed catalog
 * identity, read from `CLINEMM_TWL_LOCAL_QUALIFICATION`). This module turns that
 * selection into the host-capability CHECK the attach seam consumes.
 *
 * WHY IT IS A SEPARATE MODULE: the policy module must stay free of producer
 * dependencies, and the producer module must stay free of policy. This is the
 * one place that composes them, and it composes nothing else.
 *
 * WHAT IT CANNOT DO:
 *   - it never reads an executable, argv, working directory or deadline from the
 *     environment: every field is HOST data from the catalog below;
 *   - it never establishes the task REQUIREMENT (that stays the operator's own
 *     `CLINEMM_TWL_EXECUTABLE_QUALIFICATION` mandate);
 *   - it returns `undefined` whenever the selected check cannot be declared at
 *     all (no Bun runtime on this host), which leaves the qualification unproven
 *     — the truthful state — rather than substituting another command.
 */

import { accessSync, constants } from "node:fs"
import path from "node:path"

import { resolveLocalQualificationSelection } from "./activation-policy"
import {
	declareAuthorizedLocalCheck,
	type TWLAuthorizedLocalCheck,
	type TWLLocalAssuranceRequirement,
} from "./local-working-copy-qualification"

/** The contract the attach seam consumes. */
export interface TWLLocalQualificationContractSetting {
	readonly check: TWLAuthorizedLocalCheck
	readonly requiredAssurance: TWLLocalAssuranceRequirement
}

/** The Bun runtime this host can actually execute a repository gate with. */
function resolveBunExecutable(): string | null {
	if (path.basename(process.execPath).toLowerCase().includes("bun")) return process.execPath
	for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
		if (directory.length === 0) continue
		const candidate = path.join(directory, process.platform === "win32" ? "bun.exe" : "bun")
		try {
			accessSync(candidate, constants.X_OK)
			return candidate
		} catch {
			// keep looking
		}
	}
	return null
}

/**
 * Resolve the HOST-AUTHORIZED local qualification contract the operator
 * selected, or `undefined` when nothing was selected or nothing can be declared.
 */
export function resolveAuthorizedLocalQualificationContract(): TWLLocalQualificationContractSetting | undefined {
	if (resolveLocalQualificationSelection().selection === "none") return undefined
	const executable = resolveBunExecutable()
	// NO BUN RUNTIME IS NOT A SUBSTITUTION OPPORTUNITY: the selected check cannot
	// be declared, so no contract exists and the qualification stays unproven.
	if (executable === null) return undefined
	return {
		check: declareAuthorizedLocalCheck({
			checkId: "repository-hygiene",
			executable,
			argv: ["test", "./factory/scripts/repository-hygiene.test.ts"],
			cwdRelative: "",
			executionDeadlineMs: 180_000,
			successCriterion: "exit_status_zero",
			relevantPaths: ["factory/scripts"],
		}),
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
	}
}
