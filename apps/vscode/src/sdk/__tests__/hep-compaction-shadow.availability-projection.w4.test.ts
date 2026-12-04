/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W4) — the HEP
 * AVAILABILITY PROJECTION witness.
 *
 * The defect it closes: the previous incident archive contained ZERO HEP
 * receipts, and nothing in it distinguished a DISABLED HEP from an
 * UNAVAILABLE one or from an UNEXERCISED one. Those are three DIFFERENT
 * facts about the extension, and the archive presented all three as
 * "nothing happened".
 *
 * The properties under test:
 *
 *   V1  The real install path classifies a DISARMED shadow as DISABLED.
 *   V2  The real install path classifies an ARMED but uninstallable
 *       shadow as UNAVAILABLE — a real gap, not a disablement.
 *   V3  The pure classifier distinguishes ARMED_NO_EVENTS (installed,
 *       observed nothing) from AVAILABLE (installed, observed).
 *   V4  The consolidated export carries the classification, so an archive
 *       with ZERO receipts still states which of the states it is.
 *   V5  The new archive member is ALWAYS present.
 */
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { captureAutomaticIncident, setAutomaticIncidentCaptureEnabled } from "@/sdk/automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, EXPORT_ARCHIVE_PATHS } from "@/sdk/automatic-incident-export"
import {
	classifyHepCompactionShadowAvailability,
	getHepCompactionShadowAvailability,
	HEP_COMPACTION_SHADOW_ENV_VALUE,
	HEP_COMPACTION_SHADOW_ENV_VAR,
	type HepCompactionShadowAssets,
	type HepCompactionShadowReceipt,
	installHepCompactionShadow,
} from "@/sdk/hep-compaction-shadow"
import {
	collectEvidenceInventory,
	HEP_SHADOW_AVAILABILITY_MEMBER,
	HEP_SHADOW_AVAILABILITY_SOURCE_ID,
} from "@/sdk/incident-evidence-inventory"

/**
 * The REAL packaged shadow assets.
 *
 * The dispose regression must drive the REAL install path: a shadow that
 * was never really installed cannot prove that the disposal path clears
 * the installation state.
 */
const POLICY_HOST_DIST = join(__dirname, "..", "..", "..", "node_modules", "@cline", "policy-host", "dist")
const PACKAGED_ASSETS: HepCompactionShadowAssets = {
	assetsDir: POLICY_HOST_DIST,
	policyPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.cel"),
	approvalPath: join(POLICY_HOST_DIST, "policies", "compaction-shadow-v1.admission.json"),
	workerPath: join(POLICY_HOST_DIST, "worker.mjs"),
	schemaPath: join(POLICY_HOST_DIST, "schemas.json"),
	registryDir: join(POLICY_HOST_DIST, "policies"),
}

/**
 * Wait until a condition holds.
 *
 * The shadow work is deferred to a MACROTASK and the real evaluator runs
 * in a CHILD PROCESS, so the receipt is awaited rather than assumed.
 */
const settleUntil = async (condition: () => boolean, timeoutMs = 10000): Promise<void> => {
	const deadline = Date.now() + timeoutMs
	while (!condition()) {
		if (Date.now() > deadline) {
			throw new Error("the expected receipt was not published in time")
		}
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
}

const BUILD_IDENTITY = {
	schemaVersion: 1 as const,
	provenanceVerification: "UNOBSERVED" as const,
	runtimeInstanceId: "extension-host-hep-w4",
	extensionVersion: "0.0.0-hep-w4",
	hostPlatform: process.platform,
	hostArchitecture: process.arch,
	verificationNote: "HEP W4 availability witness - no build provenance artifact was present",
}

/**
 * Drive the REAL install path and return the resulting availability.
 *
 * The install function is the ONLY place the shadow is ever installed, so
 * this is the production seam: it records the request and the outcome.
 */
const installAndReport = (armed: boolean, assetsPresent: boolean) => {
	installHepCompactionShadow({
		// The assets are ABSENT in both cases: the point of the witness is
		// the REQUEST/OUTCOME classification, not a real evaluator.
		assets: undefined,
		publisher: () => {},
		env: armed ? { [HEP_COMPACTION_SHADOW_ENV_VAR]: HEP_COMPACTION_SHADOW_ENV_VALUE } : {},
	})
	void assetsPresent
	return getHepCompactionShadowAvailability()
}

describe("HEP compaction shadow — availability projection (W4)", () => {
	it("V1 — a DISARMED shadow is classified DISABLED, not as an absent capture", () => {
		const report = installAndReport(false, false)
		expect(report.availability).toBe("DISABLED")
		expect(report.armed).toBe(false)
		expect(report.installed).toBe(false)
		// The reason says WHY, so a reader is never left guessing.
		expect(report.reason).toContain(HEP_COMPACTION_SHADOW_ENV_VAR)
	})

	it("V2 — an ARMED but UNINSTALLABLE shadow is classified UNAVAILABLE, not DISABLED", () => {
		const report = installAndReport(true, false)
		expect(report.availability).toBe("UNAVAILABLE")
		expect(report.armed).toBe(true)
		expect(report.installed).toBe(false)
		// The two states are DISTINGUISHABLE: a reader can tell "off by
		// choice" from "asked for and could not be established".
		expect(report.reason).not.toContain(HEP_COMPACTION_SHADOW_ENV_VAR)
	})

	it("V3 — an INSTALLED shadow is ARMED_NO_EVENTS until it observes something", () => {
		const none = { FULLY_ATTRIBUTABLE: 0, EPOCH_UNRESOLVED: 0, UNATTRIBUTABLE: 0 } as const
		const unexercised = classifyHepCompactionShadowAvailability({ armed: true, installed: true, reason: "installed" }, none)
		expect(unexercised.availability).toBe("ARMED_NO_EVENTS")
		expect(unexercised.receiptCount).toBe(0)

		const exercised = classifyHepCompactionShadowAvailability(
			{ armed: true, installed: true, reason: "installed" },
			{ FULLY_ATTRIBUTABLE: 2, EPOCH_UNRESOLVED: 1, UNATTRIBUTABLE: 0 },
		)
		expect(exercised.availability).toBe("AVAILABLE")
		expect(exercised.receiptCount).toBe(3)
	})

	it("V4 — the consolidated export carries the classification even with ZERO receipts", () => {
		// The shadow is ARMED but could not be installed, so the archive
		// carries ZERO receipts — and still says WHY.
		installAndReport(true, false)

		setAutomaticIncidentCaptureEnabled(true)
		const incident = captureAutomaticIncident({
			identity: {
				sessionId: "session-hep-w4",
				taskId: "task-hep-w4",
				epoch: 3,
				barrierId: "barrier-hep-w4",
				coordinatorInstanceId: "coord-hep-w4",
				extensionHostInstanceId: "host-hep-w4",
			},
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure" },
			blockingJobIds: ["cmd_hep_w4"],
		})
		expect(incident).toBeDefined()
		if (incident === undefined) {
			throw new Error("the automatic incident was not captured")
		}

		const inventory = collectEvidenceInventory({ taskId: "task-hep-w4", sessionId: "session-hep-w4" })
		const entry = inventory.entries.find((e) => e.sourceId === HEP_SHADOW_AVAILABILITY_SOURCE_ID)
		expect(entry).toBeDefined()
		expect(entry?.availability).toBe("CAPTURE_FAILED")
		expect(entry?.armed).toBe(true)
		expect(entry?.identityScope).toBe("HOST_SCOPED")

		const bundle = buildAutomaticIncidentExportBundle({
			incident,
			buildIdentity: BUILD_IDENTITY,
			evidenceInventory: inventory,
		})

		// The INDEX states the classification.
		const index = JSON.parse(bundle.files.find((f) => f.path === "evidence-index.json")?.contents ?? "{}") as {
			entries: Array<{ sourceId: string; availability: string; reason?: string }>
		}
		const indexed = index.entries.find((e) => e.sourceId === HEP_SHADOW_AVAILABILITY_SOURCE_ID)
		expect(indexed).toBeDefined()
		expect(indexed?.availability).toBe("CAPTURE_FAILED")
		expect(indexed?.reason).toBeTruthy()

		// The MEMBER carries the classification record.
		const member = bundle.files.find((f) => f.path === HEP_SHADOW_AVAILABILITY_MEMBER)
		expect(member).toBeDefined()
		const records = (member?.contents ?? "")
			.split("\n")
			.filter((l) => l.trim().length > 0)
			.map((l) => JSON.parse(l) as Record<string, unknown>)
		expect(records.length).toBe(1)
		expect(records[0].availability).toBe("UNAVAILABLE")
		expect(records[0].armed).toBe(true)
		expect(records[0].installed).toBe(false)
	})

	it("V5 — the availability member is ALWAYS in the fixed archive member set", () => {
		expect([...EXPORT_ARCHIVE_PATHS]).toContain(HEP_SHADOW_AVAILABILITY_MEMBER)
	})

	it("V6 — the attribution classes are exported INDIVIDUALLY, not only as an aggregate", () => {
		// The aggregate alone cannot distinguish a fully attributed
		// observation from an epoch-unresolved one, nor either from one
		// that belonged to another task. The archive must carry the
		// classes so a reader can tell those cases apart.
		const report = classifyHepCompactionShadowAvailability(
			{ armed: true, installed: true, reason: "installed" },
			{ FULLY_ATTRIBUTABLE: 5, EPOCH_UNRESOLVED: 2, UNATTRIBUTABLE: 1 },
		)
		expect(report.attributionCounts).toEqual({
			FULLY_ATTRIBUTABLE: 5,
			EPOCH_UNRESOLVED: 2,
			UNATTRIBUTABLE: 1,
		})
		// The aggregate is DERIVED from the classes, so the two can never
		// disagree.
		expect(report.receiptCount).toBe(8)
	})

	it("V7 — a DISPOSED installation is no longer reported as installed", async () => {
		// The predecessor kept a process-wide "installed" flag that the
		// disposal path never cleared, so a torn-down shadow was still
		// reported as AVAILABLE in the archive.
		//
		// This drives the REAL install path with the REAL packaged
		// assets, so the installation is genuine: it is registered as
		// live, and the disposal genuinely releases it.
		const installation = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: () => {},
			env: { [HEP_COMPACTION_SHADOW_ENV_VAR]: HEP_COMPACTION_SHADOW_ENV_VALUE },
		})
		expect(installation).toBeDefined()
		if (installation === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		// While it is LIVE, the shadow is reported as installed. It has
		// observed nothing, so it is ARMED_NO_EVENTS — not AVAILABLE.
		const live = getHepCompactionShadowAvailability()
		expect(live.installed).toBe(true)
		expect(live.availability).toBe("ARMED_NO_EVENTS")
		expect(live.receiptCount).toBe(0)

		// After the disposal, the installation is no longer live, so the
		// availability must NOT report it as installed. The predecessor
		// kept the flag set and reported a live-looking shadow forever
		// after it had been torn down.
		await installation.dispose()
		const disposed = getHepCompactionShadowAvailability()
		expect(disposed.installed).toBe(false)
		expect(disposed.availability).not.toBe("AVAILABLE")
		expect(disposed.availability).not.toBe("ARMED_NO_EVENTS")
	})

	it("V7b — a NEW installation does NOT inherit the observations of a PREVIOUS one", async () => {
		// The predecessor counted receipts PROCESS-wide and paired those
		// counters with the most recent install state. A fresh
		// installation that had observed nothing was therefore reported
		// as AVAILABLE because an EARLIER installation had observed
		// something.
		//
		// The FIRST installation here really observes a compaction
		// decision, so it really publishes a receipt. That receipt is
		// what the SECOND installation must NOT inherit.
		const firstReceipts: HepCompactionShadowReceipt[] = []
		const first = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: (receipt) => firstReceipts.push(receipt),
			env: { [HEP_COMPACTION_SHADOW_ENV_VAR]: HEP_COMPACTION_SHADOW_ENV_VALUE },
			taskIdProvider: () => "task-hep-w4",
			epochProvider: () => 1,
		})
		expect(first).toBeDefined()
		if (first === undefined) {
			throw new Error("the packaged shadow was not installed")
		}

		// The REAL seam reports a compaction decision to the sink.
		first.sink.observeCompactionDecision({
			sessionId: "session-hep-w4",
			iteration: 1,
			decisionId: "session-hep-w4#1#1",
			decisionOrdinal: 1,
			effectiveMode: "auto",
			requestInputTokens: 870,
			requestTriggerTokens: 900,
			maxInputTokens: 1000,
			underestimateFactor: 1,
			shouldCompact: false,
			compactionInitiated: false,
		})
		// The shadow work is deferred to a MACROTASK, so the receipt is
		// awaited rather than assumed.
		await settleUntil(() => firstReceipts.length > 0)

		// The FIRST installation really did observe something.
		const firstReport = getHepCompactionShadowAvailability()
		expect(firstReport.installed).toBe(true)
		expect(firstReport.receiptCount).toBe(1)
		expect(firstReport.availability).toBe("AVAILABLE")

		await first.dispose()

		// A NEW installation is installed in the SAME process. It has
		// observed nothing, so it must NOT be reported as exercised.
		const second = installHepCompactionShadow({
			assets: PACKAGED_ASSETS,
			publisher: () => {},
			env: { [HEP_COMPACTION_SHADOW_ENV_VAR]: HEP_COMPACTION_SHADOW_ENV_VALUE },
		})
		expect(second).toBeDefined()
		if (second === undefined) {
			throw new Error("the packaged shadow was not installed")
		}
		const report = getHepCompactionShadowAvailability()
		expect(report.installed).toBe(true)
		expect(report.availability).toBe("ARMED_NO_EVENTS")
		expect(report.receiptCount).toBe(0)
		// The classes are the CURRENT installation's classes: all zero.
		expect(report.attributionCounts).toEqual({
			FULLY_ATTRIBUTABLE: 0,
			EPOCH_UNRESOLVED: 0,
			UNATTRIBUTABLE: 0,
		})
		await second.dispose()
	})

	it("V8 — the exported member carries the attribution classes", () => {
		installAndReport(true, false)

		setAutomaticIncidentCaptureEnabled(true)
		const incident = captureAutomaticIncident({
			identity: {
				sessionId: "session-hep-w4-classes",
				taskId: "task-hep-w4-classes",
				epoch: 3,
				barrierId: "barrier-hep-w4-classes",
				coordinatorInstanceId: "coord-hep-w4-classes",
				extensionHostInstanceId: "host-hep-w4-classes",
			},
			stage: "completion_held",
			outcome: "unresolved_containment_failure",
			detail: { holdReason: "unresolved_containment_failure" },
			blockingJobIds: ["cmd_hep_w4_classes"],
		})
		expect(incident).toBeDefined()
		if (incident === undefined) {
			throw new Error("the automatic incident was not captured")
		}

		const inventory = collectEvidenceInventory({ taskId: "task-hep-w4-classes", sessionId: "session-hep-w4-classes" })
		const entry = inventory.entries.find((e) => e.sourceId === HEP_SHADOW_AVAILABILITY_SOURCE_ID)
		const record = entry?.records?.[0] as Record<string, unknown> | undefined
		expect(record).toBeDefined()
		expect(record?.attributionCounts).toEqual({
			FULLY_ATTRIBUTABLE: expect.any(Number),
			EPOCH_UNRESOLVED: expect.any(Number),
			UNATTRIBUTABLE: expect.any(Number),
		})
	})
})
