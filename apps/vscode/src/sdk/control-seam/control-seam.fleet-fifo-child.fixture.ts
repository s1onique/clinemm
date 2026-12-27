/**
 * ACT-CLINEMM-LRI-01-C1-C1-RESIDUAL-BOUNDARY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * A DISPOSABLE SUBPROCESS WITNESS for the fleet PRIVATE-FILE and CLEANUP
 * boundaries. It is NOT a test file (it does not match `*.test.ts`): the
 * residual boundary tests SPAWN it so that a blocking or symlink-following
 * read can never hang the main test runner.
 *
 * Real filesystem operations only: the caller supplies an owned fixture path
 * (a private regular file, a FIFO, a symlink, …) inside a disposable root.
 * Nothing under a real user fleet root is ever touched.
 *
 * Protocol: the child writes `ENTER\n` to the report file BEFORE it performs
 * the operation, then APPENDS one `RESULT {json}` line. A child that blocks
 * inside the operation therefore leaves only `ENTER` behind, which is an
 * unambiguous blocked-read observation (never reported as success).
 */

import { appendFileSync, writeFileSync } from "node:fs"

import { readControlSeamFleetPrivateFile } from "./control-seam-fleet-paths"
import { removeControlSeamFleetInstanceDir, withdrawControlSeamFleetDescriptor } from "./control-seam-fleet-registry"

const mode = process.env.LRI01C1C1_MODE
const root = process.env.LRI01C1C1_ROOT
const target = process.env.LRI01C1C1_TARGET
const instanceId = process.env.LRI01C1C1_ID
const reportPath = process.env.LRI01C1C1_REPORT
const maxBytes = Number(process.env.LRI01C1C1_MAX_BYTES ?? "4096")

if (!reportPath || !mode) {
	process.exit(2)
}

writeFileSync(reportPath, "ENTER\n", "utf8")

function report(payload: Record<string, unknown>): void {
	appendFileSync(reportPath as string, `RESULT ${JSON.stringify(payload)}\n`, "utf8")
}

if (mode === "read-private-file") {
	if (!target) {
		process.exit(2)
	}
	try {
		const content = readControlSeamFleetPrivateFile(target, maxBytes)
		report({ outcome: "accepted", bytes: Buffer.byteLength(content, "utf8") })
	} catch (error) {
		report({ outcome: "refused", reason: (error as { reason?: string }).reason ?? "unknown" })
	}
	process.exit(0)
}

if (mode === "withdraw") {
	if (!root || !instanceId) {
		process.exit(2)
	}
	report({ outcome: withdrawControlSeamFleetDescriptor(root, instanceId) ? "removed" : "left" })
	process.exit(0)
}

if (mode === "remove-dir") {
	if (!root || !instanceId) {
		process.exit(2)
	}
	report({ outcome: removeControlSeamFleetInstanceDir(root, instanceId) ? "removed" : "left" })
	process.exit(0)
}

process.exit(3)
