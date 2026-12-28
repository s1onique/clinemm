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
 * are NOT exact: a capacity overflow either dropped further observation or
 * exhausted the de-duplication identity sets. The second case lets a REPEATED
 * occurrence be counted again, so a partial count is NEITHER exact NOR a lower
 * bound — and the snapshot says so in those words.
 */
export type SkillExposureCoverage =
	| "complete"
	| "partial"
	| "unavailable"
	| "disabled"
	/**
	 * ACT-CLINEMM-MPS-04-C5 (W1a): the OBSERVABLE window was fully observed, so
	 * the counts below are trustworthy for the observed subset, but the AGGREGATE
	 * exposure is NOT claimed exact because an applicable (route, metric) pair
	 * is structurally unobservable (trusted-user submitted exposure in V1).
	 *
	 * This is deliberately NOT `complete`: a `complete` window claims every
	 * applicable route/metric was measured. It is also NOT `partial`, which
	 * means the counts are unreliable (capacity/dedupe saturation).
	 */
	| "observed-subset"
	/**
	 * ACT-CLINEMM-MPS-04-C6 (W1/R01): AT LEAST ONE applicable (route, metric)
	 * was INDEPENDENTLY OBSERVED (EXACT, or a valid OBSERVED_LOWER_BOUND), but
	 * the window is NEITHER complete NOR an observed-exact observable window —
	 * an applicable route was never attached, a metric was positively disabled
	 * or a metric suffered capture loss.
	 *
	 * The per-(route, metric) coverage rows are the ONLY statement of what is
	 * known: a metric whose row is EXACT is measured over its attached route, a
	 * valid lower bound stays a lower bound, and every UNAVAILABLE / DISABLED
	 * row is UNKNOWN — never zero. The AGGREGATE exposure is NOT claimed exact.
	 *
	 * This is deliberately NOT `unavailable`: `unavailable` means NO metric was
	 * independently observed and no counts may be reported at all. Erasing an
	 * independently observed metric merely because an UNRELATED route or metric
	 * failed is a loss of knowledge, not honesty.
	 */
	| "observed-partial";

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
	/** Distinct LOAD occurrences retained with an attributable identity. */
	maxLoads: 512,
	/**
	 * ACT-CLINEMM-MPS-04-C1 (R02): the maximum length of any identity string
	 * (canonical id, source category, digest). An oversized string is REJECTED
	 * and counted as an omission — it never enters a collection, so hashing,
	 * storage and projection work stay bounded by the declared limits.
	 */
	maxKeyChars: 256,
	/**
	 * ACT-CLINEMM-MPS-04-C1 (R02): the saturation ceiling for every counter.
	 * Reaching it is an OMISSION (coverage downgrades to `partial`), so an
	 * arrival-dependent arithmetic overflow can never be projected as an exact
	 * total.
	 */
	maxCounter: 1_000_000_000,
} as const;

export interface SkillExposureLimits {
	readonly maxAvailable: number;
	readonly maxVersions: number;
	readonly maxRequests: number;
	readonly maxAttributedAttempts: number;
	readonly maxLoads: number;
	readonly maxKeyChars: number;
	readonly maxCounter: number;
}

/**
 * ACT-CLINEMM-MPS-04-C1 (R02): a checked, saturating increment. Returns the
 * incremented value and whether the ceiling was reached; a saturated counter is
 * an OMISSION, never an exact total.
 */
function saturatingIncrement(
	value: number,
	cap: number,
): { readonly next: number; readonly saturated: boolean } {
	if (!Number.isSafeInteger(value) || value < 0) {
		return { next: cap, saturated: true };
	}
	if (value >= cap) return { next: cap, saturated: true };
	return { next: value + 1, saturated: false };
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
 * ACT-CLINEMM-MPS-05-C1 (R01/R02): the collector's own verdict for ONE
 * discovery snapshot. The caller couples route credit and exactness to THIS
 * validated result instead of an independent bit:
 *
 *   - `accepted` — the snapshot was a VALID positive observation (both buckets
 *     were real arrays) for this scope.
 *   - `invalid`  — the snapshot was malformed/absent; it positively observed
 *     NOTHING and no exact empty may be implied.
 *   - `omitted`  — capacity/identity bounds omitted part of the observation, so
 *     the retained counts are a valid deduped LOWER BOUND, never exact.
 */
export interface SkillExposureDiscoveryOutcome {
	readonly accepted: boolean;
	readonly invalid: boolean;
	readonly omitted: boolean;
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
	private positivelyDisabled = false;
	private windowDeclared = false;
	private observedSubsetDeclared = false;
	private observedPartialDeclared = false;
	private readonly modelAddressableAvailable = new Set<string>();
	private readonly userOnlyAvailable = new Set<string>();
	private discoveryObserved = false;
	private readonly versions = new Map<string, VersionRecord>();
	private readonly unattributedAttempts = emptyCounters();
	private readonly modelAttempts = emptyCounters();
	private readonly userAttempts = emptyCounters();
	private readonly attributedAttemptIds = new Set<string>();
	private readonly loadIds = new Set<string>();
	private readonly requestIds = new Set<string>();
	private readonly requestsWithMaterial = new Set<string>();
	private overflowCount = 0;
	private frozen: SkillExposureSnapshot | null = null;

	constructor(scopeId: string, limits: Partial<SkillExposureLimits> = {}) {
		this.scopeId = scopeId;
		// Every declared bound falls back to the pinned default, so a caller can
		// narrow ONE bound without having to restate the whole limit set.
		this.limits = { ...SKILL_EXPOSURE_LIMITS, ...limits };
	}

	/**
	 * ACT-CLINEMM-MPS-04-C1 (R02): coverage is DERIVED, never assumed.
	 *
	 * A freshly created scope — and any scope whose declared observation window
	 * was never asserted COMPLETE over its declared routes — reports
	 * `unavailable`, so a partially observed scope can never project exact
	 * totals by default. Any saturated counter or rejected oversized identity is
	 * an OMISSION, which downgrades the coverage to `partial` for good.
	 */
	private windowCoverage(): SkillExposureCoverage {
		if (this.positivelyDisabled) return "disabled";
		if (this.overflowCount > 0) return "partial";
		if (this.windowDeclared) return "complete";
		// ACT-CLINEMM-MPS-04-C5 (W1a): the observable window was fully observed,
		// so the counts are trustworthy for the observed SUBSET, but the
		// aggregate exposure is not claimed exact. It is never promoted to
		// `complete`.
		if (this.observedSubsetDeclared) return "observed-subset";
		// ACT-CLINEMM-MPS-04-C6 (W1/R01): at least one applicable (route, metric)
		// was independently observed while the window as a whole is not
		// complete/observed-exact. The per-(route, metric) coverage rows say
		// exactly what is known; nothing is erased and nothing is promoted.
		return this.observedPartialDeclared ? "observed-partial" : "unavailable";
	}

	/**
	 * ACT-CLINEMM-MPS-04-C1 (R02): the host-owned seam asserts that the DECLARED
	 * observation window over its declared routes was covered completely.
	 */
	declareCompleteWindow(): void {
		if (this.positivelyDisabled || this.frozen) return;
		this.windowDeclared = true;
	}

	/**
	 * ACT-CLINEMM-MPS-04-C5 (W1a): the host-owned seam asserts that the
	 * OBSERVABLE window was fully observed, while an applicable (route, metric)
	 * pair is structurally unobservable. The projected counts stay available as
	 * an explicitly-labelled observed SUBSET; the aggregate exposure is NOT
	 * claimed exact and can never be reported as zero/complete.
	 */
	declareObservedSubsetWindow(): void {
		if (this.positivelyDisabled || this.frozen) return;
		this.observedSubsetDeclared = true;
	}

	/**
	 * ACT-CLINEMM-MPS-04-C6 (W1/R01): the host-owned seam asserts that at least
	 * one applicable (route, metric) pair was INDEPENDENTLY OBSERVED (EXACT or a
	 * valid OBSERVED_LOWER_BOUND) while the window as a whole is neither
	 * complete nor observed-exact — an applicable route was never attached, a
	 * metric was positively disabled, or a metric suffered capture loss.
	 *
	 * It NEVER promotes a count to exact: the frozen snapshot stays
	 * `observed-partial`, the per-(route, metric) coverage rows are the only
	 * statement of what is known, and every unknown metric remains unknown.
	 */
	declareObservedPartialWindow(): void {
		if (this.positivelyDisabled || this.frozen) return;
		this.observedPartialDeclared = true;
	}

	/** Positively disable the observer for this scope (distinct from unknown). */
	markDisabled(): void {
		this.positivelyDisabled = true;
	}

	/**
	 * Record one OMISSION (capacity, saturation or rejected identity).
	 *
	 * ACT-CLINEMM-MPS-04-C3 (I4c, R02): the omission counter is itself a CHECKED,
	 * SATURATING aggregate. A flood of rejected events can therefore never push
	 * the projected `overflow` past the declared ceiling (nor into a lossy
	 * Number), and since a non-zero overflow already downgrades the coverage to
	 * `partial`, the clamped value stays an honest "at least this many".
	 */
	private downgrade(): void {
		const next = saturatingIncrement(this.overflowCount, this.limits.maxCounter);
		this.overflowCount = next.next;
	}

	/** Withdraw any declared completeness: the window is unknown again. */
	markUnavailable(): void {
		if (this.positivelyDisabled || this.frozen) return;
		this.windowDeclared = false;
	}

	/** Whether a discovery snapshot was observed at all. */
	hasDiscovery(): boolean {
		return this.discoveryObserved;
	}

	/** The effective coverage, considering positive disable first. */
	effectiveCoverage(): SkillExposureCoverage {
		return this.windowCoverage();
	}

	/** ACT-CLINEMM-MPS-04-C1 (R06): whether the terminal cut was already taken. */
	isRetired(): boolean {
		return this.frozen !== null;
	}

	/**
	 * ACT-CLINEMM-MPS-04-C1 (R02): a bounded identity string, or `null` when the
	 * value is not a non-empty string within `maxKeyChars`. An oversized value is
	 * an OMISSION: it is counted and never stored.
	 */
	private boundedKey(value: unknown): string | null {
		if (typeof value !== "string") return null;
		if (value.length === 0 || value.length > this.limits.maxKeyChars)
			return null;
		return value;
	}

	/**
	 * Record one discovery snapshot. `modelAddressable` and `userOnly` are the
	 * DISTINCT effective identities observed in THIS snapshot. Availability is
	 * the SET UNION over observed snapshots (documented, not a sum).
	 *
	 * ACT-CLINEMM-MPS-05-C1 (R01/R02): the snapshot's SHAPE is validated BEFORE
	 * any positive observation state is set. A missing or malformed bucket is
	 * NOT an empty observation — it positively observes NOTHING, so
	 * `discoveryObserved` stays unset and no exact empty is ever implied. The
	 * return value reports the collector's own verdict so the caller couples
	 * route credit and exactness to THIS validated result instead of an
	 * independent bit.
	 */
	recordDiscovery(snapshot: {
		readonly scopeId?: string;
		readonly modelAddressable: ReadonlyArray<string>;
		readonly userOnly: ReadonlyArray<string>;
	}): SkillExposureDiscoveryOutcome {
		const rejected: SkillExposureDiscoveryOutcome = {
			accepted: false,
			invalid: false,
			omitted: false,
		};
		if (this.positivelyDisabled || this.frozen) return rejected;
		if (!snapshot || typeof snapshot !== "object") {
			// A malformed snapshot cannot be credited as a positive observation.
			this.downgrade();
			return { accepted: false, invalid: true, omitted: false };
		}
		if (snapshot.scopeId !== undefined && snapshot.scopeId !== this.scopeId)
			return rejected;
		if (
			!Array.isArray(snapshot.modelAddressable) ||
			!Array.isArray(snapshot.userOnly)
		) {
			// Missing/malformed arrays must never fall through as empty.
			this.downgrade();
			return { accepted: false, invalid: true, omitted: false };
		}
		let omitted = false;
		this.discoveryObserved = true;
		// ACT-CLINEMM-MPS-04-C3 (I4c, R02): the per-EVENT traversal is bounded
		// too. One snapshot may carry arbitrarily long identity arrays, so each
		// bucket is walked at most `maxAvailable` entries (the bucket's own
		// declared capacity). A longer array is an OMISSION, counted once, so
		// the work an event can demand is bounded by the declared limits.
		const cap = this.limits.maxAvailable;
		const record = (bucket: Set<string>, ids: ReadonlyArray<string>): void => {
			if (ids.length > cap) {
				this.downgrade();
				omitted = true;
			}
			for (let index = 0; index < ids.length && index < cap; index++) {
				const key = this.boundedKey(ids[index]);
				if (key === null) {
					this.downgrade();
					omitted = true;
					continue;
				}
				if (bucket.size >= cap) {
					if (!bucket.has(key)) {
						this.downgrade();
						omitted = true;
					}
					continue;
				}
				bucket.add(key);
			}
		};
		record(this.modelAddressableAvailable, snapshot.modelAddressable);
		record(this.userOnlyAvailable, snapshot.userOnly);
		return { accepted: true, invalid: false, omitted };
	}

	private ensureVersion(version: SkillMaterialVersion): VersionRecord | null {
		// ACT-CLINEMM-MPS-04-C1 (R02): an identity outside the declared bounds is
		// an OMISSION — it is counted and never stored.
		const id = this.boundedKey(version.id);
		const source = this.boundedKey(version.source);
		const digest = this.boundedKey(version.digest);
		if (id === null || source === null || digest === null) {
			this.downgrade();
			return null;
		}
		const bounded: SkillMaterialVersion = { id, source, digest };
		const key = skillVersionKey(bounded);
		const existing = this.versions.get(key);
		if (existing) return existing;
		if (this.versions.size >= this.limits.maxVersions) {
			this.downgrade();
			return null;
		}
		const record: VersionRecord = {
			id,
			source,
			digest,
			calls: 0,
			loads: 0,
			exposedRequests: new Set<string>(),
		};
		this.versions.set(key, record);
		return record;
	}

	private bumpOrigin(
		counters: AttemptCounters,
		origin: SkillInvocationOrigin,
	): void {
		const next = saturatingIncrement(
			counters.byOrigin.get(origin) ?? 0,
			this.limits.maxCounter,
		);
		if (next.saturated) this.downgrade();
		counters.byOrigin.set(origin, next.next);
	}

	private bumpOutcome(
		counters: AttemptCounters,
		outcome: SkillAttemptOutcome,
	): void {
		const next = saturatingIncrement(
			counters.byOutcome.get(outcome) ?? 0,
			this.limits.maxCounter,
		);
		if (next.saturated) this.downgrade();
		counters.byOutcome.set(outcome, next.next);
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
		if (this.positivelyDisabled || this.frozen) return;
		if (input.scopeId !== undefined && input.scopeId !== this.scopeId) return;
		const attemptId =
			input.attemptId !== undefined ? this.boundedKey(input.attemptId) : null;
		if (attemptId !== null) {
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
		if (record) {
			const next = saturatingIncrement(record.calls, this.limits.maxCounter);
			if (next.saturated) this.downgrade();
			record.calls = next.next;
		}
	}

	/**
	 * Record a SUCCESSFUL material load. Distinct from a call: a load is produced
	 * only when the instruction material was successfully resolved/formatted.
	 * Exposure is NOT implied by a load — it has its own witness.
	 *
	 * ACT-CLINEMM-MPS-04-C1 (R06): a load is an OCCURRENCE, not a counter
	 * increment. When the caller supplies the incumbent `loadId` a repeat of the
	 * SAME identity is idempotent, so duplicate load notifications (wrapper and
	 * executor boundaries, duplicate callbacks) never inflate the count.
	 */
	recordLoad(input: {
		readonly scopeId?: string;
		readonly loadId?: string;
		readonly version: SkillMaterialVersion;
	}): void {
		if (this.positivelyDisabled || this.frozen) return;
		if (input.scopeId !== undefined && input.scopeId !== this.scopeId) return;
		if (input.loadId !== undefined) {
			const loadId = this.boundedKey(input.loadId);
			if (loadId === null) {
				this.downgrade();
				return;
			}
			if (this.loadIds.has(loadId)) return;
			if (this.loadIds.size >= this.limits.maxLoads) {
				this.downgrade();
				return;
			}
			this.loadIds.add(loadId);
		}
		const record = this.ensureVersion(input.version);
		if (record) {
			const next = saturatingIncrement(record.loads, this.limits.maxCounter);
			if (next.saturated) this.downgrade();
			record.loads = next.next;
		}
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
		if (this.positivelyDisabled || this.frozen) return;
		if (input.scopeId !== undefined && input.scopeId !== this.scopeId) return;
		const requestId = this.boundedKey(input.requestId);
		if (requestId === null) {
			// An empty/oversized request identity is an OMISSION, never a silent
			// exact count.
			this.downgrade();
			return;
		}
		if (this.requestIds.has(requestId)) return; // idempotent re-delivery
		if (this.requestIds.size >= this.limits.maxRequests) {
			this.downgrade();
			return;
		}
		this.requestIds.add(requestId);
		let any = false;
		const seen = new Set<string>();
		// ACT-CLINEMM-MPS-04-C3 (I4c, R02): the per-EVENT versions list is bounded
		// too, AND every identity is length-validated BEFORE any key is built. A
		// single handoff event could otherwise carry an unbounded array (or one
		// oversized identity) and drive unbounded temporary-set growth and
		// unbounded string concatenation. The traversal (and therefore the
		// temporary dedupe set) is capped at the declared version capacity; the
		// excess is an OMISSION that downgrades coverage, never a silent truncation.
		const maxPerEvent = this.limits.maxVersions;
		const versions = input.versions ?? [];
		if (versions.length > maxPerEvent) this.downgrade();
		for (let index = 0; index < versions.length && index < maxPerEvent; index++) {
			const version = versions[index];
			if (!version) continue;
			const id = this.boundedKey(version.id);
			const source = this.boundedKey(version.source);
			const digest = this.boundedKey(version.digest);
			if (id === null || source === null || digest === null) {
				this.downgrade();
				continue;
			}
			const bounded: SkillMaterialVersion = { id, source, digest };
			const key = skillVersionKey(bounded);
			if (seen.has(key)) continue;
			seen.add(key);
			const record = this.ensureVersion(bounded);
			if (!record) continue;
			record.exposedRequests.add(requestId);
			any = true;
		}
		if (any) this.requestsWithMaterial.add(requestId);
	}

	/**
	 * ACT-CLINEMM-MPS-04-C1 (R06): take the TERMINAL CUT.
	 *
	 * The projected snapshot becomes IMMUTABLE: it is emitted once at the
	 * incumbent terminal publication cut and every later event is FENCED — it can
	 * neither change the emitted snapshot nor reconstitute a fresh `complete`
	 * scope. The first cut is the only cut.
	 */
	freeze(): SkillExposureSnapshot {
		if (this.frozen) return this.frozen;
		this.frozen = this.projectInternal();
		return this.frozen;
	}

	/**
	 * Project the observed facts into ONE canonical structured snapshot. A PURE
	 * function of the accumulated state: iteration is sorted by a deterministic
	 * key, so equivalent observation sets produce byte-identical snapshots
	 * regardless of callback arrival order. After the terminal cut the FROZEN
	 * snapshot is returned unchanged.
	 */
	project(): SkillExposureSnapshot {
		if (this.frozen) return this.frozen;
		return this.projectInternal();
	}

	private projectInternal(): SkillExposureSnapshot {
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
		const totalAttempts = SKILL_ATTEMPT_OUTCOMES.reduce(
			(sum, outcome) => sum + sumOutcome(outcome),
			0,
		);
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
				distinctExposedVersions: versions.filter(
					(row) => row.requestsExposed > 0,
				).length,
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
/**
 * ACT-CLINEMM-MPS-04-C5 (W1b): one bounded per-(route, metric) coverage line
 * handed to the renderer. Structurally typed so the SDK does not depend on the
 * extension's row type.
 */
export interface SkillExposureMetricCoverageLine {
	readonly route: string;
	readonly metric: string;
	readonly coverage: string;
	readonly reason: string;
}

export function renderSkillExposureSection(
	snapshot: SkillExposureSnapshot,
	metricCoverage?: ReadonlyArray<SkillExposureMetricCoverageLine>,
): string {
	const lines: string[] = [];
	lines.push(`---`);
	lines.push(
		`**${SKILL_EXPOSURE_SECTION_HEADING}** (host-generated — not part of the model's report)`,
	);
	if (snapshot.coverage === "disabled") {
		lines.push(
			"- observation: disabled — the skill-exposure observer was positively switched off for this scope",
		);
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
			`- observation: partial — the counts below are NOT exact and NOT a lower bound: ${snapshot.overflow} capacity overflow(s) either omitted further observation or exhausted the de-duplication identity sets, so a repeated occurrence may have been counted again`,
		);
	} else if (snapshot.coverage === "observed-subset") {
		lines.push(
			"- observation: observed subset — the OBSERVABLE window was fully observed, so the counts below are trustworthy for the observed subset; the AGGREGATE exposure is NOT claimed exact because an applicable route/metric is structurally unobservable in V1 (trusted-user submitted exposure has no user-message handoff provenance — it is UNKNOWN, not zero)",
		);
	} else if (snapshot.coverage === "observed-partial") {
		lines.push(
			"- observation: partial observation — at least one applicable route/metric WAS independently observed, so its measurement is conserved below; the window is NOT complete and the AGGREGATE exposure is NOT claimed exact. Every metric listed UNAVAILABLE or DISABLED is UNKNOWN, NOT zero",
		);
	} else {
		lines.push("- observation: complete observed window");
	}
	lines.push(
		"- provenance: exposure is PROVEN presence at the host request handoff, not instruction adherence",
	);
	// ACT-CLINEMM-MPS-04-C5 (W1b): the per-(route, metric) coverage is stated
	// explicitly so an unobservable metric reads as UNKNOWN, never as zero.
	// ACT-CLINEMM-MPS-05 (W3): COMPACT default presentation. Only a row that is
	// NOT exact carries a qualification the reader must see; the complete
	// per-(route, metric) matrix (including the EXACT rows) is conserved in the
	// structured receipt (`metricCoverage`), so the default section no longer
	// repeats the default EXACT rows.
	if (metricCoverage && metricCoverage.length > 0) {
		for (const row of metricCoverage) {
			if (row.coverage === "EXACT") continue;
			lines.push(
				`- coverage ${row.route}/${row.metric}: ${row.coverage}${row.reason && row.reason !== "OBSERVED_COMPLETE" ? ` (${row.reason})` : ""}`,
			);
		}
	}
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
		lines.push(
			"- calls: 0 | no skill invocation was attempted in this observed window",
		);
	} else {
		lines.push(
			`- calls: ${t.attempts} | selected: ${t.selected} | loaded: ${t.loaded} | failed/denied: ${failedAttempts}`,
		);
	}
	// ACT-CLINEMM-MPS-05 (W3): the request-exposure total and the distinct
	// exposed-version total are ONE line, not two duplicated lines. The
	// submitted-exposure witness is the DIRECT tool-result lineage, so the
	// figure is explicitly an observed-DIRECT count; the trusted-user submitted
	// exposure stays structurally UNAVAILABLE in V1 and is reported as UNKNOWN,
	// never as zero.
	lines.push(
		`- observed direct submitted exposure: ${t.uniqueRequestsWithSkillMaterial} request(s) with proven direct skill material${snapshot.coverage === "complete" ? " (exact: complete observed window)" : snapshot.coverage === "observed-subset" ? " (observed subset — aggregate exposure not exact)" : ""} | distinct exposed versions: ${t.distinctExposedVersions}`,
	);
	lines.push(
		"- trusted-user submitted exposure: unavailable in V1 — no user-message handoff provenance; this is UNKNOWN, NOT zero",
	);
	if (snapshot.versions.length === 0) {
		lines.push("- no skill version was resolved in this observed window");
		return lines.join("\n");
	}
	for (const row of snapshot.versions) {
		lines.push(`- \`${row.id}\` [${row.source}, ${row.digest.slice(0, 12)}…]`);
		lines.push(
			`  calls ${row.calls} | loads ${row.loads} | requests exposed ${row.requestsExposed}`,
		);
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

	constructor(
		maxScopes = 64,
		limits: SkillExposureLimits = SKILL_EXPOSURE_LIMITS,
	) {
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
