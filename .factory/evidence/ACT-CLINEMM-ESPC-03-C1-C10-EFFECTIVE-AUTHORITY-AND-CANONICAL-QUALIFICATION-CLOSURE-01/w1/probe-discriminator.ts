import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import {
	foldExecutionRound,
	decideExecutionStagnation,
	applyExecutionStagnationDecision,
	createExecutionStagnationAccounting,
	isCorrectiveInstructionAvailable,
	resolveRunWideRecoveryAuthorityRetired,
	resolveAbsoluteRecoveryCeiling,
	type ExecutionStagnationAccounting,
	type ExecutionStagnationPolicy,
	type ExecutionStagnationContainment,
	type ExecutionRoundObservation,
} from "../../../../sdk/packages/shared/src/agents/execution-stagnation.ts";

const repo = process.cwd();
const sha256 = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex");

const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repo, encoding: "utf8" }).trim();
const tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: repo, encoding: "utf8" }).trim();
console.log(`ENTRY head=${head} tree=${tree}`);

const PROD = "sdk/packages/shared/src/agents/execution-stagnation.ts";
console.log(`production ${PROD} sha256=${sha256(readFileSync(join(repo, PROD)))}`);

// The actual production policy shape normalised by the reviewed discriminator:
// enabled threshold 5, episode allowance 2, historical run limit 4.
const policy: ExecutionStagnationPolicy = {
	unproductiveRoundThreshold: 5,
	maxRecoveryInstructions: 2,
	maxTotalRecoveryInstructions: 4,
	enabled: true,
};
console.log(
	`policy threshold=${policy.unproductiveRoundThreshold} episode=${policy.maxRecoveryInstructions} ` +
		`absoluteCeiling=${resolveAbsoluteRecoveryCeiling(policy)} enabled=${policy.enabled}`,
);

// The MIGRATED composition is the actual qualified construction boundary:
// finite task-global logical authority in force AND single-agent execution.
const MIGRATED: ExecutionStagnationContainment = {
	finiteTaskGlobalLogicalAuthority: true,
	singleAgentExecution: true,
};
const LEGACY: ExecutionStagnationContainment | undefined = undefined;

console.log(
	`containment legacy.retired=${resolveRunWideRecoveryAuthorityRetired(LEGACY)} ` +
		`migrated.retired=${resolveRunWideRecoveryAuthorityRetired(MIGRATED)}`,
);

// PRE-ROUND state as reviewed: streak 4, over-bound 3, episode charges 0,
// run charges 4, novelty entitlement fully spent at 150.
const preRound: ExecutionStagnationAccounting = {
	...createExecutionStagnationAccounting(),
	unproductiveRounds: 4,
	instructionsInjected: 0,
	runInstructionsInjected: 4,
	noveltyAdvances: 150,
	exhaustedContinuationRounds: 3,
};

const report = (label: string, a: ExecutionStagnationAccounting): void => {
	console.log(
		`${label} streak=${a.unproductiveRounds} overBound=${a.exhaustedContinuationRounds} ` +
			`episodeCharges=${a.instructionsInjected} runCharges=${a.runInstructionsInjected} ` +
			`noveltyAdvances=${a.noveltyAdvances}`,
	);
};

report("PRE      ", preRound);

// Fold a genuine NON-ADVANCING round (no tool call, no new observation).
const nonadvance: ExecutionRoundObservation = {
	productivity: "idle",
	toolNames: [],
	editAttempts: 0,
	successfulEdits: 0,
};
const folded = foldExecutionRound(preRound, nonadvance);
report("FOLDED   ", folded);

// Legacy admission: run-scoped ceiling already at 4 == absolute ceiling 4.
const legacyDecision = decideExecutionStagnation(folded, policy, LEGACY);
console.log(`LEGACY   admission=${legacyDecision.kind}`);
if (legacyDecision.kind === "allowance_exhausted") {
	console.log(`LEGACY   reason=${legacyDecision.reason ?? "<default>"}`);
}

// Migrated admission: the run-wide counter is OBSERVATIONAL ONLY; the episode
// allowance (0 < 2) independently admits the injection.
const migratedDecision = decideExecutionStagnation(folded, policy, MIGRATED);
console.log(`MIGRATED admission=${migratedDecision.kind}`);

const migratedPost = applyExecutionStagnationDecision(folded, migratedDecision);
report("POST     ", migratedPost);

// Effective episode headroom before/after the migrated injection.
const headroom = (a: ExecutionStagnationAccounting, c: ExecutionStagnationContainment | undefined): number =>
	Math.max(0, policy.maxRecoveryInstructions - a.instructionsInjected) +
	(c === undefined ? 0 : 0) * 1; // episode headroom is mode-independent
console.log(
	`EFFECTIVE episodeHeadroom PRE=${headroom(folded, MIGRATED)} POST=${headroom(migratedPost, MIGRATED)} ` +
		`legacyEpisodeHeadroom=${Math.max(0, policy.maxRecoveryInstructions - folded.instructionsInjected)}`,
);

// The legacy MinAuthority is ZERO at BOTH endpoints, so a rank built on it is
// constant on this pair and cannot show a decrease.
const legacyMinAuthority = (a: ExecutionStagnationAccounting): number =>
	Math.min(
		Math.max(0, policy.maxRecoveryInstructions - a.instructionsInjected),
		Math.max(0, policy.maxTotalRecoveryInstructions! - a.runInstructionsInjected),
	);
console.log(
	`LEGACY_MIN_AUTHORITY PRE=${legacyMinAuthority(folded)} POST=${legacyMinAuthority(migratedPost)}`,
);

// isCorrectiveInstructionAvailable is the SINGLE admission rule; show both modes.
console.log(
	`isCorrectiveInstructionAvailable legacy=${isCorrectiveInstructionAvailable(
		folded.instructionsInjected,
		folded.runInstructionsInjected,
		policy.maxRecoveryInstructions,
		resolveAbsoluteRecoveryCeiling(policy),
		LEGACY,
	)} migrated=${isCorrectiveInstructionAvailable(
		folded.instructionsInjected,
		folded.runInstructionsInjected,
		policy.maxRecoveryInstructions,
		resolveAbsoluteRecoveryCeiling(policy),
		MIGRATED,
	)}`,
);
