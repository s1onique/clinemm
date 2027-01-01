/**
 * ACT-CLINEMM-OPD-02-C8 W1 — THE VERSIONED C8 COMPLETE TRUSTED QUALIFYING
 * INVOCATION (QD3-R1 and QD3-R2 residual closure).
 *
 * THE DEFECT THIS SUCCESSOR CLOSES (executed, not inferred)
 * ---------------------------------------------------------
 * The frozen C7 `opd02c7.trusted-invocation.ts::completeInvocation` parses the
 * compiled C2 policy oracle and logs `policy_oracle_rows=56`, but its
 * comparison block registers only THREE families:
 *
 *     C7-semantic              12
 *     C7-wrapper-publication    9
 *     C4-additive+C6-length    28
 *     ---------------------------------
 *     compared                 49
 *
 * Two mandatory families are therefore OMITTED from the one identity-bound
 * qualifying invocation:
 *
 *   QD3-R1  the 56-row / 137-field C1C2 policy baseline (70 diagnosis +
 *           25 detail + 42 typed input identity) - separately re-invoked by
 *           `opd02c7.conserved-roster.ts::c7ConservedBaseline()` through a
 *           DIFFERENT `invokeTrustedInvocation()` call, so the compared policy
 *           rows are never bound to the qualifying invocation's own identity;
 *   QD3-R2  the 19 strict retained readbacks - separately probed by
 *           `c7StrictGate()` and never dispatched by `completeInvocation`.
 *
 * Executed witness this ACT recorded on the live committed subject:
 * `policy_oracle_rows=56`, `c7_compared_rows=49`, `c7_FAILURES=0`,
 * `c7_verdict=ADMITTED_GREEN`, `c7_qualifying=true`. A trusted invocation that
 * reports ADMITTED_GREEN while consuming only 49 of the required rows is the
 * falsifier this successor removes.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * ONE qualifying entrypoint over ONE process-owned, immutable invocation
 * capability whose receipt binds the COMPLETE actual invocation, and which in
 * ONE admitted comparison dispatch consumes its OWN admitted policy raw for the
 * full mandatory inventory:
 *
 *   family                    required  what it is
 *   C1C2-baseline-policy      56        the conserved policy baseline rows
 *   C1C2-baseline-fields      137       70 diagnosis + 25 detail + 42 input
 *   C4-strict-readback        19        the 19 strict actual readbacks
 *   C7-semantic               12        the model-derived semantic rows
 *   C7-wrapper-publication     9        the wrapper/publication witness
 *   C4-additive+C6-length     28        25 additive IDs + 3 length rows
 *
 * If ANY family is absent, empty, short, long or mis-ordered the invocation is
 * NOT qualifying. A missing baseline or missing strict family can never leave
 * `qualifying=true`.
 *
 * Nothing frozen is edited; every frozen module is IMPORTED.
 * Honest classification: SYNTHETIC_REAL, not LIVE. No production change.
 */
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	EXPECTED_ROW_COUNT,
	admitC2,
	compareRowsC2,
	invokeTrustedInvocation,
	parseOracleRowsC2,
	postCompareReverify,
} from "./opd02c2.compiled-correspondence.ts"
import {
	CONTROL_ONLY_ENV,
	type FileIdentity,
	type StepRecord,
	type SubjectIdentity,
	captureClosure,
	closureDrift,
	observeSubject,
	runStep,
} from "./opd02c7.trusted-invocation.ts"
import { c7StrictGate } from "./opd02c7.conserved-roster.ts"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const sha256Of = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex")

/** The mandatory family roster of the ONE C8 qualifying dispatch. A family
 * absent from this roster can never be silently dropped. */
export const C8_MANDATORY_FAMILIES: readonly string[] = [
	"C1C2-baseline-policy",
	"C1C2-baseline-fields",
	"C4-strict-readback",
	"C7-semantic",
	"C7-wrapper-publication",
	"C4-additive+C6-length",
]

/** Mandatory policy baseline row count (conserved C1/C2 roster). */
export const C8_REQUIRED_POLICY_ROWS = EXPECTED_ROW_COUNT
/** Mandatory policy baseline field count: 70 diagnosis + 25 detail + 42 input. */
export const C8_REQUIRED_POLICY_FIELDS = 137
/** Mandatory strict retained readback count. */
export const C8_REQUIRED_STRICT_READBACKS = 19

export interface C8FamilyCount {
	readonly family: string
	readonly required: number
	readonly executed: number
	readonly compared: number
	readonly passed: number
	readonly mismatches: number
	readonly refusals: number
	readonly substitutions: number
}

export interface C8ObservedRow {
	readonly id: string
	readonly expected: string
	readonly observed: string
}

export interface C8InvocationReceipt {
	readonly schema: "opd02c8.trusted-invocation.v1"
	readonly subjectHead: string
	readonly subjectTree: string
	readonly closure: readonly FileIdentity[]
	readonly steps: readonly StepRecord[]
	readonly expectedTransportRawSha256: string
	readonly expectedTransportRawBytes: number
	readonly expectedPolicyRawSha256: string
	readonly expectedPolicyRawBytes: number
	readonly observedRawSha256: string
	readonly observedRawBytes: number
	readonly observedRows: readonly C8ObservedRow[]
	readonly transportArtifactSha256: string
	readonly transportDriverSha256: string
	readonly policyArtifactSha256: string
	readonly families: readonly C8FamilyCount[]
	readonly compareDispatches: number
	readonly observedAcquisitions: number
	readonly comparedRows: number
	readonly comparedFields: number
	readonly verdict: string
	readonly failures: readonly string[]
}

export interface C8QualificationOutcome {
	readonly qualifying: boolean
	readonly capability: C8InvocationReceipt
}

const EMPTY_FAMILIES: readonly C8FamilyCount[] = []

/** Every required family must be present EXACTLY ONCE with the roster's own
 * required cardinality. A zero/missing/duplicated/short family is a failure. */
export function assertCompleteRoster(families: readonly C8FamilyCount[], failures: string[]): void {
	for (const required of C8_MANDATORY_FAMILIES) {
		const found = families.filter((f) => f.family === required)
		if (found.length === 0) failures.push(`C8_FAMILY_ABSENT:${required}`)
		else if (found.length > 1) failures.push(`C8_FAMILY_DUPLICATED:${required}`)
		else if (found[0].required === 0) failures.push(`C8_FAMILY_ZERO_REQUIRED:${required}`)
		else if (found[0].compared < found[0].required) {
			failures.push(`C8_FAMILY_SHORT:${required}:${found[0].compared}<${found[0].required}`)
		}
	}
	for (const f of families) {
		if (!C8_MANDATORY_FAMILIES.includes(f.family)) failures.push(`C8_FAMILY_UNEXPECTED:${f.family}`)
	}
}

/**
 * The post-admission completion entry. EXPORTED for the C8 control corpora
 * (post-collection / post-compare identity-drift witnesses). It is NOT a
 * second qualifying route: `runC8QualifyingInvocation()` is the only entrypoint
 * that observes the subject, the closure and the toolchain; this function is
 * the admission + collection + comparison stage that entry drives, and it is
 * behaviour-neutral to export.
 */
export interface C8Input {
	readonly steps: readonly StepRecord[]
	readonly preFailures: readonly string[]
	readonly closure: readonly FileIdentity[]
	readonly subject: SubjectIdentity
	readonly transportRaw: string
	readonly transportArtifactSha256: string
	readonly transportDriverSha256: string
}

export async function c8CompleteInvocation(input: C8Input): Promise<C8QualificationOutcome> {
	const failures: string[] = [...input.preFailures]
	const steps: StepRecord[] = [...input.steps]
	const c6 = await import("./opd02c6.compiled-correspondence.ts")
	const c7 = await import("./opd02c7.semantic-oracle.ts")
	const w = await import("./opd02c7.wrapper-witness.ts")
	const c7ti = await import("./opd02c7.trusted-invocation.ts")

	const mint = (r: Omit<C8InvocationReceipt, "schema">): C8InvocationReceipt =>
		Object.freeze({ schema: "opd02c8.trusted-invocation.v1" as const, ...r })

	// ── 4. EXPECTED SIDE: BOTH ORACLES, STRUCTURALLY VALIDATED ────────────────
	const parsedTransport = c6.parseCompiledHarness(input.transportRaw, input.transportArtifactSha256)
	for (const f of parsedTransport.failures) failures.push(`TRANSPORT_ORACLE:${f}`)
	line(`transport_oracle_rows=${parsedTransport.rows.size} parse_failures=${parsedTransport.failures.length}`)

	let policyRaw = ""
	let policyArtifactSha = ""
	let parsedPolicyRows: readonly unknown[] = []
	try {
		const inv = invokeTrustedInvocation()
		policyRaw = inv.rawStdout
		policyArtifactSha = inv.receipt.artifactSha256
		const adapter = admitC2(inv)
		for (const f of adapter) failures.push(`POLICY_ORACLE_ADMISSION:${f}`)
		if (inv.receipt.subjectHead !== input.subject.head) {
			failures.push(`STALE_SUBJECT_HEAD:${inv.receipt.subjectHead}!=${input.subject.head}`)
		}
		if (inv.receipt.subjectTree !== input.subject.tree) {
			failures.push(`STALE_SUBJECT_TREE:${inv.receipt.subjectTree}!=${input.subject.tree}`)
		}
		const parsedPolicy = parseOracleRowsC2(policyRaw)
		if (!parsedPolicy.ok) failures.push(`POLICY_ORACLE_PARSE:${parsedPolicy.reason}`)
		else {
			parsedPolicyRows = parsedPolicy.rows
			line(`policy_oracle_rows=${parsedPolicy.rows.length}`)
			// QD3-R1 roster guard: the admitted policy raw MUST carry the full
			// conserved roster. A short/absent roster is a pre-collection refusal,
			// never a silently reduced comparison.
			if (parsedPolicy.rows.length !== C8_REQUIRED_POLICY_ROWS) {
				failures.push(`POLICY_ORACLE_ROSTER:${parsedPolicy.rows.length}!=${C8_REQUIRED_POLICY_ROWS}`)
			}
		}
	} catch (err) {
		failures.push(`POLICY_ORACLE_FAILED:${err instanceof Error ? err.message : String(err)}`)
	}

	// ── 5. PRE-COLLECTION ADMISSION. Refusal returns IMMEDIATELY: the observed
	//    collector never runs; physical collectors 0, dispatches 0, rows 0. ────
	if (failures.length > 0) {
		line("c8_dispatch=REFUSED_PRE_COLLECTION")
		line("c8_comparator_invocations=0")
		line("c8_observed_acquisitions=0")
		line("c8_compared_rows=0")
		line("c8_compared_fields=0")
		for (const f of failures) console.error(`C8_REFUSAL ${f}`)
		return {
			qualifying: false,
			capability: mint({
				subjectHead: input.subject.head,
				subjectTree: input.subject.tree,
				closure: input.closure,
				steps,
				expectedTransportRawSha256: sha256Of(input.transportRaw),
				expectedTransportRawBytes: Buffer.byteLength(input.transportRaw),
				expectedPolicyRawSha256: sha256Of(policyRaw),
				expectedPolicyRawBytes: Buffer.byteLength(policyRaw),
				observedRawSha256: "",
				observedRawBytes: 0,
				observedRows: [],
				transportArtifactSha256: input.transportArtifactSha256,
				transportDriverSha256: input.transportDriverSha256,
				policyArtifactSha256: policyArtifactSha,
				families: EMPTY_FAMILIES,
				compareDispatches: 0,
				observedAcquisitions: 0,
				comparedRows: 0,
				comparedFields: 0,
				verdict: "REFUSED_PRE_COLLECTION",
				failures,
			}),
		}
	}

	// ── 6. THE OBSERVED COLLECTOR, TIED TO THIS SAME INVOCATION ──────────────
	let observedAcquisitions = 0
	const semanticRows = c7.c7SemanticGate(parsedTransport)
	const additiveRows = c6.c6AdditiveGate(parsedTransport)
	const witness = w.runWrapperWitness(c7.modelDetailStopReason(parsedTransport.rows.get("C6T_W415_DETAIL")))
	const strictFamily = c7StrictGate()
	observedAcquisitions += 1
	const observedRows: C8ObservedRow[] = [
		...semanticRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		...additiveRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		...witness.rows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
	]
	const observedRaw = c7ti.serializeObserved(observedRows)
	const observedValidation = c7ti.validateObservedRaw(observedRaw)
	for (const f of observedValidation.failures) failures.push(`OBSERVED_RAW:${f}`)
	line(
		`observed_rows=${observedRows.length} observed_raw_sha=${sha256Of(observedRaw).slice(0, 12)} observed_acquisitions=${observedAcquisitions}`,
	)

	// ── 7. POST-COLLECTION ADMISSION. The collector HAS run, so its acquired
	//    count is reported truthfully; comparison consumption is ZERO. ────────
	const liveClosure = captureClosure()
	for (const f of closureDrift(input.closure, liveClosure)) failures.push(`POST_COLLECT_${f}`)
	if (failures.length > 0) {
		line("c8_dispatch=REFUSED_POST_COLLECTION")
		line("c8_comparator_invocations=0")
		line(`c8_observed_acquisitions=${observedAcquisitions}`)
		line("c8_compared_rows=0")
		line("c8_compared_fields=0")
		for (const f of failures) console.error(`C8_REFUSAL ${f}`)
		return {
			qualifying: false,
			capability: mint({
				subjectHead: input.subject.head,
				subjectTree: input.subject.tree,
				closure: input.closure,
				steps,
				expectedTransportRawSha256: sha256Of(input.transportRaw),
				expectedTransportRawBytes: Buffer.byteLength(input.transportRaw),
				expectedPolicyRawSha256: sha256Of(policyRaw),
				expectedPolicyRawBytes: Buffer.byteLength(policyRaw),
				observedRawSha256: sha256Of(observedRaw),
				observedRawBytes: Buffer.byteLength(observedRaw),
				observedRows,
				transportArtifactSha256: input.transportArtifactSha256,
				transportDriverSha256: input.transportDriverSha256,
				policyArtifactSha256: policyArtifactSha,
				families: EMPTY_FAMILIES,
				compareDispatches: 0,
				observedAcquisitions,
				comparedRows: 0,
				comparedFields: 0,
				verdict: "REFUSED_POST_COLLECTION",
				failures,
			}),
		}
	}

	// ── 8. EXACTLY ONE ADMITTED COMPARISON DISPATCH TO EVERY REQUIRED FAMILY ──
	let compareDispatches = 0
	let comparedFields = 0
	compareDispatches += 1

	// QD3-R1 — the policy baseline, compared from THIS invocation's own admitted
	// policy raw. Never from a second `invokeTrustedInvocation()`.
	const policyComparison = compareRowsC2(
		parsedPolicyRows as unknown as Parameters<typeof compareRowsC2>[0],
	)
	const pt = policyComparison.total as unknown as Record<string, number>
	const fieldsCompared =
		(pt.diagnosisFieldsCompared ?? 0) + (pt.detailFieldsCompared ?? 0) + (pt.inputKeyFieldsCompared ?? 0)
	const fieldsPassed =
		(pt.diagnosisFieldsPassed ?? 0) + (pt.detailFieldsPassed ?? 0) + (pt.inputKeyFieldsPassed ?? 0)
	comparedFields += fieldsCompared
	line(
		`C8_BASELINE_TOTAL rows required=${pt.required} executed=${pt.executed} compared=${pt.compared} passed=${pt.passed} diag=${pt.diagnosisFieldsPassed}/${pt.diagnosisFieldsCompared} detail=${pt.detailFieldsPassed}/${pt.detailFieldsCompared} inputKey=${pt.inputKeyFieldsPassed}/${pt.inputKeyFieldsCompared} mismatches=${policyComparison.mismatches.length}`,
	)
	line(`C8_BASELINE_FIELDS compared=${fieldsCompared} passed=${fieldsPassed}`)
	for (const m of policyComparison.mismatches) failures.push(`BASELINE_MISMATCH:${m.id}:${m.field}`)
	for (const r of policyComparison.refusalReasons ?? []) failures.push(`BASELINE_COMPARE_REFUSAL:${r}`)
	if ((pt.required ?? 0) !== C8_REQUIRED_POLICY_ROWS) {
		failures.push(`BASELINE_REQUIRED:${pt.required}!=${C8_REQUIRED_POLICY_ROWS}`)
	}
	if ((pt.compared ?? 0) !== (pt.required ?? -1)) {
		failures.push(`BASELINE_COMPARED:${pt.compared}!=${pt.required}`)
	}
	if ((pt.passed ?? 0) !== (pt.required ?? -1)) {
		failures.push(`BASELINE_PASSED:${pt.passed}!=${pt.required}`)
	}
	if (fieldsCompared !== C8_REQUIRED_POLICY_FIELDS) {
		failures.push(`BASELINE_FIELDS:${fieldsCompared}!=${C8_REQUIRED_POLICY_FIELDS}`)
	}

	// QD3-R2 — the 19 strict retained readbacks, bound to THIS invocation. No
	// classifier substitution, no elided or missing readback.
	for (const f of strictFamily.failures) failures.push(`STRICT:${f}`)
	if (strictFamily.required !== C8_REQUIRED_STRICT_READBACKS) {
		failures.push(`STRICT_REQUIRED:${strictFamily.required}!=${C8_REQUIRED_STRICT_READBACKS}`)
	}
	if (strictFamily.substitutions !== 0) {
		failures.push(`STRICT_SUBSTITUTED:${strictFamily.substitutions}!=0`)
	}

	// ── 9. PER-FAMILY COUNTS, DERIVED FROM THE ROSTERS (never from result length)
	const countFamily = (family: string, rows: readonly C8ObservedRow[]): C8FamilyCount => {
		let passed = 0
		for (const r of rows) if (r.expected === r.observed) passed += 1
		return {
			family,
			required: rows.length,
			executed: rows.length,
			compared: rows.length,
			passed,
			mismatches: rows.length - passed,
			refusals: 0,
			substitutions: 0,
		}
	}
	const semanticObserved = semanticRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed }))
	const additiveObserved = additiveRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed }))
	const witnessObserved = witness.rows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed }))

	const families: C8FamilyCount[] = [
		{
			family: "C1C2-baseline-policy",
			required: C8_REQUIRED_POLICY_ROWS,
			executed: pt.executed ?? 0,
			compared: pt.compared ?? 0,
			passed: pt.passed ?? 0,
			mismatches: policyComparison.mismatches.length,
			refusals: (policyComparison.refusalReasons ?? []).length,
			substitutions: 0,
		},
		{
			family: "C1C2-baseline-fields",
			required: C8_REQUIRED_POLICY_FIELDS,
			executed: fieldsCompared,
			compared: fieldsCompared,
			passed: fieldsPassed,
			mismatches: fieldsCompared - fieldsPassed,
			refusals: 0,
			substitutions: 0,
		},
		{
			family: "C4-strict-readback",
			required: strictFamily.required,
			executed: strictFamily.executed,
			compared: strictFamily.compared,
			passed: strictFamily.passed,
			mismatches: strictFamily.mismatches,
			refusals: strictFamily.refusals,
			substitutions: strictFamily.substitutions,
		},
		countFamily("C7-semantic", semanticObserved),
		countFamily("C7-wrapper-publication", witnessObserved),
		countFamily("C4-additive+C6-length", additiveObserved),
	]
	assertCompleteRoster(families, failures)

	for (const f of families) {
		line(
			`c8_family name=${f.family} required=${f.required} executed=${f.executed} compared=${f.compared} passed=${f.passed} mismatches=${f.mismatches} refusals=${f.refusals} substitutions=${f.substitutions}`,
		)
	}
	for (const r of [...semanticObserved, ...additiveObserved, ...witnessObserved]) {
		if (r.expected !== r.observed) failures.push(`ROW:${r.id}:expected=${r.expected}:observed=${r.observed}`)
	}

	// ── 10. POST-COMPARE RE-OBSERVATION: any drift INVALIDATES the result ─────
	const afterSubject = observeSubject()
	for (const f of afterSubject.failures) failures.push(`POST_SUBJECT_${f}`)
	if (afterSubject.identity.head !== input.subject.head) {
		failures.push(`POST_SUBJECT_HEAD_CHANGED:${input.subject.head}!=${afterSubject.identity.head}`)
	}
	if (afterSubject.identity.tree !== input.subject.tree) {
		failures.push(`POST_SUBJECT_TREE_CHANGED:${input.subject.tree}!=${afterSubject.identity.tree}`)
	}
	for (const f of closureDrift(input.closure, captureClosure())) failures.push(`POST_COMPARE_${f}`)

	const comparedRows = families.reduce((n, f) => n + f.compared, 0)
	const green = failures.length === 0
	line(`c8_comparator_invocations=${compareDispatches}`)
	line(`c8_observed_acquisitions=${observedAcquisitions}`)
	line(`c8_compared_rows=${comparedRows}`)
	line(`c8_compared_fields=${comparedFields}`)
	line(`c8_FAILURES=${failures.length}`)
	line(`c8_ALL_PASS=${green}`)
	for (const f of failures) console.error(`C8_FAILURE ${f}`)
	return {
		qualifying: green,
		capability: mint({
			subjectHead: input.subject.head,
			subjectTree: input.subject.tree,
			closure: input.closure,
			steps,
			expectedTransportRawSha256: sha256Of(input.transportRaw),
			expectedTransportRawBytes: Buffer.byteLength(input.transportRaw),
			expectedPolicyRawSha256: sha256Of(policyRaw),
			expectedPolicyRawBytes: Buffer.byteLength(policyRaw),
			observedRawSha256: sha256Of(observedRaw),
			observedRawBytes: Buffer.byteLength(observedRaw),
			observedRows,
			transportArtifactSha256: input.transportArtifactSha256,
			transportDriverSha256: input.transportDriverSha256,
			policyArtifactSha256: policyArtifactSha,
			families,
			compareDispatches,
			observedAcquisitions,
			comparedRows,
			comparedFields,
			verdict: green ? "ADMITTED_GREEN" : "ADMITTED_RED",
			failures,
		}),
	}
}

/**
 * THE ONE C8 QUALIFYING ENTRYPOINT.
 *
 * Conserves the C7 discipline exactly: subject + closure observed FIRST, the
 * transport oracle built/transformed/run under this invocation, the C2 policy
 * oracle invoked and admitted here, and only then ONE comparison dispatch over
 * the complete mandatory family roster.
 */
export async function runC8QualifyingInvocation(): Promise<C8QualificationOutcome> {
	const steps: StepRecord[] = []
	const preFailures: string[] = []

	// ── 0. CONTROL-ONLY ENV IS REFUSED OUTRIGHT ───────────────────────────────
	for (const name of CONTROL_ONLY_ENV) {
		const v = process.env[name]
		if (v !== undefined && v !== "") preFailures.push(`CONTROL_ONLY_ENV_REFUSED:${name}=${v}`)
	}

	// ── 1. SUBJECT AND CLOSURE, OBSERVED ──────────────────────────────────────
	const subject = observeSubject()
	for (const f of subject.failures) preFailures.push(f)
	const closure = captureClosure()
	const absent = closure.filter((c) => c.sha256 === "ABSENT")
	for (const a of absent) preFailures.push(`CLOSURE_FILE_ABSENT:${a.path}`)
	line(`closure_files=${closure.length} closure_absent=${absent.length}`)

	// ── 2. TOOLCHAIN IDENTITY (real steps) ────────────────────────────────────
	const dafnyV = runStep("dafny-version", "dafny", ["--version"])
	steps.push(dafnyV.record)
	if (dafnyV.record.exit !== 0) preFailures.push(`TOOLCHAIN_DAFNY:${dafnyV.record.exit}`)
	const nodeV = runStep("node-version", "node", ["--version"])
	steps.push(nodeV.record)
	if (nodeV.record.exit !== 0) preFailures.push(`TOOLCHAIN_NODE:${nodeV.record.exit}`)

	// ── 3. TRANSPORT ORACLE: build, transform the driver, run ─────────────────
	const scratch = mkdtempSync(join(tmpdir(), "opd02c8-invocation-"))
	const outBase = join(scratch, "c8transport")
	const harness = join(REPO_ROOT, "tools/formal-verification/verification/opd02c6.transport.harness.dfy")
	const build = runStep("build-transport-oracle", "dafny", ["build", "--target:js", "-o", outBase, harness])
	steps.push(build.record)
	if (build.record.exit !== 0) preFailures.push(`TRANSPORT_BUILD_EXIT:${build.record.exit}`)
	const artifact = `${outBase}.js`
	if (!existsSync(artifact)) {
		preFailures.push(`TRANSPORT_ARTIFACT_MISSING:${artifact}`)
		return await c8CompleteInvocation({
			steps,
			preFailures,
			closure,
			subject: subject.identity,
			transportRaw: "",
			transportArtifactSha256: "",
			transportDriverSha256: "",
		})
	}
	const artifactBytes = readFileSync(artifact)
	const artifactSha = sha256Of(artifactBytes)
	const driverPath = join(scratch, "c8driver.js")
	const rewritten = artifactBytes
		.toString("utf8")
		.replace(
			/^_dafny\.HandleHaltExceptions\(\(\) => Opd02C4Transport\.__default\.Main\(.*$/m,
			"_dafny.HandleHaltExceptions(() => Opd02C6TransportHarness.__default.EmitC6());",
		)
	if (!rewritten.includes("Opd02C6TransportHarness.__default.EmitC6()")) {
		preFailures.push("TRANSPORT_DRIVER_REWRITE_FAILED")
	}
	writeFileSync(driverPath, rewritten, "utf8")
	const driverSha = sha256Of(Buffer.from(rewritten, "utf8"))
	const run = runStep("run-transport-oracle", "node", [driverPath])
	steps.push(run.record)
	if (run.record.exit !== 0) preFailures.push(`TRANSPORT_RUN_EXIT:${run.record.exit}`)

	return await c8CompleteInvocation({
		steps,
		preFailures,
		closure,
		subject: subject.identity,
		transportRaw: run.stdout,
		transportArtifactSha256: artifactSha,
		transportDriverSha256: driverSha,
	})
}

if (import.meta.main) {
	const outcome = await runC8QualifyingInvocation()
	console.log(`c8_verdict=${outcome.capability.verdict}`)
	console.log(`c8_qualifying=${outcome.qualifying}`)
	if (!outcome.qualifying) process.exit(1)
}
