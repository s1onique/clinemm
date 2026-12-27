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
import { composedProofFamilyFor } from "./composed-proof-family.ts";
import { ESPC02_COMPOSED_BINDING_KIND } from "./espc02.composed.receipt.ts";
import { deriveRouteAuthority } from "./proof-coverage.ts";
import {
	ESPC02_COMPOSED_ARGV_HEAD_TOKEN,
	ESPC02_COMPOSED_ARGV_OUTDIR_TOKEN,
	SELECTIVE_ALLOWED_EVIDENCE_ROOTS,
	SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
	SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT,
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
	ESPC02_C14_EXECUTION_OWNER_ACT_ID,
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

/**
 * ACT-CLINEMM-ESPC-03-C1-C14-C1 — W1: the two DISTINCT accepted-index contexts.
 *
 * After the C14 publication the LIVE committed index carries a genuine ACCEPTED
 * ESPC row (the C14 receipt), so it is NOT the historical predecessor row. The
 * released W3b-09/W3b-11 treated the live index as if it were the historical
 * one. The historical predecessor row is now read from the IMMUTABLE committed
 * index blob of the frozen C14 qualifying subject and substituted, in memory,
 * over the real committed snapshot — ONLY the ESPC subject row is replaced, so
 * every unrelated LIVE index entry is preserved. No index byte is written.
 */
const QUALIFYING_HEAD = "2f8630b0ae9c13f5810eaee50cbb971b7cf591a6";
const HISTORICAL_ACCEPTANCE_ID =
	"ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b";
const HISTORICAL_RECEIPT_SHA256 =
	"43b88ba844edf2837c5035ec7a3ddc1a2439a1311914200007790d262d6825c3";
const HISTORICAL_FINGERPRINT =
	"5a637fddd67e34bb2e0b6389393062af54552bb806f72f49f7d2fc595522d49c";
const HISTORICAL_QUALIFYING_COMMIT = "fc57a85f61df3d42b9bda6775b36f0f6a1ba1427";
const HISTORICAL_QUALIFYING_TREE = "d267d628acf69829dd6f21862d95fbbe4bbeb91f";

const CURRENT_ACCEPTANCE_ID =
	"ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24";
const CURRENT_RECEIPT_SHA256 =
	"d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443";
const CURRENT_FINGERPRINT =
	"b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582";
const CURRENT_RECEIPT_PATH =
	".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01/invocation-2f8630b0ae9c/campaign-receipt.json";
/** The C14 final commit — the UNCHANGED historical subject of that acceptance. */
const C14_FINAL_COMMIT = "c18433a486c63ff53d06033701f1a86634f9d3dc";

type AcceptedIndexDocument = {
	schema: string;
	entries: Array<Record<string, unknown>>;
};

const CURRENT_INDEX_TEXT = base.readText(ACCEPTED_RECEIPT_INDEX_PATH);
if (CURRENT_INDEX_TEXT === null) {
	throw new Error("committed accepted-receipt index absent");
}
const CURRENT_INDEX = JSON.parse(CURRENT_INDEX_TEXT) as AcceptedIndexDocument;
const CURRENT_ESPC_ROW = CURRENT_INDEX.entries.find(
	(e) => e.subjectId === ESPC02_SUBJECT_ID,
) as Record<string, unknown>;

/** The historical predecessor row, read from the immutable qualifying tree. */
const HISTORICAL_ROW = (() => {
	const proc = Bun.spawnSync(
		["git", "show", `${QUALIFYING_HEAD}:${ACCEPTED_RECEIPT_INDEX_PATH}`],
		{ cwd: REPO_ROOT },
	);
	if (proc.exitCode !== 0) {
		throw new Error("historical accepted-receipt index blob unreadable");
	}
	const doc = JSON.parse(new TextDecoder().decode(proc.stdout)) as AcceptedIndexDocument;
	const row = doc.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	if (row === undefined) throw new Error("historical ESPC row absent from qualifying tree");
	return row;
})();

/** Evaluate the real committed snapshot with ONLY the ESPC index row replaced. */
function fixtureSnapshotWithEspcRow(row: Record<string, unknown>): FixtureSnapshot {
	const entries = CURRENT_INDEX.entries.map((e) =>
		e.subjectId === ESPC02_SUBJECT_ID ? row : e,
	);
	const replaceText = `${JSON.stringify({ schema: CURRENT_INDEX.schema, entries }, null, 2)}\n`;
	return new FixtureSnapshot(base, {
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText },
	});
}

const HISTORICAL_SNAPSHOT = fixtureSnapshotWithEspcRow(HISTORICAL_ROW);
const historicalReport = evaluateStatus(HISTORICAL_SNAPSHOT, {
	observer: SUPPRESSED_OBSERVER,
});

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
	// ACT-CLINEMM-IWAD-01-C17: 11 -> 12 with the IWAD-01 composed family.
	expect(roster.length).toBe(12);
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

test("W3b-09 the HISTORICAL predecessor row is UNKNOWN/REFUSED under the C14 rebinding and is never reused", () => {
	// ACT-CLINEMM-ESPC-03-C1-C14-C1 — W1: this case now evaluates the REAL
	// HISTORICAL predecessor row (substituted in memory over the committed
	// snapshot from the immutable qualifying tree), not the LIVE post-publication
	// C14 row. The released case asserted UNKNOWN against the live CURRENT row and
	// asserted the obsolete owner-mismatch APPLICABILITY code; the exact
	// baseline-selection contract is what the supersession admission consumes.
	expect(HISTORICAL_ROW.acceptanceId).toBe(HISTORICAL_ACCEPTANCE_ID);
	expect(HISTORICAL_ROW.receiptSha256).toBe(HISTORICAL_RECEIPT_SHA256);
	expect(HISTORICAL_ROW.inputFingerprint).toBe(HISTORICAL_FINGERPRINT);
	expect(HISTORICAL_ROW.qualificationScope).toBe(ESPC02_CANONICAL_SCOPE);
	expect(HISTORICAL_ROW.requestedScope).toBe(ESPC02_CANONICAL_SCOPE);
	expect(HISTORICAL_ROW.qualifiedSubjectCommit).toBe(HISTORICAL_QUALIFYING_COMMIT);
	expect(HISTORICAL_ROW.qualifiedSubjectTree).toBe(HISTORICAL_QUALIFYING_TREE);
	// The LIVE committed index row is a DIFFERENT, accepted C14 acceptance.
	expect(CURRENT_ESPC_ROW.acceptanceId).not.toBe(HISTORICAL_ACCEPTANCE_ID);

	const espc = historicalReport.subjects.find((s) => s.subjectId === ESPC02_SUBJECT_ID);
	expect(espc?.applicability.status).toBe("UNKNOWN");
	expect(espc?.applicability.status).not.toBe("CURRENT");
	expect(espc?.action.class).toBe("ACQUIRE_EVIDENCE");
	// EXACT baseline-selection contract: source REFUSED, the historical
	// acceptance id, and EXACTLY the two measured diagnostics (code + detail).
	const selection = espc?.baseline.selection;
	expect(selection?.source).toBe("REFUSED");
	expect(selection?.acceptanceId).toBe(HISTORICAL_ACCEPTANCE_ID);
	expect(selection?.reasons.length).toBe(2);
	const selectionReasons = [...(selection?.reasons ?? [])]
		.map((r) => `${r.code}:${r.detail ?? ""}`)
		.sort();
	expect(selectionReasons).toEqual([
		`ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE:${HISTORICAL_ACCEPTANCE_ID}`,
		`ESPC_BINDING_ACCEPTANCE_NOT_INDEXED:${ESPC02_SUBJECT_ID}`,
	]);

	// POSITIVE (fixture-only supersession admission): the historical row stays
	// REFUSED and is never CURRENT, but its refusal is UNDERSTOOD as the
	// SUPERSEDED predecessor when the AUTHORITATIVE evaluated index is supplied —
	// ONE fresh superseding candidate is admitted for the ACTUAL committed
	// subject. This admits a candidate in the fixture only; it accepts and
	// executes nothing.
	const plan = buildSelectivePlan(historicalReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: loadAcceptedReceiptIndex(HISTORICAL_SNAPSHOT),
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
	const noContext = buildSelectivePlan(historicalReport, {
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
}, 60_000);

test("W3b-09b ACT-CLINEMM-ESPC-03-C1-C14-C2 — the ACTUAL ACCEPTED C14 row is CURRENT on its UNCHANGED historical subject and STALE on the integrated AA-05 change", () => {
	// ACT-CLINEMM-ESPC-03-C1-C14-C1 — W1: the explicit post-publication positive.
	// This is the LIVE committed accepted row (the C14 receipt), NOT the
	// historical predecessor.
	expect(CURRENT_ESPC_ROW.acceptanceId).toBe(CURRENT_ACCEPTANCE_ID);
	expect(CURRENT_ESPC_ROW.receiptSha256).toBe(CURRENT_RECEIPT_SHA256);
	expect(CURRENT_ESPC_ROW.inputFingerprint).toBe(CURRENT_FINGERPRINT);
	expect(CURRENT_ESPC_ROW.receiptPath).toBe(CURRENT_RECEIPT_PATH);
	expect(CURRENT_ESPC_ROW.qualificationScope).toBe(ESPC02_CANONICAL_SCOPE);
	// Exact supersession link old -> new.
	expect(CURRENT_ESPC_ROW.supersedesAcceptanceId).toBe(HISTORICAL_ACCEPTANCE_ID);

	// (1) ON THE CHANGED INPUTS the incumbent baseline is legitimately STALE —
	//     MEASURED, not assumed: exactly the TWO authorized rows moved — the
	//     integrated AA-05 change (vscode-run-commands-tool.ts) and this ACT's
	//     own qualification delta (the campaign runner roster identity file). A
	//     stale baseline is never relabelled CURRENT, and this is the measured
	//     requalification trigger.
	const staleSubject = acceptedReport.subjects.find(
		(s) => s.subjectId === ESPC02_SUBJECT_ID,
	);
	expect(staleSubject?.applicability.status).toBe("STALE");
	expect(staleSubject?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(staleSubject?.baseline.selection.acceptanceId).toBe(CURRENT_ACCEPTANCE_ID);
	expect(
		(staleSubject?.applicability.reasons ?? []).map((r) => `${r.code}:${r.detail ?? ""}`),
	).toEqual([
		"INPUT_CHANGED:apps/vscode/src/sdk/vscode-run-commands-tool.ts,tools/formal-verification/verification/espc02.composed.campaign.ts",
	]);

	// (2) ON ITS UNCHANGED HISTORICAL SUBJECT (the C14 final commit, read under
	//     the EXACT C14 historical read context) the SAME accepted row is
	//     CURRENT and REUSED with no candidate execution: a read context is not
	//     fresh write authority, and it is never widened to arbitrary receipts.
	const c14Final = new GitSnapshot(REPO_ROOT, C14_FINAL_COMMIT);
	const c14FinalReport = evaluateStatus(c14Final, { observer: SUPPRESSED_OBSERVER });
	const currentSubject = c14FinalReport.subjects.find(
		(s) => s.subjectId === ESPC02_SUBJECT_ID,
	);
	expect(currentSubject?.applicability.status).toBe("CURRENT");
	expect(currentSubject?.action.class).toBe("REUSE");
	expect(currentSubject?.baseline.selection.source).toBe("ACCEPTED_INDEX_ENTRY");
	expect(currentSubject?.baseline.selection.acceptanceId).toBe(CURRENT_ACCEPTANCE_ID);

	// Execute intent, valid environment and limit 1 still REUSE: no candidate.
	const plan = buildSelectivePlan(c14FinalReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: loadAcceptedReceiptIndex(c14Final),
	});
	const entry = plan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(entry?.supported).toBe(true);
	expect(entry?.selectionAction).toBe("REUSE");
	expect(entry?.willExecute).toBe(false);
	expect((entry?.reasons ?? []).map((r) => r.code)).toEqual(["SELECTION_REUSE_CURRENT"]);
	// No candidate is requested for the subject: no plan entry for it will execute.
	expect(
		plan.entries.filter((e) => e.willExecute).map((e) => e.subjectId),
	).not.toContain(ESPC02_SUBJECT_ID);
}, 120_000);

test("W3b-11 ACT-CLINEMM-ESPC-03-C1-C14-C1 — the ESPC supersession admission is bound to the audited HISTORICAL incumbent tuple (adversarial historical-index control)", () => {
	// ACT-CLINEMM-ESPC-03-C1-C14-C1 — W1: this negative now tampers the HISTORICAL
	// predecessor row (the audited supersession subject), not the LIVE C14 row.
	// Two independent parts:
	//  (1) a coherent disposable tampered historical fixture, evaluated with its
	//      own tampered index, must fail closed;
	//  (2) the ISOLATED tuple-authority guard — the SAME intact historical refusal
	//      observation (which W3b-09 proved IS understood with the intact index)
	//      paired with ONLY the supplied evaluated index tuple altered. That alone
	//      must withdraw the RUN_CANDIDATE admission, proving the guard needs the
	//      exact audited tuple rather than the refusal's own detail strings.
	const tamperedHistoricalRow = { ...HISTORICAL_ROW, receiptSha256: "0".repeat(64) };
	const tamperedSnapshot = fixtureSnapshotWithEspcRow(tamperedHistoricalRow);

	// (1) COHERENT tampered fixture + matching tampered index: fail closed.
	const tamperedReport = evaluateStatus(tamperedSnapshot, { observer: SUPPRESSED_OBSERVER });
	const tamperedSubject = tamperedReport.subjects.find(
		(s) => s.subjectId === ESPC02_SUBJECT_ID,
	);
	expect(tamperedSubject?.applicability.status).toBe("UNKNOWN");
	expect(tamperedSubject?.applicability.status).not.toBe("CURRENT");
	const tamperedPlan = buildSelectivePlan(tamperedReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: loadAcceptedReceiptIndex(tamperedSnapshot),
	});
	const tamperedEntry = tamperedPlan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(tamperedEntry?.willExecute).toBe(false);
	expect(tamperedEntry?.selectionAction).toBe("DIAGNOSE");
	expect((tamperedEntry?.reasons ?? []).map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);

	// (2) ISOLATED tuple-authority guard: same intact historical observation,
	//     tampered supplied index tuple only.
	const tamperedIndex = loadAcceptedReceiptIndex(tamperedSnapshot);
	expect(tamperedIndex.present).toBe(true);
	expect(tamperedIndex.reasons).toEqual([]);
	expect(
		tamperedIndex.entries.filter((e) => e.subjectId === ESPC02_SUBJECT_ID).length,
	).toBe(1);
	const guardedPlan = buildSelectivePlan(historicalReport, {
		selected: [ESPC02_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: ENV_OK,
		registrations: buildRegistrations(),
		acceptedIndex: tamperedIndex,
	});
	const guardedEntry = guardedPlan.entries.find((e) => e.subjectId === ESPC02_SUBJECT_ID);
	expect(guardedEntry?.willExecute).toBe(false);
	expect(guardedEntry?.selectionAction).toBe("DIAGNOSE");
	expect((guardedEntry?.reasons ?? []).map((r) => r.code)).toContain(
		"SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD",
	);

	// The historical acceptance never becomes CURRENT in any case, and the LIVE
	// C14 row is untouched by this in-memory tampering (no index byte written).
	expect(
		historicalReport.subjects.find((s) => s.subjectId === ESPC02_SUBJECT_ID)?.applicability
			.status,
	).toBe("UNKNOWN");
	expect(CURRENT_ESPC_ROW.receiptSha256).toBe(CURRENT_RECEIPT_SHA256);
}, 120_000);

test("W3b-10 ACT-CLINEMM-ESPC-03-C1-C14-C2 — the FRESH owner/destination pair is the exact admitted ESPC identity and the C14 pair is read-only historical custody (positive and negative)", () => {
	// POSITIVE: the C2 ACT owns the execution and its own root is the ESPC
	// destination; the real confinement path admits it.
	expect(ESPC02_EXECUTION_OWNER_ACT_ID).toBe(
		"ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01",
	);
	expect(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT).toBe(
		".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-C2-EXACT-OCCURRENCE-AND-POST-INTEGRATION-CQ-RENEWAL-01",
	);
	const c2Dir = resolve(REPO_ROOT, SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT);
	expect(evidenceDirectoryReason(REPO_ROOT, c2Dir)).toBeNull();
	expect(evidenceRootForDirectory(REPO_ROOT, c2Dir)).toBe(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT);
	expect(
		receiptDestinationReason(
			`${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/campaign/campaign-receipt.json`,
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		),
	).toBeNull();

	// NEGATIVE (C14 root as a fresh write destination): the C14 act that executed
	// and accepted the incumbent baseline is conserved as a HISTORICAL read
	// identity only; its root is NOT an admitted destination and resolves to no
	// confining root, so no fresh receipt can be written into it.
	expect(ESPC02_C14_EXECUTION_OWNER_ACT_ID).toBe(
		"ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01",
	);
	expect(ESPC02_C14_EXECUTION_OWNER_ACT_ID).not.toBe(ESPC02_EXECUTION_OWNER_ACT_ID);
	expect(SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT).toBe(
		".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01",
	);
	expect([...SELECTIVE_ALLOWED_EVIDENCE_ROOTS]).not.toContain(
		SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT,
	);
	const c14Dir = resolve(REPO_ROOT, SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT);
	expect(evidenceDirectoryReason(REPO_ROOT, c14Dir)).not.toBeNull();
	expect(evidenceRootForDirectory(REPO_ROOT, c14Dir)).toBeNull();
	expect(
		receiptDestinationReason(
			`${SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT}/campaign/campaign-receipt.json`,
			SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT,
		),
	).not.toBeNull();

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

test("W3b-12 ACT-CLINEMM-ESPC-03-C1-C14-C2 — the ESPC accepted-read-context resolver admits ONLY the exact fresh C2 root and the exact C14 historical tuple", () => {
	const adapter = composedProofFamilyFor(ESPC02_COMPOSED_BINDING_KIND);
	const resolve = adapter?.resolveAcceptedReadContext;
	if (resolve === undefined) throw new Error("ESPC accepted-read-context resolver absent");
	const C14_COMMIT = "2f8630b0ae9c13f5810eaee50cbb971b7cf591a6";
	const C14_TREE = "4a483559c7cea61b40c5fdda7439e236b21324a4";
	const freshReceipt = `${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/invocation-5cdb2ee4aa98/campaign-receipt.json`;
	const freshAcceptance = "ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-aaaaaaaaaaaa";

	// POSITIVE (fresh): a fresh acceptance whose receipt lives in the fresh C2 root
	// is read under the FRESH owner/root.
	const fresh = resolve({
		acceptanceId: freshAcceptance,
		receiptPath: freshReceipt,
		qualifiedSubjectCommit: HEADER,
		qualifiedSubjectTree: TREE,
	});
	expect(fresh.ok).toBe(true);
	if (fresh.ok) {
		expect(fresh.context.executionOwnerAct).toBe(ESPC02_EXECUTION_OWNER_ACT_ID);
		expect(fresh.context.confinedEvidenceRoot).toBe(SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT);
	}

	// POSITIVE (historical): the measured C14 accepted tuple is read under the
	// exact C14 owner/root.
	const historical = resolve({
		acceptanceId: CURRENT_ACCEPTANCE_ID,
		receiptPath: CURRENT_RECEIPT_PATH,
		qualifiedSubjectCommit: C14_COMMIT,
		qualifiedSubjectTree: C14_TREE,
	});
	expect(historical.ok).toBe(true);
	if (historical.ok) {
		expect(historical.context.executionOwnerAct).toBe(ESPC02_C14_EXECUTION_OWNER_ACT_ID);
		expect(historical.context.confinedEvidenceRoot).toBe(SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT);
	}

	// NEGATIVE: the C14 receipt is NEVER usable as a FRESH C2 acceptance — its
	// receipt path is in the C14 root, not the fresh root.
	expect(
		resolve({
			acceptanceId: freshAcceptance,
			receiptPath: CURRENT_RECEIPT_PATH,
			qualifiedSubjectCommit: C14_COMMIT,
			qualifiedSubjectTree: C14_TREE,
		}).ok,
	).toBe(false);

	// NEGATIVE: a tampered prior tuple refuses (wrong commit, wrong tree, wrong
	// path, sibling root, traversal, absent acceptance). It never falls back to
	// the fresh identity and never widens to arbitrary receipts.
	const tampered = [
		{
			acceptanceId: CURRENT_ACCEPTANCE_ID,
			receiptPath: CURRENT_RECEIPT_PATH,
			qualifiedSubjectCommit: "0".repeat(40),
			qualifiedSubjectTree: C14_TREE,
		},
		{
			acceptanceId: CURRENT_ACCEPTANCE_ID,
			receiptPath: CURRENT_RECEIPT_PATH,
			qualifiedSubjectCommit: C14_COMMIT,
			qualifiedSubjectTree: "0".repeat(40),
		},
		{
			acceptanceId: CURRENT_ACCEPTANCE_ID,
			receiptPath: `${SELECTIVE_ESPC_C14_HISTORICAL_EVIDENCE_ROOT}/../sibling/campaign-receipt.json`,
			qualifiedSubjectCommit: C14_COMMIT,
			qualifiedSubjectTree: C14_TREE,
		},
		{
			acceptanceId: CURRENT_ACCEPTANCE_ID,
			receiptPath: ".factory/evidence/ACT-CLINEMM-ESPC-03-C1-C13-OTHER/campaign-receipt.json",
			qualifiedSubjectCommit: C14_COMMIT,
			qualifiedSubjectTree: C14_TREE,
		},
		{
			acceptanceId: freshAcceptance,
			receiptPath: `${SELECTIVE_ESPC_COMPOSED_EVIDENCE_ROOT}/../escape/x.json`,
			qualifiedSubjectCommit: HEADER,
			qualifiedSubjectTree: TREE,
		},
		{ acceptanceId: null, receiptPath: CURRENT_RECEIPT_PATH, qualifiedSubjectCommit: null, qualifiedSubjectTree: null },
	];
	for (const selection of tampered) {
		expect(resolve(selection).ok).toBe(false);
	}
});

