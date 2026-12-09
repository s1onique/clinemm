#!/usr/bin/env bun
/**
 * ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01 (VA-01) — THE MUTATION HARNESS.
 *
 * WHAT THIS IS
 * ------------
 * A bounded, SELF-CONTAINED harness that applies ONE precise, exact-match
 * production mutation at a time, executes the focused suites, records the
 * verdict, and RESTORES the production file from a byte-exact copy.
 *
 * It is the §10.1 option-2 instrument ("small isolated mutation scripts or
 * explicit controlled patches"), chosen because the repository carries NO
 * mutation dependency and the ACT forbids introducing heavyweight tooling
 * without a demonstrated necessity.
 *
 * THE SAFETY CONTRACT
 * -------------------
 *   1. The target file is copied to a backup BEFORE any mutation.
 *   2. A mutation is applied ONLY if its anchor occurs EXACTLY ONCE.
 *   3. The mutated file's SHA-256 is recorded.
 *   4. The focused suites are executed against the mutated source.
 *   5. The backup is restored, and the restored SHA-256 is compared with the
 *      PRE-MUTATION hash. A mismatch is INFRASTRUCTURE_ERROR, never a verdict.
 *   6. The harness exits non-zero if ANY restoration failed.
 *
 * No mutant is ever committed: the harness restores before it returns, and the
 * caller is responsible for the final `git status` check.
 *
 * USAGE
 * -----
 *   bun factory/scripts/va01-mutation-harness.ts <mutant-id|--list|--calibrate>
 *
 * The suite set is supplied by the caller through VA01_SUITE_FILES (a
 * comma-separated list of paths relative to apps/vscode).
 */

import { createHash } from "node:crypto";
import {
	copyFileSync,
	existsSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

const REPO_ROOT = join(import.meta.dir, "..", "..");
const TARGET = join(
	REPO_ROOT,
	"apps",
	"vscode",
	"src",
	"sdk",
	"task-work-ledger",
	"before-tool-admission.ts",
);
const VSCODE_ROOT = join(REPO_ROOT, "apps", "vscode");
const BACKUP = join(REPO_ROOT, "tmp", "va01-mutation-backup.ts");

/** The focused suites, as paths relative to apps/vscode. */
const DEFAULT_SUITES = [
	"src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts",
	"src/sdk/__tests__/post-attestation-completion-liveness01.pacl01.test.ts",
];

interface Mutant {
	readonly id: string;
	readonly invariant: string;
	readonly original: string;
	readonly mutated: string;
	readonly expectedDifference: string;
	readonly safetyRelevant: boolean;
}

/**
 * THE FROZEN MUTATION INVENTORY.
 *
 * Every `original` is the EXACT current source text (tabs preserved). The
 * harness refuses to apply a mutation whose anchor does not occur exactly
 * once, so a mutant can never drift onto unintended code.
 */
const MUTANTS: readonly Mutant[] = [
	{
		id: "M01",
		invariant: "INV-2",
		original:
			'\tif (name === TASK_WORK_LEDGER_TOOL_NAME) return "control_plane"\n',
		mutated: "",
		expectedDifference:
			"the ledger control-plane tool is classified ordinary_work and is DENIED ownerless",
		safetyRelevant: true,
	},
	{
		id: "M02",
		invariant: "INV-2",
		original:
			'\tif (Object.hasOwn(INDEPENDENT_AUTHORITY_TOOLS, name)) return "independent_authority"\n',
		mutated: "",
		expectedDifference:
			"every exempt independent authority is classified ordinary_work and DENIED ownerless",
		safetyRelevant: true,
	},
	{
		id: "M03",
		invariant: "INV-1",
		original:
			'\tif (owner !== null && owner !== undefined) return { admit: true, reason: "allocation_present" }\n',
		mutated:
			'\tif (owner === null && owner === undefined) return { admit: true, reason: "allocation_present" }\n',
		expectedDifference:
			"an ALLOCATED quantum is no longer admitted and falls through to the ownerless denial",
		safetyRelevant: true,
	},
	{
		id: "M04",
		invariant: "INV-3",
		original:
			'\tif (sessionId.length === 0) return { admit: true, reason: "no_session_identity" }\n',
		mutated:
			'\tif (sessionId.length > 0) return { admit: true, reason: "no_session_identity" }\n',
		expectedDifference:
			"an identified session takes the no_session_identity fail-open path instead of being bound",
		safetyRelevant: true,
	},
	{
		id: "M05",
		invariant: "INV-3",
		original: '\tif (!binding) return { admit: true, reason: "no_binding" }\n',
		mutated: '\tif (binding) return { admit: true, reason: "no_binding" }\n',
		expectedDifference:
			"a BOUND session takes the no_binding fail-open path, so an ownerless ordinary call is ADMITTED",
		safetyRelevant: true,
	},
	{
		id: "M06",
		invariant: "INV-6",
		original: '\t\tif (snapshot.suspended === undefined) return "unknown"\n',
		mutated: "",
		expectedDifference:
			"an UNESTABLISHED suspension is read as not-suspended, so a disposed ledger can be reported",
		safetyRelevant: true,
	},
	{
		id: "M07",
		invariant: "INV-6",
		original: '\t\tif (snapshot.suspended) return "ledger_suspended"\n',
		mutated: '\t\tif (!snapshot.suspended) return "ledger_suspended"\n',
		expectedDifference:
			"a SUSPENDED ledger is reported as ledger_suspended only when it is NOT suspended",
		safetyRelevant: true,
	},
	{
		id: "M08",
		invariant: "INV-7",
		original:
			'\t\tif (!TWL_OPEN_ITEM_STATES.has(item.state) && !TWL_DISPOSED_ITEM_STATES.has(item.state)) return "unknown"\n',
		mutated: "",
		expectedDifference:
			"an UNRECOGNIZED state is treated as disposed, so the probe reports all_obligations_settled",
		safetyRelevant: true,
	},
	{
		id: "M09",
		invariant: "INV-5/INV-7",
		original: '\t\t\tif (item.childItemIds === undefined) return "unknown"\n',
		mutated:
			'\t\t\tif (item.childItemIds === undefined) return "all_obligations_settled"\n',
		expectedDifference:
			"an unestablished root child fact yields a FALSE COMPLETION instruction",
		safetyRelevant: true,
	},
	{
		id: "M10",
		invariant: "INV-1",
		original: "\t\t\tif (item.childItemIds.length > 0) continue\n",
		mutated: "\t\t\tif (item.childItemIds.length >= 0) continue\n",
		expectedDifference:
			"a STANDALONE root is always skipped, so outstanding work can be masked as settled",
		safetyRelevant: true,
	},
	{
		id: "M11",
		invariant: "INV-1",
		original: "\t\tif ((item.blockers ?? []).length > 0) continue\n",
		mutated: "",
		expectedDifference: "a BLOCKED item is treated as eligible work",
		safetyRelevant: true,
	},
	{
		id: "M12",
		invariant: "INV-5",
		original:
			'\t\treturn outstanding > 0 ? "outstanding_but_none_eligible" : "all_obligations_settled"\n',
		mutated:
			'\t\treturn outstanding === 0 ? "outstanding_but_none_eligible" : "all_obligations_settled"\n',
		expectedDifference:
			"the two terminal dispositions are INVERTED: outstanding work reports as settled",
		safetyRelevant: true,
	},
];

function sha256(path: string): string {
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function countOccurrences(haystack: string, needle: string): number {
	let count = 0;
	let index = haystack.indexOf(needle);
	while (index !== -1) {
		count += 1;
		index = haystack.indexOf(needle, index + needle.length);
	}
	return count;
}

/** The focused suites to execute, from the environment or the default set. */
function suiteFiles(): string[] {
	const raw = process.env.VA01_SUITE_FILES;
	if (!raw || raw.trim().length === 0) return [...DEFAULT_SUITES];
	return raw
		.split(",")
		.map((entry) => entry.trim())
		.filter((entry) => entry.length > 0);
}

/**
 * Execute the focused suites and report the outcome.
 *
 * The classification follows §10.5 strictly: a failure is only an assertion
 * kill when the run reached a test assertion. A broken discovery, an
 * infrastructure error, or an unrelated failure is INFRASTRUCTURE_ERROR.
 */
async function runSuites(
	label: string,
): Promise<{ exitCode: number; output: string }> {
	const args = [
		join(VSCODE_ROOT, "node_modules", ".bin", "vitest"),
		"run",
		"--config",
		"vitest.config.ts",
		...suiteFiles(),
	];
	const proc = Bun.spawn(args, {
		cwd: VSCODE_ROOT,
		stdout: "pipe",
		stderr: "pipe",
		env: {
			...process.env,
			PATH: `${process.env.HOME}/.bun/bin:/opt/homebrew/bin:${process.env.PATH}`,
		},
	});
	const [stdout, stderr] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
	]);
	const output = `${stdout}\n${stderr}`;
	const exitCode = await proc.exited;
	await writeFileSync(join(REPO_ROOT, "tmp", `va01-${label}.log`), output);
	return { exitCode, output };
}

/**
 * Classify a mutant execution outcome.
 *
 * `SURVIVED` requires that the suite RAN and reported NO failures. A suite that
 * failed to collect, failed to import, or reported an error outside a test
 * assertion is INFRASTRUCTURE_ERROR — never a survivor, and never a kill.
 */
function classify(output: string, exitCode: number): string {
	const noTestFiles = /No test files found/i.test(output);
	const collectionError =
		/Failed to load|Cannot find module|failed to collect/i.test(output);
	if (noTestFiles || collectionError) return "INFRASTRUCTURE_ERROR";
	if (exitCode === 0) return "SURVIVED";
	const assertionFailure =
		/AssertionError|expected .* to be|toBe\(|toEqual\(|toContain\(/i.test(
			output,
		);
	const failedTests = /\d+ failed/i.test(output);
	if (assertionFailure && failedTests) return "KILLED_BY_ASSERTION";
	return "INFRASTRUCTURE_ERROR";
}

/**
 * The PINNED hash of the UNMODIFIED production source.
 *
 * The harness REFUSES to run against any file whose hash differs, and it
 * RESTORES the pinned source before doing anything. This is the self-healing
 * gate that a stale backup cannot defeat: the backup is only ever taken from
 * a file that has already been proven to equal this hash.
 */
const PINNED_PRISTINE_SHA256 =
	"f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b";

async function main(): Promise<void> {
	const arg = process.argv[2];
	if (!arg) {
		console.error(
			"usage: va01-mutation-harness.ts <mutant-id|--list|--calibrate>",
		);
		process.exit(2);
	}
	if (arg === "--list") {
		for (const mutant of MUTANTS) {
			console.log(
				`${mutant.id}\t${mutant.invariant}\t${mutant.safetyRelevant ? "safety" : "non-safety"}`,
			);
		}
		return;
	}

	const isCalibration = arg === "--calibrate";
	const mutant = isCalibration
		? undefined
		: MUTANTS.find((entry) => entry.id === arg);
	if (!isCalibration && !mutant) {
		console.error(`unknown mutant: ${arg}`);
		process.exit(2);
	}

	// 0. SELF-HEAL: the source MUST already be the pinned pristine content.
	// If a previous run was interrupted, the file is restored from git BEFORE
	// any backup is taken, so a stale backup can never become the pristine
	// reference.
	if (!existsSync(TARGET)) {
		console.error(`INFRASTRUCTURE_ERROR: target missing: ${TARGET}`);
		process.exit(3);
	}
	const currentHash = sha256(TARGET);
	if (currentHash !== PINNED_PRISTINE_SHA256) {
		console.error(
			`INFRASTRUCTURE_ERROR: target is not pristine (${currentHash} != ${PINNED_PRESTINE_SHA256}); ` +
				`restoring from git before any mutation`,
		);
		const restore = Bun.spawnSync(["git", "checkout", "--", TARGET], {
			cwd: REPO_ROOT,
		});
		if (restore.exitCode !== 0) {
			console.error(
				"INFRASTRUCTURE_ERROR: could not restore the pristine source; aborting",
			);
			process.exit(5);
		}
		const healedHash = sha256(TARGET);
		if (healedHash !== PINNED_PRISTINE_SHA256) {
			console.error(
				`INFRASTRUCTURE_ERROR: restoration did not reach the pinned hash (${healedHash})`,
			);
			process.exit(5);
		}
		console.log(`HEALED target from git; sha256=${healedHash}`);
	}

	// 1. BACKUP the verified unmodified source.
	copyFileSync(TARGET, BACKUP);
	const pristineHash = sha256(TARGET);
	if (pristineHash !== PINNED_PRISTINE_SHA256) {
		console.error(
			`INFRASTRUCTURE_ERROR: backup does not match the pinned hash (${pristineHash})`,
		);
		process.exit(5);
	}

	try {
		if (isCalibration) {
			const clean = await runSuites("calibration-clean");
			console.log(
				`C1 clean control: exit=${clean.exitCode} verdict=${classify(clean.output, clean.exitCode)}`,
			);
			console.log(`C1 source sha256=${pristineHash}`);
			return;
		}

		const target = mutant as Mutant;
		const original = readFileSync(TARGET, "utf8");
		const occurrences = countOccurrences(original, target.original);
		if (occurrences !== 1) {
			console.log(
				JSON.stringify({
					mutant: target.id,
					verdict: "INVALID_MUTANT",
					reason: `anchor occurs ${occurrences} times, expected exactly 1`,
				}),
			);
			return;
		}
		const mutated = original.replace(target.original, target.mutated);
		writeFileSync(TARGET, mutated);
		const mutantHash = sha256(TARGET);
		console.log(`MUTANT ${target.id} applied; sha256=${mutantHash}`);

		const run = await runSuites(`mutant-${target.id}`);
		const verdict = classify(run.output, run.exitCode);
		console.log(
			JSON.stringify({
				mutant: target.id,
				invariant: target.invariant,
				verdict,
				exitCode: run.exitCode,
				safetyRelevant: target.safetyRelevant,
				expectedDifference: target.expectedDifference,
				mutatedSha256: mutantHash,
			}),
		);
	} finally {
		// 5. RESTORE and 6. VERIFY the restoration byte-exactly.
		copyFileSync(BACKUP, TARGET);
		const restoredHash = sha256(TARGET);
		if (restoredHash !== pristineHash) {
			console.error(
				`INFRASTRUCTURE_ERROR: restoration failed: ${restoredHash} != ${pristineHash}`,
			);
			process.exitCode = 4;
		} else {
			console.log(`RESTORED sha256=${restoredHash} (matches pristine)`);
		}
		rmSync(BACKUP, { force: true });
	}
}

await main();
