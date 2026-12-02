/**
 * ACT-CLINEMM-FLIGHT-RECORDER-CONSOLIDATION-01 (TEL-02) — W5.3.
 *
 * The `ClineMM: Open Diagnostics` Quick Pick.
 *
 * WHAT IT EXPOSES
 * ---------------
 *
 *   - the latest retained incident,
 *   - browsing the retained incidents,
 *   - exporting a selected incident,
 *   - revealing the incident's on-disk location,
 *   - copying a privacy-safe incident summary,
 *   - inspecting the evidence availability,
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
 */

import * as vscode from "vscode"
import type { AutomaticIncident } from "@/sdk/automatic-incident-capture"
import { getAutomaticIncidents } from "@/sdk/automatic-incident-capture"
import { prepareAutomaticIncidentExport, writeAutomaticIncidentExport } from "@/sdk/automatic-incident-export-runtime"
import { automaticIncidentDirectory, deleteAllAutomaticIncidents } from "@/sdk/automatic-incident-persistence"
import { collectEvidenceInventory } from "@/sdk/incident-evidence-inventory"
import { getManualIncidents } from "@/sdk/manual-incident-capture"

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
 * The retained incidents the operator can act on.
 *
 * The MANUAL incidents come first: they are the ones the operator
 * captured deliberately.
 */
function retainedIncidents(): AutomaticIncident[] {
	return [...getManualIncidents(), ...getAutomaticIncidents()]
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
	return [
		{
			label: "$(pulse) Latest retained incident",
			description: incidents.length > 0 ? incidentSummary(incidents[incidents.length - 1]) : "no incident is retained",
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
			label: "$(trash) Delete retained incidents",
			description: "Remove every retained incident from memory and from disk.",
			detail: "This is a SEPARATE destructive action and it always asks for confirmation.",
			action: "delete",
		},
	]
}

/**
 * Pick one retained incident.
 */
async function pickIncident(incidents: readonly AutomaticIncident[]): Promise<AutomaticIncident | undefined> {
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
 */
async function showEvidenceAvailability(incident: AutomaticIncident): Promise<void> {
	const inventory = collectEvidenceInventory(subjectOf(incident))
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
 * Open the `ClineMM: Open Diagnostics` Quick Pick.
 */
export async function openDiagnosticsQuickPick(
	context: OpenDiagnosticsContext,
	buildIdentity: BuildIdentityProvider,
): Promise<void> {
	const incidents = retainedIncidents()
	const picked = await vscode.window.showQuickPick<DiagnosticsQuickPickItem>(primaryEntries(incidents), {
		placeHolder: "ClineMM diagnostics",
	})
	if (!picked) {
		return
	}

	switch (picked.action) {
		case "latest": {
			const latest = incidents[incidents.length - 1]
			if (!latest) {
				void vscode.window.showInformationMessage("ClineMM: no incident is retained.")
				return
			}
			await vscode.window.showInformationMessage(`ClineMM: ${incidentSummary(latest)}`)
			return
		}
		case "browse": {
			const pickedIncident = await pickIncident(incidents)
			if (pickedIncident) {
				await vscode.window.showInformationMessage(`ClineMM: ${incidentSummary(pickedIncident)}`)
			}
			return
		}
		case "export": {
			const pickedIncident = await pickIncident(incidents)
			if (pickedIncident) {
				await exportIncident(context, buildIdentity, pickedIncident)
			}
			return
		}
		case "reveal": {
			const pickedIncident = await pickIncident(incidents)
			if (pickedIncident) {
				await vscode.env.openExternal(vscode.Uri.file(automaticIncidentDirectory(context, pickedIncident.incidentId)))
			}
			return
		}
		case "copy": {
			const pickedIncident = await pickIncident(incidents)
			if (pickedIncident) {
				await vscode.env.clipboard.writeText(incidentSummary(pickedIncident))
				void vscode.window.showInformationMessage("ClineMM: the privacy-safe incident summary was copied.")
			}
			return
		}
		case "evidence": {
			const pickedIncident = await pickIncident(incidents)
			if (pickedIncident) {
				await showEvidenceAvailability(pickedIncident)
			}
			return
		}
		case "traces": {
			void vscode.window.showInformationMessage(
				"ClineMM: the specialized trace dumps remain available as the legacy developer commands (they are hidden from the palette, not removed).",
			)
			return
		}
		case "settings": {
			void vscode.window.showInformationMessage(
				"ClineMM: the capture depth toggle is the legacy `ClineMM: Toggle Detailed Local Diagnostics` command. It remains available programmatically.",
			)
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
			await deleteAllAutomaticIncidents(context)
			void vscode.window.showInformationMessage("ClineMM: the retained incidents were deleted.")
			return
		}
	}
}
