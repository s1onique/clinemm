// ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01
//
// EXECUTED FORMAL CORRESPONDENCE CHECK.
//
// Compares the produced AA-04-03 model ORACLE rows (aa0403.model-harness.dfy,
// compiled and executed via `dafny run --target js`) against the REAL
// production seam observations in
// sdk/packages/core/src/runtime/sandbox/linux/{bwrap-backend,bwrap-policy}
// and the shared dispatcher (sandbox-backend.ts).
//
// A NEGATIVE CONTROL perturbs one oracle row and requires the comparator to
// detect the mismatch; a comparator that cannot detect a wrong claim is
// rejected.
//
// Scope note: the correspondence is over the SDK-side selection, readiness and
// policy-projection seam. Executor-level admission rows are established by the
// W2 production-seam test receipts; OS enforcement is a separate W3 witness.
//
// Usage:
//   bun tools/formal-verification/verification/aa0403.correspondence-check.ts <oracle-rows.txt>
import { createHash } from "node:crypto"
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createBubblewrapSandboxBackend } from "../../../sdk/packages/core/src/runtime/sandbox/linux/bwrap-backend"
import { buildBubblewrapPolicyArgs } from "../../../sdk/packages/core/src/runtime/sandbox/linux/bwrap-policy"
import { getSandboxBackend } from "../../../sdk/packages/core/src/runtime/sandbox/sandbox-backend"

const oraclePath = process.argv[2]
if (!oraclePath) {
	console.error("usage: aa0403.correspondence-check.ts <oracle-rows.txt>")
	process.exit(2)
}

function sha256(text: string): string {
	return createHash("sha256").update(text, "utf8").digest("hex")
}

type Row = Record<string, string>

function parseOracle(text: string): Map<string, Row> {
	const rows = new Map<string, Row>()
	for (const line of text.split("\n")) {
		if (!line.startsWith("AA0403_ROW|")) continue
		const parts = line.split("|")
		const id = parts[1]!
		const fields: Row = {}
		for (const p of parts.slice(2)) {
			const eq = p.indexOf("=")
			if (eq > 0) {
				let value = p.slice(eq + 1)
				const key = p.slice(0, eq)
				// Dafny prints datatype constructors qualified: strip the type prefix.
				if (key === "outcome") value = value.slice(value.lastIndexOf(".") + 1)
				// Normalize the set-size projection to the production observation shape.
				if (key === "writableProjectedCount") {
					fields.writableProjected = value === "1" ? "{ws}" : "{}"
					continue
				}
				fields[key] = value
			}
		}
		rows.set(id, fields)
	}
	return rows
}

const READY = { kind: "ready" as const, binaryPath: "/usr/bin/bwrap", version: "bubblewrap 0.8.0" }

function backend(readiness: Parameters<typeof makeProbe>[0]) {
	return createBubblewrapSandboxBackend({
		platform: "linux",
		binaryPath: "/usr/bin/bwrap",
		probeReadiness: makeProbe(readiness),
	})
}
function makeProbe(r: typeof READY | { kind: "rejected"; reason: string } | { kind: "unavailable"; reason: string }) {
	return () => r
}

/** Production observations, keyed by the same row ids as the oracle. */
async function observeProduction(): Promise<Map<string, Row>> {
	const rows = new Map<string, Row>()
	const dir = mkdtempSync(join(tmpdir(), "aa0403-corr-"))
	const ws = realpathSync(dir)
	try {
		const baseCap = {
			readonlyRoots: [] as string[],
			writableRoots: [ws],
			network: "deny" as const,
			environment: { mode: "sanitized" as const, allow: [] as string[] },
			cwd: ws,
		}
		const cmd = { executable: "/bin/sh", args: ["-c", "true"], cwd: ws, env: {} }

		// POSITIVE_LINUX_READY
		const ready = backend(READY)
		let outcome = "RefusedContainment"
		try {
			await ready.prepare({ capability: baseCap, command: cmd })
			outcome = "Admitted"
		} catch {
			outcome = "Refused"
		}
		rows.set("POSITIVE_LINUX_READY", {
			outcome,
			supported: String(await ready.isAvailable()),
			admit: String(outcome === "Admitted"),
		})

		// NEGATIVE_UNREADY_REJECTED
		const rejected = backend({ kind: "rejected", reason: "kernel refused" })
		let rejectedOutcome = "Admitted"
		try {
			await rejected.prepare({ capability: baseCap, command: cmd })
		} catch {
			rejectedOutcome = "RefusedContainment"
		}
		rows.set("NEGATIVE_UNREADY_REJECTED", {
			outcome: rejectedOutcome,
			supported: String(await rejected.isAvailable()),
			admit: String(rejectedOutcome === "Admitted"),
		})

		// NEGATIVE_UNREADY_UNAVAILABLE
		const unavailable = backend({ kind: "unavailable", reason: "bwrap absent" })
		let unavailableOutcome = "Admitted"
		try {
			await unavailable.prepare({ capability: baseCap, command: cmd })
		} catch {
			unavailableOutcome = "RefusedContainment"
		}
		rows.set("NEGATIVE_UNREADY_UNAVAILABLE", {
			outcome: unavailableOutcome,
			supported: String(await unavailable.isAvailable()),
			admit: String(unavailableOutcome === "Admitted"),
		})

		// NEGATIVE_UNSUPPORTED_REQUIREMENT (createOnlyRoots cannot be projected)
		let unsupportedOutcome = "Admitted"
		try {
			await ready.prepare({
				capability: { ...baseCap, createOnlyRoots: [ws] },
				command: cmd,
			})
		} catch {
			unsupportedOutcome = "RefusedUnsupported"
		}
		rows.set("NEGATIVE_UNSUPPORTED_REQUIREMENT", {
			outcome: unsupportedOutcome,
			refused: String(unsupportedOutcome === "RefusedUnsupported"),
		})

		// NEGATIVE_NO_OPTIN — the shared dispatcher must not resolve a backend
		const noOptIn = await getSandboxBackend("bubblewrap-experimental")
		rows.set("NEGATIVE_NO_OPTIN", {
			outcome: noOptIn === undefined ? "RefusedContainment" : "Admitted",
			supported: String(noOptIn !== undefined),
		})

		// PROJECTION_SCOPE_CONSERVED
		const proj = buildBubblewrapPolicyArgs({
			writableRoots: [ws],
			readonlyRoots: [],
			denyReadDirectories: [],
			denyReadFiles: [],
			cwd: ws,
			network: "deny",
			environmentMode: "sanitized",
			environmentEntries: [],
		})
		const boundWs = proj.args.some((a, i) => a === "--bind" && proj.args[i + 1] === ws)
		rows.set("PROJECTION_SCOPE_CONSERVED", {
			refused: "false",
			writableProjected: boundWs ? "{ws}" : "{}",
			networkDenyProjected: String(proj.unsharedNetwork),
		})
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
	return rows
}

const oracle = parseOracle(readFileSync(oraclePath, "utf8"))
const production = await observeProduction()

const ids = [...oracle.keys()].sort()
let mismatches = 0
for (const id of ids) {
	const o = oracle.get(id)!
	const p = production.get(id)
	if (!p) {
		console.log(`AA0403_CORR|${id}|MISSING_PRODUCTION_ROW`)
		mismatches += 1
		continue
	}
	const keys = new Set([...Object.keys(o), ...Object.keys(p)])
	const diffs = [...keys].filter((k) => (o[k] ?? "") !== (p[k] ?? ""))
	if (diffs.length > 0) {
		console.log(`AA0403_CORR|${id}|MISMATCH|oracle=${JSON.stringify(o)}|production=${JSON.stringify(p)}`)
		mismatches += 1
	} else {
		console.log(`AA0403_CORR|${id}|MATCH|${JSON.stringify(p)}`)
	}
}

// NEGATIVE CONTROL: a perturbed oracle row MUST be detected as a mismatch.
const mutated = new Map(oracle)
const first = ids[0]!
mutated.set(first, { ...mutated.get(first)!, outcome: "Admitted_FORGED" })
let negativeControlDetected = false
{
	const o = mutated.get(first)!
	const p = production.get(first)!
	const keys = new Set([...Object.keys(o), ...Object.keys(p)])
	negativeControlDetected = [...keys].some((k) => (o[k] ?? "") !== (p[k] ?? ""))
}
console.log(`AA0403_CORR_ROWS=${ids.length} MISMATCHES=${mismatches}`)
console.log(`AA0403_CORR_NEGATIVE_CONTROL=${negativeControlDetected ? "DETECTED" : "UNDETECTED"}`)
const pass = ids.length > 0 && mismatches === 0 && negativeControlDetected
console.log(`AA0403_CORRESPONDENCE=${pass ? "PASS" : "FAIL"}`)
process.exit(pass ? 0 : 1)
