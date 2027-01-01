/**
 * ACT-CLINEMM-TWL-TL01-C5-R4-NATIVE-WITNESS-COVERAGE-AND-CURRENT-SEAL-01 — W1c.
 *
 * Executable controls for the FROZEN CORPUS COVERAGE contract of the native TL01
 * qualification consumer (`validateFrozenCorpus` in ./twl-tl01.composed.receipt.ts).
 *
 * QUALIFICATION-ONLY. Synthetic in-memory fixtures around the real native
 * consumer function; no repository mutation, no campaign, no acceptance. The
 * expected roster is the committed `twl-tl01.corpus-roster.json`, and the
 * "old candidate" control reads the REAL retained C5-R3 corpus artifact
 * (read-only) to prove the previously accepted 19-file/106-test candidate is
 * now rejected for missing receiving-witness coverage.
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	validateFrozenCorpus,
	type TwlTl01ReceiptValidationOptions,
} from "./twl-tl01.composed.receipt.ts";
import { GitSnapshot, SUPPRESSED_OBSERVER, evaluateStatus } from "./freshness-status.ts";
import { buildSelectivePlan } from "./selective-requalify.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const ROSTER_PATH =
	"tools/formal-verification/verification/twl-tl01.corpus-roster.json";
const PREDECESSOR_CORPUS =
	".factory/evidence/ACT-CLINEMM-TWL-TL01-TERMINAL-LIVENESS-AND-QUALIFICATION-ADMISSION-01/c5r3-fresh-3/phases/CONNECTED_TESTS/corpus.json";
const EXECUTION_COMMIT = "a".repeat(40);

const WITNESS_DISPATCH =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-dispatch-consumption.test.ts";
const WITNESS_AUTHORITY =
	"apps/vscode/src/sdk/__tests__/task-work-ledger.tl01c5r2.restore-receiving-authority.test.ts";

interface RosterFile {
	path: string;
	tests: string[];
	count: number;
}
interface Roster {
	totals: { files: number; tests: number };
	files: RosterFile[];
	requiredWitnessFiles: string[];
}

const ROSTER: Roster = JSON.parse(
	readFileSync(join(REPO_ROOT, ROSTER_PATH), "utf8"),
) as Roster;

interface Assertion {
	fullName: string;
	status: string;
}
interface ObservedFile {
	name: string;
	status: string;
	assertionResults: Assertion[];
}
interface ObservedCorpus {
	numTotalTests: number;
	numPassedTests: number;
	numFailedTests: number;
	numPendingTests: number;
	numTodoTests: number;
	success: boolean;
	testResults: ObservedFile[];
}

function observedFromRoster(): ObservedCorpus {
	const testResults: ObservedFile[] = ROSTER.files.map((f) => ({
		name: `/runner/checkout/${f.path}`,
		status: "passed",
		assertionResults: f.tests.map((t) => ({ fullName: t, status: "passed" })),
	}));
	const total = ROSTER.files.reduce((n, f) => n + f.tests.length, 0);
	return {
		numTotalTests: total,
		numPassedTests: total,
		numFailedTests: 0,
		numPendingTests: 0,
		numTodoTests: 0,
		success: true,
		testResults,
	};
}

function check(
	observed: ObservedCorpus | string,
	options?: { readonly rosterText?: string | null },
): string[] {
	const reasons: string[] = [];
	const corpusText =
		typeof observed === "string" ? observed : JSON.stringify(observed);
	const rosterText =
		options && "rosterText" in options
			? (options.rosterText ?? null)
			: JSON.stringify(ROSTER);
	const validation: TwlTl01ReceiptValidationOptions = {
		evidence: {
			readText: () => null,
			sha256: () => null,
		},
		provenance: {
			resolveTree: () => null,
			readBlobSha256: () => null,
			readBlobText: (_commit, path) =>
				path === ROSTER_PATH ? rosterText : null,
		},
	};
	validateFrozenCorpus(
		(fileName) => (fileName === "corpus.json" ? corpusText : null),
		EXECUTION_COMMIT,
		validation,
		(code, detail) => reasons.push(detail === undefined ? code : `${code}:${detail}`),
	);
	return reasons;
}

function codes(reasons: readonly string[]): string[] {
	return reasons.map((r) => r.split(":")[0] as string);
}

test("VALID baseline: the frozen 21-file / 131-test corpus is accepted", () => {
	const observed = observedFromRoster();
	expect(observed.numTotalTests).toBe(131);
	expect(observed.testResults.length).toBe(21);
	expect(check(observed)).toEqual([]);
});

test("the frozen roster binds BOTH receiving witnesses with their exact case counts", () => {
	const counts = new Map(ROSTER.files.map((f) => [f.path, f.tests.length]));
	expect(counts.get(WITNESS_DISPATCH)).toBe(14);
	expect(counts.get(WITNESS_AUTHORITY)).toBe(11);
	expect(ROSTER.requiredWitnessFiles.slice().sort()).toEqual([
		WITNESS_DISPATCH,
		WITNESS_AUTHORITY,
	]);
	expect(ROSTER.totals.files).toBe(21);
	expect(ROSTER.totals.tests).toBe(131);
	// 106 incumbent cases are preserved, not replaced.
	expect(131 - 14 - 11).toBe(106);
});

test("REJECT the old 19-file / 106-test candidate (real retained C5-R3 corpus)", () => {
	const corpusText = readFileSync(join(REPO_ROOT, PREDECESSOR_CORPUS), "utf8");
	const reasons = check(corpusText);
	const found = codes(reasons);
	expect(found).toContain("TWL_TL01_CORPUS_FILE_COUNT");
	expect(found).toContain("TWL_TL01_CORPUS_TEST_COUNT");
	expect(found).toContain("TWL_TL01_CORPUS_FILE_MISSING");
	expect(found).toContain("TWL_TL01_CORPUS_WITNESS_MISSING");
	expect(reasons.some((r) => r.endsWith(WITNESS_DISPATCH))).toBe(true);
	expect(reasons.some((r) => r.endsWith(WITNESS_AUTHORITY))).toBe(true);
});

test("REJECT omission of one witness execution while its source hash is retained", () => {
	const observed = observedFromRoster();
	observed.testResults = observed.testResults.filter(
		(f) => !f.name.endsWith(WITNESS_DISPATCH),
	);
	observed.numTotalTests = 131 - 14;
	observed.numPassedTests = 131 - 14;
	const found = codes(check(observed));
	expect(found).toContain("TWL_TL01_CORPUS_WITNESS_MISSING");
	expect(found).toContain("TWL_TL01_CORPUS_FILE_COUNT");
});

test("REJECT count-only padding: declared 131 while only 19 files executed", () => {
	const observed = observedFromRoster();
	observed.testResults = observed.testResults.filter(
		(f) =>
			!f.name.endsWith(WITNESS_DISPATCH) && !f.name.endsWith(WITNESS_AUTHORITY),
	);
	// declared aggregate still claims the full corpus
	observed.numTotalTests = 131;
	observed.numPassedTests = 131;
	const found = codes(check(observed));
	expect(found).toContain("TWL_TL01_CORPUS_DECLARED_TOTAL_MISMATCH");
	expect(found).toContain("TWL_TL01_CORPUS_FILE_COUNT");
	expect(found).toContain("TWL_TL01_CORPUS_WITNESS_MISSING");
});

test("REJECT a duplicated full-test identity inside a witness file", () => {
	const observed = observedFromRoster();
	const file = observed.testResults.find((f) =>
		f.name.endsWith(WITNESS_AUTHORITY),
	);
	const assertions = file?.assertionResults ?? [];
	assertions[1] = { ...(assertions[0] as Assertion) };
	expect(codes(check(observed))).toContain(
		"TWL_TL01_CORPUS_TEST_IDENTITY_MISMATCH",
	);
});

test("REJECT a wrong full-test identity in one witness file", () => {
	const observed = observedFromRoster();
	const file = observed.testResults.find((f) => f.name.endsWith(WITNESS_DISPATCH));
	const assertions = file?.assertionResults ?? [];
	assertions[0] = { fullName: "SOME OTHER TEST NAME", status: "passed" };
	expect(codes(check(observed))).toContain(
		"TWL_TL01_CORPUS_TEST_IDENTITY_MISMATCH",
	);
});

test("REJECT substitution of a foreign result file for a witness", () => {
	const observed = observedFromRoster();
	const file = observed.testResults.find((f) => f.name.endsWith(WITNESS_DISPATCH));
	if (file !== undefined) {
		file.name =
			"/runner/checkout/apps/vscode/src/sdk/__tests__/some-other.test.ts";
	}
	const found = codes(check(observed));
	expect(found).toContain("TWL_TL01_CORPUS_FILE_UNEXPECTED");
	expect(found).toContain("TWL_TL01_CORPUS_FILE_MISSING");
	expect(found).toContain("TWL_TL01_CORPUS_WITNESS_MISSING");
});

test("REJECT a skipped / failed / pending witness case", () => {
	for (const status of ["failed", "pending", "skipped"]) {
		const observed = observedFromRoster();
		const file = observed.testResults.find((f) =>
			f.name.endsWith(WITNESS_AUTHORITY),
		);
		const assertions = file?.assertionResults ?? [];
		assertions[0] = { ...(assertions[0] as Assertion), status };
		expect(codes(check(observed))).toContain(
			"TWL_TL01_CORPUS_CASE_NOT_PASSED",
		);
	}
	const failed = observedFromRoster();
	failed.success = false;
	failed.numFailedTests = 1;
	failed.numPassedTests = 130;
	const found = codes(check(failed));
	expect(found).toContain("TWL_TL01_CORPUS_RUN_NOT_SUCCESSFUL");
	expect(found).toContain("TWL_TL01_CORPUS_FAILED_TESTS");
	expect(found).toContain("TWL_TL01_CORPUS_DECLARED_PASSED_MISMATCH");
});

test("REJECT a non-resolving or swapped frozen roster artifact", () => {
	const observed = observedFromRoster();
	expect(codes(check(observed, { rosterText: null }))).toContain(
		"TWL_TL01_CORPUS_ROSTER_UNRESOLVABLE",
	);
	const swapped = JSON.parse(JSON.stringify(ROSTER)) as Roster;
	swapped.totals.tests = 999;
	expect(
		codes(check(observed, { rosterText: JSON.stringify(swapped) })),
	).toContain("TWL_TL01_CORPUS_ROSTER_TOTALS_INCONSISTENT");
	const noWitness = JSON.parse(JSON.stringify(ROSTER)) as Roster;
	noWitness.requiredWitnessFiles = [];
	expect(
		codes(check(observed, { rosterText: JSON.stringify(noWitness) })),
	).toContain("TWL_TL01_CORPUS_WITNESS_ROSTER_ABSENT");
});

test("REJECT an absent or malformed corpus artifact", () => {
	const reasons: string[] = [];
	const validation: TwlTl01ReceiptValidationOptions = {
		evidence: { readText: () => null, sha256: () => null },
		provenance: {
			resolveTree: () => null,
			readBlobSha256: () => null,
			readBlobText: () => JSON.stringify(ROSTER),
		},
	};
	validateFrozenCorpus(() => null, EXECUTION_COMMIT, validation, (code) =>
		reasons.push(code),
	);
	expect(reasons).toContain("TWL_TL01_CORPUS_RECEIPT_UNREADABLE");
	const malformed: string[] = [];
	validateFrozenCorpus(
		(fileName) => (fileName === "corpus.json" ? "not json" : null),
		EXECUTION_COMMIT,
		validation,
		(code) => malformed.push(code),
	);
	expect(malformed).toContain("TWL_TL01_CORPUS_RECEIPT_NOT_OBJECT");
});

const TL01_SUBJECT = "twl-tl01.terminal-liveness-and-qualification-admission";
const ENVIRONMENT_OK = {
	ok: true,
	selectedEnvironment: "pinned-nix-flake:tools/formal-verification/flake.lock",
	reasons: [],
} as const;

/**
 * The status evaluation reads and hashes the whole committed input closure, so
 * it is computed ONCE per file and shared by the admission controls.
 */
let cachedReport: ReturnType<typeof evaluateStatus> | null = null;
function statusReport(): ReturnType<typeof evaluateStatus> {
	if (cachedReport === null) {
		cachedReport = evaluateStatus(new GitSnapshot(REPO_ROOT, "HEAD"), {
			observer: SUPPRESSED_OBSERVER,
		});
	}
	return cachedReport;
}

function tl01Plan(report: ReturnType<typeof evaluateStatus>, selected: string[]) {
	return buildSelectivePlan(report, {
		selected,
		execute: true,
		limit: 1,
		environment: ENVIRONMENT_OK as never,
	});
}

test(
	"ADMIT the TL01 first candidate under the scope-local diagnosis, while genuinely unindexed",
	() => {
		const admission = tl01Plan(statusReport(), [TL01_SUBJECT]).entries.find(
			(e) => e.subjectId === TL01_SUBJECT,
		);
		expect(admission).toBeDefined();
		expect(admission?.supported).toBe(true);
		expect(admission?.selectionAction).toBe("RUN_CANDIDATE");
		expect(admission?.willExecute).toBe(true);
	},
	180_000,
);

test(
	"NOT admitted when the subject is not explicitly selected (no blanket admission)",
	() => {
		const notSelected = tl01Plan(statusReport(), []).entries.find(
			(e) => e.subjectId === TL01_SUBJECT,
		);
		expect(notSelected?.willExecute).toBe(false);
		expect(notSelected?.reasons.map((r) => r.code)).toContain(
			"BLOCKED_NOT_EXPLICITLY_SELECTED",
		);
	},
	180_000,
);

test(
	"NOT admitted when an UNMEASURED diagnostic code appears (scope-local set is closed)",
	() => {
		const mutated = JSON.parse(JSON.stringify(statusReport()));
		const subject = mutated.subjects.find(
			(s: { subjectId: string }) => s.subjectId === TL01_SUBJECT,
		);
		subject.applicability.reasons.push({
			code: "SOME_UNMEASURED_DIAGNOSTIC",
			detail: "control",
		});
		const blocked = tl01Plan(mutated, [TL01_SUBJECT]).entries.find(
			(e) => e.subjectId === TL01_SUBJECT,
		);
		expect(blocked?.willExecute).toBe(false);
		expect(blocked?.reasons.map((r) => r.code)).toContain(
			"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
		);
	},
	180_000,
);
