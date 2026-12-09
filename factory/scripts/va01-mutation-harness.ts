#!/usr/bin/env bun
/**
 * ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01 (VA-01) — CORRECTION-02 —
 * THE MUTATION HARNESS — DISABLED PENDING ISOLATION.
 *
 * WHAT THIS IS
 * ------------
 * The FROZEN INVENTORY of 12 precise, exact-match production mutations, plus
 * the read-only `--list` listing of that inventory.
 *
 * WHAT THIS IS NOT — MUTATION EXECUTION IS DISABLED
 * ---------------------------------------------------
 * The mutation EXECUTION path and the clean-calibration path are DISABLED.
 * They REFUSE, read-only, before ANY worktree is created and before ANY file
 * is created, modified or removed.
 *
 * WHY (the P0 that disabled it)
 * ------------------------------
 * `mirrorDependencyStore()` symlinks each entry of the operator's dependency
 * store into the disposable worktree's `node_modules` — INCLUDING the `@cline`
 * SCOPE DIRECTORY as a single junction to the operator's real
 * `apps/vscode/node_modules/@cline`. `linkWorkspacePackages()` then executes
 * `rmSync()` on each entry UNDER that scope and replaces it with a
 * `symlinkSync()`. Because the scope entry in the worktree is a JUNCTION to
 * the operator's real scope directory, those `rmSync()` calls operate on the
 * OPERATOR'S ACTIVE PACKAGE LINKS: they delete and replace the links in the
 * operator's checkout.
 *
 * The unchanged production file hash and a clean `git status` do NOT prove
 * dependency-tree conservation: `node_modules/` is not tracked, so those two
 * observations are blind to this class of mutation.
 *
 * The mechanism was independently reproduced using Node.js filesystem
 * primitives in a disposable temporary directory.
 *
 * CONSEQUENCE: the harness in its CORRECTION-01 form is NOT safely reusable.
 * It is retained here ONLY as (a) the frozen inventory and (b) the read-only
 * `--list` listing. Building a genuinely isolated execution environment is a
 * SEPARATE, future act and is explicitly OUT OF SCOPE here: the prohibitions
 * for this closure forbid a new isolation implementation.
 *
 * THE PRESERVED CONTRACT (still true of what remains)
 * ---------------------------------------------------
 *   1. The harness NEVER runs `git checkout -- <file>` on the operator's
 *      checkout. There is no automatic restoration path at all.
 *   2. The harness NEVER creates a worktree, never creates a file and never
 *      modifies or removes a file in the operator's checkout. The disabled
 *      execution path refuses BEFORE any such operation.
 *   3. Unknown source content is REFUSED — with NO file modification of any
 *      kind.
 *   4. INFRASTRUCTURE ERRORS are never reported as assertion kills. The
 *      verdict vocabulary is closed: an infrastructure error is its own
 *      verdict and its own exit status.
 *
 * USAGE
 * -----
 *   bun factory/scripts/va01-mutation-harness.ts --list
 *
 * `--list` is READ-ONLY and is the ONLY supported mode. `<mutant-id>` and
 * `--calibrate` are DISABLED and refuse read-only.
 */

import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const REPO_ROOT = join(import.meta.dir, "..", "..");
const TARGET_RELATIVE = join(
	"apps",
	"vscode",
	"src",
	"sdk",
	"task-work-ledger",
	"before-tool-admission.ts",
);
const TARGET = join(REPO_ROOT, TARGET_RELATIVE);
/** This harness's own source, relative to the repository root. */
const HARNESS_RELATIVE = join("factory", "scripts", "va01-mutation-harness.ts");

/**
 * The ACT's OWN deliverables, relative to the repository root.
 *
 * The correction updates these documents and the witness suite in place — the
 * terminal report, the witness/economics records and the witness test file — so
 * a tracked change to one of them is the ACT's own work, not UNEXPECTED DIRT.
 * Everything else that is tracked and modified is still refused.
 */
const OWNED_EVIDENCE_RELATIVES: readonly string[] = [
	join(
		".factory",
		"evidence",
		"ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01",
		"README.md",
	),
	join(
		".factory",
		"evidence",
		"ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01",
		"terminal-report.md",
	),
	join(
		".factory",
		"evidence",
		"ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01",
		"w3-mcdc-witness-matrix.md",
	),
	join(
		".factory",
		"evidence",
		"ACT-CLINEMM-VERIFICATION-AMPLIFICATION-01",
		"w6-w7-economics.md",
	),
	join(
		"apps",
		"vscode",
		"src",
		"sdk",
		"__tests__",
		"task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts",
	),
];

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
 * Execute the focused suites against the given checkout and report the outcome.
 *
 * The classification follows §10.5 strictly: a failure is only an assertion
 * kill when the run reached a test assertion. A broken discovery, an
 * infrastructure error, or an unrelated failure is INFRASTRUCTURE_ERROR.
 *
 * `vscodeRoot` is the checkout the suites run in. For a mutation run this is
 * the DISPOSABLE WORKTREE, never the operator's active checkout.
 */
async function runSuites(
	label: string,
	vscodeRoot: string,
): Promise<{ exitCode: number; output: string }> {
	const args = [
		join(vscodeRoot, "node_modules", ".bin", "vitest"),
		"run",
		"--config",
		"vitest.config.ts",
		...suiteFiles(),
	];
	const proc = Bun.spawn(args, {
		cwd: vscodeRoot,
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
	const logDir = join(REPO_ROOT, "tmp");
	if (existsSync(logDir)) {
		writeFileSync(join(logDir, `va01-${label}.log`), output);
	}
	return { exitCode, output };
}

/** Run a git command in the repository and return its exit code and output. */
function git(args: string[], cwd: string = REPO_ROOT): { exitCode: number; output: string } {
	const proc = Bun.spawnSync(["git", ...args], { cwd, stdout: "pipe", stderr: "pipe" });
	const stdout = proc.stdout ? new TextDecoder().decode(proc.stdout) : "";
	const stderr = proc.stderr ? new TextDecoder().decode(proc.stderr) : "";
	return { exitCode: proc.exitCode, output: `${stdout}\n${stderr}` };
}

/**
 * The TRACKED dirt in the operator's checkout, EXCLUDING the files this
 * harness owns.
 *
 * The target itself is checked separately, against the pinned pristine hash,
 * because it is the file under test. The harness's OWN source file is also
 * excluded: editing the harness is how this correction is delivered, so
 * treating the harness's own tracked change as "unexpected dirt" would make
 * the harness refuse to run against the very change that made it safe.
 *
 * Any OTHER tracked modification is UNEXPECTED DIRT: the harness refuses
 * rather than guessing that an interrupted mutation produced it.
 */
function trackedDirtExcludingOwnedFiles(): string[] {
	const result = git(["status", "--porcelain", "--untracked-files=no"]);
	if (result.exitCode !== 0) {
		throw new Error(`git status failed: ${result.output}`);
	}
	const owned = new Set([TARGET_RELATIVE, HARNESS_RELATIVE, ...OWNED_EVIDENCE_RELATIVES]);
	const lines = result.output.split("\n").filter((line) => line.trim().length > 0);
	return lines.filter((line) => {
		const path = line.slice(3).trim();
		return !owned.has(path);
	});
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
 * The harness REFUSES to run against any file whose hash differs. It does NOT
 * restore the pinned source: a hash mismatch is not evidence that an
 * interrupted mutation owns the file, and the harness does not own — and
 * therefore never destroys — operator-authored changes. The refusal happens
 * BEFORE any file is modified, so a refused run leaves the checkout untouched.
 */
const PINNED_PRISTINE_SHA256 =
	"f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b";

/**
 * The PINNED commit the isolated execution is bound to.
 *
 * The disposable worktree is created from THIS commit, so the source under
 * test is the exact source the inventory was frozen against.
 */
const PINNED_SOURCE_COMMIT = "f71e6df85694f8bb2d12ad57d8f5febb08341a2e";

/** The exit status for an infrastructure error. Never an assertion kill. */
const EXIT_INFRASTRUCTURE_ERROR = 3;
/** The exit status for a refused run (unknown content, unexpected dirt). */
const EXIT_REFUSED = 5;
/** The exit status for a failed clean calibration. */
const EXIT_CALIBRATION_FAILED = 6;
/**
 * The exit status for a DISABLED mutation execution or calibration request.
 *
 * A distinct status keeps "the mechanism is switched off" separable from
 * "the mechanism ran and refused for an unrelated reason", so a caller can
 * tell containment from a safety refusal.
 */
const EXIT_MUTATION_EXECUTION_DISABLED = 7;

/**
 * A DISPOSABLE, ISOLATED checkout for one execution.
 *
 * `git worktree` is the incumbent mechanism in this repository for a
 * secondary checkout, so it is reused rather than a new isolation platform.
 * The worktree is created at the pinned commit, the mutation is applied
 * THERE, the suites run THERE, and the whole worktree is removed afterwards.
 *
 * The operator's active checkout is never written to.
 */
interface IsolatedCheckout {
	readonly root: string;
	readonly vscodeRoot: string;
	readonly targetPath: string;
}

function createIsolatedCheckout(): IsolatedCheckout {
	const root = mkdtempSync(join(tmpdir(), "va01-mutation-wt-"));
	const added = git(["worktree", "add", "--detach", root, PINNED_SOURCE_COMMIT]);
	if (added.exitCode !== 0) {
		rmSync(root, { recursive: true, force: true });
		throw new Error(`could not create the isolated worktree: ${added.output}`);
	}
	// The worktree carries the SOURCE, not the dependency store. The existing
	// installs are SYMLINKED in, so the suites run against the same resolved
	// dependencies the operator's checkout uses. A symlink is a read-only
	// view of the dependency store: the mutated SOURCE is the worktree's own
	// copy, and nothing writes through the link.
	//
	// The WORKSPACE package links are copied as RELATIVE links that resolve
	// inside the worktree, so `@cline/core` and friends resolve to the
	// worktree's own source — the isolation is total.
	const workspaceRoot = join(root, "apps", "vscode");
	// The dependency store is mirrored ENTRY BY ENTRY, so the worktree owns a
	// REAL `node_modules` directory whose entries are links. Linking the
	// store as one directory would shadow the workspace package links, whose
	// relative paths must resolve INSIDE the worktree.
	mirrorDependencyStore(join(REPO_ROOT, "apps", "vscode", "node_modules"), join(workspaceRoot, "node_modules"));
	mirrorDependencyStore(join(REPO_ROOT, "node_modules"), join(root, "node_modules"));
	linkWorkspacePackages(root);
	linkPackageScopes(root);
	linkBuildOutputs(root);
	linkElmKernelBundle(root);
	linkGeneratedProtobufs(root);
	return {
		root,
		vscodeRoot: workspaceRoot,
		targetPath: join(root, TARGET_RELATIVE),
	};
}

/**
 * Mirror one dependency store into the isolated checkout, ENTRY BY ENTRY.
 *
 * The worktree gets a real `node_modules` directory whose entries are links
 * into the operator's store. Each entry is linked by name, so the workspace
 * scope (`@cline/*`) can be replaced with links that resolve INSIDE the
 * worktree instead of back into the operator's checkout.
 */
function mirrorDependencyStore(source: string, destination: string): void {
	if (!existsSync(source)) return;
	try {
		mkdirSync(destination, { recursive: true });
	} catch {
		return;
	}
	for (const entry of readdirSync(source)) {
		const target = join(destination, entry);
		if (existsSync(target)) continue;
		try {
			symlinkSync(join(source, entry), target, "junction");
		} catch {
			// A link that cannot be made is not fatal here: the suite run will
			// report an INFRASTRUCTURE_ERROR, never a survivor and never a kill.
		}
	}
}

/**
 * Link the GENERATED PROTOBUF outputs into the isolated checkout.
 *
 * `apps/vscode/src/shared/proto/` is a GENERATED output (`protos` task) and is
 * gitignored, so a fresh worktree has none of it and the `@shared/proto/...`
 * aliases resolve to nothing.
 *
 * These are GENERATED ARTIFACTS, not the source under test. The mutation
 * target is the host-side seam's SOURCE, which the worktree always owns its
 * own copy of.
 */
function linkGeneratedProtobufs(root: string): void {
	const operatorProto = join(REPO_ROOT, "apps", "vscode", "src", "shared", "proto");
	if (!existsSync(operatorProto)) return;
	const destination = join(root, "apps", "vscode", "src", "shared", "proto");
	if (existsSync(destination)) return;
	try {
		mkdirSync(join(root, "apps", "vscode", "src", "shared"), { recursive: true });
		symlinkSync(operatorProto, destination, "dir");
	} catch {
		// A link that cannot be made is not fatal here: the suite run will
		// report an INFRASTRUCTURE_ERROR, never a survivor and never a kill.
	}
}

/**
 * Link the ELM KERNEL BUNDLE into the isolated checkout.
 *
 * The TWL kernel is an Elm program whose compiled bundle is a gitignored
 * BUILD OUTPUT (`vendor/*.js`). A fresh worktree has no bundle, so every
 * ledger-backed test refuses to run.
 *
 * The bundle is a BUILD ARTIFACT of the kernel source, not the source under
 * test: the mutation target is the HOST-side seam's source, which the
 * worktree always owns its own copy of.
 */
function linkElmKernelBundle(root: string): void {
	const operatorVendor = join(REPO_ROOT, "apps", "vscode", "elm", "task-work-ledger", "vendor");
	if (!existsSync(operatorVendor)) return;
	const destination = join(root, "apps", "vscode", "elm", "task-work-ledger", "vendor");
	// The worktree already carries an EMPTY `vendor/` directory (its
	// `.gitignore` is tracked), so the directory is created when absent and
	// the BUILD OUTPUTS are linked into it entry by entry.
	try {
		mkdirSync(destination, { recursive: true });
	} catch {
		return;
	}
	for (const entry of readdirSync(operatorVendor)) {
		const target = join(destination, entry);
		if (existsSync(target)) continue;
		try {
			symlinkSync(join(operatorVendor, entry), target, "junction");
		} catch {
			// A link that cannot be made is not fatal here: the suite run will
			// report an INFRASTRUCTURE_ERROR, never a survivor and never a kill.
		}
	}
}

/**
 * Link the BUILT package outputs into the isolated checkout.
 *
 * A workspace package's `package.json` entry points at `dist/`, and `dist/` is
 * a gitignored BUILD OUTPUT: a fresh worktree has no built packages, so the
 * suites cannot resolve the workspace entry points.
 *
 * The built output is a BUILD ARTIFACT of the source under test, not the
 * source under test itself: the file the mutation changes is the seam's
 * SOURCE, which the worktree always owns its own copy of. Linking the
 * artifacts in makes the isolated execution possible without building in the
 * worktree.
 */
function linkBuildOutputs(root: string): void {
	const operatorPackages = join(REPO_ROOT, "sdk", "packages");
	if (!existsSync(operatorPackages)) return;
	for (const packageName of readdirSync(operatorPackages)) {
		const built = join(operatorPackages, packageName, "dist");
		if (!existsSync(built)) continue;
		const destination = join(root, "sdk", "packages", packageName, "dist");
		if (existsSync(destination)) continue;
		try {
			mkdirSync(join(root, "sdk", "packages", packageName), { recursive: true });
			symlinkSync(built, destination, "dir");
		} catch {
			// A link that cannot be made is not fatal here: the suite run will
			// report an INFRASTRUCTURE_ERROR, never a survivor and never a kill.
		}
	}
}

/**
 * Recreate the PER-PACKAGE `@cline` scopes inside the isolated checkout.
 *
 * Each SDK package carries its own `node_modules/@cline/<pkg>` links, which
 * resolve to its SIBLING packages. Mirroring the store entry by entry copies
 * links that point back into the operator's checkout, so every one of them is
 * replaced by a link that resolves inside the worktree.
 */
function linkPackageScopes(root: string): void {
	const operatorPackages = join(REPO_ROOT, "sdk", "packages");
	if (!existsSync(operatorPackages)) return;
	for (const packageName of readdirSync(operatorPackages)) {
		const operatorScope = join(operatorPackages, packageName, "node_modules", "@cline");
		if (!existsSync(operatorScope)) continue;
		const scope = join(root, "sdk", "packages", packageName, "node_modules", "@cline");
		try {
			mkdirSync(scope, { recursive: true });
		} catch {
			continue;
		}
		for (const entry of readdirSync(operatorScope)) {
			const destination = join(scope, entry);
			// The mirrored link points into the operator's checkout; it is
			// REPLACED by a link that resolves inside the worktree.
			try {
				rmSync(destination, { force: true });
			} catch {
				continue;
			}
			const sibling = join(root, "sdk", "packages", entry);
			if (!existsSync(sibling)) continue;
			try {
				symlinkSync(join("..", "..", "..", entry), destination, "dir");
			} catch {
				// A link that cannot be made is not fatal here.
			}
		}
	}
}

/**
 * Recreate the WORKSPACE package links inside the isolated checkout.
 *
 * `apps/vscode/node_modules/@cline/<pkg>` points at `sdk/packages/<pkg>`
 * through a RELATIVE path. A plain symlink of the whole directory would
 * resolve back into the operator's checkout, so the links are recreated one
 * by one, each resolving inside the worktree.
 */
function linkWorkspacePackages(root: string): void {
	const scope = join(root, "apps", "vscode", "node_modules", "@cline");
	const operatorScope = join(REPO_ROOT, "apps", "vscode", "node_modules", "@cline");
	if (!existsSync(operatorScope)) return;
	if (!existsSync(scope)) {
		try {
			mkdirSync(scope, { recursive: true });
		} catch {
			return;
		}
	}
	for (const entry of readdirSync(operatorScope)) {
		const destination = join(scope, entry);
		// The mirrored link points into the operator's checkout; it is
		// REPLACED by a link that resolves inside the worktree, so the
		// workspace source under test is the worktree's own copy.
		try {
			rmSync(destination, { force: true });
		} catch {
			continue;
		}
		const packageSource = join(root, "sdk", "packages", entry);
		if (!existsSync(packageSource)) continue;
		try {
			symlinkSync(join("..", "..", "..", "..", "sdk", "packages", entry), destination, "dir");
		} catch {
			// A link that cannot be made is not fatal here.
		}
	}
}

/**
 * Remove the disposable worktree.
 *
 * The worktree is REMOVED, never reset: `git worktree remove --force`
 * discards the mutated file with the worktree. The operator's checkout is not
 * touched by this operation at all.
 */
function removeIsolatedCheckout(checkout: IsolatedCheckout): void {
	git(["worktree", "remove", "--force", checkout.root]);
	git(["worktree", "prune"]);
	rmSync(checkout.root, { recursive: true, force: true });
}

/**
 * Refuse the run, WITHOUT modifying any file.
 *
 * Every refusal path goes through here, so the refusal itself is a single
 * audited behaviour: nothing is written, nothing is restored, and the exit
 * status distinguishes the refusal reason.
 */
function refuse(reason: string, detail: string, exitCode: number): never {
	console.error(`REFUSED: ${reason}`);
	console.error(detail);
	console.error(
		"no file was modified; the harness never restores the operator's checkout",
	);
	process.exit(exitCode);
}

/**
 * Verify the operator's checkout is in a state the harness may proceed from.
 *
 * Two independent gates, both checked BEFORE anything is created or written:
 *
 *   1. The target file MUST equal the pinned pristine hash. Unknown source
 *      content is REFUSED. A mismatch is NEVER treated as an interrupted
 *      mutation to be healed, because a hash mismatch does not prove that
 *      the harness owns the file.
 *   2. There must be NO unexpected tracked dirt. The target itself is
 *      excluded (gate 1 owns it); everything else is the operator's business
 *      and is never touched.
 */
function assertCheckoutIsSafe(): void {
	if (!existsSync(TARGET)) {
		refuse(
			"the target file is missing",
			`target: ${TARGET}`,
			EXIT_INFRASTRUCTURE_ERROR,
		);
	}
	const currentHash = sha256(TARGET);
	if (currentHash !== PINNED_PRISTINE_SHA256) {
		refuse(
			"the target file does not match the pinned pristine source",
			`sha256=${currentHash}\nexpected=${PINNED_PRISTINE_SHA256}`,
			EXIT_REFUSED,
		);
	}
	let dirt: string[] = [];
	try {
		dirt = trackedDirtExcludingOwnedFiles();
	} catch (error) {
		refuse(
			"the checkout state could not be read",
			String(error),
			EXIT_INFRASTRUCTURE_ERROR,
		);
	}
	if (dirt.length > 0) {
		refuse(
			"the checkout carries unexpected tracked changes",
			dirt.join("\n"),
			EXIT_REFUSED,
		);
	}
}

async function main(): Promise<void> {
	const arg = process.argv[2];
	if (!arg) {
		console.error(
			"usage: va01-mutation-harness.ts --list",
		);
		process.exit(2);
	}
	if (arg === "--list") {
		// READ-ONLY. The frozen inventory is listed and nothing else happens:
		// no worktree is created, no file is written, nothing is modified.
		for (const mutant of MUTANTS) {
			console.log(
				`${mutant.id}\t${mutant.invariant}\t${mutant.safetyRelevant ? "safety" : "non-safety"}`,
			);
		}
		return;
	}

	// -------------------------------------------------------------------------
	// CONTAINMENT GATE — MUTATION EXECUTION IS DISABLED (CORRECTION-02).
	//
	// The CORRECTION-01 execution path built a disposable `git worktree` and
	// then mirrored the operator's dependency store into it. That mirror made
	// the worktree's `node_modules/@cline` a JUNCTION to the operator's real
	// scope directory, so the subsequent `rmSync()`/`symlinkSync()` pair in
	// `linkWorkspacePackages()` deleted and replaced the OPERATOR'S ACTIVE
	// package links. `node_modules/` is untracked, so the unchanged production
	// hash and a clean `git status` were both blind to that mutation.
	//
	// The execution path is therefore DISABLED. This refusal happens BEFORE
	// any worktree is created and BEFORE any file is created, modified or
	// removed — it is a pure read of the argument.
	//
	// A genuinely isolated execution environment is a SEPARATE, future act:
	// the prohibitions for this closure forbid a new isolation implementation.
	// -------------------------------------------------------------------------
	const requested = arg === "--calibrate" ? "--calibrate" : arg;
	const isCalibration = requested === "--calibrate";
	const mutant = isCalibration
		? undefined
		: MUTANTS.find((entry) => entry.id === requested);
	if (!isCalibration && !mutant) {
		console.error(`unknown mutant: ${requested}`);
		process.exit(2);
	}

	refuse(
		"mutation execution and calibration are DISABLED pending a genuinely isolated execution environment",
		`requested: ${requested}\n` +
			"the CORRECTION-01 execution path mirrored the operator's dependency store into the\n" +
			"disposable worktree, which made the worktree's node_modules/@cline a junction to\n" +
			"the operator's real scope directory; linkWorkspacePackages() then removed and\n" +
			"replaced the OPERATOR'S ACTIVE package links through that scope. node_modules/ is\n" +
			"untracked, so an unchanged production hash and a clean git status do not prove\n" +
			"dependency-tree conservation.\n" +
			"no worktree was created and no file was created, modified or removed.\n" +
			"the frozen inventory remains readable with: --list",
		EXIT_MUTATION_EXECUTION_DISABLED,
	);

	// 0. SAFETY GATE — refuse without modifying any file.
	//    The target MUST equal the pinned pristine hash. A hash mismatch is
	//    NOT evidence of an interrupted mutation to be healed, and the
	//    harness never restores the operator's checkout. There must also be
	//    no unexpected tracked dirt.
	assertCheckoutIsSafe();

	// 1. ISOLATED EXECUTION — a disposable worktree at the pinned commit.
	//    The operator's checkout is never written to.
	let checkout: IsolatedCheckout
	try {
		checkout = createIsolatedCheckout();
	} catch (error) {
		console.error(`INFRASTRUCTURE_ERROR: ${String(error)}`);
		process.exit(EXIT_INFRASTRUCTURE_ERROR);
	}

	try {
		// 2. BIND the execution to the exact source under test: the isolated
		//    checkout's copy of the target must equal the pinned hash.
		const worktreeHash = sha256(checkout.targetPath);
		if (worktreeHash !== PINNED_PRISTINE_SHA256) {
			console.error(
				`INFRASTRUCTURE_ERROR: the isolated checkout's source is not the pinned source (${worktreeHash})`,
			);
			process.exit(EXIT_INFRASTRUCTURE_ERROR);
		}

		if (isCalibration) {
			// 3. BASELINE calibration. A failed clean baseline is an
			//    INFRASTRUCTURE_ERROR with a FAILING EXIT STATUS — never a
			//    survivor and never a kill.
			const clean = await runSuites("baseline-calibration", checkout.vscodeRoot);
			const verdict = classify(clean.output, clean.exitCode);
			console.log(
				JSON.stringify({
					artifact: "baseline",
					calibration: "clean",
					verdict,
					exitCode: clean.exitCode,
					sourceCommit: PINNED_SOURCE_COMMIT,
					pristineSha256: PINNED_PRISTINE_SHA256,
				}),
			);
			if (verdict !== "SURVIVED") {
				console.error(
					`INFRASTRUCTURE_ERROR: the clean baseline did not pass (verdict=${verdict}, exit=${clean.exitCode})`,
				);
				process.exit(EXIT_CALIBRATION_FAILED);
			}
			return;
		}

		const target = mutant as Mutant;
		const original = readFileSync(checkout.targetPath, "utf8");
		const occurrences = countOccurrences(original, target.original);
		if (occurrences !== 1) {
			console.log(
				JSON.stringify({
					artifact: "amplified",
					mutant: target.id,
					verdict: "INVALID_MUTANT",
					reason: `anchor occurs ${occurrences} times, expected exactly 1`,
					sourceCommit: PINNED_SOURCE_COMMIT,
					pristineSha256: PINNED_PRISTINE_SHA256,
				}),
			);
			process.exitCode = 2;
			return;
		}
		const mutated = original.replace(target.original, target.mutated);
		writeFileSync(checkout.targetPath, mutated);
		const mutantHash = sha256(checkout.targetPath);
		console.log(`MUTANT ${target.id} applied in the isolated checkout; sha256=${mutantHash}`);

		const run = await runSuites(`amplified-mutant-${target.id}`, checkout.vscodeRoot);
		const verdict = classify(run.output, run.exitCode);
		console.log(
			JSON.stringify({
				artifact: "amplified",
				mutant: target.id,
				invariant: target.invariant,
				verdict,
				exitCode: run.exitCode,
				safetyRelevant: target.safetyRelevant,
				expectedDifference: target.expectedDifference,
				mutatedSha256: mutantHash,
				sourceCommit: PINNED_SOURCE_COMMIT,
				pristineSha256: PINNED_PRISTINE_SHA256,
			}),
		);
		// An INFRASTRUCTURE_ERROR is never reported as an assertion kill, and it
		// never leaves the harness reporting success.
		if (verdict === "INFRASTRUCTURE_ERROR") {
			process.exitCode = EXIT_INFRASTRUCTURE_ERROR;
		}
	} finally {
		// 4. DISPOSE the isolated checkout. The mutated file is discarded WITH
		//    the worktree. There is no restoration of the operator's checkout,
		//    because the operator's checkout was never modified.
		removeIsolatedCheckout(checkout);
		console.log("ISOLATED checkout disposed; the active checkout was never modified");
	}
}

await main();
