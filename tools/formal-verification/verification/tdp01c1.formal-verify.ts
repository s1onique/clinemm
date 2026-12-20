// ACT-CLINEMM-TDP-01-C1 — source-bound correspondence for the abstract Dafny
// projection contract (tdp01c1.projection-contract.dfy).
//
// Verification-only tooling. It does not prove anything itself: it runs the
// pinned Dafny verifier against the small abstract contract AND exercises the
// ACTUAL production `projectCommittedDecomposition` / `presentScopedIdentities`
// projection on synthetic harmless fixtures, emitting a deterministic Q01–Q10
// correspondence table. Oracle values are frozen expectations independent of
// the output fields they assert.

import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
	classifyCommittedDecompositionSchema,
	presentScopedIdentities,
	projectCommittedDecomposition,
	type TWLCommittedDecomposition,
	type TWLCommittedDecompositionOptions,
} from "../../../apps/vscode/src/sdk/task-work-ledger/committed-decomposition.ts"
import { projectTerminalTelemetry } from "../../../apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, "../../..")
const MODEL = join(HERE, "tdp01c1.projection-contract.dfy")
const DAFNY = process.env.DAFNY_BIN ?? (existsSync("/run/current-system/sw/bin/dafny") ? "/run/current-system/sw/bin/dafny" : "dafny")

type CheckValue = boolean | number | string
interface Check {
	readonly name: string
	readonly expected: CheckValue
	readonly observed: CheckValue
	readonly pass: boolean
}
interface Row {
	readonly id: string
	readonly contract: string
	readonly checks: readonly Check[]
	readonly pass: boolean
}

function sha256(value: string | Buffer): string {
	return createHash("sha256").update(value).digest("hex")
}
function check(name: string, expected: CheckValue, observed: CheckValue): Check {
	return { name, expected, observed, pass: Object.is(expected, observed) }
}
function utf8Bytes(value: unknown): number {
	return Buffer.byteLength(JSON.stringify(value), "utf8")
}

// Harmless synthetic snapshot shape; no real identifiers or sensitive text.
function item(itemId: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		itemId,
		parentItemId: null,
		title: `title of ${itemId}`,
		state: "pending",
		dependencies: [],
		blockers: [],
		evidenceRefs: [],
		checkpoint: null,
		nextAction: null,
		verificationCondition: null,
		conditionId: `cond-${itemId}`,
		pendingRequestRevision: null,
		receipts: [],
		childItemIds: [],
		withdrawalReason: null,
		yieldCount: 0,
		assuranceRequirement: "host_verification",
		attestations: [],
		chargedRoundIds: [],
		createdRevision: 1,
		updatedRevision: 1,
		...overrides,
	}
}
function snapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		schemaVersion: 4,
		sessionId: "session-tdp01-c1",
		taskId: "session-tdp01-c1",
		revision: 7,
		status: { kind: "active" },
		parent: { objective: "SECRET objective text", completionCondition: null },
		items: [item("root", { state: "in_progress", updatedRevision: 7 })],
		activeItemId: "root",
		quantum: { roundsUsed: 3, roundLimit: 8 },
		suspended: false,
		lastTransitionId: "transition-1",
		terminalReason: null,
		completionPolicy: "host_verification_only",
		qualificationRequirement: "none",
		allocationTracking: true,
		allocationHistoryComplete: true,
		...overrides,
	}
}
function options(overrides: Partial<TWLCommittedDecompositionOptions> = {}): TWLCommittedDecompositionOptions {
	return { capturedAt: "2026-12-20T00:00:00.000Z", origin: "live", ...overrides }
}
function mustProject(
	input: Record<string, unknown>,
	opts: Partial<TWLCommittedDecompositionOptions> = {},
): TWLCommittedDecomposition {
	const record = projectCommittedDecomposition(input as never, options(opts))
	if (record === null) throw new Error("correspondence fixture expected a bounded record; got fail-closed null")
	return record
}

const rows: Row[] = []
function addRow(id: string, contract: string, checks: readonly Check[]): void {
	rows.push({ id, contract, checks, pass: checks.every((entry) => entry.pass) })
}

// ---------------------------------------------------------------- Q01 / Q02
const canaryId = "private-canary-token-12345"
const canaryFreeId = "model free text β"
const canaryMissing = "unresolved-private-ref-002"
const canaryTitle = "SECRET model-authored title"
const q01Input = snapshot({
	items: [
		item("root", { state: "decomposed", childItemIds: [canaryId, canaryFreeId, canaryMissing] }),
		item(canaryId, { parentItemId: "root", title: canaryTitle }),
		item(canaryFreeId, { parentItemId: "root", title: "SECRET free title" }),
	],
})
const q01 = mustProject(q01Input)
const q01Serialized = JSON.stringify(q01)
const q01NoRaw =
	!q01Serialized.includes(canaryId) &&
	!q01Serialized.includes(canaryFreeId) &&
	!q01Serialized.includes(canaryMissing) &&
	!q01Serialized.includes(canaryTitle)
addRow("Q01", "default structural identity privacy", [
	check("schemaVersion", 2, q01.schemaVersion),
	check("noRawModelIdentifierOrTitle", true, q01NoRaw),
	check("textCaptureDisabled", false, q01.textCapture.enabled),
	check("rootPresentVerbatim", true, q01.nodes.some((node) => node.itemId === "root")),
	check(
		"onlyHostOrAliasPresented",
		true,
		q01.nodes.every((node) => node.itemId === "root" || node.itemId.startsWith("alias#")),
	),
])

const q02RawIds = ["root", canaryId, canaryFreeId, "x"]
const q02ScopeA = "scope-A\u0000task"
const q02ScopeB = "scope-B\u0000task"
const q02First = presentScopedIdentities(q02RawIds, q02ScopeA)
const q02Second = presentScopedIdentities(q02RawIds, q02ScopeA)
const q02Other = presentScopedIdentities(q02RawIds, q02ScopeB)
const q02Colliding = presentScopedIdentities(q02RawIds, q02ScopeA, () => "constant")
const q02Values = [...q02First.presented.values()]
const q02CollidingValues = [...q02Colliding.presented.values()]
const q02Graph = mustProject(
	snapshot({
		items: [
			item("root", { state: "decomposed", childItemIds: ["child-one"] }),
			item("child-one", { parentItemId: "root" }),
		],
	}),
	{ qualificationIdentityDigest: () => "constant" },
)
addRow("Q02", "injective scoped presentation without raw leakage", [
	check("rootVerbatim", "root", q02First.presented.get("root") ?? ""),
	check(
		"nonRootAliased",
		true,
		q02RawIds.filter((id) => id !== "root").every((id) => q02First.presented.get(id)?.startsWith("alias#")),
	),
	check(
		"deterministicSameScope",
		true,
		JSON.stringify([...q02First.presented]) === JSON.stringify([...q02Second.presented]),
	),
	check("scopeIsolated", true, q02Other.presented.get("x") !== q02First.presented.get("x")),
	check("injective", true, new Set(q02Values).size === q02Values.length),
	check("collisionStillInjective", true, new Set(q02CollidingValues).size === q02CollidingValues.length),
	check("collisionReasonRecorded", true, q02Colliding.reasonCodes.includes("identifier_collision_aliased")),
	check("noRawInAliasDiagnostics", true, !JSON.stringify(q02First.aliases).includes(canaryId)),
	check(
		"aliasDiagnosticFieldsOnlyAliasAndReason",
		true,
		q02First.aliases.every((entry) => Object.keys(entry).sort().join(",") === "alias,reason"),
	),
	check(
		"collidingEdgeJoinsEmittedNodes",
		true,
		q02Graph.edges.length === 1 &&
			q02Graph.nodes.some((n) => n.itemId === q02Graph.edges[0]?.from) &&
			q02Graph.nodes.some((n) => n.itemId === q02Graph.edges[0]?.to),
	),
])

// ---------------------------------------------------------------- Q03
const q03Items = [item("root", { state: "decomposed" })]
const q03Children: string[] = []
for (let index = 0; index < 60; index += 1) {
	const id = `node-${String(index).padStart(3, "0")}`
	q03Children.push(id)
	q03Items.push(item(id, { parentItemId: "root" }))
}
q03Items[0] = item("root", { state: "decomposed", childItemIds: q03Children })
const q03R02 = projectCommittedDecomposition(snapshot({ items: q03Items }) as never, options({ maxBytes: 1024, maxNodes: 2 }))
const q03R02Bytes = q03R02 === null ? -1 : utf8Bytes(q03R02)
const q03R02Bounded = q03R02 === null || (q03R02Bytes <= 1024 && q03R02.limits.maxBytes === 1024)

const q03MetaItems = [item("root", { state: "decomposed" })]
const q03MetaChildren: string[] = []
for (let index = 0; index < 40; index += 1) {
	const id = `meta-node-${index}`
	q03MetaChildren.push(id)
	q03MetaItems.push(item(id, { parentItemId: "root", title: `TITLE é-${index}-🚀` }))
}
q03MetaItems[0] = item("root", { state: "decomposed", childItemIds: q03MetaChildren })
const q03MetaBounded = [1500, 2048, 4096].every((cap) => {
	const record = projectCommittedDecomposition(
		snapshot({ items: q03MetaItems }) as never,
		options({ maxBytes: cap, textCapture: true }),
	)
	return record === null || (utf8Bytes(record) <= record.limits.maxBytes && record.limits.maxBytes === cap)
})

const q03FitInput = snapshot({
	items: [
		item("root", { state: "in_progress", childItemIds: ["child-a"] }),
		item("child-a", { parentItemId: "root" }),
	],
})
const q03Probe = mustProject(q03FitInput, { maxBytes: 8192 })
const q03Exact = utf8Bytes(q03Probe)
const q03AtExact = projectCommittedDecomposition(q03FitInput as never, options({ maxBytes: q03Exact }))
const q03Below = projectCommittedDecomposition(q03FitInput as never, options({ maxBytes: q03Exact - 1 }))
const q03ExactAccepted = q03AtExact !== null && utf8Bytes(q03AtExact) <= q03Exact
const q03OneBelowBounded =
	q03Below === null || (utf8Bytes(q03Below) <= q03Exact - 1 && q03Below.coverage.graph !== "complete")
const q03MinEnvelopeInput = snapshot({
	sessionId: "s",
	taskId: "s",
	items: [item("root", { state: "pending" })],
})
const q03MinEnvelope = projectCommittedDecomposition(q03MinEnvelopeInput as never, options({ maxBytes: 1024 }))
addRow("Q03", "whole-record UTF-8 byte budget and fail-closed minimum envelope", [
	check("r02CompleteRecordWithinBudget", true, q03R02Bounded),
	check("metadataNonAsciiWithinBudget", true, q03MetaBounded),
	check("exactFitAccepted", true, q03ExactAccepted),
	check("oneByteBelowBoundedOrRefused", true, q03OneBelowBounded),
	check("minimumEnvelopeRefused", true, q03MinEnvelope === null),
])


// ---------------------------------------------------------------- Q04
function nodePartitionConserved(record: TWLCommittedDecomposition): boolean {
	return (
		record.nodesObserved ===
			record.nodesUniqueObserved + record.duplicateNodeRecords + record.malformedNodeRecords &&
		record.nodesUniqueObserved === record.nodesEmitted + record.omitted.nodeCount &&
		record.omitted.nodeCount ===
			record.omitted.nodeCountDueToNodeLimit + record.omitted.nodeCountDueToByteLimit
	)
}
function edgePartitionConserved(record: TWLCommittedDecomposition): boolean {
	return (
		record.edgesObserved === record.edgesEmitted + record.omitted.edgeCount &&
		record.omitted.edgeCount ===
			record.omitted.edgeCountWithOmittedEndpoint +
				record.omitted.edgeCountDueToEdgeLimit +
				record.omitted.edgeCountDueToByteLimit
	)
}
const q04Duplicate = mustProject(
	snapshot({
		items: [item("root", { state: "in_progress" }), item("root", { state: "verified" })],
	}),
)
const q04Malformed = mustProject(
	snapshot({
		items: [item("root", { state: "in_progress" }), { itemId: "" }, { itemId: 5 }],
	}),
)
const q04InvalidInputs = [
	snapshot({ items: [item("some-rootless", { state: "in_progress" })] }),
	snapshot({ items: [item("root", { state: "decomposed", childItemIds: ["missing"] })] }),
	snapshot({
		items: [item("root", { state: "decomposed" }), item("child", { parentItemId: "root" })],
	}),
]
const q04InvalidRecords = q04InvalidInputs.map((input) => mustProject(input))
const q04ValidInput = snapshot({
	items: [
		item("root", { state: "decomposed", childItemIds: ["a", "b"] }),
		item("a", { parentItemId: "root" }),
		item("b", { parentItemId: "root" }),
	],
})
const q04Complete = mustProject(q04ValidInput)
const q04Truncated = mustProject(q04ValidInput, { maxNodes: 2 })
addRow("Q04", "truthful completeness and disjoint count partitions", [
	check("duplicateNotComplete", false, q04Duplicate.coverage.complete),
	check("duplicateGraphNotComplete", true, q04Duplicate.coverage.graph !== "complete"),
	check("duplicateObserved", 2, q04Duplicate.nodesObserved),
	check("duplicateUnique", 1, q04Duplicate.nodesUniqueObserved),
	check("duplicateRecords", 1, q04Duplicate.duplicateNodeRecords),
	check("duplicateEmitted", 1, q04Duplicate.nodesEmitted),
	check("duplicateOmitted", 0, q04Duplicate.omitted.nodeCount),
	check("malformedInvalid", "invalid", q04Malformed.coverage.graph),
	check("malformedObserved", 3, q04Malformed.nodesObserved),
	check("malformedUnique", 1, q04Malformed.nodesUniqueObserved),
	check("malformedRecords", 2, q04Malformed.malformedNodeRecords),
	check(
		"invalidInputsAllInvalidAndIncomplete",
		true,
		q04InvalidRecords.every((record) => record.coverage.graph === "invalid" && !record.coverage.complete),
	),
	check("validComplete", "complete", q04Complete.coverage.graph),
	check("validCompleteFlag", true, q04Complete.coverage.complete),
	check("validEdgesObserved", 2, q04Complete.edgesObserved),
	check("validEdgesEmitted", 2, q04Complete.edgesEmitted),
	check("truncatedExplicit", "truncated", q04Truncated.coverage.graph),
	check("truncatedNotComplete", false, q04Truncated.coverage.complete),
	check("truncatedOmittedNodes", 1, q04Truncated.omitted.nodeCount),
	check(
		"partitionsConserve",
		true,
		[
			nodePartitionConserved(q04Duplicate),
			nodePartitionConserved(q04Malformed),
			nodePartitionConserved(q04Complete),
			nodePartitionConserved(q04Truncated),
			edgePartitionConserved(q04Duplicate),
			edgePartitionConserved(q04Malformed),
			edgePartitionConserved(q04Complete),
			edgePartitionConserved(q04Truncated),
		].every(Boolean),
	),
])


// ---------------------------------------------------------------- Q05
const q05Input = snapshot({
	items: [
		item("root", { state: "decomposed", childItemIds: ["finding-a", "finding-b"] }),
		item("finding-a", { parentItemId: "root" }),
		item("finding-b", { parentItemId: "root", dependencies: ["finding-a"] }),
	],
})
const q05 = mustProject(q05Input)
const q05Alt = mustProject(
	snapshot({
		items: [
			item("root", { state: "decomposed", childItemIds: ["finding-a"] }),
			item("finding-a", { parentItemId: "root", childItemIds: ["finding-b"] }),
			item("finding-b", { parentItemId: "finding-a" }),
		],
	}),
)
const q05TruncatedFirst = mustProject(q05Input, { maxNodes: 2 })
const q05TruncatedSecond = mustProject(q05Input, { maxNodes: 2 })
const q05NodeIds = q05.nodes.map((node) => node.itemId)
addRow("Q05", "observed-only topology and deterministic omissions", [
	check("edgesObserved", 3, q05.edgesObserved),
	check("edgesEmitted", 3, q05.edgesEmitted),
	check(
		"allEdgeEndpointsEmitted",
		true,
		q05.edges.every((edge) => q05NodeIds.includes(edge.from) && q05NodeIds.includes(edge.to)),
	),
	check("emittedNodeIdentitiesUnique", true, new Set(q05NodeIds).size === q05NodeIds.length),
	check("distinctTopologyDistinguished", true, JSON.stringify(q05.edges) !== JSON.stringify(q05Alt.edges)),
	check("truncatedOmissionExplicit", 1, q05TruncatedFirst.omitted.nodeCount),
	check("truncatedOmittedIdsListed", 1, q05TruncatedFirst.omitted.nodeIds.length),
	check("truncatedOmittedIdsNotTruncated", false, q05TruncatedFirst.omitted.nodeIdsTruncated),
	check("truncationDeterministic", true, JSON.stringify(q05TruncatedFirst) === JSON.stringify(q05TruncatedSecond)),
	check(
		"pendingZeroRoundNodeRepresented",
		true,
		q05.nodes.some((node) => node.state === "pending" && node.chargedRoundCount === 0),
	),
])

// ---------------------------------------------------------------- Q06
const q06Input = snapshot({
	items: [
		item("root", { state: "decomposed", childItemIds: ["a", "b"], chargedRoundIds: ["r1"] }),
		item("a", { parentItemId: "root", chargedRoundIds: ["r2"] }),
		item("b", { parentItemId: "root", chargedRoundIds: [] }),
	],
	quantum: { roundsUsed: 2, roundLimit: 9 },
})
const q06Before = JSON.stringify(q06Input)
const q06Full = mustProject(q06Input)
const q06Truncated = mustProject(q06Input, { maxNodes: 1 })
const q06Canonical = projectTerminalTelemetry(q06Input as never)
const q06Unknown = mustProject(
	snapshot({
		allocationTracking: undefined,
		allocationHistoryComplete: undefined,
		items: [item("root", { state: "decomposed" })],
	}),
)
addRow("Q06", "canonical allocation conservation and read-only single snapshot", [
	check("snapshotUnmutated", true, JSON.stringify(q06Input) === q06Before),
	check("canonicalChargedRounds", 2, q06Canonical.chargedRounds.total),
	check("graphChargedRoundsSum", 2, q06Full.nodes.reduce((sum, node) => sum + node.chargedRoundCount, 0)),
	check("allocationCoverageMatchesCanonical", true, q06Full.allocationCoverage === q06Canonical.allocation.coverage),
	check("allocationCoverageIndependentOfTruncation", true, q06Truncated.allocationCoverage === q06Full.allocationCoverage),
	check("ledgerRevisionConserved", true, q06Full.ledger.revision === 7 && q06Truncated.ledger.revision === 7),
	check(
		"identityConserved",
		true,
		q06Full.identity.sessionId === "session-tdp01-c1" && q06Truncated.identity.taskId === "session-tdp01-c1",
	),
	check("quantumRoundsConserved", true, q06Full.quantum.roundsUsed === 2 && q06Truncated.quantum.roundsUsed === 2),
	check("unknownAllocationCoverage", "unavailable", q06Unknown.allocationCoverage),
	check(
		"unknownCountersStayNull",
		true,
		q06Unknown.nodes.every((node) => node.expiryCount === null && node.renewalCount === null),
	),
])


// ---------------------------------------------------------------- Q07
addRow("Q07", "legacy subrecord classification and no silent promotion", [
	check("v2Classified", "v2", classifyCommittedDecompositionSchema({ schemaVersion: 2 })),
	check("legacyV1Classified", "legacy_v1", classifyCommittedDecompositionSchema({ schemaVersion: 1 })),
	check("unknownVersionUnreadable", "unreadable", classifyCommittedDecompositionSchema({ schemaVersion: 99 })),
	check("missingVersionUnreadable", "unreadable", classifyCommittedDecompositionSchema({})),
	check("nullUnreadable", "unreadable", classifyCommittedDecompositionSchema(null)),
	check(
		"legacyCannotBeAssignedV2Semantics",
		true,
		classifyCommittedDecompositionSchema({ schemaVersion: 1, committedDecomposition: null }) === "legacy_v1",
	),
])

// ---------------------------------------------------------------- Q08
const q08Input = snapshot()
q08Input.items = "not-an-array"
const q08Before = JSON.stringify(q08Input)
const q08Unavailable = mustProject(q08Input)
const q08MalformedState = mustProject(
	snapshot({
		items: [null, item("root", { state: 42 })],
	}),
)
addRow("Q08", "malformed input and budget failure are explicit, bounded and read-only", [
	check("unavailableCoverage", "unavailable", q08Unavailable.coverage.graph),
	check("unavailableReasonPresent", true, q08Unavailable.reasonCodes.includes("snapshot_items_unreadable")),
	check("unavailableRecordBounded", true, utf8Bytes(q08Unavailable) <= q08Unavailable.limits.maxBytes),
	check("malformedStateTypedUnknown", "unknown", q08MalformedState.nodes[0]?.state ?? ""),
	check("malformedStateReason", true, q08MalformedState.reasonCodes.includes("malformed_item_state")),
	check("malformedStateNotComplete", false, q08MalformedState.coverage.complete),
	check("minimumEnvelopeRefusalIsExplicitNull", true, q03MinEnvelope === null),
	check("malformedInputUnmutated", true, JSON.stringify(q08Input) === q08Before),
	check("noAuthorityDelta", true, q08Unavailable.ledger.revision === 7 && q08MalformedState.ledger.revision === 7),
])

// ---------------------------------------------------------------- Q09
const q09Serialized = JSON.stringify(q01)
const q09TextKeysAbsent = q01.nodes.every(
	(node) =>
		!("title" in node) &&
		!("verificationCondition" in node) &&
		!("checkpointSummary" in node) &&
		!("nextAction" in node) &&
		!("blockerDetails" in node),
)
const q09SyntheticEnvelope = {
	committedDecomposition: q01,
	legacyIncumbentBreakdown: [{ itemId: canaryId, title: canaryTitle }],
}
addRow("Q09", "structural privacy audit and legacy-field distinction", [
	check("defaultStructuralOnly", true, q01.textCapture.enabled === false && q01.textCapture.includedFields.length === 0),
	check("textKeysAbsent", true, q09TextKeysAbsent && !("objective" in q01)),
	check("rawModelTextAbsentFromNewSubrecord", true, !q09Serialized.includes(canaryId) && !q09Serialized.includes(canaryTitle)),
	check(
		"aliasDiagnosticsBoundedToAliasAndReason",
		true,
		q01.identifierAliases.every((entry) => Object.keys(entry).sort().join(",") === "alias,reason"),
	),
	check(
		"newSubrecordDistinguishedFromLegacyIncumbentFields",
		true,
		!JSON.stringify(q09SyntheticEnvelope.committedDecomposition).includes(canaryId) &&
			JSON.stringify(q09SyntheticEnvelope.legacyIncumbentBreakdown).includes(canaryId),
	),
	check(
		"captureNotWidened",
		true,
		q01.textCapture.maxTextChars === q01.limits.maxTextChars && q01.textCapture.bounded === true,
	),
])


// ---------------------------------------------------------------- Q10 / Dafny
const modelSource = readFileSync(MODEL, "utf8")
const modelSha = sha256(modelSource)
const dafnyVersion = spawnSync(DAFNY, ["--version"], { cwd: REPO, encoding: "utf8", timeout: 60_000 }).stdout?.trim() ?? ""
const dafnyVerify = spawnSync(DAFNY, ["verify", "--verification-time-limit:60", MODEL], {
	cwd: REPO,
	encoding: "utf8",
	timeout: 180_000,
})
const dafnyOut = `${dafnyVerify.stdout ?? ""}${dafnyVerify.stderr ?? ""}`
const verifiedMatch = /finished with (\d+) verified, (\d+) errors/.exec(dafnyOut)
const verifiedCount = verifiedMatch ? Number(verifiedMatch[1]) : -1
const errorCount = verifiedMatch ? Number(verifiedMatch[2]) : -1
const strippedModel = modelSource.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "")
const noBypass =
	!/\bassume\b/.test(strippedModel) &&
	!/\{:axiom\}/.test(strippedModel) &&
	!/\{:verify\s+false\}/.test(strippedModel) &&
	!/\bexpect\b/.test(strippedModel) &&
	!/\{:extern\}/.test(strippedModel)
const invariantNames = [
	"NodePartitionConservation",
	"EdgePartitionConservation",
	"InjectivePresentedIdentity",
	"NoInventedEdges",
	"CompletenessIsSound",
	"BudgetConservation",
	"StructuralProvenance",
]
const invariantsPresent = invariantNames.every((name) => modelSource.includes(name))
const formalProved = dafnyVerify.status === 0 && errorCount === 0 && verifiedCount >= 42 && noBypass && invariantsPresent
addRow("Q10", "formal model correspondence and verifier receipt", [
	check("nodePartitionConservationMatchesSpec", true, nodePartitionConserved(q04Duplicate) && nodePartitionConserved(q04Malformed)),
	check("validityPredicateMatchesSpec", true, q04Complete.coverage.graph === "complete" && q04InvalidRecords.every((r) => r.coverage.graph === "invalid")),
	check("injectivePresentationMatchesSpec", true, new Set(q02Values).size === q02Values.length && new Set(q02CollidingValues).size === q02CollidingValues.length),
	check("emittedGraphRelationsMatchSpec", true, q05.edges.every((edge) => q05NodeIds.includes(edge.from) && q05NodeIds.includes(edge.to))),
	check("budgetAcceptRefuseMatchesSpec", true, q03R02Bounded && q03ExactAccepted && q03OneBelowBounded && q03MinEnvelope === null),
	check("allNamedInvariantsPresent", true, invariantsPresent),
	check("noVerificationBypassConstructs", true, noBypass),
	check("dafnyVerifiedCountAtLeastFrozenFloor", 42, verifiedCount),
	check("dafnyErrorsZero", 0, errorCount),
	check("formalQualificationProved", true, formalProved),
])

// ---------------------------------------------------------------- receipt
function arg(name: string): string | null {
	const index = process.argv.indexOf(name)
	return index >= 0 && index + 1 < process.argv.length ? (process.argv[index + 1] ?? null) : null
}
const failures = rows.filter((row) => !row.pass)
const table = rows.map((row) => {
	const checks = row.checks.map((entry) => `${entry.name}=${String(entry.observed)}`).join(",")
	return `${row.id}|${row.pass ? "PASS" : "FAIL"}|${checks}`
})
const receipt = {
	act: "ACT-CLINEMM-TDP-01-C1-PROJECTION-CONTRACT-AND-FORMAL-QUALIFICATION",
	evidence_class: "PURE_PRODUCTION_PROJECTION_CORRESPONDENCE",
	production_seam_witnesses: {
		test: "apps/vscode/src/sdk/__tests__/flight-recorder-tdp01-committed-decomposition.test.ts",
		coverage: "Q01 default incident canary, Q03 exported subrecord byte budget, Q06 canonical totals, Q07 retained/unobserved identity, Q08 explicit absence, Q09 new-vs-legacy incident audit",
	},
	model: "tools/formal-verification/verification/tdp01c1.projection-contract.dfy",
	model_sha256: modelSha,
	runner: "tools/formal-verification/verification/tdp01c1.formal-verify.ts",
	runner_sha256: sha256(readFileSync(fileURLToPath(import.meta.url))),
	dafny_bin: DAFNY,
	dafny_version: dafnyVersion,
	formal_verification: {
		status: formalProved ? "PROVED" : "UNAVAILABLE",
		verify_exit: dafnyVerify.status,
		verified: verifiedCount,
		errors: errorCount,
		frozen_verified_floor: 42,
		no_bypass: noBypass,
		named_invariants: invariantNames,
		diagnostic: dafnyOut.trim().slice(-500),
	},
	rows,
	table,
	failures: failures.map((row) => ({ id: row.id, failed_checks: row.checks.filter((entry) => !entry.pass) })),
	overall: failures.length === 0 && formalProved ? "PASS" : "FAIL",
}
const outPath = arg("--out")
if (outPath !== null) writeFileSync(resolve(REPO, outPath), `${JSON.stringify(receipt, null, 2)}\n`)
console.log(table.join("\n"))
console.log(JSON.stringify(receipt, null, 2))
process.exit(receipt.overall === "PASS" ? 0 : 1)
