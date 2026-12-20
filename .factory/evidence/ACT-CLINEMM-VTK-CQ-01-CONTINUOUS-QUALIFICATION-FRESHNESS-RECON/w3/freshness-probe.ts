#!/usr/bin/env bun
/**
 * ACT-CLINEMM-VTK-CQ-01 — W3 executable qualification-freshness probe.
 *
 * DEVELOPMENT-ONLY WITNESS. It is NOT a runtime dependency, NOT a default gate,
 * NOT a CI check and installs no scheduler. It mutates nothing: every input is
 * read from the GIT OBJECT STORE of the evaluated subject (`git cat-file blob
 * <ref>:<path>`), so a dirty working tree can never substitute for an immutable
 * committed subject, and a control can never be produced by editing the
 * canonical checkout.
 *
 * Usage:
 *   bun .factory/evidence/ACT-CLINEMM-VTK-CQ-01-.../w3/freshness-probe.ts \
 *     --repo-root <dir> --census <census.json> [--fixture <fixture.json>] [--out <file>]
 *
 * The probe is deterministic and read-only. It executes NO command supplied by
 * the manifest: the only subprocesses are `git cat-file blob` (reading) and a
 * FIXED, hard-coded table of version queries for the recorded tool identities.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export type FreshnessStatus = "CURRENT" | "STALE" | "UNKNOWN" | "NOT_QUALIFIED";

export interface TypedReason {
	readonly code: string;
	readonly detail?: string;
}

export interface Override {
	readonly op: "append" | "delete" | "rename";
	readonly text?: string;
	readonly to?: string;
}

export interface ReceiptOverride {
	readonly delete?: boolean;
	readonly setVerdict?: string;
	readonly setScope?: string;
	readonly setSubjectToken?: string;
}

export interface Fixture {
	readonly fixtureId?: string;
	readonly subjectRef?: string;
	readonly overrides?: Record<string, Override>;
	readonly observedTools?: Record<string, string>;
	readonly suppressTools?: readonly string[];
	readonly receiptOverrides?: Record<string, ReceiptOverride>;
	readonly closureOverrides?: Record<string, string>;
}

function sha256(data: Buffer | string): string {
	return createHash("sha256").update(data).digest("hex");
}

/**
 * FIXED tool-identity probes. A manifest can NAME which of these identities is
 * load-bearing for a subject; it can never supply the command.
 */
const TOOL_PROBES: Record<string, { kind: "version" | "installed-manifest" | "path-exists" }> = {
	dafny: { kind: "version" },
	bun: { kind: "version" },
	node: { kind: "version" },
	lemmascript: { kind: "installed-manifest" },
	z3_path: { kind: "path-exists" },
};

const INSTALLED_LEMMASCRIPT_MANIFEST =
	"tools/formal-verification/node_modules/lemmascript/package.json";

function observeTool(repoRoot: string, name: string, recordedValue: string | null): string | null {
	const probe = TOOL_PROBES[name];
	if (!probe) return null;
	if (probe.kind === "version") {
		const r = spawnSync(name, ["--version"], { encoding: "utf8" });
		if (r.status !== 0) return null;
		const line = (r.stdout ?? "").trim().split("\n")[0] ?? "";
		return line.length > 0 ? line : null;
	}
	if (probe.kind === "installed-manifest") {
		const p = resolve(repoRoot, INSTALLED_LEMMASCRIPT_MANIFEST);
		if (!existsSync(p)) return null;
		try {
			const json = JSON.parse(readFileSync(p, "utf8")) as { version?: string };
			return typeof json.version === "string" ? json.version : null;
		} catch {
			return null;
		}
	}
	// path-exists: the recorded identity IS a path; observable only if that file
	// exists as a regular readable file on this host.
	if (recordedValue === null || recordedValue.length === 0) return null;
	try {
		return statSync(recordedValue).isFile() ? recordedValue : null;
	} catch {
		return null;
	}
}

export function observeTools(
	repoRoot: string,
	names: readonly string[],
	recorded: Record<string, string | null>,
	fixture: Fixture,
): Record<string, string | null> {
	const out: Record<string, string | null> = {};
	for (const name of names) {
		const override = fixture.observedTools?.[name];
		if (override !== undefined) {
			out[name] = override;
			continue;
		}
		if (fixture.suppressTools?.includes(name)) {
			out[name] = null;
			continue;
		}
		out[name] = observeTool(repoRoot, name, recorded[name] ?? null);
	}
	return out;
}

/**
 * Read-only snapshot of the evaluated subject, backed by the GIT OBJECT STORE.
 * Fixture overrides are applied to this in-memory view only.
 */
export class SubjectSnapshot {
	private readonly cache = new Map<string, Buffer | null>();
	private readonly overrides: Record<string, Override>;

	constructor(
		private readonly repoRoot: string,
		readonly ref: string,
		fixture: Fixture,
	) {
		this.overrides = fixture.overrides ?? {};
	}

	private rawRead(path: string): Buffer | null {
		const hit = this.cache.get(path);
		if (hit !== undefined) return hit;
		const r = spawnSync("git", ["cat-file", "blob", `${this.ref}:${path}`], {
			cwd: this.repoRoot,
			maxBuffer: 64 * 1024 * 1024,
		});
		const value = r.status === 0 ? (r.stdout as Buffer) : null;
		this.cache.set(path, value);
		return value;
	}

	/** Bytes of `path` in the evaluated subject, after fixture overrides. */
	read(path: string): Buffer | null {
		const ov = this.overrides[path];
		if (ov) {
			if (ov.op === "delete" || ov.op === "rename") return null;
			const base = this.rawRead(path);
			if (base === null) return null;
			return Buffer.concat([
				base,
				Buffer.from(ov.text ?? "\n// cq01 control mutation\n", "utf8"),
			]);
		}
		return this.rawRead(path);
	}
}

export interface FreshnessBinding {
	readonly receiptKind: "sha256-manifest" | "gate-canonical-receipt-json" | "none";
	readonly receiptPath?: string;
	readonly requiredScope?: string;
	readonly requiredAdditionalScopes?: readonly string[];
	readonly receiptSubjectToken?: string;
	readonly manifestSectionBases?: Record<string, string>;
	readonly manifestExcludeSections?: readonly string[];
	/**
	 * Tool identities recorded OUTSIDE the manifest text (e.g. a committed
	 * verification log). Registered explicitly so the recorded half is never
	 * guessed; the observed half still comes from the FIXED probe table.
	 */
	readonly recordedToolsFixed?: Record<string, string>;
	/**
	 * Load-bearing inputs the repository deliberately does NOT commit (a
	 * gitignored compiled build artifact, for example). Their identity can only
	 * be observed from the mutable working tree, so they can never establish an
	 * immutable committed-subject receipt: the probe still compares the recorded
	 * digest against the working-tree bytes (so a changed artifact IS reported)
	 * but emits INPUT_NOT_COMMIT_BOUND, which never yields CURRENT.
	 */
	readonly uncommittedArtifactPaths?: readonly string[];
	readonly overlayId?: string;
	readonly overlayPath?: string;
	readonly frozenContractPath?: string;
	readonly productionSourcePaths?: readonly string[];
	readonly lockfilePath?: string;
	readonly toolIdentities?: readonly string[];
	readonly dependencyClosure?: string;
	readonly dependencies?: readonly string[];
	readonly requalificationEntry?: string | null;
}

export interface CensusSubject {
	readonly subjectId: string;
	readonly freshnessBinding?: FreshnessBinding | null;
}

export interface SubjectResult {
	readonly subjectId: string;
	readonly status: FreshnessStatus;
	readonly coverage: "PROBE_COVERED" | "OUT_OF_PROBE_COVERAGE";
	readonly typedReasons: TypedReason[];
	readonly changedInputs: string[];
	readonly missingInputs: string[];
	readonly inspectedInputs: number;
	readonly observedTools?: Record<string, string | null>;
	readonly recordedTools?: Record<string, string | null>;
	readonly receipt: {
		readonly path: string | null;
		readonly kind: string | null;
		readonly sha256: string | null;
		readonly verdict: string | null;
		readonly scope: string | null;
	};
	readonly dependencyClosure: string | null;
	readonly dependencies: readonly string[];
	readonly action: string;
}

const SEVERITY: Record<FreshnessStatus, number> = {
	CURRENT: 0,
	STALE: 1,
	UNKNOWN: 2,
	NOT_QUALIFIED: 3,
};

/** W2 minimal action mapping — deterministic and explainable. */
function actionFor(status: FreshnessStatus, reasons: readonly TypedReason[]): string {
	switch (status) {
		case "CURRENT":
			return "REUSE_NO_PROOF_RUN";
		case "STALE":
			return reasons.some((r) => r.code === "DEPENDENCY_INVALIDATED")
				? "SURFACE_DEPENDENT_REQUALIFICATION_CANDIDATE"
				: "QUEUE_REGISTERED_REQUALIFICATION_CANDIDATE";
		case "UNKNOWN":
			return reasons.some((r) => r.code === "DEPENDENCY_CLOSURE_UNKNOWN")
				? "REGISTER_MISSING_DEPENDENCY_OR_RECON"
				: "ACQUIRE_MISSING_EVIDENCE_OR_RECON";
		case "NOT_QUALIFIED":
			return "REPORT_ACCURATELY_NO_AUTOMATIC_PROOF_CAMPAIGN";
	}
}

interface ReceiptLoad {
	readonly receiptPath: string | null;
	readonly kind: string | null;
	readonly sha256: string | null;
	readonly verdict: string | null;
	readonly scope: string | null;
	readonly recordedInputs: Record<string, string>;
	readonly recordedTools: Record<string, string | null>;
	readonly reasons: TypedReason[];
}

const EMPTY_RECEIPT: ReceiptLoad = {
	receiptPath: null,
	kind: null,
	sha256: null,
	verdict: null,
	scope: null,
	recordedInputs: {},
	recordedTools: {},
	reasons: [],
};

function parseSha256Manifest(
	text: string,
	binding: FreshnessBinding,
): { inputs: Record<string, string>; problems: TypedReason[] } {
	const inputs: Record<string, string> = {};
	const problems: TypedReason[] = [];
	const bases = binding.manifestSectionBases ?? {};
	const excluded = new Set(binding.manifestExcludeSections ?? []);
	let currentBase: string | null = null;
	let skipping = false;
	for (const rawLine of text.split("\n")) {
		const line = rawLine.trim();
		if (line.length === 0) continue;
		if (line.startsWith("#")) {
			// Section headers are matched by their leading text against the
			// registered section->base mapping. A registered-but-excluded section
			// (non-input evidence) is skipped silently; an unregistered section is
			// a typed problem so a listed input can never be silently dropped.
			const matched = Object.keys(bases).find((prefix) => line.startsWith(prefix));
			if (matched !== undefined && excluded.has(matched)) {
				skipping = true;
				currentBase = null;
			} else {
				skipping = false;
				currentBase = matched !== undefined ? (bases[matched] ?? null) : null;
			}
			continue;
		}
		const m = /^([0-9a-f]{64})\s+(\S.*)$/.exec(line);
		if (!m) {
			problems.push({ code: "MANIFEST_LINE_UNPARSEABLE", detail: line.slice(0, 80) });
			continue;
		}
		if (skipping) continue; // registered-but-excluded section (non-input evidence)
		const digest = m[1]!;
		const listed = m[2]!.trim();
		if (currentBase === null) {
			// A listed path outside a registered section cannot be resolved to a
			// canonical repository path; it is skipped rather than guessed.
			problems.push({ code: "MANIFEST_SECTION_UNREGISTERED", detail: listed });
			continue;
		}
		const rel = listed.replace(/^\.\//, "");
		const repoPath = currentBase.length === 0 ? rel : `${currentBase}/${rel}`;
		if (inputs[repoPath] !== undefined && inputs[repoPath] !== digest) {
			problems.push({ code: "MANIFEST_DUPLICATE_CONFLICT", detail: repoPath });
			continue;
		}
		inputs[repoPath] = digest;
	}
	return { inputs, problems };
}

function loadReceipt(
	subject: CensusSubject,
	binding: FreshnessBinding,
	snapshot: SubjectSnapshot,
	fixture: Fixture,
): ReceiptLoad {
	if (binding.receiptKind === "none") {
		return { ...EMPTY_RECEIPT, reasons: [] };
	}
	const receiptPath = binding.receiptPath ?? null;
	if (receiptPath === null) {
		return { ...EMPTY_RECEIPT, reasons: [{ code: "RECEIPT_NOT_DECLARED" }] };
	}
	const ov = fixture.receiptOverrides?.[subject.subjectId];
	if (ov?.delete) {
		return {
			...EMPTY_RECEIPT,
			receiptPath,
			kind: binding.receiptKind,
			reasons: [{ code: "RECEIPT_ABSENT", detail: receiptPath }],
		};
	}
	const bytes = snapshot.read(receiptPath);
	if (bytes === null) {
		return {
			...EMPTY_RECEIPT,
			receiptPath,
			kind: binding.receiptKind,
			reasons: [{ code: "RECEIPT_ABSENT", detail: receiptPath }],
		};
	}
	const digest = sha256(bytes);
	const text = bytes.toString("utf8");

	if (binding.receiptKind === "sha256-manifest") {
		const reasons: TypedReason[] = [];
		if (binding.receiptSubjectToken !== undefined && !text.includes(binding.receiptSubjectToken)) {
			reasons.push({
				code: "RECEIPT_SUBJECT_MISMATCH",
				detail: `receipt does not name ${binding.receiptSubjectToken}`,
			});
		}
		const parsed = parseSha256Manifest(text, binding);
		reasons.push(...parsed.problems);
		return {
			receiptPath,
			kind: binding.receiptKind,
			sha256: digest,
			verdict: reasons.length === 0 ? "PASS" : "INVALID",
			scope: binding.requiredScope ?? null,
			recordedInputs: parsed.inputs,
			recordedTools: { ...(binding.recordedToolsFixed ?? {}) },
			reasons,
		};
	}

	// gate-canonical-receipt-json
	let entries: Array<Record<string, unknown>>;
	try {
		const parsed = JSON.parse(text) as unknown;
		entries = (Array.isArray(parsed) ? parsed : [parsed]) as Array<Record<string, unknown>>;
	} catch (error) {
		return {
			...EMPTY_RECEIPT,
			receiptPath,
			kind: binding.receiptKind,
			sha256: digest,
			reasons: [{ code: "RECEIPT_UNPARSEABLE", detail: String(error) }],
		};
	}
	const reasons: TypedReason[] = [];
	const requiredScope = binding.requiredScope ?? "";
	let entry = entries.find((e) => e.scope === requiredScope);
	if (ov?.setScope !== undefined && entry) entry = { ...entry, scope: ov.setScope };
	if (ov?.setVerdict !== undefined && entry) entry = { ...entry, verdict: ov.setVerdict };
	if (!entry) {
		reasons.push({ code: "RECEIPT_SCOPE_MISMATCH", detail: `scope ${requiredScope} not present` });
	} else if (String(entry.scope) !== requiredScope) {
		reasons.push({
			code: "RECEIPT_SCOPE_MISMATCH",
			detail: `receipt scope ${String(entry.scope)} != required ${requiredScope}`,
		});
	} else if (String(entry.verdict) !== "PASS") {
		reasons.push({
			code: "RECEIPT_INVALID",
			detail: `scope ${String(entry.scope)} verdict ${String(entry.verdict)}`,
		});
	}
	for (const extra of binding.requiredAdditionalScopes ?? []) {
		const found = entries.find((e) => e.scope === extra);
		const verdict = ov?.setVerdict ?? String(found?.verdict ?? "");
		if (!found || verdict !== "PASS") {
			reasons.push({ code: "RECEIPT_INVALID", detail: `required scope ${extra} not PASS` });
		}
	}
	if (binding.receiptSubjectToken !== undefined) {
		const token = ov?.setSubjectToken ?? String(entry?.act_id ?? "");
		if (!token.includes(binding.receiptSubjectToken)) {
			reasons.push({
				code: "RECEIPT_SUBJECT_MISMATCH",
				detail: `act_id '${token}' does not name ${binding.receiptSubjectToken}`,
			});
		}
	}
	const recordedInputs: Record<string, string> = {};
	const productionSources = (entry?.production_sources ?? {}) as Record<string, string>;
	for (const p of binding.productionSourcePaths ?? []) {
		const recorded = productionSources[p];
		if (typeof recorded === "string") recordedInputs[p] = recorded;
		else reasons.push({ code: "RECEIPT_INPUT_NOT_RECORDED", detail: p });
	}
	const kernels = (entry?.kernels ?? {}) as Record<string, Record<string, unknown>>;
	const kernel = binding.overlayId !== undefined ? kernels[binding.overlayId] : undefined;
	if (binding.overlayPath !== undefined) {
		const recorded = kernel?.overlay_sha256;
		if (typeof recorded === "string") recordedInputs[binding.overlayPath] = recorded;
		else reasons.push({ code: "RECEIPT_INPUT_NOT_RECORDED", detail: binding.overlayPath });
	}
	if (binding.frozenContractPath !== undefined) {
		const recorded = kernel?.frozen_contract_sha256;
		if (typeof recorded === "string") recordedInputs[binding.frozenContractPath] = recorded;
		else reasons.push({ code: "RECEIPT_INPUT_NOT_RECORDED", detail: binding.frozenContractPath });
	}
	if (binding.lockfilePath !== undefined) {
		const recorded = entry?.lockfile_sha256;
		if (typeof recorded === "string") recordedInputs[binding.lockfilePath] = recorded;
		else reasons.push({ code: "RECEIPT_INPUT_NOT_RECORDED", detail: binding.lockfilePath });
	}
	const recordedTools: Record<string, string | null> = {};
	for (const tool of binding.toolIdentities ?? []) {
		const value = entry?.[tool];
		recordedTools[tool] = typeof value === "string" ? value : null;
		if (typeof value !== "string") {
			reasons.push({ code: "RECEIPT_TOOL_IDENTITY_NOT_RECORDED", detail: tool });
		}
	}
	return {
		receiptPath,
		kind: binding.receiptKind,
		sha256: digest,
		verdict: entry ? String(entry.verdict) : null,
		scope: entry ? String(entry.scope) : null,
		recordedInputs,
		recordedTools,
		reasons,
	};
}

export interface ProbeContext {
	readonly repoRoot: string;
	readonly snapshot: SubjectSnapshot;
	readonly fixture: Fixture;
	readonly subjectsById: Map<string, CensusSubject>;
}

/**
 * Evaluate ONE subject. Returns the subject's own status first; dependency
 * propagation is applied by `evaluateAll` so that the propagation edge is
 * explicit and cannot be confused with the subject's own inputs.
 */
export function evaluateSubject(subject: CensusSubject, ctx: ProbeContext): SubjectResult {
	const binding = subject.freshnessBinding ?? null;
	if (binding === null || binding === undefined) {
		return {
			subjectId: subject.subjectId,
			status: "UNKNOWN",
			coverage: "OUT_OF_PROBE_COVERAGE",
			typedReasons: [
				{ code: "FRESHNESS_BINDING_NOT_ESTABLISHED_IN_THIS_ACT", detail: subject.subjectId },
			],
			changedInputs: [],
			missingInputs: [],
			inspectedInputs: 0,
			receipt: { path: null, kind: null, sha256: null, verdict: null, scope: null },
			dependencyClosure: null,
			dependencies: [],
			action: actionFor("UNKNOWN", []),
		};
	}
	const reasons: TypedReason[] = [];
	const changedInputs: string[] = [];
	const missingInputs: string[] = [];
	const dependencies = binding.dependencies ?? [];

	if (binding.receiptKind === "none") {
		return {
			subjectId: subject.subjectId,
			status: "NOT_QUALIFIED",
			coverage: "PROBE_COVERED",
			typedReasons: [{ code: "NO_ACCEPTED_QUALIFICATION_DECLARED" }],
			changedInputs: [],
			missingInputs: [],
			inspectedInputs: 0,
			receipt: { path: null, kind: "none", sha256: null, verdict: null, scope: null },
			dependencyClosure: binding.dependencyClosure ?? null,
			dependencies,
			action: actionFor("NOT_QUALIFIED", []),
		};
	}

	// 1. Dependency closure completeness.
	const closure = ctx.fixture.closureOverrides?.[subject.subjectId] ?? binding.dependencyClosure ?? "UNKNOWN";
	if (closure !== "COMPLETE_WHOLE_FILE") {
		reasons.push({ code: "DEPENDENCY_CLOSURE_UNKNOWN", detail: closure });
	}

	// 2. Receipt validity.
	const receipt = loadReceipt(subject, binding, ctx.snapshot, ctx.fixture);
	reasons.push(...receipt.reasons);

	// 3. Recorded input identities against the evaluated subject.
	const uncommitted = new Set(binding.uncommittedArtifactPaths ?? []);
	for (const [path, recorded] of Object.entries(receipt.recordedInputs)) {
		if (uncommitted.has(path)) {
			// Deliberately uncommitted artifact: observable only from the mutable
			// working tree, and therefore never able to establish an immutable
			// committed-subject receipt.
			let bytes: Buffer | null = null;
			try {
				bytes = readFileSync(resolve(ctx.repoRoot, path));
			} catch {
				bytes = null;
			}
			if (bytes === null) {
				missingInputs.push(path);
				reasons.push({ code: "REQUIRED_INPUT_MISSING", detail: path });
			} else if (sha256(bytes) !== recorded) {
				changedInputs.push(path);
				reasons.push({ code: "INPUT_CHANGED", detail: path });
			}
			reasons.push({ code: "INPUT_NOT_COMMIT_BOUND", detail: path });
			continue;
		}
		const bytes = ctx.snapshot.read(path);
		if (bytes === null) {
			missingInputs.push(path);
			reasons.push({ code: "REQUIRED_INPUT_MISSING", detail: path });
			continue;
		}
		if (sha256(bytes) !== recorded) {
			changedInputs.push(path);
			reasons.push({ code: "INPUT_CHANGED", detail: path });
		}
	}

	// 4. Toolchain / runner identities.
	const toolNames = binding.toolIdentities ?? [];
	const observedTools = observeTools(ctx.repoRoot, toolNames, receipt.recordedTools, ctx.fixture);
	for (const name of toolNames) {
		const recorded = receipt.recordedTools[name] ?? null;
		const observed = observedTools[name] ?? null;
		if (recorded === null) continue; // already reported as NOT_RECORDED
		if (observed === null) {
			reasons.push({ code: "TOOL_IDENTITY_UNAVAILABLE", detail: name });
			continue;
		}
		if (observed !== recorded) {
			reasons.push({
				code: "TOOL_IDENTITY_CHANGED",
				detail: `${name}: recorded=${recorded} observed=${observed}`,
			});
		}
	}

	// 5. Derive the subject's OWN status.
	let status: FreshnessStatus = "CURRENT";
	const UNKNOWN_CODES = new Set([
		"DEPENDENCY_CLOSURE_UNKNOWN",
		"RECEIPT_NOT_DECLARED",
		"RECEIPT_ABSENT",
		"RECEIPT_UNPARSEABLE",
		"RECEIPT_SCOPE_MISMATCH",
		"RECEIPT_INVALID",
		"RECEIPT_SUBJECT_MISMATCH",
		"RECEIPT_INPUT_NOT_RECORDED",
		"RECEIPT_TOOL_IDENTITY_NOT_RECORDED",
		"MANIFEST_LINE_UNPARSEABLE",
		"MANIFEST_SECTION_UNREGISTERED",
		"MANIFEST_DUPLICATE_CONFLICT",
		"REQUIRED_INPUT_MISSING",
		"INPUT_NOT_COMMIT_BOUND",
		"TOOL_IDENTITY_UNAVAILABLE",
	]);
	if (reasons.some((r) => UNKNOWN_CODES.has(r.code))) status = "UNKNOWN";
	else if (reasons.some((r) => r.code === "INPUT_CHANGED" || r.code === "TOOL_IDENTITY_CHANGED"))
		status = "STALE";

	const inspectedInputs = Object.keys(receipt.recordedInputs).length + toolNames.length;

	return {
		subjectId: subject.subjectId,
		status,
		coverage: "PROBE_COVERED",
		typedReasons: reasons,
		changedInputs,
		missingInputs,
		inspectedInputs,
		observedTools,
		recordedTools: receipt.recordedTools,
		receipt: {
			path: receipt.receiptPath,
			kind: receipt.kind,
			sha256: receipt.sha256,
			verdict: receipt.verdict,
			scope: receipt.scope,
		},
		dependencyClosure: closure,
		dependencies,
		action: actionFor(status, reasons),
	};
}

/**
 * Evaluate every census subject, then propagate invalidation ONLY along the
 * explicitly registered dependency edges. No proof composition is inferred from
 * an edge: an edge only propagates "not CURRENT".
 */
export function evaluateAll(
	subjects: readonly CensusSubject[],
	ctx: ProbeContext,
): SubjectResult[] {
	const own = new Map<string, SubjectResult>();
	for (const s of subjects) own.set(s.subjectId, evaluateSubject(s, ctx));
	const resolved = new Map<string, SubjectResult>();
	const visiting = new Set<string>();

	const resolve = (id: string): SubjectResult => {
		const cached = resolved.get(id);
		if (cached) return cached;
		const base = own.get(id);
		if (!base) return own.get(id) ?? base!;
		if (visiting.has(id)) {
			const cycle: SubjectResult = {
				...base,
				status: SEVERITY[base.status] < SEVERITY.UNKNOWN ? "UNKNOWN" : base.status,
				typedReasons: [
					...base.typedReasons,
					{ code: "DEPENDENCY_CYCLE", detail: id },
				],
				action: actionFor("UNKNOWN", base.typedReasons),
			};
			return cycle;
		}
		visiting.add(id);
		let status = base.status;
		const reasons = [...base.typedReasons];
		for (const depId of base.dependencies) {
			if (!own.has(depId)) {
				if (SEVERITY[status] < SEVERITY.UNKNOWN) status = "UNKNOWN";
				reasons.push({ code: "DEPENDENCY_UNRESOLVED", detail: depId });
				continue;
			}
			const dep = resolve(depId);
			if (dep.status === "CURRENT") continue;
			if (dep.status === "STALE") {
				if (SEVERITY[status] < SEVERITY.STALE) status = "STALE";
				reasons.push({ code: "DEPENDENCY_INVALIDATED", detail: depId });
			} else {
				if (SEVERITY[status] < SEVERITY.UNKNOWN) status = "UNKNOWN";
				reasons.push({ code: "DEPENDENCY_INDETERMINATE", detail: `${depId}:${dep.status}` });
			}
		}
		visiting.delete(id);
		const out: SubjectResult = {
			...base,
			status,
			typedReasons: reasons,
			action: actionFor(status, reasons),
		};
		resolved.set(id, out);
		return out;
	};

	return subjects.map((s) => resolve(s.subjectId));
}

interface CensusFile {
	readonly schema: string;
	readonly subjects: readonly CensusSubject[];
}

function parseArgs(argv: readonly string[]): Record<string, string> {
	const out: Record<string, string> = {};
	for (let i = 0; i < argv.length; i += 1) {
		const a = argv[i]!;
		if (a.startsWith("--")) {
			const key = a.slice(2);
			const next = argv[i + 1];
			if (next !== undefined && !next.startsWith("--")) {
				out[key] = next;
				i += 1;
			} else out[key] = "true";
		}
	}
	return out;
}

function main(): number {
	const args = parseArgs(process.argv.slice(2));
	const repoRoot = resolve(args["repo-root"] ?? process.cwd());
	const censusPath = args["census"];
	if (!censusPath) {
		process.stderr.write("FATAL: --census <census.json> is required\n");
		return 2;
	}
	const census = JSON.parse(readFileSync(resolve(repoRoot, censusPath), "utf8")) as CensusFile;
	const fixture: Fixture = args["fixture"]
		? (JSON.parse(readFileSync(resolve(repoRoot, args["fixture"]), "utf8")) as Fixture)
		: {};
	const startedAt = Date.now();
	const ref = fixture.subjectRef ?? "HEAD";
	const dirty = spawnSync("git", ["status", "--porcelain=v1", "--untracked-files=no"], {
		cwd: repoRoot,
		encoding: "utf8",
	});
	const trackedWorktreeClean = dirty.status === 0 && (dirty.stdout ?? "").trim().length === 0;
	const head = spawnSync("git", ["rev-parse", ref], { cwd: repoRoot, encoding: "utf8" });
	const tree = spawnSync("git", ["rev-parse", `${ref}^{tree}`], { cwd: repoRoot, encoding: "utf8" });
	const snapshot = new SubjectSnapshot(repoRoot, ref, fixture);
	const subjectsById = new Map(census.subjects.map((s) => [s.subjectId, s]));
	const results = evaluateAll(census.subjects, { repoRoot, snapshot, fixture, subjectsById });
	const elapsedMs = Date.now() - startedAt;
	const covered = results.filter((r) => r.coverage === "PROBE_COVERED");
	const summary = {
		current: covered.filter((r) => r.status === "CURRENT").length,
		stale: covered.filter((r) => r.status === "STALE").length,
		unknown: results.filter((r) => r.status === "UNKNOWN").length,
		notQualified: covered.filter((r) => r.status === "NOT_QUALIFIED").length,
		outOfProbeCoverage: results.filter((r) => r.coverage === "OUT_OF_PROBE_COVERAGE").length,
	};
	const report = {
		probe: "cq01-freshness-probe-v1",
		schema: "cq01-freshness-observation-v1",
		fixtureId: fixture.fixtureId ?? null,
		evaluatedRef: ref,
		evaluatedHead: head.status === 0 ? head.stdout.trim() : null,
		evaluatedTree: tree.status === 0 ? tree.stdout.trim() : null,
		trackedWorktreeClean,
		elapsedMs,
		trackedSubjects: results.length,
		inspectedInputs: results.reduce((n, r) => n + r.inspectedInputs, 0),
		summary,
		results,
	};
	if (args["out"]) writeFileSync(resolve(repoRoot, args["out"]), `${JSON.stringify(report, null, 2)}\n`);
	console.log(JSON.stringify(report, null, 2));
	return 0;
}

if (import.meta.main) {
	process.exitCode = main();
}
