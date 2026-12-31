/**
 * ACT-CLINEMM-IEBC-01-C9-C2 — a VALID-SHAPED synthetic IEBC composed receipt
 * fixture used ONLY by the qualification tests.
 *
 * It is never published, never written into the accepted index and never
 * asserted as CURRENT. Its single purpose is to construct an envelope that
 * reaches the deep per-phase re-derivation branches of the real typed receipt
 * validator so that a digest-consistent tamper of ONE artifact can be measured
 * against the actual receiving validator instead of a malformed empty envelope.
 */
import { createHash } from "node:crypto";
import {
	IEBC01_C9_COMPOSED_ACT_ID,
	IEBC01_C9_COMPOSED_ENTRYPOINT,
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_EXPECTED_EXECUTION_COUNTS,
	IEBC01_C9_FINAL_PHASE_ID,
	IEBC01_C9_MUTANT_VARIANTS,
	IEBC01_C9_PHASE_ARTIFACT_FILES,
	IEBC01_C9_X_ROSTER_KEYS,
	type Iebc01C9ComposedPhaseId,
} from "../verification/iebc01c9c1.composed.campaign.ts";

const sha256 = (value: string): string =>
	createHash("sha256").update(value).digest("hex");

export const FIXTURE_HEAD = "1".repeat(40);
export const FIXTURE_TREE = "2".repeat(40);
export const FIXTURE_INVOCATION_ROOT = `${IEBC01_C9_COMPOSED_EVIDENCE_ROOT}/w2/inv-0001`;
/** Absolute (synthetic) repository root the recorded X children ran against. */
export const FIXTURE_REPO_ROOT = "/fixture/repo";
export const FIXTURE_BUN = "/fixture/bun";
export const FIXTURE_ORACLE_EXECUTABLE = `${FIXTURE_REPO_ROOT}/${FIXTURE_INVOCATION_ROOT}/phases/X/oracle-build/oracle-py`;
export const FIXTURE_ORACLE_FRAMING = "IEBC01C7_ORACLE_V1";
const FLAKE_LOCK_TEXT = JSON.stringify({
	nodes: {
		nixpkgs: { locked: { repo: "nixpkgs", rev: "b".repeat(40) } },
	},
});
const FLAKE_LOCK_SHA = sha256(FLAKE_LOCK_TEXT);
const SOURCE_INPUT_SHA = sha256("source-input");

/** Content of every artifact the fixture emits, keyed by repo-relative path. */
export type FixtureArtifacts = Record<string, string>;

const vitestLog = (testsPassed: number): string =>
	`\n Test Files  1 passed (1)\n      Tests  ${testsPassed} passed (${testsPassed})\n`;

const verifyLog = (verified: number): string =>
	`Dafny program verifier finished with ${verified} verified, 0 errors\n`;

const auditLog =
	"Dafny auditor completed with 0 findings\n\nDafny program verifier did not attempt verification\n";

/**
 * The REAL committed runner framing (`iebc01c6.semantic-mutants.ts`): every
 * per-variant field the strict parser reads, plus the baseline/restored/
 * canonical conservation lines and the campaign-level killed/survivors/verdict.
 */
const mutantLog = (): string => {
	const lines: string[] = [
		"IEBC01C6_MUTANTS_LAYER=MODEL",
		"IEBC01C6_MUTANT_COUNT=19",
		`IEBC01C6_MUTANT_IDS=${IEBC01_C9_MUTANT_VARIANTS.join(",")}`,
		"IEBC01C6_BASELINE_C3_EXIT=0",
		"IEBC01C6_BASELINE_C3_SUMMARY=42 verified, 0 errors",
		"IEBC01C6_BASELINE_EXIT=0",
		"IEBC01C6_BASELINE_SUMMARY=54 verified, 0 errors",
		"IEBC01C6_BASELINE_VERDICT=PASS",
	];
	for (const v of IEBC01_C9_MUTANT_VARIANTS) {
		lines.push(`IEBC01C6_${v}_TARGET=C6`);
		lines.push(`IEBC01C6_${v}_DEFECT=fixture-defect`);
		lines.push(`IEBC01C6_${v}_MUTANT_SHA256=${sha256(`mutant-${v}`)}`);
		lines.push(`IEBC01C6_${v}_EXPECTED_PROPERTY=fixtureProperty`);
		lines.push(`IEBC01C6_${v}_EXIT=2`);
		lines.push(`IEBC01C6_${v}_ERROR_COUNT=1`);
		lines.push(`IEBC01C6_${v}_NON_SEMANTIC=NO`);
		lines.push(`IEBC01C6_${v}_NAMES_PROPERTY=YES`);
		lines.push(`IEBC01C6_${v}_RESULT=KILLED`);
		lines.push(`IEBC01C6_${v}_DIAGNOSTIC=Error: fixture postcondition violation`);
	}
	lines.push("IEBC01C6_RESTORED_C3_EXIT=0");
	lines.push("IEBC01C6_RESTORED_C3_SUMMARY=42 verified, 0 errors");
	lines.push("IEBC01C6_RESTORED_EXIT=0");
	lines.push("IEBC01C6_RESTORED_SUMMARY=54 verified, 0 errors");
	lines.push("IEBC01C6_RESTORED_VERDICT=PASS");
	lines.push("IEBC01C6_CANONICAL_UNCHANGED=YES");
	lines.push("IEBC01C6_KILLED_COUNT=19/19");
	lines.push("IEBC01C6_SURVIVORS=NONE");
	lines.push("IEBC01C6_CAMPAIGN_VERDICT=PASS");
	return `${lines.join("\n")}\n`;
};

export function oracleDecisionFor(key: string): string {
	return `DECISION|${key}|ok`;
}

const argvFor = (key: string): string[] => ["--ref", FIXTURE_HEAD, "--key", key];

/**
 * Build the artifact bytes for one phase. `overrides` replaces individual file
 * contents so a tampered-but-digest-consistent variant can be measured.
 */
export function fixturePhaseArtifacts(
	phaseId: Iebc01C9ComposedPhaseId,
	overrides: Record<string, string> = {},
): FixtureArtifacts {
	const prefix = `${FIXTURE_INVOCATION_ROOT}/phases/${phaseId}/`;
	const out: FixtureArtifacts = {};
	const put = (name: string, content: string) => {
		out[`${prefix}${name}`] = overrides[name] ?? content;
	};
	if (phaseId === "Q") {
		for (let i = 0; i < IEBC01_C9_EXPECTED_EXECUTION_COUNTS.Q; i++) {
			put(`suite-${i}.log`, vitestLog(3));
		}
		put("summary.json", JSON.stringify({ suiteCount: IEBC01_C9_EXPECTED_EXECUTION_COUNTS.Q }));
		return out;
	}
	if (phaseId === "F") {
		put("model.verify.log", verifyLog(54));
		put("model-import.verify.log", verifyLog(42));
		put("harness-c6.verify.log", verifyLog(11));
		put("harness-c7.verify.log", verifyLog(9));
		put("audit.log", auditLog);
		put("oracle.build.log", "build ok\n");
		put("summary.json", JSON.stringify({ auditFindings: 0, oracleBuilt: true }));
		return out;
	}
	if (phaseId === "M") {
		put("mutants.log", mutantLog());
		put("summary.json", JSON.stringify({ killed: 19, survivors: 0 }));
		return out;
	}
	if (phaseId === "X") {
		// LOSSLESS RAW SEQUENCE encodings: a keyed object would discard a
		// duplicate key before the validator could see it (R01/R02).
		const oracleRows = IEBC01_C9_X_ROSTER_KEYS.map((key) => {
			const argv = argvFor(key);
			return {
				key,
				argv,
				argvSha256: sha256(JSON.stringify(argv)),
				decision: oracleDecisionFor(key),
			};
		});
		put("oracle.json", JSON.stringify({ rows: oracleRows }, null, 2));
		const producerRows = IEBC01_C9_X_ROSTER_KEYS.map((key) => ({
			key,
			decision: oracleDecisionFor(key),
		}));
		put("producer.json", JSON.stringify({ rows: producerRows }, null, 2));
		// C9-C3 — R01: the FRESH measured collector artifact. It is a declared,
		// hash-bound X artifact and the measured raw row sequence the oracle
		// invocations were actually launched from.
		const collectorRows = IEBC01_C9_X_ROSTER_KEYS.map((key) => {
			const argv = argvFor(key);
			const decision = oracleDecisionFor(key);
			return {
				key,
				family: key.split("-")[0],
				argv,
				argvSha256: sha256(JSON.stringify(argv)),
				decision,
				decisionSha256: sha256(decision),
				measured: { configuredMib: 8 },
			};
		});
		put(
			"producer-collector.json",
			JSON.stringify({ rows: collectorRows }, null, 2),
		);
		const collectorSha = sha256(out[`${prefix}producer-collector.json`] ?? "");
		put(
			"comparator.json",
			JSON.stringify({ ok: true, compared: IEBC01_C9_X_ROSTER_KEYS.length, errors: [] }),
		);
		put(
			"negatives.json",
			JSON.stringify({
				negatives: [
					"missing-row",
					"extra-row",
					"wrong-outcome",
					"malformed-empty-row",
					"duplicate-oracle-row",
					"duplicate-producer-row",
				].map((name) => ({ name, rejected: true })),
			}),
		);
		put(
			"summary.json",
			JSON.stringify({
				oracleRows: IEBC01_C9_X_ROSTER_KEYS.length,
				producerRows: IEBC01_C9_X_ROSTER_KEYS.length,
				compared: IEBC01_C9_X_ROSTER_KEYS.length,
				executionBinding: {
					collectorArtifact: "producer-collector.json",
					collectorArtifactSha256: collectorSha,
					collectorArtifactSha256AtSeal: collectorSha,
					collectorCommandOrdinal: 1,
					oracleBuildCommandOrdinal: 0,
					oracleExecutable: `${FIXTURE_REPO_ROOT}/${FIXTURE_INVOCATION_ROOT}/phases/X/oracle-build/oracle-py`,
					oracleDecisionFraming: "IEBC01C7_ORACLE_V1",
				},
			}),
		);
		return out;
	}
	put("adverse.json", vitestLog(6));
	// R06: the regenerated per-variant receipts (lossless raw sequence) plus a
	// summary that AGREES with them.
	const canonicalSha = sha256("canonical-production");
	const adverseRows = ["P-M06a", "P-M06b", "P-M06c"].map((variant) => ({
		variant,
		rejected: true,
		canonicalUnchanged: true,
		canonicalShaBefore: canonicalSha,
		canonicalShaAfter: canonicalSha,
		mutantSha256: sha256(`mutant-${variant}`),
		oracleArgvSha256: sha256(`argv-${variant}`),
		oracleDecision: "inventoryKnown=true|evictionSucceeded=true|entries=1|verifiedSum=0|exact=false",
	}));
	put(
		"variants.json",
		JSON.stringify({ rows: adverseRows, canonicalSha256: canonicalSha, canonicalUnchanged: true }, null, 2),
	);
	put("negatives.json", JSON.stringify({ negatives: [{ name: "missing-phase", rejected: true }] }));
	put(
		"summary.json",
		JSON.stringify({
			variants: ["P-M06a", "P-M06b", "P-M06c"],
			regenerated: true,
			canonicalSha256: canonicalSha,
			negativesRejected: 5,
		}),
	);
	return out;
}

const OK_COMMAND_BASE = {
	cwd: FIXTURE_REPO_ROOT,
	exit: 0,
	signal: null,
	timedOut: false,
	spawnFailed: false,
	startedAt: "1970-01-01T00:00:00.000Z",
	finishedAt: "1970-01-01T00:00:00.000Z",
	durationMs: 1,
	stderrSha256: sha256("stderr"),
};

/**
 * C9-C3 — R01: the 29 recorded X child invocations of the VALID-SHAPED fixture:
 * ONE compiled-oracle build, ONE real-seam collector, and ONE oracle execution
 * per measured collector row, in the exact order the campaign spawns them. The
 * argv/stdout digests are derived from the BASE measured rows (never from a
 * tampered override), so a tampered candidate cannot silently move the recorded
 * child invocations with it.
 */
export function fixtureXCommands(): Array<Record<string, unknown>> {
	const build = {
		...OK_COMMAND_BASE,
		argv: [
			"/fixture/dafny",
			"build",
			"--target:py",
			`--output:${FIXTURE_REPO_ROOT}/${FIXTURE_INVOCATION_ROOT}/phases/X/oracle-build/oracle`,
			"tools/formal-verification/verification/iebc01c7.oracle.harness.dfy",
		],
		stdoutSha256: sha256("build-stdout"),
	};
	const collector = {
		...OK_COMMAND_BASE,
		cwd: `${FIXTURE_REPO_ROOT}/apps/vscode`,
		argv: [
			FIXTURE_BUN,
			"x",
			"vitest",
			"run",
			"src/sdk/__tests__/iebc01c9c2.producer-collector.test.ts",
		],
		stdoutSha256: sha256("collector-stdout"),
	};
	const oracle = IEBC01_C9_X_ROSTER_KEYS.map((key) => ({
		...OK_COMMAND_BASE,
		argv: ["python3", FIXTURE_ORACLE_EXECUTABLE, ...argvFor(key)],
		stdoutSha256: sha256(
			`${FIXTURE_ORACLE_FRAMING}\n${oracleDecisionFor(key)}\n`,
		),
	}));
	return [build, collector, ...oracle];
}

function commandStub(index: number): Record<string, unknown> {
	return {
		argv: ["fixed", String(index)],
		cwd: ".",
		exit: 0,
		signal: null,
		timedOut: false,
		spawnFailed: false,
		startedAt: "1970-01-01T00:00:00.000Z",
		finishedAt: "1970-01-01T00:00:00.000Z",
		durationMs: 1,
		stdoutSha256: sha256(`stdout-${index}`),
		stderrSha256: sha256(`stderr-${index}`),
	};
}

export interface FixtureReceipt {
	readonly receipt: Record<string, unknown>;
	readonly artifacts: FixtureArtifacts;
}

/**
 * Build a complete, valid-shaped receipt whose every recorded artifact digest
 * matches the bytes the evidence view will serve. `artifactOverrides` lets a
 * caller tamper a specific artifact while keeping its digest consistent.
 */
export function buildValidShapedReceipt(
	artifactOverrides: Record<string, Record<string, string>> = {},
): FixtureReceipt {
	const artifacts: FixtureArtifacts = {};
	const phases = IEBC01_C9_COMPOSED_PHASE_ROSTER.map((phaseId) => {
		const files = fixturePhaseArtifacts(phaseId, artifactOverrides[phaseId] ?? {});
		for (const [path, content] of Object.entries(files)) artifacts[path] = content;
		const count = IEBC01_C9_EXPECTED_EXECUTION_COUNTS[phaseId];
		return {
			phaseId,
			required: true,
			status: "PASS",
			commands:
				phaseId === "X"
					? fixtureXCommands()
					: Array.from({ length: count }, (_, i) => commandStub(i)),
			executionCount: count,
			expected: {},
			actual: {},
			artifacts: IEBC01_C9_PHASE_ARTIFACT_FILES[phaseId].map((f) => ({
				path: `${FIXTURE_INVOCATION_ROOT}/phases/${phaseId}/${f}`,
				sha256: sha256(artifacts[`${FIXTURE_INVOCATION_ROOT}/phases/${phaseId}/${f}`] ?? ""),
			})),
			failureReasons: [] as string[],
		};
	});

	const inputs = [
		{ path: "tools/formal-verification/flake.lock", sha256: FLAKE_LOCK_SHA },
		{ path: "tools/formal-verification/flake.nix", sha256: SOURCE_INPUT_SHA },
	];
	const closureFingerprint = createHash("sha256")
		.update(
			inputs
				.map((e) => `${e.path}\0${e.sha256}\n`)
				.sort()
				.join(""),
		)
		.digest("hex");

	const receipt: Record<string, unknown> = {
		schema: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: IEBC01_C9_COMPOSED_ACT_ID,
		campaignDefinitionAct: IEBC01_C9_COMPOSED_ACT_ID,
		executionOwnerAct: IEBC01_C9_EXECUTION_OWNER_ACT_ID,
		subject: { id: IEBC01_C9_COMPOSED_SUBJECT_ID, scope: IEBC01_C9_COMPOSED_SCOPE },
		acceptedCurrentClaimed: false,
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		invocation: {
			id: "fixture-invocation",
			runner: IEBC01_C9_COMPOSED_ENTRYPOINT,
			argv: ["--ref", FIXTURE_HEAD, "--out-dir", FIXTURE_INVOCATION_ROOT],
			cwd: ".",
			startedAt: "1970-01-01T00:00:00.000Z",
			finishedAt: "1970-01-01T00:00:01.000Z",
			durationMs: 1000,
			executionCount: 1,
		},
		qualifyingSubject: {
			requestedRef: FIXTURE_HEAD,
			head: FIXTURE_HEAD,
			tree: FIXTURE_TREE,
			branch: "main",
			headAfter: FIXTURE_HEAD,
			treeAfter: FIXTURE_TREE,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
			unexpectedEntries: [] as string[],
		},
		toolchain: {
			dafny: { version: "4.11.0", path: "dafny" },
			z3: { version: "4.16.0", path: "z3" },
			node: { version: "v22.22.3", path: "node" },
			bun: { version: "1.4.4", path: "bun" },
			bunRuntimeVersion: Bun.version,
			flakeLockSha256: FLAKE_LOCK_SHA,
		},
		sourceInputs: {
			before: inputs,
			after: inputs,
			drift: [] as string[],
			failures: [] as string[],
			closureFingerprintBefore: closureFingerprint,
			closureFingerprintAfter: closureFingerprint,
		},
		phases,
		finalComposedQualification: {
			phaseId: IEBC01_C9_FINAL_PHASE_ID,
			status: "PASS",
			suppliedByUser: false,
			derivedFrom: [...IEBC01_C9_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...IEBC01_C9_COMPOSED_PHASE_ROSTER],
			includedPhases: [...IEBC01_C9_COMPOSED_PHASE_ROSTER],
			reasons: [] as string[],
		},
		preflightFailures: [] as string[],
		verdict: "COMPOSED_PASS",
		reasons: [] as string[],
	};
	return { receipt, artifacts };
}

/** Evidence view over the fixture's own artifact bytes. */
export function fixtureEvidence(artifacts: FixtureArtifacts) {
	return {
		readText: (relPath: string): string | null =>
			Object.prototype.hasOwnProperty.call(artifacts, relPath)
				? (artifacts[relPath] as string)
				: null,
		sha256: (relPath: string): string | null =>
			Object.prototype.hasOwnProperty.call(artifacts, relPath)
				? sha256(artifacts[relPath] as string)
				: null,
	};
}

/** Independent Git provenance stub that resolves only the fixture subject. */
export function fixtureProvenance() {
	const blobs: Record<string, string> = {
		"tools/formal-verification/flake.lock": FLAKE_LOCK_SHA,
		"tools/formal-verification/flake.nix": SOURCE_INPUT_SHA,
	};
	return {
		resolveTree: (commit: string): string | null =>
			commit === FIXTURE_HEAD ? FIXTURE_TREE : null,
		readBlobSha256: (_commit: string, path: string): string | null =>
			Object.prototype.hasOwnProperty.call(blobs, path) ? (blobs[path] as string) : null,
		// The committed flake.lock the pinned-environment identity is read from.
		readBlobText: (_commit: string, path: string): string | null =>
			path === "tools/formal-verification/flake.lock" ? FLAKE_LOCK_TEXT : null,
	};
}
