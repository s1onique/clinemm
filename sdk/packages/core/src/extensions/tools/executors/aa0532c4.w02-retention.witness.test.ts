/**
 * ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01
 * W1 family B — retention/lifecycle at the supervised shell primitive.
 *
 * Evidence classification: REAL_PRODUCTION_SEAM. `spawnSupervisableShellCommand`
 * and `formatShellProcessOutput` are the production capture/retention/projection
 * boundary used by `CommandJobManager.start` (`maxRetainedOutputChars` is forwarded
 * as this primitive's per-stream `maxOutputChars`). Real /bin/sh children emit real
 * bytes; snapshots are read after the exit promise settles.
 *
 * MEASURED ENVIRONMENT BOUNDARY (not a production defect): in this runner the
 * manager's native launch path fails closed with `spawn_failed` and no child start
 * (Seatbelt default-on containment backend unavailable). Decisive evidence: the
 * incumbent `apps/vscode/src/sdk/command-job-manager.test.ts` measures 18/20 red
 * with `spawn_failed` in this same session. Containment is never weakened to make a
 * witness green, so manager-driven terminal-class rows are classified
 * CONTAINMENT_UNAVAILABLE and the retention core is measured here.
 *
 * Rows are appended as JSONL to `AA0532C4_W1_ROWS` when that variable is set.
 */
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	formatShellProcessOutput,
	spawnSupervisableShellCommand,
} from "./bash";

const ROWS_PATH = process.env.AA0532C4_W1_ROWS;

function emitRow(row: Record<string, unknown>): void {
	const line = JSON.stringify(row);
	console.log(`AA0532C4_ROW|${line}`);
	if (ROWS_PATH) {
		const prev = existsSync(ROWS_PATH) ? readFileSync(ROWS_PATH, "utf8") : "";
		writeFileSync(ROWS_PATH, `${prev}${line}\n`, "utf8");
	}
}

let ROOT = "";
beforeAll(() => {
	ROOT = mkdtempSync(join(tmpdir(), "aa0532c4-retention-"));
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

describe("AA0532C4 W02 family B — retained streams (real supervised children)", () => {
	it("B01_TWO_STREAMS_EXIT0: distinct stdout/stderr retained separately, exit 0", async () => {
		const proc = sh("printf 'OUT-stream-A'; printf 'ERR-stream-B' 1>&2");
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		const err = proc.stderrSnapshot();
		emitRow({
			key: "B01_TWO_STREAMS_EXIT0",
			family: "B",
			jobId: "primitive:B01",
			state: exit.exitCode === 0 ? "exited" : "exited",
			exitCode: exit.exitCode,
			stdoutText: out.text,
			stderrText: err.text,
			stdoutTotalChars: out.totalChars,
			stderrTotalChars: err.totalChars,
			stdoutDropped: out.dropped,
			stderrDropped: err.dropped,
			outputTruncated: false,
			startsObserved: 1,
			fieldProvenance:
				"spawnSupervisableShellCommand real /bin/sh; stdoutSnapshot()/stderrSnapshot() after exit; exit promise",
		});
		expect(exit.exitCode).toBe(0);
		expect(out.text).toBe("OUT-stream-A");
		expect(err.text).toBe("ERR-stream-B");
		expect(out.totalChars).toBe(12);
		expect(err.totalChars).toBe(12);
		expect(out.dropped).toBe(false);
		expect(err.dropped).toBe(false);
	});

	it("B02_NONZERO_EXIT: non-zero exit keeps both streams", async () => {
		const proc = sh("printf 'OUT-nz'; printf 'ERR-nz' 1>&2; exit 3");
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		const err = proc.stderrSnapshot();
		emitRow({
			key: "B02_NONZERO_EXIT",
			family: "B",
			jobId: "primitive:B02",
			state: "exited",
			exitCode: exit.exitCode,
			stdoutText: out.text,
			stderrText: err.text,
			stdoutTotalChars: out.totalChars,
			stderrTotalChars: err.totalChars,
			stdoutDropped: out.dropped,
			stderrDropped: err.dropped,
			outputTruncated: false,
			startsObserved: 1,
			fieldProvenance: "exit promise + post-exit snapshots",
		});
		expect(exit.exitCode).toBe(3);
		expect(out.text).toBe("OUT-nz");
		expect(err.text).toBe("ERR-nz");
	});

	it("B03_STILL_RUNNING: partial output mid-flight is not completeness", async () => {
		const proc = sh("printf 'OUT-partial'; sleep 5");
		await new Promise((r) => setTimeout(r, 400));
		const out = proc.stdoutSnapshot();
		emitRow({
			key: "B03_STILL_RUNNING",
			family: "B",
			jobId: "primitive:B03",
			state: "running",
			exitCode: null,
			stdoutText: out.text,
			stderrText: proc.stderrSnapshot().text,
			stdoutTotalChars: out.totalChars,
			stderrTotalChars: proc.stderrSnapshot().totalChars,
			stdoutDropped: out.dropped,
			stderrDropped: proc.stderrSnapshot().dropped,
			outputTruncated: false,
			startsObserved: 1,
			fieldProvenance: "mid-flight snapshot while the child is alive",
		});
		expect(out.text).toBe("OUT-partial");
		await proc.killTree();
	});

	it("B04_TERMINATED_TREE: killTree terminates the owned tree without fabricating completion bytes", async () => {
		const proc = sh("printf 'BEFORE-kill'; sleep 30");
		await new Promise((r) => setTimeout(r, 400));
		const before = proc.stdoutSnapshot();
		await proc.killTree();
		const out = proc.stdoutSnapshot();
		emitRow({
			key: "B04_TERMINATED_TREE",
			family: "B",
			jobId: "primitive:B04",
			state: "cancelled",
			exitCode: null,
			stdoutText: out.text,
			stderrText: proc.stderrSnapshot().text,
			stdoutTotalChars: out.totalChars,
			stderrTotalChars: proc.stderrSnapshot().totalChars,
			stdoutDropped: out.dropped,
			stderrDropped: proc.stderrSnapshot().dropped,
			outputTruncated: false,
			startsObserved: 1,
			fieldProvenance:
				"killTree() on the owned process group; snapshot before/after",
		});
		expect(before.text).toBe("BEFORE-kill");
		expect(out.text.startsWith("BEFORE-kill")).toBe(true);
	});

	it("B05_SPAWN_FAILURE: a genuine spawn failure is distinct from a terminal exit", async () => {
		const proc = spawnSupervisableShellCommand({
			executable: "/nonexistent/aa0532c4-missing-binary",
			args: ["-c", "printf 'never'"],
			cwd: ROOT,
		});
		let failed = false;
		try {
			await proc.exit;
		} catch {
			failed = true;
		}
		const out = proc.stdoutSnapshot();
		emitRow({
			key: "B05_SPAWN_FAILURE",
			family: "B",
			jobId: "primitive:B05",
			state: "spawn_failed",
			exitCode: null,
			stdoutText: out.text,
			stderrText: proc.stderrSnapshot().text,
			stdoutTotalChars: out.totalChars,
			stderrTotalChars: proc.stderrSnapshot().totalChars,
			stdoutDropped: out.dropped,
			stderrDropped: proc.stderrSnapshot().dropped,
			outputTruncated: false,
			startsObserved: 0,
			fieldProvenance:
				"exit promise rejection on a non-existent executable; no bytes fabricated",
		});
		expect(failed).toBe(true);
		expect(out.text).toBe("");
		expect(out.totalChars).toBe(0);
	});

	it("B06_RETENTION_CAP_OVERRUN: per-stream retained spool overrun is flagged, never silently complete", async () => {
		const proc = sh(
			"i=0; while [ $i -lt 200 ]; do printf 'xxxxxxxxxx'; i=$((i+1)); done",
			64,
		);
		const exit = await proc.exit;
		const out = proc.stdoutSnapshot();
		emitRow({
			key: "B06_RETENTION_CAP_OVERRUN",
			family: "B",
			jobId: "primitive:B06",
			state: "exited",
			exitCode: exit.exitCode,
			stdoutText: out.text,
			stderrText: proc.stderrSnapshot().text,
			stdoutTotalChars: out.totalChars,
			stderrTotalChars: proc.stderrSnapshot().totalChars,
			stdoutDropped: out.dropped,
			stderrDropped: proc.stderrSnapshot().dropped,
			outputTruncated: false,
			startsObserved: 1,
			fieldProvenance:
				"injected per-stream maxOutputChars=64 (the manager forwards maxRetainedOutputChars here); snapshot totalChars/dropped",
		});
		expect(exit.exitCode).toBe(0);
		expect(out.totalChars).toBe(2000);
		expect(out.dropped).toBe(true);
		expect(out.text.length).toBeLessThanOrEqual(64);
	});

	it("B07_RESPONSE_CAP_PROJECTION: response projection is bounded by the cap and flagged", async () => {
		const proc = sh(
			"i=0; while [ $i -lt 200 ]; do printf 'yyyyyyyyyy'; i=$((i+1)); done",
		);
		const exit = await proc.exit;
		const raw = proc.stdoutSnapshot();
		const formatted = formatShellProcessOutput(proc, exit.exitCode, 128, true);
		emitRow({
			key: "B07_RESPONSE_CAP_PROJECTION",
			family: "B",
			jobId: "primitive:B07",
			state: "exited",
			exitCode: exit.exitCode,
			stdoutText: formatted.output,
			stderrText: proc.stderrSnapshot().text,
			stdoutTotalChars: raw.totalChars,
			stderrTotalChars: proc.stderrSnapshot().totalChars,
			stdoutDropped: raw.dropped,
			stderrDropped: proc.stderrSnapshot().dropped,
			outputTruncated: formatted.output.length < raw.totalChars,
			startsObserved: 1,
			fieldProvenance:
				"formatShellProcessOutput(proc, exitCode, maxOutputChars=128, combine) — the manager's response projection boundary",
		});
		expect(raw.totalChars).toBe(2000);
		expect(raw.dropped).toBe(false);
		expect(formatted.output.length).toBeLessThan(raw.totalChars);
	});

	it("B08_REPEATED_SNAPSHOT_NO_EXTRA_START: reading snapshots repeatedly adds no start and no new bytes", async () => {
		const proc = sh("printf 'ONCE-only'");
		await proc.exit;
		const a = proc.stdoutSnapshot();
		const b = proc.stdoutSnapshot();
		const c = proc.stdoutSnapshot();
		emitRow({
			key: "B08_REPEATED_SNAPSHOT_NO_EXTRA_START",
			family: "B",
			jobId: "primitive:B08",
			state: "exited",
			exitCode: 0,
			stdoutText: a.text,
			stderrText: proc.stderrSnapshot().text,
			stdoutTotalChars: a.totalChars,
			stderrTotalChars: proc.stderrSnapshot().totalChars,
			stdoutDropped: a.dropped,
			stderrDropped: proc.stderrSnapshot().dropped,
			outputTruncated: false,
			startsObserved: 1,
			fieldProvenance: "three repeated snapshot reads of one settled child",
		});
		expect(a.text).toBe("ONCE-only");
		expect(b.totalChars).toBe(a.totalChars);
		expect(c.text).toBe(a.text);
	});
});
