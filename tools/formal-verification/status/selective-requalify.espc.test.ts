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
	loadAcceptedReceiptIndex,
} from "./freshness-status.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	ESPC02_CANONICAL_SCOPE,
	ESPC02_COMPOSED_ENTRYPOINT,
	ESPC02_COMPOSED_REQUIRED_INPUTS,
	ESPC02_PREDECESSOR_RECEIPT_PATH,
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
	SELECTIVE_ALLOWED_EVIDENCE_ROOTS,
	SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
	SELECTIVE_ESPC_HISTORICAL_EVIDENCE_ROOT,
	buildSelectivePlan,
	composedProofInvocationOutDir,
	evidenceDirectoryReason,
	evidenceRootForDirectory,
	executeSelectivePlan,
	receiptDestinationReason,
	resolveComposedProofArgv,
	spawnQualificationRunner,
	supportedRouteRoster,
	unsupportedClassReason,
	type EnvironmentPreflight,
} from "./selective-requalify.ts";
// ACT-CLINEMM-ESPC-03-C1-C14 — W2: the C14 execution owner identity and the
// conserved historical one.
import {
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID,
} from "../verification/espc02.composed.campaign.ts";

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
	// ACT-CLINEMM-ESPC-03-C1-C14 — W2: this test performs a full status
	// evaluation inside the test body; the measured closure (564 entries) and
	// artifact set (27) make that exceed bun's 5 s default. The assertion is
	// unchanged; only the budget is explicit.
}, 60_000);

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

test("W3b-09 the HISTORICAL accepted ESPC entry is no longer CURRENT under the C14 rebinding and is never reused", () => {
	// ACT-CLINEMM-ESPC-03-C1-C14 — W2: the committed index entry selects the
	// HISTORICAL C1-C1 receipt. That receipt was executed under the PREVIOUS
	// execution owner act and the previous source closure, so under this act's
	// execution identity and the expanded measured closure it is genuinely
	// refused (diagnostic only). It is never CURRENT, never reused and never
	// promoted; a fresh accepted receipt is required.
	const espc = acceptedReport.subjects.find((s) => s.subjectId === ESPC02_SUBJECT_ID);
	expect(espc?.applicability.status).toBe("UNKNOWN");
	expect(espc?.applicability.status).not.toBe("CURRENT");
	expect(espc?.baseline.selection.source).toBe("REFUSED");
	const codes = (espc?.applicability.reasons ?? []).map((r) => r.code);
	expect(codes).toContain("ESPC_EXECUTION_OWNER_ACT_MISMATCH");
	expect(codes).toContain("ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE");
	expect(espc?.action.class).toBe("ACQUIRE_EVIDENCE");
	// ACT-CLINEMM-ESPC-03-C1-C14 — W3: the historical row stays REFUSED and is
	// never reused or promoted, but its refusal is now UNDERSTOOD as the
	// SUPERSEDED predecessor: with the AUTHORITATIVE evaluated committed index
	// (the exact context the CLI supplies) the route admits ONE fresh superseding
	// execution for the ACTUAL committed subject.
	const plan = buildSelectivePlan(acceptedReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: loadAcceptedReceiptIndex(base),
	});
	const entry = plan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(entry?.supported).toBe(true);
	expect(entry?.selectionAction).toBe("RUN_CANDIDATE");
	expect(entry?.willExecute).toBe(true);
	const planCodes = (entry?.reasons ?? []).map((r) => r.code);
	expect(planCodes).toContain("SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD");
	expect(planCodes).not.toContain("SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD");

	// NEGATIVE: without the AUTHORITATIVE index context the SAME refusal is NOT
	// understood. No caller-supplied identity can substitute for the committed
	// index, so the execution admission refuses.
	const noContext = buildSelectivePlan(acceptedReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
	});
	const noContextEntry = noContext.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(noContextEntry?.selectionAction).toBe("DIAGNOSE");
	expect(noContextEntry?.willExecute).toBe(false);
	expect((noContextEntry?.reasons ?? []).map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);
});

test("W3b-11 ACT-CLINEMM-ESPC-03-C1-C14 — the ESPC supersession admission is bound to the audited incumbent tuple (adversarial index control)", () => {
	// NEGATIVE: the supersession admission reads the incumbent identity ONLY from
	// the AUTHORITATIVE evaluated committed index and compares it against the
	// audited tuple. A tampered receipt digest in that index must therefore NOT
	// be understood, and the historical receipt is never promoted in any case.
	const text = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	if (text === null) throw new Error("committed accepted-receipt index absent");
	const parsed = JSON.parse(text) as {
		schema: string;
		entries: Array<{ subjectId?: unknown }>;
	};
	const tampered = {
		schema: parsed.schema,
		entries: parsed.entries.map((e) =>
			e.subjectId === ESPC02_SUBJECT_ID
				? { ...(e as Record<string, unknown>), receiptSha256: "0".repeat(64) }
				: e,
		),
	};
	const snapshot = new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: `${JSON.stringify(tampered, null, 2)}\n` },
	});
	const report = evaluateStatus(snapshot, { observer: SUPPRESSED_OBSERVER });
	const plan = buildSelectivePlan(report, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: loadAcceptedReceiptIndex(snapshot),
	});
	const entry = plan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(entry?.selectionAction).toBe("DIAGNOSE");
	expect(entry?.willExecute).toBe(false);
	expect((entry?.reasons ?? []).map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);
	// The historical acceptance never becomes CURRENT.
	expect(
		report.subjects.find((s) => s.subjectId === ESPC02_SUBJECT_ID)?.applicability.status,
	).not.toBe("CURRENT");
}, 60_000);

test("W3b-10 ACT-CLINEMM-ESPC-03-C1-C14 — the C14 owner/destination pair is the exact admitted ESPC identity (positive and negative)", () => {
	// POSITIVE: the C14 ACT owns the execution and its own root is the ESPC
	// destination; the real confinement path admits it.
	expect(ESPC02_EXECUTION_OWNER_ACT_ID).toBe(
		"ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01",
	);
	expect(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT).toBe(
		".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01",
	);
	const c14Dir = resolve(REPO_ROOT, SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT);
	expect(evidenceDirectoryReason(REPO_ROOT, c14Dir)).toBeNull();
	expect(evidenceRootForDirectory(REPO_ROOT, c14Dir)).toBe(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT);
	expect(
		receiptDestinationReason(
			`${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`,
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		),
	).toBeNull();

	// NEGATIVE (wrong owner): the historical execution owner is CONSERVED but is
	// never the executing act, and the registration binds the C14 act only.
	expect(ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID).not.toBe(ESPC02_EXECUTION_OWNER_ACT_ID);
	const binding = espcRegistration().binding;
	if (binding === null || binding.kind !== "espc-composed-proof-receipt") {
		throw new Error("unexpected ESPC binding kind");
	}
	expect(binding.executionOwnerAct).toBe(ESPC02_EXECUTION_OWNER_ACT_ID);
	expect(binding.executionOwnerAct).not.toBe(ESPC02_PREDECESSOR_EXECUTION_OWNER_ACT_ID);

	// NEGATIVE (old historical root as a C14 destination): it is not an admitted
	// destination, resolves to no confining root, and the predecessor receipt
	// path is therefore never inside the C14 root.
	expect([...SELECTIVE_ALLOWED_EVIDENCE_ROOTS]).not.toContain(
		SELECTIVE_ESPC_HISTORICAL_EVIDENCE_ROOT,
	);
	const historicalDir = resolve(REPO_ROOT, SELECTIVE_ESPC_HISTORICAL_EVIDENCE_ROOT);
	expect(evidenceDirectoryReason(REPO_ROOT, historicalDir)).not.toBeNull();
	expect(evidenceRootForDirectory(REPO_ROOT, historicalDir)).toBeNull();
	expect(
		ESPC02_PREDECESSOR_RECEIPT_PATH.startsWith(`${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/`),
	).toBe(false);

	// NEGATIVE (sibling / arbitrary / traversal / root-itself): every one is a
	// typed refusal through the real confinement function.
	for (const dir of [
		resolve(REPO_ROOT, `${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/../ACT-CLINEMM-ESPC-03-C1-C13-OTHER`),
		resolve(REPO_ROOT, ".factory/evidence/ACT-CLINEMM-ARBITRARY"),
		resolve(REPO_ROOT, ".factory/evidence"),
		resolve(REPO_ROOT, `${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/../..`),
	]) {
		expect(evidenceDirectoryReason(REPO_ROOT, dir)).not.toBeNull();
	}
	// A forged receipt path — historical root, traversal escape, or the root
	// itself — is refused even though the repository contains it.
	expect(
		receiptDestinationReason(
			`${SELECTIVE_ESPC_HISTORICAL_EVIDENCE_ROOT}/campaign/campaign-receipt.json`,
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		),
	).not.toBeNull();
	expect(
		receiptDestinationReason(
			".factory/evidence/../escape/receipt.json",
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		),
	).not.toBeNull();
	expect(
		receiptDestinationReason(
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		),
	).not.toBeNull();
});

