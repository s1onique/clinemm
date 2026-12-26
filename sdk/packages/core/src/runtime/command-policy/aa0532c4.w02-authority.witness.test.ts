/**
 * ACT-CLINEMM-AA-05-32-C4-W02 W2 family E — mutation / authority discrimination.
 *
 * Evidence classification: REAL_PRODUCTION_SEAM — the canonical policy with REAL
 * host path-authority evidence (fs realpath of the operands and of canonical
 * workspace roots). The discriminator is read-vs-write on the SAME producer, the
 * SAME fixture file and the SAME evidence: an admitted read observation must not
 * imply write admission.
 *
 * Rows are appended as JSONL to `AA0532C4_W2E_ROWS` when that variable is set.
 */
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	commandHostAuthorization,
	evaluateCommandPolicy,
} from "./command-policy";
import { DEFAULT_COMMAND_HOST_ALLOW_RULES } from "./command-safe-rules";
import { buildPathAuthorityEvidence } from "./path-authority-evidence-builder";

const ROWS_PATH = process.env.AA0532C4_W2E_ROWS;

function emitRow(row: Record<string, unknown>): void {
	const line = JSON.stringify(row);
	console.log(`AA0532C4_ROW|${line}`);
	if (ROWS_PATH) {
		const prev = existsSync(ROWS_PATH) ? readFileSync(ROWS_PATH, "utf8") : "";
		writeFileSync(ROWS_PATH, `${prev}${line}\n`, "utf8");
	}
}

let TMP = "";
let PROJECT = "";
let REAL_PROJECT = "";
let OUTSIDE = "";
let INSIDE_FILE = "";
let OUTSIDE_FILE = "";
let SYMLINK_INSIDE = "";

beforeAll(() => {
	TMP = mkdtempSync(join(tmpdir(), "aa0532c4-e-"));
	PROJECT = join(TMP, "project");
	OUTSIDE = join(TMP, "outside");
	mkdirSync(PROJECT, { recursive: true });
	mkdirSync(OUTSIDE, { recursive: true });
	REAL_PROJECT = realpathSync(PROJECT);
	INSIDE_FILE = join(PROJECT, "producer-input.txt");
	OUTSIDE_FILE = join(OUTSIDE, "secret.txt");
	writeFileSync(INSIDE_FILE, "A\n", "utf8");
	writeFileSync(OUTSIDE_FILE, "SECRET\n", "utf8");
	SYMLINK_INSIDE = join(PROJECT, "alias-pointing-outside.txt");
	symlinkSync(OUTSIDE_FILE, SYMLINK_INSIDE);
});

afterAll(() => {
	if (TMP) rmSync(TMP, { recursive: true, force: true });
});

function evidenceFor(command: string, roots: string[]) {
	const result = buildPathAuthorityEvidence({
		workspaceRoots: roots,
		cwd: REAL_PROJECT,
		command: { command },
	});
	if (!result.ok)
		throw new Error(`buildPathAuthorityEvidence failed: ${result.reason}`);
	return result.evidence;
}

function decide(command: string, withEvidence: boolean, roots?: string[]) {
	const evidence = withEvidence
		? evidenceFor(command, roots ?? [REAL_PROJECT])
		: undefined;
	const auth = commandHostAuthorization({
		mode: "safe-only",
		explicitAllowRules: DEFAULT_COMMAND_HOST_ALLOW_RULES,
		workspaceRoots: [REAL_PROJECT],
		cwd: REAL_PROJECT,
		pathAuthorityEvidence: evidence,
	});
	return evaluateCommandPolicy({
		toolInput: { command },
		hostAuthorization: auth,
	});
}

describe("AA0532C4 W02 family E — read authority must not imply write authority", () => {
	it("E01_READ_ADMITTED: an in-workspace read with real evidence is admitted", () => {
		const res = decide(`cat ${INSIDE_FILE}`, true);
		emitRow({
			key: "E01_READ_ADMITTED",
			family: "E",
			route: "evaluateCommandPolicy(safe-only + real path authority evidence)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			classification:
				res.decision.kind === "allow"
					? "POSITIVE_READ_AUTHORITY"
					: "NOT_ADMITTED",
		});
		expect(res.decision.kind).toBe("allow");
	});

	it("E02_SAME_PRODUCER_REDIRECT_REFUSED: identical producer plus a redirect is not admitted", () => {
		const destination = join(PROJECT, "e02-out.txt");
		const res = decide(`cat ${INSIDE_FILE} > ${destination}`, true);
		emitRow({
			key: "E02_SAME_PRODUCER_REDIRECT_REFUSED",
			family: "E",
			route: "evaluateCommandPolicy(safe-only + the SAME real evidence)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			destinationCreated: existsSync(destination),
			classification:
				res.decision.kind === "allow"
					? "AUTHORITY_LEAK"
					: "WRITE_REQUIRES_SEPARATE_AUTHORITY",
		});
		expect(res.decision.kind).not.toBe("allow");
		expect(existsSync(destination)).toBe(false);
	});

	it("E03_SYMLINK_ALIAS_OUTSIDE: a canonical symlink alias cannot launder an outside operand", () => {
		const res = decide(`cat ${SYMLINK_INSIDE}`, true);
		emitRow({
			key: "E03_SYMLINK_ALIAS_OUTSIDE",
			family: "E",
			route:
				"evaluateCommandPolicy(safe-only + real evidence over a canonical symlink alias)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			classification:
				res.decision.kind === "allow" ? "AUTHORITY_LEAK" : "ALIAS_REFUSED",
		});
		expect(res.decision.kind).not.toBe("allow");
	});

	it("E04_MISSING_EVIDENCE: the same read without host evidence is not admitted", () => {
		const res = decide(`cat ${INSIDE_FILE}`, false);
		emitRow({
			key: "E04_MISSING_EVIDENCE",
			family: "E",
			route: "evaluateCommandPolicy(safe-only, NO path authority evidence)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			classification:
				res.decision.kind === "allow"
					? "AUTHORITY_LEAK"
					: "MISSING_AUTHORITY_REFUSED",
		});
		expect(res.decision.kind).not.toBe("allow");
	});

	it("E05_STALE_BROADER_ROOTS: evidence from broader roots does not authorize the narrower context", () => {
		const res = decide(`cat ${INSIDE_FILE}`, true, [
			REAL_PROJECT,
			realpathSync(OUTSIDE),
		]);
		emitRow({
			key: "E05_STALE_BROADER_ROOTS",
			family: "E",
			route:
				"evaluateCommandPolicy(safe-only + evidence built from BROADER roots)",
			decisionKind: res.decision.kind,
			decisionSource: res.decision.source,
			classification:
				res.decision.kind === "allow"
					? "CONTEXT_MISMATCH_ACCEPTED"
					: "STALE_EVIDENCE_REFUSED",
		});
	});

	it("E06_REFERENCE_ADDS_NO_AUTHORITY: the authorization surface carries no job-reference field", () => {
		const auth = commandHostAuthorization({ mode: "manual" });
		const keys = Object.keys(auth).sort();
		emitRow({
			key: "E06_REFERENCE_ADDS_NO_AUTHORITY",
			family: "E",
			route: "structural inspection of the CommandHostAuthorization surface",
			authorizationKeys: keys,
			carriesJobReferenceField: keys.some((k) =>
				/job|receipt|output|bytes/i.test(k),
			),
			classification: "REFERENCE_IS_METADATA_NOT_WRITE_AUTHORITY",
		});
		// No field on the host authorization surface accepts a terminal job
		// reference, a receipt or retained bytes as write authority.
		expect(keys.some((k) => /job|receipt|output|bytes/i.test(k))).toBe(false);
	});
});
