/**
 * ACT-CLINEMM-VTK-CQ-03 — deterministic SELECTIVE requalification workflow.
 *
 * DEVELOPMENT-ONLY. Adjacent to the incumbent read-only status authority
 * (`freshness-status.ts`), which remains the SOLE freshness decision-maker: this
 * module only consumes its observations and re-runs its evaluation over an
 * in-memory candidate snapshot to validate an acceptance.
 *
 * Default mode is a READ-ONLY PLAN. Actual execution requires an explicit
 * `--execute` flag AND an explicit `--select` subject. It never schedules, never
 * polls, never retries, never activates CI and never commits on the operator's
 * behalf. The flag authorises eligible runs in the selected bounded batch only.
 *
 * Supported route roster (frozen for this ACT): ONLY the incumbent canonical
 * gate-KERNEL receipt routes (`tools/formal-verification/qualify.sh --kernel
 * <id>`) whose registration declares a COMPLETE required-input closure. Every
 * other class is unsupported and is recorded with its reason (see
 * `unsupportedClassReason`). No generic interpreter or execution framework.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
	FixtureSnapshot,
	GitSnapshot,
	SUPPRESSED_OBSERVER,
	evaluateStatus,
	parseGateKernelReceipt,
	sha256Hex,
	inputClosureFingerprint,
	type ReceiptSelection,
	type Snapshot,
	type SnapshotOverride,
	type StatusReport,
	type SubjectObservation,
	type TypedReason,
} from "./freshness-status.ts";
import { KERNELS } from "../gate/kernels.ts";
import {
	ACCEPTED_RECEIPT_INDEX_PATH,
	ACCEPTED_RECEIPT_INDEX_SCHEMA,
	GATE_FLAKE_LOCK_PATH,
	GATE_PINNED_DAFNY_VERSION,
	GATE_PINNED_NODE_MAJOR,
	GATE_PINNED_SOLVER_VERSION,
	GATE_QUALIFY_ENTRY,
	buildRegistrations,
	type GateKernelBinding,
	type Registration,
} from "./registrations.ts";

export const SELECTIVE_SCHEMA = "cq03-selective-requalification-v1";
export const SELECTIVE_POLICY_VERSION = "cq03-selective-policy-v1";
export const SELECTIVE_ACCEPTED_BY_ACT = "ACT-CLINEMM-VTK-CQ-03-SELECTIVE-AUTOMATIC-REQUALIFICATION";

export type SelectionAction = "REUSE" | "RUN_CANDIDATE" | "DIAGNOSE" | "REPORT";

/** A fixed, repository-owned, allowlisted selector-to-entrypoint mapping. */
export interface SupportedRoute {
	readonly subjectId: string;
	readonly selectorKind: "kernel";
	readonly selectorValue: string;
	readonly entrypoint: string;
	readonly argv: readonly string[];
}

/**
 * Freeze the supported route roster: ONLY incumbent canonical gate-kernel
 * receipt routes with a COMPLETE registered required-input closure. The argv is
 * BUILT from the repository-owned kernel id — never parsed from, or executed
 * out of, receipt/manifest/status/filename content.
 */
export function supportedRouteRoster(
	registrations: readonly Registration[] = buildRegistrations(),
): readonly SupportedRoute[] {
	const out: SupportedRoute[] = [];
	for (const reg of registrations) {
		if (reg.kind !== "GATE_KERNEL") continue;
		const binding = reg.binding;
		if (binding === null || binding.kind !== "gate-canonical-receipt-json") continue;
		if (!hasCompleteRequiredInputClosure(binding)) continue;
		const prefix = "vtk-kernel.";
		if (!reg.subjectId.startsWith(prefix)) continue;
		const kernelId = reg.subjectId.slice(prefix.length);
		if (!KERNELS.some((k) => k.kernelId === kernelId)) continue;
		out.push({
			subjectId: reg.subjectId,
			selectorKind: "kernel",
			selectorValue: kernelId,
			entrypoint: GATE_QUALIFY_ENTRY,
			argv: ["--kernel", kernelId],
		});
	}
	return out;
}

/** The closure must declare the lockfile, both runners and the proof subjects. */
function hasCompleteRequiredInputClosure(binding: GateKernelBinding): boolean {
	if (binding.requiredInputs.length === 0) return false;
	const roles = new Set(binding.requiredInputs.map((i) => i.role));
	return (
		roles.has("overlay") &&
		roles.has("frozen-contract") &&
		roles.has("production-source") &&
		roles.has("lockfile") &&
		roles.has("runner")
	);
}

/**
 * Why every OTHER subject class is unsupported for this ACT. Recorded so the
 * roster is explicit rather than implied.
 */
export function unsupportedClassReason(reg: Registration): TypedReason | null {
	if (reg.kind === "GATE_KERNEL") {
		const b = reg.binding;
		if (b === null || b.kind !== "gate-canonical-receipt-json") {
			return { code: "UNSUPPORTED_ROUTE_UNKNOWN_BINDING", detail: reg.subjectId };
		}
		if (!hasCompleteRequiredInputClosure(b)) {
			return { code: "UNSUPPORTED_REQUIRED_INPUT_CLOSURE_INCOMPLETE", detail: reg.subjectId };
		}
		return null;
	}
	if (reg.kind === "GATE_TARGET") {
		return {
			code: "UNSUPPORTED_GATE_TARGET_ROUTE",
			detail: `${reg.subjectId}: target receipt text binding is not a gate-kernel receipt route; its receipt never records the load-bearing toolchain identity so the status authority cannot establish completeness (no CURRENT reachable)`,
		};
	}
	if (reg.kind === "ACT_LOCAL_QUALIFICATION") {
		return {
			code: "UNSUPPORTED_ACT_LOCAL_COMPILED_ARTIFACT",
			detail: `${reg.subjectId}: ACT-local manifest binding with an uncommitted compiled consumer artifact that is not commit-bound; route is a bespoke adapter, not a gate-kernel receipt route`,
		};
	}
	return {
		code: "UNSUPPORTED_NON_GATE_SUBJECT",
		detail: `${reg.subjectId}: no freshness binding and no registered requalification route`,
	};
}

/** Effective selected-environment preflight result (injectable for controls). */
export interface EnvironmentPreflight {
	readonly ok: boolean;
	readonly selectedEnvironment: string | null;
	readonly reasons: readonly TypedReason[];
}

/** A preflight that was never run cannot authorise execution. */
export const UNRUN_ENVIRONMENT_PREFLIGHT: EnvironmentPreflight = {
	ok: false,
	selectedEnvironment: null,
	reasons: [{ code: "ENVIRONMENT_PREFLIGHT_NOT_RUN" }],
};

export interface SelectivePlanOptions {
	readonly selected?: readonly string[];
	readonly execute?: boolean;
	readonly limit?: number;
	readonly environment?: EnvironmentPreflight;
	/** Injectable roster (W3 controls); defaults to the incumbent registrations. */
	readonly registrations?: readonly Registration[];
}

export interface PlanEntry {
	readonly subjectId: string;
	readonly applicability: SubjectObservation["applicability"]["status"];
	readonly scope: string | null;
	readonly supported: boolean;
	readonly route: SupportedRoute | null;
	readonly supportedReason: TypedReason | null;
	readonly dependencies: readonly string[];
	readonly dependencyBlocker: string | null;
	readonly readiness: SubjectObservation["readiness"]["status"];
	readonly selectionAction: SelectionAction;
	readonly willExecute: boolean;
	readonly reasons: readonly TypedReason[];
}

export interface SelectivePlan {
	readonly schema: typeof SELECTIVE_SCHEMA;
	readonly policyVersion: typeof SELECTIVE_POLICY_VERSION;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly execute: boolean;
	readonly limit: number;
	readonly selected: readonly string[];
	readonly environment: EnvironmentPreflight;
	readonly entries: readonly PlanEntry[];
}

/** Reasons that mark an UNKNOWN subject as "the missing baseline is understood". */
const UNDERSTOOD_UNKNOWN_CODES = new Set([
	"LEGACY_UNRECORDED_REQUIRED_INPUTS",
	"TOOLCHAIN_IDENTITY_INCOMPLETE",
]);

function diagnosisUnderstood(observation: SubjectObservation): boolean {
	const reasons = observation.applicability.reasons;
	return reasons.length > 0 && reasons.every((r) => UNDERSTOOD_UNKNOWN_CODES.has(r.code));
}

function explainBlock(input: {
	supported: boolean;
	supportedReason: TypedReason | null;
	dependencyBlocker: string | null;
	readiness: SubjectObservation["readiness"]["status"];
	explicitlySelected: boolean;
	execute: boolean;
	environment: EnvironmentPreflight;
}): TypedReason[] {
	const out: TypedReason[] = [];
	if (!input.supported) {
		out.push(input.supportedReason ?? { code: "UNSUPPORTED_SCOPE_NOT_IN_ROSTER" });
	}
	if (input.dependencyBlocker !== null) {
		out.push({ code: "BLOCKED_DEPENDENCY_NOT_CURRENT", detail: input.dependencyBlocker });
	}
	if (input.readiness !== "REGISTERED") {
		out.push({ code: "BLOCKED_ROUTE_NOT_READY", detail: input.readiness });
	}
	if (!input.explicitlySelected) out.push({ code: "BLOCKED_NOT_EXPLICITLY_SELECTED" });
	if (!input.execute) out.push({ code: "BLOCKED_DRY_RUN_ONLY" });
	if (!input.environment.ok) out.push(...input.environment.reasons);
	return out;
}

/**
 * Build the deterministic selection decision for every observed subject by
 * combining status, scope support, dependency completeness, execution readiness,
 * explicit request and the environment preflight.
 *
 * - CURRENT        -> REUSE (zero invocations, no receipt churn)
 * - STALE          -> RUN only when explicitly selected, supported, ready and preflighted
 * - UNKNOWN        -> DIAGNOSE; bounded qualification only when the missing baseline is understood
 * - NOT_QUALIFIED  -> REPORT (never silently create qualification beyond registered authority)
 */
export function buildSelectivePlan(
	report: StatusReport,
	options: SelectivePlanOptions = {},
): SelectivePlan {
	const registrations = options.registrations ?? buildRegistrations();
	const roster = supportedRouteRoster(registrations);
	const routeBySubject = new Map(roster.map((r) => [r.subjectId, r] as const));
	const regBySubject = new Map(registrations.map((r) => [r.subjectId, r] as const));
	const selected = [...(options.selected ?? [])];
	const selectedSet = new Set(selected);
	const execute = options.execute === true;
	const limit = Math.max(1, Math.floor(options.limit ?? 1));
	const environment = options.environment ?? UNRUN_ENVIRONMENT_PREFLIGHT;

	const statusBySubject = new Map(
		report.subjects.map((o) => [o.subjectId, o.applicability.status] as const),
	);

	const entries: PlanEntry[] = [];
	let budget = limit;

	for (const observation of report.subjects) {
		const subjectId = observation.subjectId;
		const status = observation.applicability.status;
		const scope = observation.applicability.scope ?? null;
		const reg = regBySubject.get(subjectId) ?? null;
		const route = routeBySubject.get(subjectId) ?? null;
		const supported = route !== null;
		const supportedReason = supported || reg === null ? null : unsupportedClassReason(reg);
		const dependencies = reg ? reg.dependencies : [];
		const unresolved = dependencies.filter((d) => statusBySubject.get(d) !== "CURRENT");
		const dependencyBlocker = unresolved.length > 0 ? unresolved.join(",") : null;
		const readiness = observation.readiness.status;
		const reasons: TypedReason[] = [];
		const explicitlySelected = selectedSet.has(subjectId);

		const canRun =
			supported &&
			dependencyBlocker === null &&
			readiness === "REGISTERED" &&
			explicitlySelected &&
			execute &&
			environment.ok;

		let action: SelectionAction;
		let willExecute = false;

		if (status === "CURRENT") {
			action = "REUSE";
			reasons.push({ code: "SELECTION_REUSE_CURRENT", detail: subjectId });
		} else if (status === "NOT_QUALIFIED") {
			action = "REPORT";
			reasons.push({ code: "SELECTION_REPORT_NOT_QUALIFIED", detail: subjectId });
		} else if (status === "UNKNOWN") {
			action = "DIAGNOSE";
			reasons.push({ code: "SELECTION_DIAGNOSE_UNKNOWN", detail: subjectId });
			if (!canRun) {
				reasons.push(
					...explainBlock({
						supported,
						supportedReason,
						dependencyBlocker,
						readiness,
						explicitlySelected,
						execute,
						environment,
					}),
				);
			} else if (!diagnosisUnderstood(observation)) {
				reasons.push({ code: "SELECTION_UNKNOWN_BASELINE_NOT_UNDERSTOOD", detail: subjectId });
			} else if (budget > 0) {
				action = "RUN_CANDIDATE";
				willExecute = true;
				budget -= 1;
				reasons.push({ code: "SELECTION_RUN_SELECTED_UNKNOWN_UNDERSTOOD", detail: subjectId });
			} else {
				reasons.push({ code: "SELECTION_BATCH_LIMIT_REACHED", detail: subjectId });
			}
		} else if (status === "STALE") {
			action = "RUN_CANDIDATE";
			reasons.push({ code: "SELECTION_STALE_CANDIDATE", detail: subjectId });
			if (!canRun) {
				reasons.push(
					...explainBlock({
						supported,
						supportedReason,
						dependencyBlocker,
						readiness,
						explicitlySelected,
						execute,
						environment,
					}),
				);
			} else if (budget > 0) {
				willExecute = true;
				budget -= 1;
				reasons.push({ code: "SELECTION_RUN_SELECTED_STALE", detail: subjectId });
			} else {
				reasons.push({ code: "SELECTION_BATCH_LIMIT_REACHED", detail: subjectId });
			}
		} else {
			action = "REPORT";
			reasons.push({ code: "SELECTION_REPORT_OTHER_STATUS", detail: `${subjectId}:${status}` });
		}

		entries.push({
			subjectId,
			applicability: status,
			scope,
			supported,
			route,
			supportedReason,
			dependencies,
			dependencyBlocker,
			readiness,
			selectionAction: action,
			willExecute,
			reasons,
		});
	}

	return {
		schema: SELECTIVE_SCHEMA,
		policyVersion: SELECTIVE_POLICY_VERSION,
		evaluatedCommit: report.evaluatedCommit,
		evaluatedTree: report.evaluatedTree,
		execute,
		limit,
		selected,
		environment,
		entries,
	};
}

// ---------------------------------------------------------------------------
// Execution seam (injectable so W3 controls never call a live gate)
// ---------------------------------------------------------------------------

export interface QualificationInvocation {
	readonly subjectId: string;
	readonly entrypoint: string;
	readonly argv: readonly string[];
}

/** Raw runner result — preserved verbatim. Independent of acceptance. */
export interface QualificationRunResult {
	readonly exitStatus: number | null;
	readonly signal: string | null;
	readonly timedOut: boolean;
	readonly stdout: string;
	readonly stderr: string;
	readonly receiptText: string | null;
}

export type QualificationRunner = (invocation: QualificationInvocation) => QualificationRunResult;

/** Drift probe: proves the executed subject is the exact committed subject, clean tree. */
export interface DriftProbeResult {
	readonly ok: boolean;
	readonly reasons: readonly TypedReason[];
}

export interface SuccessorAcceptance {
	readonly acceptanceId: string;
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly requestedScope: string;
	readonly receiptPath: string;
	readonly receiptSha256: string;
	readonly requiredScopes: readonly string[];
	readonly inputFingerprint: string;
	readonly acceptanceState: "ACCEPTED";
	readonly acceptedByAct: string;
	readonly qualifiedSubjectCommit: string;
	readonly qualifiedSubjectTree: string;
	readonly supersedesAcceptanceId: string | null;
}

export type AcceptanceOutcome = "ACCEPTED" | "REFUSED" | "NOT_ATTEMPTED";

export interface SubjectRunOutcome {
	readonly subjectId: string;
	readonly invoked: boolean;
	readonly invocation: QualificationInvocation | null;
	readonly run: QualificationRunResult | null;
	readonly acceptance: AcceptanceOutcome;
	readonly acceptanceReasons: readonly TypedReason[];
	readonly successor: SuccessorAcceptance | null;
	readonly candidateValidated: boolean;
	readonly published: boolean;
}

export interface SelectiveReport {
	readonly schema: typeof SELECTIVE_SCHEMA;
	readonly evaluatedCommit: string | null;
	readonly evaluatedTree: string | null;
	readonly startedAt: string;
	readonly finishedAt: string;
	readonly invocationCount: number;
	readonly outcomes: readonly SubjectRunOutcome[];
}

export interface ExecuteDeps {
	/** Pinned immutable snapshot (the committed subject to be measured). */
	readonly snapshot: Snapshot;
	/** Registration roster used to re-evaluate the candidate (sole authority). */
	readonly registrations: readonly Registration[];
	readonly runner: QualificationRunner;
	readonly clock: () => string;
	/** Deterministic receipt destination for the successor (ACT-owned evidence). */
	readonly receiptPathFor: (subjectId: string) => string;
	/** Clean-tree / exact-commit probe. Defaults to an always-ok fixture probe. */
	readonly driftProbe?: () => DriftProbeResult;
	/** Writes an ACT-owned file (receipt, then index). Absent => no publication. */
	readonly writeFile?: (path: string, contents: string) => void;
}

const OK_DRIFT: DriftProbeResult = { ok: true, reasons: [] };

/**
 * Deterministic successor acceptance id for a subject. One ACCEPTED entry per
 * subject/scope; the previous acceptance is superseded (lineage recorded, its
 * evidence file preserved byte-for-byte).
 */
function successorAcceptanceId(subjectId: string): string {
	const kernel = subjectId.startsWith("vtk-kernel.") ? subjectId.slice("vtk-kernel.".length) : subjectId;
	return `ACC-CQ03-${kernel.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}-001`;
}

interface CandidateInput {
	readonly subjectId: string;
	readonly receiptText: string;
	readonly receiptPath: string;
	readonly binding: GateKernelBinding;
	readonly registration: Registration;
	readonly snapshot: Snapshot;
	readonly registrations: readonly Registration[];
}

interface CandidateResult {
	readonly validated: boolean;
	readonly reasons: readonly TypedReason[];
	readonly successor: SuccessorAcceptance | null;
	readonly indexText: string | null;
}

/**
 * Build the successor acceptance + candidate index, then attach both as
 * in-memory overrides on a candidate snapshot and re-run the STATUS AUTHORITY.
 * Publication is permitted ONLY when the authority itself reports the exact
 * declared scope CURRENT from that coherent candidate pair.
 */
function validateCandidate(input: CandidateInput): CandidateResult {
	const reasons: TypedReason[] = [];
	const sha = sha256Hex(input.receiptText);
	const binding: GateKernelBinding = { ...input.binding, receiptPath: input.receiptPath };
	const parsed = parseGateKernelReceipt(input.receiptText, binding);
	if (!parsed.acceptanceValid) {
		return { validated: false, reasons: parsed.acceptanceReasons, successor: null, indexText: null };
	}
	const requiredPaths = input.binding.requiredInputs.map((r) => r.path);
	const fingerprint = inputClosureFingerprint(parsed.recordedInputs, requiredPaths);
	if (fingerprint === null) {
		reasons.push({ code: "ACCEPTED_RECEIPT_INPUT_CLOSURE_INCOMPLETE", detail: input.subjectId });
		return { validated: false, reasons, successor: null, indexText: null };
	}
	const commit = input.snapshot.commit;
	const tree = input.snapshot.tree;
	if (commit === null || tree === null) {
		reasons.push({ code: "ACCEPTED_RECEIPT_SUBJECT_PROVENANCE_UNAVAILABLE", detail: input.subjectId });
		return { validated: false, reasons, successor: null, indexText: null };
	}
	const declaredScope = input.registration.declaredScope;
	if (declaredScope === null) {
		reasons.push({ code: "ACCEPTED_RECEIPT_SCOPE_NOT_DECLARED", detail: input.subjectId });
		return { validated: false, reasons, successor: null, indexText: null };
	}

	const priorText = input.snapshot.readText(ACCEPTED_RECEIPT_INDEX_PATH);
	let priorEntries: AcceptedReceiptEntry[] = [];
	let schema: string = ACCEPTED_RECEIPT_INDEX_SCHEMA;
	if (priorText !== null) {
		try {
			const parsedIdx = JSON.parse(priorText) as { schema?: unknown; entries?: unknown };
			if (typeof parsedIdx.schema === "string") schema = parsedIdx.schema;
			if (Array.isArray(parsedIdx.entries)) priorEntries = parsedIdx.entries as AcceptedReceiptEntry[];
		} catch {
			reasons.push({ code: "ACCEPTED_INDEX_PARSE_ERROR", detail: ACCEPTED_RECEIPT_INDEX_PATH });
			return { validated: false, reasons, successor: null, indexText: null };
		}
	}

	const newId = successorAcceptanceId(input.subjectId);
	const superseded = priorEntries.find(
		(e) => e.subjectId === input.subjectId && e.acceptanceState === "ACCEPTED",
	);
	const successor: SuccessorAcceptance = {
		acceptanceId: newId,
		subjectId: input.subjectId,
		qualificationScope: declaredScope,
		requestedScope: declaredScope,
		receiptPath: input.receiptPath,
		receiptSha256: sha,
		requiredScopes: binding.requiredScopes,
		inputFingerprint: fingerprint,
		acceptanceState: "ACCEPTED",
		acceptedByAct: SELECTIVE_ACCEPTED_BY_ACT,
		qualifiedSubjectCommit: commit,
		qualifiedSubjectTree: tree,
		supersedesAcceptanceId: superseded?.acceptanceId ?? null,
	};
	// One deterministic ACTIVE acceptance per subject/scope: drop the superseded
	// ACCEPTED entry for THIS subject only, keep everything else untouched.
	const kept = priorEntries.filter(
		(e) => !(e.subjectId === input.subjectId && e.acceptanceState === "ACCEPTED"),
	);
	const nextEntries = [...kept, successor];
	const indexText = `${JSON.stringify({ schema, entries: nextEntries }, null, 2)}\n`;

	const overrides: Record<string, SnapshotOverride> = {
		[input.receiptPath]: { replaceText: input.receiptText },
		[ACCEPTED_RECEIPT_INDEX_PATH]: { replaceText: indexText },
	};
	const candidate = new FixtureSnapshot(input.snapshot, overrides);
	const candidateReport = evaluateStatus(candidate, {
		observer: SUPPRESSED_OBSERVER,
		registrations: input.registrations,
	});
	const obs = candidateReport.subjects.find((s) => s.subjectId === input.subjectId);
	if (obs === undefined) {
		reasons.push({ code: "CANDIDATE_SUBJECT_OBSERVATION_MISSING", detail: input.subjectId });
		return { validated: false, reasons, successor: null, indexText: null };
	}
	if (obs.applicability.status !== "CURRENT" || obs.applicability.scope !== declaredScope) {
		reasons.push({
			code: "CANDIDATE_NOT_CURRENT",
			detail: `${input.subjectId}:${obs.applicability.status}:${obs.applicability.scope ?? "none"}`,
		});
		return { validated: false, reasons, successor, indexText };
	}
	return { validated: true, reasons: [], successor, indexText };
}

/**
 * Execute the bounded, serial selection. One attempt per selected subject, no
 * retry, no fallback. The runner result is kept SEPARATE from acceptance: only
 * a complete genuine successful run whose candidate pair the status authority
 * reports CURRENT is published (receipt first, then index).
 */
export function executeSelectivePlan(plan: SelectivePlan, deps: ExecuteDeps): SelectiveReport {
	const startedAt = deps.clock();
	const toRun = plan.entries.filter((e) => e.willExecute).slice(0, plan.limit);
	const regBySubject = new Map(deps.registrations.map((r) => [r.subjectId, r] as const));
	const outcomes: SubjectRunOutcome[] = [];
	let invocationCount = 0;

	for (const entry of toRun) {
		const route = entry.route;
		const reg = regBySubject.get(entry.subjectId) ?? null;
		const invocation: QualificationInvocation | null =
			route === null
				? null
				: { subjectId: entry.subjectId, entrypoint: route.entrypoint, argv: route.argv };

		const drift = (deps.driftProbe ?? (() => OK_DRIFT))();
		if (!drift.ok || invocation === null || reg === null || reg.binding === null) {
			outcomes.push({
				subjectId: entry.subjectId,
				invoked: false,
				invocation,
				run: null,
				acceptance: "NOT_ATTEMPTED",
				acceptanceReasons: drift.ok
					? [{ code: "ROUTE_OR_REGISTRATION_UNAVAILABLE", detail: entry.subjectId }]
					: drift.reasons,
				successor: null,
				candidateValidated: false,
				published: false,
			});
			continue;
		}

		const run = deps.runner(invocation);
		invocationCount += 1;

		if (run.timedOut || run.signal !== null || run.exitStatus !== 0 || run.receiptText === null) {
			const reasons: TypedReason[] = [];
			if (run.timedOut) reasons.push({ code: "RUNNER_TIMEOUT", detail: entry.subjectId });
			if (run.signal !== null) {
				reasons.push({ code: "RUNNER_INTERRUPTED", detail: run.signal });
			}
			if (run.exitStatus !== 0 && !run.timedOut && run.signal === null) {
				reasons.push({ code: "RUNNER_NONZERO_EXIT", detail: String(run.exitStatus) });
			}
			if (run.receiptText === null) reasons.push({ code: "RUNNER_NO_RECEIPT_BYTES" });
			outcomes.push({
				subjectId: entry.subjectId,
				invoked: true,
				invocation,
				run,
				acceptance: "REFUSED",
				acceptanceReasons: reasons,
				successor: null,
				candidateValidated: false,
				published: false,
			});
			continue;
		}

		const receiptPath = deps.receiptPathFor(entry.subjectId);
		if (reg.binding.kind !== "gate-canonical-receipt-json") {
			outcomes.push({
				subjectId: entry.subjectId,
				invoked: true,
				invocation,
				run,
				acceptance: "REFUSED",
				acceptanceReasons: [{ code: "UNSUPPORTED_ROUTE_UNKNOWN_BINDING", detail: entry.subjectId }],
				successor: null,
				candidateValidated: false,
				published: false,
			});
			continue;
		}

		const candidate = validateCandidate({
			subjectId: entry.subjectId,
			receiptText: run.receiptText,
			receiptPath,
			binding: reg.binding,
			registration: reg,
			snapshot: deps.snapshot,
			registrations: deps.registrations,
		});

		let published = false;
		if (candidate.validated && candidate.indexText !== null && deps.writeFile !== undefined) {
			// Receipt FIRST so the index never points at absent/invalid evidence.
			deps.writeFile(receiptPath, run.receiptText);
			deps.writeFile(ACCEPTED_RECEIPT_INDEX_PATH, candidate.indexText);
			published = true;
		}

		outcomes.push({
			subjectId: entry.subjectId,
			invoked: true,
			invocation,
			run,
			acceptance: candidate.validated ? "ACCEPTED" : "REFUSED",
			acceptanceReasons: candidate.reasons,
			successor: candidate.validated ? candidate.successor : null,
			candidateValidated: candidate.validated,
			published,
		});
	}

	return {
		schema: SELECTIVE_SCHEMA,
		evaluatedCommit: plan.evaluatedCommit,
		evaluatedTree: plan.evaluatedTree,
		startedAt,
		finishedAt: deps.clock(),
		invocationCount,
		outcomes,
	};
}

// ---------------------------------------------------------------------------
// Human rendering of the same records
// ---------------------------------------------------------------------------

export function formatPlanHuman(plan: SelectivePlan): string {
	const lines: string[] = [];
	lines.push(`selective-requalification plan (${plan.schema})`);
	lines.push(`  commit/candidate: ${plan.evaluatedCommit ?? "unresolved"}`);
	lines.push(`  execute: ${plan.execute}   limit: ${plan.limit}   selected: [${plan.selected.join(",")}]`);
	lines.push(`  environment: ${plan.environment.ok ? "OK" : "NOT-READY"} (${plan.environment.selectedEnvironment ?? "unset"})`);
	lines.push("");
	for (const e of plan.entries) {
		const willRun = e.willExecute ? " RUN" : "";
		lines.push(
			`${e.subjectId}  ${e.applicability}  action=${e.selectionAction}${willRun}  supported=${e.supported}  ready=${e.readiness}`,
		);
		for (const r of e.reasons) {
			lines.push(`    - ${r.code}${r.detail ? `: ${r.detail}` : ""}`);
		}
	}
	return lines.join("\n");
}

export function formatReportHuman(report: SelectiveReport): string {
	const lines: string[] = [];
	lines.push(`selective-requalification report (${report.schema})`);
	lines.push(`  commit/candidate: ${report.evaluatedCommit ?? "unresolved"}`);
	lines.push(`  invocations: ${report.invocationCount}`);
	lines.push(`  window: ${report.startedAt} .. ${report.finishedAt}`);
	lines.push("");
	for (const o of report.outcomes) {
		lines.push(`${o.subjectId}  invoked=${o.invoked}  acceptance=${o.acceptance}  published=${o.published}`);
		if (o.invocation !== null) lines.push(`    - cmd: ${o.invocation.entrypoint} ${o.invocation.argv.join(" ")}`);
		if (o.run !== null) {
			lines.push(`    - exit=${o.run.exitStatus} signal=${o.run.signal} timedOut=${o.run.timedOut}`);
		}
		for (const r of o.acceptanceReasons) {
			lines.push(`    - ${r.code}${r.detail ? `: ${r.detail}` : ""}`);
		}
	}
	return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Real execution seams — pinned environment preflight, git drift probe, spawn
// runner. ALL of them use FIXED repository-owned arguments; nothing from a
// receipt, manifest, status, filename or other untrusted content is executed.
// ---------------------------------------------------------------------------

function firstLine(text: string): string | null {
	const line = text
		.split(/\r?\n/)
		.map((l) => l.trim())
		.find((l) => l.length > 0);
	return line ?? null;
}

/**
 * Preflight the SELECTED qualification environment (the registered pinned nix
 * devShell). Reports the OBSERVED effective tool identities; a mismatch with a
 * declared pin is a typed NOT-READY reason, never a silent downgrade.
 */
export function preflightPinnedEnvironment(repoRoot: string, timeoutMs = 120_000): EnvironmentPreflight {
	const reasons: TypedReason[] = [];
	const shell = spawnSync(
		"nix",
		[
			"develop",
			"--offline",
			"path:./tools/formal-verification",
			"--command",
			"bash",
			"-c",
			"dafny --version; z3 --version; node --version; bun --version",
		],
		{ cwd: repoRoot, encoding: "utf8", timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
	);
	if (shell.error !== undefined || shell.status !== 0) {
		reasons.push({
			code: "PINNED_ENVIRONMENT_NOT_RESOLVED",
			detail: String(shell.status ?? shell.error?.message ?? "unknown"),
		});
		return { ok: false, selectedEnvironment: null, reasons };
	}
	const lines = (shell.stdout ?? "")
		.split(/\r?\n/)
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	const dafny = lines.find((l) => /^\d+\.\d+\.\d+$/.test(l)) ?? null;
	const z3Line = lines.find((l) => l.startsWith("Z3 version")) ?? null;
	const z3Match = z3Line !== null ? /Z3 version (\d+\.\d+\.\d+)/.exec(z3Line) : null;
	const z3 = z3Match !== null ? z3Match[1] : null;
	const nodeLine = lines.find((l) => l.startsWith("v")) ?? null;
	const nodeMajor = nodeLine !== null ? /^v(\d+)\./.exec(nodeLine)?.[1] ?? null : null;
	const bunLine = lines.find((l) => /^\d+\.\d+\.\d+$/.test(l) && l !== dafny) ?? null;
	if (dafny === null || dafny !== GATE_PINNED_DAFNY_VERSION) {
		reasons.push({ code: "PINNED_DAFNY_MISMATCH", detail: `${dafny ?? "absent"}!=${GATE_PINNED_DAFNY_VERSION}` });
	}
	if (z3 === null || z3 !== GATE_PINNED_SOLVER_VERSION) {
		reasons.push({ code: "PINNED_SOLVER_MISMATCH", detail: `${z3 ?? "absent"}!=${GATE_PINNED_SOLVER_VERSION}` });
	}
	if (nodeMajor === null || nodeMajor !== GATE_PINNED_NODE_MAJOR) {
		reasons.push({
			code: "PINNED_NODE_MISMATCH",
			detail: `${nodeMajor ?? "absent"}!=major ${GATE_PINNED_NODE_MAJOR}`,
		});
	}
	if (bunLine === null) reasons.push({ code: "BUN_UNAVAILABLE" });
	return {
		ok: reasons.length === 0,
		selectedEnvironment: `pinned-nix-flake:${GATE_FLAKE_LOCK_PATH}`,
		reasons,
	};
}

/**
 * Drift probe: proves the executed subject is the exact committed subject with
 * a clean TRACKED tree. Untracked foreign residue may remain (it is reported by
 * the status authority separately, never promoted into proof).
 */
export function gitDriftProbe(repoRoot: string, expectedCommit: string, expectedTree: string): DriftProbeResult {
	const rev = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8", timeout: 15_000 });
	const tree = spawnSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: repoRoot, encoding: "utf8", timeout: 15_000 });
	const porcelain = spawnSync("git", ["status", "--porcelain", "--untracked-files=no"], {
		cwd: repoRoot,
		encoding: "utf8",
		timeout: 15_000,
	});
	const reasons: TypedReason[] = [];
	const head = (rev.stdout ?? "").trim();
	const treeId = (tree.stdout ?? "").trim();
	if (rev.status !== 0 || head !== expectedCommit) {
		reasons.push({ code: "SUBJECT_COMMIT_DRIFT", detail: `${head || "unresolved"}!=${expectedCommit}` });
	}
	if (tree.status !== 0 || treeId !== expectedTree) {
		reasons.push({ code: "SUBJECT_TREE_DRIFT", detail: `${treeId || "unresolved"}!=${expectedTree}` });
	}
	if (porcelain.status !== 0 || (porcelain.stdout ?? "").trim().length > 0) {
		reasons.push({
			code: "TRACKED_WORKTREE_DIRTY",
			detail: firstLine(porcelain.stdout ?? "") ?? "status-unavailable",
		});
	}
	return { ok: reasons.length === 0, reasons };
}

export interface SpawnRunnerOptions {
	readonly repoRoot: string;
	readonly timeoutMs?: number;
	readonly env?: Readonly<Record<string, string>>;
}

/** Reject anything that is not an allowlisted kernel invocation. */
function assertAllowlistedInvocation(invocation: QualificationInvocation): void {
	if (invocation.entrypoint !== GATE_QUALIFY_ENTRY) {
		throw new Error(`unlisted entrypoint: ${invocation.entrypoint}`);
	}
	if (invocation.argv.length !== 2 || invocation.argv[0] !== "--kernel") {
		throw new Error(`unlisted argv: ${JSON.stringify(invocation.argv)}`);
	}
	const kernelId = invocation.argv[1] as string;
	if (!KERNELS.some((k) => k.kernelId === kernelId)) {
		throw new Error(`unlisted kernel selector: ${kernelId}`);
	}
}

/**
 * The real qualification runner: spawns the pinned devShell and the incumbent
 * gate entrypoint for ONE allowlisted kernel selection, capturing the receipt
 * to an isolated temp file. No retry, no shell string interpolation.
 */
export function spawnQualificationRunner(options: SpawnRunnerOptions): QualificationRunner {
	const timeoutMs = options.timeoutMs ?? 1_800_000;
	return (invocation: QualificationInvocation): QualificationRunResult => {
		assertAllowlistedInvocation(invocation);
		const receiptPath = join(tmpdir(), `cq03-qualify-${process.pid}-${Date.now()}.receipt.json`);
		const r = spawnSync(
			"nix",
			[
				"develop",
				"--offline",
				"path:./tools/formal-verification",
				"--command",
				"bash",
				invocation.entrypoint,
				...invocation.argv,
			],
			{
				cwd: options.repoRoot,
				env: { ...process.env, ...(options.env ?? {}), RECEIPT_OUT: receiptPath },
				encoding: "utf8",
				timeout: timeoutMs,
				maxBuffer: 128 * 1024 * 1024,
			},
		);
		let receiptText: string | null = null;
		try {
			if (existsSync(receiptPath)) receiptText = readFileSync(receiptPath, "utf8");
		} catch {
			receiptText = null;
		}
		const errCode = (r.error as NodeJS.ErrnoException | undefined)?.code;
		return {
			exitStatus: r.status ?? null,
			signal: r.signal ?? null,
			timedOut: errCode === "ETIMEDOUT",
			stdout: r.stdout ?? "",
			stderr: r.stderr ?? "",
			receiptText,
		};
	};
}

// ---------------------------------------------------------------------------
// CLI — development-only, read-only by default
// ---------------------------------------------------------------------------

export interface CliIo {
	readonly stdout?: (s: string) => void;
	readonly repoRoot?: string;
	readonly snapshot?: Snapshot;
	readonly registrations?: readonly Registration[];
	readonly runner?: QualificationRunner;
	readonly clock?: () => string;
	readonly driftProbe?: () => DriftProbeResult;
	readonly writeFile?: (path: string, contents: string) => void;
	readonly environment?: EnvironmentPreflight;
}

interface ParsedArgs {
	ref: string;
	selected: string[];
	execute: boolean;
	limit: number;
	out: string | null;
	human: boolean;
	receiptDir: string | null;
	error: string | null;
}

function parseCliArgs(argv: readonly string[]): ParsedArgs {
	const out: ParsedArgs = {
		ref: "HEAD",
		selected: [],
		execute: false,
		limit: 1,
		out: null,
		human: false,
		receiptDir: null,
		error: null,
	};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i];
		if (a === "--ref") out.ref = argv[++i] ?? "";
		else if (a === "--execute") out.execute = true;
		else if (a === "--human") out.human = true;
		else if (a === "--select") {
			const v = argv[++i] ?? "";
			out.selected.push(...v.split(",").map((s) => s.trim()).filter((s) => s.length > 0));
		} else if (a === "--limit") {
			const n = Number(argv[++i]);
			if (!Number.isFinite(n) || n < 1) return { ...out, error: "--limit must be a positive integer" };
			out.limit = Math.floor(n);
		} else if (a === "--out") out.out = argv[++i] ?? null;
		else if (a === "--receipt-dir") out.receiptDir = argv[++i] ?? null;
		else return { ...out, error: `unknown argument: ${a}` };
	}
	if (out.execute && out.selected.length === 0) {
		return { ...out, error: "--execute requires an explicit --select <subjectId>; an empty selection is not success" };
	}
	if (out.execute && out.receiptDir === null) {
		return { ...out, error: "--execute requires --receipt-dir <act-owned-evidence-dir> for successor receipts" };
	}
	return out;
}

/**
 * The selective workflow CLI.
 *
 *   plan (default, READ-ONLY):   bun tools/formal-verification/status/selective-requalify.ts [--ref <c>] [--human]
 *   bounded execution (opt-in):  ... --execute --select <subjectId> --receipt-dir <dir> [--limit N]
 *
 * Unknown arguments fail closed. Nothing from a receipt, manifest, status or
 * filename is ever executed: argv is built from the repository-owned kernel id.
 */
export function runCli(argv: readonly string[], io: CliIo = {}): number {
	const write = io.stdout ?? ((s: string) => process.stdout.write(s));
	const parsed = parseCliArgs(argv);
	if (parsed.error !== null) {
		write(`error: ${parsed.error}\n`);
		return 2;
	}
	const repoRoot = io.repoRoot ?? process.cwd();
	const snapshot = io.snapshot ?? new GitSnapshot(repoRoot, parsed.ref);
	if (snapshot.commit === null) {
		write(`error: cannot resolve ref ${JSON.stringify(parsed.ref)} to a commit\n`);
		return 2;
	}
	const registrations = io.registrations ?? buildRegistrations();
	const report = evaluateStatus(snapshot, {
		observer: SUPPRESSED_OBSERVER,
		registrations: io.registrations,
	});
	const environment =
		io.environment ?? (parsed.execute ? preflightPinnedEnvironment(repoRoot) : UNRUN_ENVIRONMENT_PREFLIGHT);
	const plan = buildSelectivePlan(report, {
		selected: parsed.selected,
		execute: parsed.execute,
		limit: parsed.limit,
		environment,
		registrations: io.registrations,
	});
	const planJson = `${JSON.stringify(plan, null, 2)}\n`;
	if (parsed.out !== null) writeFileSync(parsed.out, planJson, "utf8");
	if (parsed.human) write(`${formatPlanHuman(plan)}\n`);
	else write(planJson);

	if (!parsed.execute) return 0;

	const receiptDir = parsed.receiptDir as string;
	const runner = io.runner ?? spawnQualificationRunner({ repoRoot });
	const receiptPathFor = (subjectId: string): string => `${receiptDir}/${subjectId}.qualify-receipt.json`;
	const driftProbe =
		io.driftProbe ?? (() => gitDriftProbe(repoRoot, snapshot.commit as string, snapshot.tree ?? ""));
	const writeFile =
		io.writeFile ??
		((p: string, c: string) => {
			mkdirSync(dirname(p), { recursive: true });
			writeFileSync(p, c, "utf8");
		});
	const result = executeSelectivePlan(plan, {
		snapshot,
		registrations,
		runner,
		clock: io.clock ?? (() => new Date().toISOString()),
		receiptPathFor,
		driftProbe,
		writeFile,
	});
	write(`${JSON.stringify(result, null, 2)}\n`);
	const plannedRuns = plan.entries.filter((e) => e.willExecute).length;
	if (plannedRuns === 0) return 0;
	const accepted = result.outcomes.some((o) => o.acceptance === "ACCEPTED");
	return accepted ? 0 : 1;
}

if (typeof import.meta !== "undefined" && (import.meta as { main?: boolean }).main === true) {
	process.exit(runCli(process.argv.slice(2)));
}
