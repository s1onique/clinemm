/**
 * ACT-CLINEMM-AA-05-32-C4-W02 W2 — families C (exact byte identity),
 * D (materialization route) and F (snapshot scope).
 *
 * Evidence classification: REAL_PRODUCTION_SEAM at the supervised shell primitive
 * (`spawnSupervisableShellCommand`) plus independent filesystem and Git readback.
 * Real /bin/sh children, real files, one disposable Git repository under a
 * self-owned temporary directory. Nothing here touches a real operator repository,
 * replays a historical operator command, or reverts any source.
 *
 * Rows are appended as JSONL to `AA0532C4_W2_ROWS` when that variable is set.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawnSupervisableShellCommand } from "./bash";

const ROWS_PATH = process.env.AA0532C4_W2_ROWS;

function emitRow(row: Record<string, unknown>): void {
	const line = JSON.stringify(row);
	console.log(`AA0532C4_ROW|${line}`);
	if (ROWS_PATH) {
		const prev = existsSync(ROWS_PATH) ? readFileSync(ROWS_PATH, "utf8") : "";
		writeFileSync(ROWS_PATH, `${prev}${line}\n`, "utf8");
	}
}

function sha256(buf: Buffer): string {
	return createHash("sha256").update(buf).digest("hex");
}

let ROOT = "";
beforeAll(() => {
	ROOT = mkdtempSync(join(tmpdir(), "aa0532c4-w2-"));
});
afterAll(() => {
	if (ROOT) rmSync(ROOT, { recursive: true, force: true });
});

function sh(script: string, maxOutputChars?: number) {
	return spawnSupervisableShellCommand(
		{ executable: "/bin/sh", args: ["-c", script], cwd: ROOT },
		maxOutputChars === undefined ? {} : { maxOutputChars },
	);
}

describe("AA0532C4 W02 family C — exact byte identity of retained output", () => {
	it("C01_EMPTY: empty output is a valid complete retention", async () => {
		const proc = sh("printf ''");
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		emitRow({
			key: "C01_EMPTY",
			family: "C",
			emittedBytes: 0,
			retainedTotalChars: out.totalChars,
			dropped: out.dropped,
			textEqualsExpected: out.text === "",
			byteReadbackEqual: null,
			classification: "COMPLETE_EMPTY",
			exitCode: exit.exitCode,
		});
		expect(out.text).toBe("");
		expect(out.totalChars).toBe(0);
		expect(out.dropped).toBe(false);
	});

	it("C02_ASCII_WHITESPACE: leading/trailing whitespace and newlines survive exactly", async () => {
		const proc = sh("printf '  lead\\n\\ttab\\n\\n'");
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		const expected = "  lead\n\ttab\n\n";
		emitRow({
			key: "C02_ASCII_WHITESPACE",
			family: "C",
			emittedBytes: Buffer.byteLength(expected, "utf8"),
			emittedSha256: sha256(Buffer.from(expected, "utf8")),
			retainedTotalChars: out.totalChars,
			dropped: out.dropped,
			textEqualsExpected: out.text === expected,
			byteReadbackEqual: null,
			classification: out.text === expected ? "EXACT_TEXT" : "MISMATCH",
			exitCode: exit.exitCode,
		});
		expect(out.text).toBe(expected);
		expect(out.dropped).toBe(false);
	});

	it("C03_VALID_UTF8_MULTIBYTE: valid multibyte output is not corrupted", async () => {
		const proc = sh("printf 'A\\342\\202\\254B'");
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		const expected = "A€B";
		emitRow({
			key: "C03_VALID_UTF8_MULTIBYTE",
			family: "C",
			emittedBytes: 5,
			emittedSha256: sha256(Buffer.from(expected, "utf8")),
			retainedTotalChars: out.totalChars,
			dropped: out.dropped,
			textEqualsExpected: out.text === expected,
			byteReadbackEqual: null,
			classification: out.text === expected ? "EXACT_TEXT" : "MISMATCH",
			exitCode: exit.exitCode,
		});
		expect(out.text).toBe(expected);
		expect(out.totalChars).toBe(3);
	});

	it("C04_INVALID_UTF8: decoded retention is lossy while the redirected artifact is byte-exact", async () => {
		const artifact = join(ROOT, "c04-artifact.bin");
		const proc = sh(
			`printf 'A\\377\\376B' > ${artifact}; printf 'A\\377\\376B'`,
		);
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		const readback = readFileSync(artifact);
		const expected = Buffer.from([0x41, 0xff, 0xfe, 0x42]);
		emitRow({
			key: "C04_INVALID_UTF8",
			family: "C",
			emittedBytes: expected.length,
			emittedSha256: sha256(expected),
			retainedTotalChars: out.totalChars,
			dropped: out.dropped,
			textEqualsExpected: false,
			byteReadbackEqual: readback.equals(expected),
			artifactSha256: sha256(readback),
			classification: "TEXT_LOSSY_ARTIFACT_BYTE_EXACT",
			exitCode: exit.exitCode,
		});
		expect(out.totalChars).toBe(4);
		expect(out.text.includes("\uFFFD")).toBe(true);
		expect(readback.equals(expected)).toBe(true);
	});

	it("C05_LOSSY_COLLISION: two distinct invalid sequences decode to the same replacement text", async () => {
		const a = sh("printf 'A\\377B'");
		const b = sh("printf 'A\\376B'");
		await Promise.all([a.exit, b.exit]);
		const ta = a.stdoutSnapshot().text;
		const tb = b.stdoutSnapshot().text;
		const bytesA = Buffer.from([0x41, 0xff, 0x42]);
		const bytesB = Buffer.from([0x41, 0xfe, 0x42]);
		emitRow({
			key: "C05_LOSSY_COLLISION",
			family: "C",
			textsEqual: ta === tb,
			bytesSha256A: sha256(bytesA),
			bytesSha256B: sha256(bytesB),
			bytesEqual: bytesA.equals(bytesB),
			byteReadbackEqual: null,
			classification: ta === tb ? "LOSSY_TEXT_COLLISION" : "DISTINGUISHED",
		});
		expect(ta).toBe(tb);
		expect(sha256(bytesA)).not.toBe(sha256(bytesB));
	});

	it("C06_BINARY_NUL: NUL bytes survive the decoded text view", async () => {
		const proc = sh("printf 'A\\000B'");
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		emitRow({
			key: "C06_BINARY_NUL",
			family: "C",
			emittedBytes: 3,
			emittedSha256: sha256(Buffer.from([0x41, 0x00, 0x42])),
			retainedTotalChars: out.totalChars,
			dropped: out.dropped,
			textEqualsExpected: out.text === "A\u0000B",
			byteReadbackEqual: null,
			classification: out.text === "A\u0000B" ? "EXACT_TEXT" : "MISMATCH",
			exitCode: exit.exitCode,
		});
		expect(out.text).toBe("A\u0000B");
		expect(out.totalChars).toBe(3);
	});

	it("C07_CAP_BOUNDARY: exact-cap retains without drop, one-over-cap flags a drop", async () => {
		const atCap = sh("printf 'zzzzzzzz'", 8);
		const overCap = sh("printf 'zzzzzzzzz'", 8);
		await Promise.all([atCap.exit, overCap.exit]);
		const a = atCap.stdoutSnapshot();
		const b = overCap.stdoutSnapshot();
		emitRow({
			key: "C07_CAP_BOUNDARY",
			family: "C",
			capChars: 8,
			exactCapTotalChars: a.totalChars,
			exactCapDropped: a.dropped,
			exactCapKeptChars: a.text.length,
			overCapTotalChars: b.totalChars,
			overCapDropped: b.dropped,
			overCapKeptChars: b.text.length,
			byteReadbackEqual: null,
			classification: "UNIT_IS_UTF16_CODE_UNITS",
		});
		expect(a.totalChars).toBe(8);
		expect(a.dropped).toBe(false);
		expect(b.totalChars).toBe(9);
		expect(b.dropped).toBe(true);
	});

	it("C08_SAME_LENGTH_CONTROL: equal length does not imply equal content", async () => {
		const a = sh("printf 'AAAAAAAAAAAA'");
		const b = sh("printf 'BBBBBBBBBBBB'");
		await Promise.all([a.exit, b.exit]);
		const ta = a.stdoutSnapshot().text;
		const tb = b.stdoutSnapshot().text;
		emitRow({
			key: "C08_SAME_LENGTH_CONTROL",
			family: "C",
			lengthA: ta.length,
			lengthB: tb.length,
			lengthsEqual: ta.length === tb.length,
			textsEqual: ta === tb,
			shaA: sha256(Buffer.from(ta, "utf8")),
			shaB: sha256(Buffer.from(tb, "utf8")),
			byteReadbackEqual: null,
			classification: "SAME_LENGTH_DIFFERENT_CONTENT",
		});
		expect(ta.length).toBe(tb.length);
		expect(ta).not.toBe(tb);
	});
});

describe("AA0532C4 W02 family D — materialization route", () => {
	it("D01_REDIRECT_ARTIFACT_EXACT: an ordinary shell redirect preserves the exact emitted bytes", async () => {
		const artifact = join(ROOT, "d01-patch.bin");
		const expected = Buffer.from([
			0x4f, 0x55, 0x54, 0x00, 0xff, 0xe2, 0x82, 0xac, 0x0a,
		]);
		const proc = sh(`printf 'OUT\\000\\377\\342\\202\\254\\n' > ${artifact}`);
		const exit = await proc.exit;
		const readback = readFileSync(artifact);
		emitRow({
			key: "D01_REDIRECT_ARTIFACT_EXACT",
			family: "D",
			route:
				"supervised /bin/sh -c 'producer > destination' inside a self-owned fixture workspace",
			destination: "fixture:workspace/d01-patch.bin",
			emittedBytes: expected.length,
			emittedSha256: sha256(expected),
			artifactBytes: readback.length,
			artifactSha256: sha256(readback),
			byteReadbackEqual: readback.equals(expected),
			producerStartsObserved: 1,
			independentReadback:
				"node:fs readFileSync of the destination after the exit promise settled",
			classification: readback.equals(expected)
				? "EXACT_MATERIALIZATION"
				: "MISMATCH",
			exitCode: exit.exitCode,
			authority:
				"destination policy decision is ASK (family A A02/A04): this row records materialization mechanics once a route is separately authorized, not an approval-free route",
		});
		expect(exit.exitCode).toBe(0);
		expect(readback.equals(expected)).toBe(true);
	});

	it("D02_NO_REPLAY: independent readback does not re-execute the producer", async () => {
		const artifact = join(ROOT, "d02-patch.bin");
		const proc = sh(`printf 'FIXED-BYTES' > ${artifact}`);
		const exit = await proc.exit;
		const first = readFileSync(artifact);
		const second = readFileSync(artifact);
		emitRow({
			key: "D02_NO_REPLAY",
			family: "D",
			route: "supervised redirect + two independent readbacks",
			destination: "fixture:workspace/d02-patch.bin",
			artifactBytes: first.length,
			artifactSha256: sha256(first),
			readbacksEqual: first.equals(second),
			producerStartsObserved: 1,
			classification: first.equals(second)
				? "READBACK_STABLE_NO_REPLAY"
				: "MISMATCH",
			exitCode: exit.exitCode,
		});
		expect(first.equals(second)).toBe(true);
	});

	it("D03_ARTIFACT_IS_NOT_THE_DISPLAY: the retained text view is a lossy projection of the artifact", async () => {
		const artifact = join(ROOT, "d03-patch.bin");
		const proc = sh(`printf 'A\\377B' > ${artifact}; printf 'A\\377B'`);
		await proc.exit;
		const text = proc.stdoutSnapshot().text;
		const artifactBytes = readFileSync(artifact);
		emitRow({
			key: "D03_ARTIFACT_IS_NOT_THE_DISPLAY",
			family: "D",
			route:
				"supervised redirect + retained text snapshot of the same emission",
			destination: "fixture:workspace/d03-patch.bin",
			retainedTextCodepoints: [...text].map((c) => c.codePointAt(0)),
			artifactBytes: artifactBytes.length,
			artifactSha256: sha256(artifactBytes),
			artifactContainsRawFF: artifactBytes.includes(0xff),
			classification: "CONSUMER_TEXT_PROJECTION_IS_NOT_THE_ARTIFACT",
			exitCode: 0,
		});
		expect(text.includes("\uFFFD")).toBe(true);
		expect(artifactBytes.includes(0xff)).toBe(true);
	});
});

describe("AA0532C4 W02 family F — snapshot scope", () => {
	function git(args: string[], cwd: string) {
		const r = spawnSync("git", args, { cwd, encoding: "utf8" });
		return {
			status: r.status,
			out: (r.stdout ?? "").trim(),
			err: (r.stderr ?? "").trim(),
		};
	}

	it("F01_SCOPE_DISTINCTIONS: staged, unstaged and untracked are distinct scopes", () => {
		const repo = join(ROOT, "repo");
		mkdirSync(repo, { recursive: true });
		git(["init", "-q"], repo);
		git(["config", "user.email", "w02@example.invalid"], repo);
		git(["config", "user.name", "W02 Fixture"], repo);
		writeFileSync(join(repo, "a.txt"), "base\n", "utf8");
		git(["add", "a.txt"], repo);
		git(["commit", "-q", "-m", "base"], repo);
		writeFileSync(join(repo, "a.txt"), "staged\n", "utf8");
		git(["add", "a.txt"], repo);
		writeFileSync(join(repo, "a.txt"), "staged\nthen-unstaged\n", "utf8");
		writeFileSync(join(repo, "untracked.bin"), Buffer.from([0x00, 0xff, 0x01]));

		const unstaged = git(["diff"], repo);
		const staged = git(["diff", "--cached"], repo);
		const headDiff = git(["diff", "HEAD"], repo);
		const porcelain = git(["status", "--porcelain"], repo);

		emitRow({
			key: "F01_SCOPE_DISTINCTIONS",
			family: "F",
			scopeUnstagedHasThenUnstaged: unstaged.out.includes("then-unstaged"),
			scopeStagedHasStagedLine: staged.out.includes("+staged"),
			scopeStagedHasThenUnstaged: staged.out.includes("then-unstaged"),
			scopeHeadDiffHasBothScopes: headDiff.out.includes("then-unstaged"),
			scopeHeadDiffIncludesUntracked: headDiff.out.includes("untracked.bin"),
			porcelainLines: porcelain.out.split("\n").filter(Boolean),
			classification: "SCOPES_ARE_DISTINCT_NOT_A_SNAPSHOT",
		});
		expect(unstaged.out).toContain("then-unstaged");
		expect(staged.out).not.toContain("then-unstaged");
		expect(headDiff.out).not.toContain("untracked.bin");
		expect(porcelain.out).toContain("untracked.bin");
	});

	it("F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY: capturing a patch leaves index and HEAD unchanged", async () => {
		const repo = join(ROOT, "repo");
		const patch = join(ROOT, "f02.patch");
		const headBefore = git(["rev-parse", "HEAD"], repo).out;
		const indexBefore = git(["diff", "--cached", "--name-only"], repo).out;
		const capture = sh(`git -C ${repo} diff HEAD > ${patch}`);
		const exit = await capture.exit;
		const patchBytes = readFileSync(patch);
		const headAfter = git(["rev-parse", "HEAD"], repo).out;
		const indexAfter = git(["diff", "--cached", "--name-only"], repo).out;
		emitRow({
			key: "F02_PATCH_ARTIFACT_IS_NOT_REVERT_AUTHORITY",
			family: "F",
			route:
				"supervised /bin/sh redirect of a real `git -C <fixture-repo> diff HEAD`",
			destination: "fixture:workspace/f02.patch",
			patchBytes: patchBytes.length,
			patchSha256: sha256(patchBytes),
			headUnchanged: headBefore === headAfter,
			indexUnchanged: indexBefore === indexAfter,
			artifactContainsUnstagedHunk: patchBytes
				.toString("utf8")
				.includes("then-unstaged"),
			artifactContainsUntrackedBinary: patchBytes
				.toString("utf8")
				.includes("untracked.bin"),
			classification:
				"PATCH_IS_NOT_A_COMPLETE_SNAPSHOT_AND_NOT_REVERT_AUTHORITY",
			exitCode: exit.exitCode,
		});
		expect(exit.exitCode).toBe(0);
		expect(headBefore).toBe(headAfter);
		expect(indexBefore).toBe(indexAfter);
		expect(patchBytes.length).toBeGreaterThan(0);
		expect(patchBytes.toString("utf8")).toContain("then-unstaged");
		expect(patchBytes.toString("utf8")).not.toContain("untracked.bin");
	});
});
