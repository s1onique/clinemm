/**
 * ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01-CORRECTION-01 — trial PROVENANCE.
 *
 * WHAT THIS FIXES
 * ---------------
 * The predecessor's manifest generator computed the harness and grader
 * identities by hashing the CURRENT source files at manifest time:
 *
 *     "harness": {"path": "...pilot.ts", "sha256": sha256("...pilot.ts")},
 *     "grader":  {"path": "...grader.ts", "sha256": sha256("...grader.ts")},
 *
 * That silently substitutes the CURRENT source identity for the HISTORICAL
 * one: if the source changed after a trial ran, the manifest would report the
 * NEW hash for an OLD trial. A manifest that cannot tell which instrument
 * produced a trial is not provenance.
 *
 * THE CONTRACT
 * ------------
 * 1. Every trial BINDS its identity at EXECUTION time: the trial identity,
 *    the runtime, the fixture, the treatment, the grader, the model
 *    configuration and the session identity are recorded IN the trial record.
 * 2. The FINAL ARTEFACT hashes are computed at execution time, after the
 *    agent has finished, so they describe the artefacts that were graded.
 * 3. A manifest generator CONSUMES the recorded identities. It never
 *    re-hashes the current source to describe a historical trial.
 * 4. A manifest generator must NOT overwrite an existing trial directory.
 *
 * EXPERIMENT-SCOPED and REMOVABLE: imported only by the ablation harness and
 * the ablation manifest generator.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** The version of the provenance record shape. */
export const PROVENANCE_VERSION = "scaffold-ablation-provenance-v1";

/** SHA-256 of a file's bytes, or undefined when the file does not exist. */
export function sha256File(path: string): string | undefined {
	if (!existsSync(path)) {
		return undefined;
	}
	return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/**
 * SHA-256 of a directory's CONTENTS, in a stable (path-sorted) order.
 *
 * The digest covers the relative path and the bytes of every file, so a
 * rename is a change and an added file is a change.
 */
export function sha256Tree(root: string): string | undefined {
	if (!existsSync(root) || !statSync(root).isDirectory()) {
		return undefined;
	}
	const hash = createHash("sha256");
	const walk = (current: string): void => {
		for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) =>
			a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
		)) {
			const full = join(current, entry.name);
			if (entry.isDirectory()) {
				walk(full);
				continue;
			}
			hash.update(relative(root, full));
			hash.update("\0");
			hash.update(readFileSync(full));
			hash.update("\0");
		}
	};
	walk(root);
	return hash.digest("hex");
}

/** The per-file digests of a directory's contents, in a stable order. */
export function treeDigests(root: string): Record<string, string> {
	const digests: Record<string, string> = {};
	if (!existsSync(root) || !statSync(root).isDirectory()) {
		return digests;
	}
	const walk = (current: string): void => {
		for (const entry of readdirSync(current, { withFileTypes: true }).sort((a, b) =>
			a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
		)) {
			const full = join(current, entry.name);
			if (entry.isDirectory()) {
				walk(full);
				continue;
			}
			digests[relative(root, full)] = sha256File(full) ?? "UNREADABLE";
		}
	};
	walk(root);
	return digests;
}

/** The identity of one instrument at execution time. */
export interface InstrumentIdentity {
	readonly path: string;
	readonly sha256: string | undefined;
}

/**
 * The complete provenance block recorded in a trial record.
 *
 * Every field is captured AT EXECUTION TIME. A later manifest generator
 * consumes this block verbatim; it must never re-derive these values from
 * the current source tree.
 */
export interface TrialProvenance {
	readonly provenanceVersion: string;
	readonly trialId: string;
	readonly workload: string;
	readonly treatment: string;
	readonly repetition: number;
	/** The runtime that executed the trial. */
	readonly runtime: {
		readonly name: string;
		readonly version: string | undefined;
		readonly clientName: string;
	};
	/** The fixture the trial started from. */
	readonly fixture: {
		readonly path: string;
		readonly treeSha256: string | undefined;
		readonly files: Record<string, string>;
	};
	/** The treatment that was configured for the trial. */
	readonly treatmentIdentity: {
		readonly label: string;
		readonly configuredPromptSha256: string;
		readonly configuredPromptBytes: number;
	};
	/** The grader that judged the trial. */
	readonly grader: InstrumentIdentity;
	/** The harness that executed the trial. */
	readonly harness: InstrumentIdentity;
	/** The model configuration the trial ran under. */
	readonly modelConfiguration: {
		readonly providerId: string;
		readonly modelId: string;
		readonly maxIterations: number;
		readonly timeoutMs: number;
	};
	/** The session identity the runtime minted for the trial. */
	readonly sessionIdentity: {
		readonly sessionId: string | undefined;
	};
	/** The FINAL artefact hashes, computed after the agent finished. */
	readonly finalArtifacts: {
		readonly treeSha256: string | undefined;
		readonly files: Record<string, string>;
	};
}
