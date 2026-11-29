/**
 * ACT-CLINEMM-PCK-CORRELATED-CACHE-REUSE-LATENCY-DISCRIMINATOR-01
 *
 * The PROVENANCE of an input bundle.
 *
 * ## The rule
 *
 * A bundle is LIVE only when an operator established a SOURCE-BOUND
 * capture receipt for it: a small input manifest that names the
 * installed extension, the capture session, the relevant configuration
 * and the identity of every artifact the bundle contains.
 *
 * Without such a manifest the bundle is UNVERIFIED — the safe default
 * — and it is never LIVE. A bundle the operator declared SYNTHETIC
 * stays SYNTHETIC all the way through the CLI.
 *
 * This is deliberately a SMALL manifest, not a provenance subsystem.
 */

import { readFileSync } from "node:fs";
import type { CorrelationEvidenceKind } from "./types";

/** The ARTIFACT SLOTS a bundle can contain. */
export type ArtifactSlot =
	| "pckPrefixCapture"
	| "usageObservability"
	| "latencyTrace";

/** The identity of ONE artifact in the bundle. */
export interface ArtifactIdentity {
	/** The path the operator read the artifact from. */
	readonly path?: string;
	/** The SHA-256 of the artifact's bytes. */
	readonly sha256?: string;
	/** The artifact's size in bytes. */
	readonly byteLength?: number;
}

/** The operator-established input manifest. */
export interface InputManifest {
	/** The manifest schema version. */
	readonly schemaVersion: number;
	/** What the operator declares the bundle to be. */
	readonly bundleKind: "LIVE" | "SYNTHETIC";
	/** The installed extension the capture came from. */
	readonly installedExtension?: {
		readonly id?: string;
		readonly version?: string;
	};
	/** The capture session the artifacts belong to. */
	readonly captureSessionId?: string;
	/** The relevant configuration the capture ran under. */
	readonly configuration?: Readonly<
		Record<string, string | number | boolean | undefined>
	>;
	/** The identity of every artifact the bundle contains. */
	readonly artifacts?: Readonly<
		Partial<Record<ArtifactSlot, ArtifactIdentity>>
	>;
}

/** An artifact the loader actually read, with its measured digest. */
export interface ReadArtifact {
	readonly slot: ArtifactSlot;
	readonly path: string;
	readonly sha256: string;
}

/** The RESULT of resolving the bundle's provenance. */
export interface ProvenanceResolution {
	/** The evidence kind the provenance supports. */
	readonly evidenceKind: CorrelationEvidenceKind;
	/** Where the provenance came from. */
	readonly provenance: "operator-manifest" | "none";
	/** Whether the provenance established the bundle completely. */
	readonly complete: boolean;
	/** Why the resolution reads the way it does. */
	readonly reasons: readonly string[];
}

/**
 * Read the input manifest.
 *
 * A missing or unreadable manifest is NOT an error: it yields an
 * absent manifest, and the bundle is then UNVERIFIED.
 */
export function readInputManifest(file: string | undefined): {
	readonly manifest?: InputManifest;
	readonly failure?: string;
} {
	if (file === undefined) {
		return {};
	}
	try {
		const parsed = JSON.parse(readFileSync(file, "utf8")) as InputManifest;
		if (
			parsed === null ||
			typeof parsed !== "object" ||
			(parsed.bundleKind !== "LIVE" && parsed.bundleKind !== "SYNTHETIC")
		) {
			return {
				failure: `the input manifest at ${file} does not declare a bundle kind`,
			};
		}
		return { manifest: parsed };
	} catch (error) {
		return {
			failure: `the input manifest at ${file} is not readable (${(error as Error).message})`,
		};
	}
}

/**
 * Resolve the provenance of an input bundle.
 *
 * ## The rules
 *
 *   - no manifest → UNVERIFIED;
 *   - a manifest that declares SYNTHETIC → SYNTHETIC;
 *   - a manifest that declares LIVE → LIVE only when the operator
 *     named the installed extension, the capture session, the relevant
 *     configuration and the digest of every artifact the bundle
 *     contains, and every digest MATCHES the artifact on disk.
 */
export function resolveProvenance(input: {
	readonly manifest?: InputManifest;
	readonly artifacts: readonly ReadArtifact[];
}): ProvenanceResolution {
	const { manifest, artifacts } = input;
	if (manifest === undefined) {
		return {
			evidenceKind: "UNVERIFIED",
			provenance: "none",
			complete: false,
			reasons: [
				"no operator input manifest was supplied, so the bundle's provenance is not established and the bundle is not classified LIVE",
			],
		};
	}

	if (manifest.bundleKind === "SYNTHETIC") {
		return {
			evidenceKind: "SYNTHETIC",
			provenance: "operator-manifest",
			complete: true,
			reasons: [
				"the operator's input manifest declares this bundle SYNTHETIC; it qualifies the ANALYZER only and establishes no live fact",
			],
		};
	}

	const reasons: string[] = [];
	const extension = manifest.installedExtension;
	if (extension?.id === undefined || extension.version === undefined) {
		reasons.push(
			"the input manifest does not identify the installed extension (id and version)",
		);
	}
	if (manifest.captureSessionId === undefined) {
		reasons.push("the input manifest does not name the capture session");
	}
	const configuration = manifest.configuration ?? {};
	if (Object.keys(configuration).length === 0) {
		reasons.push("the input manifest does not state the capture configuration");
	}
	for (const artifact of artifacts) {
		const declared = manifest.artifacts?.[artifact.slot];
		if (declared?.sha256 === undefined) {
			reasons.push(
				`the input manifest does not establish the identity of the ${artifact.slot} artifact`,
			);
			continue;
		}
		if (declared.sha256 !== artifact.sha256) {
			reasons.push(
				`the ${artifact.slot} artifact on disk does not match the digest the input manifest establishes`,
			);
		}
	}
	if (artifacts.length === 0) {
		reasons.push(
			"the bundle contains no artifact, so there is nothing to correlate",
		);
	}

	if (reasons.length > 0) {
		return {
			evidenceKind: "UNVERIFIED",
			provenance: "operator-manifest",
			complete: false,
			reasons,
		};
	}

	return {
		evidenceKind: "LIVE",
		provenance: "operator-manifest",
		complete: true,
		reasons: [
			"the operator's input manifest establishes the installed extension, the capture session, the capture configuration and the digest of every artifact in the bundle",
		],
	};
}
