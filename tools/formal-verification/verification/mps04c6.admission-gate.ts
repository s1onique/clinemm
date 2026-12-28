// ACT-CLINEMM-MPS-04-C6 (W2/R02) — FAIL-CLOSED QUALIFICATION ADMISSION GATE.
//
// Closes the R02 admission gaps REPRODUCED on the C6 entry source: the C5
// incumbent correspondence runner's `negativeControls()` performed only SEVEN
// structural checks and `main()` printed `oracle source bytes: N` without
// binding artifact identity, so a NONEMPTY valid-row artifact from a
// WRONG/STALE subject was ADMITTED (probe: oracleGate({status:0,out:validRows})
// => {ok:true}), and there was no producer-exit, audit-exit, audit-findings,
// digest, boundary-trace or loss-conservation predicate at all.
//
// This gate CONSUMES checked RAW results (verify / audit / translate / oracle /
// producer / comparator), BINDS the actual qualifying subject (git HEAD/TREE),
// model / harness / registered-roster / oracle-artifact bytes, and tool/runtime
// identity, and ADMITS only when EVERY fail-closed condition holds.
//
// QUALIFICATION-ONLY. PRODUCTION_DELTA = NONE.
// Engineering gate = fail-closed admission. Runtime telemetry = fail-open
// observation (the W1 observation path, a separate policy).
//
//   bun mps04c6.admission-gate.ts [--receipt <out.json>]
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { compareRows, parseOracleRows, REGISTERED_CASES } from "./mps04c3.correspondence.ts";
import {
	beginSessionSkillExposureObservation,
	cutHostSkillExposureReportForSession,
	recordSkillExposureSubmission,
	releaseSkillExposureScope,
} from "../../../apps/vscode/src/sdk/skill-exposure-report.ts";
import {
	releaseSkillExposureCoverage,
	skillExposureWindowFacts,
} from "../../../apps/vscode/src/sdk/skill-exposure-coverage.ts";

// ACT-CLINEMM-MPS-04-C7 (W1.2 #3): the qualifying subject is resolved from the
// ACTUAL custodial checkout this gate lives in (never a hardcoded sibling path).
// `import.meta.dir` = <repo>/tools/formal-verification/verification.
const REPO = resolve(import.meta.dir ?? process.cwd(), "../../..");
const MODEL = `${REPO}/tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy`;
const HARNESS = `${REPO}/tools/formal-verification/verification/mps04c3.correspondence-harness.dfy`;
const RUNNER = `${REPO}/tools/formal-verification/verification/mps04c3.correspondence.ts`;
const PRODUCER = `${REPO}/tools/formal-verification/verification/mps04c6.production-probe.ts`;
/** ACT-CLINEMM-MPS-04-C6 (W2/N10): the paired non-interference witness (E10). */
const WITNESS = `${REPO}/apps/vscode/src/sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts`;
const WITNESS_REL = "src/sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts";
/**
 * ACT-CLINEMM-MPS-04-C7 (W1.2 #2): the CONNECTED BOUNDARY RECEIVER witness.
 * Drives the real producer / coordinator publication / restored-transcript
 * seams and writes the correlated producer/handoff/receiver legs.
 */
const BOUNDARY_WITNESS_REL = "src/sdk/__tests__/mps04c7-connected-boundary-receiver.test.ts";
const BOUNDARY_OUT = "/tmp/mps04c7-boundary-receiver.json";
const DAFNY = "/run/current-system/sw/bin/dafny";
const BUN = `${process.env.HOME}/.bun/bin/bun`;
const ORACLE_DIR = "/tmp/mps04c6-oracle";
const ORACLE_OUT = `${ORACLE_DIR}/mps04oracle`;

const sha256 = (buf: Buffer | string): string =>
	createHash("sha256").update(buf).digest("hex");
const sha256File = (p: string): string => sha256(readFileSync(p));

/** The identity this receipt CLAIMS (and which the gate binds to the subject). */
export interface SubjectIdentity {
	readonly head: string;
	readonly tree: string;
	readonly modelSha256: string;
	readonly harnessSha256: string;
	readonly runnerSha256: string;
	readonly rosterSha256: string;
	readonly oracleArtifactSha256: string;
	readonly dafnyVersion: string;
	readonly bunVersion: string;
}

export interface RawVerify { readonly exit: number | null; readonly verified: number; readonly errors: number }
export interface RawAudit { readonly exit: number | null; readonly findings: number }
export interface RawTranslate { readonly exit: number | null }
export interface RawOracle { readonly exit: number | null; readonly rows: string }
export interface RawProducer { readonly exit: number | null; readonly rows: string }
export interface RawComparator { readonly ok: boolean; readonly compared: number; readonly mismatches: number }

/**
 * ACT-CLINEMM-MPS-04-C6 (W2/N10) — the EXECUTED paired non-interference witness.
 *
 * The E10 paired differential (which now carries the never-settling/blocked
 * observer case) is EXECUTED here: the incumbent completion must be published
 * identically while the observation promise stays unresolved. A witness that
 * did not execute, exited nonzero, or reported a failure (an added HOLD /
 * missing publication / changed completion) REJECTS admission.
 */
export interface RawNonInterference {
	readonly exit: number | null;
	readonly passed: number;
	readonly failed: number;
}

/**
 * ACT-CLINEMM-MPS-04-C7 (W1.2 #2) — ONE correlated boundary leg.
 *
 * A leg is no longer a bare row string: it carries the task/session identity,
 * the FULL material version digest and the produced per-(route, metric)
 * coverage values (including an honest unknown reason). Admission compares the
 * three legs for VALUE + IDENTITY equality — never their lengths or nonempty
 * presence.
 */
export interface BoundaryLeg {
	readonly scopeId: string;
	readonly versionDigest: string;
	readonly metricCoverage: string;
}

/** The CONNECTED boundary trace: producer -> handoff -> receiver value identity. */
export interface BoundaryTrace {
	readonly producer: BoundaryLeg | null;
	readonly handoff: BoundaryLeg | null;
	readonly receiver: BoundaryLeg | null;
}

export interface GateReceipt {
	readonly subject: SubjectIdentity;
	readonly verify: RawVerify;
	readonly audit: RawAudit;
	readonly translate: RawTranslate;
	readonly oracle: RawOracle;
	readonly producer: RawProducer;
	readonly comparator: RawComparator;
	readonly boundary: BoundaryTrace;
	/** ACT-CLINEMM-MPS-04-C6 (W2/N10): the EXECUTED paired non-interference witness. */
	readonly nonInterference: RawNonInterference;
}

/** The INDEPENDENTLY recomputed expected identity + frozen roster. */
export interface GateExpected {
	readonly subject: SubjectIdentity;
	readonly roster: readonly string[];
}

export interface AdmissionResult {
	readonly admitted: boolean;
	readonly conditions: readonly string[];
}

// ---------------------------------------------------------------------------
// REAL EXECUTION: build the positive baseline receipt from the actual subject.
// ---------------------------------------------------------------------------
function runTool(bin: string, args: readonly string[]): { status: number | null; out: string } {
	const r = spawnSync(bin, [...args], { encoding: "utf8", timeout: 900_000 });
	return { status: r.status, out: `${r.stdout ?? ""}\n${r.stderr ?? ""}` };
}

function ensureOracleDir(): void {
	mkdirSync(ORACLE_DIR, { recursive: true });
	const nm = `${ORACLE_DIR}/node_modules`;
	mkdirSync(nm, { recursive: true });
	const target = `${REPO}/tools/formal-verification/node_modules/bignumber.js`;
	const link = `${nm}/bignumber.js`;
	try {
		if (!existsSync(link)) symlinkSync(target, link, "dir");
	} catch {
		/* best-effort disposable artifact wiring */
	}
}

/**
 * ACT-CLINEMM-MPS-04-C7 (W1.2 #2) — the CONNECTED boundary trace.
 *
 * PREVIOUSLY this fed the observer + submission helper directly, took a host
 * cut and then used `JSON.parse(JSON.stringify(receipt))` as the "receiver".
 * A direct helper call plus a serialization round-trip is NOT evidence of
 * downstream reception, and admission only compared the three strings for
 * nonempty presence.
 *
 * NOW it EXECUTES the connected boundary receiver witness (a real-seam
 * qualification fixture over the producer / coordinator terminal publication /
 * restored-transcript carrier) and returns the three CORRELATED legs it
 * recorded. Each leg carries task/session identity, the FULL version digest and
 * the per-(route, metric) coverage values (incl. honest unknown reasons). A
 * missing/failed witness yields null legs and the admission predicate rejects.
 */
export function collectBoundaryTrace(): BoundaryTrace {
	const none: BoundaryTrace = { producer: null, handoff: null, receiver: null };
	try {
		rmSync(BOUNDARY_OUT, { force: true });
		const run = runTool(BUN, [
			"run",
			"--cwd",
			`${REPO}/apps/vscode`,
			"test:vitest",
			BOUNDARY_WITNESS_REL,
		]);
		if (run.status !== 0) return none;
		if (!existsSync(BOUNDARY_OUT)) return none;
		const raw = JSON.parse(readFileSync(BOUNDARY_OUT, "utf8")) as {
			producer?: BoundaryLeg;
			handoff?: BoundaryLeg;
			receiver?: BoundaryLeg;
		};
		return {
			producer: raw.producer ?? null,
			handoff: raw.handoff ?? null,
			receiver: raw.receiver ?? null,
		};
	} catch {
		return none;
	}
}

/** Run the REAL subject and build the positive baseline receipt. */
export function buildReceipt(): { receipt: GateReceipt; oraclePath: string } {
	ensureOracleDir();
	const verify = runTool(DAFNY, ["verify", MODEL, HARNESS]);
	const vm = /(\d+) verified, (\d+) errors?/.exec(verify.out);
	const verified = vm ? Number(vm[1]) : 0;
	const errors = vm ? Number(vm[2]) : -1;

	const audit = runTool(DAFNY, ["audit", MODEL, HARNESS]);
	const am = /(\d+) findings?/.exec(audit.out);
	const findings = am ? Number(am[1]) : -1;

	const translateOut = runTool(DAFNY, ["translate", "js", "--include-runtime", HARNESS, "-o", ORACLE_OUT]);
	const oracleJs = `${ORACLE_OUT}.js`;
	const oracleRun = runTool(BUN, [oracleJs]);
	const oracleRows = oracleRun.out.trim();

	const producerRun = runTool(BUN, [PRODUCER]);
	const producerRows = producerRun.out.trim();

	const comparator = compareRows(oracleRows);
	const boundary = collectBoundaryTrace();

	// ACT-CLINEMM-MPS-04-C6 (W2/N10): EXECUTE the paired non-interference
	// witness (E10, which carries the never-settling/blocked observer case).
	const witnessRun = runTool(BUN, ["run", "--cwd", `${REPO}/apps/vscode`, "test:vitest", WITNESS_REL]);
	const wl = /\n\s*Tests\s+([^\n]*)/.exec(witnessRun.out);
	const testsLine = wl ? wl[1] : "";
	const passedMatch = /(\d+)\s+passed/.exec(testsLine);
	const failedMatch = /(\d+)\s+failed/.exec(testsLine);
	const witnessPassed = passedMatch ? Number(passedMatch[1]) : 0;
	const witnessFailed = failedMatch ? Number(failedMatch[1]) : 0;

	const subject: SubjectIdentity = {
		head: git(["rev-parse", "HEAD"]),
		tree: git(["rev-parse", "HEAD^{tree}"]),
		modelSha256: sha256File(MODEL),
		harnessSha256: sha256File(HARNESS),
		runnerSha256: sha256File(RUNNER),
		rosterSha256: rosterSha256(REGISTERED_CASES),
		oracleArtifactSha256: existsSync(oracleJs) ? sha256File(oracleJs) : "MISSING",
		dafnyVersion: toolVersion(DAFNY, ["--version"]),
		bunVersion: toolVersion(BUN, ["--version"]),
	};

	const receipt: GateReceipt = {
		subject,
		verify: { exit: verify.status, verified, errors },
		audit: { exit: audit.status, findings },
		translate: { exit: translateOut.status },
		oracle: { exit: oracleRun.status, rows: oracleRows },
		producer: { exit: producerRun.status, rows: producerRows },
		comparator: { ok: comparator.ok, compared: comparator.compared, mismatches: comparator.mismatches.length },
		boundary,
		nonInterference: { exit: witnessRun.status, passed: witnessPassed, failed: witnessFailed },
	};
	return { receipt, oraclePath: oracleJs };
}

// ---------------------------------------------------------------------------
// N01–N10 NEGATIVE ADMISSION CONTROLS.
// Each control has ONE controlled fault on the POSITIVE BASELINE receipt
// (built by buildReceipt above) and asserts rejection at its INTENDED
// predicate — never a broken import, parse crash, timeout or unrelated throw.
// ---------------------------------------------------------------------------
export interface ControlOutcome {
	readonly id: string;
	readonly fault: string;
	readonly intended: string;
	readonly actual: readonly string[];
	readonly rejectedAtIntended: boolean;
}

/** Apply a controlled ROW fault and recompute the REAL comparator predicate. */
function withRows(receipt: GateReceipt, rows: string): GateReceipt {
	const cmp = compareRows(rows);
	return {
		...receipt,
		oracle: { ...receipt.oracle, rows },
		comparator: { ok: cmp.ok, compared: cmp.compared, mismatches: cmp.mismatches.length },
	};
}

/**
 * ACT-CLINEMM-MPS-04-C7 (W1.2 #1) — compare the NORMALIZED typed fields of the
 * consumed producer rows against the consumed oracle rows, per registered key.
 *
 * Deterministic and representation-only: the canonical row grammar is the same
 * for both streams (`parseOracleRows` already enforces field counts), so a
 * field-by-field comparison over the trimmed tokens is value+identity equality.
 * Any deviation (a changed value, a changed identity token, a missing/extra
 * field) is a mismatch.
 */
function compareProducerToOracle(
	oracleRows: ReadonlyArray<{ readonly key: string; readonly fields: readonly string[] }>,
	producerRows: ReadonlyArray<{ readonly key: string; readonly fields: readonly string[] }>,
): string[] {
	const out: string[] = [];
	const byKey = new Map(producerRows.map((r) => [r.key, r]));
	for (const o of oracleRows) {
		const p = byKey.get(o.key);
		if (!p) {
			out.push(`${o.key}: missing in producer`);
			continue;
		}
		const width = Math.max(o.fields.length, p.fields.length);
		for (let i = 0; i < width; i++) {
			const of = (o.fields[i] ?? "").trim();
			const pf = (p.fields[i] ?? "").trim();
			if (of !== pf) out.push(`${o.key}: field ${i} oracle=${of} producer=${pf}`);
		}
	}
	return out;
}

export function runControls(receipt: GateReceipt, expected: GateExpected): ControlOutcome[] {
	const lines = receipt.oracle.rows.trimEnd().split("\n");
	const out: ControlOutcome[] = [];
	const record = (id: string, fault: string, intended: string, faulted: GateReceipt): void => {
		const verdict = admit(faulted, expected);
		out.push({
			id,
			fault,
			intended,
			actual: verdict.conditions,
			rejectedAtIntended: !verdict.admitted && verdict.conditions.includes(intended),
		});
	};

	// N01 — nonzero oracle exit with valid-looking rows.
	record("N01", "oracle exit 3 with valid rows", "oracle-exit-nonzero", {
		...receipt,
		oracle: { ...receipt.oracle, exit: 3 },
	});
	// N02 — nonzero production producer/receiver exit with valid-looking output.
	record("N02", "producer exit 3 with valid rows", "producer-exit-nonzero", {
		...receipt,
		producer: { ...receipt.producer, exit: 3 },
	});
	// N03 — nonzero audit exit.
	record("N03", "audit exit 1", "audit-exit-nonzero", {
		...receipt,
		audit: { ...receipt.audit, exit: 1 },
	});
	// N04 — missing/unparseable audit result AND nonzero findings on exit 0.
	record("N04a", "audit findings unparseable (-1)", "audit-findings-missing", {
		...receipt,
		audit: { ...receipt.audit, findings: -1 },
	});
	record("N04b", "audit findings 2 on exit 0", "audit-findings-nonzero", {
		...receipt,
		audit: { ...receipt.audit, findings: 2 },
	});
	// N05 — nonempty valid rows from a WRONG/STALE subject.
	const staleHead = receipt.subject.head === "0".repeat(40) ? "1".repeat(40) : "0".repeat(40);
	record("N05a", "valid rows, wrong/stale subject HEAD", "subject-head-mismatch", {
		...receipt,
		subject: { ...receipt.subject, head: staleHead },
	});
	record("N05b", "valid rows, wrong/stale subject TREE", "subject-tree-mismatch", {
		...receipt,
		subject: { ...receipt.subject, tree: staleHead },
	});
	// N06 — model/harness/translated-artifact digest + tool identity + row digest.
	record("N06a", "wrong model digest", "model-digest-mismatch", {
		...receipt,
		subject: { ...receipt.subject, modelSha256: "f".repeat(64) },
	});
	record("N06b", "wrong harness digest", "harness-digest-mismatch", {
		...receipt,
		subject: { ...receipt.subject, harnessSha256: "f".repeat(64) },
	});
	record("N06c", "wrong translated-artifact digest", "oracle-artifact-digest-mismatch", {
		...receipt,
		subject: { ...receipt.subject, oracleArtifactSha256: "f".repeat(64) },
	});
	record("N06d", "wrong tool identity (dafny version)", "dafny-version-mismatch", {
		...receipt,
		subject: { ...receipt.subject, dafnyVersion: "0.0.0" },
	});
	record(
		"N06e",
		"wrong version/source/material digest in a produced row",
		"comparator-mismatch",
		withRows(receipt, lines.map((l) => (l.startsWith("C03|") ? "C03|1|1|0|0|0|false" : l)).join("\n")),
	);

	// N07 — exact fixed roster / grammar / multiplicity / field comparison.
	// The SEVEN historical controls are retained; NC7 (empty output) is
	// correctly classified as an empty-output roster failure.
	record("N07a", "NC1 corrupted value (C06)", "comparator-mismatch", withRows(receipt, lines.map((l) => (l.startsWith("C06|") ? "C06|0|0|0|9|1|false" : l)).join("\n")));
	record("N07b", "NC2 missing case key (C07)", "roster-rows-invalid", withRows(receipt, lines.filter((l) => !l.startsWith("C07|")).join("\n")));
	record("N07c", "NC3 extra unbound case key (C99)", "roster-rows-invalid", withRows(receipt, `${receipt.oracle.rows.trimEnd()}\nC99|0|0|0|0|0|false`));
	record("N07d", "NC4 duplicate case key", "roster-rows-invalid", withRows(receipt, `${receipt.oracle.rows.trimEnd()}\n${lines[0]}`));
	record("N07e", "NC5 malformed row (C05)", "roster-rows-invalid", withRows(receipt, lines.map((l) => (l.startsWith("C05|") ? "C05|0|0" : l)).join("\n")));
	record("N07f", "NC7 empty output (classified as empty output)", "roster-rows-invalid", withRows(receipt, ""));

	// N08 — disconnected producer / handoff witness / terminal receiver.
	record("N08a", "disconnected producer boundary", "boundary-producer-missing", { ...receipt, boundary: { ...receipt.boundary, producer: null } });
	record("N08b", "disconnected handoff boundary", "boundary-handoff-missing", { ...receipt, boundary: { ...receipt.boundary, handoff: null } });
	record("N08c", "disconnected receiver/cut boundary", "boundary-receiver-missing", { ...receipt, boundary: { ...receipt.boundary, receiver: null } });

	// -----------------------------------------------------------------------
	// ACT-CLINEMM-MPS-04-C7 (W1.3) — the admission-integrity negative controls.
	// These are the two independently-executed false-admission counterexamples
	// (RED-01/RED-02) turned into permanent rejection tests, plus the
	// same-defect variants. Each is a CONTROLLED ENVELOPE over the positive
	// baseline (never a fabricated verifier run).
	// -----------------------------------------------------------------------
	const producerLines = receipt.producer.rows.trimEnd().split("\n");

	// C7-N01 — missing producer rows, exit 0, STALE green comparator supplied.
	record("C7-N01", "producer rows emptied with exit 0 and stale green comparator", "producer-rows-invalid", {
		...receipt,
		producer: { exit: 0, rows: "" },
	});

	// C7-N02 — valid producer roster but ONE changed value; oracle unchanged and
	// the (stale) green comparator still claims ok.
	record(
		"C7-N02",
		"producer roster valid but one value changed; oracle unchanged, green comparator supplied",
		"producer-oracle-mismatch",
		{
			...receipt,
			producer: {
				exit: 0,
				rows: producerLines
					.map((l) => (l.startsWith("C06|") ? "C06|0|0|0|7|1|false" : l))
					.join("\n"),
			},
		},
	);

	// C7-N03 — missing / extra / duplicate / malformed producer row (independent
	// variants), all still exit 0 with a stale green comparator.
	record("C7-N03a", "producer missing one registered row", "producer-rows-invalid", {
		...receipt,
		producer: { exit: 0, rows: producerLines.filter((l) => !l.startsWith("C07|")).join("\n") },
	});
	record("C7-N03b", "producer extra unbound row", "producer-rows-invalid", {
		...receipt,
		producer: { exit: 0, rows: `${receipt.producer.rows.trimEnd()}\nC99|0|0|0|0|0|false` },
	});
	record("C7-N03c", "producer duplicate row", "producer-rows-invalid", {
		...receipt,
		producer: { exit: 0, rows: `${receipt.producer.rows.trimEnd()}\n${producerLines[0]}` },
	});
	record("C7-N03d", "producer malformed row", "producer-rows-invalid", {
		...receipt,
		producer: {
			exit: 0,
			rows: producerLines.map((l) => (l.startsWith("C05|") ? "C05|0|0" : l)).join("\n"),
		},
	});

	// C7-N04 — same-length corrupted RECEIVED value, all boundaries nonempty.
	record("C7-N04", "same-length corrupted receiver metricCoverage value", "boundary-value-mismatch", {
		...receipt,
		boundary: {
			...receipt.boundary,
			receiver: receipt.boundary.receiver
				? {
						...receipt.boundary.receiver,
						metricCoverage: "x".repeat(receipt.boundary.receiver.metricCoverage.length),
					}
				: null,
		},
	});

	// C7-N05 — changed handoff identity (same-length digest corruption) with the
	// receiver otherwise valid.
	record("C7-N05", "changed handoff versionDigest (same length), receiver otherwise valid", "boundary-identity-mismatch", {
		...receipt,
		boundary: {
			...receipt.boundary,
			handoff: receipt.boundary.handoff
				? {
						...receipt.boundary.handoff,
						versionDigest: "0".repeat(receipt.boundary.handoff.versionDigest.length),
					}
				: null,
		},
	});

	// C7-N06 — the connected boundary witness is NOT actually exercised (the
	// receiver leg disconnected), despite plausible-looking remaining output.
	// This models a substituted JSON receipt with no real downstream reception.
	record("C7-N06", "connected receiver leg disconnected (no real downstream reception)", "boundary-receiver-missing", {
		...receipt,
		boundary: { ...receipt.boundary, receiver: null },
	});

	// N09 — dropped loss flag / false complete / dropped surviving metric.
	// The comparator compares against the REAL production rows, so a dropped
	// loss fact or a dropped surviving metric cannot pass on a value-free claim.
	record(
		"N09a",
		"drop loss flag on V04 (claim OBSERVED_COMPLETE instead of LOWER_BOUND/SUBMISSION_DIGEST_LOSS)",
		"comparator-mismatch",
		withRows(
			receipt,
			lines
				.map((l) =>
					l.startsWith("V04|")
						? "V04|false|false|true|direct/discovery/EXACT/OBSERVED_COMPLETE;direct/invocation/EXACT/OBSERVED_COMPLETE;direct/load/EXACT/OBSERVED_COMPLETE;direct/submitted-exposure/EXACT/OBSERVED_COMPLETE"
						: l,
				)
				.join("\n"),
		),
	);
	record(
		"N09b",
		"drop a surviving metric (V01) and claim an empty row set",
		"comparator-mismatch",
		withRows(receipt, lines.map((l) => (l.startsWith("V01|") ? "V01|true|true|true|" : l)).join("\n")),
	);

	// N10 — deliberately blocked / NEVER-RESOLVING observer, and the observer
	// incorrectly made a completion dependency (negative qualification only).
	// The EXECUTED paired non-interference witness (E10) is the discriminator:
	//   - an added HOLD (missing publication) or a CHANGED completion shows up
	//     as a witness FAILURE, which rejects;
	//   - a witness that did NOT execute cannot pass on a value-free claim;
	//   - a nonzero witness process exit rejects independently of counts.
	record("N10a", "non-interference witness exit 1 with green counts", "noninterference-witness-exit-nonzero", {
		...receipt,
		nonInterference: { ...receipt.nonInterference, exit: 1 },
	});
	record("N10b", "witness did not execute (0 passed)", "noninterference-witness-not-executed", {
		...receipt,
		nonInterference: { exit: 0, passed: 0, failed: 0 },
	});
	record(
		"N10c",
		"observer made a completion dependency (added HOLD / changed completion => witness failure)",
		"noninterference-witness-failed",
		{
			...receipt,
			nonInterference: {
				exit: 0,
				passed: Math.max(1, receipt.nonInterference.passed - 1),
				failed: receipt.nonInterference.failed + 1,
			},
		},
	);

	return out;
}

const git = (args: readonly string[]): string => {
	const r = spawnSync("git", [...args], { cwd: REPO, encoding: "utf8" });
	return r.status === 0 ? (r.stdout ?? "").trim() : "";
};
const toolVersion = (bin: string, args: readonly string[]): string => {
	const r = spawnSync(bin, [...args], { encoding: "utf8" });
	return r.status === 0 ? (r.stdout ?? "").trim() : "";
};

/** Roster digest: the FROZEN registered case keys, in roster order. */
export const rosterSha256 = (roster: readonly string[]): string => sha256(roster.join("|"));

/** INDEPENDENTLY recompute the expected identity from the actual subject. */
export function expectedIdentity(oracleArtifactPath: string): GateExpected {
	const subject: SubjectIdentity = {
		head: git(["rev-parse", "HEAD"]),
		tree: git(["rev-parse", "HEAD^{tree}"]),
		modelSha256: sha256File(MODEL),
		harnessSha256: sha256File(HARNESS),
		runnerSha256: sha256File(RUNNER),
		rosterSha256: rosterSha256(REGISTERED_CASES),
		oracleArtifactSha256: sha256File(oracleArtifactPath),
		dafnyVersion: toolVersion(DAFNY, ["--version"]),
		bunVersion: toolVersion(BUN, ["--version"]),
	};
	return { subject, roster: REGISTERED_CASES };
}

/**
 * The FAIL-CLOSED admission predicate.
 *
 * A receipt is admitted ONLY when EVERY condition holds. Each condition names
 * the exact defective predicate it rejects, so a negative control can assert
 * rejection at its INTENDED predicate (never a broken import, parse crash or
 * unrelated timeout).
 */
export function admit(receipt: GateReceipt, expected: GateExpected): AdmissionResult {
	const c: string[] = [];
	const s = receipt.subject;
	const e = expected.subject;

	// N05 — subject binding: a WRONG/STALE subject rejects even on equal rows.
	if (s.head !== e.head) c.push("subject-head-mismatch");
	if (s.tree !== e.tree) c.push("subject-tree-mismatch");

	// N06 — artifact + tool/runtime identity binding (digest deviation rejects).
	if (s.modelSha256 !== e.modelSha256) c.push("model-digest-mismatch");
	if (s.harnessSha256 !== e.harnessSha256) c.push("harness-digest-mismatch");
	if (s.runnerSha256 !== e.runnerSha256) c.push("runner-digest-mismatch");
	if (s.rosterSha256 !== e.rosterSha256) c.push("roster-digest-mismatch");
	if (s.oracleArtifactSha256 !== e.oracleArtifactSha256) c.push("oracle-artifact-digest-mismatch");
	if (s.dafnyVersion !== e.dafnyVersion) c.push("dafny-version-mismatch");
	if (s.bunVersion !== e.bunVersion) c.push("bun-version-mismatch");

	// verify — proof-bearing, zero errors.
	if (receipt.verify.exit !== 0) c.push("verify-exit-nonzero");
	if (receipt.verify.errors !== 0) c.push("verify-errors-nonzero");
	if (receipt.verify.verified <= 0) c.push("verify-no-proofs");

	// N03 — nonzero audit exit rejects independent of counts.
	if (receipt.audit.exit !== 0) c.push("audit-exit-nonzero");
	// N04 — missing/unparseable audit result or nonzero findings rejects.
	if (!Number.isFinite(receipt.audit.findings) || receipt.audit.findings < 0) c.push("audit-findings-missing");
	else if (receipt.audit.findings !== 0) c.push("audit-findings-nonzero");

	// translate — the oracle artifact was produced.
	if (receipt.translate.exit !== 0) c.push("translate-exit-nonzero");

	// N01 — nonzero oracle execution rejects even with valid-looking rows.
	if (receipt.oracle.exit !== 0) c.push("oracle-exit-nonzero");
	// N02 — nonzero production producer/receiver execution rejects.
	if (receipt.producer.exit !== 0) c.push("producer-exit-nonzero");

	// N07 — exact fixed roster, grammar, multiplicity and field comparison.
	const parsed = parseOracleRows(receipt.oracle.rows, expected.roster);
	if (!parsed.ok) c.push("roster-rows-invalid");

	// ACT-CLINEMM-MPS-04-C7 (W1.2 #1): CONSUME the ACTUAL raw producer subprocess
	// output. Parse it against the frozen roster and compare the normalized typed
	// fields per key to the actual oracle rows. A stale green `comparator` flag or
	// a value-only count can never substitute for the consumed producer bytes.
	const parsedProducer = parseOracleRows(receipt.producer.rows, expected.roster);
	if (!parsedProducer.ok) c.push("producer-rows-invalid");
	if (parsed.ok && parsedProducer.ok) {
		const producerMismatches = compareProducerToOracle(parsed.rows, parsedProducer.rows);
		if (producerMismatches.length > 0) c.push("producer-oracle-mismatch");
	}

	// The production comparison (real seams) must be green and complete.
	if (!receipt.comparator.ok) c.push("comparator-not-green");
	if (receipt.comparator.mismatches !== 0) c.push("comparator-mismatch");
	if (receipt.comparator.compared !== expected.roster.length) c.push("comparator-roster-count-mismatch");

	// N08 + C7 (W1.2 #2) — the CONNECTED boundary trace must be PRESENT and
	// CORRELATED: identity (task/session + full version digest) and the produced
	// metric values (incl. honest unknown reasons) must agree across the
	// producer / handoff / receiver legs. Presence alone is never enough.
	const bp = receipt.boundary.producer;
	const bh = receipt.boundary.handoff;
	const br = receipt.boundary.receiver;
	if (bp === null || bp.scopeId.length === 0 || bp.versionDigest.length === 0 || bp.metricCoverage.length === 0)
		c.push("boundary-producer-missing");
	if (bh === null || bh.scopeId.length === 0 || bh.versionDigest.length === 0 || bh.metricCoverage.length === 0)
		c.push("boundary-handoff-missing");
	if (br === null || br.scopeId.length === 0 || br.versionDigest.length === 0 || br.metricCoverage.length === 0)
		c.push("boundary-receiver-missing");
	if (bp !== null && bh !== null && br !== null) {
		if (bp.scopeId !== bh.scopeId || bh.scopeId !== br.scopeId) c.push("boundary-identity-mismatch");
		if (bp.versionDigest !== bh.versionDigest || bh.versionDigest !== br.versionDigest)
			c.push("boundary-identity-mismatch");
		if (bp.metricCoverage !== bh.metricCoverage || bh.metricCoverage !== br.metricCoverage)
			c.push("boundary-value-mismatch");
	}

	// N10 — the EXECUTED paired non-interference witness must have run green:
	// a blocked/never-settling observer may never add a hold, remove the
	// publication or change the completion.
	if (receipt.nonInterference.exit !== 0) c.push("noninterference-witness-exit-nonzero");
	if (!(receipt.nonInterference.passed > 0)) c.push("noninterference-witness-not-executed");
	if (receipt.nonInterference.failed > 0) c.push("noninterference-witness-failed");

	return { admitted: c.length === 0, conditions: c };
}

// ---------------------------------------------------------------------------
// MAIN — run the positive baseline AND the N01–N09 admission controls.
// ---------------------------------------------------------------------------
function main(): number {
	const argv = process.argv.slice(2);
	const receiptArg = argv.indexOf("--receipt");
	const receiptPath = receiptArg >= 0 ? argv[receiptArg + 1] : undefined;

	const { receipt, oraclePath } = buildReceipt();
	const expected = expectedIdentity(oraclePath);
	const baseline = admit(receipt, expected);
	const controls = runControls(receipt, expected);

	console.log(`SUBJECT_HEAD=${receipt.subject.head}`);
	console.log(`SUBJECT_TREE=${receipt.subject.tree}`);
	console.log(`MODEL_SHA256=${receipt.subject.modelSha256}`);
	console.log(`HARNESS_SHA256=${receipt.subject.harnessSha256}`);
	console.log(`RUNNER_SHA256=${receipt.subject.runnerSha256}`);
	console.log(`ROSTER_SHA256=${receipt.subject.rosterSha256}`);
	console.log(`ORACLE_ARTIFACT_SHA256=${receipt.subject.oracleArtifactSha256}`);
	console.log(`DAFNY=${receipt.subject.dafnyVersion} BUN=${receipt.subject.bunVersion}`);
	console.log(
		`VERIFY exit=${String(receipt.verify.exit)} verified=${receipt.verify.verified} errors=${receipt.verify.errors}`,
	);
	console.log(`AUDIT exit=${String(receipt.audit.exit)} findings=${receipt.audit.findings}`);
	console.log(
		`ORACLE exit=${String(receipt.oracle.exit)} rows=${receipt.oracle.rows.split("\n").filter((l) => l.length > 0).length}`,
	);
	console.log(`PRODUCER exit=${String(receipt.producer.exit)}`);
	console.log(
		`COMPARATOR ok=${receipt.comparator.ok} compared=${receipt.comparator.compared} mismatches=${receipt.comparator.mismatches}`,
	);
	console.log(
		`BOUNDARY producer=${receipt.boundary.producer ? "present" : "MISSING"} handoff=${receipt.boundary.handoff ? "present" : "MISSING"} receiver=${receipt.boundary.receiver ? "present" : "MISSING"} scope=${receipt.boundary.producer?.scopeId ?? ""} digest=${receipt.boundary.producer?.versionDigest ?? ""}`,
	);
	console.log(
		`NON_INTERFERENCE exit=${String(receipt.nonInterference.exit)} passed=${receipt.nonInterference.passed} failed=${receipt.nonInterference.failed}`,
	);
	console.log(`BASELINE_ADMITTED=${baseline.admitted} conditions=${baseline.conditions.join(",") || "none"}`);

	let controlsPassed = 0;
	for (const c of controls) {
		console.log(
			`CONTROL ${c.id} intended=${c.intended} actual=[${c.actual.join(",")}] rejectedAtIntended=${c.rejectedAtIntended} fault=${c.fault}`,
		);
		if (c.rejectedAtIntended) controlsPassed += 1;
	}
	console.log(`CONTROLS passed=${controlsPassed}/${controls.length}`);

	const pass = baseline.admitted && controlsPassed === controls.length;
	console.log(`ADMISSION_GATE=${pass ? "PASS" : "FAIL"}`);

	if (receiptPath) {
		writeFileSync(
			receiptPath,
			JSON.stringify(
				{
					gate: "mps04c6.admission-gate",
					subject: receipt.subject,
					raw: {
						verify: receipt.verify,
						audit: receipt.audit,
						translate: receipt.translate,
						oracle: {
							exit: receipt.oracle.exit,
							// ACT-CLINEMM-MPS-04-C7 (W1.2 #3): retain the RAW oracle
							// row bytes + digest so admission can be independently
							// replayed. rowCount alone is never sufficient.
							rows: receipt.oracle.rows,
							rowCount: receipt.oracle.rows.split("\n").filter((l) => l.length > 0).length,
							rowsSha256: sha256(receipt.oracle.rows),
						},
						producer: receipt.producer,
						comparator: receipt.comparator,
						boundary: receipt.boundary,
						nonInterference: receipt.nonInterference,
					},
					baseline,
					controls,
					pass,
				},
				null,
				2,
			) + "\n",
			"utf8",
		);
	}
	return pass ? 0 : 1;
}

if (import.meta.main) {
	process.exitCode = main();
}
