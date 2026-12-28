/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01)
 *
 * The privacy-safe, one-click local ZIP export.
 *
 * WHAT THIS PRODUCES
 * ------------------
 *
 *   clinemm-incident.zip
 *     manifest.json
 *     summary.json
 *     build-identity.json
 *     coverage.json
 *     completion-timeline.jsonl
 *     containment-provenance.json
 *     reconciliation-timeline.jsonl
 *     phase-writers.jsonl
 *     continuation-summary.json
 *     README.txt
 *
 * PRIVACY CONTRACT (the default support ZIP)
 * ------------------------------------------
 *
 * The default ZIP EXCLUDES:
 *
 *   - command bodies,
 *   - stdout / stderr,
 *   - environment variables,
 *   - API keys and secrets,
 *   - model prompts and responses,
 *   - raw tool-call payloads,
 *   - workspace file contents,
 *   - absolute filesystem paths,
 *   - Git remote URLs, and
 *   - authentication material.
 *
 * The serializer does NOT serialize whole event objects and attempt to
 * redact them afterwards. Every exported value is built from a STRICT
 * ALLOWLIST, and strings and arrays are capped BEFORE serialization.
 *
 * SAFE ARCHIVE CONSTRUCTION
 * -------------------------
 *
 *   - Archive paths are FIXED, NORMALIZED, RELATIVE names. A path
 *     that is absolute, contains `..`, or contains a path separator
 *     outside the fixed set is REJECTED.
 *   - The archive size is bounded before saving.
 *   - NO unexpected file discovered in storage is included.
 *   - NOTHING is transmitted. There is no network call in this module.
 *
 * ZIP LIBRARY
 * -----------
 *
 * `archiver` is ALREADY a declared dependency of the extension
 * package (`apps/vscode/package.json` -> `dependencies.archiver`) and is
 * already installed. No new dependency is added.
 */

import { createHash } from "node:crypto"
import { createWriteStream } from "node:fs"
import { mkdir } from "node:fs/promises"
import { dirname, normalize, sep } from "node:path"
import archiver from "archiver"
import { type AutomaticIncident, buildAutomaticIncidentSummary, utf8ByteLength } from "./automatic-incident-capture"
import { buildCacheEvidence, type CacheEvidenceInput } from "./cache-economics-export"
import {
	getEffectiveIncidentBudgetPolicy,
	type IncidentBudgetPolicy,
	incidentBudgetProvenance,
	unknownIncidentBudgetProvenance,
} from "./incident-budget-policy"
import { type EvidenceInventory } from "./incident-evidence-inventory"
import { buildIncidentCaptureCoverage } from "./incident-gap-report"

/**
 * The export schema version.
 */
export const AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION = 1

/**
 * The maximum size of the produced archive, in bytes.
 */
export const MAX_EXPORT_ARCHIVE_BYTES = 8 * 1024 * 1024

/**
 * The maximum length of any single exported string.
 */
const MAX_STRING_LENGTH = 512

/**
 * The maximum number of entries in any exported array.
 */
const MAX_ARRAY_LENGTH = 512

/**
 * The FIXED set of archive paths. Nothing else may ever enter the
 * archive.
 */
export const EXPORT_ARCHIVE_PATHS = [
	"manifest.json",
	"summary.json",
	"build-identity.json",
	"coverage.json",
	"completion-timeline.jsonl",
	"containment-provenance.json",
	"reconciliation-timeline.jsonl",
	"phase-writers.jsonl",
	"continuation-summary.json",
	"README.txt",
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W3):
	// the EVIDENCE INVENTORY members.
	//
	// `evidence-index.json` carries the DISPOSITION and the
	// AVAILABILITY / IDENTITY-SCOPE classification of every inventoried
	// collector. The remaining members carry the privacy-safe records
	// selected for the subject.
	//
	// The member set is FIXED: every member is always present, even
	// when the collector produced no record for the subject. An empty
	// member plus an explicit availability in the index is never
	// presented as a complete capture.
	"evidence-index.json",
	"evidence-completion-flight-recorder.jsonl",
	"evidence-turn-state-writers.jsonl",
	"evidence-bcb-observation-unavailable.jsonl",
	"evidence-continuation-cardinality.jsonl",
	"evidence-task-header-selector-input.jsonl",
	"evidence-model-behavior-trace.jsonl",
	"evidence-background-owner-correlation.jsonl",
	"evidence-background-job-liveness.jsonl",
	"evidence-host-ownership.jsonl",
	"evidence-post-terminal-authority.jsonl",
	"evidence-contextual-counters.jsonl",
	// ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4): the HEP
	// compaction shadow's AVAILABILITY classification.
	//
	// It is always present, even when it holds no receipt, so an archive
	// can distinguish a DISABLED HEP from an UNAVAILABLE one and from an
	// UNEXERCISED one instead of reporting zero receipts indistinguishably.
	"evidence-hep-shadow-availability.jsonl",
	// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the HEP TWL
	// ALLOCATION shadow's AVAILABILITY classification.
	//
	// It is always present, even when it holds no receipt, so an archive
	// can distinguish a DISABLED TWL allocation shadow from an UNAVAILABLE
	// one and from an UNEXERCISED one. Before this ACT the archive said
	// NOTHING about the TWL shadow at all, which is precisely the
	// ambiguity that made the motivating live run uninterpretable.
	"evidence-hep-twl-allocation-shadow-availability.jsonl",
	// ACT-CLINEMM-DOGFOOD-FEATURE-PROFILE-01 (W3): the EFFECTIVE FEATURE
	// CONFIGURATION disclosure.
	//
	// It records the active profile, every experimental feature's
	// effective state and its configuration source, and keeps ENABLED,
	// INSTALLED and EXERCISED distinct.
	"evidence-dogfood-feature-configuration.jsonl",
	// ACT-CLINEMM-TEL-PROVIDER-REQUEST-EXPORT-01 (PRX-01): the
	// PROVIDER-REQUEST METADATA projection.
	//
	// Before PRX-01 this family had NO member at all: it was excluded
	// outright from the canonical ZIP, so the consolidated bundle could
	// never carry provider-request evidence even when the writer had
	// produced a correct, task-scoped record.
	//
	// The member carries a VALIDATED, ALLOWLISTED METADATA projection
	// of the SUBJECT's records: capture identity, task/session/run
	// correlation, request/attempt identity, capture stage, mode,
	// provider/model identity, timestamp, the safe payload summary and
	// the AG-04 instruction-provenance carrier. The RAW provider
	// payload is NEVER copied here.
	//
	// The member is always present, even when the family produced no
	// record, so an archive can distinguish a DISABLED capture from an
	// UNAVAILABLE one, from an UNEXERCISED one, and from a
	// BOUND-TRUNCATED one.
	"evidence-provider-request-captures.jsonl",
	// ACT-CLINEMM-TEL-03: the TWL allocation telemetry evidence.
	//
	// It is the canonical carrier of the ledger's committed allocation
	// accounting: the per-item charged rounds, expiries, renewals and
	// explicit yields, the allocation coverage, the existing terminal
	// telemetry projection, and the runtime ownerless-round observations
	// with their observation window.
	"evidence-twl-allocation.jsonl",
	// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.1):
	// the observation-capacity diagnostic.
	//
	// The diagnostic existed only in the completion-incident bundle
	// route until this ACT, so the canonical archive carried no
	// capacity member and no `evidence-index.json` entry for it — the
	// coverage gap the historical incident observed. The member is
	// always present, even when the capacity state was not observable,
	// so an archive can distinguish an UNOBSERVED capacity from an
	// absent one.
	"evidence-observation-capacity.jsonl",
	// ACT-CLINEMM-TEL-06-DECISION-EVIDENCE-CLOSURE-CORRECTION-03 (DEC-01-C3):
	// the CAPTURE-TIME DECISION SNAPSHOT.
	//
	// It carries the incumbent DEC-01 decision history and accounting as
	// they were AT THE CAPTURE BOUNDARY, so a manual incident taken while
	// the task is still EXECUTING carries the ACTUAL CURRENTLY RETAINED
	// decision evidence — without waiting for a controlled stop and
	// without continuously publishing the whole history.
	//
	// The member is ALWAYS present, even when no live runtime was
	// reachable, so an archive can distinguish an UNOBSERVED decision state
	// from an absent one.
	"evidence-execution-stagnation-decision.jsonl",
	// ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01): the MANDATORY cache evidence.
	//
	// These members are ALWAYS present, even when the cache telemetry is
	// unavailable — an archive with no cache evidence must still carry the
	// TRUTHFUL availability metadata. The availability lives in
	// `cache-evidence-summary.json`; it is never inferred from a member's
	// byte length.
	//
	// The members carry COUNTS, IDS, TIMESTAMPS and CLASSIFICATIONS only:
	// no prompts, no tool results, no provider headers, no credentials.
	"cache-evidence-summary.json",
	"cache-evidence-attempts.jsonl",
	"cache-evidence-context-boundaries.jsonl",
	// ACT-CLINEMM-HAA-04-03-C1: the PROJECTION ATTRIBUTION member — the E2
	// signed stage conservation and the E3 gated request-series classification
	// per observed preparation. It is part of the fixed member set, and its
	// emptiness is explained by the summary's `projectionAttribution`
	// availability rather than inferred from its byte length.
	"cache-evidence-projection-attribution.jsonl",
] as const

/**
 * One exported file.
 */
export interface ExportedFile {
	readonly path: string
	readonly contents: string
}

/**
 * The result of building the export.
 */
export interface AutomaticIncidentExportBundle {
	readonly files: readonly ExportedFile[]
	readonly totalBytes: number
	/** The SHA-256 of each file, keyed by archive path. */
	readonly hashes: Readonly<Record<string, string>>
	/** The files that were omitted, with the reason. */
	readonly omissions: readonly string[]
}

/**
 * The build/runtime identity block of the export.
 */
export interface AutomaticIncidentBuildIdentity {
	readonly schemaVersion: number
	/** `VERIFIED` | `MISMATCH` | `UNOBSERVED`. */
	readonly provenanceVerification: "VERIFIED" | "MISMATCH" | "UNOBSERVED"
	readonly runtimeInstanceId?: string
	readonly extensionVersion?: string
	readonly buildId?: string
	readonly sourceHead?: string
	readonly sourceTree?: string
	readonly onDiskBundleSha256?: string
	readonly bundledExtensionSha256?: string
	readonly buildTimestamp?: string
	readonly hostPlatform?: string
	readonly hostArchitecture?: string
	readonly verificationNote?: string
}

/**
 * Normalize and validate an archive path.
 *
 * REJECTS an absolute path, a path containing `..`, a path with a
 * non-normalized separator, or a path outside the fixed set.
 */
export function validateExportArchivePath(candidate: string): string | undefined {
	if (typeof candidate !== "string" || candidate.length === 0) {
		return undefined
	}
	if (candidate.includes("\0")) {
		return undefined
	}
	if (candidate.startsWith("/") || candidate.startsWith("\\")) {
		return undefined
	}
	if (/^[A-Za-z]:/.test(candidate)) {
		return undefined
	}
	const normalized = normalize(candidate)
	if (normalized !== candidate) {
		return undefined
	}
	if (normalized.split(/[\\/]/).some((segment) => segment === "..")) {
		return undefined
	}
	if (normalized.includes(sep) || normalized.includes("/")) {
		// The archive layout is FLAT: every entry is a bare file name.
		return undefined
	}
	return normalized
}

/**
 * Cap a string to the exported maximum length.
 */
export function capExportString(value: string | undefined): string | undefined {
	if (value === undefined) {
		return undefined
	}
	if (value.length <= MAX_STRING_LENGTH) {
		return value
	}
	return `${value.slice(0, MAX_STRING_LENGTH)}...[truncated]`
}

/**
 * Cap an array to the exported maximum length. The omitted count is
 * reported so the export never silently truncates.
 */
export function capExportArray<T>(value: readonly T[] | undefined): { readonly items: T[]; readonly omitted: number } {
	if (!value) {
		return { items: [], omitted: 0 }
	}
	if (value.length <= MAX_ARRAY_LENGTH) {
		return { items: [...value], omitted: 0 }
	}
	return { items: value.slice(0, MAX_ARRAY_LENGTH), omitted: value.length - MAX_ARRAY_LENGTH }
}

/**
 * The SHA-256 of a string, hex encoded.
 */
export function sha256Hex(contents: string): string {
	return createHash("sha256").update(contents, "utf8").digest("hex")
}

/**
 * The STRICT ALLOWLIST of exported detail keys.
 *
 * Only these keys may leave the extension host. Every other key is
 * DROPPED (not redacted) so an unexpected payload can never leak into
 * the archive. The allowlist is intentionally NARROW: it carries the
 * numeric counters and reason codes a support report needs, and
 * nothing that could contain user content.
 */
const EXPORTED_DETAIL_KEYS = new Set([
	"holdReason",
	"unresolvedContainmentFailureCount",
	"unconsumedTerminalCount",
	"ownerStillRunning",
	"heldObligation",
	"outstandingAutonomousWork",
	"remainingBlockingJobCount",
	"phaseWriter",
	"commitOrigin",
	"jobId",
	"originalPgid",
	"originalFailure",
	"restoredTerminalClass",
	"attempt",
	"osErrorCode",
	"stateBefore",
	"stateAfter",
	"reconciliationTerminalOutcome",
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P0-1): the publication verdict. The exported report must be able
	// to distinguish "the controller published the reconciled state"
	// from "the publication failed".
	"publicationOutcome",
	"publicationFailureReason",
	// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
	// (P0-2): the explicit reconciliation observation semantics.
	"reconciliationTerminalObserved",
	"reconciliationAttemptObserved",
	"reconciliationRegistrationObserved",
])

/**
 * Sanitize a detail map against the strict allowlist.
 *
 * Only primitive, bounded values survive AND only for an ALLOWED key.
 * Unknown keys are DROPPED (not redacted) so no unexpected payload can
 * leak.
 */
export function sanitizeDetail(
	detail: Readonly<Record<string, unknown>> | undefined,
): Record<string, string | number | boolean | string[]> {
	const out: Record<string, string | number | boolean | string[]> = {}
	if (!detail) {
		return out
	}
	for (const [key, value] of Object.entries(detail)) {
		if (!EXPORTED_DETAIL_KEYS.has(key)) {
			// DROPPED, not redacted.
			continue
		}
		if (value === undefined) {
			continue
		}
		if (typeof value === "number" || typeof value === "boolean") {
			out[key] = value
			continue
		}
		if (typeof value === "string") {
			const capped = capExportString(value)
			if (capped !== undefined) {
				out[key] = capped
			}
			continue
		}
		if (Array.isArray(value)) {
			const { items } = capExportArray(value)
			const strings = items.filter((v): v is string => typeof v === "string").map((v) => capExportString(v) ?? "")
			out[key] = strings
		}
	}
	return out
}

/**
 * Serialize the completion timeline as JSONL.
 *
 * The timeline is built from the incident's OWN allowlisted
 * observations. It does NOT re-serialize the raw recorder records.
 */
export function buildCompletionTimelineJsonl(incident: AutomaticIncident): string {
	const lines: string[] = []
	for (const observation of incident.observations) {
		lines.push(
			JSON.stringify({
				stage: observation.stage,
				outcome: capExportString(observation.outcome),
				timestamp: observation.timestamp,
				observationCount: observation.observationCount,
				firstSeenAt: observation.firstSeenAt,
				lastSeenAt: observation.lastSeenAt,
				detail: sanitizeDetail(observation.detail),
			}),
		)
	}
	return lines.length > 0 ? `${lines.join("\n")}\n` : ""
}

/**
 * Serialize the reconciliation timeline as JSONL.
 *
 * The timeline entries are already the allowlisted reconciliation
 * diagnostic records; only the bounded fields are carried.
 */
export function buildReconciliationTimelineJsonl(timeline: readonly unknown[]): string {
	const lines: string[] = []
	for (const raw of timeline) {
		const record = raw as Record<string, unknown>
		if (!record || typeof record !== "object") {
			continue
		}
		const stage = typeof record.stage === "string" ? record.stage : undefined
		if (!stage) {
			continue
		}
		lines.push(
			JSON.stringify({
				stage,
				jobId: capExportString(typeof record.jobId === "string" ? record.jobId : undefined),
				ownerSessionId: capExportString(typeof record.ownerSessionId === "string" ? record.ownerSessionId : undefined),
				originalPgid: typeof record.originalPgid === "number" ? record.originalPgid : undefined,
				originalFailure: typeof record.originalFailure === "string" ? record.originalFailure : undefined,
				restoredTerminalClass:
					typeof record.restoredTerminalClass === "string" ? record.restoredTerminalClass : undefined,
				attempt: typeof record.attempt === "number" ? record.attempt : undefined,
				elapsedMs: typeof record.elapsedMs === "number" ? record.elapsedMs : undefined,
				postcondition: typeof record.postcondition === "string" ? record.postcondition : undefined,
				osErrorCode: typeof record.osErrorCode === "string" ? record.osErrorCode : undefined,
				skipReason: typeof record.skipReason === "string" ? record.skipReason : undefined,
				exhaustionReason: typeof record.exhaustionReason === "string" ? record.exhaustionReason : undefined,
				timestamp: typeof record.timestamp === "string" ? record.timestamp : undefined,
				eventSeq: typeof record.eventSeq === "number" ? record.eventSeq : undefined,
			}),
		)
	}
	return lines.length > 0 ? `${lines.join("\n")}\n` : ""
}

/**
 * The README shipped inside the archive.
 */
const README_TEXT = `ClineMM incident report
=======================

This archive was produced by ClineMM's local incident capture. It is
diagnostic evidence only.

It contains NO command bodies, NO stdout/stderr, NO environment
variables, NO API keys or secrets, NO model prompts or responses, NO
raw tool-call payloads, NO workspace file contents, NO absolute
filesystem paths, NO Git remote URLs and NO authentication material.

The files are:
  manifest.json              - archive index, per-file hashes, coverage
  summary.json               - the human-readable incident summary
  build-identity.json        - the build/runtime identity of the running code
  coverage.json              - per-blocking-job evidence coverage
  completion-timeline.jsonl  - the coalesced completion/hold observations
  containment-provenance.json - the original containment-failure provenance
  reconciliation-timeline.jsonl - the bounded reconciliation lifecycle
  phase-writers.jsonl        - the phase-writer provenance
  continuation-summary.json  - the continuation outcome summary

A source that could not be observed is reported as unavailable. It is
never presented as an empty-but-complete capture.

Nothing in this archive was transmitted. It was written only to the
destination the user chose.
`

/**
 * The EXPLICIT availability of ONE export source.
 *
 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01 (AICE01):
 *
 * The manifest's `sources` block used to derive its status from
 * `file.contents.trim().length > 0`. That is UNTRUTHFUL for every
 * source whose file legitimately carries a non-empty "unavailable"
 * envelope (for example `continuation-summary.json`, whose default is
 * a non-empty JSON object). A member could therefore be reported as
 * `available` while carrying NO evidence at all.
 *
 * The caller now states the availability EXPLICITLY. When it does not,
 * the builder falls back to the content-length heuristic, so the
 * pre-existing behaviour is preserved for every other call site.
 */
export interface AutomaticIncidentExportSourceAvailabilityEntry {
	readonly availability: "available" | "unavailable"
	/** WHY the source is unavailable. NEVER a claim that nothing happened. */
	readonly reason?: string
	/** How many joined records the source carries. */
	readonly recordCount?: number
	/**
	 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01:
	 * the EXPORT-TIME state of the source's diagnostic sink.
	 *
	 * It is reported SEPARATELY from `reason` (which describes the
	 * INCIDENT-time availability) because the sink's arming state at
	 * export time says NOTHING about whether it was armed when the
	 * incident occurred. The two are never conflated.
	 */
	readonly exportTimeArming?: string
	/**
	 * ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B): the
	 * reconciliation sink's ACQUISITION availability captured at the incident's
	 * own boundary. Additive: the incumbent availability/reason pair keeps its
	 * conservative meaning, and these fields make the six acquisition states
	 * distinguishable in the persisted archive.
	 */
	readonly acquisitionClassification?: string
	readonly acquisitionArmed?: boolean
	readonly acquisitionGeneration?: number
	readonly acquisitionSelectionBoundary?: string
	readonly acquisitionSubjectLoss?: string
	readonly acquisitionRingEvictedRecordCount?: number
	readonly acquisitionMatchingRecordCount?: number
	readonly acquisitionRetainedRecordCount?: number
	readonly acquisitionReason?: string
}

/**
 * Build the privacy-safe export bundle for ONE incident.
 */
export function buildAutomaticIncidentExportBundle(input: {
	readonly incident: AutomaticIncident
	readonly buildIdentity: AutomaticIncidentBuildIdentity
	readonly containmentProvenance?: unknown
	readonly phaseWriters?: readonly unknown[]
	readonly continuationSummary?: unknown
	/**
	 * ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01 (AICE01): the
	 * EXPLICIT availability of each source. The manifest's `sources`
	 * block uses this instead of guessing from the file's byte length.
	 */
	readonly sourceAvailability?: Readonly<Record<string, AutomaticIncidentExportSourceAvailabilityEntry>>
	/**
	 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W3):
	 * the EVIDENCE INVENTORY.
	 *
	 * It carries the explicit DISPOSITION and the AVAILABILITY /
	 * IDENTITY-SCOPE classification of every inventoried collector, and
	 * the privacy-safe records selected for the subject.
	 *
	 * When it is absent the inventory members are still written (so the
	 * member set stays fixed) but they are EMPTY and the index reports
	 * every source as NOT_APPLICABLE. An absent inventory is never
	 * presented as a complete capture.
	 */
	readonly evidenceInventory?: EvidenceInventory
	/**
	 * ACT-CLINEMM-CACHE-ECONOMICS-01 (CE-01): the cache telemetry for the
	 * subject.
	 *
	 * When it is ABSENT the cache members are still written (so the member
	 * set stays fixed) but they carry the TRUTHFUL `CAPTURE_DISABLED`
	 * availability rather than an empty file that could be mistaken for a
	 * complete capture.
	 */
	readonly cacheEvidence?: CacheEvidenceInput
	/**
	 * ACT-CLINEMM-IEBC-01-C3 (W2.1): the policy IN FORCE AT EXPORT TIME. It is
	 * labelled as the export authority, separately from the provenance that
	 * ADMITTED the captured incident.
	 */
	readonly budgetPolicy?: IncidentBudgetPolicy
}): AutomaticIncidentExportBundle {
	const { incident } = input
	const budgetPolicy = input.budgetPolicy ?? getEffectiveIncidentBudgetPolicy()
	const omissions: string[] = []
	const files: ExportedFile[] = []

	const summary = buildAutomaticIncidentSummary(incident)

	const containmentProvenance = input.containmentProvenance ?? {
		status: "unavailable",
		reason: "no protected containment provenance was captured for this incident",
	}
	const phaseWriters = input.phaseWriters ?? []
	const continuationSummary = input.continuationSummary ?? {
		status: "unavailable",
		reason: "no continuation summary was captured for this incident",
	}

	const add = (path: string, contents: string): void => {
		const validated = validateExportArchivePath(path)
		if (!validated) {
			omissions.push(`${path}: rejected unsafe archive path`)
			return
		}
		files.push({ path: validated, contents })
	}

	add("summary.json", `${JSON.stringify(summary, null, 2)}\n`)
	add("build-identity.json", `${JSON.stringify(input.buildIdentity, null, 2)}\n`)
	add(
		"coverage.json",
		`${JSON.stringify(
			{
				schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
				incidentId: incident.incidentId,
				blockingJobIds: capExportArray(incident.blockingJobIds).items,
				coverage: incident.coverage,
				loss: incident.loss,
			},
			null,
			2,
		)}\n`,
	)
	add("completion-timeline.jsonl", buildCompletionTimelineJsonl(incident))
	add("containment-provenance.json", `${JSON.stringify(containmentProvenance, null, 2)}\n`)
	add("reconciliation-timeline.jsonl", buildReconciliationTimelineJsonl(incident.reconciliationTimeline))
	add(
		"phase-writers.jsonl",
		phaseWriters.length > 0
			? `${phaseWriters.map((w) => JSON.stringify(sanitizeDetail(w as Record<string, unknown>))).join("\n")}\n`
			: "",
	)
	add("continuation-summary.json", `${JSON.stringify(continuationSummary, null, 2)}\n`)

	// --- THE EVIDENCE INVENTORY MEMBERS (TEL-02 / W3) ------------------
	//
	// The member set is FIXED: every inventoried member is written on
	// every export, even when it is EMPTY. An empty member is always
	// explained by the explicit availability in `evidence-index.json`,
	// so it is never mistaken for a complete capture.
	const inventory = input.evidenceInventory
	const inventoryEntries = inventory?.entries ?? []
	const memberRecords = new Map<string, unknown[]>()
	for (const source of inventoryEntries) {
		if (source.membership !== "canonical" || !source.memberPath) {
			continue
		}
		const existing = memberRecords.get(source.memberPath) ?? []
		existing.push(...(source.records ?? []))
		memberRecords.set(source.memberPath, existing)
	}
	for (const memberPath of EXPORT_ARCHIVE_PATHS) {
		if (!memberPath.startsWith("evidence-") || memberPath === "evidence-index.json") {
			continue
		}
		const records = memberRecords.get(memberPath) ?? []
		add(memberPath, records.length > 0 ? `${records.map((r) => JSON.stringify(r)).join("\n")}\n` : "")
	}
	// The index carries the DISPOSITION and the CLASSIFICATION of every
	// inventoried collector. The records themselves live in the members
	// above, so they are NOT duplicated into the index.
	add(
		"evidence-index.json",
		`${JSON.stringify(
			{
				schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
				acquiredAt: inventory?.acquiredAt,
				subject: inventory?.subject,
				present: inventory !== undefined,
				entries: inventoryEntries.map((source) => ({
					sourceId: source.sourceId,
					membership: source.membership,
					...(source.exclusionReason ? { exclusionReason: source.exclusionReason } : {}),
					availability: source.availability,
					armed: source.armed,
					identityScope: source.identityScope,
					acquiredAt: source.acquiredAt,
					recordCount: source.recordCount,
					selectedRecordCount: source.selectedRecordCount,
					excludedRecordCount: source.excludedRecordCount,
					loss: source.loss,
					// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W3.3):
					// the ring's eviction count is published so a reader can
					// distinguish a legitimate absence from an unknown one.
					// It is a RING-level count and never establishes a
					// task-specific loss.
					...(source.evictedRecordCount !== undefined ? { evictedRecordCount: source.evictedRecordCount } : {}),
					...(source.reason ? { reason: source.reason } : {}),
					...(source.memberPath ? { memberPath: source.memberPath } : {}),
				})),
			},
			null,
			2,
		)}\n`,
	)

	// --- THE MANDATORY CACHE EVIDENCE MEMBERS (CE-01) -------------------
	//
	// The cache members are written on EVERY export, even when the cache
	// telemetry is unavailable. When the cache evidence is ABSENT, the
	// summary carries the truthful `CAPTURE_DISABLED` availability, so an
	// archive can never present a missing cache observation as a complete
	// capture — and a missing member, an empty member and a zero-valued
	// counter stay three distinguishable states.
	const cache = buildCacheEvidence(
		input.cacheEvidence ?? {
			captureArmed: false,
			observations: [],
			identities: [],
		},
	)
	add("cache-evidence-summary.json", `${JSON.stringify(cache.summary, null, 2)}\n`)
	add(
		"cache-evidence-attempts.jsonl",
		cache.attemptRecords.length > 0 ? `${cache.attemptRecords.map((r) => JSON.stringify(r)).join("\n")}\n` : "",
	)
	add(
		"cache-evidence-context-boundaries.jsonl",
		cache.contextBoundaries.length > 0 ? `${cache.contextBoundaries.map((b) => JSON.stringify(b)).join("\n")}\n` : "",
	)
	// ACT-CLINEMM-HAA-04-03-C1: the PROJECTION ATTRIBUTION member.
	//
	// It carries the E2 signed stage conservation and the E3 gated
	// request-series classification of every observed preparation, plus the
	// retention disclosure. It is written on EVERY export (empty when no
	// preparation was observed), and its emptiness is explained by the
	// `projectionAttribution.availability` of the mandatory summary above —
	// the same idiom the cache members already use.
	add(
		"cache-evidence-projection-attribution.jsonl",
		cache.projectionAttributionRecords.length > 0
			? `${cache.projectionAttributionRecords.map((r) => JSON.stringify(r)).join("\n")}\n`
			: "",
	)

	add("README.txt", README_TEXT)

	// The manifest is built LAST so it can carry the hashes of every
	// other file.
	const hashes: Record<string, string> = {}
	let totalBytes = 0
	for (const file of files) {
		hashes[file.path] = sha256Hex(file.contents)
		totalBytes += utf8ByteLength(file.contents)
	}

	const manifest = {
		schemaVersion: AUTOMATIC_INCIDENT_EXPORT_SCHEMA_VERSION,
		incidentId: incident.incidentId,
		generatedAt: new Date().toISOString(),
		incidentIdentity: incident.identity,
		// ACT-CLINEMM-TEL-04-CORRECTION-01 (W1): the resolution's SCOPE is
		// exported beside the incident identity, so a historical or
		// task-scoped binding can never be read as a current execution.
		identityResolution: incident.identityResolution,
		trigger: incident.trigger,
		openedAt: incident.openedAt,
		updatedAt: incident.updatedAt,
		revision: incident.revision,
		observedPhase: incident.observedPhase,
		completionCommitted: incident.completionCommitted,
		// ACT-CLINEMM-TEL-04 (W2): the TYPED completion observation.
		//
		// The pre-existing `completionCommitted` boolean is UNCHANGED:
		// its serialized meaning and type are not changed, so every
		// existing reader keeps working.
		//
		// Its meaning, however, was AMBIGUOUS for a manual report: the
		// incident observed nothing incident-exactly, so the boolean
		// was `false` — a value that reads as "the completion did not
		// commit" (a FACTUAL NEGATIVE) while the truth is "this
		// incident did not establish it" (UNKNOWN).
		//
		// The typed field carries the summary's own representation, so
		// the manifest and the summary state the SAME fact at their
		// respective scopes: "UNOBSERVED" is not "false".
		completionCommittedObservation: summary.completionCommitted,
		// ACT-CLINEMM-TEL-04-CORRECTION-01 (W2): the manifest consumes the
		// ONE capture-coverage interpretation, so a reader can never infer
		// completeness the retained inventory does not establish.
		captureCoverage: buildIncidentCaptureCoverage(incident),
		files: files.map((file) => ({
			file: file.path,
			sha256: hashes[file.path],
			bytes: utf8ByteLength(file.contents),
		})),
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// the manifest's INTEGRITY CONTRACT.
		//
		// `files` lists EVERY archive member EXCEPT `manifest.json`
		// itself. A manifest cannot carry its own hash: writing the hash
		// into the manifest changes the manifest's bytes and therefore
		// changes the hash. The manifest's own digest is therefore
		// published OUT OF BAND, on the export bundle's `hashes` map.
		//
		// A consumer verifies the archive by:
		//   1. recomputing the sha256 of every member listed in `files`
		//      and comparing it to the listed value, and
		//   2. comparing the member set against `files` plus exactly one
		//      extra member, `manifest.json`.
		manifestIntegrity: {
			selfExcluded: true,
			selfPath: "manifest.json",
			selfDigestPublishedOutOfBand: true,
			memberCount: files.length + 1,
		},
		sources: files.map((file) => {
			// ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01 (AICE01):
			// the EXPLICIT availability wins over the content-length
			// heuristic. The heuristic is only a fallback for callers
			// that do not state the availability.
			const declared = input.sourceAvailability?.[file.path]
			const status = declared?.availability ?? (file.contents.trim().length > 0 ? "available" : "unavailable")
			return {
				file: file.path,
				status,
				...(declared?.reason !== undefined ? { availabilityReason: declared.reason } : {}),
				...(declared?.recordCount !== undefined ? { recordCount: declared.recordCount } : {}),
				...(declared?.exportTimeArming !== undefined ? { exportTimeArming: declared.exportTimeArming } : {}),
				// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B):
				// the acquisition availability survives into the persisted
				// manifest, not only into a getter's return type.
				...(declared?.acquisitionClassification !== undefined
					? { acquisitionClassification: declared.acquisitionClassification }
					: {}),
				...(declared?.acquisitionArmed !== undefined ? { acquisitionArmed: declared.acquisitionArmed } : {}),
				...(declared?.acquisitionGeneration !== undefined
					? { acquisitionGeneration: declared.acquisitionGeneration }
					: {}),
				...(declared?.acquisitionSelectionBoundary !== undefined
					? { acquisitionSelectionBoundary: declared.acquisitionSelectionBoundary }
					: {}),
				...(declared?.acquisitionSubjectLoss !== undefined
					? { acquisitionSubjectLoss: declared.acquisitionSubjectLoss }
					: {}),
				...(declared?.acquisitionRingEvictedRecordCount !== undefined
					? { acquisitionRingEvictedRecordCount: declared.acquisitionRingEvictedRecordCount }
					: {}),
				...(declared?.acquisitionMatchingRecordCount !== undefined
					? { acquisitionMatchingRecordCount: declared.acquisitionMatchingRecordCount }
					: {}),
				...(declared?.acquisitionRetainedRecordCount !== undefined
					? { acquisitionRetainedRecordCount: declared.acquisitionRetainedRecordCount }
					: {}),
				...(declared?.acquisitionReason !== undefined ? { acquisitionReason: declared.acquisitionReason } : {}),
			}
		}),
		loss: incident.loss,
		// ACT-CLINEMM-IEBC-01-C3 (W2.1): the budget provenance is exported
		// TRUTHFULLY. The CAPTURED provenance is what admitted the incident
		// (UNKNOWN when the document predates the field — no historical
		// retrofit); the CURRENT export authority is the policy in force at
		// EXPORT time, and it is labelled SEPARATELY because the two are
		// different facts.
		budgetProvenance: {
			captured: incident.budgetProvenance ?? unknownIncidentBudgetProvenance(),
			currentExportAuthority: incidentBudgetProvenance(budgetPolicy),
		},
		omissions,
		privacy: {
			excluded: [
				"command bodies",
				"stdout/stderr",
				"environment variables",
				"API keys and secrets",
				"model prompts and responses",
				"raw tool-call payloads",
				"workspace file contents",
				"absolute filesystem paths",
				"Git remote URLs",
				"authentication material",
			],
		},
	}
	const manifestContents = `${JSON.stringify(manifest, null, 2)}\n`
	files.unshift({ path: "manifest.json", contents: manifestContents })
	hashes["manifest.json"] = sha256Hex(manifestContents)
	totalBytes += utf8ByteLength(manifestContents)

	return { files, totalBytes, hashes, omissions }
}

/**
 * Write the export bundle to a ZIP at the given path.
 *
 * The archive is built with `archiver` (an EXISTING dependency). No
 * external command is invoked.
 */
export async function writeAutomaticIncidentZip(
	bundle: AutomaticIncidentExportBundle,
	destinationPath: string,
	policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy(),
): Promise<void> {
	// ACT-CLINEMM-IEBC-01-C2: the export member bound E is the effective
	// policy's `exportMemberBytes`, measured over the ACTUAL uncompressed
	// member bodies (including manifest.json) — not P, and not the ZIP
	// compressed size. A `bundle` whose `totalBytes` (which is an
	// INDEPENDENT sum of the actual member bodies, computed in
	// `buildAutomaticIncidentExportBundle`) exceeds E is REFUSED with an
	// explicit typed budget refusal. There is no truncated-but-complete
	// archive and no stale manifest.
	if (bundle.totalBytes > policy.exportMemberBytes) {
		throw new Error(
			`incident export exceeds the ${policy.exportMemberBytes}-byte export member bound (budget class: export_member_bytes, configured ${policy.configuredMib} MiB)`,
		)
	}
	await mkdir(dirname(destinationPath), { recursive: true })
	await new Promise<void>((resolve, reject) => {
		const output = createWriteStream(destinationPath)
		const archive = archiver("zip", { zlib: { level: 9 } })
		output.on("close", resolve)
		output.on("error", reject)
		archive.on("error", reject)
		archive.pipe(output)
		for (const file of bundle.files) {
			const validated = validateExportArchivePath(file.path)
			if (!validated) {
				continue
			}
			archive.append(file.contents, { name: validated })
		}
		void archive.finalize()
	})
}
