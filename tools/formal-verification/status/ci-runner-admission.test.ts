/**
 * ACT-CLINEMM-VTK-CQ-06-C2 — hosted runner admission bootstrap controls.
 *
 * FIXTURE / SEAM controls over the committed workflow contract and the
 * repository-owned bootstrap source. They never contact a remote, never run a
 * hosted job and never represent a hosted admission observation: a hosted run
 * is reported separately by the operator and is NOT asserted here.
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import {
	GATE_PINNED_DAFNY_VERSION,
	GATE_PINNED_NODE_MAJOR,
	GATE_PINNED_SOLVER_VERSION,
} from "./registrations.ts";

interface WorkflowStep {
	readonly if?: string;
	readonly uses?: string;
	readonly run?: string;
	readonly with?: Record<string, unknown>;
}

interface WorkflowJob {
	readonly if?: string;
	readonly "runs-on"?: string;
	readonly permissions?: Record<string, string>;
	readonly "timeout-minutes"?: number;
	readonly steps: readonly WorkflowStep[];
}

function loadWorkflow(): {
	raw: string;
	wf: {
		on: Record<string, unknown>;
		permissions: Record<string, string>;
		jobs: Record<string, WorkflowJob>;
	};
} {
	const raw = readFileSync(
		fileURLToPath(new URL("../../../.github/workflows/vtk-qualification-freshness.yml", import.meta.url)),
		"utf8",
	);
	return {
		raw,
		wf: parseYaml(raw) as {
			on: Record<string, unknown>;
			permissions: Record<string, string>;
			jobs: Record<string, WorkflowJob>;
		},
	};
}

const BOOTSTRAP = "tools/formal-verification/status/ci-runner-bootstrap.sh";
const WRAPPER = "tools/formal-verification/status/ci-admitted-command.sh";
const PROBE = "tools/formal-verification/status/ci-runner-admission.ts";

test("C2/A01 runner-admission job: read-only, activation-independent, trusted revision, bounded", () => {
	const { wf } = loadWorkflow();
	const adm = wf.jobs["runner-admission"];
	expect(adm).toBeDefined();
	expect(adm?.permissions).toBeUndefined();
	expect(adm?.["runs-on"]).toBe("macos-15");
	expect(adm?.["timeout-minutes"]).toBeGreaterThan(0);
	expect(adm?.["timeout-minutes"]).toBeLessThanOrEqual(60);
	expect(adm?.if ?? "").toContain("github.event_name == 'workflow_dispatch'");
	expect(adm?.if ?? "").toContain("refs/heads/main");
	expect(adm?.if ?? "").toContain("inputs.mode == 'runner-admission'");
	// admission must work BEFORE the activation variable is authorized
	expect(adm?.if ?? "").not.toContain("CQ06_UNATTENDED_ACTIVATION");
	const run = (adm?.steps ?? []).map((s) => s.run ?? "").join("\n");
	expect(run).toContain(BOOTSTRAP);
	expect(run).toContain(WRAPPER);
	expect(run).toContain(PROBE);
	expect(run).not.toContain("publish-candidate");
	expect(run).not.toContain("prepare-candidate");
	expect(run).not.toMatch(/git\s+push/);
	expect(run).not.toMatch(/git\s+commit/);
	for (const step of adm?.steps ?? []) {
		if ((step.uses ?? "").startsWith("actions/checkout")) {
			expect(step.with?.["fetch-depth"]).toBe(0);
		}
	}
});

test("C2/A02 admitted environment binds the enrolled route; existing policy unchanged", () => {
	const { raw, wf } = loadWorkflow();
	// least privilege unchanged: only the dedicated publication job may write
	expect(wf.permissions).toEqual({ contents: "read" });
	const withPerms = Object.entries(wf.jobs).filter(([, j]) => j.permissions !== undefined);
	expect(withPerms.map(([name]) => name)).toEqual(["qualification-enrolled-publication"]);
	expect(raw).not.toMatch(/\bsecrets\./);
	// the required CQ-04 check keeps its semantics (no condition, no admission mode)
	const mandatory = wf.jobs["qualification-freshness"];
	expect(mandatory?.if).toBeUndefined();
	expect(mandatory?.["runs-on"]).toBe("ubuntu-latest");
	// the enrolled report stays a report: no job-level condition added
	expect(wf.jobs["qualification-enrolled-check"]?.if).toBeUndefined();
	// the enrolled candidate uses the SAME admitted runner + pinned bootstrap,
	// and a runner-admission dispatch never launches candidate preparation
	const cand = wf.jobs["qualification-enrolled-candidate"];
	expect(cand?.["runs-on"]).toBe("macos-15");
	expect(cand?.if ?? "").toContain("refs/heads/main");
	expect(cand?.if ?? "").toContain("vars.CQ06_UNATTENDED_ACTIVATION == 'authorized'");
	expect(cand?.if ?? "").toContain("inputs.mode != 'runner-admission'");
	expect(cand?.if ?? "").not.toContain("pull_request");
	const candRun = (cand?.steps ?? []).map((s) => s.run ?? "").join("\n");
	expect(candRun).toContain(BOOTSTRAP);
	expect(candRun).toContain(WRAPPER);
	// the read-only enrolled check only bootstraps in trusted context (PR boundary)
	const checkSteps = wf.jobs["qualification-enrolled-check"]?.steps ?? [];
	const bootstrapStep = checkSteps.find((s) => (s.run ?? "").includes(BOOTSTRAP));
	expect(bootstrapStep).toBeDefined();
	expect(bootstrapStep?.if ?? "").toContain("github.event_name != 'pull_request'");
	// workflow_dispatch exposes the explicit bounded admission input
	const dispatch = wf.on.workflow_dispatch as { inputs?: Record<string, unknown> } | null;
	expect(dispatch?.inputs?.mode).toBeDefined();
	expect(dispatch?.inputs?.expected_head).toBeDefined();
});

test("C2/A03 committed bootstrap observes the repository pin constants (no substitution)", () => {
	const text = readFileSync(fileURLToPath(new URL(`../../../${BOOTSTRAP}`, import.meta.url)), "utf8");
	// pin constants come from the committed registrations, not hard-coded copies
	expect(text).toContain("GATE_PINNED_DAFNY_VERSION");
	expect(text).toContain("GATE_PINNED_SOLVER_VERSION");
	expect(text).toContain("GATE_PINNED_NODE_MAJOR");
	expect(text).toContain("registrations.ts");
	expect(text).not.toContain(`"${GATE_PINNED_DAFNY_VERSION}"`);
	expect(text).not.toContain(`"${GATE_PINNED_SOLVER_VERSION}"`);
	expect(text).not.toContain(`"${GATE_PINNED_NODE_MAJOR}"`);
	// repository-tracked Elm compiler + its committed sidecars
	expect(text).toContain("apps/vscode/elm/completion-authority/vendor/elm");
	expect(text).toContain("elm.version");
	expect(text).toContain("elm.sha256");
	// pinned toolchain distribution + committed lock identities
	expect(text).toContain("tools/formal-verification");
	expect(text).toContain("npm ci");
	expect(text).toContain("--frozen-lockfile");
	expect(text).toContain("nix develop");
	// refusal instead of silent substitution; no activation coupling; no write
	expect(text).toContain("CQ06_BOOTSTRAP_REFUSED");
	expect(text).not.toContain("npm install ");
	expect(text).not.toContain("brew install");
	expect(text).not.toContain("CQ06_UNATTENDED_ACTIVATION");
	expect(text).not.toMatch(/git\s+push/);
	expect(text).not.toMatch(/git\s+commit/);
});

test("C2/A04 admission probe is bounded, read-only and reuses the canonical preflight seam", () => {
	const text = readFileSync(fileURLToPath(new URL(`../../../${PROBE}`, import.meta.url)), "utf8");
	expect(text).toContain("cq06c2-runner-admission-v1");
	expect(text).toContain("preflightCanonicalEnvironment");
	expect(text).toContain("loadTaskWorkLedgerKernel");
	expect(text).toContain("GATE_PINNED_NODE_MAJOR");
	expect(text).toContain("git archive");
	expect(text).toContain("CANONICAL_OUTPUT_MUTATED_DURING_PROBE");
	// the probe never publishes, never runs the qualification campaign
	expect(text).not.toContain("publish-candidate");
	expect(text).not.toContain("prepare-candidate");
	expect(text).not.toMatch(/git\s+push/);
	expect(text).not.toMatch(/git\s+commit/);
});
