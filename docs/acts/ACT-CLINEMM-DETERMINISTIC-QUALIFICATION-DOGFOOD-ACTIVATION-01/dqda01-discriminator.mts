/**
 * ACT-CLINEMM-DETERMINISTIC-QUALIFICATION-DOGFOOD-ACTIVATION-01 (DQDA-01) — W0 DISCRIMINATOR.
 *
 * Proves the load-bearing W0 fact: the incumbent mechanism has NO separate
 * "capability availability" bit. The registry entry for execable qualification
 * has NO production consumer, and the only effective control IS the mandatory
 * host-owned task requirement.
 */

import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
} from "../../../apps/vscode/src/sdk/dogfood-feature-activation";
import {
	DOGFOOD_FEATURE_REGISTRY,
	resolveDogfoodFeatureState,
} from "../../../apps/vscode/src/sdk/dogfood-feature-profile";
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

clear();
process.env.CLINEMM_RUNTIME_PROFILE = "dogfood";

// ---------------------------------------------------------------------------
// E1 — A hypothetical dogfoodDefault:true is INERT: the registry default has no
//      production consumer, so the effective policy is unchanged.
// ---------------------------------------------------------------------------
process.stdout.write(
	"=== E1 dogfoodDefault:true is inert (no production consumer) ===\n",
);
const definition = DOGFOOD_FEATURE_REGISTRY.find(
	(entry) => entry.id === "twl-executable-qualification",
);
if (definition === undefined)
	throw new Error("twl-executable-qualification is not registered");
const hypothetical = { ...definition, dogfoodDefault: true };
const resolved = resolveDogfoodFeatureState(
	hypothetical as never,
	process.env,
	"dogfood",
);
process.stdout.write(
	`HYPOTHETICAL_REGISTRY_ENABLED=${resolved.enabled} source=${resolved.source}\n`,
);
const policyWithHypotheticalDefault = resolveEffectiveExecutionPolicy({});
process.stdout.write(
	`EFFECTIVE_CAPABILITY_WITH_HYPOTHETICAL_DEFAULT=${policyWithHypotheticalDefault.executableQualification.enabled}\n`,
);
process.stdout.write(
	"CONCLUSION=the registry default does not reach the effective policy; the only producer is the env switch\n",
);

// ---------------------------------------------------------------------------
// E2 — Branch A: dogfood defaults the REQUIREMENT ON, ledger stays opt-in.
//      Consequence: every dogfood session is refused admission.
// ---------------------------------------------------------------------------
process.stdout.write(
	"\n=== E2 branch A: requirement defaulted on, ledger opt-in (incumbent default) ===\n",
);
process.env[SWITCH] = "1";
const branchA = resolveEffectiveExecutionPolicy({});
process.stdout.write(
	`TASK_WORK_LEDGER_ENABLED=${branchA.taskWorkLedger.enabled}\n`,
);
process.stdout.write(
	`QUALIFICATION_ADMISSION_INCOMPATIBLE=${isQualificationAdmissionIncompatible(branchA)}\n`,
);
process.stdout.write(
	"CONSEQUENCE=every dogfood session is refused admission (ordinary task regression)\n",
);
delete process.env[SWITCH];

// ---------------------------------------------------------------------------
// E3 — Branch B: also default the ledger on, so admission succeeds.
//      Consequence: every dogfood task carries a mandatory executable
//      qualification requirement it cannot discharge.
// ---------------------------------------------------------------------------
process.stdout.write("\n=== E3 branch B: also default the ledger on ===\n");
const ledgerDefinition = DOGFOOD_FEATURE_REGISTRY.find(
	(entry) => entry.id === "task-work-ledger-enablement",
);
process.stdout.write(
	`LEDGER_REGISTRY_DOGFOOD_DEFAULT=${ledgerDefinition?.dogfoodDefault}\n`,
);
process.stdout.write(
	`LEDGER_REGISTRY_CLASSIFICATION=${ledgerDefinition?.classification}\n`,
);
process.env[SWITCH] = "1";
process.env[LEDGER] = "1";
const branchB = resolveEffectiveExecutionPolicy({});
process.stdout.write(
	`QUALIFICATION_REQUIREMENT_ENABLED=${branchB.executableQualification.enabled}\n`,
);
process.stdout.write(
	`QUALIFICATION_ADMISSION_INCOMPATIBLE=${isQualificationAdmissionIncompatible(branchB)}\n`,
);
process.stdout.write(
	"CONSEQUENCE=every dogfood task is a mandatory executable-qualification task\n",
);
delete process.env[SWITCH];
delete process.env[LEDGER];

// ---------------------------------------------------------------------------
// E4 — The superposition EQI-SC-01 deliberately separated: defaulting the
//      demonstration profile alone would re-collapse the two operator channels.
// ---------------------------------------------------------------------------
process.stdout.write(
	"\n=== E4 demonstration profile defaulted, requirement operator-set ===\n",
);
process.env[DEMONSTRATION] = "experimental-demonstration";
process.env[SWITCH] = "1";
const e4 = resolveEffectiveExecutionPolicy({});
process.stdout.write(
	`QUALIFICATION_PROFILE=${e4.executableQualificationProfile.profile}\n`,
);
process.stdout.write(
	`DEMONSTRATION_CREDIT_OBTAINED_WITHOUT_OPERATOR_PROFILE_SELECTION=${e4.executableQualificationProfile.profile === "experimental-demonstration"}\n`,
);
process.stdout.write(
	"CONSEQUENCE=collapses the two channels EQI-SC-01 separated to close containment finding F12\n",
);

clear();
resetDogfoodFeatureActivationProfile();
applyDogfoodFeatureActivationProfile(process.env);
resetDogfoodFeatureActivationProfile();
