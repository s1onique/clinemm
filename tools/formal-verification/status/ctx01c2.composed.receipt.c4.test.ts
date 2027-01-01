// ACT-CLINEMM-CTX-01-C4-TOOLCHAIN-RECEIPT-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01
//
// QUALIFICATION-ONLY CONTROLS FOR QD01 (missing toolchain identity at the CTX
// receipt seam). These drive the REAL typed CTX parser with REAL committed
// receipt text (R01) and with SYNTHETIC_REAL fixtures — the ACTUAL parser over
// SYNTHETIC inputs — where exactly ONE decisive toolchain property is varied
// while every other logical condition is held fixed within each pair.
//
// They assert parser BEHAVIOUR, never declared constants: a parser that
// inserted a pin, defaulted to the required value or read the host would
// produce a different recorded map and fail here.
import { createHash } from "node:crypto";
import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import {
	CTX01C2_PHASE_ARTIFACT_FILES,
	parseCtx01c2ComposedReceipt,
	type Ctx01c2ComposedEvidenceView,
	type Ctx01c2ComposedParseResult,
	type Ctx01c2ComposedProvenance,
} from "./ctx01c2.composed.receipt.ts";
import {
	CTX01C2_COMPOSED_ACT_ID,
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	CTX01C2_FINAL_PHASE_ID,
	CTX01C2_FLAKE_LOCK_PATH,
	CTX01C2_ROSTER_PATHS,
	CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
} from "../verification/ctx01c2.composed.campaign.ts";
// ACT-CLINEMM-CTX-01-C7 (Q03): a FRESH C7 acceptance requires coherent segment
// evidence. This helper HOLDS THAT CONDITION FIXED so each C4 toolchain
// discriminator still varies exactly ONE decisive condition.
import {
	ctx01c7CoherentSegmentEvidence,
	ctx01c7RecordedModelRowsJson,
} from "./ctx01c7.segment-fixture.ts";

/** The REAL committed incumbent C2 receipt (never edited by this ACT). */
const LEGACY_RECEIPT_PATH =
	".factory/evidence/ACT-CLINEMM-CTX-01-C2-BOUNDED-LIFETIME-COVERAGE-CAPACITY-AND-NATIVE-CURRENT-01/C2-FORMAL/campaign3/campaign-receipt.json";

const sha256Text = (t: string): string => createHash("sha256").update(t, "utf8").digest("hex");

const COMMIT = "1".repeat(40);
const TREE = "2".repeat(40);
const OUT_DIR = `${CTX01C2_COMPOSED_EVIDENCE_ROOT}/c4-control-fixture`;
const LOCK_SHA = "a".repeat(64);
const NIXPKGS_REV = "b".repeat(40);

/** The canonical keys the status authority reads (`evaluateToolchain`). */
const VALID_TOOLS = {
	dafny: "4.11.0",
	solver_version: "4.16.0",
	solver_kind: "z3",
	node: "22.22.3",
} as const;
const VALID_ENV = {
	nixpkgs_rev: NIXPKGS_REV,
	flake_lock_sha256: LOCK_SHA,
} as const;

/** Source-input blob digest for a committed path (fixture provenance). */
const blobDigest = (path: string): string => sha256Text(`blob:${path}`);

const closureFingerprint = (paths: readonly string[]): string => {
	const lines = paths
		.map((p) => `${p}\0${blobDigest(p)}\n`)
		.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
	return sha256Text(lines.join(""));
};

interface Craft {
	readonly recordedTools?: Record<string, string> | null;
	readonly recordedPinnedEnv?: Record<string, string> | null;
	readonly conservedBeforeAfter?: unknown;
	/** What the probe artifact body reports for the measured maps. */
	readonly probeTools?: Record<string, string> | null;
	readonly probeEnv?: Record<string, string> | null;
	readonly probeFailures?: readonly string[];
	/** What the COMMITTED lock blob digest actually is. */
	readonly committedLockSha?: string;
	/** Replace the probe artifact text entirely (null: artifact absent). */
	readonly probeTextOverride?: string | null;
	readonly subjectId?: string;
	readonly scope?: string;
	readonly executionOwnerAct?: string;
	readonly invocationRoot?: string;
	readonly duplicatePhaseId?: string;
	readonly extraPhaseId?: string;
}

interface Fixture {
	readonly text: string;
	readonly evidence: Ctx01c2ComposedEvidenceView;
	readonly provenance: Ctx01c2ComposedProvenance;
}

/**
 * SYNTHETIC_REAL fixture: the ACTUAL typed parser over a SYNTHETIC receipt that
 * is structurally complete for every non-toolchain condition, so a single
 * varied toolchain property is the decisive cause of any refusal.
 */
function craftReceipt(craft: Craft = {}): Fixture {
	const committedLockSha = craft.committedLockSha ?? LOCK_SHA;
	const recordedTools =
		craft.recordedTools === undefined ? { ...VALID_TOOLS } : craft.recordedTools;
	const recordedPinnedEnv =
		craft.recordedPinnedEnv === undefined ? { ...VALID_ENV } : craft.recordedPinnedEnv;
	const probeTools = craft.probeTools === undefined ? { ...VALID_TOOLS } : craft.probeTools;
	const probeEnv = craft.probeEnv === undefined ? { ...VALID_ENV } : craft.probeEnv;
	const probeFailures = craft.probeFailures ?? [];
	const invocationRoot = craft.invocationRoot ?? OUT_DIR;

	const artifactText = new Map<string, string>();
	const artifactsFor = (phaseId: string) =>
		(CTX01C2_PHASE_ARTIFACT_FILES as Record<string, readonly string[]>)[phaseId]!.map((name) => {
			const body = artifactText.get(name) ?? `synthetic:${name}\n`;
			artifactText.set(name, body);
			return { path: name, sha256: sha256Text(body) };
		});

	const probeBody =
		craft.probeTextOverride !== undefined
			? craft.probeTextOverride
			: `${JSON.stringify(
					{
						recordedTools: probeTools,
						recordedPinnedEnv: probeEnv,
						invocationEvidence: { "dafny.output": "Dafny 4.11.0" },
						failures: probeFailures,
					},
					null,
					2,
				)}\n`;
	if (probeBody !== null) artifactText.set(CTX01C2_TOOLCHAIN_PROBE_ARTIFACT, probeBody);
	// ACT-CLINEMM-CTX-01-C7: the native MUTANT_ROSTER records the validated
	// aggregate (14 total / 14 detected) and the fresh C7 acceptance requires
	// coherent segment evidence at the canonical ACT root. Both are held FIXED.
	artifactText.set("c1-model-mutants.json", ctx01c7RecordedModelRowsJson());
	const segmentTexts = ctx01c7CoherentSegmentEvidence({
		evidenceRoot: CTX01C2_COMPOSED_EVIDENCE_ROOT,
		ownerAct: CTX01C2_EXECUTION_OWNER_ACT_ID,
		subjectId: CTX01C2_COMPOSED_SUBJECT_ID,
		scope: CTX01C2_COMPOSED_SCOPE,
		qualifyingCommit: COMMIT,
		qualifyingTree: TREE,
		closureFingerprint: closureFingerprint(CTX01C2_ROSTER_PATHS),
		toolchain: {
			dafny: VALID_TOOLS.dafny,
			z3: VALID_TOOLS.solver_version,
			node: VALID_TOOLS.node,
			bun: "1.4.4",
			nixpkgsRev: NIXPKGS_REV,
			flakeLockSha256: LOCK_SHA,
		},
	});

	const phases = [...CTX01C2_COMPOSED_PHASE_ROSTER].map((phaseId) => ({
		phaseId,
		status: "PASS",
		exitCode: 0,
		artifacts: artifactsFor(phaseId),
	}));
	if (craft.duplicatePhaseId !== undefined) {
		phases.push({ ...phases[0]!, phaseId: craft.duplicatePhaseId });
	}
	if (craft.extraPhaseId !== undefined) {
		phases.push({ ...phases[0]!, phaseId: craft.extraPhaseId });
	}

	const receipt = {
		schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: CTX01C2_COMPOSED_ACT_ID,
		campaignDefinitionAct: CTX01C2_COMPOSED_ACT_ID,
		executionOwnerAct: craft.executionOwnerAct ?? CTX01C2_EXECUTION_OWNER_ACT_ID,
		subject: {
			id: craft.subjectId ?? CTX01C2_COMPOSED_SUBJECT_ID,
			scope: craft.scope ?? CTX01C2_COMPOSED_SCOPE,
		},
		acceptedCurrentClaimed: false,
		productionRuntimeDelta: "NONE",
		finalPhaseId: CTX01C2_FINAL_PHASE_ID,
		invocation: {
			runner: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
			startedAt: "2027-01-01T00:00:00.000Z",
			argv: ["--ref", COMMIT, "--out-dir", invocationRoot],
		},
		qualifyingSubject: {
			requestedRef: COMMIT,
			head: COMMIT,
			tree: TREE,
			headAfter: COMMIT,
			treeAfter: TREE,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
			unexpectedEntries: [],
		},
		sourceInputs: {
			before: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: blobDigest(p) })),
			after: CTX01C2_ROSTER_PATHS.map((p) => ({ path: p, sha256: blobDigest(p) })),
			drift: [],
			failures: [],
			closureFingerprintBefore: closureFingerprint(CTX01C2_ROSTER_PATHS),
			closureFingerprintAfter: closureFingerprint(CTX01C2_ROSTER_PATHS),
		},
		...(recordedTools === null ? {} : { recordedTools }),
		...(recordedPinnedEnv === null ? {} : { recordedPinnedEnv }),
		toolchain: {
			probeArtifact: CTX01C2_TOOLCHAIN_PROBE_ARTIFACT,
			probeArtifactSha256: sha256Text(probeBody ?? ""),
			conservedBeforeAfter: craft.conservedBeforeAfter ?? true,
			invocationEvidence: { "bun.executable": "/fixture/bun", "bun.version": "1.4.4" },
		},
		phases,
	};

	const evidence: Ctx01c2ComposedEvidenceView = {
		readText: (rel) => {
			const segmentText = segmentTexts.get(rel);
			if (segmentText !== undefined) return segmentText;
			const name = rel.split("/").pop() ?? "";
			if (probeBody === null && name === CTX01C2_TOOLCHAIN_PROBE_ARTIFACT) return null;
			return artifactText.get(name) ?? null;
		},
		sha256: (rel) => {
			const segmentText = segmentTexts.get(rel);
			if (segmentText !== undefined) return sha256Text(segmentText);
			const name = rel.split("/").pop() ?? "";
			if (probeBody === null && name === CTX01C2_TOOLCHAIN_PROBE_ARTIFACT) return null;
			const body = artifactText.get(name);
			return body === undefined ? null : sha256Text(body);
		},
	};
	const provenance: Ctx01c2ComposedProvenance = {
		resolveTree: (commit) => (commit === COMMIT ? TREE : null),
		readBlobSha256: (commit, path) => {
			if (commit !== COMMIT) return null;
			if (path === CTX01C2_FLAKE_LOCK_PATH) return committedLockSha;
			return CTX01C2_ROSTER_PATHS.includes(path) ? blobDigest(path) : null;
		},
		readBlobText: () => null,
	};
	return { text: `${JSON.stringify(receipt, null, 2)}\n`, evidence, provenance };
}

function parseFixture(craft: Craft = {}): Ctx01c2ComposedParseResult {
	const f = craftReceipt(craft);
	return parseCtx01c2ComposedReceipt(f.text, {
		evidence: f.evidence,
		provenance: f.provenance,
	});
}

const codes = (r: Ctx01c2ComposedParseResult): string[] => r.acceptanceReasons.map((x) => x.code);

/** Reason codes owned by the measured-toolchain block only. */
const TOOLCHAIN_CODE_PREFIX = "CTX01C2_RECEIPT_TOOLCHAIN_";
const toolchainReasons = (r: Ctx01c2ComposedParseResult) =>
	codes(r).filter((c) => c.startsWith(TOOLCHAIN_CODE_PREFIX));

const FIELD_CODES = (r: Ctx01c2ComposedParseResult): string[] =>
	r.acceptanceReasons
		.filter((x) => x.code.startsWith(TOOLCHAIN_CODE_PREFIX))
		.map((x) => `${x.code}:${x.detail ?? ""}`);

describe("CTX01-C4 QD01 R01–R02", () => {
	it("R01 — the REAL legacy C2 receipt has no toolchain maps and infers no tool identity", () => {
		const legacyText = readFileSync(LEGACY_RECEIPT_PATH, "utf8");
		const raw = JSON.parse(legacyText) as Record<string, unknown>;
		// (a) the committed producer emitted NEITHER required map
		expect("recordedTools" in raw).toBe(false);
		expect("recordedPinnedEnv" in raw).toBe(false);
		// (b) the real parser infers nothing: identity stays empty and refuses
		const parsed = parseCtx01c2ComposedReceipt(legacyText, {
			evidence: { readText: () => null, sha256: () => null },
			provenance: { resolveTree: () => null, readBlobSha256: () => null, readBlobText: () => null },
		});
		expect(parsed.acceptanceValid).toBe(false);
		expect(parsed.recordedTools).toEqual({});
		expect(parsed.recordedPinnedEnv).toEqual({});
		const c = codes(parsed);
		expect(c).toContain("CTX01C2_RECEIPT_TOOLCHAIN_TOOLS_MISSING");
		expect(c).toContain("CTX01C2_RECEIPT_TOOLCHAIN_PINNED_ENV_MISSING");
		expect(c).toContain("CTX01C2_RECEIPT_TOOLCHAIN_BLOCK_MISSING");
		expect(c).toContain("CTX01C2_PHASE_ARTIFACT_REQUIRED_MISSING");
	});

	it("R02 — complete valid measured maps are PROPAGATED verbatim, never fabricated", () => {
		const parsed = parseFixture();
		// Decisive discriminator: with the measured identity supplied and every
		// other condition held fixed, the toolchain block contributes NO refusal.
		expect(toolchainReasons(parsed)).toEqual([]);
		expect(parsed.acceptanceValid).toBe(true);
		// Propagation, not fabrication: the recorded maps ARE the supplied maps.
		expect(parsed.recordedTools).toEqual({ ...VALID_TOOLS });
		expect(parsed.recordedPinnedEnv).toEqual({ ...VALID_ENV });
		// The parser exposes no CURRENT claim surface of its own.
		expect("applicability" in parsed).toBe(false);
		// A DIFFERENT measured identity propagates DIFFERENTLY: no pin insertion.
		const alt = { dafny: "4.9.1", solver_version: "4.13.0", solver_kind: "z3", node: "20.11.1" };
		const other = parseFixture({ recordedTools: alt, probeTools: alt });
		expect(other.recordedTools).toEqual(alt);
		expect(toolchainReasons(other)).toEqual([]);
		expect(other.recordedTools["dafny"]).not.toBe(VALID_TOOLS.dafny);
	});
});

describe("CTX01-C4 QD01 R03–R07 (one decisive field per control)", () => {
	// The FIVE status components the canonical gate reports as INCOMPLETE.
	const cases: ReadonlyArray<{
		readonly label: string;
		readonly craft: Craft;
		readonly field: string;
		readonly code: string;
	}> = [
		{
			label: "R03 dafny",
			craft: {
				recordedTools: { ...VALID_TOOLS, dafny: undefined as unknown as string },
				probeTools: { ...VALID_TOOLS },
			},
			field: "recordedTools.dafny",
			code: "CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MISSING",
		},
		{
			label: "R04 solver",
			craft: {
				recordedTools: { ...VALID_TOOLS, solver_version: undefined as unknown as string },
			},
			field: "recordedTools.solver_version",
			code: "CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MISSING",
		},
		{
			label: "R05 node",
			craft: { recordedTools: { ...VALID_TOOLS, node: "" } },
			field: "recordedTools.node",
			code: "CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MISSING",
		},
		{
			label: "R06 pinned_environment",
			craft: { recordedPinnedEnv: { ...VALID_ENV, nixpkgs_rev: undefined as unknown as string } },
			field: "recordedPinnedEnv.nixpkgs_rev",
			code: "CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MISSING",
		},
		{
			label: "R07 pinned_environment_lock",
			craft: { recordedPinnedEnv: { ...VALID_ENV, flake_lock_sha256: "not-a-sha" } },
			field: "recordedPinnedEnv.flake_lock_sha256",
			code: "CTX01C2_RECEIPT_TOOLCHAIN_FIELD_MALFORMED",
		},
	];

	for (const kase of cases) {
		it(`${kase.label} — a single missing/malformed component refuses and names the field`, () => {
			const parsed = parseFixture(kase.craft);
			expect(parsed.acceptanceValid).toBe(false);
			const named = FIELD_CODES(parsed);
			expect(named.some((n) => n.startsWith(kase.code) && n.includes(kase.field))).toBe(true);
		});
	}

	it("a well-formed receipt with NO refusal is the ONLY accepting case (pair discriminator)", () => {
		expect(parseFixture().acceptanceValid).toBe(true);
		expect(toolchainReasons(parseFixture({ recordedTools: { ...VALID_TOOLS } }))).toEqual([]);
	});
});

describe("CTX01-C4 QD01 R08–R10 (mismatch, lock drift, substitution)", () => {
	it("R08 — a WRONG dafny/solver/node pin or solver kind is refused, never accepted", () => {
		// The parser must not compare to the pin — it must SURFACE the measured
		// value so the canonical evaluator sees a CHANGED component.
		for (const [key, value] of [
			["dafny", "4.10.0"],
			["solver_version", "4.15.0"],
			["solver_kind", "cvc5"],
			["node", "20.11.1"],
		] as const) {
			const tools = { ...VALID_TOOLS, [key]: value };
			const parsed = parseFixture({ recordedTools: tools, probeTools: tools });
			expect(parsed.recordedTools[key]).toBe(value);
			expect(parsed.recordedTools[key]).not.toBe(
				(VALID_TOOLS as Record<string, string>)[key],
			);
		}
	});

	it("R09 — a wrong committed flake.lock digest refuses; a lock digest is never assumed", () => {
		const parsed = parseFixture({ committedLockSha: "c".repeat(64) });
		expect(parsed.acceptanceValid).toBe(false);
		expect(codes(parsed)).toContain("CTX01C2_RECEIPT_LOCK_DIGEST_MISMATCH");
		// Pair: the SAME receipt accepts when the committed lock really is that blob.
		expect(parseFixture({ committedLockSha: LOCK_SHA }).acceptanceValid).toBe(true);
		// An unresolvable lock blob refuses too (no lock identity, no success).
		const fixture = craftReceipt();
		const unresolvable = parseCtx01c2ComposedReceipt(fixture.text, {
			evidence: fixture.evidence,
			provenance: { ...fixture.provenance, readBlobSha256: () => null },
		});
		expect(unresolvable.acceptanceValid).toBe(false);
		expect(codes(unresolvable)).toContain("CTX01C2_RECEIPT_LOCK_BLOB_UNRESOLVABLE");
	});

	it("R09b — toolchain NOT conserved before/after refuses (drift between measurement and phases)", () => {
		const parsed = parseFixture({ conservedBeforeAfter: false });
		expect(parsed.acceptanceValid).toBe(false);
		expect(codes(parsed)).toContain("CTX01C2_RECEIPT_TOOLCHAIN_NOT_CONSERVED");
	});

	it("R10 — a receipt-only identity substitution is refused by the probe binding", () => {
		// Receipt claims the pinned identity, but the MEASURED probe artifact
		// reports a different one: the receipt-only edit cannot forge authority.
		const parsed = parseFixture({
			recordedTools: { ...VALID_TOOLS },
			probeTools: { ...VALID_TOOLS, dafny: "4.9.1" },
		});
		expect(parsed.acceptanceValid).toBe(false);
		const named = FIELD_CODES(parsed);
		expect(
			named.some(
				(n) =>
					n.startsWith("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_MISMATCH") &&
					n.includes("recordedTools.dafny"),
			),
		).toBe(true);
	});

	it("R10b — a missing, malformed or failing probe artifact refuses", () => {
		const missing = parseFixture({ probeTextOverride: null });
		expect(missing.acceptanceValid).toBe(false);
		expect(codes(missing)).toContain("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_UNREADABLE");

		const malformed = parseFixture({ probeTextOverride: "not json" });
		expect(malformed.acceptanceValid).toBe(false);
		expect(codes(malformed)).toContain("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_MALFORMED");

		const failing = parseFixture({ probeFailures: ["dafny:version-unestablished(exit=127)"] });
		expect(failing.acceptanceValid).toBe(false);
		expect(codes(failing)).toContain("CTX01C2_RECEIPT_TOOLCHAIN_PROBE_REPORTED_FAILURE");
	});

	it("R10c — an unregistered toolchain field is refused, never silently propagated", () => {
		const tools = { ...VALID_TOOLS, z3_path: "/usr/bin/z3" };
		const parsed = parseFixture({ recordedTools: tools, probeTools: tools });
		expect(parsed.acceptanceValid).toBe(false);
		expect(codes(parsed)).toContain("CTX01C2_RECEIPT_TOOLCHAIN_FIELD_UNREGISTERED");
		expect(parsed.recordedTools["z3_path"]).toBeUndefined();
	});
});

describe("CTX01-C4 QD01 R11 (historical diagnosis, no acceptance escalation)", () => {
	it("R11 — wrong subject/scope/owner/root, duplicate or foreign phase rows refuse", () => {
		const wrongSubject = parseFixture({ subjectId: "tdi01c3.trusted-toolchain-dependency-injection" });
		expect(wrongSubject.acceptanceValid).toBe(false);
		expect(codes(wrongSubject)).toContain("CTX01C2_SUBJECT_ID_MISMATCH");

		const wrongScope = parseFixture({
			scope: "TDI01C3_TRUSTED_TOOLCHAIN_DEPENDENCY_INJECTION_COMPOSED_QUALIFICATION",
		});
		expect(wrongScope.acceptanceValid).toBe(false);
		expect(codes(wrongScope)).toContain("CTX01C2_SUBJECT_SCOPE_MISMATCH");

		const wrongOwner = parseFixture({
			executionOwnerAct:
				"ACT-CLINEMM-TDI-01-C3-PRODUCTION-COMPOSITION-AND-NATIVE-QUALIFICATION-CLOSURE-01",
		});
		expect(wrongOwner.acceptanceValid).toBe(false);
		expect(codes(wrongOwner)).toContain("CTX01C2_EXECUTION_OWNER_ACT_MISMATCH");

		const escapedRoot = parseFixture({
			invocationRoot: ".factory/evidence/ACT-CLINEMM-TDI-01-C3-SOMETHING/invocation",
		});
		expect(escapedRoot.acceptanceValid).toBe(false);
		expect(codes(escapedRoot)).toContain("CTX01C2_INVOCATION_ROOT_UNCONFINED");

		const duplicate = parseFixture({ duplicatePhaseId: "MODEL_VERIFY_AUDIT" });
		expect(duplicate.acceptanceValid).toBe(false);
		expect(codes(duplicate)).toContain("CTX01C2_PHASE_DUPLICATE");

		const foreign = parseFixture({ extraPhaseId: "FOREIGN_PHASE" });
		expect(foreign.acceptanceValid).toBe(false);
		expect(codes(foreign)).toContain("CTX01C2_PHASE_UNREGISTERED");
	});
});


