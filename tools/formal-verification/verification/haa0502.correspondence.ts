/**
 * ACT-CLINEMM-HAA-05-02 — EXECUTABLE CORRESPONDENCE for the bounded MYC
 * recall-provenance model.
 *
 * Three-way check over ONE finite grid:
 *   1. an INDEPENDENT expected-outcome oracle (hand-derived from the
 *      contract, written here);
 *   2. the Dafny model's own verified oracle literals (the `.dfy` must
 *      contain the same expected outcome textually, and that file was
 *      verified with `dafny verify` — 0 errors);
 *   3. the REAL production seam (`myc-recall-provenance.ts`) executed on the
 *      same inputs.
 *
 * A mismatch exits non-zero. The scope is FINITE and bounded: it establishes
 * correspondence for the grid below and nothing about cryptography, backend
 * isolation, network containment or model behaviour.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
	buildMycRecallProvenance,
	computeMycRecallContentSha256,
	resolveMycRecallContributionProvenance,
} from "../../../apps/vscode/src/sdk/myc-recall-provenance"

const HERE = __dirname
const DFY = join(HERE, "haa0502.myc-recall-provenance.dfy")
const dfyText = readFileSync(DFY, "utf8")

let failures = 0
const rows: string[] = []

function check(label: string, actual: string, expected: string) {
	const ok = actual === expected
	if (!ok) failures += 1
	rows.push(`${ok ? "MATCH" : "MISMATCH"} | ${label} | oracle=${expected} | actual=${actual}`)
}

function checkInDafny(label: string, literal: string) {
	const present = dfyText.includes(literal)
	if (!present) failures += 1
	rows.push(`${present ? "DAFNY_LITERAL_PRESENT" : "DAFNY_LITERAL_MISSING"} | ${label} | ${literal}`)
}

// --- 0. Audit: the model carries no proof bypass -------------------------
// The scan covers CODE lines only (a `//` comment may legitimately NAME the
// constructs this model is required not to use).
const codeLines = dfyText
	.split("\n")
	.filter((line) => !line.trimStart().startsWith("//"))
	.join("\n")
for (const forbidden of ["assume ", "axiom ", "verify false"]) {
	const present = codeLines.includes(forbidden)
	if (present) failures += 1
	rows.push(`${present ? "AUDIT_FAIL" : "AUDIT_OK"} | no '${forbidden.trim()}'`)
}

// --- 1. Acquisition grid -------------------------------------------------
const TEXT = "benign-recall-body"
const occ = { sessionId: "session-x", occurrenceTs: 7 }

const acqComplete = buildMycRecallProvenance({
	...occ,
	serverName: "myc",
	toolName: "myc_prime",
	consumedText: TEXT,
	cwd: "/tmp/ws",
})
check("acq_complete.availability", acqComplete.availability, "complete")
check("acq_complete.sourceClass", acqComplete.sourceClass, "recalled_background_data")
check("acq_complete.authorization", acqComplete.authorization, "none")
check("acq_complete.scopeKind", acqComplete.requestedScope.kind, "workspace")
check("acq_complete.scopeKnown", String(acqComplete.requestedScope.scopeSha256 !== undefined), "true")
check("acq_complete.digest", String(acqComplete.consumedContentSha256 !== undefined), "true")
checkInDafny("acq_complete", "BuildRecord(occ, true, Scope(WorkspaceScope, true)).availability == Complete")

const acqRepo = buildMycRecallProvenance({
	...occ,
	toolName: "myc_prime",
	consumedText: TEXT,
	repo: "benign-repo",
})
check("acq_complete_repo.availability", acqRepo.availability, "complete")
check("acq_complete_repo.scopeKind", acqRepo.requestedScope.kind, "repo")
checkInDafny("acq_complete_repo", "BuildRecord(occ, true, Scope(RepoScope, true)).availability == Complete")

const acqNoScope = buildMycRecallProvenance({ ...occ, toolName: "myc_prime", consumedText: TEXT })
check("acq_no_scope.availability", acqNoScope.availability, "partial")
check("acq_no_scope.scopeKind", acqNoScope.requestedScope.kind, "unspecified")
checkInDafny("acq_no_scope", "BuildRecord(occ, true, Scope(UnspecifiedScope, false)).availability == Partial")

const acqNoDigest = buildMycRecallProvenance({ ...occ, toolName: "myc_prime", cwd: "/tmp/ws" })
check("acq_no_content_digest.availability", acqNoDigest.availability, "unavailable")
checkInDafny("acq_no_content_digest", "BuildRecord(occ, false, Scope(WorkspaceScope, true)).availability == Unavailable")

// --- 2. Contribution grid ------------------------------------------------
const recorded = { sessionId: "session-x", ts: 7, text: TEXT, provenance: acqComplete }
const res = resolveMycRecallContributionProvenance(recorded, "session-x")
check("contrib_consistent.availability", res.availability, "complete")
check("contrib_consistent.binding", res.binding, "consistent")
check("contrib_consistent.digest", String(res.consumedContentSha256 !== undefined), "true")
checkInDafny("contrib_consistent", "ResolveContribution(occ, Provides(complete), true).availability == Complete")

const foreign = buildMycRecallProvenance({
	sessionId: "session-x",
	occurrenceTs: 8,
	toolName: "myc_prime",
	consumedText: TEXT,
	cwd: "/tmp/ws",
})
const idInconsistent = resolveMycRecallContributionProvenance(
	{ sessionId: "session-x", ts: 7, text: TEXT, provenance: foreign },
	"session-x",
)
check("contrib_identity_inconsistent.availability", idInconsistent.availability, "unavailable")
check("contrib_identity_inconsistent.binding", idInconsistent.binding, "inconsistent")
check("contrib_identity_inconsistent.digestPresent", String(idInconsistent.consumedContentSha256 !== undefined), "false")
check("contrib_identity_inconsistent.scopeKnown", String(idInconsistent.requestedScope.kind !== "unspecified"), "false")
checkInDafny(
	"contrib_identity_inconsistent",
	"ResolveContribution(occ, Provides(foreignRec), true).availability == Unavailable",
)

const digestInconsistent = resolveMycRecallContributionProvenance(
	{
		sessionId: "session-x",
		ts: 7,
		text: TEXT,
		provenance: { ...acqComplete, consumedContentSha256: computeMycRecallContentSha256("other") },
	},
	"session-x",
)
check("contrib_digest_inconsistent.availability", digestInconsistent.availability, "unavailable")
check("contrib_digest_inconsistent.binding", digestInconsistent.binding, "inconsistent")
checkInDafny(
	"contrib_digest_inconsistent",
	"ResolveContribution(occ, Provides(complete), false).availability == Unavailable",
)

const missing = resolveMycRecallContributionProvenance({ sessionId: "session-x", ts: 7, text: TEXT }, "session-x")
check("contrib_missing_provenance.availability", missing.availability, "unavailable")
check("contrib_missing_provenance.binding", missing.binding, "unestablished")
checkInDafny("contrib_missing_provenance", "ResolveContribution(occ, NoProvenance, true).availability == Unavailable")

const partialRes = resolveMycRecallContributionProvenance(
	{ sessionId: "session-x", ts: 7, text: TEXT, provenance: acqNoScope },
	"session-x",
)
check("contrib_consistent_partial.availability", partialRes.availability, "partial")
checkInDafny("contrib_consistent_partial", "ResolveContribution(occ, Provides(partialRec), true).availability == Partial")

// --- 3. Cardinality oracle literals present in the verified model --------
checkInDafny("cardinality_first", "BeforeModel(InjectionState(false, 0), 1, true).appended == 1")
checkInDafny("cardinality_no_prime", "BeforeModel(InjectionState(false, 0), 1, false).appended == 0")
checkInDafny("cardinality_repeat", "BeforeModel(BeforeModel(InjectionState(false, 0), 1, true), 1, true).appended == 1")
checkInDafny("cardinality_later_iteration", "BeforeModel(InjectionState(false, 0), 2, true).appended == 0")

for (const row of rows) console.log(row)
console.log(`CORRESPONDENCE_FAILURES=${failures}`)
process.exit(failures === 0 ? 0 : 1)
