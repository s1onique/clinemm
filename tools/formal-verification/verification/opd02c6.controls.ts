/**
 * ACT-CLINEMM-OPD-02-C6 W2 — CONTROL DRIVER over the SINGLE TRUSTED DISPATCHER.
 *
 * Every arm runs the committed dispatcher (`opd02c6.trusted-dispatch.ts`) in a
 * CHILD PROCESS under a controlled environment, so the control drives the REAL
 * qualifying entrypoint rather than a re-implementation. Each arm records: case
 * ID, intent, the controlled environment transform, the actual exit code and the
 * actual dispatcher counts observed in that child's raw output.
 *
 * EXPECTATIONS ARE ASSERTS, NOT RECORDED OUTPUT: an arm that does not produce
 * its intended disposition FAILS the driver.
 *
 * NOTE ON DENOMINATOR HONESTY: this driver covers ONLY the arms it can actually
 * drive today. The 37 inherited C4 controls and the remaining C6 admission /
 * comparator controls are NOT yet covered and are NOT counted as passes.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import {
	TEST_ONLY_CONTEXT,
	admitC2,
	invokeTrustedInvocation,
} from "./opd02c2.compiled-correspondence.ts"
import type { TrustedInvocationC2 } from "./opd02c2.compiled-correspondence.ts"

const sha256Hex = (s: string): string => createHash("sha256").update(s).digest("hex")

const REPO_ROOT = `${import.meta.dir}/../../..`
const DISPATCHER = `${import.meta.dir}/opd02c6.trusted-dispatch.ts`
const BUN = process.env.OPD02C6_BUN ?? "/Volumes/UserData/Users/chistyakov/.bun/bin/bun"

interface ArmResult {
	readonly exitCode: number
	readonly raw: string
}

function runArm(envTransform: Record<string, string>): ArmResult {
	const env: Record<string, string> = { ...(process.env as Record<string, string>) }
	delete env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	Object.assign(env, envTransform)
	try {
		const raw = execFileSync(BUN, [DISPATCHER], {
			cwd: REPO_ROOT,
			env,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
		return { exitCode: 0, raw }
	} catch (err) {
		const e = err as { status?: number; stdout?: string; stderr?: string }
		return {
			exitCode: typeof e.status === "number" ? e.status : -1,
			raw: `${e.stdout ?? ""}${e.stderr ?? ""}`,
		}
	}
}

interface Arm {
	readonly id: string
	readonly intent: string
	readonly envTransform: Record<string, string>
	readonly expectExit: number
	readonly expectLines: readonly string[]
}

const ARMS: readonly Arm[] = [
	{
		id: "C6-CTL-01-control-only-oracle-override-refused",
		intent:
			"The control-only oracle override used by W1's wrong-compiled-value discriminator is REFUSED on the qualifying path, with ZERO consumption.",
		envTransform: {
			OPD02C6_HARNESS_OVERRIDE_ARTIFACT: "/tmp/c6-clinemm/w1/mut2/c6harn-mut.js",
		},
		expectExit: 1,
		expectLines: [
			"dispatch=REFUSED",
			"comparator_invocations=0",
			"observed_dispatches=0",
			"compared_rows=0",
			"compared_fields=0",
			"ALL_PASS=false",
		],
	},
	{
		id: "C6-CTL-02-admitted-positive-green",
		intent:
			"On the committed clean closure with the override unset, exactly ONE real dispatch occurs and the whole route is GREEN.",
		envTransform: {},
		expectExit: 0,
		expectLines: [
			"admission_failures=0",
			"comparator_invocations=1",
			"observed_dispatches=1",
			"C6_TOTAL rows_compared=28 bound=28 passed=28 failed=0 pending=0",
			"C6_ADDITIVE_ROSTER required=25 emitted=25 missing=0 extra=0",
			"strict_required=19 observed=19 refused=0 substituted=0",
			"ALL_PASS=true",
		],
	},
]

const lines: string[] = []
let failed = 0
lines.push("# stage=C6-control-driver")
for (const arm of ARMS) {
	const result = runArm(arm.envTransform)
	const missing = arm.expectLines.filter((l) => !result.raw.includes(l))
	const ok = result.exitCode === arm.expectExit && missing.length === 0
	if (!ok) failed += 1
	lines.push(
		`control=${arm.id} exit=${result.exitCode} expect_exit=${arm.expectExit} matched=${arm.expectLines.length - missing.length}/${arm.expectLines.length} raw_out_sha=${sha256Hex(result.raw)} raw_out_bytes=${result.raw.length} verdict=${ok ? "PASS" : "FAIL"}`,
	)
	if (missing.length > 0) lines.push(`control=${arm.id} missing_assertions=${missing.join("|")}`)
	lines.push(`control=${arm.id} intent=${arm.intent}`)
}
// ─────────────────────────────────────────────────────────────────────────────
// ISOLATED NON-QUALIFYING PARSER CONTROLS.
//
// These drive the ACTUAL strict compiled-harness parser used on the qualifying
// path, against raw derived from a REAL, freshly compiled harness. They are
// explicitly NON-QUALIFYING: they prove that bad framing / roster / order /
// value defects are REJECTED, and they are never qualification receipts.
// ─────────────────────────────────────────────────────────────────────────────
lines.push("# stage=C6-parser-controls")
const routeMod = await import("./opd02c6.compiled-correspondence.ts")
const base = routeMod.buildAndRunCompiledHarness()
lines.push(`parser_baseline_raw_sha256=${base.rawSha256}`)
lines.push(`parser_baseline_rows=${base.rows.size}`)
lines.push(`parser_baseline_failures=${base.failures.length}`)
if (base.failures.length !== 0) failed += 1

const baseLines = base.raw.replace(/\r\n/g, "\n").split("\n")
if (baseLines.length > 0 && baseLines[baseLines.length - 1] === "") baseLines.pop()

interface ParserArm {
	readonly id: string
	readonly transform: string
	readonly expectReason: string
	readonly transformLines: (l: string[]) => string[]
}

const PARSER_ARMS: readonly ParserArm[] = [
	{
		id: "C6-CTL-03-duplicate-row",
		transform: "duplicate the first record line",
		expectReason: "ORACLE_DUPLICATE_ROW",
		transformLines: (l) => [l[0], ...l],
	},
	{
		id: "C6-CTL-04-missing-row",
		transform: "drop the C6T_CEILING record",
		expectReason: "ORACLE_MISSING_ROW:C6T_CEILING",
		transformLines: (l) => l.filter((x) => !x.startsWith("C6T_CEILING ")),
	},
	{
		id: "C6-CTL-05-extra-row",
		transform: "append an unregistered record",
		expectReason: "ORACLE_ROW_COUNT",
		transformLines: (l) => [...l, "C6T_UNREGISTERED extra"],
	},
	{
		id: "C6-CTL-06-reordered-rows",
		transform: "swap the two token records",
		expectReason: "ORACLE_ORDER_MISMATCH",
		transformLines: (l) => {
			const i = l.findIndex((x) => x.startsWith("C6T_TOKEN_W425 "))
			const j = l.findIndex((x) => x.startsWith("C6T_TOKEN_W426 "))
			const out = [...l]
			const a = out[i]
			out[i] = out[j]
			out[j] = a
			return out
		},
	},
	{
		id: "C6-CTL-07-empty-value",
		transform: "strip the value from the C6T_CEILING record",
		expectReason: "ORACLE_EMPTY_VALUE:C6T_CEILING",
		transformLines: (l) => l.map((x) => (x.startsWith("C6T_CEILING ") ? "C6T_CEILING " : x)),
	},
	{
		id: "C6-CTL-08-malformed-record",
		transform: "remove the id/value separator from a record",
		expectReason: "ORACLE_MALFORMED_ROW",
		transformLines: (l) =>
			l.map((x) => (x.startsWith("C6T_CEILING ") ? x.replace("C6T_CEILING ", "C6T_CEILING") : x)),
	},
	{
		id: "C6-CTL-09-zero-rows",
		transform: "empty raw stdout",
		expectReason: "ORACLE_ROW_COUNT",
		transformLines: () => [],
	},
]

for (const arm of PARSER_ARMS) {
	const transformedRaw = `${arm.transformLines([...baseLines]).join("\n")}\n`
	const transformedSha = sha256Hex(transformedRaw)
	// CHANGED BYTE DIGEST: the transform must actually change the bytes — a
	// transform that silently did nothing cannot be counted as a kill.
	const changed = transformedSha !== base.rawSha256
	const parsed = routeMod.parseCompiledHarness(transformedRaw, base.artifactSha256)
	const matched = parsed.failures.some((f) => f.includes(arm.expectReason))
	const ok = matched && parsed.failures.length > 0 && changed
	if (!ok) failed += 1
	lines.push(
		`control=${arm.id} transform=${JSON.stringify(arm.transform)} baseline_sha=${base.rawSha256} transformed_sha=${transformedSha} changed=${changed} failures=${parsed.failures.length} expect_reason=${arm.expectReason} matched=${matched} verdict=${ok ? "PASS" : "FAIL"}`,
	)
}

// ─────────────────────────────────────────────────────────────────────────────
// ISOLATED NON-QUALIFYING SEMANTIC COMPARATOR CONTROLS.
//
// These drive the ACTUAL additive gate (the same function the qualifying route
// calls) with a DOCTORED compiled-expectations map, so a valid-shaped WRONG
// compiled expected value must reach the ACTUAL intended comparator RED at the
// corresponding row. They are explicitly NON-QUALIFYING: no receipt is minted.
// ─────────────────────────────────────────────────────────────────────────────
lines.push("# stage=C6-semantic-comparator-controls")

interface SemanticArm {
	readonly id: string
	readonly transform: string
	readonly overrides: Record<string, string>
	readonly expectFailingRows: readonly string[]
}

const SEMANTIC_ARMS: readonly SemanticArm[] = [
	{
		id: "C6-CTL-10-wrong-compiled-token",
		transform: "replace C6T_TOKEN_W426 with a valid-shaped WRONG admitted token",
		overrides: { C6T_TOKEN_W426: "twl_control_plane_bound_exhausted:WRONG_EXECUTION_QUANTUM" },
		expectFailingRows: [
			"C4-03-committed-detail-exact-w426",
			"C4-10-selected-detail-exact",
			"C6-MODEL-LEN-W426",
		],
	},
	{
		id: "C6-CTL-11-wrong-compiled-ceiling",
		transform: "replace C6T_CEILING 64 with 999 (valid-shaped wrong ceiling)",
		overrides: { C6T_CEILING: "999" },
		expectFailingRows: ["C4-21-overlong-nonmember-elided"],
	},
	{
		id: "C6-CTL-12-wrong-compiled-fault-tag",
		transform: "replace the compiled P5 mismatch fault tag with a different valid tag",
		overrides: {
			C6T_P5_MISMATCH:
				"Opd02PauseAuthority.PauseDiagnosis.DiagnosisIntegrityFault(Opd02PauseAuthority.PauseIntegrityFault.UnrecognizedProducerToken)",
		},
		expectFailingRows: ["C4-12-mismatch-fault-typed"],
	},
	{
		// E9 at W4-16: the DETAIL collapses to the W4-15 detail while the coarse
		// diagnosis is left untouched, so the failure must land on the W4-16
		// detail binding and NOT on a coarse-diagnosis row.
		id: "C6-CTL-13-e9-detail-collapse-w416",
		transform: "replace compiled C6T_W416_DETAIL with the W4-15 detail (coarse diagnosis unchanged)",
		overrides: {
			C6T_W416_DETAIL: "Opd02PauseAuthority.PauseDetail.DetailStagnationRecovery",
		},
		expectFailingRows: ["C4-18-w416-reconnaissance-label"],
	},
	{
		// Elided-readback substitution: the compiled model says the readback is
		// NOT retained (elided), i.e. a lost raw value is offered as readback.
		id: "C6-CTL-14-elided-readback-substitution",
		transform:
			"set compiled C6T_RETAINED_W426 to false (a lost raw value offered as readback)",
		overrides: { C6T_RETAINED_W426: "false" },
		expectFailingRows: ["C4-02-readback-not-elided-w426"],
	},
	{
		// Wrong selected publication: the compiled matched-publication fact is a
		// data-integrity FAULT rather than a preserved cause, so the
		// "valid diagnosis is not the generic fallback" relation cannot pass.
		id: "C6-CTL-15-wrong-selected-publication",
		transform:
			"replace compiled C6T_P5_MATCH with a DiagnosisIntegrityFault (matched publication is not a preserved cause)",
		overrides: {
			C6T_P5_MATCH:
				"Opd02PauseAuthority.PauseDiagnosis.DiagnosisIntegrityFault(Opd02PauseAuthority.PauseIntegrityFault.PublicationIdentityMismatch)",
		},
		expectFailingRows: ["C4-17-matched-label-not-generic"],
	},
]

for (const arm of SEMANTIC_ARMS) {
	const rows = new Map(base.rows)
	for (const [k, v] of Object.entries(arm.overrides)) rows.set(k, v)
	// CHANGED BYTE DIGEST over the doctored compiled-rows map: a semantic arm
	// whose override did not actually change the map cannot count as a kill
	// (this is the same vacuity guard the parser arms carry).
	const baselineRowsSha = sha256Hex(JSON.stringify([...base.rows].sort()))
	const mutatedRowsSha = sha256Hex(JSON.stringify([...rows].sort()))
	const changed = mutatedRowsSha !== baselineRowsSha
	const gate = routeMod.c6AdditiveGate({ ...base, rows })
	const failing = gate
		.filter((r) => !(r.bound && r.expected === r.observed))
		.map((r) => r.id)
	const allExpectedFailed = arm.expectFailingRows.every((id) => failing.includes(id))
	if (!allExpectedFailed || !changed) failed += 1
	lines.push(
		`control=${arm.id} transform=${JSON.stringify(arm.transform)} baseline_rows_sha=${baselineRowsSha} mutated_rows_sha=${mutatedRowsSha} changed=${changed} overrides=${Object.keys(arm.overrides).length} failing_rows=${failing.length} expected_failing=${arm.expectFailingRows.join("|")} all_expected_failed=${allExpectedFailed} verdict=${allExpectedFailed && changed ? "PASS" : "FAIL"}`,
	)
}

// ─────────────────────────────────────────────────────────────────────────────
// ISOLATED NON-QUALIFYING ORACLE-ARTIFACT CONTROLS.
//
// These drive the REAL compiled-oracle acquisition path
// (`buildAndRunCompiledHarness`) through the documented CONTROL-ONLY override
// affordance, which the qualifying dispatcher REFUSES (C6-CTL-01). They prove
// that a MISSING or REPLACED compiled transport artefact is refused by the
// oracle acquisition itself, with ZERO rows produced — so no expected side can
// be fabricated from a foreign or absent artefact. NON-QUALIFYING: the override
// is refused on the qualifying path, and no receipt is minted here.
// ─────────────────────────────────────────────────────────────────────────────
lines.push("# stage=C6-oracle-artifact-controls")
// ─────────────────────────────────────────────────────────────────────────────
// SELECTION / OCCURRENCE FALSIFIABILITY CONTROLS.
//
// After the rel() tautology repair, these nine rows carry a MODEL ASSERTION as
// their expected side. These arms prove that the repair took effect and that a
// wrong selection model fact yields PENDING (never a pass).
// ─────────────────────────────────────────────────────────────────────────────
let selectionArms = 0
{
	const REL_ROWS = [
		"C4-04-committed-occurrence-exact-w426",
		"C4-08-selected-is-committed",
		"C4-09-selected-seq-is-commit",
		"C4-11-selected-occurrence-exact",
		"C4-13-mismatch-no-borrowed-detail",
		"C4-14-mismatch-no-borrowed-occurrence",
		"C4-15-mismatch-seq-is-selected",
		"C4-17-matched-label-not-generic",
		"C4-22-elided-no-detail",
	] as const
	// C6-CTL-23 — every relation row's EXPECTED side is the model assertion
	// ("true" + MODEL_DERIVED_ASSERTION_HOLDS), NOT the observation echoed back.
	selectionArms += 1
	const gateRows = routeMod.c6AdditiveGate(base)
	const byId = new Map(gateRows.map((r) => [r.id, r]))
	const bad = REL_ROWS.filter((id) => {
		const r = byId.get(id)
		if (r === undefined) return true
		if (r.expected !== "true") return true
		return !r.expectedSource.includes("MODEL_DERIVED_ASSERTION_HOLDS")
	})
	const ok23 = bad.length === 0
	if (!ok23) failed += 1
	lines.push(
		`control=C6-CTL-23-relation-rows-are-model-assertions rows=${REL_ROWS.length} bad=${bad.length} bad_ids=${bad.join("|") || "none"} verdict=${ok23 ? "PASS" : "FAIL"}`,
	)

	// C6-CTL-24 — a WRONG SELECTION model fact (matched publication is a fault)
	// makes the selection relations PENDING, never a pass.
	selectionArms += 1
	const rows24 = new Map(base.rows)
	rows24.set(
		"C6T_P5_MATCH",
		"Opd02PauseAuthority.PauseDiagnosis.DiagnosisIntegrityFault(Opd02PauseAuthority.PauseIntegrityFault.PublicationIdentityMismatch)",
	)
	const gate24 = routeMod.c6AdditiveGate({ ...base, rows: rows24 })
	const pending24 = gate24.filter((r) => !r.bound).map((r) => r.id)
	const want24 = [
		"C4-08-selected-is-committed",
		"C4-09-selected-seq-is-commit",
		"C4-11-selected-occurrence-exact",
	]
	const ok24 = want24.every((id) => pending24.includes(id))
	if (!ok24) failed += 1
	lines.push(
		`control=C6-CTL-24-wrong-selection-model-fact-pending pending_rows=${pending24.length} pending=${pending24.join("|")} expect_pending=${want24.join("|")} verdict=${ok24 ? "PASS" : "FAIL"}`,
	)
}
const baseRowsSha = sha256Hex(JSON.stringify([...base.rows].sort()))
let artifactArms = 0
{
	// C6-CTL-18 — COHERENT RAW RELABEL through the REAL parser into the REAL
	// gate. The raw stays structurally perfect (all 31 rows, canonical order,
	// well-formed values) so NO parse failure can mask the rejection: the wrong
	// compiled value must reach the intended comparator row.
	artifactArms += 1
	const relabelledRaw = `${baseLines
		.map((l) =>
			l.startsWith("C6T_TOKEN_W426 ")
				? "C6T_TOKEN_W426 twl_control_plane_bound_exhausted:COHERENT_RELABEL_WRONG_QUANTUM"
				: l,
		)
		.join("\n")}\n`
	const relabelSha = sha256Hex(relabelledRaw)
	const relabelChanged = relabelSha !== base.rawSha256
	const relabelParsed = routeMod.parseCompiledHarness(relabelledRaw, base.artifactSha256)
	// The relabel is COHERENT: it must NOT be rejected structurally.
	const structOk = relabelParsed.failures.length === 0
	const relabelFailing = routeMod
		.c6AdditiveGate(relabelParsed)
		.filter((r) => !(r.bound && r.expected === r.observed))
		.map((r) => r.id)
	const relabelOk =
		relabelChanged &&
		structOk &&
		relabelFailing.includes("C4-03-committed-detail-exact-w426") &&
		relabelFailing.includes("C4-10-selected-detail-exact")
	if (!relabelOk) failed += 1
	lines.push(
		`control=C6-CTL-18-coherent-raw-relabel transform="relabel C6T_TOKEN_W426 in the compiled RAW to a valid-shaped WRONG token (structure preserved)" baseline_sha=${base.rawSha256} transformed_sha=${relabelSha} changed=${relabelChanged} parse_failures=${relabelParsed.failures.length} struct_ok=${structOk} failing_rows=${relabelFailing.length} failing=${relabelFailing.join("|")} verdict=${relabelOk ? "PASS" : "FAIL"}`,
	)
}
{
	const savedOverride = process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	// C6-CTL-16 — a REPLACED (absent) compiled transport artefact.
	artifactArms += 1
	process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT = "/tmp/c6-clinemm/w2/absent-c6-artifact.js"
	const missing = routeMod.buildAndRunCompiledHarness()
	if (savedOverride === undefined) delete process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	else process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT = savedOverride
	const matched = missing.failures.some((f) => f.includes("HARNESS_ARTIFACT_MISSING"))
	const ok = matched && missing.rows.size === 0
	if (!ok) failed += 1
	lines.push(
		`control=C6-CTL-16-missing-compiled-artifact transform="point oracle acquisition at an ABSENT compiled transport artifact" failures=${missing.failures.length} rows=${missing.rows.size} expect_reason=HARNESS_ARTIFACT_MISSING matched=${matched} verdict=${ok ? "PASS" : "FAIL"}`,
	)
	// C6-CTL-17 — a REPLACED artefact that is not a compiled transport oracle
	// (a real file whose bytes are not the built harness).
	artifactArms += 1
	const bogus = "/tmp/c6-clinemm/w2/replaced-c6-artifact.js"
	writeFileSync(bogus, "// not a compiled transport oracle\n", "utf8")
	process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT = bogus
	const replaced = routeMod.buildAndRunCompiledHarness()
	if (savedOverride === undefined) delete process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	else process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT = savedOverride
	const repFail = replaced.failures.length > 0
	// The replaced artefact cannot produce the canonical 31-row oracle: either
	// the entry-call rewrite fails or the run produces no valid rows.
	const repOk = repFail && replaced.rows.size === 0
	if (!repOk) failed += 1
	lines.push(
		`control=C6-CTL-17-replaced-compiled-artifact transform="replace the compiled transport artifact with non-oracle bytes" failures=${replaced.failures.length} first_reason=${JSON.stringify((replaced.failures[0] ?? "").slice(0, 60))} rows=${replaced.rows.size} verdict=${repOk ? "PASS" : "FAIL"}`,
	)
}

// ─────────────────────────────────────────────────────────────────────────────
// ISOLATED NON-QUALIFYING ADMISSION-RECEIPT CONTROLS (successor receipt class).
//
// These drive the REAL admission primitive the dispatcher uses (`admitC2`) with
// a CLONE of the live invocation, so the receipt-class refusals (archived
// receipt with no live capability, coherent rehash, cross-invocation relabel,
// loaded-module digest drift) are exercised on the SUCCESSOR's own admission
// path. They are NON-QUALIFYING: a clone carries no live capability, and the
// TEST_ONLY_CONTEXT only lets a control reach the structural checks.
// ─────────────────────────────────────────────────────────────────────────────
lines.push("# stage=C6-admission-receipt-controls")
let receiptArms = 0
{
	const liveInv = invokeTrustedInvocation()
	const cloneLive = (): TrustedInvocationC2 =>
		({
			receipt: JSON.parse(JSON.stringify(liveInv.receipt)),
			rawStdout: liveInv.rawStdout,
			rows: liveInv.rows,
			live: true,
		}) as TrustedInvocationC2

	// C6-CTL-19 — an ARCHIVED receipt clone has NO live capability.
	receiptArms += 1
	const archivedFails = admitC2(cloneLive())
	const archivedOk = archivedFails.includes("INVOCATION_CAPABILITY_ABSENT")
	if (!archivedOk) failed += 1
	lines.push(
		`control=C6-CTL-19-archived-receipt-no-capability admission_failures=${archivedFails.length} expect_reason=INVOCATION_CAPABILITY_ABSENT matched=${archivedOk} verdict=${archivedOk ? "PASS" : "FAIL"}`,
	)

	// C6-CTL-20 — COHERENT REHASH: raw mutated, receipt digest + path rewritten
	// coherently, but the supplied parsed view left stale → raw/parsed divergence.
	receiptArms += 1
	{
		const mutatedRaw = liveInv.rawStdout.replace(
			"ROW\tW4-16-rt-reconnaissance\tcaused:execution_stagnation_exhausted\t",
			"ROW\tW4-16-rt-reconnaissance\tcaused:mode_switch\t",
		)
		const applied = mutatedRaw !== liveInv.rawStdout
		const c = cloneLive() as unknown as {
			receipt: Record<string, unknown>
			rawStdout: string
			rows: unknown
		}
		c.rawStdout = mutatedRaw
		const rawPath = join(liveInv.receipt.scratchDir, "c6-control-raw-coherent-rehash.txt")
		writeFileSync(rawPath, mutatedRaw, "utf8")
		c.receipt.rawStdoutPath = rawPath
		c.receipt.rawStdoutSha256 = sha256Hex(mutatedRaw)
		const fails = admitC2(c as unknown as TrustedInvocationC2, {
			testOnlyContext: TEST_ONLY_CONTEXT,
		})
		const matched = fails.some((f) => f.includes("RAW_PARSED_"))
		const ok = applied && matched
		if (!ok) failed += 1
		lines.push(
			`control=C6-CTL-20-coherent-rehash-raw-parsed-divergence transform="mutate raw + rewrite receipt raw digest/path coherently, leave the supplied parsed view stale" baseline_sha=${sha256Hex(liveInv.rawStdout)} transformed_sha=${sha256Hex(mutatedRaw)} changed=${applied} admission_failures=${fails.length} first_reason=${JSON.stringify((fails[0] ?? "").slice(0, 60))} expect_reason=RAW_PARSED_ matched=${matched} verdict=${ok ? "PASS" : "FAIL"}`,
		)
	}

	// C6-CTL-21 — CROSS-INVOCATION RELABEL: the receipt is relabelled as belonging
	// to a DIFFERENT invocation (foreign subject head).
	receiptArms += 1
	{
		const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
		const foreignHead = "f".repeat(40)
		c.receipt.subjectHead = foreignHead
		const fails = admitC2(c as unknown as TrustedInvocationC2, {
			testOnlyContext: TEST_ONLY_CONTEXT,
		})
		const matched = fails.some((f) => f.includes("SUBJECT_HEAD_DRIFT"))
		if (!matched) failed += 1
		lines.push(
			`control=C6-CTL-21-cross-invocation-relabel transform="relabel the receipt subject head to a FOREIGN invocation identity" admission_failures=${fails.length} expect_reason=SUBJECT_HEAD_DRIFT matched=${matched} verdict=${matched ? "PASS" : "FAIL"}`,
		)
	}

	// C6-CTL-22 — LOADED-MODULE / HASH DRIFT: the recorded model digest no longer
	// matches the module actually on disk.
	receiptArms += 1
	{
		const c = cloneLive() as unknown as { receipt: Record<string, unknown> }
		c.receipt.modelSha256 = "0".repeat(64)
		const fails = admitC2(c as unknown as TrustedInvocationC2, {
			testOnlyContext: TEST_ONLY_CONTEXT,
		})
		const matched = fails.some((f) => f.includes("MODEL_DIGEST_DRIFT"))
		if (!matched) failed += 1
		lines.push(
			`control=C6-CTL-22-loaded-module-hash-drift transform="replace the receipt's recorded model digest with a foreign digest" admission_failures=${fails.length} expect_reason=MODEL_DIGEST_DRIFT matched=${matched} verdict=${matched ? "PASS" : "FAIL"}`,
		)
	}
}

for (const l of lines) console.log(l)
console.log(
	`CONTROLS executed=${ARMS.length + PARSER_ARMS.length + SEMANTIC_ARMS.length + artifactArms + receiptArms + selectionArms} dispatcher_arms=${ARMS.length} parser_arms=${PARSER_ARMS.length} semantic_arms=${SEMANTIC_ARMS.length} artifact_arms=${artifactArms} receipt_arms=${receiptArms} selection_arms=${selectionArms} failed=${failed}`,
)
console.log(`ALL_PASS=${failed === 0}`)
if (failed !== 0) process.exit(1)
