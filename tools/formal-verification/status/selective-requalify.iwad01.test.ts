/**
 * ACT-CLINEMM-IWAD-01-C17 — W2 native IWAD-01 composed-family registration and
 * receipt admission discriminators (A1..A7).
 *
 * These are SYNTHETIC admission fixtures over the REAL committed snapshot and
 * the ACTUAL native route/validator. None of them is canonical execution
 * evidence; no accepted index row is created and CURRENT is never claimed.
 */
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
	aggregateIwad01ComposedQualification,
	IWAD01_C6_MEASURED_ORACLE_IDS,
	IWAD01_C6_MEASURED_WITNESS_REL,
	IWAD01_C6_ORACLE_GENERATOR_REL,
	IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS,
	IWAD01_C6_SUPPLEMENTAL_WITNESS_REL,
	IWAD01_C7_F4_EXPECTED_IDS,
	IWAD01_C7_F4_EXPECTED_VALUES,
	IWAD01_C15_ORACLE_GENERATOR_REL,
	IWAD01_C15_RUNTIME_ORACLE_IDS,
	IWAD01_C15_RUNTIME_WITNESS_REL,
	IWAD01_C18_COMMAND_ROSTER,
	IWAD01_C18_DEFERRED_PHASES,
	IWAD01_C18_EXECUTED_PHASES,
	IWAD01_COMPOSED_BINDING_KIND,
	IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_COMPOSED_RECEIPT_SCHEMA,
	IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IWAD01_COMPOSED_SCOPE,
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_COMPOSED_SUBJECT_ID,
	IWAD01_EXECUTION_OWNER_ACT_ID,
	IWAD01_EXPECTED_EXECUTION_COUNTS,
	IWAD01_FINAL_PHASE_ID,
	IWAD01_MODEL_EXPECTATIONS,
	IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED,
	IWAD01_ORACLE_ROW_FORMATS,
	IWAD01_PHASE_ARTIFACT_FILES,
	IWAD01_Q_EXPECTATIONS,
	IWAD01_Q_REQUIRED_IDS,
	IWAD01_Q_RESULT_SOURCES,
	IWAD01_TRANSPORT_EVIDENCE_ROOT,
	IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ENV,
	type Iwad01ComposedPhaseId,
	type Iwad01PhaseResult,
	parseIwad01CampaignArgs,
	parseIwad01DafnyVerifySummary,
	resolveIwad01CampaignIdentity,
	resolveIwad01ConfinedOutputDir,
} from "../verification/iwad01.composed.campaign.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import {
	composedEvidenceView,
	composedProvenance,
	evaluateStatus,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
} from "./freshness-status.ts";
import {
	type Iwad01CommandContext,
	parseIwad01ComposedReceipt,
	resolveIwad01CommandTemplate,
} from "./iwad01.composed.receipt.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	buildRegistrations,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	IWAD01_CANONICAL_SCOPE,
	IWAD01_COMPOSED_ENTRYPOINT,
	IWAD01_COMPOSED_REQUIRED_INPUTS,
	IWAD01_REQUIRED_PHASE_SCOPES_REGISTERED,
	IWAD01_SUBJECT_ID,
	type Registration,
	SDT02_SUBJECT_ID,
	SDT05_SUBJECT_ID,
} from "./registrations.ts";
import {
	buildSelectivePlan,
	composedTransportEnvFor,
	type EnvironmentPreflight,
	supportedRouteRoster,
	unsupportedClassReason,
} from "./selective-requalify.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const provenance = composedProvenance(base);
const evidence = composedEvidenceView(base);

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

const HEAD = base.commit as string;
/** The single evaluated status report over the REAL committed snapshot. */
const report = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

function iwadRegistration(): Registration {
	const reg = buildRegistrations().find(
		(r) => r.subjectId === IWAD01_SUBJECT_ID,
	);
	if (reg === undefined) throw new Error("IWAD-01 registration absent");
	return reg;
}

/** Synthetic invocation root (NOT canonical evidence) strictly inside the root. */
const SYNTH_INVOCATION_ROOT = `${IWAD01_TRANSPORT_EVIDENCE_ROOT}/w3/SYNTHETIC-ADMISSION-FIXTURE-NOT-EVIDENCE`;

/**
 * The EXACT dafny tool identity declared by the synthetic receipt's own
 * toolchain record (the command identity must resolve to a recorded tool).
 */
const FIXTURE_DAFNY = "/nix/store/x/bin/dafny";

interface SynthArtifacts {
	readonly evidence: {
		readText(p: string): string | null;
		sha256(p: string): string | null;
	};
	readonly artifacts: { path: string; sha256: string }[];
}

/** Build synthetic phase-1 artifacts (labeled fixtures) served from memory. */
function syntheticPhaseOneArtifacts(): SynthArtifacts {
	const overrides = new Map<string, string>();
	const artifacts: { path: string; sha256: string }[] = [];
	const add = (fileName: string, content: string): void => {
		const path = `${SYNTH_INVOCATION_ROOT}/phases/MODEL_VERIFY_AUDIT/${fileName}`;
		overrides.set(path, content);
		artifacts.push({ path, sha256: createSha(content) });
	};
	const models: Record<string, unknown> = {};
	for (const spec of IWAD01_MODEL_EXPECTATIONS) {
		add(
			`${spec.tag}.verify.log`,
			`Dafny program verifier finished with ${spec.verified} verified, 0 errors\n`,
		);
		add(`${spec.tag}.audit.log`, "Dafny auditor completed with 0 findings\n");
		models[spec.tag] = {
			model: spec.modelRel,
			verified: spec.verified,
			errors: 0,
			auditFindings: 0,
		};
	}
	add(
		"summary.json",
		`${JSON.stringify({ phaseId: "MODEL_VERIFY_AUDIT", models, status: "PASS", failures: [] }, null, 2)}\n`,
	);
	return {
		evidence: {
			readText: (p) => overrides.get(p) ?? evidence.readText(p),
			sha256: (p) => {
				const o = overrides.get(p);
				return o === undefined ? evidence.sha256(p) : createSha(o);
			},
		},
		artifacts,
	};
}

function createSha(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * SYNTHETIC fixture provenance: the real Git blobs first, working-tree bytes for
 * the files this ACT is still authoring (uncommitted). Never canonical evidence.
 */
const fixtureProvenance = {
	resolveTree: (commit: string) =>
		commit === HEAD ? (base.tree as string) : provenance.resolveTree(commit),
	readBlobSha256: (commit: string, path: string) => {
		const s = provenance.readBlobSha256(commit, path);
		if (s !== null) return s;
		try {
			return createHash("sha256")
				.update(readFileSync(join(REPO_ROOT, path)))
				.digest("hex");
		} catch {
			return null;
		}
	},
	readBlobText: (commit: string, path: string) => {
		const t = provenance.readBlobText(commit, path);
		if (t !== null) return t;
		try {
			return readFileSync(join(REPO_ROOT, path), "utf8");
		} catch {
			return null;
		}
	},
};

const ROSTER_ENTRIES = IWAD01_COMPOSED_SOURCE_INPUTS.map((s) => ({
	path: s.path,
	role: s.role,
	sha256: fixtureProvenance.readBlobSha256(HEAD, s.path) as string,
}));

function closureFingerprint(
	entries: readonly { path: string; sha256: string }[],
): string {
	return createSha(
		entries
			.map((e) => `${e.path}\0${e.sha256}\n`)
			.sort()
			.join(""),
	);
}

/** A SYNTHETIC first-phase-only IWAD receipt (honest INCOMPLETE candidate). */
function syntheticIwadReceipt(
	artifacts: SynthArtifacts,
): Record<string, unknown> {
	const commands = IWAD01_MODEL_EXPECTATIONS.flatMap((spec) => [
		{
			argv: [FIXTURE_DAFNY, "verify", spec.modelRel],
			exit: 0,
			cwd: REPO_ROOT,
			timedOut: false,
			spawnFailed: false,
		},
		{
			argv: [FIXTURE_DAFNY, "audit", spec.modelRel],
			exit: 0,
			cwd: REPO_ROOT,
			timedOut: false,
			spawnFailed: false,
		},
	]).map((c) => ({
		...c,
		signal: null,
		startedAt: "2026-12-28T00:00:00.000Z",
		finishedAt: "2026-12-28T00:00:01.000Z",
		durationMs: 1,
		stdoutSha256: createSha(""),
		stderrSha256: createSha(""),
	}));
	const phases: unknown[] = [
		{
			phaseId: "MODEL_VERIFY_AUDIT",
			required: true,
			status: "PASS",
			commands,
			executionCount: 4,
			artifacts: artifacts.artifacts,
			failureReasons: [],
		},
		// The honest PARTIAL candidate: every non-first declared phase is present and
		// explicitly NOT_EXECUTED with ZERO claimed evidence.
		...IWAD01_COMPOSED_PHASE_ROSTER.filter(
			(id) => id !== "MODEL_VERIFY_AUDIT",
		).map((id) => ({
			phaseId: id,
			required: true,
			status: "NOT_EXECUTED",
			commands: [],
			executionCount: 0,
			artifacts: [],
			failureReasons: ["PHASE_DEFERRED_BY_C18_SCOPE"],
		})),
	];
	return {
		schema: IWAD01_COMPOSED_RECEIPT_SCHEMA,
		schemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
		act: IWAD01_EXECUTION_OWNER_ACT_ID,
		campaignDefinitionAct: IWAD01_EXECUTION_OWNER_ACT_ID,
		executionOwnerAct: IWAD01_EXECUTION_OWNER_ACT_ID,
		bindingKind: IWAD01_COMPOSED_BINDING_KIND,
		subject: { id: IWAD01_COMPOSED_SUBJECT_ID, scope: IWAD01_COMPOSED_SCOPE },
		declaredPhaseRoster: [...IWAD01_COMPOSED_PHASE_ROSTER],
		c18ExecutedPhases: [...IWAD01_C18_EXECUTED_PHASES],
		c18DeferredPhases: [...IWAD01_C18_DEFERRED_PHASES],
		invocation: {
			id: "synthetic-fixture",
			runner:
				"tools/formal-verification/verification/iwad01.composed.campaign.ts",
			argv: ["--ref", HEAD, "--out-dir", SYNTH_INVOCATION_ROOT],
			cwd: REPO_ROOT,
			executionCount: 4,
		},
		qualifyingSubject: {
			requestedRef: HEAD,
			head: HEAD,
			tree: base.tree,
			headAfter: HEAD,
			treeAfter: base.tree,
			worktreeCleanBefore: true,
			worktreeCleanAfter: true,
		},
		toolchain: {
			dafny: {
				name: "dafny",
				path: "/nix/store/x/bin/dafny",
				realPath: "/nix/store/x/bin/dafny",
				version: "4.11.0",
			},
			bun: { name: "bun", path: "/bun", realPath: "/bun", version: "1.4.4" },
			bunRuntimeVersion: "1.4.4",
			flakeLockSha256:
				"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
		},
		sourceInputs: {
			closureRoster: IWAD01_COMPOSED_SOURCE_INPUTS.map((s) => s.path),
			before: ROSTER_ENTRIES,
			after: ROSTER_ENTRIES,
			drift: [],
			failures: [],
			closureFingerprintBefore: closureFingerprint(ROSTER_ENTRIES),
			closureFingerprintAfter: closureFingerprint(ROSTER_ENTRIES),
		},
		phases,
		finalComposedQualification: {
			phaseId: IWAD01_FINAL_PHASE_ID,
			status: "INCOMPLETE",
			suppliedByUser: false,
			derivedFrom: [...IWAD01_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
			includedPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
			reasons: ["PHASE_NOT_PASS:ORACLE_GENERATION:NOT_EXECUTED"],
		},
		preflightFailures: [],
		verdict: "COMPOSED_INCOMPLETE",
		evidenceLabel: "SYNTHETIC_REAL",
		productionRuntimeDelta: "NONE",
		acceptedCurrentClaimed: false,
	};
}

function parseReceipt(
	receipt: unknown,
	ev: SynthArtifacts["evidence"],
	overrides: Partial<Parameters<typeof parseIwad01ComposedReceipt>[1]> = {},
) {
	return parseIwad01ComposedReceipt(JSON.stringify(receipt), {
		evidence: ev,
		provenance: fixtureProvenance,
		expectedExecutionOwnerAct: IWAD01_EXECUTION_OWNER_ACT_ID,
		expectedExecutionSubject: { commit: HEAD, tree: base.tree as string },
		confinedEvidenceRoot: IWAD01_TRANSPORT_EVIDENCE_ROOT,
		...overrides,
	});
}

test("IWAD01-A1 exactly ONE IWAD subject is registered with the full declared scope, unique fourth adapter, complete roster, typed binding and fixed route", () => {
	const regs = buildRegistrations().filter(
		(r) => r.subjectId === IWAD01_SUBJECT_ID,
	);
	expect(regs.length).toBe(1);
	const reg = iwadRegistration();
	expect(unsupportedClassReason(reg)).toBeNull();
	expect(reg.declaredScope).toBe(IWAD01_CANONICAL_SCOPE);
	expect(reg.declaredScope).toBe(IWAD01_COMPOSED_SCOPE);
	const binding = reg.binding;
	if (binding === null || binding.kind !== IWAD01_COMPOSED_BINDING_KIND) {
		throw new Error("unexpected IWAD-01 binding kind");
	}
	expect(isComposedProofBindingKind(binding.kind)).toBe(true);
	expect(composedProofClosureMatches(reg, binding)).toBe(true);
	expect(binding.executionOwnerAct).toBe(
		IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	);
	expect(binding.confinedEvidenceRoot).toBe(IWAD01_TRANSPORT_EVIDENCE_ROOT);
	expect(binding.requiredPhases).toEqual([...IWAD01_COMPOSED_PHASE_ROSTER]);
	expect(binding.finalPhaseId).toBe(IWAD01_FINAL_PHASE_ID);
	expect([...binding.requiredScopes].sort()).toEqual(
		[...IWAD01_REQUIRED_PHASE_SCOPES_REGISTERED].sort(),
	);
	// The complete whole-file closure is bound (not a three-file approximation).
	expect(binding.requiredInputs.length).toBe(
		IWAD01_COMPOSED_SOURCE_INPUTS.length,
	);
	expect(binding.requiredInputs.length).toBe(
		IWAD01_COMPOSED_REQUIRED_INPUTS.length,
	);
	expect(new Set(binding.requiredInputs.map((i) => i.path)).size).toBe(
		binding.requiredInputs.length,
	);
	expect(
		binding.requiredInputs.some((i) =>
			i.path.endsWith("iwad01c6.initial-allocation-correspondence.dfy"),
		),
	).toBe(true);
	expect(
		binding.requiredInputs.some((i) =>
			i.path.endsWith("iwad01c7.commit-identity-binding.dfy"),
		),
	).toBe(true);
	// The closed adapter set holds NINE unique registered discriminator/subject
	// pairs (ESPC-02, SDT-05, SDT-02, IWAD-01, TWL-TL01, IEBC-01-C9, TDI-01-C3,
	// CTX-01-C2, ALM-05). The incumbents are conserved verbatim and each added
	// family occupies exactly one slot.
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(9);
	expect(
		new Set(COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.bindingKind)).size,
	).toBe(9);
	expect(
		new Set(COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.subjectId)).size,
	).toBe(9);
	expect(
		COMPOSED_PROOF_FAMILY_ADAPTERS.filter(
			(a) => a.subjectId === "iebc01.c9.composed",
		).length,
	).toBe(1);
	expect(composedProofFamilyFor(IWAD01_COMPOSED_BINDING_KIND)?.subjectId).toBe(
		IWAD01_SUBJECT_ID,
	);
	expect(composedProofFamilyFor("not-a-composed-family")).toBeNull();
	// The fixed native route shape (`--ref <40hex> --out-dir <confined subdir>`).
	const roster = supportedRouteRoster();
	const iwad = roster.filter((r) => r.subjectId === IWAD01_SUBJECT_ID);
	expect(iwad.length).toBe(1);
	expect(iwad[0]?.selectorKind).toBe("composed-proof");
	expect(iwad[0]?.entrypoint).toBe(IWAD01_COMPOSED_ENTRYPOINT);
	expect(iwad[0]?.argv).toEqual([
		"--ref",
		"<resolved-qualifying-head>",
		"--out-dir",
		"<act-invocation-dir>",
	]);
	// The transport env pair is the ONE authorized fresh identity of THIS act.
	const env = composedTransportEnvFor(IWAD01_COMPOSED_BINDING_KIND);
	expect(env[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]).toBe(
		IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	);
	expect(env[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]).toBe(
		IWAD01_TRANSPORT_EVIDENCE_ROOT,
	);
	expect(resolveIwad01CampaignIdentity(env).ok).toBe(true);
	expect(composedTransportEnvFor("unknown-kind")).toEqual({});
});

test("IWAD01-A2 explicit selection of the genuinely unindexed IWAD subject is admitted as RUN_CANDIDATE on the native route", () => {
	const registrations = buildRegistrations();
	const plan = buildSelectivePlan(report, {
		selected: [IWAD01_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations,
	});
	const entry = plan.entries.find((e) => e.subjectId === IWAD01_SUBJECT_ID);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.route?.entrypoint).toBe(IWAD01_COMPOSED_ENTRYPOINT);
	const executable = plan.entries.filter((e) => e.willExecute);
	expect(executable.map((e) => e.subjectId)).toEqual([IWAD01_SUBJECT_ID]);
	// The index is UNCHANGED: no accepted IWAD row exists and none was created.
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	expect(indexText.includes(IWAD01_SUBJECT_ID)).toBe(false);
}, 120_000);

test("IWAD01-A3 wrong discriminator / foreign subject or scope / wrong owner or root / incomplete phase or input closure is REFUSED", () => {
	const reg = iwadRegistration();
	const binding = reg.binding as NonNullable<Registration["binding"]>;
	if (binding.kind !== IWAD01_COMPOSED_BINDING_KIND)
		throw new Error("unexpected binding");
	const view = binding as unknown as Parameters<
		typeof composedProofClosureMatches
	>[1];
	expect(
		composedProofClosureMatches(reg, {
			...view,
			kind: "unknown-composed-kind",
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			subjectId: "iwad01.foreign-subject",
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			qualificationScope: "FOREIGN_SCOPE",
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			executionOwnerAct: "ACT-FOREIGN-OWNER",
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			confinedEvidenceRoot: "/tmp/foreign-root",
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER].slice(0, 3),
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			requiredPhases: ["MODEL_VERIFY_AUDIT", ...IWAD01_COMPOSED_PHASE_ROSTER],
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER].reverse(),
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			requiredScopes: ["MODEL_VERIFY_AUDIT"],
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			requiredInputs: binding.requiredInputs.slice(0, 3),
		}),
	).toBe(false);
	const artifacts = syntheticPhaseOneArtifacts();
	const receipt = syntheticIwadReceipt(artifacts);
	const refused = parseReceipt(
		{ ...receipt, bindingKind: "sdt02-composed-proof-receipt" },
		artifacts.evidence,
	);
	expect(refused.acceptanceValid).toBe(false);
	expect(refused.acceptanceReasons.map((r) => r.code)).toContain(
		"RECEIPT_BINDING_KIND_MISMATCH",
	);
	const foreign = parseReceipt(
		{
			...receipt,
			subject: { id: "iwad01.foreign-subject", scope: IWAD01_COMPOSED_SCOPE },
		},
		artifacts.evidence,
	);
	expect(foreign.acceptanceValid).toBe(false);
	expect(foreign.acceptanceReasons.map((r) => r.code)).toContain(
		"RECEIPT_SUBJECT_ID_MISMATCH",
	);
	expect(
		parseIwad01ComposedReceipt("{not-json", {
			evidence: artifacts.evidence,
			provenance: fixtureProvenance,
		}).parseError,
	).toBe("RECEIPT_MALFORMED_JSON");
});

test("IWAD01-A4 foreign / outside / historical output root and invalid argv or commit identity are REFUSED", () => {
	const root = IWAD01_TRANSPORT_EVIDENCE_ROOT;
	// Sibling / ancestor / historical roots never admit a fresh IWAD write.
	expect(
		resolveIwad01ConfinedOutputDir(
			REPO_ROOT,
			".factory/evidence/OTHER-ACT/invocation-aaaa",
			root,
		).ok,
	).toBe(false);
	expect(
		resolveIwad01ConfinedOutputDir(REPO_ROOT, ".factory/evidence", root).ok,
	).toBe(false);
	expect(
		resolveIwad01ConfinedOutputDir(
			REPO_ROOT,
			".factory/evidence/ACT-CLINEMM-IWAD-01-C16-NATIVE-CANONICAL-CQ-EXECUTION-AND-SOURCE-CLOSURE-01/w0",
			root,
		).ok,
	).toBe(false);
	expect(
		resolveIwad01ConfinedOutputDir(REPO_ROOT, `${root}/../escape`, root).ok,
	).toBe(false);
	expect(
		resolveIwad01ConfinedOutputDir(REPO_ROOT, `/tmp/abs-iwad-out`, root).ok,
	).toBe(false);
	expect(resolveIwad01ConfinedOutputDir(REPO_ROOT, root, root).ok).toBe(false);
	// Fixed argv shape only: no general phase-selection flags, no short ref.
	expect(
		parseIwad01CampaignArgs(["--ref", "abcdef", "--out-dir", `${root}/x`]).ok,
	).toBe(false);
	expect(
		parseIwad01CampaignArgs([
			"--ref",
			HEAD,
			"--out-dir",
			`${root}/x`,
			"--phase",
			"ADVERSE",
		]).ok,
	).toBe(false);
	expect(parseIwad01CampaignArgs(["--ref", HEAD]).ok).toBe(false);
	expect(
		parseIwad01CampaignArgs(["--ref", HEAD, "--out-dir", `${root}/x`]).ok,
	).toBe(true);
	// The identity pair is exact: a foreign owner/root is never authorized.
	expect(
		resolveIwad01CampaignIdentity({
			[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]: "ACT-FOREIGN-OWNER",
			[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]: root,
		}).ok,
	).toBe(false);
	expect(
		resolveIwad01CampaignIdentity({
			[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]:
				IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]:
				".factory/evidence/ACT-CLINEMM-IWAD-01-C16-NATIVE-CANONICAL-CQ-EXECUTION-AND-SOURCE-CLOSURE-01",
		}).ok,
	).toBe(false);
	// A receipt whose invocation root escapes the confined root is refused.
	const artifacts = syntheticPhaseOneArtifacts();
	const receipt = syntheticIwadReceipt(artifacts);
	const escaped = parseReceipt(
		{
			...receipt,
			invocation: {
				...(receipt.invocation as Record<string, unknown>),
				argv: [
					"--ref",
					HEAD,
					"--out-dir",
					".factory/evidence/OTHER-ACT/invocation-aaaa",
				],
			},
		},
		artifacts.evidence,
	);
	expect(escaped.acceptanceValid).toBe(false);
	expect(escaped.acceptanceReasons.map((r) => r.code)).toContain(
		"RECEIPT_INVOCATION_ROOT_NOT_CONFINED",
	);
	// A malformed commit identity is refused.
	const badCommit = parseReceipt(
		{
			...receipt,
			qualifyingSubject: {
				...(receipt.qualifyingSubject as Record<string, unknown>),
				head: "not-a-sha",
			},
		},
		artifacts.evidence,
	);
	expect(badCommit.acceptanceValid).toBe(false);
	expect(badCommit.acceptanceReasons.map((r) => r.code)).toContain(
		"RECEIPT_EXECUTION_COMMIT_MALFORMED",
	);
});

test("IWAD01-A5 correctly recorded first phase PASS with remaining phases NOT_EXECUTED is readable PARTIAL evidence whose final admission is REFUSED", () => {
	const artifacts = syntheticPhaseOneArtifacts();
	const receipt = syntheticIwadReceipt(artifacts);
	const parsed = parseReceipt(receipt, artifacts.evidence);
	expect(parsed.parseError).toBeNull();
	expect(parsed.artifactCount).toBe(artifacts.artifacts.length);
	expect(parsed.executionCommit).toBe(HEAD);
	expect(parsed.invocationRoot).toBe(SYNTH_INVOCATION_ROOT);
	expect(parsed.executionOwnerAct).toBe(IWAD01_EXECUTION_OWNER_ACT_ID);
	expect(Object.keys(parsed.recordedInputs).length).toBe(
		IWAD01_COMPOSED_SOURCE_INPUTS.length,
	);
	// NOT accepted: the deferred phases never executed and the final is INCOMPLETE.
	expect(parsed.acceptanceValid).toBe(false);
	const codes = parsed.acceptanceReasons.map((r) => r.code);
	expect(codes).toContain("COMPOSED_AGGREGATION_NOT_PASS");
	expect(codes).toContain("FINAL_VERDICT_NOT_PASS");
	expect(codes).toContain("RECEIPT_VERDICT_NOT_COMPOSED_PASS");
	// No artifact/command/provenance reason: the refusal is exactly incompleteness.
	expect(
		codes.some(
			(c) =>
				c.startsWith("ARTIFACT_") ||
				c.startsWith("VERIFY_") ||
				c.startsWith("PHASE_COMMAND_"),
		),
	).toBe(false);
	expect(aggregateIwad01ComposedQualification([]).status).toBe("INCOMPLETE");
});

test("IWAD01-A6 a forged final PASS, an absent phase or an artifact digest mismatch is REFUSED", () => {
	const artifacts = syntheticPhaseOneArtifacts();
	const receipt = syntheticIwadReceipt(artifacts);
	// Forged final PASS on the SAME incomplete phase set.
	const forged = parseReceipt(
		{
			...receipt,
			finalComposedQualification: {
				...(receipt.finalComposedQualification as Record<string, unknown>),
				status: "PASS",
				reasons: [],
			},
			verdict: "COMPOSED_PASS",
		},
		artifacts.evidence,
	);
	expect(forged.acceptanceValid).toBe(false);
	const forgedCodes = forged.acceptanceReasons.map((r) => r.code);
	expect(forgedCodes).toContain("COMPOSED_AGGREGATION_NOT_PASS");
	// The strict aggregation's own reason is carried as the refusal detail.
	expect(forged.acceptanceReasons.map((r) => r.detail)).toContain(
		"PHASE_NOT_PASS:ORACLE_GENERATION:NOT_EXECUTED",
	);
	// An absent declared phase is refused (never silently dropped).
	const absentPhase = parseReceipt(
		{
			...receipt,
			phases: (receipt.phases as unknown[]).filter(
				(p) => (p as { phaseId: string }).phaseId !== "ADVERSE",
			),
		},
		artifacts.evidence,
	);
	expect(absentPhase.acceptanceValid).toBe(false);
	expect(absentPhase.acceptanceReasons.map((r) => r.code)).toContain(
		"PHASE_MISSING",
	);
	// A digest mismatch against the ACTUAL artifact bytes is refused.
	const tampered = parseReceipt(receipt, {
		readText: artifacts.evidence.readText,
		sha256: (p: string) =>
			p.includes("c6.verify.log")
				? createSha("tampered")
				: artifacts.evidence.sha256(p),
	});
	expect(tampered.acceptanceValid).toBe(false);
	expect(tampered.acceptanceReasons.map((r) => r.code)).toContain(
		"ARTIFACT_DIGEST_MISMATCH",
	);
	// A semantically invalid verify log is refused even with a REBOUND digest.
	const fakeLog =
		"Dafny program verifier finished with 53 verified, 0 errors\n";
	const rebound = parseReceipt(
		{
			...receipt,
			phases: (receipt.phases as unknown[]).map((p) =>
				(p as { phaseId: string }).phaseId === "MODEL_VERIFY_AUDIT"
					? {
							...(p as Record<string, unknown>),
							artifacts: (
								p as { artifacts: { path: string; sha256: string }[] }
							).artifacts.map((a) =>
								a.path.includes("c6.verify.log")
									? { ...a, sha256: createSha(fakeLog) }
									: a,
							),
						}
					: p,
			),
		},
		{
			readText: (p: string) =>
				p.includes("c6.verify.log") ? fakeLog : artifacts.evidence.readText(p),
			sha256: (p: string) =>
				p.includes("c6.verify.log")
					? createSha(fakeLog)
					: artifacts.evidence.sha256(p),
		},
	);
	expect(rebound.acceptanceValid).toBe(false);
	expect(rebound.acceptanceReasons.map((r) => r.code)).toContain(
		"VERIFY_COUNT_MISMATCH",
	);
	// A phase claiming NOT_EXECUTED while carrying commands is refused.
	const fakeDeferred = parseReceipt(
		{
			...receipt,
			phases: (receipt.phases as unknown[]).map((p) =>
				(p as { phaseId: string }).phaseId === "ADVERSE"
					? {
							...(p as Record<string, unknown>),
							commands: [{ argv: ["x"], exit: 1 }],
						}
					: p,
			),
		},
		artifacts.evidence,
	);
	expect(fakeDeferred.acceptanceValid).toBe(false);
	expect(fakeDeferred.acceptanceReasons.map((r) => r.code)).toContain(
		"PHASE_NOT_EXECUTED_WITH_EVIDENCE",
	);
});

// ============================================================================
// ACT-CLINEMM-IWAD-01-C19 W2 — targeted negative controls (N1..N6).
// EVERYTHING below is a SYNTHETIC fixture over the REAL committed snapshot and
// the ACTUAL native receipt/validators. None is canonical execution evidence.
// ============================================================================

const FIXTURE_BUN = "/bun";
const FIXTURE_NODE = "/nix/store/node/bin/node";

function c19Path(phase: string, file: string): string {
	return `${SYNTH_INVOCATION_ROOT}/phases/${phase}/${file}`;
}

/** One synthetic oracle stdout document: envelope + exact ordered semantic rows. */
function c19OracleDoc(tag: string, ids: readonly string[]): string {
	const fmt = IWAD01_ORACLE_ROW_FORMATS[tag]!;
	const lines: string[] = [fmt.begin];
	for (const id of ids) {
		if (tag === "c7-f4") {
			const v = IWAD01_C7_F4_EXPECTED_VALUES[id]!;
			lines.push(
				`F4ROW|id=${id}|admits=${v.admits}|credited=${v.credited}|attempted=${v.attempted}`,
			);
		} else {
			lines.push(`${fmt.tag}${id}|ok=true`);
		}
	}
	lines.push(fmt.end);
	return `${lines.join("\n")}\n`;
}

/** Build the six machine-readable Q result documents from source-owned expectations. */
function c19QArtifactDocuments(): Map<string, string> {
	const docFor = (artifactFile: string): string => {
		const rows: { fullName: string; title: string; status: string }[] = [];
		const seen = new Set<string>();
		for (const e of IWAD01_Q_EXPECTATIONS) {
			for (const c of e.cases) {
				const src = IWAD01_Q_RESULT_SOURCES[c.file];
				if (src === undefined || src.artifactFile !== artifactFile) continue;
				const k = `${c.fullName}\u0000${c.title}`;
				if (seen.has(k)) continue;
				seen.add(k);
				rows.push({ fullName: c.fullName, title: c.title, status: "passed" });
			}
		}
		return `${JSON.stringify({ testResults: [{ assertionResults: rows }] }, null, 2)}\n`;
	};
	const out = new Map<string, string>();
	for (const s of Object.values(IWAD01_Q_RESULT_SOURCES)) {
		if (!out.has(s.artifactFile))
			out.set(s.artifactFile, docFor(s.artifactFile));
	}
	return out;
}

function c19RawFiles(): Map<string, string> {
	const f = new Map<string, string>();
	const models: Record<string, unknown> = {};
	for (const spec of IWAD01_MODEL_EXPECTATIONS) {
		f.set(
			c19Path("MODEL_VERIFY_AUDIT", `${spec.tag}.verify.log`),
			`Dafny program verifier finished with ${spec.verified} verified, 0 errors\n`,
		);
		f.set(
			c19Path("MODEL_VERIFY_AUDIT", `${spec.tag}.audit.log`),
			"Dafny auditor completed with 0 findings\n",
		);
		models[spec.tag] = {
			model: spec.modelRel,
			verified: spec.verified,
			errors: 0,
			auditFindings: 0,
		};
	}
	f.set(
		c19Path("MODEL_VERIFY_AUDIT", "summary.json"),
		`${JSON.stringify({ phaseId: "MODEL_VERIFY_AUDIT", models, status: "PASS", failures: [] }, null, 2)}\n`,
	);
	const or = (file: string, content: string): void => {
		f.set(c19Path("ORACLE_GENERATION", file), content);
	};
	or(
		"c6-measured-rows.json",
		'{"note":"SYNTHETIC fixture raw rows","rows":[]}\n',
	);
	or(
		"c6-supplemental-rows.json",
		'{"note":"SYNTHETIC fixture raw rows","rows":[]}\n',
	);
	or(
		"c15-runtime-corpus.json",
		'{"note":"SYNTHETIC fixture raw corpus","rows":[]}\n',
	);
	or(
		"c6-measured.harness.dfy",
		"// SYNTHETIC fixture generated harness (c6-measured)\n",
	);
	or(
		"c6-supplemental.harness.dfy",
		"// SYNTHETIC fixture generated harness (c6-supplemental)\n",
	);
	or(
		"c15-runtime.harness.dfy",
		"// SYNTHETIC fixture generated harness (c15-runtime)\n",
	);
	for (const [tag, verified] of Object.entries(
		IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED,
	)) {
		or(
			`${tag}.build.log`,
			`Dafny program verifier finished with ${verified} verified, 0 errors\n`,
		);
	}
	or(
		"c6-measured.oracle.txt",
		c19OracleDoc("c6-measured", IWAD01_C6_MEASURED_ORACLE_IDS),
	);
	or(
		"c6-supplemental.oracle.txt",
		c19OracleDoc("c6-supplemental", IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS),
	);
	or("c7-f4.oracle.txt", c19OracleDoc("c7-f4", IWAD01_C7_F4_EXPECTED_IDS));
	or(
		"c15-runtime.oracle.txt",
		c19OracleDoc("c15-runtime", IWAD01_C15_RUNTIME_ORACLE_IDS),
	);
	const qDocs = c19QArtifactDocuments();
	or(
		"c6-measured.vitest.json",
		qDocs.get("q-c5-reachable-history.vitest.json") as string,
	);
	or(
		"c6-supplemental.vitest.json",
		qDocs.get("q-c6-supplemental.vitest.json") as string,
	);
	or(
		"c15-runtime.vitest.json",
		qDocs.get("q-c8-runtime-correspondence.vitest.json") as string,
	);
	const cw = (file: string, content: string): void => {
		f.set(c19Path("CORRESPONDENCE_WITNESS", file), content);
	};
	cw("c7-admission.log", "admission GREEN (SYNTHETIC fixture)\n");
	cw("c15-comparison.log", "comparison GREEN (SYNTHETIC fixture)\n");
	for (const [name, doc] of qDocs) cw(name, doc);
	return f;
}

/** Seal the ORACLE_GENERATION summary from the CURRENT raw bytes (self-consistent). */
function c19SealOracleSummary(f: Map<string, string>): void {
	const witnessRuns = [
		{
			tag: "c6-measured",
			witness: IWAD01_C6_MEASURED_WITNESS_REL,
			raw: "c6-measured-rows.json",
		},
		{
			tag: "c6-supplemental",
			witness: IWAD01_C6_SUPPLEMENTAL_WITNESS_REL,
			raw: "c6-supplemental-rows.json",
		},
		{
			tag: "c15-runtime",
			witness: IWAD01_C15_RUNTIME_WITNESS_REL,
			raw: "c15-runtime-corpus.json",
		},
	].map((w) => ({
		tag: w.tag,
		witness: w.witness,
		exportVar: "IWAD_EXPORT_OUT",
		rawSha256: createSha(f.get(c19Path("ORACLE_GENERATION", w.raw)) as string),
	}));
	const oracles: Record<string, unknown> = {};
	for (const [tag, count] of Object.entries(
		IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED,
	)) {
		const oracleText = f.get(
			c19Path("ORACLE_GENERATION", `${tag}.oracle.txt`),
		) as string;
		const lines = oracleText
			.split(/\r?\n/)
			.filter((l) => l.trim().length > 0).length;
		oracles[tag] = {
			generator:
				tag === "c7-f4"
					? null
					: tag === "c15-runtime"
						? IWAD01_C15_ORACLE_GENERATOR_REL
						: IWAD01_C6_ORACLE_GENERATOR_REL,
			harness: `${tag}.harness.dfy`,
			harnessSha256: null,
			buildExit: 0,
			buildTimedOut: false,
			buildSpawnFailed: false,
			buildVerifiedCount: count,
			buildErrorCount: 0,
			buildTimeoutCount: 0,
			buildVerified: true,
			runExit: 0,
			oracleRowLines: lines,
			oracleSha256: createSha(oracleText),
		};
	}
	f.set(
		c19Path("ORACLE_GENERATION", "summary.json"),
		`${JSON.stringify({ phaseId: "ORACLE_GENERATION", witnessRuns, oracles, failures: [], status: "PASS" }, null, 2)}\n`,
	);
}

function c19SealAdmission(f: Map<string, string>): void {
	const sha = (file: string): string =>
		createSha(f.get(c19Path("ORACLE_GENERATION", file)) as string);
	f.set(
		c19Path("CORRESPONDENCE_WITNESS", "c7-admission.receipt.json"),
		`${JSON.stringify(
			{
				verdict: "GREEN",
				failureClasses: [],
				errors: [],
				measuredRoster: [...IWAD01_C6_MEASURED_ORACLE_IDS],
				supplementalRosterFrozen: [...IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS],
				measuredRowCount: IWAD01_C6_MEASURED_ORACLE_IDS.length,
				supplementalRowCount: IWAD01_C6_SUPPLEMENTAL_ORACLE_IDS.length,
				corpusSha256: sha("c6-measured-rows.json"),
				oracleSha256: sha("c6-measured.oracle.txt"),
				supplementalSha256: sha("c6-supplemental-rows.json"),
				supplementalOracleSha256: sha("c6-supplemental.oracle.txt"),
			},
			null,
			2,
		)}\n`,
	);
}

function c19SealComparison(f: Map<string, string>): void {
	const sha = (file: string): string =>
		createSha(f.get(c19Path("ORACLE_GENERATION", file)) as string);
	const declared = IWAD01_C15_RUNTIME_ORACLE_IDS.slice(0, 13);
	const synthetic = IWAD01_C15_RUNTIME_ORACLE_IDS.slice(13);
	f.set(
		c19Path("CORRESPONDENCE_WITNESS", "c15-comparison.receipt.json"),
		`${JSON.stringify(
			{
				verdict: "GREEN",
				declaredRoster: [...declared],
				declaredSyntheticRoster: [...synthetic],
				rowCount: declared.length,
				corpusSha256: sha("c15-runtime-corpus.json"),
				oracleSha256: sha("c15-runtime.oracle.txt"),
				perRow: declared.map((id) => ({
					rowId: id,
					verdict: "MATCH",
					failures: [],
				})),
			},
			null,
			2,
		)}\n`,
	);
}

/** Seal the Q01..Q12 coverage document from the CURRENT six result documents. */
function c19SealQCoverage(f: Map<string, string>): void {
	const rows = IWAD01_Q_EXPECTATIONS.map((e) => {
		const cases = e.cases.map((c) => {
			const src = IWAD01_Q_RESULT_SOURCES[c.file]!;
			const artPath = c19Path("CORRESPONDENCE_WITNESS", src.artifactFile);
			return {
				file: c.file,
				fullName: c.fullName,
				title: c.title,
				evidenceClass: c.evidenceClass,
				testStatus: "passed",
				resultArtifact: artPath,
				resultArtifactSha256: createSha(f.get(artPath) as string),
				sourceSha256: fixtureProvenance.readBlobSha256(HEAD, c.file),
				producedByPhase: src.producedByPhase,
				producedByCommandIndex: src.producedByCommandIndex,
			};
		});
		const historical =
			e.historical === undefined
				? null
				: {
						...(e.historical as unknown as Record<string, unknown>),
						evidenceClass: "HISTORICAL_CAUSAL",
					};
		return {
			id: e.id,
			requirement: e.requirement,
			status: "MET",
			reason: null,
			cases,
			historical,
		};
	});
	f.set(
		c19Path("CORRESPONDENCE_WITNESS", "q-coverage.json"),
		`${JSON.stringify(
			{
				schema: "iwad01c19.q-coverage.v1",
				note: "SYNTHETIC fixture Q map derived from source-owned expectations.",
				requiredIds: [...IWAD01_Q_REQUIRED_IDS],
				rows,
				f4: { modelLevel: true, productionCaptureClaim: false },
				boundArtifacts: Object.values(IWAD01_Q_RESULT_SOURCES).map(
					(s) => s.artifactFile,
				),
				status: "MET",
			},
			null,
			2,
		)}\n`,
	);
}

function c19SealCorrespondenceSummary(f: Map<string, string>): void {
	f.set(
		c19Path("CORRESPONDENCE_WITNESS", "summary.json"),
		`${JSON.stringify(
			{
				phaseId: "CORRESPONDENCE_WITNESS",
				admissionExit: 0,
				comparisonExit: 0,
				qRowsMet: IWAD01_Q_REQUIRED_IDS.length,
				qRowsUnmet: [],
				f4: { modelLevel: true, productionCaptureClaim: false },
				failures: [],
				status: "PASS",
			},
			null,
			2,
		)}\n`,
	);
}

/** Resolve the source-owned ordered command descriptors against the fixture bytes. */
function c19ResolvedCommands(
	phaseId: Iwad01ComposedPhaseId,
	f: Map<string, string>,
): unknown[] {
	const ctx: Iwad01CommandContext = {
		repoRoot: REPO_ROOT,
		invocationRootRel: SYNTH_INVOCATION_ROOT,
		toolPaths: {
			dafny: [FIXTURE_DAFNY],
			bun: [FIXTURE_BUN],
			node: [FIXTURE_NODE],
		},
		artifactSha256: (phase, fileName) => {
			const t = f.get(c19Path(phase, fileName));
			return t === undefined ? null : createSha(t);
		},
	};
	const toolOf = (t: string): string =>
		t === "dafny" ? FIXTURE_DAFNY : t === "bun" ? FIXTURE_BUN : FIXTURE_NODE;
	return IWAD01_C18_COMMAND_ROSTER[phaseId].map((d) => ({
		argv: [
			toolOf(d.tool),
			...d.args.map((a) => resolveIwad01CommandTemplate(a, ctx) as string),
		],
		cwd: resolveIwad01CommandTemplate(d.cwd, ctx) as string,
		exit: d.exit,
		signal: null,
		timedOut: false,
		spawnFailed: false,
		startedAt: "2026-12-28T00:00:00.000Z",
		finishedAt: "2026-12-28T00:00:01.000Z",
		durationMs: 1,
		stdoutSha256: createSha(""),
		stderrSha256: createSha(""),
	}));
}

function c19EvidenceOf(f: Map<string, string>): SynthArtifacts["evidence"] {
	return {
		readText: (p) => {
			const v = f.get(p);
			return v === undefined ? evidence.readText(p) : v;
		},
		sha256: (p) => {
			const v = f.get(p);
			return v === undefined ? evidence.sha256(p) : createSha(v);
		},
	};
}

/** A complete FIRST-THREE-PHASES synthetic receipt (ADVERSE honestly deferred). */
function c19Receipt(
	f: Map<string, string>,
	mutate?: (r: Record<string, unknown>) => void,
): Record<string, unknown> {
	const ev = c19EvidenceOf(f);
	const artifactsOf = (phase: Iwad01ComposedPhaseId) =>
		IWAD01_PHASE_ARTIFACT_FILES[phase].map((file) => ({
			path: c19Path(phase, file),
			sha256: createSha(f.get(c19Path(phase, file)) as string),
		}));
	const base = syntheticIwadReceipt({
		evidence: ev,
		artifacts: artifactsOf("MODEL_VERIFY_AUDIT"),
	});
	const phases: unknown[] = [
		(base.phases as unknown[])[0],
		{
			phaseId: "ORACLE_GENERATION",
			required: true,
			status: "PASS",
			commands: c19ResolvedCommands("ORACLE_GENERATION", f),
			executionCount: IWAD01_EXPECTED_EXECUTION_COUNTS.ORACLE_GENERATION,
			artifacts: artifactsOf("ORACLE_GENERATION"),
			failureReasons: [],
		},
		{
			phaseId: "CORRESPONDENCE_WITNESS",
			required: true,
			status: "PASS",
			commands: c19ResolvedCommands("CORRESPONDENCE_WITNESS", f),
			executionCount: IWAD01_EXPECTED_EXECUTION_COUNTS.CORRESPONDENCE_WITNESS,
			artifacts: artifactsOf("CORRESPONDENCE_WITNESS"),
			failureReasons: [],
		},
		{
			phaseId: "ADVERSE",
			required: true,
			status: "NOT_EXECUTED",
			commands: [],
			executionCount: 0,
			artifacts: [],
			failureReasons: ["PHASE_DEFERRED_BY_C18_SCOPE"],
		},
	];
	const receipt: Record<string, unknown> = {
		...base,
		phases,
		toolchain: {
			dafny: {
				name: "dafny",
				path: FIXTURE_DAFNY,
				realPath: FIXTURE_DAFNY,
				version: "4.11.0",
			},
			node: {
				name: "node",
				path: FIXTURE_NODE,
				realPath: FIXTURE_NODE,
				version: "v22.22.3",
			},
			bun: {
				name: "bun",
				path: FIXTURE_BUN,
				realPath: FIXTURE_BUN,
				version: "1.4.4",
			},
			bunRuntimeVersion: "1.4.4",
			flakeLockSha256:
				"28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
		},
		finalComposedQualification: {
			phaseId: IWAD01_FINAL_PHASE_ID,
			status: "INCOMPLETE",
			suppliedByUser: false,
			derivedFrom: [...IWAD01_COMPOSED_PHASE_ROSTER],
			requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
			includedPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
			reasons: ["PHASE_NOT_PASS:ADVERSE:NOT_EXECUTED"],
		},
	};
	if (mutate !== undefined) mutate(receipt);
	return receipt;
}

/** Build a STILL-CONSISTENT fixture: raw bytes + re-sealed summaries. */
function c19Fixture(): Map<string, string> {
	const f = c19RawFiles();
	c19SealOracleSummary(f);
	c19SealAdmission(f);
	c19SealComparison(f);
	c19SealQCoverage(f);
	c19SealCorrespondenceSummary(f);
	return f;
}

test("IWAD01-N6 a genuinely complete first-three-phase fixture validates semantically while the deferred ADVERSE keeps acceptance refused", () => {
	const f = c19Fixture();
	const receipt = c19Receipt(f);
	const parsed = parseReceipt(receipt, c19EvidenceOf(f));
	expect(parsed.parseError).toBeNull();
	expect(parsed.acceptanceValid).toBe(false);
	const codes = parsed.acceptanceReasons.map((r) => r.code);
	// ONLY incompleteness: no semantic, command, artifact or provenance refusal.
	const semantic = codes.filter(
		(c) =>
			c.startsWith("ORACLE_") ||
			c.startsWith("CORRESPONDENCE_") ||
			c.startsWith("Q_") ||
			c.startsWith("F4_") ||
			c.startsWith("PHASE_COMMAND") ||
			c.startsWith("ARTIFACT_") ||
			c.startsWith("VERIFY_") ||
			c.startsWith("AUDIT_") ||
			c.startsWith("MODEL_VERIFY_") ||
			c.startsWith("RECEIPT_ROSTER_") ||
			c.startsWith("Q_CASE_"),
	);
	expect(semantic).toEqual([]);
	expect(codes).toContain("COMPOSED_AGGREGATION_NOT_PASS");
	expect(codes).toContain("FINAL_VERDICT_NOT_PASS");
	expect(codes).toContain("RECEIPT_VERDICT_NOT_COMPOSED_PASS");
	expect(parsed.acceptanceReasons.map((r) => r.detail)).toContain(
		"PHASE_NOT_PASS:ADVERSE:NOT_EXECUTED",
	);
	// A forged final PASS on the same deferred phase set is still REFUSED.
	const forged = parseReceipt(
		c19Receipt(f, (r) => {
			(r.finalComposedQualification as Record<string, unknown>).status = "PASS";
			(r.finalComposedQualification as Record<string, unknown>).reasons = [];
			r.verdict = "COMPOSED_PASS";
		}),
		c19EvidenceOf(f),
	);
	expect(forged.acceptanceValid).toBe(false);
	expect(forged.acceptanceReasons.map((r) => r.code)).toContain(
		"COMPOSED_AGGREGATION_NOT_PASS",
	);
	// An OMITTED ADVERSE phase is refused (never silently dropped).
	const omitted = parseReceipt(
		c19Receipt(f, (r) => {
			r.phases = (r.phases as unknown[]).filter(
				(p) => (p as { phaseId: string }).phaseId !== "ADVERSE",
			);
		}),
		c19EvidenceOf(f),
	);
	expect(omitted.acceptanceValid).toBe(false);
	expect(omitted.acceptanceReasons.map((r) => r.code)).toContain(
		"PHASE_MISSING",
	);
});

/** Refusal codes of one fixture receipt parse. */
function c19Codes(
	f: Map<string, string>,
	mutate?: (r: Record<string, unknown>) => void,
): string[] {
	return parseReceipt(
		c19Receipt(f, mutate),
		c19EvidenceOf(f),
	).acceptanceReasons.map((r) => r.code);
}

/** Edit the sealed Q coverage document in place (wrapper digests recomputed at parse). */
function c19EditJson(
	f: Map<string, string>,
	phase: string,
	file: string,
	fn: (doc: Record<string, unknown>) => void,
): void {
	const p = c19Path(phase, file);
	const doc = JSON.parse(f.get(p) as string) as Record<string, unknown>;
	fn(doc);
	f.set(p, `${JSON.stringify(doc, null, 2)}\n`);
}

const C18_RECEIPT_PHASES =
	".factory/evidence/ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01/invocation-76ae63277a7b/phases";

test("IWAD01-N1 the Q01..Q12 map is REFUSED when absent (the ACTUAL C18 shape), incomplete, duplicated, foreign, reordered, UNMET, misattributed or backed by a failed/foreign result", () => {
	// (a) The ACTUAL immutable C18 q-coverage.json bytes (read-only): zero Q rows.
	const c18Q = readFileSync(
		join(
			REPO_ROOT,
			`${C18_RECEIPT_PHASES}/CORRESPONDENCE_WITNESS/q-coverage.json`,
		),
		"utf8",
	);
	const f0 = c19Fixture();
	f0.set(c19Path("CORRESPONDENCE_WITNESS", "q-coverage.json"), c18Q);
	const c0 = c19Codes(f0);
	expect(c0).toContain("Q_COVERAGE_SCHEMA_MISMATCH");
	expect(c0).toContain("Q_COVERAGE_REQUIRED_IDS_MISMATCH");
	expect(c0).toContain("Q_COVERAGE_ROWS_ABSENT");

	// (b) one required row missing.
	const fMissing = c19Fixture();
	c19EditJson(fMissing, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		(d.rows as unknown[]).splice(4, 1);
	});
	const cMissing = c19Codes(fMissing);
	expect(cMissing).toContain("Q_COVERAGE_ROW_COUNT");
	expect(cMissing).toContain("Q_ROW_MISSING");
	expect(cMissing).toContain("Q_ROW_ORDER_OR_IDENTITY_MISMATCH");

	// (c) a duplicated row.
	const fDup = c19Fixture();
	c19EditJson(fDup, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const rows = d.rows as unknown[];
		rows.push(JSON.parse(JSON.stringify(rows[0])));
	});
	const cDup = c19Codes(fDup);
	expect(cDup).toContain("Q_ROW_DUPLICATE");
	expect(cDup).toContain("Q_COVERAGE_ROW_COUNT");

	// (d) a FOREIGN row identity.
	const fForeign = c19Fixture();
	c19EditJson(fForeign, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		((d.rows as Record<string, unknown>[])[2] as Record<string, unknown>).id =
			"Q99";
	});
	const cForeign = c19Codes(fForeign);
	expect(cForeign).toContain("Q_ROW_FOREIGN_IDENTITY");
	expect(cForeign).toContain("Q_ROW_ORDER_OR_IDENTITY_MISMATCH");

	// (e) a REORDERED roster.
	const fOrder = c19Fixture();
	c19EditJson(fOrder, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const rows = d.rows as unknown[];
		const first = rows[0];
		rows[0] = rows[1];
		rows[1] = first;
	});
	expect(c19Codes(fOrder)).toContain("Q_ROW_ORDER_OR_IDENTITY_MISMATCH");

	// (f) an explicitly UNMET row never passes the phase.
	const fUnmet = c19Fixture();
	c19EditJson(fUnmet, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const row = (d.rows as Record<string, unknown>[])[5] as Record<
			string,
			unknown
		>;
		row.status = "UNMET";
		row.reason = "Q_CASE_ASSERTION_ABSENT:Q06";
	});
	expect(c19Codes(fUnmet)).toContain("Q_ROW_UNMET");

	// (f2) a row claiming MET while STILL carrying an unmet reason is refused.
	const fMetReason = c19Fixture();
	c19EditJson(fMetReason, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const row = (d.rows as Record<string, unknown>[])[5] as Record<
			string,
			unknown
		>;
		row.status = "MET";
		row.reason = "Q_CASE_ASSERTION_ABSENT:Q06";
	});
	expect(c19Codes(fMetReason)).toContain("Q_ROW_UNMET_WITH_REASON");

	// (g) a WRONG assertion identity in a row.
	const fWrongCase = c19Fixture();
	c19EditJson(fWrongCase, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const cases = (
			(d.rows as Record<string, unknown>[])[0] as Record<string, unknown>
		).cases as Record<string, unknown>[];
		(cases[0] as Record<string, unknown>).fullName =
			"WRONG assertion full name";
	});
	const cWrongCase = c19Codes(fWrongCase);
	expect(cWrongCase).toContain("Q_CASE_MISSING");
	expect(cWrongCase).toContain("Q_ROW_FOREIGN_CASE");

	// (h) a FAILED producing command.
	const fCmd = c19Fixture();
	const cCmd = c19Codes(fCmd, (r) => {
		const phase = (r.phases as Record<string, unknown>[]).find(
			(p) => p.phaseId === "CORRESPONDENCE_WITNESS",
		) as Record<string, unknown>;
		const cmds = phase.commands as Record<string, unknown>[];
		(cmds[2] as Record<string, unknown>).exit = 1;
	});
	expect(cCmd).toContain("Q_CASE_PRODUCING_COMMAND_EXIT");
	expect(cCmd).toContain("PHASE_COMMAND_EXPECTED_EXIT");

	// (i) a FOREIGN result digest on a case.
	const fDigest = c19Fixture();
	c19EditJson(fDigest, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const cases = (
			(d.rows as Record<string, unknown>[])[0] as Record<string, unknown>
		).cases as Record<string, unknown>[];
		(cases[0] as Record<string, unknown>).resultArtifactSha256 =
			createSha("foreign-result");
	});
	expect(c19Codes(fDigest)).toContain("Q_CASE_RESULT_ARTIFACT_DIGEST_MISMATCH");

	// (j) an assertion REMOVED from the machine-readable result artifact
	//     (re-sealed wrapper digests: the refusal is the missing assertion).
	const fArt = c19Fixture();
	c19EditJson(
		fArt,
		"CORRESPONDENCE_WITNESS",
		"q-c3-composed-first-turn.vitest.json",
		(d) => {
			const tr = d.testResults as Record<string, unknown>[];
			(tr[0] as Record<string, unknown>).assertionResults = (
				(tr[0] as Record<string, unknown>).assertionResults as unknown[]
			).slice(1);
		},
	);
	c19SealQCoverage(fArt);
	const cArt = c19Codes(fArt);
	expect(cArt).toContain("Q_CASE_ASSERTION_NOT_OBSERVED");
});

test("IWAD01-N2 generation→correspondence binding is REFUSED for a missing/foreign/stale artifact, a mismatched corpus/oracle digest, or a duplicate/reordered/missing/extra roster even when every digest is recomputed", () => {
	// (a) a MISSING generation artifact (declared but absent from the receipt).
	const fAbsent = c19Fixture();
	const cAbsent = c19Codes(fAbsent, (r) => {
		const phase = (r.phases as Record<string, unknown>[]).find(
			(p) => p.phaseId === "ORACLE_GENERATION",
		) as Record<string, unknown>;
		phase.artifacts = (phase.artifacts as { path: string }[]).filter(
			(a) => !a.path.endsWith("c7-f4.oracle.txt"),
		);
	});
	expect(cAbsent).toContain("ARTIFACT_DECLARED_FILE_ABSENT");
	expect(cAbsent).toContain("ORACLE_STDOUT_ABSENT");

	// (b) a STALE oracle digest recorded in the generation summary.
	const fStale = c19Fixture();
	c19EditJson(fStale, "ORACLE_GENERATION", "summary.json", (d) => {
		(
			(d.oracles as Record<string, Record<string, unknown>>)[
				"c15-runtime"
			] as Record<string, unknown>
		).oracleSha256 = createSha("stale");
	});
	expect(c19Codes(fStale)).toContain("ORACLE_STDOUT_DIGEST");

	// (c) a MISMATCHED raw corpus digest recorded by the C7 admission receipt.
	const fCorpus = c19Fixture();
	c19EditJson(
		fCorpus,
		"CORRESPONDENCE_WITNESS",
		"c7-admission.receipt.json",
		(d) => {
			d.corpusSha256 = createSha("other-corpus");
		},
	);
	expect(c19Codes(fCorpus)).toContain("CORRESPONDENCE_C7_CORPUS_DIGEST");

	// (d) a FOREIGN raw-rows digest recorded for the witness run.
	const fRaw = c19Fixture();
	c19EditJson(fRaw, "ORACLE_GENERATION", "summary.json", (d) => {
		const runs = d.witnessRuns as Record<string, unknown>[];
		(runs[0] as Record<string, unknown>).rawSha256 = createSha("foreign-raw");
	});
	expect(c19Codes(fRaw)).toContain("ORACLE_RAW_ROWS_DIGEST");

	// (e) a DUPLICATED oracle roster row, wrapper digests RECOMPUTED consistently.
	const fDupRow = c19Fixture();
	const dupOracle = (
		fDupRow.get(
			c19Path("ORACLE_GENERATION", "c6-measured.oracle.txt"),
		) as string
	)
		.split("\n")
		.filter((l) => l.length > 0);
	dupOracle.splice(2, 0, dupOracle[1] as string); // duplicate the R1 row
	fDupRow.set(
		c19Path("ORACLE_GENERATION", "c6-measured.oracle.txt"),
		`${dupOracle.join("\n")}\n`,
	);
	c19SealOracleSummary(fDupRow);
	c19SealAdmission(fDupRow);
	c19SealComparison(fDupRow);
	const cDupRow = c19Codes(fDupRow);
	expect(cDupRow).toContain("ORACLE_STDOUT_DUPLICATE_ID");
	expect(cDupRow).toContain("ORACLE_STDOUT_ROSTER");

	// (f) a REORDERED oracle roster (same ids, wrong order).
	const fReorder = c19Fixture();
	const reordered = (
		fReorder.get(
			c19Path("ORACLE_GENERATION", "c6-supplemental.oracle.txt"),
		) as string
	)
		.split("\n")
		.filter((l) => l.length > 0);
	const r1 = reordered[1];
	reordered[1] = reordered[2];
	reordered[2] = r1;
	fReorder.set(
		c19Path("ORACLE_GENERATION", "c6-supplemental.oracle.txt"),
		`${reordered.join("\n")}\n`,
	);
	c19SealOracleSummary(fReorder);
	c19SealAdmission(fReorder);
	c19SealComparison(fReorder);
	expect(c19Codes(fReorder)).toContain("ORACLE_STDOUT_ROSTER");

	// (g) a MISSING oracle row and an EXTRA foreign row.
	const fMissRow = c19Fixture();
	const missing = (
		fMissRow.get(
			c19Path("ORACLE_GENERATION", "c15-runtime.oracle.txt"),
		) as string
	)
		.split("\n")
		.filter((l) => l.length > 0)
		.filter((_, i) => i !== 3);
	fMissRow.set(
		c19Path("ORACLE_GENERATION", "c15-runtime.oracle.txt"),
		`${missing.join("\n")}\n`,
	);
	c19SealOracleSummary(fMissRow);
	c19SealAdmission(fMissRow);
	c19SealComparison(fMissRow);
	expect(c19Codes(fMissRow)).toContain("ORACLE_STDOUT_ROSTER");

	const fExtraRow = c19Fixture();
	const extra = (
		fExtraRow.get(
			c19Path("ORACLE_GENERATION", "c6-measured.oracle.txt"),
		) as string
	)
		.split("\n")
		.filter((l) => l.length > 0);
	extra.splice(extra.length - 1, 0, "IWAD01C6|id=FOREIGN-ROW|ok=true");
	fExtraRow.set(
		c19Path("ORACLE_GENERATION", "c6-measured.oracle.txt"),
		`${extra.join("\n")}\n`,
	);
	c19SealOracleSummary(fExtraRow);
	c19SealAdmission(fExtraRow);
	c19SealComparison(fExtraRow);
	const cExtra = c19Codes(fExtraRow);
	expect(cExtra).toContain("ORACLE_STDOUT_ROSTER");
});

test("IWAD01-N3 a FORGED GREEN comparator or summary is REFUSED: a contradictory row outcome/count, an F4 semantic change that keeps the id, and a synthetic/model-level relabel are all independent of the claimed status", () => {
	// (a) a GREEN comparison receipt with a CONTRADICTORY per-row outcome.
	const fRow = c19Fixture();
	c19EditJson(
		fRow,
		"CORRESPONDENCE_WITNESS",
		"c15-comparison.receipt.json",
		(d) => {
			const perRow = d.perRow as Record<string, unknown>[];
			(perRow[3] as Record<string, unknown>).verdict = "MISMATCH";
		},
	);
	const cRow = c19Codes(fRow);
	expect(cRow).toContain("CORRESPONDENCE_C15_ROW_NOT_MATCH");

	// (b) a GREEN comparison receipt with a WRONG row count.
	const fCount = c19Fixture();
	c19EditJson(
		fCount,
		"CORRESPONDENCE_WITNESS",
		"c15-comparison.receipt.json",
		(d) => {
			d.rowCount = 12;
		},
	);
	expect(c19Codes(fCount)).toContain("CORRESPONDENCE_C15_ROW_COUNT");

	// (c) an F4 semantic VALUE change that RETAINS every id, digests recomputed.
	const fF4 = c19Fixture();
	const f4Doc = (
		fF4.get(c19Path("ORACLE_GENERATION", "c7-f4.oracle.txt")) as string
	).replace(
		"F4ROW|id=F4A-MATCH|admits=true",
		"F4ROW|id=F4A-MATCH|admits=false",
	);
	fF4.set(c19Path("ORACLE_GENERATION", "c7-f4.oracle.txt"), f4Doc);
	c19SealOracleSummary(fF4);
	c19SealAdmission(fF4);
	c19SealComparison(fF4);
	const cF4 = c19Codes(fF4);
	expect(cF4).toContain("F4_ROW_VALUE_MISMATCH");
	// The row roster itself is intact: the refusal is the VALUE, not the count.
	expect(cF4.some((c) => c === "F4_ROW_ROSTER")).toBe(false);

	// (d) the model-level F4 evidence relabelled as a production capture.
	const fClass = c19Fixture();
	c19EditJson(fClass, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		(d.f4 as Record<string, unknown>).productionCaptureClaim = true;
	});
	expect(c19Codes(fClass)).toContain("Q_F4_EVIDENCE_CLASS_MISMATCH");

	// (e) a summary that still claims PASS while recording failures.
	const fSummary = c19Fixture();
	c19EditJson(fSummary, "CORRESPONDENCE_WITNESS", "summary.json", (d) => {
		d.failures = ["CORRESPONDENCE_Q_UNMET:Q01:FORGED"];
	});
	const cSummary = c19Codes(fSummary);
	expect(cSummary).toContain("CORRESPONDENCE_SUMMARY_FAILURES_RECORDED");

	// (f) a summary claiming a different MET count than the sealed map.
	const fMet = c19Fixture();
	c19EditJson(fMet, "CORRESPONDENCE_WITNESS", "summary.json", (d) => {
		d.qRowsMet = 11;
	});
	expect(c19Codes(fMet)).toContain("CORRESPONDENCE_SUMMARY_Q_ROWS_MET");

	// (g) a synthetic/model-level row relabelled as a LIVE runtime capture.
	const fRelabel = c19Fixture();
	c19EditJson(fRelabel, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const rows = d.rows as Record<string, Record<string, unknown>>[];
		const cases = rows[2]!.cases as Record<string, unknown>[];
		// Q03's cases are RUNTIME_SEAM_OBSERVED; relabel to a different class.
		(cases[0] as Record<string, unknown>).evidenceClass = "SYNTHETIC_CONTROL";
	});
	expect(c19Codes(fRelabel)).toContain("Q_CASE_EVIDENCE_CLASS_MISMATCH");
});

test("IWAD01-N4 command provenance is REFUSED for a wrong middle argument, a same-basename path outside the invocation, an omitted/extra flag, a wrong executable or cwd, a duplicate/reordered command, and a failed or timed-out child", () => {
	const ORACLE = "ORACLE_GENERATION";
	const withCommands = (
		f: Map<string, string>,
		fn: (cmds: Record<string, unknown>[]) => void,
	): string[] =>
		c19Codes(f, (r) => {
			const phase = (r.phases as Record<string, unknown>[]).find(
				(p) => p.phaseId === ORACLE,
			) as Record<string, unknown>;
			fn(phase.commands as Record<string, unknown>[]);
		});

	// (a) a WRONG MIDDLE argument that keeps the first and last argv elements.
	const cMiddle = withCommands(c19Fixture(), (cmds) => {
		const argv = (cmds[3] as Record<string, unknown>).argv as string[];
		argv[2] = `/tmp/FOREIGN-OUTSIDE-INVOCATION/${argv[2]!.split("/").pop()}`;
	});
	expect(cMiddle).toContain("PHASE_COMMAND_ARGS");

	// (b) the SAME BASENAME but a path outside the confined invocation root.
	const cBasename = withCommands(c19Fixture(), (cmds) => {
		const argv = (cmds[3] as Record<string, unknown>).argv as string[];
		argv[3] = "/tmp/foreign-dir/c6-measured-rows.json";
	});
	expect(cBasename).toContain("PHASE_COMMAND_ARGS");

	// (c) an OMITTED flag and an EXTRA flag.
	const cOmitted = withCommands(c19Fixture(), (cmds) => {
		const argv = (cmds[5] as Record<string, unknown>).argv as string[];
		argv.splice(argv.indexOf("--reporter=json"), 1);
	});
	expect(cOmitted).toContain("PHASE_COMMAND_ARGS");
	const cExtra = withCommands(c19Fixture(), (cmds) => {
		const argv = (cmds[5] as Record<string, unknown>).argv as string[];
		argv.push("--foreign-extra-flag");
	});
	expect(cExtra).toContain("PHASE_COMMAND_ARGS");

	// (d) a WRONG EXECUTABLE and a WRONG CWD.
	const cTool = withCommands(c19Fixture(), (cmds) => {
		const argv = (cmds[5] as Record<string, unknown>).argv as string[];
		argv[0] = "/tmp/not-the-recorded-bun";
	});
	expect(cTool).toContain("PHASE_COMMAND_TOOL");
	const cCwd = withCommands(c19Fixture(), (cmds) => {
		(cmds[5] as Record<string, unknown>).cwd = "/tmp";
	});
	expect(cCwd).toContain("PHASE_COMMAND_CWD");

	// (e) DUPLICATED / REORDERED commands.
	const cDupCmd = withCommands(c19Fixture(), (cmds) => {
		cmds[1] = JSON.parse(JSON.stringify(cmds[0])) as Record<string, unknown>;
	});
	expect(cDupCmd).toContain("PHASE_COMMAND_ARGS");
	const cReorder = withCommands(c19Fixture(), (cmds) => {
		const first = cmds[3];
		cmds[3] = cmds[5] as Record<string, unknown>;
		cmds[5] = first as Record<string, unknown>;
	});
	expect(cReorder).toContain("PHASE_COMMAND_ARGS");

	// (f) a FAILED child and a TIMED-OUT child.
	const cExit = withCommands(c19Fixture(), (cmds) => {
		(cmds[4] as Record<string, unknown>).exit = 2;
	});
	expect(cExit).toContain("PHASE_COMMAND_EXPECTED_EXIT");
	expect(cExit).toContain("PHASE_COMMAND_EXIT");
	const cTimeout = withCommands(c19Fixture(), (cmds) => {
		(cmds[4] as Record<string, unknown>).timedOut = true;
	});
	expect(cTimeout).toContain("PHASE_COMMAND_TIMED_OUT");

	// (g) a SPAWN FAILURE.
	const cSpawn = withCommands(c19Fixture(), (cmds) => {
		(cmds[4] as Record<string, unknown>).spawnFailed = true;
	});
	expect(cSpawn).toContain("PHASE_COMMAND_SPAWN_FAILED");
});

test("IWAD01-N5 the real 2/2/6/1 build summaries parse correctly; an error line, a mismatched count or an absent summary is REFUSED", () => {
	// (a) The four ACTUAL build logs of the immutable C18 evidence parse to
	//     exactly 2/2/6/1 verified with ZERO errors — the legacy universal
	//     `/1 verified, 0 errors/` predicate produces false negatives here.
	const expected: Record<string, number> = {
		"c6-measured": 2,
		"c6-supplemental": 2,
		"c7-f4": 6,
		"c15-runtime": 1,
	};
	for (const [tag, count] of Object.entries(expected)) {
		const log = readFileSync(
			join(
				REPO_ROOT,
				`${C18_RECEIPT_PHASES}/ORACLE_GENERATION/${tag}.build.log`,
			),
			"utf8",
		);
		const parsed = parseIwad01DafnyVerifySummary(log);
		expect(parsed).not.toBeNull();
		expect(parsed!.verified).toBe(count);
		expect(parsed!.errors).toBe(0);
		expect(parsed!.timeouts).toBe(0);
		expect(count).toBe(IWAD01_ORACLE_BUILD_EXPECTED_VERIFIED[tag]);
	}
	const measuredLog = readFileSync(
		join(
			REPO_ROOT,
			`${C18_RECEIPT_PHASES}/ORACLE_GENERATION/c6-measured.build.log`,
		),
		"utf8",
	);
	expect(
		/Dafny program verifier finished with 1 verified, 0 errors/.test(
			measuredLog,
		),
	).toBe(false);

	// (b) the consistent fixture is accepted (no ORACLE_BUILD_* refusal).
	const clean = c19Codes(c19Fixture());
	expect(clean.filter((c) => c.startsWith("ORACLE_BUILD_"))).toEqual([]);

	// (c) a build log carrying an ERROR line.
	const fErr = c19Fixture();
	fErr.set(
		c19Path("ORACLE_GENERATION", "c6-measured.build.log"),
		"Dafny program verifier finished with 2 verified, 0 errors\nError: synthetic error line\n",
	);
	expect(c19Codes(fErr)).toContain("ORACLE_BUILD_LOG_ERROR_LINE");

	// (d) a build log with a MISMATCHED verified count.
	const fCount = c19Fixture();
	fCount.set(
		c19Path("ORACLE_GENERATION", "c7-f4.build.log"),
		"Dafny program verifier finished with 5 verified, 0 errors\n",
	);
	expect(c19Codes(fCount)).toContain("ORACLE_BUILD_LOG_VERIFIED_COUNT");

	// (e) a build log that reports errors.
	const fLogErrors = c19Fixture();
	fLogErrors.set(
		c19Path("ORACLE_GENERATION", "c15-runtime.build.log"),
		"Dafny program verifier finished with 1 verified, 1 errors\n",
	);
	expect(c19Codes(fLogErrors)).toContain("ORACLE_BUILD_LOG_ERRORS");

	// (f) an ABSENT generation summary (declared artifact removed).
	const fAbsent = c19Fixture();
	const cAbsent = c19Codes(fAbsent, (r) => {
		const phase = (r.phases as Record<string, unknown>[]).find(
			(p) => p.phaseId === "ORACLE_GENERATION",
		) as Record<string, unknown>;
		phase.artifacts = (phase.artifacts as { path: string }[]).filter(
			(a) => !a.path.endsWith("/summary.json"),
		);
	});
	expect(cAbsent).toContain("ARTIFACT_DECLARED_FILE_ABSENT");
	expect(cAbsent).toContain("ORACLE_SUMMARY_ABSENT");

	// (g) a recorded buildVerified=false fact.
	const fNotVerified = c19Fixture();
	c19EditJson(fNotVerified, "ORACLE_GENERATION", "summary.json", (d) => {
		(
			(d.oracles as Record<string, Record<string, unknown>>)[
				"c6-measured"
			] as Record<string, unknown>
		).buildVerified = false;
	});
	expect(c19Codes(fNotVerified)).toContain("ORACLE_BUILD_NOT_VERIFIED");
});

test("IWAD01-A7 the three incumbent composed families remain supported and unchanged; every historical index entry is preserved", () => {
	const regs = buildRegistrations();
	for (const id of [ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID, SDT02_SUBJECT_ID]) {
		const reg = regs.find((r) => r.subjectId === id);
		expect(reg).toBeDefined();
		expect(unsupportedClassReason(reg as Registration)).toBeNull();
	}
	const roster = supportedRouteRoster();
	for (const id of [
		ESPC02_SUBJECT_ID,
		SDT05_SUBJECT_ID,
		SDT02_SUBJECT_ID,
		IWAD01_SUBJECT_ID,
	]) {
		expect(roster.filter((r) => r.subjectId === id).length).toBe(1);
	}
	expect(composedProofFamilyFor("espc-composed-proof-receipt")?.subjectId).toBe(
		ESPC02_SUBJECT_ID,
	);
	expect(
		composedProofFamilyFor("sdt05-composed-proof-receipt")?.subjectId,
	).toBe(SDT05_SUBJECT_ID);
	expect(
		composedProofFamilyFor("sdt02-composed-proof-receipt")?.subjectId,
	).toBe(SDT02_SUBJECT_ID);
	// The committed accepted index is byte-identical and holds NO IWAD row.
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	expect(indexText.includes(IWAD01_SUBJECT_ID)).toBe(false);
	const parsed = JSON.parse(indexText) as {
		entries: Array<Record<string, unknown>>;
	};
	expect(parsed.entries.length).toBeGreaterThan(0);
	for (const id of [ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID, SDT02_SUBJECT_ID]) {
		expect(parsed.entries.some((e) => e.subjectId === id)).toBe(true);
	}
});

// ============================================================================
// ACT-CLINEMM-IWAD-01-C20 W2 — ADVERSE phase admission discriminators.
// EVERYTHING below is a SYNTHETIC fixture over the REAL committed snapshot and
// the ACTUAL native receipt/validator. None is canonical execution evidence.
// ============================================================================

/** C6 M1..M7 + F4 rows: every class discriminates against the verified baseline. */
const C20_C6_ROWS = [
	"IWAD01C6_MUT_ROWS_BEGIN",
	"MUT|id=R1|base=true|baseSel=unique|item=root|m1=false|m2=true|m3=true|m4=true|m5=true|m6=unique|item=root",
	"MUT|id=R2|base=true|baseSel=unique|item=root|m1=true|m2=false|m3=true|m4=true|m5=true|m6=ambiguous|eligible=2",
	"MUT|id=R3|base=false|baseSel=no_eligible_candidate|m1=false|m2=false|m3=true|m4=false|m5=true|m6=no_eligible_candidate",
	"MUT|id=R4|base=true|baseSel=unique|item=root|m1=true|m2=true|m3=true|m4=false|m5=true|m6=unique|item=root",
	"F4|id=F4-REFUSED|baseOwner=none|m7Owner=owner:root",
	"F4|id=F4-DISABLED|baseOwner=none|m7Owner=none",
	"F4|id=F4-DUPLICATE|baseOwner=owner:root|m7Owner=owner:root",
	"F4|id=F4-NONUNIQUE|baseOwner=none|m7Owner=none",
	"F4|id=F4-COMMITTED|baseOwner=owner:root|m7Owner=owner:root",
	"IWAD01C6_MUT_ROWS_END",
].join("\n");

const C20_C7_ROWS = [
	"IWAD01C7_MUT_ROWS_BEGIN",
	"MUTROW|id=F4A-MATCH|base=owner:root|m7a=owner:root|m7b=owner:root|m7c=owner:root",
	"MUTROW|id=F4B-REFUSED|base=none|m7a=owner:root|m7b=owner:root|m7c=owner:root",
	"MUTROW|id=F4C-OUTCOME-MISMATCH|base=none|m7a=none|m7b=none|m7c=owner:root",
	"IWAD01C7_MUT_ROWS_END",
].join("\n");

function c20C6Receipt(): string {
	return `${JSON.stringify(
		{
			schema: "iwad01c6.mutants.v1",
			verdict: "ALL_KILLED",
			nonEquivalentAttempted: 7,
			killed: 7,
			survivors: [],
			equivalentExcluded: [],
			invalid: [],
			classes: ["M1", "M2", "M3", "M4", "M5", "M6", "M7"].map((cls) => ({
				class: cls,
				mutant: cls === "M6" ? "m6" : cls === "M7" ? "m7Ensure" : cls.toLowerCase(),
				killed: true,
				discriminatingRows: ["R1"],
				population: 4,
			})),
		},
		null,
		2,
	)}\n`;
}

function c20C7Receipt(): string {
	return `${JSON.stringify(
		{
			schema: "iwad01c7.f4.mutants.v1",
			verdict: "ALL_KILLED",
			nonEquivalentAttempted: 3,
			killed: 3,
			positiveIntact: true,
			classes: ["M7a", "M7b", "M7c"].map((cls) => ({
				class: cls,
				mutant: cls.toLowerCase(),
				killed: true,
				discriminatingRows: ["F4B-REFUSED"],
				population: 3,
			})),
		},
		null,
		2,
	)}\n`;
}

function c20AdmissionReceipt(verdict: string, independent: boolean, mandatory: boolean): string {
	return `${JSON.stringify(
		{
			schema: "iwad01c7.correspondence.admission.receipt.v1",
			verdict,
			failureClasses: verdict === "GREEN" ? [] : ["semantic"],
			ablation: { independentRoster: independent, mandatorySupplemental: mandatory },
			errors: verdict === "GREEN" ? [] : ["[semantic] synthetic fixture refusal"],
		},
		null,
		2,
	)}\n`;
}

function c20C15Report(): string {
	const results = Array.from({ length: 21 }, (_, i) => {
		const green = i === 0;
		return {
			label: green ? "intact-baseline-GREEN" : `negative-fixture-case-${i}`,
			expected: green ? "GREEN" : "RED",
			actualExit: green ? 0 : 1,
			actualVerdict: green ? "GREEN" : "RED",
			ok: true,
			failureCount: green ? 0 : 1,
			sampleFailures: green ? [] : ["synthetic discriminator"],
		};
	});
	return `${JSON.stringify(
		{
			schema: "iwad01c15.comparator.negatives.report.v1",
			note: "SYNTHETIC fixture comparator-sensitivity report.",
			caseCount: 21,
			allAsExpected: true,
			results,
		},
		null,
		2,
	)}\n`;
}

/** Populate the 22 declared ADVERSE artifacts for a POSITIVE synthetic fixture. */
function c20AdverseFiles(f: Map<string, string>): void {
	const put = (file: string, content: string): void => {
		f.set(c19Path("ADVERSE", file), content);
	};
	put("c6-mutant.harness.dfy", "// SYNTHETIC fixture generated mutant harness\n");
	put("c6-mutants.build.log", "Dafny program verifier finished with 1 verified, 0 errors\n");
	put("c6-mutants.rows.txt", C20_C6_ROWS);
	put("c6-mutants.receipt.json", c20C6Receipt());
	put("c7-mutants.build.log", "Dafny program verifier finished with 1 verified, 0 errors\n");
	put("c7-mutants.rows.txt", C20_C7_ROWS);
	put("c7-mutants.receipt.json", c20C7Receipt());
	put(
		"c6-comparator-controls.receipt.json",
		`${JSON.stringify(
			{
				schema: "iwad01c6.comparator-controls.v1",
				verdict: "PASS",
				baselineGreen: true,
				controls: [
					"CTRL-bool-flip",
					"CTRL-candidate-count",
					"CTRL-candidate-id",
					"CTRL-missing-row",
					"CTRL-duplicate-row",
					"CTRL-foreign-row",
				].map((id) => ({ id, exit: 1, expected: 1, detected: true })),
			},
			null,
			2,
		)}\n`,
	);
	put("c7-control-intact.receipt.json", c20AdmissionReceipt("GREEN", false, false));
	put("c7-control-omission-intact.receipt.json", c20AdmissionReceipt("RED", false, false));
	put("c7-control-omission-ablated.receipt.json", c20AdmissionReceipt("GREEN", true, false));
	put("c7-control-reorder-intact.receipt.json", c20AdmissionReceipt("RED", false, false));
	put("c7-control-extra-intact.receipt.json", c20AdmissionReceipt("RED", false, false));
	put("c7-control-missing-input-intact.receipt.json", c20AdmissionReceipt("RED", false, false));
	put("c7-control-missing-input-ablated.receipt.json", c20AdmissionReceipt("GREEN", false, true));
	put("c7-control-omission-supplemental-rows.json", '{"note":"SYNTHETIC omission fixture"}\n');
	put("c7-control-omission-supplemental-oracle.txt", "IWAD01C6_ORACLE_ROWS_BEGIN\nIWAD01C6_ORACLE_ROWS_END\n");
	put("c7-control-reorder-supplemental-oracle.txt", "IWAD01C6_ORACLE_ROWS_BEGIN\nIWAD01C6_ORACLE_ROWS_END\n");
	put("c7-control-extra-supplemental-rows.json", '{"note":"SYNTHETIC extra fixture"}\n');
	put("c7-control-extra-supplemental-oracle.txt", "IWAD01C6_ORACLE_ROWS_BEGIN\nIWAD01C6_ORACLE_ROWS_END\n");
	put("c15-negatives.report.json", c20C15Report());
	put(
		"summary.json",
		`${JSON.stringify({ phaseId: "ADVERSE", failures: [], status: "PASS" }, null, 2)}\n`,
	);
}

/** A COMPLETE four-phase synthetic receipt (all four phases independently PASS). */
function c20Receipt(
	f: Map<string, string>,
	mutate?: (r: Record<string, unknown>) => void,
): Record<string, unknown> {
	const artifactsOf = (phase: Iwad01ComposedPhaseId) =>
		IWAD01_PHASE_ARTIFACT_FILES[phase].map((file) => ({
			path: c19Path(phase, file),
			sha256: createSha(f.get(c19Path(phase, file)) as string),
		}));
	const receipt = c19Receipt(f);
	(receipt.phases as unknown[])[3] = {
		phaseId: "ADVERSE",
		required: true,
		status: "PASS",
		commands: c19ResolvedCommands("ADVERSE", f),
		executionCount: IWAD01_EXPECTED_EXECUTION_COUNTS.ADVERSE,
		artifacts: artifactsOf("ADVERSE"),
		failureReasons: [],
	};
	receipt.finalComposedQualification = {
		phaseId: IWAD01_FINAL_PHASE_ID,
		status: "PASS",
		suppliedByUser: false,
		derivedFrom: [...IWAD01_COMPOSED_PHASE_ROSTER],
		requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
		includedPhases: [...IWAD01_COMPOSED_PHASE_ROSTER],
		reasons: [],
	};
	receipt.verdict = "COMPOSED_PASS";
	if (mutate !== undefined) mutate(receipt);
	return receipt;
}

/** Positive C20 fixture: the C19 first-three-phase fixture PLUS ADVERSE. */
function c20Fixture(): Map<string, string> {
	const f = c19Fixture();
	c20AdverseFiles(f);
	return f;
}

function c20Codes(f: Map<string, string>, mutate?: (r: Record<string, unknown>) => void): string[] {
	return parseReceipt(c20Receipt(f, mutate), c19EvidenceOf(f)).acceptanceReasons.map((r) => r.code);
}

test("IWAD01-C20-P1 a fully populated four-phase synthetic candidate is recognized (admission-test fixture only, never evidence)", () => {
	const f = c20Fixture();
	const parsed = parseReceipt(c20Receipt(f), c19EvidenceOf(f));
	expect(parsed.parseError).toBeNull();
	expect(parsed.acceptanceValid).toBe(true);
});

test("IWAD01-C20-N7 a surviving/equivalent/invalid mutant or a fabricated baseline is REFUSED even when every hash is recomputed", () => {
	// (a) M1 no longer discriminates: the receipt still claims ALL_KILLED.
	const fSurv = c20Fixture();
	fSurv.set(
		c19Path("ADVERSE", "c6-mutants.rows.txt"),
		C20_C6_ROWS.replace("|m1=false", "|m1=true"),
	);
	expect(c20Codes(fSurv)).toContain("ADVERSE_C6_MUTANT_SURVIVOR");

	// (b) the receipt FABRICATES a kill with no discriminating row.
	const fFab = c20Fixture();
	const fab = JSON.parse(c20C6Receipt()) as { classes: Array<Record<string, unknown>> };
	for (const c of fab.classes) c.discriminatingRows = [];
	fFab.set(c19Path("ADVERSE", "c6-mutants.receipt.json"), `${JSON.stringify(fab, null, 2)}\n`);
	expect(c20Codes(fFab)).toContain("ADVERSE_C6_CLASS_NO_DISCRIMINATOR");

	// (c) a MISSING mutant class in the receipt roster.
	const fMiss = c20Fixture();
	const miss = JSON.parse(c20C6Receipt()) as { classes: Array<Record<string, unknown>> };
	miss.classes = miss.classes.filter((c) => c.class !== "M7");
	fMiss.set(c19Path("ADVERSE", "c6-mutants.receipt.json"), `${JSON.stringify(miss, null, 2)}\n`);
	expect(c20Codes(fMiss)).toContain("ADVERSE_C6_CLASS_ROSTER");

	// (d) a DUPLICATED mutant class.
	const fDup = c20Fixture();
	const dup = JSON.parse(c20C6Receipt()) as { classes: Array<Record<string, unknown>> };
	dup.classes.push({ ...(dup.classes[0] as Record<string, unknown>) });
	fDup.set(c19Path("ADVERSE", "c6-mutants.receipt.json"), `${JSON.stringify(dup, null, 2)}\n`);
	expect(c20Codes(fDup)).toContain("ADVERSE_C6_CLASS_ROSTER");

	// (e) an EQUIVALENT-excluded population smuggled into the receipt.
	const fEq = c20Fixture();
	const eq = JSON.parse(c20C6Receipt()) as Record<string, unknown>;
	eq.equivalentExcluded = ["M3"];
	fEq.set(c19Path("ADVERSE", "c6-mutants.receipt.json"), `${JSON.stringify(eq, null, 2)}\n`);
	expect(c20Codes(fEq)).toContain("ADVERSE_C6_EQUIVALENT_EXCLUDED");

	// (f) a C7 mutant that no longer discriminates (wrong discriminator).
	const fC7 = c20Fixture();
	fC7.set(
		c19Path("ADVERSE", "c7-mutants.rows.txt"),
		C20_C7_ROWS.replace(
			"MUTROW|id=F4B-REFUSED|base=none|m7a=owner:root|m7b=owner:root|m7c=owner:root",
			"MUTROW|id=F4B-REFUSED|base=none|m7a=none|m7b=none|m7c=none",
		),
	);
	expect(c20Codes(fC7)).toContain("ADVERSE_C7_MUTANT_SURVIVOR");

	// (g) the positive F4A-MATCH row is broken in the mutant rows.
	const fPos = c20Fixture();
	fPos.set(
		c19Path("ADVERSE", "c7-mutants.rows.txt"),
		C20_C7_ROWS.replace(
			"MUTROW|id=F4A-MATCH|base=owner:root|m7a=owner:root",
			"MUTROW|id=F4A-MATCH|base=owner:root|m7a=none",
		),
	);
	expect(c20Codes(fPos)).toContain("ADVERSE_C7_POSITIVE_NOT_INTACT");
});

test("IWAD01-C20-N8 a false control verdict, an ablated-flag mismatch, a corrupted C15 population, a foreign/duplicate/reordered ADVERSE population and an artifact digest mismatch are all REFUSED", () => {
	// (a) a comparator control NOT detected.
	const fCtrl = c20Fixture();
	c19EditJson(fCtrl, "ADVERSE", "c6-comparator-controls.receipt.json", (d) => {
		(d.controls as Array<Record<string, unknown>>)[0]!.detected = false;
	});
	expect(c20Codes(fCtrl)).toContain("ADVERSE_C6_CONTROL_NOT_DETECTED");

	// (b) a control roster with a missing control.
	const fCtrlRoster = c20Fixture();
	c19EditJson(fCtrlRoster, "ADVERSE", "c6-comparator-controls.receipt.json", (d) => {
		(d.controls as unknown[]).pop();
	});
	expect(c20Codes(fCtrlRoster)).toContain("ADVERSE_C6_CONTROLS_ROSTER");

	// (c) a FALSE control verdict: the intact omission arm claims GREEN.
	const fArm = c20Fixture();
	fArm.set(
		c19Path("ADVERSE", "c7-control-omission-intact.receipt.json"),
		c20AdmissionReceipt("GREEN", false, false),
	);
	expect(c20Codes(fArm)).toContain("ADVERSE_C7_ARM_VERDICT");

	// (d) a false ablation FLAG: the ablated arm omits its ablation declaration.
	const fAbl = c20Fixture();
	fAbl.set(
		c19Path("ADVERSE", "c7-control-omission-ablated.receipt.json"),
		c20AdmissionReceipt("GREEN", false, false),
	);
	expect(c20Codes(fAbl)).toContain("ADVERSE_C7_ARM_ABLATION_FLAG");

	// (e) a RED arm with NO recorded refusal reason.
	const fRed = c20Fixture();
	c19EditJson(fRed, "ADVERSE", "c7-control-reorder-intact.receipt.json", (d) => {
		d.errors = [];
	});
	expect(c20Codes(fRed)).toContain("ADVERSE_C7_ARM_NO_REFUSAL_REASON");

	// (f) a C15 report with two GREEN cases (wrong population).
	const fC15 = c20Fixture();
	c19EditJson(fC15, "ADVERSE", "c15-negatives.report.json", (d) => {
		const res = d.results as Array<Record<string, unknown>>;
		res[1]!.expected = "GREEN";
		res[1]!.actualExit = 0;
		res[1]!.actualVerdict = "GREEN";
		res[1]!.failureCount = 0;
		res[1]!.sampleFailures = [];
	});
	expect(c20Codes(fC15)).toContain("ADVERSE_C15_GREEN_POPULATION");

	// (g) a C15 RED case with NO actual discriminator.
	const fC15b = c20Fixture();
	c19EditJson(fC15b, "ADVERSE", "c15-negatives.report.json", (d) => {
		const res = d.results as Array<Record<string, unknown>>;
		res[5]!.failureCount = 0;
		res[5]!.sampleFailures = [];
	});
	expect(c20Codes(fC15b)).toContain("ADVERSE_C15_CASE_NO_DISCRIMINATOR");

	// (h) a C15 population of 20 (a case silently dropped).
	const fC15c = c20Fixture();
	c19EditJson(fC15c, "ADVERSE", "c15-negatives.report.json", (d) => {
		(d.results as unknown[]).pop();
	});
	expect(c20Codes(fC15c)).toContain("ADVERSE_C15_RESULT_POPULATION");

	// (i) a MISSING declared ADVERSE artifact.
	const fArt = c20Fixture();
	const cArt = c20Codes(fArt, (r) => {
		const phase = (r.phases as Record<string, unknown>[])[3]!;
		phase.artifacts = (phase.artifacts as { path: string }[]).filter(
			(a) => !a.path.endsWith("/summary.json"),
		);
	});
	expect(cArt).toContain("ARTIFACT_DECLARED_FILE_ABSENT");

	// (j) an artifact DIGEST mismatch (stale hash for changed bytes).
	const fDig = c20Fixture();
	const cDig = c20Codes(fDig, (r) => {
		const phase = (r.phases as Record<string, unknown>[])[3]!;
		(phase.artifacts as Array<Record<string, unknown>>)[0]!.sha256 = createSha("tampered");
	});
	expect(cDig).toContain("ARTIFACT_DIGEST_MISMATCH");

	// (k) a DUPLICATED ADVERSE command.
	const fCmdDup = c20Fixture();
	const cCmdDup = c20Codes(fCmdDup, (r) => {
		const phase = (r.phases as Record<string, unknown>[])[3]!;
		const cmds = phase.commands as unknown[];
		phase.commands = [...cmds, cmds[0]];
	});
	expect(cCmdDup).toContain("PHASE_COMMAND_POPULATION");

	// (l) a REORDERED ADVERSE command population (argv/semantic drift).
	const fCmdOrd = c20Fixture();
	const cCmdOrd = c20Codes(fCmdOrd, (r) => {
		const phase = (r.phases as Record<string, unknown>[])[3]!;
		const cmds = phase.commands as unknown[];
		phase.commands = [cmds[1], cmds[0], ...cmds.slice(2)];
	});
	expect(cCmdOrd).toContain("PHASE_COMMAND_ARGS");

	// (m) an ADVERSE command whose actual exit is NOT the per-command expected exit.
	const fExit = c20Fixture();
	const cExit = c20Codes(fExit, (r) => {
		const phase = (r.phases as Record<string, unknown>[])[3]!;
		(phase.commands as Array<Record<string, unknown>>)[8]!.exit = 0; // expected RED exit 1
	});
	expect(cExit).toContain("PHASE_COMMAND_EXIT");
});


test("IWAD01-C20-N9 a Q03/Q11 subclaim dropped from the coverage map is REFUSED, and a forged final PASS with a missing/failed phase is REFUSED", () => {
	// (a) DROP the newly bound Q03 resolver-seam case: the map still hashes and
	//     parses cleanly, yet the missing subclaim must refuse.
	const fDropQ03 = c20Fixture();
	c19EditJson(fDropQ03, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const rows = d.rows as Array<Record<string, unknown>>;
		const q03 = rows.find((r) => r.id === "Q03")!;
		(q03.cases as Array<Record<string, unknown>>).shift();
	});
	const dropQ03 = c20Codes(fDropQ03);
	expect(dropQ03.includes("Q_ROW_CASE_POPULATION") || dropQ03.includes("Q_CASE_MISSING")).toBe(true);

	// (b) DROP the newly bound Q11 owner-conferred-authority case.
	const fDropQ11 = c20Fixture();
	c19EditJson(fDropQ11, "CORRESPONDENCE_WITNESS", "q-coverage.json", (d) => {
		const rows = d.rows as Array<Record<string, unknown>>;
		const q11 = rows.find((r) => r.id === "Q11")!;
		(q11.cases as Array<Record<string, unknown>>).shift();
	});
	const dropQ11 = c20Codes(fDropQ11);
	expect(dropQ11.includes("Q_ROW_CASE_POPULATION") || dropQ11.includes("Q_CASE_MISSING")).toBe(true);

	// (c) a forged final PASS with a FAILED ADVERSE phase.
	const fFail = c20Fixture();
	const failCodes = c20Codes(fFail, (r) => {
		const phase = (r.phases as Record<string, unknown>[])[3]!;
		phase.status = "FAIL";
	});
	expect(failCodes).toContain("COMPOSED_AGGREGATION_NOT_PASS");

	// (d) a forged final PASS with the ADVERSE phase absent.
	const fAbsent = c20Fixture();
	const absentCodes = c20Codes(fAbsent, (r) => {
		r.phases = (r.phases as unknown[]).filter(
			(p) => (p as { phaseId: string }).phaseId !== "ADVERSE",
		);
	});
	expect(absentCodes).toContain("PHASE_MISSING");
});
