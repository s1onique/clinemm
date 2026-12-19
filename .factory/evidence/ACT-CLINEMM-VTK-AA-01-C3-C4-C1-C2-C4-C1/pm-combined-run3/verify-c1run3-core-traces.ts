/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W3) — RAW core source-load trace
 * check for the combined campaign run c1run3 at subject
 * 60401eb5817b52e63fb7213d41de2b9da3304993 / c881c775e66d0175a7a95ecebc5452536568343e.
 *
 * Reads the ACTUAL raw load-trace JSON bytes (not the detail text) and checks:
 *  - the phase-specific role=source trace for command-policy.ts and
 *    structured-command-risk.ts carries the exact expected ORIGINAL / MUTANT
 *    hash supplied by THIS invocation;
 *  - every source/runtime/entry record resolves inside the OWNED detached
 *    worktree `.worktrees/aa01c3c4-pm-c1run3`;
 *  - the escape record is the main-repo prebuilt dist module, outside the
 *    owned worktree.
 */
import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

const HERE = import.meta.dir
const REPO = resolve(HERE, "../../../..")
const OWNED = join(REPO, ".worktrees/aa01c3c4-pm-c1run3")
const RUN = process.env.TRACE_EXPECT_RUN_ID ?? ""
const SUITE = "act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts"
const CORE = {
	"command-policy": "sdk/packages/core/src/runtime/command-policy/command-policy.ts",
	"structured-command-risk": "sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts",
} as const
const EXPECT: Record<string, { "command-policy": string; "structured-command-risk": string }> = {
	[`baseline-${SUITE}`]: {
		"command-policy": process.env.TRACE_SHA_CP_ORIGINAL ?? "",
		"structured-command-risk": process.env.TRACE_SHA_SCR_ORIGINAL ?? "",
	},
	"variant-PM-M10-mutant": {
		"command-policy": process.env.TRACE_SHA_CP_M10 ?? "",
		"structured-command-risk": process.env.TRACE_SHA_SCR_ORIGINAL ?? "",
	},
	"variant-PM-M18-mutant": {
		"command-policy": process.env.TRACE_SHA_CP_M18 ?? "",
		"structured-command-risk": process.env.TRACE_SHA_SCR_ORIGINAL ?? "",
	},
	"variant-PM-RP19-mutant": {
		"command-policy": process.env.TRACE_SHA_CP_ORIGINAL ?? "",
		"structured-command-risk": process.env.TRACE_SHA_SCR_RP19 ?? "",
	},
	[`restore-${SUITE}`]: {
		"command-policy": process.env.TRACE_SHA_CP_ORIGINAL ?? "",
		"structured-command-risk": process.env.TRACE_SHA_SCR_ORIGINAL ?? "",
	},
}

interface Record_ {
	role: string
	path: string
	sha256: string
}
let ok = true
const fail = (msg: string): void => {
	ok = false
	process.stdout.write(`TRACE_CHECK_FAIL ${msg}\n`)
}
if (RUN.length === 0) fail("TRACE_EXPECT_RUN_ID not supplied by invocation")
for (const [phase, expected] of Object.entries(EXPECT)) {
	for (const v of [...Object.values(expected), RUN]) if (v.length === 0) fail(`expectation missing for ${phase}`)
	const file = join(HERE, `pm-c1run3-${phase}-load-trace.json`)
	if (!existsSync(file)) {
		fail(`missing trace ${file}`)
		continue
	}
	const trace = JSON.parse(readFileSync(file, "utf8")) as {
		agentsSourceRoot?: string
		agentsSourceEntry?: string
		records?: Record_[]
	}
	const records = trace.records ?? []
	if (!String(trace.agentsSourceRoot ?? "").startsWith(`${OWNED}/`)) {
		fail(`${phase}: agentsSourceRoot outside owned worktree: ${String(trace.agentsSourceRoot)}`)
	}
	if (!String(trace.agentsSourceEntry ?? "").startsWith(`${OWNED}/`)) {
		fail(`${phase}: agentsSourceEntry outside owned worktree: ${String(trace.agentsSourceEntry)}`)
	}
	for (const rec of records) {
		if (rec.role === "escape") {
			if (rec.path.startsWith(`${OWNED}/`)) fail(`${phase}: escape record inside owned worktree: ${rec.path}`)
			if (!rec.path.startsWith(`${REPO}/sdk/packages/agents/dist/`)) fail(`${phase}: escape record not main-repo dist: ${rec.path}`)
			continue
		}
		if (!rec.path.startsWith(`${OWNED}/`)) fail(`${phase}: role=${rec.role} path outside owned worktree: ${rec.path}`)
	}
	for (const [name, rel] of Object.entries(CORE)) {
		const matches = records.filter((r) => r.role === "source" && r.path === `${OWNED}/${rel}`)
		if (matches.length !== 1) fail(`${phase}: ${name} role=source trace count ${matches.length}`)
		const got = matches[0]?.sha256
		const want = expected[name as keyof typeof CORE]
		if (got !== want) fail(`${phase}: ${name} raw trace sha ${String(got)} != expected ${want}`)
		else process.stdout.write(`TRACE_CHECK_OK ${phase} ${name} role=source sha256=${got} owned=true\n`)
	}
}
process.stdout.write(`TRACE_CHECK_RUN_ID=${RUN}\n`)
process.stdout.write(`TRACE_CHECK_RESULT=${ok ? "ALL_CORE_SOURCE_TRACES_AND_CONTAINMENT_VERIFIED" : "FAILED"}\n`)
process.exit(ok ? 0 : 1)