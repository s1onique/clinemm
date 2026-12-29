import type { EmptyRequest } from "@shared/proto/cline/common"
import type { SessionLearnEnvelopePreview } from "@shared/proto/cline/state"
import type { Controller } from ".."

/**
 * ACT-CLINEMM-ALM-01-C2 (W2):
 *
 * Webview -> host RPC: NON-AUTHORIZING preview of the currently effective
 * Learn envelope. It resolves the concrete capability through the incumbent
 * resolution inputs, mints a host-issued proposal identity bound to the live
 * session + current bound-authority generation, and returns the safe
 * operator-visible projection (scope detail, broad-read notice, containment
 * notice).
 *
 * Calling it selects NOTHING and binds NOTHING. Only a separate explicit
 * confirmation carrying `proposalId` while the session and generation are
 * still current can bind consent.
 */
export async function previewSessionLearnEnvelope(
	controller: Controller,
	_request: EmptyRequest,
): Promise<SessionLearnEnvelopePreview> {
	return controller.previewSessionLearnEnvelope()
}
