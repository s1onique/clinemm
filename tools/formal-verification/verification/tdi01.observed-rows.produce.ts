// ACT-CLINEMM-TDI-01-DETERMINISTIC-TOOLCHAIN-INJECTION-AND-EXECUTION-CONTEXT-PARITY-01
//
// REAL PRODUCTION RECEIVING-PATH OBSERVED ROWS.
//
// Drives the REAL production modules (never a copy, never an oracle):
//   - apps/vscode/src/sdk/toolchain-dependency-binding.ts
//       createHostToolchainBindingProvider — the host-owned resolution
//   - sdk/packages/core/src/runtime/sandbox/environment.ts
//       materializeEnvironment — the sanitized child environment, incl. the
//       TDI-01 step 3b toolchain projection
//
// Emits TDI01_OBS rows that the comparator diffs against the COMPILED model's
// TDI01_ROW oracle rows. No oracle logic lives here: each row is the ACTUAL
// return value of the production function for the REAL filesystem fixture.
//
// Usage: bun tdi01.observed-rows.produce.ts [outfile]
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import { createHostToolchainBindingProvider } from "../../../apps/vscode/src/sdk/toolchain-dependency-binding"
import { materializeEnvironment } from "../../../sdk/packages/core/src/runtime/sandbox/environment"

const outFile = process.argv[2]

const rows: string[] = []
const emit = (key: string, fields: Record<string, string>): void => {
	const body = Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")
	rows.push(`TDI01_OBS|${key}|origin=production_observed|${body}`)
}

/** Normalize a production reason token (`tool_missing:node`) to its base class. */
const reasonBase = (reason: string): string => reason.split(":")[0] ?? reason

const root = mkdtempSync(path.join(tmpdir(), "tdi01-obs-"))
try {
	const admitted = path.join(root, "admitted")
	const admittedB = path.join(root, "admitted-b")
	const foreign = path.join(root, "foreign")
	for (const d of [admitted, admittedB, foreign]) {
		require("node:fs").mkdirSync(d, { recursive: true })
	}
	const writeNode = (dir: string, body: string): void => {
		const p = path.join(dir, "node")
		writeFileSync(p, `#!/bin/sh\necho ${body}\n`, "utf8")
		chmodSync(p, 0o755)
	}
	writeNode(admitted, "v22.11.0")

	// --- F1 resolution outcomes (REAL provider) ---------------------------
	const unique = createHostToolchainBindingProvider({ pathProjection: [admitted], required: [{ tool: "node" }] })
	emit("RES-UNIQUE", {
		resolution: unique.resolve().kind === "resolved" ? "RESOLVED" : "UNEXPECTED",
	})

	// SUPERSEDED (P0.2 / R02): the predecessor row RES-EMPTY-REQUIREMENTS recorded
	// "an EMPTY required inventory resolves" — the very defect this ACT repaired.
	// Production now fails closed, so the predecessor key is intentionally NO
	// LONGER emitted and is replaced by the successor key C02-EMPTY-INVENTORY
	// (emitted in the C1 block below). The comparator enforces the supersession
	// EXPLICITLY rather than silently dropping the row.


	const missing = createHostToolchainBindingProvider({ pathProjection: [admittedB], required: [{ tool: "node" }] })
	const missingRes = missing.resolve()
	emit("RES-MISSING", {
		resolution:
			missingRes.kind === "unavailable"
				? `UNAVAILABLE:${reasonBase(missingRes.reason)}`
				: "UNEXPECTED",
	})

	writeNode(admittedB, "v9.9.9")
	const ambiguous = createHostToolchainBindingProvider({
		pathProjection: [admitted, admittedB],
		required: [{ tool: "node" }],
	})
	const ambRes = ambiguous.resolve()
	emit("RES-AMBIGUOUS", {
		resolution:
			ambRes.kind === "unavailable"
				? `UNAVAILABLE:${reasonBase(ambRes.reason)}`
				: "UNEXPECTED",
	})

	// a real `node` executable exists ONLY outside the admitted projection
	writeNode(foreign, "v22.11.0")
	const foreignProj = createHostToolchainBindingProvider({
		pathProjection: [path.join(root, "empty")],
		required: [{ tool: "node" }],
	})
	require("node:fs").mkdirSync(path.join(root, "empty"), { recursive: true })
	const foreignRes = foreignProj.resolve()
	emit("RES-FOREIGN-DIR-DOES-NOT-RESOLVE", {
		resolution:
			foreignRes.kind === "unavailable"
				? `UNAVAILABLE:${reasonBase(foreignRes.reason)}`
				: "UNEXPECTED",
	})

	// --- F4 environment materialization (REAL materializeEnvironment) -----
	const allowList = ["PATH", "HOME", "LANG"]
	const parentEnv = {
		PATH: "/ambient/bin",
		AWS_SECRET_ACCESS_KEY: "x",
		HOME: "/h",
		LANG: "C",
	} as NodeJS.ProcessEnv
	const projected = materializeEnvironment(
		{ mode: "sanitized", allow: allowList },
		{ parentEnv, toolchainPathProjection: [admitted] },
	)
	emit("ENV-PROJECTION-WINS", { pathIsProjection: projected.PATH === admitted ? "true" : "false" })
	// THE DECISION: is the ambient secret VALUE present in the child env?
	// (production may emit an empty-string placeholder for a secret-shaped name;
	// an empty value is NOT a leak)
	const secretValue = projected.AWS_SECRET_ACCESS_KEY
	emit("ENV-NO-AMBIENT-SECRET", {
		leaked: typeof secretValue === "string" && secretValue.length > 0 ? "true" : "false",
	})
	const legacy = materializeEnvironment({ mode: "sanitized", allow: allowList }, { parentEnv })
	emit("ENV-LEGACY-AMBIENT-PATH", { pathIsAmbient: legacy.PATH === "/ambient/bin" ? "true" : "false" })

	// --- C1 SUCCESSOR rows (REAL provider, REAL ephemeral fixture) ----------
	// These are the production counterparts of the successor oracle rows added
	// to tdi01.correspondence-harness.dfy. Each drives the real
	// createHostToolchainBindingProvider over the real filesystem fixture.
	const reqPinned = [{ tool: "node", expectedVersion: "v22.11.0" }]
	const resolveOf = (p: ReturnType<typeof createHostToolchainBindingProvider>): string => {
		const r = p.resolve()
		return r.kind === "resolved" ? "RESOLVED" : `UNAVAILABLE:${reasonBase(r.reason)}`
	}

	// C01 composition — a CONFIGURED selection reaches the provider decision
	emit("C01-CONFIGURED-RESOLVED", {
		compose: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	emit("C01-CONFIGURED-UNAVAILABLE", {
		compose: resolveOf(createHostToolchainBindingProvider({ pathProjection: [admitted], required: [] })),
	})

	// C02 exact identity
	emit("C02-PINNED-MATCH", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	emit("C02-WRONG-IDENTITY", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({ pathProjection: [admittedB], required: reqPinned }),
		),
	})
	emit("C02-EMPTY-INVENTORY", {
		resolution: resolveOf(createHostToolchainBindingProvider({ pathProjection: [admitted], required: [] })),
	})
	emit("C02-EMPTY-PROJECTION", {
		resolution: resolveOf(createHostToolchainBindingProvider({ pathProjection: [], required: reqPinned })),
	})
	emit("C02-UNPINNED-LEGACY", {
		resolution: resolveOf(
			createHostToolchainBindingProvider({
				pathProjection: [admittedB],
				required: [{ tool: "node" }],
			}),
		),
	})

	// --- C03 projection safety (REAL resolver decisions) -------------------
	// ACCEPTED  == the real resolver qualified from this projection
	// REJECTED  == the real resolver refused with a toolchain_projection_* reason
	const projDecision = (
		p: ReturnType<typeof createHostToolchainBindingProvider>,
	): string => {
		const r = p.resolve()
		if (r.kind === "resolved") return "ACCEPTED"
		const base = reasonBase(r.reason)
		return base.startsWith("toolchain_projection_") ? "REJECTED" : `UNAVAILABLE:${base}`
	}

	emit("C03-CANONICAL-ACCEPTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: [admitted], required: reqPinned }),
		),
	})
	emit("C03-RELATIVE-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({
				pathProjection: ["relative/bin"],
				required: reqPinned,
			}),
		),
	})
	emit("C03-EMPTY-ENTRY-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: [""], required: reqPinned }),
		),
	})
	emit("C03-SEPARATOR-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: ["/a:/b"], required: reqPinned }),
		),
	})
	emit("C03-ALIAS-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({
				pathProjection: [admitted, admitted],
				required: reqPinned,
			}),
		),
	})
	const writableDir = path.join(root, "writable")
	require("node:fs").mkdirSync(writableDir, { recursive: true })
	chmodSync(writableDir, 0o777)
	writeNode(writableDir, "v22.11.0")
	emit("C03-WRITABLE-REJECTED", {
		projection: projDecision(
			createHostToolchainBindingProvider({ pathProjection: [writableDir], required: reqPinned }),
		),
	})

	const text = `${rows.join("\n")}\n`
	if (outFile !== undefined) writeFileSync(outFile, text, "utf8")
	process.stdout.write(text)
} finally {
	rmSync(root, { recursive: true, force: true })
}
