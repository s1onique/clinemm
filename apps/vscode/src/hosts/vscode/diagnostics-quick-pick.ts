/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) / CORRECTION-01 (W6)
 *
 * The `ClineMM: Open Diagnostics` Quick Pick.
 *
 * WHAT IT EXPOSES
 * ---------------
 *
 *   - the latest retained incident,
 *   - browsing the retained incidents,
 *   - the actions of a selected incident (export, reveal, inspect, copy),
 *   - the specialized traces,
 *   - the activation settings, and
 *   - the EXPLICIT deletion.
 *
 * HONESTY CONTRACT
 * ----------------
 *
 *   - The DELETION is a SEPARATE, explicitly confirmed action. The
 *     default workflow NEVER clears evidence.
 *   - Nothing is transmitted: every action is local.
 *   - The summary that is copied is the privacy-safe projection, never
 *     a raw record.
 *   - An incident that is only in MEMORY is labelled as such: it has no
 *     retained location on disk, and the operator is never told it does.
 *
 * FUNCTIONAL, NOT DESCRIPTIVE (CORRECTION-01 / W6)
 * --------------------------------------------------
 *
 * Every entry now DOES something. The pre-correction Quick Pick only
 * PRINTED a message for the traces and the activation settings, and it
 * reported the LAST element of a concatenation as "the latest
 * incident". The traces and the settings are now REAL submenus that
 * invoke the EXISTING registered commands, and the incident selection
 * is by identity and chronological order.
 */

import { isBcbObservationUnavailableCaptureEnabled } from "@shared/bcb-observation-unavailable-capture"
import { isHostOwnershipDiagnosticEnabled } from "@shared/host-ownership-diagnostic"
import { isPostTerminalAuthorityDiagnosticEnabled } from "@shared/post-terminal-authority-diagnostic"
import { isTurnStateWriterProvenanceDiagnosticEnabled } from "@shared/turn-state-writer-provenance"
import * as vscode from "vscode"
import { ExtensionRegistryInfo } from "@/registry"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"
import { getAutomaticIncidentCaptureMode, getAutomaticIncidents } from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport, writeAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import {
	automaticIncidentDirectory,
	readAutomaticIncidentIndex,
	readPersistedIncidentArtifact,
} from "@/sdk/automatic-incident-persistence"
import {
	formatHaa02p1ObservationForHuman,
	observeHaa02p1HistoricalAudit,
	readHaa02p1AuditArchiveFromFile,
} from "@/sdk/historical-admission-audit"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { deleteAllRetainedIncidents } from "@/sdk/incident-retention"
import { getManualIncidents } from "@/sdk/manual-incident-capture"
import { isModelBehaviorTraceEnabled } from "@/sdk/model-behavior-trace-runtime"

/**
 * The narrow context this module needs.
 */
export interface OpenDiagnosticsContext {
	readonly globalStorageUri: { readonly fsPath: string }
}

/**
 * The build identity provider, supplied by the VS Code entry point.
 */
export type BuildIdentityProvider = () => Promise<Record<string, unknown>>

/**
 * The retained incidents the operator can act on, in CHRONOLOGICAL
 * order.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6):
 * the pre-correction code concatenated the manual incidents and the
 * automatic ones and took the LAST element, so "the latest incident"
 * was whichever store happened to be last - never necessarily the
 * newest capture.
 *
 * The order is now the capture time (`openedAt`), with the incident id
 * as the tiebreak, so the same incident always has the same position.
 */
function retainedIncidents(context: OpenDiagnosticsContext): Promise<AutomaticIncident[]> {
	// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W7):
	// the RETAINED incidents include the DURABLE ones.
	//
	// After an extension-host restart the in-memory stores are empty,
	// but the incidents that were persisted are still on disk. The
	// operator must be able to reach them: an incident that is only
	// reachable through the filesystem is an incident the operator
	// cannot work with.
	const inMemory = [...getManualIncidents(), ...getAutomaticIncidents()]
	return loadPersistedIncidents(context, inMemory).then((persisted) =>
		[...inMemory, ...persisted].sort((a, b) => {
			const opened = a.openedAt.localeCompare(b.openedAt)
			return opened !== 0 ? opened : a.incidentId.localeCompare(b.incidentId)
		}),
	)
}

/**
 * The persisted incidents that are NOT retained in memory.
 *
 * They are read through the SHARED validator, so a corrupt or
 * unrelated artifact is never presented as an incident.
 */
async function loadPersistedIncidents(
	context: OpenDiagnosticsContext,
	inMemory: readonly AutomaticIncident[],
): Promise<AutomaticIncident[]> {
	const known = new Set(inMemory.map((incident) => incident.incidentId))
	const persisted: AutomaticIncident[] = []
	try {
		const { index } = await readAutomaticIncidentIndex(context)
		for (const entry of index.entries) {
			if (known.has(entry.incidentId)) {
				continue
			}
			const artifact = await readPersistedIncidentArtifact(context, entry.incidentId)
			if (artifact) {
				persisted.push(artifact)
			}
		}
	} catch {
		// No durable store yet: the in-memory incidents are all there is.
	}
	return persisted
}

/**
 * The subject of an incident, when it is known.
 */
function subjectOf(incident: AutomaticIncident): { taskId?: string; sessionId?: string; epoch?: number } {
	return {
		taskId:
			typeof incident.identity.taskId === "string" && incident.identity.taskId !== "UNOBSERVED"
				? incident.identity.taskId
				: undefined,
		sessionId:
			typeof incident.identity.sessionId === "string" && incident.identity.sessionId !== "UNOBSERVED"
				? incident.identity.sessionId
				: undefined,
		epoch: typeof incident.identity.epoch === "number" ? incident.identity.epoch : undefined,
	}
}

/**
 * A privacy-safe one-line summary of an incident.
 */
function incidentSummary(incident: AutomaticIncident): string {
	return [
		`incident ${incident.incidentId}`,
		`subject ${incident.identity.taskId ?? "(no subject)"}`,
		`trigger ${incident.trigger}`,
		`phase ${incident.observedPhase}`,
		`opened ${incident.openedAt}`,
	].join(" | ")
}

/**
 * A Quick Pick entry with its action.
 */
interface DiagnosticsQuickPickItem extends vscode.QuickPickItem {
	readonly action: string
}

/**
 * The Quick Pick entries.
 *
 * Every entry the ACT enumerates is present, and the DESTRUCTIVE
 * deletion is its own, explicitly confirmed action.
 */
function primaryEntries(incidents: readonly AutomaticIncident[]): DiagnosticsQuickPickItem[] {
	const latest = incidents.length > 0 ? incidents[incidents.length - 1] : undefined
	return [
		{
			label: "$(pulse) Latest retained incident",
			description: latest ? incidentSummary(latest) : "no incident is retained",
			detail: "The most recent incident that was captured and retained on this machine.",
			action: "latest",
		},
		{
			label: "$(list-unordered) Browse retained incidents",
			description: `${incidents.length} retained`,
			detail: "Pick a specific retained incident to export, reveal or copy.",
			action: "browse",
		},
		{
			label: "$(export) Export selected incident",
			description: "Write the canonical diagnostic ZIP.",
			detail: "The export is the canonical incident artifact. It is written only where you choose.",
			action: "export",
		},
		{
			label: "$(folder-opened) Reveal incident location",
			description: "Open the incident's folder on disk.",
			detail: "The retained incident is a local artifact under the extension's storage.",
			action: "reveal",
		},
		{
			label: "$(copy) Copy privacy-safe incident summary",
			description: "Copy a summary with no content and no command output.",
			detail: "The copied summary is the same privacy-safe projection the export carries.",
			action: "copy",
		},
		{
			label: "$(search) Inspect evidence availability",
			description: "See which diagnostic sources are armed and which produced records.",
			detail: "Availability and identity scope are reported per source, never inferred.",
			action: "evidence",
		},
		{
			label: "$(pulse) Specialized traces",
			description: "Open the developer trace dumps.",
			detail: "The legacy trace dump commands remain available programmatically.",
			action: "traces",
		},
		{
			label: "$(settings-gear) Activation settings",
			description: "Toggle the diagnostic capture depth.",
			detail: "The minimal capture is always armed; this only raises the depth.",
			action: "settings",
		},
		{
			label: "$(history) Inspect historical admission audit",
			description: "Passive readout of a host POLICY decision observation from a local v2-capture artifact.",
			detail: "Operator-selected local diagnostic only. Reports the composed host policy decision observation, NOT a runtime admission decision. Read-only; performs no action.",
			action: "audit",
		},
		{
			label: "$(trash) Delete retained incidents",
			description: "Remove every retained incident from memory and from disk.",
			detail: "This is a SEPARATE destructive action and it always asks for confirmation.",
			action: "delete",
		},
	]
}

/**
 * The action of ONE retained incident.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6):
 * selecting an incident exposes its actions IMMEDIATELY. The operator
 * does NOT have to reopen the whole diagnostics menu to act on the
 * incident it just selected.
 */
interface IncidentActionItem extends vscode.QuickPickItem {
	readonly incidentAction: "export" | "reveal" | "inspect" | "copy"
}

/**
 * The actions of one incident.
 */
function incidentActions(incident: AutomaticIncident, retainedOnDisk: boolean): IncidentActionItem[] {
	const location = retainedOnDisk ? "retained on disk" : "retained in memory only (no durable artifact)"
	return [
		{
			label: "$(export) Export this incident",
			description: incidentSummary(incident),
			detail: "Write the canonical diagnostic ZIP for THIS incident.",
			incidentAction: "export",
		},
		{
			label: "$(folder-opened) Reveal its retained location",
			description: location,
			detail: retainedOnDisk
				? "Open the incident's own folder in the extension's storage."
				: "This capture was never persisted, so it has no folder on disk.",
			incidentAction: "reveal",
		},
		{
			label: "$(search) Inspect its retained evidence",
			description: "The evidence that was captured with this incident.",
			detail: "Availability, identity scope and the source coverage of the retained evidence.",
			incidentAction: "inspect",
		},
		{
			label: "$(copy) Copy its privacy-safe summary",
			description: "A summary with no content and no command output.",
			detail: "The copied summary is the same privacy-safe projection the export carries.",
			incidentAction: "copy",
		},
	]
}

/**
 * The incident ids that are RETAINED ON DISK.
 *
 * A capture that was never persisted has no durable artifact, and the
 * operator is told so rather than being offered a location that does
 * not exist.
 */
async function retainedOnDiskIds(context: OpenDiagnosticsContext): Promise<Set<string>> {
	try {
		const { index } = await readAutomaticIncidentIndex(context)
		return new Set(index.entries.map((entry) => entry.incidentId))
	} catch {
		return new Set<string>()
	}
}

/**
 * Pick one retained incident, by its IDENTITY.
 */
async function pickIncident(
	incidents: readonly AutomaticIncident[],
	retainedOnDisk: ReadonlySet<string>,
): Promise<AutomaticIncident | undefined> {
	if (incidents.length === 0) {
		void vscode.window.showInformationMessage("ClineMM: no incident is retained.")
		return undefined
	}
	if (incidents.length === 1) {
		return incidents[0]
	}
	const items = incidents.map((incident) => ({
		label: incident.incidentId,
		description: incidentSummary(incident),
		detail: retainedOnDisk.has(incident.incidentId) ? "retained on disk" : "retained in memory only (no durable artifact)",
		incident,
	}))
	const picked = await vscode.window.showQuickPick(items, { placeHolder: "Select a retained incident" })
	return picked?.incident
}

/**
 * Export one incident through the canonical export path.
 */
async function exportIncident(
	context: OpenDiagnosticsContext,
	buildIdentity: BuildIdentityProvider,
	incident: AutomaticIncident,
): Promise<void> {
	const subject = subjectOf(incident)
	const prepared = await prepareAutomaticIncidentExport({
		context,
		activeTaskId: subject.taskId,
		requestedIncidentId: incident.incidentId,
		buildIdentity: (await buildIdentity()) as never,
	})
	if (!prepared.ok || !prepared.bundle) {
		void vscode.window.showErrorMessage(`ClineMM: ${prepared.error ?? "the incident could not be exported."}`)
		return
	}
	const destination = await vscode.window.showSaveDialog({
		title: "Save the ClineMM incident report",
		filters: { "Diagnostic ZIP": ["zip"] },
		defaultUri: vscode.Uri.file(`clinemm-incident-${incident.incidentId}.zip`),
	})
	if (!destination) {
		return
	}
	const written = await writeAutomaticIncidentExport(prepared.bundle, destination.fsPath)
	if (!written.ok) {
		void vscode.window.showErrorMessage(`ClineMM: ${written.error ?? "the incident report could not be written."}`)
		return
	}
	void vscode.window.showInformationMessage(`ClineMM: incident report saved → ${destination.fsPath}`)
}

/**
 * Show the evidence availability of one incident.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W2):
 * the inspection reads the SAME RETAINED evidence the canonical export
 * reads.
 */
async function showEvidenceAvailability(incident: AutomaticIncident): Promise<void> {
	const twlCapture =
		incident.twlAllocation !== undefined
			? { evidence: incident.twlAllocation }
			: incident.twlAllocationAbsence !== undefined
				? { absence: incident.twlAllocationAbsence }
				: undefined
	const inventory = collectEvidenceInventory(subjectOf(incident), incident.sealedEvidence, twlCapture)
	const lines = inventory.entries.map(
		(e) =>
			`${e.sourceId}: ${e.availability} (${e.identityScope}) selected=${e.selectedRecordCount} excluded=${e.excludedRecordCount}${
				e.reason ? ` - ${e.reason}` : ""
			}`,
	)
	const document = await vscode.workspace.openTextDocument({
		content: `ClineMM evidence availability\n\n${lines.join("\n")}\n`,
		language: "plaintext",
	})
	await vscode.window.showTextDocument(document)
}

/**
 * A legacy trace command the operator can invoke.
 *
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W6):
 * these are the EXISTING registered ExtensionRegistryInfo.commands. The submenu INVOKES
 * them; it does not merely tell the operator that they exist.
 */
interface TraceCommandItem extends vscode.QuickPickItem {
	readonly command: string
}

/**
 * The specialized traces.
 */
function traceCommands(): TraceCommandItem[] {
	return [
		{
			label: "$(pulse) Turn-state writer provenance",
			description: "The turn-state writer provenance ring.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpTurnStateWriterProvenanceDiagnostic,
		},
		{
			label: "$(pulse) Completion incident bundle",
			description: "The completion incident flight recorder.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpCompletionIncidentBundle,
		},
		{
			label: "$(pulse) BCB observation unavailable capture",
			description: "The BCB observation-unavailable capture ring.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpBcbObservationUnavailableCapture,
		},
		{
			label: "$(pulse) Model behavior trace",
			description: "The model behavior trace.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpModelBehaviorTrace,
		},
		{
			label: "$(pulse) Task-header selector input",
			description: "The task-header selector input capture.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpTaskHeaderSelectorInputDiagnostic,
		},
		{
			label: "$(pulse) Background owner correlation",
			description: "The background owner correlation ring.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpBackgroundOwnerCorrelation,
		},
		{
			label: "$(pulse) Background job liveness authority",
			description: "The background job liveness authority ring.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpBackgroundJobLivenessAuthority,
		},
		{
			label: "$(pulse) Continuation cardinality authority",
			description: "The continuation cardinality authority ring.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpContinuationCardinalityAuthority,
		},
		{
			label: "$(pulse) Host ownership diagnostic",
			description: "The host ownership facts.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpHostOwnershipDiagnostic,
		},
		{
			label: "$(pulse) Post-terminal authority diagnostic",
			description: "The post-terminal authority diagnostic.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpPostTerminalAuthorityDiagnostic,
		},
		// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W1):
		// the REMAINING non-destructive trace dumps.
		//
		// These legacy dump commands were registered and implemented but
		// were reachable ONLY programmatically: they were not in the
		// submenu, so the operator could not reach them from the
		// diagnostics menu at all.
		//
		// Only the NON-DESTRUCTIVE dumps are exposed. The one remaining
		// destructive command - `ClearTaskHeaderSelectorInputDiagnostic`,
		// which TRUNCATES that collector's file - is deliberately NOT
		// exposed here: it is not a dump, and the diagnostics menu never
		// offers a destructive action under "traces".
		{
			label: "$(pulse) RoundC latency trace",
			description: "The RoundC latency trace.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpRoundcLatencyTrace,
		},
		{
			label: "$(pulse) W-carrier trace",
			description: "The W-carrier trace diagnostic.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpWCarrierTrace,
		},
		{
			label: "$(pulse) Elm authority counters",
			description: "The completion authority Elm counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpCompletionAuthorityElmAuthority,
		},
		{
			label: "$(pulse) Continuation delivery counters",
			description: "The completion continuation delivery counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpCompletionContinuationDelivery,
		},
		{
			label: "$(pulse) Continuation upstream counters",
			description: "The completion continuation upstream counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpCompletionContinuationUpstream,
		},
		{
			label: "$(pulse) Extension host hotloop diagnostic",
			description: "The extension host hotloop counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpExtensionHostHotloopDiagnostic,
		},
		{
			label: "$(pulse) Cancel liveness diagnostic",
			description: "The cancel liveness counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpCancelLivenessDiagnostic,
		},
		{
			label: "$(pulse) Lifecycle clear snapshot",
			description: "The lifecycle clear counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpLifecycleClear,
		},
		{
			label: "$(pulse) MYC prime live diagnostic",
			description: "The MYC prime live counters.",
			detail: "Invokes the existing legacy dump command.",
			command: ExtensionRegistryInfo.commands.DumpMycPrimeLiveDiagnostic,
		},
	]
}

/**
 * An activation toggle the operator can flip.
 */
interface ActivationItem extends vscode.QuickPickItem {
	readonly command: string
}

/**
 * The activation settings.
 *
 * The EFFECTIVE activation status is reported per entry, so the
 * operator sees what is armed NOW before flipping anything. The
 * existing activation precedence is untouched: the base capture is
 * always armed, and Host Ownership and Post-Terminal Authority stay
 * OPT-IN for this correction.
 */
function activationSettings(): ActivationItem[] {
	return [
		{
			label: "$(settings-gear) Detailed local diagnostics",
			description: `capture depth: ${getAutomaticIncidentCaptureMode()}`,
			detail: "The minimal capture is always armed. This raises the retained depth.",
			command: ExtensionRegistryInfo.commands.ToggleDetailedLocalDiagnostics,
		},
		{
			label: "$(settings-gear) Turn-state writer provenance",
			description: `armed: ${isTurnStateWriterProvenanceDiagnosticEnabled() ? "yes" : "no"}`,
			detail: "Flips the existing turn-state writer provenance collector.",
			command: ExtensionRegistryInfo.commands.ToggleTurnStateWriterProvenanceDiagnostic,
		},
		{
			label: "$(settings-gear) BCB observation unavailable capture",
			description: `armed: ${isBcbObservationUnavailableCaptureEnabled() ? "yes" : "no"}`,
			detail: "Flips the existing BCB observation-unavailable collector.",
			command: ExtensionRegistryInfo.commands.ToggleBcbObservationUnavailableCapture,
		},
		{
			label: "$(settings-gear) Model behavior trace",
			description: `armed: ${isModelBehaviorTraceEnabled() ? "yes" : "no"}`,
			detail: "Flips the existing model behavior trace collector.",
			command: ExtensionRegistryInfo.commands.ToggleModelBehaviorTrace,
		},
		{
			label: "$(settings-gear) Host ownership diagnostic",
			description: `armed: ${isHostOwnershipDiagnosticEnabled() ? "yes" : "no"}`,
			detail: "OPT-IN collector. Flips the existing host ownership collector.",
			command: ExtensionRegistryInfo.commands.ToggleHostOwnershipDiagnostic,
		},
		{
			label: "$(settings-gear) Post-terminal authority diagnostic",
			description: `armed: ${isPostTerminalAuthorityDiagnosticEnabled("extension") ? "yes" : "no"}`,
			detail: "OPT-IN collector. Flips the existing post-terminal authority collector.",
			command: ExtensionRegistryInfo.commands.TogglePostTerminalAuthorityDiagnostic,
		},
	]
}

/**
 * Open a submenu and invoke the command the operator picked.
 */
async function runCommandSubmenu<T extends vscode.QuickPickItem>(
	items: readonly T[],
	placeHolder: string,
	commandOf: (item: T) => string,
): Promise<void> {
	const picked = await vscode.window.showQuickPick(items, { placeHolder })
	if (!picked) {
		return
	}
	await vscode.commands.executeCommand(commandOf(picked))
}

/**
 * Act on ONE incident.
 *
 * The actions are offered immediately after the selection, so the
 * operator never has to reopen the diagnostics menu to act on the
 * incident they just picked.
 */
async function runIncidentAction(
	context: OpenDiagnosticsContext,
	buildIdentity: BuildIdentityProvider,
	incident: AutomaticIncident,
	retainedOnDisk: boolean,
): Promise<void> {
	const picked = await vscode.window.showQuickPick(incidentActions(incident, retainedOnDisk), {
		placeHolder: `Actions for incident ${incident.incidentId}`,
	})
	if (!picked) {
		return
	}
	switch (picked.incidentAction) {
		case "export":
			await exportIncident(context, buildIdentity, incident)
			return
		case "reveal":
			if (!retainedOnDisk) {
				void vscode.window.showInformationMessage(
					`ClineMM: incident ${incident.incidentId} was never persisted, so it has no retained location on disk.`,
				)
				return
			}
			await vscode.env.openExternal(vscode.Uri.file(automaticIncidentDirectory(context, incident.incidentId)))
			return
		case "inspect":
			await showEvidenceAvailability(incident)
			return
		case "copy":
			await vscode.env.clipboard.writeText(incidentSummary(incident))
			void vscode.window.showInformationMessage("ClineMM: the privacy-safe incident summary was copied.")
			return
	}
}

/** The bounded number of request-scope correlation identities offered at once. */
const HAA02P2_MAX_LISTED_IDENTITIES = 50

/**
 * ACT-CLINEMM-HAA-02-P2-C1 (D2) — truthful truncation disclosure.
 *
 * The identity list offered to the operator is capped at
 * `HAA02P2_MAX_LISTED_IDENTITIES` so the single Quick Pick stays usable. When
 * the selected artifact carries MORE distinct identities than the cap, the
 * operator is told so in the existing placeholder instead of being shown a
 * silently shortened list. No pagination, search or second UI route is added.
 */
function haa02p2ScopePlaceholder(totalIdentityCount: number): string {
	const base = "Select ONE request-scope correlation identity to inspect (passive)"
	if (totalIdentityCount <= HAA02P2_MAX_LISTED_IDENTITIES) return base
	return `${base} — listing the first ${HAA02P2_MAX_LISTED_IDENTITIES} of ${totalIdentityCount} request-scope identities (list truncated)`
}

/**
 * ACT-CLINEMM-HAA-02-P2 — the operator-controlled, local, read-only diagnostic
 * consumer of the passive historical-admission audit reader.
 *
 * Reached ONLY by an explicit human action (this entry in the Open Diagnostics
 * quick pick, itself invoked from the command palette). It never runs from
 * model content or an imported record, it never writes, and it performs no
 * operational action (no retry / replay / resume / dispatch / continuation).
 *
 * Flow: the operator deliberately selects ONE local v2-capture diagnostic
 * artifact through the incumbent VS Code file dialog; the hardened passive
 * reader validates and bounds it; the operator then selects ONE request-scope
 * correlation identity from that selected artifact; the minimized human readout
 * is shown in a GENERATED untitled text document.
 *
 * ACT-CLINEMM-HAA-02-P2-C1 (D1) — accurate presentation terminology. Passive
 * inspection never modifies the selected source artifact: the reader opens it
 * read-only and performs no write. The readout, however, is an UNTITLED text
 * document created from generated text — it is a copy the operator may edit,
 * NOT a technically immutable or read-only editor. No virtual-document
 * subsystem is introduced solely to make that copy immutable. No raw log line
 * or sensitive value is displayed, and no production artifact is exported,
 * transmitted or edited.
 */
async function inspectHistoricalAdmissionAudit(): Promise<void> {
	const selected = await vscode.window.showOpenDialog({
		canSelectMany: false,
		canSelectFiles: true,
		canSelectFolders: false,
		openLabel: "Inspect audit artifact",
		title: "Select a local v2-capture diagnostic artifact to inspect (passive; the selected artifact is not modified)",
		filters: { "v2-capture diagnostic JSONL": ["jsonl"] },
	})
	const picked = Array.isArray(selected) ? selected[0] : undefined
	if (!picked) {
		// The operator cancelled the selection: no inspection, no action.
		return
	}
	const archive = readHaa02p1AuditArchiveFromFile(picked.fsPath)
	if (archive.status !== "readable") {
		const detail =
			archive.status === "absent" ? "absent" : `${archive.status}: ${"reason" in archive ? archive.reason : "unavailable"}`
		void vscode.window.showInformationMessage(
			`ClineMM: no request-scope observation is available from the selected artifact (${detail}).`,
		)
		return
	}
	const identities = Array.from(new Set(archive.records.map((record) => record.correlationId))).sort()
	if (identities.length === 0) {
		void vscode.window.showInformationMessage(
			"ClineMM: the selected artifact carries no request-scope decision-chain records to inspect.",
		)
		return
	}
	const offered = identities.slice(0, HAA02P2_MAX_LISTED_IDENTITIES)
	const pick = await vscode.window.showQuickPick(
		offered.map((correlationId) => ({
			label: correlationId,
			description: "request-scope correlation identity",
			correlationId,
		})),
		{ placeHolder: haa02p2ScopePlaceholder(identities.length) },
	)
	if (!pick) {
		// The operator cancelled the scope selection: no inspection, no action.
		return
	}
	const observation = observeHaa02p1HistoricalAudit(archive, { correlationId: pick.correlationId })
	const document = await vscode.workspace.openTextDocument({
		content: `${formatHaa02p1ObservationForHuman(observation)}\n`,
		language: "plaintext",
	})
	await vscode.window.showTextDocument(document)
}

/**
 * Open the `ClineMM: Open Diagnostics` Quick Pick.
 */
export async function openDiagnosticsQuickPick(
	context: OpenDiagnosticsContext,
	buildIdentity: BuildIdentityProvider,
): Promise<void> {
	const incidents = await retainedIncidents(context)
	const onDisk = await retainedOnDiskIds(context)
	const picked = await vscode.window.showQuickPick<DiagnosticsQuickPickItem>(primaryEntries(incidents), {
		placeHolder: "ClineMM diagnostics",
	})
	if (!picked) {
		return
	}

	switch (picked.action) {
		case "latest": {
			// The chronologically LATEST retained incident, by identity.
			const latest = incidents[incidents.length - 1]
			if (!latest) {
				void vscode.window.showInformationMessage("ClineMM: no incident is retained.")
				return
			}
			await runIncidentAction(context, buildIdentity, latest, onDisk.has(latest.incidentId))
			return
		}
		case "browse": {
			const pickedIncident = await pickIncident(incidents, onDisk)
			if (pickedIncident) {
				await runIncidentAction(context, buildIdentity, pickedIncident, onDisk.has(pickedIncident.incidentId))
			}
			return
		}
		case "export": {
			const pickedIncident = await pickIncident(incidents, onDisk)
			if (pickedIncident) {
				await exportIncident(context, buildIdentity, pickedIncident)
			}
			return
		}
		case "reveal": {
			const pickedIncident = await pickIncident(incidents, onDisk)
			if (pickedIncident) {
				if (!onDisk.has(pickedIncident.incidentId)) {
					void vscode.window.showInformationMessage(
						`ClineMM: incident ${pickedIncident.incidentId} was never persisted, so it has no retained location on disk.`,
					)
					return
				}
				await vscode.env.openExternal(vscode.Uri.file(automaticIncidentDirectory(context, pickedIncident.incidentId)))
			}
			return
		}
		case "copy": {
			const pickedIncident = await pickIncident(incidents, onDisk)
			if (pickedIncident) {
				await vscode.env.clipboard.writeText(incidentSummary(pickedIncident))
				void vscode.window.showInformationMessage("ClineMM: the privacy-safe incident summary was copied.")
			}
			return
		}
		case "evidence": {
			const pickedIncident = await pickIncident(incidents, onDisk)
			if (pickedIncident) {
				await showEvidenceAvailability(pickedIncident)
			}
			return
		}
		case "traces": {
			await runCommandSubmenu(traceCommands(), "ClineMM specialized traces", (item) => item.command)
			return
		}
		case "settings": {
			await runCommandSubmenu(activationSettings(), "ClineMM activation settings", (item) => item.command)
			return
		}
		case "audit": {
			await inspectHistoricalAdmissionAudit()
			return
		}
		case "delete": {
			const confirmed = await vscode.window.showWarningMessage(
				"ClineMM: delete every retained incident? This removes the local artifacts and cannot be undone.",
				{ modal: true },
				"Delete",
			)
			if (confirmed !== "Delete") {
				return
			}
			// ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01-CORRECTION-01 (W5):
			// the deletion covers EVERY store.
			//
			// The pre-correction action removed only the on-disk
			// artifacts, so the manual incidents stayed reachable in
			// memory: the operator was told the evidence was deleted
			// while it was still there.
			const outcome = await deleteAllRetainedIncidents(context)
			void vscode.window.showInformationMessage(
				`ClineMM: the retained incidents were deleted (${outcome.releasedManualIncidents} manual, ${outcome.releasedAutomaticIncidents} automatic, and the durable store).`,
			)
			return
		}
	}
}
