/**
 * ACT-CLINEMM-LRI-01-C2-C2-COMPARATOR-INTEGRITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 * W1b.2 / W1b.3 — FROZEN PER-CASE REQUIRED FIELD CONTRACT.
 *
 * The frozen `CORRESPONDENCE.md` (sha256-anchored) is the ONLY authority for the
 * 49-key roster. It states each case's expectation as a mixture of backticked
 * field tokens and PROSE discriminators. A comparator that only checks the
 * fields which happen to be present cannot refuse two equally incomplete
 * records, and a comparator that ignores prose silently drops required evidence.
 *
 * This module is the REVIEWABLE CASE-TO-FIELD SPECIFICATION that closes both
 * holes without creating a second semantic roster:
 *
 *   - it does NOT restate the key space: every entry is checked against the
 *     hash-locked roster (exact bijection, exact frozen F/M binding, and the
 *     exact frozen prose string it claims to bind);
 *   - the frozen CLOSED OUTCOME SCHEMA is not altered: outcome fields are the
 *     frozen table only. Prose obligations the frozen schema has no field for
 *     (counts, sentinels, route/connection identity, permission outcome,
 *     lifetime/handle facts) are carried as TYPED CASE-SPECIFIC EVIDENCE in a
 *     separate closed per-case channel, never by widening the outcome schema.
 *
 * Nothing here computes a decision. It only states, per frozen key, which
 * evidence is REQUIRED and what relation it must satisfy.
 */

import type { FrozenRoster, FrozenRosterRow } from "./lri01c2.correspondence-roster"

/** The closed type vocabulary of a typed case-evidence observation. */
export type EvidenceValueType = "string" | "number" | "boolean" | "object"

/** One required typed case-specific observation (a prose obligation). */
export interface EvidenceSpec {
	/** The closed key name inside `caseEvidence`. */
	readonly key: string
	/** The frozen type of the observed value. */
	readonly type: EvidenceValueType
	/** Required exact literal value (deep equality for objects). */
	readonly equals?: unknown
	/** Required strict lower bound: observed number > gt. */
	readonly gt?: number
	/** Required relation: observed number <= the named sibling evidence value. */
	readonly lteKey?: string
}

/** One required closed outcome-field literal relation (frozen outcome schema). */
export interface OutcomeLiteral {
	readonly field: string
	readonly value: unknown
}

/** One required closed outcome-field equality relation `left == right`. */
export interface OutcomeFieldEquality {
	readonly left: string
	readonly right: string
}

/** The reviewable specification for ONE frozen case key. */
export interface CaseContractEntry {
	readonly caseKey: string
	/** Required closed outcome fields with their frozen literal value. */
	readonly outcomeLiterals: readonly OutcomeLiteral[]
	/** Required closed outcome-field equality relations. */
	readonly outcomeFieldEqualities: readonly OutcomeFieldEquality[]
	/** Required typed case-specific evidence (prose obligations). */
	readonly evidence: readonly EvidenceSpec[]
	/** The exact normalised frozen prose this entry binds (checked). */
	readonly frozenProse: string
}

export class CaseContractError extends Error {
	constructor(message: string) {
		super(message)
		this.name = "CaseContractError"
	}
}

/** Normalise a frozen expectation cell to its prose remainder. */
export function frozenProseOf(row: FrozenRosterRow): string {
	return row.expectedOutcomeProse
		.replace(/`[^`]*`/g, " ")
		.replace(/[,;]/g, " ")
		.replace(/\s+/g, " ")
		.trim()
}

/** Compact constructors for the specification table. */
function ev(
	key: string,
	type: EvidenceValueType,
	extra: Omit<EvidenceSpec, "key" | "type"> = {},
): EvidenceSpec {
	return { key, type, ...extra }
}

const L = (field: string, value: unknown): OutcomeLiteral => ({ field, value })
const FE = (left: string, right: string): OutcomeFieldEquality => ({ left, right })

/**
 * N2 — DECLARED OPAQUE-INCARNATION IDENTITY SLOTS.
 *
 * The frozen model renders an incarnation identity as its own SYNTHETIC label
 * (`4711-aaaa`); a real production incarnation id is an opaque random string
 * (`<pid>-<32 hex>`). The two are not the same token, and they are not supposed
 * to be: an incarnation id is OPAQUE. N2 permits "opaque random incarnation
 * renaming only where declared, preserving equality and inequality" — this is
 * that declaration.
 *
 * It covers ONLY the frozen identity slots:
 *   - the two frozen closed outcome identity fields, and
 *   - the frozen `provenance` case-evidence key (declared by exactly one case,
 *     `C04.validTarget.validSession.routed`, whose frozen prose names it
 *     "provenance=selected").
 *
 * Nothing else is renamed. The renaming is BIJECTIVE within a row (distinct
 * tokens get distinct slots), so an equality the frozen contract asserts stays
 * asserted and a difference it asserts stays a difference: a row that claims
 * two DIFFERENT identities against a side that claims ONE is still refused.
 * `null` is not an identity token and is never renamed.
 */
export const OPAQUE_INCARNATION_OUTCOME_FIELDS = [
	"selectedIdentity",
	"echoedIdentity",
] as const

/** The frozen `caseEvidence` keys that carry an opaque incarnation identity. */
export const OPAQUE_INCARNATION_EVIDENCE_KEYS = ["provenance"] as const

/** The complete, reviewable 49-key case-to-field specification. */
export const CASE_CONTRACT: readonly CaseContractEntry[] = [
	// ---- C01 identity (F01) ------------------------------------------------
	{
		caseKey: "C01.sameLabel.distinctIds.positive", // gitleaks:allow
		outcomeLiterals: [L("result", "success"), L("payloadPresent", true)],
		outcomeFieldEqualities: [FE("selectedIdentity", "echoedIdentity")],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C01.sameLabel.otherResponder.refused",
		outcomeLiterals: [L("result", "failure"), L("failureKind", "IdentityMismatch")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C01.unknownId.refused",
		outcomeLiterals: [L("result", "failure"), L("failureKind", "UnknownInstance")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C01.staleId.newLiveId.refused",
		outcomeLiterals: [L("result", "failure"), L("failureKind", "IdentityMismatch")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C01.registrationIsNotAuth.refused",
		outcomeLiterals: [L("result", "failure"), L("failureKind", "IdentityMismatch")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C01.noFallback.toSibling.refused",
		outcomeLiterals: [L("result", "failure"), L("failureKind", "IdentityMismatch")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	// ---- C02 lifecycle / ownership (F02) ----------------------------------
	{
		caseKey: "C02.ownedSuccess.published", // gitleaks:allow
		outcomeLiterals: [L("published", true)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: true }),
			ev("disposed", "boolean", { equals: false }),
		],
		frozenProse: "",
	},
	{
		caseKey: "C02.failAfterListen.noReady",
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: true }),
			ev("disposed", "boolean", { equals: false }),
		],
		frozenProse: "",
	},
	{
		caseKey: "C02.unsafeBoundary.noUnlink",
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("own", "string", { equals: "MINE" }),
			ev("foreign", "string", { equals: "SENTINEL" }),
		],
		frozenProse: "foreign sentinel bytes unchanged",
	},
	{
		caseKey: "C02.siblingConserved.afterWithdraw", // gitleaks:allow
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("own", "string", { equals: "REMOVED" }),
			ev("sibling", "string", { equals: "SENTINEL" }),
		],
		frozenProse: "sibling bytes unchanged",
	},
	{
		caseKey: "C02.disposeInterleave.noLatePublish", // gitleaks:allow
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: false }),
			ev("disposed", "boolean", { equals: true }),
		],
		frozenProse: "",
	},
	{
		caseKey: "C02.canonicalB.direct.stable",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		// The frozen model is PARAMETRIC over the path anchors: the harness emits
		// `BindPath(r, "dir-x", "sock-y")`, so the emitted `/tmp/b/dir-x/sock-y`
		// is the model's INSTANTIATION of abstract anchors, not an observable
		// production pathname (production derives <B>/x-<hash24>/b.sock). The
		// frozen obligation is the PROSE relation `bind pathname derived from B
		// unchanged`, so the evidence is the measured RELATION verdict, not
		// equality to the model's internal rendering.
		evidence: [
			ev("bindPath", "object", {
				equals: { derivedFromRealB: true, unchanged: true },
			}),
		],
		frozenProse: "bind pathname derived from B unchanged",
	},
	{
		caseKey: "C02.discoveryP.redirected.bridgeSubstitution",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		// Same parametric-anchor reasoning for `bindPath`; and the frozen prose
		// `bind pathname unchanged; foreign sentinel intact` is measured on the
		// real bridge-substituted discovery root P, not compared to `/foreign/p`.
		evidence: [
			ev("bindPath", "object", {
				equals: { derivedFromRealB: true, unchanged: true },
			}),
			ev("publishedPath", "object", {
				equals: { redirectedIntoRealP: true, foreignSentinelIntact: true },
			}),
		],
		frozenProse: "bind pathname unchanged foreign sentinel intact",
	},
	// ---- C03 permission / authority (F03) ---------------------------------
	{
		caseKey: "C03.unenrolled.dogfood.reachableNotPermitted",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("activation", "string", { equals: "ReachableNotPermitted" }),
			ev("permission", "boolean", { equals: false }),
		],
		frozenProse: "permission denied not enabled",
	},
	{
		caseKey: "C03.enrolled.dogfood.enabled",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("activation", "string", { equals: "Enabled" }),
			ev("permission", "boolean", { equals: true }),
		],
		frozenProse: "enabled (permitted)",
	},
	{
		caseKey: "C03.explicitOff.winsEitherProfile",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("dogfood", "string", { equals: "NotReachable" }),
			ev("stable", "string", { equals: "NotReachable" }),
			ev("permission", "boolean", { equals: false }),
		],
		frozenProse: "not reachable client permission false",
	},
	{
		caseKey: "C03.routeUnvalidated.beforeBearer",
		outcomeLiterals: [L("failureKind", "Refused")],
		outcomeFieldEqualities: [],
		evidence: [ev("outcome", "string", { equals: "FleetRefusedRoute" })],
		frozenProse: "(route) never credential load",
	},
	{
		caseKey: "C03.writeBearer.deniedOnRead",
		outcomeLiterals: [L("result", "failure")],
		outcomeFieldEqualities: [],
		evidence: [
			ev("writeBearer", "string", { equals: "FleetRefusedCredential" }),
			ev("noCredential", "string", { equals: "FleetRefusedCredential" }),
		],
		frozenProse: "refused",
	},
	{
		caseKey: "C03.forbiddenMutation.denied", // gitleaks:allow
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("mutate", "string", { equals: "FleetRefusedAuthority" }),
			ev("approve", "string", { equals: "FleetRefusedAuthority" }),
		],
		frozenProse: "refused authority state unchanged",
	},
	{
		caseKey: "C03.siblingInstance.denied", // gitleaks:allow
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("mutateWriteBearer", "string", { equals: "FleetRefusedAuthority" }),
			ev("approveWriteBearer", "string", { equals: "FleetRefusedAuthority" }),
		],
		frozenProse: "refused other-instance authority unchanged",
	},
	// ---- C04 routing / projection (F04, F05) -------------------------------
	{
		caseKey: "C04.validTarget.validSession.routed",
		outcomeLiterals: [L("result", "success")],
		outcomeFieldEqualities: [],
		evidence: [ev("provenance", "string")],
		frozenProse: "provenance=selected",
	},
	{
		caseKey: "C04.identityMismatch.refused",
		outcomeLiterals: [L("failureKind", "IdentityMismatch")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C04.differentConnection.refused",
		outcomeLiterals: [L("failureKind", "Refused")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C04.unsupportedProtocol.refused",
		outcomeLiterals: [L("failureKind", "ProtocolUnsupported")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C04.sessionMismatch.refused",
		outcomeLiterals: [L("failureKind", "Refused")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C04.stalePayload.refused",
		outcomeLiterals: [L("failureKind", "IdentityMismatch")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C04.fixedVsFleet.projectionEqual",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("fixed", "string", { equals: "active,t-1" }),
			ev("fleet", "string", { equals: "active,t-1" }),
		],
		frozenProse: "normalized projections exactly equal",
	},
	{
		caseKey: "C04.coldAuthenticatedAbsence",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [ev("state", "string", { equals: "ColdAbsent" })],
		frozenProse: "state=ColdAbsent no invented active/terminal task",
	},
	{
		caseKey: "C04.unavailableAuthority",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [ev("state", "string", { equals: "UnavailableRes" })],
		frozenProse: "state=UnavailableRes distinguishable from cold",
	},
	// ---- C05 bounds (F06) --------------------------------------------------
	{
		caseKey: "C05.resultLimit.truncated",
		outcomeLiterals: [L("completeness", "truncated")],
		outcomeFieldEqualities: [],
		evidence: [ev("count", "number", { gt: 0 })],
		frozenProse: "result count <= limit",
	},
	{
		caseKey: "C05.resultLimit.clampedToMax",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [ev("clamped", "number", { equals: 50 })],
		frozenProse: "clamped to 50",
	},
	{
		caseKey: "C05.candidateCap.truncated",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [ev("scanned", "number", { equals: 64 })],
		frozenProse: "scan capped at 64",
	},
	{
		caseKey: "C05.fileRead.overflowRefused",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [ev("read", "string", { equals: "FileRefused" })],
		frozenProse: "refused never truncated into a plausible record",
	},
	{
		caseKey: "C05.directKnownId.beyondScan", // gitleaks:allow
		outcomeLiterals: [L("result", "success")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "still resolved",
	},
	{
		caseKey: "C05.poolWidth.bounded",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [ev("inFlight", "number", { equals: 4 })],
		frozenProse: "max in-flight <= 4",
	},
	{
		caseKey: "C05.expiredQueue.noStart",
		outcomeLiterals: [L("settlement", "expired"), L("failureKind", "Timeout")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C05.latePayload.rejected",
		outcomeLiterals: [L("result", "failure"), L("failureKind", "Timeout")],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C05.failureIsolated.perTarget",
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("healthyTargetResult", "string", { equals: "success" }),
			ev("failingTargetResult", "string", { equals: "failure" }),
		],
		frozenProse: "healthy target still success",
	},
	// ---- C06 observation noninterference (F07) -----------------------------
	{
		caseKey: "C06.listFleet.protectedStateConserved",
		outcomeLiterals: [],
		outcomeFieldEqualities: [FE("protectedStateBefore", "protectedStateAfter")],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C06.inspectTarget.protectedStateConserved",
		outcomeLiterals: [],
		outcomeFieldEqualities: [FE("protectedStateBefore", "protectedStateAfter")],
		evidence: [],
		frozenProse: "identical",
	},
	{
		caseKey: "C06.capabilities.noAuthorityGranted",
		outcomeLiterals: [],
		outcomeFieldEqualities: [FE("protectedStateBefore", "protectedStateAfter")],
		evidence: [],
		frozenProse: "activation/approval unchanged",
	},
	{
		caseKey: "C06.disabled.emptyArtifactFootprint",
		outcomeLiterals: [
			L("artifactFootprint", { transportDirCreated: false, registrationPublished: false }),
		],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "",
	},
	{
		caseKey: "C06.enabled.publishes.contrast",
		outcomeLiterals: [
			L("artifactFootprint", { transportDirCreated: true, registrationPublished: true }),
		],
		outcomeFieldEqualities: [],
		evidence: [],
		frozenProse: "footprint true/true (contrast)",
	},
	{
		caseKey: "C06.noPeerEviction", // gitleaks:allow
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("peersBefore", "number", { gt: 0 }),
			ev("peersAfter", "number", { gt: 0 }),
		],
		frozenProse: "peer records present after",
	},
	// ---- C07 transport lifetime premise (F02) ------------------------------
	{
		caseKey: "C07.direct.bun.lifetime",
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: false }),
			ev("disposed", "boolean", { equals: true }),
			ev("runtime", "string", { equals: "BUN" }),
		],
		frozenProse: "native handle gone foreign sentinel preserved",
	},
	{
		caseKey: "C07.bridge.bun.lifetime",
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: false }),
			ev("disposed", "boolean", { equals: true }),
			ev("runtime", "string", { equals: "BUN" }),
		],
		frozenProse: "same",
	},
	{
		caseKey: "C07.direct.electronAsNode.lifetime",
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: false }),
			ev("disposed", "boolean", { equals: true }),
			ev("runtime", "string", { equals: "ELECTRON_AS_NODE" }),
		],
		frozenProse: "same",
	},
	{
		caseKey: "C07.bridge.electronAsNode.lifetime",
		outcomeLiterals: [L("published", false)],
		outcomeFieldEqualities: [],
		evidence: [
			ev("listening", "boolean", { equals: false }),
			ev("disposed", "boolean", { equals: true }),
			ev("runtime", "string", { equals: "ELECTRON_AS_NODE" }),
		],
		frozenProse: "same",
	},
	{
		caseKey: "C07.naturalExit.foreignSentinelIntact", // gitleaks:allow
		outcomeLiterals: [],
		outcomeFieldEqualities: [],
		evidence: [
			ev("own", "string", { equals: "REMOVED" }),
			ev("foreignSentinel", "string", { equals: "SENTINEL" }),
		],
		frozenProse: "sentinel bytes preserved before and after exit",
	},
]

/**
 * Derive the exact REQUIRED closed outcome-field set for one contract entry.
 *
 * The set is the union of every literal field and every field-equality
 * endpoint. It is DERIVED from the entry — never hand-maintained separately —
 * so a required field cannot silently disappear.
 */
export function requiredOutcomeFieldsOf(entry: CaseContractEntry): readonly string[] {
	const fields = new Set<string>()
	for (const literal of entry.outcomeLiterals) {
		fields.add(literal.field)
	}
	for (const equality of entry.outcomeFieldEqualities) {
		fields.add(equality.left)
		fields.add(equality.right)
	}
	return [...fields].sort()
}

/** Index the specification by frozen case key (refuses a duplicate). */
export function contractIndex(): ReadonlyMap<string, CaseContractEntry> {
	const map = new Map<string, CaseContractEntry>()
	for (const entry of CASE_CONTRACT) {
		if (map.has(entry.caseKey)) {
			throw new CaseContractError(`duplicate case-contract entry for ${entry.caseKey}`)
		}
		map.set(entry.caseKey, entry)
	}
	return map
}

/**
 * W1b.2 — CHECKED BIJECTION against the immutable roster.
 *
 * The specification is NOT a second semantic roster: it must be an exact
 * bijection over the frozen keys, its claimed frozen prose must BE the frozen
 * prose, and every frozen backticked outcome token's field must be required by
 * the contract. Throws CaseContractError on ANY divergence.
 */
export function assertCaseContractBoundToRoster(roster: FrozenRoster): void {
	const index = contractIndex()
	const rosterKeys = new Set(roster.rows.map((row) => row.caseKey))
	if (index.size !== rosterKeys.size) {
		throw new CaseContractError(
			`case contract has ${index.size} entries for ${rosterKeys.size} frozen keys`,
		)
	}
	for (const row of roster.rows) {
		const entry = index.get(row.caseKey)
		if (entry === undefined) {
			throw new CaseContractError(`frozen key ${row.caseKey} has no case-contract entry`)
		}
		const expectedProse = frozenProseOf(row)
		if (entry.frozenProse !== expectedProse) {
			throw new CaseContractError(
				`${row.caseKey}: contract prose ${JSON.stringify(entry.frozenProse)} is not the frozen prose ${JSON.stringify(expectedProse)}`,
			)
		}
		const required = new Set(requiredOutcomeFieldsOf(entry))
		const evidenceKeys = new Set(entry.evidence.map((spec) => spec.key))
		for (const token of row.expectedOutcomeFields) {
			const lhs = token.split(/==|=/)[0]?.trim() ?? ""
			if (lhs.length === 0) {
				throw new CaseContractError(`${row.caseKey}: frozen token ${JSON.stringify(token)} has no field`)
			}
			// A frozen token must be retained SOMEWHERE in the typed contract.
			//
			// The frozen CLOSED OUTCOME TABLE (CORRESPONDENCE.md "Closed outcome
			// fields (types fixed)") does not name every field a backticked
			// expectation token uses — `listening=false` is stated as a frozen
			// expectation token but has no row in the closed outcome table. Per the
			// ACT we do NOT broaden the frozen outcome schema to make it fit: the
			// fact is retained as typed case-specific evidence and its declared
			// relation is validated under the frozen contract. The incompatibility
			// itself is recorded in CASE_CONTRACT_OUTCOME_VOCABULARY_GAPS.
			if (!required.has(lhs) && !evidenceKeys.has(lhs)) {
				throw new CaseContractError(
					`${row.caseKey}: frozen token field ${lhs} is required neither as a closed outcome field nor as typed case evidence`,
				)
			}
		}
	}
	for (const entry of CASE_CONTRACT) {
		if (!rosterKeys.has(entry.caseKey)) {
			throw new CaseContractError(`case contract key ${entry.caseKey} is not a frozen roster key`)
		}
	}
}

/**
 * RECORDED FROZEN-DOCUMENT INCOMPATIBILITY (residual, not a repair).
 *
 * `CORRESPONDENCE.md` states `listening=false` as a backticked frozen
 * expectation token for `C07.direct.bun.lifetime`, but the document's own
 * closed outcome-field table has no `listening` row. The frozen outcome schema
 * is NOT widened to accommodate it; the fact is carried as typed case evidence
 * (`caseEvidence.listening`) and its declared relation is still enforced.
 */
export const CASE_CONTRACT_OUTCOME_VOCABULARY_GAPS: readonly string[] = ["listening"]
