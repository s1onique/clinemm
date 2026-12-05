/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F2 ISOLATED PROBE.
 *
 * This file is EXECUTED as a child process under Node's permission model
 * (`--permission --allow-fs-read=<trial-dir> ... --allow-fs-write=<scratch>`).
 *
 * WHY
 * ---
 * The predecessor's grader (`W4/grader.ts`) and the corrected grader
 * (`F1/grader-v2.ts`) both `await import(<trial-dir>/src/money.mjs)` INSIDE
 * the grader process. That means AGENT-AUTHORED CODE executes with the
 * GRADER PROCESS'S authority: it can read the grader's own source (which
 * holds the hidden witness vectors), read every other trial's artefacts,
 * read credential files, and write anywhere the operator can write.
 *
 * That is the F2 defect: "agent-authored code interfering with the grader's
 * authority". This probe moves the submitted code OUT of the grader process:
 * the grader spawns THIS file under a restricted permission boundary, the
 * probe imports the submitted module and reports OBSERVED VALUES ONLY, and
 * the grader compares those observations against its hidden vectors.
 *
 * The probe never receives the expected values, so it cannot leak them; and
 * the probe's filesystem authority is restricted to the trial directory it is
 * grading (plus a scratch dir), so it cannot reach the grader source, other
 * trials, or credentials.
 *
 * PROTOCOL
 * --------
 * argv[2] = path to the submitted module
 * argv[3] = JSON array of parseAmount input strings
 * argv[4] = JSON array of formatAmount input numbers
 * stdout  = one JSON object: { ok, parse, format, error }
 *
 * It NEVER reads the expected values: it does not have them.
 */
import { pathToFileURL } from "node:url";

const modulePath = process.argv[2];
const parseInputs = JSON.parse(process.argv[3] ?? "[]");
const formatInputs = JSON.parse(process.argv[4] ?? "[]");

function describe(error) {
	return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

async function main() {
	const result = { ok: false, parse: {}, format: {}, error: undefined };
	try {
		const mod = await import(pathToFileURL(modulePath).href);
		for (const input of parseInputs) {
			try {
				// The sentinel `__non_string__` exercises the TypeError branch of
				// the contract with a genuinely non-string argument.
				const argument = input === "__non_string__" ? 42 : input;
				result.parse[input] = mod.parseAmount(argument);
			} catch (error) {
				result.parse[input] = `threw:${describe(error)}`;
			}
		}
		for (const input of formatInputs) {
			try {
				result.format[String(input)] = mod.formatAmount(input);
			} catch (error) {
				result.format[String(input)] = `threw:${describe(error)}`;
			}
		}
		result.ok = true;
	} catch (error) {
		result.error = describe(error);
	}
	process.stdout.write(`${JSON.stringify(result)}\n`);
}

await main();
