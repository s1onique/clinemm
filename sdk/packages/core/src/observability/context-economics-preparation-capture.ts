/**
 * ACT-CLINEMM-HAA-04-03-C1 — the RETAINED PREPARATION ATTRIBUTION seam.
 *
 * WHY THIS EXISTS
 * ---------------
 * The qualified HAA-04-03 attribution kernel (`computeStageConservation` E2,
 * `classifyRequestSeries` E3) had NO production consumer: nothing in the
 * installed runtime observed the inputs it decides over, so no emitted
 * evidence carried an E2 conservation or an E3 series classification.
 *
 * This module is the bounded RETAINED seam between the ACTUAL preparation
 * (`SessionRuntimeOrchestrator.prepareProviderMessagesForApi`) and the
 * INCUMBENT incident export (`buildCacheEvidence`). It adds no new evidence
 * store, no new protocol and no second accounting engine: it is a bounded
 * ring, mirroring the incumbent `cache-usage-evidence-source` ring.
 *
 * WHAT IS RETAINED
 * ----------------
 * Counts, identifiers, enum classifications and unit/scope names ONLY. No
 * message text, no prompt, no tool argument or result, no path, no header,
 * no credential and no surface digest is retained for export: the surface
 * comparator runs over opaque per-message prefix digests held ONLY in bounded
 * scratch state, and only the derived RELATION leaves this module.
 *
 * WHAT IS NOT RETAINED
 * --------------------
 * When capture is not ARMED this module holds and changes NOTHING: an
 * unarmed observation is a no-op, so `capture disabled` has zero
 * state-semantic delta on the runtime.
 */
import { createHash } from "node:crypto";
import {
	classifyGatedRequestSeries,
	classifyLogicalIdentityRelation,
	classifyScopeComparability,
	deriveProjectionStageConservation,
	type LogicalIdentityRelation,
	type ObservedScopeFacts,
	type PredecessorPresence,
	type ScopeComparability,
	type SurfaceDigestChain,
} from "./pck-cache-latency/context-economics-bridge";
import type {
	RequestSeriesClass,
	StageEdge,
} from "./pck-cache-latency/context-economics-attribution";

/**
 * The TRUSTED scoped identity of the preparation that produced an observation.
 *
 * Every field is bound from the ACTUAL invocation — never from chronology,
 * a mutable global "current" value, a message count or the nearest event. An
 * absent field stays ABSENT, which the gate treats as UNKNOWN.
 */
export interface PreparationObservationContext {
	readonly sessionId?: string;
	readonly taskId?: string;
	readonly preparationRequestId?: string;
	readonly modelId?: string;
	readonly providerId?: string;
}

/**
 * ONE retained preparation attribution observation.
 *
 * `stage` carries the ACTUAL measured endpoints and the E2 conservation
 * derived from them by the kernel; `series` carries the E3 classification
 * derived from the gated observed evidence.
 */
export interface PreparationAttributionRecord {
	readonly sessionId?: string;
	readonly taskId?: string;
	readonly preparationRequestId?: string;
	readonly modelId?: string;
	readonly providerId?: string;
	readonly observedAt: number;
	/** The content-free observed projection endpoints. */
	readonly originalBytes?: number;
	readonly projectedBytes?: number;
	/** Whether an intervening extension builder makes the edge COMPOSITE. */
	readonly compositeEdge: boolean;
	/** E2: the kernel's signed telescoping conservation over the endpoints. */
	readonly stageExact: boolean;
	readonly stageNet?: number;
	readonly stageEdges: readonly StageEdge[];
	/** E3: the gated observed evidence and the kernel's classification. */
	readonly predecessor: PredecessorPresence;
	readonly identity: LogicalIdentityRelation;
	readonly scope: ScopeComparability;
	/**
	 * The kernel GATE input surface relation. For a submitted-lineage
	 * classification this is derived from the FINAL client representation
	 * equality relation (`finalRepresentationRelation`): `equal` only when a
	 * complete comparable same-version whole-representation fingerprint is
	 * equal, otherwise `unknown`. It is never `append`/`replaced` — an unequal
	 * whole fingerprint cannot establish append-vs-replacement, and the
	 * incumbent message-prefix relation (`classifySurfaceRelation`) is a
	 * DIFFERENT relation that is never used to classify submitted lineage.
	 */
	readonly surface: "equal" | "append" | "replaced" | "unknown";
	/**
	 * ACT-CLINEMM-HAA-04-03-C7 (S2/S3): the whole FINAL client-representation
	 * equality relation for one ELIGIBLE SUBMITTED request. `equal` requires a
	 * complete comparable same-version fingerprint on BOTH sides and equal
	 * digests; `differs` discloses a known difference WITHOUT asserting an
	 * append/replacement classification; `unknown` means the evidence is
	 * absent/incomparable. The digest itself is NEVER retained or exported.
	 */
	readonly finalRepresentationRelation?: "equal" | "differs" | "unknown";
	/**
	 * ACT-CLINEMM-HAA-04-03-C7 (S1/S3): whether an ELIGIBLE ACTUAL SUBMISSION
	 * observation was bound to this preparation. An evaluated preparation that
	 * never dispatched stays `false` and never advances submitted lineage.
	 */
	readonly submitted?: boolean;
	readonly classification: RequestSeriesClass;
}

/** The retention accounting of the ring, in the incumbent GLOBAL_RING idiom. */
export interface PreparationAttributionRetention {
	readonly capacity: number;
	readonly recordsObserved: number;
	readonly recordsRetained: number;
	readonly recordsEvicted: number;
	readonly accountingScope: "GLOBAL_RING";
}

/** The retained evidence the export reads. */
export interface RetainedPreparationAttribution {
	readonly captureArmed?: boolean;
	readonly records: readonly PreparationAttributionRecord[];
	readonly retention: PreparationAttributionRetention;
}

const DEFAULT_CAPACITY = 256;
const DEFAULT_SCOPE_CAPACITY = 32;
/**
 * ACT-CLINEMM-HAA-04-03-C7 (S2): the bounded pending-preparation index. It
 * holds the retained record a SUBMISSION observation may bind to by EXACT
 * identity; an evicted entry makes the later submission UNMATCHED, which is
 * disclosed as `submitted === false` / `unknown`, never as a first observation.
 */
const DEFAULT_PENDING_CAPACITY = 256;
/** The bounded per-preparation attempt population (distinct certified attempts). */
const DEFAULT_ATTEMPT_CAPACITY = 8;

interface AttributionRing {
	capacity: number;
	slot: Array<PreparationAttributionRecord | undefined>;
	head: number;
	count: number;
	observed: number;
	evicted: number;
}

/**
 * The bounded retained ring.
 *
 * It mirrors the incumbent ring semantics (bounded capacity, oldest-first
 * eviction) and, like the incumbent, ACCOUNTS for the loss so an evicted
 * predecessor is disclosed as UNKNOWN rather than silently becoming the first
 * observation of a series.
 */
const ring: AttributionRing = {
	capacity: DEFAULT_CAPACITY,
	slot: [],
	head: 0,
	count: 0,
	observed: 0,
	evicted: 0,
};

/**
 * The bounded scratch state that holds the PREDECESSOR facts per scope.
 *
 * It holds opaque prefix digests (never content) and the observed scope facts.
 * A scope whose entry was evicted makes the next observation's predecessor
 * presence UNKNOWN — a lost predecessor is never reported as "no predecessor".
 */
interface ScopeScratch {
	readonly logicalIdentity?: string;
	readonly scopeFacts: ObservedScopeFacts;
	/**
	 * ACT-CLINEMM-HAA-04-03-C7 (S3): the FINAL client-representation evidence of
	 * the last ELIGIBLE SUBMITTED request in this scope. The digest stays in
	 * bounded scratch state and is never retained for export.
	 */
	readonly finalRepresentation?: FinalClientRepresentation;
}

const scopeScratch = new Map<string, ScopeScratch>();
let scopeScratchEvicted = false;

/**
 * ACT-CLINEMM-HAA-04-03-C7 (S2): the whole FINAL client-side representation
 * evidence of ONE request. `fingerprint` is the incumbent versioned producer's
 * digest (`computeFinalProjectionFingerprint`), and it is NEVER exported — only
 * the derived equality relation leaves this module.
 */
export interface FinalClientRepresentation {
	readonly fingerprint?: string;
	readonly representation?: string;
	readonly representationVersion?: number;
	readonly producer?: string;
}

/** The pending-preparation index record a submission may bind to. */
interface PendingPreparation {
	readonly context: PreparationObservationContext;
	readonly scopeKey?: string;
	record: MutablePreparationAttributionRecord;
	readonly attempts: Set<string>;
}

const pendingPreparations = new Map<string, PendingPreparation>();
let pendingPreparationsEvicted = false;

type MutablePreparationAttributionRecord = {
	-readonly [K in keyof PreparationAttributionRecord]: PreparationAttributionRecord[K];
};

/**
 * The EXACT identity key a pending preparation is indexed by.
 *
 * It is the pair (positively established session id, preparation request id).
 * A missing/empty part yields `undefined`: an observation without an exact
 * identity can never be joined to a preparation.
 */
function preparationKeyFor(
	sessionId: string | undefined,
	preparationRequestId: string | undefined,
): string | undefined {
	if (
		typeof sessionId !== "string" ||
		sessionId.length === 0 ||
		typeof preparationRequestId !== "string" ||
		preparationRequestId.length === 0
	) {
		return undefined
	}
	return `${sessionId}\u0000${preparationRequestId}`
}

/**
 * The FINAL whole-representation equality relation between two sides.
 *
 * `equal` requires a COMPLETE comparable same-version representation on BOTH
 * sides and equal digests. `differs` discloses a KNOWN difference WITHOUT
 * asserting append-vs-replacement. `unknown` covers absent, incomplete or
 * incomparable evidence (different representation kind/version/producer).
 */
function classifyFinalRepresentationRelation(
	previous: FinalClientRepresentation | undefined,
	current: FinalClientRepresentation | undefined,
): "equal" | "differs" | "unknown" {
	if (previous === undefined || current === undefined) {
		return "unknown"
	}
	const a = previous.fingerprint
	const b = current.fingerprint
	if (typeof a !== "string" || a.length === 0 || typeof b !== "string" || b.length === 0) {
		return "unknown"
	}
	if (
		previous.representation === undefined ||
		current.representation === undefined ||
		previous.representation !== current.representation ||
		previous.representationVersion === undefined ||
		current.representationVersion === undefined ||
		previous.representationVersion !== current.representationVersion
	) {
		return "unknown"
	}
	if (
		previous.producer !== undefined &&
		current.producer !== undefined &&
		previous.producer !== current.producer
	) {
		return "unknown"
	}
	return a === b ? "equal" : "differs"
}

/** The capture arming gate. `undefined` means the configuration is NOT KNOWN. */
let captureArmed: boolean | undefined = undefined;

/**
 * Arms or disarms the retained preparation attribution capture.
 *
 * `undefined` clears the configuration back to "not known". The gate is
 * checked FIRST on every observation: an unarmed observation changes nothing
 * at all.
 */
export function setPreparationAttributionCaptureArmed(armed: boolean | undefined): void {
	captureArmed = armed;
}

/** Whether the capture is armed, as a cheap gate for the producer seam. */
export function isPreparationAttributionCaptureArmed(): boolean {
	return captureArmed === true;
}

/** The content-free observation one preparation supplies. */
export interface PreparationObservation {
	readonly context: PreparationObservationContext;
	readonly originalBytes?: number;
	readonly projectedBytes?: number;
	readonly compositeEdge: boolean;
	readonly observedAt: number;
	/**
	 * The opaque per-message PREFIX digest chain of the projected surface.
	 * Retained in bounded scratch state only; never exported. It is NOT the
	 * submitted-lineage comparator: the incumbent message-prefix relation is a
	 * DIFFERENT relation from the FINAL whole-client-representation equality
	 * ACT-CLINEMM-HAA-04-03-C7 qualifies (see `finalRepresentation`).
	 */
	readonly surfaceDigestChain?: SurfaceDigestChain;
	/**
	 * ACT-CLINEMM-HAA-04-03-C7 (S3): the FINAL client-side representation
	 * evidence of the PREPARED request, supplied by the incumbent
	 * `computeFinalProjectionFingerprint` producer through the actual submission
	 * channel. Absent evidence stays UNKNOWN.
	 */
	readonly finalRepresentation?: FinalClientRepresentation;
}

/**
 * The scope key the predecessor scratch is bound to.
 *
 * It is derived from the POSITIVELY ESTABLISHED session and task identity.
 * A missing identity yields `undefined`, and the observation's predecessor is
 * then UNKNOWN: two different scopes are never joined by a default key.
 */
function scopeKeyFor(context: PreparationObservationContext): string | undefined {
	if (context.sessionId === undefined || context.taskId === undefined) {
		return undefined;
	}
	if (context.sessionId.length === 0 || context.taskId.length === 0) {
		return undefined;
	}
	return `${context.sessionId}\u0000${context.taskId}`;
}

function scopeFactsFor(context: PreparationObservationContext): ObservedScopeFacts {
	return {
		...(context.taskId !== undefined ? { taskId: context.taskId } : {}),
		...(context.modelId !== undefined ? { modelId: context.modelId } : {}),
		...(context.providerId !== undefined
			? { requestedProviderId: context.providerId }
			: {}),
	};
}

/**
 * Observe ONE actual preparation and retain its attribution.
 *
 * FAILURE ISOLATED: the caller wraps this in a `try`/`catch`, and this
 * function itself changes nothing before the arming gate. An unarmed call
 * returns immediately — no ring write, no scratch write, no counter.
 */
export function observePreparationAttribution(observation: PreparationObservation): void {
	if (captureArmed !== true) {
		return;
	}
	const { context } = observation;

	// E2: the kernel's signed telescoping conservation over the observed
	// endpoints. An unobserved endpoint yields an ABSENT net, never zero.
	const conservation = deriveProjectionStageConservation({
		...(observation.originalBytes !== undefined
			? { originalBytes: observation.originalBytes }
			: {}),
		...(observation.projectedBytes !== undefined
			? { projectedBytes: observation.projectedBytes }
			: {}),
		compositeEdge: observation.compositeEdge,
	});

	// ACT-CLINEMM-HAA-04-03-C7 (S1/S3): an EVALUATED PREPARATION is NOT a
	// submitted request. This record is retained as the E2 measurement only:
	// its E3 fields stay UNKNOWN and `submitted` stays FALSE until an ELIGIBLE
	// ACTUAL SUBMISSION observation binds to THIS exact preparation identity.
	// The predecessor scratch is NOT advanced here — a preparation that is
	// stopped, refused, over-budget or denied before the adapter must not
	// become the lineage predecessor of a later real submission.
	const record: MutablePreparationAttributionRecord = {
		...(context.sessionId !== undefined ? { sessionId: context.sessionId } : {}),
		...(context.taskId !== undefined ? { taskId: context.taskId } : {}),
		...(context.preparationRequestId !== undefined
			? { preparationRequestId: context.preparationRequestId }
			: {}),
		...(context.modelId !== undefined ? { modelId: context.modelId } : {}),
		...(context.providerId !== undefined ? { providerId: context.providerId } : {}),
		observedAt: observation.observedAt,
		...(observation.originalBytes !== undefined
			? { originalBytes: observation.originalBytes }
			: {}),
		...(observation.projectedBytes !== undefined
			? { projectedBytes: observation.projectedBytes }
			: {}),
		compositeEdge: observation.compositeEdge,
		stageExact: conservation.exact,
		...(conservation.net !== undefined ? { stageNet: conservation.net } : {}),
		stageEdges: conservation.edges,
		predecessor: "unknown",
		identity: "unknown",
		scope: "unknown",
		surface: "unknown",
		finalRepresentationRelation: "unknown",
		submitted: false,
		classification: "unknown",
	};

	appendToRing(record);

	// The bounded pending index is what a SUBMISSION observation may bind to.
	const pendingKey = preparationKeyFor(context.sessionId, context.preparationRequestId);
	if (pendingKey !== undefined) {
		pendingPreparations.delete(pendingKey);
		if (pendingPreparations.size >= DEFAULT_PENDING_CAPACITY) {
			const oldest = pendingPreparations.keys().next();
			if (!oldest.done) {
				pendingPreparations.delete(oldest.value);
			}
			pendingPreparationsEvicted = true;
		}
		const scopeKey = scopeKeyFor(context);
		pendingPreparations.set(pendingKey, {
			context,
			...(scopeKey !== undefined ? { scopeKey } : {}),
			record,
			attempts: new Set<string>(),
		});
	}
}

/** One ELIGIBLE ACTUAL SUBMISSION observation from the incumbent trace channel. */
export interface SubmittedRequestLineageObservation {
	readonly sessionId?: string;
	/**
	 * ACT-CLINEMM-HAA-04-03-C7-C1 (C1-S2a): the CERTIFIED task scope of the
	 * submission, forwarded verbatim from the certified logical invocation key.
	 * It is a REQUIRED, positively established part of the exact identity: an
	 * absent/empty task, or a task that differs from the pending preparation's
	 * positively established task, can never bind — even when session,
	 * preparation and model agree.
	 */
	readonly taskId?: string;
	readonly preparationRequestId?: string;
	/** The CERTIFIED physical attempt id (`modelRequestId`) of this submission. */
	readonly attemptId?: string;
	readonly providerId?: string;
	readonly modelId?: string;
	readonly finalRepresentation?: FinalClientRepresentation;
	readonly observedAt: number;
}

/**
 * ACT-CLINEMM-HAA-04-03-C7 (S1/S2/S3): bind ONE ELIGIBLE ACTUAL SUBMISSION
 * observation to the EXACT preparation it belongs to and advance the submitted
 * E3 lineage.
 *
 * FAIL-CLOSED JOIN: the observation must carry a positively established
 * session id, preparation request id and certified attempt id, and it must
 * match a pending preparation by that exact pair. Missing, foreign, evicted or
 * conflicting facts change NOTHING: no record update, no scratch advance and
 * no new E2 row.
 *
 * IDEMPOTENT BY ATTEMPT: a repeated observation of the SAME certified attempt
 * changes nothing. A DISTINCT certified attempt of the same preparation is
 * conserved in the bounded attempt population but adds no second E2 row and
 * does not re-classify the preparation.
 *
 * Returns whether the observation was newly bound to a preparation.
 */
export function observeSubmittedRequestLineage(
	observation: SubmittedRequestLineageObservation,
): boolean {
	if (captureArmed !== true) {
		return false;
	}
	const pendingKey = preparationKeyFor(observation.sessionId, observation.preparationRequestId);
	if (pendingKey === undefined) {
		return false;
	}
	if (typeof observation.attemptId !== "string" || observation.attemptId.length === 0) {
		// A submission without a CERTIFIED attempt identity cannot bind.
		return false;
	}
	const pending = pendingPreparations.get(pendingKey);
	if (pending === undefined) {
		// Foreign / evicted / never observed preparation: no join, no advance.
		return false;
	}
	// ACT-CLINEMM-HAA-04-03-C7-C1 (C1-S2a/C1-S2b): EXACT TASK SCOPE. A
	// submission may bind ONLY when BOTH sides positively establish the task
	// identity AND the two are equal. An absent/empty task on either side, or a
	// known different task, is a TRUE NO-OP: no record mutation, no attempt
	// conservation, no history advance. The certified task is the submission's
	// own established scope fact; it is never inferred from the current owner
	// after the fact.
	const pendingTaskId = pending.context.taskId;
	if (typeof observation.taskId !== "string" || observation.taskId.length === 0) {
		return false;
	}
	if (typeof pendingTaskId !== "string" || pendingTaskId.length === 0) {
		return false;
	}
	if (observation.taskId !== pendingTaskId) {
		return false;
	}
	// CONFLICTING observation facts cannot create a join.
	if (
		observation.providerId !== undefined &&
		pending.context.providerId !== undefined &&
		observation.providerId.length > 0 &&
		pending.context.providerId.length > 0 &&
		observation.providerId !== pending.context.providerId
	) {
		return false;
	}
	if (
		observation.modelId !== undefined &&
		pending.context.modelId !== undefined &&
		observation.modelId.length > 0 &&
		pending.context.modelId.length > 0 &&
		observation.modelId !== pending.context.modelId
	) {
		return false;
	}
	// DUPLICATE attempt observation: idempotent.
	if (pending.attempts.has(observation.attemptId)) {
		return false;
	}
	if (pending.attempts.size >= DEFAULT_ATTEMPT_CAPACITY) {
		// The bounded attempt population is full: this distinct attempt is NOT
		// admitted to the lineage record (conservative, disclosed by absence).
		return false;
	}
	pending.attempts.add(observation.attemptId);

	if (pending.record.submitted === true) {
		// A DISTINCT retry attempt of an already submitted preparation: the
		// attempt is conserved above, the E2 row and its classification are not
		// rewritten and no second E2 accounting is added.
		return false;
	}

	const context = pending.context;
	const key = pending.scopeKey;
	const previous = key === undefined ? undefined : scopeScratch.get(key);
	return bindSubmittedLineage({
		pending,
		key,
		previous,
		context,
		finalRepresentation: observation.finalRepresentation,
	});
}

function bindSubmittedLineage(args: {
	readonly pending: PendingPreparation;
	readonly key: string | undefined;
	readonly previous: ScopeScratch | undefined;
	readonly context: PreparationObservationContext;
	readonly finalRepresentation: FinalClientRepresentation | undefined;
}): boolean {
	const { pending, key, previous, context, finalRepresentation } = args;

	// PREDECESSOR PRESENCE is three-valued: an unestablished scope key is
	// UNKNOWN; an evicted scratch entry is UNKNOWN (lost, not absent); an
	// established key with no prior SUBMITTED entry and no eviction is NONE.
	let predecessor: PredecessorPresence;
	if (key === undefined) {
		predecessor = "unknown";
	} else if (previous !== undefined) {
		predecessor = "observed";
	} else if (scopeScratchEvicted || pendingPreparationsEvicted) {
		predecessor = "unknown";
	} else {
		predecessor = "none";
	}

	const identity = classifyLogicalIdentityRelation(
		previous?.logicalIdentity,
		context.preparationRequestId,
	);
	const scope = classifyScopeComparability(previous?.scopeFacts, scopeFactsFor(context));
	const finalRepresentationRelation = classifyFinalRepresentationRelation(
		previous?.finalRepresentation,
		finalRepresentation,
	);
	// The gate's surface input is derived from the FINAL whole-representation
	// equality relation: `equal` ONLY on a complete comparable same-version
	// equal fingerprint, otherwise UNKNOWN. Never append/replaced.
	const surface = finalRepresentationRelation === "equal" ? "equal" : "unknown";

	const classified = classifyGatedRequestSeries({
		predecessor,
		identity,
		scope,
		surface,
	});

	pending.record.predecessor = predecessor;
	pending.record.identity = identity;
	pending.record.scope = scope;
	pending.record.surface = surface;
	pending.record.finalRepresentationRelation = finalRepresentationRelation;
	pending.record.submitted = true;
	pending.record.classification = classified.classification;

	// The submitted predecessor scratch is advanced ONLY here, AFTER the
	// classification, so the CURRENT submission is never compared to itself.
	if (key !== undefined) {
		scopeScratch.delete(key);
		if (scopeScratch.size >= DEFAULT_SCOPE_CAPACITY) {
			const oldest = scopeScratch.keys().next();
			if (!oldest.done) {
				scopeScratch.delete(oldest.value);
			}
			scopeScratchEvicted = true;
		}
		scopeScratch.set(key, {
			...(context.preparationRequestId !== undefined
				? { logicalIdentity: context.preparationRequestId }
				: {}),
			scopeFacts: scopeFactsFor(context),
			...(finalRepresentation !== undefined
				? { finalRepresentation: finalRepresentation }
				: {}),
		});
	}
	return true;
}

function appendToRing(record: PreparationAttributionRecord): void {
	if (ring.capacity <= 0) {
		ring.observed += 1;
		ring.evicted += 1;
		return;
	}
	if (ring.slot.length < ring.capacity) {
		ring.slot[ring.count] = record;
	} else {
		ring.slot[ring.head] = record;
		ring.evicted += 1;
	}
	if (ring.count < ring.capacity) {
		ring.count += 1;
	} else {
		ring.head = (ring.head + 1) % ring.capacity;
	}
	ring.observed += 1;
}

/** The retained attribution records, in observation order. */
export function getPreparationAttributionRecords(): readonly PreparationAttributionRecord[] {
	const records: PreparationAttributionRecord[] = [];
	const start = ring.count === ring.capacity ? ring.head : 0;
	for (let offset = 0; offset < ring.count; offset++) {
		const record = ring.slot[(start + offset) % ring.capacity];
		if (record) {
			records.push(record);
		}
	}
	return records;
}

/** The retention accounting of the ring. */
export function getPreparationAttributionRetention(): PreparationAttributionRetention {
	return {
		capacity: ring.capacity,
		recordsObserved: ring.observed,
		recordsRetained: ring.count,
		recordsEvicted: ring.evicted,
		accountingScope: "GLOBAL_RING",
	};
}

/**
 * Reads the retained preparation attribution for the export.
 *
 * Returns `undefined` when the producer supplied NO evidence AND no arming
 * configuration — the incumbent distinction between "no evidence" and
 * "capture was never armed".
 */
export function readRetainedPreparationAttribution():
	| RetainedPreparationAttribution
	| undefined {
	const records = getPreparationAttributionRecords();
	if (records.length === 0 && captureArmed === undefined) {
		return undefined;
	}
	return {
		captureArmed,
		records,
		retention: getPreparationAttributionRetention(),
	};
}

/** Clears the retained attribution, the scratch state and the arming gate. */
export function clearPreparationAttribution(): void {
	ring.slot = [];
	ring.head = 0;
	ring.count = 0;
	ring.observed = 0;
	ring.evicted = 0;
	scopeScratch.clear();
	scopeScratchEvicted = false;
	pendingPreparations.clear();
	pendingPreparationsEvicted = false;
	captureArmed = undefined;
}

/**
 * The opaque per-message PREFIX digest chain of one observed surface.
 *
 * `chain[i]` chains the previous digest with the message's canonical
 * serialization, so equal leading digests establish equal leading messages.
 * The digests stay in bounded scratch state and are never exported.
 */
export function computeSurfaceDigestChain(
	canonicalMessages: readonly string[],
): SurfaceDigestChain {
	const chain: string[] = [];
	let running = "";
	for (const canonical of canonicalMessages) {
		running = createHash("sha256")
			.update(running, "utf8")
			.update("\u0000", "utf8")
			.update(canonical, "utf8")
			.digest("hex");
		chain.push(running);
	}
	return chain;
}

/**
 * The CONTENT-FREE projection meter.
 *
 * Counts the UTF-8 bytes of the TEXT payload of every tool-result block in a
 * message list. Only `type === "tool_result"` blocks contribute, and only
 * their TEXT content: image/file payloads are a different unit and different
 * scope, so they are NOT mixed into this metric.
 *
 * The walk is pure and defensive: an unexpected shape is skipped, never
 * coerced, so observation can never throw inside a build.
 */
export function measureToolResultTextBytes(messages: readonly unknown[]): number {
	let total = 0;
	for (const message of messages) {
		if (message === null || typeof message !== "object") {
			continue
		}
		const content = (message as { content?: unknown }).content
		if (!Array.isArray(content)) {
			continue
		}
		for (const block of content) {
			if (block === null || typeof block !== "object") {
				continue
			}
			const typed = block as { type?: unknown; content?: unknown }
			if (typed.type !== "tool_result") {
				continue
			}
			total += utf8BytesOfToolResultContent(typed.content);
		}
	}
	return total;
}

function utf8BytesOfToolResultContent(content: unknown): number {
	if (typeof content === "string") {
		return Buffer.byteLength(content, "utf8");
	}
	if (!Array.isArray(content)) {
		return 0;
	}
	let total = 0;
	for (const part of content) {
		if (part === null || typeof part !== "object") {
			continue
		}
		const typed = part as { type?: unknown; text?: unknown };
		if (typed.type === "text" && typeof typed.text === "string") {
			total += Buffer.byteLength(typed.text, "utf8");
		}
	}
	return total;
}

/**
 * The canonical serialization of ONE message for the surface digest chain.
 *
 * It carries the message ROLE and its CONTENT only — the runtime-owned
 * attribution metadata envelope is NOT part of the provider-visible surface,
 * so it cannot make two otherwise identical surfaces look different. The
 * serialization is private to the digest computation and is never retained.
 */
export function canonicalizeMessageForSurface(message: unknown): string {
	if (message === null || typeof message !== "object") {
		return "null"
	}
	const typed = message as { role?: unknown; content?: unknown }
	return JSON.stringify([typed.role ?? null, typed.content ?? null])
}
