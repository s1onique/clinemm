/**
 * ACT-CLINEMM-MPS-04-DETERMINISTIC-SKILL-EXPOSURE-AND-COMPLETION-TELEMETRY-01
 *
 * BOUNDED, DETERMINISTIC, OBSERVATIONAL skill-exposure accounting.
 *
 * WHAT THIS IS — and what it is NOT
 * ---------------------------------
 * A per-session, capacity-bounded accumulator plus a PURE projector that turns
 * the observed facts into one canonical, deterministic structured snapshot. It
 * is an OBSERVATIONAL PROJECTION, never completion authority: nothing here can
 * block, gate, delay, retry or otherwise influence a completion, a ledger
 * transition, a provider request or a tool result.
 *
 * The vocabulary is deliberately strict:
 *
 *   - available/discovered — distinct effective skill identities in an actual
 *     discovery snapshot. Model-addressable and trusted-user-only are separated.
 *   - called/attempted     — an actual invocation attempt at the admitted
 *     dispatcher/tool boundary or the trusted user-command boundary.
 *   - selected             — a canonical record successfully resolved AND
 *     admitted by existing policy. A denied/ambiguous candidate is NOT selected.
 *   - loaded               — skill instruction material was successfully
 *     resolved/formatted for invocation on that route; the material was
 *     CONSTRUCTED. A catalogue listing or a denial string is NOT a load.
 *   - injected/exposed     — PROVEN presence of that exact material version in
 *     an actual model-bound request at the final host adapter handoff. A tool
 *     response, a provisional prompt, or a pre-discard assembly is NOT exposure.
 *   - reused               — a subsequent distinct observed request handoff
 *     carrying the same material version. Counted as its own request exposure.
 *   - failed               — a classified incumbent failure/denial/not-found/
 *     ambiguity/cancellation/timeout. The observed outcome, never re-classified.
 *   - unavailable          — no trustworthy observation. NEVER synthesized as 0.
 *
 * SKILL IDENTITY. A canonical resolved id, a source category and a SHA-256 over
 * the EXACT observed instruction content, UTF-8 bytes, lowercase hex:
 * `digest = sha256(utf8(instructions))`. The digest covers the instruction body
 * only — never the descriptive text, never the command arguments. Same-named
 * skills from different sources STAY distinct because `id` + `source` + `digest`
 * is the version key.
 */
import { createHash } from "node:crypto";

/** The schema version of the STRUCTURED snapshot. Bumped on any shape change. */
export const SKILL_EXPOSURE_SCHEMA_VERSION = 1 as const;

/**
 * Observation coverage for one scope. `unavailable` is never a zero, `disabled`
 * is a POSITIVE "the observer was switched off", and `partial` means the counts
 * are honest OBSERVED LOWER BOUNDS that the snapshot also marks as such.
 */
export type SkillExposureCoverage = "complete" | "partial" | "unavailable" | "disabled";

/** Who caused an attempt: the model's own tool call, or an explicit user. */
export type SkillInvocationOrigin = "model" | "user";

/** The route an attempt was observed on. Never inferred from chronology. */
export type SkillExposureRoute = "direct" | "hub" | "user-expansion";

/** Classified outcome of ONE invocation attempt. */
export type SkillAttemptOutcome =
	| "selected"
	| "denied-user-only"
	| "disabled"
	| "not-found"
	| "ambiguous"
	| "already-running"
	| "failed"
	| "timeout"
	| "cancelled"
	| "pending";

/** The closed outcome set, for deterministic iteration. */
export const SKILL_ATTEMPT_OUTCOMES: readonly SkillAttemptOutcome[] = [
	"selected",
	"denied-user-only",
	"disabled",
	"not-found",
	"ambiguous",
	"already-running",
	"failed",
	"timeout",
	"cancelled",
	"pending",
];

/** A successful selection — the ONLY outcome that admits a canonical identity. */
export function isSelectedOutcome(outcome: SkillAttemptOutcome): boolean {
	return outcome === "selected";
}

/**
 * Fixed capacity bounds. These bound EVERY collection for the whole lifetime of
 * the accumulator, not merely when it is projected. When a bound is exhausted
 * the coverage is downgraded to `partial` and the omission is counted — the
 * snapshot never silently presents an overflowed count as an exact one.
 */
export const SKILL_EXPOSURE_LIMITS = {
	/** Distinct available identities tracked per bucket. */
	maxAvailable: 256,
	/** Distinct skill VERSION records (id+source+digest) tracked. */
	maxVersions: 128,
	/** Distinct request identities tracked (bounds every request-keyed set). */
	maxRequests: 2048,
	/** Per-origin attempts retained with an attributable identity. */
	maxAttributedAttempts: 1024,
} as const;

export interface SkillExposureLimits {
	readonly maxAvailable: number;
	readonly maxVersions: number;
	readonly maxRequests: number;
	readonly maxAttributedAttempts: number;
}

/** SHA-256 over the exact observed instruction content (UTF-8, lowercase hex). */
export function sha256HexUtf8(content: string): string {
	return createHash("sha256").update(content, "utf8").digest("hex");
}

/**
 * A skill material VERSION identity. The digest is over the exact instruction
 * body observed at load time; `source` + `id` keep same-named skills from
 * different sources distinct even when the digest matches.
 */
export interface SkillMaterialVersion {
	readonly id: string;
	readonly source: string;
	readonly digest: string;
}

/** The canonical version key: id + source + digest. */
export function skillVersionKey(version: SkillMaterialVersion): string {
	return `${version.id}\u0000${version.source}\u0000${version.digest}`;
}

interface VersionRecord {
	readonly id: string;
	readonly source: string;
	readonly digest: string;
	calls: number;
	loads: number;
	readonly exposedRequests: Set<string>;
}

interface AttemptCounters {
	readonly byOutcome: Map<SkillAttemptOutcome, number>;
	readonly byOrigin: Map<SkillInvocationOrigin, number>;
}

function emptyCounters(): AttemptCounters {
	return { byOutcome: new Map(), byOrigin: new Map() };
}

export interface SkillExposureVersionRow {
	readonly id: string;
	readonly source: string;
	readonly digest: string;
	readonly calls: number;
	readonly loads: number;
	readonly requestsExposed: number;
}

export interface SkillExposureSnapshot {
	readonly schemaVersion: number;
	readonly scopeId: string;
	readonly coverage: SkillExposureCoverage;
	readonly discoveryObserved: boolean;
	readonly overflow: number;
	readonly available: {
		readonly modelAddressable: number;
		readonly userOnly: number;
	};
	readonly totals: {
		readonly attempts: number;
		readonly selected: number;
		readonly loaded: number;
		readonly distinctLoadedVersions: number;
		readonly distinctExposedVersions: number;
		readonly uniqueRequestsWithSkillMaterial: number;
	};
	readonly attemptsByOutcome: Record<string, number>;
	readonly versions: ReadonlyArray<SkillExposureVersionRow>;
}

/**
 * The accumulator — a per-scope bounded observation store.
 *
 * SCOPE. Every instance belongs to exactly ONE authoritative task/session
 * scope. There is no process-global counter and no cross-session singleton, and
 * every mutation carries the scope's own identity; an event that declares a
 * DIFFERENT scope is DROPPED (no cross-task contamination).
 *
 * DEDUPE. Events carry an explicit identity where the incumbent seam provides
 * one (`requestId`, or an attempt's `attemptId`). Re-delivery of the SAME
 * identity is idempotent — it never inflates a count. Distinct legitimate
 * events stay distinct.
 *
 * BOUNDS. Every collection is capacity-bounded for the accumulator's whole
 * lifetime. On exhaustion the coverage is downgraded to `partial` and the
 * omission is counted; nothing is evicted to fake an exact total.
 */
export class SkillExposureAccumulator {
	readonly scopeId: string;
	private readonly limits: SkillExposureLimits;
	private coverage: SkillExposureCoverage;
	private positivelyDisabled = false;
	private readonly modelAddressableAvailable = new Set<string>();
	private readonly userOnlyAvailable = new Set<string>();
	private discoveryObserved = false;
	private readonly versions = new Map<string, VersionRecord>();
	private readonly unattributedAttempts = emptyCounters();
	private readonly modelAttempts = emptyCounters();
	private readonly userAttempts = emptyCounters();
	private readonly attributedAttemptIds = new Set<string>();
	private readonly requestIds = new Set<string>();
	private readonly requestsWithMaterial = new Set<string>();
	private overflowCount = 0;

	constructor(scopeId: string, limits: SkillExposureLimits = SKILL_EXPOSURE_LIMITS) {
		this.scopeId = scopeId;
		this.limits = limits;
		this.coverage = "complete";
	}

	/** Positively disable the observer for this scope (distinct from unknown). */
	markDisabled(): void {
		this.positivelyDisabled = true;
		this.coverage = "disabled";
	}

	private downgrade(): void {
		this.overflowCount += 1;
		if (this.coverage === "complete") this.coverage = "partial";
	}

	/** Mark the scope's observation window as unavailable (not a zero). */
	markUnavailable(): void {
		if (this.positivelyDisabled) return;
		this.coverage = "unavailable";
	}

	/** Whether a discovery snapshot was observed at all. */
	hasDiscovery(): boolean {
		return this.discoveryObserved;
	}

	/** The effective coverage, considering positive disable first. */
	effectiveCoverage(): SkillExposureCoverage {
		return this.positivelyDisabled ? "disabled" : this.coverage;
	}

	/**
	 * Record one discovery snapshot. `modelAddressable` and `userOnly` are the
	 * DISTINCT effective identities observed in THIS snapshot. Availability is
	 * the SET UNION over observed snapshots (documented, not a sum).
	 */
	recordDiscovery(snapshot: {
		readonly scopeId?: string;
		readonly modelAddressable: ReadonlyArray<string>;
		readonly userOnly: ReadonlyArray<string>;
	}): void {
		if (this.positivelyDisabled) return;
		if (snapshot.scopeId !== undefined && snapshot.scopeId !== this.scopeId) return;
		this.discoveryObserved = true;
		for (const id of snapshot.modelAddressable) {
			if (id.length === 0) continue;
			if (this.modelAddressableAvailable.size >= this.limits.maxAvailable) {
				if (!this.modelAddressableAvailable.has(id)) this.downgrade();
				continue;
			}
			this.modelAddressableAvailable.add(id);
		}
		for (const id of snapshot.userOnly) {
			if (id.length === 0) continue;
			if (this.userOnlyAvailable.size >= this.limits.maxAvailable) {
				if (!this.userOnlyAvailable.has(id)) this.downgrade();
				continue;
			}
			this.userOnlyAvailable.add(id);
		}
	}

	private ensureVersion(version: SkillMaterialVersion): VersionRecord | null {
		const key = skillVersionKey(version);
		const existing = this.versions.get(key);
		if (existing) return existing;
		if (this.versions.size >= this.limits.maxVersions) {
			this.downgrade();
			return null;
		}
		const record: VersionRecord = {
			id: version.id,
			source: version.source,
			digest: version.digest,
			calls: 0,
			loads: 0,
			exposedRequests: new Set<string>(),
		};
		this.versions.set(key, record);
		return record;
	}

	private bumpOrigin(counters: AttemptCounters, origin: SkillInvocationOrigin): void {
		counters.byOrigin.set(origin, (counters.byOrigin.get(origin) ?? 0) + 1);
	}

	private bumpOutcome(counters: AttemptCounters, outcome: SkillAttemptOutcome): void {
		counters.byOutcome.set(outcome, (counters.byOutcome.get(outcome) ?? 0) + 1);
	}

	/**
	 * Record ONE invocation attempt at the admitted boundary.
	 *
	 * `attemptId` is the incumbent event identity. When it is supplied, a repeat
	 * of the SAME id is idempotent (never double-counted). Only a `selected`
	 * attempt may carry an admitted canonical `version`; a denial / not-found /
	 * ambiguous attempt carries none and lands in the unattributed bucket.
	 */
	recordAttempt(input: {
		readonly scopeId?: string;
		readonly attemptId?: string;
		readonly origin: SkillInvocationOrigin;
		readonly route: SkillExposureRoute;
		readonly outcome: SkillAttemptOutcome;
		readonly version?: SkillMaterialVersion;
	}): void {
		if (this.positivelyDisabled) return;
		if (input.scopeId !== undefined && input.scopeId !== this.scopeId) return;
		const attemptId = input.attemptId !== undefined && input.attemptId.length > 0 ? input.attemptId : undefined;
		if (attemptId !== undefined) {
			if (this.attributedAttemptIds.has(attemptId)) return;
			if (this.attributedAttemptIds.size >= this.limits.maxAttributedAttempts) {
				this.downgrade();
			} else {
				this.attributedAttemptIds.add(attemptId);
			}
		}
		const selected = isSelectedOutcome(input.outcome);
		// A denial/unknown/ambiguous outcome NEVER admits a canonical version.
		const version = selected ? input.version : undefined;
		let record: VersionRecord | null = null;
		if (version) record = this.ensureVersion(version);
		const counters = selected
			? input.origin === "model"
				? this.modelAttempts
				: this.userAttempts
			: this.unattributedAttempts;
		this.bumpOutcome(counters, input.outcome);
		this.bumpOrigin(counters, input.origin);
		if (record) record.calls += 1;
	}

	/**
	 * Record a SUCCESSFUL material load. Distinct from a call: a load is produced
	 * only when the instruction material was successfully resolved/formatted.
	 * Exposure is NOT implied by a load — it has its own witness.
	 */
	recordLoad(input: { readonly scopeId?: string; readonly version: SkillMaterialVersion }): void {
		if (this.positivelyDisabled) return;
		if (input.scopeId !== undefined && input.scopeId !== this.scopeId) return;
		const record = this.ensureVersion(input.version);
		if (record) record.loads += 1;
	}

	/**
	 * Record the FINAL-HANDOFF exposure witness for ONE model-bound request.
	 *
	 * `versions` are the material versions PROVEN present in the actual request
	 * at the final host adapter handoff (after filtering/compaction). A repeated
	 * delivery of the same `requestId` is idempotent; per-skill exposure counts
	 * DISTINCT request ids (the same skill counts ONCE in a single request), and
	 * the global unique-request count is a TRUE UNION, never the sum of the
	 * per-skill counts.
	 */
	recordRequestExposure(input: {
		readonly scopeId?: string;
		readonly requestId: string;
		readonly versions: ReadonlyArray<SkillMaterialVersion>;
	}): void {
		if (this.positivelyDisabled) return;
		if (input.scopeId !== undefined && input.scopeId !== this.scopeId) return;
		if (input.requestId.length === 0) return;
		if (this.requestIds.has(input.requestId)) return; // idempotent re-delivery
		if (this.requestIds.size >= this.limits.maxRequests) {
			this.downgrade();
			return;
		}
		this.requestIds.add(input.requestId);
		let any = false;
		const seen = new Set<string>();
		for (const version of input.versions) {
			const key = skillVersionKey(version);
			if (seen.has(key)) continue;
			seen.add(key);
			const record = this.ensureVersion(version);
			if (!record) continue;
			record.exposedRequests.add(input.requestId);
			any = true;
		}
		if (any) this.requestsWithMaterial.add(input.requestId);
	}

	/**
	 * Project the observed facts into ONE canonical structured snapshot. A PURE
	 * function of the accumulated state: iteration is sorted by a deterministic
	 * key, so equivalent observation sets produce byte-identical snapshots
	 * regardless of callback arrival order.
	 */
	project(): SkillExposureSnapshot {
		const coverage = this.effectiveCoverage();
		const versions: SkillExposureVersionRow[] = [...this.versions.values()]
			.map((record) => ({
				id: record.id,
				source: record.source,
				digest: record.digest,
				calls: record.calls,
				loads: record.loads,
				requestsExposed: record.exposedRequests.size,
			}))
			.sort(
				(a, b) =>
					a.id.localeCompare(b.id) ||
					a.source.localeCompare(b.source) ||
					a.digest.localeCompare(b.digest),
			);
		const sumOutcome = (outcome: SkillAttemptOutcome): number =>
			(this.unattributedAttempts.byOutcome.get(outcome) ?? 0) +
			(this.modelAttempts.byOutcome.get(outcome) ?? 0) +
			(this.userAttempts.byOutcome.get(outcome) ?? 0);
		const attemptsByOutcome: Record<string, number> = {};
		for (const outcome of SKILL_ATTEMPT_OUTCOMES) {
			const count = sumOutcome(outcome);
			if (count > 0) attemptsByOutcome[outcome] = count;
		}
		const totalAttempts = SKILL_ATTEMPT_OUTCOMES.reduce((sum, outcome) => sum + sumOutcome(outcome), 0);
		return {
			schemaVersion: SKILL_EXPOSURE_SCHEMA_VERSION,
			scopeId: this.scopeId,
			coverage,
			discoveryObserved: this.discoveryObserved,
			overflow: this.overflowCount,
			available: {
				modelAddressable: this.modelAddressableAvailable.size,
				userOnly: this.userOnlyAvailable.size,
			},
			totals: {
				attempts: totalAttempts,
				selected: sumOutcome("selected"),
				loaded: versions.reduce((sum, row) => sum + row.loads, 0),
				distinctLoadedVersions: versions.filter((row) => row.loads > 0).length,
				distinctExposedVersions: versions.filter((row) => row.requestsExposed > 0).length,
				uniqueRequestsWithSkillMaterial: this.requestsWithMaterial.size,
			},
			attemptsByOutcome,
			versions,
		};
	}
}

/** The stable heading of the host-generated skill-exposure SECTION. */
export const SKILL_EXPOSURE_SECTION_HEADING = "Skill exposure";

/**
 * Render the operator-facing, BOUNDED Markdown section from the STRUCTURED
 * snapshot. Never re-parses Markdown, never reads a clock, never throws.
 *
 * Unavailable / partial / no-skill cases each state themselves explicitly, and
 * a partial snapshot says so on its own line so its counts can never be read as
 * exact totals. The unavailability note explicitly says NOT zero.
 */
export function renderSkillExposureSection(snapshot: SkillExposureSnapshot): string {
	const lines: string[] = [];
	lines.push(`---`);
	lines.push(`**${SKILL_EXPOSURE_SECTION_HEADING}** (host-generated — not part of the model's report)`);
	if (snapshot.coverage === "disabled") {
		lines.push("- observation: disabled — the skill-exposure observer was positively switched off for this scope");
		return lines.join("\n");
	}
	if (snapshot.coverage === "unavailable") {
		lines.push(
			"- observation: unavailable — no trustworthy skill-exposure observation was established for this scope; no counts are reported, because this is NOT zero",
		);
		return lines.join("\n");
	}
	if (snapshot.coverage === "partial") {
		lines.push(
			`- observation: partial — the counts below are OBSERVED LOWER BOUNDS; ${snapshot.overflow} capacity overflow(s) omitted further observation`,
		);
	} else {
		lines.push("- observation: complete observed window");
	}
	lines.push("- provenance: exposure is PROVEN presence at the host request handoff, not instruction adherence");
	if (!snapshot.discoveryObserved) {
		lines.push(
			"- discovery: unavailable — no discovery snapshot was observed in this window (availability is UNKNOWN, not zero)",
		);
	} else {
		lines.push(
			`- model-addressable: ${snapshot.available.modelAddressable} | user-only available: ${snapshot.available.userOnly}`,
		);
	}
	const t = snapshot.totals;
	const failedAttempts = Object.entries(snapshot.attemptsByOutcome)
		.filter(([outcome]) => outcome !== "selected")
		.reduce((sum, [, count]) => sum + count, 0);
	if (t.attempts === 0) {
		lines.push("- calls: 0 | no skill invocation was attempted in this observed window");
	} else {
		lines.push(
			`- calls: ${t.attempts} | selected: ${t.selected} | loaded: ${t.loaded} | failed/denied: ${failedAttempts}`,
		);
	}
	lines.push(
		`- distinct exposed skill versions: ${t.distinctExposedVersions} | requests with skill material: ${t.uniqueRequestsWithSkillMaterial}`,
	);
	if (snapshot.versions.length === 0) {
		lines.push("- no skill version was resolved in this observed window");
		return lines.join("\n");
	}
	for (const row of snapshot.versions) {
		lines.push(`- \`${row.id}\` [${row.source}, ${row.digest.slice(0, 12)}…]`);
		lines.push(`  calls ${row.calls} | loads ${row.loads} | requests exposed ${row.requestsExposed}`);
	}
	lines.push(
		"- per-skill request-exposure counts may overlap; the global requests-with-skill-material figure above is the TRUE UNION, not their sum",
	);
	return lines.join("\n");
}

/**
 * A PER-SESSION registry of accumulators, bounded in the number of scopes it
 * remembers. It is NOT a cross-session singleton authority: each entry belongs
 * to ONE authoritative scope, and an event for one scope can never touch another
 * scope's accumulator. An eviction is a bounded-resource fact, not a merge.
 */
export class SkillExposureRegistry {
	private readonly accumulators = new Map<string, SkillExposureAccumulator>();
	private readonly maxScopes: number;
	private readonly limits: SkillExposureLimits;

	constructor(maxScopes = 64, limits: SkillExposureLimits = SKILL_EXPOSURE_LIMITS) {
		this.maxScopes = maxScopes;
		this.limits = limits;
	}

	/** Get or create the accumulator for an authoritative scope identity. */
	accumulatorFor(scopeId: string): SkillExposureAccumulator {
		const existing = this.accumulators.get(scopeId);
		if (existing) return existing;
		if (this.accumulators.size >= this.maxScopes) {
			const oldest = this.accumulators.keys().next().value;
			if (oldest !== undefined) this.accumulators.delete(oldest);
		}
		const created = new SkillExposureAccumulator(scopeId, this.limits);
		this.accumulators.set(scopeId, created);
		return created;
	}

	/** Peek the accumulator for a scope, if any. */
	peek(scopeId: string): SkillExposureAccumulator | undefined {
		return this.accumulators.get(scopeId);
	}

	/** Drop a scope's accumulator (e.g. after its terminal report is cut). */
	release(scopeId: string): void {
		this.accumulators.delete(scopeId);
	}
}
