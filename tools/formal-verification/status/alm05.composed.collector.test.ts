// ACT-CLINEMM-ALM-05-C8-REPLAY-IDEMPOTENCE-NATIVE-REGISTRATION-AND-EXECUTABLE-CLOSURE-01
//
// EXERCISED CONTROLS FOR THE ALM-05 EXECUTABLE CAMPAIGN/PHASE COLLECTOR.
//
// The collector CONSUMES exactly-bound phase facts (verify, audit, oracle,
// mutation, correspondence, adverse) and assembles the composed receipt; the
// strict parser then re-validates the assembled receipt independently. Any
// shortfall in the collected facts is a FAILURE (fail-closed).
//
// All fixtures here are SYNTHETIC and contract-shaped — NOT accepted evidence.
import { describe, expect, it } from "bun:test";
import { createHash } from "node:crypto";
import {
	ALM05_ADVERSE_CONTROL_IDS,
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_EXPECTED_EXECUTION_COUNTS,
	ALM05_MUTATION_IDS,
	ALM05_MUTATION_OBLIGATIONS,
	ALM05_ORACLE_SUBKEYS,
	ALM05_PHASE_ARTIFACT_FILES,
	ALM05_ROSTER_PATHS,
	collectAlm05ComposedReceipt,
	type Alm05CollectionInput,
} from "../verification/alm05.composed.campaign.ts";
import {
	parseAlm05ComposedReceipt,
	type Alm05ComposedEvidenceView,
	type Alm05ComposedProvenance,
} from "./alm05.composed.receipt.ts";

const COMMIT = "c".repeat(40);
const TREE = "d".repeat(40);
const INVOCATION_ROOT = `${ALM05_COMPOSED_EVIDENCE_ROOT}/invocation-${COMMIT.slice(0, 12)}`;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const fakeSha = (label: string) => sha(`synthetic:${label}`);

function buildCollectionInput(): Alm05CollectionInput {
	const sourceClosure = ALM05_ROSTER_PATHS.map((path) => ({
		path,
		sha256: fakeSha(`src:${path}`),
	}));
	const phases = ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => ({
		phaseId,
		status: "PASS" as const,
		exit: 0,
		executions: ALM05_EXPECTED_EXECUTION_COUNTS[phaseId],
		artifacts: ALM05_PHASE_ARTIFACT_FILES[phaseId].map((path) => ({
			path,
			sha256: fakeSha(`artifact:${phaseId}:${path}`),
		})),
	}));
	// The declared execution counts must equal the declared artifact population
	// for the synthetic fixture to be internally consistent.
	return {
		executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
		executionCommit: COMMIT,
		executionTree: TREE,
		startedAt: "2027-01-01T00:00:00.000Z",
		outDirRelative: INVOCATION_ROOT,
		worktreeCleanBefore: true,
		worktreeCleanAfter: true,
		sourceClosure,
		phases,
		oracleSubkeys: ALM05_ORACLE_SUBKEYS.map((key) => ({ key, emitted: true })),
		mutations: ALM05_MUTATION_IDS.map((id) => ({
			id,
			intendedObligation: ALM05_MUTATION_OBLIGATIONS[id] as string,
			killed: true,
			cause: "postcondition",
			restored: true,
		})),
		adverseControls: ALM05_ADVERSE_CONTROL_IDS.map((id) => ({
			id,
			refused: true,
			cause: "intended",
		})),
	};
}

function evidenceFor(input: Alm05CollectionInput): Alm05ComposedEvidenceView {
	const map = new Map<string, string>();
	for (const phase of input.phases) {
		for (const artifact of phase.artifacts) {
			map.set(`${INVOCATION_ROOT}/${artifact.path}`, artifact.sha256);
		}
	}
	return {
		readText: () => null,
		sha256: (rel: string) => map.get(rel) ?? null,
	};
}

function provenanceFor(input: Alm05CollectionInput): Alm05ComposedProvenance {
	const map = new Map<string, string>();
	for (const entry of input.sourceClosure) map.set(entry.path, entry.sha256);
	return {
		resolveTree: (c: string) => (c === COMMIT ? TREE : null),
		readBlobSha256: (c: string, p: string) => (c === COMMIT ? (map.get(p) ?? null) : null),
		readBlobText: () => null,
	};
}

function collectAndParse(input: Alm05CollectionInput) {
	const collected = collectAlm05ComposedReceipt(input);
	const parsed = parseAlm05ComposedReceipt(JSON.stringify(collected.receipt), {
		evidence: evidenceFor(input),
		provenance: provenanceFor(input),
	});
	return { collected, parsed };
}

describe("ALM-05 campaign/phase collector — SYNTHETIC positive round-trip", () => {
	it("collects complete phase facts into a receipt the strict parser accepts", () => {
		const input = buildCollectionInput();
		const { collected, parsed } = collectAndParse(input);
		expect(collected.failures).toEqual([]);
		expect(collected.accepted).toBe(true);
		expect(parsed.parseError).toBeNull();
		expect(parsed.acceptanceReasons).toEqual([]);
		expect(parsed.acceptanceValid).toBe(true);
		expect(parsed.executionCommit).toBe(COMMIT);
		expect(parsed.executionTree).toBe(TREE);
		expect(parsed.invocationRoot).toBe(INVOCATION_ROOT);
	});

	it("the collected receipt never claims CURRENT and records a NONE runtime delta", () => {
		const { collected } = collectAndParse(buildCollectionInput());
		const receipt = collected.receipt as Record<string, unknown>;
		expect(receipt.acceptedCurrentClaimed).toBe(false);
		expect(receipt.productionRuntimeDelta).toBe("NONE");
	});
});

describe("ALM-05 campaign/phase collector — fail-closed controls (phases)", () => {
	it("a missing required phase is refused (never accepted)", () => {
		const input = buildCollectionInput();
		input.phases.splice(0, 1);
		const { collected, parsed } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_PHASE_MISSING:MODEL_VERIFY_AUDIT");
		expect(parsed.acceptanceValid).toBe(false);
	});

	it("a non-PASS phase is refused", () => {
		const input = buildCollectionInput();
		(input.phases[0] as { status: string }).status = "FAIL";
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_PHASE_NOT_PASS:MODEL_VERIFY_AUDIT");
	});

	it("a shortfall in the expected execution count is refused", () => {
		const input = buildCollectionInput();
		(input.phases[2] as { executions: number }).executions = 0;
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_PHASE_EXECUTIONS:MUTANT_ROSTER");
	});

	it("a missing declared phase artifact is refused", () => {
		const input = buildCollectionInput();
		input.phases[0]!.artifacts.splice(0, 1);
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(
			collected.failures.some((f) => f.startsWith("ALM05_COLLECT_ARTIFACT_MISSING:")),
		).toBe(true);
	});

	it("a foreign phase artifact is refused", () => {
		const input = buildCollectionInput();
		input.phases[0]!.artifacts.push({ path: "foreign.log", sha256: fakeSha("foreign") });
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(
			collected.failures.some((f) => f.startsWith("ALM05_COLLECT_ARTIFACT_FOREIGN:")),
		).toBe(true);
	});
});

describe("ALM-05 campaign/phase collector — fail-closed controls (oracle/mutation/adverse)", () => {
	it("an oracle subkey that was not emitted is refused", () => {
		const input = buildCollectionInput();
		(input.oracleSubkeys[0] as { emitted: boolean }).emitted = false;
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain(
			`ALM05_COLLECT_ORACLE_NOT_EMITTED:${ALM05_ORACLE_SUBKEYS[0]}`,
		);
	});

	it("a mutation that was not killed is refused", () => {
		const input = buildCollectionInput();
		(input.mutations[0] as { killed: boolean }).killed = false;
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_MUTATION_NOT_KILLED:M01");
	});

	it("a mutation with the wrong intended cause is refused", () => {
		const input = buildCollectionInput();
		(input.mutations[0] as { intendedObligation: string }).intendedObligation = "Wrong";
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_MUTATION_WRONG_CAUSE:M01");
	});

	it("a mutation not restored is refused", () => {
		const input = buildCollectionInput();
		(input.mutations[0] as { restored: boolean }).restored = false;
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_MUTATION_NOT_RESTORED:M01");
	});

	it("an adverse control that did not refuse is refused", () => {
		const input = buildCollectionInput();
		(input.adverseControls[0] as { refused: boolean }).refused = false;
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(
			collected.failures.some((f) => f.startsWith("ALM05_COLLECT_ADVERSE_NOT_REFUSED:")),
		).toBe(true);
	});

	it("a missing source-closure entry is refused", () => {
		const input = buildCollectionInput();
		input.sourceClosure.splice(0, 1);
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(
			collected.failures.some((f) => f.startsWith("ALM05_COLLECT_CLOSURE_MISSING:")),
		).toBe(true);
	});

	it("an unconfined invocation out-dir is refused", () => {
		const input = buildCollectionInput();
		(input as { outDirRelative: string }).outDirRelative =
			".factory/evidence/ACT-CLINEMM-FOREIGN/invocation-aaaa";
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_OUT_DIR_UNCONFINED");
	});

	it("a dirty worktree claim is refused", () => {
		const input = buildCollectionInput();
		(input as { worktreeCleanAfter: boolean }).worktreeCleanAfter = false;
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_WORKTREE_DIRTY");
	});

	it("an execution owner act mismatch is refused", () => {
		const input = buildCollectionInput();
		(input as { executionOwnerAct: string }).executionOwnerAct = "ACT-CLINEMM-OTHER";
		const { collected } = collectAndParse(input);
		expect(collected.accepted).toBe(false);
		expect(collected.failures).toContain("ALM05_COLLECT_OWNER_ACT_MISMATCH");
	});
});
