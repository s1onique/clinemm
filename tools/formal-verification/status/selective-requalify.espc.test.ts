/**
 * ACT-CLINEMM-CQ-06-C2-C2-C2-C2-C1-C1 — W3b selective ESPC composed-proof route.
 *
 * Focused executable discriminators for the ONE newly admitted route:
 *  - the executable roster grows 8 -> 9 with the ESPC composed-proof selector
 *  - the established live RED (unsupported ACT-local compiled artifact) becomes
 *    a supported route WITHOUT promoting an unknown to a pass
 *  - the first fresh candidate is admitted ONLY for the exact typed subject/scope
 *    with NO accepted index entry
 *  - the reserved composed argv is repository-owned and confined
 *  - a candidate that is not a valid composed receipt is refused, never published
 *
 * No proof execution: the real campaign runs in W4. All snapshots here are the
 * REAL committed snapshot layered with in-memory fixture overrides.
 */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	ESPC02_CANONICAL_SCOPE,
	ESPC02_COMPOSED_ENTRYPOINT,
	ESPC02_COMPOSED_REQUIRED_INPUTS,
	ESPC02_REQUIRED_PHASE_SCOPES,
	ESPC02_SUBJECT_ID,
	GATE_FLAKE_LOCK_PATH,
	buildRegistrations,
	type Registration,
} from "./registrations.ts";
import { deriveRouteAuthority } from "./proof-coverage.ts";
import {
	ESPC02_COMPOSED_ARGV_HEAD_TOKEN,
	ESPC02_COMPOSED_ARGV_OUTDIR_TOKEN,
	SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
	buildSelectivePlan,
	composedProofInvocationOutDir,
	executeSelectivePlan,
	resolveComposedProofArgv,
	spawnQualificationRunner,
	supportedRouteRoster,
	unsupportedClassReason,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";

const REPO_ROOT = resolve(import.meta.dir, "../../..");
const base = new GitSnapshot(REPO_ROOT, "HEAD");
const HEADER = base.commit as string;
const TREE = base.tree as string;

/**
 * POST-ACCEPTANCE baseline: the live committed index now carries a GENUINE
 * accepted ESPC entry, so the ESPC subject is CURRENT. The pre-acceptance RED
 * (absent baseline) is reproduced by removing ONLY the ESPC entry from the
 * EVALUATED index in memory — the committed index is read, never mutated.
 */
const ESPC_INDEX_OVERRIDE = (() => {
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (text === null) return {};
	const parsed = JSON.parse(text) as { schema: string; entries: Array<{ subjectId?: unknown }> };
	const kept = parsed.entries.filter((e) => e.subjectId !== ESPC02_SUBJECT_ID);
	return { replaceText: `${JSON.stringify({ schema: parsed.schema, entries: kept }, null, 2)}\n` };
})();

const preAcceptanceReport = evaluateStatus(
	new FixtureSnapshot(base, { [ACCEPTED_RECEIPT_INDEX_PATH]: ESPC_INDEX_OVERRIDE }),
	{ observer: SUPPRESSED_OBSERVER },
);
const acceptedReport = evaluateStatus(base, { observer: SUPPRESSED_OBSERVER });

const ENV_OK: EnvironmentPreflight = {
	ok: true,
	selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
	reasons: [],
};

function espcRegistration(): Registration {
	const reg = buildRegistrations().find((r) => r.subjectId === ESPC02_SUBJECT_ID);
	if (reg === undefined) throw new Error("ESPC registration absent");
	return reg;
}

test("W3b-01 the executable roster grows 8 -> 9 with the ESPC composed-proof selector (ACT-CQ-06-C3-C2: 9 -> 10 with the SDT-05 composed family; ACT-CQ-06-C3-C3-C2: 10 -> 11 with the SDT-02 composed family)", () => {
	const roster = supportedRouteRoster();
	// ACT-CLINEMM-CQ-06-C3-C2: the SAME shared composed dispatch admits the
	// SDT-05 family as a second composed-proof route; ACT-CLINEMM-CQ-06-C3-C3-C2
	// admits the SDT-02 family as the third; the ESPC route is conserved.
	expect(roster.length).toBe(11);
	const espc = roster.find((r) => r.subjectId === ESPC02_SUBJECT_ID);
	expect(espc).toBeDefined();
	expect(espc?.selectorKind).toBe("composed-proof");
	expect(espc?.selectorValue).toBe(ESPC02_SUBJECT_ID);
	expect(espc?.entrypoint).toBe(ESPC02_COMPOSED_ENTRYPOINT);
	// The argv SHAPE is repository-owned: only the two reserved tokens are dynamic.
	expect(espc?.argv).toEqual([
		"--ref",
		ESPC02_COMPOSED_ARGV_HEAD_TOKEN,
		"--out-dir",
		ESPC02_COMPOSED_ARGV_OUTDIR_TOKEN,
	]);
});

test("W3b-02 the derived route authority conserves the executable roster exactly", () => {
	const authority = deriveRouteAuthority();
	const roster = supportedRouteRoster();
	expect(authority.supported.length).toBe(roster.length);
	const espc = authority.supported.find((r) => r.subjectId === ESPC02_SUBJECT_ID);
	expect(espc?.selectorKind).toBe("composed-proof");
	expect(espc?.declaredScope).toBe(ESPC02_CANONICAL_SCOPE);
	expect([...(espc?.requiredPhases ?? [])].sort()).toEqual(
		[...ESPC02_REQUIRED_PHASE_SCOPES].sort(),
	);
	expect(espc?.proofInputs.length).toBe(ESPC02_COMPOSED_REQUIRED_INPUTS.length);
	// The three positive .dfy models are ownership edges of the ESPC scope.
	const models = (espc?.proofInputs ?? []).filter((i) => i.path.endsWith(".dfy"));
	expect(models.map((m) => m.role).sort()).toEqual([
		"dafny-model:f02",
		"dafny-model:f08",
		"dafny-model:parent",
	]);
});

test("W3b-03 the live baseline RED becomes a supported route (never a promoted pass)", () => {
	const espc = preAcceptanceReport.subjects.find((s) => s.subjectId === ESPC02_SUBJECT_ID);
	expect(espc?.applicability.status).toBe("UNKNOWN");
	// The legacy refusal is gone: the route is now supported.
	expect(unsupportedClassReason(espcRegistration())).toBeNull();
	const plan = buildSelectivePlan(preAcceptanceReport, { registrations: buildRegistrations() });
	const entry = plan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(entry?.supported).toBe(true);
	expect(entry?.supportedReason).toBeNull();
	expect(entry?.route?.selectorKind).toBe("composed-proof");
	// A dry run stays non-executing and does NOT claim qualification.
	expect(entry?.willExecute).toBe(false);
	expect(entry?.selectionAction).toBe("DIAGNOSE");
	expect(entry?.reasons.map((r) => r.code)).toContain("BLOCKED_DRY_RUN_ONLY");
});

test("W3b-04 explicit first fresh candidate is admitted for the exact subject only", () => {
	const plan = buildSelectivePlan(preAcceptanceReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const executable = plan.entries.filter((e) => e.willExecute);
	expect(executable.map((e) => e.subjectId)).toEqual([ESPC02_SUBJECT_ID]);
	const entry = executable[0];
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.reasons.map((r) => r.code)).toContain(
		"SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD",
	);
});

test("W3b-05 an accepted index entry for the subject removes the first-candidate admission", () => {
	// A malformed accepted index entry for ESPC must NEVER be treated as the
	// absent-baseline bootstrap: the admission requires the BARE not-indexed
	// refusal and nothing else.
	const indexText = `${JSON.stringify(
		{
			schema: ACCEPTED_RECEIPT_INDEX_SCHEMA,
			entries: [
				{
					acceptanceId: "ACC-ESPC-CONFLICT",
					subjectId: ESPC02_SUBJECT_ID,
					qualificationScope: ESPC02_CANONICAL_SCOPE,
					requestedScope: ESPC02_CANONICAL_SCOPE,
					receiptPath: `.factory/evidence/ACT-CLINEMM-SYNTHETIC-X/campaign/campaign-receipt.json`,
					receiptSha256: "f".repeat(64),
					requiredScopes: [...ESPC02_REQUIRED_PHASE_SCOPES],
					inputFingerprint: "0".repeat(64),
					acceptanceState: "ACCEPTED",
					acceptedByAct: "ACT-CLINEMM-SYNTHETIC",
					qualifiedSubjectCommit: HEADER,
					qualifiedSubjectTree: TREE,
				},
			],
		},
		null,
		2,
	)}\n`;
	const report = evaluateStatus(
		new FixtureSnapshot(base, { [ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: indexText } }),
		{ observer: SUPPRESSED_OBSERVER },
	);
	const plan = buildSelectivePlan(report, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const entry = plan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(entry?.willExecute).toBe(false);
	expect(entry?.selectionAction).toBe("DIAGNOSE");
});

test("W3b-06 the composed argv is fixed-shape, resolved and confined", () => {
	const outDir = composedProofInvocationOutDir(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT, HEADER);
	expect(outDir).toBe(
		`${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}`,
	);
	expect(resolveComposedProofArgv(HEADER, outDir)).toEqual([
		"--ref",
		HEADER,
		"--out-dir",
		outDir as string,
	]);
	// A non-resolved commit and an escaping destination are both refused.
	expect(resolveComposedProofArgv("HEAD", outDir)).toBeNull();
	expect(resolveComposedProofArgv(HEADER, "../outside")).toBeNull();
	expect(composedProofInvocationOutDir(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT, null)).toBeNull();
	// The runner refuses any argv that is not the exact allowlisted shape.
	const runner = spawnQualificationRunner({ repoRoot: REPO_ROOT });
	expect(() =>
		runner({
			subjectId: ESPC02_SUBJECT_ID,
			entrypoint: ESPC02_COMPOSED_ENTRYPOINT,
			argv: ["--ref", "not-a-commit", "--out-dir", outDir as string],
		}),
	).toThrow();
	expect(() =>
		runner({
			subjectId: ESPC02_SUBJECT_ID,
			entrypoint: ESPC02_COMPOSED_ENTRYPOINT,
			argv: ["--ref", HEADER, "--out-dir", ".factory/evidence/../escape"],
		}),
	).toThrow();
	expect(() =>
		runner({
			subjectId: ESPC02_SUBJECT_ID,
			entrypoint: ESPC02_COMPOSED_ENTRYPOINT,
			argv: ["--ref", HEADER, "--out-dir", "synthetic/elsewhere"],
		}),
	).toThrow();
});

test("W3b-07 a non-composed candidate receipt is refused and never published", () => {
	const plan = buildSelectivePlan(preAcceptanceReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const writes: string[] = [];
	const executed: string[] = [];
	const result = executeSelectivePlan(plan, {
		snapshot: base,
		registrations: buildRegistrations(),
		clock: () => "2026-12-24T00:00:00.000Z",
		evidenceRoot: SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		receiptPathFor: (_subjectId, token) =>
			`${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}/${token}.json`,
		runner: (invocation) => {
			executed.push(JSON.stringify(invocation.argv));
			return {
				exitStatus: 0,
				signal: null,
				timedOut: false,
				stdout: "",
				stderr: "",
				receiptText: JSON.stringify({
					schema: "ESPC02_COMPOSED_PROOF_RECEIPT",
					phases: [],
				}),
			};
		},
		writeFile: (p) => writes.push(p),
		readFileIfExists: () => null,
	});
	expect(executed.length).toBe(1);
	expect(result.invocationCount).toBe(1);
	const outcome = result.outcomes.find((o) => o.subjectId === ESPC02_SUBJECT_ID);
	expect(outcome?.invocation?.argv).toEqual([
		"--ref",
		HEADER,
		"--out-dir",
		`${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/invocation-${HEADER.slice(0, 12)}`,
	]);
	expect(outcome?.acceptance).toBe("REFUSED");
	expect(outcome?.published).toBe(false);
	expect(outcome?.acceptanceStage).toBe("NONE");
	expect(writes).toEqual([]);
});

test("W3b-08 an incomplete composed closure is refused as unsupported", () => {
	const reg = espcRegistration();
	const binding = reg.binding;
	if (binding === null || binding.kind !== "espc-composed-proof-receipt") {
		throw new Error("unexpected ESPC binding kind");
	}
	const trimmed: Registration = {
		...reg,
		binding: { ...binding, requiredInputs: binding.requiredInputs.slice(0, 2) },
	};
	const reason = unsupportedClassReason(trimmed);
	expect(reason?.code).toBe("UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE");
	// A trimmed closure must also leave the executable roster.
	expect(
		supportedRouteRoster([trimmed]).some((r) => r.subjectId === ESPC02_SUBJECT_ID),
	).toBe(false);
});

test("W3b-09 the committed accepted ESPC entry yields CURRENT and is reused", () => {
	const espc = acceptedReport.subjects.find((s) => s.subjectId === ESPC02_SUBJECT_ID);
	expect(espc?.applicability.status).toBe("CURRENT");
	expect(espc?.applicability.scope).toBe(ESPC02_CANONICAL_SCOPE);
	expect(espc?.sourceFreshness.status).toBe("MATCHED");
	expect(espc?.sourceFreshness.completeness).toBe("COMPLETE_WHOLE_FILE");
	expect(espc?.sourceFreshness.changed).toEqual([]);
	expect(espc?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(espc?.action.class).toBe("REUSE");
	const plan = buildSelectivePlan(acceptedReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const entry = plan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(entry?.selectionAction).toBe("REUSE");
	expect(entry?.willExecute).toBe(false);
});

