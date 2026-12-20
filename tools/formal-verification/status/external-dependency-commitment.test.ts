/**
 * ACT-CLINEMM-VTK-CQ-05-C2 (P0-A) — executable controls for the repository-owned
 * external Elm package content commitment.
 *
 * These are SYNTHETIC fixtures around the incumbent commitment module: no
 * repository mutation, no build, no network. They discriminate changed pinned
 * content, missing/unexpected packages and resolver drift (E02/E04-style),
 * which the predecessor C1 could not detect because external package bytes were
 * never content-pinned.
 */
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	ELM_COMMITTED_VERSION,
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH,
	ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
	externalDependencySetFingerprint,
	materialPackageContentDigest,
	parseExternalDependencyCommitment,
	resolvedDependencySetFromElmJson,
	verifyExternalDependencyContents,
	verifyResolverCorrespondence,
} from "./external-dependency-commitment.ts";
import { GitSnapshot } from "./freshness-status.ts";

const REPO_ROOT = join(import.meta.dir, "..", "..", "..");

function synthPackage(root: string, name: string, version: string, body: string): string {
	const dir = join(root, name, version);
	mkdirSync(join(dir, "src"), { recursive: true });
	writeFileSync(join(dir, "elm.json"), JSON.stringify({ name, version }), "utf8");
	writeFileSync(join(dir, "src", "Main.elm"), body, "utf8");
	return dir;
}

function synthCommitment(digest: string, name = "elm/core", version = "1.0.5"): string {
	return JSON.stringify({
		schema: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA,
		elmVersion: ELM_COMMITTED_VERSION,
		resolvedFrom: "apps/vscode/elm/task-work-ledger/elm.json",
		digestAlgorithm: "sorted path hash",
		packages: [{ name, version, materialFileCount: 2, contentDigest: digest }],
		exclusions: [{ pattern: "docs.json", reason: "not read by elm make" }],
	});
}

test("P0-A 01 the committed repository commitment parses strictly and is self-consistent", () => {
	const snap = new GitSnapshot(REPO_ROOT, "HEAD");
	const text = snap.readText(ELM_EXTERNAL_DEPENDENCY_COMMITMENT_PATH);
	expect(text).not.toBeNull();
	const parsed = parseExternalDependencyCommitment(text as string);
	expect(parsed.reasons).toEqual([]);
	expect(parsed.commitment?.packages.length).toBe(8);
	expect(parsed.commitment?.elmVersion).toBe("0.19.2");
	expect(parsed.setFingerprint).toBe(externalDependencySetFingerprint(parsed.commitment as never));
	const elmJson = snap.readText("apps/vscode/elm/task-work-ledger/elm.json") as string;
	expect(verifyResolverCorrespondence(elmJson, parsed.commitment as never).ok).toBe(true);
});

test("P0-A 02 malformed/duplicate/invalid-digest commitments are refused", () => {
	const ok = { schema: ELM_EXTERNAL_DEPENDENCY_COMMITMENT_SCHEMA, elmVersion: "0.19.2", resolvedFrom: "x", digestAlgorithm: "y" };
	const badSchema = parseExternalDependencyCommitment(JSON.stringify({ ...ok, schema: "nope", packages: [], exclusions: [] }));
	expect(badSchema.commitment).toBeNull();
	expect(badSchema.reasons.map((r) => r.code)).toContain("COMMITMENT_SCHEMA_MISMATCH");
	const dup = JSON.parse(synthCommitment(`sha256:${"a".repeat(64)}`));
	dup.packages.push({ ...dup.packages[0] });
	const dupParsed = parseExternalDependencyCommitment(JSON.stringify(dup));
	expect(dupParsed.commitment).toBeNull();
	expect(dupParsed.reasons.map((r) => r.code)).toContain("COMMITMENT_PACKAGE_DUPLICATE");
	const badDigest = JSON.parse(synthCommitment(`sha256:${"a".repeat(64)}`));
	badDigest.packages[0].contentDigest = "sha256:xyz";
	expect(parseExternalDependencyCommitment(JSON.stringify(badDigest)).reasons.map((r) => r.code)).toContain(
		"COMMITMENT_PACKAGE_DIGEST_INVALID",
	);
});

test("P0-A 03 changed pinned package content prevents reuse (content mismatch)", () => {
	const root = mkdtempSync(join(tmpdir(), "cq05c2-p0a-"));
	try {
		const dir = synthPackage(root, "elm/core", "1.0.5", "module Main exposing (x)\nx = 1\n");
		const realDigest = materialPackageContentDigest(dir);
		const parsed = parseExternalDependencyCommitment(synthCommitment(realDigest));
		expect(verifyExternalDependencyContents(root, parsed.commitment as never).ok).toBe(true);
		writeFileSync(join(dir, "src", "Main.elm"), "module Main exposing (x)\nx = 2\n", "utf8");
		const drift = verifyExternalDependencyContents(root, parsed.commitment as never);
		expect(drift.ok).toBe(false);
		expect(drift.reasons.map((r) => r.code)).toContain("EXTERNAL_PACKAGE_CONTENT_MISMATCH");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("P0-A 04 missing package and unexpected version are detected", () => {
	const root = mkdtempSync(join(tmpdir(), "cq05c2-p0a-"));
	try {
		const parsed = parseExternalDependencyCommitment(synthCommitment(`sha256:${"a".repeat(64)}`));
		const missing = verifyExternalDependencyContents(root, parsed.commitment as never);
		expect(missing.ok).toBe(false);
		expect(missing.reasons.map((r) => r.code)).toContain("EXTERNAL_PACKAGE_MISSING");
		synthPackage(root, "elm/core", "1.0.5", "module Main exposing (x)\nx = 1\n");
		synthPackage(root, "elm/core", "9.9.9", "module Main exposing (x)\nx = 1\n");
		const unexpected = verifyExternalDependencyContents(root, parsed.commitment as never);
		expect(unexpected.reasons.map((r) => r.code)).toContain("EXTERNAL_UNEXPECTED_VERSION");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("P0-A 05 resolver drift is detected against elm.json", () => {
	const parsed = parseExternalDependencyCommitment(synthCommitment(`sha256:${"a".repeat(64)}`, "elm/core", "1.0.5"));
	const elmJsonOther = JSON.stringify({ dependencies: { direct: { "elm/core": "1.0.5", "elm/json": "1.1.4" }, indirect: {} } });
	const drift = verifyResolverCorrespondence(elmJsonOther, parsed.commitment as never);
	expect(drift.ok).toBe(false);
	expect(drift.reasons.map((r) => r.code)).toContain("RESOLVER_DEPENDENCY_UNPINNED");
	expect(resolvedDependencySetFromElmJson(elmJsonOther).map((d) => d.name)).toEqual(["elm/core", "elm/json"]);
});
