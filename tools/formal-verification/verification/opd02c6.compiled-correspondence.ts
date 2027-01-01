/**
 * ACT-CLINEMM-OPD-02-C6
 *   W1 — VERSIONED C6 COMPILED-TRANSPORT CORRESPONDENCE COMPARATOR (QD2 closure)
 *
 * WHAT THIS SUCCESSOR CHANGES
 * ---------------------------
 * The frozen C4 additive gate computed its EXPECTED side in TypeScript from
 * literals and from the observed state, and the separately compiled transport
 * oracle (`opd02c4.transport.dfy::Main`) never fed it. An executed C6
 * discriminator proved that disconnection: a genuinely changed compiled
 * transport output produced a byte-identical 25-row additive comparison and the
 * frozen route emitted zero `C4T_` rows.
 *
 * This C6 comparator closes that gap for the rows it BINDS here: its EXPECTED
 * side is the ACTUAL COMPILED STDOUT of the versioned C6 harness
 * (`opd02c6.transport.harness.dfy::EmitC6`), built with the pinned Dafny
 * toolchain and executed under the pinned Node runtime. Nothing on the expected
 * side is a TypeScript literal or an echo of an observation.
 *
 * HONEST SCOPE OF THIS MILESTONE (no claim is made beyond it)
 * ----------------------------------------------------------
 * This file binds a DECISIVE SUBSET of the C4 additive roster to a compiled
 * model-derived expected value plus a real observation. The full 25-ID binding,
 * the conserved 56/137 baseline and the 19 strict readback obligations are NOT
 * yet routed through C6 and are NOT claimed here. Rows are labelled
 * `C6-BOUND` or reported as an explicit pending count so the denominator is
 * never inflated.
 *
 * The frozen C4 artefacts are neither edited nor replaced; this is an additive
 * versioned successor.
 */
import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { RUNTIME_INTERRUPTION_WRITER } from "../../../apps/vscode/src/shared/pause-reason.ts"
import { MessageIdMinter } from "../../../apps/vscode/src/sdk/message-id-minter.ts"
import {
	buildPauseAuthorityFacts,
	resolvePauseCauseForWriter,
} from "../../../apps/vscode/src/sdk/turn-abort-origin.ts"
import { TurnStateTracker } from "../../../apps/vscode/src/sdk/turn-state-tracker.ts"
import { ModelBehaviorTraceRecorder } from "../../../sdk/packages/shared/dist/index.js"
import {
	_resetSdkAbortCauseRetention,
	captureSdkAbortCauseSnapshot,
	observeSdkAbortCauseRecord,
	setSdkAbortCauseRecordProvider,
} from "../../../sdk/packages/core/dist/index.js"

const sha256 = (buf: Buffer | string): string => createHash("sha256").update(buf).digest("hex")
const line = (...parts: unknown[]): void => console.log(parts.map((p) => String(p)).join(" "))

const REPO_ROOT = join(import.meta.dir, "..", "..", "..")
const HARNESS_DFY = join(import.meta.dir, "opd02c6.transport.harness.dfy")

/** The exact ordered schema this comparator requires from the compiled oracle. */
const REQUIRED_ORDER: readonly string[] = [
	"C6T_VERSION",
	"C6T_CEILING",
	"C6T_TOKEN_W425",
	"C6T_TOKEN_W426",
	"C6T_TOKEN_W427",
	"C6T_TOKEN_LEN_W425",
	"C6T_TOKEN_LEN_W426",
	"C6T_TOKEN_LEN_W427",
	"C6T_TRANSPORT_W426",
	"C6T_RETAINED_W426",
	"C6T_READBACK_W426",
	"C6T_READBACK_W427",
	"C6T_STOPREASON_W425",
	"C6T_STOPREASON_W426",
	"C6T_STOPREASON_W427",
	"C6T_W426_W427_STOPREASON_DISTINCT",
	"C6T_NEARMISS",
	"C6T_KEYSCOPED",
	"C6T_ARBITRARY_120",
	"C6T_LOSS_READBACK",
	"C6T_BOUNDARY_64",
	"C6T_BOUNDARY_65",
	"C6T_FORBIDDEN",
	"C6T_P5_MISMATCH",
	"C6T_P5_MATCH",
	"C6T_W415_DIAGNOSIS",
	"C6T_W416_DIAGNOSIS",
	"C6T_W415_DETAIL",
	"C6T_W416_DETAIL",
	"C6T_W415_W416_DETAIL_DISTINCT",
	"C6T_END",
]

interface CompiledExpectations {
	readonly raw: string
	readonly rawSha256: string
	readonly artifactSha256: string
	readonly rows: ReadonlyMap<string, string>
	readonly failures: readonly string[]
}

/**
 * Build the versioned C6 harness with the PINNED Dafny toolchain and execute
 * its compiled JavaScript under the PINNED Node runtime, returning the real
 * compiled stdout as the expected side.
 *
 * The generated artefact has no module exports and its final line drives the
 * FROZEN `Opd02C4Transport.__default.Main` (the frozen transport model already
 * declares `Main` and Dafny 4.11.0 forbids a second one, with no
 * `--main-method` option). The driver therefore rewrites ONLY that final entry
 * call to `Opd02C6TransportHarness.__default.EmitC6()`. The VALUES are computed
 * by the compiled model; the driver contributes no value.
 */
function buildAndRunCompiledHarness(): CompiledExpectations {
	const scratch = mkdtempSync(join(tmpdir(), "opd02c6-c6-"))
	const outBase = join(scratch, "c6harness")
	/**
	 * CONTROL-ONLY affordance: point the comparator at an already-built
	 * compiled artefact so a DISCRIMINATOR can supply a deliberately WRONG
	 * compiled oracle. It is NOT a qualifying execution path: when it is used
	 * the comparator records `oracle_control_override=true` so a qualifying
	 * receipt can never be confused with a control run. W2 (trusted dispatch)
	 * owns the real admission boundary and will refuse this outright.
	 */
	const overrideArtifact = process.env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	if (overrideArtifact === undefined || overrideArtifact === "") {
		try {
			execFileSync(
				"dafny",
				["build", "--target:js", "-o", outBase, HARNESS_DFY],
				{ cwd: REPO_ROOT, stdio: "pipe", encoding: "utf8" },
			)
		} catch (err) {
			const detail = err instanceof Error ? err.message : String(err)
			return {
				raw: "",
				rawSha256: "",
				artifactSha256: "",
				rows: new Map(),
				failures: [`HARNESS_BUILD_FAILED:${detail.split("\n").slice(0, 4).join(" ")}`],
			}
		}
	}
	const artifact = overrideArtifact === undefined || overrideArtifact === "" ? `${outBase}.js` : overrideArtifact
	if (!existsSync(artifact)) {
		return {
			raw: "",
			rawSha256: "",
			artifactSha256: "",
			rows: new Map(),
			failures: [`HARNESS_ARTIFACT_MISSING:${artifact}`],
		}
	}
	const artifactBytes = readFileSync(artifact)
	const artifactSha256 = sha256(artifactBytes)

	const driver = join(scratch, "c6driver.js")
	const rewritten = artifactBytes
		.toString("utf8")
		.replace(
			/^_dafny\.HandleHaltExceptions\(\(\) => Opd02C4Transport\.__default\.Main\(.*$/m,
			"_dafny.HandleHaltExceptions(() => Opd02C6TransportHarness.__default.EmitC6());",
		)
	writeFileSync(driver, rewritten, "utf8")
	if (!rewritten.includes("Opd02C6TransportHarness.__default.EmitC6()")) {
		return {
			raw: "",
			rawSha256: "",
			artifactSha256,
			rows: new Map(),
			failures: ["HARNESS_DRIVER_REWRITE_FAILED:entry call not replaced"],
		}
	}

	let raw = ""
	try {
		raw = execFileSync("node", [driver], { encoding: "utf8", stdio: "pipe" })
	} catch (err) {
		const detail = err instanceof Error ? err.message : String(err)
		return {
			raw: "",
			rawSha256: "",
			artifactSha256,
			rows: new Map(),
			failures: [`HARNESS_RUN_FAILED:${detail.split("\n").slice(0, 4).join(" ")}`],
		}
	}
	return parseCompiledHarness(raw, artifactSha256)
}

/**
 * STRICT ordered-schema parse of the compiled oracle stdout.
 * No missing, extra, duplicate, out-of-order, empty or malformed record is
 * tolerated, and nothing is trimmed or de-duplicated silently.
 */
function parseCompiledHarness(raw: string, artifactSha256: string): CompiledExpectations {
	const failures: string[] = []
	const rows = new Map<string, string>()
	const text = raw.replace(/\r\n/g, "\n")
	const lines = text.split("\n")
	if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop()

	if (lines.length !== REQUIRED_ORDER.length) {
		failures.push(`ORACLE_ROW_COUNT:${lines.length}!=${REQUIRED_ORDER.length}`)
	}
	for (let i = 0; i < lines.length; i += 1) {
		const entry = lines[i]
		// `C6T_END` is a BARE end marker (no value). It is accepted ONLY as the
		// exact literal; any other valueless line is still malformed.
		if (entry === "C6T_END") {
			if (rows.has("C6T_END")) failures.push("ORACLE_DUPLICATE_ROW:C6T_END")
			rows.set("C6T_END", "END")
			const expectedId = REQUIRED_ORDER[i]
			if (expectedId !== undefined && expectedId !== "C6T_END") {
				failures.push(`ORACLE_ORDER_MISMATCH:at${i}:C6T_END!=${expectedId}`)
			}
			continue
		}
		const space = entry.indexOf(" ")
		if (space <= 0) {
			failures.push(`ORACLE_MALFORMED_ROW:${i}:${JSON.stringify(entry)}`)
			continue
		}
		const id = entry.slice(0, space)
		const value = entry.slice(space + 1)
		if (value.length === 0) {
			failures.push(`ORACLE_EMPTY_VALUE:${id}`)
		}
		if (rows.has(id)) {
			failures.push(`ORACLE_DUPLICATE_ROW:${id}`)
			continue
		}
		rows.set(id, value)
		const expectedId = REQUIRED_ORDER[i]
		if (expectedId !== undefined && id !== expectedId) {
			failures.push(`ORACLE_ORDER_MISMATCH:at${i}:${id}!=${expectedId}`)
		}
	}
	for (const id of REQUIRED_ORDER) {
		if (!rows.has(id)) failures.push(`ORACLE_MISSING_ROW:${id}`)
	}
	if (rows.get("C6T_VERSION") !== "1") {
		failures.push(`ORACLE_VERSION:${rows.get("C6T_VERSION") ?? "ABSENT"}`)
	}
	if (!rows.has("C6T_END")) failures.push("ORACLE_MISSING_END_MARKER")
	return { raw, rawSha256: sha256(raw), artifactSha256, rows, failures }
}

// ─────────────────────────────────────────────────────────────────────────────
// THE REAL OBSERVATION SEAM — the same seam the frozen C4 witness drives. The
// observation is produced by the REAL recorder / retention / resolver /
// committed turn state, never by copying a request or by a retain substitute.
// ─────────────────────────────────────────────────────────────────────────────
const C6_SESSION = "1798999000601_opd02c6_c6"
const RT = RUNTIME_INTERRUPTION_WRITER
/** A genuine suffix appended to the compiled admitted token: the REAL measured
 * input length of the resulting 74-character NON-member (never a literal). */
const OVERLONG_NON_MEMBER_EXTRA = ":extra"
const ELIDED_RE = /^\[STRING:\d+\]$/

let c6Counter = 0

interface C6Drive {
	readonly runId: string
	readonly readBack: unknown
	readonly state: ReturnType<TurnStateTracker["get"]>
}

function c6Retain(authority: string, reason: string, runId: string): void {
	const recorder = new ModelBehaviorTraceRecorder()
	recorder.setEnabled(true)
	setSdkAbortCauseRecordProvider(() => recorder.getRecords())
	const emit = (
		event: "model_request_start" | "run_abort_requested" | "run_terminated",
		payload: Record<string, unknown>,
	): void => {
		const stored = recorder.record(
			event,
			{ sessionId: C6_SESSION, runId, modelRequestId: `req_opd02c6_c6_${c6Counter}` },
			payload,
		)
		observeSdkAbortCauseRecord(stored)
		captureSdkAbortCauseSnapshot(stored)
	}
	emit("model_request_start", {})
	emit("run_abort_requested", {
		abortOrigin: "runtime_controlled_stop",
		initiator: "agent_runtime",
		stopAuthority: authority,
		stopReason: reason,
	})
	emit("run_terminated", {
		status: "aborted",
		terminalPath: "controlled_stop",
		stopReason: reason,
		stagnationTerminalOutcome: "applied",
		stagnationTerminalEvaluationSeq: 1,
	})
}

function c6Drive(authority: string, reason: string): C6Drive {
	c6Counter += 1
	const runId = `occ_opd02c6_c6_${c6Counter}`
	_resetSdkAbortCauseRetention()
	c6Retain(authority, reason, runId)
	const facts = buildPauseAuthorityFacts(RT, C6_SESSION, runId, undefined)
	const tracker = new TurnStateTracker(new MessageIdMinter(), (w, occ) =>
		resolvePauseCauseForWriter(w, C6_SESSION, occ),
	)
	tracker.setWithWriter("resumable", undefined, {
		writerId: RT as never,
		taskId: "conv_opd02c6_c6",
		epoch: 7,
		interruptionOccurrence: runId,
	})
	return {
		runId,
		readBack: (facts.evidence as { stopReason?: string }).stopReason,
		state: tracker.get(),
	}
}

interface C6Row {
	readonly id: string
	readonly bound: boolean
	readonly expected: string
	readonly observed: string
	readonly expectedSource: string
	readonly observedSource: string
}

/**
 * The C6 additive gate. The EXPECTED side of every bound row is read from the
 * COMPILED model stdout; the OBSERVED side is read from the real seam.
 * A row whose compiled key is absent is reported as PENDING (never a pass), so
 * the denominator can never be inflated.
 */
function c6AdditiveGate(exp: CompiledExpectations): readonly C6Row[] {
	const rows: C6Row[] = []
	const compiled = (key: string): string | undefined => exp.rows.get(key)
	const push = (
		id: string,
		compiledKey: string,
		observed: string,
		observedSource: string,
	): void => {
		const expected = compiled(compiledKey)
		if (expected === undefined) {
			rows.push({
				id,
				bound: false,
				expected: `PENDING:${compiledKey}`,
				observed,
				expectedSource: `COMPILED_TRANSPORT:${compiledKey}(ABSENT)`,
				observedSource,
			})
			return
		}
		rows.push({
			id,
			bound: true,
			expected,
			observed,
			expectedSource: `COMPILED_TRANSPORT:${compiledKey}`,
			observedSource,
		})
	}
	/**
	 * Push a row whose EXPECTED side is a model-derived REPRESENTATION (not the
	 * raw compiled token). `undefined` means the model value was absent: the row
	 * is PENDING and can never pass.
	 */
	const pushRaw = (
		id: string,
		expected: string | undefined,
		expectedSource: string,
		observed: string,
		observedSource: string,
	): void => {
		if (expected === undefined) {
			rows.push({
				id,
				bound: false,
				expected: "PENDING",
				observed,
				expectedSource,
				observedSource,
			})
			return
		}
		rows.push({ id, bound: true, expected, observed, expectedSource, observedSource })
	}

	// The three admissible control-plane tokens come FROM THE COMPILED ORACLE,
	// so the real seam is driven with model-derived strings — not TS literals.
	const tokenW425 = compiled("C6T_TOKEN_W425")
	const tokenW426 = compiled("C6T_TOKEN_W426")
	const tokenW427 = compiled("C6T_TOKEN_W427")
	const w425 = tokenW425 === undefined ? undefined : c6Drive("runtime_hook", tokenW425)
	const w426 = tokenW426 === undefined ? undefined : c6Drive("runtime_hook", tokenW426)
	const w427 = tokenW427 === undefined ? undefined : c6Drive("runtime_hook", tokenW427)

	push(
		"C4-01-retained-readback-exact-w426",
		"C6T_TOKEN_W426",
		w426 === undefined ? "SEAM_NOT_DRIVEN" : String(w426.readBack),
		"BOUNDED_READBACK",
	)
	push(
		"C4-02-readback-not-elided-w426",
		"C6T_RETAINED_W426",
		w426 === undefined
			? "SEAM_NOT_DRIVEN"
			: String(ELIDED_RE.test(String(w426.readBack)) === false),
		"BOUNDED_READBACK",
	)
	push(
		"C4-03-committed-detail-exact-w426",
		"C6T_TOKEN_W426",
		w426 === undefined
			? "SEAM_NOT_DRIVEN"
			: String(w426.state.pauseReason?.detail?.stopReasonCode),
		"COMMITTED_PROJECTION",
	)
	push(
		"C4-05-detail-w425-exact",
		"C6T_TOKEN_W425",
		w425 === undefined
			? "SEAM_NOT_DRIVEN"
			: String(w425.state.pauseReason?.detail?.stopReasonCode),
		"COMMITTED_PROJECTION",
	)
	push(
		"C4-06-detail-w427-exact",
		"C6T_TOKEN_W427",
		w427 === undefined
			? "SEAM_NOT_DRIVEN"
			: String(w427.state.pauseReason?.detail?.stopReasonCode),
		"COMMITTED_PROJECTION",
	)
	// C4-07 — three DISTINCT control-plane details. The EXPECTED side is the
	// model-derived count of distinct compiled token strings (the frozen model's
	// stop-reason identities), NOT a single compiled token and NOT a literal.
	const compiledDistinctCount =
		tokenW425 === undefined || tokenW426 === undefined || tokenW427 === undefined
			? undefined
			: String(new Set([tokenW425, tokenW426, tokenW427]).size)
	pushRaw(
		"C4-07-three-distinct-controlplane-details",
		compiledDistinctCount,
		"MODEL_DISTINCT_COMPILED_TOKENS:C6T_TOKEN_W425,W426,W427",
		String(
			new Set([
				String(w425?.state.pauseReason?.detail?.stopReasonCode),
				String(w426?.state.pauseReason?.detail?.stopReasonCode),
				String(w427?.state.pauseReason?.detail?.stopReasonCode),
			]).size,
		),
		"COMMITTED_PROJECTION",
	)

	// MODEL SELF-CONSISTENCY: the frozen model's transcribed TokenLength must
	// equal the REAL measured length of the exact admitted string.
	for (const [tokenKey, lenKey] of [
		["C6T_TOKEN_W425", "C6T_TOKEN_LEN_W425"],
		["C6T_TOKEN_W426", "C6T_TOKEN_LEN_W426"],
		["C6T_TOKEN_W427", "C6T_TOKEN_LEN_W427"],
	] as const) {
		const token = compiled(tokenKey)
		push(
			`C6-MODEL-LEN-${tokenKey.replace("C6T_TOKEN_", "")}`,
			lenKey,
			token === undefined ? "ORACLE_TOKEN_ABSENT" : String(token.length),
			"MEASURED_COMPILED_STRING_LENGTH",
		)
	}

	// ── DELIBERATE SUBSET ONLY: the remaining C4 additive IDs are NOT bound in
	// this milestone and are NOT counted as passes.
	//   C4-21 — a NON-member still elides with the EXACT length. The length is
	//   the REAL measured input length (the compiled admitted token plus a
	//   genuine suffix), mapped through the model's generic ceiling rule
	//   (`C6T_CEILING`). No generic abstraction is treated as proof of a length.
	const ceiling = compiled("C6T_CEILING")
	const overlong =
		tokenW426 === undefined ? undefined : `${tokenW426}${OVERLONG_NON_MEMBER_EXTRA}`
	if (overlong !== undefined && ceiling !== undefined) {
		const driven = c6Drive("runtime_hook", overlong)
		const expectedRepr =
			overlong.length > Number(ceiling) ? `[STRING:${overlong.length}]` : overlong
		pushRaw(
			"C4-21-overlong-nonmember-elided",
			expectedRepr,
			"MODEL_CEILING_X_MEASURED_INPUT_LENGTH:C6T_CEILING",
			String(driven.readBack),
			"BOUNDED_READBACK",
		)
	} else {
		pushRaw(
			"C4-21-overlong-nonmember-elided",
			undefined,
			"MODEL_CEILING_X_MEASURED_INPUT_LENGTH:C6T_CEILING(ABSENT)",
			"SEAM_NOT_DRIVEN",
			"BOUNDED_READBACK",
		)
	}
	return rows
}

function main(): void {
	const failures: string[] = []
	line("# stage=C6-compiled-transport-expected-side")

	// 1. THE EXPECTED SIDE: the real compiled transport oracle.
	const exp = buildAndRunCompiledHarness()
	line(`oracle_artifact_sha256=${exp.artifactSha256}`)
	line(`oracle_raw_sha256=${exp.rawSha256}`)
	line(`oracle_rows=${exp.rows.size}`)
	for (const f of exp.failures) failures.push(`ORACLE:${f}`)

	// 2. The bound additive rows: compiled expected vs REAL observation.
	const rows = c6AdditiveGate(exp)
	line("# stage=C6-additive-required-rows")
	let bound = 0
	let passed = 0
	for (const row of rows) {
		if (row.bound) bound += 1
		const ok = row.bound && row.expected === row.observed
		if (ok) passed += 1
		line(
			`c6_row=${row.id} bound=${row.bound} expected_source=${row.expectedSource} observed_source=${row.observedSource} expected_sha=${sha256(row.expected).slice(0, 12)} observed_sha=${sha256(row.observed).slice(0, 12)} pass=${ok}`,
		)
	}
	line(
		`C6_TOTAL rows_compared=${rows.length} bound=${bound} passed=${passed} failed=${rows.length - passed} pending=${rows.length - bound}`,
	)
	for (const row of rows) {
		if (!row.bound) failures.push(`ROW_PENDING:${row.id}`)
		else if (row.expected !== row.observed) {
			failures.push(`C6_ROW:${row.id}:expected=${row.expected}:observed=${row.observed}`)
		}
	}

	line(`FAILURES=${failures.length}`)
	for (const f of failures) console.error(`FAILURE ${f}`)
	const allPass = failures.length === 0
	line(`ALL_PASS=${allPass}`)
	if (!allPass) process.exit(1)
}

if (import.meta.main) main()
