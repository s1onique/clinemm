/**
 * ACT-CLINEMM-OPD-02-C7 W1b — THE SINGLE VERSIONED C7 TRUSTED QUALIFYING
 * INVOCATION (QD3 residual closure).
 *
 * THE DEFECT THIS SUCCESSOR CLOSES (executed, not inferred)
 * ---------------------------------------------------------
 * Frozen `opd02c6.trusted-dispatch.ts` binds ONE C2 policy-oracle receipt in
 * `admitC6()`, then `runC6QualificationRoute()` builds and executes a SECOND,
 * UNBOUND C6 transport artifact inside `conservedBaseline()`. The outer
 * post-check re-verifies only the preliminary C2 receipt, so the artifact
 * actually executed for the additive rows is never bound. `conservedBaseline()`
 * accumulates admission failures and still parses and compares rows. And the
 * executed baseline-omission negative (this ACT, W1b) proved that with
 * `OPD02C6_SKIP_BASELINE=1` the frozen qualifying entrypoint reports
 * `ALL_PASS=true` exit 0 with `baseline_rows=0`.
 *
 * WHAT THIS MODULE IS
 * -------------------
 * ONE qualifying entrypoint over ONE process-owned, immutable invocation
 * capability whose receipt binds the COMPLETE actual invocation:
 *   - the derived ordered input closure (sha256 + byte size of every file that
 *     participates, including the ACTUALLY LOADED sdk dist artifacts),
 *   - the ordered step roster (real argv, cwd, exit code and raw digests),
 *   - BOTH oracles: the C2 policy oracle AND the C6 transport oracle built and
 *     executed under this same invocation, with the ORIGINAL compiled artifact
 *     and the ACTUALLY EXECUTED transformed driver both bound,
 *   - the expected raw AND the observed raw, each with its own identity and
 *     structural validation,
 *   - real dispatch counters measured at the actual boundaries.
 *
 * DISCIPLINE
 * ----------
 *   - Control-only env and baseline omission are REFUSED on this path.
 *   - Pre-collection refusal returns immediately: comparator invocations 0,
 *     compared rows 0, compared fields 0, no observed collector run.
 *   - Post-collection refusal: the collector HAS run (its acquired count is
 *     reported truthfully) but comparison consumption is 0.
 *   - Exactly ONE admitted comparison dispatch per qualifying invocation.
 *   - After comparison everything is re-observed; any drift invalidates.
 *   - The capability is a private, frozen, branded object minted only here; a
 *     caller-supplied receipt or boolean is never accepted.
 *
 * Honest classification: SYNTHETIC_REAL, not LIVE. No production change.
 */
import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { admitC2, invokeTrustedInvocation, parseOracleRowsC2 } from "./opd02c2.compiled-correspondence.ts"

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const sha256 = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

/** EVERY control-only affordance the frozen predecessors accepted, plus the C7
 * equivalents. ANY of them set makes the invocation NONQUALIFYING. */
export const CONTROL_ONLY_ENV: readonly string[] = [
	"OPD02C6_HARNESS_OVERRIDE_ARTIFACT",
	"OPD02C6_SKIP_BASELINE",
	"OPD02C7_SKIP_BASELINE",
	"OPD02C7_HARNESS_OVERRIDE_ARTIFACT",
	"OPD02C7_ARCHIVE_RECEIPT",
	"OPD02C7_REPLAY_STDOUT_ONLY",
]

/** THE DERIVED ORDERED INPUT CLOSURE. Every file that participates in the
 * invocation, including the ACTUALLY LOADED sdk dist artifacts. */
export const INPUT_CLOSURE: readonly string[] = [
	"tools/formal-verification/flake.lock",
	"tools/formal-verification/verification/opd02.pause-authority.dfy",
	"tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy",
	"tools/formal-verification/verification/opd02c2.compiled-correspondence.ts",
	"tools/formal-verification/verification/opd02c4.strict-correspondence.ts",
	"tools/formal-verification/verification/opd02c6.compiled-correspondence.ts",
	"tools/formal-verification/verification/opd02c6.controls.ts",
	"tools/formal-verification/verification/opd02c6.frozen-roster.ts",
	"tools/formal-verification/verification/opd02c6.replay.ts",
	"tools/formal-verification/verification/opd02c6.transport.harness.dfy",
	"tools/formal-verification/verification/opd02c6.trusted-dispatch.ts",
	"tools/formal-verification/verification/opd02c7.semantic-oracle.ts",
	"tools/formal-verification/verification/opd02c7.wrapper-witness.ts",
	"tools/formal-verification/verification/opd02c7.conserved-roster.ts",
	"tools/formal-verification/verification/opd02c7.trusted-invocation.ts",
	"apps/vscode/src/shared/pause-reason.ts",
	"apps/vscode/src/sdk/turn-abort-origin.ts",
	"apps/vscode/src/sdk/turn-state-tracker.ts",
	"apps/vscode/src/sdk/message-id-minter.ts",
	"apps/vscode/src/sdk/model-behavior-trace-runtime.ts",
	"apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts",
	"sdk/packages/shared/dist/index.js",
	"sdk/packages/core/dist/index.js",
]

export interface FileIdentity {
	readonly path: string
	readonly sha256: string
	readonly bytes: number
}

export interface StepRecord {
	readonly name: string
	readonly argv: readonly string[]
	readonly cwd: string
	readonly exit: number
	readonly stdoutBytes: number
	readonly stdoutSha256: string
	readonly stderrBytes: number
	readonly stderrSha256: string
}

/** Capture the closure as it actually is on disk RIGHT NOW. */
export function captureClosure(): readonly FileIdentity[] {
	const out: FileIdentity[] = []
	for (const rel of INPUT_CLOSURE) {
		const abs = join(REPO_ROOT, rel)
		if (!existsSync(abs)) {
			out.push({ path: rel, sha256: "ABSENT", bytes: -1 })
			continue
		}
		const bytes = readFileSync(abs)
		out.push({ path: rel, sha256: sha256(bytes), bytes: bytes.length })
	}
	return out
}

/** Any difference from the snapshot is DRIFT. */
export function closureDrift(snapshot: readonly FileIdentity[], live: readonly FileIdentity[]): readonly string[] {
	const failures: string[] = []
	if (snapshot.length !== live.length) failures.push(`CLOSURE_LENGTH:${snapshot.length}!=${live.length}`)
	for (let i = 0; i < snapshot.length; i += 1) {
		const a = snapshot[i]
		const b = live[i]
		if (a === undefined || b === undefined) continue
		if (a.path !== b.path) failures.push(`CLOSURE_ORDER:${a.path}!=${b.path}`)
		if (a.sha256 === "ABSENT") failures.push(`CLOSURE_FILE_ABSENT:${a.path}`)
		else if (a.sha256 !== b.sha256) failures.push(`CLOSURE_DRIFT:${a.path}:${a.sha256}!=${b.sha256}`)
		else if (a.bytes !== b.bytes) failures.push(`CLOSURE_SIZE_DRIFT:${a.path}:${a.bytes}!=${b.bytes}`)
	}
	return failures
}

/** One observed step: real argv, real cwd, real exit and raw digests. */
export function runStep(name: string, file: string, args: readonly string[], cwd: string = REPO_ROOT): {
	readonly record: StepRecord
	readonly stdout: string
} {
	const res = spawnSync(file, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
	const stdout = res.stdout ?? ""
	const stderr = res.stderr ?? ""
	const exit = res.status === null ? -1 : res.status
	line(
		`step=${name} exit=${exit} stdout_bytes=${Buffer.byteLength(stdout)} stdout_sha=${sha256(stdout).slice(0, 12)} stderr_bytes=${Buffer.byteLength(stderr)} stderr_sha=${sha256(stderr).slice(0, 12)}`,
	)
	return {
		record: {
			name,
			argv: [file, ...args],
			cwd,
			exit,
			stdoutBytes: Buffer.byteLength(stdout),
			stdoutSha256: sha256(stdout),
			stderrBytes: Buffer.byteLength(stderr),
			stderrSha256: sha256(stderr),
		},
		stdout,
	}
}

/** The committed subject, observed here and re-observed after comparison. */
export interface SubjectIdentity {
	readonly head: string
	readonly tree: string
	readonly porcelain: string
}

export function observeSubject(): { readonly identity: SubjectIdentity; readonly failures: readonly string[] } {
	const failures: string[] = []
	let head = ""
	let tree = ""
	let porcelain = ""
	try {
		head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
		tree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
		porcelain = execFileSync("git", ["status", "--porcelain"], { cwd: REPO_ROOT, encoding: "utf8" }).trim()
	} catch (err) {
		failures.push(`GIT_IDENTITY_UNAVAILABLE:${err instanceof Error ? err.message : String(err)}`)
	}
	if (porcelain !== "") failures.push("DIRTY_CLOSURE_REFUSED")
	return { identity: { head, tree, porcelain }, failures }
}

// ─────────────────────────────────────────────────────────────────────────────
// THE PROCESS-OWNED IMMUTABLE INVOCATION CAPABILITY.
//
// A caller cannot fabricate one: the receipt must be branded with a
// module-private symbol AND be the exact frozen object registered in the
// module-private WeakSet. A caller-supplied boolean, a plain object, a
// re-labelled receipt or a JSON round-trip is refused.
// ─────────────────────────────────────────────────────────────────────────────
const CAPABILITY_BRAND: unique symbol = Symbol("opd02c7.qualifying-invocation")
const MINTED_CAPABILITIES = new WeakSet<object>()

export interface C7FamilyCount {
	readonly family: string
	readonly required: number
	readonly executed: number
	readonly compared: number
	readonly passed: number
	readonly mismatches: number
}

export interface C7InvocationReceipt {
	readonly [CAPABILITY_BRAND]: true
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
	/** The canonical observed rows this invocation actually acquired. Bound to
	 * `observedRawSha256`; a fresh independent replay compares these SEMANTIC
	 * rows (with volatile identities normalized), never a stdout aggregate. */
	readonly observedRows: readonly ObservedRow[]
	readonly transportArtifactSha256: string
	readonly transportDriverSha256: string
	readonly policyArtifactSha256: string
	readonly families: readonly C7FamilyCount[]
	readonly compareDispatches: number
	readonly observedAcquisitions: number
	readonly verdict: "ADMITTED_GREEN" | "ADMITTED_RED" | "REFUSED_PRE_COLLECTION" | "REFUSED_POST_COLLECTION"
	readonly failures: readonly string[]
}

/** Verify a capability really was minted by this module in this process. */
export function assertCapability(candidate: unknown): boolean {
	if (candidate === null || typeof candidate !== "object") return false
	if (!MINTED_CAPABILITIES.has(candidate as object)) return false
	return (candidate as Record<string | symbol, unknown>)[CAPABILITY_BRAND] === true
}

function mint(receipt: Omit<C7InvocationReceipt, typeof CAPABILITY_BRAND>): C7InvocationReceipt {
	const frozen = Object.freeze({ ...receipt, [CAPABILITY_BRAND]: true as const })
	MINTED_CAPABILITIES.add(frozen)
	return frozen as C7InvocationReceipt
}

// ─────────────────────────────────────────────────────────────────────────────
// OBSERVED RAW — canonical, ordered, duplicate-aware.
// ─────────────────────────────────────────────────────────────────────────────
export interface ObservedRow {
	readonly id: string
	readonly expected: string
	readonly observed: string
}

export function serializeObserved(rows: readonly ObservedRow[]): string {
	return rows.map((r) => JSON.stringify({ id: r.id, expected: r.expected, observed: r.observed })).join("\n")
}

/** Structural, duplicate-aware validation of an observed raw. */
export function validateObservedRaw(raw: string): {
	readonly ok: boolean
	readonly ids: readonly string[]
	readonly failures: readonly string[]
} {
	const failures: string[] = []
	const ids: string[] = []
	const seen = new Set<string>()
	const lines = raw.split("\n").filter((l) => l.length > 0)
	if (lines.length === 0) failures.push("OBSERVED_RAW_EMPTY")
	for (let i = 0; i < lines.length; i += 1) {
		const l = lines[i] as string
		let parsed: unknown
		try {
			parsed = JSON.parse(l)
		} catch {
			failures.push(`OBSERVED_RAW_MALFORMED:${i}`)
			continue
		}
		if (parsed === null || typeof parsed !== "object") {
			failures.push(`OBSERVED_RAW_NOT_OBJECT:${i}`)
			continue
		}
		const o = parsed as Record<string, unknown>
		if (typeof o.id !== "string" || o.id.length === 0) failures.push(`OBSERVED_RAW_ID:${i}`)
		if (typeof o.expected !== "string") failures.push(`OBSERVED_RAW_EXPECTED_TYPE:${i}`)
		if (typeof o.observed !== "string") failures.push(`OBSERVED_RAW_OBSERVED_TYPE:${i}`)
		if (typeof o.expected === "string" && o.expected.length === 0) failures.push(`OBSERVED_RAW_EMPTY_EXPECTED:${i}`)
		const id = typeof o.id === "string" ? o.id : `?${i}`
		if (seen.has(id)) failures.push(`OBSERVED_RAW_DUPLICATE_ID:${id}`)
		seen.add(id)
		ids.push(id)
	}
	return { ok: failures.length === 0, ids, failures }
}

// ─────────────────────────────────────────────────────────────────────────────
// THE QUALIFYING INVOCATION.
// ─────────────────────────────────────────────────────────────────────────────
export interface C7QualificationOutcome {
	readonly capability: C7InvocationReceipt
	readonly qualifying: boolean
}

export async function runC7QualifyingInvocation(): Promise<C7QualificationOutcome> {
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
	const scratch = mkdtempSync(join(tmpdir(), "opd02c7-invocation-"))
	const outBase = join(scratch, "c7transport")
	const harness = join(REPO_ROOT, "tools/formal-verification/verification/opd02c6.transport.harness.dfy")
	const build = runStep("build-transport-oracle", "dafny", ["build", "--target:js", "-o", outBase, harness])
	steps.push(build.record)
	if (build.record.exit !== 0) preFailures.push(`TRANSPORT_BUILD_EXIT:${build.record.exit}`)
	const artifact = `${outBase}.js`
	if (!existsSync(artifact)) {
		preFailures.push(`TRANSPORT_ARTIFACT_MISSING:${artifact}`)
	} else {
		const artifactBytes = readFileSync(artifact)
		const artifactSha = sha256(artifactBytes)
		const driverPath = join(scratch, "c7driver.js")
		const rewritten = artifactBytes
			.toString("utf8")
			.replace(
				/^_dafny\.HandleHaltExceptions\(\(\) => Opd02C4Transport\.__default\.Main\(.*$/m,
				"_dafny.HandleHaltExceptions(() => Opd02C6TransportHarness.__default.EmitC6());",
			)
		const replacements = rewritten.includes("Opd02C6TransportHarness.__default.EmitC6()")
		if (!replacements) preFailures.push("TRANSPORT_DRIVER_REWRITE_FAILED")
		writeFileSync(driverPath, rewritten, "utf8")
		const driverSha = sha256(Buffer.from(rewritten, "utf8"))
		const run = runStep("run-transport-oracle", "node", [driverPath])
		steps.push(run.record)
		if (run.record.exit !== 0) preFailures.push(`TRANSPORT_RUN_EXIT:${run.record.exit}`)
		// after this point we return a receipt in every branch
		return await completeInvocation({
			steps,
			preFailures,
			closure,
			subject: subject.identity,
			transportRaw: run.stdout,
			transportArtifactSha256: artifactSha,
			transportDriverSha256: driverSha,
		})
	}
	return await completeInvocation({
		steps,
		preFailures,
		closure,
		subject: subject.identity,
		transportRaw: "",
		transportArtifactSha256: "",
		transportDriverSha256: "",
	})
}

interface CompleteInput {
	readonly steps: readonly StepRecord[]
	readonly preFailures: readonly string[]
	readonly closure: readonly FileIdentity[]
	readonly subject: SubjectIdentity
	readonly transportRaw: string
	readonly transportArtifactSha256: string
	readonly transportDriverSha256: string
}

const EMPTY_FAMILIES: readonly C7FamilyCount[] = []

async function completeInvocation(input: CompleteInput): Promise<C7QualificationOutcome> {
	const failures: string[] = [...input.preFailures]
	const steps: StepRecord[] = [...input.steps]
	const c6 = await import("./opd02c6.compiled-correspondence.ts")
	const c7 = await import("./opd02c7.semantic-oracle.ts")
	const w = await import("./opd02c7.wrapper-witness.ts")

	// ── 4. EXPECTED SIDE, BOTH ORACLES, STRUCTURALLY VALIDATED ────────────────
	const parsedTransport = c6.parseCompiledHarness(input.transportRaw, input.transportArtifactSha256)
	for (const f of parsedTransport.failures) failures.push(`TRANSPORT_ORACLE:${f}`)
	line(`transport_oracle_rows=${parsedTransport.rows.size} parse_failures=${parsedTransport.failures.length}`)

	let policyRaw = ""
	let policyArtifactSha = ""
	let policyAdapterFailures: readonly string[] = []
	try {
		const inv = invokeTrustedInvocation()
		policyRaw = inv.rawStdout
		policyArtifactSha = inv.receipt.artifactSha256
		const adapter = admitC2(inv)
		policyAdapterFailures = adapter
		for (const f of adapter) failures.push(`POLICY_ORACLE_ADMISSION:${f}`)
		if (inv.receipt.subjectHead !== input.subject.head) {
			failures.push(`STALE_SUBJECT_HEAD:${inv.receipt.subjectHead}!=${input.subject.head}`)
		}
		if (inv.receipt.subjectTree !== input.subject.tree) {
			failures.push(`STALE_SUBJECT_TREE:${inv.receipt.subjectTree}!=${input.subject.tree}`)
		}
		const parsedPolicy = parseOracleRowsC2(policyRaw)
		if (!parsedPolicy.ok) failures.push(`POLICY_ORACLE_PARSE:${parsedPolicy.reason}`)
		else line(`policy_oracle_rows=${parsedPolicy.rows.length}`)
	} catch (err) {
		failures.push(`POLICY_ORACLE_FAILED:${err instanceof Error ? err.message : String(err)}`)
	}

	// ── 5. PRE-COLLECTION ADMISSION. A refusal returns IMMEDIATELY: the
	//    observed collector is NEVER run and no row or field is consumed.
	if (failures.length > 0) {
		line("c7_dispatch=REFUSED_PRE_COLLECTION")
		line("c7_comparator_invocations=0")
		line("c7_observed_acquisitions=0")
		line("c7_compared_rows=0")
		line("c7_compared_fields=0")
		for (const f of failures) console.error(`C7_REFUSAL ${f}`)
		return {
			qualifying: false,
			capability: mint({
				subjectHead: input.subject.head,
				subjectTree: input.subject.tree,
				closure: input.closure,
				steps,
				expectedTransportRawSha256: sha256(input.transportRaw),
				expectedTransportRawBytes: Buffer.byteLength(input.transportRaw),
				expectedPolicyRawSha256: sha256(policyRaw),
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
	observedAcquisitions += 1
	const observedRows: ObservedRow[] = [
		...semanticRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		...additiveRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		...witness.rows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
	]
	const observedRaw = serializeObserved(observedRows)
	const observedValidation = validateObservedRaw(observedRaw)
	for (const f of observedValidation.failures) failures.push(`OBSERVED_RAW:${f}`)
	line(
		`observed_rows=${observedRows.length} observed_raw_sha=${sha256(observedRaw).slice(0, 12)} observed_acquisitions=${observedAcquisitions}`,
	)

	// ── 7. POST-COLLECTION ADMISSION. The collector HAS run, so its acquired
	//    count is reported truthfully; comparison consumption is ZERO.
	const liveClosure = captureClosure()
	for (const f of closureDrift(input.closure, liveClosure)) failures.push(`POST_COLLECT_${f}`)
	if (failures.length > 0) {
		line("c7_dispatch=REFUSED_POST_COLLECTION")
		line("c7_comparator_invocations=0")
		line(`c7_observed_acquisitions=${observedAcquisitions}`)
		line("c7_compared_rows=0")
		line("c7_compared_fields=0")
		for (const f of failures) console.error(`C7_REFUSAL ${f}`)
		return {
			qualifying: false,
			capability: mint({
				subjectHead: input.subject.head,
				subjectTree: input.subject.tree,
				closure: input.closure,
				steps,
				expectedTransportRawSha256: sha256(input.transportRaw),
				expectedTransportRawBytes: Buffer.byteLength(input.transportRaw),
				expectedPolicyRawSha256: sha256(policyRaw),
				expectedPolicyRawBytes: Buffer.byteLength(policyRaw),
				observedRawSha256: sha256(observedRaw),
				observedRawBytes: Buffer.byteLength(observedRaw),
				observedRows,
				transportArtifactSha256: input.transportArtifactSha256,
				transportDriverSha256: input.transportDriverSha256,
				policyArtifactSha256: policyArtifactSha,
				families: EMPTY_FAMILIES,
				compareDispatches: 0,
				observedAcquisitions,
				verdict: "REFUSED_POST_COLLECTION",
				failures,
			}),
		}
	}

	// ── 8. EXACTLY ONE ADMITTED COMPARISON DISPATCH ──────────────────────────
	let compareDispatches = 0
	compareDispatches += 1
	const countFamily = (family: string, rows: readonly ObservedRow[]): C7FamilyCount => {
		let passed = 0
		for (const r of rows) if (r.expected === r.observed) passed += 1
		return {
			family,
			required: rows.length,
			executed: rows.length,
			compared: rows.length,
			passed,
			mismatches: rows.length - passed,
		}
	}
	const families: C7FamilyCount[] = [
		countFamily(
			"C7-semantic",
			semanticRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		),
		countFamily(
			"C7-wrapper-publication",
			witness.rows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		),
		countFamily(
			"C4-additive+C6-length",
			additiveRows.map((r) => ({ id: r.id, expected: r.expected, observed: r.observed })),
		),
	]
	for (const f of families) {
		line(
			`c7_family name=${f.family} required=${f.required} executed=${f.executed} compared=${f.compared} passed=${f.passed} mismatches=${f.mismatches}`,
		)
		for (const r of [...semanticRows, ...additiveRows, ...witness.rows]) {
			if (r.expected !== r.observed) failures.push(`ROW:${r.id}:expected=${r.expected}:observed=${r.observed}`)
		}
	}

	// ── 9. POST-COMPARE RE-OBSERVATION: any drift INVALIDATES the result ─────
	const afterSubject = observeSubject()
	for (const f of afterSubject.failures) failures.push(`POST_SUBJECT_${f}`)
	if (afterSubject.identity.head !== input.subject.head) {
		failures.push(`POST_SUBJECT_HEAD_CHANGED:${input.subject.head}!=${afterSubject.identity.head}`)
	}
	if (afterSubject.identity.tree !== input.subject.tree) {
		failures.push(`POST_SUBJECT_TREE_CHANGED:${input.subject.tree}!=${afterSubject.identity.tree}`)
	}
	for (const f of closureDrift(input.closure, captureClosure())) failures.push(`POST_COMPARE_${f}`)

	const green = failures.length === 0
	line(`c7_comparator_invocations=${compareDispatches}`)
	line(`c7_observed_acquisitions=${observedAcquisitions}`)
	line(`c7_compared_rows=${families.reduce((n, f) => n + f.compared, 0)}`)
	line(`c7_FAILURES=${failures.length}`)
	line(`c7_ALL_PASS=${green}`)
	for (const f of failures) console.error(`C7_FAILURE ${f}`)
	return {
		qualifying: green,
		capability: mint({
			subjectHead: input.subject.head,
			subjectTree: input.subject.tree,
			closure: input.closure,
			steps,
			expectedTransportRawSha256: sha256(input.transportRaw),
			expectedTransportRawBytes: Buffer.byteLength(input.transportRaw),
			expectedPolicyRawSha256: sha256(policyRaw),
			expectedPolicyRawBytes: Buffer.byteLength(policyRaw),
			observedRawSha256: sha256(observedRaw),
			observedRawBytes: Buffer.byteLength(observedRaw),
			observedRows,
			transportArtifactSha256: input.transportArtifactSha256,
			transportDriverSha256: input.transportDriverSha256,
			policyArtifactSha256: policyArtifactSha,
			families,
			compareDispatches,
			observedAcquisitions,
			verdict: green ? "ADMITTED_GREEN" : "ADMITTED_RED",
			failures,
		}),
	}
}

if (import.meta.main) {
	const outcome = await runC7QualifyingInvocation()
	console.log(`c7_verdict=${outcome.capability.verdict}`)
	console.log(`c7_qualifying=${outcome.qualifying}`)
	console.log(`c7_capability_branded=${assertCapability(outcome.capability)}`)
	if (!outcome.qualifying) process.exit(1)
}
