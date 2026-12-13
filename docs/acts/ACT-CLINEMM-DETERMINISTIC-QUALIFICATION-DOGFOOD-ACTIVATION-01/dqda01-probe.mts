/**
 * ACT-CLINEMM-DETERMINISTIC-QUALIFICATION-DOGFOOD-ACTIVATION-01 (DQDA-01) — W0/W1 PROBE.
 *
 * Establishes, from the ACTUAL production modules, whether the incumbent
 * mechanism can distinguish CAPABILITY AVAILABILITY from a MANDATORY TASK
 * QUALIFICATION REQUIREMENT — the load-bearing question of W0.
 *
 * It mocks nothing: every value below is produced by the production resolver.
 */

import {
	applyDogfoodFeatureActivationProfile,
	resetDogfoodFeatureActivationProfile,
} from "../../../apps/vscode/src/sdk/dogfood-feature-activation";
import {
	DOGFOOD_FEATURE_REGISTRY,
	isDogfoodFeatureEnabled,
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

function report(label: string, fn: () => void): void {
	process.stdout.write(`\n=== ${label} ===\n`);
	fn();
}

// ---------------------------------------------------------------------------
// D1 — Dogfood default: is the capability available at all?
// ---------------------------------------------------------------------------
report("D1 dogfood, no explicit override", () => {
	clear();
	process.env.CLINEMM_RUNTIME_PROFILE = "dogfood";
	const policy = resolveEffectiveExecutionPolicy({});
	process.stdout.write(`RUNTIME_PROFILE=dogfood\n`);
	process.stdout.write(
		`EXECUTABLE_QUALIFICATION_ENABLED=${policy.executableQualification.enabled} source=${policy.executableQualification.source}\n`,
	);
	process.stdout.write(
		`QUALIFICATION_PROFILE=${policy.executableQualificationProfile.profile} source=${policy.executableQualificationProfile.source}\n`,
	);
	process.stdout.write(
		`TASK_WORK_LEDGER_ENABLED=${policy.taskWorkLedger.enabled}\n`,
	);
	process.stdout.write(
		`QUALIFICATION_ADMISSION_INCOMPATIBLE=${isQualificationAdmissionIncompatible(policy)}\n`,
	);
});

// ---------------------------------------------------------------------------
// D2 — What is the registry entry's CURRENT effective dogfood state, and is it
//      consumed by any production activation bit?
// ---------------------------------------------------------------------------
report(
	"D2 registry state of twl-executable-qualification under dogfood",
	() => {
		clear();
		process.env.CLINEMM_RUNTIME_PROFILE = "dogfood";
		const definition = DOGFOOD_FEATURE_REGISTRY.find(
			(entry) => entry.id === "twl-executable-qualification",
		);
		process.stdout.write(`REGISTERED=${definition !== undefined}\n`);
		if (definition !== undefined) {
			process.stdout.write(`CLASSIFICATION=${definition.classification}\n`);
			process.stdout.write(`STABLE_DEFAULT=${definition.stableDefault}\n`);
			process.stdout.write(`DOGFOOD_DEFAULT=${definition.dogfoodDefault}\n`);
			process.stdout.write(`OVERRIDE_ENV_VAR=${definition.overrideEnvVar}\n`);
		}
		const state = resolveDogfoodFeatureState(
			definition as never,
			process.env,
			"dogfood",
		);
		process.stdout.write(
			`RESOLVED_ENABLED=${state.enabled} source=${state.source}\n`,
		);
		process.stdout.write(
			`isDogfoodFeatureEnabled(twl-executable-qualification, dogfood)=${isDogfoodFeatureEnabled(
				"twl-executable-qualification",
				process.env,
				"dogfood",
			)}\n`,
		);
		resetDogfoodFeatureActivationProfile();
		const activation = applyDogfoodFeatureActivationProfile(process.env);
		process.stdout.write(
			`ACTIVATION_STATE_KEYS=${Object.keys(activation).join(",")}\n`,
		);
		process.stdout.write(
			`ACTIVATION_STATE_TWL_KEYS=${Object.keys(activation.twl).join(",")}\n`,
		);
		resetDogfoodFeatureActivationProfile();
	},
);

// ---------------------------------------------------------------------------
// D3 — Does the toggle change the TASK REQUIREMENT rather than capability
//      availability?
// ---------------------------------------------------------------------------
report("D3 requirement switch ON, ledger OFF", () => {
	clear();
	process.env[SWITCH] = "1";
	const policy = resolveEffectiveExecutionPolicy({});
	process.stdout.write(
		`EXECUTABLE_QUALIFICATION_ENABLED=${policy.executableQualification.enabled}\n`,
	);
	process.stdout.write(
		`QUALIFICATION_ADMISSION_INCOMPATIBLE=${isQualificationAdmissionIncompatible(policy)}\n`,
	);
});

// ---------------------------------------------------------------------------
// D4 — Demonstration profile selection gestures at a requirement?
// ---------------------------------------------------------------------------
report("D4 demonstration profile without the requirement", () => {
	clear();
	process.env[DEMONSTRATION] = "experimental-demonstration";
	const policy = resolveEffectiveExecutionPolicy({});
	process.stdout.write(
		`QUALIFICATION_PROFILE=${policy.executableQualificationProfile.profile}\n`,
	);
	process.stdout.write(
		`EXECUTABLE_QUALIFICATION_ENABLED=${policy.executableQualification.enabled}\n`,
	);
});

clear();
