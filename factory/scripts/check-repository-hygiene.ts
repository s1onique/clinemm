#!/usr/bin/env bun
/**
 * ACT-CLINEMM-REPOSITORY-ROOT-FIXTURE-CLEANUP01 — repository root hygiene CLI.
 * ACT-CLINEMM-CI-04-WINDOWS-TRACKED-PATH-PORTABILITY-AND-EVIDENCE-CUSTODY-01 —
 * portable tracked-path preflight added at the same gate seam.
 *
 * Inventories the tracked-path set with NUL-delimited Git plumbing and fails
 * (exit 1) when either:
 *   - a root-level ephemeral-fixture path is tracked (existing gate), or
 *   - a tracked path is Windows-non-portable (new portable-path preflight).
 *
 * The inventory covers BOTH the committed HEAD tree
 * (`git ls-tree -r -t -z --full-tree HEAD`) and the index scope
 * (`git ls-files -z`), so the preflight evaluates the actual committed/staged
 * subject rather than only files that happen to materialise on the host.
 *
 * Usage:
 *   bun factory/scripts/check-repository-hygiene.ts [--repo-root <dir>]
 *
 * Exit codes:
 *   0 — no violation (gate PASS)
 *   1 — violation found (gate FAIL)
 *   2 — the gate could not run (not a git repo, git failed, inventory parse failed)
 */
import { spawnSync } from "node:child_process";
import {
	findNonPortableTrackedPaths,
	findRootFixtureViolations,
	formatNonPortableTrackedPathViolations,
	formatRootFixtureViolations,
} from "./repository-hygiene";

function parseRepoRoot(argv: readonly string[]): string {
	const flagIndex = argv.indexOf("--repo-root");
	if (flagIndex === -1) {
		return process.cwd();
	}
	const value = argv[flagIndex + 1];
	if (!value) {
		throw new Error("--repo-root requires a directory argument");
	}
	return value;
}

interface GitBufferResult {
	readonly status: number | null;
	readonly stdout: Buffer;
	readonly stderr: Buffer;
	readonly error?: Error;
}

function runGitBuffer(repoRoot: string, args: readonly string[]): GitBufferResult {
	const result = spawnSync("git", [...args], {
		cwd: repoRoot,
		encoding: "buffer",
		maxBuffer: 128 * 1024 * 1024,
	});
	return {
		status: result.status,
		stdout: result.stdout ?? Buffer.alloc(0),
		stderr: result.stderr ?? Buffer.alloc(0),
		error: result.error,
	};
}

function splitNul(buffer: Buffer): Buffer[] {
	const parts: Buffer[] = [];
	let start = 0;
	for (let index = 0; index < buffer.length; index += 1) {
		if (buffer[index] === 0x00) {
			parts.push(buffer.subarray(start, index));
			start = index + 1;
		}
	}
	if (start < buffer.length) {
		parts.push(buffer.subarray(start));
	}
	return parts.filter((part) => part.length > 0);
}

function decodeInventoryName(bytes: Buffer): string {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder("utf-8").decode(bytes);
	}
}

function main(): number {
	let repoRoot: string;
	try {
		repoRoot = parseRepoRoot(process.argv.slice(2));
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
		return 2;
	}

	// 1. Index scope — the staged tracked paths (git ls-files -z).
	const listed = runGitBuffer(repoRoot, ["ls-files", "-z"]);
	if (listed.error) {
		process.stderr.write(`git ls-files failed to spawn: ${listed.error.message}\n`);
		return 2;
	}
	if (listed.status !== 0) {
		process.stderr.write(
			`git ls-files exited with status ${listed.status ?? "null"}: ${listed.stderr.toString()}\n`,
		);
		return 2;
	}
	const indexParts = splitNul(listed.stdout);
	if (indexParts.length === 0) {
		process.stderr.write("git ls-files returned no tracked paths\n");
		return 2;
	}
	const indexPaths = indexParts.map((part) => decodeInventoryName(part));

	// 2. Committed subject — the HEAD tree, including tree (directory) entries.
	const tree = runGitBuffer(repoRoot, ["ls-tree", "-r", "-t", "-z", "--full-tree", "HEAD"]);
	if (tree.error) {
		process.stderr.write(`git ls-tree failed to spawn: ${tree.error.message}\n`);
		return 2;
	}
	if (tree.status !== 0) {
		process.stderr.write(
			`git ls-tree exited with status ${tree.status ?? "null"}: ${tree.stderr.toString()}\n`,
		);
		return 2;
	}
	const treePaths: string[] = [];
	let treeBlobs = 0;
	for (const entry of splitNul(tree.stdout)) {
		const tab = entry.indexOf(0x09);
		if (tab < 0) {
			process.stderr.write("git ls-tree entry has no path separator\n");
			return 2;
		}
		const meta = entry.subarray(0, tab).toString("utf8").split(" ");
		if (meta.length < 3 || (meta[1] !== "blob" && meta[1] !== "tree" && meta[1] !== "commit")) {
			process.stderr.write(`git ls-tree entry has an unrecognised header: ${meta.join(" ")}\n`);
			return 2;
		}
		if (meta[1] === "blob") {
			treeBlobs += 1;
		}
		treePaths.push(decodeInventoryName(entry.subarray(tab + 1)));
	}

	// 3. Root-level ephemeral-fixture gate (existing semantics, index scope).
	const rootViolations = findRootFixtureViolations(indexPaths);

	// 4. Portable tracked-path preflight (index AND committed tree).
	const portableInventory = [...new Set([...indexPaths, ...treePaths])];
	const portableViolations = findNonPortableTrackedPaths(portableInventory);

	if (rootViolations.length > 0) {
		process.stderr.write(`${formatRootFixtureViolations(rootViolations)}\n`);
	}
	if (portableViolations.length > 0) {
		process.stderr.write(`${formatNonPortableTrackedPathViolations(portableViolations)}\n`);
	}
	if (rootViolations.length > 0 || portableViolations.length > 0) {
		return 1;
	}

	process.stdout.write(
		`repository-root hygiene gate PASS: ${indexPaths.length} tracked paths, 0 ephemeral root fixtures, ` +
			`0 non-portable tracked paths (committed tree blobs=${treeBlobs}, tree entries=${treePaths.length})\n`,
	);
	return 0;
}

process.exit(main());
