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
	classifySurfaceRelation,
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
	readonly surface: "equal" | "append" | "replaced" | "unknown";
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
	readonly surfaceDigestChain: SurfaceDigestChain;
}

const scopeScratch = new Map<string, ScopeScratch>();
let scopeScratchEvicted = false;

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
	 * Retained in bounded scratch state only; never exported.
	 */
	readonly surfaceDigestChain?: SurfaceDigestChain;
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
	const key = scopeKeyFor(context);
	const previous = key === undefined ? undefined : scopeScratch.get(key);

	// PREDECESSOR PRESENCE is a three-valued fact. An unestablished scope key
	// yields UNKNOWN; an evicted scratch entry yields UNKNOWN (the predecessor
	// was LOST, not absent); a positively established scope with no prior
	// entry and no eviction yields NONE.
	let predecessor: PredecessorPresence;
	if (key === undefined) {
		predecessor = "unknown";
	} else if (previous !== undefined) {
		predecessor = "observed";
	} else if (scopeScratchEvicted) {
		predecessor = "unknown";
	} else {
		predecessor = "none";
	}

	const identity = classifyLogicalIdentityRelation(
		previous?.logicalIdentity,
		context.preparationRequestId,
	);
	const scope = classifyScopeComparability(previous?.scopeFacts, scopeFactsFor(context));
	const surface = classifySurfaceRelation(
		previous?.surfaceDigestChain,
		observation.surfaceDigestChain,
	);

	const classified = classifyGatedRequestSeries({
		predecessor,
		identity,
		scope,
		surface,
	});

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

	const record: PreparationAttributionRecord = {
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
		predecessor,
		identity,
		scope,
		surface,
		classification: classified.classification,
	};

	appendToRing(record);

	// The predecessor scratch is updated AFTER the classification so the
	// CURRENT observation is never compared against itself.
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
			surfaceDigestChain: observation.surfaceDigestChain ?? [],
		});
	}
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
