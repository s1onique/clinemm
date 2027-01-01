/**
 * ACT-CLINEMM-CQ-06-C3-C2 — the ONE narrow shared typed COMPOSED-PROOF family
 * dispatch for the incumbent composed CQ transport.
 *
 * Exactly TWO known families are dispatched, keyed by the REGISTERED BINDING
 * DISCRIMINATOR:
 *
 *   - `espc-composed-proof-receipt` (ESPC-02) — the incumbent family;
 *   - `sdt05-composed-proof-receipt` (SDT-05) — the second composed family.
 *
 * Family semantic validators stay DISTINCT and authoritative: this module only
 * dispatches to each family's own imported typed parser. Every canonical
 * immutable identity (subject, declared scope, schema, schema version, ordered
 * phase roster, derived final phase, whole-file required inputs, fixed
 * entrypoint, receipt filename) is IMPORTED from that family's working module —
 * there is no second roster, no copied input list, no parallel registry, no
 * dynamic parser selected from receipt content.
 *
 * DEVELOPMENT-ONLY, READ-ONLY. No mutation, no scheduler, no runtime dependency.
 */

import {
	ESPC02_AUTHORIZED_HISTORICAL_READ_CONTEXTS,
	ESPC02_COMPOSED_PHASE_ROSTER,
	ESPC02_COMPOSED_RECEIPT_FILENAME,
	ESPC02_COMPOSED_RECEIPT_SCHEMA,
	ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ESPC02_COMPOSED_SCOPE,
	ESPC02_COMPOSED_SOURCE_INPUTS,
	ESPC02_COMPOSED_SUBJECT_ID,
	ESPC02_EVIDENCE_ROOT,
	ESPC02_EXECUTION_OWNER_ACT_ID,
	ESPC02_FINAL_PHASE_ID,
} from "../verification/espc02.composed.campaign.ts";
import {
	IWAD01_COMPOSED_BINDING_KIND,
	IWAD01_COMPOSED_PHASE_ROSTER,
	IWAD01_COMPOSED_RECEIPT_SCHEMA,
	IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IWAD01_COMPOSED_SCOPE,
	IWAD01_COMPOSED_SOURCE_INPUTS,
	IWAD01_COMPOSED_SUBJECT_ID,
	IWAD01_FINAL_PHASE_ID,
	IWAD01_TRANSPORT_EVIDENCE_ROOT,
	IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/iwad01.composed.campaign.ts";
import {
	resolveSdt02HistoricalRosterPaths,
	SDT02_AUTHORIZED_HISTORICAL_READ_CONTEXTS,
	SDT02_COMPOSED_BINDING_KIND,
	SDT02_COMPOSED_PHASE_ROSTER,
	SDT02_COMPOSED_RECEIPT_FILENAME,
	SDT02_COMPOSED_RECEIPT_SCHEMA,
	SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT02_COMPOSED_SCOPE,
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_COMPOSED_SUBJECT_ID,
	SDT02_FINAL_PHASE_ID,
	SDT02_TRANSPORT_EVIDENCE_ROOT,
	SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/sdt02.composed.campaign.ts";
import {
	resolveSdt05HistoricalRosterPaths,
	SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS,
	SDT05_COMPOSED_PHASE_ROSTER,
	SDT05_COMPOSED_RECEIPT_FILENAME,
	SDT05_COMPOSED_RECEIPT_SCHEMA,
	SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	SDT05_COMPOSED_SCOPE,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_COMPOSED_SUBJECT_ID,
	SDT05_FINAL_PHASE_ID,
	SDT05_TRANSPORT_EVIDENCE_ROOT,
	SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
} from "../verification/sdt05.composed.campaign.ts";
import {
	TWL_TL01_COMPOSED_EVIDENCE_ROOT as TWL_TL01_COMPOSED_EVIDENCE_ROOT_CONFINED,
	TWL_TL01_COMPOSED_PHASE_ROSTER,
	TWL_TL01_COMPOSED_RECEIPT_FILENAME,
	TWL_TL01_COMPOSED_RECEIPT_SCHEMA,
	TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TWL_TL01_COMPOSED_SCOPE,
	TWL_TL01_COMPOSED_SOURCE_INPUTS,
	TWL_TL01_COMPOSED_SUBJECT_ID,
	TWL_TL01_EXECUTION_OWNER_ACT_ID,
	TWL_TL01_FINAL_PHASE_ID,
} from "../verification/twl-tl01.composed.campaign.ts";
import {
	IEBC01_C9_COMPOSED_EVIDENCE_ROOT as IEBC01_C9_COMPOSED_EVIDENCE_ROOT_CONFINED,
	IEBC01_C9_COMPOSED_ENTRYPOINT,
	IEBC01_C9_COMPOSED_PHASE_ROSTER,
	IEBC01_C9_COMPOSED_RECEIPT_FILENAME,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	IEBC01_C9_COMPOSED_SCOPE,
	IEBC01_C9_COMPOSED_SOURCE_INPUTS,
	IEBC01_C9_COMPOSED_SUBJECT_ID,
	IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	IEBC01_C9_FINAL_PHASE_ID,
} from "../verification/iebc01c9c1.composed.campaign.ts";
import { IEBC01_C9_AUTHORIZED_HISTORICAL_READ_CONTEXTS } from "../verification/iebc01c9c1.composed.roster.ts";
import {
	ESPC02_COMPOSED_BINDING_KIND,
	parseEspcComposedReceipt,
} from "./espc02.composed.receipt.ts";
import {
	IWAD01_RECEIPT_BINDING_KIND,
	parseIwad01ComposedReceipt,
} from "./iwad01.composed.receipt.ts";
import { parseSdt02ComposedReceipt } from "./sdt02.composed.receipt.ts";
import {
	CTX01C2_COMPOSED_BINDING_KIND,
	parseCtx01c2ComposedReceipt,
} from "./ctx01c2.composed.receipt.ts";
import {
	ALM05_RECEIPT_BINDING_KIND,
	parseAlm05ComposedReceipt,
} from "./alm05.composed.receipt.ts";
import {
	OPD03_C8_COMPOSED_BINDING_KIND,
	parseOpd03C8ComposedReceipt,
} from "./opd03c8.composed.receipt.ts";
import {
	OPD03_C8_COMPOSED_ENTRYPOINT,
	OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	OPD03_C8_COMPOSED_PHASE_ROSTER,
	OPD03_C8_COMPOSED_RECEIPT_FILENAME,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
	OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD03_C8_COMPOSED_SCOPE,
	OPD03_C8_COMPOSED_SUBJECT_ID,
	OPD03_C8_EXECUTION_OWNER_ACT_ID,
	OPD03_C8_FINAL_PHASE_ID,
	OPD03_C8_REQUIRED_INPUTS,
} from "../verification/opd03c8.composed.roster.ts";
import {
	ALM05_COMPOSED_EVIDENCE_ROOT,
	ALM05_COMPOSED_PHASE_ROSTER,
	ALM05_COMPOSED_RECEIPT_FILENAME,
	ALM05_COMPOSED_RECEIPT_SCHEMA,
	ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	ALM05_COMPOSED_SCOPE,
	ALM05_COMPOSED_SOURCE_INPUTS,
	ALM05_COMPOSED_SUBJECT_ID,
	ALM05_EXECUTION_OWNER_ACT_ID,
	ALM05_FINAL_PHASE_ID,
} from "../verification/alm05.composed.campaign.ts";
import {
	CTX01C2_AUTHORIZED_HISTORICAL_READ_CONTEXTS,
	CTX01C2_COMPOSED_EVIDENCE_ROOT,
	CTX01C2_COMPOSED_PHASE_ROSTER,
	CTX01C2_COMPOSED_RECEIPT_FILENAME,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	CTX01C2_COMPOSED_SCOPE,
	CTX01C2_COMPOSED_SOURCE_INPUTS,
	CTX01C2_COMPOSED_SUBJECT_ID,
	CTX01C2_EXECUTION_OWNER_ACT_ID,
	CTX01C2_FINAL_PHASE_ID,
} from "../verification/ctx01c2.composed.campaign.ts";
import {
	parseSdt05ComposedReceipt,
	SDT05_COMPOSED_BINDING_KIND,
} from "./sdt05.composed.receipt.ts";
import {
	parseTwlTl01ComposedReceipt,
	TWL_TL01_COMPOSED_BINDING_KIND,
} from "./twl-tl01.composed.receipt.ts";
import {
	IEBC01_C9_COMPOSED_BINDING_KIND,
	parseIebc01C9ComposedReceipt,
} from "./iebc01c9c1.composed.receipt.ts";
import {
	TDI01_C3_COMPOSED_BINDING_KIND,
	parseTdi01C3ComposedReceipt,
} from "./tdi01c3.composed.receipt.ts";
import {
	TDI01_C3_COMPOSED_ENTRYPOINT,
	TDI01_C3_COMPOSED_EVIDENCE_ROOT,
	TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
	TDI01_C3_COMPOSED_PHASE_ROSTER,
	TDI01_C3_COMPOSED_RECEIPT_FILENAME,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
	TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
	TDI01_C3_COMPOSED_SCOPE,
	TDI01_C3_COMPOSED_SOURCE_INPUTS,
	TDI01_C3_COMPOSED_SUBJECT_ID,
	TDI01_C3_FINAL_PHASE_ID,
} from "../verification/tdi01c3.composed.roster.ts";
import {
	OPD02_C10_COMPOSED_PHASE_ROSTER,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
	OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
	OPD02_C10_COMPOSED_SCOPE,
	OPD02_C10_COMPOSED_SOURCE_INPUTS,
	OPD02_C10_COMPOSED_SUBJECT_ID,
	OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
	OPD02_C10_COMPOSED_EVIDENCE_ROOT,
	OPD02_C10_COMPOSED_ENTRYPOINT,
	OPD02_C10_COMPOSED_RECEIPT_FILENAME,
	OPD02_C10_FINAL_PHASE_ID,
} from "../verification/opd02c10.composed.roster.ts";
import {
	OPD02_C10_COMPOSED_BINDING_KIND,
	parseOpd02C10ComposedReceipt,
} from "./opd02c10.composed.receipt.ts";

/** Evidence view shared by both composed families (identical shape). */
export interface ComposedProofEvidenceView {
	readText(relPath: string): string | null;
	sha256(relPath: string): string | null;
}

/** Independent Git-object provenance shared by both composed families. */
export interface ComposedProofProvenance {
	resolveTree(commit: string): string | null;
	readBlobSha256(commit: string, path: string): string | null;
	readBlobText(commit: string, path: string): string | null;
}

export interface ComposedProofReason {
	readonly code: string;
	readonly detail?: string;
}

export interface ComposedProofParseOptions {
	readonly evidence: ComposedProofEvidenceView;
	readonly provenance: ComposedProofProvenance;
	/** Exact execution-owner ACT the fresh invocation must record. */
	readonly expectedExecutionOwnerAct: string;
	readonly expectedExecutionSubject: {
		readonly commit: string;
		readonly tree: string;
	} | null;
	/** Exact ACT-owned evidence root the recorded invocation root is confined to. */
	readonly confinedEvidenceRoot: string;
	/**
	 * ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — the EXACT historical source-input roster an
	 * already-accepted baseline was originally qualified over. Supplied ONLY from
	 * a resolved, authorized historical committed read context (never from the
	 * receipt, argv/env or a matching root). Absent on every fresh candidate
	 * preparation and every fresh post-acceptance validation, which use the full
	 * CURRENT roster.
	 */
	readonly historicalRequiredInputPaths?: readonly string[];
}

/**
 * Typed parse outcome: the incumbent `ParsedBaseline` fields (the status
 * authority's only baseline surface) plus the recorded invocation root that the
 * ACT-ownership custody check needs.
 */
export interface ComposedProofParseOutcome {
	readonly parseError: string | null;
	readonly acceptanceValid: boolean;
	readonly acceptanceReasons: readonly ComposedProofReason[];
	readonly recordedInputs: Readonly<Record<string, string>>;
	readonly recordedTools: Readonly<Record<string, string>>;
	readonly recordedPinnedEnv: Readonly<Record<string, string>>;
	readonly recordedSchemaVersion: string | null;
	readonly recordedToolPath: string | null;
	readonly scopeExclusions: readonly string[];
	readonly invocationRoot: string | null;
}

/** Minimal binding view the closure check reads (either composed binding kind). */
export interface ComposedProofBindingView {
	readonly kind: string;
	readonly subjectId: string;
	readonly qualificationScope: string;
	readonly schema: string;
	readonly schemaVersion: string;
	readonly requiredPhases: readonly string[];
	readonly finalPhaseId: string;
	readonly requiredScopes: readonly string[];
	readonly requiredInputs: readonly {
		readonly path: string;
		readonly role: string;
	}[];
	readonly executionOwnerAct: string;
	/** Present only on a family whose binding carries a confined ACT-owned root. */
	readonly confinedEvidenceRoot?: string;
}

export interface ComposedProofRegistrationView {
	readonly subjectId: string;
	readonly kind: string;
	readonly declaredScope: string | null;
}

/**
 * ACT-CLINEMM-CQ-06-C3-C2-C1 — the committed accepted-index selection the status
 * authority is about to VALIDATE. Only trusted committed metadata is passed: the
 * acceptance identity, the selected receipt path and the bound execution
 * subject. The receipt's own asserted owner/root is never an input here.
 */
export interface ComposedAcceptedReadContextSelection {
	readonly acceptanceId: string | null;
	readonly receiptPath: string | null;
	readonly qualifiedSubjectCommit: string | null;
	readonly qualifiedSubjectTree: string | null;
}

/** Exact READ context (owner + confined root) an accepted receipt is read under. */
export interface ComposedAcceptedReadContext {
	readonly executionOwnerAct: string;
	readonly confinedEvidenceRoot: string;
}

export type ComposedAcceptedReadContextResolution =
	| { readonly ok: true; readonly context: ComposedAcceptedReadContext }
	| { readonly ok: false; readonly reason: ComposedProofReason };

export interface ComposedProofFamilyAdapter {
	readonly bindingKind: string;
	readonly subjectId: string;
	readonly scope: string;
	readonly schema: string;
	readonly schemaVersion: string;
	readonly phaseRoster: readonly string[];
	readonly finalPhaseId: string;
	readonly requiredPhaseScopes: readonly string[];
	readonly requiredInputs: readonly {
		readonly path: string;
		readonly role: string;
	}[];
	readonly entrypoint: string;
	readonly receiptFilename: string;
	/** Narrow typed reason code emitted when no accepted index entry exists. */
	readonly notIndexedReasonCode: string;
	/** Prefix of the invocation-root custody reason codes for this family. */
	readonly custodyCodePrefix: string;
	/** Exact execution-owner ACT the family's binding must declare. */
	readonly executionOwnerAct: string;
	/** Exact confined ACT-owned root the binding must declare (null: no field). */
	readonly confinedEvidenceRoot: string | null;
	/**
	 * Resolve the exact READ context for an accepted-index selection. Present on
	 * a family whose accepted baselines can outlive a re-bound fresh execution
	 * identity: the incumbent acceptance is read under its EXACT previously
	 * authorized owner/root tuple; everything else uses the fresh context.
	 */
	readonly resolveAcceptedReadContext?: (
		selection: ComposedAcceptedReadContextSelection,
	) => ComposedAcceptedReadContextResolution;
	parseReceipt(
		text: string,
		options: ComposedProofParseOptions,
	): ComposedProofParseOutcome;
}

const ESPC02_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: ESPC02_COMPOSED_BINDING_KIND,
	subjectId: ESPC02_COMPOSED_SUBJECT_ID,
	scope: ESPC02_COMPOSED_SCOPE,
	schema: ESPC02_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: ESPC02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: ESPC02_COMPOSED_PHASE_ROSTER,
	finalPhaseId: ESPC02_FINAL_PHASE_ID,
	requiredPhaseScopes: [...ESPC02_COMPOSED_PHASE_ROSTER, ESPC02_FINAL_PHASE_ID],
	requiredInputs: ESPC02_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint:
		"tools/formal-verification/verification/espc02.composed.campaign.ts",
	receiptFilename: ESPC02_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "ESPC_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "ESPC",
	executionOwnerAct: ESPC02_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: null,
	// ACT-CLINEMM-ESPC-03-C1-C14-C2 — the exact-tuple historical READ context.
	//
	// Rebinding the fresh ESPC execution owner must not reinterpret the
	// incumbent ACCEPTED C14 baseline under the NEW write identity. An accepted
	// selection whose acceptance id names a previously authorized tuple is read
	// ONLY under that exact tuple (its accepting act + that act's own confined
	// evidence root + the exact bound execution commit/tree). A mismatched or
	// mixed context refuses; it never falls back to the fresh identity, and it
	// never widens to admit an arbitrary receipt. A read context is READ
	// authority only — it never authorizes a fresh write.
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "ESPC_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		const historical = ESPC02_AUTHORIZED_HISTORICAL_READ_CONTEXTS.filter(
			(ctx) => ctx.acceptanceId === acceptanceId,
		);
		if (historical.length > 0) {
			const exact = historical.filter(
				(ctx) =>
					confinedTo(ctx.evidenceRoot) &&
					selection.qualifiedSubjectCommit === ctx.qualifiedSubjectCommit &&
					selection.qualifiedSubjectTree === ctx.qualifiedSubjectTree,
			);
			if (exact.length !== 1) {
				return {
					ok: false,
					reason: {
						code:
							exact.length === 0
								? "ESPC_ACCEPTED_READ_CONTEXT_UNRESOLVED"
								: "ESPC_ACCEPTED_READ_CONTEXT_AMBIGUOUS",
						detail: acceptanceId,
					},
				};
			}
			const ctx = exact[0]!;
			return {
				ok: true,
				context: {
					executionOwnerAct: ctx.executionOwnerAct,
					confinedEvidenceRoot: ctx.evidenceRoot,
				},
			};
		}
		// Fresh acceptance: the receipt must live strictly inside THIS act's own
		// admitted root; the fresh context is the only identity it can be read as.
		if (!confinedTo(ESPC02_EVIDENCE_ROOT)) {
			return {
				ok: false,
				reason: {
					code: "ESPC_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: ESPC02_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: ESPC02_EVIDENCE_ROOT,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseEspcComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: parsed.recordedSchemaVersion,
			recordedToolPath: parsed.recordedToolPath,
			scopeExclusions: parsed.scopeExclusions,
			invocationRoot: parsed.invocationRoot,
		};
	},
};

const SDT05_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: SDT05_COMPOSED_BINDING_KIND,
	subjectId: SDT05_COMPOSED_SUBJECT_ID,
	scope: SDT05_COMPOSED_SCOPE,
	schema: SDT05_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: SDT05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: SDT05_COMPOSED_PHASE_ROSTER,
	finalPhaseId: SDT05_FINAL_PHASE_ID,
	requiredPhaseScopes: [...SDT05_COMPOSED_PHASE_ROSTER, SDT05_FINAL_PHASE_ID],
	requiredInputs: SDT05_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint:
		"tools/formal-verification/verification/sdt05.composed.campaign.ts",
	receiptFilename: SDT05_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "SDT05_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "SDT05",
	executionOwnerAct: SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: SDT05_TRANSPORT_EVIDENCE_ROOT,
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		const historical = SDT05_AUTHORIZED_HISTORICAL_READ_CONTEXTS.filter(
			(ctx) => ctx.acceptanceId === acceptanceId,
		);
		if (historical.length > 0) {
			// An acceptance identity with a previously authorized tuple is read
			// ONLY under that exact tuple: matching scope (receipt root) and the
			// exact bound execution commit/tree. A mismatched or mixed context
			// refuses; it never falls back to the fresh identity.
			const exact = historical.filter(
				(ctx) =>
					confinedTo(ctx.evidenceRoot) &&
					selection.qualifiedSubjectCommit === ctx.qualifiedSubjectCommit &&
					selection.qualifiedSubjectTree === ctx.qualifiedSubjectTree,
			);
			if (exact.length !== 1) {
				return {
					ok: false,
					reason: {
						code:
							exact.length === 0
								? "SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED"
								: "SDT05_ACCEPTED_READ_CONTEXT_AMBIGUOUS",
						detail: acceptanceId,
					},
				};
			}
			const ctx = exact[0]!;
			// ACT-CLINEMM-CQ-06-C3-C3-C2-C1 — resolve the conserved SOURCE-OWNED
			// historical closure roster the acceptance was executed over. An unknown
			// roster identity refuses closed: a historical read is never admitted
			// with an unverified or arbitrary roster.
			const historicalPaths = resolveSdt05HistoricalRosterPaths(ctx);
			if (historicalPaths === null) {
				return {
					ok: false,
					reason: {
						code: "SDT05_ACCEPTED_READ_CONTEXT_ROSTER_UNRESOLVED",
						detail: `${acceptanceId}:${ctx.historicalClosureRosterId}`,
					},
				};
			}
			return {
				ok: true,
				context: {
					executionOwnerAct: ctx.executionOwnerAct,
					confinedEvidenceRoot: ctx.evidenceRoot,
					historicalRequiredInputPaths: historicalPaths,
				},
			};
		}
		// Fresh acceptance: the receipt must live strictly inside THIS act's own
		// admitted root; the fresh context is the only identity it can be read as.
		if (!confinedTo(SDT05_TRANSPORT_EVIDENCE_ROOT)) {
			return {
				ok: false,
				reason: {
					code: "SDT05_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: SDT05_TRANSPORT_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: SDT05_TRANSPORT_EVIDENCE_ROOT,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseSdt05ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
			historicalRequiredInputPaths: options.historicalRequiredInputPaths,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: null,
			recordedToolPath: null,
			scopeExclusions: [],
			invocationRoot: parsed.invocationRoot,
		};
	},
};

const SDT02_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: SDT02_COMPOSED_BINDING_KIND,
	subjectId: SDT02_COMPOSED_SUBJECT_ID,
	scope: SDT02_COMPOSED_SCOPE,
	schema: SDT02_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: SDT02_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: SDT02_COMPOSED_PHASE_ROSTER,
	finalPhaseId: SDT02_FINAL_PHASE_ID,
	requiredPhaseScopes: [...SDT02_COMPOSED_PHASE_ROSTER, SDT02_FINAL_PHASE_ID],
	requiredInputs: SDT02_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint:
		"tools/formal-verification/verification/sdt02.composed.campaign.ts",
	receiptFilename: SDT02_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "SDT02_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "SDT02",
	executionOwnerAct: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: SDT02_TRANSPORT_EVIDENCE_ROOT,
	resolveAcceptedReadContext: (selection) => {
		// ACT-CLINEMM-CQ-06-C4-C3-C1 — the SDT-02 acceptance can outlive a re-bound
		// fresh execution identity. An acceptance identity with a previously
		// authorized historical tuple is read ONLY under that exact tuple
		// (owner + confined root + the exact bound execution commit/tree); a
		// mismatched or mixed context refuses and never falls back to the fresh
		// identity. Every other acceptance is a fresh one and must live strictly
		// inside THIS act's own admitted root.
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "SDT02_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		const historical = SDT02_AUTHORIZED_HISTORICAL_READ_CONTEXTS.filter(
			(ctx) => ctx.acceptanceId === acceptanceId,
		);
		if (historical.length > 0) {
			const exact = historical.filter(
				(ctx) =>
					confinedTo(ctx.evidenceRoot) &&
					selection.qualifiedSubjectCommit === ctx.qualifiedSubjectCommit &&
					selection.qualifiedSubjectTree === ctx.qualifiedSubjectTree,
			);
			if (exact.length !== 1) {
				return {
					ok: false,
					reason: {
						code:
							exact.length === 0
								? "SDT02_ACCEPTED_READ_CONTEXT_UNRESOLVED"
								: "SDT02_ACCEPTED_READ_CONTEXT_AMBIGUOUS",
						detail: acceptanceId,
					},
				};
			}
			const ctx = exact[0]!;
			// ACT-CLINEMM-CQ-06-C4-C3-C3 — resolve the conserved SOURCE-OWNED
			// historical closure roster the acceptance was executed over. An
			// unknown roster identity refuses closed: a historical read is never
			// admitted with an unverified or arbitrary roster.
			const historicalPaths = resolveSdt02HistoricalRosterPaths(ctx);
			if (historicalPaths === null) {
				return {
					ok: false,
					reason: {
						code: "SDT02_ACCEPTED_READ_CONTEXT_ROSTER_UNRESOLVED",
						detail: `${acceptanceId}:${ctx.historicalClosureRosterId}`,
					},
				};
			}
			return {
				ok: true,
				context: {
					executionOwnerAct: ctx.executionOwnerAct,
					confinedEvidenceRoot: ctx.evidenceRoot,
					historicalRequiredInputPaths: historicalPaths,
				},
			};
		}
		// Fresh acceptance: the receipt must live strictly inside THIS act's own
		// admitted root; the fresh context is the only identity it can be read as.
		if (!confinedTo(SDT02_TRANSPORT_EVIDENCE_ROOT)) {
			return {
				ok: false,
				reason: {
					code: "SDT02_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: SDT02_TRANSPORT_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: SDT02_TRANSPORT_EVIDENCE_ROOT,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseSdt02ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
			historicalRequiredInputPaths: options.historicalRequiredInputPaths,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: null,
			recordedToolPath: parsed.recordedTools.z3_path ?? null,
			scopeExclusions: [],
			invocationRoot: parsed.invocationRoot,
		};
	},
};

const IWAD01_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: IWAD01_COMPOSED_BINDING_KIND,
	subjectId: IWAD01_COMPOSED_SUBJECT_ID,
	scope: IWAD01_COMPOSED_SCOPE,
	schema: IWAD01_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: IWAD01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: IWAD01_COMPOSED_PHASE_ROSTER,
	finalPhaseId: IWAD01_FINAL_PHASE_ID,
	requiredPhaseScopes: [...IWAD01_COMPOSED_PHASE_ROSTER, IWAD01_FINAL_PHASE_ID],
	requiredInputs: IWAD01_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint:
		"tools/formal-verification/verification/iwad01.composed.campaign.ts",
	receiptFilename: "campaign-receipt.json",
	notIndexedReasonCode: "IWAD01_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "IWAD01",
	executionOwnerAct: IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: IWAD01_TRANSPORT_EVIDENCE_ROOT,
	// The IWAD composed family is the FOURTH native composed family. A fresh
	// acceptance must live strictly inside THIS act's own admitted root; there is
	// no historical IWAD read context yet (no accepted IWAD baseline exists).
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "IWAD01_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		if (!confinedTo(IWAD01_TRANSPORT_EVIDENCE_ROOT)) {
			return {
				ok: false,
				reason: {
					code: "IWAD01_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: IWAD01_TRANSPORT_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: IWAD01_TRANSPORT_EVIDENCE_ROOT,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseIwad01ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: parsed.recordedSchemaVersion,
			recordedToolPath: parsed.recordedToolPath,
			scopeExclusions: parsed.scopeExclusions,
			invocationRoot: parsed.invocationRoot,
		};
	},
};

const TWL_TL01_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: TWL_TL01_COMPOSED_BINDING_KIND,
	subjectId: TWL_TL01_COMPOSED_SUBJECT_ID,
	scope: TWL_TL01_COMPOSED_SCOPE,
	schema: TWL_TL01_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: TWL_TL01_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: TWL_TL01_COMPOSED_PHASE_ROSTER,
	finalPhaseId: TWL_TL01_FINAL_PHASE_ID,
	requiredPhaseScopes: [
		...TWL_TL01_COMPOSED_PHASE_ROSTER,
		TWL_TL01_FINAL_PHASE_ID,
	],
	requiredInputs: TWL_TL01_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint:
		"tools/formal-verification/verification/twl-tl01.composed.campaign.ts",
	receiptFilename: TWL_TL01_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "TWL_TL01_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "TWL_TL01",
	executionOwnerAct: TWL_TL01_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: TWL_TL01_COMPOSED_EVIDENCE_ROOT_CONFINED,
	// The TL01 composed family is the FIFTH native composed family. A fresh
	// acceptance must live strictly inside THIS act's own admitted root; no
	// historical TL01 read context exists (no accepted TL01 baseline yet).
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "TWL_TL01_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		if (!confinedTo(TWL_TL01_COMPOSED_EVIDENCE_ROOT_CONFINED)) {
			return {
				ok: false,
				reason: {
					code: "TWL_TL01_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: TWL_TL01_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: TWL_TL01_COMPOSED_EVIDENCE_ROOT_CONFINED,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseTwlTl01ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
			historicalRequiredInputPaths: options.historicalRequiredInputPaths,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: parsed.recordedSchemaVersion,
			recordedToolPath: parsed.recordedToolPath,
			scopeExclusions: parsed.scopeExclusions,
			invocationRoot: parsed.invocationRoot,
		};
	},
};

/**
 * ACT-CLINEMM-IEBC-01-C9-C1 — the SIXTH native composed family: the incident
 * evidence bounded-conservation (IEBC) composed qualification. A fresh
 * acceptance must live strictly inside THIS act's own admitted root; no
 * historical IEBC read context exists (no accepted IEBC baseline yet).
 */
const IEBC01_C9_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: IEBC01_C9_COMPOSED_BINDING_KIND,
	subjectId: IEBC01_C9_COMPOSED_SUBJECT_ID,
	scope: IEBC01_C9_COMPOSED_SCOPE,
	schema: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: IEBC01_C9_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: IEBC01_C9_COMPOSED_PHASE_ROSTER,
	finalPhaseId: IEBC01_C9_FINAL_PHASE_ID,
	requiredPhaseScopes: [
		...IEBC01_C9_COMPOSED_PHASE_ROSTER,
		IEBC01_C9_FINAL_PHASE_ID,
	],
	requiredInputs: IEBC01_C9_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint: IEBC01_C9_COMPOSED_ENTRYPOINT,
	receiptFilename: IEBC01_C9_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "IEBC01_C9_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "IEBC01_C9",
	executionOwnerAct: IEBC01_C9_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: IEBC01_C9_COMPOSED_EVIDENCE_ROOT_CONFINED,
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "IEBC01_C9_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		// C9-C3 — the EXACT-tuple historical read context for the real accepted
		// C9-C2 predecessor. An acceptance id naming a previously authorized
		// tuple is read ONLY under that exact tuple (its accepting act + that
		// act's own confined evidence root + the exact bound execution
		// commit/tree). A mismatched or mixed context refuses; it never falls
		// back to the fresh identity and never widens to admit an arbitrary
		// receipt. It is READ authority only — never fresh write authority, and
		// it cannot satisfy the collector-bound candidate schema.
		const historical = IEBC01_C9_AUTHORIZED_HISTORICAL_READ_CONTEXTS.filter(
			(ctx) => ctx.acceptanceId === acceptanceId,
		);
		if (historical.length > 0) {
			const exact = historical.filter(
				(ctx) =>
					confinedTo(ctx.evidenceRoot) &&
					selection.qualifiedSubjectCommit === ctx.qualifiedSubjectCommit &&
					selection.qualifiedSubjectTree === ctx.qualifiedSubjectTree,
			);
			if (exact.length !== 1) {
				return {
					ok: false,
					reason: {
						code:
							exact.length === 0
								? "IEBC01_C9_ACCEPTED_READ_CONTEXT_UNRESOLVED"
								: "IEBC01_C9_ACCEPTED_READ_CONTEXT_AMBIGUOUS",
						detail: acceptanceId,
					},
				};
			}
			const ctx = exact[0]!;
			return {
				ok: true,
				context: {
					executionOwnerAct: ctx.executionOwnerAct,
					confinedEvidenceRoot: ctx.evidenceRoot,
				},
			};
		}
		if (!confinedTo(IEBC01_C9_COMPOSED_EVIDENCE_ROOT_CONFINED)) {
			return {
				ok: false,
				reason: {
					code: "IEBC01_C9_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: IEBC01_C9_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: IEBC01_C9_COMPOSED_EVIDENCE_ROOT_CONFINED,
			},
		};
	},
	parseReceipt: (text, options) => {
		// C9-C3 — the HISTORICAL accepted definition act is supplied ONLY when the
		// resolved read context is the EXACT historical tuple (that act AND its own
		// confined evidence root). A fresh candidate and a fresh post-acceptance
		// validation therefore always read under the current collector-bound schema.
		const historical = IEBC01_C9_AUTHORIZED_HISTORICAL_READ_CONTEXTS.find(
			(ctx) =>
				ctx.executionOwnerAct === options.expectedExecutionOwnerAct &&
				ctx.evidenceRoot === options.confinedEvidenceRoot,
		);
		const parsed = parseIebc01C9ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
			historicalRequiredInputPaths: options.historicalRequiredInputPaths,
			historicalAcceptedActId: historical !== undefined ? historical.executionOwnerAct : null,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: parsed.recordedSchemaVersion,
			recordedToolPath: parsed.recordedToolPath,
			scopeExclusions: parsed.scopeExclusions,
			invocationRoot: parsed.invocationRoot,
		};
	},
};

/**
 * ACT-CLINEMM-TDI-01-C3 — bounded TDI composed-proof family adapter.
 * Subject, scope, ordered phase roster, confined ACT-owned evidence root and
 * whole-file source-input closure are all IMPORTED from the family roster.
 */
const TDI01_C3_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: TDI01_C3_COMPOSED_BINDING_KIND,
	subjectId: TDI01_C3_COMPOSED_SUBJECT_ID,
	scope: TDI01_C3_COMPOSED_SCOPE,
	schema: TDI01_C3_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: TDI01_C3_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: TDI01_C3_COMPOSED_PHASE_ROSTER,
	finalPhaseId: TDI01_C3_FINAL_PHASE_ID,
	requiredPhaseScopes: [
		...TDI01_C3_COMPOSED_PHASE_ROSTER,
		TDI01_C3_FINAL_PHASE_ID,
	],
	requiredInputs: TDI01_C3_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint: TDI01_C3_COMPOSED_ENTRYPOINT,
	receiptFilename: TDI01_C3_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "TDI01_C3_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "TDI01_C3",
	executionOwnerAct: TDI01_C3_COMPOSED_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: TDI01_C3_COMPOSED_EVIDENCE_ROOT,
	parseReceipt: parseTdi01C3ComposedReceipt,
};

const CTX01C2_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: CTX01C2_COMPOSED_BINDING_KIND,
	subjectId: CTX01C2_COMPOSED_SUBJECT_ID,
	scope: CTX01C2_COMPOSED_SCOPE,
	schema: CTX01C2_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: CTX01C2_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: CTX01C2_COMPOSED_PHASE_ROSTER,
	finalPhaseId: CTX01C2_FINAL_PHASE_ID,
	requiredPhaseScopes: [...CTX01C2_COMPOSED_PHASE_ROSTER, CTX01C2_FINAL_PHASE_ID],
	requiredInputs: CTX01C2_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint: "tools/formal-verification/verification/ctx01c2.composed.campaign.ts",
	receiptFilename: CTX01C2_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "CTX01C2_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "CTX01C2",
	executionOwnerAct: CTX01C2_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: CTX01C2_COMPOSED_EVIDENCE_ROOT,
	// ACT-CLINEMM-CTX-01-C4 (QD02) — the exact-tuple historical READ context.
	//
	// The C4 execution-owner rebinding must not reinterpret the incumbent
	// ACCEPTED C2 baseline under the NEW write identity. A selection whose
	// acceptance id names the previously authorized C2 tuple is read ONLY under
	// that exact tuple (its accepting act, that act's own C2-FORMAL root and the
	// exact bound commit/tree). Anything else — an unknown acceptance, a
	// mismatched/mixed tuple, or a receipt outside the fresh C4 root — refuses;
	// it never falls back to a widened context. READ authority only: this grants
	// nothing to be written and can never escalate an acceptance.
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "CTX01C2_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		const historical = CTX01C2_AUTHORIZED_HISTORICAL_READ_CONTEXTS.filter(
			(ctx) => ctx.acceptanceId === acceptanceId,
		);
		if (historical.length > 0) {
			const exact = historical.filter(
				(ctx) =>
					confinedTo(ctx.evidenceRoot) &&
					selection.qualifiedSubjectCommit === ctx.qualifiedSubjectCommit &&
					selection.qualifiedSubjectTree === ctx.qualifiedSubjectTree,
			);
			if (exact.length !== 1) {
				return {
					ok: false,
					reason: {
						code:
							exact.length === 0
								? "CTX01C2_ACCEPTED_READ_CONTEXT_UNRESOLVED"
								: "CTX01C2_ACCEPTED_READ_CONTEXT_AMBIGUOUS",
						detail: acceptanceId,
					},
				};
			}
			const ctx = exact[0]!;
			return {
				ok: true,
				context: {
					executionOwnerAct: ctx.executionOwnerAct,
					confinedEvidenceRoot: ctx.evidenceRoot,
				},
			};
		}
		// Fresh acceptance: the receipt must live strictly inside the FRESH C4
		// root; the fresh context is the only identity it can be read as.
		if (!confinedTo(CTX01C2_COMPOSED_EVIDENCE_ROOT)) {
			return {
				ok: false,
				reason: {
					code: "CTX01C2_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: CTX01C2_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: CTX01C2_COMPOSED_EVIDENCE_ROOT,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseCtx01c2ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: null,
			recordedToolPath: null,
			scopeExclusions: [],
			invocationRoot: parsed.invocationRoot,
		};
	},
};

/**
 * ACT-CLINEMM-ALM-05-C8 — the ALM-05 typed-policy-refusal composed family.
 *
 * Registered at the moment the family is delivered (R2). It reuses the shared
 * composed CQ transport (campaign declaration + strict parser + selection) with
 * its own immutable identity: subject, scope, schema, ordered phase roster,
 * derived final phase, whole-file required inputs and confined evidence root.
 * Semantic validation stays authoritative in the ALM-05 parser.
 */
const ALM05_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: ALM05_RECEIPT_BINDING_KIND,
	subjectId: ALM05_COMPOSED_SUBJECT_ID,
	scope: ALM05_COMPOSED_SCOPE,
	schema: ALM05_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: ALM05_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: ALM05_COMPOSED_PHASE_ROSTER,
	finalPhaseId: ALM05_FINAL_PHASE_ID,
	requiredPhaseScopes: [...ALM05_COMPOSED_PHASE_ROSTER, ALM05_FINAL_PHASE_ID],
	requiredInputs: ALM05_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint: "tools/formal-verification/verification/alm05.composed.campaign.ts",
	receiptFilename: ALM05_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "ALM05_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "ALM05",
	executionOwnerAct: ALM05_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: ALM05_COMPOSED_EVIDENCE_ROOT,
	parseReceipt: (text, options) => {
		const parsed = parseAlm05ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: null,
			recordedToolPath: null,
			scopeExclusions: [],
			invocationRoot: parsed.invocationRoot,
		};
	},
};

/**
 * ACT-CLINEMM-OPD-03-C8 — the OPD-03 full-native lifecycle qualification
 * composed family.
 *
 * Registered at the moment the family is delivered (R2). It reuses the shared
 * composed CQ transport (campaign declaration + strict parser + selection) with
 * its own immutable identity: subject, scope, schema, ordered phase roster,
 * derived final phase, whole-file required inputs and confined evidence root.
 * Semantic validation stays authoritative in the OPD-03 C8 parser.
 */
const OPD03_C8_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: OPD03_C8_COMPOSED_BINDING_KIND,
	subjectId: OPD03_C8_COMPOSED_SUBJECT_ID,
	scope: OPD03_C8_COMPOSED_SCOPE,
	schema: OPD03_C8_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: OPD03_C8_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: OPD03_C8_COMPOSED_PHASE_ROSTER,
	finalPhaseId: OPD03_C8_FINAL_PHASE_ID,
	requiredPhaseScopes: [
		...OPD03_C8_COMPOSED_PHASE_ROSTER,
		OPD03_C8_FINAL_PHASE_ID,
	],
	requiredInputs: OPD03_C8_REQUIRED_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint: OPD03_C8_COMPOSED_ENTRYPOINT,
	receiptFilename: OPD03_C8_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "OPD03_C8_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "OPD03_C8",
	executionOwnerAct: OPD03_C8_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: OPD03_C8_COMPOSED_EVIDENCE_ROOT,
	// The C8 family is a FRESH composed family: no accepted C8 baseline exists
	// yet, so a fresh acceptance must live strictly inside THIS act's own
	// admitted root. There is no historical read context to inherit.
	resolveAcceptedReadContext: (selection) => {
		const receiptPath = selection.receiptPath;
		const acceptanceId = selection.acceptanceId;
		if (receiptPath === null || acceptanceId === null) {
			return {
				ok: false,
				reason: {
					code: "OPD03_C8_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId ?? "unknown",
				},
			};
		}
		const confinedTo = (root: string): boolean =>
			receiptPath !== root &&
			receiptPath.startsWith(`${root}/`) &&
			!receiptPath.split("/").includes("..");
		if (!confinedTo(OPD03_C8_COMPOSED_EVIDENCE_ROOT)) {
			return {
				ok: false,
				reason: {
					code: "OPD03_C8_ACCEPTED_READ_CONTEXT_UNRESOLVED",
					detail: acceptanceId,
				},
			};
		}
		return {
			ok: true,
			context: {
				executionOwnerAct: OPD03_C8_EXECUTION_OWNER_ACT_ID,
				confinedEvidenceRoot: OPD03_C8_COMPOSED_EVIDENCE_ROOT,
			},
		};
	},
	parseReceipt: (text, options) => {
		const parsed = parseOpd03C8ComposedReceipt(text, {
			evidence: options.evidence,
			provenance: options.provenance,
			expectedExecutionOwnerAct: options.expectedExecutionOwnerAct,
			expectedExecutionSubject: options.expectedExecutionSubject,
			confinedEvidenceRoot: options.confinedEvidenceRoot,
		});
		return {
			parseError: parsed.parseError,
			acceptanceValid: parsed.acceptanceValid,
			acceptanceReasons: parsed.acceptanceReasons,
			recordedInputs: parsed.recordedInputs,
			recordedTools: parsed.recordedTools,
			recordedPinnedEnv: parsed.recordedPinnedEnv,
			recordedSchemaVersion: parsed.recordedSchemaVersion,
			recordedToolPath: parsed.recordedToolPath,
			scopeExclusions: parsed.scopeExclusions,
			invocationRoot: parsed.invocationRoot,
		};
	},
};

/**
 * ACT-CLINEMM-OPD-02-C10 — the bounded OPD02 composed-proof family adapter.
 *
 * NARROW: one typed subject (`opd02c10.canonical-adversarial-gate`), one frozen
 * ORDERED phase roster, one committed whole-file source-input closure and the
 * family's own confined ACT-owned evidence root. Its parser recomputes every
 * digest, byte count and roster count from the confined persisted artefacts and
 * the evaluated snapshot; it never trusts a self-asserted verdict.
 */
const OPD02_C10_ADAPTER: ComposedProofFamilyAdapter = {
	bindingKind: OPD02_C10_COMPOSED_BINDING_KIND,
	subjectId: OPD02_C10_COMPOSED_SUBJECT_ID,
	scope: OPD02_C10_COMPOSED_SCOPE,
	schema: OPD02_C10_COMPOSED_RECEIPT_SCHEMA,
	schemaVersion: OPD02_C10_COMPOSED_RECEIPT_SCHEMA_VERSION,
	phaseRoster: OPD02_C10_COMPOSED_PHASE_ROSTER,
	finalPhaseId: OPD02_C10_FINAL_PHASE_ID,
	requiredPhaseScopes: [...OPD02_C10_COMPOSED_PHASE_ROSTER, OPD02_C10_FINAL_PHASE_ID],
	requiredInputs: OPD02_C10_COMPOSED_SOURCE_INPUTS.map((s) => ({
		path: s.path,
		role: s.role,
	})),
	entrypoint: OPD02_C10_COMPOSED_ENTRYPOINT,
	receiptFilename: OPD02_C10_COMPOSED_RECEIPT_FILENAME,
	notIndexedReasonCode: "OPD02C10_BINDING_ACCEPTANCE_NOT_INDEXED",
	custodyCodePrefix: "OPD02C10",
	executionOwnerAct: OPD02_C10_COMPOSED_EXECUTION_OWNER_ACT_ID,
	confinedEvidenceRoot: OPD02_C10_COMPOSED_EVIDENCE_ROOT,
	parseReceipt: (text, options) => parseOpd02C10ComposedReceipt(text, options),
};

/** The EXACT closed set of known composed families (eleven, never more). */
export const COMPOSED_PROOF_FAMILY_ADAPTERS: readonly ComposedProofFamilyAdapter[] =
	[
		ESPC02_ADAPTER,
		SDT05_ADAPTER,
		SDT02_ADAPTER,
		IWAD01_ADAPTER,
		TWL_TL01_ADAPTER,
		IEBC01_C9_ADAPTER,
		TDI01_C3_ADAPTER,
		CTX01C2_ADAPTER,
		ALM05_ADAPTER,
		OPD03_C8_ADAPTER,
		OPD02_C10_ADAPTER,
	];

/** Dispatch by the registered binding discriminator; unknown kind -> null. */
export function composedProofFamilyFor(
	bindingKind: string,
): ComposedProofFamilyAdapter | null {
	const found = COMPOSED_PROOF_FAMILY_ADAPTERS.filter(
		(a) => a.bindingKind === bindingKind,
	);
	if (found.length !== 1) return null;
	return found[0] as ComposedProofFamilyAdapter;
}

/** True when the discriminator is one of the two known composed binding kinds. */
export function isComposedProofBindingKind(
	kind: string | null | undefined,
): boolean {
	return typeof kind === "string" && composedProofFamilyFor(kind) !== null;
}

function sameStringSet(a: readonly string[], b: readonly string[]): boolean {
	if (a.length !== b.length) return false;
	const set = new Set(a);
	return b.every((v) => set.has(v)) && set.size === b.length;
}

/**
 * The composed-proof closure must match the family's IMPORTED canonical
 * identities EXACTLY: exact subject, exact declared/qualification scope, exact
 * schema and schema version, exact ordered phase roster + derived final, exact
 * phase-scope set and the complete imported whole-file source-input closure.
 * A duplicate path with an omission at the same count refuses.
 */
export function composedProofClosureMatches(
	reg: ComposedProofRegistrationView,
	binding: ComposedProofBindingView,
): boolean {
	if (reg.kind !== "ACT_LOCAL_QUALIFICATION") return false;
	const adapter = composedProofFamilyFor(binding.kind);
	if (adapter === null) return false;
	if (reg.subjectId !== adapter.subjectId) return false;
	if (binding.subjectId !== adapter.subjectId) return false;
	if (reg.declaredScope !== adapter.scope) return false;
	if (binding.qualificationScope !== adapter.scope) return false;
	if (binding.schema !== adapter.schema) return false;
	if (binding.schemaVersion !== adapter.schemaVersion) return false;
	// Ordered phase roster (order is part of the contract) + derived final.
	if (binding.requiredPhases.length !== adapter.phaseRoster.length)
		return false;
	for (let i = 0; i < adapter.phaseRoster.length; i++) {
		if (binding.requiredPhases[i] !== adapter.phaseRoster[i]) return false;
	}
	if (binding.finalPhaseId !== adapter.finalPhaseId) return false;
	// The binding must declare the family's EXACT fresh execution owner, and (for
	// a family that carries one) the family's exact confined ACT-owned root. A
	// historical owner or a foreign ACT's root never closes.
	if (binding.executionOwnerAct !== adapter.executionOwnerAct) return false;
	if (
		adapter.confinedEvidenceRoot !== null &&
		binding.confinedEvidenceRoot !== adapter.confinedEvidenceRoot
	) {
		return false;
	}
	if (!sameStringSet(binding.requiredScopes, adapter.requiredPhaseScopes))
		return false;
	if (binding.requiredInputs.length !== adapter.requiredInputs.length)
		return false;
	const expected = new Map(
		adapter.requiredInputs.map((i) => [i.path, i.role] as const),
	);
	const seen = new Set<string>();
	for (const input of binding.requiredInputs) {
		if (seen.has(input.path)) return false;
		seen.add(input.path);
		if (expected.get(input.path) !== input.role) return false;
	}
	return expected.size === binding.requiredInputs.length;
}
