/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C2-C1 — scope adapter CLI.
 *
 * Parameterized on the evidence directory and an INDEPENDENTLY SUPPLIED
 * invocation (subject HEAD/TREE + run id). No historical HERE paths are baked
 * in: every path is resolved from the supplied evidence dir.
 *
 *   bun aa01c3c4c1c2c7c3c2c1.scope-adapter-cli.ts produce   --scope=<id> --evidence-dir=<dir> --subject-head=<40hex> --subject-tree=<40hex> --run-id=<id>
 *   bun aa01c3c4c1c2c7c3c2c1.scope-adapter-cli.ts validate  --scope=<id> --evidence-dir=<dir> --subject-head=<40hex> --subject-tree=<40hex> --run-id=<id>
 *   bun aa01c3c4c1c2c7c3c2c1.scope-adapter-cli.ts negatives --scope=<id> --evidence-dir=<dir> --subject-head=<40hex> --subject-tree=<40hex> --run-id=<id>
 */
import { createHash } from "node:crypto"
import { copyFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import {
	AA01_SCOPE_ADAPTERS,
	aa01ScopeArtifactDescriptor,
	aa01ScopeAssetBytes,
	aa01ScopeSourceRoster,
	validateAa01ScopeAdapter,
	type Aa01ScopeArtifactRef,
	type Aa01ScopeInvocation,
} from "./aa01c3c4c1c2c7c3c2c1.scope-adapters"

const sha256 = (v: Buffer | string): string => createHash("sha256").update(v).digest("hex")

/** Registered role -> evidence-dir file name, per registered scope adapter. */
const ROLE_FILES: Readonly<Record<string, ReadonlyArray<{ role: string; file: string }>>> = {
	"SP-MKT-ROOT-DOWNSTREAM": [
		{ role: "raw-report", file: "mkt-report.json" },
		{ role: "d1-evidence", file: "D1-canonical-positive.evidence.json" },
		{ role: "d1-profile", file: "D1-canonical-positive.profile.txt" },
		{ role: "d2-evidence", file: "D2-raw-fallback-alias.evidence.json" },
		{ role: "d2-profile", file: "D2-raw-fallback-alias.profile.txt" },
		{ role: "d3-evidence", file: "D3-unresolvable-raw-root.evidence.json" },
		{ role: "d4-evidence", file: "D4-isolation.evidence.json" },
	],
	"SP-X14-3D-REAL-PARSER": [
		{ role: "raw-report", file: "vitest-agents-source.json" },
		{ role: "observation", file: "sp-x14-3d-real-observation.json" },
		{ role: "probe-request", file: "sp-x14-3d-real-probe-request.bin" },
		{ role: "probe-response", file: "sp-x14-3d-real-probe-response.bin" },
		{ role: "probe-stderr", file: "sp-x14-3d-real-probe-stderr.bin" },
	],
	"SP-S02-BARRIER": [
		{ role: "raw-report", file: "vitest-agents-source.json" },
		{ role: "observation", file: "sp-s02-barrier-observation.json" },
	],
	"SP-AUTO-IDENTITY-ORDER": [
		{ role: "raw-report", file: "sp-aio-source-bound-report.json" },
		{ role: "observation", file: "sp-aio-identity-order-artifact.json" },
	],
	"SP-QUEUE-PROJECTION-JOIN": [
		{ role: "raw-report", file: "sp-queue-consumer-report.json" },
		{ role: "host-report", file: "sp-queue-host-report.json" },
		{ role: "publication-artifact", file: "sp-queue-publication-artifact.json" },
		{ role: "consumer-out", file: "sp-queue-consumer-out.json" },
	],
	"SP-P06-A2-A7-SCOPE": [
		{ role: "raw-report", file: "vitest-agents-source.json" },
		{ role: "a2-lifecycle-report", file: "vitest-default.json" },
		{ role: "a2-identity-report", file: "sp-aio-source-bound-report.json" },
		{ role: "a2-identity-observation", file: "sp-aio-identity-order-artifact.json" },
		{ role: "a7-s02-observation", file: "sp-s02-barrier-observation.json" },
		{ role: "mkt-report", file: "mkt-report.json" },
		{ role: "mkt-d1-evidence", file: "D1-canonical-positive.evidence.json" },
		{ role: "mkt-d3-evidence", file: "D3-unresolvable-raw-root.evidence.json" },
		{ role: "mkt-d4-evidence", file: "D4-isolation.evidence.json" },
	],
}

function flags(): Map<string, string> {
	const out = new Map<string, string>()
	for (const a of process.argv.slice(3)) {
		const m = /^--([a-z-]+)=(.*)$/.exec(a)
		if (m) out.set(m[1]!, m[2]!)
	}
	return out
}

const mode = process.argv[2] ?? "validate"
const f = flags()
const scopeId = f.get("scope") ?? ""
const evidenceDir = resolve(f.get("evidence-dir") ?? "")
const inv: Aa01ScopeInvocation = {
	head: f.get("subject-head") ?? "",
	tree: f.get("subject-tree") ?? "",
	runId: f.get("run-id") ?? "",
}
if (
	scopeId.length === 0 ||
	evidenceDir.length === 0 ||
	!/^[0-9a-f]{40}$/.test(inv.head) ||
	!/^[0-9a-f]{40}$/.test(inv.tree) ||
	inv.runId.length === 0
) {
	process.stderr.write(
		"FAIL-CLOSED: --scope=<id> --evidence-dir=<dir> --subject-head=<40hex> --subject-tree=<40hex> --run-id=<nonempty> are required\n",
	)
	process.exit(4)
}
const adapter = AA01_SCOPE_ADAPTERS.get(scopeId)
if (adapter === undefined) {
	process.stderr.write(`FAIL-CLOSED: no registered adapter for scope '${scopeId}'\n`)
	process.exit(4)
}

function produce(): void {
	const roleFiles = ROLE_FILES[scopeId]
	if (roleFiles === undefined) {
		process.stderr.write(`produce not implemented for '${scopeId}' in this CLI\n`)
		process.exit(2)
	}
	const artifacts: Aa01ScopeArtifactRef[] = []
	for (const { role, file } of roleFiles) {
		const d = aa01ScopeArtifactDescriptor(evidenceDir, role, file)
		if ("token" in d) {
			process.stderr.write(`PRODUCE_FAILED ${role}: ${d.token}\n`)
			process.exit(1)
		}
		artifacts.push(d)
	}
	const receipt = {
		scope_id: adapter.id,
		parent_row: adapter.parentRow,
		subject: { head: inv.head, tree: inv.tree },
		run_id: inv.runId,
		artifacts,
		sources: aa01ScopeSourceRoster(adapter.id, inv.head),
	}
	const bytes = Buffer.from(`${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
	writeFileSync(join(evidenceDir, adapter.semanticReceipt), bytes)
	process.stdout.write(
		[
			"AA01_SCOPE_SEMANTIC_RECEIPT_PRODUCED=1",
			`SCOPE_ID=${adapter.id}`,
			`SEMANTIC_RECEIPT=${adapter.semanticReceipt}`,
			`SEMANTIC_RECEIPT_SHA256=${sha256(bytes)}`,
			`SUBJECT_HEAD=${inv.head}`,
			`SUBJECT_TREE=${inv.tree}`,
			`RUN_ID=${inv.runId}`,
		].join("\n") + "\n",
	)
}

function scopeNegatives(): Negative[] {
	if (scopeId === "SP-X14-3D-REAL-PARSER") return x14Negatives()
	if (scopeId === "SP-S02-BARRIER") return s02Negatives()
	if (scopeId === "SP-AUTO-IDENTITY-ORDER") return aioNegatives()
	if (scopeId === "SP-QUEUE-PROJECTION-JOIN") return queueNegatives()
	if (scopeId === "SP-P06-A2-A7-SCOPE") return p06Negatives()
	if (scopeId !== "SP-MKT-ROOT-DOWNSTREAM") return []
	return [
		{
			// SEMANTIC contradiction with a self-consistent REHASHED raw profile:
			// the D1 profile is rewritten so it no longer binds the canonical root,
			// the digest is recomputed, and the sidecar classification strings are
			// left UNCHANGED. Rejection must be semantic, never a digest mismatch.
			name: "mkt_rehashed_raw_profile_contradiction",
			semanticBoundary: "D1_CANONICAL_ROOT_NOT_BOUND_IN_RAW_PROFILE",
			rebind: true,
			mutate: (dir) => {
				const profilePath = join(dir, "D1-canonical-positive.profile.txt")
				const d1Path = join(dir, "D1-canonical-positive.evidence.json")
				const d1 = JSON.parse(readFileSync(d1Path, "utf8")) as Record<string, unknown>
				const text = readFileSync(profilePath, "utf8")
				const mutated = text.replace(
					`(subpath "${String(d1.capabilityRoot)}")`,
					`(subpath "/tmp/not-the-canonical-root")`,
				)
				writeFileSync(profilePath, mutated, "utf8")
				d1.profileSha256 = sha256(mutated)
				writeFileSync(d1Path, `${JSON.stringify(d1, null, "\t")}\n`, "utf8")
			},
		},
		{
			name: "mkt_rehashed_sidecar_rule_contradiction",
			semanticBoundary: "D1_SIDECAR_RULE_NOT_RAW_RULE",
			rebind: true,
			mutate: (dir) => {
				const d1Path = join(dir, "D1-canonical-positive.evidence.json")
				const d1 = JSON.parse(readFileSync(d1Path, "utf8")) as Record<string, unknown>
				d1.profileRule = '(allow file-write-create (subpath "/tmp/other-rule"))'
				writeFileSync(d1Path, `${JSON.stringify(d1, null, "\t")}\n`, "utf8")
			},
		},
		{
			name: "mkt_d3_supervisor_on_refusal",
			semanticBoundary: "D3_SUPERVISOR_ON_REFUSAL",
			rebind: true,
			mutate: (dir) => {
				const p = join(dir, "D3-unresolvable-raw-root.evidence.json")
				const d3 = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
				d3.supervisorCount = 1
				writeFileSync(p, `${JSON.stringify(d3, null, "\t")}\n`, "utf8")
			},
		},
		{
			name: "mkt_absent_artifact",
			semanticBoundary: "ARTIFACT_BYTES",
			rebind: false,
			mutate: (dir) => {
				rmSync(join(dir, "D4-isolation.evidence.json"), { force: true })
			},
		},
		{
			name: "mkt_foreign_run_in_receipt",
			semanticBoundary: "RECEIPT_RUN_ID_MISMATCH",
			rebind: false,
			mutate: (dir) => {
				const p = join(dir, adapter.semanticReceipt)
				const receipt = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
				receipt.run_id = "foreign-run-000"
				writeFileSync(p, `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
			},
		},
	]
}

/** Rewrite a JSON evidence asset in `dir` (negatives only). */
function rewriteJsonAsset(dir: string, file: string, fn: (value: Record<string, unknown>) => void): void {
	const p = join(dir, file)
	const value = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
	fn(value)
	writeFileSync(p, `${JSON.stringify(value, null, "\t")}\n`, "utf8")
}

const X14_OBSERVATION = "sp-x14-3d-real-observation.json"
const X14_PROBE_RESPONSE = "sp-x14-3d-real-probe-response.bin"
const S02_OBSERVATION = "sp-s02-barrier-observation.json"

/**
 * SP-X14-3D-REAL-PARSER negatives: every control REHASHES the mutated raw
 * artifact digest into the receipt first, so the rejection can only come from
 * the SEMANTIC boundary and never from a digest mismatch.
 */
function x14Negatives(): Negative[] {
	return [
		{
			name: "x14_rehashed_wrong_source_digest",
			semanticBoundary: "X14_SOURCE_DIGEST_NOT_COMMAND_BYTES",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, X14_OBSERVATION, (obs) => {
					const joined = obs.joinedSource as Record<string, unknown>
					joined.sha256 = "3".repeat(64)
				})
			},
		},
		{
			name: "x14_altered_probe_output",
			semanticBoundary: "X14_PROBE_NOT_LOSSLESS_EQUAL_TO_DECODED_OBJECT",
			rebind: true,
			mutate: (dir) => {
				const p = join(dir, X14_PROBE_RESPONSE)
				const parsed = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
				parsed.parseStatus = "partial"
				writeFileSync(p, JSON.stringify(parsed), "utf8")
			},
		},
		{
			name: "x14_unhardened_plan",
			semanticBoundary: "X14_PLAN_PROFILE_SOURCE",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, X14_OBSERVATION, (obs) => {
					const plan = obs.plan as Record<string, unknown>
					plan.profileSource = "raw_command_profile"
				})
			},
		},
		{
			name: "x14_admission_count_not_one",
			semanticBoundary: "X14_ADMISSION_COUNT_NOT_ONE",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, X14_OBSERVATION, (obs) => {
					const admission = obs.admission as Record<string, unknown>
					admission.executorInvocations = 2
				})
			},
		},
	]
}

/**
 * SP-S02-BARRIER negatives: rehashed semantic contradictions at the named
 * barriers (observer order, mandatory obligation, zero prepare/supervisor) and
 * the local protection identity of the raw observation.
 */
function s02Negatives(): Negative[] {
	return [
		{
			name: "s02_rehashed_swapped_order",
			semanticBoundary: "S02_OBSERVATION_ORDER",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, S02_OBSERVATION, (obs) => {
					const arr = obs.ordered_observations as Array<Record<string, unknown>>
					const tmp = arr[1]!
					arr[1] = arr[2]!
					arr[2] = tmp
				})
			},
		},
		{
			name: "s02_missing_mandatory_obligation",
			semanticBoundary: "S02_DECISION_OBLIGATION_NOT_TYPED",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, S02_OBSERVATION, (obs) => {
					const arr = obs.ordered_observations as Array<Record<string, unknown>>
					arr[0]!.mandatorySeatbeltExecution = false
				})
			},
		},
		{
			name: "s02_nonzero_prepare_or_supervisor",
			semanticBoundary: "S02_NONZERO_SUPERVISOR_ON_UNAVAILABLE",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, S02_OBSERVATION, (obs) => {
					const arr = obs.ordered_observations as Array<Record<string, unknown>>
					const outcome = arr.find((x) => x.stage === "manager-outcome")!
					outcome.supervisors = 1
					const counts = obs.counts as Record<string, unknown>
					counts.supervisors = 1
				})
			},
		},
		{
			name: "s02_relabelled_local_parent_protection",
			semanticBoundary: "S02_LOCAL_PROTECTION_IDENTITY_MISMATCH",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, S02_OBSERVATION, (obs) => {
					obs.parent_row = "C-SEATBELT"
				})
			},
		},
	]
}

/**
 * SP-AUTO-IDENTITY-ORDER negatives: bounded semantic controls on owned COPIES.
 * Every control REHASHES the mutated artifact digest into the receipt first, so
 * rejection at the NAMED semantic boundary is never a checksum mismatch.
 */
const AIO_OBSERVATION = "sp-aio-identity-order-artifact.json"
const AIO_RAW_REPORT = "sp-aio-source-bound-report.json"

function aioNegatives(): Negative[] {
	return [
		{
			name: "aio_missing_required_arm",
			semanticBoundary: "AIO_ARTIFACT_SP_AIO_3_ARMS",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_OBSERVATION, (obs) => {
					const cases = obs.cases as Array<Record<string, unknown>>
					obs.cases = cases.filter(
						(c) => !(c.caseId === "SP-AIO-3" && String(c.scope ?? "").includes("ABA")),
					)
				})
			},
		},
		{
			name: "aio_missing_observation",
			semanticBoundary: "ARTIFACT_BYTES",
			rebind: false,
			mutate: (dir) => {
				rmSync(join(dir, AIO_OBSERVATION), { force: true })
			},
		},
		{
			name: "aio_contradictory_identity",
			semanticBoundary: "AIO1_DECISION",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_OBSERVATION, (obs) => {
					const cases = obs.cases as Array<Record<string, unknown>>
					const one = cases.find((c) => c.caseId === "SP-AIO-1")!
					const events = one.events as Array<Record<string, unknown>>
					const d = events.find((e) => e.kind === "decision" && e.role === "subject")!
					d.decisionKind = "ask"
					d.approved = false
				})
			},
		},
		{
			name: "aio_contradictory_order",
			semanticBoundary: "AIO1_ORDER",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_OBSERVATION, (obs) => {
					const cases = obs.cases as Array<Record<string, unknown>>
					const one = cases.find((c) => c.caseId === "SP-AIO-1")!
					const events = one.events as Array<Record<string, unknown>>
					const d = events.find((e) => e.kind === "decision" && e.role === "subject")!
					const loss = events.find(
						(e) => e.kind === "authority_write" && e.requested === "none" && e.bound === "none",
					)!
					const tmp = d.seq
					d.seq = loss.seq
					loss.seq = tmp
				})
			},
		},
		{
			name: "aio_contradictory_effect",
			semanticBoundary: "AIO1_SUBJECT_COUNT",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_OBSERVATION, (obs) => {
					const cases = obs.cases as Array<Record<string, unknown>>
					const one = cases.find((c) => c.caseId === "SP-AIO-1")!
					const counts = one.counts as Record<string, unknown>
					counts.subjectAdmissions = 1
				})
			},
		},
		{
			name: "aio_wrong_invocation_envelope",
			semanticBoundary: "AIO_OBSERVATION_ENVELOPE_RUN",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_OBSERVATION, (obs) => {
					const env = obs.envelope as Record<string, unknown>
					env.runId = "foreign-qualification-run"
				})
			},
		},
		{
			name: "aio_unrelated_raw_assertion",
			semanticBoundary: "AIO_REPORT_UNEXPECTED_CASE",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_RAW_REPORT, (report) => {
					const files = report.testResults as Array<Record<string, unknown>>
					const suite = files[0]!
					const assertions = suite.assertionResults as Array<Record<string, unknown>>
					assertions.push({ title: "UNRELATED-EXTRA unrelated extra case", status: "passed" })
					report.numTotalTests = Number(report.numTotalTests) + 1
					report.numPassedTests = Number(report.numPassedTests) + 1
				})
			},
		},
		{
			name: "aio_skipped_raw_assertion",
			semanticBoundary: "AIO_REPORT_SKIPPED_CASE_PRESENT",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, AIO_RAW_REPORT, (report) => {
					const files = report.testResults as Array<Record<string, unknown>>
					const suite = files[0]!
					const assertions = suite.assertionResults as Array<Record<string, unknown>>
					assertions[0]!.status = "skipped"
					report.numPendingTests = Number(report.numPendingTests) + 1
					report.numPassedTests = Number(report.numPassedTests) - 1
				})
			},
		},
	]
}

/**
 * SP-QUEUE-PROJECTION-JOIN negatives: bounded semantic controls on owned COPIES
 * of the ACTUAL joined bundle. Every rehashed control REBINDS the mutated
 * artifact digest into the receipt first, so rejection at the NAMED semantic
 * boundary is never a checksum mismatch.
 */
const QUEUE_CONSUMER_REPORT = "sp-queue-consumer-report.json"
const QUEUE_HOST_REPORT = "sp-queue-host-report.json"
const QUEUE_ARTIFACT = "sp-queue-publication-artifact.json"
const QUEUE_CONSUMER_OUT = "sp-queue-consumer-out.json"

function queueNegatives(): Negative[] {
	return [
		{
			name: "queue_rehashed_emission_identity",
			semanticBoundary: "CONSUMER_EMISSION_IDENTITY_MISMATCH",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, QUEUE_CONSUMER_OUT, (out) => {
					const emissions = out.emissions as Array<Record<string, unknown>>
					const aYes = emissions.find((e) => e.role === "A_YES")!
					aYes.approvalRequestId = "foreign-approval-identity-000"
				})
			},
		},
		{
			name: "queue_rehashed_omitted_observation",
			semanticBoundary: "MISSING_QP_OBSERVATION",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, QUEUE_CONSUMER_OUT, (out) => {
					const obs = out.observations as Array<Record<string, unknown>>
					out.observations = obs.filter((o) => o.case !== "QP-4")
				})
			},
		},
		{
			name: "queue_rehashed_contradictory_observation",
			semanticBoundary: "QP_2_REVISION_ROLLBACK",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, QUEUE_CONSUMER_OUT, (out) => {
					const obs = out.observations as Array<Record<string, unknown>>
					const qp2 = obs.find((o) => o.case === "QP-2")!
					const pressure = qp2.replayPressure as Array<Record<string, unknown>>
					pressure[0]!.committedStateVersion = 1
				})
			},
		},
		{
			name: "queue_altered_response_correspondence",
			semanticBoundary: "CONSUMER_EMISSION_DECODE_MISMATCH",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, QUEUE_CONSUMER_OUT, (out) => {
					const emissions = out.emissions as Array<Record<string, unknown>>
					const yes = emissions.find((e) => e.role === "M_YES")!
					const no = emissions.find((e) => e.role === "M_NO")!
					// Copy the NO occurrence's ACTUAL bytes into the YES emission and
					// keep the byte digest/length self-consistent: the bytes no longer
					// correspond to the expected committed response identity.
					yes.bytesBase64 = no.bytesBase64
					yes.sha256 = no.sha256
					yes.byteLength = no.byteLength
				})
			},
		},
		{
			name: "queue_report_substitution",
			semanticBoundary: "QUEUE_REPORT_WITNESS_FILE_COUNT",
			rebind: true,
			mutate: (dir) => {
				// Substitute another green report (the host report) for the
				// canonical registered consumer SCOPE report.
				copyFileSync(join(dir, QUEUE_HOST_REPORT), join(dir, QUEUE_CONSUMER_REPORT))
			},
		},
		{
			name: "queue_rehashed_contradictory_artifact_run_identity",
			semanticBoundary: "RUN_ID_MISMATCH",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, QUEUE_ARTIFACT, (artifact) => {
					artifact.runId = "foreign-artifact-run-000"
				})
			},
		},
		{
			name: "queue_host_report_counter_contradiction",
			semanticBoundary: "QUEUE_HOST_REPORT_TOTAL",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, QUEUE_HOST_REPORT, (report) => {
					report.numTotalTests = 11
				})
			},
		},
		{
			name: "queue_missing_host_report",
			semanticBoundary: "ARTIFACT_BYTES",
			rebind: false,
			mutate: (dir) => {
				rmSync(join(dir, QUEUE_HOST_REPORT), { force: true })
			},
		},
	]
}

/**
 * SP-P06-A2-A7-SCOPE negatives: bounded semantic controls on owned COPIES.
 * Every rehashed control REBINDS the mutated artifact digest into the receipt
 * first, so rejection at the NAMED semantic boundary is never a checksum
 * mismatch. The controls cover the P06 obligations: scope/family/contract
 * contradiction, source/ingress contradiction and observed effect binding.
 */
const P06_RAW_REPORT = "vitest-agents-source.json"
const P06_LIFECYCLE_REPORT = "vitest-default.json"
const P06_AIO_REPORT = "sp-aio-source-bound-report.json"
const P06_AIO_OBSERVATION = "sp-aio-identity-order-artifact.json"
const P06_S02_OBSERVATION = "sp-s02-barrier-observation.json"
const P06_MKT_REPORT = "mkt-report.json"
const P06_MKT_D4 = "D4-isolation.evidence.json"

function p06Negatives(): Negative[] {
	/** Rebind a NAMED receipt's declared artifact digests from the actual bytes. */
	const rebindNamed = (dir: string, file: string): void => {
		const p = join(dir, file)
		const receipt = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
		for (const a of receipt.artifacts as Array<Record<string, unknown>>) {
			const got = aa01ScopeAssetBytes(dir, String(a.file))
			if ("bytes" in got) a.sha256 = sha256(got.bytes)
		}
		writeFileSync(p, `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
	}
	return [
		{
			// SCOPE contradiction: the semantic receipt claims a different parent row.
			name: "p06_wrong_parent_row",
			semanticBoundary: "WRONG_PARENT_ROW",
			rebind: false,
			mutate: (dir) => {
				rewriteJsonAsset(dir, adapter.semanticReceipt, (receipt) => {
					receipt.parent_row = "P15"
				})
			},
		},
		{
			// SOURCE contradiction: a declared committed source digest is false.
			name: "p06_source_roster_contradiction",
			semanticBoundary: "SOURCE_HASH_MISMATCH",
			rebind: false,
			mutate: (dir) => {
				rewriteJsonAsset(dir, adapter.semanticReceipt, (receipt) => {
					const sources = receipt.sources as Array<Record<string, unknown>>
					sources[0]!.sha256 = "2".repeat(64)
				})
			},
		},
		{
			// CONFIG contradiction (the old plain-config defect shape): the C5
			// "raw-report" artifact is swapped for the default-config report.
			name: "p06_wrong_config_suite_set",
			semanticBoundary: "P06_C5_SUITE_SET_MISMATCH",
			rebind: true,
			mutate: (dir) => {
				copyFileSync(join(dir, P06_LIFECYCLE_REPORT), join(dir, P06_RAW_REPORT))
			},
		},
		{
			// A2 readmission case missing from the source-bound raw report.
			name: "p06_a2_readmission_case_missing",
			semanticBoundary: "P06_A2_P09_REQUIRED_CASE_IDENTITY",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, P06_RAW_REPORT, (report) => {
					const files = report.testResults as Array<Record<string, unknown>>
					for (const f of files) {
						const arr = f.assertionResults as Array<Record<string, unknown>>
						f.assertionResults = arr.filter((a) => !String(a.title ?? "").startsWith("A09-11"))
					}
					report.numTotalTests = Number(report.numTotalTests) - 1
					report.numPassedTests = Number(report.numPassedTests) - 1
				})
			},
		},
		{
			// Report/reference substitution: the P06 mkt-report role is another report.
			name: "p06_mkt_report_substitution",
			semanticBoundary: "P06_MKT_SUITE_SET_MISMATCH",
			rebind: true,
			mutate: (dir) => {
				copyFileSync(join(dir, P06_LIFECYCLE_REPORT), join(dir, P06_MKT_REPORT))
			},
		},
		{
			// Report/reference substitution: the P06 a2-identity-report role is not the
			// report the AIO semantic receipt binds.
			name: "p06_a2_identity_report_substitution",
			semanticBoundary: "P06_AIO_REPORT_NOT_THE_SEMANTIC_BOUND_BYTES",
			rebind: true,
			mutate: (dir) => {
				copyFileSync(join(dir, P06_MKT_REPORT), join(dir, P06_AIO_REPORT))
			},
		},
		{
			// OBSERVED EFFECT contradiction (A2): the AIO observation says a stale
			// subject executor ran; both the P06 and AIO receipts are rebound so the
			// rejection is SEMANTIC at the dependency adapter boundary.
			name: "p06_a2_observed_effect_contradiction",
			semanticBoundary: "P06_DEPENDENCY_SCOPE_REJECTED:SP-AUTO-IDENTITY-ORDER",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, P06_AIO_OBSERVATION, (obs) => {
					const cases = obs.cases as Array<Record<string, unknown>>
					const one = cases.find((c) => c.caseId === "SP-AIO-1")!
					const events = one.events as Array<Record<string, unknown>>
					events.push({ seq: 99, kind: "executor", role: "subject", toolCallId: "tc_sp_aio1_a" })
				})
				rebindNamed(dir, "scope-sp-auto-identity-order-receipt.json")
			},
		},
		{
			// OBSERVED EFFECT contradiction (A7/S02): a supervisor ran on refusal.
			name: "p06_a7_s02_supervisor_contradiction",
			semanticBoundary: "P06_DEPENDENCY_SCOPE_REJECTED:SP-S02-BARRIER",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, P06_S02_OBSERVATION, (obs) => {
					const counts = obs.counts as Record<string, unknown>
					counts.supervisors = 1
				})
				rebindNamed(dir, "scope-sp-s02-barrier-receipt.json")
			},
		},
		{
			// OBSERVED EFFECT contradiction (A7/MKT): forged decisions observed.
			name: "p06_a7_mkt_forged_decisions_contradiction",
			semanticBoundary: "P06_DEPENDENCY_SCOPE_REJECTED:SP-MKT-ROOT-DOWNSTREAM",
			rebind: true,
			mutate: (dir) => {
				rewriteJsonAsset(dir, P06_MKT_D4, (d4) => {
					d4.forgedDecisions = 1
				})
				rebindNamed(dir, "scope-sp-mkt-root-downstream-receipt.json")
			},
		},
		{
			// Foreign invocation subject in the semantic receipt envelope.
			name: "p06_foreign_subject_in_receipt",
			semanticBoundary: "RECEIPT_SUBJECT_HEAD_MISMATCH",
			rebind: false,
			mutate: (dir) => {
				rewriteJsonAsset(dir, adapter.semanticReceipt, (receipt) => {
					const subject = receipt.subject as Record<string, unknown>
					subject.head = "0".repeat(40)
				})
			},
		},
		{
			// Absent dependency semantic receipt: P06 stays fail-closed.
			name: "p06_missing_dependency_scope_receipt",
			semanticBoundary: "P06_X14_SEMANTIC_REPORT_REF",
			rebind: false,
			mutate: (dir) => {
				rmSync(join(dir, "scope-sp-x14-3d-real-parser-receipt.json"), { force: true })
			},
		},
	]
}

function negatives(): void {
	report("SCOPE_POSITIVE_CONTROL", validate(evidenceDir))
	const cases = scopeNegatives()
	if (cases.length === 0) {
		process.stderr.write(`no negative controls registered for '${scopeId}'\n`)
		process.exit(2)
	}
	let allRejected = true
	for (const c of cases) {
		const base = mkdtempSync(join(tmpdir(), "aa01-scope-neg-"))
		try {
			if (scopeId === "SP-P06-A2-A7-SCOPE") {
				// The composed P06 scope reuses the OTHER scopes' actual bytes and
				// validates them through their own registered adapters, so an owned
				// copy of the whole evidence directory is required for the control
				// to reach the INTENDED semantic boundary.
				cpSync(evidenceDir, base, { recursive: true })
			} else {
				const receiptPath = join(evidenceDir, adapter.semanticReceipt)
				const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as Record<string, unknown>
				copyFileSync(receiptPath, join(base, adapter.semanticReceipt))
				for (const a of receipt.artifacts as Array<Record<string, unknown>>) {
					const file = String(a.file)
					const src = join(evidenceDir, file)
					if (existsSync(src)) copyFileSync(src, join(base, file))
				}
			}
			c.mutate(base)
			if (c.rebind) rebindArtifactDigests(base)
			const out = validate(base)
			const rejected = !out.ok && out.tokens.some((t) => t.includes(c.semanticBoundary))
			if (!rejected) allRejected = false
			process.stdout.write(
				`NEG_${c.name}=${rejected ? "REJECTED_AS_EXPECTED" : "UNEXPECTED_RESULT"} tokens=${out.tokens.join(",")}\n`,
			)
		} finally {
			rmSync(base, { recursive: true, force: true })
		}
	}
	process.stdout.write(`SCOPE_NEGATIVES_ALL_REJECTED=${allRejected}\n`)
	process.exitCode = allRejected ? 0 : 1
}

if (mode === "produce") produce()
else if (mode === "validate") {
	const out = validate(evidenceDir)
	report("SCOPE_SEMANTIC_VALIDATION", out)
	process.exitCode = out.ok ? 0 : 1
} else if (mode === "negatives") negatives()
else {
	process.stderr.write(`unknown mode '${mode}'\n`)
	process.exit(2)
}

function validate(dir: string): { ok: boolean; tokens: readonly string[] } {
	return validateAa01ScopeAdapter(scopeId, dir, inv)
}


function report(label: string, out: { ok: boolean; tokens: readonly string[] }): void {
	process.stdout.write(`${label}=${out.ok ? "ACCEPTED" : "REJECTED"}\n`)
	if (!out.ok) process.stdout.write(`TOKENS=${out.tokens.join(",")}\n`)
}

interface Negative {
	readonly name: string
	readonly semanticBoundary: string
	readonly mutate: (dir: string) => void
	readonly rebind: boolean
}

/** Rebind every declared artifact digest from the actual mutated bytes. */
function rebindArtifactDigests(dir: string): void {
	const p = join(dir, adapter.semanticReceipt)
	const receipt = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
	const artifacts = receipt.artifacts as Array<Record<string, unknown>>
	for (const a of artifacts) {
		const got = aa01ScopeAssetBytes(dir, String(a.file))
		if ("bytes" in got) a.sha256 = sha256(got.bytes)
	}
	writeFileSync(p, `${JSON.stringify(receipt, null, "\t")}\n`, "utf8")
}

