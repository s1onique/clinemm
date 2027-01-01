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
import { readFileSync } from "node:fs";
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
	ALM05_CELL_RELATIONS,
	ALM05_D_EXPECTED_FIELDS,
} from "../verification/alm05.correspondence.manifest.ts";
import {
	buildAlm05ExpectedIndex,
	buildAlm05RelationCoverage,
} from "./alm05.correspondence.validator.ts";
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

/**
 * The frozen model source path (declared fixture contract — the roster's own
 * load-bearing model entry). Declared here rather than imported: the receipt
 * module keeps its own copy private and C12 does not widen production surface
 * for a test fixture.
 */
const MODEL_SOURCE_PATH = "tools/formal-verification/verification/alm05.typed-policy-refusal.dfy";

/** The ACTUAL frozen model source. Read, never fabricated. */
const MODEL_SOURCE = readFileSync(
	`${process.cwd()}/${MODEL_SOURCE_PATH}`,
	"utf8",
);

/** First `ensures` clause of the lemma an obligation names (independent mapping). */
function firstEnsuresOf(lemmaName: string): string {
	const lines = MODEL_SOURCE.split(/\r?\n/);
	const start = lines.findIndex((line) => new RegExp(`^lemma\\s+${lemmaName}\\b`).test(line));
	if (start < 0) return "";
	for (let i = start + 1; i < lines.length; i += 1) {
		if (/^(lemma|function|predicate|datatype|class|method)\s+/.test(lines[i]!)) break;
		const match = /^\s*(ensures\b.*)$/.exec(lines[i]!);
		if (match !== null) return match[1]!.trim().replace(/\s+/g, " ");
	}
	return "";
}

function mutantLog(id: string, obligation: string, ensures: string): string {
	return [
		`# ALM-05 C9 original mutant ${id} (${obligation})`,
		`# dafny verify ${id}.dfy`,
		"# exit=4",
		"",
		`${id}.dfy(433,0): Error: a postcondition could not be proved on this return path`,
		"    |",
		"433 | {",
		"    | ^",
		"",
		`${id}.dfy(431,31): Related location: this is the postcondition that could not be proved`,
		"    |",
		`431 |   ${ensures}`,
		"    |   ^^",
		"",
		"Dafny program verifier finished with 30 verified, 1 errors",
		"",
	].join("\n");
}

function oracleRows(): string {
	return `${ALM05_ORACLE_SUBKEYS.map((key) => {
		const fields = ALM05_D_EXPECTED_FIELDS[key as keyof typeof ALM05_D_EXPECTED_FIELDS];
		return `${key}\t${fields.join("\t")}`;
	}).join("\n")}\n`;
}

function comparatorArtifact(): string {
	const cells = buildAlm05ExpectedIndex().map((cell) => {
		const cellId = `${cell.arm}:${cell.key}`;
		return {
			arm: cell.arm,
			key: cell.key,
			equal: true,
			relation: ALM05_CELL_RELATIONS[cellId],
		};
	});
	return `${JSON.stringify(
		{
			accepted: true,
			reasons: [],
			sourceDigest: sha("synthetic:source-closure"),
			cellCount: cells.length,
			comparableCount: buildAlm05RelationCoverage().comparableRelations,
			mismatchCount: 0,
			comparisons: cells,
		},
		null,
		2,
	)}\n`;
}

/**
 * BYTE-CONSISTENT synthetic artifact CONTENT for every declared artifact name.
 * The recorded digests are computed FROM these bytes, so the fixture is
 * internally consistent: a correct digest alone cannot validate content, and
 * the content validator sees the same bytes the digests describe.
 * SYNTHETIC — NOT accepted evidence, never publishable.
 */
function artifactContent(): Record<string, string> {
	const artifacts: Record<string, string> = {
		"model.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"model.audit.log": "Dafny auditor completed with 0 findings\n",
		"oracle.verify.log": "Dafny program verifier finished with 1 verified, 0 errors\n",
		"oracle.audit.log": "Dafny auditor completed with 0 findings\n",
		"restore.verify.log": "Dafny program verifier finished with 33 verified, 0 errors\n",
		"restore.audit.log": "Dafny auditor completed with 0 findings\n",
		"summary-model-verify-audit.json": "{}\n",
		"oracle.stdout.log": oracleRows(),
		"oracle.stderr.log": "",
		"summary-oracle-generation.json": "{}\n",
		"summary-mutant-roster.json": "{}\n",
		"summary-correspondence-witness.json": "{}\n",
		"correspondence-comparator.json": comparatorArtifact(),
		"summary-adverse-controls.json": "{}\n",
	};
	for (const id of ALM05_MUTATION_IDS) {
		const obligation = ALM05_MUTATION_OBLIGATIONS[id]!;
		artifacts[`mutant.${id}.log`] = mutantLog(id, obligation, firstEnsuresOf(obligation));
	}
	for (const id of ALM05_ADVERSE_CONTROL_IDS) {
		artifacts[`adverse.${id}.log`] = `REFUSED cause=intended (${id}, intended=ALM05_ADVERSE)\n`;
	}
	return artifacts;
}

function buildCollectionInput(): Alm05CollectionInput {
	const content = artifactContent();
	const sourceClosure = ALM05_ROSTER_PATHS.map((path) => ({
		path,
		// the model source digest is the digest of the ACTUAL model bytes read above
		sha256: path === MODEL_SOURCE_PATH ? sha(MODEL_SOURCE) : fakeSha(`src:${path}`),
	}));
	const phases = ALM05_COMPOSED_PHASE_ROSTER.map((phaseId) => ({
		phaseId,
		status: "PASS" as const,
		exit: 0,
		executions: ALM05_EXPECTED_EXECUTION_COUNTS[phaseId],
		artifacts: ALM05_PHASE_ARTIFACT_FILES[phaseId].map((path) => ({
			path,
			// BYTE-CONSISTENT: the recorded digest is the digest of the content the
			// fixture's own reader returns for this artifact.
			sha256: path in content ? sha(content[path] as string) : fakeSha(`artifact:${phaseId}:${path}`),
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
	const content = artifactContent();
	const map = new Map<string, string>();
	for (const phase of input.phases) {
		for (const artifact of phase.artifacts) {
			map.set(`${INVOCATION_ROOT}/${artifact.path}`, artifact.sha256);
		}
	}
	return {
		// the REAL reader: bytes the digests above describe (SYNTHETIC content, but
		// byte-consistent, and never a plausible default for an undeclared name)
		readText: (rel: string) => {
			const name = rel.slice(rel.lastIndexOf("/") + 1);
			return name in content ? (content[name] as string) : null;
		},
		sha256: (rel: string) => map.get(rel) ?? null,
	};
}

function provenanceFor(input: Alm05CollectionInput): Alm05ComposedProvenance {
	const map = new Map<string, string>();
	for (const entry of input.sourceClosure) map.set(entry.path, entry.sha256);
	return {
		resolveTree: (c: string) => (c === COMMIT ? TREE : null),
		readBlobSha256: (c: string, p: string) => (c === COMMIT ? (map.get(p) ?? null) : null),
		// the REAL provenance reader for the frozen model source; every other path
		// stays absent (fail-closed — no plausible default is ever invented)
		readBlobText: (c: string, p: string) =>
			c === COMMIT && p === MODEL_SOURCE_PATH ? MODEL_SOURCE : null,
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
		// The fixture is byte-consistent and structurally complete, so the ONLY
		// remaining acceptance refusals are the FROZEN manifest's own
		// capture_insufficient cells. That set is DERIVED from the manifest (never
		// hardcoded), and an insufficient cell is a REJECTION, not a downgrade:
		// acceptanceValid must stay false while any such cell exists.
		const expectedInsufficientCells = Object.entries(ALM05_CELL_RELATIONS)
			.filter(([, kind]) => kind === "capture_insufficient")
			.map(([cell]) => cell)
			.sort();
		const emittedInsufficientCells = parsed.acceptanceReasons
			.filter((r) => r.code === "ALM05_CONTENT_REFUSED:ALM05_CONTENT_CORRESPONDENCE_CAPTURE_INSUFFICIENT")
			.map((r) => r.detail ?? "")
			.sort();
		expect(emittedInsufficientCells).toEqual(expectedInsufficientCells);
		expect(parsed.acceptanceReasons.length).toBe(expectedInsufficientCells.length);
		expect(parsed.acceptanceValid).toBe(expectedInsufficientCells.length === 0);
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
