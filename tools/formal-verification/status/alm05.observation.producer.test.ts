/**
 * ACT-CLINEMM-ALM-05-C10 — W1d observation-producer / observation-derived
 * verdict controls (C9-P0-04).
 *
 * Every control drives the REAL producer and the REAL correspondence witness as
 * child processes; nothing here mints a comparison or edits a comparator.
 */
import { describe, expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ALM05_CORRESPONDENCE_KEYS } from "../verification/alm05.correspondence.manifest.ts"
import { deriveAlm05ObservationCoverage } from "../verification/alm05.observation.producer.ts"

const REPO = process.cwd()
const PRODUCER = "tools/formal-verification/verification/alm05.observation.producer.ts"
const WITNESS = "tools/formal-verification/verification/alm05.correspondence.witness.ts"

function run(script: string, args: readonly string[]): { status: number | null; stderr: string } {
	const child = spawnSync(process.execPath, [script, ...args], {
		cwd: REPO,
		encoding: "utf8",
		maxBuffer: 32 * 1024 * 1024,
	})
	return { status: child.status, stderr: child.stderr ?? "" }
}


function freshRoot(): string {
	return mkdtempSync(join(tmpdir(), "alm05-w1d-"))
}

describe("ALM-05 C10 W1d — observation producer and observation-derived verdicts", () => {
	test("the producer refuses to REUSE an invocation root that already holds observations.jsonl", () => {
		const root = freshRoot()
		writeFileSync(join(root, "observations.jsonl"), "{}\n", "utf8")
		const result = run(PRODUCER, ["--invocation-root", root, "--run-id", "reuse-probe"])
		expect(result.status).toBe(2)
		expect(result.stderr).toContain("refusing to reuse")
	})

	test("the producer refuses missing required arguments (no implicit invocation root)", () => {
		const missing = run(PRODUCER, ["--run-id", "no-root"])
		expect(missing.status).toBe(2)
		expect(missing.stderr).toContain("usage:")
		const noRun = run(PRODUCER, ["--invocation-root", freshRoot()])
		expect(noRun.status).toBe(2)
	})

	test("the witness refuses when the producer produced NO observation artifact", () => {
		const root = freshRoot()
		writeFileSync(join(root, "oracle.stdout.log"), "", "utf8")
		writeFileSync(join(root, "oracle.exit"), "0\n", "utf8")
		const result = run(WITNESS, ["--invocation-root", root, "--run-id", "missing-observations"])
		expect(result.status).toBe(1)
		expect(result.stderr).toContain("missing input")
	})

	test("the witness refuses when the oracle artifact is missing even with observations present", () => {
		const root = freshRoot()
		writeFileSync(join(root, "observations.jsonl"), "{}\n", "utf8")
		const result = run(WITNESS, ["--invocation-root", root, "--run-id", "missing-oracle"])
		expect(result.status).toBe(1)
		expect(result.stderr).toContain("missing input")
	})

	test("the witness refuses an observation artifact from a DIFFERENT run (stale run binding)", () => {
		const root = freshRoot()
		mkdirSync(root, { recursive: true })
		writeFileSync(join(root, "oracle.stdout.log"), "", "utf8")
		writeFileSync(join(root, "oracle.exit"), "0\n", "utf8")
		writeFileSync(
			join(root, "observations.jsonl"),
			`${JSON.stringify({
				arm: "R",
				key: "Q01",
				value: "refused",
				provenance: { sourceDigest: "deadbeef", runId: "OTHER-RUN", witnessId: "w", occurrence: "R:Q01" },
			})}\n`,
			"utf8",
		)
		const result = run(WITNESS, ["--invocation-root", root, "--run-id", "this-run"])
		expect(result.status).toBe(1)
	})
});

// ---------------------------------------------------------------------------
// ACT-CLINEMM-ALM-05-C12 — W1b ORCHESTRATION ADVERSARIES.
//
// Driven against the producer's OWN coverage predicate (extracted, behaviour
// unchanged). The required cell roster is DERIVED from the frozen manifest, so
// the expectation can never drift from the contract. A positive with full,
// correctly bound coverage must pass the SAME predicate.
// ---------------------------------------------------------------------------
const REQUIRED_CELLS = ALM05_CORRESPONDENCE_KEYS.flatMap((spec) =>
	spec.arms.filter((arm) => arm.arm === "R" || arm.arm === "T").map((arm) => `${arm.arm}:${spec.key}`),
);
const RUN_ID = "c12-w1b-run";
const SOURCE_DIGEST = "a".repeat(64);

function rowFor(cell: string, overrides: Record<string, unknown> = {}): string {
	const [arm, key] = cell.split(":");
	return JSON.stringify({
		arm,
		key,
		value: "measured",
		provenance: { sourceDigest: SOURCE_DIGEST, runId: RUN_ID, witnessId: "w", occurrence: cell },
		...overrides,
	});
}

function coverageOf(lines: readonly string[], anyChildFailed = false) {
	return deriveAlm05ObservationCoverage({
		observationsText: `${lines.join("\n")}\n`,
		requiredCells: REQUIRED_CELLS,
		runId: RUN_ID,
		sourceDigest: SOURCE_DIGEST,
		anyChildFailed,
	});
}

describe("ALM-05 C12 W1b — orchestration adversaries at the real coverage predicate", () => {
	test("POSITIVE: exact required coverage is complete (the same predicate accepts it)", () => {
		const coverage = coverageOf(REQUIRED_CELLS.map((cell) => rowFor(cell)));
		expect(coverage.missingCells).toEqual([]);
		expect(coverage.duplicateCells).toEqual([]);
		expect(coverage.foreignCells).toEqual([]);
		expect(coverage.provenanceDefects).toEqual([]);
		expect(coverage.rowCount).toBe(REQUIRED_CELLS.length);
		expect(coverage.complete).toBe(true);
	});

	test("one-row / truncated observation stream is refused (rowCount > 0 is NOT completeness)", () => {
		const coverage = coverageOf([rowFor(REQUIRED_CELLS[0] as string)]);
		expect(coverage.rowCount).toBe(1);
		expect(coverage.missingCells.length).toBe(REQUIRED_CELLS.length - 1);
		expect(coverage.complete).toBe(false);
	});

	test("a zero-discovery child (exit 0, no rows) is refused", () => {
		const coverage = deriveAlm05ObservationCoverage({
			observationsText: "",
			requiredCells: REQUIRED_CELLS,
			runId: RUN_ID,
			sourceDigest: SOURCE_DIGEST,
			anyChildFailed: false,
		});
		expect(coverage.rowCount).toBe(0);
		expect(coverage.missingCells.length).toBe(REQUIRED_CELLS.length);
		expect(coverage.complete).toBe(false);
	});

	test("a FAILED child is refused even when every required cell is present", () => {
		const coverage = coverageOf(
			REQUIRED_CELLS.map((cell) => rowFor(cell)),
			true,
		);
		expect(coverage.missingCells).toEqual([]);
		expect(coverage.complete).toBe(false);
	});

	test("an OMITTED required Q05 emission is refused and NAMED", () => {
		const kept = REQUIRED_CELLS.filter((cell) => cell !== "R:Q05");
		const coverage = coverageOf(kept.map((cell) => rowFor(cell)));
		expect(coverage.missingCells).toEqual(["R:Q05"]);
		expect(coverage.complete).toBe(false);
	});

	test("a FOREIGN occurrence is refused", () => {
		const coverage = coverageOf([...REQUIRED_CELLS.map((cell) => rowFor(cell)), rowFor("R:Q99")]);
		expect(coverage.foreignCells).toEqual(["R:Q99"]);
		expect(coverage.complete).toBe(false);
	});

	test("a DUPLICATE occurrence is refused", () => {
		const first = REQUIRED_CELLS[0] as string;
		const coverage = coverageOf([...REQUIRED_CELLS.map((cell) => rowFor(cell)), rowFor(first)]);
		expect(coverage.duplicateCells).toEqual([`${first}:2`]);
		expect(coverage.complete).toBe(false);
	});

	test("a STALE RUN binding and a STALE SOURCE binding are refused", () => {
		const rows = REQUIRED_CELLS.map((cell) => rowFor(cell));
		rows[0] = rowFor(REQUIRED_CELLS[0] as string, {
			provenance: { sourceDigest: SOURCE_DIGEST, runId: "OTHER-RUN", witnessId: "w", occurrence: "x" },
		});
		rows[1] = rowFor(REQUIRED_CELLS[1] as string, {
			provenance: { sourceDigest: "b".repeat(64), runId: RUN_ID, witnessId: "w", occurrence: "y" },
		});
		const coverage = coverageOf(rows);
		expect(coverage.provenanceDefects.some((d) => d.includes("STALE_RUN"))).toBe(true);
		expect(coverage.provenanceDefects.some((d) => d.includes("SOURCE_MISMATCH"))).toBe(true);
		expect(coverage.complete).toBe(false);
	});
});
