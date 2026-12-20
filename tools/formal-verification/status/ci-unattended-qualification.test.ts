/**
 * ACT-CLINEMM-VTK-CQ-06 — unattended continuous qualification activation controls.
 *
 * FIXTURE / SEAM controls: they exercise the real integration seams (enrolled-
 * scope resolution over the LIVE registrations, trusted-context policy,
 * deterministic action table, invocation-owned evidence root, evidence-only loop
 * prevention, manifest binding, byte-identity publication refusals and the
 * workflow contract). They never call a live gate, never contact a remote and
 * never publish. A hosted run is NOT represented here.
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { buildRegistrations } from "./registrations.ts";
import {
	CI_ACTIVATION_AUTHORIZED_VALUE,
	CI_ENROLLED_SCOPES,
	CI_PUBLICATION_BRANCH,
	CI_RUN_EVIDENCE_ROOT_PREFIX,
	ciRunEvidenceRoot,
	classifyChangedPaths,
	decideUnattendedAction,
	enrolledScopeFor,
	isConfinedPath,
	resolveEnrolledScope,
	trustedPublicationContext,
} from "./ci-unattended-qualification.ts";
import { supportedRouteRoster } from "./selective-requalify.ts";
import {
	CI_MANDATORY_QUALIFICATION_SCOPE,
	CI_MANDATORY_SUBJECT_ID,
	runCiCli,
	type CiCliIo,
	type CiOutcome,
} from "./ci-qualification.ts";

const ENROLLED = CI_ENROLLED_SCOPES[0] as { subjectId: string; qualificationScope: string };
const RUN_ENV = {
	GITHUB_ACTIONS: "true",
	GITHUB_EVENT_NAME: "push",
	GITHUB_REF: `refs/heads/${CI_PUBLICATION_BRANCH}`,
	GITHUB_RUN_ID: "424242",
	GITHUB_RUN_ATTEMPT: "1",
	CQ06_UNATTENDED_ACTIVATION: CI_ACTIVATION_AUTHORIZED_VALUE,
};

// ---------------------------------------------------------------------------
// A01 — enrolled scope + trusted context
// ---------------------------------------------------------------------------

test("A01 enrolled roster is frozen to the single VTK-10 scope; nothing else auto-enrols", () => {
	expect(CI_ENROLLED_SCOPES.length).toBe(1);
	expect(ENROLLED.subjectId).toBe("vtk10.elm-obligation-eligibility");
	expect(ENROLLED.qualificationScope).toBe("VTK10_CANONICAL_COMPILED_ARTIFACT_QUALIFICATION");
	expect(enrolledScopeFor("vtk-kernel.renewal-budget")).toBeNull();

	const regs = buildRegistrations();
	const roster = supportedRouteRoster(regs);
	const ok = resolveEnrolledScope(ENROLLED.subjectId, regs, roster);
	expect(ok.ok).toBe(true);
	expect(ok.scope).toBe(ENROLLED.qualificationScope);
	// the incumbent CQ-04 mandatory subject and every gate target stay report-only
	expect(resolveEnrolledScope(CI_MANDATORY_SUBJECT_ID, regs, roster).ok).toBe(false);
	expect(resolveEnrolledScope("vtk-target.vtk-toca-terminal-authority", regs, roster).ok).toBe(false);
	expect(resolveEnrolledScope(ENROLLED.subjectId, [], roster).ok).toBe(false);
	// incumbent CQ-04 mandatory scope preserved untouched
	expect(CI_MANDATORY_SUBJECT_ID).toBe("vtk-kernel.renewal-budget");
	expect(CI_MANDATORY_QUALIFICATION_SCOPE).toBe("RENEWAL_BUDGET_PROOF_RECEIPT");
});

test("A01 trusted publication context refuses PR/fork/unauthorized/stale contexts", () => {
	expect(trustedPublicationContext(RUN_ENV).ok).toBe(true);
	expect(trustedPublicationContext({ ...RUN_ENV, GITHUB_EVENT_NAME: "workflow_dispatch" }).ok).toBe(true);
	// a pull_request (especially from a fork) can never authorize publication
	expect(trustedPublicationContext({ ...RUN_ENV, GITHUB_EVENT_NAME: "pull_request" }).ok).toBe(false);
	expect(trustedPublicationContext({ ...RUN_ENV, GITHUB_REF: "refs/pull/17/merge" }).ok).toBe(false);
	expect(trustedPublicationContext({ ...RUN_ENV, GITHUB_REF: "refs/heads/feature" }).ok).toBe(false);
	// without the one-time operator authorization automation is inert
	expect(trustedPublicationContext({ ...RUN_ENV, CQ06_UNATTENDED_ACTIVATION: undefined }).ok).toBe(false);
	expect(trustedPublicationContext({ ...RUN_ENV, GITHUB_RUN_ID: undefined }).ok).toBe(false);
});

interface WorkflowJob {
	readonly if?: string;
	readonly needs?: string[] | string;
	readonly permissions?: Record<string, string>;
	readonly "timeout-minutes"?: number;
	readonly outputs?: Record<string, string>;
	readonly steps: Array<{ uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, unknown> }>;
}

function loadWorkflow(): {
	raw: string;
	wf: { permissions: Record<string, string>; concurrency?: Record<string, unknown>; jobs: Record<string, WorkflowJob> };
} {
	const raw = readFileSync(
		fileURLToPath(new URL("../../../.github/workflows/vtk-qualification-freshness.yml", import.meta.url)),
		"utf8",
	);
	const wf = parseYaml(raw) as {
		permissions: Record<string, string>;
		concurrency?: Record<string, unknown>;
		jobs: Record<string, WorkflowJob>;
	};
	return { raw, wf };
}

test("A01/A07 workflow: enrolled check read-only; candidate/publication trusted-context + activation gated", () => {
	const { wf } = loadWorkflow();
	expect(wf.permissions).toEqual({ contents: "read" });
	expect(wf.concurrency?.["cancel-in-progress"]).toBe(false);

	const check = wf.jobs["qualification-enrolled-check"];
	expect(check).toBeDefined();
	expect(check?.if).toBeUndefined();
	expect(check?.permissions).toBeUndefined();
	const checkRun = (check?.steps ?? []).map((s) => s.run ?? "").join("\n");
	expect(checkRun).toContain("--mode check");
	expect(checkRun).toContain("--subject vtk10.elm-obligation-eligibility");

	const cand = wf.jobs["qualification-enrolled-candidate"];
	expect(cand?.if ?? "").toContain("refs/heads/main");
	expect(cand?.if ?? "").toContain("vars.CQ06_UNATTENDED_ACTIVATION == 'authorized'");
	expect(cand?.if ?? "").not.toContain("pull_request");
	expect(cand?.permissions).toBeUndefined();
	const candRun = (cand?.steps ?? []).map((s) => s.run ?? "").join("\n");
	expect(candRun).toContain("--mode prepare-candidate");
	expect(candRun).toContain("--subject vtk10.elm-obligation-eligibility");

	const pub = wf.jobs["qualification-enrolled-publication"];
	expect(pub?.permissions).toEqual({ contents: "write" });
	const withPerms = Object.entries(wf.jobs).filter(([, j]) => j.permissions !== undefined);
	expect(withPerms.map(([name]) => name)).toEqual(["qualification-enrolled-publication"]);
	expect(pub?.if ?? "").toContain("needs.qualification-enrolled-candidate.outputs.prepared == 'true'");
	expect(pub?.if ?? "").toContain("refs/heads/main");
	expect(pub?.if ?? "").not.toContain("pull_request");
	const pubRun = (pub?.steps ?? []).map((s) => s.run ?? "").join("\n");
	expect(pubRun).toContain("--mode publish-candidate");
	expect(pubRun).not.toMatch(/--force/);
	expect(pubRun).not.toMatch(/git\s+push/);
	expect(pubRun).not.toMatch(/git\s+commit/);

	for (const job of Object.values(wf.jobs)) {
		expect(typeof job["timeout-minutes"]).toBe("number");
		expect(job["timeout-minutes"] as number).toBeGreaterThan(0);
		expect(job["timeout-minutes"] as number).toBeLessThanOrEqual(60);
	}
});

// ---------------------------------------------------------------------------
// A02 — deterministic action table
// ---------------------------------------------------------------------------

test("A02 action table maps each observation to exactly one action", () => {
	const entry = (over: Record<string, unknown>) =>
		({
			subjectId: ENROLLED.subjectId,
			applicability: "CURRENT",
			scope: ENROLLED.qualificationScope,
			supported: true,
			route: null,
			supportedReason: null,
			dependencies: [],
			dependencyBlocker: null,
			readiness: "REGISTERED",
			selectionAction: "REUSE",
			willExecute: false,
			reasons: [],
			...over,
		}) as never;
	expect(decideUnattendedAction(entry({})).action).toBe("REUSE_CURRENT");
	expect(
		decideUnattendedAction(
			entry({ applicability: "STALE", selectionAction: "RUN_CANDIDATE", willExecute: true }),
		).action,
	).toBe("RUN_SELECTIVE_CANDIDATE");
	expect(
		decideUnattendedAction(entry({ applicability: "UNKNOWN", selectionAction: "DIAGNOSE", willExecute: false }))
			.action,
	).toBe("TYPED_NON_SUCCESS");
	expect(
		decideUnattendedAction(entry({ applicability: "NOT_QUALIFIED", selectionAction: "REPORT", willExecute: false }))
			.action,
	).toBe("TYPED_NON_SUCCESS");
	expect(decideUnattendedAction(null).action).toBe("TYPED_NON_SUCCESS");
});

// ---------------------------------------------------------------------------
// A03/A07 — loop prevention + invocation-owned evidence root
// ---------------------------------------------------------------------------

test("A03/A07 evidence-only classification and invocation-owned evidence root", () => {
	const receipt = `${CI_RUN_EVIDENCE_ROOT_PREFIX}/run-1-attempt-2/${ENROLLED.subjectId}.abc.qualify-receipt.json`;
	expect(
		classifyChangedPaths([receipt, "tools/formal-verification/status/accepted-receipts.index.json"]).evidenceOnly,
	).toBe(true);
	expect(classifyChangedPaths([receipt, "apps/vscode/elm/task-work-ledger/src/Main.elm"]).evidenceOnly).toBe(false);
	expect(classifyChangedPaths([]).evidenceOnly).toBe(false);
	const a = ciRunEvidenceRoot({
		source: "github-actions",
		runId: "1",
		runAttempt: "1",
		token: "t",
		acceptedByAct: "x",
	});
	const b = ciRunEvidenceRoot({
		source: "github-actions",
		runId: "1",
		runAttempt: "2",
		token: "t",
		acceptedByAct: "x",
	});
	expect(a).toBe(`${CI_RUN_EVIDENCE_ROOT_PREFIX}/run-1-attempt-1`);
	expect(b).not.toBe(a);
	expect(
		ciRunEvidenceRoot({ source: "github-actions", runId: "../x", runAttempt: "1", token: "t", acceptedByAct: "x" }),
	).toBeNull();
	expect(isConfinedPath(`${a as string}/r.json`, a as string)).toBe(true);
	expect(isConfinedPath(`${a as string}/../escape.json`, a as string)).toBe(false);
	expect(isConfinedPath("apps/x.ts", a as string)).toBe(false);
});

// ---------------------------------------------------------------------------
// A04 — CLI typed non-success with zero invocations (fixture environment)
// ---------------------------------------------------------------------------

function enrolledCliHarness(overrides: {
	readonly environment?: CiCliIo["environment"];
	readonly evidenceOnly?: CiCliIo["evidenceOnly"];
	readonly runner?: CiCliIo["runner"];
}): { io: CiCliIo; outcome: () => CiOutcome; calls: number } {
	const chunks: string[] = [];
	const calls = { n: 0 };
	const io: CiCliIo = {
		stdout: (s: string) => chunks.push(s),
		repoRoot: process.cwd(),
		registrations: buildRegistrations(),
		runner:
			overrides.runner ??
			(() => {
				calls.n += 1;
				return { exitStatus: 1, signal: null, timedOut: false, stdout: "", stderr: "", receiptText: null };
			}),
		environment: overrides.environment ?? { ok: false, selectedEnvironment: null, reasons: [{ code: "CANONICAL_ENVIRONMENT_UNAVAILABLE" }] },
		clock: () => "2026-12-20T00:00:00.000Z",
		driftProbe: () => ({ ok: true, reasons: [] }),
		postRunContextProbe: () => ({ ok: true, reasons: [] }),
		indexCustodyProbe: () => ({ ok: true, reasons: [] }),
		evidenceOnly: overrides.evidenceOnly ?? { evidenceOnly: false, paths: [], reasons: [] },
		environment_vars: RUN_ENV,
		shallow: false,
	};
	const outcome = (): CiOutcome => JSON.parse(chunks.join("")) as CiOutcome;
	return { io, outcome, get calls() { return calls.n; } } as never;
}

test("A04 unsupported/unavailable enrollment is a typed non-success with zero invocations", () => {
	const h = enrolledCliHarness({});
	const code = runCiCli(
		["--mode", "prepare-candidate", "--subject", ENROLLED.subjectId, "--ref", "HEAD"],
		h.io,
	);
	const o = h.outcome();
	expect(code).toBe(3);
	expect(o.stage).toBe("BLOCKED");
	expect(o.enrolled?.action).toBe("TYPED_NON_SUCCESS");
	expect(o.candidate).toBeNull();
	expect((h as unknown as { calls: number }).calls).toBe(0);

	// an unenrolled subject is refused before any observation
	const h2 = enrolledCliHarness({});
	const code2 = runCiCli(["--mode", "check", "--subject", CI_MANDATORY_SUBJECT_ID, "--ref", "HEAD"], h2.io);
	expect(code2).toBe(3);
	expect(h2.outcome().enrolled?.resolved).toBe(false);
	expect(h2.outcome().reasonCodes).toContain("CI_ENROLLED_SCOPE_NOT_ENROLLED");
});

test("A03 fixture control: a supported relevant change launches exactly ONE invocation; evidence-only skips", () => {
	const okEnv = { ok: true, selectedEnvironment: "fixture-environment", reasons: [] };
	const h = enrolledCliHarness({ environment: okEnv });
	const code = runCiCli(
		["--mode", "prepare-candidate", "--subject", ENROLLED.subjectId, "--ref", "HEAD"],
		h.io,
	);
	expect((h as unknown as { calls: number }).calls).toBe(1);
	expect(code).toBe(1); // fixture runner fails -> truthful non-success, never acceptance
	expect(h.outcome().stage).toBe("FAILED");
	expect(h.outcome().committedAcceptance).toBe(false);

	// a receipt-only publication commit never launches a new qualification attempt
	const h2 = enrolledCliHarness({
		environment: okEnv,
		evidenceOnly: { evidenceOnly: true, paths: ["tools/formal-verification/status/accepted-receipts.index.json"], reasons: [] },
	});
	const code2 = runCiCli(
		["--mode", "prepare-candidate", "--subject", ENROLLED.subjectId, "--ref", "HEAD"],
		h2.io,
	);
	expect(code2).toBe(3);
	expect((h2 as unknown as { calls: number }).calls).toBe(0);
	expect(h2.outcome().reasonCodes).toContain("CI_EVIDENCE_ONLY_COMMIT_SKIPPED");
});
