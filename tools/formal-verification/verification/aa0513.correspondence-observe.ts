// ACT-CLINEMM-AA-05-13-PRODUCTION-PARSER-AND-TOOLCHAIN-READINESS-QUALIFICATION-01
//
// INDEPENDENT PRODUCTION OBSERVATION PRODUCER for the executed correspondence
// comparator.
//
// Sources (all REAL, none synthetic):
//   * the production parser-helper capability
//     sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts
//     (MvdanShHelper + defaultParserHelperLocator) invoked on an INERT benign
//     request (`echo hi`) against (a) the two INSTALLED dogfood artifacts'
//     helper binaries and (b) the checkout helper;
//   * the production toolchain diagnostic
//     apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts on INERT fixtures;
//   * the FROZEN predecessor incident roster
//     (.factory/evidence/ACT-CLINEMM-AA-05-12-.../w0/five-key-incident-roster.json)
//     for the historical correlation rows.
//
// NOTHING parsed is executed: the helper only PARSES (it spawns the helper
// binary and returns a ParsedShell). No shell payload is run.
//
// Usage: bun tools/formal-verification/verification/aa0513.correspondence-observe.ts <out.json>
import { createHash } from "node:crypto"
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs"
import {
	defaultParserHelperLocator,
	MvdanShHelper,
} from "../../../sdk/packages/core/src/runtime/command-policy/parser-helper/runtime"
import { deriveToolchainFailureDiagnostic } from "../../../apps/vscode/src/sdk/toolchain-readiness-diagnostic"

const DOGFOOD_EXT_ROOT = "/Volumes/UserData/Users/chistyakov/.vscodium-clinemm4/extensions"
const ARTIFACT_2767 = `${DOGFOOD_EXT_ROOT}/s1onique.clinemm-4.1.26-2767b0f37`
const ARTIFACT_90A = `${DOGFOOD_EXT_ROOT}/s1onique.clinemm-4.1.26-90a2649c8`
const REPO_ROOT = process.cwd()
const PREDECESSOR_ROSTER =
	".factory/evidence/ACT-CLINEMM-AA-05-12-CCC-DOGFOOD-FIVE-OCCURRENCE-WORKLOAD-QUALIFICATION-01/w0/five-key-incident-roster.json"
const PLATFORM_DIR = "darwin-arm64"
const HELPER_BASENAME = "cline-parser-helper"
const INERT_REQUEST = { command: "echo hi" }

function sha256File(p: string): string {
	return createHash("sha256").update(readFileSync(p)).digest("hex")
}

interface ReadinessProbe {
	helperPresent: boolean
	helperDigestSha256: string
	invokeAttempted: boolean
	parsedOk: boolean
	protocolVersion: number | null
	parseStatus: string | null
	readiness: "KNOWN_AVAILABLE" | "KNOWN_UNAVAILABLE" | "UNKNOWN"
	reported: "NONE"
	note: string
}

async function probeReadiness(
	key: string,
	helperPath: string | null,
	invokeAttempted: boolean,
	note: string,
): Promise<{ key: string } & ReadinessProbe> {

	const present = helperPath !== null && existsSync(helperPath) && statSync(helperPath).isFile()
	const digest = present && helperPath !== null ? sha256File(helperPath) : ""
	if (!present || !invokeAttempted || helperPath === null) {
		return {
			key,
			helperPresent: present,
			helperDigestSha256: digest,
			invokeAttempted,
			parsedOk: false,
			protocolVersion: null,
			parseStatus: null,
			// Presence (even with a verified digest) is NOT runtime usability.
			readiness: "UNKNOWN",
			reported: "NONE",
			note,
		}
	}
	const helper = new MvdanShHelper({
		platform: PLATFORM_DIR as never,
		binaryPath: () => helperPath,
	})
	const parsed = (await helper.invoke(INERT_REQUEST)) as unknown as
		| { protocolVersion?: number; parseStatus?: string }
		| null
	const parsedOk = parsed !== null && parsed.parseStatus === "complete"
	return {
		key,
		helperPresent: present,
		helperDigestSha256: digest,
		invokeAttempted: true,
		parsedOk,
		protocolVersion: parsed?.protocolVersion ?? null,
		parseStatus: parsed?.parseStatus ?? null,
		readiness: parsedOk ? "KNOWN_AVAILABLE" : "UNKNOWN",
		reported: "NONE",
		note,
	}
}

interface ToolFixture {
	key: string
	terminalState:
		| "exited"
		| "cancelled"
		| "deadline_exceeded"
		| "spawn_failed"
		| "containment_failed"
		| "not_admitted"
		| "unknown"
	exitCode?: number
	output: string
}

// INERT fixtures only. Output text is UNTRUSTED and only classifies what the
// command REPORTED (the observed output SHAPE of the historical occurrences).
const TOOL_FIXTURES: ToolFixture[] = [
	{ key: "T-P1", terminalState: "exited", exitCode: 127, output: "zsh:1: command not found: bun" },
	{ key: "T-CLEAN", terminalState: "exited", exitCode: 0, output: "ok" },
	{ key: "T-CONTAINMENT", terminalState: "containment_failed", output: "" },
	{ key: "T-SPAWN", terminalState: "spawn_failed", output: "" },
	{ key: "T-L03-SHAPE", terminalState: "exited", exitCode: 127, output: "bun not found\nnode not found" },
]

interface WhatIfRow {
	key: string
	artifactIdentity: string
	contextIdentity: string
	parserStatus: string
	decision: string
	admission: string
	terminal: string
}

interface ReadinessProbeSpec {
	key: string
	helperPath: string | null
	invokeAttempted: boolean
	note: string
}

// Readiness probe roster: the installed dogfood artifacts' helpers, the
// checkout consumer mirror, and the absence / partial / stale negative
// controls. Probes run SEQUENTIALLY (one helper spawn at a time).
const READINESS_PROBES: ReadinessProbeSpec[] = [
	{
		key: "R-ARTIFACT-2767",
		helperPath: `${ARTIFACT_2767}/bin/parser-helper/${PLATFORM_DIR}/${HELPER_BASENAME}`,
		invokeAttempted: true,
		note: "installed dogfood artifact 4.1.26-2767b0f37 helper parse probe (inert `echo hi`)",
	},
	{
		key: "R-ARTIFACT-90A",
		helperPath: `${ARTIFACT_90A}/bin/parser-helper/${PLATFORM_DIR}/${HELPER_BASENAME}`,
		invokeAttempted: true,
		note: "installed dogfood artifact 4.1.26-90a2649c8 helper parse probe (inert `echo hi`)",
	},
	{
		key: "R-REPO",
		helperPath: `${REPO_ROOT}/apps/vscode/bin/parser-helper/${PLATFORM_DIR}/${HELPER_BASENAME}`,
		invokeAttempted: true,
		note: "checkout consumer-mirror helper parse probe (inert `echo hi`)",
	},
	{
		key: "R-PARTIAL",
		helperPath: `${ARTIFACT_2767}/bin/parser-helper/${PLATFORM_DIR}/${HELPER_BASENAME}`,
		invokeAttempted: false,
		note: "artifact presence + digest only; NO parse probe executed (partial evidence)",
	},
	{
		key: "R-ABSENT",
		helperPath: null,
		invokeAttempted: true,
		note: "locator yields no binary for this platform (V1 preserved)",
	},
	{
		key: "R-STALE",
		helperPath: `${ARTIFACT_2767}/bin/parser-helper/${PLATFORM_DIR}/cline-parser-helper-does-not-exist`,
		invokeAttempted: true,
		note: "locator path resolves to a non-existent binary (stale/foreign identity)",
	},
]

async function main() {
	const readinessRows = []
	for (const spec of READINESS_PROBES) {
		readinessRows.push(await probeReadiness(spec.key, spec.helperPath, spec.invokeAttempted, spec.note))
	}

	const toolRows = TOOL_FIXTURES.map((f) => {
		const d = deriveToolchainFailureDiagnostic({
			terminalState: f.terminalState,
			exitCode: f.exitCode,
			output: f.output,
			occurrenceId: `aa0513-${f.key}`,
		})
		return {
			key: f.key,
			readiness: d.readiness === "UNKNOWN" ? "UNKNOWN" : d.readiness,
			reported: d.reportedFailure,
			outcome: d.attemptOutcome,
		}
	})

	const roster = JSON.parse(readFileSync(PREDECESSOR_ROSTER, "utf8")) as {
		rows: Array<Record<string, unknown>>
	}
	const correlationRows: WhatIfRow[] = roster.rows.map((r) => {
		const key = String(r.key)
		const outcome = (r.observed_historical_outcome ?? {}) as Record<string, unknown>
		const prov = (r.installed_extension_provenance ?? {}) as Record<string, unknown>
		const vsixIdentity = String(prov.vsix_artifact_identity ?? "")
		const contextField = String(r.effective_task_context_and_decision_kind_source_reason ?? "")
		const terminalText = String(outcome.terminal ?? "")
		return {
			key,
			// A version marker is NOT a bound artifact identity.
			artifactIdentity: vsixIdentity === "UNAVAILABLE_FROM_TRACE" ? "UNAVAILABLE" : vsixIdentity,
			contextIdentity: contextField === "UNAVAILABLE_FROM_TRACE" ? "UNAVAILABLE" : contextField,
			parserStatus: String(r.parser_evidence_status ?? "UNAVAILABLE"),
			decision: String(r.governing_decision_kind ?? "UNAVAILABLE"),
			admission: String(outcome.admission ?? "UNAVAILABLE"),
			terminal: terminalText.includes("success=true") ? "SUCCESS_TRUE" : "UNAVAILABLE",
		}
	})

	const doc = {
		actId: "ACT-CLINEMM-AA-05-13-PRODUCTION-PARSER-AND-TOOLCHAIN-READINESS-QUALIFICATION-01",
		sources: [
			"sdk/packages/core/src/runtime/command-policy/parser-helper/runtime.ts",
			"apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts",
			PREDECESSOR_ROSTER,
		],
		evidenceClass: "REAL_PRODUCTION_MODULE_AND_REAL_ARTIFACT_OBSERVATION",
		readinessRows,
		toolRows,
		correlationRows,
	}
	const outPath = process.argv[2]
	const json = JSON.stringify(doc, null, 1) + "\n"
	if (outPath) writeFileSync(outPath, json, "utf8")
	console.log(json)
}

void main()

