/**
 * ACT-CLINEMM-VTK-CQ-04 — Fail-Closed Continuous Qualification CI Integration.
 *
 * DEVELOPMENT-ONLY CI decision entrypoint. It introduces NO second freshness
 * authority: `freshness-status.ts` remains the SOLE source of freshness, and the
 * incumbent selective execution seam (`selective-requalify.ts`) remains the sole
 * bounded qualification route. This module only:
 *
 *   1. freezes the minimal CI enforcement policy (one mandatory subject + exact
 *      scope, one conservation/read-only reuse control, the rest report-only);
 *   2. emits a small VERSIONED structured CI outcome consumed by the workflow
 *      (never parsed from human text; exit 0 is never assumed to mean CURRENT);
 *   3. runs the required freshness check read-only and fails closed on anything
 *      other than committed CURRENT for the mandatory subject;
 *   4. (opt-in, trusted context only) drives ONE bounded single-subject
 *      candidate preparation through `executeSelectivePlan` with a CI-owned
 *      acceptance owner and a disposable invocation-scoped staging area — the
 *      candidate is reviewable evidence ONLY and is NEVER committed acceptance.
 *
 * It never commits, pushes, merges, accepts, retries, or writes tracked
 * repository files, and never exposes a generic command runner or a
 * workflow-provided executable selector (argv is built from the repo-owned
 * kernel id inside the incumbent allowlist).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";
import {
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	sha256Hex,
	type Snapshot,
	type StatusReport,
	type TypedReason,
} from "./freshness-status.ts";
import { ACCEPTED_RECEIPT_INDEX_PATH, buildRegistrations, type Registration } from "./registrations.ts";
import {
	SELECTIVE_EXIT_BLOCKED,
	SELECTIVE_EXIT_INVALID_ARGUMENTS,
	SELECTIVE_EXIT_OK,
	SELECTIVE_EXIT_QUALIFICATION_FAILURE,
	buildSelectivePlan,
	executeSelectivePlan,
	gitAcceptedIndexCustodyProbe,
	gitContextConservationProbe,
	gitDriftProbe,
	preflightPinnedEnvironment,
	spawnQualificationRunner,
	supportedRouteRoster,
	type DriftProbeResult,
	type EnvironmentPreflight,
	type ExecuteDeps,
	type QualificationRunner,
	type SubjectRunOutcome,
} from "./selective-requalify.ts";

export const CI_OUTCOME_SCHEMA = "cq04-ci-qualification-v1";
export const CI_POLICY_VERSION = "cq04-ci-policy-v1";

/** Frozen minimal mandatory CI scope (the demonstrated supported subject). */
export const CI_MANDATORY_SUBJECT_ID = "vtk-kernel.renewal-budget";
export const CI_MANDATORY_QUALIFICATION_SCOPE = "RENEWAL_BUDGET_PROOF_RECEIPT";

/** Conservation / read-only reuse control reported alongside (does not gate). */
export const CI_CONSERVATION_CONTROL_SUBJECT_ID = "vtk-kernel.editor-auto-approval";

/** CI-owned acceptance-id prefix (never the incumbent CQ-03 prefix). */
export const CI_CANDIDATE_ACCEPTANCE_PREFIX = "ACC-CQ04-CI";

/**
 * Logical repo-relative staging root for candidate evidence. It lives under the
 * designated ephemeral `.factory/tmp/` area (gitignored, untracked) and is NOT a
 * sealed historical ACT evidence root. The physical bytes are written to an
 * invocation-scoped output directory, never to this tracked-relative path.
 */
export const CI_CANDIDATE_STAGING_ROOT = ".factory/tmp/cq04-ci";

/** Outcome stage vocabulary — reuses the incumbent CLI exit semantics. */
export type CiStage =
	| "INVALID_ARGUMENTS"
	| "REUSE_CURRENT"
	| "CANDIDATE_PREPARED"
	| "BLOCKED"
	| "FAILED";

export type CiMode = "check" | "prepare-candidate";

export interface MandatoryPolicyResolution {
	readonly ok: boolean;
	readonly subjectId: string;
	readonly scope: string;
	readonly registration: Registration | null;
	readonly reasons: readonly TypedReason[];
}

/**
 * Resolve the FROZEN mandatory registration. Missing or ambiguous mandatory
 * registration is fail-closed: a registration change can never silently drop
 * the mandatory subject or scope, and a newly discovered subject is never
 * auto-enrolled as mandatory.
 */
export function resolveMandatoryPolicy(
	registrations: readonly Registration[] = buildRegistrations(),
): MandatoryPolicyResolution {
	const matches = registrations.filter((r) => r.subjectId === CI_MANDATORY_SUBJECT_ID);
	if (matches.length === 0) {
		return {
			ok: false,
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			registration: null,
			reasons: [{ code: "CI_MANDATORY_REGISTRATION_MISSING", detail: CI_MANDATORY_SUBJECT_ID }],
		};
	}
	if (matches.length > 1) {
		return {
			ok: false,
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			registration: null,
			reasons: [
				{
					code: "CI_MANDATORY_REGISTRATION_AMBIGUOUS",
					detail: `${CI_MANDATORY_SUBJECT_ID}:${matches.length}`,
				},
			],
		};
	}
	const reg = matches[0] as Registration;
	const reasons: TypedReason[] = [];
	if (reg.declaredScope !== CI_MANDATORY_QUALIFICATION_SCOPE) {
		reasons.push({
			code: "CI_MANDATORY_SCOPE_CHANGED",
			detail: `${String(reg.declaredScope)}!=${CI_MANDATORY_QUALIFICATION_SCOPE}`,
		});
	}
	const route = supportedRouteRoster(registrations).find((r) => r.subjectId === CI_MANDATORY_SUBJECT_ID);
	if (route === undefined) {
		reasons.push({ code: "CI_MANDATORY_ROUTE_UNSUPPORTED", detail: CI_MANDATORY_SUBJECT_ID });
	}
	if (reasons.length > 0) {
		return {
			ok: false,
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			registration: null,
			reasons,
		};
	}
	return {
		ok: true,
		subjectId: CI_MANDATORY_SUBJECT_ID,
		scope: CI_MANDATORY_QUALIFICATION_SCOPE,
		registration: reg,
		reasons: [],
	};
}

/** Derive the CI-owned run identity from trusted policy + actual run metadata. */
export interface CiRunIdentity {
	/** github-actions | local — where the producing occurrence ran. */
	readonly source: "github-actions" | "local";
	readonly runId: string | null;
	readonly runAttempt: string | null;
	/** Non-colliding token bound to the actual subject + run metadata. */
	readonly token: string;
	/** Acceptance owner recorded for candidate evidence (never a fictional ACT). */
	readonly acceptedByAct: string;
}

export function deriveCiRunIdentity(input: {
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly commit: string;
	readonly tree: string;
}): CiRunIdentity {
	const runId = input.env.GITHUB_RUN_ID ?? null;
	const runAttempt = input.env.GITHUB_RUN_ATTEMPT ?? null;
	const source: "github-actions" | "local" = runId !== null ? "github-actions" : "local";
	const token = sha256Hex(
		[CI_POLICY_VERSION, input.commit, input.tree, runId ?? "local", runAttempt ?? "0"].join("\n"),
	).slice(0, 12);
	const acceptedByAct =
		source === "github-actions"
			? `CI-QUALIFICATION-RUN:github-actions:${runId}:attempt:${runAttempt ?? "1"}`
			: `CI-QUALIFICATION-RUN:local:${token}`;
	return { source, runId, runAttempt, token, acceptedByAct };
}

/** Required-check freshness verdict for the frozen mandatory scope. */
export interface CiFreshnessVerdict {
	readonly verdict: "PASS" | "FAIL";
	readonly applicability: string | null;
	readonly observedScope: string | null;
	readonly reasons: readonly TypedReason[];
}

/** One roster row in the report-only projection (conserved, never gates). */
export interface CiReportOnlyRow {
	readonly subjectId: string;
	readonly applicability: string;
	readonly scope: string | null;
	readonly supported: boolean;
	readonly conservationControl: boolean;
}

/** Bounded candidate-preparation outcome — reviewable evidence ONLY. */
export interface CiCandidateOutcome {
	readonly stage: CiStage;
	readonly invokedCount: number;
	readonly acceptanceId: string | null;
	readonly acceptedByAct: string | null;
	readonly receiptPath: string | null;
	readonly candidateIndexPath: string | null;
	readonly evidenceIdentity: string | null;
	readonly candidateAccepted: boolean;
	readonly reasons: readonly TypedReason[];
	readonly stagedFiles: readonly string[];
}

/** The versioned structured CI outcome consumed by the workflow. */
export interface CiOutcome {
	readonly schema: typeof CI_OUTCOME_SCHEMA;
	readonly policyVersion: typeof CI_POLICY_VERSION;
	readonly mode: CiMode;
	readonly ref: string;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly shallow: boolean;
	readonly mandatory: {
		readonly subjectId: string;
		readonly scope: string;
		readonly resolved: boolean;
		readonly reasons: readonly TypedReason[];
	};
	readonly freshness: CiFreshnessVerdict;
	readonly reportOnly: readonly CiReportOnlyRow[];
	readonly candidate: CiCandidateOutcome | null;
	readonly stage: CiStage;
	readonly exit: number;
	readonly reasonCodes: readonly string[];
	readonly committedAcceptance: false;
}

/**
 * Evaluate the REQUIRED freshness check from an incumbent StatusReport. PASS
 * requires an established mandatory registration AND the status authority
 * reporting committed CURRENT with the exact mandatory scope. Every other
 * observation (UNKNOWN / STALE / NOT_QUALIFIED / missing / mismatch / shallow
 * history) is an explicit FAIL — never silently green.
 */
export function evaluateCiFreshness(input: {
	readonly report: StatusReport;
	readonly resolution: MandatoryPolicyResolution;
	readonly shallow: boolean;
}): CiFreshnessVerdict {
	const reasons: TypedReason[] = [...input.resolution.reasons];
	if (!input.resolution.ok) {
		return { verdict: "FAIL", applicability: null, observedScope: null, reasons };
	}
	const obs = input.report.subjects.find((s) => s.subjectId === CI_MANDATORY_SUBJECT_ID);
	if (obs === undefined) {
		reasons.push({ code: "CI_MANDATORY_OBSERVATION_MISSING", detail: CI_MANDATORY_SUBJECT_ID });
		return { verdict: "FAIL", applicability: null, observedScope: null, reasons };
	}
	const status = obs.applicability.status;
	const observedScope = obs.applicability.scope ?? null;
	if (input.shallow) {
		reasons.push({ code: "CI_SHALLOW_HISTORY_INCOMPLETE", detail: "shallow git history cannot establish CURRENT" });
	}
	if (status !== "CURRENT") {
		reasons.push({ code: "CI_MANDATORY_NOT_CURRENT", detail: `${CI_MANDATORY_SUBJECT_ID}:${status}` });
		reasons.push(...obs.applicability.reasons);
	}
	if (observedScope !== CI_MANDATORY_QUALIFICATION_SCOPE) {
		reasons.push({
			code: "CI_MANDATORY_SCOPE_MISMATCH",
			detail: `${String(observedScope)}!=${CI_MANDATORY_QUALIFICATION_SCOPE}`,
		});
	}
	const pass = reasons.length === 0 && status === "CURRENT";
	return { verdict: pass ? "PASS" : "FAIL", applicability: status, observedScope, reasons };
}

/** Project the whole discovered roster as report-only (never alters the verdict). */
export function buildReportOnlyRoster(
	report: StatusReport,
	registrations: readonly Registration[],
): CiReportOnlyRow[] {
	const supported = new Set(supportedRouteRoster(registrations).map((r) => r.subjectId));
	return report.subjects.map((s) => ({
		subjectId: s.subjectId,
		applicability: s.applicability.status,
		scope: s.applicability.scope ?? null,
		supported: supported.has(s.subjectId),
		conservationControl: s.subjectId === CI_CONSERVATION_CONTROL_SUBJECT_ID,
	}));
}

/** Detect a shallow (incomplete) git history: it can never promote to CURRENT. */
export function detectShallowHistory(repoRoot: string): boolean {
	const r = spawnSync("git", ["rev-parse", "--is-shallow-repository"], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 15_000,
	});
	return (r.stdout ?? "").trim() === "true";
}

/**
 * A disposable invocation-scoped write sink for candidate evidence. It redirects
 * every candidate write (receipt + accepted-index delta) into a physical
 * staging directory — the TRACKED accepted-receipts.index.json is NEVER written,
 * and no sealed historical ACT evidence root is touched. Only internal
 * basenames are used, and every physical path is confined inside the staging
 * root (no path escapes / no ambiguous destinations).
 */
export interface CiCandidateSink {
	readonly writeFile: (path: string, contents: string) => void;
	readonly readFileIfExists: (path: string) => string | null;
	readonly stagedFiles: () => readonly string[];
	readonly candidateIndexPhysicalPath: string;
}

export function createCiCandidateSink(stagingDir: string): CiCandidateSink {
	const root = resolve(stagingDir);
	const writes: string[] = [];
	const physicalFor = (repoRelative: string): string | null => {
		const name =
			repoRelative === ACCEPTED_RECEIPT_INDEX_PATH
				? "accepted-receipts.index.candidate.json"
				: basename(repoRelative);
		if (name.length === 0) return null;
		const phys = resolve(root, name);
		if (phys !== root && !phys.startsWith(`${root}${sep}`)) return null;
		return phys;
	};
	return {
		candidateIndexPhysicalPath: join(root, "accepted-receipts.index.candidate.json"),
		writeFile: (repoRelative: string, contents: string): void => {
			const phys = physicalFor(repoRelative);
			if (phys === null) throw new Error(`candidate sink refused escaping destination: ${repoRelative}`);
			mkdirSync(dirname(phys), { recursive: true });
			writeFileSync(phys, contents, "utf8");
			if (!writes.includes(phys)) writes.push(phys);
		},
		readFileIfExists: (repoRelative: string): string | null => {
			const phys = physicalFor(repoRelative);
			if (phys === null) return null;
			try {
				return existsSync(phys) ? readFileSync(phys, "utf8") : null;
			} catch {
				return null;
			}
		},
		stagedFiles: () => [...writes],
	};
}

export interface CiCandidatePrepResult {
	readonly candidate: CiCandidateOutcome;
	readonly stage: CiStage;
	readonly exit: number;
}

export interface CiCliIo {
	readonly stdout?: (s: string) => void;
	readonly repoRoot?: string;
	readonly snapshot?: Snapshot;
	readonly registrations?: readonly Registration[];
	readonly runner?: QualificationRunner;
	readonly environment?: EnvironmentPreflight;
	readonly clock?: () => string;
	readonly driftProbe?: () => DriftProbeResult;
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
	readonly candidateOutDir?: string;
	readonly shallow?: boolean;
}

interface ParsedCiArgs {
	ref: string;
	mode: CiMode;
	out: string | null;
	human: boolean;
	candidateOut: string | null;
	error: string | null;
}

function parseCiArgs(argv: readonly string[]): ParsedCiArgs {
	const out: ParsedCiArgs = {
		ref: "HEAD",
		mode: "check",
		out: null,
		human: false,
		candidateOut: null,
		error: null,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--ref") out.ref = argv[++i] ?? "";
		else if (a === "--mode") {
			const v = argv[++i] ?? "";
			if (v !== "check" && v !== "prepare-candidate") {
				return { ...out, error: `--mode must be check|prepare-candidate (got ${JSON.stringify(v)})` };
			}
			out.mode = v;
		} else if (a === "--out") out.out = argv[++i] ?? null;
		else if (a === "--human") out.human = true;
		else if (a === "--candidate-out") out.candidateOut = argv[++i] ?? null;
		else return { ...out, error: `unknown argument: ${a}` };
	}
	return out;
}

function reasonCodeList(reasons: readonly TypedReason[]): string[] {
	return [...new Set(reasons.map((r) => r.code))];
}

function emitOutcome(
	outcome: CiOutcome,
	write: (s: string) => void,
	parsed: ParsedCiArgs,
): void {
	const json = `${JSON.stringify(outcome, null, 2)}\n`;
	if (parsed.out !== null) {
		try {
			writeFileSync(parsed.out, json, "utf8");
		} catch {
			/* best-effort artifact; stdout still carries the outcome */
		}
	}
	if (parsed.human) write(`${formatCiHuman(outcome)}\n`);
	else write(json);
}

function invalidOutcome(parsed: ParsedCiArgs): CiOutcome {
	return {
		schema: CI_OUTCOME_SCHEMA,
		policyVersion: CI_POLICY_VERSION,
		mode: parsed.mode,
		ref: parsed.ref,
		evaluatedCommit: null,
		evaluatedTree: null,
		shallow: false,
		mandatory: {
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			resolved: false,
			reasons: [],
		},
		freshness: { verdict: "FAIL", applicability: null, observedScope: null, reasons: [] },
		reportOnly: [],
		candidate: null,
		stage: "INVALID_ARGUMENTS",
		exit: SELECTIVE_EXIT_INVALID_ARGUMENTS,
		reasonCodes: ["CI_INVALID_ARGUMENTS"],
		committedAcceptance: false,
	};
}

/**
 * The CI decision CLI. Read-only `check` is the default; `prepare-candidate`
 * is the opt-in bounded single-subject path (trusted context only, one attempt,
 * no retry). Always emits the versioned structured outcome on stdout (and to
 * `--out` when given). Exit codes reuse the incumbent CLI vocabulary:
 *   0  REUSE_CURRENT / CANDIDATE_PREPARED (preparation success, NOT CURRENT)
 *   1  FAILED (required freshness check FAIL, or candidate run failed)
 *   2  INVALID_ARGUMENTS
 *   3  BLOCKED (unresolved ref / unresolved mandatory policy / not eligible)
 */
export function runCiCli(argv: readonly string[], io: CiCliIo = {}): number {
	const write = io.stdout ?? ((s: string) => process.stdout.write(s));
	const parsed = parseCiArgs(argv);
	const emit = (outcome: CiOutcome): void => emitOutcome(outcome, write, parsed);

	if (parsed.error !== null) {
		const out = invalidOutcome(parsed);
		emit(out);
		return out.exit;
	}

	const repoRoot = io.repoRoot ?? process.cwd();
	const snapshot = io.snapshot ?? new GitSnapshot(repoRoot, parsed.ref);
	if (snapshot.commit === null || snapshot.tree === null) {
		const out: CiOutcome = {
			...invalidOutcome(parsed),
			evaluatedCommit: snapshot.commit,
			evaluatedTree: snapshot.tree,
			mandatory: {
				subjectId: CI_MANDATORY_SUBJECT_ID,
				scope: CI_MANDATORY_QUALIFICATION_SCOPE,
				resolved: false,
				reasons: [{ code: "CI_REF_UNRESOLVED", detail: parsed.ref }],
			},
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasonCodes: ["CI_REF_UNRESOLVED"],
		};
		emit(out);
		return out.exit;
	}

	const registrations = io.registrations ?? buildRegistrations();
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: io.registrations,
	});
	const resolution = resolveMandatoryPolicy(registrations);
	const shallow = io.shallow ?? detectShallowHistory(repoRoot);
	const freshness = evaluateCiFreshness({ report, resolution, shallow });
	const reportOnly = buildReportOnlyRoster(report, registrations);
	const baseReasonCodes = [...new Set([...resolution.reasons, ...freshness.reasons].map((r) => r.code))];

	if (parsed.mode === "check" || freshness.verdict === "PASS") {
		const pass = freshness.verdict === "PASS";
		const stage: CiStage = !resolution.ok ? "BLOCKED" : pass ? "REUSE_CURRENT" : "FAILED";
		const exit = !resolution.ok
			? SELECTIVE_EXIT_BLOCKED
			: pass
				? SELECTIVE_EXIT_OK
				: SELECTIVE_EXIT_QUALIFICATION_FAILURE;
		const out: CiOutcome = {
			schema: CI_OUTCOME_SCHEMA,
			policyVersion: CI_POLICY_VERSION,
			mode: parsed.mode,
			ref: parsed.ref,
			evaluatedCommit: snapshot.commit,
			evaluatedTree: snapshot.tree,
			shallow,
			mandatory: {
				subjectId: CI_MANDATORY_SUBJECT_ID,
				scope: CI_MANDATORY_QUALIFICATION_SCOPE,
				resolved: resolution.ok,
				reasons: resolution.reasons,
			},
			freshness,
			reportOnly,
			candidate: null,
			stage,
			exit,
			reasonCodes: baseReasonCodes,
			committedAcceptance: false,
		};
		emit(out);
		return out.exit;
	}
	return runPrepareCandidate({ parsed, io, repoRoot, snapshot, registrations, report, resolution, shallow, freshness, reportOnly, baseReasonCodes, emit });
}

function runPrepareCandidate(input: {
	readonly parsed: ParsedCiArgs;
	readonly io: CiCliIo;
	readonly repoRoot: string;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly report: StatusReport;
	readonly resolution: MandatoryPolicyResolution;
	readonly shallow: boolean;
	readonly freshness: CiFreshnessVerdict;
	readonly reportOnly: readonly CiReportOnlyRow[];
	readonly baseReasonCodes: readonly string[];
	readonly emit: (outcome: CiOutcome) => void;
}): number {
	const { parsed, io, repoRoot, snapshot, registrations, report, resolution, shallow, freshness, reportOnly, baseReasonCodes, emit } = input;
	const commit = snapshot.commit as string;
	const tree = snapshot.tree as string;
	if (shallow) {
		// A shallow / incomplete history cannot establish provenance: refuse to
		// execute any qualification attempt (fail closed, zero invocations).
		const out: CiOutcome = {
			schema: CI_OUTCOME_SCHEMA,
			policyVersion: CI_POLICY_VERSION,
			mode: parsed.mode,
			ref: parsed.ref,
			evaluatedCommit: commit,
			evaluatedTree: tree,
			shallow,
			mandatory: {
				subjectId: CI_MANDATORY_SUBJECT_ID,
				scope: CI_MANDATORY_QUALIFICATION_SCOPE,
				resolved: resolution.ok,
				reasons: resolution.reasons,
			},
			freshness,
			reportOnly,
			candidate: {
				stage: "BLOCKED",
				invokedCount: 0,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons: [{ code: "CI_SHALLOW_HISTORY_INCOMPLETE", detail: "shallow git history refused" }],
				stagedFiles: [],
			},
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			reasonCodes: [...new Set([...baseReasonCodes, "CI_SHALLOW_HISTORY_INCOMPLETE"])],
			committedAcceptance: false,
		};
		emit(out);
		return out.exit;
	}
	const runIdentity = deriveCiRunIdentity({ env: process.env, commit, tree });
	const environment = io.environment ?? preflightPinnedEnvironment(repoRoot);
	const runner = io.runner ?? spawnQualificationRunner({ repoRoot });
	const outDir = io.candidateOutDir ?? parsed.candidateOut ?? mkdtempSync(join(tmpdir(), "cq04-ci-"));
	const prep = prepareCiCandidate({
		report,
		snapshot,
		registrations,
		runIdentity,
		candidateOutDir: outDir,
		environment,
		runner,
		clock: io.clock ?? (() => new Date().toISOString()),
		driftProbe: io.driftProbe ?? (() => gitDriftProbe(repoRoot, commit, tree)),
		postRunContextProbe:
			io.postRunContextProbe ??
			((recorded, required) => gitContextConservationProbe(repoRoot, snapshot, required, recorded)),
		indexCustodyProbe: io.indexCustodyProbe ?? (() => gitAcceptedIndexCustodyProbe(repoRoot, snapshot)),
	});
	const out: CiOutcome = {
		schema: CI_OUTCOME_SCHEMA,
		policyVersion: CI_POLICY_VERSION,
		mode: parsed.mode,
		ref: parsed.ref,
		evaluatedCommit: commit,
		evaluatedTree: tree,
		shallow,
		mandatory: {
			subjectId: CI_MANDATORY_SUBJECT_ID,
			scope: CI_MANDATORY_QUALIFICATION_SCOPE,
			resolved: resolution.ok,
			reasons: resolution.reasons,
		},
		freshness,
		reportOnly,
		candidate: prep.candidate,
		stage: prep.stage,
		exit: prep.exit,
		reasonCodes: [...new Set([...baseReasonCodes, ...prep.candidate.reasons.map((r) => r.code)])],
		committedAcceptance: false,
	};
	emit(out);
	return prep.exit;
}

/** Human job summary derived from the SAME observation records (no new decision). */
export function formatCiHuman(outcome: CiOutcome): string {
	const lines: string[] = [];
	lines.push(`CQ-04 CI qualification (${outcome.schema}) policy=${outcome.policyVersion} mode=${outcome.mode}`);
	lines.push(`ref=${outcome.ref} commit=${outcome.evaluatedCommit ?? "unresolved"} tree=${outcome.evaluatedTree ?? "unresolved"}`);
	lines.push(
		`required=${outcome.mandatory.subjectId} scope=${outcome.mandatory.scope} freshness=${outcome.freshness.verdict} stage=${outcome.stage} exit=${outcome.exit}`,
	);
	if (outcome.candidate !== null) {
		lines.push(
			`candidate stage=${outcome.candidate.stage} invoked=${outcome.candidate.invokedCount} accepted=${outcome.candidate.candidateAccepted} committedAcceptance=false`,
		);
	}
	lines.push(`report-only subjects=${outcome.reportOnly.length}`);
	for (const r of outcome.reportOnly) {
		lines.push(
			`  - ${r.subjectId}: ${r.applicability}${r.supported ? "" : " (unsupported)"}${r.conservationControl ? " (conservation-control)" : ""}`,
		);
	}
	return lines.join("\n");
}

if (typeof import.meta !== "undefined" && (import.meta as { main?: boolean }).main === true) {
	process.exit(runCiCli(process.argv.slice(2)));
}


/** Classify a completed candidate run into the CI candidate stage vocabulary. */
function classifyCandidate(input: {
	readonly outcome: SubjectRunOutcome | null;
	readonly invoked: number;
	readonly sink: CiCandidateSink;
	readonly runIdentity: CiRunIdentity;
	readonly staged: readonly string[];
}): CiCandidatePrepResult {
	const { outcome, sink, runIdentity, staged } = input;
	if (outcome !== null && outcome.acceptance === "ACCEPTED" && outcome.published) {
		return {
			stage: "CANDIDATE_PREPARED",
			exit: SELECTIVE_EXIT_OK,
			candidate: {
				stage: "CANDIDATE_PREPARED",
				invokedCount: input.invoked,
				acceptanceId: outcome.successor?.acceptanceId ?? null,
				acceptedByAct: outcome.successor?.acceptedByAct ?? runIdentity.acceptedByAct,
				receiptPath: outcome.successor?.receiptPath ?? null,
				candidateIndexPath: sink.candidateIndexPhysicalPath,
				evidenceIdentity: outcome.successor?.receiptSha256 ?? null,
				candidateAccepted: true,
				reasons: [{ code: "CI_CANDIDATE_PREPARED_NOT_COMMITTED", detail: CI_MANDATORY_SUBJECT_ID }],
				stagedFiles: staged,
			},
		};
	}
	if (outcome === null || !outcome.invoked) {
		return {
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			candidate: {
				stage: "BLOCKED",
				invokedCount: input.invoked,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons: outcome?.acceptanceReasons ?? [{ code: "CI_MANDATORY_OUTCOME_MISSING" }],
				stagedFiles: staged,
			},
		};
	}
	return {
		stage: "FAILED",
		exit: SELECTIVE_EXIT_QUALIFICATION_FAILURE,
		candidate: {
			stage: "FAILED",
			invokedCount: input.invoked,
			acceptanceId: outcome.successor?.acceptanceId ?? null,
			acceptedByAct: outcome.successor?.acceptedByAct ?? null,
			receiptPath: outcome.successor?.receiptPath ?? null,
			candidateIndexPath: null,
			evidenceIdentity: null,
			candidateAccepted: false,
			reasons: outcome.acceptanceReasons,
			stagedFiles: staged,
		},
	};
}

/**
 * Drive ONE bounded single-subject candidate preparation for the frozen
 * mandatory subject. It reuses the incumbent selective execution seam whole
 * (plan -> one gate invocation -> post-run conservation -> candidate validation
 * by the status authority -> index custody recheck), with CI-owned acceptance
 * ownership and a disposable staging sink. The candidate is NEVER committed
 * acceptance: the tracked repository is untouched and the top-level outcome
 * preserves committedAcceptance=false.
 */
export function prepareCiCandidate(input: {
	readonly report: StatusReport;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
	readonly runIdentity: CiRunIdentity;
	readonly candidateOutDir: string;
	readonly environment: EnvironmentPreflight;
	readonly runner: QualificationRunner;
	readonly clock: () => string;
	readonly driftProbe?: () => DriftProbeResult;
	readonly postRunContextProbe?: ExecuteDeps["postRunContextProbe"];
	readonly indexCustodyProbe?: ExecuteDeps["indexCustodyProbe"];
}): CiCandidatePrepResult {
	const plan = buildSelectivePlan(input.report, {
		selected: [CI_MANDATORY_SUBJECT_ID],
		execute: true,
		limit: 1,
		environment: input.environment,
		registrations: input.registrations,
	});
	const entry = plan.entries.find((e) => e.subjectId === CI_MANDATORY_SUBJECT_ID) ?? null;

	if (entry !== null && entry.selectionAction === "REUSE") {
		return {
			stage: "REUSE_CURRENT",
			exit: SELECTIVE_EXIT_OK,
			candidate: {
				stage: "REUSE_CURRENT",
				invokedCount: 0,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons: [{ code: "CI_CANDIDATE_REUSE_CURRENT", detail: CI_MANDATORY_SUBJECT_ID }],
				stagedFiles: [],
			},
		};
	}
	if (entry === null || !entry.willExecute) {
		return {
			stage: "BLOCKED",
			exit: SELECTIVE_EXIT_BLOCKED,
			candidate: {
				stage: "BLOCKED",
				invokedCount: 0,
				acceptanceId: null,
				acceptedByAct: null,
				receiptPath: null,
				candidateIndexPath: null,
				evidenceIdentity: null,
				candidateAccepted: false,
				reasons:
					entry === null
						? [{ code: "CI_MANDATORY_NOT_IN_PLAN", detail: CI_MANDATORY_SUBJECT_ID }]
						: entry.reasons,
				stagedFiles: [],
			},
		};
	}

	const candidateRoot = `${CI_CANDIDATE_STAGING_ROOT}/${input.runIdentity.token}`;
	const sink = createCiCandidateSink(input.candidateOutDir);
	const deps: ExecuteDeps = {
		snapshot: input.snapshot,
		registrations: input.registrations,
		runner: input.runner,
		clock: input.clock,
		evidenceRoot: candidateRoot,
		acceptedByAct: input.runIdentity.acceptedByAct,
		acceptanceIdPrefix: CI_CANDIDATE_ACCEPTANCE_PREFIX,
		receiptPathFor: (subjectId: string, evidenceToken: string): string =>
			`${candidateRoot}/${subjectId}.${evidenceToken}.qualify-receipt.json`,
		driftProbe: input.driftProbe,
		postRunContextProbe: input.postRunContextProbe,
		indexCustodyProbe: input.indexCustodyProbe,
		readFileIfExists: sink.readFileIfExists,
		writeFile: sink.writeFile,
	};
	const result = executeSelectivePlan(plan, deps);
	const outcome = result.outcomes.find((o) => o.subjectId === CI_MANDATORY_SUBJECT_ID) ?? null;
	const staged = sink.stagedFiles();
	return classifyCandidate({ outcome, invoked: result.invocationCount, sink, input, staged });
}

