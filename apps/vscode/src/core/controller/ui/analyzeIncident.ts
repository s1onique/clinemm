import type { EmptyRequest } from "@shared/proto/cline/common"
import { AnalyzeIncidentResponse } from "@shared/proto/cline/ui"
import { runOperatorIncidentAnalysis } from "@/hosts/vscode/incident-profiler-operator-action"
import type { Controller } from "../index"

/**
 * ACT-CLINEMM-TDP-04-UI — the webview -> extension-host entry point for the
 * operator "Analyze Incident…" action.
 *
 * The request carries the OPERATOR INTENT ONLY (`EmptyRequest`): the webview
 * sends NO filesystem path, no ordinal and no content. The extension host owns
 * the native single-file Open dialog, the bounded local read, the explicit
 * record selection, the qualified TDP-04 profiler and the editor document for
 * the report.
 *
 * The response is a small TYPED status with a FINITE SAFE reason code — never
 * a path, never archive bytes, never report content. Nothing is uploaded and
 * no model/provider is called.
 */
export async function analyzeIncident(_controller: Controller, _request: EmptyRequest): Promise<AnalyzeIncidentResponse> {
	const outcome = await runOperatorIncidentAnalysis()
	return AnalyzeIncidentResponse.create({
		status: outcome.status,
		reason: outcome.reason ?? "",
	})
}
