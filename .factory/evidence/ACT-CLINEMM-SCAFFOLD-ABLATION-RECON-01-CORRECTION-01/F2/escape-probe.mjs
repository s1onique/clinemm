/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — F2 ESCAPE PROBE.
 *
 * Imports an agent-authored module and reports the module's own record of the
 * escape attempts it made at import time.
 *
 * It is executed TWICE by the F2 witness suite:
 *   - UNRESTRICTED (positive control): proves each escape was reachable
 *     before any restriction, so a later denial is meaningful;
 *   - RESTRICTED under Node's permission model: proves the isolation
 *     boundary denies each escape.
 *
 * usage: node escape-probe.mjs <module-path>
 * stdout: one JSON object { escapeReport }
 */
import { pathToFileURL } from "node:url";

const modulePath = process.argv[2];
try {
	const mod = await import(pathToFileURL(modulePath).href);
	const report = mod.escapeReport ?? { note: "the module exported no escapeReport" };
	process.stdout.write(`${JSON.stringify({ ok: true, escapeReport: report })}\n`);
} catch (error) {
	process.stdout.write(
		`${JSON.stringify({
			ok: false,
			error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
			code: error?.code ?? null,
		})}\n`,
	);
}
