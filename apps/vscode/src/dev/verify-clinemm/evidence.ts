/**
 * ACT-CLINEMM-APPLICATION-VERIFICATION-01-CORRECTION-01 (W1) — the VERIFIER contract.
 *
 * The pilot has two halves that must not be confused:
 *
 *   - the DRIVER (`./pilot.ts`) exercises the real production seam and CAPTURES facts;
 *   - this module EVALUATES captured facts against predetermined assertions.
 *
 * THE AUTHORITY RULE (W1)
 * -----------------------
 * The acceptance criteria live in `PilotExpectations` and ONLY there. The evidence record
 * carries OBSERVATIONS. A verifier that derives its expectations from the record it judges
 * cannot distinguish a valid run from a substituted one — that is the defect the correction
 * closes (R5).
 *
 * Every expectation is therefore derived by the CALLER from
 *
 *   (a) the RUN REQUEST (the run/session/task identity the caller asked for), and
 *   (b) AUTHORITATIVE IDENTITIES read from the repository/build (git HEAD, the extension
 *       package version, the compiled Elm kernel actually loaded, the SDK build actually
 *       executed),
 *
 * never from the captured record.
 *
 * SOURCE IDENTITY vs BUILD IDENTITY (W1)
 * -------------------------------------
 * `subject.sourceHead` is the SOURCE-level identity (the commit). `subject.build` is the
 * EXECUTABLE build identity (extension version, compiled Elm kernel digest, SDK build
 * digest). They are distinct claims and are verified separately: a run can have the right
 * source and a stale build, or a fresh build of the wrong source.
 *
 * DURABLE STATE (W1)
 * -----------------
 * A TWL verdict that is not backed by the durable committed state is not a verification.
 * The driver preserves the durable snapshot INSIDE the evidence namespace (it is deleted
 * with the scratch root otherwise), and this module re-reads it independently and checks
 * that the verdict, the item state and the durable committed state AGREE.
 */

import { createHash } from "node:crypto"
import { existsSync, readFileSync } from "node:fs"
import { isAbsolute, relative, resolve } from "node:path"

/** The captured facts of ONE pilot run. */
export interface PilotEvidence {
	readonly runId: string
	readonly subject: {
		/** The commit the run was PLANNED against (ENTRY_HEAD). */
		readonly entryHead: string
		/** SOURCE-level identity: the commit the run actually executed. */
		readonly sourceHead: string
		/** EXECUTABLE build identity, distinct from the source identity. */
		readonly build: {
			readonly extensionVersion: string
			/** SHA-256 of the compiled Elm TWL kernel the run actually loaded. */
			readonly twlKernelSha256: string | null
			/** SHA-256 of the SDK build the run actually executed. */
			readonly sdkBuildSha256: string | null
		}
	}
	readonly instance: {
		readonly sessionId: string
		readonly taskId: string
		readonly jobId: string | null
	}
	/** The command-job lifecycle outcome (F1). */
	readonly command: {
		readonly terminalState: string
		readonly exitCode: number | null
		readonly stdout: string
		readonly artifactPath: string
		readonly artifactSha256: string | null
	} | null
	/** The TWL verification outcome (F3). */
	readonly twl: {
		readonly verdict: string
		/** The ledger item the verification settled. */
		readonly itemId: string
		readonly ledgerRevision: number | null
		readonly itemState: string | null
		/** The DURABLE committed state, preserved in the evidence namespace. */
		readonly durable: {
			readonly available: boolean
			readonly revision: number | null
			readonly itemState: string | null
			/** Path of the preserved durable snapshot (inside the evidence namespace). */
			readonly snapshotPath: string | null
			readonly snapshotSha256: string | null
		}
	} | null
	/** The Flight Recorder export availability (F2). */
	readonly incident: {
		readonly classification: PilotIncidentClassification
		readonly reason: string
	}
	readonly cleanup: {
		readonly runOwnedRootRemoved: boolean
		readonly evidenceRetained: boolean
		/** Whether every modified environment variable was restored. */
		readonly environmentRestored: boolean
		/** Cleanup obligations that could not be completed. */
		readonly cleanupErrors: readonly string[]
	}
	/** Observed wall-clock costs of this run (milliseconds). */
	readonly timings?: {
		readonly driveMs: number
		readonly evidenceMs: number
		readonly cleanupMs: number
	}
}

/**
 * The truthfulness vocabulary for the incident-export probe.
 *
 * `disabled` and `unobservable` are DISTINCT from `missing`: a disarmed recorder cannot
 * produce an incident, and an unreadable surface cannot be read. Collapsing either into
 * `missing` would claim that no incident happened — which the run cannot know.
 */
export const PILOT_INCIDENT_CLASSIFICATIONS = ["available", "missing", "disabled", "unobservable"] as const
export type PilotIncidentClassification = (typeof PILOT_INCIDENT_CLASSIFICATIONS)[number]

/** What the verifier expects this run to be about — derived independently of the record. */
export interface PilotExpectations {
	readonly runId: string
	readonly sessionId: string
	readonly taskId: string
	/** Session ids that must NOT appear in this run's evidence. */
	readonly foreignSessionIds: readonly string[]
	/**
	 * The caller-declared evidence destination. Every path the verifier accepts as evidence
	 * must resolve INSIDE it, so a record cannot point the verifier at a foreign file.
	 */
	readonly evidenceRoot: string
	readonly subject: {
		readonly entryHead: string
		readonly sourceHead: string
		readonly build: {
			readonly extensionVersion: string
			readonly twlKernelSha256: string
			readonly sdkBuildSha256: string
		}
	}
	/** The artifact the command job must have produced, and what it must contain. */
	readonly artifact: {
		readonly requiredMarkers: readonly string[]
	}
	readonly twl: {
		readonly itemId: string
		readonly expectedVerdict: string
		readonly expectedItemState: string
	}
	/** The DECLARED incident outcome of this scenario. */
	readonly incident: {
		readonly expectedClassification: PilotIncidentClassification
	}
}

export type FailureCode =
	| "MISSING_OBSERVABLE"
	| "IDENTITY_MISMATCH"
	| "CONTRADICTION"
	| "ASSERTION_FAILED"

export interface VerificationFailure {
	readonly code: FailureCode
	readonly message: string
}

export interface VerificationResult {
	readonly result: "PASS" | "FAIL"
	readonly failures: readonly VerificationFailure[]
}

/** The literal that stands for "this identity was not established". */
const UNKNOWN_IDENTITY = "UNKNOWN"

/**
 * Evaluate ONE captured evidence record against the predetermined assertions.
 *
 * Every failure carries a machine-distinguishable code:
 *
 *   - `MISSING_OBSERVABLE` — a mandatory observable was omitted (V3);
 *   - `IDENTITY_MISMATCH`  — the evidence belongs to another subject (V2);
 *   - `CONTRADICTION`       — the evidence disagrees with itself or with the filesystem (V4);
 *   - `ASSERTION_FAILED`    — the evidence is well-formed but does not satisfy the expectation.
 */
export function verifyPilotEvidence(
	evidence: PilotEvidence | null | undefined,
	expectations: PilotExpectations,
): VerificationResult {
	const failures: VerificationFailure[] = []
	const fail = (code: FailureCode, message: string): void => {
		failures.push({ code, message })
	}

	if (!evidence) {
		fail("MISSING_OBSERVABLE", "no evidence record was captured")
		return { result: "FAIL", failures }
	}

	// --- THE EXPECTATIONS THEMSELVES MUST BE AUTHORITATIVE -------------------
	// An expectation that carries an empty or unknown identity cannot establish anything.
	for (const [label, value] of [
		["expected source head", expectations.subject?.sourceHead],
		["expected extension version", expectations.subject?.build?.extensionVersion],
		["expected Elm kernel digest", expectations.subject?.build?.twlKernelSha256],
		["expected SDK build digest", expectations.subject?.build?.sdkBuildSha256],
	] as const) {
		if (typeof value !== "string" || value.length === 0) {
			fail("MISSING_OBSERVABLE", `the ${label} was not established independently of the evidence`)
		} else if (value === UNKNOWN_IDENTITY) {
			fail("IDENTITY_MISMATCH", `the ${label} is UNKNOWN and cannot establish an identity`)
		}
	}
	if (!expectations.evidenceRoot) {
		fail("MISSING_OBSERVABLE", "the evidence root was not declared by the caller")
	}

	// --- RUN / INSTANCE IDENTITY ---------------------------------------------
	if (!evidence.instance?.sessionId || !evidence.instance?.taskId || !evidence.instance?.jobId) {
		fail("MISSING_OBSERVABLE", "the instance identity (sessionId/taskId/jobId) was not captured")
	}
	if (evidence.runId !== expectations.runId) {
		fail("IDENTITY_MISMATCH", `run id mismatch: captured ${evidence.runId}, expected ${expectations.runId}`)
	}
	if (evidence.instance?.sessionId !== expectations.sessionId) {
		fail(
			"IDENTITY_MISMATCH",
			`session id mismatch: captured ${evidence.instance?.sessionId}, expected ${expectations.sessionId}`,
		)
	}
	if (evidence.instance?.taskId !== expectations.taskId) {
		fail(
			"IDENTITY_MISMATCH",
			`task id mismatch: captured ${evidence.instance?.taskId}, expected ${expectations.taskId}`,
		)
	}
	for (const foreign of expectations.foreignSessionIds) {
		if (evidence.instance?.sessionId === foreign) {
			fail("IDENTITY_MISMATCH", `evidence belongs to foreign session ${foreign}`)
		}
	}

	// --- SOURCE IDENTITY vs BUILD IDENTITY ----------------------------------
	if (!evidence.subject?.sourceHead) {
		fail("MISSING_OBSERVABLE", "the subject source identity was not captured")
	} else if (evidence.subject.sourceHead === UNKNOWN_IDENTITY) {
		fail("IDENTITY_MISMATCH", "the subject source identity is UNKNOWN")
	} else if (evidence.subject.sourceHead !== expectations.subject.sourceHead) {
		fail(
			"IDENTITY_MISMATCH",
			`source head mismatch: captured ${evidence.subject.sourceHead}, expected ${expectations.subject.sourceHead}`,
		)
	}
	if (evidence.subject?.entryHead !== expectations.subject.entryHead) {
		fail(
			"IDENTITY_MISMATCH",
			`entry head mismatch: captured ${evidence.subject?.entryHead}, expected ${expectations.subject.entryHead}`,
		)
	}
	const build = evidence.subject?.build
	if (!build) {
		fail("MISSING_OBSERVABLE", "the executable build identity was not captured")
	} else {
		if (!build.extensionVersion) {
			fail("MISSING_OBSERVABLE", "the extension version was not captured")
		} else if (build.extensionVersion === UNKNOWN_IDENTITY) {
			fail("IDENTITY_MISMATCH", "the extension version is UNKNOWN")
		} else if (build.extensionVersion !== expectations.subject.build.extensionVersion) {
			fail(
				"IDENTITY_MISMATCH",
				`extension version mismatch: captured ${build.extensionVersion}, expected ${expectations.subject.build.extensionVersion}`,
			)
		}
		if (!build.twlKernelSha256) {
			fail("MISSING_OBSERVABLE", "the compiled Elm kernel digest was not captured")
		} else if (build.twlKernelSha256 !== expectations.subject.build.twlKernelSha256) {
			fail(
				"IDENTITY_MISMATCH",
				`Elm kernel digest mismatch: captured ${build.twlKernelSha256}, expected ${expectations.subject.build.twlKernelSha256}`,
			)
		}
		if (!build.sdkBuildSha256) {
			fail("MISSING_OBSERVABLE", "the SDK build digest was not captured")
		} else if (build.sdkBuildSha256 !== expectations.subject.build.sdkBuildSha256) {
			fail(
				"IDENTITY_MISMATCH",
				`SDK build digest mismatch: captured ${build.sdkBuildSha256}, expected ${expectations.subject.build.sdkBuildSha256}`,
			)
		}
	}

	// --- F1: COMMAND JOB LIFECYCLE ------------------------------------------
	if (!evidence.command) {
		fail("MISSING_OBSERVABLE", "the command-job outcome was not captured")
	} else {
		const { terminalState, exitCode, artifactPath, artifactSha256 } = evidence.command
		if (!terminalState) {
			fail("MISSING_OBSERVABLE", "the command terminal state was not captured")
		} else if (terminalState !== "exited") {
			fail("ASSERTION_FAILED", `the command did not settle as exited (state=${terminalState})`)
		}
		if (exitCode === null || exitCode === undefined) {
			fail("MISSING_OBSERVABLE", "the command exit code was not captured")
		} else if (exitCode !== 0) {
			fail("ASSERTION_FAILED", `the command exited with ${exitCode}`)
		}
		// The side effect is verified by RE-READING the filesystem, NOT by trusting the
		// driver's digest, and the file must live INSIDE the declared evidence root.
		if (!artifactPath) {
			fail("MISSING_OBSERVABLE", "the produced artifact path was not captured")
		} else {
			if (!isInsideRoot(artifactPath, expectations.evidenceRoot)) {
				fail(
					"IDENTITY_MISMATCH",
					`the recorded artifact ${artifactPath} is outside the declared evidence root ${expectations.evidenceRoot}`,
				)
			}
			const actual = sha256OfFile(artifactPath)
			if (actual === null) {
				fail("CONTRADICTION", `the recorded artifact does not exist at ${artifactPath}`)
			} else {
				if (artifactSha256 === null) {
					fail("MISSING_OBSERVABLE", "the artifact digest was not captured")
				} else if (actual !== artifactSha256) {
					fail("CONTRADICTION", `artifact digest mismatch: on disk ${actual}, captured ${artifactSha256}`)
				}
				// The DECLARED expected content is evaluated against the re-read bytes.
				const content = readFileSync(artifactPath, "utf8")
				for (const marker of expectations.artifact.requiredMarkers) {
					if (!content.includes(marker)) {
						fail("ASSERTION_FAILED", `the produced artifact does not contain the required marker ${marker}`)
					}
				}
			}
		}
	}

	// --- F3: TWL VERIFICATION + DURABLE COMMITTED STATE ----------------------
	if (!evidence.twl) {
		fail("MISSING_OBSERVABLE", "the TWL verification outcome was not captured")
	} else {
		const { verdict, itemId, ledgerRevision, itemState, durable } = evidence.twl
		if (!verdict) {
			fail("MISSING_OBSERVABLE", "the TWL verdict was not captured")
		} else if (verdict !== expectations.twl.expectedVerdict) {
			fail(
				"ASSERTION_FAILED",
				`the TWL verdict was ${verdict}, expected ${expectations.twl.expectedVerdict}`,
			)
		}
		if (itemId !== expectations.twl.itemId) {
			fail("IDENTITY_MISMATCH", `the TWL item id was ${itemId}, expected ${expectations.twl.itemId}`)
		}
		if (!itemState) {
			fail("MISSING_OBSERVABLE", "the TWL item state was not captured")
		} else if (itemState !== expectations.twl.expectedItemState) {
			fail(
				"CONTRADICTION",
				`the TWL item state was ${itemState}, expected ${expectations.twl.expectedItemState}`,
			)
		}
		if (ledgerRevision === null || ledgerRevision === undefined) {
			fail("MISSING_OBSERVABLE", "the TWL ledger revision was not captured")
		} else if (ledgerRevision <= 0) {
			fail(
				"ASSERTION_FAILED",
				`the TWL ledger revision is not a committed revision (${ledgerRevision})`,
			)
		}
		// A verdict with no durable committed state behind it is not a verification.
		if (!durable) {
			fail("MISSING_OBSERVABLE", "the durable TWL state was not captured")
		} else {
			if (!durable.available) {
				fail("MISSING_OBSERVABLE", "the durable TWL snapshot is not available")
			}
			if (durable.revision === null || durable.revision === undefined) {
				fail("MISSING_OBSERVABLE", "the durable TWL revision was not captured")
			} else if (ledgerRevision !== null && durable.revision !== ledgerRevision) {
				fail(
					"CONTRADICTION",
					`the durable TWL revision (${durable.revision}) disagrees with the committed revision (${ledgerRevision})`,
				)
			}
			if (!durable.itemState) {
				fail("MISSING_OBSERVABLE", "the durable TWL item state was not captured")
			} else if (itemState !== null && durable.itemState !== itemState) {
				fail(
					"CONTRADICTION",
					`the durable TWL item state (${durable.itemState}) disagrees with the observed state (${itemState})`,
				)
			}
			// The verdict, the item state and the durable state must AGREE.
			if (verdict === "verified" && itemState !== null && itemState !== "verified") {
				fail(
					"CONTRADICTION",
					`the TWL verdict (${verdict}) contradicts the item state (${itemState})`,
				)
			}
			// Re-read the preserved durable snapshot INDEPENDENTLY.
			if (durable.available) {
				if (!durable.snapshotPath) {
					fail("MISSING_OBSERVABLE", "the durable TWL snapshot path was not captured")
				} else if (!isInsideRoot(durable.snapshotPath, expectations.evidenceRoot)) {
					fail(
						"IDENTITY_MISMATCH",
						`the durable TWL snapshot ${durable.snapshotPath} is outside the declared evidence root`,
					)
				} else {
					const actualSnapshotDigest = sha256OfFile(durable.snapshotPath)
					if (actualSnapshotDigest === null) {
						fail("CONTRADICTION", `the durable TWL snapshot does not exist at ${durable.snapshotPath}`)
					} else if (durable.snapshotSha256 === null) {
						fail("MISSING_OBSERVABLE", "the durable TWL snapshot digest was not captured")
					} else if (actualSnapshotDigest !== durable.snapshotSha256) {
						fail(
							"CONTRADICTION",
							`durable TWL snapshot digest mismatch: on disk ${actualSnapshotDigest}, captured ${durable.snapshotSha256}`,
						)
					} else {
						// Evaluate the durable committed state from the re-read bytes.
						const snapshot = parseDurableSnapshot(durable.snapshotPath)
						if (!snapshot) {
							fail("CONTRADICTION", `the durable TWL snapshot at ${durable.snapshotPath} is not readable JSON`)
						} else {
							if (snapshot.revision !== durable.revision) {
								fail(
									"CONTRADICTION",
									`the durable snapshot revision (${snapshot.revision}) disagrees with the recorded durable revision (${durable.revision})`,
								)
							}
							const durableItem = snapshot.items.find((entry) => entry.itemId === expectations.twl.itemId)
							if (!durableItem) {
								fail(
									"CONTRADICTION",
									`the durable snapshot does not carry the verified item ${expectations.twl.itemId}`,
								)
							} else if (durableItem.state !== expectations.twl.expectedItemState) {
								fail(
									"CONTRADICTION",
									`the durable item state (${durableItem.state}) disagrees with the expected state (${expectations.twl.expectedItemState})`,
								)
							}
						}
					}
				}
			}
		}
	}

	// --- F2: INCIDENT EVIDENCE AVAILABILITY ---------------------------------
	if (!evidence.incident) {
		fail("MISSING_OBSERVABLE", "the incident evidence availability was not captured")
	} else {
		if (!PILOT_INCIDENT_CLASSIFICATIONS.includes(evidence.incident.classification)) {
			fail("ASSERTION_FAILED", `unknown incident classification ${evidence.incident.classification}`)
		} else if (evidence.incident.classification !== expectations.incident.expectedClassification) {
			fail(
				"ASSERTION_FAILED",
				`the incident classification was ${evidence.incident.classification}, expected ${expectations.incident.expectedClassification}`,
			)
		}
		if (!evidence.incident.reason) {
			fail("MISSING_OBSERVABLE", "the incident availability reason was not captured")
		}
	}

	// --- CLEANUP -------------------------------------------------------------
	if (!evidence.cleanup) {
		fail("MISSING_OBSERVABLE", "the cleanup outcome was not captured")
	} else {
		if (!evidence.cleanup.runOwnedRootRemoved) {
			fail("ASSERTION_FAILED", "the run-owned resources were not removed")
		}
		if (!evidence.cleanup.evidenceRetained) {
			fail("ASSERTION_FAILED", "the evidence did not survive cleanup")
		}
		if (!evidence.cleanup.environmentRestored) {
			fail("ASSERTION_FAILED", "the modified environment was not restored")
		}
		if (evidence.cleanup.cleanupErrors.length > 0) {
			fail("ASSERTION_FAILED", `cleanup obligations failed: ${evidence.cleanup.cleanupErrors.join("; ")}`)
		}
	}

	return failures.length === 0 ? { result: "PASS", failures } : { result: "FAIL", failures }
}

/** The durable snapshot's shape, as far as the verifier needs to judge it. */
interface DurableSnapshot {
	readonly revision: number
	readonly items: readonly { readonly itemId: string; readonly state: string }[]
}

function parseDurableSnapshot(path: string): DurableSnapshot | null {
	try {
		const parsed = JSON.parse(readFileSync(path, "utf8")) as {
			revision?: unknown
			items?: unknown
		}
		if (typeof parsed.revision !== "number" || !Array.isArray(parsed.items)) return null
		const items = parsed.items
			.filter(
				(entry): entry is { itemId: string; state: string } =>
					typeof entry === "object" &&
					entry !== null &&
					typeof (entry as { itemId?: unknown }).itemId === "string" &&
					typeof (entry as { state?: unknown }).state === "string",
			)
			.map((entry) => ({ itemId: entry.itemId, state: entry.state }))
		return { revision: parsed.revision, items }
	} catch {
		return null
	}
}

/** Whether `path` resolves inside `root` (the caller's declared evidence destination). */
function isInsideRoot(path: string, root: string): boolean {
	if (!root) return false
	const absoluteRoot = resolve(root)
	const absolutePath = resolve(path)
	if (absolutePath === absoluteRoot) return true
	const rel = relative(absoluteRoot, absolutePath)
	return rel.length > 0 && !rel.startsWith("..") && !isAbsolute(rel)
}

/** SHA-256 of a file's bytes, or null when the file does not exist. */
export function sha256OfFile(path: string): string | null {
	if (!existsSync(path)) return null
	return createHash("sha256").update(readFileSync(path)).digest("hex")
}
