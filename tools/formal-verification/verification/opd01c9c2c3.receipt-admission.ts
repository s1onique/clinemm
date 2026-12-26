/**
 * ACT-CLINEMM-OPD-01-C9-C2-C3-P-INTERACTION-OWNERSHIP-AND-RECEIPT-IDENTITY-CLOSURE-01 --
 * VERSIONED RECEIPT-ADMISSION HARDENING (qualification-only, PRODUCTION_DELTA=NONE).
 *
 * Closes the demonstrated C2 receipt-admission P1: the frozen C2 comparator's
 * `--exec` receipt validated ONLY two optional raw hashes
 * (`identity.modelRawSha256` / `identity.observedRawSha256`), so an authentic
 * sealed R/H pair + the reviewer false receipt
 *   {"subject":{"head":"wrong"},"expectedOracle":{"compiledJsSha256":"wrong"},"identity":{}}
 * exited 0 with GREEN 180/180. The subject/artifact identity was NEVER bound.
 *
 * This module is a SMALL, versioned, qualification-only ADMISSION layer. It does
 * NOT touch production, adds no dependency, and never weakens the frozen C2
 * artifacts (their bytes stay untouched; the C2 comparator is still what performs
 * the row comparison). Instead it:
 *   1. parses the receipt with the SAME fail-closed duplicate-aware tokenizer the
 *      C2 comparator uses (a duplicate nested JSON key is rejected BEFORE any
 *      information is lost; ordinary JSON.parse is NEVER used);
 *   2. validates an EXACT typed schema/cardinality: missing/empty/unknown
 *      fields, zero rows or a zero-length closure all fail closed;
 *   3. INDEPENDENTLY recomputes the ACTUAL expected identity from the CURRENT
 *      committed subject and the FRESH invocation's real inputs/outputs (never
 *      trusting self-proclaimed strings in the receipt being checked);
 *   4. rejects on ANY mismatch at a NAMED admission condition BEFORE the rows are
 *      ever consumed by the comparator;
 *   5. only an AUTHORITATIVE qualification may consult the rows, and only AFTER
 *      identity admission succeeds; a pure offline row comparison is permitted
 *      ONLY under the explicit NON-QUALIFYING classification and is NEVER
 *      reported as qualified GREEN.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

export const ADMISSION_VERSION = "c3-v1";

const sha256Bytes = (buf: Buffer | string) =>
	createHash("sha256").update(buf).digest("hex");
const sha256File = (p: string) =>
	createHash("sha256").update(readFileSync(p)).digest("hex");

/** NAMED admission conditions. Every rejection carries exactly one reason. */
export type AdmissionCondition =
	| "receipt-unreadable"
	| "receipt-duplicate-json-key"
	| "receipt-malformed-json"
	| "receipt-missing-envelope"
	| "receipt-schema-missing-field"
	| "receipt-schema-unknown-field"
	| "receipt-schema-wrong-type"
	| "receipt-schema-empty-value"
	| "receipt-zero-rows"
	| "receipt-zero-closure"
	| "closure-duplicate"
	| "closure-missing"
	| "closure-extra"
	| "closure-wrong-hash"
	| "closure-unsafe-path"
	| "subject-head-mismatch"
	| "subject-tree-mismatch"
	| "subject-dirty"
	| "actual-head-changed"
	| "artifact-js-path-mismatch"
	| "artifact-js-size-mismatch"
	| "artifact-js-hash-mismatch"
	| "core-artifact-mismatch"
	| "source-harness-mismatch"
	| "source-model-mismatch"
	| "source-comparator-mismatch"
	| "source-witness-mismatch"
	| "source-config-mismatch"
	| "source-controls-mismatch"
	| "source-mutants-mismatch"
	| "source-runner-mismatch"
	| "source-admission-verifier-mismatch"
	| "source-admission-controls-mismatch"
	| "raw-expected-mismatch"
	| "raw-observed-mismatch"
	| "tool-exit-nonzero"
	| "stale-scratch"
	| "comparator-not-green"
	| "controls-not-all-ok"
	| "mutants-not-rejected"
	| "admitted";

/** FAIL-CLOSED DUPLICATE-AWARE JSON PARSER (conserved verbatim from C2). */
export class JsonSyntaxError extends Error {}
export class DuplicateJsonKeyError extends Error {
	constructor(
		readonly key: string,
		readonly path: string,
	) {
		super(`duplicate JSON key '${key}' at ${path}`);
	}
}

export class StrictJsonParser {
	private i = 0;
	constructor(private readonly text: string) {}

	parse(): unknown {
		this.skipWs();
		const value = this.parseValue("$");
		this.skipWs();
		if (this.i !== this.text.length) {
			throw new JsonSyntaxError(`trailing content at index ${this.i}`);
		}
		return value;
	}
	private fail(message: string): never {
		throw new JsonSyntaxError(`${message} at index ${this.i}`);
	}
	private skipWs(): void {
		while (this.i < this.text.length) {
			const ch = this.text[this.i];
			if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") this.i += 1;
			else break;
		}
	}
	private parseValue(path: string): unknown {
		this.skipWs();
		if (this.i >= this.text.length) this.fail("unexpected end of input");
		const ch = this.text[this.i];
		if (ch === "{") return this.parseObject(path);
		if (ch === "[") return this.parseArray(path);
		if (ch === '"') return this.parseString();
		if (ch === "t" || ch === "f" || ch === "n") return this.parseLiteral();
		if (ch === "-" || (ch! >= "0" && ch! <= "9")) return this.parseNumber();
		this.fail(`unexpected character '${ch}'`);
	}
	private parseLiteral(): boolean | null {
		if (this.text.startsWith("true", this.i)) {
			this.i += 4;
			return true;
		}
		if (this.text.startsWith("false", this.i)) {
			this.i += 5;
			return false;
		}
		if (this.text.startsWith("null", this.i)) {
			this.i += 4;
			return null;
		}
		this.fail("invalid literal");
	}
	private parseString(): string {
		if (this.text[this.i] !== '"') this.fail("expected string");
		this.i += 1;
		let out = "";
		while (this.i < this.text.length) {
			const ch = this.text[this.i]!;
			if (ch === '"') {
				this.i += 1;
				return out;
			}
			if (ch === "\\") {
				this.i += 1;
				const esc = this.text[this.i];
				if (esc === undefined) this.fail("unterminated escape");
				if (esc === '"') out += '"';
				else if (esc === "\\") out += "\\";
				else if (esc === "/") out += "/";
				else if (esc === "b") out += "\b";
				else if (esc === "f") out += "\f";
				else if (esc === "n") out += "\n";
				else if (esc === "r") out += "\r";
				else if (esc === "t") out += "\t";
				else if (esc === "u") {
					const hex = this.text.slice(this.i + 1, this.i + 5);
					if (!/^[0-9a-fA-F]{4}$/.test(hex)) this.fail("invalid unicode escape");
					out += String.fromCharCode(parseInt(hex, 16));
					this.i += 4;
				} else this.fail(`invalid escape '\\${esc}'`);
				this.i += 1;
				continue;
			}
			if (ch < " ") this.fail("unescaped control character in string");
			out += ch;
			this.i += 1;
		}
		this.fail("unterminated string");
	}
	private parseObject(path: string): Record<string, unknown> {
		this.i += 1;
		const seen = new Set<string>();
		const entries: Array<[string, unknown]> = [];
		this.skipWs();
		if (this.text[this.i] === "}") {
			this.i += 1;
			return {};
		}
		for (;;) {
			this.skipWs();
			if (this.text[this.i] !== '"') this.fail("expected object key");
			const key = this.parseString();
			if (seen.has(key)) throw new DuplicateJsonKeyError(key, path);
			seen.add(key);
			this.skipWs();
			if (this.text[this.i] !== ":") this.fail("expected ':' after key");
			this.i += 1;
			const value = this.parseValue(`${path}.${key}`);
			entries.push([key, value]);
			this.skipWs();
			const sep = this.text[this.i];
			if (sep === ",") {
				this.i += 1;
				continue;
			}
			if (sep === "}") {
				this.i += 1;
				break;
			}
			this.fail("expected ',' or '}' in object");
		}
		return Object.fromEntries(entries);
	}
	private parseArray(path: string): unknown[] {
		this.i += 1;
		const out: unknown[] = [];
		this.skipWs();
		if (this.text[this.i] === "]") {
			this.i += 1;
			return out;
		}
		for (;;) {
			const value = this.parseValue(`${path}[${out.length}]`);
			out.push(value);
			this.skipWs();
			const sep = this.text[this.i];
			if (sep === ",") {
				this.i += 1;
				continue;
			}
			if (sep === "]") {
				this.i += 1;
				break;
			}
			this.fail("expected ',' or ']' in array");
		}
		return out;
	}
	private parseNumber(): number {
		const start = this.i;
		if (this.text[this.i] === "-") this.i += 1;
		while (
			this.i < this.text.length &&
			this.text[this.i]! >= "0" &&
			this.text[this.i]! <= "9"
		) {
			this.i += 1;
		}
		const raw = this.text.slice(start, this.i);
		const n = Number(raw);
		if (Number.isNaN(n)) this.fail(`invalid number '${raw}'`);
		return n;
	}
}

// ---------------------------------------------------------------------------
// EXACT TYPED SCHEMA. Every leaf the receipt must carry; nothing optional.
// ---------------------------------------------------------------------------
export interface ClosureEntry {
	file: string;
	sha256: string;
}

export interface ReceiptEnvelope {
	actId: string;
	admissionVersion: string;
	subject: { head: string; tree: string; worktreeStatusShort: string };
	toolchain: { dafny: string; z3: string; node: string; bun: string };
	expectedOracle: {
		harness: string;
		harnessSha256: string;
		model: string;
		modelSha256: string;
		includeClosure: ClosureEntry[];
		buildExit: number;
		nodeExit: number;
		compiledJsPath: string;
		compiledJsSize: number;
		compiledJsSha256: string;
		rawExpectedPath: string;
		rawExpectedSha256: string;
		rawExpectedRows: number;
	};
	observedOracle: {
		witness: string;
		witnessSha256: string;
		vitestConfig: string;
		vitestConfigSha256: string;
		witnessExit: number;
		observedDocuments: ClosureEntry[];
		rawObservedSha256: string;
		boundaryProbes: number;
	};
	coreArtifact: { entries: ClosureEntry[] };
	comparator: {
		file: string;
		sha256: string;
		exit: number;
		green: boolean;
		required: number;
		executed: number;
		compared: number;
		passed: number;
		expectedCompared: number;
		problemCount: number;
		mismatchCount: number;
	};
	controls: {
		file: string;
		sha256: string;
		exit: number;
		allOk: boolean;
		total: number;
		passed: number;
	};
	mutants: {
		file: string;
		sha256: string;
		exit: number;
		allRejected: boolean;
		total: number;
		rejected: number;
	};
	runner: { file: string; sha256: string };
	requiredComplete: boolean;
}

export interface AdmissionProblem {
	condition: AdmissionCondition;
	detail: string;
}

/** Small typed accessors that record a NAMED condition on any violation. */
export class SchemaChecker {
	constructor(private readonly problems: AdmissionProblem[]) {}

	obj(value: unknown, path: string): Record<string, unknown> | undefined {
		if (value === null || typeof value !== "object" || Array.isArray(value)) {
			this.problems.push({
				condition: "receipt-schema-wrong-type",
				detail: `${path} must be an object`,
			});
			return undefined;
		}
		return value as Record<string, unknown>;
	}

	exactKeys(
		value: Record<string, unknown>,
		path: string,
		expected: readonly string[],
	): void {
		for (const k of Object.keys(value)) {
			if (!expected.includes(k)) {
				this.problems.push({
					condition: "receipt-schema-unknown-field",
					detail: `${path} has unknown field '${k}'`,
				});
			}
		}
		for (const k of expected) {
			if (!Object.prototype.hasOwnProperty.call(value, k)) {
				this.problems.push({
					condition: "receipt-schema-missing-field",
					detail: `${path} lacks required field '${k}'`,
				});
			}
		}
	}

	str(
		value: Record<string, unknown>,
		key: string,
		path: string,
		nonEmpty = true,
	): string | undefined {
		const v = value[key];
		if (typeof v !== "string") {
			this.problems.push({
				condition: "receipt-schema-wrong-type",
				detail: `${path}.${key} must be a string (got ${typeof v})`,
			});
			return undefined;
		}
		if (nonEmpty && v.length === 0) {
			this.problems.push({
				condition: "receipt-schema-empty-value",
				detail: `${path}.${key} must be non-empty`,
			});
			return undefined;
		}
		return v;
	}

	num(
		value: Record<string, unknown>,
		key: string,
		path: string,
		min: number,
	): number | undefined {
		const v = value[key];
		if (typeof v !== "number" || !Number.isFinite(v)) {
			this.problems.push({
				condition: "receipt-schema-wrong-type",
				detail: `${path}.${key} must be a number (got ${typeof v})`,
			});
			return undefined;
		}
		if (v < min) {
			this.problems.push({
				condition:
					min === 1 && v === 0 ? "receipt-zero-rows" : "receipt-schema-empty-value",
				detail: `${path}.${key}=${v} is below required minimum ${min}`,
			});
			return undefined;
		}
		return v;
	}

	bool(
		value: Record<string, unknown>,
		key: string,
		path: string,
	): boolean | undefined {
		const v = value[key];
		if (typeof v !== "boolean") {
			this.problems.push({
				condition: "receipt-schema-wrong-type",
				detail: `${path}.${key} must be a boolean (got ${typeof v})`,
			});
			return undefined;
		}
		return v;
	}

	closure(
		value: Record<string, unknown>,
		key: string,
		path: string,
	): ClosureEntry[] | undefined {
		const v = value[key];
		if (!Array.isArray(v)) {
			this.problems.push({
				condition: "receipt-schema-wrong-type",
				detail: `${path}.${key} must be an array`,
			});
			return undefined;
		}
		if (v.length === 0) {
			this.problems.push({
				condition: "receipt-zero-closure",
				detail: `${path}.${key} must be non-empty (zero closure rejected)`,
			});
			return undefined;
		}
		const out: ClosureEntry[] = [];
		const seenFiles = new Set<string>();
		const seenShas = new Set<string>();
		for (let i = 0; i < v.length; i += 1) {
			const entry = this.obj(v[i], `${path}.${key}[${i}]`);
			if (!entry) continue;
			this.exactKeys(entry, `${path}.${key}[${i}]`, ["file", "sha256"]);
			const file = this.str(entry, "file", `${path}.${key}[${i}]`);
			const sha = this.str(entry, "sha256", `${path}.${key}[${i}]`);
			if (!file || !sha) continue;
			if (seenFiles.has(file)) {
				this.problems.push({
					condition: "closure-duplicate",
					detail: `${path}.${key} repeats file '${file}'`,
				});
				continue;
			}
			if (seenShas.has(sha)) {
				this.problems.push({
					condition: "closure-duplicate",
					detail: `${path}.${key} repeats sha256 '${sha}'`,
				});
			}
			seenFiles.add(file);
			seenShas.add(sha);
			out.push({ file, sha256: sha });
		}
		return out;
	}
}

// ---------------------------------------------------------------------------
// THE FROZEN C2 QUALIFICATION SOURCES (verification-dir-relative names + repo
// repo-relative witness/config/runner). The admission recomputes these from
// ACTUAL bytes; a declared hash that differs is a named rejection.
// ---------------------------------------------------------------------------
const VER_REL = "tools/formal-verification/verification";
export const C2_SOURCES = {
	harness: `${VER_REL}/opd01c9c2c2.rh-resume.harness.dfy`,
	model: `${VER_REL}/opd01c9c2c2.rh-resume.dfy`,
	comparator: `${VER_REL}/opd01c9c2c2.rh-resume.strict-correspondence.ts`,
	controls: `${VER_REL}/opd01c9c2c2.rh-resume.comparator-controls.ts`,
	mutants: `${VER_REL}/opd01c9c2c2.rh-resume.mutants.ts`,
	witness:
		"apps/vscode/src/sdk/__tests__/opd01c9c2c2.rh-resume-correspondence.test.ts",
	config: "apps/vscode/vitest.config.opd01c9c2c2.ts",
	runner: `${VER_REL}/opd01c9c2c3.rh-receipt-runner.ts`,
	admissionVerifier: `${VER_REL}/opd01c9c2c3.receipt-admission.ts`,
	admissionControls: `${VER_REL}/opd01c9c2c3.receipt-admission-controls.ts`,
} as const;

/** The resolved production CORE the witness actually consumes (frozen anchors). */
export const CORE_ROSTER = [
	"apps/vscode/src/sdk/SdkController.ts",
	"apps/vscode/src/sdk/sdk-followup-coordinator.ts",
	"apps/vscode/src/sdk/sdk-interaction-coordinator.ts",
	"apps/vscode/src/sdk/approval-request-identity.ts",
	"apps/vscode/src/sdk/sdk-session-event-coordinator.ts",
] as const;

/** RECURSIVE include closure of an entry .dfy (verification-dir-relative). */
export function computeIncludeClosure(
	repoRoot: string,
	entryRel: string,
): ClosureEntry[] {
	const verAbs = join(repoRoot, VER_REL);
	const seen = new Set<string>();
	const out: ClosureEntry[] = [];
	const queue: string[] = [entryRel];
	// entryRel may be repo-relative; normalise to verification-dir name
	const norm = (rel: string) =>
		rel.startsWith(`${VER_REL}/`) ? rel.slice(VER_REL.length + 1) : rel;
	queue[0] = norm(queue[0]!);
	for (let i = 0; i < queue.length; i += 1) {
		const name = queue[i]!;
		if (seen.has(name)) continue;
		seen.add(name);
		const abs = join(verAbs, name);
		if (!existsSync(abs)) continue;
		const text = readFileSync(abs, "utf8");
		out.push({ file: name, sha256: sha256File(abs) });
		for (const m of text.matchAll(/^include "([^"]+)"/gm)) {
			const inc = norm(m[1]!);
			if (!seen.has(inc)) queue.push(inc);
		}
	}
	return out;
}

/** Safe closure path: verification-dir-relative, no traversal, no absolute. */
export function closurePathIsSafe(file: string): boolean {
	if (typeof file !== "string" || file.length === 0) return false;
	if (file.startsWith("/") || file.includes("\\")) return false;
	const parts = file.split("/");
	if (parts.some((p) => p === ".." || p === "." || p === "")) return false;
	return true;
}

function git(repoRoot: string, args: string[]): string {
	return (
		spawnSync("git", ["-C", repoRoot, ...args], {
			encoding: "utf8",
		}).stdout ?? ""
	).trim();
}

export interface ActualSubject {
	head: string;
	tree: string;
	statusShort: string;
}

export function readActualSubject(repoRoot: string): ActualSubject {
	return {
		head: git(repoRoot, ["rev-parse", "HEAD"]),
		tree: git(repoRoot, ["rev-parse", "HEAD^{tree}"]),
		statusShort: git(repoRoot, ["status", "--short"]),
	};
}

export function isTracked(repoRoot: string, rel: string): boolean {
	const out = git(repoRoot, ["ls-files", "--", rel]);
	return out.length > 0;
}

/** Resolve+hash a repo-relative path; undefined if missing/absolute/outside. */
export function actualFileSha(
	repoRoot: string,
	rel: string,
): { abs: string; sha256: string; size: number } | undefined {
	if (typeof rel !== "string" || rel.length === 0) return undefined;
	if (rel.includes("..") || rel.startsWith("/")) return undefined;
	const abs = join(repoRoot, rel);
	if (!existsSync(abs)) return undefined;
	const st = statSync(abs);
	if (!st.isFile()) return undefined;
	return { abs, sha256: sha256File(abs), size: st.size };
}

// ---------------------------------------------------------------------------
// THE ADMISSION REQUEST / RESULT.
// ---------------------------------------------------------------------------
export type Classification =
	| "authoritative-qualification"
	| "offline-row-comparison";

export interface AdmissionInput {
	repoRoot: string;
	scratchDir: string;
	receiptPath: string;
	classification: Classification;
	/** Subject identity captured BEFORE the run (pre/post unchanged check). */
	preHead?: string;
	preTree?: string;
}

export interface AdmissionResult {
	admitted: boolean;
	qualifying: boolean;
	classification: Classification;
	conditions: AdmissionProblem[];
	rowsConsumed: boolean;
}

/** Build the expected top-level envelope from the schema constants. */
const TOP_KEYS = [
	"actId",
	"admissionVersion",
	"subject",
	"toolchain",
	"expectedOracle",
	"observedOracle",
	"coreArtifact",
	"comparator",
	"controls",
	"mutants",
	"runner",
	"admissionVerifier",
	"admissionControls",
	"requiredComplete",
] as const;

function readReceipt(
	receiptPath: string,
	problems: AdmissionProblem[],
): Record<string, unknown> | undefined {
	if (!existsSync(receiptPath)) {
		problems.push({
			condition: "receipt-unreadable",
			detail: `receipt not found: ${receiptPath}`,
		});
		return undefined;
	}
	let raw: string;
	try {
		raw = readFileSync(receiptPath, "utf8");
	} catch (error) {
		problems.push({
			condition: "receipt-unreadable",
			detail: `receipt unreadable: ${error instanceof Error ? error.message : String(error)}`,
		});
		return undefined;
	}
	let parsed: unknown;
	try {
		parsed = new StrictJsonParser(raw).parse();
	} catch (error) {
		if (error instanceof DuplicateJsonKeyError) {
			problems.push({
				condition: "receipt-duplicate-json-key",
				detail: `${error.message} (path ${error.path})`,
			});
			return undefined;
		}
		problems.push({
			condition: "receipt-malformed-json",
			detail: error instanceof Error ? error.message : String(error),
		});
		return undefined;
	}
	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
		problems.push({
			condition: "receipt-missing-envelope",
			detail: "receipt top level is not a JSON object envelope",
		});
		return undefined;
	}
	return parsed as Record<string, unknown>;
}

function validateEnvelope(
	env: Record<string, unknown>,
	problems: AdmissionProblem[],
): void {
	const c = new SchemaChecker(problems);
	c.exactKeys(env, "$", TOP_KEYS);
	c.str(env, "actId", "$");
	const ver = c.str(env, "admissionVersion", "$");
	if (ver !== undefined && ver !== ADMISSION_VERSION) {
		problems.push({
			condition: "receipt-schema-wrong-type",
			detail: `$admissionVersion '${ver}' is not admitted version '${ADMISSION_VERSION}'`,
		});
	}
	const subject = c.obj(env.subject, "$.subject");
	if (subject) {
		c.exactKeys(subject, "$.subject", ["head", "tree", "worktreeStatusShort"]);
		c.str(subject, "head", "$.subject");
		c.str(subject, "tree", "$.subject");
		c.str(subject, "worktreeStatusShort", "$.subject", false);
	}
	const toolchain = c.obj(env.toolchain, "$.toolchain");
	if (toolchain) {
		c.exactKeys(toolchain, "$.toolchain", ["dafny", "z3", "node", "bun"]);
		for (const k of ["dafny", "z3", "node", "bun"]) {
			c.str(toolchain, k, "$.toolchain");
		}
	}
	const oracle = c.obj(env.expectedOracle, "$.expectedOracle");
	if (oracle) {
		c.exactKeys(oracle, "$.expectedOracle", [
			"harness",
			"harnessSha256",
			"model",
			"modelSha256",
			"includeClosure",
			"buildExit",
			"nodeExit",
			"compiledJsPath",
			"compiledJsSize",
			"compiledJsSha256",
			"rawExpectedPath",
			"rawExpectedSha256",
			"rawExpectedRows",
		]);
		for (const k of [
			"harness",
			"harnessSha256",
			"model",
			"modelSha256",
			"compiledJsPath",
			"compiledJsSha256",
			"rawExpectedPath",
			"rawExpectedSha256",
		]) {
			c.str(oracle, k, "$.expectedOracle");
		}
		c.num(oracle, "buildExit", "$.expectedOracle", 0);
		c.num(oracle, "nodeExit", "$.expectedOracle", 0);
		c.num(oracle, "compiledJsSize", "$.expectedOracle", 1);
		c.num(oracle, "rawExpectedRows", "$.expectedOracle", 1);
		c.closure(oracle, "includeClosure", "$.expectedOracle");
	}
	const observed = c.obj(env.observedOracle, "$.observedOracle");
	if (observed) {
		c.exactKeys(observed, "$.observedOracle", [
			"witness",
			"witnessSha256",
			"vitestConfig",
			"vitestConfigSha256",
			"witnessExit",
			"observedDocuments",
			"rawObservedSha256",
			"boundaryProbes",
		]);
		for (const k of [
			"witness",
			"witnessSha256",
			"vitestConfig",
			"vitestConfigSha256",
			"rawObservedSha256",
		]) {
			c.str(observed, k, "$.observedOracle");
		}
		c.num(observed, "witnessExit", "$.observedOracle", 0);
		c.num(observed, "boundaryProbes", "$.observedOracle", 0);
		c.closure(observed, "observedDocuments", "$.observedOracle");
	}
	const core = c.obj(env.coreArtifact, "$.coreArtifact");
	if (core) {
		c.exactKeys(core, "$.coreArtifact", ["entries"]);
		c.closure(core, "entries", "$.coreArtifact");
	}
	const cmp = c.obj(env.comparator, "$.comparator");
	if (cmp) {
		c.exactKeys(cmp, "$.comparator", [
			"file",
			"sha256",
			"exit",
			"green",
			"required",
			"executed",
			"compared",
			"passed",
			"expectedCompared",
			"problemCount",
			"mismatchCount",
		]);
		c.str(cmp, "file", "$.comparator");
		c.str(cmp, "sha256", "$.comparator");
		c.num(cmp, "exit", "$.comparator", 0);
		c.bool(cmp, "green", "$.comparator");
		for (const k of [
			"required",
			"executed",
			"compared",
			"passed",
			"expectedCompared",
			"problemCount",
			"mismatchCount",
		]) {
			c.num(cmp, k, "$.comparator", 0);
		}
	}
	const controls = c.obj(env.controls, "$.controls");
	if (controls) {
		c.exactKeys(controls, "$.controls", [
			"file",
			"sha256",
			"exit",
			"allOk",
			"total",
			"passed",
		]);
		c.str(controls, "file", "$.controls");
		c.str(controls, "sha256", "$.controls");
		c.num(controls, "exit", "$.controls", 0);
		c.bool(controls, "allOk", "$.controls");
		c.num(controls, "total", "$.controls", 1);
		c.num(controls, "passed", "$.controls", 0);
	}
	const mutants = c.obj(env.mutants, "$.mutants");
	if (mutants) {
		c.exactKeys(mutants, "$.mutants", [
			"file",
			"sha256",
			"exit",
			"allRejected",
			"total",
			"rejected",
		]);
		c.str(mutants, "file", "$.mutants");
		c.str(mutants, "sha256", "$.mutants");
		c.num(mutants, "exit", "$.mutants", 0);
		c.bool(mutants, "allRejected", "$.mutants");
		c.num(mutants, "total", "$.mutants", 1);
		c.num(mutants, "rejected", "$.mutants", 0);
	}
	const runner = c.obj(env.runner, "$.runner");
	if (runner) {
		c.exactKeys(runner, "$.runner", ["file", "sha256"]);
		c.str(runner, "file", "$.runner");
		c.str(runner, "sha256", "$.runner");
	}
	for (const [key, pathKey] of [
		["admissionVerifier", "$.admissionVerifier"],
		["admissionControls", "$.admissionControls"],
	] as const) {
		const o = c.obj(env[key], pathKey);
		if (o) {
			c.exactKeys(o, pathKey, ["file", "sha256"]);
			c.str(o, "file", pathKey);
			c.str(o, "sha256", pathKey);
		}
	}
	c.bool(env, "requiredComplete", "$");
}

// ---------------------------------------------------------------------------
// ACTUAL IDENTITY RECOMPUTATION (independent of the receipt being checked).
// ---------------------------------------------------------------------------
export interface ActualIdentity {
	subject: ActualSubject;
	sources: Record<keyof typeof C2_SOURCES, string | undefined>;
	includeClosure: ClosureEntry[];
	coreArtifacts: ClosureEntry[];
}

export function computeActualIdentity(repoRoot: string): ActualIdentity {
	const subject = readActualSubject(repoRoot);
	const sources = {} as Record<keyof typeof C2_SOURCES, string | undefined>;
	for (const key of Object.keys(C2_SOURCES) as Array<keyof typeof C2_SOURCES>) {
		sources[key] = actualFileSha(repoRoot, C2_SOURCES[key])?.sha256;
	}
	return {
		subject,
		sources,
		includeClosure: computeIncludeClosure(repoRoot, C2_SOURCES.harness),
		coreArtifacts: CORE_ROSTER.map((rel) => ({
			file: rel,
			sha256: actualFileSha(repoRoot, rel)?.sha256 ?? "",
		})),
	};
}

/** Is path p inside directory dir (both resolved)? */
export function pathInsideDir(dir: string, p: string): boolean {
	if (!dir || !p) return false;
	const d = resolve(dir);
	const r = resolve(p);
	return r === d || r.startsWith(d + sep);
}

/** Rows in a raw model stream: lines beginning with the RH_ family prefix. */
export function countRows(raw: string, prefix = "RH_"): number {
	return raw.split("\n").filter((l) => l.trim().startsWith(prefix)).length;
}

/** Cross-check DECLARED identity against independently recomputed ACTUAL. */
function crossCheck(
	env: Record<string, unknown>,
	actual: ActualIdentity,
	repoRoot: string,
	scratchDir: string,
	preHead: string | undefined,
	preTree: string | undefined,
	problems: AdmissionProblem[],
): void {
	const p = (condition: AdmissionCondition, detail: string) =>
		problems.push({ condition, detail });

	// --- subject (head/tree/clean) + pre/post unchanged ------------------
	const subject = env.subject as Record<string, unknown>;
	const head = subject.head as string;
	const tree = subject.tree as string;
	const wk = subject.worktreeStatusShort as string;
	if (head !== actual.subject.head)
		p(
			"subject-head-mismatch",
			`declared head ${head} != actual ${actual.subject.head}`,
		);
	if (tree !== actual.subject.tree)
		p(
			"subject-tree-mismatch",
			`declared tree ${tree} != actual ${actual.subject.tree}`,
		);
	if (wk !== "")
		p(
			"subject-dirty",
			`declared worktree status '${wk}' must be empty for a qualifying source`,
		);
	if (actual.subject.statusShort !== "")
		p(
			"subject-dirty",
			`actual worktree is dirty: ${actual.subject.statusShort}`,
		);
	if (preHead !== undefined && preHead !== actual.subject.head)
		p(
			"actual-head-changed",
			`pre-run head ${preHead} != post-run ${actual.subject.head}`,
		);
	if (preTree !== undefined && preTree !== actual.subject.tree)
		p(
			"actual-head-changed",
			`pre-run tree ${preTree} != post-run ${actual.subject.tree}`,
		);

	// --- frozen qualification sources -----------------------------------
	const oracle = env.expectedOracle as Record<string, unknown>;
	const observed = env.observedOracle as Record<string, unknown>;
	const cmp = env.comparator as Record<string, unknown>;
	const controls = env.controls as Record<string, unknown>;
	const mutants = env.mutants as Record<string, unknown>;
	const runner = env.runner as Record<string, unknown>;
	const srcChecks: Array<{
		declPath: string;
		declSha: string;
		key: keyof typeof C2_SOURCES;
		cond: AdmissionCondition;
	}> = [
		{
			declPath: oracle.harness as string,
			declSha: oracle.harnessSha256 as string,
			key: "harness",
			cond: "source-harness-mismatch",
		},
		{
			declPath: oracle.model as string,
			declSha: oracle.modelSha256 as string,
			key: "model",
			cond: "source-model-mismatch",
		},
		{
			declPath: cmp.file as string,
			declSha: cmp.sha256 as string,
			key: "comparator",
			cond: "source-comparator-mismatch",
		},
		{
			declPath: controls.file as string,
			declSha: controls.sha256 as string,
			key: "controls",
			cond: "source-controls-mismatch",
		},
		{
			declPath: mutants.file as string,
			declSha: mutants.sha256 as string,
			key: "mutants",
			cond: "source-mutants-mismatch",
		},
		{
			declPath: observed.witness as string,
			declSha: observed.witnessSha256 as string,
			key: "witness",
			cond: "source-witness-mismatch",
		},
		{
			declPath: observed.vitestConfig as string,
			declSha: observed.vitestConfigSha256 as string,
			key: "config",
			cond: "source-config-mismatch",
		},
		{
			declPath: runner.file as string,
			declSha: runner.sha256 as string,
			key: "runner",
			cond: "source-runner-mismatch",
		},
		{
			declPath: (env.admissionVerifier as Record<string, unknown>).file as string,
			declSha: (env.admissionVerifier as Record<string, unknown>).sha256 as string,
			key: "admissionVerifier",
			cond: "source-admission-verifier-mismatch",
		},
		{
			declPath: (env.admissionControls as Record<string, unknown>).file as string,
			declSha: (env.admissionControls as Record<string, unknown>).sha256 as string,
			key: "admissionControls",
			cond: "source-admission-controls-mismatch",
		},
	];
	for (const sc of srcChecks) {
		if (sc.declPath !== C2_SOURCES[sc.key]) {
			p(
				sc.cond,
				`declared source path '${sc.declPath}' != admitted '${C2_SOURCES[sc.key]}'`,
			);
			continue;
		}
		if (!isTracked(repoRoot, sc.declPath)) {
			p(sc.cond, `source '${sc.declPath}' is not tracked in the committed subject`);
		}
		if (sc.declSha !== actual.sources[sc.key]) {
			p(
				sc.cond,
				`declared ${sc.key} sha '${sc.declSha}' != actual '${actual.sources[sc.key]}'`,
			);
		}
	}

	// --- transitive include-closure roster ------------------------------
	const declaredClosure = oracle.includeClosure as ClosureEntry[];
	const declByName = new Map<string, string>();
	for (const e of declaredClosure) {
		if (!closurePathIsSafe(e.file)) {
			p("closure-unsafe-path", `closure path '${e.file}' is unsafe`);
			continue;
		}
		declByName.set(e.file, e.sha256);
	}
	const actByName = new Map(actual.includeClosure.map((e) => [e.file, e.sha256]));
	for (const [file, sha] of actByName) {
		if (!declByName.has(file)) {
			p("closure-missing", `closure is missing actual module '${file}'`);
		} else if (declByName.get(file) !== sha) {
			p(
				"closure-wrong-hash",
				`closure '${file}' declared ${declByName.get(file)} != actual ${sha}`,
			);
		}
	}
	for (const file of declByName.keys()) {
		if (!actByName.has(file)) {
			p("closure-extra", `closure declares non-actual module '${file}'`);
		}
	}
	if (actual.includeClosure.length === 0) {
		p("receipt-zero-closure", "actual include closure is empty");
	}

	// --- compiled JS oracle (fresh Dafny JS artifact) -------------------
	const jsPath = oracle.compiledJsPath as string;
	if (!pathInsideDir(scratchDir, jsPath)) {
		p(
			"artifact-js-path-mismatch",
			`compiledJsPath '${jsPath}' is not inside scratch '${scratchDir}'`,
		);
	} else if (!existsSync(jsPath)) {
		p("artifact-js-path-mismatch", `compiledJsPath '${jsPath}' does not exist`);
	} else {
		const st = statSync(jsPath);
		if (st.size !== (oracle.compiledJsSize as number)) {
			p(
				"artifact-js-size-mismatch",
				`declared compiledJsSize ${oracle.compiledJsSize} != actual ${st.size}`,
			);
		}
		const jsSha = sha256File(jsPath);
		if (jsSha !== (oracle.compiledJsSha256 as string)) {
			p(
				"artifact-js-hash-mismatch",
				`declared compiledJsSha256 '${oracle.compiledJsSha256}' != actual '${jsSha}'`,
			);
		}
	}

	// --- resolved production CORE artifacts -----------------------------
	const core = env.coreArtifact as { entries: ClosureEntry[] };
	const coreByName = new Map(core.entries.map((e) => [e.file, e.sha256]));
	const actualCore = new Map(actual.coreArtifacts.map((e) => [e.file, e.sha256]));
	for (const [file, sha] of actualCore) {
		if (coreByName.get(file) !== sha) {
			p(
				"core-artifact-mismatch",
				`core artifact '${file}' declared '${coreByName.get(file)}' != actual '${sha}'`,
			);
		}
	}
	for (const file of coreByName.keys()) {
		if (!actualCore.has(file)) {
			p("core-artifact-mismatch", `core declares non-roster artifact '${file}'`);
		}
	}

	// --- raw expected stream --------------------------------------------
	const rawExpectedPath = oracle.rawExpectedPath as string;
	if (!pathInsideDir(scratchDir, rawExpectedPath)) {
		p(
			"stale-scratch",
			`rawExpectedPath '${rawExpectedPath}' is not inside fresh scratch '${scratchDir}'`,
		);
	} else if (!existsSync(rawExpectedPath)) {
		p("raw-expected-mismatch", `rawExpectedPath '${rawExpectedPath}' missing`);
	} else {
		const raw = readFileSync(rawExpectedPath, "utf8");
		const sha = sha256Bytes(raw);
		if (sha !== (oracle.rawExpectedSha256 as string)) {
			p(
				"raw-expected-mismatch",
				`declared rawExpectedSha256 '${oracle.rawExpectedSha256}' != actual '${sha}'`,
			);
		}
		const rows = countRows(raw);
		if (rows !== (oracle.rawExpectedRows as number)) {
			p(
				"raw-expected-mismatch",
				`declared rawExpectedRows ${oracle.rawExpectedRows} != actual ${rows}`,
			);
		}
	}

	// --- raw observed streams -------------------------------------------
	const docs = observed.observedDocuments as ClosureEntry[];
	let allObservedShaOk = true;
	for (const d of docs) {
		if (!pathInsideDir(scratchDir, d.file)) {
			p(
				"stale-scratch",
				`observed document '${d.file}' is not inside fresh scratch '${scratchDir}'`,
			);
			allObservedShaOk = false;
			continue;
		}
		if (!existsSync(d.file)) {
			p("raw-observed-mismatch", `observed document '${d.file}' missing`);
			allObservedShaOk = false;
			continue;
		}
		const raw = readFileSync(d.file, "utf8");
		const sha = sha256Bytes(raw);
		if (sha !== d.sha256) {
			p(
				"raw-observed-mismatch",
				`observed doc '${d.file}' declared ${d.sha256} != actual ${sha}`,
			);
			allObservedShaOk = false;
		}
	}
	if (allObservedShaOk && docs.length > 0) {
		const joined = docs.map((d) => readFileSync(d.file, "utf8")).join("\n");
		const sha = sha256Bytes(joined);
		if (sha !== (observed.rawObservedSha256 as string)) {
			p(
				"raw-observed-mismatch",
				`declared rawObservedSha256 '${observed.rawObservedSha256}' != actual '${sha}'`,
			);
		}
	}

	// --- tool exits ------------------------------------------------------
	const exits: Array<[string, number]> = [
		["buildExit", oracle.buildExit as number],
		["nodeExit", oracle.nodeExit as number],
		["witnessExit", observed.witnessExit as number],
		["comparator.exit", cmp.exit as number],
		["controls.exit", controls.exit as number],
		["mutants.exit", mutants.exit as number],
	];
	for (const [name, value] of exits) {
		if (value !== 0) p("tool-exit-nonzero", `${name}=${value} (must be 0)`);
	}

	// --- comparator result integrity ------------------------------------
	const cReq = cmp.required as number;
	if (cmp.green !== true)
		p("comparator-not-green", "comparator.green is not true");
	if (cReq < 1)
		p("comparator-not-green", `comparator.required=${cReq} must be >= 1`);
	if ((cmp.executed as number) !== cReq)
		p("comparator-not-green", `executed ${cmp.executed} != required ${cReq}`);
	if ((cmp.compared as number) !== (cmp.expectedCompared as number))
		p(
			"comparator-not-green",
			`compared ${cmp.compared} != expectedCompared ${cmp.expectedCompared}`,
		);
	if ((cmp.passed as number) !== (cmp.expectedCompared as number))
		p(
			"comparator-not-green",
			`passed ${cmp.passed} != expectedCompared ${cmp.expectedCompared}`,
		);
	if ((cmp.problemCount as number) !== 0)
		p("comparator-not-green", `problemCount ${cmp.problemCount} != 0`);
	if ((cmp.mismatchCount as number) !== 0)
		p("comparator-not-green", `mismatchCount ${cmp.mismatchCount} != 0`);

	// --- controls / mutants ---------------------------------------------
	if (controls.allOk !== true)
		p("controls-not-all-ok", "controls.allOk is not true");
	if ((controls.total as number) < 1)
		p("controls-not-all-ok", "controls.total must be >= 1");
	if ((controls.passed as number) !== (controls.total as number))
		p(
			"controls-not-all-ok",
			`controls passed ${controls.passed} != total ${controls.total}`,
		);
	if (mutants.allRejected !== true)
		p("mutants-not-rejected", "mutants.allRejected is not true");
	if ((mutants.total as number) < 1)
		p("mutants-not-rejected", "mutants.total must be >= 1");
	if ((mutants.rejected as number) !== (mutants.total as number))
		p(
			"mutants-not-rejected",
			`mutants rejected ${mutants.rejected} != total ${mutants.total}`,
		);
	if (env.requiredComplete !== true)
		p("comparator-not-green", "requiredComplete is not true");
}

// ---------------------------------------------------------------------------
// THE ADMISSION ENTRYPOINT. Fail-closed BEFORE row consumption.
// ---------------------------------------------------------------------------
export function admit(input: AdmissionInput): AdmissionResult {
	const problems: AdmissionProblem[] = [];
	const classification = input.classification;
	const env = readReceipt(input.receiptPath, problems);
	if (env) validateEnvelope(env, problems);

	// A schema/envelope failure fails closed BEFORE any row is consumed.
	if (!env || problems.length > 0) {
		return {
			admitted: false,
			qualifying: false,
			classification,
			conditions: problems,
			rowsConsumed: false,
		};
	}

	// Non-qualifying classification: a pure offline row comparison is permitted
	// ONLY here, and it is NEVER reported as qualified.
	if (classification === "offline-row-comparison") {
		return {
			admitted: true,
			qualifying: false,
			classification,
			conditions: [
				{
					condition: "admitted",
					detail: "offline row comparison (explicit NON-qualifying classification)",
				},
			],
			rowsConsumed: true,
		};
	}

	// Authoritative qualification: full independent identity admission.
	const actual = computeActualIdentity(input.repoRoot);
	crossCheck(
		env,
		actual,
		input.repoRoot,
		input.scratchDir,
		input.preHead,
		input.preTree,
		problems,
	);
	const admitted = problems.length === 0;
	return {
		admitted,
		qualifying: admitted,
		classification,
		conditions: admitted
			? [
					{
						condition: "admitted",
						detail: "authoritative identity admitted; rows may be compared",
					},
				]
			: problems,
		rowsConsumed: admitted,
	};
}

/** Compact summary line used by the CLI and by the controls runner. */
export function summarize(result: AdmissionResult): string {
	const conds = result.conditions.map((c) => c.condition);
	return JSON.stringify({
		admitted: result.admitted,
		qualifying: result.qualifying,
		classification: result.classification,
		rowsConsumed: result.rowsConsumed,
		conditions: conds,
	});
}

// ---------------------------------------------------------------------------
// CLI.
// ---------------------------------------------------------------------------
function parseCli(argv: string[]): AdmissionInput | undefined {
	const receiptPath = argv[0];
	if (!receiptPath) return undefined;
	let repoRoot = process.cwd();
	let scratchDir = "";
	let classification: Classification = "authoritative-qualification";
	for (let i = 1; i < argv.length; i += 1) {
		const a = argv[i]!;
		if (a === "--repo") repoRoot = argv[++i]!;
		else if (a === "--scratch") scratchDir = argv[++i]!;
		else if (a === "--classification") classification = argv[++i]! as Classification;
	}
	if (scratchDir === "") scratchDir = resolve(receiptPath, "..");
	return { repoRoot: resolve(repoRoot), scratchDir: resolve(scratchDir), receiptPath, classification };
}

if (import.meta.main) {
	const input = parseCli(process.argv.slice(2));
	if (!input) {
		console.error(
			"usage: bun opd01c9c2c3.receipt-admission.ts <receipt.json> --repo <root> --scratch <dir> [--classification authoritative-qualification|offline-row-comparison]",
		);
		process.exit(2);
	}
	const result = admit(input);
	console.log(`OPD01C9C2C3_RECEIPT_ADMISSION=${summarize(result)}`);
	for (const c of result.conditions) {
		if (c.condition !== "admitted") {
			console.error(`  - ${c.condition}: ${c.detail}`);
		}
	}
	process.exit(result.qualifying ? 0 : 1);
}
