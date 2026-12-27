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
	SUPPRESSED_OBSERVER,
	composedEvidenceView,
	composedProvenance,
	evaluateStatus,
	GitSnapshot,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	IWAD01_CANONICAL_SCOPE,
	IWAD01_COMPOSED_ENTRYPOINT,
	IWAD01_COMPOSED_REQUIRED_INPUTS,
	IWAD01_REQUIRED_PHASE_SCOPES_REGISTERED,
	IWAD01_SUBJECT_ID,
	SDT02_SUBJECT_ID,
	SDT05_SUBJECT_ID,
	buildRegistrations,
	type Registration,
} from "./registrations.ts";
import {
	COMPOSED_PROOF_FAMILY_ADAPTERS,
	composedProofClosureMatches,
	composedProofFamilyFor,
	isComposedProofBindingKind,
} from "./composed-proof-family.ts";
import {
	buildSelectivePlan,
	composedTransportEnvFor,
	supportedRouteRoster,
	unsupportedClassReason,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";
import {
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
	IWAD01_FINAL_PHASE_ID,
	IWAD01_MODEL_EXPECTATIONS,
	IWAD01_TRANSPORT_EVIDENCE_ROOT,
	IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ENV,
	aggregateIwad01ComposedQualification,
	parseIwad01CampaignArgs,
	resolveIwad01CampaignIdentity,
	resolveIwad01ConfinedOutputDir,
	type Iwad01PhaseResult,
} from "../verification/iwad01.composed.campaign.ts";
import { parseIwad01ComposedReceipt } from "./iwad01.composed.receipt.ts";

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
	const reg = buildRegistrations().find((r) => r.subjectId === IWAD01_SUBJECT_ID);
	if (reg === undefined) throw new Error("IWAD-01 registration absent");
	return reg;
}

/** Synthetic invocation root (NOT canonical evidence) strictly inside the root. */
const SYNTH_INVOCATION_ROOT = `${IWAD01_TRANSPORT_EVIDENCE_ROOT}/w3/SYNTHETIC-ADMISSION-FIXTURE-NOT-EVIDENCE`;

interface SynthArtifacts {
	readonly evidence: { readText(p: string): string | null; sha256(p: string): string | null };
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
		add(`${spec.tag}.verify.log`, `Dafny program verifier finished with ${spec.verified} verified, 0 errors\n`);
		add(`${spec.tag}.audit.log`, "Dafny auditor completed with 0 findings\n");
		models[spec.tag] = { model: spec.modelRel, verified: spec.verified, errors: 0, auditFindings: 0 };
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
	resolveTree: (commit: string) => (commit === HEAD ? (base.tree as string) : provenance.resolveTree(commit)),
	readBlobSha256: (commit: string, path: string) => {
		const s = provenance.readBlobSha256(commit, path);
		if (s !== null) return s;
		try {
			return createHash("sha256").update(readFileSync(join(REPO_ROOT, path))).digest("hex");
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

function closureFingerprint(entries: readonly { path: string; sha256: string }[]): string {
	return createSha(
		entries
			.map((e) => `${e.path}\0${e.sha256}\n`)
			.sort()
			.join(""),
	);
}

/** A SYNTHETIC first-phase-only IWAD receipt (honest INCOMPLETE candidate). */
function syntheticIwadReceipt(artifacts: SynthArtifacts): Record<string, unknown> {
	const commands = IWAD01_MODEL_EXPECTATIONS.flatMap((spec) => [
		{ argv: ["dafny", "verify", spec.modelRel], exit: 0, cwd: REPO_ROOT, timedOut: false, spawnFailed: false },
		{ argv: ["dafny", "audit", spec.modelRel], exit: 0, cwd: REPO_ROOT, timedOut: false, spawnFailed: false },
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
		...IWAD01_COMPOSED_PHASE_ROSTER.filter((id) => id !== "MODEL_VERIFY_AUDIT").map((id) => ({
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
			runner: "tools/formal-verification/verification/iwad01.composed.campaign.ts",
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
			dafny: { name: "dafny", path: "/nix/store/x/bin/dafny", realPath: "/nix/store/x/bin/dafny", version: "4.11.0" },
			bun: { name: "bun", path: "/bun", realPath: "/bun", version: "1.4.4" },
			bunRuntimeVersion: "1.4.4",
			flakeLockSha256: "28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8",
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
	const regs = buildRegistrations().filter((r) => r.subjectId === IWAD01_SUBJECT_ID);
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
	expect(binding.executionOwnerAct).toBe(IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID);
	expect(binding.confinedEvidenceRoot).toBe(IWAD01_TRANSPORT_EVIDENCE_ROOT);
	expect(binding.requiredPhases).toEqual([...IWAD01_COMPOSED_PHASE_ROSTER]);
	expect(binding.finalPhaseId).toBe(IWAD01_FINAL_PHASE_ID);
	expect([...binding.requiredScopes].sort()).toEqual([...IWAD01_REQUIRED_PHASE_SCOPES_REGISTERED].sort());
	// The complete whole-file closure is bound (not a three-file approximation).
	expect(binding.requiredInputs.length).toBe(IWAD01_COMPOSED_SOURCE_INPUTS.length);
	expect(binding.requiredInputs.length).toBe(IWAD01_COMPOSED_REQUIRED_INPUTS.length);
	expect(new Set(binding.requiredInputs.map((i) => i.path)).size).toBe(binding.requiredInputs.length);
	expect(binding.requiredInputs.some((i) => i.path.endsWith("iwad01c6.initial-allocation-correspondence.dfy"))).toBe(true);
	expect(binding.requiredInputs.some((i) => i.path.endsWith("iwad01c7.commit-identity-binding.dfy"))).toBe(true);
	// The closed adapter set holds FOUR unique registered discriminator/subject pairs.
	expect(COMPOSED_PROOF_FAMILY_ADAPTERS.length).toBe(4);
	expect(new Set(COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.bindingKind)).size).toBe(4);
	expect(new Set(COMPOSED_PROOF_FAMILY_ADAPTERS.map((a) => a.subjectId)).size).toBe(4);
	expect(composedProofFamilyFor(IWAD01_COMPOSED_BINDING_KIND)?.subjectId).toBe(IWAD01_SUBJECT_ID);
	expect(composedProofFamilyFor("not-a-composed-family")).toBeNull();
	// The fixed native route shape (`--ref <40hex> --out-dir <confined subdir>`).
	const roster = supportedRouteRoster();
	const iwad = roster.filter((r) => r.subjectId === IWAD01_SUBJECT_ID);
	expect(iwad.length).toBe(1);
	expect(iwad[0]?.selectorKind).toBe("composed-proof");
	expect(iwad[0]?.entrypoint).toBe(IWAD01_COMPOSED_ENTRYPOINT);
	expect(iwad[0]?.argv).toEqual(["--ref", "<resolved-qualifying-head>", "--out-dir", "<act-invocation-dir>"]);
	// The transport env pair is the ONE authorized fresh identity of THIS act.
	const env = composedTransportEnvFor(IWAD01_COMPOSED_BINDING_KIND);
	expect(env[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]).toBe(IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID);
	expect(env[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]).toBe(IWAD01_TRANSPORT_EVIDENCE_ROOT);
	expect(resolveIwad01CampaignIdentity(env).ok).toBe(true);
	expect(composedTransportEnvFor("unknown-kind")).toEqual({});
});

test(
	"IWAD01-A2 explicit selection of the genuinely unindexed IWAD subject is admitted as RUN_CANDIDATE on the native route",
	() => {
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
	},
	120_000,
);

test("IWAD01-A3 wrong discriminator / foreign subject or scope / wrong owner or root / incomplete phase or input closure is REFUSED", () => {
	const reg = iwadRegistration();
	const binding = reg.binding as NonNullable<Registration["binding"]>;
	if (binding.kind !== IWAD01_COMPOSED_BINDING_KIND) throw new Error("unexpected binding");
	const view = binding as unknown as Parameters<typeof composedProofClosureMatches>[1];
	expect(composedProofClosureMatches(reg, { ...view, kind: "unknown-composed-kind" })).toBe(false);
	expect(composedProofClosureMatches(reg, { ...view, subjectId: "iwad01.foreign-subject" })).toBe(false);
	expect(composedProofClosureMatches(reg, { ...view, qualificationScope: "FOREIGN_SCOPE" })).toBe(false);
	expect(composedProofClosureMatches(reg, { ...view, executionOwnerAct: "ACT-FOREIGN-OWNER" })).toBe(false);
	expect(composedProofClosureMatches(reg, { ...view, confinedEvidenceRoot: "/tmp/foreign-root" })).toBe(false);
	expect(
		composedProofClosureMatches(reg, { ...view, requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER].slice(0, 3) }),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, {
			...view,
			requiredPhases: ["MODEL_VERIFY_AUDIT", ...IWAD01_COMPOSED_PHASE_ROSTER],
		}),
	).toBe(false);
	expect(
		composedProofClosureMatches(reg, { ...view, requiredPhases: [...IWAD01_COMPOSED_PHASE_ROSTER].reverse() }),
	).toBe(false);
	expect(composedProofClosureMatches(reg, { ...view, requiredScopes: ["MODEL_VERIFY_AUDIT"] })).toBe(false);
	expect(
		composedProofClosureMatches(reg, { ...view, requiredInputs: binding.requiredInputs.slice(0, 3) }),
	).toBe(false);
	const artifacts = syntheticPhaseOneArtifacts();
	const receipt = syntheticIwadReceipt(artifacts);
	const refused = parseReceipt({ ...receipt, bindingKind: "sdt02-composed-proof-receipt" }, artifacts.evidence);
	expect(refused.acceptanceValid).toBe(false);
	expect(refused.acceptanceReasons.map((r) => r.code)).toContain("RECEIPT_BINDING_KIND_MISMATCH");
	const foreign = parseReceipt(
		{ ...receipt, subject: { id: "iwad01.foreign-subject", scope: IWAD01_COMPOSED_SCOPE } },
		artifacts.evidence,
	);
	expect(foreign.acceptanceValid).toBe(false);
	expect(foreign.acceptanceReasons.map((r) => r.code)).toContain("RECEIPT_SUBJECT_ID_MISMATCH");
	expect(
		parseIwad01ComposedReceipt("{not-json", { evidence: artifacts.evidence, provenance: fixtureProvenance }).parseError,
	).toBe("RECEIPT_MALFORMED_JSON");
});

test("IWAD01-A4 foreign / outside / historical output root and invalid argv or commit identity are REFUSED", () => {
	const root = IWAD01_TRANSPORT_EVIDENCE_ROOT;
	// Sibling / ancestor / historical roots never admit a fresh IWAD write.
	expect(resolveIwad01ConfinedOutputDir(REPO_ROOT, ".factory/evidence/OTHER-ACT/invocation-aaaa", root).ok).toBe(false);
	expect(resolveIwad01ConfinedOutputDir(REPO_ROOT, ".factory/evidence", root).ok).toBe(false);
	expect(
		resolveIwad01ConfinedOutputDir(
			REPO_ROOT,
			".factory/evidence/ACT-CLINEMM-IWAD-01-C16-NATIVE-CANONICAL-CQ-EXECUTION-AND-SOURCE-CLOSURE-01/w0",
			root,
		).ok,
	).toBe(false);
	expect(resolveIwad01ConfinedOutputDir(REPO_ROOT, `${root}/../escape`, root).ok).toBe(false);
	expect(resolveIwad01ConfinedOutputDir(REPO_ROOT, `/tmp/abs-iwad-out`, root).ok).toBe(false);
	expect(resolveIwad01ConfinedOutputDir(REPO_ROOT, root, root).ok).toBe(false);
	// Fixed argv shape only: no general phase-selection flags, no short ref.
	expect(parseIwad01CampaignArgs(["--ref", "abcdef", "--out-dir", `${root}/x`]).ok).toBe(false);
	expect(parseIwad01CampaignArgs(["--ref", HEAD, "--out-dir", `${root}/x`, "--phase", "ADVERSE"]).ok).toBe(false);
	expect(parseIwad01CampaignArgs(["--ref", HEAD]).ok).toBe(false);
	expect(parseIwad01CampaignArgs(["--ref", HEAD, "--out-dir", `${root}/x`]).ok).toBe(true);
	// The identity pair is exact: a foreign owner/root is never authorized.
	expect(
		resolveIwad01CampaignIdentity({
			[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]: "ACT-FOREIGN-OWNER",
			[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]: root,
		}).ok,
	).toBe(false);
	expect(
		resolveIwad01CampaignIdentity({
			[IWAD01_TRANSPORT_EXECUTION_OWNER_ENV]: IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
			[IWAD01_TRANSPORT_EVIDENCE_ROOT_ENV]: ".factory/evidence/ACT-CLINEMM-IWAD-01-C16-NATIVE-CANONICAL-CQ-EXECUTION-AND-SOURCE-CLOSURE-01",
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
				argv: ["--ref", HEAD, "--out-dir", ".factory/evidence/OTHER-ACT/invocation-aaaa"],
			},
		},
		artifacts.evidence,
	);
	expect(escaped.acceptanceValid).toBe(false);
	expect(escaped.acceptanceReasons.map((r) => r.code)).toContain("RECEIPT_INVOCATION_ROOT_NOT_CONFINED");
	// A malformed commit identity is refused.
	const badCommit = parseReceipt(
		{ ...receipt, qualifyingSubject: { ...(receipt.qualifyingSubject as Record<string, unknown>), head: "not-a-sha" } },
		artifacts.evidence,
	);
	expect(badCommit.acceptanceValid).toBe(false);
	expect(badCommit.acceptanceReasons.map((r) => r.code)).toContain("RECEIPT_EXECUTION_COMMIT_MALFORMED");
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
	expect(Object.keys(parsed.recordedInputs).length).toBe(IWAD01_COMPOSED_SOURCE_INPUTS.length);
	// NOT accepted: the deferred phases never executed and the final is INCOMPLETE.
	expect(parsed.acceptanceValid).toBe(false);
	const codes = parsed.acceptanceReasons.map((r) => r.code);
	expect(codes).toContain("COMPOSED_AGGREGATION_NOT_PASS");
	expect(codes).toContain("FINAL_VERDICT_NOT_PASS");
	expect(codes).toContain("RECEIPT_VERDICT_NOT_COMPOSED_PASS");
	// No artifact/command/provenance reason: the refusal is exactly incompleteness.
	expect(
		codes.some((c) => c.startsWith("ARTIFACT_") || c.startsWith("VERIFY_") || c.startsWith("PHASE_COMMAND_")),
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
	expect(forged.acceptanceReasons.map((r) => r.detail)).toContain("PHASE_NOT_PASS:ORACLE_GENERATION:NOT_EXECUTED");
	// An absent declared phase is refused (never silently dropped).
	const absentPhase = parseReceipt(
		{
			...receipt,
			phases: (receipt.phases as unknown[]).filter((p) => (p as { phaseId: string }).phaseId !== "ADVERSE"),
		},
		artifacts.evidence,
	);
	expect(absentPhase.acceptanceValid).toBe(false);
	expect(absentPhase.acceptanceReasons.map((r) => r.code)).toContain("PHASE_MISSING");
	// A digest mismatch against the ACTUAL artifact bytes is refused.
	const tampered = parseReceipt(receipt, {
		readText: artifacts.evidence.readText,
		sha256: (p: string) => (p.includes("c6.verify.log") ? createSha("tampered") : artifacts.evidence.sha256(p)),
	});
	expect(tampered.acceptanceValid).toBe(false);
	expect(tampered.acceptanceReasons.map((r) => r.code)).toContain("ARTIFACT_DIGEST_MISMATCH");
	// A semantically invalid verify log is refused even with a REBOUND digest.
	const fakeLog = "Dafny program verifier finished with 53 verified, 0 errors\n";
	const rebound = parseReceipt(
		{
			...receipt,
			phases: (receipt.phases as unknown[]).map((p) =>
				(p as { phaseId: string }).phaseId === "MODEL_VERIFY_AUDIT"
					? {
							...(p as Record<string, unknown>),
							artifacts: (p as { artifacts: { path: string; sha256: string }[] }).artifacts.map((a) =>
								a.path.includes("c6.verify.log") ? { ...a, sha256: createSha(fakeLog) } : a,
							),
						}
					: p,
			),
		},
		{
			readText: (p: string) => (p.includes("c6.verify.log") ? fakeLog : artifacts.evidence.readText(p)),
			sha256: (p: string) => (p.includes("c6.verify.log") ? createSha(fakeLog) : artifacts.evidence.sha256(p)),
		},
	);
	expect(rebound.acceptanceValid).toBe(false);
	expect(rebound.acceptanceReasons.map((r) => r.code)).toContain("VERIFY_COUNT_MISMATCH");
	// A phase claiming NOT_EXECUTED while carrying commands is refused.
	const fakeDeferred = parseReceipt(
		{
			...receipt,
			phases: (receipt.phases as unknown[]).map((p) =>
				(p as { phaseId: string }).phaseId === "ADVERSE"
					? { ...(p as Record<string, unknown>), commands: [{ argv: ["x"], exit: 1 }] }
					: p,
			),
		},
		artifacts.evidence,
	);
	expect(fakeDeferred.acceptanceValid).toBe(false);
	expect(fakeDeferred.acceptanceReasons.map((r) => r.code)).toContain("PHASE_NOT_EXECUTED_WITH_EVIDENCE");
});

test("IWAD01-A7 the three incumbent composed families remain supported and unchanged; every historical index entry is preserved", () => {
	const regs = buildRegistrations();
	for (const id of [ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID, SDT02_SUBJECT_ID]) {
		const reg = regs.find((r) => r.subjectId === id);
		expect(reg).toBeDefined();
		expect(unsupportedClassReason(reg as Registration)).toBeNull();
	}
	const roster = supportedRouteRoster();
	for (const id of [ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID, SDT02_SUBJECT_ID, IWAD01_SUBJECT_ID]) {
		expect(roster.filter((r) => r.subjectId === id).length).toBe(1);
	}
	expect(composedProofFamilyFor("espc-composed-proof-receipt")?.subjectId).toBe(ESPC02_SUBJECT_ID);
	expect(composedProofFamilyFor("sdt05-composed-proof-receipt")?.subjectId).toBe(SDT05_SUBJECT_ID);
	expect(composedProofFamilyFor("sdt02-composed-proof-receipt")?.subjectId).toBe(SDT02_SUBJECT_ID);
	// The committed accepted index is byte-identical and holds NO IWAD row.
	const indexText = base.readText(ACCEPTED_RECEIPT_INDEX_PATH) as string;
	expect(indexText.includes(IWAD01_SUBJECT_ID)).toBe(false);
	const parsed = JSON.parse(indexText) as { entries: Array<Record<string, unknown>> };
	expect(parsed.entries.length).toBeGreaterThan(0);
	for (const id of [ESPC02_SUBJECT_ID, SDT05_SUBJECT_ID, SDT02_SUBJECT_ID]) {
		expect(parsed.entries.some((e) => e.subjectId === id)).toBe(true);
	}
});
