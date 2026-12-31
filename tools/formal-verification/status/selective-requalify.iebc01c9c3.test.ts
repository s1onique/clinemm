/**
 * ACT-CLINEMM-IEBC-01-C9-C3 — W1c receiving-seam controls for the R01
 * collector -> command -> oracle -> stdout execution binding.
 *
 * Every control exercises the REAL independent typed receiver
 * (`parseIebc01C9ComposedReceipt`). The valid-shaped receipt is a STRUCTURAL
 * test fixture only: it is never published, never written into the accepted
 * index and never asserted as CURRENT. All alterations are digest-consistent —
 * every recomputed artifact digest matches the altered bytes — so each control
 * reaches the binding rule instead of failing a trivial digest mismatch.
 */
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
	IEBC01_C9_X_ROSTER_SIZE,
} from "../verification/iebc01c9c1.composed.roster.ts";
import { parseIebc01C9ComposedReceipt } from "./iebc01c9c1.composed.receipt.ts";
import {
	buildValidShapedReceipt,
	FIXTURE_INVOCATION_ROOT,
	FIXTURE_ORACLE_EXECUTABLE,
	FIXTURE_ORACLE_FRAMING,
	FIXTURE_REPO_ROOT,
	fixtureEvidence,
	fixtureProvenance,
} from "./selective-requalify.iebc01c9c2.fixture.ts";

const sha256 = (value: string): string =>
	createHash("sha256").update(value).digest("hex");

const xPath = (name: string): string =>
	`${FIXTURE_INVOCATION_ROOT}/phases/X/${name}`;

interface Parsed {
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly { code: string; detail?: string }[];
}

function validate(
	receipt: Record<string, unknown>,
	artifacts: Record<string, string>,
): Parsed {
	return parseIebc01C9ComposedReceipt(JSON.stringify(receipt), {
		evidence: fixtureEvidence(artifacts),
		provenance: fixtureProvenance(),
	});
}

const codesOf = (parsed: Parsed): string[] =>
	parsed.acceptanceReasons.map((r) => r.code);

interface XJson {
	rows: Array<Record<string, unknown>>;
}

const xPhaseOf = (
	receipt: Record<string, unknown>,
): {
	commands: Array<Record<string, unknown>>;
	artifacts: Array<{ path: string; sha256: string }>;
} =>
	(receipt.phases as Array<Record<string, unknown>>).find(
		(p) => p.phaseId === "X",
	) as never;

function parseX(artifacts: Record<string, string>, name: string): XJson {
	return JSON.parse(artifacts[xPath(name)] as string) as XJson;
}

describe("IEBC01_C9_C3 R01 — the collector-bound structural fixture", () => {
	test("the valid-shaped collector-bound fixture is accepted", () => {
		const { receipt, artifacts } = buildValidShapedReceipt();
		const parsed = validate(receipt, artifacts);
		expect(codesOf(parsed)).toEqual([]);
		expect(parsed.acceptanceValid).toBe(true);
	});

	test("the REAL committed C9-C2 27-row collector/oracle/producer/command sample is accepted", () => {
		// Genuine baseline positive: the actual committed C9-C2 X artifacts and
		// the ACTUAL recorded X child commands supply the 27 matching rows. Only
		// the enclosing path prefix is remapped into this test fixture; every
		// byte, argv, digest and decision is the real committed one.
		const realRoot =
			".factory/evidence/ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01/invocation-d837fa39c742";
		const realDir = `${process.cwd()}/${realRoot}/phases/X`;
		const realReceipt = JSON.parse(
			readFileSync(
				`${process.cwd()}/${realRoot}/campaign-receipt.json`,
				"utf8",
			),
		) as {
			phases: Array<{
				phaseId: string;
				commands: Array<Record<string, unknown>>;
			}>;
		};
		const realX = realReceipt.phases.find((p) => p.phaseId === "X")!;
		const realCollector = readFileSync(
			`${realDir}/producer-collector.json`,
			"utf8",
		);
		const realSummary = JSON.parse(
			readFileSync(`${realDir}/summary.json`, "utf8"),
		) as Record<string, unknown>;
		const collectorSha = sha256(realCollector);
		const summary = {
			...realSummary,
			executionBinding: {
				collectorArtifact: "producer-collector.json",
				collectorArtifactSha256: collectorSha,
				collectorArtifactSha256AtSeal: collectorSha,
				collectorCommandOrdinal: 1,
				oracleBuildCommandOrdinal: 0,
				oracleExecutable: FIXTURE_ORACLE_EXECUTABLE,
				oracleDecisionFraming: FIXTURE_ORACLE_FRAMING,
			},
		};
		const overrides: Record<string, string> = {
			"producer-collector.json": realCollector,
			"oracle.json": readFileSync(`${realDir}/oracle.json`, "utf8"),
			"producer.json": readFileSync(`${realDir}/producer.json`, "utf8"),
			"comparator.json": readFileSync(`${realDir}/comparator.json`, "utf8"),
			"negatives.json": readFileSync(`${realDir}/negatives.json`, "utf8"),
			"summary.json": JSON.stringify(summary, null, 2),
		};
		const { receipt, artifacts } = buildValidShapedReceipt({ X: overrides });
		const realAbs = `${process.cwd()}/${realRoot}`;
		const fixtureAbs = `${FIXTURE_REPO_ROOT}/${FIXTURE_INVOCATION_ROOT}`;
		const remap = (s: string): string =>
			s
				.split(realAbs)
				.join(fixtureAbs)
				.split(process.cwd())
				.join(FIXTURE_REPO_ROOT);
		const xPhase = xPhaseOf(receipt);
		xPhase.commands = realX.commands.map((cmd) => {
			const argv = (cmd.argv as string[]).map(remap);
			const cwd = typeof cmd.cwd === "string" ? remap(cmd.cwd) : cmd.cwd;
			return { ...cmd, argv, cwd };
		});
		expect(realX.commands.length).toBe(2 + IEBC01_C9_X_ROSTER_SIZE);
		const parsed = validate(receipt, artifacts);
		expect(codesOf(parsed)).toEqual([]);
		expect(parsed.acceptanceValid).toBe(true);
	});

	test("the SAME authoring tamper on the REAL committed sample is REJECTED", () => {
		// The genuine baseline positive must NOT be a rubber stamp: applying the
		// exact authoring tamper (F01-absent oracle argv ABSENT -> 2 with a
		// recomputed argv digest and artifact digest) to the REAL committed
		// collector/oracle/producer/command sample must be refused.
		const realRoot =
			".factory/evidence/ACT-CLINEMM-IEBC-01-C9-C2-EXECUTABLE-CORRESPONDENCE-INTEGRITY-AND-NATIVE-CURRENT-CLOSURE-01/invocation-d837fa39c742";
		const realDir = `${process.cwd()}/${realRoot}/phases/X`;
		const realOracleText = readFileSync(`${realDir}/oracle.json`, "utf8");
		const oldSha = sha256(JSON.stringify(["F01", "ABSENT"]));
		const newArgv = ["F01", "2"];
		const newSha = sha256(JSON.stringify(newArgv));
		const needle = `"key": "F01-absent",\n      "argv": [\n        "F01",\n        "ABSENT"\n      ],\n      "argvSha256": "${oldSha}"`;
		const repl = `"key": "F01-absent",\n      "argv": [\n        "F01",\n        "2"\n      ],\n      "argvSha256": "${newSha}"`;
		expect(realOracleText.includes(needle)).toBe(true);
		const tamperedOracle = realOracleText.replace(needle, repl);
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "oracle.json": tamperedOracle },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_BINDING_ARGV_DIGEST_DRIFT");
		expect(codes).toContain("IEBC01_C9_X_BINDING_ARGV_DRIFT");
	});
});

describe("IEBC01_C9_C3 R01 — every altered collector->oracle edge is rejected", () => {
	test("the exact authoring RED: F01-absent oracle argv ABSENT->2 is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const oracle = parseX(base, "oracle.json");
		const row = oracle.rows.find((r) => r.key === "F01-absent")!;
		expect(row.argv).toEqual(["--ref", "1".repeat(40), "--key", "F01-absent"]);
		const forgedArgv = ["F01", "2"];
		row.argv = forgedArgv;
		row.argvSha256 = sha256(JSON.stringify(forgedArgv));
		// Collector, projected producer, defaults and the recorded oracle
		// commands are untouched; only the oracle row (digest-consistent) moved.
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "oracle.json": JSON.stringify(oracle, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_BINDING_ARGV_DIGEST_DRIFT");
		expect(codes).toContain("IEBC01_C9_X_BINDING_ARGV_DRIFT");
	});

	test("a collector whose raw key is duplicated is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const collector = parseX(base, "producer-collector.json");
		const duplicated = {
			rows: [...collector.rows, { ...(collector.rows[0] as object) }],
		};
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "producer-collector.json": JSON.stringify(duplicated, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_COLLECTOR_DUPLICATE_KEY");
		expect(codes).toContain("IEBC01_C9_X_COLLECTOR_RAW_ROWS");
	});

	test("a collector that is NOT a declared X artifact is REJECTED", () => {
		const { receipt, artifacts } = buildValidShapedReceipt();
		const xPhase = xPhaseOf(receipt);
		xPhase.artifacts = xPhase.artifacts.filter(
			(a) => !a.path.endsWith("producer-collector.json"),
		);
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_ARTIFACT_MISSING");
		expect(codes).toContain("IEBC01_C9_X_COLLECTOR_ARTIFACT_UNREADABLE");
	});

	test("an altered collector measurement seal is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const summary = JSON.parse(base[xPath("summary.json")] as string) as {
			executionBinding: Record<string, unknown>;
		};
		summary.executionBinding.collectorArtifactSha256 = "0".repeat(64);
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "summary.json": JSON.stringify(summary, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_BINDING_COLLECTOR_SEAL_DRIFT");
		expect(codes).toContain("IEBC01_C9_X_BINDING_COLLECTOR_SHA_MISMATCH");
	});

	test("an absent execution binding is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const summary = JSON.parse(base[xPath("summary.json")] as string) as Record<
			string,
			unknown
		>;
		delete summary.executionBinding;
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "summary.json": JSON.stringify(summary, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed)).toContain("IEBC01_C9_X_EXECUTION_BINDING_ABSENT");
	});
});

describe("IEBC01_C9_C3 R01 — the recorded oracle occurrence and child stdout", () => {
	test("collector AND oracle argv changed consistently but the recorded command unchanged is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const oracle = parseX(base, "oracle.json");
		const collector = parseX(base, "producer-collector.json");
		const forgedArgv = ["--ref", "1".repeat(40), "--key", "F01-forged"];
		const forgedSha = sha256(JSON.stringify(forgedArgv));
		const oRow = oracle.rows.find((r) => r.key === "F01-absent")!;
		oRow.argv = forgedArgv;
		oRow.argvSha256 = forgedSha;
		const cRow = collector.rows.find((r) => r.key === "F01-absent")!;
		cRow.argv = forgedArgv;
		cRow.argvSha256 = forgedSha;
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: {
				"oracle.json": JSON.stringify(oracle, null, 2),
				"producer-collector.json": JSON.stringify(collector, null, 2),
			},
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		// The collector and oracle agree with each other, but the recorded
		// oracle subprocess still ran the ORIGINAL argv.
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_BINDING_ORACLE_ARGV_MISMATCH");
	});

	test("a swapped oracle command occurrence is REJECTED", () => {
		const { receipt, artifacts } = buildValidShapedReceipt();
		const xPhase = xPhaseOf(receipt);
		const a = xPhase.commands[2]!;
		const b = xPhase.commands[3]!;
		xPhase.commands[2] = b;
		xPhase.commands[3] = a;
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_BINDING_ORACLE_ARGV_MISMATCH");
		expect(codes).toContain("IEBC01_C9_X_BINDING_ORACLE_STDOUT_DIGEST");
	});

	test("a missing oracle command occurrence is REJECTED", () => {
		const { receipt, artifacts } = buildValidShapedReceipt();
		const xPhase = xPhaseOf(receipt);
		xPhase.commands = xPhase.commands.filter((_, i) => i !== 10);
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_BINDING_COMMAND_COUNT");
		expect(codes).toContain("IEBC01_C9_X_BINDING_ORACLE_COMMAND_TOTAL");
	});

	test("a reused oracle command occurrence is REJECTED", () => {
		const { receipt, artifacts } = buildValidShapedReceipt();
		const xPhase = xPhaseOf(receipt);
		xPhase.commands[4] = xPhase.commands[3] as never;
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed)).toContain(
			"IEBC01_C9_X_BINDING_ORACLE_ARGV_MISMATCH",
		);
	});

	test("a recorded stdout digest that does not match the exact oracle framing is REJECTED", () => {
		const { receipt, artifacts } = buildValidShapedReceipt();
		const xPhase = xPhaseOf(receipt);
		xPhase.commands[5] = {
			...(xPhase.commands[5] as object),
			stdoutSha256: sha256("some other child stdout"),
		};
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed)).toContain(
			"IEBC01_C9_X_BINDING_ORACLE_STDOUT_DIGEST",
		);
	});
});

describe("IEBC01_C9_C3 R01 — collector/producer identity and decision conservation", () => {
	test("a collector/projected-producer decision disagreement is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const producer = parseX(base, "producer.json");
		const row = producer.rows.find((r) => r.key === "F01-absent")!;
		row.decision = "DECISION|F01-absent|CONFLICT";
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "producer.json": JSON.stringify(producer, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed)).toContain(
			"IEBC01_C9_X_BINDING_PRODUCER_DECISION_DRIFT",
		);
	});

	test("a collector decision digest that does not recompute is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const collector = parseX(base, "producer-collector.json");
		const row = collector.rows.find((r) => r.key === "F01-absent")!;
		row.decisionSha256 = "0".repeat(64);
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "producer-collector.json": JSON.stringify(collector, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed)).toContain(
			"IEBC01_C9_X_COLLECTOR_DECISION_DIGEST_MISMATCH",
		);
	});

	test("a non-string collector argv is REJECTED (never coerced)", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const collector = parseX(base, "producer-collector.json");
		const row = collector.rows.find((r) => r.key === "F01-absent")!;
		row.argv = ["--ref", 1, "--key", "F01-absent"];
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "producer-collector.json": JSON.stringify(collector, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		expect(codesOf(parsed)).toContain(
			"IEBC01_C9_X_COLLECTOR_ARGV_NON_STRING",
		);
	});

	test("the same count with one REPLACEMENT row (wrong case identity) is REJECTED", () => {
		const { artifacts: base } = buildValidShapedReceipt();
		const collector = parseX(base, "producer-collector.json");
		const index = collector.rows.findIndex((r) => r.key === "F01-absent");
		collector.rows[index] = {
			...(collector.rows[index] as object),
			key: "F01-forged",
			family: "F01",
		};
		const { receipt, artifacts } = buildValidShapedReceipt({
			X: { "producer-collector.json": JSON.stringify(collector, null, 2) },
		});
		const parsed = validate(receipt, artifacts);
		expect(parsed.acceptanceValid).toBe(false);
		const codes = codesOf(parsed);
		expect(codes).toContain("IEBC01_C9_X_COLLECTOR_KEY_UNEXPECTED");
		expect(codes).toContain("IEBC01_C9_X_COLLECTOR_KEY_MISSING");
	});
});
