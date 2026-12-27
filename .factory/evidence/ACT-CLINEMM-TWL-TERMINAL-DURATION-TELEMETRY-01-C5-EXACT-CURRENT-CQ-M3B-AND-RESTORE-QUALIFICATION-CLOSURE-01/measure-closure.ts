/**
 * ACT-CLINEMM-TWL-TERMINAL-DURATION-TELEMETRY-01-C5 (W3) — measured native
 * value-import closure for the two affected formal subjects.
 *
 * Read-only measurement through the INCUMBENT exported closure probes; it
 * re-implements nothing and writes nothing.
 */
import { fileURLToPath } from "node:url"
import { dirname, resolve } from "node:path"
import {
	computeSdt02ValueImportClosure,
	sdt02ClosureCompletenessFailures,
} from "../../../tools/formal-verification/verification/sdt02.composed.campaign.ts"
import {
	SDT02_COMPOSED_SOURCE_INPUTS,
	SDT02_HISTORICAL_SOURCE_INPUTS_772,
} from "../../../tools/formal-verification/verification/sdt02.composed.roster.ts"
import {
	computeSdt05ValueImportClosure,
	sdt05ClosureCompletenessFailures,
	SDT05_COMPOSED_SOURCE_INPUTS,
	SDT05_HISTORICAL_SOURCE_INPUTS_154,
} from "../../../tools/formal-verification/verification/sdt05.composed.campaign.ts"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "../../..")
const TIMING = "apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts"
const TELEMETRY_FILES = [
	"apps/vscode/src/sdk/task-work-ledger/session-host.ts",
	"apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-report.ts",
	"apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts",
	"apps/vscode/src/sdk/task-work-ledger/terminal-task-timing.ts",
]

function report(
	label: string,
	closure: readonly string[],
	completeness: string[],
	rosterPaths: readonly string[],
	historicalCount: number,
): void {
	const closureSet = new Set(closure)
	const rosterSet = new Set(rosterPaths)
	const inClosureNotInRoster = closure.filter((p) => !rosterSet.has(p))
	const inRosterNotInClosure = rosterPaths.filter((p) => !closureSet.has(p))
	console.log(
		JSON.stringify(
			{
				subject: label,
				repoRoot,
				historicalRosterCount: historicalCount,
				currentRosterCount: rosterPaths.length,
				closurePathCount: closure.length,
				timingModuleInClosure: closureSet.has(TIMING),
				telemetryFilesInClosure: TELEMETRY_FILES.filter((p) => closureSet.has(p)),
				completenessFailures: completeness,
				inClosureNotInRoster,
				inRosterNotInClosure,
			},
			null,
			2,
		),
	)
}

const sdt02Closure = computeSdt02ValueImportClosure(repoRoot)
report(
	"sdt02.revision-safe-formatter",
	sdt02Closure,
	sdt02ClosureCompletenessFailures(repoRoot),
	SDT02_COMPOSED_SOURCE_INPUTS.map((s) => s.path),
	SDT02_HISTORICAL_SOURCE_INPUTS_772.length,
)

const sdt05Closure = computeSdt05ValueImportClosure(repoRoot)
report(
	"sdt05.exact-content-search",
	sdt05Closure,
	sdt05ClosureCompletenessFailures(repoRoot),
	SDT05_COMPOSED_SOURCE_INPUTS.map((s) => s.path),
	SDT05_HISTORICAL_SOURCE_INPUTS_154.length,
)
