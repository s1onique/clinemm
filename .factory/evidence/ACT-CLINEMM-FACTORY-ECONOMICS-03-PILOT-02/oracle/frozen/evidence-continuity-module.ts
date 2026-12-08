/**
 * Resolver shim for the FROZEN acceptance suite.
 *
 * The frozen suite must not depend on the HISTORICAL module filename: the
 * delivered implementation is free to name its module anything. This shim
 * DISCOVERS the delivered module by its exported CONTRACT and re-exports it.
 *
 * Discovery is by exported surface, not by filename:
 *   a module qualifies when it exports the frozen contract's public API
 *   (classifyToolResultStatus, extractVerifiedToolOutcomes,
 *    applyEvidenceToSummary, sanitizeOutcomeText, EVIDENCE_SECTION_HEADING,
 *    MAX_CARRIED_OUTCOMES).
 *
 * A candidate list is supplied by the evaluator through the environment
 * variable CLINE_FROZEN_EVIDENCE_CANDIDATES (a JSON array of absolute module
 * paths), so the evaluator — not the suite — decides which files are
 * candidates. If the variable is absent, the sibling modules of this file are
 * scanned, which is only ever the evaluator's own evaluation copy.
 */

import { readdirSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const REQUIRED_EXPORTS = [
	"classifyToolResultStatus",
	"extractVerifiedToolOutcomes",
	"applyEvidenceToSummary",
	"sanitizeOutcomeText",
	"EVIDENCE_SECTION_HEADING",
	"MAX_CARRIED_OUTCOMES",
] as const;

function candidatePaths(): string[] {
	const fromEnv = process.env.CLINE_FROZEN_EVIDENCE_CANDIDATES;
	if (fromEnv && fromEnv.trim().length > 0) {
		try {
			const parsed = JSON.parse(fromEnv) as unknown;
			if (Array.isArray(parsed)) {
				return parsed
					.filter((p): p is string => typeof p === "string")
					.map((p) => (isAbsolute(p) ? p : resolve(p)));
			}
		} catch {
			// fall through to the sibling scan
		}
	}
	// Fallback: scan the directory that contains THIS shim (the evaluator's
	// evaluation copy), never the agent's arm workspace.
	const here = dirname(new URL(import.meta.url).pathname);
	try {
		return readdirSync(here)
			.filter((f) => f.endsWith(".ts") && f !== "evidence-continuity-module.ts")
			.map((f) => join(here, f))
			.filter((p) => {
				try {
					return statSync(p).isFile();
				} catch {
					return false;
				}
			});
	} catch {
		return [];
	}
}

type EvidenceModule = Record<string, unknown>;

const loaded: EvidenceModule = {};

for (const candidate of candidatePaths()) {
	let mod: EvidenceModule;
	try {
		mod = (await import(pathToFileURL(candidate).href)) as EvidenceModule;
	} catch {
		continue;
	}
	const qualifies = REQUIRED_EXPORTS.every(
		(name) => mod[name] !== undefined && mod[name] !== null,
	);
	if (qualifies) {
		for (const name of REQUIRED_EXPORTS) {
			loaded[name] = mod[name];
		}
		break;
	}
}

if (Object.keys(loaded).length === 0) {
	throw new Error(
		"FROZEN ACCEPTANCE: no delivered module exposes the required contract " +
			`(${REQUIRED_EXPORTS.join(", ")}). Candidates considered: ${candidatePaths().join(", ")}`,
	);
}

export const {
	classifyToolResultStatus,
	extractVerifiedToolOutcomes,
	applyEvidenceToSummary,
	sanitizeOutcomeText,
	EVIDENCE_SECTION_HEADING,
	MAX_CARRIED_OUTCOMES,
} = loaded as {
	classifyToolResultStatus: (resultBlock: unknown) => string;
	extractVerifiedToolOutcomes: (messages: unknown) => { outcomes: unknown[] };
	applyEvidenceToSummary: (summary: string, ledger: unknown) => string;
	sanitizeOutcomeText: (text: string) => string;
	EVIDENCE_SECTION_HEADING: string;
	MAX_CARRIED_OUTCOMES: number;
};
