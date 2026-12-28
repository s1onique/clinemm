/**
 * ACT-CLINEMM-ACE-02-C2 — fresh compiled-oracle run.
 * Executes `dafny run --target:py` on the correspondence harness and retains
 * the raw child stdout plus the observed child disposition.
 *
 * Usage: bun ace02c2.oracle-run.ts <raw-output.txt> [receipt.json]
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const HARNESS =
	"/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth/tools/formal-verification/verification/ace02c2.correspondence-harness.dfy";
const [RAW, RECEIPT] = process.argv.slice(2);

const child = spawnSync("dafny", ["run", "--target:py", HARNESS], {
	encoding: "utf8",
});
const stdout = child.stdout ?? "";
if (RAW !== undefined && RAW !== "") writeFileSync(RAW, stdout);
const receipt = {
	harness: HARNESS,
	command: ["dafny", "run", "--target:py", HARNESS],
	childStatus: child.status,
	childSignal: child.signal,
	childError: child.error ? String(child.error) : null,
	stdoutBytes: stdout.length,
	stdout,
};
if (RECEIPT !== undefined && RECEIPT !== "") {
	writeFileSync(RECEIPT, `${JSON.stringify(receipt, null, 2)}\n`);
}
console.log(
	JSON.stringify({ childStatus: child.status, stdoutBytes: stdout.length }),
);
process.exit(child.status === 0 ? 0 : 1);
