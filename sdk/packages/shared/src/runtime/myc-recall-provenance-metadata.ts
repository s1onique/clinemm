/**
 * ACT-CLINEMM-HAA-05-02-MYC-RECALL-PROVENANCE-AND-AUTHORITY-CONSERVATION-01
 * — the SHARED transport metadata key and closed source-class vocabulary for
 * the MYC recall provenance carrier.
 *
 * WHY THIS IS SHARED (ACT-CLINEMM-HAA-05-04-01)
 * ---------------------------------------------
 * HAA-05-02 minted the typed record and the transport key in the extension
 * tree (`apps/vscode/src/sdk/myc-recall-provenance.ts`). HAA-05-04 observes
 * that record at the provider-request capture boundary, which lives in
 * `@cline/llms` and cannot import the extension tree. The key and the closed
 * source-class literals are therefore defined ONCE here and re-exported by the
 * extension module, so there is ONE literal and no drift-prone duplicate.
 *
 * The literal value is UNCHANGED from HAA-05-02: the key still rides the
 * EXISTING request-metadata bag (a transport-side correlation channel, never
 * a provider payload field).
 */

/**
 * The metadata key carrying the recall provenance from the first-request
 * contribution to the request observation. DISTINCT from the AG-04
 * instruction-composition key: recalled data is never reported as an
 * operator instruction document.
 */
export const MYC_RECALL_PROVENANCE_METADATA_KEY =
	"__clineMycRecallProvenance" as const;

/** The closed source class of recalled background data. */
export const MYC_RECALL_SOURCE_CLASS = "recalled_background_data" as const;
export type MycRecallSourceClass = typeof MYC_RECALL_SOURCE_CLASS;

/** Recalled background data is never an authorization input. */
export const MYC_RECALL_AUTHORIZATION = "none" as const;
export type MycRecallAuthorization = typeof MYC_RECALL_AUTHORIZATION;

/**
 * The representation class of the injected recall on the model-facing side.
 *
 * A provider requires a user-role envelope for this contribution, so the
 * host states the classification HONESTLY on the host side and makes the
 * data-only semantics explicit in the envelope itself. This is a
 * classification, not an enforcement mechanism.
 */
export const MYC_RECALL_REPRESENTATION_CLASS =
	"synthetic_user_message_envelope" as const;
export type MycRecallRepresentationClass =
	typeof MYC_RECALL_REPRESENTATION_CLASS;
