/**
 * ACT-CLINEMM-DETERMINISTIC-QUALIFICATION-DOGFOOD-ACTIVATION-01 (DQDA-01) — CONSERVATION PROBES.
 *
 * Complements 01/02 with the non-dogfood and prerequisite controls that can be
 * established from the production resolver without creating a task.
 */
import {
	isQualificationAdmissionIncompatible,
	resolveEffectiveExecutionPolicy,
} from "../../../apps/vscode/src/sdk/task-work-ledger/activation-policy";

const SWITCH = "CLINEMM_TWL_EXECUTABLE_QUALIFICATION";
const DEMONSTRATION = "CLINEMM_TWL_QUALIFICATION_DEMONSTRATION";
const LEDGER = "CLINEMM_TASK_WORK_LEDGER";

function clear(): void {
	delete process.env[SWITCH];
	delete process.env[DEMONSTRATION];
	delete process.env[LEDGER];
	delete process.env.CLINEMM_RUNTIME_PROFILE;
}

function dump(label: string): void {
	const policy = resolveEffectiveExecutionPolicy({});
	process.stdout.write(
		`${label}: qualification=${policy.executableQualification.enabled}/${policy.executableQualification.source}` +
			` profile=${policy.executableQualificationProfile.profile}/${policy.executableQualificationProfile.source}` +
			` ledger=${policy.taskWorkLedger.enabled}/${policy.taskWorkLedger.source}` +
			` incompatible=${isQualificationAdmissionIncompatible(policy)}\n`,
	);
}

// DQDA-C10 — non-dogfood default.
clear();
dump("C10 non-dogfood default (env unset)");

// DQDA-C11 — non-dogfood explicit activation: precedence preserved.
clear();
process.env[SWITCH] = "1";
process.env[DEMONSTRATION] = "experimental-demonstration";
process.env[LEDGER] = "1";
dump("C11 non-dogfood explicit activation");

// DQDA-C01 comparison — dogfood default is EXACTLY the non-dogfood default.
clear();
process.env.CLINEMM_RUNTIME_PROFILE = "dogfood";
dump("C01 dogfood default (env unset)");

// DQDA-C08 — explicit operator opt-out wins over the dogfood profile.
clear();
process.env.CLINEMM_RUNTIME_PROFILE = "dogfood";
process.env[SWITCH] = "0";
dump("C08 dogfood + explicit opt-out =0");

// Invalid / unsupported profile selection is an explicit `none`, never a PASS.
clear();
process.env[SWITCH] = "1";
process.env[LEDGER] = "1";
process.env[DEMONSTRATION] = "1";
dump(
	"C07 unsupported profile token '1' => explicit none, requirement retained",
);

// DQDA-C09 — TWL disabled while qualification requested: truthful refusal.
clear();
process.env[SWITCH] = "1";
dump("C09 qualification requested with TWL disabled");

clear();
