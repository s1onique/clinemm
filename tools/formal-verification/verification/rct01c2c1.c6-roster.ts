// ACT-CLINEMM-RCT-01-C2-C1-C6 — FROZEN EXTRACTION CORRESPONDENCE ROSTER.
//
// QUALIFICATION-ONLY; PRODUCTION_DELTA=NONE. Replaces the missing extraction
// roster (NOT the extractor): every key below is FROZEN BEFORE any comparison
// is observed, together with its originating fixture, its input evidence class
// and the fields that will be compared. No family is aggregated into one PASS
// boolean; every named incumbent case is preserved as its own key.
//
// The emitted artifact records the exact admitted-source manifest (git blob +
// SHA-256 of every frozen production/model/fixture subject) observed at ENTRY.
//
// Usage: bun rct01c2c1.c6-roster.ts [--out <file>]
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, "..", "..", "..")

/** How the production observation for a key was actually obtained. */
export type C6EvidenceClass =
	| "PURE_UNIT" // pure production extractor, synthetic endpoints, no I/O
	| "SYNTHETIC_REAL" // real recorder/export boundary, synthetic stimulus
	| "REAL_PRODUCTION_SEAM" // real coordinator + compiled Elm kernel + durable sidecar

export type C6RelationClass =
	| "COMPILED_CORRESPONDENCE" // model answer and production answer are BOTH computed and compared
	| "EXTERNAL_PREMISE" // independently observed production-side premise, not a modelled decision

export interface C6RosterKey {
	readonly key: string
	readonly family: string
	readonly originatingTest: string
	readonly evidenceClass: C6EvidenceClass
	readonly relationClass: C6RelationClass
	readonly comparedFields: readonly string[]
}

const AFFECTED_TEST = "apps/vscode/src/sdk/task-work-ledger/affected-references.test.ts"
const TDP02_TEST = "apps/vscode/src/sdk/__tests__/task-work-ledger.evolution-timeline.tdp02.test.ts"
const A = (s: string): string => `${AFFECTED_TEST} :: ${s}`
const T = (s: string): string => `${TDP02_TEST} :: ${s}`
const PU: C6EvidenceClass = "PURE_UNIT"
const SR: C6EvidenceClass = "SYNTHETIC_REAL"
const RPS: C6EvidenceClass = "REAL_PRODUCTION_SEAM"
const CC: C6RelationClass = "COMPILED_CORRESPONDENCE"
const EP: C6RelationClass = "EXTERNAL_PREMISE"
const K = (
	key: string,
	family: string,
	originatingTest: string,
	evidenceClass: C6EvidenceClass,
	relationClass: C6RelationClass,
	comparedFields: readonly string[],
): C6RosterKey => ({ key, family, originatingTest, evidenceClass, relationClass, comparedFields })

export const C6_ROSTER: readonly C6RosterKey[] = [
	// ---- X01: real acknowledged root decomposition, then nested decomposition.
	K("X01.root", "X01", T("X-RED1: an acknowledged decomposition records root + both new items"), RPS, CC, ["status", "identities", "distinct", "sorted"]),
	K("X01.nested", "X01", T("X-RED1 (nested decomposition excludes the untouched sibling)"), RPS, CC, ["status", "identities", "distinct", "sorted", "siblingExcluded"]),

	// ---- X02: real lost-acknowledgement path.
	K("X02.pre-reconcile-absence", "X02", T("X-RED2: a lost acknowledgement records nothing committed until exact adoption"), RPS, EP, ["committedPayloadsBeforeReconcile", "committedEventsBeforeReconcile", "uniqueCommits"]),
	K("X02.reconciled-delta", "X02", T("X-RED2 (exactly one reconciled event with the exact durable delta)"), RPS, CC, ["status", "identities", "distinct", "reconciledEventCount", "reconciledFlag"]),
	K("X02.durable-vs-restore", "X02", T("X-RED2 (previous/adopted durable endpoint captured independently)"), RPS, EP, ["previousEndpointIdentities", "adoptedEndpointIdentities", "revisions", "restoreNormalizedView"]),

	// ---- X03: only a certified advancing commit carries affected evidence.
	K("X03.baseline-not-applicable", "X03", T("X03a (baseline/initialize is explicitly NOT APPLICABLE)"), RPS, CC, ["status", "identities"]),
	K("X03.refusal-noncommit", "X03", T("X03a (a kernel refusal certifies NO delta)"), RPS, CC, ["status", "identities", "committedPayloadCount"]),
	K("X03.fail-before-persist", "X03", T("X03b (fail-before-persistence and not-persisted reconciliation)"), RPS, EP, ["commitOutcome", "committedPayloadCount", "uniqueCommits", "notAppliedEventPresent"]),
	K("X03.ack-unresolved", "X03", T("Q03: an acknowledgement mismatch is recorded unresolved, NOT a committed transition"), RPS, CC, ["status", "identities"]),
	K("X03.no-item-change-known-empty", "X03", T("X03a (a real acknowledged no-item-change commit is KNOWN-EMPTY)"), RPS, CC, ["status", "identities", "omitted"]),
	// ---- X04a-j: existing pure extractor cases, each named case preserved.
	K("X04a.added-removed", "X04a", A("X04a: added and removed identities are affected"), PU, CC, ["status", "identities"]),
	K("X04b.known-empty", "X04b", A("X04b: an identical endpoint pair is a CERTIFIED KNOWN-EMPTY set"), PU, CC, ["status", "identities"]),
	K("X04b.missing-before-unavailable", "X04b", A("X04b (a comparison without a valid before endpoint is UNKNOWN)"), PU, CC, ["status", "identities"]),
	K("X04c.same-count-rewire", "X04c", A("X04c: a SAME-COUNT edge rewire affects BOTH endpoints"), PU, CC, ["status", "identities"]),
	K("X04d.relation-removal", "X04d", A("X04d: a relation REMOVAL affects both endpoints; an unrelated item stays excluded"), PU, CC, ["status", "identities"]),
	K("X04e.owner-change", "X04e", A("X04e (an owner change implicates the old AND new existing owner)"), PU, CC, ["status", "identities"]),
	K("X04e.quantum-only-quiet", "X04e", A("X04e (a quantum-only change implicates nobody)"), PU, CC, ["status", "identities"]),
	K("X04f.item-fact-change", "X04f", A("X04f: per-item facts are quiet unless the AUTHORITATIVE value changed"), PU, CC, ["status", "identities"]),
	K("X04f.quiet-values", "X04f", A("X04f (quiet values stay out of the affected set)"), PU, CC, ["status", "identities"]),
	K("X04g.permutation", "X04g", A("X04g: array order and JSON property order never change the answer"), PU, CC, ["status", "identities"]),
	K("X04h.duplicate-endpoint", "X04h", A("X04h (duplicate item identity)"), PU, CC, ["status"]),
	K("X04h.blank-endpoint", "X04h", A("X04h (blank item identity)"), PU, CC, ["status"]),
	K("X04h.scope-mismatch", "X04h", A("X04h (scope mismatch)"), PU, CC, ["status"]),
	K("X04h.revision-not-advancing", "X04h", A("X04h (non-advancing revision pair)"), PU, CC, ["status"]),
	K("X04h.missing-after", "X04h", A("X04h (missing after endpoint)"), PU, CC, ["status"]),
	K("X04h.maintained-counter-missing", "X04h", A("X04h (maintained allocation counters with a missing item counter)"), PU, CC, ["status"]),
	K("X04h.legacy-untracked-comparable", "X04h", A("X04h (a legacy snapshot is truthfully compared)"), PU, CC, ["status", "identities"]),
	K("X04i.baseline", "X04i", A("X04i: baseline/initialize is explicitly NOT APPLICABLE"), PU, CC, ["status", "identities"]),
	K("X04j.legacy-unknown-vs-zero", "X04j", A("X04j: legacy unknown allocation counters are distinct from a committed zero"), PU, CC, ["status", "identities"]),
	// ---- X05a-f: existing recorder cases.
	K("X05a.dedupe-before-cap", "X05a", A("X05a: dedupe-before-cap yields the exact known partition emitted + omitted"), SR, CC, ["distinctKnown", "admitted", "omitted", "cap", "countsFromRawPopulation"]),
	K("X05b.aliases-deterministic", "X05b", A("X05b: deterministic aliases independent of input order"), SR, CC, ["aliasSet", "orderIndependent"]),
	K("X05b.raw-identity-nonleak", "X05b", A("X05b (no raw identity is serialized)"), SR, EP, ["rawIdentitySerialized", "aliasShape"]),
	K("X05c.overlong-omitted", "X05c", A("X05c: an overlong/multibyte identity is omitted and COUNTED"), SR, CC, ["admitted", "omitted", "reasonPresent", "rawBytesExported"]),
	K("X05c.reference-omission", "X05c", A("X05c (reference omission is counted, never upgraded)"), SR, CC, ["admitted", "omitted", "reasonPresent"]),
	K("X05d.duplicate-idempotent", "X05d", A("X05d (a duplicate delivery is idempotent)"), SR, CC, ["eventCount", "duplicates", "conflicts", "admitted"]),
	K("X05d.conflict-classified-nonoverwrite", "X05d", A("X05d (a conflicting affected observation is classified, not overwritten)"), SR, CC, ["conflicts", "reasonPresent", "retainedAdmitted", "retainedOmitted"]),
	K("X05e.unavailable-vs-known-empty", "X05e", A("X05e: an unavailable delivery never invents a set; known-empty is a different statement"), SR, CC, ["status", "admitted", "omitted"]),
	K("X05f.export-utf8-count-conservation", "X05f", A("X05f: whole-envelope UTF-8 budgeting stays truthful"), SR, EP, ["budgetBound", "retained", "emittedPlusOmitted", "roundTripEqual"]),
	K("X05f.rebudget-no-restore", "X05f", A("X05f (a repeated budget never restores evidence)"), SR, CC, ["secondPassEventCount", "firstPassEventCount", "baseEventCount", "subsetConserved"]),

	// ---- X05 count/length discrimination: exact 8-ref cap, UTF-16 128 boundary.
	K("X05g.cap-eight-refs", "X05g", A("X05a (exact 8-ref cap; counts derived from the full raw population)"), SR, CC, ["distinctKnown", "admitted", "omitted", "cap", "countsFromRawPopulation"]),
	K("X05g.utf16-128-boundary-64-astral", "X05g", A("X05c (64 astral characters = 128 UTF-16 code units, admitted)"), SR, CC, ["codeUnitLen", "representable", "admitted", "omitted"]),
	K("X05g.utf16-128-boundary-65-astral", "X05g", A("X05c (65 astral characters = 130 UTF-16 code units, omitted)"), SR, CC, ["codeUnitLen", "representable", "admitted", "omitted"]),
	K("X05g.dedup-and-unjoinable-conservation", "X05g", A("X05c (dedup and unjoinable/omitted conservation)"), SR, CC, ["distinctKnown", "admitted", "omitted", "unjoinablePositive", "conservationHolds"]),

	// ---- X06: observer failure vs uninstrumented control.
	K("X06.control-uninstrumented", "X06", T("X06 (uninstrumented authority control)"), RPS, EP, ["commitOutcome", "durableModelIdentities"]),
	K("X06.observer-failure-authority-outcome", "X06", T("X06: a throwing recordCommitted cannot change the commit outcome"), RPS, EP, ["commitOutcome", "injectedFailureObserved", "matchesControlOutcome"]),
	K("X06.observer-failure-durable-state", "X06", T("X06 (durable state identical to the uninstrumented authority)"), RPS, EP, ["durableModelEqual", "revision"]),
	K("X06.observer-failure-truthful-coverage", "X06", T("X06 (the observer failure is truthfully reported, not hidden)"), RPS, EP, ["timelineObservation", "reasonPresent", "hiddenSuccessfulObservation"]),

	// ---- R1 / R1b: lossless typed relation identity.
	K("R1.pipe-identity-affected-set", "R1", T("R1: decomposing a container into an item that DEPENDS on a pipe-bearing identity"), RPS, CC, ["status", "identities", "noSplitFragments", "unrelatedExcluded"]),
	K("R1b.relation-collision", "R1b", A("R1b: a delimiter-colliding pair of relations is NOT a quiet change"), PU, CC, ["status", "identities"]),

	// ---- R2: yield-only change plus unchanged negative.
	K("R2.yield-only-change", "R2", A("R2: a yieldCount change alone is an authoritative per-item fact delta"), PU, CC, ["status", "identities"]),
	K("R2.unchanged-negative", "R2", A("R2 (unchanged yieldCount: certified known-empty)"), PU, CC, ["status", "identities"]),

	// ---- R3: condition PRESENCE (never prose).
	K("R3.condition-presence-change", "R3", A("R3: verificationCondition presence is an authoritative per-item fact"), PU, CC, ["status", "identities"]),
	K("R3.presence-unchanged-text-change", "R3", A("R3 (presence-preserving text change is not a new text detector)"), PU, CC, ["status", "identities"]),
	K("R3.blank-whitespace-absent", "R3", A("R3 (blank/whitespace condition is ABSENT per trimmed semantics)"), PU, CC, ["status", "identities", "presenceBefore", "presenceAfter"]),

	// ---- R4: maintained endpoint requiring allocation facts.
	K("R4.before-only-missing", "R4", A("R4 (BEFORE-only missing allocation facts)"), PU, CC, ["status"]),
	K("R4.after-only-missing", "R4", A("R4 (AFTER-only missing allocation facts)"), PU, CC, ["status"]),
	K("R4.maintained-known-zero", "R4", A("R4 (a genuine maintained known-zero pair is truthfully compared)"), PU, CC, ["status", "identities"]),
	K("R4.legacy-untracked-unknown", "R4", A("R4 (legacy NOT-maintained unknown counters stay comparable)"), PU, CC, ["status", "identities"]),

	// ---- R5: explicit known with absent population vs present [].
	K("R5.known-absent-population", "R5", A("R5 (explicit known with an ABSENT reference population is downgraded unavailable)"), SR, CC, ["status", "admitted", "omitted"]),
	K("R5.known-malformed-non-array", "R5", A("R5 (malformed non-array population)"), SR, CC, ["status", "admitted", "omitted"]),
	K("R5.known-present-empty", "R5", A("R5 (explicit present [] is STILL certified known-empty)"), SR, CC, ["status", "admitted", "omitted"]),
]

export interface C6ManifestEntry {
	readonly path: string
	readonly role: string
	/** Frozen expectation where the ACT or the incumbent evidence fixes it. */
	readonly expectedBlob?: string
	readonly blob: string
	readonly sha256: string
	readonly matchesExpectation: boolean | null
}

export const C6_MANIFEST_PATHS: ReadonlyArray<{
	readonly path: string
	readonly role: string
	readonly expectedBlob?: string
}> = [
	// Production. PRODUCTION_DELTA=NONE: every identity must stay unchanged.
	{ path: "apps/vscode/src/sdk/task-work-ledger/affected-references.ts", role: "production_extractor", expectedBlob: "eeb23d840d47ae0fabfa24f714705de87be932ec" },
	{ path: "apps/vscode/src/sdk/task-work-ledger/evolution-timeline.ts", role: "production_timeline", expectedBlob: "8d2a113d5ea18437ce44df7d2ca3e89628f7e953" },
	// Bound at ENTRY: this checkout integrates unrelated coordinator drift, so the
	// admitted coordinator identity is the OBSERVED one and is recorded verbatim.
	{ path: "apps/vscode/src/sdk/task-work-ledger/coordinator.ts", role: "production_coordinator", expectedBlob: "cd221070489992288772ad4031a1166e2ca30546" },
	// Existing fixtures reused (never rewritten).
	{ path: "apps/vscode/src/sdk/task-work-ledger/affected-references.test.ts", role: "fixture_pure_extractor_and_recorder" },
	{ path: "apps/vscode/src/sdk/__tests__/task-work-ledger.evolution-timeline.tdp02.test.ts", role: "fixture_connected_production_seam" },
	// Extraction model + incumbent oracle/runner.
	{ path: "tools/formal-verification/verification/rct01c2c1.affected-references.dfy", role: "extraction_model", expectedBlob: "7010f8b21e7b6d61e0729ac8888a5b10da6e9095" },
	{ path: "tools/formal-verification/verification/rct01c2c1.oracle-harness.dfy", role: "incumbent_oracle_harness", expectedBlob: "020b43afa100524a83e589b5bc59f6725e4e6581" },
	{ path: "tools/formal-verification/verification/rct01c2c1.formal-verify.ts", role: "incumbent_d1_d2_runner", expectedBlob: "a5e9fcd300d6965c6246b67f26ac92858caceb2e" },
	{ path: "tools/formal-verification/verification/rct01c2c1.mutants.ts", role: "incumbent_mutants", expectedBlob: "79feb44106d4d7b829e5b8df6d74927210b4386a" },
	// C5 D3 evidence: must remain byte-identical.
	{ path: "tools/formal-verification/verification/rct01c2c1.d3-decision-harness.dfy", role: "c5_d3_harness", expectedBlob: "7e5e6b41d7c37b09c9e09a016009d033a205ea03" },
	{ path: "tools/formal-verification/verification/rct01c2c1.d3-decision-witness.dfy", role: "c5_d3_witness", expectedBlob: "5497774d18873881c6cd4ee3f5299fc4c1445913" },
	{ path: "tools/formal-verification/verification/rct01c2c1.d3-decision.ts", role: "c5_d3_runner", expectedBlob: "5632decf9e87b0d53512a3ed4d9c945d7751008f" },
	{ path: "tools/formal-verification/verification/rct01c2c1.d3-decision-receipt.json", role: "c5_d3_receipt", expectedBlob: "4c9b938a60f6939ffb3f280d981300df246e0147" },
	{ path: "tools/formal-verification/verification/rct01c2c1.d3-mutants.ts", role: "c5_d3_mutants", expectedBlob: "d37d62d252c723138797bfbd80bb19e70ab40582" },
	{ path: "tools/formal-verification/verification/rct01c2c1.d3-mutants-receipt.json", role: "c5_d3_mutants_receipt", expectedBlob: "01d6aaf450438be197aa24ceba3fe79aa1236b93" },
	// R05-A incumbent contract + runner (CLOSED_PRESERVED evidence).
	{ path: "tools/formal-verification/verification/tdp02c1.evolution-timeline-contract.dfy", role: "r05a_model", expectedBlob: "9aa7325a9b12c72b8b35b705a26b3beaa9305219" },
	{ path: "tools/formal-verification/verification/tdp02c1.formal-verify.ts", role: "r05a_runner" },
	{ path: "tools/formal-verification/verification/tdp02c1.r05a.production-mutants.ts", role: "r05a_production_mutants" },
]

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}
function gitBlobHash(text: string): string {
	return createHash("sha1").update(`blob ${Buffer.byteLength(text, "utf8")}\0`, "utf8").update(text, "utf8").digest("hex")
}

export function observeManifest(): C6ManifestEntry[] {
	return C6_MANIFEST_PATHS.map((entry) => {
		const text = readFileSync(join(REPO, entry.path), "utf8")
		const blob = gitBlobHash(text)
		return {
			path: entry.path,
			role: entry.role,
			...(entry.expectedBlob === undefined ? {} : { expectedBlob: entry.expectedBlob }),
			blob,
			sha256: sha256(text),
			matchesExpectation: entry.expectedBlob === undefined ? null : blob === entry.expectedBlob,
		}
	})
}

export function buildRosterArtifact() {
	const manifest = observeManifest()
	const keysByFamily: Record<string, number> = {}
	for (const k of C6_ROSTER) keysByFamily[k.family] = (keysByFamily[k.family] ?? 0) + 1
	return {
		actId: "ACT-CLINEMM-RCT-01-C2-C1-C6-EXACT-EXTRACTION-ROSTER-AND-EXECUTABLE-CORRESPONDENCE-01",
		artifact: "C6_FROZEN_EXTRACTION_ROSTER",
		qualificationOnly: true,
		productionDelta: "NONE",
		frozenBeforeComparison: true,
		keyCount: C6_ROSTER.length,
		keysByFamily,
		keys: C6_ROSTER,
		manifest,
		manifestAllExpectationsMet: manifest.every((m) => m.matchesExpectation !== false),
	}
}

if (import.meta.main) {
	const artifact = buildRosterArtifact()
	const outIndex = process.argv.indexOf("--out")
	const text = `${JSON.stringify(artifact, null, "\t")}\n`
	if (outIndex >= 0 && outIndex + 1 < process.argv.length) {
		writeFileSync(process.argv[outIndex + 1]!, text)
		console.log(`C6_ROSTER_WRITTEN keys=${artifact.keyCount} manifest=${artifact.manifest.length}`)
	} else {
		process.stdout.write(text)
	}
	if (!artifact.manifestAllExpectationsMet) {
		console.error("C6_ROSTER_MANIFEST_MISMATCH")
		process.exitCode = 1
	}
}
