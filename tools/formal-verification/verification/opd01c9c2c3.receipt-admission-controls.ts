/**
 * ACT-CLINEMM-OPD-01-C9-C2-C3-P-INTERACTION-OWNERSHIP-AND-RECEIPT-IDENTITY-CLOSURE-01 --
 * RECEIPT-ADMISSION CORRUPTION CONTROLS (qualification-only, PRODUCTION_DELTA=NONE).
 *
 * Executes the REQUIRED fail-closed identity controls against the hardened
 * admission layer (`admit()`), each starting from a FRESH valid R/H receipt and
 * deliberately corrupting ONE identity datum. Every control must be REJECTED at
 * its INTENDED admission condition (a valid-shaped corruption must NOT fail as an
 * accidental parse error). The positive control (the untouched fresh receipt)
 * must be ADMITTED, and the baseline must be restored GREEN afterwards.
 *
 * Usage: bun opd01c9c2c3.receipt-admission-controls.ts <scratch-dir> <fresh-receipt.json> <out-summary.json> [repo-root]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
	admit,
	type AdmissionCondition,
	type AdmissionResult,
} from "./opd01c9c2c3.receipt-admission.ts";

const [scratchArg, receiptArg, outSummaryArg, repoArg] = process.argv.slice(2);
if (!scratchArg || !receiptArg || !outSummaryArg) {
	console.error(
		"usage: bun opd01c9c2c3.receipt-admission-controls.ts <scratch-dir> <fresh-receipt.json> <out-summary.json> [repo-root]",
	);
	process.exit(2);
}
const SCRATCH = resolve(scratchArg);
const REPO = resolve(repoArg ?? join(import.meta.dir, "../../.."));
const FRESH = resolve(receiptArg);
const OUT = resolve(outSummaryArg);
const CONTROLS_DIR = join(SCRATCH, "admission-controls");
mkdirSync(CONTROLS_DIR, { recursive: true });

const freshText = readFileSync(FRESH, "utf8");
const fresh = JSON.parse(freshText) as Record<string, any>;

interface ControlSpec {
	name: string;
	/** The single intended admission condition this corruption must trigger. */
	expected: AdmissionCondition;
	/** Produce the corrupted receipt TEXT (raw, for duplicate-key controls). */
	mutate: () => string;
}

/** Rebuild receipt text from a mutated clone (valid JSON shape preserved). */
function fromClone(mutator: (clone: typeof fresh) => void): string {
	const clone = JSON.parse(freshText) as typeof fresh;
	mutator(clone);
	return `${JSON.stringify(clone, null, 2)}\n`;
}

/** A 64-hex decoy sha256 that is NOT any real artifact hash. */
const DECOY = "0".repeat(63) + "1";
const DECOY2 = "f".repeat(64);

const controls: ControlSpec[] = [
	{
		name: "original-reviewer-false-receipt",
		expected: "receipt-schema-missing-field",
		mutate: () =>
			`${JSON.stringify({ subject: { head: "wrong" }, expectedOracle: { compiledJsSha256: "wrong", includeClosure: [] }, identity: {} })}\n`,
	},
	{
		name: "wrong-head-alone",
		expected: "subject-head-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.subject.head = "1".repeat(40);
			}),
	},
	{
		name: "wrong-tree",
		expected: "subject-tree-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.subject.tree = "2".repeat(40);
			}),
	},
	{
		name: "correct-raw-hashes-but-wrong-model-hash",
		expected: "source-model-mismatch",
		mutate: () =>
			fromClone((c) => {
				// raw hashes stay correct; the MODEL hash (never checked by the old
				// optional-hash receipt) is now bound and rejected.
				c.expectedOracle.modelSha256 = DECOY;
			}),
	},
	{
		name: "wrong-harness-hash",
		expected: "source-harness-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.harnessSha256 = DECOY;
			}),
	},
	{
		name: "closure-missing-one-module",
		expected: "closure-missing",
		mutate: () =>
			fromClone((c) => {
				if (c.expectedOracle.includeClosure.length > 1) {
					c.expectedOracle.includeClosure.pop();
				}
			}),
	},
	{
		name: "closure-extra-module",
		expected: "closure-extra",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.includeClosure.push({
					file: "unadmitted-ghost-module.dfy",
					sha256: DECOY2,
				});
			}),
	},
	{
		name: "closure-duplicated-module",
		expected: "closure-duplicate",
		mutate: () =>
			fromClone((c) => {
				const first = c.expectedOracle.includeClosure[0];
				c.expectedOracle.includeClosure.push({ ...first });
			}),
	},
	{
		name: "closure-wrong-hash",
		expected: "closure-wrong-hash",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.includeClosure[0].sha256 = DECOY;
			}),
	},
	{
		name: "closure-zero-length",
		expected: "receipt-zero-closure",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.includeClosure = [];
			}),
	},
	{
		name: "closure-unsafe-traversal-path",
		expected: "closure-unsafe-path",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.includeClosure[0].file = "../escape.dfy";
			}),
	},
	{
		name: "js-path-wrong",
		expected: "artifact-js-path-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.compiledJsPath = join(SCRATCH, "no-such-oracle.js");
			}),
	},
	{
		name: "js-path-outside-scratch",
		expected: "artifact-js-path-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.compiledJsPath = "/etc/passwd";
			}),
	},
	{
		name: "js-size-wrong",
		expected: "artifact-js-size-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.compiledJsSize = c.expectedOracle.compiledJsSize + 7;
			}),
	},
	{
		name: "js-hash-wrong",
		expected: "artifact-js-hash-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.compiledJsSha256 = DECOY;
			}),
	},
	{
		name: "core-artifact-hash-wrong",
		expected: "core-artifact-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.coreArtifact.entries[0].sha256 = DECOY;
			}),
	},
	{
		name: "witness-identity-wrong",
		expected: "source-witness-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.observedOracle.witnessSha256 = DECOY;
			}),
	},
	{
		name: "comparator-identity-wrong",
		expected: "source-comparator-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.comparator.sha256 = DECOY;
			}),
	},
	{
		name: "runner-identity-wrong",
		expected: "source-runner-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.runner.sha256 = DECOY;
			}),
	},
	{
		name: "admission-verifier-identity-wrong",
		expected: "source-admission-verifier-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.admissionVerifier.sha256 = DECOY;
			}),
	},
	{
		name: "missing-envelope-top-level-not-object",
		expected: "receipt-missing-envelope",
		mutate: () => `[1, 2, 3]\n`,
	},
	{
		name: "missing-envelope-null",
		expected: "receipt-missing-envelope",
		mutate: () => `null\n`,
	},
	{
		name: "duplicate-nested-json-key",
		expected: "receipt-duplicate-json-key",
		mutate: () => {
			// Insert a DUPLICATE nested key inside $.subject (raw text, since a
			// JS object cannot carry duplicates). A real tokenizer must reject it
			// BEFORE materialisation.
			const headMatch = freshText.match(/("head":\s*"(?:[^"\\]|\\.)*")/);
			if (!headMatch) throw new Error("no head key to duplicate");
			return freshText.replace(
				headMatch[1]!,
				`${headMatch[1]!},\n\t\t"head": "DUPLICATE"`,
			);
		},
	},
	{
		name: "stale-raw-observed-stream",
		expected: "raw-observed-mismatch",
		mutate: () =>
			fromClone((c) => {
				// Deliberately stale raw observed stream digest (fresh valid stream
				// on disk, metadata points at a stale value).
				c.observedOracle.rawObservedSha256 = DECOY;
			}),
	},
	{
		name: "stale-raw-expected-stream",
		expected: "raw-expected-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.rawExpectedSha256 = DECOY;
			}),
	},
	{
		name: "wrong-raw-expected-row-count",
		expected: "raw-expected-mismatch",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.rawExpectedRows = c.expectedOracle.rawExpectedRows + 1;
			}),
	},
	{
		name: "zero-raw-expected-rows",
		expected: "receipt-zero-rows",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.rawExpectedRows = 0;
			}),
	},
	{
		name: "wrong-tool-exit-build",
		expected: "tool-exit-nonzero",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.buildExit = 1;
			}),
	},
	{
		name: "wrong-tool-exit-witness",
		expected: "tool-exit-nonzero",
		mutate: () =>
			fromClone((c) => {
				c.observedOracle.witnessExit = 1;
			}),
	},
	{
		name: "comparator-not-green",
		expected: "comparator-not-green",
		mutate: () =>
			fromClone((c) => {
				c.comparator.green = false;
			}),
	},
	{
		name: "comparator-passed-incomplete",
		expected: "comparator-not-green",
		mutate: () =>
			fromClone((c) => {
				c.comparator.passed = c.comparator.passed - 1;
			}),
	},
	{
		name: "controls-not-all-ok",
		expected: "controls-not-all-ok",
		mutate: () =>
			fromClone((c) => {
				c.controls.allOk = false;
			}),
	},
	{
		name: "mutants-not-all-rejected",
		expected: "mutants-not-rejected",
		mutate: () =>
			fromClone((c) => {
				c.mutants.allRejected = false;
			}),
	},
	{
		name: "required-complete-false",
		expected: "comparator-not-green",
		mutate: () =>
			fromClone((c) => {
				c.requiredComplete = false;
			}),
	},
	{
		name: "unknown-extra-field",
		expected: "receipt-schema-unknown-field",
		mutate: () =>
			fromClone((c) => {
				(c as any).sneaky = "injected";
			}),
	},
	{
		name: "wrong-type-field",
		expected: "receipt-schema-wrong-type",
		mutate: () =>
			fromClone((c) => {
				c.expectedOracle.buildExit = "0" as unknown as number;
			}),
	},
	{
		name: "empty-required-string",
		expected: "receipt-schema-empty-value",
		mutate: () =>
			fromClone((c) => {
				c.runner.file = "";
			}),
	},
	{
		name: "stale-scratch-reuse-old-path",
		expected: "stale-scratch",
		mutate: () =>
			fromClone((c) => {
				// Point the raw expected stream at the HISTORICAL C2 sealed evidence
				// (a stale scratch path outside the fresh scratch dir).
				c.expectedOracle.rawExpectedPath =
					join(
						REPO,
						"docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C2-RH-RESUME-OWNERSHIP-FORMAL-CORRESPONDENCE-01/evidence/model-rows.txt",
					);
			}),
	},
];

interface ControlResult {
	name: string;
	expected: AdmissionCondition;
	got: AdmissionCondition[];
	passed: boolean;
}

const results: ControlResult[] = [];
for (const spec of controls) {
	const file = join(CONTROLS_DIR, `${spec.name}.json`);
	writeFileSync(file, spec.mutate());
	const r: AdmissionResult = admit({
		repoRoot: REPO,
		scratchDir: SCRATCH,
		receiptPath: file,
		classification: "authoritative-qualification",
	});
	const got = r.conditions.map((c) => c.condition);
	const passed = r.admitted === false && got.includes(spec.expected);
	results.push({ name: spec.name, expected: spec.expected, got, passed });
}

// Positive control: the UNTOUCHED fresh receipt must be admitted + qualify.
const positive: AdmissionResult = admit({
	repoRoot: REPO,
	scratchDir: SCRATCH,
	receiptPath: FRESH,
	classification: "authoritative-qualification",
});
const positiveOk = positive.admitted === true && positive.qualifying === true;

// Baseline restoration: re-admit the untouched fresh receipt after all controls.
const restored: AdmissionResult = admit({
	repoRoot: REPO,
	scratchDir: SCRATCH,
	receiptPath: FRESH,
	classification: "authoritative-qualification",
});
const baselineRestoredGreen =
	restored.admitted === true && restored.qualifying === true;

const passed = results.filter((r) => r.passed).length;
const summary = {
	controlsTotal: results.length,
	controlsPassed: passed,
	allOk: passed === results.length && positiveOk,
	positiveAdmitted: positiveOk,
	positiveConditions: positive.conditions.map((c) => c.condition),
	baselineRestoredGreen,
	results,
};
writeFileSync(OUT, `${JSON.stringify(summary, null, 2)}\n`);
console.log(
	`OPD01C9C2C3_ADMISSION_CONTROLS=${JSON.stringify({
		total: summary.controlsTotal,
		passed: summary.controlsPassed,
		allOk: summary.allOk,
		positiveAdmitted: summary.positiveAdmitted,
		baselineRestoredGreen: summary.baselineRestoredGreen,
		failures: results
			.filter((r) => !r.passed)
			.map((r) => ({ name: r.name, expected: r.expected, got: r.got })),
	})}`,
);
process.exit(summary.allOk ? 0 : 1);


