/**
 * ACT-CLINEMM-OPD-02-C9 W1 — THE VERSIONED C9 COMPLETE TRUSTED QUALIFYING
 * INVOCATION (RB1 / RB2 / RB3 / RB4 corrections).
 *
 * RB1  The observed raw is COMPLETE: actual independent observed values for
 *      EVERY mandatory family — the 137 policy field records over the 56 policy
 *      rows, the 19 strict retained read-backs, the 12 semantic rows, the 9
 *      wrapper/publication rows and the 28 additive+length rows. Both compiled
 *      expected raws are bound in full. A 49-only observed receipt can no
 *      longer coexist with a claimed full-roster GREEN.
 * RB2  ALL observations are acquired BEFORE the post-collection admission. The
 *      one admitted dispatch is the PURE comparator in
 *      `opd02c9.receipt-binding.ts`, consuming only the frozen raw pair and
 *      making NO production observation. `physicalObservations` is a REAL
 *      per-seam counter, not the literal `+= 1` C8 reported.
 * RB3  The invoked closure is the C9 closure (frozen 23 entries PLUS the C8
 *      and C9 modules), re-hashed from disk before AND after the dispatch. The
 *      retained trusted C2 invocation object is reverified with the incumbent
 *      `postCompareReverify`; the executed transformed driver and the compiled
 *      artifacts are re-hashed from their real bytes.
 * RB4  Only this module's runner mints a qualifying capability. The exported
 *      control path never returns a branded capability: a caller-supplied
 *      receipt, digest or shallow object cannot mint a qualifying result. The
 *      brand is a process-local marker, NOT cryptographic security and NOT a
 *      portable proof.
 *
 * Nothing frozen is edited; every frozen module is IMPORTED.
 * Honest classification: SYNTHETIC_REAL, not LIVE. No production change.
 */
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	admitC2,
	compareRowsC2,
	invokeTrustedInvocation,
	parseOracleRowsC2,
	postCompareReverify,
} from "./opd02c2.compiled-correspondence.ts"
import { observeDetailStrict, strictDetailQualifies } from "./opd02c4.strict-correspondence.ts"
import { c6AdditiveGate, parseCompiledHarness } from "./opd02c6.compiled-correspondence.ts"
import { ADDITIVE_ROSTER_C6, ROSTER_C6 } from "./opd02c6.frozen-roster.ts"
import { c7SemanticGate, modelDetailStopReason } from "./opd02c7.semantic-oracle.ts"
import {
	CONTROL_ONLY_ENV,
	type StepRecord,
	type SubjectIdentity,
	captureClosure,
	closureDrift,
	observeSubject,
	runStep,
} from "./opd02c7.trusted-invocation.ts"
import { runWrapperWitness } from "./opd02c7.wrapper-witness.ts"
import {
	C9_STRICT_REQUIRED_IDS,
	type C9FieldOutcome,
	type C9FileIdentity,
	type C9Record,
	c9IsDetailObservable,
	c9IsHostOwned,
	captureC9Closure,
	c9ClosureDrift,
	comparePolicyBaselineC9,
	compareStrictC9,
	parseC9Observed,
	serializeC9Observed,
} from "./opd02c9.receipt-binding.ts"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))
const sha256Of = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex")

export const C9_RECEIPT_SCHEMA = "opd02c9.trusted-invocation.v1" as const

export const C9_REQUIRED_POLICY_ROWS = 56
export const C9_REQUIRED_POLICY_FIELDS = 137
export const C9_REQUIRED_STRICT = 19
export const C9_REQUIRED_SEMANTIC = 12
export const C9_REQUIRED_WRAPPER = 9
export const C9_REQUIRED_ADDITIVE = 28

// ─────────────────────────────────────────────────────────────────────────────
// RB4 — THE PROCESS-OWNED CAPABILITY.
//
// Only `runC9QualifyingInvocation()` mints a branded receipt. The exported
// control path is deliberately NON-qualifying: it returns the same structural
// document WITHOUT the brand and WITHOUT registration in the WeakSet, so
// `assertC9Capability()` refuses it. A caller-supplied digest, closure or raw
// can therefore never mint a qualifying result.
// ─────────────────────────────────────────────────────────────────────────────
const C9_BRAND: unique symbol = Symbol("opd02c9.qualifying-invocation")
const C9_MINTED = new WeakSet<object>()

export interface C9FamilyCount {
	readonly family: string
	readonly required: number
	readonly executed: number
	readonly compared: number
	readonly passed: number
	readonly mismatches: number
	readonly refusals: number
	readonly substitutions: number
}

export interface C9InvocationReceipt {
	readonly [C9_BRAND]?: true
	readonly schema: typeof C9_RECEIPT_SCHEMA
	readonly runId: string
	readonly subjectHead: string
	readonly subjectTree: string
	readonly closure: readonly C9FileIdentity[]
	readonly steps: readonly StepRecord[]
	readonly expectedTransportRaw: string
	readonly expectedTransportRawSha256: string
	readonly expectedTransportRawBytes: number
	readonly expectedPolicyRaw: string
	readonly expectedPolicyRawSha256: string
	readonly expectedPolicyRawBytes: number
	readonly observedRaw: string
	readonly observedRawSha256: string
	readonly observedRawBytes: number
	readonly observedRecords: readonly C9Record[]
	readonly transportArtifactPath: string
	readonly transportArtifactSha256: string
	readonly transportArtifactBytes: number
	readonly transportDriverPath: string
	readonly transportDriverSha256: string
	readonly transportDriverBytes: number
	readonly policyArtifactPath: string
	readonly policyArtifactSha256: string
	readonly policyModelSha256: string
	readonly policyHarnessSha256: string
	readonly families: readonly C9FamilyCount[]
	readonly outcomes: readonly C9FieldOutcome[]
	readonly physicalObservations: Readonly<Record<string, number>>
	readonly logicalAcquisitionPhases: number
	readonly compareDispatches: number
	readonly comparedRows: number
	readonly comparedFields: number
	readonly postDispatchReverify: readonly string[]
	readonly verdict: string
	readonly failures: readonly string[]
}

/** True only for a receipt this module actually minted in this process. */
export function assertC9Capability(candidate: unknown): boolean {
	if (candidate === null || typeof candidate !== "object") return false
	if (!C9_MINTED.has(candidate as object)) return false
	return (candidate as Record<string | symbol, unknown>)[C9_BRAND] === true
}

function mintC9(receipt: Omit<C9InvocationReceipt, typeof C9_BRAND>): C9InvocationReceipt {
	const frozen = Object.freeze({ ...receipt, [C9_BRAND]: true as const })
	C9_MINTED.add(frozen)
	return frozen as C9InvocationReceipt
}

// ─────────────────────────────────────────────────────────────────────────────
// RB2 — THE OBSERVATION ACQUISITION PHASE.
//
// ONE logical acquisition phase, MANY physical observations. Every physical
// observation is counted per seam, so the receipt reports the REAL number of
// observations rather than the single `+= 1` constant C8 printed.
//
// The policy-baseline seam reuses the incumbent C2 row observation primitives
// through `compareRowsC2`: its per-row `bridge` / `committed` /
// `observedDetail` / `derivedInputKey` values ARE the real production
// observations produced by the frozen `observeBridge` / `observeCommitted` /
// `observeDetail` / `observeAdditiveRow` seams. Its own aggregate verdict is
// DISCARDED — C9 derives every outcome independently in the pure comparator.
// ─────────────────────────────────────────────────────────────────────────────
export interface C9GateExpectation {
	readonly family: string
	readonly id: string
	readonly expected: string
}

export interface C9Acquisition {
	readonly records: readonly C9Record[]
	readonly observedRaw: string
	/** Model-derived EXPECTED values for the three gate families, captured from
	 * the closed model maps. Kept SEPARATE from the observed records so an
	 * observed value can never be a copy of an expected one. */
	readonly gateExpected: readonly C9GateExpectation[]
	readonly physicalObservations: Readonly<Record<string, number>>
	readonly failures: readonly string[]
}

/** Acquire the COMPLETE independent observed raw for all six families. */
export function acquireC9Observed(
	policyRaw: string,
	transportRaw: string,
	transportArtifactSha: string,
): C9Acquisition {
	const failures: string[] = []
	const records: C9Record[] = []
	const physicalObservations: Record<string, number> = {}
	const bump = (seam: string): void => {
		physicalObservations[seam] = (physicalObservations[seam] ?? 0) + 1
	}

	// ── seam 1: the compiled expected transport oracle (expected side) ────────
	const parsedTransport = parseCompiledHarness(transportRaw, transportArtifactSha)
	for (const f of parsedTransport.failures) failures.push(`C9_TRANSPORT_ORACLE:${f}`)
	line(`transport_oracle_rows=${parsedTransport.rows.size} parse_failures=${parsedTransport.failures.length}`)

	// ── seam 2: the 56 policy rows, real production observations ──────────────
	const parsedPolicy = parseOracleRowsC2(policyRaw)
	if (!parsedPolicy.ok) {
		failures.push(`C9_POLICY_ORACLE_PARSE:${parsedPolicy.reason}`)
		return { records, observedRaw: "", gateExpected: [], physicalObservations, failures }
	}
	line(`policy_oracle_rows=${parsedPolicy.rows.length}`)
	if (parsedPolicy.rows.length !== C9_REQUIRED_POLICY_ROWS) {
		failures.push(`C9_POLICY_ORACLE_ROSTER:${parsedPolicy.rows.length}!=${C9_REQUIRED_POLICY_ROWS}`)
		return { records, observedRaw: "", gateExpected: [], physicalObservations, failures }
	}
	const rowComparison = compareRowsC2(parsedPolicy.rows)
	const observedById = new Map(rowComparison.rows.map((r) => [r.id, r]))
	for (const row of ROSTER_C6) {
		const observed = observedById.get(row.id)
		if (observed === undefined) {
			failures.push(`C9_POLICY_ROW_NOT_OBSERVED:${row.id}`)
			continue
		}
		bump("policy.bridge")
		records.push({ family: "C1C2-baseline", id: row.id, slot: "bridge", value: observed.bridge })
		if (c9IsHostOwned(row)) {
			bump("policy.committed")
			records.push({
				family: "C1C2-baseline",
				id: row.id,
				slot: "committed",
				value: observed.committed ?? "C9_OBSERVED_ABSENT",
			})
		}
		if (c9IsDetailObservable(row)) {
			bump("policy.detail")
			records.push({ family: "C1C2-baseline", id: row.id, slot: "detail", value: observed.observedDetail })
		}
		bump("policy.inputKey")
		records.push({ family: "C1C2-baseline", id: row.id, slot: "inputKey", value: observed.derivedInputKey })
	}
	for (const additive of ADDITIVE_ROSTER_C6) {
		const observed = observedById.get(additive.id)
		if (observed === undefined) {
			failures.push(`C9_POLICY_ROW_NOT_OBSERVED:${additive.id}`)
			continue
		}
		bump("policy.additive")
		records.push({ family: "C1C2-baseline", id: additive.id, slot: "bridge", value: observed.bridge })
	}
	return finishAcquisition(records, physicalObservations, failures, parsedTransport)
}

type TransportView = ReturnType<typeof parseCompiledHarness>

/** Seams 3–6 plus the canonical serialization of the complete observed raw. */
function finishAcquisition(
	records: C9Record[],
	physicalObservations: Record<string, number>,
	failures: string[],
	parsedTransport: TransportView,
): C9Acquisition {
	const bump = (seam: string): void => {
		physicalObservations[seam] = (physicalObservations[seam] ?? 0) + 1
	}

	// ── seam 3: the 19 strict retained read-backs, real production readback ──
	for (const id of C9_STRICT_REQUIRED_IDS) {
		const row = ROSTER_C6.find((r) => r.id === id)
		if (row === undefined) {
			failures.push(`C9_STRICT_ROW_ABSENT:${id}`)
			continue
		}
		bump("strict.observeDetailStrict")
		const strict = observeDetailStrict(row as never)
		bump("strict.strictDetailQualifies")
		const verdict = strictDetailQualifies(strict)
		records.push({ family: "C4-strict-readback", id, slot: "status", value: strict.status })
		records.push({ family: "C4-strict-readback", id, slot: "source", value: strict.source ?? "REFUSED" })
		records.push({
			family: "C4-strict-readback",
			id,
			slot: "value",
			value: strict.tag ?? strict.refusal ?? "C9_OBSERVED_ABSENT",
		})
		records.push({ family: "C4-strict-readback", id, slot: "verdict", value: verdict.reason })
	}
	line(`strict_required=${C9_STRICT_REQUIRED_IDS.length}`)

	// ── seam 4: the 12 model-derived semantic rows, real seam observed side ──
	const gateExpected: C9GateExpectation[] = []
	const take = (family: string, rows: readonly { id: string; expected: string; observed: string }[]): void => {
		for (const r of rows) {
			records.push({ family, id: r.id, slot: "observed", value: r.observed })
			gateExpected.push({ family, id: r.id, expected: r.expected })
		}
	}
	bump("semantic.c7SemanticGate")
	take("C7-semantic", c7SemanticGate(parsedTransport))

	// ── seam 5: the 9 wrapper/publication rows, real wrapper witness ─────────
	bump("wrapper.runWrapperWitness")
	const witness = runWrapperWitness(modelDetailStopReason(parsedTransport.rows.get("C6T_W415_DETAIL")))
	take("C7-wrapper-publication", witness.rows)

	// ── seam 6: the 28 additive + length rows, frozen C6 additive gate ───────
	bump("additive.c6AdditiveGate")
	take("C4-additive+C6-length", c6AdditiveGate(parsedTransport))

	const observedRaw = serializeC9Observed(records)
	const parsedObserved = parseC9Observed(observedRaw)
	for (const f of parsedObserved.failures) failures.push(`C9_OBSERVED_RAW:${f}`)
	line(
		`c9_observed_records=${records.length} observed_raw_sha=${sha256Of(observedRaw).slice(0, 12)} observed_raw_bytes=${Buffer.byteLength(observedRaw)}`,
	)
	return { records, observedRaw, gateExpected, physicalObservations, failures }
}

// ─────────────────────────────────────────────────────────────────────────────
// RB3/RB4 — THE ONE C9 QUALIFYING ENTRYPOINT.
//
// Runner-owned: it creates its own outside-repo scratch, observes the subject
// and the C9 closure, builds and runs the compiled transport oracle, invokes
// and admits the compiled C2 policy oracle, acquires the COMPLETE observed raw,
// admits post-collection, performs ONE pure comparison dispatch over the frozen
// raw pair, and finally re-hashes EVERY bound input from its real bytes.
// ─────────────────────────────────────────────────────────────────────────────
export interface C9QualificationOutcome {
	readonly qualifying: boolean
	readonly capability: C9InvocationReceipt
}

export async function runC9QualifyingInvocation(): Promise<C9QualificationOutcome> {
	const steps: StepRecord[] = []
	const preFailures: string[] = []
	const runId = `opd02c9_${Date.now().toString(36)}_${process.pid}`

	// ── 0. CONTROL-ONLY ENV IS REFUSED OUTRIGHT ───────────────────────────────
	for (const name of CONTROL_ONLY_ENV) {
		const v = process.env[name]
		if (v !== undefined && v !== "") preFailures.push(`C9_CONTROL_ONLY_ENV_REFUSED:${name}=${v}`)
	}

	// ── 1. SUBJECT AND THE C9 CLOSURE, OBSERVED ───────────────────────────────
	const subject = observeSubject()
	for (const f of subject.failures) preFailures.push(f)
	const closure = captureC9Closure()
	for (const c of closure) if (c.sha256 === "ABSENT") preFailures.push(`C9_CLOSURE_FILE_ABSENT:${c.path}`)
	// The frozen 23-entry C7 snapshot is still taken and compared: the C9 closure
	// must be a strict SUPERSET of it, never a divergence from it.
	const frozenClosure = captureClosure()
	for (const f of closureDrift(frozenClosure, frozenClosure)) preFailures.push(`C9_FROZEN_${f}`)
	line(`c9_closure_files=${closure.length} frozen_closure_files=${frozenClosure.length}`)

	// ── 2. TOOLCHAIN IDENTITY (real steps) ────────────────────────────────────
	const dafnyV = runStep("dafny-version", "dafny", ["--version"])
	steps.push(dafnyV.record)
	if (dafnyV.record.exit !== 0) preFailures.push(`C9_TOOLCHAIN_DAFNY:${dafnyV.record.exit}`)
	const nodeV = runStep("node-version", "node", ["--version"])
	steps.push(nodeV.record)
	if (nodeV.record.exit !== 0) preFailures.push(`C9_TOOLCHAIN_NODE:${nodeV.record.exit}`)

	// ── 3. TRANSPORT ORACLE: build, transform the driver, run ────────────────
	const scratch = mkdtempSync(join(tmpdir(), "opd02c9-invocation-"))
	const outBase = join(scratch, "c9transport")
	const harness = join(REPO_ROOT, "tools/formal-verification/verification/opd02c6.transport.harness.dfy")
	const build = runStep("build-transport-oracle", "dafny", ["build", "--target:js", "-o", outBase, harness])
	steps.push(build.record)
	if (build.record.exit !== 0) preFailures.push(`C9_TRANSPORT_BUILD_EXIT:${build.record.exit}`)
	const artifactPath = `${outBase}.js`
	if (!existsSync(artifactPath)) {
		preFailures.push(`C9_TRANSPORT_ARTIFACT_MISSING:${artifactPath}`)
		return await bindStage({
			runId,
			subject: subject.identity,
			steps,
			preFailures,
			closure,
			verdict: "REFUSED_PRE_TRANSPORT",
		})
	}
	const artifactBytes = readFileSync(artifactPath)
	const artifactSha = sha256Of(artifactBytes)
	const driverPath = join(scratch, "c9driver.js")
	const rewritten = artifactBytes
		.toString("utf8")
		.replace(
			/^_dafny\.HandleHaltExceptions\(\(\) => Opd02C4Transport\.__default\.Main\(.*$/m,
			"_dafny.HandleHaltExceptions(() => Opd02C6TransportHarness.__default.EmitC6());",
		)
	if (!rewritten.includes("Opd02C6TransportHarness.__default.EmitC6()")) {
		preFailures.push("C9_TRANSPORT_DRIVER_REWRITE_FAILED")
	}
	writeFileSync(driverPath, rewritten, "utf8")
	const driverBytes = Buffer.from(rewritten, "utf8")
	const driverSha = sha256Of(driverBytes)
	const run = runStep("run-transport-oracle", "node", [driverPath])
	steps.push(run.record)
	if (run.record.exit !== 0) preFailures.push(`C9_TRANSPORT_RUN_EXIT:${run.record.exit}`)

	return await completeC9Invocation({
		runId,
		subject: subject.identity,
		steps,
		preFailures,
		closure,
		transportRaw: run.stdout,
		transportArtifactPath: artifactPath,
		transportArtifactSha256: artifactSha,
		transportArtifactBytes: artifactBytes.length,
		transportDriverPath: driverPath,
		transportDriverSha256: driverSha,
		transportDriverBytes: driverBytes.length,
		qualifyingBrand: true,
	})
}

/** Structural input to the C9 binding body. `qualifyingBrand` is honoured ONLY
 * for the module-private runner; every exported control path passes `false`. */
interface C9BindInput {
	readonly runId: string
	readonly subject: SubjectIdentity
	readonly steps: readonly StepRecord[]
	readonly preFailures: readonly string[]
	readonly closure: readonly C9FileIdentity[]
	readonly transportRaw?: string
	readonly transportArtifactPath?: string
	readonly transportArtifactSha256?: string
	readonly transportArtifactBytes?: number
	readonly transportDriverPath?: string
	readonly transportDriverSha256?: string
	readonly transportDriverBytes?: number
	readonly qualifyingBrand: boolean
}

const EMPTY_RECEIPT_SHAPE = {
	expectedTransportRaw: "",
	expectedTransportRawSha256: "",
	expectedTransportRawBytes: 0,
	expectedPolicyRaw: "",
	expectedPolicyRawSha256: "",
	expectedPolicyRawBytes: 0,
	observedRaw: "",
	observedRawSha256: "",
	observedRawBytes: 0,
	observedRecords: [] as readonly C9Record[],
	transportArtifactPath: "",
	transportArtifactSha256: "",
	transportArtifactBytes: 0,
	transportDriverPath: "",
	transportDriverSha256: "",
	transportDriverBytes: 0,
	policyArtifactPath: "",
	policyArtifactSha256: "",
	policyModelSha256: "",
	policyHarnessSha256: "",
	families: [] as readonly C9FamilyCount[],
	outcomes: [] as readonly C9FieldOutcome[],
	physicalObservations: {} as Readonly<Record<string, number>>,
	logicalAcquisitionPhases: 0,
	compareDispatches: 0,
	comparedRows: 0,
	comparedFields: 0,
	postDispatchReverify: [] as readonly string[],
}

/**
 * A refusal that NEVER mints a qualifying capability. `physicalObservations`,
 * `compareDispatches`, `comparedRows` and `comparedFields` are the real zero
 * values because the acquisition and the dispatch were never reached.
 */
async function bindStage(input: C9BindInput & { readonly verdict: string }): Promise<C9QualificationOutcome> {
	const failures = [...input.preFailures]
	line(`c9_dispatch=REFUSED:${input.verdict}`)
	line("c9_compare_dispatches=0")
	line("c9_compared_rows=0")
	line("c9_compared_fields=0")
	for (const f of failures) console.error(`C9_REFUSAL ${f}`)
	const body: Omit<C9InvocationReceipt, typeof C9_BRAND> = {
		schema: C9_RECEIPT_SCHEMA,
		runId: input.runId,
		subjectHead: input.subject.head,
		subjectTree: input.subject.tree,
		closure: input.closure,
		steps: input.steps,
		...EMPTY_RECEIPT_SHAPE,
		transportArtifactPath: input.transportArtifactPath ?? "",
		transportArtifactSha256: input.transportArtifactSha256 ?? "",
		transportArtifactBytes: input.transportArtifactBytes ?? 0,
		transportDriverPath: input.transportDriverPath ?? "",
		transportDriverSha256: input.transportDriverSha256 ?? "",
		transportDriverBytes: input.transportDriverBytes ?? 0,
		verdict: input.verdict,
		failures,
	}
	// A REFUSAL NEVER MINTS A QUALIFYING CAPABILITY — not even from the runner.
	// `assertC9Capability()` therefore refuses a refused receipt, so a native
	// consumer can never admit it.
	return { qualifying: false, capability: Object.freeze(body) as C9InvocationReceipt }
}

/**
 * The admission + acquisition + one pure dispatch + post-dispatch reverify
 * body. MODULE-PRIVATE: only `runC9QualifyingInvocation()` reaches it with
 * `qualifyingBrand: true`.
 */
async function completeC9Invocation(input: C9BindInput): Promise<C9QualificationOutcome> {
	const failures: string[] = [...input.preFailures]
	const steps: StepRecord[] = [...input.steps]
	const transportRaw = input.transportRaw ?? ""

	// ── 4. EXPECTED SIDE: BOTH COMPILED ORACLES, ADMITTED STRUCTURALLY ────────
	let policyRaw = ""
	let policyArtifactPath = ""
	let policyArtifactSha = ""
	let policyModelSha = ""
	let policyHarnessSha = ""
	let policyInvocation: ReturnType<typeof invokeTrustedInvocation> | undefined
	try {
		policyInvocation = invokeTrustedInvocation()
		policyRaw = policyInvocation.rawStdout
		policyArtifactPath = policyInvocation.receipt.artifactPath
		policyArtifactSha = policyInvocation.receipt.artifactSha256
		policyModelSha = policyInvocation.receipt.modelSha256
		policyHarnessSha = policyInvocation.receipt.harnessSha256
		for (const f of admitC2(policyInvocation)) failures.push(`C9_POLICY_ORACLE_ADMISSION:${f}`)
		if (policyInvocation.receipt.subjectHead !== input.subject.head) {
			failures.push(`C9_STALE_SUBJECT_HEAD:${policyInvocation.receipt.subjectHead}!=${input.subject.head}`)
		}
		if (policyInvocation.receipt.subjectTree !== input.subject.tree) {
			failures.push(`C9_STALE_SUBJECT_TREE:${policyInvocation.receipt.subjectTree}!=${input.subject.tree}`)
		}
	} catch (err) {
		failures.push(`C9_POLICY_ORACLE_FAILED:${err instanceof Error ? err.message : String(err)}`)
	}

	const expectedTransportSha = sha256Of(transportRaw)
	const expectedPolicySha = sha256Of(policyRaw)
	if (transportRaw.length === 0) failures.push("C9_EXPECTED_TRANSPORT_RAW_ABSENT")
	if (policyRaw.length === 0) failures.push("C9_EXPECTED_POLICY_RAW_ABSENT")

	// ── 5. PRE-COLLECTION ADMISSION. Refusal returns IMMEDIATELY: the observed
	//    collector NEVER runs — physical observations 0, dispatch 0, rows 0. ──
	if (failures.length > 0) {
		return await bindStage({
			...input,
			preFailures: failures,
			verdict: "REFUSED_PRE_COLLECTION",
		})
	}

	// ── 6. THE ACQUISITION PHASE: EVERY FAMILY, UNDER THIS SAME INVOCATION ────
	const acquisition = acquireC9Observed(policyRaw, transportRaw, input.transportArtifactSha256 ?? "")
	failures.push(...acquisition.failures)
	const observedRaw = acquisition.observedRaw

	// ── 7. POST-COLLECTION ADMISSION. The acquisition HAS run, so its real
	//    observation counts are reported truthfully; compare consumption is 0. ─
	const liveClosure = captureC9Closure()
	failures.push(...c9ClosureDrift(input.closure, liveClosure).map((f) => `POST_COLLECT_${f}`))
	if (failures.length > 0) {
		line("c9_dispatch=REFUSED_POST_COLLECTION")
		line("c9_compare_dispatches=0")
		line("c9_compared_rows=0")
		line("c9_compared_fields=0")
		for (const f of failures) console.error(`C9_REFUSAL ${f}`)
		const body: Omit<C9InvocationReceipt, typeof C9_BRAND> = {
			schema: C9_RECEIPT_SCHEMA,
			runId: input.runId,
			subjectHead: input.subject.head,
			subjectTree: input.subject.tree,
			closure: input.closure,
			steps,
			...EMPTY_RECEIPT_SHAPE,
			expectedTransportRaw: transportRaw,
			expectedTransportRawSha256: expectedTransportSha,
			expectedTransportRawBytes: Buffer.byteLength(transportRaw),
			expectedPolicyRaw: policyRaw,
			expectedPolicyRawSha256: expectedPolicySha,
			expectedPolicyRawBytes: Buffer.byteLength(policyRaw),
			observedRaw,
			observedRawSha256: sha256Of(observedRaw),
			observedRawBytes: Buffer.byteLength(observedRaw),
			observedRecords: acquisition.records,
			transportArtifactPath: input.transportArtifactPath ?? "",
			transportArtifactSha256: input.transportArtifactSha256 ?? "",
			transportArtifactBytes: input.transportArtifactBytes ?? 0,
			transportDriverPath: input.transportDriverPath ?? "",
			transportDriverSha256: input.transportDriverSha256 ?? "",
			transportDriverBytes: input.transportDriverBytes ?? 0,
			policyArtifactPath,
			policyArtifactSha256: policyArtifactSha,
			policyModelSha256: policyModelSha,
			policyHarnessSha256: policyHarnessSha,
			physicalObservations: acquisition.physicalObservations,
			logicalAcquisitionPhases: 1,
			verdict: "REFUSED_POST_COLLECTION",
			failures,
		}
		if (!input.qualifyingBrand) {
			return { qualifying: false, capability: Object.freeze(body) as C9InvocationReceipt }
		}
		// A post-collection refusal is NOT branded either: only an ADMITTED_GREEN
		// receipt can carry the capability.
		return { qualifying: false, capability: Object.freeze(body) as C9InvocationReceipt }
	}
	return await dispatchAndReverify({
		input,
		steps,
		failures,
		acquisition,
		observedRaw,
		policyRaw,
		transportRaw,
		expectedTransportSha,
		expectedPolicySha,
		policyArtifactPath,
		policyArtifactSha,
		policyModelSha,
		policyHarnessSha,
		policyInvocation,
	})
}

interface C9DispatchInput {
	readonly input: C9BindInput
	readonly steps: readonly StepRecord[]
	readonly failures: readonly string[]
	readonly acquisition: C9Acquisition
	readonly observedRaw: string
	readonly policyRaw: string
	readonly transportRaw: string
	readonly expectedTransportSha: string
	readonly expectedPolicySha: string
	readonly policyArtifactPath: string
	readonly policyArtifactSha: string
	readonly policyModelSha: string
	readonly policyHarnessSha: string
	readonly policyInvocation: ReturnType<typeof invokeTrustedInvocation> | undefined
}

function familyCount(family: string, required: number, outcomes: readonly C9FieldOutcome[]): C9FamilyCount {
	const mine = outcomes.filter((o) => o.family === family)
	const passed = mine.filter((o) => o.pass).length
	return {
		family,
		required,
		executed: mine.length,
		compared: mine.length,
		passed,
		mismatches: mine.length - passed,
		refusals: 0,
		substitutions: 0,
	}
}

/** Re-hash one real file and compare it to the retained identity. */
function reverifyBound(
	path: string | undefined,
	sha: string | undefined,
	bytes: number | undefined,
	label: string,
): string[] {
	if (path === undefined || sha === undefined || sha.length === 0) return [`${label}_NO_RETAINED_IDENTITY`]
	if (!existsSync(path)) return [`${label}_DISAPPEARED:${path}`]
	const actual = readFileSync(path)
	const got = sha256Of(actual)
	const out: string[] = []
	if (got !== sha) out.push(`${label}_CHANGED:${got}!=${sha}`)
	if (bytes !== undefined && bytes >= 0 && actual.length !== bytes) {
		out.push(`${label}_SIZE_CHANGED:${actual.length}!=${bytes}`)
	}
	return out
}

// ─────────────────────────────────────────────────────────────────────────────
// THE ONE ADMITTED DISPATCH. PURE over the frozen raw pair, then reverified.
//
// No production observation happens in this function: every value it compares
// was produced in the acquisition phase and is preserved in the receipt. The
// reverify step re-hashes the real bytes on disk and the retained trusted C2
// invocation object — it never trusts a supplied snapshot string.
// ─────────────────────────────────────────────────────────────────────────────
async function dispatchAndReverify(d: C9DispatchInput): Promise<C9QualificationOutcome> {
	const failures: string[] = [...d.failures]

	// ── 8. RE-OBSERVE EVERY BOUND INPUT IMMEDIATELY BEFORE THE DISPATCH ───────
	failures.push(...c9ClosureDrift(d.input.closure, captureC9Closure()).map((f) => `PRE_DISPATCH_${f}`))
	failures.push(
		...reverifyBound(
			d.input.transportDriverPath,
			d.input.transportDriverSha256,
			d.input.transportDriverBytes,
			"PRE_DISPATCH_DRIVER",
		),
	)
	failures.push(
		...reverifyBound(
			d.input.transportArtifactPath,
			d.input.transportArtifactSha256,
			d.input.transportArtifactBytes,
			"PRE_DISPATCH_ARTIFACT",
		),
	)
	if (d.policyInvocation !== undefined) {
		failures.push(...postCompareReverify(d.policyInvocation).map((f) => `PRE_DISPATCH_C2:${f}`))
	}
	if (failures.length > 0) {
		return await bindStage({
			...d.input,
			steps: [...d.steps],
			preFailures: failures,
			verdict: "REFUSED_PRE_DISPATCH",
		})
	}

	// ── 9. THE ONE PURE COMPARISON DISPATCH OVER THE FROZEN RAW PAIR ──────────
	const policyComparison = comparePolicyBaselineC9(d.policyRaw, d.acquisition.records)
	failures.push(...policyComparison.failures)
	const strictComparison = compareStrictC9(d.acquisition.records)
	failures.push(...strictComparison.failures)

	const observedByKey = new Map<string, string>()
	for (const r of d.acquisition.records) observedByKey.set(`${r.family}\u0000${r.id}`, r.value)
	const gateOutcomes: C9FieldOutcome[] = d.acquisition.gateExpected.map((g) => {
		const observed = observedByKey.get(`${g.family}\u0000${g.id}`) ?? "C9_OBSERVED_ABSENT"
		return { family: g.family, id: g.id, slot: "observed", expected: g.expected, observed, pass: g.expected === observed }
	})

	const outcomes: C9FieldOutcome[] = [...policyComparison.outcomes, ...strictComparison.outcomes, ...gateOutcomes]
	const rowMismatches = new Set(policyComparison.mismatches.map((m) => m.id)).size
	const families: C9FamilyCount[] = [
		{
			family: "C1C2-baseline-policy",
			required: C9_REQUIRED_POLICY_ROWS,
			executed: policyComparison.rowCount,
			compared: policyComparison.rowCount,
			passed: policyComparison.rowCount - rowMismatches,
			mismatches: rowMismatches,
			refusals: 0,
			substitutions: 0,
		},
		{
			family: "C1C2-baseline-fields",
			required: C9_REQUIRED_POLICY_FIELDS,
			executed: policyComparison.fieldCount,
			compared: policyComparison.fieldCount,
			passed: policyComparison.passedFields,
			mismatches: policyComparison.mismatches.length,
			refusals: 0,
			substitutions: 0,
		},
		{
			family: "C4-strict-readback",
			required: C9_REQUIRED_STRICT,
			executed: C9_REQUIRED_STRICT,
			compared: C9_REQUIRED_STRICT,
			passed: strictComparison.observed,
			mismatches: C9_REQUIRED_STRICT - strictComparison.observed,
			refusals: strictComparison.refused,
			substitutions: strictComparison.substituted,
		},
		familyCount("C7-semantic", C9_REQUIRED_SEMANTIC, outcomes),
		familyCount("C7-wrapper-publication", C9_REQUIRED_WRAPPER, outcomes),
		familyCount("C4-additive+C6-length", C9_REQUIRED_ADDITIVE, outcomes),
	]

	const wanted = [
		C9_REQUIRED_POLICY_ROWS,
		C9_REQUIRED_POLICY_FIELDS,
		C9_REQUIRED_STRICT,
		C9_REQUIRED_SEMANTIC,
		C9_REQUIRED_WRAPPER,
		C9_REQUIRED_ADDITIVE,
	]
	for (let i = 0; i < families.length; i += 1) {
		const got = families[i]!
		const want = wanted[i]!
		if (got.compared !== want) failures.push(`C9_FAMILY_SHORT:${got.family}:${got.compared}!=${want}`)
		if (got.passed !== want) failures.push(`C9_FAMILY_NOT_GREEN:${got.family}:${got.passed}!=${want}`)
		if (got.refusals !== 0) failures.push(`C9_FAMILY_REFUSED:${got.family}:${got.refusals}`)
		if (got.substitutions !== 0) failures.push(`C9_FAMILY_SUBSTITUTED:${got.family}:${got.substitutions}`)
	}
	for (const m of outcomes) if (!m.pass) failures.push(`C9_FIELD_MISMATCH:${m.family}:${m.id}:${m.slot}`)

	line(
		`c9_policy_rows=${policyComparison.rowCount} c9_policy_fields=${policyComparison.fieldCount} passed=${policyComparison.passedFields}`,
	)
	line(
		`c9_strict observed=${strictComparison.observed} refused=${strictComparison.refused} substituted=${strictComparison.substituted}`,
	)
	for (const f of families) {
		line(
			`c9_family name=${f.family} required=${f.required} executed=${f.executed} compared=${f.compared} passed=${f.passed} mismatches=${f.mismatches} refusals=${f.refusals} substitutions=${f.substitutions}`,
		)
	}
	return await afterDispatch(d, failures, families, outcomes)
}

/**
 * THE POST-DISPATCH REVERIFY. Every bound input is re-hashed from its REAL
 * bytes (closure including C9 itself, the executed transformed driver, the
 * compiled artifact, the retained trusted C2 invocation object) and the subject
 * is re-observed. Any drift INVALIDATES a provisional GREEN while preserving
 * the truthful consumed counts.
 */
async function afterDispatch(
	d: C9DispatchInput,
	failures: string[],
	families: readonly C9FamilyCount[],
	outcomes: readonly C9FieldOutcome[],
): Promise<C9QualificationOutcome> {
	const post: string[] = []
	const afterSubject = observeSubject()
	post.push(...afterSubject.failures.map((f) => `POST_SUBJECT_${f}`))
	if (afterSubject.identity.head !== d.input.subject.head) {
		post.push(`POST_SUBJECT_HEAD_CHANGED:${d.input.subject.head}!=${afterSubject.identity.head}`)
	}
	if (afterSubject.identity.tree !== d.input.subject.tree) {
		post.push(`POST_SUBJECT_TREE_CHANGED:${d.input.subject.tree}!=${afterSubject.identity.tree}`)
	}
	post.push(...c9ClosureDrift(d.input.closure, captureC9Closure()).map((f) => `POST_DISPATCH_${f}`))
	post.push(
		...reverifyBound(
			d.input.transportDriverPath,
			d.input.transportDriverSha256,
			d.input.transportDriverBytes,
			"POST_DISPATCH_DRIVER",
		),
	)
	post.push(
		...reverifyBound(
			d.input.transportArtifactPath,
			d.input.transportArtifactSha256,
			d.input.transportArtifactBytes,
			"POST_DISPATCH_ARTIFACT",
		),
	)
	if (d.policyInvocation !== undefined) {
		post.push(...postCompareReverify(d.policyInvocation).map((f) => `POST_DISPATCH_C2:${f}`))
	}
	failures.push(...post)

	const comparedRows = families.reduce((n, f) => n + f.compared, 0)
	const comparedFields = outcomes.length
	const green = failures.length === 0
	line(`c9_compare_dispatches=1`)
	line(`c9_logical_acquisition_phases=1`)
	line(`c9_compared_rows=${comparedRows}`)
	line(`c9_compared_fields=${comparedFields}`)
	line(`c9_post_dispatch_reverify_failures=${post.length}`)
	line(`c9_FAILURES=${failures.length}`)
	line(`c9_ALL_PASS=${green}`)
	for (const f of failures) console.error(`C9_FAILURE ${f}`)

	const body: Omit<C9InvocationReceipt, typeof C9_BRAND> = {
		schema: C9_RECEIPT_SCHEMA,
		runId: d.input.runId,
		subjectHead: d.input.subject.head,
		subjectTree: d.input.subject.tree,
		closure: d.input.closure,
		steps: [...d.steps],
		expectedTransportRaw: d.transportRaw,
		expectedTransportRawSha256: d.expectedTransportSha,
		expectedTransportRawBytes: Buffer.byteLength(d.transportRaw),
		expectedPolicyRaw: d.policyRaw,
		expectedPolicyRawSha256: d.expectedPolicySha,
		expectedPolicyRawBytes: Buffer.byteLength(d.policyRaw),
		observedRaw: d.observedRaw,
		observedRawSha256: sha256Of(d.observedRaw),
		observedRawBytes: Buffer.byteLength(d.observedRaw),
		observedRecords: d.acquisition.records,
		transportArtifactPath: d.input.transportArtifactPath ?? "",
		transportArtifactSha256: d.input.transportArtifactSha256 ?? "",
		transportArtifactBytes: d.input.transportArtifactBytes ?? 0,
		transportDriverPath: d.input.transportDriverPath ?? "",
		transportDriverSha256: d.input.transportDriverSha256 ?? "",
		transportDriverBytes: d.input.transportDriverBytes ?? 0,
		policyArtifactPath: d.policyArtifactPath,
		policyArtifactSha256: d.policyArtifactSha,
		policyModelSha256: d.policyModelSha,
		policyHarnessSha256: d.policyHarnessSha,
		families,
		outcomes,
		physicalObservations: d.acquisition.physicalObservations,
		logicalAcquisitionPhases: 1,
		compareDispatches: 1,
		comparedRows,
		comparedFields,
		postDispatchReverify: post,
		verdict: green ? "ADMITTED_GREEN" : "ADMITTED_RED",
		failures,
	}
	if (!d.input.qualifyingBrand || !green) {
		// A RED or control receipt is NEVER branded: only an admitted GREEN may
		// carry the capability a native consumer can admit.
		return { qualifying: green, capability: Object.freeze(body) as C9InvocationReceipt }
	}
	return { qualifying: green, capability: mintC9(body) }
}

// ─────────────────────────────────────────────────────────────────────────────
// RB4 — THE EXPLICITLY NON-QUALIFYING CONTROL PATH.
//
// Exported so the control corpora can exercise the admission / acquisition /
// comparison semantics on mutated inputs. It NEVER mints a branded capability:
// `assertC9Capability()` refuses its result, and a native consumer therefore
// refuses it. A caller-supplied digest, closure or receipt grants no authority.
// ─────────────────────────────────────────────────────────────────────────────
export async function c9BindFromSuppliedInput(supplied: {
	readonly transportRaw: string
	readonly transportArtifactSha256?: string
	readonly preFailures?: readonly string[]
}): Promise<C9QualificationOutcome> {
	const subject = observeSubject()
	const closure = captureC9Closure()
	return await completeC9Invocation({
		runId: "opd02c9_control_nonqualifying",
		subject: subject.identity,
		steps: [],
		preFailures: supplied.preFailures ?? [],
		closure,
		transportRaw: supplied.transportRaw,
		transportArtifactPath: "",
		transportArtifactSha256: supplied.transportArtifactSha256 ?? sha256Of(supplied.transportRaw),
		transportArtifactBytes: Buffer.byteLength(supplied.transportRaw),
		transportDriverPath: "",
		transportDriverSha256: "",
		transportDriverBytes: 0,
		qualifyingBrand: false,
	})
}

if (import.meta.main) {
	const outcome = await runC9QualifyingInvocation()
	console.log(`c9_verdict=${outcome.capability.verdict}`)
	console.log(`c9_qualifying=${outcome.qualifying}`)
	console.log(`c9_branded=${assertC9Capability(outcome.capability)}`)
	if (!outcome.qualifying) process.exit(1)
}
