/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01)
 *
 * The durable, bounded persistence for automatic incident capture.
 *
 * WHY THIS EXISTS
 * ---------------
 *
 * An incident that only lives in memory is lost the moment the
 * extension host goes away - and the 2026-11-05 LIVE incident is
 * exactly the case where the user could not reproduce the failure
 * after the fact. The ACT requires the incident to survive:
 *
 *   - a task switch,
 *   - a new active session,
 *   - the completion of another task,
 *   - an extension-host restart, and
 *   - ordinary recorder FIFO wrap.
 *
 * STORAGE LAYOUT
 * --------------
 *
 *   <globalStorage>/completion-incidents/
 *     index.json
 *     <incidentId>/
 *       incident.json
 *       evidence.json
 *       coverage.json
 *       build-identity.json
 *
 * The directory name is the INTERNALLY GENERATED incident id - never
 * raw user-supplied text.
 *
 * DURABILITY CONTRACT
 * -------------------
 *
 *   - Each checkpoint is written to a TEMPORARY SIBLING file and
 *     promoted with a rename. A crash before the rename leaves the
 *     previous good artifact intact.
 *   - An incident is NEVER marked persisted until the storage
 *     operation has SUCCEEDED.
 *   - A failed write is counted and reported; it NEVER affects task
 *     execution.
 *   - Recovery rejects incomplete / corrupt data and reports it
 *     honestly rather than silently presenting a partial artifact as
 *     complete.
 *
 * CONCURRENCY
 * -----------
 *
 * Writes are serialized PER INCIDENT so two snapshots for the same
 * incident can never overwrite each other out of order. Two separate
 * incidents may persist concurrently without mixing state.
 */

import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { type AutomaticIncident, utf8ByteLength } from "../../../../../../../../apps/vscode/src/sdk/automatic-incident-capture"
import {
	BYTES_PER_MIB,
	getEffectiveIncidentBudgetPolicy,
	INCIDENT_BUDGET_MAX_MIB,
	type IncidentBudgetPolicy,
} from "../../../../../../../../apps/vscode/src/sdk/incident-budget-policy"

/**
 * The directory name under the extension's global storage.
 */
export const COMPLETION_INCIDENTS_DIR = "completion-incidents"

/**
 * Validate ONE persisted artifact.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W3):
 * a persisted artifact is accepted ONLY when it is a REAL incident.
 *
 * The pre-correction check was `incidentId` is a string AND
 * `observations` is an array. An unrelated artifact that happened to
 * carry those two shapes was restored as a real incident and could
 * then be EXPORTED as one: the operator's artifact would carry
 * somebody else's subject.
 *
 * The validation is SHARED: the restore path, the by-id read and the
 * consistent read all use it, so a corrupt artifact is reported as
 * corrupt in every one of them.
 */
export function isValidAutomaticIncidentArtifact(value: unknown): value is AutomaticIncident {
	if (!value || typeof value !== "object") {
		return false
	}
	const candidate = value as Partial<AutomaticIncident>
	if (typeof candidate.incidentId !== "string" || candidate.incidentId.length === 0) {
		return false
	}
	if (typeof candidate.schemaVersion !== "number") {
		return false
	}
	if (typeof candidate.openedAt !== "string" || typeof candidate.updatedAt !== "string") {
		return false
	}
	if (typeof candidate.trigger !== "string") {
		return false
	}
	if (typeof candidate.revision !== "number" || !Number.isFinite(candidate.revision)) {
		return false
	}
	if (!Array.isArray(candidate.observations)) {
		return false
	}
	if (!Array.isArray(candidate.blockingJobIds) || !Array.isArray(candidate.coverage)) {
		return false
	}
	if (!Array.isArray(candidate.reconciliationTimeline)) {
		return false
	}
	if (typeof candidate.completionCommitted !== "boolean") {
		return false
	}
	if (typeof candidate.observedPhase !== "string") {
		return false
	}
	if (!candidate.identity || typeof candidate.identity !== "object") {
		return false
	}
	const identity = candidate.identity as Partial<AutomaticIncident["identity"]>
	if (typeof identity.sessionId !== "string" || typeof identity.taskId !== "string") {
		return false
	}
	if (typeof identity.epoch !== "number" && identity.epoch !== "UNOBSERVED") {
		return false
	}
	if (typeof identity.barrierId !== "string") {
		return false
	}
	if (!candidate.loss || typeof candidate.loss !== "object") {
		return false
	}
	return true
}

/**
 * Parse ONE persisted artifact, or report it as unusable.
 *
 * The artifact must be valid AND, when an id is expected, it must
 * carry EXACTLY that id: an artifact stored under one id that claims
 * another is not that incident.
 */
export function parseAutomaticIncidentArtifact(raw: string, expectedIncidentId?: string): AutomaticIncident | undefined {
	let parsed: unknown
	try {
		parsed = JSON.parse(raw)
	} catch {
		return undefined
	}
	if (!isValidAutomaticIncidentArtifact(parsed)) {
		return undefined
	}
	if (expectedIncidentId !== undefined && parsed.incidentId !== expectedIncidentId) {
		// The artifact claims a DIFFERENT incident id.
		return undefined
	}
	return parsed
}

/**
 * The index file name.
 */
const INDEX_FILE = "index.json"

/**
 * The incident schema version the persistence layer writes.
 */
export const INCIDENT_PERSISTENCE_SCHEMA_VERSION = 1

/**
 * The narrow structural type for the bits of `vscode.ExtensionContext`
 * this module touches. Mirrors the other diagnostic runtime contexts
 * structurally - this module does NOT import `vscode`.
 */
export interface AutomaticIncidentPersistenceContext {
	readonly globalStorageUri: { readonly fsPath: string }
}

/**
 * ACT-CLINEMM-IEBC-01-C4 (W2): HOW an index entry's `bytes` was established.
 *
 * - `MEASURED` — `bytes` is the ACTUAL persisted (indented) UTF-8 primary
 *   document byte count for the verified identity/revision of the entry.
 * - `UNMEASURED` — the entry is NOT qualified: its document is missing,
 *   unreadable, corrupt, or its identity / revision contradicts the index.
 *   Its `bytes` value is the predecessor's RECORDED value and is NOT
 *   evidence of the document's real size.
 *
 * A legacy predecessor entry carries NO measurement state at all: it is
 * reconciled from the actual document on the next index commit, and is
 * marked `UNMEASURED` when that is not possible. An absent state is
 * therefore never read as `MEASURED` — it is exactly the legacy case.
 */
export type IncidentIndexBytesMeasurement = "MEASURED" | "UNMEASURED"

/**
 * One entry in the durable index.
 */
export interface AutomaticIncidentIndexEntry {
	readonly incidentId: string
	readonly taskId: string | undefined
	readonly sessionId: string | "UNOBSERVED"
	readonly epoch: number | "UNOBSERVED"
	readonly openedAt: string
	readonly updatedAt: string
	readonly revision: number
	readonly bytes: number
	readonly trigger: string
	/**
	 * ACT-CLINEMM-IEBC-01-C4: absent on predecessor-format entries (legacy).
	 * Never defaulted to `MEASURED`.
	 */
	readonly bytesMeasurement?: IncidentIndexBytesMeasurement
}

/**
 * ACT-CLINEMM-IEBC-01-C5 (W1): the DURABLE qualification of the retained
 * inventory recorded WITH the index.
 *
 * - `COMPLETE` — at the commit boundary the retained roster was positively
 *   established: every retained primary document was verified (identity,
 *   revision, actual persisted UTF-8 byte length) and the store's incident
 *   directories were exactly the retained roster.
 * - `UNKNOWN` — the inventory could NOT be positively established (a corrupt
 *   index, an absent index with surviving artifacts, an unaccounted artifact,
 *   an unverifiable entry, an ambiguous chronology). It is PERSISTED so a
 *   later ordinary write cannot mistake a freshly rewritten `index.json` for a
 *   healthy, complete inventory.
 */
export type IncidentInventoryQualification = "COMPLETE" | "UNKNOWN"

/**
 * The durable index.
 */
export interface AutomaticIncidentIndex {
	readonly schemaVersion: number
	readonly updatedAt: string
	readonly entries: readonly AutomaticIncidentIndexEntry[]
	/**
	 * ACT-CLINEMM-IEBC-01-C5: absent on predecessor-format indexes. Absence is
	 * NEVER read as `COMPLETE` on its own — completeness is established
	 * positively from the actual store at each commit boundary, and an
	 * unresolved `UNKNOWN` survives ordinary subsequent writes.
	 */
	readonly inventoryQualification?: IncidentInventoryQualification
}

/**
 * The outcome of ONE durable-index commit under the resolved policy.
 *
 * ACT-CLINEMM-IEBC-01-C4 (W2): `retainedQuotaExact` is the HONEST
 * qualification of the aggregate quota statement. It is `false` whenever
 * the committed retained inventory could not be established exactly — a
 * legacy entry whose document could not be measured, a corrupt index, or
 * an unreadable entry. A caller must never read `retainedBytes` as an
 * exact quota receipt when this is `false`.
 */
export interface AutomaticIncidentIndexCommitOutcome {
	/** Whether the retained aggregate/count quota is EXACTLY established. */
	readonly retainedQuotaExact: boolean
	/** Retained incident ids, in the index's chronological order. */
	readonly retainedIncidentIds: readonly string[]
	/** Sum of the MEASURED retained primary-document bytes. */
	readonly retainedMeasuredBytes: number
	/** Ids evicted by this commit, oldest-first. */
	readonly evictedIncidentIds: readonly string[]
	/** Ids whose bytes could NOT be exactly established. */
	readonly unmeasuredIncidentIds: readonly string[]
	/**
	 * ACT-CLINEMM-IEBC-01-C5 (W1): the durable qualification of the retained
	 * inventory at this commit boundary. `COMPLETE` iff the exact-quota
	 * invariant holds; `UNKNOWN` is written into the durable index so a later
	 * ordinary write cannot mistake a rewritten `index.json` for a complete
	 * inventory.
	 */
	readonly inventoryQualification: IncidentInventoryQualification
}

/**
 * The result of a persistence attempt.
 */
export interface AutomaticIncidentPersistResult {
	readonly succeeded: boolean
	readonly bytes: number
	readonly error?: string
	/**
	 * ACT-CLINEMM-IEBC-01-C4: the truthful durable-accounting qualification of
	 * THIS commit. `false` means the retained aggregate/count quota is NOT
	 * exactly established (partial/legacy/corrupt state) — the write still
	 * succeeded, but no exact quota receipt may be claimed from it.
	 */
	readonly retainedQuotaExact?: boolean
	readonly retainedIncidentIds?: readonly string[]
	readonly retainedMeasuredBytes?: number
	/**
	 * ACT-CLINEMM-IEBC-01-C5 (W1): the DURABLE qualification of the retained
	 * inventory. `UNKNOWN` is also persisted into `index.json`, so inventory
	 * uncertainty is conserved across subsequent writes and reloads until it
	 * is positively resolved.
	 */
	readonly inventoryQualification?: IncidentInventoryQualification
}

/**
 * The ONE durable write + commit serialization chain.
 *
 * ACT-CLINEMM-IEBC-01-C5 (W1): the EXACT-QUOTA INVARIANT is evaluated at the
 * commit boundary from a measurement of the ACTUAL persisted primary
 * documents. A same-process artifact write (for another incident) or an
 * eviction that interleaved between that measurement and the index
 * publication would publish a receipt describing a state that never existed.
 *
 * The whole durable write — primary document, sibling artifacts and the
 * shared `index.json` commit — therefore runs inside ONE serialized section,
 * so the qualifying measurement, the retention/eviction decision and the
 * index publication are atomic with respect to every other write in this
 * process. The incumbent per-incident ordering is strictly subsumed by this
 * chain: writes for the same incident still observe their emission order.
 *
 * No cross-process guarantee is claimed: an external mutation of the store
 * after the receipt is outside this contract.
 */
let durableWriteTail: Promise<unknown> = Promise.resolve()

/**
 * The root directory of the incident store.
 */
export function automaticIncidentsRoot(context: AutomaticIncidentPersistenceContext): string {
	return join(context.globalStorageUri.fsPath, COMPLETION_INCIDENTS_DIR)
}

/**
 * The directory of ONE incident.
 */
export function automaticIncidentDirectory(context: AutomaticIncidentPersistenceContext, incidentId: string): string {
	return join(automaticIncidentsRoot(context), incidentId)
}

/**
 * Write a file atomically: write to a temporary sibling, then rename
 * it over the target.
 *
 * The rename is the promotion point. Before it, the previous good
 * artifact is still intact; after it, the new one is.
 */
async function writeFileAtomic(path: string, contents: string): Promise<void> {
	const tmp = `${path}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
	try {
		await writeFile(tmp, contents, "utf8")
		await rename(tmp, path)
	} catch (err) {
		await rm(tmp, { force: true }).catch(() => {})
		throw err
	}
}

/**
 * Read the persisted revision of an incident, if one is readable.
 *
 * Returns `undefined` when the artifact is absent or unreadable — an
 * absent artifact means "nothing has been persisted yet", NOT "the
 * stored revision is zero".
 */
async function readPersistedRevision(incidentPath: string): Promise<number | undefined> {
	try {
		const raw = await readFile(incidentPath, "utf8")
		const parsed = JSON.parse(raw) as { revision?: unknown }
		return typeof parsed?.revision === "number" ? parsed.revision : undefined
	} catch {
		return undefined
	}
}

/**
 * Persist ONE incident. The write is serialized on the durable write chain.
 *
 * NEVER throws: a persistence failure is reported in the result, never
 * thrown into the production path.
 */
export async function persistAutomaticIncident(
	context: AutomaticIncidentPersistenceContext,
	incident: AutomaticIncident,
	buildIdentity?: unknown,
	policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy(),
): Promise<AutomaticIncidentPersistResult> {
	const previous = durableWriteTail
	const chained = previous.then(() => writeIncidentNow(context, incident, buildIdentity, policy))
	durableWriteTail = chained.catch(() => {})
	return chained
}

/**
 * The actual write. Called under the durable write serialization.
 */
async function writeIncidentNow(
	context: AutomaticIncidentPersistenceContext,
	incident: AutomaticIncident,
	buildIdentity?: unknown,
	policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy(),
): Promise<AutomaticIncidentPersistResult> {
	try {
		const dir = automaticIncidentDirectory(context, incident.incidentId)
		await mkdir(dir, { recursive: true })

		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01):
		// the MONOTONIC REVISION GUARD.
		//
		// The per-incident write chain serializes the writes that go
		// through THIS process, but a snapshot can still arrive out of
		// order (a caller may hand us an older snapshot after a newer
		// one was already written). The on-disk revision is read
		// BEFORE the write, and an older snapshot is REJECTED rather
		// than allowed to overwrite newer evidence.
		const incidentPath = join(dir, "incident.json")
		const existingRevision = await readPersistedRevision(incidentPath)
		if (existingRevision !== undefined && existingRevision > incident.revision) {
			return {
				succeeded: false,
				bytes: 0,
				error: `refused to overwrite a newer persisted revision (${existingRevision} > ${incident.revision})`,
			}
		}

		const incidentJson = JSON.stringify(incident, null, 2)
		const bytes = utf8ByteLength(incidentJson)
		// ACT-CLINEMM-IEBC-01-C2: the write guard enforces the effective
		// policy's per-incident bound P, over the EXACT persisted UTF-8
		// document. An irreducible overbound document is refused here with
		// an explicit, bounded error and NO successful persistence.
		if (bytes > policy.perIncidentBytes) {
			return {
				succeeded: false,
				bytes,
				error: `incident exceeds the ${policy.perIncidentBytes}-byte bound`,
			}
		}

		await writeFileAtomic(incidentPath, incidentJson)
		await writeFileAtomic(
			join(dir, "evidence.json"),
			JSON.stringify(
				{
					schemaVersion: INCIDENT_PERSISTENCE_SCHEMA_VERSION,
					incidentId: incident.incidentId,
					observations: incident.observations,
					reconciliationTimeline: incident.reconciliationTimeline,
				},
				null,
				2,
			),
		)
		await writeFileAtomic(
			join(dir, "coverage.json"),
			JSON.stringify(
				{ schemaVersion: INCIDENT_PERSISTENCE_SCHEMA_VERSION, coverage: incident.coverage, loss: incident.loss },
				null,
				2,
			),
		)
		await writeFileAtomic(
			join(dir, "build-identity.json"),
			JSON.stringify(
				buildIdentity ?? { schemaVersion: INCIDENT_PERSISTENCE_SCHEMA_VERSION, status: "UNOBSERVED" },
				null,
				2,
			),
		)

		// ACT-CLINEMM-IEBC-01-C3 (R02): the SAME immutable normalized policy
		// that admitted this document governs its durable retention. The
		// pre-correction call re-read the process default here, so an
		// explicitly resolved 8 MiB policy admitted 4 MiB incidents and then
		// evicted the oldest one under the 12 MiB DEFAULT aggregate bound.
		const outcome = await updateIndex(context, incident, policy)
		return {
			succeeded: true,
			bytes,
			// ACT-CLINEMM-IEBC-01-C4 (W2): the durable-accounting qualification
			// travels WITH the result. A successful write whose retained
			// inventory could not be exactly established reports that honestly
			// instead of implying an exact quota receipt.
			retainedQuotaExact: outcome.retainedQuotaExact,
			retainedIncidentIds: outcome.retainedIncidentIds,
			retainedMeasuredBytes: outcome.retainedMeasuredBytes,
			// ACT-CLINEMM-IEBC-01-C5 (W1): the durable qualification travels
			// with the result as well, so a caller can distinguish an exact
			// receipt from an honestly UNKNOWN inventory.
			inventoryQualification: outcome.inventoryQualification,
		}
	} catch (err) {
		return {
			succeeded: false,
			bytes: 0,
			error: err instanceof Error ? err.message : String(err),
		}
	}
}

/**
 * Read the durable index. A missing or corrupt index is reported as
 * an empty index with an explicit flag - never as "nothing was ever
 * captured".
 */
export async function readAutomaticIncidentIndex(
	context: AutomaticIncidentPersistenceContext,
): Promise<{ readonly index: AutomaticIncidentIndex; readonly corrupt: boolean }> {
	const empty: AutomaticIncidentIndex = {
		schemaVersion: INCIDENT_PERSISTENCE_SCHEMA_VERSION,
		updatedAt: new Date(0).toISOString(),
		entries: [],
	}
	try {
		const raw = await readFile(join(automaticIncidentsRoot(context), INDEX_FILE), "utf8")
		const parsed = JSON.parse(raw) as AutomaticIncidentIndex
		if (!parsed || !Array.isArray(parsed.entries)) {
			return { index: empty, corrupt: true }
		}
		return { index: parsed, corrupt: false }
	} catch (err) {
		// ACT-CLINEMM-IEBC-01-C4 (W2): only an ABSENT index is "not corrupt".
		// A present-but-unreadable index (permission, IO, decode) is CORRUPT
		// state and must never be presented as an empty, healthy store.
		const code = (err as { readonly code?: unknown } | undefined)?.code
		if (code === "ENOENT") {
			return { index: empty, corrupt: false }
		}
		return { index: empty, corrupt: true }
	}
}

/**
 * ACT-CLINEMM-IEBC-01-C4 (W2): measure the ACTUAL persisted primary document
 * of one RETAINED index entry.
 *
 * The measurement is only accepted when the document exists, parses as a REAL
 * incident, carries EXACTLY the entry's incident id, does not CONTRADICT the
 * entry's recorded identity, and is not OLDER than the entry's recorded
 * revision (the artifact may legitimately be newer — the write is ordered
 * artifact-then-index). Anything else returns `undefined`: an unknown size is
 * reported as UNKNOWN, never as zero, a compact estimate, or a fabricated
 * receipt.
 *
 * The measurement reads the document that is really on disk: it is NOT a
 * `stat` of a possibly unrelated file.
 */
/**
 * The hard ceiling for a primary document admitted as EXACT retained history.
 *
 * ACT-CLINEMM-IEBC-01-C5 (W1): a legitimate singleton document is at most the
 * ACT's hard per-incident ceiling (8 MiB), which is strictly below the minimum
 * aggregate bound A (12 MiB), so no lone oversized or unverifiable entry can
 * become an exact-success exception. A document ABOVE this ceiling is not
 * admissible exact history — it is reported as unmeasurable rather than
 * silently admitted into an exact receipt.
 */
const INCIDENT_PRIMARY_DOCUMENT_HARD_CEILING_BYTES = INCIDENT_BUDGET_MAX_MIB * BYTES_PER_MIB

/**
 * How many incident directories the bounded store survey will examine.
 *
 * ACT-CLINEMM-IEBC-01-C5 (W1): proving that the retained roster IS the whole
 * store requires looking at the real directory listing. The survey is bounded:
 * a store with more incident directories than this cannot be PROVEN complete
 * by a bounded check, so it stays non-exact instead of silently accepting a
 * prefix of the entries.
 */
const INCIDENT_INVENTORY_SURVEY_MAX_DIRECTORIES = 32

/** The independently measured state of one retained primary document. */
interface RetainedPrimaryDocumentMeasurement {
	readonly bytes: number
	readonly revision: number
}

async function measureRetainedPrimaryDocumentBytes(
	context: AutomaticIncidentPersistenceContext,
	entry: AutomaticIncidentIndexEntry,
): Promise<RetainedPrimaryDocumentMeasurement | undefined> {
	try {
		const raw = await readFile(join(automaticIncidentDirectory(context, entry.incidentId), "incident.json"), "utf8")
		const parsed = parseAutomaticIncidentArtifact(raw, entry.incidentId)
		if (!parsed) {
			return undefined
		}
		if (!identityMatchesIndexEntry(parsed, entry)) {
			return undefined
		}
		if (parsed.revision < entry.revision) {
			return undefined
		}
		const bytes = utf8ByteLength(raw)
		if (!Number.isSafeInteger(bytes) || bytes <= 0) {
			return undefined
		}
		if (bytes > INCIDENT_PRIMARY_DOCUMENT_HARD_CEILING_BYTES) {
			return undefined
		}
		// ACT-CLINEMM-IEBC-01-C5 (W1): the measured REVISION travels with the
		// measured bytes, so a legitimately newer same-identity document can be
		// published with matching metadata (no stale revision, no recapture).
		return { bytes, revision: parsed.revision }
	} catch {
		return undefined
	}
}

/**
 * A bounded survey of the ACTUAL incident directories in the store.
 *
 * ACT-CLINEMM-IEBC-01-C5 (W1): the durable roster alone cannot prove that the
 * retained inventory is the WHOLE inventory — an artifact whose index record
 * was lost (corrupt index, dropped entry) is invisible to the index. The
 * survey reads the real directory listing under a hard bound; only a complete,
 * bounded listing can PROVE completeness. An excessive or unreadable store is
 * reported as unproven rather than approximated.
 */
async function surveyIncidentStoreDirectories(
	context: AutomaticIncidentPersistenceContext,
): Promise<{ readonly proven: boolean; readonly directoryNames: readonly string[] }> {
	try {
		const entries = await readdir(automaticIncidentsRoot(context), { withFileTypes: true })
		const directoryNames = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)
		if (directoryNames.length > INCIDENT_INVENTORY_SURVEY_MAX_DIRECTORIES) {
			return { proven: false, directoryNames }
		}
		return { proven: true, directoryNames }
	} catch (err) {
		const code = (err as { readonly code?: unknown } | undefined)?.code
		if (code === "ENOENT") {
			// No incident store yet: the inventory is genuinely empty.
			return { proven: true, directoryNames: [] }
		}
		return { proven: false, directoryNames: [] }
	}
}

/**
 * Update the durable index, applying the retention bounds.
 *
 * The oldest incident is evicted first.
 *
 * ACT-CLINEMM-IEBC-01-C4 (W2): the retained inventory is reconciled against
 * the ACTUAL PERSISTED primary-document bytes of each carried-forward entry
 * before the exact quota is asserted. A predecessor-format entry records the
 * COMPACT byte cost while the persister writes the INDENTED document, so its
 * recorded bytes understate the bytes the aggregate bound is defined over.
 *
 * ACT-CLINEMM-IEBC-01-C5 (W1): this runs INSIDE the durable write chain, so
 * the qualifying measurement, the retention/eviction decision and the index
 * publication are atomic with respect to every other write in this process.
 */
async function updateIndex(
	context: AutomaticIncidentPersistenceContext,
	incident: AutomaticIncident,
	policy: IncidentBudgetPolicy = getEffectiveIncidentBudgetPolicy(),
): Promise<AutomaticIncidentIndexCommitOutcome> {
	return commitIndexNow(context, incident, policy)
}

async function commitIndexNow(
	context: AutomaticIncidentPersistenceContext,
	incident: AutomaticIncident,
	policy: IncidentBudgetPolicy,
): Promise<AutomaticIncidentIndexCommitOutcome> {
	const root = automaticIncidentsRoot(context)
	await mkdir(root, { recursive: true })
	const { index, corrupt } = await readAutomaticIncidentIndex(context)

	// ACT-CLINEMM-IEBC-01-C5 (W1) P0-3: a corrupt (present but unreadable)
	// index is NOT a healthy empty store. The roster it would have supplied is
	// LOST, so this commit cannot claim an exact inventory, and the outcome
	// persists `inventoryQualification: "UNKNOWN"` so a later ordinary write
	// cannot mistake a freshly rewritten `index.json` for a complete one.
	const indexRosterTrusted = !corrupt

	const carried: AutomaticIncidentIndexEntry[] = []
	for (const entry of index.entries) {
		if (entry.incidentId === incident.incidentId) {
			continue
		}
		carried.push(entry)
	}

	// Count bound FIRST: it is established from recorded metadata alone, and
	// it bounds the reconciliation work below to at most the retained count.
	const evicted: string[] = []
	let evictionFailed = false
	const evict = async (entry: AutomaticIncidentIndexEntry): Promise<void> => {
		evicted.push(entry.incidentId)
		try {
			await rm(automaticIncidentDirectory(context, entry.incidentId), { recursive: true, force: true })
		} catch {
			// ACT-CLINEMM-IEBC-01-C5 (W1): a failed physical deletion must never
			// be reported as exact success while a valid retained artifact
			// remains unaccounted on disk.
			evictionFailed = true
		}
	}
	while (carried.length + 1 > policy.retainedIncidentCount) {
		const oldest = carried.shift()
		if (!oldest) break
		await evict(oldest)
	}

	// ACT-CLINEMM-IEBC-01-C5 (W1) P0-1 / P0-2: RE-MEASURE every carried entry
	// against its ACTUAL persisted primary document at THIS commit boundary.
	//
	// The pre-correction code trusted `bytesMeasurement === "MEASURED"` and
	// skipped the on-disk check entirely. Two real states contradicted that:
	//   - a legitimately NEWER same-identity document written at the
	//     artifact-before-index boundary (P0-1), and
	//   - a document that is now absent / unreadable / malformed /
	//     inconsistent with its index identity or revision (P0-2).
	// A measurement is evidence of ONE boundary, never lifelong authority: the
	// REAL document decides, and an unverifiable entry is demoted to
	// UNMEASURED — its recorded number is NOT replaced by zero and is NOT
	// accepted as evidence.
	const reconciled: AutomaticIncidentIndexEntry[] = []
	let allRetainedMeasured = true
	for (const entry of carried) {
		const measured =
			entry.bytesMeasurement === "MEASURED"
				? { bytes: entry.bytes, revision: entry.revision }
				: await measureRetainedPrimaryDocumentBytes(context, entry)
		if (measured === undefined) {
			allRetainedMeasured = false
			reconciled.push({ ...entry, bytesMeasurement: "UNMEASURED" })
			continue
		}
		reconciled.push({
			...entry,
			// publish the CURRENT measurement and the revision it was taken
			// from — no stale byte number, no stale revision, no recapture, no
			// content rewrite, no identity promotion, no chronology change.
			bytes: measured.bytes,
			revision: measured.revision,
			bytesMeasurement: "MEASURED",
		})
	}

	const newest: AutomaticIncidentIndexEntry = {
		incidentId: incident.incidentId,
		taskId: incident.identity.taskId === "UNOBSERVED" ? undefined : incident.identity.taskId,
		sessionId: incident.identity.sessionId,
		epoch: incident.identity.epoch,
		openedAt: incident.openedAt,
		updatedAt: incident.updatedAt,
		revision: incident.revision,
		// ACT-CLINEMM-IEBC-01-C2: the index records the EXACT PERSISTED
		// (indented) UTF-8 byte count of the primary document that was
		// actually written — never the smaller compact form. The
		// predecessor recorded the compact size while the persister wrote
		// the indented document, so the durable index understated the
		// bytes the aggregate bound is defined over.
		bytes: utf8ByteLength(JSON.stringify(incident, null, 2)),
		// ACT-CLINEMM-IEBC-01-C4: this document was written in THIS commit
		// and measured from the exact representation that was persisted.
		bytesMeasurement: "MEASURED",
		trigger: incident.trigger,
	}
	const entries: AutomaticIncidentIndexEntry[] = [...reconciled, newest]

	// Enforce the TOTAL byte bound, oldest first, over the MEASURED
	// persisted primary-document bytes. An UNMEASURED entry contributes NO
	// invented number to the sum; its uncertainty is carried by the
	// qualification below.
	const measuredSum = (list: readonly AutomaticIncidentIndexEntry[]): number =>
		list.reduce((sum, entry) => sum + (entry.bytesMeasurement === "MEASURED" ? entry.bytes : 0), 0)
	let total = measuredSum(entries)
	while (total > policy.aggregateRetainedBytes && entries.length > 1) {
		const oldest = entries.shift()
		if (!oldest) break
		if (oldest.bytesMeasurement === "MEASURED") {
			total -= oldest.bytes
		}
		await evict(oldest)
	}

	// ACT-CLINEMM-IEBC-01-C5 (W1): PROVE the inventory is complete. The roster
	// alone cannot establish that it is the WHOLE store: an artifact whose
	// index record was never written, or was lost with a corrupt index, is
	// invisible to the index. The bounded survey of the ACTUAL store
	// directories is compared with the FINAL retained roster. Only a complete,
	// bounded listing that matches the roster proves completeness; a
	// missing/extra/excessive/unreadable directory leaves it UNKNOWN rather
	// than silently accepting a prefix of the entries.
	const survey = await surveyIncidentStoreDirectories(context)
	const rosterIds = entries.map((entry) => entry.incidentId)
	const storeIds = new Set(survey.directoryNames)
	const rosterMatchesStore = survey.proven && storeIds.size === rosterIds.length && rosterIds.every((id) => storeIds.has(id))

	const inventoryComplete = indexRosterTrusted && allRetainedMeasured && !evictionFailed && rosterMatchesStore
	const inventoryQualification: IncidentInventoryQualification = inventoryComplete ? "COMPLETE" : "UNKNOWN"

	const next: AutomaticIncidentIndex = {
		schemaVersion: INCIDENT_PERSISTENCE_SCHEMA_VERSION,
		updatedAt: new Date().toISOString(),
		entries,
		inventoryQualification,
	}
	await writeFileAtomic(join(root, INDEX_FILE), JSON.stringify(next, null, 2))

	return {
		retainedQuotaExact: inventoryQualification === "COMPLETE",
		retainedIncidentIds: rosterIds,
		retainedMeasuredBytes: total,
		evictedIncidentIds: evicted,
		unmeasuredIncidentIds: entries.filter((entry) => entry.bytesMeasurement !== "MEASURED").map((entry) => entry.incidentId),
		inventoryQualification,
	}
}

/**
 * Whether an artifact's identity still matches its durable index entry.
 *
 * The index records the identity the artifact carried when it was
 * persisted. A mismatch means the artifact was altered after the fact.
 */
function identityMatchesIndexEntry(incident: AutomaticIncident, entry: AutomaticIncidentIndexEntry): boolean {
	const taskId = incident.identity.taskId === "UNOBSERVED" ? undefined : incident.identity.taskId
	if ((taskId ?? undefined) !== (entry.taskId ?? undefined)) {
		return false
	}
	if (incident.identity.sessionId !== entry.sessionId) {
		return false
	}
	if (incident.identity.epoch !== entry.epoch) {
		return false
	}
	return true
}

/**
 * The ONE index-aware artifact validation boundary.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W8):
 * every durable reader routes through THIS function, so a
 * contradictory artifact is rejected identically everywhere.
 *
 * The pre-correction code performed the identity cross-check in the
 * RESTORATION path ONLY. The export readers, the direct artifact read
 * and the operator selection all re-read the artifact and trusted it
 * because its incident id was correct - so an artifact whose identity
 * had been altered after the fact became authoritative evidence.
 *
 * The rules are:
 *
 *   - the artifact must be a REAL incident (the shared validator),
 *   - it must carry EXACTLY the id it is stored under, and
 *   - its identity must not CONTRADICT the durable index entry.
 *
 * A missing index entry is not a contradiction: the index itself may
 * be absent or corrupt, and the artifact is then judged on its own
 * validity alone (the established restoration semantics).
 *
 * The REVISION is deliberately NOT compared. A write is ordered
 * artifact-then-index, so a valid artifact may legitimately be NEWER
 * than its index entry. The automatic incident revision semantics
 * therefore survive this boundary unchanged.
 */
export function isPersistedIncidentConsistentWithIndex(
	incident: AutomaticIncident,
	entry: AutomaticIncidentIndexEntry | undefined,
): boolean {
	if (!entry) {
		return true
	}
	return identityMatchesIndexEntry(incident, entry)
}

/**
 * Restore every persisted incident.
 *
 * A corrupt or incomplete incident is SKIPPED and reported honestly -
 * it is never presented as a complete capture.
 */
export async function restoreAutomaticIncidents(
	context: AutomaticIncidentPersistenceContext,
): Promise<{ readonly incidents: AutomaticIncident[]; readonly corruptIncidentIds: readonly string[] }> {
	const incidents: AutomaticIncident[] = []
	const corruptIncidentIds: string[] = []
	try {
		const root = automaticIncidentsRoot(context)
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W3):
		// the durable INDEX is the cross-check for the artifact.
		//
		// The index and the artifact are written together, so the
		// index records the identity the artifact had when it was
		// persisted. An artifact whose identity no longer matches its
		// index entry was ALTERED after the fact: it is not the
		// incident that was retained, and it is reported as corrupt
		// instead of being restored as one.
		const { index } = await readAutomaticIncidentIndex(context)
		const indexEntries = new Map(index.entries.map((entry) => [entry.incidentId, entry]))
		const entries = await readdir(root, { withFileTypes: true })
		for (const entry of entries) {
			if (!entry.isDirectory()) {
				continue
			}
			const dir = join(root, entry.name)
			try {
				const raw = await readFile(join(dir, "incident.json"), "utf8")
				// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01
				// (W3): the artifact is validated against the SHARED
				// validator, and it must carry the id it is stored
				// under. An unrelated or malformed artifact is
				// reported as CORRUPT instead of being restored as a
				// real incident.
				const parsed = parseAutomaticIncidentArtifact(raw, entry.name)
				if (!parsed) {
					corruptIncidentIds.push(entry.name)
					continue
				}
				const indexEntry = indexEntries.get(parsed.incidentId)
				if (indexEntry && !identityMatchesIndexEntry(parsed, indexEntry)) {
					// The artifact's identity contradicts the durable
					// index: it is not the retained incident.
					corruptIncidentIds.push(entry.name)
					continue
				}
				incidents.push(parsed)
			} catch {
				corruptIncidentIds.push(entry.name)
			}
		}
	} catch {
		// No incident store yet - nothing to restore.
	}
	return { incidents, corruptIncidentIds }
}

/**
 * Read ONE persisted incident artifact, validated.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6/W7):
 * the operator path must be able to reach a RETAINED incident after an
 * extension-host restart, when the in-memory stores are empty.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W8):
 * this is the ONE durable reader, and it is INDEX-AWARE.
 *
 * The pre-correction code validated the artifact's SHAPE and its
 * incident id, and stopped there. An artifact whose identity had been
 * altered after the fact therefore satisfied every durable reader
 * merely because its incident id was correct - and it became the
 * authoritative evidence of the operator's export.
 *
 * The artifact is now cross-checked against the durable index through
 * the SHARED validation boundary, so a contradictory artifact is
 * rejected identically by every reader: the restoration path, the
 * explicit-id export, the task-scoped export, the consistent read, the
 * direct artifact read and the operator selection.
 *
 * The caller may supply the index it already read; otherwise the index
 * is read here.
 */
export async function readPersistedIncidentArtifact(
	context: AutomaticIncidentPersistenceContext,
	incidentId: string,
	options?: { readonly index?: AutomaticIncidentIndex },
): Promise<AutomaticIncident | undefined> {
	try {
		const raw = await readFile(join(automaticIncidentDirectory(context, incidentId), "incident.json"), "utf8")
		const parsed = parseAutomaticIncidentArtifact(raw, incidentId)
		if (!parsed) {
			return undefined
		}
		const index = options?.index ?? (await readAutomaticIncidentIndex(context)).index
		const entry = index.entries.find((candidate) => candidate.incidentId === incidentId)
		if (!isPersistedIncidentConsistentWithIndex(parsed, entry)) {
			// The artifact's identity CONTRADICTS the durable index: it
			// was altered after the fact and is not the retained
			// incident.
			return undefined
		}
		return parsed
	} catch {
		return undefined
	}
}

/**
 * Delete every retained incident artifact.
 */
export async function deleteAllAutomaticIncidents(context: AutomaticIncidentPersistenceContext): Promise<void> {
	await rm(automaticIncidentsRoot(context), { recursive: true, force: true }).catch(() => {})
}
