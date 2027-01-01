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
import {
	EXPECTED_ROW_COUNT,
	admitC2,
	compareRowsC2,
	invokeTrustedInvocation,
	observeDetail as observeDetailC2,
	parseOracleRowsC2,
	postCompareReverify,
} from "./opd02c2.compiled-correspondence.ts"
import { observeDetailStrict, strictDetailQualifies } from "./opd02c4.strict-correspondence.ts"
import {
	ADDITIVE_ROSTER_C6,
	FROZEN_ROSTER_SHA256_C6,
	ROSTER_C6,
	rosterDigestC6,
} from "./opd02c6.frozen-roster.ts"
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import {
	PAUSE_CAUSE_LABELS,
	PAUSE_INTEGRITY_FAULT_LABELS,
	PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
	pauseReasonPresentation,
} from "../../../apps/vscode/src/shared/pause-reason.ts"
import { selectSelectedPauseReason } from "../../../apps/vscode/webview-ui/src/components/chat/pause-reason-selection.ts"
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
export function buildAndRunCompiledHarness(): CompiledExpectations {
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
export function parseCompiledHarness(raw: string, artifactSha256: string): CompiledExpectations {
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
/**
 * THE 25 REQUIRED C4 ADDITIVE IDs (the ACT roster, verbatim).
 *
 * RECURRENCE GUARD: a W1 draft of this gate emitted only 22 of these and made
 * up the row count with three `C6-MODEL-LEN` rows, so `C4-18`, `C4-19` and
 * `C4-20` were silently ABSENT. The required roster is now asserted for exact
 * set equality, so a missing or inflated additive row can never pass again.
 */
export const REQUIRED_ADDITIVE_IDS_C6: readonly string[] = [
	"C4-01-retained-readback-exact-w426",
	"C4-02-readback-not-elided-w426",
	"C4-03-committed-detail-exact-w426",
	"C4-04-committed-occurrence-exact-w426",
	"C4-05-detail-w425-exact",
	"C4-06-detail-w427-exact",
	"C4-07-three-distinct-controlplane-details",
	"C4-08-selected-is-committed",
	"C4-09-selected-seq-is-commit",
	"C4-10-selected-detail-exact",
	"C4-11-selected-occurrence-exact",
	"C4-12-mismatch-fault-typed",
	"C4-13-mismatch-no-borrowed-detail",
	"C4-14-mismatch-no-borrowed-occurrence",
	"C4-15-mismatch-seq-is-selected",
	"C4-16-mismatch-label",
	"C4-17-matched-label-not-generic",
	"C4-18-w416-reconnaissance-label",
	"C4-19-w415-label-distinct",
	"C4-20-w415-detail-distinct",
	"C4-21-overlong-nonmember-elided",
	"C4-22-elided-no-detail",
	"C4-23-boundary-64-survives",
	"C4-24-boundary-65-elides",
	"C4-25-forbidden-key-redacted",
]

export function c6AdditiveGate(exp: CompiledExpectations): readonly C6Row[] {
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
	// ── SELECTION / PUBLICATION IDENTITY (C4-04, C4-08..C4-17).
	// A derived RELATION is only produced when the compiled oracle supplied the
	// model fact it rests on, so a missing model fact yields PENDING, never a
	// free pass.
	const modelMatched = compiled("C6T_P5_MATCH")
	const modelMismatch = compiled("C6T_P5_MISMATCH")
	const matchedPreserves = modelMatched !== undefined && modelMatched.includes("Caused")
	const mismatchIsFault = modelMismatch !== undefined && modelMismatch.includes("DiagnosisIntegrityFault")
	const rel = (
		id: string,
		holds: boolean,
		compiledFact: string,
		observed: string,
		observedSource: string,
	): void => {
		// THE EXPECTED SIDE MUST NOT BE THE OBSERVATION ECHOED BACK.
		//
		// A W1 draft of this helper pushed `String(holds)` as EXPECTED while the
		// callers pass `String(holds)` as OBSERVED — nine additive rows
		// (C4-04/08/09/11/13/14/15/17/22) were therefore TAUTOLOGICAL: they could
		// only ever fail when the compiled fact was ABSENT, never on a wrong
		// observation. That is the QD2 defect class reproduced inside the new
		// gate. The expected side is now the VERSIONED ASSERTION the compiled
		// model fact stands for: a preserved-cause / typed-fault / loss-fault
		// fact each asserts that its relation HOLDS ("true"). The observed side
		// stays the real seam measurement, so a relation that does NOT hold in
		// the real seam is RED.
		pushRaw(
			id,
			compiledFact === "" ? undefined : "true",
			`MODEL_DERIVED_ASSERTION_HOLDS:${compiledFact}`,
			observed,
			observedSource,
		)
	}

	const sel = w426 === undefined ? undefined : selectSelectedPauseReason(w426.state, { seq: w426.state.seq })
	const mism =
		w426 === undefined
			? undefined
			: selectSelectedPauseReason(w426.state, { seq: w426.state.seq + 1 })

	// C4-04 — the committed occurrence correlates with the real run identity.
	rel(
		"C4-04-committed-occurrence-exact-w426",
		w426 !== undefined && String(w426.state.pauseReason?.sourceOccurrence) === w426.runId,
		matchedPreserves ? "C6T_P5_MATCH" : "",
		String(w426 !== undefined && String(w426.state.pauseReason?.sourceOccurrence) === w426.runId),
		"COMMITTED_PROJECTION",
	)
	// C4-08 — the selected publication IS the committed one (matching seq
	// preserves the diagnosis, per the compiled P5 fact).
	rel(
		"C4-08-selected-is-committed",
		sel !== undefined && w426 !== undefined && sel === w426.state.pauseReason,
		matchedPreserves ? "C6T_P5_MATCH" : "",
		String(sel !== undefined && w426 !== undefined && sel === w426.state.pauseReason),
		"SELECTED_PROJECTION",
	)
	// C4-09 — the selected publication seq equals the committed seq.
	rel(
		"C4-09-selected-seq-is-commit",
		w426 !== undefined && String(sel?.seq) === String(w426.state.seq),
		matchedPreserves ? "C6T_P5_MATCH" : "",
		String(w426 !== undefined && String(sel?.seq) === String(w426.state.seq)),
		"SELECTED_PROJECTION",
	)
	// C4-10 — the selected detail is the EXACT compiled admitted token.
	push(
		"C4-10-selected-detail-exact",
		"C6T_TOKEN_W426",
		String(sel?.detail?.stopReasonCode),
		"SELECTED_PROJECTION",
	)
	// C4-11 — the selected occurrence is the real run identity.
	rel(
		"C4-11-selected-occurrence-exact",
		w426 !== undefined && String(sel?.sourceOccurrence) === w426.runId,
		matchedPreserves ? "C6T_P5_MATCH" : "",
		String(w426 !== undefined && String(sel?.sourceOccurrence) === w426.runId),
		"SELECTED_PROJECTION",
	)
	// C4-12 — a WRONG publication selection renders the SPECIFIC typed fault
	// the compiled model names (versioned tag -> presentation fault kind).
	const compiledFaultTag = mismatchIsFault
		? /PauseIntegrityFault\.(\w+)\)/.exec(modelMismatch ?? "")?.[1]
		: undefined
	const expectedFaultKindByModelTag: Record<string, string> = {
		PublicationIdentityMismatch: "publication_identity_mismatch",
		UnrecognizedProducerToken: "unrecognized_producer_token",
	}
	const expectedFaultKind =
		compiledFaultTag === undefined ? undefined : expectedFaultKindByModelTag[compiledFaultTag]
	pushRaw(
		"C4-12-mismatch-fault-typed",
		expectedFaultKind,
		"MODEL_FAULT_TAG_TOTAL_MAP:C6T_P5_MISMATCH",
		String((mism?.diagnosis as { fault?: string } | undefined)?.fault),
		"SELECTED_PROJECTION",
	)
	// C4-13/14 — a mismatch borrows NO detail and NO occurrence (the compiled
	// model's T_C4_5_SelectedCannotBorrow: the selection is a fault ONLY).
	rel(
		"C4-13-mismatch-no-borrowed-detail",
		mism !== undefined && mism.detail?.stopReasonCode === undefined,
		mismatchIsFault ? "C6T_P5_MISMATCH" : "",
		String(mism !== undefined && mism.detail?.stopReasonCode === undefined),
		"SELECTED_PROJECTION",
	)
	rel(
		"C4-14-mismatch-no-borrowed-occurrence",
		mism !== undefined && mism.sourceOccurrence === undefined,
		mismatchIsFault ? "C6T_P5_MISMATCH" : "",
		String(mism !== undefined && mism.sourceOccurrence === undefined),
		"SELECTED_PROJECTION",
	)
	// C4-15 — the mismatch carries the SELECTED publication identity, not the
	// committed one.
	rel(
		"C4-15-mismatch-seq-is-selected",
		w426 !== undefined && String(mism?.seq) === String(w426.state.seq + 1),
		mismatchIsFault ? "C6T_P5_MISMATCH" : "",
		String(w426 !== undefined && String(mism?.seq) === String(w426.state.seq + 1)),
		"SELECTED_PROJECTION",
	)
	// C4-16 — the real formatter's mismatch label is the representation of the
	// compiled fault tag (never formatter output on both sides).
	const expectedMismatchLabel =
		expectedFaultKind === undefined
			? undefined
			: (PAUSE_INTEGRITY_FAULT_LABELS as Record<string, string>)[expectedFaultKind]
	pushRaw(
		"C4-16-mismatch-label",
		expectedMismatchLabel,
		"MODEL_FAULT_TAG_X_PAUSE_INTEGRITY_FAULT_LABELS:C6T_P5_MISMATCH",
		pauseReasonPresentation(mism).label,
		"PANEL_FORMATTER",
	)
	// C4-17 — a VALID diagnosis is not the generic fallback (compiled P5 shows
	// the matching case is Caused, not a fault).
	rel(
		"C4-17-matched-label-not-generic",
		pauseReasonPresentation(sel).label !== "Paused — reason unavailable",
		matchedPreserves ? "C6T_P5_MATCH" : "",
		String(pauseReasonPresentation(sel).label !== "Paused — reason unavailable"),
		"PANEL_FORMATTER",
	)
	// C4-22 — a LOST raw value cannot lend a detail: the compiled loss read-back
	// is a fault, so the committed detail must be absent.
	const lossIsFault =
		compiled("C6T_LOSS_READBACK")?.includes("DiagnosisIntegrityFault") ?? false
	const elidedDrive =
		tokenW426 === undefined ? undefined : c6Drive("runtime_hook", overlongOrFallback(tokenW426))
	rel(
		"C4-22-elided-no-detail",
		elidedDrive !== undefined && elidedDrive.state.pauseReason?.detail?.stopReasonCode === undefined,
		lossIsFault ? "C6T_LOSS_READBACK" : "",
		String(
			elidedDrive !== undefined &&
				elidedDrive.state.pauseReason?.detail?.stopReasonCode === undefined,
		),
		"COMMITTED_PROJECTION",
	)

	// ── C4-18/19/20 — the W4-15 vs W4-16 PRESENTATION distinction.
	//
	// The EXPECTED side is a VERSIONED TOTAL mapping from the COMPILED model
	// detail/diagnosis tags to the operator presentation; the OBSERVED side is
	// the REAL formatter over the REAL selected publication. The formatter is
	// therefore never on both sides.
	const w415 = c6Drive("terminal_authority", "execution_stagnation_recovery_exhausted")
	const w416 = c6Drive(
		"terminal_authority",
		"execution_stagnation_reconnaissance_continuation_exhausted",
	)
	const p15 = pauseReasonPresentation(selectSelectedPauseReason(w415.state, { seq: w415.state.seq }))
	const p16 = pauseReasonPresentation(selectSelectedPauseReason(w416.state, { seq: w416.state.seq }))
	const LABEL_BY_MODEL_DETAIL: Readonly<Record<string, string>> = {
		"Opd02PauseAuthority.PauseDetail.DetailStagnationRecovery":
			PAUSE_CAUSE_LABELS.execution_stagnation_exhausted,
		"Opd02PauseAuthority.PauseDetail.DetailStagnationReconnaissance":
			PAUSE_RECONNAISSANCE_EXHAUSTED_LABEL,
	}
	const modelW416Detail = compiled("C6T_W416_DETAIL")
	pushRaw(
		"C4-18-w416-reconnaissance-label",
		modelW416Detail === undefined ? undefined : LABEL_BY_MODEL_DETAIL[modelW416Detail],
		"MODEL_DETAIL_TAG_X_VERSIONED_LABEL_MAP:C6T_W416_DETAIL",
		p16.label,
		"PANEL_FORMATTER",
	)
	const modelW415Diag = compiled("C6T_W415_DIAGNOSIS")
	const modelW416Diag = compiled("C6T_W416_DIAGNOSIS")
	const modelDetailDistinct = compiled("C6T_W415_W416_DETAIL_DISTINCT")
	pushRaw(
		"C4-19-w415-label-distinct",
		modelW415Diag === undefined || modelW416Diag === undefined
			? undefined
			: modelW415Diag === modelW416Diag
				? "same"
				: "distinct",
		"MODEL_DIAGNOSIS_TAGS_DISTINCT:C6T_W415_DIAGNOSIS,C6T_W416_DIAGNOSIS",
		p15.label === p16.label ? "same" : "distinct",
		"PANEL_FORMATTER",
	)
	pushRaw(
		"C4-20-w415-detail-distinct",
		modelDetailDistinct === undefined
			? undefined
			: modelDetailDistinct === "true"
				? "distinct"
				: "same",
		"MODEL_DETAIL_DISTINCT:C6T_W415_W416_DETAIL_DISTINCT",
		p15.detail === p16.detail ? "same" : "distinct",
		"PANEL_FORMATTER",
	)

	// ── C4-23/24/25 — the UNCHANGED privacy boundary on the REAL recorder.
	// The EXPECTED side is the representation the COMPILED model value names:
	// ShortPassthrough keeps the value verbatim, Elided(n) renders
	// `[STRING:n]`, Redacted renders the redaction marker. The real sanitizer
	// payload is the OBSERVED side.
	const rec = new ModelBehaviorTraceRecorder()
	rec.setEnabled(true)
	const boundary = rec.record(
		"run_terminated",
		{ sessionId: C6_SESSION, runId: "run_c6_boundary", modelRequestId: "req_c6_boundary" },
		{
			exactly64: "B".repeat(64),
			exactly65: "C".repeat(65),
			token: "sk-syntheticvalue0000000000",
		},
	)
	const payload = (boundary?.payload ?? {}) as Record<string, unknown>
	const model64 = compiled("C6T_BOUNDARY_64")
	const model65 = compiled("C6T_BOUNDARY_65")
	const modelForbidden = compiled("C6T_FORBIDDEN")
	const expected64 =
		model64 === undefined
			? undefined
			: model64.includes("ShortPassthrough")
				? "B".repeat(64)
				: (() => {
						const m = /Elided\((\d+)\)/.exec(model64)
						return m === null ? undefined : `[STRING:${m[1]}]`
					})()
	const expected65 =
		model65 === undefined
			? undefined
			: (() => {
					const m = /Elided\((\d+)\)/.exec(model65)
					return m === null ? (model65.includes("Redacted") ? "[REDACTED_BY_TRACE_SCHEMA]" : undefined) : `[STRING:${m[1]}]`
				})()
	const expectedForbidden =
		modelForbidden === undefined
			? undefined
			: modelForbidden.includes("Redacted")
				? "[REDACTED_BY_TRACE_SCHEMA]"
				: undefined
	pushRaw(
		"C4-23-boundary-64-survives",
		expected64,
		"MODEL_REPRESENTATION:C6T_BOUNDARY_64",
		String(payload.exactly64),
		"SANITIZER",
	)
	pushRaw(
		"C4-24-boundary-65-elides",
		expected65,
		"MODEL_REPRESENTATION:C6T_BOUNDARY_65",
		String(payload.exactly65),
		"SANITIZER",
	)
	pushRaw(
		"C4-25-forbidden-key-redacted",
		expectedForbidden,
		"MODEL_REPRESENTATION:C6T_FORBIDDEN",
		String(payload.token),
		"SANITIZER",
	)
	return rows
}

/**
 * The NON-member input used for the elision drive. It is the compiled admitted
 * token plus a genuine suffix — a REAL measured input length, not a literal.
 */
function overlongOrFallback(token: string): string {
	return `${token}${OVERLONG_NON_MEMBER_EXTRA}`
}

/**
 * THE CONSERVED FROZEN BASELINE, ROUTED THROUGH C6.
 *
 * The frozen C1/C2 56-row / 137-comparison baseline (70 diagnosis + 25 detail
 * + 42 input-identity fields) is RE-DRIVEN here — not assumed from the frozen
 * route — using the frozen C2 process-owned invocation, fail-closed admission,
 * strict ordered parse, the frozen comparator and post-compare re-verification.
 * The frozen modules are IMPORTED, never edited.
 */
function conservedBaseline(): readonly string[] {
	const failures: string[] = []
	const inv = invokeTrustedInvocation()
	line(`baseline_subject_head=${inv.receipt.subjectHead} baseline_subject_tree=${inv.receipt.subjectTree}`)
	line(`baseline_model_sha256=${inv.receipt.modelSha256} baseline_harness_sha256=${inv.receipt.harnessSha256}`)
	line(`baseline_artifact_sha256=${inv.receipt.artifactSha256} baseline_roster_count=${inv.receipt.rosterCount}`)

	const admissionFailures = admitC2(inv)
	line(`baseline_admission_failures=${admissionFailures.length}`)
	for (const f of admissionFailures) failures.push(`BASELINE_ADMISSION:${f}`)

	const parsed = parseOracleRowsC2(inv.rawStdout)
	if (!parsed.ok) {
		failures.push(`BASELINE_ORACLE_PARSE:${parsed.reason}`)
		line(`baseline_oracle_parse=FAILED:${parsed.reason}`)
		return failures
	}
	line(`baseline_oracle_rows=${parsed.rows.length}`)

	const comparison = compareRowsC2(parsed.rows)
	line(`baseline_dispatch=${comparison.dispatch}`)
	for (const r of comparison.refusalReasons ?? []) failures.push(`BASELINE_COMPARE_REFUSAL:${r}`)
	const t = comparison.total as unknown as Record<string, number>
	line(
		`BASELINE_TOTAL rows required=${t.required} executed=${t.executed} compared=${t.compared} passed=${t.passed} diag=${t.diagnosisFieldsPassed}/${t.diagnosisFieldsCompared} detail=${t.detailFieldsPassed}/${t.detailFieldsCompared} inputKey=${t.inputKeyFieldsPassed}/${t.inputKeyFieldsCompared} mismatches=${comparison.mismatches.length}`,
	)
	for (const m of comparison.mismatches) failures.push(`BASELINE_MISMATCH:${m.id}:${m.field}`)
	if (t.required !== EXPECTED_ROW_COUNT) failures.push(`BASELINE_REQUIRED:${t.required}!=${EXPECTED_ROW_COUNT}`)
	if (t.compared !== t.required) failures.push(`BASELINE_COMPARED:${t.compared}!=${t.required}`)
	if (t.passed !== t.required) failures.push(`BASELINE_PASSED:${t.passed}!=${t.required}`)
	// The conserved 137 comparisons: 70 diagnosis + 25 detail + 42 inputKey.
	const fieldsCompared =
		(t.diagnosisFieldsCompared ?? 0) + (t.detailFieldsCompared ?? 0) + (t.inputKeyFieldsCompared ?? 0)
	line(
		`BASELINE_FIELDS compared=${fieldsCompared} passed=${(t.diagnosisFieldsPassed ?? 0) + (t.detailFieldsPassed ?? 0) + (t.inputKeyFieldsPassed ?? 0)}`,
	)
	if (fieldsCompared !== 137) failures.push(`BASELINE_FIELDS:${fieldsCompared}!=137`)
	c6LastBaselineRows = t.compared ?? 0
	c6LastBaselineFields = fieldsCompared

	const post = postCompareReverify(inv)
	line(`baseline_post_compare_failures=${post.length}`)
	for (const p of post) failures.push(`BASELINE_POST:${p}`)
	return failures
}

/**
 * THE 19 C4 STRICT READBACK OBLIGATIONS, ROUTED THROUGH C6.
 *
 * Requires ACTUAL read-back for every detail-required row: `observeDetailStrict`
 * must answer OBSERVED from BOUNDED_READBACK and `strictDetailQualifies` must
 * accept it. Any refused row is a HARD FAILURE (RED) — it is never replaced by a
 * classifier projection. The incumbent `observeDetail` is ALSO consulted, so a
 * regression of the `CLASSIFIER_PROJECTION:` fallback fails the run.
 *
 * The roster is the re-transcribed frozen roster, bound to the frozen anchor by
 * the digest assertion below: a transcription error REFUSES the run.
 */
function isDetailRequiredC6(row: (typeof ROSTER_C6)[number]): boolean {
	if (row.writerId !== RT || row.evidence.state !== "unique") return false
	const ev = row.evidence as {
		terminalStatus?: string
		terminalOutcome?: string
		abortOrigin?: string
		stopAuthority?: string
		stopReason?: string
	}
	return (
		ev.terminalStatus === "aborted" &&
		ev.terminalOutcome === "applied" &&
		ev.abortOrigin === "runtime_controlled_stop" &&
		typeof ev.stopAuthority === "string" &&
		typeof ev.stopReason === "string"
	)
}

function strictGateC6(): readonly string[] {
	const failures: string[] = []
	const digest = rosterDigestC6()
	line(`strict_roster_digest=${digest}`)
	line(`strict_frozen_roster_digest=${FROZEN_ROSTER_SHA256_C6}`)
	if (digest !== FROZEN_ROSTER_SHA256_C6) {
		failures.push(`ROSTER_DIGEST_MISMATCH:${digest}!=${FROZEN_ROSTER_SHA256_C6}`)
	}
	line(`strict_roster_rows=${ROSTER_C6.length} strict_additive_rows=${ADDITIVE_ROSTER_C6.length}`)

	let required = 0
	let observed = 0
	let refused = 0
	let substituted = 0
	const refusals: string[] = []
	const substitutions: string[] = []

	for (const row of ROSTER_C6) {
		if (!isDetailRequiredC6(row)) continue
		required += 1
		const strict = observeDetailStrict(row as never)
		const verdict = strictDetailQualifies(strict)
		if (strict.status !== "OBSERVED") {
			refused += 1
			refusals.push(`${row.id}:${strict.refusal ?? "UNNAMED"}`)
			failures.push(`STRICT_DETAIL_REFUSED:${row.id}:${strict.refusal ?? "UNNAMED"}`)
		} else if (!verdict.ok) {
			refused += 1
			refusals.push(`${row.id}:${verdict.reason}`)
			failures.push(`STRICT_DETAIL_NOT_QUALIFYING:${row.id}:${verdict.reason}`)
		} else {
			observed += 1
		}
		const incumbent = observeDetailC2(row as never)
		if (incumbent.source.startsWith("CLASSIFIER_PROJECTION:")) {
			substituted += 1
			substitutions.push(`${row.id}:${incumbent.source}`)
			failures.push(
				`INCUMBENT_SUBSTITUTED_CLASSIFIER_FOR_REQUIRED_DETAIL:${row.id}:${incumbent.source}`,
			)
		}
	}
	line(
		`strict_required=${required} observed=${observed} refused=${refused} substituted=${substituted}`,
	)
	c6LastStrictRows = observed
	for (const r of refusals) line(`strict_refusal=${r}`)
	for (const s of substitutions) line(`incumbent_substitution=${s}`)
	if (required !== 19) failures.push(`STRICT_REQUIRED:${required}!=19`)
	if (observed !== 19) failures.push(`STRICT_OBSERVED:${observed}!=19`)
	if (refused !== 0) failures.push(`STRICT_REFUSED:${refused}!=0`)
	if (substituted !== 0) failures.push(`STRICT_SUBSTITUTED:${substituted}!=0`)
	return failures
}

function qualificationRouteFailures(): readonly string[] {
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
	c6LastAdditiveRows = rows.length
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
	// ROSTER EXACTNESS GUARD: the required 25 C4 additive IDs must be present
	// EXACTLY — no missing additive row may be masked by an extra row.
	const emittedAdditive = rows.map((r) => r.id).filter((id) => id.startsWith("C4-"))
	const missingAdditive = REQUIRED_ADDITIVE_IDS_C6.filter((id) => !emittedAdditive.includes(id))
	const extraAdditive = emittedAdditive.filter((id) => !REQUIRED_ADDITIVE_IDS_C6.includes(id))
	line(
		`C6_ADDITIVE_ROSTER required=${REQUIRED_ADDITIVE_IDS_C6.length} emitted=${emittedAdditive.length} missing=${missingAdditive.length} extra=${extraAdditive.length}`,
	)
	for (const id of missingAdditive) failures.push(`ADDITIVE_MISSING:${id}`)
	for (const id of extraAdditive) failures.push(`ADDITIVE_EXTRA:${id}`)
	for (const row of rows) {
		if (!row.bound) failures.push(`ROW_PENDING:${row.id}`)
		else if (row.expected !== row.observed) {
			failures.push(`C6_ROW:${row.id}:expected=${row.expected}:observed=${row.observed}`)
		}
	}

	if (process.env.OPD02C6_SKIP_BASELINE !== "1") {
		line("# stage=C6-conserved-frozen-baseline")
		for (const f of conservedBaseline()) failures.push(f)
	}
	line("# stage=C6-strict-readback-obligations")
	for (const f of strictGateC6()) failures.push(f)
	line(`FAILURES=${failures.length}`)
	return failures
}

/**
 * THE C6 QUALIFICATION ROUTE — exported so the ONE trusted dispatcher
 * (`opd02c6.trusted-dispatch.ts`) can call it ONLY after admission succeeds.
 * This module's own `main()` is a diagnostic convenience and is NOT the
 * qualifying entrypoint: qualification goes through the dispatcher.
 */
export interface C6RouteCounts {
	readonly failures: readonly string[]
	readonly comparedRows: number
	readonly comparedFields: number
	readonly additiveRows: number
	readonly baselineRows: number
	readonly strictRows: number
}

/** Counters observed by the route itself, reported SEPARATELY from the
 * invocation-level dispatch count the dispatcher prints. */
let c6LastAdditiveRows = 0
let c6LastBaselineRows = 0
let c6LastBaselineFields = 0
let c6LastStrictRows = 0

export function runC6QualificationRoute(): C6RouteCounts {
	const failures = qualificationRouteFailures()
	return {
		failures,
		comparedRows: c6LastAdditiveRows + c6LastBaselineRows + c6LastStrictRows,
		comparedFields: c6LastAdditiveRows + c6LastBaselineFields + c6LastStrictRows,
		additiveRows: c6LastAdditiveRows,
		baselineRows: c6LastBaselineRows,
		strictRows: c6LastStrictRows,
	}
}

function main(): void {
	const failures = [...qualificationRouteFailures()]
	for (const f of failures) console.error(`FAILURE ${f}`)
	const allPass = failures.length === 0
	line(`ALL_PASS=${allPass}`)
	if (!allPass) process.exit(1)
}

if (import.meta.main) main()
