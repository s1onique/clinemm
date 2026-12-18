/**
 * ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01 (AICE01)
 *
 * The extension-host export runtime.
 *
 * This module is the ONE place where the user-facing export is
 * assembled:
 *
 *   1. resolve the ACTIVE task's retained incident through the
 *      HOST's authority (never a webview-supplied incident id),
 *   2. read the CONSISTENT persisted snapshot,
 *   3. build the privacy-safe export bundle,
 *   4. open the native Save dialog, and
 *   5. write the single ZIP.
 *
 * NOTHING is transmitted. There is no network call in this module.
 *
 * FAILURE HONESTY
 * ---------------
 *
 *   - "Report saved" is NEVER displayed unless the ZIP write
 *     SUCCEEDED.
 *   - When no artifact can be written, the limitation is reported
 *     through the UI.
 *   - A storage failure never affects task execution.
 */

import {
	type AutomaticIncident,
	automaticIncidentBlockingMembershipHint,
	buildAutomaticIncidentSummary,
	getAutomaticIncidentById,
	getAutomaticIncidentForTask,
	getAutomaticIncidents,
} from "./automatic-incident-capture"
import { readContainmentProvenanceForBlockingJobs } from "./automatic-incident-containment-provenance"
import {
	type AutomaticIncidentBuildIdentity,
	type AutomaticIncidentExportBundle,
	type AutomaticIncidentExportSourceAvailabilityEntry,
	buildAutomaticIncidentExportBundle,
	writeAutomaticIncidentZip,
} from "./automatic-incident-export"
import { joinAutomaticIncidentExportSources, sealedExportSourceProvider } from "./automatic-incident-export-sources"
import {
	type AutomaticIncidentPersistenceContext,
	readAutomaticIncidentIndex,
	readPersistedIncidentArtifact,
} from "./automatic-incident-persistence"
import { collectEvidenceInventory, OBSERVATION_CAPACITY_SOURCE_ID } from "./incident-evidence-inventory"
import { getManualIncidentById, getManualIncidentForTask, getManualIncidents } from "./manual-incident-capture"
import { OBSERVATION_CAPACITY_NOT_CAPTURED_REASON } from "./observation-capacity-capture"

/**
 * The result of preparing an export.
 */
export interface AutomaticIncidentExportPreparation {
	readonly ok: boolean
	/** The incident that will be exported, when one was resolved. */
	readonly incident?: AutomaticIncident
	/** The export bundle, when the incident was resolved. */
	readonly bundle?: AutomaticIncidentExportBundle
	/** The candidate incidents, for the picker. */
	readonly candidates: readonly AutomaticIncident[]
	/**
	 * Whether the exported incident was read from the PERSISTED
	 * artifact (as opposed to the in-memory snapshot).
	 */
	readonly persisted?: boolean
	/** Why the preparation failed. */
	readonly error?: string
}

/**
 * Resolve the incident the export should cover.
 *
 * The host resolves the ACTIVE task's incident through its own
 * authority. The webview never supplies an incident identity, and an
 * arbitrary path is never accepted.
 */
export function resolveAutomaticIncidentForExport(input: {
	readonly activeTaskId: string | undefined
	readonly requestedIncidentId?: string
}): AutomaticIncident | undefined {
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W3):
	// an EXPLICIT incident id resolves EXACTLY that id, or it fails.
	//
	// The pre-correction code fell through to the ACTIVE TASK's
	// incident when the requested id was not in memory. That silently
	// substituted a DIFFERENT subject: the operator asked for one
	// incident and the artifact carried another one's evidence.
	//
	// There is no substitute. When an id is requested and it is not
	// retained, the resolution FAILS and the caller reports it.
	if (input.requestedIncidentId) {
		const byId = getAutomaticIncidentById(input.requestedIncidentId)
		if (byId) {
			return byId
		}
		// A MANUAL incident is a retained incident too, so the picker
		// must be able to select it.
		const manualById = getManualIncidentById(input.requestedIncidentId)
		if (manualById) {
			return manualById
		}
		return undefined
	}
	// WITHOUT an explicit id, the subject is the ACTIVE TASK. The
	// lookup is TASK-SCOPED: it never leaves the active task.
	return getAutomaticIncidentForTask(input.activeTaskId) ?? getManualIncidentForTask(input.activeTaskId)
}

/**
 * Read a persisted incident BY ID from the durable store.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W3):
 *
 * The in-memory store is empty after an extension-host restart, but the
 * retained incident is still on disk. An incident that was durably
 * persisted is NOT lost merely because the in-memory representation was
 * cleared, so the operator path must be able to reach it.
 *
 * The newest index entry wins: it carries the highest revision.
 */
export async function readPersistedAutomaticIncidentById(
	context: AutomaticIncidentPersistenceContext,
	requestedIncidentId?: string,
	scopeTaskId?: string,
): Promise<AutomaticIncident | undefined> {
	try {
		const { index } = await readAutomaticIncidentIndex(context)
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W3):
		// the CHRONOLOGICAL order is the selection order.
		//
		// The pre-correction code ranked the index entries by their
		// REVISION. A revision is a MONOTONIC counter of one
		// incident's own writes: it says nothing about WHEN an
		// incident was captured, and it is not comparable across
		// incidents. An old incident that happened to be revised
		// many times therefore beat a newer one.
		//
		// The established chronological semantics is the capture time
		// (`openedAt`), with `updatedAt` as the tiebreak.
		const entries = [...index.entries].sort((a, b) => {
			const opened = a.openedAt.localeCompare(b.openedAt)
			return opened !== 0 ? opened : a.updatedAt.localeCompare(b.updatedAt)
		})
		// The CHRONOLOGICALLY LATEST usable artifact wins. The entries
		// are ordered oldest-first, so the match is kept as it is
		// scanned and the LAST one is returned.
		let latest: AutomaticIncident | undefined
		for (const entry of entries) {
			if (requestedIncidentId !== undefined && entry.incidentId !== requestedIncidentId) {
				continue
			}
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01
			// (W8): the SHARED INDEX-AWARE durable reader.
			//
			// The pre-correction code parsed the artifact here and
			// stopped at the shape and the id. An artifact whose
			// identity had been altered after the fact therefore
			// satisfied this reader - and became the authoritative
			// evidence of the operator's export - merely because its
			// incident id was correct. The reader now cross-checks the
			// artifact against its durable index entry.
			const parsed = await readPersistedIncidentArtifact(context, entry.incidentId, { index })
			if (!parsed) {
				continue
			}
			if (scopeTaskId !== undefined) {
				// A TASK-SCOPED lookup never crosses the task
				// boundary: another task's incident is not this
				// subject's evidence.
				const taskId = parsed.identity.taskId
				if (taskId !== scopeTaskId) {
					continue
				}
			}
			latest = parsed
		}
		if (latest) {
			return latest
		}
	} catch {
		// No usable persisted artifact. The caller reports the gap.
	}
	return undefined
}

/**
 * Read the CONSISTENT persisted snapshot of an incident.
 *
 * The persisted artifact is the authoritative export source: it is
 * the state that survived the task switch / restart. When it is
 * absent, the in-memory incident is used and the export records that
 * the source was the in-memory snapshot.
 */
export async function readPersistedAutomaticIncident(
	context: AutomaticIncidentPersistenceContext,
	incident: AutomaticIncident,
): Promise<{ readonly incident: AutomaticIncident; readonly persisted: boolean }> {
	try {
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W8):
		// the SHARED INDEX-AWARE durable reader.
		//
		// This is the MEMORY/DISK RECONCILIATION point: the in-memory
		// snapshot and the persisted artifact carry the SAME incident
		// id. A persisted artifact whose identity CONTRADICTS the
		// durable index was altered after the fact, so it must never
		// become the authoritative evidence - the in-memory snapshot
		// is used and the export records that the source was NOT the
		// persisted one.
		const parsed = await readPersistedIncidentArtifact(context, incident.incidentId)
		if (parsed) {
			// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
			// (P0-4 — DURABILITY): an OLDER persisted revision must never
			// replace a NEWER in-memory snapshot.
			//
			// The pre-correction code returned the persisted artifact
			// unconditionally. A write that was still in flight (or a
			// write refused by the monotonic revision guard) could
			// therefore leave an OLDER snapshot on disk, and the export
			// — which reads the persisted artifact — would then export
			// the WEAKER evidence while the in-memory snapshot held
			// the newer one. The export is the user-facing artifact; it
			// must never be weaker than the live snapshot.
			if (typeof parsed.revision === "number" && parsed.revision < incident.revision) {
				return { incident, persisted: false }
			}
			return { incident: parsed, persisted: true }
		}
	} catch {
		// No persisted snapshot (or it is unreadable). The in-memory
		// incident is used; the export reports the source.
	}
	return { incident, persisted: false }
}

/**
 * Prepare the export for the active task.
 */
export async function prepareAutomaticIncidentExport(input: {
	readonly context: AutomaticIncidentPersistenceContext
	readonly activeTaskId: string | undefined
	readonly requestedIncidentId?: string
	readonly buildIdentity: AutomaticIncidentBuildIdentity
}): Promise<AutomaticIncidentExportPreparation> {
	const candidates = [...getAutomaticIncidents(), ...getManualIncidents()]
	const resolved = resolveAutomaticIncidentForExport({
		activeTaskId: input.activeTaskId,
		requestedIncidentId: input.requestedIncidentId,
	})
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W3):
	// the PERSISTED-STORE fallback.
	//
	// The in-memory store is empty after an extension-host restart or
	// a process restart, but the retained incident is still on disk.
	// The operator path MUST be able to reach it: an incident that was
	// durably persisted is not lost merely because the in-memory
	// representation was cleared.
	let incident = resolved
	let persisted = false
	if (!incident) {
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W3):
		// the persisted fallback is SUBJECT-SCOPED.
		//
		// With an explicit id, the fallback looks for EXACTLY that id.
		// Without one, it looks for the ACTIVE TASK's incident and
		// never for another task's: an artifact that belongs to a
		// different task is not this subject's evidence, and exporting
		// it would present a foreign subject's records as the
		// selected incident's evidence.
		const fromDisk = await readPersistedAutomaticIncidentById(
			input.context,
			input.requestedIncidentId,
			input.requestedIncidentId === undefined ? input.activeTaskId : undefined,
		)
		if (fromDisk) {
			incident = fromDisk
			persisted = true
		}
	}
	if (!incident) {
		return {
			ok: false,
			candidates,
			error:
				candidates.length > 0
					? "No retained incident matches the current task. Select one of the retained incidents."
					: "No retained incident is available for this task.",
		}
	}
	try {
		const snapshot = persisted ? { incident, persisted: true } : await readPersistedAutomaticIncident(input.context, incident)
		incident = snapshot.incident
		persisted = snapshot.persisted
		// ACT-CLINEMM-AUTOMATIC-INCIDENT-CAPTURE-AND-EXPORT01-CORRECTION01
		// (P0-3 — SOURCE-BOUND EXPORT): the containment-provenance block
		// is built from the REAL protected CFPR01 records, joined on the
		// incident's EXACT blocking job ids.
		//
		// The pre-correction code derived the block's availability from
		// the incident's OWN persistence (`persisted ? "available" :
		// "unavailable"`), which says nothing about whether the
		// protected containment records were retrieved. The report
		// therefore CLAIMED availability while carrying no source
		// evidence. The block is now read from the protected store; a
		// store that holds no records for the incident's blocking jobs
		// yields `UNAVAILABLE_FROM_TRACE`.
		// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1 (F2): pass the
		// hold's POSITIVE count so a missing identity set is classified
		// UNKNOWN rather than as the known-empty "names no blocking job".
		// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-A): the
		// provenance view classifies the membership from the SAME same-boundary
		// provenance the summary uses, so the two can never disagree: the
		// count is the boundary's own count when a boundary exists, and the
		// boundary flag tells the classifier the two are NOT comparable
		// otherwise.
		const membershipHint = automaticIncidentBlockingMembershipHint(incident)
		const containmentProvenance = readContainmentProvenanceForBlockingJobs(incident.blockingJobIds, undefined, {
			holdCount: membershipHint.holdCount,
			sameEvaluationBoundary: membershipHint.sameEvaluationBoundary,
		})
		// ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01 (AICE01):
		// the OWNER-SCOPED SOURCE JOIN.
		//
		// The predecessor (ACT-CLINEMM-PAUSED-CONTAINMENT-EVIDENCE-01)
		// proved from source that this call site passed NEITHER
		// `phaseWriters` NOR `continuationSummary`, so the exported
		// `phase-writers.jsonl` was ALWAYS empty and the exported
		// `continuation-summary.json` was ALWAYS the same constant
		// `unavailable` object — regardless of what the host had
		// actually observed.
		//
		// The join reads the EXISTING host-realm diagnostic rings
		// (TSWPD / CCARD / BCAPT). It adds NO recorder, NO protocol,
		// NO public API and NO MCP operation, and it scopes every
		// record to the incident's EXACT identity so a foreign owner
		// or a stale epoch can never leak into the report.
		//
		// Every source reports an EXPLICIT availability with a reason:
		// an empty collection is NEVER presented as a complete capture.
		const sources = joinAutomaticIncidentExportSources(
			incident,
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W2.2,
			// W3.5): the join reads the incident's SEALED copy of the
			// collector rings when the incident carries one, and the LIVE
			// rings otherwise.
			//
			// The export is the operator's artifact, so it must show the
			// evidence that was CAPTURED. Reading the live rings made a
			// post-capture record change the exported artifact: the
			// incident id was stable while the evidence was not. The W1 R5
			// counterexample demonstrates that defect on the automatic
			// path, and the manual path already carried a seal.
			incident.sealedEvidence ? sealedExportSourceProvider(incident.sealedEvidence) : undefined,
		)
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) (W3):
		// the EVIDENCE INVENTORY.
		//
		// The inventory is collected for the incident's OWN subject, so
		// a foreign task's records can never be selected. Every
		// inventoried collector gets an explicit disposition and an
		// explicit availability / identity-scope classification.
		//
		// When the incident carries a SEALED evidence payload, the
		// inventory is built FROM THE SEAL — not from the live rings —
		// so a later mutation or eviction of a live recorder cannot
		// change the exported artifact. That is the difference between
		// a stable incident id and stable EVIDENCE.
		const identity = incident.identity
		const subject = {
			taskId: typeof identity.taskId === "string" && identity.taskId !== "UNOBSERVED" ? identity.taskId : undefined,
			sessionId:
				typeof identity.sessionId === "string" && identity.sessionId !== "UNOBSERVED" ? identity.sessionId : undefined,
			epoch: typeof identity.epoch === "number" ? identity.epoch : undefined,
		}
		const twlCapture =
			incident.twlAllocation !== undefined
				? { evidence: incident.twlAllocation }
				: incident.twlAllocationAbsence !== undefined
					? { absence: incident.twlAllocationAbsence }
					: undefined
		// ACT-CLINEMM-TEL-05-CAPTURE-DISCLOSURE-AND-COVERAGE-01 (W5.2):
		// the observation-capacity evidence is the CAPTURED copy.
		//
		// The export NEVER queries the live coordinator, so it can never
		// attach a newer capacity state to an older incident. The
		// manual route carries the evidence inside its SEAL (so this
		// value is absent and the seal is authoritative), and the
		// automatic route carries it on the incident.
		const capacityCapture =
			incident.observationCapacity !== undefined
				? { evidence: incident.observationCapacity }
				: incident.observationCapacityAbsence !== undefined
					? { absence: incident.observationCapacityAbsence }
					: undefined
		const inventory = collectEvidenceInventory(subject, incident.sealedEvidence, twlCapture, capacityCapture)
		// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): THE RESOLVED CANONICAL
		// INVENTORY IS THE AVAILABILITY AUTHORITY.
		//
		// The pre-correction code derived the capacity member's manifest
		// availability from the incident's TOP-LEVEL capacity fields
		// (`incident.observationCapacity` / `observationCapacityAbsence`).
		// The MANUAL route carries its capacity EXCLUSIVELY inside the
		// authoritative SEAL, so those fields are absent there and the
		// manifest reported an UNAVAILABLE, zero-record member for an
		// archive whose member carried the snapshot and whose
		// `evidence-index.json` reported it AVAILABLE with one record.
		//
		// The availability and the record count are now read from the ONE
		// resolved inventory — the same projection the index and the
		// member are written from — so the three can never disagree. The
		// transport-specific fields are NOT an independent availability
		// source, and the live coordinator is NEVER reread here.
		const capacityEntry = inventory.entries.find((e) => e.sourceId === OBSERVATION_CAPACITY_SOURCE_ID)
		const capacityAvailability: AutomaticIncidentExportSourceAvailabilityEntry = capacityEntry
			? {
					availability: capacityEntry.availability === "AVAILABLE" ? "available" : "unavailable",
					// The reason is published ONLY for an unavailability: it
					// states WHY the source is unavailable and never
					// claims that nothing happened.
					...(capacityEntry.availability === "AVAILABLE" ? {} : { reason: capacityEntry.reason }),
					// The count of the records the member actually
					// carries, so it agrees with the member's content and
					// with the index entry.
					recordCount: capacityEntry.selectedRecordCount,
				}
			: {
					// The resolved inventory names NO capacity source: the
					// incident predates the canonical capacity acquisition.
					// The diagnostic was NOT CAPTURED for it — which is
					// NOT the same as claiming the coordinator was absent
					// when the historical incident was captured.
					availability: "unavailable",
					reason: OBSERVATION_CAPACITY_NOT_CAPTURED_REASON,
					recordCount: 0,
				}
		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: input.buildIdentity,
			containmentProvenance,
			phaseWriters: sources.phaseWriters,
			continuationSummary: sources.continuationSummary,
			evidenceInventory: inventory,
			// ACT-CLINEMM-CACHE-ECONOMICS-01-CORRECTION-01 (CE-01-C01): the
			// cache telemetry evidence, joined to this incident by its OWN
			// identity (see `joinAutomaticIncidentExportSources`). This is
			// the SAME shared builder the manual and the automatic export
			// entrypoints both use, so the mandatory cache summary and the
			// per-attempt cache records are written on BOTH paths.
			cacheEvidence: sources.cacheEvidence,
			sourceAvailability: {
				"phase-writers.jsonl": sources.phaseWriterStatus,
				// ACT-CLINEMM-TEL-05-CORRECTION-01 (P0): the capacity
				// member's availability and record count come from the
				// RESOLVED CANONICAL INVENTORY (see above), so the
				// manifest, the `evidence-index.json` entry and the
				// member's own content can never disagree.
				"evidence-observation-capacity.jsonl": capacityAvailability,
				"continuation-summary.json": {
					availability: sources.continuationSummary.status,
					reason: sources.continuationSummary.reason,
					recordCount: sources.continuationSummary.status === "available" ? 1 : 0,
				},
				"reconciliation-timeline.jsonl": {
					availability: sources.reconciliationAvailability === "available" ? "available" : "unavailable",
					// ACT-CLINEMM-PAUSED-EXPORT-EVIDENCE-GAP-REPAIR01-CORRECTION01:
					// the INCIDENT-TIME availability is `unknown` unless records
					// were actually joined. The EXPORT-TIME arming is reported
					// SEPARATELY and is never used to explain the absence of
					// historical evidence.
					reason: sources.reconciliationAvailability === "available" ? undefined : "unknown",
					exportTimeArming: sources.reconciliationExportTimeArming,
					recordCount: incident.reconciliationTimeline.length,
					// ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1-C1 (P1-B):
					// the ACQUISITION availability taken at the incident's own
					// capture boundary. It is ADDITIVE, so the incumbent
					// `availability`/`reason` pair keeps its conservative meaning
					// while the six acquisition states become distinguishable in
					// the persisted archive and the manifest.
					...(incident.reconciliationAcquisition !== undefined
						? {
								acquisitionClassification: incident.reconciliationAcquisition.classification,
								acquisitionArmed: incident.reconciliationAcquisition.armed,
								acquisitionGeneration: incident.reconciliationAcquisition.generation,
								acquisitionSelectionBoundary: incident.reconciliationAcquisition.selectionBoundary,
								acquisitionSubjectLoss: incident.reconciliationAcquisition.subjectLoss,
								acquisitionRingEvictedRecordCount: incident.reconciliationAcquisition.ringEvictedRecordCount,
								acquisitionMatchingRecordCount: incident.reconciliationAcquisition.matchingRecordCount,
								acquisitionRetainedRecordCount: incident.reconciliationAcquisition.retainedRecordCount,
								...(incident.reconciliationAcquisition.reason !== undefined
									? { acquisitionReason: incident.reconciliationAcquisition.reason }
									: {}),
							}
						: {}),
				},
			},
		})
		return { ok: true, incident, bundle, candidates, persisted }
	} catch (err) {
		return {
			ok: false,
			candidates,
			error: err instanceof Error ? err.message : String(err),
		}
	}
}

/**
 * Write the prepared export to the chosen destination.
 */
export async function writeAutomaticIncidentExport(
	bundle: AutomaticIncidentExportBundle,
	destinationPath: string,
): Promise<{ readonly ok: boolean; readonly error?: string }> {
	try {
		await writeAutomaticIncidentZip(bundle, destinationPath)
		return { ok: true }
	} catch (err) {
		return { ok: false, error: err instanceof Error ? err.message : String(err) }
	}
}

/**
 * A concise, privacy-safe PREVIEW of the export for the user.
 *
 * The preview states what is INCLUDED and what is EXCLUDED. It never
 * contains a sensitive value.
 */
export function buildAutomaticIncidentExportPreview(incident: AutomaticIncident): string {
	const summary = buildAutomaticIncidentSummary(incident)
	const lines: string[] = []
	lines.push(`Incident: ${summary.incidentId}`)
	lines.push(`Trigger: ${summary.trigger}`)
	lines.push(`Last observed phase: ${summary.observedPhase}`)
	lines.push(`Completion committed: ${summary.completionCommitted}`)
	if (typeof summary.hold.blockingJobCount === "number") {
		lines.push(`Blocking background jobs: ${summary.hold.blockingJobCount}`)
	}
	lines.push(
		`Reconciliation: ${summary.reconciliation.registered} registered, ${summary.reconciliation.resolved} resolved, ` +
			`${summary.reconciliation.exhausted} exhausted, ${summary.reconciliation.unknown} unknown`,
	)
	lines.push(`Evidence: ${summary.evidence.classification}${summary.evidence.loss ? " (with declared evidence loss)" : ""}`)
	lines.push("")
	lines.push("The report contains only diagnostic identities, counters, verdicts and build identity.")
	lines.push("It excludes command text, output, environment variables, secrets, model content and file contents.")
	lines.push("It is written only to the destination you choose. Nothing is uploaded.")
	return lines.join("\n")
}

/**
 * The HOST-ABSTRACTED dialog surface for the one-click export.
 *
 * The export flow is shared by the Command Palette entry point
 * (`cline.reportTaskProblem`, registered by `extension.ts`) and the
 * webview request handler. Both supply their OWN dialog callbacks so
 * neither layer has to reach for `vscode.commands.executeCommand`
 * (which the repository's lint rules forbid outside the VS Code
 * entry point) or for the `vscode` module directly (which the
 * standalone core cannot provide).
 */
export interface AutomaticIncidentExportDialogs {
	/**
	 * Show a MODAL confirmation carrying the privacy-safe preview.
	 * Returns the chosen action label, or `undefined` when the user
	 * dismissed the dialog.
	 */
	readonly confirm: (message: string, confirmLabel: string) => Promise<string | undefined>
	/**
	 * Open the NATIVE Save dialog. Returns the chosen destination path,
	 * or `undefined` when the user cancelled.
	 */
	readonly chooseDestination: (options: { readonly title: string; readonly defaultPath: string }) => Promise<string | undefined>
	/**
	 * Report a failure to the user.
	 */
	readonly reportError: (message: string) => void | Promise<void>
	/**
	 * Report a success to the user.
	 */
	readonly reportSuccess: (message: string) => void | Promise<void>
}

/**
 * The outcome of the one-click export flow.
 */
export type AutomaticIncidentExportOutcome =
	| { readonly status: "saved"; readonly destinationPath: string }
	| { readonly status: "cancelled" }
	| { readonly status: "no_incident"; readonly message: string }
	| { readonly status: "failed"; readonly message: string }

/**
 * Run the ONE-CLICK LOCAL EXPORT flow.
 *
 * The flow is:
 *
 *   1. resolve the ACTIVE task's retained incident through the HOST's
 *      authority (never a webview-supplied incident id),
 *   2. read the CONSISTENT persisted snapshot,
 *   3. show a concise privacy-safe preview and ask for confirmation,
 *   4. open the native Save dialog, and
 *   5. write the single ZIP.
 *
 * NOTHING is transmitted. There is no network call on this path.
 *
 * FAILURE HONESTY
 * ---------------
 *
 *   - The success message is emitted ONLY after the ZIP write
 *     SUCCEEDED.
 *   - When no artifact can be written, the limitation is reported
 *     through the UI.
 *   - A storage failure never affects task execution.
 */
export async function runAutomaticIncidentExport(input: {
	readonly context: AutomaticIncidentPersistenceContext
	readonly activeTaskId: string | undefined
	readonly buildIdentity: AutomaticIncidentBuildIdentity
	readonly dialogs: AutomaticIncidentExportDialogs
}): Promise<AutomaticIncidentExportOutcome> {
	try {
		const prepared = await prepareAutomaticIncidentExport({
			context: input.context,
			activeTaskId: input.activeTaskId,
			buildIdentity: input.buildIdentity,
		})
		if (!prepared.ok || !prepared.bundle || !prepared.incident) {
			const message = prepared.error ?? "No retained incident is available for this task."
			await input.dialogs.reportError(message)
			return { status: "no_incident", message }
		}

		const preview = buildAutomaticIncidentExportPreview(prepared.incident)
		const proceed = await input.dialogs.confirm(
			`ClineMM: Report Task Problem — ${prepared.incident.incidentId}. ${preview}`,
			"Save report",
		)
		if (proceed !== "Save report") {
			return { status: "cancelled" }
		}

		const destinationPath = await input.dialogs.chooseDestination({
			title: "Save ClineMM incident report",
			defaultPath: `clinemm-incident-${prepared.incident.incidentId}.zip`,
		})
		if (!destinationPath) {
			return { status: "cancelled" }
		}

		const written = await writeAutomaticIncidentExport(prepared.bundle, destinationPath)
		if (!written.ok) {
			const message = `the incident report could not be written: ${written.error ?? "unknown error"}`
			await input.dialogs.reportError(message)
			return { status: "failed", message }
		}

		await input.dialogs.reportSuccess(`incident report saved → ${destinationPath}`)
		return { status: "saved", destinationPath }
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err)
		await input.dialogs.reportError(`the incident report could not be produced: ${message}`)
		return { status: "failed", message }
	}
}

/**
 * The retained incident descriptors for the picker.
 */
export async function listAutomaticIncidentsForExport(context: AutomaticIncidentPersistenceContext): Promise<
	readonly {
		readonly incidentId: string
		readonly taskId: string | undefined
		readonly updatedAt: string
		readonly trigger: string
	}[]
> {
	const { index } = await readAutomaticIncidentIndex(context)
	return index.entries.map((entry) => ({
		incidentId: entry.incidentId,
		taskId: entry.taskId,
		updatedAt: entry.updatedAt,
		trigger: entry.trigger,
	}))
}
